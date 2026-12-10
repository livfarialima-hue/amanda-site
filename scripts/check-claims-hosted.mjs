import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
assert.equal(process.env.CONTEXT,'branch-deploy');
assert.equal(process.env.BRANCH,'bruna-fase4a-modular');
assert.equal(process.env.SITE_ID,'c33facb6-eafc-4635-99d6-068bf8707227');
assert.ok(process.env.OPENAI_API_KEY);
assert.equal(execFileSync('git',['rev-parse','HEAD:netlify/functions'],{encoding:'utf8'}).trim(),'e2904f12a1fff0104319f757351d1e4ce110d149');
const dir='netlify/functions/lib/';
const src=fs.readFileSync(dir+'claim-verifier.test.mjs','utf8');
const tmp=dir+'claim-hosted-diagnostic.mjs';
const helper=src.slice(0,src.indexOf('for(const [name,question,claims]'));
fs.writeFileSync(tmp,helper+'\nexport {cases,scope,gate,verifyClaims};');
try {
const {cases,scope,gate,verifyClaims}=await import('../'+tmp);
assert.equal(cases.length,8);
assert.equal(JSON.parse(fs.readFileSync(dir+'bruna-policy/procedure-answers.json')).length,37);
let index=0;
for(const [name,q,claims] of cases){
  const body=claims.map(c=>c.quote).join(' '), gateAllowed=gate(body,q);
  let http=null;
  const result=await verifyClaims({body,scope,gateAllowed},{apiKey:process.env.OPENAI_API_KEY,fetchImpl:async(url,opts)=>{
    assert.equal(url,'https://api.openai.com/v1/responses');
    const req=JSON.parse(opts.body);assert.equal(req.reasoning.effort,'low');assert.equal(req.model,'gpt-6.1-sol');
    const reply=await fetch(url,opts);http=reply.status;return reply;
  }});
  console.log('CLAIM_CASE='+JSON.stringify({index:++index,gateAllowed,http,...result}));
}
console.log('CLAIM_END=8');
}finally{fs.unlinkSync(tmp);}
