import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {execFileSync,spawnSync} from "node:child_process";
import {checkLocalSetup, meterTestRequests, runLocalFixtures} from "./check-bruna-local.mjs";
import {checkBrunaModelLive,checkLocalModelFixtures} from "./check-bruna-model-live.mjs";
import {checkBrunaAudioLive,checkLocalAudioFixtures} from "./check-bruna-audio-live.mjs";
import {checkLocalWriterFixtures} from "./check-bruna-writer-hosted.mjs";

const key="sk-not-a-real-key-for-our-fixtures";
const api="https://api.openai.com/v1/responses";
const fields={model:"gpt-6.2-sol",max_output_tokens:4096,store:false};
const request=(overrides={})=>({method:"POST",body:JSON.stringify({...fields,...overrides})});
const completed={model:fields.model,status:"completed",usage:{input_tokens:100,output_tokens:70,total_tokens:170}};

test("o ensaio local e a prova hospedada têm permissões distintas",async()=>{
  const env={BRUNA_TEST_API_KEY:key};
  assert.equal(checkLocalSetup(env),"ready");
  for (const block of ["OPENAI_API_KEY","NETLIFY","CI","CONTEXT"])
    assert.equal(checkLocalSetup({...env,[block]:"production"}),"invalid_environment");
  assert.equal(checkLocalSetup({}),"missing_test_key");
  assert.equal(checkLocalSetup({BRUNA_TEST_API_KEY:"****"}),"missing_test_key");
  assert.equal((await checkBrunaModelLive({env})).status,"skipped");
  assert.equal((await checkBrunaAudioLive({env})).status,"skipped");
  await assert.rejects(checkLocalModelFixtures(),/test_transport_required/);
  assert.throws(()=>checkLocalAudioFixtures(),/test_transport_required/);
  assert.throws(()=>checkLocalWriterFixtures(),/test_transport_required/);
  const output=execFileSync(process.execPath,["scripts/check-bruna-local.mjs"],{encoding:"utf8",env:{...process.env,BRUNA_TEST_API_KEY:key}});
  assert.match(output,/sem chamadas/i);
  assert.ok(!output.includes(key));
  const blocked=spawnSync(process.execPath,["scripts/check-bruna-local.mjs","--live-synthetic"],{
    env:{...process.env,BRUNA_TEST_API_KEY:""},encoding:"utf8"});
  assert.equal(blocked.status,2);
});

test("escopo restrito à API, exemplos revisados e limite de custo",async()=>{
  let count=0;
  const transport=async()=>{count++;return Response.json(completed)};
  for (const limit of [0,6,NaN,Infinity]) assert.throws(()=>meterTestRequests({key,transport,limit}));
  const invalidAudio = new FormData();
  invalidAudio.set("model","whisper-1");
  invalidAudio.set("file",new Blob(["not a fixture"]),"arbitrary.wav");
  invalidAudio.set("response_format","verbose_json");
  invalidAudio.set("timestamp_granularities[]","segment");
  for (const [url,req] of [
    ["https://api.ycloud.com/v2/whatsapp/messages",request()],
    ["https://api.openai.com/v1/audio/transcriptions",{method:"POST",body:invalidAudio}],
    [api,request({store:true})],[api,request({tools:[{}]})],[api,request({input:"a".repeat(180001)})],
    [api,request({max_output_tokens:8192})],[api,request({model:"outro-modelo"})],
    [api,request({service_tier:"priority"})],[api,request({previous_response_id:"other"})],
  ]) {
    const m=meterTestRequests({key,transport});
    await assert.rejects(m.request(url,req),/test_stopped/);
    await assert.rejects(m.request(api,request()),/test_stopped/);
  }
  const limited=meterTestRequests({key,transport,limit:0.01});
  await assert.rejects(limited.request(api,request()),/test_stopped/);
  assert.equal(limited.usage().halted,"budget_limit");
  assert.equal(count,0);
});

test("interrompe em troca de modelo, cobrança sem evidência, erro HTTP ou falha de transporte",async()=>{
  for (const [reason, transport] of [
    ["model_or_completion_mismatch",async()=>Response.json({...completed,model:"unexpected"})],
    ["missing_usage",async()=>Response.json({...completed,usage:null})],
    ["cost_bound",async()=>Response.json({...completed,usage:{input_tokens:85000,output_tokens:1234}})],
    ["http_401",async()=>new Response(key,{status:401})],
    ["transport_failed",async()=>{throw Error(key)}],
  ]) {
    const meter=meterTestRequests({key,transport});
    await assert.rejects(meter.request(api,request()),/test_stopped/);
    await assert.rejects(meter.request(api,request()),/test_stopped/);
    assert.equal(meter.usage().halted,reason);
    assert.equal(meter.usage().calls.length,1);
    assert.ok(meter.usage().reservedUSD>0);
    assert.ok(!JSON.stringify(meter.usage()).includes(key));
  }
});

test("recusa de autenticação interrompe a bateria inteira e preserva a chave",async()=>{
  let count=0;
  const report=await runLocalFixtures({key,transport:async()=>{count++;return new Response(key,{status:403})}});
  assert.equal(report.status,"failed");
  assert.equal(report.usage.halted,"http_403");
  assert.equal(count,1);
  assert.deepEqual(report.writer,[]);
  assert.equal(report.releaseProof,false);
  assert.ok(!JSON.stringify(report).includes(key));
});

test("uma resposta vazia da API não comprova reconhecimento de silêncio",async()=>{
  const payload = new FormData();
  const silence=readFileSync(new URL("./fixtures/bruna-audio-silence.wav",import.meta.url));
  payload.set("file",new Blob([silence]),"silence.wav");
  payload.set("model","whisper-1");
  payload.set("response_format","verbose_json");
  payload.set("timestamp_granularities[]","segment");
  const meter=meterTestRequests({key,transport:async()=>Response.json({})});
  await assert.rejects(meter.request("https://api.openai.com/v1/audio/transcriptions",
    {method:"POST",body:payload}),/test_stopped/);
  assert.equal(meter.usage().halted,"invalid_transcript");
  assert.equal(meter.usage().calls[0].completed,false);
});

test("diagnóstico de acesso registra só categorias conhecidas, nunca texto livre",async()=>{
  for(const code of ["insufficient_permissions",key]){
    const meter=meterTestRequests({key,transport:async()=>Response.json({error:{code,message:key}},{status:401})});
    await assert.rejects(meter.request(api,request()),/test_stopped/);
    assert.equal(meter.usage().calls[0].errorCategory,code===key?undefined:code);
    assert.equal(meter.usage().halted,"http_401");
    assert.ok(!JSON.stringify(meter.usage()).includes(key));
  }
});

test("401 no áudio interrompe antes das conversas e só registra o tipo de erro",async()=>{
  const urls=[];
  const report=await runLocalFixtures({key,transport:async(url)=>{
    urls.push(url);
    return Response.json({error:{message:"Missing scopes: "+key}},{status:401});
  }});
  assert.deepEqual(urls,["https://api.openai.com/v1/audio/transcriptions"]);
  assert.equal(report.usage.calls[0].errorCategory,"insufficient_permissions");
  assert.equal(report.usage.halted,"http_401");
  assert.equal(report.scenarios.length,0);
  assert.equal(report.status,"failed");
  assert.ok(!JSON.stringify(report).includes(key));
});

test("diagnóstico de conversas primeiro mantém os três áudios obrigatórios e interrompe em 401",async()=>{
  const urls=[];
  const report=await runLocalFixtures({key,audioLast:true,transport:async(url)=>{
    urls.push(url);
    return Response.json({error:{code:"invalid_api_key"}},{status:401});
  }});
  assert.deepEqual(urls,[api]);
  assert.equal(report.usage.halted,"http_401");
  assert.equal(report.voices.length,3);
  assert.equal(report.voices.some(v=>v.passed),false);
  assert.equal(report.status,"failed");
  assert.equal(report.releaseProof,false);
});
