import test from "node:test";
import assert from "node:assert/strict";
import {compareBruna,estimate} from "./compare-bruna-models.mjs";
import {normalizeAIUsage,summarizeAIExecution} from "../netlify/functions/lib/ai-usage.mjs";
import {prepareBrunaRequest,sendBrunaResponse} from "../netlify/functions/lib/bruna-response-transport.mjs";

test("paired fixed synthetic scenarios use identical instructions and user data, without network by default",async()=>{
  const r=await compareBruna({transport:()=>{assert.fail("network forbidden")}});
  assert.equal(r.attempts,0);assert.equal(r.reservedUSD,0);assert.equal(r.rows.length,121);
  assert.ok(r.rows.every(x=>x.passed===null && x.requests.length===1 && x.requests[0].dry));
  for(const [name,n] of [["classification",8],["writer",6],["conversation",31]]) {
    const samples=r.rows.filter(x=>x.id.startsWith(name));
    const control=samples.filter(x=>x.id.endsWith("current"));
    assert.equal(control.length,n);
    for(const sample of control) {
      const arms=samples.filter(x=>x.scenario===sample.scenario);
      assert.equal(arms.length,name==="conversation"?3:2);
      assert.equal(new Set(arms.map(x=>x.requests[0].hash)).size,1,sample.scenario);
    }
  }
});

test("cache boundary includes only instructions, never a turn, history, correction or identifier",async()=>{
  for(const name of ["liv_whatsapp_shadow_decision","liv_lead_classification"]) {
    const base={store:false,model:"gpt-6.1-sol",reasoning:{effort:"medium"},max_output_tokens:4096,
      safety_identifier:"test-only",instructions:"Regras fixas.\nSegunda linha.",text:{format:{name,strict:true}},
      input:JSON.stringify({currentMessage:"Teste A",fullConversation:["Teste B"],continuityRevision:{previousDraft:"temporary"}})};
    const updated=prepareBrunaRequest(base,"instructions");
    assert.deepEqual(updated.prompt_cache_options,{mode:"explicit"});
    assert.equal(updated.input[0].role,"developer");
    assert.deepEqual(updated.input[0].content,[{type:"input_text",text:base.instructions,prompt_cache_breakpoint:{mode:"explicit"}}]);
    assert.deepEqual(updated.input[1],{role:"user",content:[{type:"input_text",text:base.input}]});
    const {input,instructions,...same}=base;
    for(const k of Object.keys(same)) assert.deepEqual(updated[k],base[k]);
    assert.equal(updated.instructions,undefined);
    assert.equal(prepareBrunaRequest(base,"default"),base);
    const controller=new AbortController();
    let sent=0;
    await sendBrunaResponse("https://api.openai.com/v1/responses",{method:"POST",body:JSON.stringify(base),signal:controller.signal},
      (url,req)=>{sent++;assert.equal(req.signal,controller.signal);assert.equal(req.redirect,"error");assert.deepEqual(JSON.parse(req.body),updated)});
    assert.equal(sent,1);
  }
  assert.throws(()=>sendBrunaResponse("https://example.invalid",{},()=>{}),/unexpected/);
  for(const name of ["scheduled_followup_context_review","knowledge_proposal","other"]) {
    const base={input:"{}",instructions:"fixed",text:{format:{name}}};
    assert.equal(prepareBrunaRequest(base),base);
  }
});

test("read, write and reasoning charges are not counted twice; unknowns keep an interval",()=>{
  const u={input_tokens:1000,output_tokens:100,total_tokens:1100,
    input_tokens_details:{cached_tokens:400,cache_write_tokens:500,private:"secret"},
    output_tokens_details:{reasoning_tokens:80}};
  const rates=estimate("gpt-6.1-sol",u);
  assert.equal(rates.min,0.00249);assert.equal(rates.min,rates.max);
  assert.equal(estimate("gpt-6.1-terra",u).max,rates.max/2);
  assert.deepEqual(estimate("gpt-6.2-sol",u),rates);
  assert.equal(estimate("gpt-6.2-sol",null),null);
  assert.equal(estimate("gpt-6.2-sol",{...u,input_tokens:1}),null);
  const uncertain=estimate("gpt-6.2-sol",{...u,input_tokens_details:{cached_tokens:400}});
  assert.ok(uncertain.min<rates.min && uncertain.max>rates.max);
  assert.equal(normalizeAIUsage(u).input_tokens_details.private,undefined);
  const a={stage:"initial",outcome:"completed",usage:u};
  const execution=summarizeAIExecution([a,a]);
  assert.deepEqual(execution.knownUsage.input_tokens_details,{cached_tokens:800,cache_write_tokens:1000});
  assert.equal(execution.knownUsage.output_tokens_details.reasoning_tokens,160);
});

test("no live run without explicit key, hard cap, no automatic retries or provider content in the report",async()=>{
  const apiKey="separate-test-key";
  await assert.rejects(compareBruna({dry:false}),/cap_required/);
  await assert.rejects(compareBruna({dry:false,apiKey,limit:6}),/cap_required/);
  let calls=0;
  const transport=async(url,o)=>{
    calls++;assert.equal(url,"https://api.openai.com/v1/responses");assert.equal(o.redirect,"error");
    assert.equal(JSON.parse(o.body).store,false);
    return Response.json({error:{message:apiKey,code:"unauthorized"}},{status:401});
  };
  const capped=await compareBruna({apiKey,dry:false,limit:0.001,transport});
  assert.equal(capped.halted,"budget_or_request_limit");assert.equal(calls,0);
  const r=await compareBruna({apiKey,dry:false,transport});
  assert.equal(r.halted,"http_401");assert.equal(calls,1);assert.ok(r.reservedUSD>0);
  assert.ok(!JSON.stringify(r).includes(apiKey));
});

import {compareOpeningReaders} from "./compare-bruna-models.mjs";
test("synthetic reader comparison rotates blind arms and never rewards a missing answer or records evidence",async()=>{
  const calls=[];
  const fake=async req=>{
    calls.push(req);
    assert.equal(req.cache,false);
    assert.equal(req.esperado,undefined);
    return {model:"simulated",pedidos:[],ambiguidades:["unknown"],attempts:[{cost:0.01},{cost:0.02}]};
  };
  const rows=await compareOpeningReaders({reference:fake,current:fake,compact:fake});
  assert.equal(rows.length,18);
  assert.equal(calls.length,18);
  assert.deepEqual(rows.slice(0,6).map(r=>r.group),["A","B","C","B","C","A"]);
  assert.ok(rows.every(r=>r.status==="review" && r.cost===0.03));
  assert.ok(rows.every((r,i)=>calls[i].model===(r.group==="C"?"gpt-6.1-terra":"gpt-6.2-sol")));
  assert.doesNotMatch(JSON.stringify(rows),/endere|hor|mãe|sexta/i);
});

import {pairedOpeningTest} from "./compare-bruna-models.mjs";
test("paired reading checks independent labels and rejects missing, false and unrelated evidence",async()=>{
  const gold=[["clinic_address","parking","transit"],["human"],["beneficiary","price_consultation"],
    ["appointment","strict_bound"],["appointment","excluded_day"],["declined","price_consultation","remote_consultation"],
    ["stop"],["correction","clinic_address"],["urgent","human"],["referrer","price_consultation"]];
  let calls=0;
  const transport=async(url,opts)=>{
    const request=JSON.parse(opts.body);
    assert.equal(url,"https://api.openai.com/v1/responses");
    assert.equal(request.store,false);
    const index=Math.floor(calls++/2);
    const evidence=JSON.parse(request.input).join("\n");
    const pedidos=gold[index].map(tema=>({tema,evidencia:evidence}));
    if (calls===2) pedidos.pop();
    if (calls===4) pedidos[0].evidencia="inventada";
    if (calls===6) pedidos[0].evidencia="consulta";
    return Response.json({model:request.model,status:"completed",usage:{input_tokens:300,output_tokens:80,total_tokens:380},
      output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({pedidos,ambiguidades:[]})}]}]});
  };
  const report=await pairedOpeningTest({live:true,transport,apiKey:"synthetic"});
  assert.equal(report.attempts,20);
  assert.equal(report.halted,"");
  assert.deepEqual(report.rows.map((r,i)=>r.status!=="passed"?i:null).filter(i=>i!==null),[1,3,5]);
  assert.doesNotMatch(JSON.stringify(report),/evidencia|João|chamem|inventada/);
});
test("opening test defaults offline and stops before exceeding budget or after model mismatch",async()=>{
  const transport=()=>assert.fail("network");
  const dry=await pairedOpeningTest({transport});
  assert.equal(dry.rows.length,20);
  assert.equal(dry.attempts,0);
  assert.ok(dry.estimatedCeilingUSD>0 && dry.estimatedCeilingUSD<1);
  await assert.rejects(pairedOpeningTest({live:true,transport}),/key/);
  const capped=await pairedOpeningTest({live:true,transport,apiKey:"synthetic",limit:0.001});
  assert.equal(capped.attempts,0);
  assert.ok(capped.halted);
  const wrong=await pairedOpeningTest({live:true,apiKey:"synthetic",transport:async()=>Response.json({model:"other",status:"completed"})});
  assert.equal(wrong.attempts,1);
  assert.ok(wrong.halted);
});
