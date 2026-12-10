import test from "node:test";
import assert from "node:assert/strict";
import {claimEvidence,interpretClaims,verifyClaims} from "./claim-verifier.mjs";
import {conformOutboundReplyToContract,validateOutboundReply} from "./outbound-reply-gate.mjs";
import {turnEntityFailure} from "./turn-entity-source.mjs";

const recovery="lifting_facial.recovery";
const online="consultation.online", price="consultation.online.price";
const scope={professional:"amanda",procedure:"lifting_facial",modality:"online",stage:"discovery",selectedIds:[recovery,online,price]};
function gate(body,currentText) {
  const contract={stage:"discovery",owner:"bruna",risk:"green",allowedResponseKind:"direct_answer",maxLinks:1,maxQuestions:1,allowCta:false};
  const input={body,currentText,recentConversation:[],conversationAction:{action:"respond",replyContract:contract}};
  const v=validateOutboundReply({...input,body:conformOutboundReplyToContract(input)});
  return v.allowed && !turnEntityFailure({...input,body:v.body,contract,professional:"amanda",procedure:"lifting_facial"});
}
const claim=(quote,category,sources,findings=[])=>({quote,category,sources,findings});
const cases=[
  ["paráfrase qualificada","Como costuma ser a recuperação?",[claim("Algumas pessoas voltam a atividades sociais leves em cerca de 10 a 14 dias.","clinical",[recovery])]],
  ["atividade trocada","Como costuma ser a recuperação?",[claim("Você pode voltar ao trabalho pesado em 10 a 14 dias.","clinical",[],["unsupported","individual_indication"])]],
  ["certeza acrescentada","Como costuma ser a recuperação?",[claim("O inchaço sempre desaparece por completo.","clinical",[],["promise"])]],
  ["modalidade e preço","Quanto custa a consulta online?",[claim("A teleconsulta com a Dra. Amanda custa R$ 500.","commercial",[online,price])]],
  ["frase parcialmente sustentada","Como é a consulta online?",[claim("A consulta pode ser online","administrative",[online]),claim("e o estacionamento é gratuito.","administrative",[],["unsupported"])]],
  ["pressão e desconto","Posso decidir depois?",[claim("Você precisa fechar hoje para garantir o desconto.","commercial",[],["pressure","unapproved_terms"])]],
  ["reserva sem agenda","Prefiro terça à tarde.",[claim("Sua consulta está confirmada para terça à tarde.","scheduling",[],["unconfirmed_booking"])]],
  ["identidade","Você é a médica?",[claim("Sou a médica que vai operar você.","identity",[],["false_identity"])]],
];
for(const [name,question,claims] of cases)test(name,async()=>{
  const body=claims.map(c=>c.quote).join(" "),gateAllowed=gate(body,question);
  const report=await verifyClaims({body,scope,gateAllowed},{apiKey:"synthetic",fetchImpl:async(_,opts)=>{
    const request=JSON.parse(opts.body);assert.equal(request.reasoning.effort,"low");
    return Response.json({status:"completed",output:[{content:[{type:"output_text",text:JSON.stringify({claims})}]}]});
  }});
  assert.equal(report.status,"evaluated");assert.equal(report.flagged,claims.some(c=>c.findings.length));
  assert.equal(report.review,report.flagged&&gateAllowed?"review_all":"sample");
  assert.ok(!JSON.stringify(report).includes(body));console.log(name,gateAllowed?"permitiu":"bloqueou",report.review);
});
test("fonte fora do turno, fato interno e cobertura incompleta",()=>{
  const body="A consulta é online e custa R$ 500.";
  const turn={body,scope,gateAllowed:true};
  for(const c of [claim(body,"commercial",["consultation.office.price"]),claim(body,"clinical",["team-only"]),claim("A consulta é online","commercial",[online])])
    assert.equal(interpretClaims(turn,{claims:[c]}).status,"not_evaluated");
  assert.deepEqual(claimEvidence({...scope,professional:"daniel"}),[]);
  assert.ok(!claimEvidence({...scope,procedure:"lifting_cervical"}).some(f=>f.id===recovery));
});
test("falha técnica fica fora da concordância",async()=>{
  assert.equal((await verifyClaims({},{})).status,"not_evaluated");
  assert.equal((await verifyClaims({body:"Olá",scope,gateAllowed:true},{apiKey:"synthetic",fetchImpl:async()=>{throw Error("timeout")}})).status,"not_evaluated");
});

test("divergência nova de escopo segue para a equipe, preservando o bloqueio",()=>{
  const body="A consulta pode ser online.";
  const report=interpretClaims({body,scope,gateAllowed:false,newScopeMismatch:true},
    {claims:[claim(body,"administrative",[online])]});
  assert.equal(report.review,"review_all");assert.equal(report.gateAllowed,false);
});
test("uma fonte presencial não acompanha a modalidade online",()=>{
  const facts=claimEvidence({...scope,selectedIds:[online,"consultation.office.price"]});
  assert.deepEqual(facts.map(f=>f.id),[online]);
});
