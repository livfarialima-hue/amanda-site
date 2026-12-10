import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync,execFileSync} from 'node:child_process';
assert.equal(process.env.SITE_ID,'c33facb6-eafc-4635-99d6-068bf8707227');
assert.equal(process.env.BRANCH,'bruna-fase4a-modular');
assert.equal(process.env.CONTEXT,'branch-deploy');
assert.ok(process.env.OPENAI_API_KEY);
const root='netlify/functions/lib/';
const expectedTree='3e5f20567af26b5322a909fd26a445b0665863a1';
assert.equal(execFileSync('git',['rev-parse','HEAD:netlify/functions'],{encoding:'utf8'}).trim(),expectedTree);
assert.equal(JSON.parse(fs.readFileSync(root+'bruna-policy/manifest.json')).writerStage,'shadow');
assert.equal(JSON.parse(fs.readFileSync(root+'bruna-policy/procedure-answers.json')).length,37);
const common=`
import {runOpenAIShadow} from './openai-shadow.mjs';
const networkFetch=globalThis.fetch, key=process.env.OPENAI_API_KEY;
const note=(event,fields)=>process.stdout.write('BENCH5 '+JSON.stringify({event,...fields})+'\\n');
const real=async(url,opts)=>{
  assert.equal(url,'https://api.openai.com/v1/responses');
  const request=JSON.parse(opts.body), input=JSON.parse(request.input);
  const res=await networkFetch(url,{...opts,headers:{'content-type':'application/json',authorization:'Bearer '+key}});
  const data=await res.clone().json();
  if (!res.ok) note('provider_error',{status:res.status, code:/^[a-z_]{1,64}$/.test(data.error?.code) ? data.error.code : 'unknown',type:/^[a-z_]{1,64}$/.test(data.error?.type) ? data.error.type : 'unknown'});
  note('model',{model:data.model,status:res.status,scope:input.procedureContext,source:input.policyHints?.deterministicReplyCode,preview:input.policyHints?.deterministicReplyPreview,facts:input.approvedClinicalFacts?.topics});
  const output=data.output?.flatMap(x=>x.content||[]).find(x=>x.type==="output_text")?.text||data.output_text;
  if(output){try{const decision=JSON.parse(output);note("draft",{route:decision.route,code:decision.replyCode,body:decision.suggestedReply})}catch{}}
  return res;
};
globalThis.fetch=async()=>{throw Error('unexpected external request')};
`;
let direct=fs.readFileSync(root+'price-holding-webhook.test.mjs','utf8');
direct=common+direct.replaceAll("const data=JSON.parse(options.body);","if(url==='https://api.openai.com/v1/responses'){modelCalls++;return real(url,options)} const data=JSON.parse(options.body);").replaceAll("const data = JSON.parse(options.body);","if(url==='https://api.openai.com/v1/responses')return real(url,options); const data = JSON.parse(options.body);");
direct=direct.replaceAll('sent.push(data);',"note('out',{body:data.text?.body,template:!!data.template});sent.push(data);");
let resume=fs.readFileSync(root+'human-resume-processor.test.mjs','utf8').replace('import { processHumanResumeJob }','import { processHumanResumeJob as processJob }');
resume=common+resume+`
async function processHumanResumeJob(job,deps){
  const result=await processJob(job,{...deps,runOpenAIShadowImpl:async(input,options)=>{const response=await runOpenAIShadow(input,{
    ...options,env:{...options.env,OPENAI_API_KEY:key},fetchImpl:real,getDurableConversationContextImpl:deps.getDurableConversationContextImpl,
    logImpl:()=>{}
  }); await deps.runOpenAIShadowImpl(input); return response; }});
  note('resume',{status:result.status,reason:result.reason,sent:deps.patientMessages.map(x=>x.body),alerts:deps.alerts.length});
  return result;
}`;
for(const [name,content,pattern] of [
  ['direct',direct,'webhook preserves the whole text/photo/price turn: (photo_price_complete|composed_photo_price_complete)$|webhook keeps technique explanation beside an approved price'],
  ['resume',resume,'a resumed price answer preserves other questions and price safety: (explanation|recovery)$|resumed teleconsultation price uses the approved bundle|resumption uses the latest patient procedure throughout: latest_cervical$']
]){
  const file=root+'bench5-'+name+'.test.mjs';
  fs.writeFileSync(file,content);
  const child=spawnSync(process.execPath,['--test','--test-name-pattern='+pattern,file],{encoding:'utf8',env:{PATH:process.env.PATH,HOME:'/tmp',NODE_ENV:'test',OPENAI_API_KEY:process.env.OPENAI_API_KEY}});
  for(const line of child.stdout.split('\n'))if(/AssertionError|delivery_failed|BENCH5|[✔✖]|ℹ (tests|pass|fail)|# (pass|fail)|^(?:not )?ok /.test(line)) console.log(line);
  console.log('BENCH5_RUN='+name+' code='+child.status);
}
console.log('BENCH5_END');
