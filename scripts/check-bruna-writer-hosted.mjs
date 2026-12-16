import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { BRUNA_WRITER_MODEL, BRUNA_WRITER_EFFORT, BRUNA_CONVERSATION_MODEL, BRUNA_REASONING_EFFORT } from '../netlify/functions/lib/bruna-model-config.mjs';
import { sendBrunaResponse } from '../netlify/functions/lib/bruna-response-transport.mjs';
import { runOpenAIShadow } from '../netlify/functions/lib/openai-shadow.mjs';
import { buildOperationalLogRecord } from '../netlify/functions/lib/operational-log.mjs';
import { observeAcceptedReply } from '../netlify/functions/lib/bruna-writer.mjs';

export function checkLocalWriterFixtures(transport, reportCase) {
  if (typeof transport !== 'function' || typeof reportCase !== 'function') throw Error('test_transport_required');
  return runWriterFixtures('synthetic-local-only',true,transport,reportCase);
}

async function runWriterFixtures(key, production, transport, reportCase) {
  const env = {OPENAI_API_KEY:key,BRUNA_CONVERSION_EXPERIENCE_V1:'enabled',CONTEXT:'production'};
  const cases = [
    ['cicatrizes','lifting_facial','Onde ficam as cicatrizes do lifting facial com a Dra. Amanda?'],
    ['idade','lifting_facial','Existe idade certa para fazer lifting facial com a Dra. Amanda?'],
  ];
  let recorded = 0;
  for (const [index,[name,procedure,text]] of cases.entries()) {
    for (const mode of production ? ['shadow'] : index % 2 ? ['shadow','off'] : ['off','shadow']) {
      const start = Date.now();
      let task, report, decisionUsage, writerStart;
      const result = await runOpenAIShadow({phone:'+5511900000000',professional:'amanda',procedure,text,
        recentConversation:[{role:'assistant',source:'bruna',text:'Que dúvida você gostaria de esclarecer sobre a avaliação?'}],
        priorInteractionKnown:true,patientRelationship:{knownPatient:false,state:'unknown'},
        replyContract:{owner:'bruna',stage:'research',risk:'green',allowedResponseKind:'direct_answer',
          maxLinks:0,maxQuestions:1,unresolvedIntents:['procedure_information'],allowCta:false},
      },{env,writerStage:mode,scheduleWriter:fn=>{task=fn},getDurableConversationContextImpl:async()=>({status:'skipped'}),
        fetchImpl:async(url,opts)=>{
          assert.equal(url,'https://api.openai.com/v1/responses');
          const payload=JSON.parse(opts.body);
          const isConversation=payload.text?.format?.name==='liv_whatsapp_shadow_decision';
          const expected=isConversation?BRUNA_CONVERSATION_MODEL:BRUNA_WRITER_MODEL;
          assert.equal(payload.model,expected);
          assert.equal(payload.reasoning.effort,isConversation?BRUNA_REASONING_EFFORT:BRUNA_WRITER_EFFORT);
          if(!isConversation) writerStart=Date.now();
          const response=await sendBrunaResponse(url,opts,transport);
          if(response.ok){
            const actual=(await response.clone().json()).model;
            assert.ok(actual===expected||actual?.startsWith(expected+'-'));
          }
          return response;
        },logImpl:input=>{
          const record=buildOperationalLogRecord(input);
          if(record.source==='bruna_writer_shadow') report=record;
          else if(record.aiExecution) decisionUsage=record.aiExecution;
        }});
      const ready=Date.now(), reference=result.decision?.suggestedReply;
      await observeAcceptedReply(task,{status:'completed',body:reference},reference,()=>assert.fail('observer_failed'));
      if(report?.aiExecution?.usageCoverage==='complete' && writerStart>=ready) recorded++;
      assert.equal(result.decision?.suggestedReply,reference);
      reportCase({name,mode,decision:result.status,error:result.errorCode,route:result.decision?.route,
        readyMs:ready-start,decisionUsage:decisionUsage?.knownUsage,decisionCoverage:decisionUsage?.usageCoverage,
        writerCoverage:report?.aiExecution?.usageCoverage,writerAfterReady:writerStart == null ? null : writerStart>=ready,writer:report?.reason||'not_scheduled',
        blockedRule:report?.blockedRule,guardChanges:report?.guardChanges,
        duration:report?.aiExecution?.durationMs,usage:report?.aiExecution?.knownUsage,similarity:report?.similarity,
        characters:report?.characters,questions:report?.questions});
    }
  }
  assert.ok(recorded > 0,'No completed writer usage recorded after the synthetic delivery');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const production = process.env.CONTEXT === 'production' && process.env.BRANCH === 'reestruturacao-site';
  assert.ok(production || (process.env.CONTEXT === 'branch-deploy' && process.env.BRANCH === 'bruna-fase4a-modular'));
  assert.equal(process.env.SITE_ID, 'c33facb6-eafc-4635-99d6-068bf8707227');
  assert.ok(process.env.OPENAI_API_KEY);
  await runWriterFixtures(process.env.OPENAI_API_KEY,production,fetch,
    entry=>console.log('WRITER_BENCH='+JSON.stringify(entry)));
}
