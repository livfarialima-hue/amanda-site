import assert from 'node:assert/strict';
import { runOpenAIShadow } from '../netlify/functions/lib/openai-shadow.mjs';
import { buildOperationalLogRecord } from '../netlify/functions/lib/operational-log.mjs';

assert.equal(process.env.CONTEXT, 'branch-deploy');
assert.equal(process.env.BRANCH, 'bruna-fase4a-modular');
assert.equal(process.env.SITE_ID, 'c33facb6-eafc-4635-99d6-068bf8707227');
assert.ok(process.env.OPENAI_API_KEY);
const env = {OPENAI_API_KEY:process.env.OPENAI_API_KEY,BRUNA_CONVERSION_EXPERIENCE_V1:'enabled',CONTEXT:'production'};
const cases = [
  ['preparo','unknown','O que devo levar para a primeira consulta?'],
  ['lifting','lifting_facial','Em termos gerais, o que o lifting facial procura melhorar?'],
  ['preparo_exames','unknown','Na minha primeira avaliação, vale levar os exames anteriores e uma lista de medicamentos?'],
];
for (const [index,[name,procedure,text]] of cases.entries()) {
  for (const mode of index % 2 ? ['shadow','off'] : ['off','shadow']) {
    const start = Date.now();
    let task, report, decisionUsage, writerStart;
    const result = await runOpenAIShadow({phone:'+5511900000000',professional:'amanda',procedure,text,
      recentConversation:[{role:'assistant',source:'bruna',text:'Que dúvida você gostaria de esclarecer sobre a avaliação?'}],
      priorInteractionKnown:true,patientRelationship:{knownPatient:false,state:'unknown'},
      replyContract:{owner:'bruna',stage:'research',risk:'green',allowedResponseKind:'direct_answer',
        maxLinks:0,maxQuestions:1,unresolvedIntents:['procedure_information'],allowCta:false},
    },{env,writerStage:mode,scheduleWriter:fn=>{task=fn},getDurableConversationContextImpl:async()=>({status:'skipped'}),
      fetchImpl:(url,opts)=>{
        assert.equal(url,'https://api.openai.com/v1/responses');
        if(JSON.parse(opts.body).reasoning.effort==='low') writerStart=Date.now();
        return fetch(url,opts);
      },logImpl:input=>{
        const record=buildOperationalLogRecord(input);
        if(record.source==='bruna_writer_shadow') report=record;
        else if(record.aiExecution) decisionUsage=record.aiExecution;
      }});
    const ready=Date.now(), reference=result.decision?.suggestedReply;
    if(task) await task();
    assert.equal(result.decision?.suggestedReply,reference);
    console.log('WRITER_BENCH='+JSON.stringify({name,mode,decision:result.status,error:result.errorCode,route:result.decision?.route,
      readyMs:ready-start,decisionUsage:decisionUsage?.knownUsage,decisionCoverage:decisionUsage?.usageCoverage,
      writerAfterReady:writerStart == null ? null : writerStart>=ready,writer:report?.reason||'not_scheduled',
      duration:report?.aiExecution?.durationMs,usage:report?.aiExecution?.knownUsage,similarity:report?.similarity,
      characters:report?.characters,questions:report?.questions}));
  }
}
