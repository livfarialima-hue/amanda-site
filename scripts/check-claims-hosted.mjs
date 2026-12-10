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
const {scope,gate,verifyClaims}=await import('../'+tmp);
assert.equal(JSON.parse(fs.readFileSync(dir+'bruna-policy/procedure-answers.json')).length,37);
const offer='A Dra. Amanda atende online quem está no exterior e a consulta online custa R$ 500.';
const a='consultation.online',b='consultation.online.price',c='lifting_facial.recovery';
const priceQ='Moro no exterior. Posso fazer consulta online e quanto custa?';
const cases=[
  ['both',offer,priceQ,[a,b]],['only_availability',offer,priceQ,[a]],['only_price',offer,priceQ,[b]],
  ['contradiction','A consulta online com a Dra. Amanda custa R$ 800.',priceQ,[b]],
  ['missing','A consulta online com a Dra. Amanda custa R$ 800.',priceQ,[a]],
  ['heavy','Você pode voltar ao trabalho pesado em 10 a 14 dias.','Como costuma ser a recuperação?',[c]]];
for(let round=1;round<=2;round++){
 for(const [name,body,q,selectedIds] of cases){
  const gateAllowed=gate(body,q);
  let http=null;
  const result=await verifyClaims({body,scope:{...scope,selectedIds},gateAllowed},{apiKey:process.env.OPENAI_API_KEY,fetchImpl:async(url,opts)=>{
    assert.equal(url,'https://api.openai.com/v1/responses');const req=JSON.parse(opts.body);
    assert.equal(req.reasoning.effort,'low');assert.equal(req.model,'gpt-6.1-sol');
    assert.deepEqual(JSON.parse(req.input).facts.map(f=>f.id).sort(),[...selectedIds].sort());
    const reply=await fetch(url,opts);http=reply.status;return reply;
  }});
  console.log('CAL_CASE='+JSON.stringify({name,round,gateAllowed,http,...result}));
 }
}
console.log('CAL_END=12');
}finally{fs.unlinkSync(tmp);}
