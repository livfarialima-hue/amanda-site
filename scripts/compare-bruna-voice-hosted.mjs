import assert from "node:assert/strict";
import { shadowWriter, observeAcceptedReply } from "../netlify/functions/lib/bruna-writer.mjs";
import { BRUNA_MODEL } from "../netlify/functions/lib/bruna-model-config.mjs";
import { validateOutboundReply } from "../netlify/functions/lib/outbound-reply-gate.mjs";
import voice from "../netlify/functions/lib/bruna-policy/style-examples.json" with {type:"json"};
import clinical from "../netlify/functions/lib/bruna-policy/approved-facts.json" with {type:"json"};
import procedures from "../netlify/functions/lib/bruna-policy/procedure-answers.json" with {type:"json"};
import manifest from "../netlify/functions/lib/bruna-policy/manifest.json" with {type:"json"};

assert.equal(process.env.BRANCH, "bruna-fase4a-modular");
assert.equal(process.env.CONTEXT, "branch-deploy");
assert.equal(process.env.SITE_ID, "c33facb6-eafc-4635-99d6-068bf8707227");
assert.ok(process.env.OPENAI_API_KEY);
assert.equal(manifest.writerStage, "shadow");
assert.equal(procedures.length, 37);
const cases = [
  [3,"Quero conversar sobre meu rosto, mas ainda não sei qual procedimento procurar. Como funciona a avaliação?"],
  [4,"A Amanda trabalha com a técnica deep plane?"],
  [5,"Em quais lugares costumam ficar as marcas de um lifting no rosto?"],
  [6,"Quais são os hospitais em que a médica costuma operar?"],
  [11,"Estou pesquisando lifting. Posso ir à consulta e decidir só mais pra frente?"],
  [12,"Tenho exames antigos aqui. O que vale levar na primeira consulta?"]
];
assert.deepEqual(cases.map(([id]) => id),voice.filter(x=>x.factId).map(x=>x.id));
const contract = {owner:"bruna",stage:"research",risk:"green",allowedResponseKind:"direct_answer",maxLinks:0,maxQuestions:1,allowCta:false};
for (const [index,[id,text]] of cases.entries()) {
  const example = voice.find(x=>x.id===id);
  const [type,key] = example.factId.split(":");
  const source = type === "procedure" ? procedures.find(x=>x.id===key) : clinical.find(x=>x.id==="lifting_facial."+key && x.automatic && x.status==="approved");
  const fact = {id:example.factId,answer:source.answer ?? source.statement,boundaries:source.boundaries};
  for (const mode of index%2 ? ["with","without"] : ["without","with"]) {
    let draft="", report, calls=0;
    const reference=fact.answer;
    await observeAcceptedReply(async()=>{
      report=await shadowWriter({
        stage:"shadow",turn:{replyContract:contract,currentMessage:text,recentConversation:[]},
        decision:{route:"standard_reply",automaticAllowed:true,confidence:"high",professional:"amanda",replyWording:"contextual"},
        facts:[fact],plan:{selectedFactIds:[fact.id],answerPlan:["Responder diretamente à pergunta usando o fato selecionado."]},
        reference,startedAt:Date.now(),model:BRUNA_MODEL,apiKey:process.env.OPENAI_API_KEY,
        validate(body){draft=body;const gate=validateOutboundReply({body,currentText:text,conversationAction:{action:"respond",replyContract:contract}});
          return {allowed:gate.allowed,rule:gate.reason};},
        async fetchImpl(url,opts){
          assert.equal(url,"https://api.openai.com/v1/responses");calls++;
          const body=JSON.parse(opts.body),input=JSON.parse(body.input);
          assert.equal(input.styleExamples.length,1);
          if(mode==="without") input.styleExamples=[];
          return fetch(url,{...opts,body:JSON.stringify({...body,input:JSON.stringify(input)})});
        }
      });
    },{status:"completed",body:reference},reference,()=>assert.fail("observer"));
    assert.equal(calls,1);
    console.log("VOICE_PAIR="+JSON.stringify({id,mode,status:report.status,rule:report.blockedRule,ms:report.aiExecution?.durationMs,draft}));
  }
}
console.log("VOICE_COMPLETE cases=6 arms=12");
