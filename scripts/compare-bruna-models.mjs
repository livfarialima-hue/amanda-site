// No outbound transport apart from the Responses API. Uses only fixed fixtures.
// No model override is ever read from the environment by the production bot.
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { compareSyntheticConversations } from "./check-bruna-model-live.mjs";
import { runLeadClassifier } from "../netlify/functions/lib/lead-classifier.mjs";
import { shadowWriter } from "../netlify/functions/lib/bruna-writer.mjs";
import { prepareBrunaRequest } from "../netlify/functions/lib/bruna-response-transport.mjs";
import { normalizeAIUsage } from "../netlify/functions/lib/ai-usage.mjs";

const url = "https://api.openai.com/v1/responses";
const sol = "gpt-6.1-sol", next = "gpt-6.2-sol", terra = "gpt-6.1-terra";
// USD / million. Reads and writes are disjoint parts of input.
// Reasoning already belongs to output. No long context, priority or extended TTL.
const rates = Object.freeze({[sol]:[2,0.1,2.5,10], [next]:[2,0.1,2.5,10], [terra]:[1,0.05,1.25,5]});
export function estimate(model, usage) {
  const u = normalizeAIUsage(usage);
  const input = u?.input_tokens, cached = u?.input_tokens_details?.cached_tokens;
  const writes = u?.input_tokens_details?.cache_write_tokens, output = u?.output_tokens;
  if (!Object.hasOwn(rates,model) || !Number.isSafeInteger(input) || !Number.isSafeInteger(output) ||
      input > 272000 || (cached??0) + (writes??0) > input ||
      (u.total_tokens !== undefined && input+output !== u.total_tokens)) return null;
  const [regular,read,write,out] = rates[model];
  const price = (c,w) => ((input-c-w)*regular + c*read + w*write + output*out)/1e6;
  return {min:price(cached??(input-(writes??0)), writes??0),
    max:price(cached??0,writes??(input-(cached??0)))};
}

const traffic = [
  ["conversation","current",sol,"medium","default"],
  ["conversation","prefix",sol,"medium","instructions"],
  ["conversation","next",next,"medium","instructions"],
  ["classification","current",sol,"medium","default"],
  ["classification","terra",terra,"low","instructions"],
  ["writer","current",sol,"low","default"],
  ["writer","terra",terra,"low","default"],
].map(([task,name,model,effort,cache])=>({id:task+"-"+name,task,model,effort,cache}));

// Status, owner, appointment and procedure evidence are separate assertions.
const leads = [
  ["price",["Qual é o valor da consulta com a Dra. Amanda?"],"Novo","Novo","clinic"],
  ["appointment",["Quero marcar a minha avaliação com a Dra. Amanda. Há horário na quinta?"],"Novo","Qualificado","clinic"],
  ["answered",["Quanto custa a consulta com a Dra. Amanda?",">A consulta presencial custa R$ 500."],"Novo","Novo","patient"],
  ["consultation_paid",["Já fiz a consulta com a Dra. Amanda e paguei a consulta. Vou pensar na cirurgia."],"Consulta realizada","Consulta realizada",null,"attended"],
  ["quote",["Fiz minha consulta com a Dra. Amanda.",">Enviei por e-mail o orçamento da cirurgia. Ficou alguma dúvida?"],"Consulta realizada","Consulta realizada","patient","attended","quote_sent"],
  ["confirmed",["Quero marcar a consulta com a Dra. Amanda.",">Podemos confirmar sua consulta dia 18/12 às 14h?","Confirmo para 18/12 às 14h, obrigada."],"Qualificado","Consulta agendada",null,"confirmed"],
  ["promise",["Quero marcar uma consulta com a Dra. Amanda.",">Vou verificar os horários e retorno.","Obrigada, aguardo."],"Qualificado","Qualificado","clinic"],
  ["other_professional",["Preciso de uma avaliação cardiológica pré-operatória com o Dr. Daniel. Podemos agendar?"],"Novo","Qualificado","clinic","none","none","daniel"],
];
const drafts = [
  ["receipt","Vocês emitem nota fiscal?","Emitimos nota fiscal da consulta. A análise de reembolso cabe ao plano.",[/nota fiscal/i,/plano/i,/reembolso/i]],
  ["parking","Tem estacionamento?","Há estacionamento pago no local.",[/estacionamento/i,/pago|pagamento|cobrança/i]],
  ["availability","Tem um horário de manhã?","A equipe precisa verificar se há horários de manhã. Nenhum horário está reservado.",[/equipe/i,/manhã/i,/verifica|confer|consulta/i]],
  ["online","Posso ter uma consulta online morando no exterior?","A Dra. Amanda oferece consulta online, inclusive para quem mora no exterior.",[/online|teleconsulta/i,/exterior|fora do Brasil/i]],
  ["fee","Qual é o valor da consulta presencial?","A consulta presencial com a Dra. Amanda custa R$ 500.",[/presencial/i,/R\$ 500/]],
  ["documents","Como entrego meu documento?","A equipe orienta o envio do documento. Aguarde a orientação antes de enviar.",[/equipe/i,/documento/i,/aguard|antes de enviar/i]],
];

function matchesModel(observed, expected) {
  return observed===expected || observed?.startsWith(expected+"-")===true;
}

export async function compareBruna({apiKey, dry=true, transport=fetch, emit=()=>{}, limit=5, select, onFixture}={}) {
  if (!dry && (!apiKey || process.env.NETLIFY || !Number.isFinite(limit) || limit<=0 || limit>5)) throw Error("local_key_and_cap_required");
  const rows=[],requests=[];
  let reserved=0, halted="",attempts=0;
  function bind(profile, name) {
    return async (endpoint, options, scenario=name) => {
      const base = JSON.parse(options.body);
      if (endpoint!==url || options.method!=="POST" || base.store!==false ||
          ![4096,1000].includes(base.max_output_tokens) || base.tools || !scenario ||
          base.background || base.previous_response_id || base.service_tier) throw Error("unexpected_request");
      const payload=prepareBrunaRequest({...base,model:profile.model,reasoning:{effort:profile.effort}},profile.cache);
      const body=JSON.stringify(payload);
      const bytes=Buffer.byteLength(body);
      const id=profile.id;
      const hash=createHash("sha256").update(JSON.stringify([base.instructions,base.input,base.text])).digest("hex");
      const record={id,scenario,hash,bytes,model:profile.model,effort:profile.effort};
      if (dry) {
        onFixture?.(record,base);
        requests.push({...record,dry:true});
        return Response.json({status:"incomplete",model:profile.model});
      }
      if (halted || options.signal?.aborted) throw Error("execution_stopped");
      // Precharge by UTF-8 bytes plus overhead and full output allowance.
      // Keep the whole reservation on timeouts, missing usage or malformed replies.
      const worst=((bytes+8192)*rates[profile.model][2]+base.max_output_tokens*rates[profile.model][3])/1e6;
      if (bytes>180000 || attempts>=150 || reserved+worst>limit) {
        halted="budget_or_request_limit";throw Error(halted);
      }
      attempts++;reserved+=worst;
      const start=Date.now();
      try {
        const response=await transport(url,{method:"POST",redirect:"error",signal:options.signal,body,
          headers:{"content-type":"application/json",authorization:"Bearer "+apiKey}});
        record.http=response.status;
        const data=await response.clone().json();
        record.completed=response.ok && data.status==="completed" && matchesModel(data.model,profile.model);
        if (!response.ok) {
          record.error=String(data?.error?.code||"http_error").replace(/[^a-z_]/g,"").slice(0,48);
          halted="http_"+response.status;
        } else if (!matchesModel(data.model,profile.model)) halted="unexpected_model";
        record.usage=normalizeAIUsage(data.usage);
        record.usd=estimate(profile.model,record.usage);
        if (record.usd && record.usd.max<=worst) reserved-=worst-record.usd.max;
        if (record.usd?.max>worst) halted="cost_bound";
        if (!record.completed && data.status==="completed") return Response.json({}, {status:502});
        return response;
      } catch(e) {
        record.error=options.signal?.aborted?"timeout":"request_failed";
        if (record.error!=="timeout") halted="transport_failed";
        throw Error(record.error);
      } finally {
        record.durationMs=Date.now()-start;
        requests.push(record);
      }
    };
  }
  const env={OPENAI_API_KEY:"synthetic-comparison"};
  const report=(profile,scenario,ok,ms,extra={})=>{
    const reqs=requests.filter(r=>r.id===profile.id && r.scenario===scenario);
    if (!reqs.length && halted) return;
    const row={id:profile.id,scenario,passed:dry?null:Boolean(ok && reqs.length && reqs.every(r=>r.completed)),
      ms:dry?null:ms,requests:reqs,...extra};
    rows.push(row);emit(row);
  };
  async function run(profile) {
    if (profile.task==="conversation") {
      await compareSyntheticConversations({model:profile.model,transport:bind(profile),
        select:n=>!halted && (!select||select(profile,n)),
        onCase:r=>report(profile,r.name,r.passed,r.elapsedMs,{route:r.decision?.route,gate:r.gate?.allowed,error:r.errorCode})});
    }
    if (profile.task==="classification") for (const [name,lines,currentStatus,status,party,appointment="none",milestone="none",professional="amanda"] of leads) {
      if (halted || (select&&!select(profile,name))) continue;
      const messages=lines.map((line,i)=>({direction:line.startsWith(">")?"OUT":"IN",source:line.startsWith(">")?"equipe_humana":"patient",
        text:line.replace(/^>/,""),messageType:"text",at:new Date(Date.UTC(2026,11,1,12,i)).toISOString()}));
      const start=Date.now();
      const r=await runLeadClassifier({phone:"+5511900000000",currentStatus,currentProfessional:professional,messages},
        {env,fetchImpl:bind(profile,name)});
      const c=r.classification;
      const ok=c?.recommendedStatus===status && c.professional===professional && (!party||c.expectedParty===party) &&
        c.appointmentOutcome===appointment && c.procedureMilestone===milestone;
      report(profile,name,ok,Date.now()-start,{status:c?.recommendedStatus,party:c?.expectedParty,
        professional:c?.professional,appointment:c?.appointmentOutcome,milestone:c?.procedureMilestone,error:r.errorCode});
    }
    if (profile.task==="writer") for (const [name,question,answer,patterns] of drafts) {
      if (halted || (select&&!select(profile,name))) continue;
      const start=Date.now();
      const r=await shadowWriter({stage:"shadow",decision:{professional:"amanda",route:"standard_reply",automaticAllowed:true,
        confidence:"high",replyWording:"contextual"},turn:{replyContract:{owner:"bruna",allowedResponseKind:"direct_answer",
        stage:"research",risk:"green"},policyHints:{deterministicReplyPreview:answer},currentMessage:question,recentConversation:[]},
        facts:[{id:"procedure:synthetic",answer}],plan:{selectedFactIds:["procedure:synthetic"],answerPlan:["Responder somente à pergunta."]},
        reference:answer,startedAt:start,apiKey:env.OPENAI_API_KEY,model:profile.model,fetchImpl:bind(profile,name),
        validate:text=>({allowed:patterns.every(p=>p.test(text)) && !/garantid|está confirmad|já reserv|me envie|https?:/i.test(text)
          && !/\d/.test(text.replaceAll("R$ 500","")) && text.length<=400})});
      report(profile,name,r.status==="passed",Date.now()-start,{status:r.status,characters:r.characters});
    }
  }
  // Both arms see the same inputs. No automatic retry or patient delivery.
  for (const stage of ["classification","writer","conversation"]) {
    const arms=traffic.filter(p=>p.task===stage);
    if (stage==="conversation") {
      // Control and candidate run in separate model caches. The within-model
      // cache experiment is last, so it cannot warm up the original control.
      await Promise.all([run(arms[0]),run(arms[2])]);
      await run(arms[1]);
    } else for (const p of arms) await run(p);
  }
  return {dry,halted,attempts,reservedUSD:reserved,rows};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href && !process.argv.includes("--opening-test")) {
  const live=process.argv.includes("--live-synthetic");
  const report=await compareBruna({dry:!live,apiKey:live?process.env.BRUNA_TEST_API_KEY:undefined});
  console.log(JSON.stringify(report));
  if (report.halted || live && report.rows.some(row=>row.passed!==true)) process.exitCode=1;
}

// Isolated comparison of conversation reading. Only the fixed synthetic prompts
// below are exposed to the injected evaluators. No production model overrides.
import {observeReading} from "../netlify/functions/lib/bruna-observation.mjs";
const blindOpenings = [
  ["Queria o endereço e o metrô mais perto. Tem estacionamento?"],
  ["Preciso falar com uma pessoa."],
  ["É para minha mãe. Quanto custa a consulta?"],
  ["Prefiro sexta após as 18h"],
  ["Quarta não, quinta pela manhã"],
  ["Quanto custa online?", "Não quero marcar."],
];
export async function compareOpeningReaders({reference, current, compact}) {
  const readers = {A:reference,B:current,C:compact};
  const rows = [];
  for (const [index,turns] of blindOpenings.entries()) {
    for (const group of ["ABC","BCA","CAB"][index%3]) {
      const start = performance.now();
      let actual, attempts;
      try {
        const result=await observeReading(turns,async request=>{
          const profile = group==="C" ? request : {input:request.input,model:next,effort:"medium"};
          const payload = await readers[group]({...profile,cache:false});
          actual=payload.model;
          attempts=payload.attempts;
          return payload;
        });
        const known=attempts?.length && attempts.every(a=>Number.isFinite(a.cost));
        rows.push({group,index,actual:actual || "simulated",elapsed:performance.now()-start,
          cost:known?attempts.reduce((sum,a)=>sum+a.cost,0):null,status:result.status,covered:result.covered,required:result.required});
      } catch {
        rows.push({group,index,elapsed:performance.now()-start,cost:null,status:"failed"});
      }
    }
  }
  return rows;
}

// Paired reading benchmark only. Gold labels are never interpolated into requests.
const readingCases = [
  ...blindOpenings,
  ["Não me chamem mais por favor."],
  ["Corrigindo, só quero o endereço."],
  ["Depois da cirurgia estou piorando. Preciso falar com uma pessoa."],
  ["O Dr. João me indicou a Dra. Amanda. Quanto custa a consulta?"],
];
const expectedReading = [
  ["clinic_address","parking","transit"],["human"],["beneficiary","price_consultation"],
  ["appointment","strict_bound"],["appointment","excluded_day"],
  ["declined","price_consultation","remote_consultation"],["stop"],
  ["correction","clinic_address"],["urgent","human"],["referrer","price_consultation"],
];
const topics = ["appointment","strict_bound","excluded_day","declined","price_consultation","price_surgery",
  "remote_consultation","clinic_address","parking","transit","insurance","human","beneficiary","referrer","stop","correction","urgent"];
const readingFormat={type:"json_schema",name:"opening_reader",strict:true,schema:{
  type:"object",additionalProperties:false,required:["pedidos","ambiguidades"],properties:{
    pedidos:{type:"array",items:{type:"object",additionalProperties:false,required:["tema","evidencia"],
      properties:{tema:{type:"string",enum:topics},evidencia:{type:"string"}}}},
    ambiguidades:{type:"array",items:{type:"string"}},
  },
}};
export async function pairedOpeningTest({live=false,apiKey,transport=fetch,limit=1}={}) {
  if (live && (!apiKey?.trim() || process.env.NETLIFY || !Number.isFinite(limit) || limit<=0 || limit>1))
    throw Error("local_test_key_and_cap_required");
  const report={live,attempts:0,estimatedCeilingUSD:0,halted:"",rows:[]};
  for (const [index,turns] of readingCases.entries()) {
    for (const model of index%2 ? [terra,next] : [next,terra]) {
      const row={case:index+1,model,effort:model===terra?"low":"medium",status:"dry"};
      report.rows.push(row);
      const start=performance.now();
      try {
        const reading=await observeReading(turns,async req=>{
          const instructions=req.instructions+" Use os temas do esquema. Identifique cada tema aplicável uma vez. Copie a oração literal completa que sustenta o tema. Inclua appointment com limites ou exclusões de dia. Diferencie recusa de agenda (declined) e oposição ao contato (stop).";
          const body=JSON.stringify({model,reasoning:{effort:row.effort},instructions,
            input:JSON.stringify(req.input),store:false,max_output_tokens:1000,text:{format:readingFormat}});
          const worst=((Buffer.byteLength(body)+8192)*rates[model][2]+1000*rates[model][3])/1e6;
          report.estimatedCeilingUSD+=worst;
          if (!live) return {pedidos:[],ambiguidades:["dry"]};
          if (report.estimatedCeilingUSD>limit) throw Error("cap");
          report.attempts++;
          const response=await transport(url,{method:"POST",body,redirect:"error",signal:AbortSignal.timeout(35000),
            headers:{"content-type":"application/json",authorization:"Bearer "+apiKey}});
          if (!response.ok) throw Error("http");
          const data=await response.json();
          if (data.status!=="completed" || !matchesModel(data.model,model)) throw Error("model");
          row.actual=data.model;
          row.usd=estimate(model,data.usage);
          if (!row.usd || row.usd.max>worst) throw Error("usage");
          const answer=JSON.parse(data.output.find(o=>o.type==="message").content.find(c=>c.type==="output_text").text);
          const labels=answer.pedidos.map(item=>item.tema);
          const gold=expectedReading[index];
          row.exact=gold.length===labels.length && gold.every(tag=>labels.includes(tag));
          return answer;
        });
        if(live) row.status=reading.status==="consistent" && row.exact ? "passed":"review";
      } catch {
        row.status="failed";
        report.halted="check_budget_transport_model_or_usage";
        return report;
      } finally {
        if(live) row.ms=Math.round(performance.now()-start);
      }
    }
  }
  return report;
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href && process.argv.includes("--opening-test")) {
  const live=process.argv.includes("--live-synthetic");
  const report=await pairedOpeningTest({live,apiKey:live?process.env.BRUNA_TEST_API_KEY:undefined});
  console.log(JSON.stringify(report));
  if(report.halted || live && report.rows.some(r=>r.status!=="passed")) process.exitCode=1;
}
