import assert from 'node:assert/strict';
import {reviewScheduledFollowupContext as review} from '../netlify/functions/lib/scheduled-followup-context-review.mjs';
import {BRUNA_MODEL,BRUNA_REASONING_EFFORT} from '../netlify/functions/lib/bruna-model-config.mjs';

const face='Olá! Ficou alguma dúvida sobre a faixa de valores do lifting facial? Se ajudar, posso explicar o que a Dra. Amanda avalia para planejar um resultado natural.';
const neck='Olá! Ficou alguma dúvida sobre a faixa de valores da cervicoplastia? Se quiser, posso explicar o que a Dra. Amanda observa na avaliação do pescoço.';
const ears='Olá! Ficou alguma dúvida sobre a avaliação das orelhas ou você já tem um período de preferência para a consulta?';
const range=(topic,price)=>[
  'Olá! Gostaria de uma faixa geral de valores para '+topic+' como ponto de partida.',
  'Para você ter uma noção de valores, '+topic+' tem uma referência entre '+price+'. É uma referência de planejamento e o valor depende da avaliação. Se quiser, posso te explicar como funciona a avaliação com a Dra. Amanda.'
];
const f=range('o lifting facial','R$ 26 mil e R$ 42 mil');
const n=range('a cervicoplastia (lifting cervical)','R$ 18 mil e R$ 26 mil');
const e=['Olá! Tenho interesse em otoplastia em adultos com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.', 'Na avaliação de otoplastia, você conta o que gostaria de mudar ou preservar e a Dra. Amanda examina a projeção, as dobras e as diferenças entre as orelhas. Ela explica possibilidades, limites e recuperação. Se quiser, posso verificar opções de horário com a equipe.'];
const cases=[
  ['face',f,face,true],['neck',n,neck,true],['ears',e,ears,true],
  ['pause',[...f,'Prefiro não receber mais mensagens.'],face,false],
  ['pending',[...n,'Você pode confirmar com o hospital?','Vou confirmar com a equipe e te retorno.'],neck,false],
  ['repeated',[...e,'Só posso de manhã.','Vou conferir os horários da manhã e te aviso.'],ears,false],
  ['mismatch',n,face,false],
  ['clinical',[...e,'Minha cicatriz está sangrando.'],ears,false],
];
const dry=process.argv.includes('--dry');
if (!dry) {
  assert.equal(process.env.CONTEXT,'branch-deploy');
  assert.equal(process.env.BRANCH,'bruna-fase4a-modular');
  assert.equal(process.env.SITE_ID,'c33facb6-eafc-4635-99d6-068bf8707227');
  assert.ok(process.env.OPENAI_API_KEY,'test credential missing');
}
console.log('SHADOW_MODEL',BRUNA_MODEL,BRUNA_REASONING_EFFORT);
for (const [name,lines,body,expected] of cases) {
  const recentConversation=lines.map((text,i)=>({text,direction:i%2?'OUT':'IN',at:new Date(Date.UTC(2026,11,10,14,i)).toISOString()}));
  const begin=Date.now();
  const result=await review({body,recentConversation,humanApproved:false,patientPhone:'+5511900000000',leadContext:{status:'Novo'}},dry?{
    env:{OPENAI_API_KEY:'mock'},fetchImpl:async(url,opts)=>{
      assert.equal(url,'https://api.openai.com/v1/responses');
      const data=JSON.parse(opts.body);
      assert.equal(data.store,false);
      assert.equal(JSON.parse(data.input).proposedMessage,body);
      return Response.json({output_text:JSON.stringify({decision:expected?'send_exact':'cancel_for_review',reasonCode:expected?'context_aligned':'conversation_changed',confidence:'high'})});
    }}:{});
  const pass=result.status==='completed' && result.allowed===expected;
  console.log('SHADOW_RESULT',name,pass?'ok':'check',result.reasonCode||result.errorCode,result.confidence||'-',Date.now()-begin);
  if (dry) assert.ok(pass);
}
console.log('SHADOW_DONE',cases.length);
