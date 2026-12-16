import assert from "node:assert/strict";
import test from "node:test";
import { buildMarketingPrefilledOpeningReply } from "./patient-replies.mjs";
import { FIRST_PRICE_DISCLOSURE, hasOnlyApprovedSurgicalAmounts } from "./surgical-price-policy.mjs";

test("lifting facial acolhe a primeira dúvida sem antecipar agenda nem inventar o escopo", () => {
  const currentText = "Olá! Gostaria de uma referência de valores para o lifting facial.";
  const quote = overrides => buildSurgicalPriceSuggestedReply({
    procedure: "lifting_facial", directToPatient: true, currentText, ...overrides,
  });
  const body = quote({});
  assert.match(body, /lifting facial, a estimativa fica entre R\$ 26 mil e R\$ 42 mil/);
  assert.match(body, /Se quiser, me conta o que te fez pensar no lifting facial\.$/);
  assert.doesNotMatch(body, /só do rosto|sem incluir o pescoço/);
  assert.doesNotMatch(body, /horários|agend|\?/i);
  assert.equal(body.split("Se quiser").length, 2);
  for (const overrides of [
    { currentText: currentText + " Prefiro pensar." },
    { currentText: "Quanto custa o lifting facial? Minha queixa é a flacidez." },
    { currentText: "Olá! Gostaria de uma faixa geral de valores para o lifting facial como ponto de partida." },
    { recentConversation: [{ role: "assistant", source: "bruna", text: body }] },
    { currentText: currentText + " Só quero saber o valor." },
    { introduceBruna: false },
    { includeGreeting: false },
    { directToPatient: false },
    { recentConversation: [{ role:"user", text:"Minhas bochechas me incomodam." }] },
  ]) assert.doesNotMatch(quote(overrides), /Se quiser, me conta|😊/);
  assert.doesNotMatch(quote({ offerNextStep: false }), /Se quiser|me conta/);
  assert.doesNotMatch(quote({ currentText: currentText + " Só quero saber o valor." }), /Se quiser|me conta/);
  assert.doesNotMatch(quote({ currentText: currentText + " Não quero marcar." }), /Se quiser/);
  assert.doesNotMatch(quote({ currentText: "Quanto custa o minilifting?" }), /pescoço|42 mil/);
  assert.match(quote({ currentText: "Olá! Gostaria de uma referência de valor para o lifting facial. O que está incluído?" }),
    /Incluir o pescoço pode mudar o valor\. Se quiser, posso te explicar/);
});

test("after the otoplasty explanation, quote the same approved range without offering the explanation again", () => {
  const quote = procedure => buildSurgicalPriceSuggestedReply({
    procedure: "otoplastia", currentText: "Quanto custa a otoplastia?", directToPatient: true,
    introduceBruna: false, includeGreeting: false,
    recentConversation: [{ role: "assistant", source: "bruna", text: buildMarketingPrefilledOpeningReply({
      procedure, patientName: "Carla", conversionExperienceEnabled: true, currentText: "Como funciona a avaliação?",
    }) }],
  });
  const same = quote("otoplastia"), other = quote("lifting_cervical");
  assert.match(same, /entre R\$ 8 mil e R\$ 14 mil/);
  assert.doesNotMatch(same, /posso te explicar como funciona/i);
  assert.equal(other, same + "\n\nSe quiser, posso te explicar como funciona a avaliação com a Dra. Amanda.");
});

test("price continuation after unavailable text asks only the missing procedure without exposing a gap", () => {
  const reply = buildSurgicalPriceHoldingReply({
    patientName: "Pessoa Teste",
    currentText: "E o preço",
    recentConversation: [{ role: "patient", source: "paciente", text: "[Mensagem de texto indisponível na integração.]" }],
  });
  assert.match(reply, /qual procedimento/i);
  assert.doesNotMatch(reply, /cirurgia facial|pálpebras|rosto|pescoço|papada|R\$|equipe|te retorno|incomplet|reenvi|mensagem anterior/i);
  assert.equal((reply.match(/\?/g) || []).length, 1);
});

test("a price question without any known procedure stays neutral without claiming a read failure", () => {
  const reply = buildSurgicalPriceHoldingReply({currentText: "E o preço"});
  assert.match(reply, /qual procedimento/i);
  assert.doesNotMatch(reply, /cirurgia facial|pálpebras|rosto|pescoço|papada|mensagem anterior/i);
});

test("an answered missing-message event does not become a new read-failure claim", () => {
  const reply = buildSurgicalPriceHoldingReply({ currentText: "E o preço", recentConversation: [
    {role:"patient", text:"[Mensagem de texto indisponível na integração.]"},
    {role:"assistant", source:"bruna", text:"Recebi seu contato, mas o texto veio incompleto por aqui. Pode me contar qual é a sua dúvida?"},
  ]});
  assert.doesNotMatch(reply, /mensagem anterior/i);
  assert.match(reply, /qual procedimento/i);
});
import {
  buildPendingHospitalQuoteAlert,
  buildPriceReviewAlert,
  buildSurgicalInitialPriceReply,
  buildSurgicalPriceHoldingReply,
  buildSurgicalPriceSuggestedReply,
  getSurgicalPriceReference,
  isSurgicalPriceReview,
} from "./surgical-price-review.mjs";

test("straightforward first price questions get the approved estimate right after the greeting", () => {
  for (const [procedure, topic, estimate] of [
    ["lifting_cervical", "o lifting cervical", "Para a cervicoplastia (lifting cervical), a estimativa fica entre R$ 18 mil e R$ 26 mil."],
    ["otoplastia", "a otoplastia", "Para a otoplastia, a estimativa fica entre R$ 8 mil e R$ 14 mil."],
    ["lipo_papada", "a lipo de papada", "Para a lipo de papada isolada, a estimativa fica entre R$ 12 mil e R$ 18 mil."],
    ["blefaroplastia", "a blefaroplastia", "Para a blefaroplastia superior e inferior na mesma cirurgia, a estimativa fica entre R$ 10 mil e R$ 18 mil."],
  ]) {
    const reply = buildSurgicalPriceSuggestedReply({
      procedure, currentText: `Quanto custa ${topic}?`, directToPatient: true,
    });
    const [, range, disclosure] = reply.split("\n\n");
    assert.equal(range, estimate, procedure);
    assert.equal(disclosure, FIRST_PRICE_DISCLOSURE, procedure);
    assert.ok(hasOnlyApprovedSurgicalAmounts(reply), procedure);
    assert.doesNotMatch(reply, /agendar|marcar|horários/i);
  }
});

test("creates an empathetic first price response and answers payment terms briefly", () => {
  const reply = buildSurgicalInitialPriceReply({
    patientName: "Eliana",
    procedure: "blefaroplastia",
    currentText: [
      "Qual o valor de uma cirurgia facial?",
      "Vcs parcelam em quantas vezes?",
      "O valor já inclui hospital e anestesia?",
    ].join(" "),
  });

  assert.match(reply, /^Olá, Eliana! Eu sou a Bruna/);
  assert.match(reply, /orçamento mostra o que está incluído e o que é cobrado à parte/i);
  assert.match(reply, /parcelado antecipadamente/i);
  assert.match(reply, /quitação antes da cirurgia/i);
  assert.match(reply, /desconto à vista/i);
  assert.doesNotMatch(reply, /condições?.+confirmação humana/i);
  assert.equal((reply.match(/\?/g) || []).length, 0);
  assert.doesNotMatch(reply, /técnica|complexidade|materiais|honorário isolado/i);
  assert.doesNotMatch(reply, /R\$ 18 mil|R\$ 26 mil/);
  assert.doesNotMatch(
    reply,
    /quanto-custa-cirurgia-plastica-facial-sao-paulo/,
  );
  assert.equal((reply.match(/https?:\/\//g) || []).length, 0);
  assert.ok(Array.from(reply).length <= 850);
});

test("the first known lifting price response answers without a mandatory continuation", () => {
  const reply = buildSurgicalInitialPriceReply({
    patientName: "Maria",
    procedure: "lifting_facial",
  });

  assert.match(reply, /A Dra\. Amanda confirma o orçamento depois da avaliação/i);
  assert.equal((reply.match(/\?/g) || []).length, 0);
  assert.doesNotMatch(reply, /o que mais te incomoda/i);
  assert.doesNotMatch(reply, /qual cirurgia ou qual região/i);
  assert.doesNotMatch(
    reply,
    /posso te passar uma faixa geral de valores como ponto de partida/is,
  );
  assert.doesNotMatch(reply, /R\$ 18 mil|R\$ 26 mil/);
  assert.doesNotMatch(
    reply,
    /quanto-custa-cirurgia-plastica-facial-sao-paulo/,
  );
});

test("the first cervical price response legacy information no longer imposes a range offer", () => {
  const reply = buildSurgicalInitialPriceReply({
    patientName: "Adriana",
    procedure: "lifting_cervical",
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text: "O que você gostaria de entender primeiro sobre lifting cervical?",
      },
    ],
    currentText: "E gostaria de saber os valores",
  });

  assert.equal(
    reply,
    [
      "Claro, Adriana.",
      "O valor da cervicoplastia depende da extensão da cirurgia no pescoço e pode mudar se incluir o rosto. A Dra. Amanda avalia essas opções na consulta.",
    ].join("\n\n"),
  );
  assert.doesNotMatch(reply, /R\$ 18 mil|R\$ 26 mil/);
  assert.equal((reply.match(/https?:\/\//g) || []).length, 0);
});

test("the real adult otoplasty question answers the safe comparison before price", () => {
  const reply = buildSurgicalInitialPriceReply({
    patientName: "Maria",
    procedure: "otoplastia",
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text: "Posso te orientar sobre otoplastia. O que você gostaria de entender primeiro?",
      },
      {
        role: "user",
        text: "Tudo, inclusive a diferença entre a otomodelação e a otoplastia",
      },
    ],
    currentText: "Valores tbm",
  });

  assert.match(reply, /^Claro, Maria\./);
  assert.match(reply, /otomodelação.+abordagens diferentes/i);
  assert.match(reply, /correções mais limitadas/i);
  assert.match(reply, /projeção, dobras e assimetrias/i);
  assert.match(reply, /examina as duas orelhas/i);
  assert.match(reply, /cicatrizes, anestesia e recuperação/i);
  assert.match(reply, /A Dra\. Amanda confirma o orçamento depois da avaliação/i);
  assert.doesNotMatch(reply, /quanto-custa-cirurgia-plastica-facial-sao-paulo/);
  assert.doesNotMatch(
    reply,
    /posso te passar uma faixa geral de valores como ponto de partida/is,
  );
  assert.doesNotMatch(reply, /R\$\s*(?:8|14)\s*mil/i);
  assert.doesNotMatch(reply, /é um procedimento não cirúrgico/i);
  assert.doesNotMatch(reply, /com injetáveis ou poucos pontos/i);
  assert.doesNotMatch(reply, /costuma ser temporário/i);
  assert.equal((reply.match(/https?:\/\//g) || []).length, 0);
});

test("does not repeat the otoplasty overview after the clinic answered it", () => {
  const reply = buildSurgicalInitialPriceReply({
    patientName: "Maria",
    procedure: "otoplastia",
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text: "O termo otomodelação é usado para técnicas diferentes. A Dra. Amanda examina cada orelha separadamente.",
      },
    ],
    currentText: "E os valores?",
  });

  assert.equal((reply.match(/otomodelação/gi) || []).length, 0);
  assert.match(reply, /A Dra\. Amanda confirma o orçamento depois da avaliação/i);
});

test("the short price question receives a concise direct copy", () => {
  const reply = buildSurgicalInitialPriceReply({
    patientName: "Queila",
    procedure: "lifting_facial",
    currentText: "Qual o valor Dra",
  });

  assert.match(reply, /^Olá, Queila! Eu sou a Bruna/);
  assert.match(reply, /A Dra\. Amanda confirma o orçamento depois da avaliação/i);
  assert.equal((reply.match(/\?/g) || []).length, 0);
  assert.doesNotMatch(reply, /o que mais te incomoda/i);
  assert.doesNotMatch(reply, /técnica|complexidade|equipe|hospital|anestesia|materiais/i);
  assert.doesNotMatch(
    reply,
    /quanto-custa-cirurgia-plastica-facial-sao-paulo/,
  );
  assert.doesNotMatch(
    reply,
    /faixa geral de valores como ponto de partida/i,
  );
  assert.ok(Array.from(reply).length <= 600);
});

test("the approved Brenda lifting reply legacy information contains no mandatory offer or article", () => {
  const reply = buildSurgicalInitialPriceReply({
    patientName: "Brenda",
    procedure: "lifting_facial",
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text: "Posso te orientar sobre lifting facial.",
      },
    ],
    currentText: "E qual é o valor?",
  });

  assert.equal(
    reply,
    [
      "Claro, Brenda.",
      "O valor depende do que será feito na cirurgia. A Dra. Amanda confirma o orçamento depois da avaliação.",
    ].join("\n\n"),
  );
  assert.doesNotMatch(reply, /R\$\s*\d/);
  assert.equal((reply.match(/\?/g) || []).length, 0);
});

test("consultation price suggestion explains the value and next step without unsafe promises", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "avaliacao_facial",
  });

  assert.match(reply, /R\$ 500/);
  assert.match(reply, /Pix, débito ou parcelamento/);
  assert.match(reply, /nota fiscal/);
  assert.match(reply, /Na avaliação, a Dra\. Amanda examina a região e explica as opções/);
  assert.match(reply, /sem obrigação de decidir pela cirurgia/);
  assert.match(reply, /Pais Leme, 215/);
  assert.match(reply, /posso verificar opções de horário/i);
  assert.doesNotMatch(reply, /reembols|devolvid|descontad|abatid/i);
  assert.doesNotMatch(
    reply,
    /(?:garante|garantida|restituição|economia tributária|Imposto de Renda|teleconsulta|estacionamento|retornos)/i,
  );
});

test("consultation price suggestion omits a location already shared", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "avaliacao_facial",
    recentConversation: [
      {
        role: "assistant",
        source: "equipe_humana",
        text: "Atendemos na R. Pais Leme, 215, em Pinheiros.",
      },
    ],
  });

  assert.doesNotMatch(reply, /Pais Leme|05424-150|Google Maps/i);
  assert.match(reply, /R\$ 500/);
});

test("consultation price suggestion omits an evaluation explanation already shared", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "avaliacao_facial",
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text: "Na consulta, a Dra. Amanda entende o que você gostaria de mudar, avalia com cuidado e explica possibilidades e limites.",
      },
    ],
  });

  assert.match(reply, /R\$ 500/);
  assert.doesNotMatch(reply, /Na avaliação|examina com cuidado/i);
});

test("combines professional and hospital references for lifting facial", () => {
  const reference = getSurgicalPriceReference("lifting_facial");

  assert.equal(reference.cashTotal, 36422.2);
  assert.equal(reference.installmentTotal, 38435.32);
  assert.equal(reference.rangeMinimum, 26000);
  assert.equal(reference.rangeMaximum, 42000);
  assert.match(reference.source, /CIRURGIAS 2025/);
  assert.match(reference.source, /Página7/);
});

test("uses the explicitly approved otoplasty range", () => {
  const reference = getSurgicalPriceReference("otoplastia");

  assert.equal(reference.rangeMinimum, 8000);
  assert.equal(reference.rangeMaximum, 14000);
  assert.match(reference.source, /autorizada em 19\/08\/2026/i);
});

test("creates a patient-ready lifting facial price suggestion for human review", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Rô de Souza",
    procedure: "lifting_facial",
  });

  assert.match(reply, /^Rô, obrigada por aguardar\./);
  assert.match(reply, /Minilifting: entre R\$ 18 mil e R\$ 25 mil/);
  assert.match(reply, /[Ll]ifting facial(?:\:| tem uma referência) entre R\$ 26 mil e R\$ 42 mil/);
  assert.match(reply, /referências iniciais/i);
  assert.match(reply, /não é um orçamento fechado/i);
  assert.doesNotMatch(reply, /R\$ 36\.400|R\$ 38\.400/);
  assert.doesNotMatch(reply, /referência hospitalar|valor do hospital/i);
  assert.match(reply, /valor individual é definido após avaliação, conforme o plano cirúrgico/i);
  assert.match(reply, /valor individual é definido após avaliação/i);
  assert.match(reply, /avaliação, conforme o plano cirúrgico/i);
  assert.match(reply, /equipe, o hospital, a anestesia e os materiais/i);
  assert.match(reply, /plano cirúrgico, a equipe, o hospital, a anestesia e os materiais/i);
  assert.doesNotMatch(reply, /parcelado antecipadamente/i);
  assert.doesNotMatch(reply, /desconto à vista/i);
  assert.match(
    reply,
    /conteudos\/quanto-custa-lifting-facial-sao-paulo/,
  );
  assert.doesNotMatch(reply, /https:\/\/draamandaschroeder\.com\.br\/lifting-facial\//);
  assert.doesNotMatch(reply, /[\u200B-\u200D\u2060\uFEFF]/);
  assert.ok(
    reply.indexOf("entre R$ 26 mil e R$ 42 mil") <
      reply.indexOf("quanto-custa-lifting-facial"),
  );
  assert.doesNotMatch(reply, /explico a avaliação|prefere manhã ou tarde/i);
  assert.doesNotMatch(
    reply,
    /Se quiser, posso te explicar o que costuma aproximar/,
  );
});

test("creates the approved lifting price reply for direct patient delivery", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "lifting_facial",
    directToPatient: true,
  });

  assert.match(
    reply,
    /^Olá, Maria! Eu sou a Bruna, assistente da Clínica LIV Faria Lima\./,
  );
  assert.match(reply, /Minilifting: entre R\$ 18 mil e R\$ 25 mil/);
  assert.match(reply, /[Ll]ifting facial(?:\:| tem uma referência) entre R\$ 26 mil e R\$ 42 mil/);
  assert.match(reply, /referência para planejamento/i);
  assert.match(reply, /não é um orçamento fechado/i);
  assert.match(reply, /valor individual é definido após avaliação, conforme o plano cirúrgico/i);
  assert.match(reply, /valor individual é definido após avaliação/i);
  assert.match(reply, /plano cirúrgico, a equipe, o hospital, a anestesia e os materiais/i);
  assert.doesNotMatch(reply, /parcelado antecipadamente/i);
  assert.doesNotMatch(reply, /desconto à vista/i);
  assert.doesNotMatch(reply, /quanto-custa-lifting-facial-sao-paulo/);
  assert.doesNotMatch(reply, /explico a avaliação|prefere manhã ou tarde/i);
  assert.doesNotMatch(reply, /obrigada por aguardar/i);
  assert.doesNotMatch(reply, /[\u200B-\u200D\u2060\uFEFF]/);
  assert.ok(Array.from(reply).length <= 800);
  assert.equal((reply.match(/https?:\/\//g) || []).length, 0);
});

test("creates the approved otoplasty range once for direct delivery", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "otoplastia",
    directToPatient: true,
  });

  assert.match(
    reply,
    /^Olá, Maria! Eu sou a Bruna, assistente da Clínica LIV Faria Lima\./,
  );
  assert.match(reply, /otoplastia tem uma referência entre R\$ 8 mil e R\$ 14 mil/i);
  assert.match(reply, /referência para planejamento/i);
  assert.match(reply, /não é um orçamento fechado/i);
  assert.match(reply, /valor individual é definido após avaliação/i);
  assert.match(reply, /conforme o plano cirúrgico, a equipe/i);
  assert.match(reply, /plano cirúrgico, a equipe, o hospital, a anestesia e os materiais/i);
  assert.doesNotMatch(reply, /quanto-custa-cirurgia-plastica-facial-sao-paulo/);
  assert.doesNotMatch(reply, /[\u200B-\u200D\u2060\uFEFF]/);
  assert.equal((reply.match(/https?:\/\//g) || []).length, 0);
  assert.equal((reply.match(/\?/g) || []).length, 0);
});

test("the otoplasty range does not repeat a previously shared guide", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "otoplastia",
    directToPatient: true,
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text: "Veja https://draamandaschroeder.com.br/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/",
      },
    ],
  });

  assert.match(reply, /R\$ 8 mil e R\$ 14 mil/);
  assert.doesNotMatch(reply, /https?:\/\//);
});

test("direct lifting price answers location in the same first reply", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "lifting_facial",
    directToPatient: true,
    currentText: "Onde fica e qual o valor do lifting?",
  });

  assert.match(reply, /R\. Pais Leme, 215, cj\. 710/);
  assert.match(reply, /CEP 05424-150/);
  assert.doesNotMatch(reply, /maps\.app\.goo\.gl\/yDFBmbcn5oDpHSM46/);
  assert.match(reply, /Minilifting: entre R\$ 18 mil e R\$ 25 mil/);
  assert.match(reply, /[Ll]ifting facial(?:\:| tem uma referência) entre R\$ 26 mil e R\$ 42 mil/);
});

test("acknowledges a price request while the approved value is pending", () => {
  const daytime = buildSurgicalPriceHoldingReply({
    patientName: "Van",
    procedure: "blefaroplastia",
  });
  const overnight = buildSurgicalPriceHoldingReply({
    patientName: "Van",
    procedure: "blefaroplastia",
    overnight: true,
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text: "Olá, Van! Eu sou a Bruna, assistente da Clínica LIV Faria Lima.",
      },
    ],
  });

  assert.match(daytime, /^Olá, Van! Eu sou a Bruna/);
  assert.match(daytime, /faixa atual de valor para a blefaroplastia/);
  assert.doesNotMatch(daytime, /desconto à vista/);
  assert.doesNotMatch(daytime, /parcelado antecipadamente/);
  assert.match(daytime, /te retorno por aqui/);
  assert.doesNotMatch(daytime, /R\$/);
  assert.match(overnight, /^Claro, Van\./);
  assert.match(overnight, /te retorno pela manhã/);
  assert.doesNotMatch(overnight, /R\$/);
});

test("known prior interaction suppresses the Bruna introduction even when recent turns are unavailable", () => {
  const reply = buildSurgicalPriceHoldingReply({
    patientName: "Gabis",
    procedure: "lipo_papada",
    overnight: true,
    introduceBruna: false,
  });

  assert.match(reply, /^Claro, Gabis\./);
  assert.doesNotMatch(reply, /Eu sou a Bruna|^Ol[áa]/i);
  assert.match(reply, /te retorno pela manhã/i);
});

test("mentions payment terms only when the patient asks about them", () => {
  const reply = buildSurgicalPriceHoldingReply({
    patientName: "Van",
    procedure: "blefaroplastia",
    currentText: "Qual o valor e dá para parcelar?",
  });

  assert.match(reply, /quantidade de parcelas disponível/i);
  assert.match(reply, /parcelado antecipadamente/i);
  assert.match(reply, /desconto à vista/i);
});

test("generic facial price asks one neutral clarification without promising a return", () => {
  const reply = buildSurgicalPriceHoldingReply({
    patientName: "Karina",
    procedure: "avaliacao_facial",
    currentText: "Gostaria de saber o preço de cirurgia facial",
  });

  assert.match(
    reply,
    /^Olá, Karina! Eu sou a Bruna, assistente da Clínica LIV Faria Lima\./,
  );
  assert.match(reply, /nas pálpebras, no rosto, no pescoço ou na papada/i);
  assert.equal((reply.match(/\?/g) || []).length, 1);
  assert.doesNotMatch(reply, /te retorno|equipe|aguard/i);
  assert.doesNotMatch(reply, /parcel|desconto|R\$/i);
});

test("answers a location question immediately while the surgical price waits for review", () => {
  const reply = buildSurgicalPriceHoldingReply({
    patientName: "nady",
    procedure: "lifting_facial",
    currentText: "ONDE FICA E QUAL O VALOR?",
  });

  assert.match(reply, /^Olá, Nady! Eu sou a Bruna/);
  assert.match(reply, /R\. Pais Leme, 215, cj\. 710/);
  assert.match(reply, /CEP 05424-150/);
  assert.match(reply, /maps\.app\.goo\.gl\/yDFBmbcn5oDpHSM46/);
  assert.match(reply, /Pinheiros/);
  assert.match(reply, /faixa atual de valor para o lifting facial/i);
  assert.doesNotMatch(reply, /R\$ 500/);
});

test("keeps ambiguous procedures useful without inventing a number", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "mastopexia",
  });

  assert.match(reply, /com ou sem prótese/);
  assert.doesNotMatch(reply, /R\$ \d/);
});

test("an unspecified surgery asks for the procedure but still supports conversion", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Roseli",
    procedure: null,
  });

  assert.match(reply, /qual cirurgia está pesquisando/);
  assert.doesNotMatch(reply, /R\$ 500/);
  assert.doesNotMatch(
    reply,
    /conteudos\/quanto-custa-cirurgia-plastica-facial-sao-paulo/,
  );
  assert.doesNotMatch(reply, /R\$ (?:1[89]|2[349]|3[38]|4[2]) mil/);
});

test("uses the breast guide for breast procedures and never the facial guide", () => {
  for (const procedure of ["protese_mama", "mamoplastia_redutora"]) {
    const reply = buildSurgicalPriceSuggestedReply({
      patientName: "Maria",
      procedure,
    });

    assert.match(reply, /quanto-custa-cirurgia-plastica-mama-sao-paulo/);
    assert.doesNotMatch(reply, /quanto-custa-cirurgia-plastica-facial-sao-paulo/);
    assert.doesNotMatch(reply, /quanto-custa-cirurgia-plastica-corporal-sao-paulo/);
  }
});

test("uses the body guide for body procedures and never the facial guide", () => {
  for (const procedure of [
    "abdominoplastia",
    "lipoaspiracao",
    "braquioplastia",
    "ninfoplastia",
  ]) {
    const reply = buildSurgicalPriceSuggestedReply({
      patientName: "Maria",
      procedure,
    });

    assert.match(reply, /quanto-custa-cirurgia-plastica-corporal-sao-paulo/);
    assert.doesNotMatch(reply, /quanto-custa-cirurgia-plastica-facial-sao-paulo/);
    assert.doesNotMatch(reply, /quanto-custa-cirurgia-plastica-mama-sao-paulo/);
  }
});

test("offers the facial guide only once in the conversation", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "blefaroplastia",
    recentConversation: [
      {
        role: "assistant",
        text:
          "Veja este guia: https://draamandaschroeder.com.br/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo?utm_source=whatsapp",
      },
    ],
  });

  assert.match(reply, /entre R\$ 18 mil e R\$ 23 mil/);
  assert.doesNotMatch(
    reply,
    /quanto-custa-cirurgia-plastica-facial-sao-paulo/,
  );
});

test("the range message does not repeat a composition guide already shared", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "lifting_facial",
    recentConversation: [
      {
        role: "user",
        text:
          "Olá, li o conteúdo sobre o valor do lifting facial: https://draamandaschroeder.com.br/conteudos/quanto-custa-lifting-facial-sao-paulo/",
      },
    ],
  });

  assert.match(reply, /entre R\$ 26 mil e R\$ 42 mil/);
  assert.doesNotMatch(reply, /https?:\/\//);
});

test("delivers the approved range after a cervical patient accepts the offer", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Adriana",
    procedure: "lifting_cervical",
    directToPatient: true,
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text: "Este conteúdo explica de forma simples o que costuma compor o valor de uma cirurgia facial: https://draamandaschroeder.com.br/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/\n\nSe você quiser, posso te passar uma faixa geral como referência inicial.",
      },
    ],
  });

  assert.match(reply, /^Claro, Adriana\./);
  assert.match(
    reply,
    /cervicoplastia \(lifting cervical\) tem uma referência entre R\$ 18 mil e R\$ 26 mil/i,
  );
  assert.doesNotMatch(reply, /Minilifting|R\$ 25 mil/i);
  assert.doesNotMatch(reply, /Lifting facial.+R\$ 26 mil e R\$ 42 mil/is);
  assert.match(reply, /não é um orçamento fechado/i);
  assert.match(reply, /conforme o plano cirúrgico, a equipe/i);
  assert.doesNotMatch(reply, /condições?.+confirmação humana/i);
  assert.doesNotMatch(reply, /https?:\/\//);
});

test("the cervical range does not send an unrequested guide", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Adriana",
    procedure: "lifting_cervical",
    directToPatient: true,
    recentConversation: [
      {
        role: "assistant",
        source: "bruna",
        text: "Se você quiser, posso te passar uma faixa geral como referência inicial.",
      },
    ],
  });

  assert.doesNotMatch(reply, /quanto-custa-cirurgia-plastica-facial-sao-paulo/);
  assert.doesNotMatch(reply, /quanto-custa-lifting-facial-sao-paulo/);
  assert.equal((reply.match(/https?:\/\//g) || []).length, 0);
});

test("patient-facing price replies never expose internal confirmation language", () => {
  const replies = [
    buildSurgicalInitialPriceReply({
      patientName: "Maria",
      procedure: "lifting_facial",
      currentText: "Qual o valor e como funciona o pagamento?",
    }),
    buildSurgicalPriceSuggestedReply({
      patientName: "Maria",
      procedure: "lifting_facial",
      directToPatient: true,
    }),
    buildSurgicalPriceSuggestedReply({
      patientName: "Maria",
      procedure: "lifting_cervical",
      directToPatient: true,
    }),
    buildSurgicalPriceSuggestedReply({
      patientName: "Maria",
      procedure: "otoplastia",
      directToPatient: true,
    }),
    buildSurgicalPriceHoldingReply({
      patientName: "Maria",
      procedure: "blefaroplastia",
    }),
  ];

  for (const reply of replies) {
    assert.doesNotMatch(
      reply,
      /condições?.{0,60}(?:dependem|dependem dessa).{0,60}confirmação humana/i,
    );
    assert.doesNotMatch(reply, /condições exatas dependem dessa confirmação/i);
  }
});

test("the first lifting price answer stays concise when a guide is already in the history", () => {
  const reply = buildSurgicalInitialPriceReply({
    patientName: "Maria",
    procedure: "lifting_facial",
    recentConversation: [
      {
        role: "assistant",
        text: "Veja https://draamandaschroeder.com.br/conteudos/quanto-custa-lifting-facial-sao-paulo/",
      },
    ],
  });

  assert.match(reply, /A Dra\. Amanda confirma o orçamento depois da avaliação/i);
  assert.equal((reply.match(/\?/g) || []).length, 0);
  assert.doesNotMatch(reply, /o que mais te incomoda/i);
  assert.doesNotMatch(reply, /R\$ 18 mil|R\$ 26 mil/);
  assert.doesNotMatch(reply, /https?:\/\//);
  assert.doesNotMatch(reply, /faixa geral de valores como ponto de partida/i);
});

test("the first body price answer uses the body composition guide", () => {
  const reply = buildSurgicalInitialPriceReply({
    patientName: "Maria",
    procedure: "abdominoplastia",
  });

  assert.match(reply, /A Dra\. Amanda confirma o orçamento depois da avaliação/i);
  assert.equal((reply.match(/\?/g) || []).length, 0);
  assert.doesNotMatch(reply, /R\$ 18 mil|R\$ 26 mil/);
  assert.doesNotMatch(reply, /quanto-custa-cirurgia-plastica-corporal-sao-paulo/);
  assert.doesNotMatch(reply, /quanto-custa-(?:cirurgia-plastica-facial|lifting-facial)/);
  assert.doesNotMatch(reply, /faixa geral de valores como ponto de partida/i);
  assert.equal((reply.match(/https?:\/\//g) || []).length, 0);
});

test("the first breast price answer uses the breast composition guide", () => {
  const reply = buildSurgicalInitialPriceReply({
    patientName: "Maria",
    procedure: "mastopexia",
  });

  assert.doesNotMatch(reply, /quanto-custa-cirurgia-plastica-mama-sao-paulo/);
  assert.doesNotMatch(reply, /quanto-custa-cirurgia-plastica-(?:facial|corporal)-sao-paulo/);
  assert.doesNotMatch(reply, /faixa geral de valores como ponto de partida/i);
  assert.equal((reply.match(/https?:\/\//g) || []).length, 0);
});

test("does not replace the composition guide with the main lifting page", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "lifting_facial",
    referenceCategory: "site_page",
    sourceReference: "Lifting Facial",
  });

  assert.match(reply, /entre R\$ 26 mil e R\$ 42 mil/);
  assert.match(reply, /quanto-custa-lifting-facial-sao-paulo/);
  assert.doesNotMatch(
    reply,
    /https:\/\/draamandaschroeder\.com\.br\/lifting-facial\//,
  );
});

test("keeps only the composition guide in a lifting price answer", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "lifting_facial",
    recentConversation: [
      {
        role: "assistant",
        text:
          "Veja https://draamandaschroeder.com.br/lifting-facial/",
      },
    ],
  });

  assert.doesNotMatch(
    reply,
    /https:\/\/draamandaschroeder\.com\.br\/lifting-facial\//,
  );
  assert.match(reply, /quanto-custa-lifting-facial-sao-paulo/);
  assert.equal((reply.match(/https?:\/\//g) || []).length, 1);
});

test("lifting links remain complete and free of invisible characters", () => {
  const reply = buildSurgicalPriceSuggestedReply({
    patientName: "Maria",
    procedure: "lifting_facial",
    referenceCategory: "meta_coded",
    sourceReference: "M26F01W-C06H01",
  });

  assert.match(
    reply,
    /https:\/\/draamandaschroeder\.com\.br\/conteudos\/quanto-custa-lifting-facial-sao-paulo\//,
  );
  assert.equal((reply.match(/https?:\/\//g) || []).length, 1);
  assert.doesNotMatch(reply, /[\u200B-\u200D\u2060\uFEFF]/);
});

test("price review alert contains the original question and a copyable answer", () => {
  const alert = buildPriceReviewAlert({
    patientName: "Maria",
    patientMessage: "Qual o valor da blefaroplastia superior?",
    procedure: "blefaroplastia",
  });

  assert.match(alert, /PREÇO CIRÚRGICO — REVISAR/);
  assert.match(alert, /Qual o valor da blefaroplastia/);
  assert.match(alert, /VALOR NÃO ENVIADO/);
  assert.match(alert, /Revise e copie manualmente/);
  assert.match(alert, /entre R\$ 14 mil e R\$ 18 mil/);
  assert.doesNotMatch(alert, /R\$ 19\.900|R\$ 21\.000/);
  assert.doesNotMatch(alert, /parcelamento antecipado|desconto à vista/);
  assert.match(alert, /Base histórica interna/);
  assert.match(alert, /confirmar valores atuais/);
  assert.match(alert, /não é um orçamento fechado/);
  assert.match(alert, /equipe, o hospital, a anestesia e os materiais/i);
  assert.match(alert, /quanto-custa-cirurgia-plastica-facial-sao-paulo/);
  assert.doesNotMatch(alert, /Prefere manhã ou tarde|posso verificar horários/i);
  assert.ok(alert.length <= 1600); // Internal email keeps source and the complete draft.
});

test("price review alert preserves the one-guide-per-conversation rule", () => {
  const alert = buildPriceReviewAlert({
    patientName: "Maria",
    patientMessage: "Qual o valor da blefaroplastia superior?",
    procedure: "blefaroplastia",
    recentConversation: [
      {
        role: "assistant",
        text:
          "Guia: https://draamandaschroeder.com.br/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/",
      },
    ],
  });

  assert.match(alert, /entre R\$ 14 mil e R\$ 18 mil/);
  assert.doesNotMatch(
    alert,
    /quanto-custa-cirurgia-plastica-facial-sao-paulo/,
  );
});

test("recognizes a price request preserved under a known-patient policy", () => {
  assert.equal(
    isSurgicalPriceReview(
      {
        route: "human_review",
        reviewReason: "known_patient_active_care",
      },
      {
        route: "human_review",
        reason: "known_patient_active_care",
        requestReason: "surgical_price_review",
      },
    ),
    true,
  );
});

test('a semantic unknown subject cannot inherit the stale price plan', () => {
  assert.equal(isSurgicalPriceReview({route:'human_review',replyCode:null,reviewReason:'orcamento_avaliacao_a_distancia'}),false);
  assert.equal(isSurgicalPriceReview({route:'human_review',replyCode:'UNKNOWN-REVIEW-01',reviewReason:'unknown_digest:consulta_online'},
    {reason:'lifting_price_range_already_sent_review'}),false);
  assert.equal(isSurgicalPriceReview({route:'human_review',replyCode:'UNKNOWN-REVIEW-01',reviewReason:'unknown_digest:preco_cirurgia'},
    {reason:'lifting_price_range_already_sent_review'}),true);
});

test("recognizes price decisions that must remain human-reviewed", () => {
  assert.equal(
    isSurgicalPriceReview(
      {
        route: "human_review",
        reviewReason: "price_range_requested",
      },
      { reason: "known_conversation_continuation" },
    ),
    true,
  );

  assert.equal(
    isSurgicalPriceReview(
      {
        route: "standard_reply",
        reviewReason: "price_range_requested",
      },
      {},
    ),
    false,
  );
});

test("pending hospital quote creates only a copyable human alert", () => {
  const plan = {
    route: "human_review",
    reason: "pending_hospital_quote_followup",
  };
  const alert = buildPendingHospitalQuoteAlert({
    patientName: "M\u00f4nica Mussolino",
    patientMessage:
      "Quando tiver o valor do hospital, poderia me informar?",
  });

  assert.equal(isSurgicalPriceReview(plan, plan), false);
  assert.match(alert, /OR\u00c7AMENTO HOSPITALAR/);
  assert.match(alert, /N\u00c3O RESPONDER AUTOMATICAMENTE/);
  assert.match(alert, /Estamos confirmando o valor do hospital/);
  assert.match(alert, /retornaremos assim que tivermos/);
});
