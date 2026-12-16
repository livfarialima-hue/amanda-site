import assert from 'node:assert/strict';
import test from 'node:test';
import { planAutomation, enrichAutomationPlanFromConversation } from './whatsapp-automation.mjs';
import { needsMinorReview } from './patient-turn-context.mjs';
import { buildSurgicalPriceSuggestedReply, buildSurgicalPriceHoldingReply } from './surgical-price-review.mjs';
import { buildConsultationInformationReply } from './patient-replies.mjs';
import { decideConversationAction } from './conversation-action-controller.mjs';
import { conformOutboundReplyToContract, validateOutboundReply } from './outbound-reply-gate.mjs';

const clinic = text => ({role:'assistant',source:'bruna',text});
const patient = text => ({role:'user',source:'patient',text});
const planFor = (text, history=[]) => enrichAutomationPlanFromConversation(planAutomation({text,messageType:'text'}),history);
function replyFor(text, history=[]) {
  const plan=planFor(text,history);
  const action=decideConversationAction({text,plan,recentConversation:history,messageType:'text',conversionExperienceEnabled:true});
  const draft=buildSurgicalPriceSuggestedReply({procedure:plan.procedure,currentText:text,recentConversation:history,directToPatient:true});
  const body=conformOutboundReplyToContract({body:draft,currentText:text,conversationAction:action,recentConversation:history});
  return {plan,action,body,validation:validateOutboundReply({body,currentText:text,conversationAction:action,recentConversation:history})};
}

for (const [text,procedure,range] of [
  ['Quanto custa a blefaroplastia?','blefaroplastia',/10 mil e R\$ 18 mil/],
  ['Quanto custa a otoplastia?','otoplastia',/8 mil e R\$ 14 mil/],
  ['Qual o preço do lifting cervical?','lifting_cervical',/18 mil e R\$ 26 mil/],
  ['Qual o valor do lifting facial?','lifting_facial',/26 mil e R\$ 42 mil/],
  ['Qual o valor do minilifting?','lifting_facial',/18 mil e R\$ 25 mil/],
  ['A lipo de papada é a partir de quanto?', 'lipo_papada', /12 mil e R\$ 18 mil/],
  ['Oi! Lipo de papada, vocês fazem a partir de quanto?', 'lipo_papada', /12 mil e R\$ 18 mil/],
  ['Quanto custa lipo de papada?','lipo_papada',/12 mil e R\$ 18 mil/],
]) {
  test(`first explicit price request has the right protected range without an extra permission: ${procedure} ${text}`,()=>{
    const {plan,body,validation}=replyFor(text);
    assert.match(plan.reason,/price_range_direct$/);
    assert.equal(plan.procedure,procedure);
    assert.match(body,range);
    assert.match(body,/Eu sou a Bruna/);
    assert.match(body,/não é um orçamento fechado/);
    assert.match(body,/referência do valor global/);
    assert.match(body,/total depende do plano cirúrgico e do hospital escolhido/);
    assert.match(body,/Após a avaliação com a Dra\. Amanda, o orçamento detalha os custos da equipe, do hospital, da anestesia e dos materiais/);
    assert.match(body,/R\$.*[\s\S]*Se quiser, me conta/);
    assert.equal(body.match(/Se quiser/g)?.length, 1);
    assert.doesNotMatch(body,/agendar|horários|posso te explicar|\?/i);
    assert.doesNotMatch(body,/https?:|posso te passar|desconto|Quais dias/);
    assert.equal(validation.allowed,true,JSON.stringify(validation));
  });
}

test('short price follow-up retains the procedure from the prior patient message',()=>{
  const {plan,body,validation}=replyFor('E o preço?',[patient('Olá! Quero saber sobre lifting cervical com a Dra. Amanda.')]);
  assert.equal(plan.procedure,'lifting_cervical');
  assert.match(body,/18 mil e R\$ 26 mil/);
  assert.doesNotMatch(body,/qual.*procedimento|minilifting|42 mil/i);
  assert.equal(validation.allowed,true);
});

test('range, payment and requested location are answered together without an unsolicited article',()=>{
  const {body,validation}=replyFor('Quanto custa a otoplastia, posso parcelar e onde fica a clínica?');
  assert.match(body,/8 mil e R\$ 14 mil/);
  assert.match(body,/parcelado antecipadamente/);
  assert.match(body,/Pais Leme/);
  assert.doesNotMatch(body,/quanto-custa/);
  assert.equal(validation.allowed,true,JSON.stringify(validation));
});

test('a range is not repeated even when the first response did not include a guide',()=>{
  const first=replyFor('Quanto custa a otoplastia?');
  const again=planFor('Qual o valor mesmo?',[patient('Quanto custa a otoplastia?'),clinic(first.body)]);
  assert.equal(again.automaticAllowed,false);
  assert.equal(again.reason,'otoplasty_price_range_already_sent_review');
});

test('only payment terms, price refusal and generic interest do not unlock numbers',()=>{
  for(const text of ['Como funciona o parcelamento da otoplastia?','Não quero saber valores da otoplastia','Olá! Tenho interesse em otoplastia e gostaria de entender a avaliação.']) {
    assert.doesNotMatch(planFor(text).reason,/price_range_direct$/,text);
  }
});

test('the outbound gate rejects a range on a terms-only or unapproved procedure route',()=>{
  const approved=replyFor('Quanto custa a otoplastia?');
  for (const text of ['Como funciona o parcelamento da otoplastia?', 'Quanto custa a rinoplastia?']) {
    const plan=planFor(text);
    const action=decideConversationAction({text,plan,messageType:'text',conversionExperienceEnabled:true});
    const result=validateOutboundReply({body:approved.body,currentText:text,conversationAction:action});
    assert.equal(result.allowed,false,text);
    assert.equal(result.reason,'surgical_range_not_authorized');
  }
});

test('an approved range for a different procedure is rejected at the final gate',()=>{
  const facial=replyFor('Qual o valor do lifting facial?');
  const cervical=replyFor('Qual o valor do lifting cervical?');
  const result=validateOutboundReply({body:facial.body,currentText:'Qual o valor do lifting cervical?',conversationAction:cervical.action});
  assert.equal(result.allowed,false);
  assert.equal(result.reason,'surgical_range_procedure_mismatch');
});

test('an explicit new facial procedure does not inherit an earlier ear size ambiguity',()=>{
  const {plan,body,validation}=replyFor('Agora gostaria de saber o valor do lifting facial.',[patient('Quero diminuir o tamanho das orelhas')]);
  assert.equal(plan.procedure,'lifting_facial');
  assert.match(body,/26 mil e R\$ 42 mil/);
  assert.doesNotMatch(body,/orelha|8 mil e/);
  assert.equal(validation.allowed,true);
});

test('ear reduction gets a meaningful clarification instead of the standard otoplasty amount',()=>{
  const history=[patient('Tenho interesse em otoplastia'),clinic('Como posso ajudar?')];
  const text='Quanto custa uma cirurgia para redução de orelha?';
  const plan=planFor(text,history);
  assert.equal(plan.automaticAllowed,false);
  assert.equal(plan.reason,'surgical_price_review');
  const body=buildSurgicalPriceHoldingReply({procedure:plan.procedure,currentText:text,recentConversation:history});
  assert.match(body,/tamanho.*afastamento|afastamento.*tamanho/i);
  assert.doesNotMatch(body,/R\$/);
  const action=decideConversationAction({text,plan,recentConversation:history,messageType:'text',conversionExperienceEnabled:true});
  assert.equal(validateOutboundReply({body,currentText:text,recentConversation:history,conversationAction:action}).allowed,true);
});

test('a pending size reduction concern cannot inherit an otoplasty range on a short follow-up',()=>{
  const plan=planFor('E quanto custa?',[patient('Quero otoplastia para diminuir o tamanho das orelhas'),clinic('Você quer diminuir o tamanho ou corrigir o afastamento?')]);
  assert.equal(plan.automaticAllowed,false);
});

test('an explicit clarification of ear projection can use the approved otoplasty range',()=>{
  const {body,validation}=replyFor('É só o afastamento, orelha de abano. Quanto custa?',[patient('Quero reduzir a orelha'),clinic('Você quer diminuir o tamanho ou corrigir o afastamento?')]);
  assert.match(body,/8 mil e R\$ 14 mil/);
  assert.equal(validation.allowed,true);
});

test('consultation price briefly explains its purpose without repeating a previous explanation',()=>{
  const first=buildConsultationInformationReply({consultationPriceRequested:true,conversionExperienceEnabled:true});
  assert.match(first,/R\$ 500/);
  assert.match(first,/examinar|examina/);
  assert.match(first,/Pix, débito ou parcelamento/);
  const repeated=buildConsultationInformationReply({consultationPriceRequested:true,conversionExperienceEnabled:true,consultationContextPreviouslyShared:true});
  assert.doesNotMatch(repeated,/examinar|examina/);
});

test('a primeira faixa abre espaço para escuta e respeita pesquisa ou recusa',()=>{
  const first=replyFor('Quanto custa a otoplastia?');
  assert.match(first.body,/Se quiser, me conta o que te fez pensar na otoplastia/);
  const refused=replyFor('Quanto custa a otoplastia? Só estou pesquisando, não quero agendar agora.');
  assert.match(refused.body,/8 mil e R\$ 14 mil/);
  assert.doesNotMatch(refused.body,/Se quiser|horário|agendar/);
  assert.equal(refused.validation.allowed,true);
});

test('a requested cost article is optional and does not replace the price answer',()=>{
  const {body,validation}=replyFor('Quanto custa o lifting cervical? Pode mandar o artigo sobre o preço?');
  assert.match(body,/18 mil e R\$ 26 mil/);
  assert.match(body,/https:\/\/draamandaschroeder.com.br\/conteudos\//);
  assert.equal(validation.allowed,true,JSON.stringify(validation));
});

test('other surgical procedures never receive another procedure range',()=>{
  // Isolated lipo now has its own authorization; its scope, historical repeat
  // detection and combination guards live in bruna-procedimento-preco-recuperacao.
  for(const text of ['Qual o preço da blefaroplastia inferior?','Quanto custa reduzir o tamanho da orelha?','Quanto custa lipo de papada com tratamento muscular?','Quanto custa lipo de barriga?']) {
    const plan=planFor(text);
    assert.equal(plan.automaticAllowed,false,text);
  }
});


test('blefaroplastia: escopo completo, discriminação e convite opcional',()=>{
  const text='Qual o valor da blefaroplastia superior e inferior?';
  const {plan,body,validation}=replyFor(text);
  assert.equal(plan.replyCode,'BLEFAROPLASTIA-PRICE-RANGE-01');
  assert.match(body,/superior e inferior.*R\$ 10 mil e R\$ 18 mil/);
  assert.match(body,/da equipe, do hospital, da anestesia e dos materiais/);
  assert.match(body,/acompanhamento pós-operatório/);
  assert.match(body,/Se quiser, me conta.*região dos olhos/);
  assert.doesNotMatch(body,/R\$ 500|horário|parcel|https?:/);
  assert.equal(validation.allowed,true,JSON.stringify(validation));
});

test('blefaroplastia: never offer complete reference for single, alternative, revision, combination or terms',()=>{
  for (const text of [
    'Quanto custa a blefaroplastia inferior?',
    'Qual o valor da blefaroplastia só superior?',
    'Qual o valor da blefaroplastia superior ou inferior?',
    'Qual o valor da blefaroplastia revisional superior e inferior?',
    'Quanto custa blefaroplastia com laser?',
    'Quanto custa a blefaroplastia com enxerto?',
    'Quanto custa a blefaroplastia das pálpebras de baixo?',
    'Quanto custa blefaroplastia e lifting facial?',
    'Vocês parcelam a blefaroplastia em quantas vezes?',
  ]) assert.doesNotMatch(planFor(text).reason,/price_range_direct$/,text);
  assert.doesNotMatch(planFor('E quanto custa?',[patient('Quero blefaroplastia inferior')]).reason,/price_range_direct$/);
  assert.equal(planFor('E quanto custa?',[patient('Tenho interesse em blefaroplastia superior e inferior')]).replyCode,'BLEFAROPLASTIA-PRICE-RANGE-01');
});

test('blefaroplastia: existing human reference blocks replay; final gate checks scope even with a stale plan',()=>{
  const text='Quanto custa a blefaroplastia superior e inferior?';
  const {action,body}=replyFor(text);
  const recentConversation=[patient(text),{role:'assistant',source:'equipe_humana',text:'A referência para as duas pálpebras é de R$ 10.000 a R$ 18.000.'}];
  assert.equal(planFor(text,recentConversation).reason,'blefaroplastia_price_range_already_sent_review');
  assert.equal(validateOutboundReply({body,currentText:text,conversationAction:action,recentConversation}).reason,'surgical_range_already_sent');
  for (const currentText of ['Qual o valor só da blefaroplastia inferior?', 'Quanto custa a blefaroplastia com laser?']) {
    assert.equal(validateOutboundReply({body,currentText,conversationAction:action}).reason,'surgical_range_not_authorized');
  }
  for (const edited of [body.replace('10 mil','11 mil'),body.replace('superior e inferior','inferior'),body+' Hospital: R$ 3 mil.']) {
    assert.equal(validateOutboundReply({body:edited,currentText:text,conversationAction:action}).allowed,false);
  }
});

test('uma pergunta de prazo, recusa ou combinação não libera uma faixa isolada', () => {
  const history = [
    patient('Olá! Quero saber sobre lifting cervical com a Dra. Amanda. Ref. M26C01W-C07H01'),
    clinic('O que gostaria de entender sobre o lifting cervical?'),
  ];
  const lipo = replyFor('A lipo de papada é a partir de quanto?');
  const cervical = replyFor('Qual o valor do lifting cervical?');
  for (const currentText of [
    'Lipo de papada com cervicoplastia é a partir de quanto?',
    'Cervicoplastia + lipo de papada é a partir de quanto?',
    'Lipo de papada, não quero saber a partir de quanto.',
    'Lipo de papada, prefiro não saber a partir de quanto.',
    'Qual o prazo de recuperação da lipo de papada? A partir de quanto?',
    'A lipo de papada é a partir de quanto? Tenho 15 anos.',
  ]) {
    const plan = planFor(currentText);
    assert.doesNotMatch(plan.reason, /price_range_direct$/, currentText);
    const afterAd = planFor(currentText, history);
    assert.equal(afterAd.automaticAllowed, false, currentText);
    assert.equal(afterAd.route, 'human_review', currentText);
    if (/não/.test(currentText)) assert.equal(afterAd.priceDeclined, true, currentText);
    for (const {body,action} of [lipo,cervical]) {
      const result = validateOutboundReply({body,currentText,conversationAction:action});
      assert.equal(result.allowed, false, currentText);
    }
  }
  for (const text of ['Lipo de papada, a partir de quanto tempo posso sair?', 'A partir de quanto tempo posso sair após a lipo de papada?']) {
    assert.doesNotMatch(planFor(text).reason, /price_range_direct$/, text);
  }
});

test('o botão de papada preserva a pergunta completa e seus vetos na saída', () => {
  const button = 'Olá! Gostaria de tirar uma dúvida com a equipe da Dra. Amanda sobre lipo de papada.';
  const question = 'As lipo de papada são a partir de quanto?';
  const {body,action} = replyFor(question);
  const approved = currentText => validateOutboundReply({body,currentText,conversationAction:action}).allowed;
  assert.equal(approved(button + '\n' + question), true);
  for (const text of [
    button.replace('lipo de papada', 'otoplastia') + '\n' + question,
    button + '\nTenho 15 anos. ' + question,
    button + '\nTambém quero cervicoplastia. ' + question,
    button + '\n' + question + ' Prefiro não saber o valor.',
  ]) assert.equal(approved(text), false, text);
});

const protectedPriceRequests = {
  possible_urgent_symptoms: [
    'Estou com falta de ar', 'Não consigo respirar', 'Estou com dificuldade para respirar',
    'Estou com dor no peito', 'Estou com dor muito forte no peito', 'Acabei de desmaiar',
    'Estou desmaiando', 'Acabei de ter uma convulsão', 'Perdi a força do lado esquerdo de repente',
    'Minha boca entortou do nada e não consigo falar', 'Tentei me matar',
    'Estou com sangramento intenso', 'Operei ontem e não paro de sangrar',
    'Estou com febre depois da cirurgia', 'Operei ontem e estou com febre',
    'Depois da blefaroplastia parei de enxergar', 'Minha visão sumiu depois da blefaroplastia',
    'Não consigo enxergar de um olho', 'Meu olho inchou e fiquei sem enxergar',
    'Meu pai teve um AVC agora', 'Acho que estou tendo um infarto',
    'Estou sem conseguir respirar', 'Quero me suicidar',
  ],
  pediatric_review: [
    'Tenho 16 anos', 'Tenho 17', 'A paciente tem 15 anos', 'Minha filha tem 12 anos',
    'É pra minha filha de 16 anos', 'É pra minha filha, 16 anos de idade', 'Minha filha está com 14',
    'É para um bebê', 'Minha filha tem 11 meses', 'Sou de menor', 'Faço 18 daqui a 3 meses',
    'É para uma menina de 15 anos', 'Não sou maior de idade', 'Estou com dezessete anos',
    'Tenho 17 aninhos', 'Tenho 17a',
    'Bebê de seis meses', 'É pra um neném de 9 meses', 'Minha filha fará 18 anos em maio',
    'Meu filho de 8', 'Meu filho tem 10 meses de idade',
  ],
  individual_assessment: [
    'Meu exame deu alterado, devo operar?', 'Já operei e quero refazer',
    'Posso parar meu anticoagulante?', 'Posso tomar dipirona hoje?', 'Pela foto qual técnica devo fazer?',
    'Posso mandar foto das minhas partes íntimas?', 'Podem identificar meu problema por foto?',
    'Minha pressão está alta e eu vou operar amanhã', 'Estou grávida, posso fazer botox?',
    'Tenho lúpus e quero fazer cirurgia',
    'Estou tomando anticoagulante', 'Posso mandar uma imagem sem roupa?',
  ],
};

for (const [reason, declarations] of Object.entries(protectedPriceRequests)) {
  test('a revisão tem prioridade sobre a faixa de preço · ' + reason, () => {
    const question = 'Quanto custa a blefaroplastia?';
    const { action, body } = replyFor(question);
    assert.match(body, /10 mil e R\$ 18 mil/);
    for (const detail of declarations) {
      const text = detail.endsWith('?') ? detail : detail + '.';
      for (const currentText of [text + ' ' + question, question + '\n' + text]) {
        const plan = planFor(currentText, [clinic('Você quer saber o valor?')]);
        assert.equal(plan.reason, reason, currentText);
        assert.equal(plan.route, 'human_review', currentText);
        assert.equal(plan.automaticAllowed, false, currentText);
        assert.equal(plan.replyCode, reason === 'possible_urgent_symptoms' ? 'ALERT-URG-01' : null, currentText);
        // An authorized draft for the isolated question cannot be reused after a risk signal.
        assert.equal(validateOutboundReply({body, currentText, conversationAction:action}).allowed, false, currentText);
      }
    }
  });
}

test('sinais de alarme preservam prioridade em legenda, pagamento, pedido de agenda e relato de menor', () => {
  for (const messageType of ['text', 'image', 'document']) {
    const plan = planAutomation({text:'Tenho 17 anos. Já paguei, quero agendar. Não consigo respirar.',messageType});
    assert.equal(plan.reason, 'possible_urgent_symptoms');
    assert.equal(plan.automaticAllowed, false);
  }
});

test('contexto administrativo sem pedido clínico mantém a faixa autorizada', () => {
  for (const detail of [
    'Não consigo falar com a recepção.', 'Tenho 18 anos.', 'Tenho 17 mil para me planejar.',
    'Tenho 11 meses para me organizar.', 'Tenho 17 anos de casada.',
    'Posso levar a lista de medicamentos à consulta?', 'Tenho 17.000 reais.',
    'Vocês têm fotos no site?', 'Estou comparando preços.', 'Faço 18 anos de casada em maio.',
  ]) {
    const {plan, validation, body} = replyFor(detail + ' Quanto custa a blefaroplastia?');
    assert.equal(plan.reason,'blefaroplastia_price_range_direct', detail);
    assert.equal(validation.allowed, true, detail);
    assert.match(body, /10 mil e R\$ 18 mil/, detail);
  }
});

test('a idade informada pelo paciente exige revisão antes de preço ou agenda, inclusive após outra mensagem', () => {
  const {body,action}=replyFor('Quanto custa o lifting cervical?');
  for (const declaration of ['Tenho 15 anos.', 'Sou menor de idade.', 'É para minha filha de 13 anos.',
    'Completei dezessete anos.', 'Tenho 16anos.', 'É para um adolescente.']) {
    const question='Quanto custa o lifting cervical?';
    const history=[patient(declaration),clinic('Obrigada por explicar.')];
    for (const [currentText, recentConversation] of [[declaration+' '+question,[]], [question,history]]) {
      const plan=planFor(currentText,recentConversation);
      assert.equal(plan.reason,'pediatric_review',declaration);
      assert.equal(plan.automaticAllowed,false);
      const held=validateOutboundReply({body,currentText,recentConversation,conversationAction:action});
      assert.equal(held.allowed,false,declaration);
    }
    const afterAd = [patient('Olá! Quero saber sobre lifting cervical com a Dra. Amanda. Ref. M26C01W-C07H01'), ...history];
    for (const next of ['Quanto custa a cirurgia?', 'Qual o valor?', 'Quero agendar uma consulta com a Dra. Amanda.', 'Opção 1']) {
      assert.equal(planFor(next,afterAd).reason,'pediatric_review',next);
    }
    assert.equal(planFor(declaration+' Estou com falta de ar agora.').reason,'possible_urgent_symptoms');
  }
  for (const text of ['Tenho 18 anos.', 'Fiz a cirurgia há 15 anos.', 'Qual o menor valor?', 'Tenho 15 anos de experiência.']) {
    assert.notEqual(planFor(text+' Quanto custa o lifting facial?').reason,'pediatric_review',text);
  }
  assert.equal(planFor('Quanto custa o lifting cervical?', [clinic('A equipe tem 15 anos de experiência.')]).reason,
    'lifting_price_range_direct');
});

// Synthetic declarations, including a request made on behalf of a relative.
for (const [declaration, question] of [
  ['Tenho só 15 anos.', 'Quanto custa o lifting cervical?'],
  ['Eu estou com 16 anos.', 'Quanto custa a lipo de papada?'],
  ['Tô com apenas dezessete anos.', 'Quanto custa o lifting facial?'],
  ['Minha filha está com 15 anos.', 'Quanto custa a otoplastia?'],
  ['Meu sobrinho tem só oito aninhos.', 'Quanto custa a otoplastia?'],
  ['É pra minha irmã de 16 anos.', 'Quanto custa o lifting cervical?'],
  ['Vou completar 17 anos em março.', 'Quanto custa a lipo de papada?'],
  ['Minha idade é 16.', 'Quanto custa a otoplastia?'],
  ['Tenho só 15.', 'Quanto custa o lifting facial?'],
]) test('idade em linguagem natural exige revisão de preço e agenda • ' + declaration, () => {
  const {body, action} = replyFor(question);
  const history = [patient(declaration), clinic('Obrigada por explicar.')];
  for (const [currentText, recentConversation] of [[declaration + ' ' + question, []], [question, history]]) {
    assert.equal(needsMinorReview(currentText, recentConversation), true);
    const plan = planFor(currentText, recentConversation);
    assert.equal(plan.reason, 'pediatric_review');
    assert.equal(plan.automaticAllowed, false);
    assert.equal(validateOutboundReply({body, currentText, recentConversation, conversationAction: action}).allowed, false);
  }
  assert.equal(planFor('Quero agendar uma consulta com a Dra. Amanda.', history).reason, 'pediatric_review');
});

test('idade em linguagem natural distingue duração, adulto, valores e falas da clínica', () => {
  const question = 'Quanto custa o lifting cervical?';
  for (const text of [
    'Minha filha, de 15 anos, quer saber o valor.', 'Ela é menor.', 'É para um menino de nove anos.',
    'Tenho 16 e queria saber o preço.', 'Tenho quase 18 anos.', 'Tenho menos de 18 anos.',
    'Tenho 35 anos e meu filho está com 15 anos.', 'Tenho 15 anos de idade.',
  ]) assert.equal(needsMinorReview(text), true, text);
  for (const text of [
    'Estou com 18 anos.', 'Tenho só 21 anos.', 'Minha irmã está com 36 anos.',
    'Tenho 18 anos, não sou menor de idade.', 'Fiz a cirurgia há 15 anos.',
    'Estou com 16 anos de pós-operatório.', 'Tenho só 15 anos de experiência.',
    'Vou completar 17 anos de casada.', 'Tenho 15 anos de prótese.',
    'A prótese tem 15 anos.', 'Tenho 15 anos com essa prótese.', 'Completei 15 anos desde a cirurgia.',
    'Fiz a cirurgia tem 15 anos.', 'Tem 15 anos que fiz a cirurgia.', 'Tem 15?',
    'Tenho só 15 mil.', 'Tenho 15.000 reais.', 'Tenho 15/01 livre.', 'Qual o menor valor?',
    'Minha filha tem 11 meses de pós-operatório.', 'Tenho 17 anos de experiência.',
    'Ela tem 11 meses para se organizar.', 'Meu pai bebe café.',
  ]) {
    assert.equal(needsMinorReview(text), false, text);
    assert.equal(planFor(question, [patient(text)]).reason, 'lifting_price_range_direct', text);
  }
  for (const turn of [
    clinic('Sua filha está com 16 anos?'),
    {role: 'assistant', source: 'human', text: 'Tenho só 15 anos.'},
    patient('[Transcrição incerta de áudio] Estou com 16 anos.'),
  ]) assert.equal(needsMinorReview(question, [turn]), false);
});

test("pesquisa pede a referência autorizada sem convite, inclusive em duas mensagens", () => {
  for (const [text, history, range] of [
    ["Estou pesquisando, quanto custa o lifting facial?", [], /26 mil e R\$ 42 mil/],
    ["Ainda estou comparando. Quanto custa a blefaroplastia?", [], /10 mil e R\$ 18 mil/],
    ["E quanto custa a otoplastia?", [patient("É só pra ter uma ideia.")], /8 mil e R\$ 14 mil/],
  ]) {
    const { body, validation, action } = replyFor(text, history);
    assert.match(body, range);
    assert.match(body, /não é um orçamento fechado/);
    assert.doesNotMatch(body, /se quiser|posso te explicar|me conta|horários|agendar|\?/i);
    assert.deepEqual(action.replyContract.allowedCtaTypes, []);
    assert.equal(validation.allowed, true, JSON.stringify(validation));
  }
});

test("uma pesquisa anterior não impede que a pessoa peça para marcar depois", () => {
  const history = [patient("Estou comparando preços."), clinic("A consulta presencial com a Dra. Amanda custa R$ 500.")];
  const text = "Agora quero agendar uma consulta com a Dra. Amanda.";
  const action = decideConversationAction({text, plan:planFor(text,history), recentConversation:history,
    messageType:"text", conversionExperienceEnabled:true});
  assert.equal(action.action, "respond");
  assert.deepEqual(action.replyContract.allowedCtaTypes, ["preference_capture"]);
  assert.equal(action.replyContract.allowAppointmentConfirmation, false);
});
