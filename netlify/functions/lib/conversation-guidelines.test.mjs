import assert from "node:assert/strict";
import test from "node:test";
import {
  buildConversationGuidelines,
  CONVERSATION_GUIDELINES,
} from "./conversation-guidelines.mjs";
import { containsApprovedSurgicalRange, hasIsolatedLipoPapadaScope, hasOnlyApprovedSurgicalAmounts, SURGICAL_PRICE_DISCLOSURE, FIRST_PRICE_DISCLOSURE } from "./surgical-price-policy.mjs";

test("só a prévia financeira inicial recebe a orientação de escuta e sua própria ressalva", () => {
  const contract = {owner:"bruna", allowedResponseKind:"direct_answer", unresolvedIntents:["price_surgery"]};
  const hints = {deterministicReplyPreview: FIRST_PRICE_DISCLOSURE};
  const initial = buildConversationGuidelines({contract, hints});
  assert.ok(initial.includes(FIRST_PRICE_DISCLOSURE));
  assert.ok(!initial.includes(SURGICAL_PRICE_DISCLOSURE));
  assert.match(initial, /Não condicione o valor a uma resposta/);
  for (const overrides of [{urgent:true}, {humanPending:true}, {contract:{...contract,owner:"human_team"}},
    {contract:{...contract,unresolvedIntents:["price_surgery","recovery"]}}, {hints:{}}]) {
    assert.ok(!buildConversationGuidelines({contract,hints,...overrides}).includes(FIRST_PRICE_DISCLOSURE));
  }
});

test("contextual replies preserve the literal approved financial passage without dropping other questions", () => {
  for (const conversionExperienceEnabled of [false, true]) {
    const guidelines = buildConversationGuidelines({ conversionExperienceEnabled });
    const contextual = guidelines.split("\n").find(line => line.startsWith("- Redação contextual:"));
    assert.match(contextual, /copie literalmente de policyHints\.deterministicReplyPreview o trecho financeiro aprovado/);
    assert.match(contextual, /nome do procedimento, faixa com a mesma grafia, símbolos e conectivo, e ressalva comercial integral/);
    assert.match(contextual, /Contextualize somente ao redor desse trecho/);
    assert.doesNotMatch(contextual, /Esses códigos aprovam os fatos, não uma frase obrigatória/);
    assert.match(guidelines, /redija uma única resposta contextual que cubra todos eles/);
    assert.match(guidelines, /sem devolver só o preço ou outra parte isolada/);
    const compound = guidelines.split("\n").find(line => line.startsWith("- Quando a pessoa perguntar sobre procedimento, valor e recuperação"));
    const range = compound.match(/R\$ 12 mil\s+\w+\s+R\$ 18 mil/)?.[0];
    assert.equal(containsApprovedSurgicalRange(`Lipo de papada isolada: ${range}`, "lipo_papada"), true);
  }
  // This is the wording distinction that blocked the hosted photo/price case.
  // The instructions must match the unchanged monetary owner, including its
  // refusal of paraphrased connectors, altered bounds and added amounts.
  const approved = `A referência para lifting facial é de R$ 26 mil e R$ 42 mil. ${SURGICAL_PRICE_DISCLOSURE}`;
  assert.equal(hasOnlyApprovedSurgicalAmounts(approved), true);
  for (const invalid of [
    approved.replace("R$ 26 mil e R$ 42 mil", "R$ 26 mil a R$ 42 mil"),
    approved.replace("R$ 26 mil", "R$ 25 mil"),
    approved.replace("R$ 42 mil", "R$ 43 mil"),
    `${approved} Hospital R$ 5 mil.`,
    `${approved} Lifting facial: R$ 26 mil e R$ 42 mil.`,
  ]) assert.equal(hasOnlyApprovedSurgicalAmounts(invalid), false);
});

test("procedure classification keeps consultation modality in the conversation topic", () => {
  for (const conversionExperienceEnabled of [false, true]) {
    const guidelines = buildConversationGuidelines({ conversionExperienceEnabled });
    assert.match(guidelines, /procedure identifica o procedimento cirúrgico, estético ou a área de avaliação/);
    assert.match(guidelines, /consulta_online, teleconsulta, consulta_presencial, online e presencial não são valores de procedure/);
    assert.match(guidelines, /modalidade.*conversationState\.activeTopic/);
    assert.match(guidelines, /Sem procedimento confiável.*procedure="unknown"/);
    assert.match(guidelines, /correção explícita mais recente.*prevalece sobre procedureContext/);
    assert.match(guidelines, /Outros procedimentos legítimos continuam permitidos/);
  }
});

test('contextual wording is based on facts and obligations rather than a code whitelist',()=>{
  const line=CONVERSATION_GUIDELINES.split('\n').find(value=>value.startsWith('- Redação contextual:'));
  assert.match(line,/prévias informativas confirmadas integralmente, independentemente do código/);
  assert.match(line,/esclarecimento específico.*pode usar alternativas/);
  assert.match(line,/Respeite recusas, não repita ofertas/);
  assert.match(line,/Nas cópias operacionais de agenda, confirmação de efeitos e pendências humanas, use replyWording="approved_exact"/);
  assert.doesNotMatch(line,/nos códigos|Nos demais códigos/);
  assert.match(CONVERSATION_GUIDELINES,/Cumpra primeiro a explicação aceita; depois, no máximo uma pergunta específica/);
  assert.doesNotMatch(CONVERSATION_GUIDELINES,/Não acrescente pergunta, CTA ou link/);
});

test("all price sections agree with the isolated papada policy without authorizing associations", () => {
  for (const conversionExperienceEnabled of [false, true]) {
    const guidelines = buildConversationGuidelines({ conversionExperienceEnabled });
    const lines = guidelines.split("\n");
    for (const section of ["- Na pergunta explícita de preço", "- Faixas privadas aprovadas", "- Se, durante uma conversa noturna"]) {
      const rule = lines.find(line => line.startsWith(section));
      assert.ok(rule, section);
      assert.match(rule, /lipo de papada isolada/, section);
    }
    const ranges = lines.find(line => line.startsWith("- Faixas privadas aprovadas"));
    assert.equal(containsApprovedSurgicalRange(ranges, "lipo_papada"), true);
    assert.doesNotMatch(guidelines, /não libera preço de lipo isolada/);
    assert.match(guidelines, /não cobre platisma, retirada de pele, associação ou lipo corporal/);
    assert.match(guidelines, /escopo sem faixa autorizada.*human_review/);
    assert.match(guidelines, /uma única vez por contexto/);
    assert.match(guidelines, /Entre 0h e 5h59, aplique contenção/);
  }
  assert.equal(hasIsolatedLipoPapadaScope("Qual o valor da lipo de papada isolada?"), true);
  for (const scope of ["com platismoplastia", "com retirada de pele", "com tratamento muscular", "junto com preenchimento"]) {
    assert.equal(hasIsolatedLipoPapadaScope(`Qual o valor da lipo de papada ${scope}?`), false, scope);
  }
  assert.equal(hasIsolatedLipoPapadaScope("Qual o valor da lipo corporal?"), false);
});

test("name collection never overrides a useful question or demands a name before answering", () => {
  assert.doesNotMatch(CONVERSATION_GUIDELINES, /responda brevemente à intenção e termine com a única pergunta/);
  assert.match(CONVERSATION_GUIDELINES, /pergunte "Como posso te chamar\?" somente se não houver outra pergunta útil/);
  assert.match(CONVERSATION_GUIDELINES, /Em continuidade, siga sem nome/);
});

test("nighttime price guidance does not reinstate an unsolicited mandatory guide", () => {
  assert.doesNotMatch(CONVERSATION_GUIDELINES, /com as ressalvas e o guia correspondente/);
  assert.match(CONVERSATION_GUIDELINES, /com as ressalvas obrigatórias; o guia só entra se solicitado/);
});

test("personal concerns get brief useful information without copying human sales scripts", () => {
  for (const pattern of [/não é uma nova fonte de fatos clínicos/, /não acrescente um link apenas porque está disponível/, /Não repita o relato como pergunta de confirmação/, /Papada não significa indicação de lipo/, /não pede orientação para emagrecer/, /Não confunda residência na UNICAMP/, /Uma pergunta só cabe se/]) assert.match(CONVERSATION_GUIDELINES,pattern);
  assert.doesNotMatch(CONVERSATION_GUIDELINES,/Só deixe de usá-lo se a rota final/);
});

test("conversion appendix is default-off and is appended only when explicitly enabled", () => {
  assert.equal(buildConversationGuidelines(), CONVERSATION_GUIDELINES);
  assert.equal(
    buildConversationGuidelines({ conversionExperienceEnabled: false }),
    CONVERSATION_GUIDELINES,
  );

  const enabled = buildConversationGuidelines({
    conversionExperienceEnabled: true,
  });
  assert.ok(enabled.startsWith(CONVERSATION_GUIDELINES));
  assert.match(enabled, /Experiência conversacional de conversão v1/);
  assert.match(enabled, /todas as mensagens recentes/i);
  assert.match(enabled, /Salvaguardas clínicas e comerciais são internas/i);
});

test("conversion playbook defines identity, progression and low-friction qualification", () => {
  assert.match(
    CONVERSATION_GUIDELINES,
    /Eu sou a Bruna, assistente da Clínica LIV Faria Lima/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /comece sempre com "Olá"/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Nunca inicie diretamente por "Eu sou a Bruna"/,
  );
  assert.match(CONVERSATION_GUIDELINES, /Como posso te chamar/);
  assert.match(CONVERSATION_GUIDELINES, /no máximo uma pergunta útil/);
  assert.match(CONVERSATION_GUIDELINES, /Meta\/Facebook\/Instagram/);
  assert.match(CONVERSATION_GUIDELINES, /metaAdContext/);
  assert.match(CONVERSATION_GUIDELINES, /interesse legítimo na clínica/);
  assert.match(CONVERSATION_GUIDELINES, /não invente procedimento/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /Google, Meta e WhatsApp direto seguem a mesma estratégia central/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /A mensagem atual e o histórico sempre prevalecem sobre a origem/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /nunca presuma que alguém está pronto para agendar por ter vindo do Google/,
  );
  assert.match(CONVERSATION_GUIDELINES, /Não ofereça quatro caminhos em forma de menu/);
  assert.match(CONVERSATION_GUIDELINES, /pergunte de forma aberta/);
  assert.doesNotMatch(
    CONVERSATION_GUIDELINES,
    /Qual é sua principal dúvida agora: o procedimento, a recuperação, os valores ou a consulta/,
  );
  assert.match(CONVERSATION_GUIDELINES, /O que você gostaria de entender ou melhorar/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /Não abra a conversa perguntando "o que incomoda"/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Identifique todas as perguntas, pedidos e informações novas/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /responda as duas antes de qualificar/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Uma pergunta de continuidade é opcional, não obrigatória/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /não força avanço/,
  );
});

test("playbook protects price, scheduling, continuity and human handoff", () => {
  assert.match(CONVERSATION_GUIDELINES, /appointment_review/);
  assert.match(CONVERSATION_GUIDELINES, /duas opções/);
  assert.match(CONVERSATION_GUIDELINES, /não responda apenas que "depende"/i);
  assert.match(
    CONVERSATION_GUIDELINES,
    /Transparência vem antes das condições de pagamento/,
  );
  assert.match(CONVERSATION_GUIDELINES, /consulta presencial custa R\$ 500/);
  assert.match(CONVERSATION_GUIDELINES, /Pix, débito ou parcelamento/);
  assert.match(CONVERSATION_GUIDELINES, /emissão de nota fiscal/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /Não mencione Imposto de Renda espontaneamente/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Se a consulta ainda não tiver sido explicada, acrescente somente uma frase curta/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /omita a explicação inteira para não soar repetitivo/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /oferta opcional e sem interrogação para verificar opções de horário/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /não peça dias ou período nessa etapa/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /endereço em texto simples somente se ele ainda não tiver sido informado no histórico/,
  );
  assert.match(CONVERSATION_GUIDELINES, /Nunca prometa dedução, restituição/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /parcelado antecipadamente com quitação antes do procedimento/,
  );
  assert.match(CONVERSATION_GUIDELINES, /desconto à vista/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /Para qualquer outro procedimento já identificado ou escopo sem faixa autorizada pelo plano determinístico, toda pergunta de preço, inclusive a primeira, usa human_review/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /minilifting entre R\$ 18 mil e R\$ 25 mil/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /lifting facial entre R\$ 26 mil e R\$ 42 mil/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /exclusivamente cervicoplastia entre R\$ 18 mil e R\$ 26 mil/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /nunca inclua minilifting ou lifting facial na resposta cervical/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /otoplastia[\s\S]{0,220}R\$ 8 mil e R\$ 14 mil/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /“otomodelação” como um nome ambíguo usado para técnicas diferentes/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Não presuma injetáveis, ausência de cirurgia, duração temporária/,
  );
  assert.match(CONVERSATION_GUIDELINES, /margem de 10% abaixo/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /não diga que ela inclui, engloba ou considera um item específico/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Como funciona a consulta\/avaliação/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /pergunta informativa, não um pedido de agenda/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /resposta padrão baseada na tabela interna/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /faixa aprovada já no primeiro pedido/i,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /alerta interno com resposta sugerida/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Para qualquer outro procedimento já identificado ou escopo sem faixa autorizada pelo plano determinístico, toda pergunta de preço, inclusive a primeira, usa human_review/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Não pergunte novamente se a pessoa quer saber o valor/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Uma resposta curta como "Sim" ou "Pode me passar" só conta como aceite/,
  );
  assert.match(CONVERSATION_GUIDELINES, /Pergunta apenas sobre pagamento, recusa de valores e prefill genérico não autorizam faixa/);
  assert.match(CONVERSATION_GUIDELINES, /não envie guia nem resposta comercial diretamente/);
  assert.match(CONVERSATION_GUIDELINES, /não é um orçamento fechado/i);
  assert.match(
    CONVERSATION_GUIDELINES,
    /não apresente honorários isolados|faixa não representa honorários isolados/i,
  );
  assert.match(CONVERSATION_GUIDELINES, /quanto-custa-lifting-facial-sao-paulo/);
  assert.match(CONVERSATION_GUIDELINES, /Em novo pedido de repetir ou negociar a mesma faixa já enviada no contexto recente, use human_review/i);
  assert.match(CONVERSATION_GUIDELINES, /valor individual é definido após avaliação/i);
  assert.doesNotMatch(
    CONVERSATION_GUIDELINES,
    /As condições exatas dependem da confirmação humana/i,
  );
  assert.match(CONVERSATION_GUIDELINES, /use human_review/);
  assert.match(CONVERSATION_GUIDELINES, /mais de sete dias/);
  assert.match(CONVERSATION_GUIDELINES, /Não repita a apresentação ou as credenciais/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /responda somente ao detalhe novo/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /permaneça em silêncio/,
  );
  assert.match(CONVERSATION_GUIDELINES, /não tiver sido executada/);
  assert.match(CONVERSATION_GUIDELINES, /duas opções reais de horário/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /responder a uma retomada automática.*novo turno ativo da paciente/s,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /não permaneça em silêncio apenas porque a mensagem anterior foi programada/,
  );
  assert.match(CONVERSATION_GUIDELINES, /cerca de 24 horas/);
  assert.match(CONVERSATION_GUIDELINES, /cerca de 72 horas/);
  assert.match(CONVERSATION_GUIDELINES, /Depois de duas retomadas/);
});

test("playbook uses approved site content at a strategic moment", () => {
  assert.match(CONVERSATION_GUIDELINES, /Não troque apenas as palavras para repetir o mesmo conteúdo/);
  assert.match(CONVERSATION_GUIDELINES, /não reiniciam o assunto/);
  assert.match(CONVERSATION_GUIDELINES, /nunca remova uma ressalva necessária/);
  assert.match(CONVERSATION_GUIDELINES, /passagem pelo site mesmo quando source é Google ou Meta/);
  assert.match(CONVERSATION_GUIDELINES, /Não presuma que a pessoa leu toda a página/);
  assert.match(CONVERSATION_GUIDELINES, /sem perguntar novamente/);
  assert.match(CONVERSATION_GUIDELINES, /pedido explícito de reenvio ou de acesso a uma seção/);
  assert.match(CONVERSATION_GUIDELINES, /siteResource/);
  assert.match(CONVERSATION_GUIDELINES, /approvedClinicalFacts/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /Em uma mensagem com várias perguntas, avalie cada parte separadamente/,
  );
  assert.match(CONVERSATION_GUIDELINES, /única URL autorizada/);
  assert.match(CONVERSATION_GUIDELINES, /URL deve aparecer por extenso/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /Artigo de preço é complementar e opcional/,
  );
  assert.match(CONVERSATION_GUIDELINES, /página geral/);
  assert.match(CONVERSATION_GUIDELINES, /depois dessa resposta significativa/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /prefira a página completa desse procedimento/,
  );
  assert.match(CONVERSATION_GUIDELINES, /seção de resultados/);
  assert.match(CONVERSATION_GUIDELINES, /casos reais ou antes e depois/);
  assert.match(CONVERSATION_GUIDELINES, /material educativo/);
  assert.match(CONVERSATION_GUIDELINES, /limita o envio proativo a um material/);
  assert.match(CONVERSATION_GUIDELINES, /não repita URLs ou páginas já presentes/);
  assert.match(CONVERSATION_GUIDELINES, /Para lifting facial, o recurso específico solicitado é/);
  assert.match(CONVERSATION_GUIDELINES, /nunca use o guia de custos faciais para mama, corpo ou cirurgia íntima/i);
  assert.match(CONVERSATION_GUIDELINES, /resposta sugerida usa o guia de mama ou corporal correspondente/i);
  assert.match(
    CONVERSATION_GUIDELINES,
    /responda primeiro como o procedimento funciona em linguagem simples/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /envie a página completa daquele procedimento, nunca a página geral/,
  );
  assert.match(CONVERSATION_GUIDELINES, /reposiciona tecidos que perderam sustentação/);
});

test("playbook states credentials and location precisely", () => {
  assert.match(
    CONVERSATION_GUIDELINES,
    /residência médica em Cirurgia Plástica pela Unicamp/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /pós-graduação em Cosmiatria e Procedimentos pelo Einstein/,
  );
  assert.match(CONVERSATION_GUIDELINES, /atuação com foco em cirurgias da face/);
  assert.match(CONVERSATION_GUIDELINES, /CRM-SP 191605/);
  assert.match(CONVERSATION_GUIDELINES, /RQE 110472/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /membro da Sociedade Brasileira de Cirurgia Plástica \(SBCP\)/,
  );
  assert.match(CONVERSATION_GUIDELINES, /R\. Pais Leme, 215, cj\. 710/);
  assert.match(CONVERSATION_GUIDELINES, /CEP 05424-150/);
  assert.match(CONVERSATION_GUIDELINES, /maps\.app\.goo\.gl\/yDFBmbcn5oDpHSM46/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /nunca afirme que ela fica na própria Avenida Faria Lima/,
  );
  assert.doesNotMatch(
    CONVERSATION_GUIDELINES,
    /cirurgiã plástica formada pela UNICAMP/,
  );
});

test("playbook handles trust barriers without unsupported claims", () => {
  assert.match(CONVERSATION_GUIDELINES, /compensar por ser jovem/);
  assert.match(CONVERSATION_GUIDELINES, /Resultado artificial/);
  assert.match(CONVERSATION_GUIDELINES, /Não prometa ausência de risco/);
  assert.match(CONVERSATION_GUIDELINES, /Não prometa naturalidade ou resultado/);
  assert.match(CONVERSATION_GUIDELINES, /sem usar "investimento" como eufemismo/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /Não transforme a formação em bloco de abertura/,
  );
});

test("playbook handles appearance insecurity without exploiting it", () => {
  assert.match(
    CONVERSATION_GUIDELINES,
    /decisão informada, não convencê-la a operar/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /reconheça o sentimento sem confirmar que existe um defeito/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /não peça que descreva novamente o que deseja mudar ou preservar/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /a consulta não pressupõe cirurgia/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /não envie antes e depois e não faça retomada comercial/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Não diagnostique condição psicológica pelo WhatsApp/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Não use antes e depois para provocar comparação/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /não repita nem amplifique esse rótulo/i,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Seja sempre educada, empática, gentil e respeitosa/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Quando uma foto de rosto ou corpo fizer parte de contexto assistencial, agradeça de forma simples/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Cartaz, tabela de preços, catálogo, oferta de fornecedor ou outra propaganda identificável usa ignore/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Não presuma que o momento é íntimo, sensível ou vulnerável/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /não exponha frases técnicas como "sem concluir diagnóstico ou indicação apenas pela imagem"/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Nunca elogie, critique, compare ou interprete o corpo mostrado/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /não transforme a vulnerabilidade em argumento para consulta ou cirurgia/,
  );
});

test("playbook prohibits unfinished or contaminated outbound content", () => {
  assert.match(CONVERSATION_GUIDELINES, /Nunca produza placeholders/);
  assert.match(CONVERSATION_GUIDELINES, /cartões vCard/);
  assert.match(CONVERSATION_GUIDELINES, /links incompletos/);
  assert.match(CONVERSATION_GUIDELINES, /horário duplicados/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /Códigos de campanha, JID, Opportunity ID, Event ID, Message ID, Template ID, replyCode/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Nunca os repita, explique ou mencione em uma resposta ao paciente/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /pode desconsiderá-la e que isso não muda o atendimento/,
  );
  assert.doesNotMatch(
    CONVERSATION_GUIDELINES,
    /explique apenas que é um código interno para identificar o anúncio/,
  );
});

test("playbook ignores commercial and unrelated approaches while preserving context", () => {
  assert.match(CONVERSATION_GUIDELINES, /proposta de parceria comercial/);
  assert.match(CONVERSATION_GUIDELINES, /Não gaste uma resposta de cortesia/);
  assert.match(CONVERSATION_GUIDELINES, /convite pessoal, flerte, paquera/);
  assert.match(CONVERSATION_GUIDELINES, /use o histórico/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /ambígua, potencialmente relevante e segura, peça um único esclarecimento específico/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /risco clínico, cuidado em andamento ou dado operacional protegido, use human_review/,
  );
});

test("playbook keeps a direct Instagram request separate from ad references", () => {
  assert.match(
    CONVERSATION_GUIDELINES,
    /Envie somente https:\/\/www\.instagram\.com\/dra\.amanda_plastica\//,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Não explique referência, código ou anúncio apenas porque eles apareceram no histórico/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Se a mensagem atual perguntar explicitamente.*use somente a tranquilização neutra/s,
  );
});

test("playbook keeps minors in human review with one bounded acknowledgement", () => {
  assert.match(
    CONVERSATION_GUIDELINES,
    /criança, bebê, adolescente ou menor de idade/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /use human_review, automaticAllowed false, replyCode "UNKNOWN-REVIEW-01"/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Não forneça orientação clínica, indicação, técnica, preço, agenda nem CTA comercial/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Se houver qualquer sinal de urgência, preserve urgent true e não envie essa ciência de espera/,
  );
});

test("playbook treats structured prefills only as context", () => {
  assert.match(CONVERSATION_GUIDELINES, /templateId procedure_evaluation_v1/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /nunca basta para qualificar o lead, gerar conversão offline, encaminhar agenda/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /O que você gostaria de entender primeiro\?/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /apelido ambíguo, sigla, nome de empresa, marca, cargo, frase/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /emoji ou enfeite isolado no início ou no fim pode ser ignorado somente quando o texto restante já for um nome pessoal claro/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /nunca remova números, símbolos internos ou termos comerciais para forçar um nome/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /pergunte "Como posso te chamar\?" somente se não houver outra pergunta útil/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /essa pergunta substitui a pergunta genérica de continuidade; nunca faça as duas/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Só peça dias e período depois que a pessoa escrever por conta própria/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /Aplique a mesma qualidade a toda origem — site, Google, Meta ou WhatsApp direto/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /procedimentos de qualquer volume de procura/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /ninfoplastia e outros contextos íntimos, destaque privacidade e avaliação individual/,
  );
});

test("playbook requires explicit semantic reopening and complete deterministic fit", () => {
  assert.match(CONVERSATION_GUIDELINES, /CONTEXT-CONTINUE-01/);
  assert.match(CONVERSATION_GUIDELINES, /context_continue:<tema>/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /cumpra diretamente a explicação prometida/,
  );
  assert.match(CONVERSATION_GUIDELINES, /CONTEXT-REOPEN-01/);
  assert.match(CONVERSATION_GUIDELINES, /context_reopen:<tema>/);
  assert.match(CONVERSATION_GUIDELINES, /resolver integralmente todos os pedidos seguros/);
  assert.match(CONVERSATION_GUIDELINES, /deterministicReplyPreview/);
  assert.match(CONVERSATION_GUIDELINES, /unansweredPatientBlock/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /não trate a última linha como se apagasse as anteriores/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /redija uma única resposta contextual que cubra todos eles/,
  );
  assert.match(CONVERSATION_GUIDELINES, /CONTEXT-CLARIFY-01/);
  assert.match(CONVERSATION_GUIDELINES, /UNKNOWN-CLARIFY-01/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /comparação entre minilifting e lifting facial/i,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /rascunho natural e pronto para conferência humana/i,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /abrir uma ação operacional com contexto para a equipe/i,
  );
});

test("playbook adapts to stage and does not manufacture conversational progress", () => {
  assert.match(CONVERSATION_GUIDELINES, /Pesquisando:/);
  assert.match(CONVERSATION_GUIDELINES, /Comparando ou com objeção:/);
  assert.match(CONVERSATION_GUIDELINES, /Pronta para agendar:/);
  assert.match(CONVERSATION_GUIDELINES, /Encerrando:/);
  assert.match(
    CONVERSATION_GUIDELINES,
    /pare de qualificar, apresentar credenciais ou enviar links/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /não contenha pergunta, pedido ou ação pendente/,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /mencione pelo menos um elemento concreto do que ela disse/,
  );
});

test("playbook separates returning patients from acquisition leads", () => {
  assert.match(
    CONVERSATION_GUIDELINES,
    /patientRelationship informa somente o estado operacional/i,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /não trate a pessoa como lead novo/i,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /appointment_scheduled, consultation_completed, surgical_planning ou active_postop/i,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /não envie site espontaneamente/i,
  );
});

test("playbook keeps acknowledged human commitments silent and clarifies generic facial price safely", () => {
  assert.match(
    CONVERSATION_GUIDELINES,
    /equipe já assumiu um compromisso concreto.*human_team/i,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /não responda, não faça nova pergunta/i,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /pálpebras, rosto ou pescoço\/papada/i,
  );
  assert.match(
    CONVERSATION_GUIDELINES,
    /sem faixa, guia, pagamento, desconto, promessa de retorno/i,
  );
});

test("full instructions retain the reviewed local opening policy, including the adapter suffix", async () => {
  const { createHash } = await import("node:crypto");
  const { buildConversationInstructions } = await import("./conversation-guidelines.mjs");
  for (const [enabled, hash] of [[false, "8c8b1e0d60db51a1ef0cb2ea9dd280d77577c56808522299d39db84b1e223747"],
    [true, "4a47f0dbeb44d0dfb1dfba933e60160f17330778f19dd4e78081ea1639cc657a"]]) {
    const options = { conversionExperienceEnabled: enabled };
    const full = buildConversationInstructions({ ...options, mode: "full" });
    assert.match(full, /Leia o bloco completo antes de responder.*preserve as datas informadas/);
    assert.match(full, /Recusa de conversar com robô pede atendimento humano.*sem presumir recusa a todo contato/);
    assert.match(full, /nota fiscal da consulta, confirme a emissão sem adicionar meios de pagamento/);
    assert.match(full, /Não transfira essas formas de pagamento à teleconsulta/);
    assert.match(full, /Registro de Qualificação de Especialista.*CFM/);
    assert.match(full, /Sem comparar categorias nem usar medo/);
    assert.match(full, /Pode responder em uma frase.*Não encene digitação/);
    assert.match(full, /Se o pedido já está claro, não peça o nome/);
    assert.match(full, /antes e depois, priorize a galeria do site.*privacidade.*outros casos na consulta/);
    if (enabled) assert.match(full, /comparando.*responda só ao pedido.*Se depois a pessoa pedir para marcar/);
    assert.match(full, /agradeça a confiança.*se estiver à vontade.*Não dispense a foto/);
    assert.equal(createHash("sha256").update(full).digest("hex"), hash);
    assert.equal(buildConversationInstructions(options), full);
    assert.equal(buildConversationInstructions({ ...options, mode: "modular" }), full);
  }
});

test("generic lifting openings retain the validated full prompt for a red discovery contract", () => {
  for (const procedure of ["lifting_facial", "lifting_cervical"]) {
    const context = { conversionExperienceEnabled: true, templateId: "procedure_evaluation_v1",
      contract: { stage: "discovery", risk: "red", owner: "bruna", allowedResponseKind: "direct_answer" },
      hints: { deterministicReplyProfessional: "amanda", deterministicReplyProcedure: procedure,
        deterministicReplyCode: "MARKETING-PREFILL-OPENING-01", deterministicReplyPreview: "Abertura aprovada" } };
    assert.equal(buildConversationGuidelines({ ...context, mode: "modular" }), buildConversationGuidelines(context));
  }
});

test("price and general recovery retain financial guidance; active care and a pending human task suppress it", () => {
  const contract = { stage: "research", risk: "green", owner: "bruna", allowedResponseKind: "direct_answer",
    unresolvedIntents: ["price_consultation", "recovery"] };
  const render = overrides => buildConversationGuidelines({ mode: "modular", contract, ...overrides });
  assert.match(render({}), /Preço e pagamento:/);
  assert.match(render({}), /Perguntas conjuntas:/);
  for (const overrides of [{ relationship: { state: "active_postop" } }, { urgent: true }, { humanPending: true },
    { contract: { ...contract, stage: "active_care" } }, { contract: { ...contract, allowedResponseKind: "none" } }]) {
    const prompt = render(overrides);
    assert.doesNotMatch(prompt, /Preço e pagamento:|Perguntas conjuntas:/);
    assert.match(prompt, /Relacionamento anterior:/);
    assert.match(prompt, /Para possível urgência/);
  }
});

test("clinical details follow the current question, professional and send contract", async () => {
  const {buildConversationInstructions} = await import("./conversation-guidelines.mjs");
  const contract = {owner:"bruna", risk:"green", stage:"consideration", allowedResponseKind:"direct_answer", maxLinks:1};
  const render = (currentText, overrides={}) => buildConversationInstructions({
    mode:"modular", conversionExperienceEnabled:true, professional:"amanda", procedure:"lifting_facial",
    contract, currentText, ...overrides,
  }).split("Orientação para este turno: ")[1]?.split("Use reviewedProcedureAnswers")[0] || "";
  assert.equal(render("Tenho medo de perder minha expressão"), "");
  assert.match(render("Tenho medo de perder minha expressão no lifting facial"), /foco em face/);
  assert.match(render("Tenho medo de perder minha expressão", {recentConversation:[{role:"patient",text:"Quero saber sobre lifting facial."}]}), /foco em face/);
  assert.match(render("O que está incluído no pacote?"), /pacotes cirúrgicos fechados.*Daniel Added.*USP/);
  assert.match(render("Onde ela opera?"), /hospitais autorizados/);
  assert.match(render("Qual a formação dela?"), /residências.*Unicamp/);
  assert.match(render("Qual é o RQE da médica?"), /2017.*RQE 110472.*Cosmiatria e Procedimentos pelo Einstein/);
  for (const question of ["Qual é o diferencial da clínica?", "Como funciona a cardiologia integrada?", "A primeira consulta inclui cardiologista?"]) {
    assert.match(render(question), /integração entre cirurgia plástica e cardiologia.*própria clínica.*pacotes cirúrgicos fechados.*Daniel Added, cardiologista formado pela USP/);
  }
  for (const procedure of ["otoplastia", "mastopexia", "abdominoplastia", "blefaroplastia"]) {
    assert.match(render("Como funciona a avaliação?", {procedure}), /fatos aprovados para o procedimento deste turno/);
  }
  assert.doesNotMatch(render("Como é a formação de cicatriz?"), /RQE|Einstein/);
  assert.equal(render("Como funciona a integração clínica?", {professional:"daniel"}), "");
  assert.equal(render("Como funciona a integração clínica?", {humanPending:true}), "");
  const {planAutomation} = await import("./whatsapp-automation.mjs");
  const {decideConversationAction} = await import("./conversation-action-controller.mjs");
  for (const question of ["Qual é o diferencial da clínica?", "O que está incluído no pacote cirúrgico?"]) {
    const plan = planAutomation({text:question, messageType:"text"});
    const action = decideConversationAction({text:question, plan, messageType:"text", conversionExperienceEnabled:true});
    const turn = {contract:action.replyContract, hints:plan};
    assert.equal(turn.contract.risk, "red");
    assert.match(render(question, turn), /integração entre cirurgia plástica e cardiologia/);
    assert.equal(render(question + " Tenho arritmia, posso operar?", turn), "");
    assert.equal(render(question, {...turn, urgent:true}), "");
    assert.equal(render(question, {...turn, relationship:{state:"active_postop"}}), "");
    assert.equal(render(question, {...turn, hints:{...plan,professional:"daniel"}}), "");
  }
  const siteResource = {url:"https://draamandaschroeder.com.br/lifting-facial/#resultados"};
  assert.match(render("Tem antes e depois?", {siteResource}), /galeria/);
  assert.match(render("Vim do Instagram, tem antes e depois?", {siteResource}), /galeria.*privacidade.*outros casos na consulta/);
  assert.equal(render("Quais cuidados antes e depois da cirurgia?", {siteResource}), "");
  assert.equal(render("Tem antes e depois?"), "");
  assert.equal(render("Tem antes e depois?", {siteResource, contract:{...contract,maxLinks:0}}), "");
  for (const text of ["Quanto custa a consulta?", "Quero terça à tarde", "Obrigada, vou pensar", "Tenho medo da anestesia, posso operar com arritmia?"]) assert.equal(render(text), "");
  for (const overrides of [{professional:"daniel"}, {urgent:true}, {humanPending:true}, {contract:{...contract,stage:"scheduling"}},
    {contract:{...contract,risk:"red"}}, {relationship:{state:"active_postop"}}, {hints:{marketingPrefill:true}}])
    assert.equal(render("Tenho medo da anestesia", overrides), "");
});

test("objeção ao preço da consulta respeita negociação, pausa e escopo cirúrgico", async () => {
  const {buildConversationInstructions} = await import("./conversation-guidelines.mjs");
  const render = (currentText, previous, extras={}) => buildConversationInstructions({
    mode:"modular", conversionExperienceEnabled:true, professional:"amanda", currentText,
    contract:{stage:"consideration",risk:"yellow",owner:"bruna",allowedResponseKind:"direct_answer"},
    recentConversation:previous ? [{role:"assistant",text:previous}] : [], ...extras,
  }).split("Orientação para este turno: ")[1] || "";
  const fee = "A consulta presencial com a Dra. Amanda custa R$ 500.";
  assert.match(render("Achei caro", fee), /Objeção ao preço da consulta/);
  assert.match(render("A avaliação ficou fora do meu orçamento"), /Objeção ao preço da consulta/);
  for (const t of ["Se eu pagar no Pix tem desconto?", "Faz por 400?", "Consegue melhorar esse valor?"])
    assert.match(render(t,fee), /Negociação da consulta/);
  for (const [text,prior] of [["Qual o valor da consulta?",fee],["Achei caro, vou pensar",fee],
    ["Tem desconto na cirurgia?",fee],["Achei caro","O orçamento cirúrgico depende do hospital."],
    ["Achei caro","Qual horário você prefere?"]]) assert.doesNotMatch(render(text,prior), /Negociação da consulta|Objeção ao preço/);
  assert.equal(render("A consulta ficou cara",fee,{humanPending:true}), "");
});

test("pedido de perfil acompanhado de contexto recebe instruções de escuta sem prometer resultados", async () => {
  const {buildConversationGuidelines} = await import("./conversation-guidelines.mjs");
  const hints={reason:"official_instagram_request",unansweredPatientBlock:true};
  const body=buildConversationGuidelines({contract:{owner:"bruna",risk:"green",allowedResponseKind:"direct_answer",unresolvedIntents:["resource"]},hints});
  assert.match(body,/reconheça isso na mesma resposta/);
  assert.match(body,/Responda cada pergunta em aberto/);
  assert.doesNotMatch(body,/Envie somente https:\/\/www\.instagram/);
});

test("Escolha de profissional e comparação de orçamentos respeitam o pedido e o contrato da Bruna", async () => {
  const { buildConversationInstructions } = await import("./conversation-guidelines.mjs");
  const { planAutomation } = await import("./whatsapp-automation.mjs");
  const { decideConversationAction } = await import("./conversation-action-controller.mjs");
  const make = (text, overrides = {}) => {
    const plan = planAutomation({ text, messageType: "text" });
    const { replyContract } = decideConversationAction({ text, plan, messageType: "text", conversionExperienceEnabled: true });
    return buildConversationInstructions({
      mode: "modular", conversionExperienceEnabled: true, professional: "amanda", currentText: text,
      hints: plan, contract: replyContract, ...overrides,
    });
  };
  const comparison = /outra proposta por menos/;
  for (const text of ["Encontrei mais barato em outro lugar.", "Achei um lifting mais barato com outra médica",
    "Mas em outro lugar sai mais em conta", "Encontrei mais barato com um dentista",
    "A outra clínica cobra menos pela cirurgia", "Achei a cirurgia mais barata em outro lugar."]) {
    const result = make(text);
    assert.match(result, comparison, text);
    assert.match(result, /ela mesma opera e acompanha os retornos/);
    assert.doesNotMatch(result, /Negociação da consulta/);
  }
  const prior = [{role:"assistant", text:"A consulta custa R$ 500."}];
  assert.match(make("Encontrei mais barato em outro lugar", {recentConversation:prior}), comparison);
  assert.match(make("Tem desconto?", {recentConversation:prior}), /Negociação da consulta/);
  assert.doesNotMatch(make("Consegue fazer a consulta mais barata?", {recentConversation:prior}), comparison);
  for (const text of ["Como comparar dois orçamentos?", "Como escolho o meu cirurgião?", "Estou comparando com outros cirurgiões."])
    assert.match(make(text), /especialidade de quem opera/, text);
  assert.match(make("O que significa RQE?"), /Registro de Qualificação de Especialista/);
  assert.match(make("Quem me acompanha depois da cirurgia?"), /organização do acompanhamento/);
  assert.match(make("O que diferencia a Dra. Amanda?"), /pode recomendar esperar/);
  assert.match(make("Vale a pena fazer com dentista?"), /não julgue sua competência/);
  for (const text of ["Achei caro", "Achei mais barato, vocês cobrem o valor?", "Não achei mais barato.",
    "Achei mais barato, vou pensar.", "Quero saber qual é o procedimento mais barato",
    "Encontrei mais barato, mas estou com falta de ar", "Encontrei mais barato. Minha filha tem 14 anos."])
    assert.doesNotMatch(make(text), comparison, text);
  for (const extra of [{professional:"daniel"}, {urgent:true}, {humanPending:true}, {relationship:{knownPatient:true}},
    {relationship:{neverBotReply:true}}, {relationship:{hasPendingHumanTask:true}}, {relationship:{state:"active_postop"}},
    {hints:{automaticAllowed:false}}, {hints:{marketingPrefill:true}}, {hints:{route:"human_review"}},
    {hints:{deterministicReplyPreview:"Texto aprovado"}}, {contract:{stage:"pause", owner:"bruna", allowedResponseKind:"direct_answer"}}])
    assert.doesNotMatch(make("Encontrei mais barato em outro lugar", extra), comparison);
});

test("A anotação para a equipe também respeita o limite da comparação", async () => {
  const { amandaReviewGuidance } = await import("./bruna-conversion-experience.mjs");
  const info = { professional: "amanda", reason:"ai_safety_triage", relationship:{state:"new_lead"} };
  const text = "Vi mais barato em outra clínica.";
  assert.match(amandaReviewGuidance({...info,text}), /formação.*acompanhamento.*Sem julgar/);
  for(const suffix of [" Não me procurem.", " Dá desconto?", " Estou com dor.", " Quero falar com uma pessoa."])
    assert.equal(amandaReviewGuidance({...info, text:text+suffix}), "");
});

test("1712 · o guia preserva a dúvida da pessoa e as recusas",()=>{
  assert.match(CONVERSATION_GUIDELINES,/Não presuma que a pessoa escolheu uma cirurgia/);
  assert.match(CONVERSATION_GUIDELINES,/uso de imagem ou cuidados.*não pedem uma galeria/);
  assert.match(CONVERSATION_GUIDELINES,/recusas de links e de contato/);
});
