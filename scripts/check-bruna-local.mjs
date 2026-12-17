// Local diagnostics only. Never writes a Netlify proof or connects to the clinic.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { estimate } from "./compare-bruna-models.mjs";
import { checkLocalModelFixtures } from "./check-bruna-model-live.mjs";
import { checkLocalWriterFixtures } from "./check-bruna-writer-hosted.mjs";
import manifest from "../netlify/functions/lib/bruna-policy/manifest.json" with {type:"json"};

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const responses = "https://api.openai.com/v1/responses";
const speech = "https://api.openai.com/v1/audio/transcriptions";
const audio = new Map([
  ["e7309c43441a0fa8edebbc7bdfb38651d5f7c17fa9911644f681284d21b4f9a0", 4],
  ["8b3d5a7bfe2148eb579a0db08e1eebef28fba744dcf177f5969ba61b47e20cf4", 72],
  ["d303811b8c84619667cd0501342f84ec6cbe69f7aa3856dcf52fabda374c92b8", 3],
]);
const models = new Map([["gpt-6.2-sol", [2.5,10]],["gpt-6.1-sol", [2.5,10]],["gpt-6.1-terra", [1.25,5]]]);
const maximumUSD = 5;
const attemptLimit = 50;

// Charge the maximum output plus a conservative byte-based input estimate before
// sending. Keep the reservation if usage is missing, invalid or the call times out.
export function meterTestRequests({key, transport, limit = maximumUSD, onProgress = ()=>{}}) {
  if (!key || typeof transport !== "function" || !Number.isFinite(limit) || limit <= 0 || limit > maximumUSD)
    throw Error("invalid_local_test");
  let reserved = 0, halted = "";
  const calls = [], sentAudio = new Set();
  function stop(code) {
    halted ||= code;
    throw Error("test_stopped");
  }
  async function request(url, options) {
    if (halted || options?.signal?.aborted || calls.length >= attemptLimit) stop("stopped_or_limit");
    if (options?.method !== "POST" || ![responses,speech].includes(url)) stop("unexpected_request");
    const body = options.body;
    let model, worst, seconds;
    const headers = {Authorization: "Bearer " + key};
    if (url === speech) {
      if (!(body instanceof FormData) || body.get("model") !== "whisper-1" ||
          body.get("response_format") !== "verbose_json" || body.get("timestamp_granularities[]") !== "segment" ||
          [...body.keys()].length !== 4 || !body.get("file")?.arrayBuffer) stop("unexpected_audio");
      const hash = createHash("sha256").update(Buffer.from(await body.get("file").arrayBuffer())).digest("hex");
      if (!audio.has(hash) || sentAudio.has(hash)) stop("unexpected_audio");
      sentAudio.add(hash);
      model = "whisper-1";
      seconds = audio.get(hash);
      worst = Math.ceil(seconds / 60) * 0.006;
    } else {
      const input = JSON.parse(body);
      model = input.model;
      const bytes = Buffer.byteLength(body);
      const rate = models.get(model);
      if (!rate || bytes > 180000 || input.store !== false || ![4096,1000].includes(input.max_output_tokens) ||
          input.tools || input.background || input.conversation || input.previous_response_id || input.service_tier ||
          input.prompt_cache_retention || input.prompt_cache_options?.retention) stop("unexpected_payload");
      worst = ((bytes+8192)*rate[0]+input.max_output_tokens*rate[1])/1e6;
      headers["Content-Type"] = "application/json";
    }
    if (reserved + worst > limit) stop("budget_limit");
    reserved += worst;
    const row = {model, ...(seconds ? {seconds}:{}), completed:false};
    calls.push(row);
    onProgress(calls.length, model);
    try {
      const res = await transport(url, {method:"POST", headers, body, redirect:"error", signal:options.signal});
      row.http = res.status;
      if (!res.ok) {
        // Only retain known categories. Error messages can contain part of a key.
        if ([401,403].includes(res.status)) {
          try {
            const error = (await res.json())?.error;
            const code = error?.code;
            const message = typeof error?.message === "string" ? error.message : "";
            if (/missing scopes?|insufficient permissions|not have permissions/i.test(message)) row.errorCategory="insufficient_permissions";
            else if (/ip (?:address )?(?:not authorized|not allowed)|ip allowlist/i.test(message)) row.errorCategory="ip_not_authorized";
            else if (/incorrect api key|invalid api key/i.test(message)) row.errorCategory="invalid_api_key";
            else if (/does not have access to model/i.test(message)) row.errorCategory="model_access";
            if (["invalid_api_key","insufficient_permissions","model_not_found","project_not_found","organization_deactivated"].includes(code)) row.errorCategory = code;
          } catch { /* Stop even if the provider response is unreadable. */ }
        }
        stop("http_"+res.status);
      }
      const data = await res.clone().json();
      if (url === speech && (typeof data?.text !== "string" || !Array.isArray(data.segments))) stop("invalid_transcript");
      if (url === responses) {
        if (data.status !== "completed" || !(data.model === model || data.model?.startsWith(model+"-")))
          stop("model_or_completion_mismatch");
        const cost = estimate(model,data.usage);
        if (!cost || data.usage.input_tokens <= 0 || data.usage.output_tokens <= 0) stop("missing_usage");
        if (cost.max > worst) stop("cost_bound");
        reserved -= worst-cost.max;
        row.input = data.usage.input_tokens;
        row.output = data.usage.output_tokens;
      }
      row.completed = true;
      return res;
    } catch {
      stop(options.signal?.aborted ? "timeout" : "transport_failed");
    }
  }
  request.stopped = () => Boolean(halted);
  return { request, usage:()=>({calls,halted,estimatedLimitUSD:limit,reservedUSD:Math.ceil(reserved*1e6)/1e6}) };
}

export async function runLocalFixtures(options) {
  const meter = meterTestRequests(options);
  const result = await checkLocalModelFixtures(meter.request, {audioLast:options.audioLast === true});
  const scenarios = result.results.map(({name,passed,status,elapsedMs,timeoutMs,modelConfirmed,behaviorPassed,gate,deterministicConfirmed,historyCriteria,photoCriteria})=>
    ({name,passed,elapsedMs,timeoutMs,adapterCompleted:status==="completed",modelConfirmed,
      ...(historyCriteria ? {historyCriteria} : {}),...(photoCriteria ? {photoCriteria} : {}),
      behaviorPassed:Boolean(behaviorPassed),outboundAllowed:gate?.allowed===true ? true : gate?.allowed===false ? false : null,
      deterministicConfirmed:deterministicConfirmed ?? null}));
  const historyPassed = scenarios.filter(s=>s.passed && s.name.startsWith("full_history_")).length;
  const voices = result.audioCheck.checks.map(({name,passed,elapsedMs,quality,autoReplyEligible})=>
    ({name,passed,elapsedMs,autoReplyEligible: autoReplyEligible===true,
      segments:quality?.segmentCount,consistentText:quality?.textAgrees,
      highestNoSpeechProbability:quality?.highestNoSpeechProbability,
      lowestSegmentMeanLogprob:quality?.lowestSegmentMeanLogprob,maxCompressionRatio:quality?.highestCompressionRatio}));
  const writer = [];
  let writerPassed = false;
  if (!meter.usage().halted) {
    try {
      await checkLocalWriterFixtures(meter.request, r=>writer.push({
        name:r.name, completed:Boolean(r.decision==="completed" && r.writerAfterReady && r.writerCoverage==="complete" && r.writer==="passed"),
        blocked:Boolean(r.blockedRule || r.writer==="blocked"),
      }));
      writerPassed = writer.length === 2 && writer.every(x=>x.completed && !x.blocked);
    } catch { /* No raw exception data in local receipts. */ }
  }
  const usage = meter.usage();
  const passed = result.status==="passed" && result.syntheticOnly && result.patientMessagesSent===0 &&
    scenarios.length===manifest.pendingRelease.liveModelScenarioCount && scenarios.length>=32 &&
    historyPassed===2 && voices.length===3 && result.audioCheck.status==="passed" &&
    writerPassed && !usage.halted;
  return {status:passed?"passed":"failed",version:manifest.bundleVersion,releaseProof:false,
    scenarios,historyPassed,voices,writer,usage};
}

function revision() {
  if (!lstatSync(resolve(root,".git")).isDirectory()) throw Error("not_main_checkout");
  const git = (...args) => execFileSync("git",args,{cwd:root,encoding:"utf8",windowsHide:true}).trim();
  if (git("branch","--show-current")!=="reestruturacao-site" || git("status","--porcelain")) throw Error("dirty");
  const sha = git("rev-parse","HEAD");
  if (!/^[0-9a-f]{40}$/.test(sha)) throw Error("revision");
  return sha;
}

export function checkLocalSetup(env) {
  if (env.NETLIFY || env.CONTEXT || env.CI || env.OPENAI_API_KEY) return "invalid_environment";
  if (!/^sk-[A-Za-z0-9_-]{20,}$/.test(env.BRUNA_TEST_API_KEY || "")) return "missing_test_key";
  return "ready";
}

async function main() {
  const args = process.argv.slice(2);
  const setup = checkLocalSetup(process.env);
  const key = process.env.BRUNA_TEST_API_KEY;
  delete process.env.BRUNA_TEST_API_KEY;
  const version = manifest.bundleVersion;
  console.log("Bruna "+version+" | Ensaio local. Sem publicação, Netlify, WhatsApp ou agenda.");
  console.log("32 cenários, incluindo 2 históricos longos, 3 áudios e 2 casos de redação. Limite estimado US$ 5.");
  if (!args.length || (args.length===1 && args[0]==="--check-local")) {
    const message = {ready:"chave de teste disponível",missing_test_key:"informe a chave de teste só ao iniciar",
      invalid_environment:"ambiente incompatível com o teste local"};
    console.log("Diagnóstico sem chamadas. Configuração: "+message[setup]+".");
    if (args.length) {
      console.log("Pasta principal verificada. Commit "+revision().slice(0,12)+".");
      if (setup==="invalid_environment") process.exitCode=2;
    }
    return;
  }
  if (args.length!==1 || args[0]!=="--live-synthetic" || setup!=="ready") {
    console.error("Teste não iniciado. Use apenas BRUNA_TEST_API_KEY de testes, fora da produção e da CI.");
    process.exitCode=2;
    return;
  }
  const commit=revision();
  const start=Date.now();
  const directory=resolve(root,"tmp","bruna-teste-local");
  mkdirSync(directory,{recursive:true});
  const report=await runLocalFixtures({key,transport:fetch,onProgress:(n,model)=>console.log("Chamada "+n+" · "+model)});
  const path=resolve(directory,"ensaio-"+start+".json");
  let same=false;
  try { same=revision()===commit; } catch { /* Preserve the paid test receipt even on drift. */ }
  if (!same) {
    report.status="failed";
    report.revisionChanged=true;
    console.log("A versão local mudou ou não pôde ser confirmada. Resultado inválido.");
  }
  writeFileSync(path,JSON.stringify({commit,startedAt:new Date(start).toISOString(),...report},null,2)+"\n",
    {encoding:"utf8",flag:"wx",mode:0o600});
  const count=xs=>xs.filter(x=>x.passed??x.completed).length;
  console.log("Resultado local: "+report.status+" | Conversas "+count(report.scenarios)+"/32 | Históricos "+
    report.historyPassed+"/2 | Áudios "+count(report.voices)+"/3 | Redação "+count(report.writer)+"/2");
  if (report.usage.halted) console.log("Interrupção: "+report.usage.halted);
  else if (report.status!=="passed") {
    const failures = [...report.scenarios,...report.voices,...report.writer].filter(x=>!(x.passed??x.completed));
    if (failures.length) console.log("Rever: "+failures.map(x=>x.name).join(", ")+".");
    console.log("Confira o relatório antes de repetir. Não houve publicação.");
  }
  console.log("Reserva estimada em dólares: "+report.usage.reservedUSD+". Recibo local: "+path);
  if (report.status!=="passed") process.exitCode=1;
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  main().catch(()=>{ console.error("Teste interrompido. Confira a pasta principal, o Git e a configuração local antes de repetir.");
    process.exitCode=1; });
}
