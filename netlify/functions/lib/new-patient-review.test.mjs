import { test } from "node:test";
import assert from "node:assert/strict";
import { newPatientReview } from "./new-patient-review.mjs";
import { buildHumanReviewEnvelope, formatHumanReviewEnvelope } from "./human-review-envelope.mjs";
import { ensureReviewAlertSuggestion } from "./ycloud-review-alert.mjs";
import { requestedWindow } from "./appointment-suggestions.mjs";

const candidate = {professional:"amanda",newContact:true,reason:"human_requested",text:"Queria falar com alguém."};
const envelope = (review,more={}) => buildHumanReviewEnvelope({...candidate,...review,...more});

test("the handoff separates the next team action from the message and suppresses unsafe suggestions",()=>{
  const review = newPatientReview(candidate);
  assert.match(review.actionRequired,/Assumir pessoalmente/);
  assert.doesNotMatch(review.suggestedReply,/Assumir|Bruna|cadastro|preço|agendar/);
  for (const extra of [{urgent:true},{newContact:false},{text:"Não me chamem mais"},{relationship:{knownPatient:true}},
    {relationship:{neverBotReply:true}},{relationship:{hasPendingHumanTask:true}},{relationship:{state:"active_postop"}}]) {
    assert.equal(newPatientReview({...candidate,...extra}),null);
  }
  for(const extra of [{urgent:true},{reason:"contact_refused"}]) {
    assert.equal(envelope(review,extra).suggestionStatus,"none_safe");
    assert.equal(envelope(review,extra).suggestedReply,"");
  }
});

test("a constrained schedule becomes a conditional internal template, never an invented time",()=>{
  const text="Só consigo sexta depois das 17h";
  const review = newPatientReview({...candidate,text,reason:"amanda_scheduling_without_procedure",preference:requestedWindow(text)});
  assert.match(review.actionRequired,/sexta depois das 17h.*não propor outro período/);
  assert.match(review.alternateReply,/mesma faixa/);
  const message = envelope(review, {contextSummary:"x".repeat(1800)});
  assert.equal(message.suggestionStatus,"needs_verified_details");
  const messageText=formatHumanReviewEnvelope(message);
  const short = ensureReviewAlertSuggestion({messageText});
  assert.ok(Array.from(short).length<=1024);
  assert.match(short,/Rascunho para completar.*não enviar/);
  assert.ok(short.includes(review.draftToComplete));
  assert.ok(short.includes(review.alternateReply));
  assert.doesNotMatch(short,/Sugestão para copiar|agendad[ao]/);
  assert.match(ensureReviewAlertSuggestion({messageText,maximumLength:120}),/^SEM SUGESTÃO PRONTA/);
});

test("an overnight request with two exact dates asks the team to check both before replying",()=>{
  const text="Tenho disponibilidade na quinta, 17 de dezembro, pela manhã, e na sexta, 18 de dezembro, o dia todo. Há horários?";
  const review=newPatientReview({...candidate, text, reason:"consultation_information_request",night:true});
  assert.match(review.actionRequired,/quinta, 17 de dezembro, pela manhã ou sexta, 18 de dezembro, o dia todo/);
  assert.match(review.draftToComplete,/\[DIA E DATA\].*\[HORA\]/);
  assert.doesNotMatch(review.draftToComplete,/confirmada|reservei|500/);
});

test("an individual question can receive a non-clinical introduction with no estimate",()=>{
  for (const text of ["Quando posso voltar ao trabalho?", "Quanto fica refazer a cirurgia?", "Preciso operar?"]) {
    const review = newPatientReview({...candidate, reason:"individual_assessment",text});
    assert.ok(review.suggestedReply);
    assert.equal((review.suggestedReply.match(/\?/g)||[]).length,1);
    assert.doesNotMatch(review.suggestedReply,/\d|R\$|agendar|indico|recomendo|pode voltar/);
  }
  assert.equal(newPatientReview({...candidate,reason:"individual_assessment",text:"Estou com febre. Posso voltar ao trabalho?"}),null);
});

test("an unresolved administrative term is never promoted to a confirmed fact",()=>{
  const review = newPatientReview({...candidate,reason:"consultation_question_bundle",text:"Preciso de um relatório para reembolso.",pendingDetails:["a emissão do relatório"]});
  assert.match(review.draftToComplete,/\[INFORMAÇÃO CONFIRMADA SOBRE O RELATÓRIO\]/);
  assert.equal(envelope(review).suggestionStatus,"needs_verified_details");
  assert.doesNotMatch(review.draftToComplete,/garantido|será reembolsado|500/);
});
