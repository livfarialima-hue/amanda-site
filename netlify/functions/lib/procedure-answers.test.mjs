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
    const options = reviewedProcedureAnswers({text:item.question,procedure});
    assert.ok(options.some(o => o.answer === item.answer),item.id);
  }
});
test("preserva a rota de menores, inclusive em pergunta curta subsequente", () => {
  for (const procedure of ["otoplastia","blefaroplastia","otoplastia_infantil"]) {
    assert.deepEqual(reviewedProcedureAnswers({text:"Como é a avaliação?",procedure,recentConversation:[{role:"patient",text:"É para meu filho de 8 anos."}]}),[]);
  }
  assert.deepEqual(reviewedProcedureAnswers({procedure:"ninfoplastia",text:"Como é a consulta?"}),[]);
});
