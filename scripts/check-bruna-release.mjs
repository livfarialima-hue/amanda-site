import { createHmac, timingSafeEqual } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { proofFile } from "../netlify/plugins/bruna-checks/proof.mjs";
import { checkBrunaModelLive, writeBrunaModelPreflightLog } from "./check-bruna-model-live.mjs";
import { ACTIVE_GUIDELINES_MODE } from "../netlify/functions/lib/conversation-guidelines.mjs";
import {
  BRUNA_CONVERSATION_MODEL, BRUNA_REASONING_EFFORT, BRUNA_CLASSIFIER_MODEL,
  BRUNA_CLASSIFIER_EFFORT, BRUNA_WRITER_MODEL, BRUNA_WRITER_EFFORT, BRUNA_CACHE_MODE,
} from "../netlify/functions/lib/bruna-model-config.mjs";

const SITE = "c33facb6-eafc-4635-99d6-068bf8707227";
const sha = /^[a-f0-9]{40}$/;
const day = 86_400_000;

function git(root, ...args) {
  const result = spawnSync("git", args, {cwd:root, encoding:"utf8", windowsHide:true, timeout:10_000});
  if (result.status !== 0 || result.error) throw Error("git_evidence_unavailable");
  return result.stdout;
}

// Only existing editorial HTML with unchanged scripts, links, form controls,
// attributes and contact cues is eligible. Unknown files force a real test.
function contactSignature(html) {
  return JSON.stringify([
    html.match(/<(script|style|a|button|form|textarea|select|template)\b[^>]*>[\s\S]*?<\/\1\s*>|<[^>]*>/gi) || [],
    html.split(/\r?\n/).filter(line => /whats\s*app|wa\.me|[?&]text=|ref\.|g26|bruna|prefill|agend|preço|valor|consulta|R\$|\d{2}/i.test(line)),
  ]);
}

export function editorialDiffOnly(root, from, to) {
  if (!sha.test(from) || !sha.test(to) || from === to) return false;
  if (git(root, "rev-parse", "HEAD").trim() !== to) return false;
  git(root, "merge-base", "--is-ancestor", from, to);
  git(root, "diff", "--quiet", "HEAD", "--");
  if (git(root, "ls-files", "--others", "--exclude-standard", "--", "netlify", "scripts", "apps-script").trim()) return false;
  const paths = git(root, "diff", "--no-renames", "--name-only", "-z", from, to, "--").split("\0").filter(Boolean);
  let editorial = false;
  for (const path of paths) {
    if (path === "ops/CHANGE-CANDIDATE.json" || /^docs\/[^/]+\.md$/.test(path)) continue;
    const faceTemplate = /^scripts\/face\/[a-z0-9-]+\.(?:inc|css)$/.test(path);
    const staticAsset = /^(?:[a-z0-9-]+\/)*[a-zA-Z0-9._-]+\.(?:css|png|webp|avif|jpe?g|woff2?|html)$/.test(path)
        && !/^(?:scripts|netlify|apps-script|ops|campanhas|google-ads-scripts|auditorias|tmp)\//.test(path);
    if (!faceTemplate && !staticAsset) return false;
    for (const ref of [from,to]) {
      if (!git(root, "ls-tree", ref, "--", path).startsWith("100644 blob ")) return false;
    }
    if (/\.(?:html|inc)$/.test(path) && contactSignature(git(root,"show",from+":"+path)) !==
        contactSignature(git(root,"show",to+":"+path))) return false;
    editorial = true;
  }
  return editorial;
}

function signature(env, proof) {
  const settings = Object.keys(env).filter(k=>/^(?:BRUNA_|WHATSAPP_|OPENAI_)/.test(k) && k !== "OPENAI_API_KEY")
    .sort().map(k=>[k,env[k]]);
  return createHmac("sha256", env.OPENAI_API_KEY).update(JSON.stringify([
    "bruna-checks/v1",env.SITE_ID,env.CONTEXT,env.BRANCH,process.version,settings,
    proof.commit,proof.verifiedAt,proof.testedCommit,
  ])).digest("hex");
}

function canReuse(root, env, proof, now) {
  if (!proof || env.BRUNA_FORCE_LIVE_CHECK || !sha.test(proof.testedCommit) ||
      !Number.isSafeInteger(proof.verifiedAt) || now < proof.verifiedAt || now-proof.verifiedAt >= day ||
      !sha.test(proof.commit) || proof.commit !== env.CACHED_COMMIT_REF || !/^[a-f0-9]{64}$/.test(proof.mac)) return false;
  if (!timingSafeEqual(Buffer.from(proof.mac,"hex"),Buffer.from(signature(env,proof),"hex"))) return false;
  return editorialDiffOnly(root,proof.commit,env.COMMIT_REF);
}

async function runFull({root,env,manifest}) {
  const result = await checkBrunaModelLive({env,manifest,guidelinesMode:ACTIVE_GUIDELINES_MODE});
  writeBrunaModelPreflightLog(result,{secret:env.OPENAI_API_KEY});
  if (result.status !== "passed" || result.syntheticOnly !== true || result.patientMessagesSent !== 0 ||
      result.results?.length !== manifest.pendingRelease.liveModelScenarioCount ||
      result.results.length < 32 || !result.results.every(s=>s.passed) ||
      result.audioCheck?.status !== "passed" || result.audioCheck.checks?.length !== 3 ||
      !result.audioCheck.checks.every(c=>c.passed)) throw Error("bruna_live_check_failed");
  const child = spawnSync(process.execPath,["scripts/check-bruna-writer-hosted.mjs"], {cwd:root,env,stdio:"inherit"});
  if (child.status !== 0 || child.error) throw Error("bruna_writer_check_failed");
}

export async function checkRelease({root=process.cwd(),env=process.env,now=Date.now(),validate=runFull}={}) {
  const file = join(root,proofFile);
  const manifest = JSON.parse(readFileSync(join(root,"netlify/functions/lib/bruna-policy/manifest.json"),"utf8"));
  const release = manifest.pendingRelease;
  if (env.NETLIFY !== "true" || env.CONTEXT !== "production" || env.SITE_ID !== SITE ||
      env.BRANCH !== "reestruturacao-site" || !env.OPENAI_API_KEY?.trim() || /\*{3,}|•{3,}/.test(env.OPENAI_API_KEY) ||
      manifest.runtimeModel !== BRUNA_CONVERSATION_MODEL || manifest.runtimeReasoningEffort !== BRUNA_REASONING_EFFORT ||
      manifest.classifierModel !== BRUNA_CLASSIFIER_MODEL || manifest.classifierReasoningEffort !== BRUNA_CLASSIFIER_EFFORT ||
      manifest.writerModel !== BRUNA_WRITER_MODEL || manifest.writerReasoningEffort !== BRUNA_WRITER_EFFORT ||
      manifest.cacheMode !== BRUNA_CACHE_MODE ||
      release?.liveModelCheckRequired !== true || release.audioTranscriptionCheckRequired !== true ||
      release.fullHistoryCheckRequired !== true || !Number.isInteger(release.liveModelScenarioCount) ||
      release.liveModelScenarioCount < 32 || ["writerStage","claimVerifier"].some(k=>manifest.capabilities?.[k] === "active")) {
    throw Error("bruna_release_contract_invalid");
  }
  let previous, reuse = false;
  try {
    previous = JSON.parse(readFileSync(file,"utf8"));
    reuse = canReuse(root,env,previous,now);
  } catch { /* No reliable proof or incomplete Git history. Run all checks. */ }
  rmSync(file,{force:true});
  if (!reuse) await validate({root,env,manifest});
  const proof = {commit:env.COMMIT_REF,verifiedAt:reuse?previous.verifiedAt:now,
    testedCommit:reuse?previous.testedCommit:env.COMMIT_REF};
  if (sha.test(env.COMMIT_REF)) {
    try {
      if (git(root,"rev-parse","HEAD").trim() === env.COMMIT_REF) {
        git(root,"diff","--quiet","HEAD","--");
        if (git(root,"ls-files","--others","--exclude-standard","--","netlify","scripts","apps-script").trim()) throw Error();
        mkdirSync(dirname(file),{recursive:true});
        writeFileSync(file,JSON.stringify({...proof,mac:signature(env,proof)}),{mode:0o600});
      }
    } catch { /* A missing proof can only lead to a full run next time. */ }
  }
  return {mode:reuse?"reused_editorial_only":"full",testedCommit:proof.testedCommit,verifiedAt:proof.verifiedAt};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("BRUNA_VALIDATION="+JSON.stringify(await checkRelease()));
}
