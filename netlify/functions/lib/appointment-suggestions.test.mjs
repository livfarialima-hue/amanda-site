import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAppointmentSuggestion,
  isAppointmentOfferAcceptance,
  isAppointmentPreferenceReply,
  isAppointmentAlertEnabled,
  selectAppointmentSlots,
} from "./appointment-suggestions.mjs";

test.beforeEach(t => t.mock.method(Date, "now", () => Date.parse("2026-07-20T12:00:00Z")));

import { ensureReviewAlertSuggestion } from "./ycloud-review-alert.mjs";

const reviewSlots = [
  { date:"27/07/2026", time:"09:00", room:"Sala 1", professional:"amanda", durationMinutes:90 },
  { date:"29/07/2026", time:"13:00", room:"Sala 1", professional:"amanda", durationMinutes:90 },
  { date:"29/07/2026", time:"15:00", room:"Sala 1", professional:"amanda", durationMinutes:90 },
];
const draftForReview = (preferenceText, extra = {}) => ensureReviewAlertSuggestion({
  messageText: buildAppointmentSuggestion({ professional:"amanda", slots:reviewSlots, preferenceText, ...extra }),
});

test("o transporte respeita os vetos da agenda sem inventar outra sugestão", () => {
  for (const request of ["Agora não","Quero remarcar","Tem outro horário?", "Prefiro não",
    "Não me contatem mais", "Vou pensar com calma", "Quero agendar com a Dra. Marina Silva",
    "Quero marcar consulta com o Dr. Alberto", "Tem horário com o Dr. Daniel?"]) {
    const text = draftForReview(request);
    assert.match(text, /SEM SUGESTÃO PRONTA/, request);
    assert.doesNotMatch(text, /copiar|Vou conferir|09:00|13:00/, request);
  }
  for (const professional of ["", "unknown", "external", "dra_marina_silva"]) {
    assert.match(draftForReview("Quero agendar", {professional}),/SEM SUGESTÃO PRONTA/);
  }
});

test("indisponibilidade técnica e leitura sem vagas têm ações diferentes", () => {
  const unavailable = draftForReview("Posso agendar?", {availabilityOk:false});
  assert.match(unavailable, /Não foi possível consultar a agenda/);
  assert.match(unavailable, /Quais dias e períodos/);
  assert.doesNotMatch(unavailable, /Não há horários|09:00|13:00/);
  const empty = draftForReview("Prefiro quarta-feira à tarde", {slots:[],availabilityOk:true});
  assert.match(empty,/Não há horários disponíveis/);
  assert.match(empty,/quarta à tarde/);
  assert.doesNotMatch(empty,/Quais dias|manhã ou tarde|Não foi possível/);
});

test("uma preferência recente é preservada sem pedir a mesma informação", () => {
  const recentConversation = [
    {role:"patient",text:"Prefiro quarta-feira à tarde"},
    {role:"assistant",text:"Quer que eu confira a disponibilidade?"},
  ];
  const text = draftForReview("Posso agendar?",{recentConversation});
  assert.match(text,/13:00.*\n.*15:00/);
  assert.doesNotMatch(text,/09:00|quais dias|qual período/i);
  const failure = draftForReview("Sim",{recentConversation,availabilityOk:false});
  assert.match(failure,/quarta à tarde/);
  assert.doesNotMatch(failure,/Quais dias|09:00|13:00/);
  for (const message of ["Prefiro segunda", "Agora só de manhã"]) {
    assert.match(draftForReview(message,{recentConversation}),/SEM SUGESTÃO PRONTA/);
  }
});

test("rascunho para consulta online não oferece vagas presenciais", () => {
  const previous = [{role:"patient",text:"Posso fazer a consulta online?"}];
  for (const text of [
    draftForReview("Quero agendar uma consulta online"),
    draftForReview("Prefiro quarta à tarde", {recentConversation:previous}),
    draftForReview("Posso marcar?", {recentConversation:[...previous,
      {role:"assistant",text:"Quer saber sobre a consulta presencial?"}]}),
    draftForReview("Tem consulta online ou presencial?"),
  ]) {
    assert.doesNotMatch(text,/09:00|13:00|Sala 1|27\/07/);
    assert.match(text,/online/i);
  }
});

test("a revisão não amplia uma restrição de horário nem copia uma opção incompleta", () => {
  for (const message of ["Só segunda de manhã ou quarta à tarde", "Não posso na quarta",
      "Só dia 29", "Quarta antes das 14h", "Entre 13h e 14h", "Apenas em janeiro",
      "Só 16", "Quarta às 16", "Após as 14"]) {
    assert.doesNotMatch(draftForReview(message), /09:00|13:00|15:00/, message);
  }
  const full = draftForReview("Quarta depois das 13h", {procedure:"x".repeat(1200)});
  assert.match(full,/15:00/);
  assert.doesNotMatch(full,/09:00|13:00|x{20}/);
  assert.ok(full.endsWith("Esse horário funciona para você?"));
  assert.equal(full.match(/Sugestão para copiar/g)?.length,1);
  assert.match(draftForReview("Depois das 13h"),/Preferência: depois das 13h/);
});

test("formats exactly two real appointment options for review", () => {
  const text = buildAppointmentSuggestion({
    patientName: "Maria Silva",
    professional: "amanda",
    procedure: "blefaroplastia",
    slots: [
      { durationMinutes:90, professional:"amanda", room:"Sala 1", day: "Segunda-feira", date: "27/07/2026", time: "09:00" },
      { durationMinutes:90, professional:"amanda", room:"Sala 1", day: "Segunda-feira", date: "27/07/2026", time: "10:30" },
      { durationMinutes:90, professional:"amanda", room:"Sala 1", day: "Quarta-feira", date: "29/07/2026", time: "13:00" },
      { durationMinutes:90, professional:"amanda", room:"Sala 1", day: "Quarta-feira", date: "29/07/2026", time: "14:00" },
    ],
  });

  assert.match(text, /Olá, Maria!/);
  assert.match(text, /1\. segunda-feira \(27\/07\/2026\) às 09:00/);
  assert.doesNotMatch(text, /quarta-feira \(29\/07\/2026\) às 13:00/);
  assert.doesNotMatch(text, /14:00/);
  assert.match(text, /duas opções reais na agenda/);
  assert.match(text, /Alguma delas funciona para você/);
});

test("reports a missing schedule with a safe patient suggestion", () => {
  const text = buildAppointmentSuggestion({
    patientName: "Maria Silva",
    professional: "daniel",
    procedure: "",
    slots: [],
  });

  assert.match(text, /revisão necessária/);
  assert.match(text, /Não há horários disponíveis/);
  assert.match(text, /Sugestão para copiar ao paciente/);
  assert.match(text, /Vou conferir os horários disponíveis/);
});

test("appointment alert remains disabled unless explicitly enabled", () => {
  assert.equal(isAppointmentAlertEnabled({}), false);
  assert.equal(
    isAppointmentAlertEnabled({ WHATSAPP_APPOINTMENT_REVIEW_ENABLED: "true" }),
    true,
  );
});

test("recognizes a day and period only when the clinic was discussing scheduling", () => {
  const history = [
    {
      role: "assistant",
      source: "bruna",
      text: "Qual período e quais dias costumam ser melhores para você?",
    },
  ];

  assert.equal(
    isAppointmentPreferenceReply(
      "Consigo de manhã segunda e quinta",
      history,
    ),
    true,
  );
  assert.equal(isAppointmentPreferenceReply("Sim, por favor", history), false);
  assert.equal(
    isAppointmentPreferenceReply(
      "Consigo de manhã segunda e quinta",
      [],
    ),
    false,
  );
});

test("prioritizes two slots compatible with weekday and period", () => {
  const selected = selectAppointmentSlots(
    [
      { day: "segunda-feira", date: "27/07/2026", time: "08:00" },
      { day: "segunda-feira", date: "27/07/2026", time: "10:00" },
      { day: "quarta-feira", date: "29/07/2026", time: "13:00" },
      { day: "quinta-feira", date: "30/07/2026", time: "08:00" },
      { day: "quinta-feira", date: "30/07/2026", time: "10:00" },
      { day: "sexta-feira", date: "31/07/2026", time: "09:00" },
    ],
    "Consigo de manhã segunda e quinta",
  );

  assert.deepEqual(
    selected.map((slot) => `${slot.day}-${slot.time}`),
    [
      "segunda-feira-08:00",
      "segunda-feira-10:00",
    ],
  );
});

test("recognizes acceptance after Bruna offers to check two real slots", () => {
  const history = [{
    role: "assistant",
    source: "bruna",
    text: "Posso verificar duas opções reais de horário para você?",
  }];

  assert.equal(isAppointmentOfferAcceptance("Sim, por favor", history), true);
  assert.equal(isAppointmentOfferAcceptance("Sim, por favor", []), false);
  assert.equal(
    isAppointmentOfferAcceptance("Quero entender os riscos", history),
    false,
  );
});

test("short acceptance requires one offer object and cannot select between coordinated CTAs", () => {
  for (const text of [
    "Posso explicar a consulta ou verificar horários?",
    "Posso verificar horários ou explicar a consulta?",
    "Posso verificar horários e explicar a consulta?",
    "Posso verificar horários? Qual período prefere?",
    "Posso verificar horários? Posso explicar a consulta?",
    "Posso passar a faixa de valores ou verificar horários?",
    "Posso verificar horários ou enviar o endereço?",
    "Posso enviar o endereço ou verificar horários?",
    "Posso verificar duas opções reais de horário e enviar o endereço?",
    "Posso enviar o valor da consulta ou verificar horários?",
    "Posso verificar horários. Você entendeu o valor?",
    "Posso verificar horários, enviar o endereço?",
    "Posso verificar horários; enviar o endereço?",
    "Posso explicar como agendar uma consulta?",
    "Posso enviar o endereço, verificar horários?",
    "Posso enviar o endereço; verificar horários?",
    "Posso enviar o endereço ou, se preferir, verificar horários?",
    "A médica avalia o rosto e o pescoço, posso verificar horários para você?",
  ]) {
    assert.equal(isAppointmentOfferAcceptance("Sim", [{ role: "assistant", source: "equipe_humana", text }]), false, text);
  }
});

test("a declarative consultation explanation does not invalidate a single availability offer", () => {
  for (const text of [
    "Na consulta, a médica avalia o rosto e o pescoço. Posso verificar horários para você?",
    "A consulta custa R$ 500. Você gostaria de verificar os próximos horários disponíveis?",
    "Na consulta, a médica explica as possibilidades e os limites. Posso verificar duas opções reais de horário?",
    "Posso verificar horários ou consultar a disponibilidade?",
    "Posso mostrar duas opções de horário?",
    "Posso mostrar os horários disponíveis?",
    "Posso verificar horários para manhã e tarde?",
    "Posso verificar horários da Dra. Amanda?",
    "Posso verificar horários do Dr. Daniel?",
    "A consulta custa R$ 500. Se quiser, posso verificar opções de horário com a equipe.",
  ]) {
    assert.equal(isAppointmentOfferAcceptance("Sim", [{ role: "assistant", source: "equipe_humana", text }]), true, text);
  }
});

test("includes the captured preference in the reviewer message", () => {
  const text = buildAppointmentSuggestion({
    patientName: "Clélia",
    professional: "amanda",
    procedure: "blefaroplastia",
    preferenceText: "Consigo de manhã segunda e quinta",
    slots: [
      { durationMinutes:90, professional:"amanda", room:"Sala 1", day: "segunda-feira", date: "27/07/2026", time: "09:00" },
      { durationMinutes:90, professional:"amanda", room:"Sala 1", day: "quarta-feira", date: "29/07/2026", time: "13:00" },
      { durationMinutes:90, professional:"amanda", room:"Sala 1", day: "segunda-feira", date: "03/08/2026", time: "10:30" },
    ],
  });

  assert.match(text, /Preferência: segunda e quinta, período da manhã/);
  assert.match(text, /1\. segunda-feira \(27\/07\/2026\) às 09:00/);
  assert.match(text, /2\. segunda-feira \(03\/08\/2026\) às 10:30/);
});

import { buildLiveConsultationOffer, buildAppointmentPreferenceCollectionReply } from './appointment-suggestions.mjs';
import { planAutomation, enrichAutomationPlanFromConversation } from './whatsapp-automation.mjs';
import { priceChoiceRequest, PRICE_SUBJECT_QUESTION } from './patient-turn-context.mjs';

test('Amanda prioriza a última opção por dia e não preenche com horários incompatíveis', () => {
  const slot = (date,time) => ({date,time,room:'Sala 1',professional:'amanda',durationMinutes:90});
  const a = slot('21/12/2026','17:00'), b = slot('21/12/2026','17:30'), c = slot('23/12/2026','16:30');
  const slots = [a,b,b,c,slot('23/12/2026','09:00'),{...b,time:'19:00',room:'Sala 2'}];
  const offer = buildLiveConsultationOffer(slots,'Qual o último horário durante a semana?');
  assert.match(offer,/17:30.*\n.*16:30/);
  assert.doesNotMatch(offer,/17:00|09:00|19:00|reservad/);
  const only = buildLiveConsultationOffer(slots,'Só consigo depois das 17h');
  assert.match(only,/17:30/);
  assert.doesNotMatch(only,/17:00|16:30/);
  assert.equal(buildLiveConsultationOffer(slots,'Depois das 20h'),'');
  assert.equal(buildLiveConsultationOffer(slots,'dia 23/12'),'');
  assert.equal(buildLiveConsultationOffer([slot('31/02/2027','17:00')]),'');
  assert.equal(buildLiveConsultationOffer([slot('26/12/2026','17:00')],'Último horário durante a semana'),'');
  assert.equal(buildLiveConsultationOffer(slots,'Agora não'),'');
  assert.equal(buildLiveConsultationOffer(slots,'Só em janeiro'),'');
  assert.equal(buildLiveConsultationOffer(slots,'Não posso de manhã'),'');
  assert.match(buildAppointmentSuggestion({professional:'amanda',slots,preferenceText:'segunda às 17h'}), /uma opção na agenda/);
  assert.doesNotMatch(buildAppointmentSuggestion({professional:'amanda',slots,preferenceText:'sexta de manhã'}), /17:00|17:30/);
});

test('preço e agenda juntos mantêm preferência anterior sem pedir novamente', () => {
  const feeReply = 'A consulta custa R$ 500.';
  assert.match(buildAppointmentPreferenceCollectionReply({feeReply}),/500.*até duas opções/);
  assert.doesNotMatch(buildAppointmentPreferenceCollectionReply({feeReply,confirmPriorPreference:true}), /quais dias/);
});

test('otoplastia e valor isolado depois de pergunta aberta exigem esclarecer o objeto', () => {
  const history = [{role:'user',text:'Tenho interesse em otoplastia com a Dra. Amanda.'},
    {role:'assistant',source:'bruna',text:'Posso te orientar sobre otoplastia. O que você gostaria de entender primeiro?'}];
  for (const text of ['Valor.', 'Quanto custa?', 'E o preço?']) {
    assert.equal(priceChoiceRequest(text,history),PRICE_SUBJECT_QUESTION);
    const result = enrichAutomationPlanFromConversation(planAutomation({text,messageType:'text'}),history);
    assert.equal(result.reason,'price_subject_clarification');
  }
  for (const text of ['Valor da consulta?', 'Qual o preço da cirurgia?', 'Não quero agendar']) assert.equal(priceChoiceRequest(text,history),'');
  assert.equal(priceChoiceRequest('Valor?',[]),'');
  assert.equal(priceChoiceRequest('Valor?',[{role:'assistant',text:'O que gostaria de entender primeiro sobre lifting facial?'}]),'');
  assert.equal(priceChoiceRequest('Da consulta',[...history,{role:'assistant',text:PRICE_SUBJECT_QUESTION}]),'Qual o valor da consulta?');
});

test("preço seguido de aceite explícito pede conferência sem escolher vaga", () => {
  const offer = {role:"assistant",source:"bruna",text:"A consulta custa R$ 500. Posso verificar horários para você?"};
  for (const text of ["Pode conferir", "Pode ver, por favor!", "Me mande os horários", "Pode olhar os horários."]) {
    assert.ok(isAppointmentOfferAcceptance(text,[offer]),text);
    assert.ok(!isAppointmentOfferAcceptance(text,[]));
    assert.ok(!isAppointmentOfferAcceptance(text,[offer,{role:"user",text:"Ficou caro"}]));
    assert.ok(!isAppointmentOfferAcceptance(text,[{...offer,text:"Posso enviar o endereço ou verificar horários?"}]));
    assert.ok(!isAppointmentOfferAcceptance(text,[{...offer,text:"Quer entender a avaliação?"}]));
  }
  for (const text of ["Obrigada","Pode ver o preço?", "Quero pensar","Prefiro não","Pode ver, mas só mês que vem"]) {
    assert.equal(isAppointmentOfferAcceptance(text,[offer]),false);
  }
});

test("saudação, objeção e pesquisa não viram preferências ou horários sugeridos", () => {
  const slots = ["09:00","15:00","16:30"].map(time=>({date:"21/12/2026",time,professional:"amanda",room:"Sala 1",durationMinutes:90}));
  const history = [{role:"assistant",text:"A consulta custa R$ 500. Posso verificar horários?"}];
  for(const text of ["Boa tarde!", "Boa noite!", "Queria ter uma ideia do preço"]) {
    assert.equal(isAppointmentPreferenceReply(text,history),false,text);
  }
  assert.equal(isAppointmentPreferenceReply("Ter à tarde",history),true);
  assert.match(buildLiveConsultationOffer(slots,"Boa tarde, segunda de manhã"),/09:00/);
  for(const text of ["Estou só pesquisando","Prefiro não", "Vou pensar", "Hoje", "Ficou caro","Fora do meu orçamento", "Pode remarcar?", "Depois das 15:","Entre 15h e 17h","Só 16", "Quero esperar, deixa pra depois", "Não tenho interesse"]) {
    assert.equal(buildLiveConsultationOffer(slots,text),"",text);
  }
  assert.match(buildLiveConsultationOffer(slots,"Segunda depois das 15h"),/16:30/);
  assert.doesNotMatch(buildLiveConsultationOffer(slots,"Segunda depois das 15h"),/15:00/);
});

test("a oferta inicial ignora retornos, blocos explícitos e vagas retiradas",()=>{
  const s={date:"21/12/2026",time:"10:30",professional:"amanda",room:"Sala 1",durationMinutes:90};
  assert.match(buildLiveConsultationOffer([s]),/10:30/);
  for(const invalid of [{durationMinutes:60},{durationMinutes:0},{blocked:true},{available:false},{room:"Sala 2"}]){
    assert.equal(buildLiveConsultationOffer([{...s,...invalid}]),"");
  }
});

test("bloqueio prevalece nas duas ordens na oferta e na revisão interna",()=>{
  const s={date:"21/12/2026",time:"10:30",room:"Sala 1",professional:"amanda",durationMinutes:90};
  for(const invalid of [{durationMinutes:undefined},{durationMinutes:null},{durationMinutes:"90"},{blocked:true},{available:false},{durationMinutes:60},{available:"false"}]){
    const bad={...s,...invalid};
    for(const slots of [[bad,s],[s,bad],[bad]]){
      assert.equal(buildLiveConsultationOffer(slots),"");
      assert.doesNotMatch(buildAppointmentSuggestion({professional:"amanda",slots}),/10:30/);
      assert.match(buildLiveConsultationOffer([...slots,{...s,time:"15:00"}]),/15:00/);
    }
  }
  assert.match(buildLiveConsultationOffer([s,{...s,room:"Sala 2",blocked:true}]),/10:30/);
  assert.equal(buildLiveConsultationOffer({}),"");
});
test("revisão de retorno mantém só janelas de 60 min",()=>{
  const s={date:"21/12/2026",time:"10:30",room:"Sala 1",professional:"amanda",durationMinutes:60};
  const review=buildAppointmentSuggestion({professional:"amanda",consultationType:"Retorno",
    slots:[s,{...s,time:"15:00",durationMinutes:90}]});
  assert.match(review,/10:30/);assert.doesNotMatch(review,/15:00/);
});

test("a revisão interna da Amanda não induz promessa de retorno após objeção, pausa ou remarcação",()=>{
  for(const preferenceText of ["Vou pensar", "Ficou caro", "Não quero agendar", "Quero remarcar","Agora não", "Não me chame"]){
    for(const slots of [[],[{date:"21/12/2026",time:"10:30"}]]){
      const result=buildAppointmentSuggestion({professional:"amanda",preferenceText,slots});
      assert.match(result,/REVISÃO INTERNA/);
      assert.doesNotMatch(result,/copiar|Vou conferir|10:30|pediu horários/);
    }
  }
});

test("horário precisa estar no futuro e caber na janela autorizada da Amanda",()=>{
 const s={professional:"amanda",room:"Sala 1",durationMinutes:90,date:"20/07/2026",time:"09:00"};
 for(const extra of [{},{date:"19/07/2026"},{date:"13/07/2026"},{time:"18:30"},{date:"21/07/2026"},{date:"22/07/2026",time:"12:30"},{date:"25/07/2026",time:"10:00"}]){
   assert.equal(buildLiveConsultationOffer([{...s,...extra}]),"");
 }
 const sat={...s,date:"25/07/2026",time:"10:00",saturdayAuthorized:true};
 assert.match(buildLiveConsultationOffer([sat]),/10:00/);
 assert.equal(buildLiveConsultationOffer([{...sat,time:"11:00"}]),"");
 const later={...s,time:"10:30"};
 assert.match(buildLiveConsultationOffer([later]),/10:30/);
 assert.equal(buildLiveConsultationOffer([later],"segunda só depois do almoço"),"");
});

test("outra data exclui o dia inteiro e outro horário exclui apenas as opções mostradas", () => {
  const slot = (date,time,extra={}) => ({date,time,professional:"amanda",room:"Sala 1",durationMinutes:90,...extra});
  const slots = [slot("27/07/2026","09:00"),slot("27/07/2026","10:30"),slot("27/07/2026","14:00"),
    slot("29/07/2026","14:00"),slot("03/08/2026","09:00"),slot("10/08/2026","10:30")];
  const offer = {role:"assistant",text:buildLiveConsultationOffer(slots.slice(0,2))};
  const review = (preferenceText, history=[offer], list=slots) => buildAppointmentSuggestion({
    professional:"amanda", preferenceText, recentConversation:history, slots:list,
  });
  assert.equal(buildLiveConsultationOffer(slots,"Tem outro horário à tarde?"),"");
  assert.doesNotMatch(review("Tem outro dia de manhã?",[{role:"patient",text:"Só segunda"},offer]),/copiar/);
  const opening = "Olá! Quais são os horários disponíveis para uma consulta de blefaroplastia com a Dra. Amanda?";
  const prior = [{role:"patient",text:opening+"\nPrefiro de manhã."},offer];
  assert.match(review("Tem outro dia de manhã?",prior),/03\/08/);
  assert.doesNotMatch(review("Tem outro dia à tarde?",prior),/copiar/);
  assert.doesNotMatch(review("Tem outro horário?",prior),/copiar/);
  const nextDay = review("Tem outro dia de manhã?");
  assert.match(nextDay,/03\/08\/2026/);
  assert.doesNotMatch(nextDay,/27\/07|29\/07/);
  const nextHour = review("Tem outro horário à tarde?");
  assert.match(nextHour,/27\/07\/2026\) às 14:00/);
  assert.doesNotMatch(nextHour,/09:00|10:30/);
  const repeated = review("Tem outro dia de manhã?", [offer,{role:"patient",text:"Outro dia?"},
    {role:"assistant",text:buildLiveConsultationOffer([slots[4]])}]);
  assert.match(repeated,/10\/08/);
  assert.doesNotMatch(repeated,/27\/07|03\/08/);
  const blocked = review("Tem outro dia de manhã?",[offer],[...slots,{...slots[4],blocked:true}]);
  assert.doesNotMatch(blocked,/03\/08/);
  assert.match(blocked,/10\/08/);
  for(const history of [[],[{...offer,role:"patient"}],[offer,{role:"assistant",text:"Desconsidere."}],
      [{...offer,text:offer.text.replace("27/07","32/07")}],[{...offer,text:offer.text.replace("Amanda","Daniel")}],
      [offer,{role:"patient",text:"Não quero agendar."}]]){
    assert.doesNotMatch(review("Tem outro horário à tarde?",history),/\d\d:\d\d|copiar/);
  }
  assert.doesNotMatch(review("Tem outro dia de manhã?",[offer],slots.slice(0,2)),/27\/07|Vou conferir|copiar/);
  assert.doesNotMatch(review("Tem outro horário à tarde? Não quero agendar."),/\d\d:\d\d|copiar/);
  assert.doesNotMatch(review("Tem outro horário depois das 18h?"),/\d\d:\d\d|copiar/);
});

test("o pedido de preferência não recomeça a conversa e mantém o contexto para uma resposta curta", async () => {
  const { firstVisitPreferenceAnswer } = await import("./appointment-suggestions.mjs");
  const text = buildAppointmentPreferenceCollectionReply({patientName:"Lia"});
  assert.doesNotMatch(text, /Olá|Bruna|Lia|reservad|confirmad/i);
  assert.match(text,/Quais dias.*período.*conferir a agenda/);
  const opening = buildAppointmentPreferenceCollectionReply({patientName:"Lia", introduceBruna:true});
  assert.match(opening, /^Olá, Lia! Eu sou a Bruna/);
  for (const question of [text,opening,"Quais dias da semana e qual período você prefere para a equipe conferir a agenda da Dra. Amanda?"]) {
    const history = [
      {role:"patient",source:"paciente",text:"Quero marcar uma consulta.",at:"2026-12-15T15:00:00Z"},
      {role:"assistant",source:"bruna",text:question,at:"2026-12-15T15:01:00Z"},
    ];
    const answer = firstVisitPreferenceAnswer("À tarde",history,"2026-12-15T15:02:00Z");
    assert.equal(answer?.when,"à tarde");
    assert.equal(answer?.manual,true);
  }
});

import { requestedWindow } from "./appointment-suggestions.mjs";

test("agenda livre · sete construções em três procedimentos e dois formatos de origem",()=>{
  for (const [slug,procedure] of [["mastopexia","mastopexia"],["protese-de-mama","prótese de mama"],["abdominoplastia","abdominoplastia"]]) {
    const start = "Quero marcar uma avaliação para " + procedure;
    for (const [text,when] of [
      [start+". Posso ir segunda de manhã?", "segunda de manhã"],
      [start.replace("Quero","Queria")+". Posso ir segunda de manhã?", "segunda de manhã"],
      [start+", posso ir segunda de manhã?", "segunda de manhã"],
      [start+". Posso ir na segunda pela manhã?", "segunda pela manhã"],
      [start+". Posso ir segunda à tarde?", "segunda à tarde"],
      [start+". Posso ir segunda às 10h?", "segunda às 10h"],
      ["Queria agendar uma consulta para "+procedure+" na segunda de manhã.", "segunda de manhã"],
    ]) for (const tail of ["","\n\nRef. teste_local-"+slug]) {
      const result = requestedWindow(text+tail);
      assert.equal(result?.when, when, text+tail);
      assert.equal(result.reviewOnly, true);
    }
  }
});

test("agenda livre · limites, dois dias e relógio são preferências para revisão",()=>{
  for (const [text,when] of [
    ["Segunda ou quinta, depois das 15h.", "segunda ou quinta depois das 15h"],
    ["Posso ir na terça-feira às 09:30?", "terça às 09h30"],
    ["Só consigo no sábado às 10h.", "sábado às 10h"],
    ["Quarta às 14h ou quinta às 16h", "quarta às 14h ou quinta às 16h"],
  ]) {
    const result = requestedWindow(text, {allowAlternatives:true});
    assert.equal(result?.when, when);
    assert.ok(result.strict && result.manual && result.reviewOnly);
  }
});

test("agenda livre · uma janela não apaga restrições, outros pedidos ou recusa",()=>{
  const start = "Queria marcar uma avaliação para mastopexia";
  for (const text of [
    "Não "+start+" na segunda de manhã.", start+" na segunda às 24h", start+" na segunda às 10h60",
    start+" na segunda às 10h se o valor for baixo", start+" na segunda às 10h. Estou com febre.",
    start+" na segunda às 10h. Não me mandem mensagens.", start+" na segunda às 10h para minha filha.",
    start+" na segunda às 10h\nRef. teste-mastopexia\nNão quero mais.", start+" na segunda às 10h\nRef. desconhecido",
    "Quero marcar cirurgia segunda às 10h", "Quero marcar um retorno segunda às 10h",
    "Quero marcar uma consulta com o Dr. Daniel na segunda às 10h", "segunda ou quinta ou sexta às 10h",
    "Segunda não, quinta ou sexta às 10h", "Segunda às 10h\nRef. teste-mastopexia",
  ]) assert.equal(requestedWindow(text, {allowAlternatives:true}), null, text);
});
