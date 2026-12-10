import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync,spawn} from 'node:child_process';

assert.equal(process.env.SITE_ID,'c33facb6-eafc-4635-99d6-068bf8707227');
assert.equal(process.env.BRANCH,'bruna-fase4a-modular');
assert.equal(process.env.CONTEXT,'branch-deploy');
assert.ok(process.env.OPENAI_API_KEY,'missing branch credential');
const tree=execFileSync('git',['rev-parse','HEAD:netlify/functions'],{encoding:'utf8'}).trim();
assert.equal(tree,'27a8edf89de69c5873b6d86f845e7e8812795821');
console.log('PRICE_PROOF_TREE='+tree);
const dir='netlify/functions/lib/';
const fixture=fs.readFileSync(dir+'price-holding-webhook.test.mjs','utf8');
const imports=fixture.slice(0,fixture.indexOf("test('fragmented"));
const signed=fixture.slice(fixture.indexOf('function requestFor('),fixture.indexOf('test("a first lifting price question'));
let example=fixture.slice(fixture.indexOf('test("first-contact price deadline'));
function replace(a,b){assert.ok(example.includes(a),a);example=example.replace(a,b);}
replace('OPENAI_API_KEY:"synthetic",','');
replace('  const logs=[]','  const mode=process.env.PRICE_PROBE, network=globalThis.fetch, evidence=[],start=Date.now(); let racing=false; const logs=[]');
replace('      if(options.method.toUpperCase()==="PUT"){',[
  '      if(racing && options.method.toUpperCase()==="GET" && mode==="newer" && key.includes("liv-whatsapp-reply-debounce")) return Response.json({eventId:"newer-event"});',
  '      if(racing && options.method.toUpperCase()==="GET" && mode==="human" && key.includes("/control/")) return Response.json({version:1,status:"human_active"});',
  '      if(options.method.toUpperCase()==="PUT"){'].join('\n'));
replace('coverage:{availableTurns:0,','coverage:{availableTurns:mode==="partial"?1:0,');
replace('returnedTurns:0,omittedTurns:0','returnedTurns:0,omittedTurns:mode==="partial"?1:0');
replace('calls++;return new Promise((_,reject)=>options.signal.addEventListener("abort",()=>reject(options.signal.reason),{once:true}));',[
  'calls++; const began=Date.now(),signal=options.signal, sample={model:JSON.parse(options.body).model}; evidence.push(sample);',
  'try {',
  '  const reply=await network(url,{...options,redirect:"error"}); sample.http=reply.status;',
  '  const payload=await reply.arrayBuffer(); sample.realMs=Date.now()-began;',
  '  if(!reply.ok || mode==="natural")return new Response(payload,{status:reply.status,headers:reply.headers});',
  '  sample.held=true;',
  '  if(!signal.aborted)await new Promise(resolve=>signal.addEventListener("abort",resolve,{once:true}));',
  '  throw signal.reason;',
  '} finally {sample.ms=Date.now()-began; sample.aborted=signal.aborted; racing=true;}'].join('\n'));
replace('sent.push(JSON.parse(options.body));return Response.json({status:"accepted"});','sent.push(JSON.parse(options.body));if(mode==="uncertain")throw Error("synthetic transport uncertainty");return Response.json({status:"accepted"});');
replace('text="Quanto custa o lifting facial?";','text=mode==="mixed"?"Quanto custa o lifting facial e como é a recuperação?":"Quanto custa o lifting facial?";');
replace('  await webhook(requestFor(', '  const dispatch=()=>webhook(requestFor(');
replace('  await Promise.all(pending);','  await dispatch();await Promise.all(pending); const afterFirst=sent.length; if(["replay","uncertain"].includes(mode)){await dispatch();await Promise.all(pending);}');
example=example.slice(0,example.indexOf('  assert.equal(calls,1,logs.join'))+[
  '  const {buildSurgicalPriceSuggestedReply}=await import("./surgical-price-review.mjs");',
  '  const body=buildSurgicalPriceSuggestedReply({procedure:"lifting_facial",currentText:text,directToPatient:true});',
  '  const rows=logs.map(line=>{try{return JSON.parse(line)}catch{return {}}});',
  '  const events=rows.filter(x=>x.source==="approved_price_timeout").map(x=>[x.reason,x.status].filter(Boolean).join("/"));',
  '  const exact=sent.length===1&&sent[0].text?.body===body;',
  '  const timeout=rows.some(x=>x.source==="openai_active_failed"&&x.errorCode==="timeout");',
  '  const info={mode,calls,evidence,afterFirst,sends:sent.length,exact,timeout,events,ms:Date.now()-start};',
  '  process.stdout.write("PRICE_CASE="+JSON.stringify(info)+"\\n");',
  '  assert.ok(evidence.length>0 && evidence.every(x=>x.http===200 || (!x.http&&x.aborted)));',
  '  if(mode==="natural"){assert.ok(exact);return;}',
  '  assert.ok(timeout);',
  '  if(["replay","uncertain"].includes(mode)){assert.ok(exact&&afterFirst===1&&events.includes("selected"));assert.ok(events.includes(mode==="uncertain"?"delivery_result/failed":"delivery_result/completed"));}',
  '  else {assert.equal(sent.length,0); if(["mixed","partial"].includes(mode))assert.ok(!events.includes("selected"));}',
  '});'].join('\n');
const tmp=dir+'branch-price-evidence.test.mjs';
fs.writeFileSync(tmp,imports+signed+example);
async function run(args,mode) {
  const child=spawn(process.execPath,args,{env:{PATH:process.env.PATH,HOME:'/tmp',NODE_ENV:'test',PRICE_PROBE:mode,...(mode==='guards'?{}:{OPENAI_API_KEY:process.env.OPENAI_API_KEY})}});
  let output='';
  child.stdout.on('data',data=>output+=data);child.stderr.on('data',()=>{});
  const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve)});
  for(const line of output.split('\n')){
    if(line.includes('PRICE_CASE='))console.log(line.slice(line.indexOf('PRICE_CASE=')));
    if(mode==='guards'&&/(?:tests|pass|fail) \d+$/.test(line))console.log('PRICE_GUARDS '+line.trim());
  }
  console.log('PRICE_RESULT='+JSON.stringify({mode,code}));
  return code===0;
}
let ok=true;
try{
  for(const pair of [['natural','replay'],['newer','human'],['partial','mixed'],['uncertain','guards']]){
    const results=await Promise.all(pair.map(mode=>run(mode==='guards'?['--test',dir+'approved-price-timeout.test.mjs',dir+'outbound-reply-gate.test.mjs']:['--test',tmp],mode)));
    ok=ok&&results.every(Boolean);
  }
}finally{fs.unlinkSync(tmp);}
console.log('PRICE_END='+JSON.stringify({ok}));
process.exitCode=ok?0:1;
