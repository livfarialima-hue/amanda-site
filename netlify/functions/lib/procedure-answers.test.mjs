import test from "node:test";
import assert from "node:assert/strict";
import catalog from "./bruna-policy/procedure-answers.json" with { type: "json" };
import { reviewedProcedureAnswers } from "./procedure-answers.mjs";

test("seleciona as 37 redações aprovadas no procedimento correspondente", () => {
  const routes = {"mastopexia-com-protese":"mastopexia","otoplastia-adulto":"otoplastia","mama":"mastopexia","pos-bariatrica":"contorno_corporal","lipo-de-papada":"lipo_papada","protese-de-mama":"protese_mama","injetaveis":""};
  assert.equal(new Set(catalog.map(x => x.id)).size, 37);
  for (const item of catalog) {
    assert.equal(item.risk,"low");
    assert.equal(item.approvedBy,"Daniel");
    const procedure = routes[item.procedure] ?? item.procedure.replaceAll("-","_");
    const recentConversation = item.procedure === "avaliacao-facial"
      ? [{role:"patient", text:"Quero conversar sobre o contorno do meu rosto."}] : [];
    const options = reviewedProcedureAnswers({text:item.question,procedure,recentConversation});
    assert.ok(options.some(o => o.answer === item.answer),item.id);
  }
});
test("o rótulo de avaliação facial sozinho não oferece ao modelo a apresentação por face", () => {
  const options = {procedure:"avaliacao_facial", text:"Ainda não sei que procedimento procurar. Vale marcar uma avaliação?", includeIds:true};
  const answers = reviewedProcedureAnswers(options);
  assert.ok(!answers.some(item => item.id === "avaliacao-facial-geral"));
  assert.ok(answers.some(item => item.id === "avaliacao-facial-consulta"));
  const clinicOnly = [{role:"assistant", text:"A Dra. Amanda atende cirurgia da face."}];
  assert.deepEqual(reviewedProcedureAnswers({...options, recentConversation:clinicOnly}), answers);
  assert.deepEqual(reviewedProcedureAnswers({...options, text:"Quero uma avaliação do rosto.", marketingPrefill:true}), answers);
});
test("preserva a rota de menores, inclusive em pergunta curta subsequente", () => {
  for (const procedure of ["otoplastia","blefaroplastia","otoplastia_infantil"]) {
    assert.deepEqual(reviewedProcedureAnswers({text:"Como é a avaliação?",procedure,recentConversation:[{role:"patient",text:"É para meu filho de 8 anos."}]}),[]);
  }
  assert.deepEqual(reviewedProcedureAnswers({procedure:"ninfoplastia",text:"Como é a consulta?"}),[]);
});
