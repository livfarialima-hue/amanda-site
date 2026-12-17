import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source = await readFile(
  new URL("./Retomadas.gs", import.meta.url),
  "utf8",
);
const productionTarget = JSON.parse(
  await readFile(
    new URL("./production-target.json", import.meta.url),
    "utf8",
  ),
);
const agendaSource = await readFile(
  new URL("./AgendaCuidados.gs", import.meta.url),
  "utf8",
);
const appointmentRemindersSource = await readFile(
  new URL("./LembretesConsultas.gs", import.meta.url),
  "utf8",
);
const contactPreferencesSource = await readFile(
  new URL("./ContactPreferences.gs", import.meta.url),
  "utf8",
);
const context = vm.createContext({
  Date,
  CalendarApp: {
    getCalendarById: () => ({
      getEventById: (eventId) => {
        const encoded = String(eventId || "").replace(
          /^event:/,
          "",
        );
        const start = new Date(encoded);

        if (Number.isNaN(start.getTime())) return null;
        return { getStartTime: () => start };
      },
    }),
  },
  Utilities: {
    formatDate: (date, _timezone, format) => {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).formatToParts(date);
      const values = Object.fromEntries(
        parts.map((part) => [part.type, part.value]),
      );
      const replacements = {
        yyyy: values.year,
        MM: values.month,
        dd: values.day,
        HH: values.hour,
        H: String(Number(values.hour)),
        mm: values.minute,
      };

      return format.replace(
        /yyyy|MM|dd|HH|H|mm/g,
        (token) => replacements[token],
      );
    },
  },
});

vm.runInContext(contactPreferencesSource, context, {
  filename: "ContactPreferences.gs",
});
vm.runInContext(source, context, {
  filename: "Retomadas.gs",
});
vm.runInContext(appointmentRemindersSource, context, {
  filename: "LembretesConsultas.gs",
});
vm.runInContext(agendaSource, context, {
  filename: "AgendaCuidados.gs",
});

test("contextual copy resumes a name-only opening with one easy question and no evaluation pitch", () => {
  const conversation = [
    {direcao:"IN",texto:"Olá! Quero saber sobre lifting cervical com a Dra. Amanda."},
    {direcao:"OUT",texto:"Na avaliação, a Dra. Amanda observa a região e explica possibilidades. Como posso te chamar?"},
  ];
  const body = context.sugerirMensagemRetomada_(1,false,null,false,false,"",false,"cervicoplastia (lifting cervical)","",false,false,conversation);
  assert.equal(body,"Olá! Sobre lifting cervical, você prefere entender como funciona o procedimento ou como são definidos os valores?");
  assert.equal((body.match(/\?/g)||[]).length,1);
  assert.doesNotMatch(body,/como posso te chamar|Ficou alguma dúvida|como funciona a avaliação|horário|agenda/i);
});

test("contextual copy changes the entry point after an unanswered discovery question", () => {
  const conversation = [{direcao:"OUT",texto:"O que você gostaria de entender primeiro sobre otoplastia?"}];
  const body = context.sugerirMensagemRetomada_(1,false,null,false,false,"",false,"otoplastia","Marina Souza",false,false,conversation);
  assert.match(body,/^Oi, Marina!/);
  assert.match(body,/como funciona o procedimento ou como são definidos os valores/);
  assert.doesNotMatch(body,/mudança em mente|o que você gostaria de entender/i);
});

test("contextual copy does not invent personal engagement from qualified status", () => {
  const body = context.sugerirMensagemRetomada_(1,false,null,false,false,"",true,"lifting facial","",false,false,[]);
  assert.doesNotMatch(body,/interesse.*seu caso|já me contou|principal preocupação/);
  assert.match(body,/Sobre lifting facial/);
  assert.doesNotMatch(body,/Você comentou|começando a pesquisar/);
});

test("contextual copy keeps price and scheduling suggestions to one next step", () => {
  const price = context.sugerirMensagemRetomada_(1,true,null,true,true,"",false,"lifting facial");
  assert.match(price,/os valores/);
  assert.doesNotMatch(price,/agenda|horário/);
  const schedule = context.sugerirMensagemRetomada_(1,true,null,true,false,"",false,"lifting facial");
  assert.match(schedule,/duas opções reais/);
  assert.doesNotMatch(schedule,/preferência por algum dia|manhã ou tarde|pode me dizer/);
});

test("contextual copy remains equivalent across the Apps Script and endpoint automatic gates", async () => {
  const {isSimpleUnansweredProcedureInterestFollowup} = await import("../../netlify/functions/scheduled-followup.mjs");
  for (const question of ["Como posso te chamar?","O que você gostaria de entender primeiro sobre lifting cervical?"]) {
    const conversation=[
      {direcao:"IN",texto:"Olá! Quero saber sobre lifting cervical com a Dra. Amanda.",dataHora:new Date("2026-09-14T10:00:00Z"),messageId:"synthetic-in"},
      {direcao:"OUT",texto:"Olá! Eu sou a Bruna, concierge da Clínica LIV Faria Lima. Posso te orientar sobre lifting cervical. "+question,dataHora:new Date("2026-09-14T10:01:00Z"),messageId:"synthetic-out"},
    ];
    const body=context.sugerirMensagemRetomada_(1,false,null,false,false,"",false,"cervicoplastia (lifting cervical)","",false,false,conversation);
    const plan={etapa:1,messageIdBase:"synthetic-out",sugestao:body};
    const payload={body,followupStage:1,deliveryMode:"text",contextAnchorMessageId:"synthetic-out",recentConversation:conversation.map(t=>({direction:t.direcao,text:t.texto,at:t.dataHora.toISOString(),messageId:t.messageId}))};
    assert.equal(context.retomadaAutomaticaPorModeloEstrita_(plan,conversation),true);
    assert.equal(isSimpleUnansweredProcedureInterestFollowup(payload),true);
    const afterSend = [...conversation,{direcao:"OUT",texto:body,dataHora:new Date("2026-09-15T10:01:00Z"),messageId:"scheduled-followup-synthetic"}];
    assert.equal(context.proximaEtapaRetomada_(afterSend),2,"new wording must not restart the first follow-up");
    assert.equal(context.retomadaAutomaticaPorModeloEstrita_(plan,afterSend),false);
    assert.equal(isSimpleUnansweredProcedureInterestFollowup({...payload,body:body+" A cirurgia garante resultado."}),false);
    assert.equal(context.retomadaAutomaticaPorModeloEstrita_({...plan,sugestao:body+" A cirurgia garante resultado."},conversation),false);
  }
});

test("human promises become dated manual tasks without authorizing a send", () => {
  const promise = context.extrairRetornoHumanoCombinado_({
    text: "Vou te chamar na segunda-feira.", at: "2026-09-11T15:00:00-03:00", messageType: "text",
  }, "");
  assert.equal(promise.dueAt.toISOString(), "2026-09-14T21:00:00.000Z");
  assert.equal(promise.owner, "Equipe");
  assert.equal(promise.kind, "Retorno combinado");
  const agreement = context.extrairRetornoHumanoCombinado_({
    text: "Combinado!", at: "2026-09-11T15:00:00-03:00",
  }, "Pode me chamar na segunda às 10h?");
  assert.equal(agreement.dueAt.toISOString(), "2026-09-14T13:00:00.000Z");
  const nextWeek = context.extrairRetornoHumanoCombinado_({
    text: "Vou te chamar na segunda que vem.", at: "2026-09-14T10:00:00-03:00",
  }, "");
  assert.equal(nextWeek.dueAt.toISOString(), "2026-09-21T21:00:00.000Z");
});

test("vague, negative, past and non-text messages do not create a promised return", () => {
  for (const text of ["Talvez te chamo na segunda", "Não vou te chamar amanhã",
    "Vou te chamar dia 31/02", "Vou te chamar dia 01/09", "Boa noite!", "Te chamo qualquer dia"]) {
    assert.equal(context.extrairRetornoHumanoCombinado_({
      text, at: "2026-09-11T15:00:00-03:00",
    }, ""), null, text);
  }
  assert.equal(context.extrairRetornoHumanoCombinado_({
    text: "Combinado", messageType: "reaction", at: "2026-09-11T15:00:00-03:00",
  }, "Me chame na segunda"), null);
  assert.equal(context.extrairRetornoHumanoCombinado_({
    text: "Certo", at: "2026-09-11T15:00:00-03:00",
  }, "Minha consulta será na segunda"), null);
});

test("human messages cannot close all commitments by phone", () => {
  const result = context.resolverCompromissosPaciente_({
    phone: "+5511900000000", text: "Boa noite, obrigada", at: "2026-09-14T15:00:00Z",
  });
  assert.equal(result.resolved, 0);
  assert.equal(result.preserved, true);
});

test("sends the daily follow-up email to Amanda and Daniel", () => {
  assert.match(
    source,
    /destinatario:\s*"amandaschh@hotmail\.com, daniel\.added@gmail\.com"/,
  );
});

test("returns only the pending human commitments for the current patient", () => {
  const rows = [
    [
      "evt-later",
      "+55 11 90000-0000",
      "procedure_price",
      "Conferir a faixa atual.",
      "Amanda/equipe",
      new Date("2026-08-29T14:00:00.000Z"),
      new Date("2026-08-29T18:00:00.000Z"),
      "Pendente",
      "",
      "WhatsApp — revisão humana",
    ],
    [
      "evt-resolved",
      "+5511900000000",
      "procedure_price",
      "Já resolvido.",
      "Amanda/equipe",
      new Date("2026-08-29T10:00:00.000Z"),
      new Date("2026-08-29T11:00:00.000Z"),
      "Resolvido",
      new Date("2026-08-29T10:30:00.000Z"),
      "WhatsApp — revisão humana",
    ],
    [
      "evt-first",
      "+5511900000000",
      "procedure_price",
      "Conferir a faixa atual e responder manualmente.",
      "Amanda/equipe",
      new Date("2026-08-29T11:00:00.000Z"),
      new Date("2026-08-29T15:00:00.000Z"),
      "Pendente",
      "",
      "WhatsApp — revisão humana",
    ],
  ];
  const sheet = {
    getLastRow: () => rows.length + 1,
    getRange(row, column, rowCount, columnCount) {
      assert.deepEqual(
        { row, column, rowCount, columnCount },
        { row: 2, column: 1, rowCount: rows.length, columnCount: 10 },
      );
      return { getValues: () => rows };
    },
  };
  const spreadsheet = {
    getSheetByName(name) {
      assert.equal(name, "_WHATSAPP_COMPROMISSOS");
      return sheet;
    },
  };

  const pending = context.listarCompromissosPendentesPaciente_(
    spreadsheet,
    "+55 (11) 90000-0000",
    5,
  );

  assert.deepEqual(
    Array.from(pending, (commitment) => commitment.eventId),
    ["evt-first", "evt-later"],
  );
  assert.equal(pending[0].kind, "procedure_price");
  assert.equal(pending[0].status, "pending");
  assert.equal(pending[0].dueAt, "2026-08-29T15:00:00.000Z");
});

test("keeps follow-up suppressed when the patient says she will return", () => {
  const patientMessageAt = new Date("2026-07-28T12:00:00.000Z");
  const conversationWithPromise = [
    {
      direcao: "IN",
      dataHora: patientMessageAt,
      texto: "Obrigada, vou conversar com minha família e te chamo.",
    },
    {
      direcao: "OUT",
      dataHora: new Date("2026-07-28T12:01:00.000Z"),
      texto: "Claro, fique à vontade.",
    },
  ];

  assert.equal(
    context.retornoFuturoRecente_(
      conversationWithPromise,
      new Date("2026-07-29T11:59:59.000Z"),
    ),
    true,
  );
  assert.equal(
    context.retornoFuturoRecente_(
      conversationWithPromise,
      new Date("2026-08-29T12:00:00.000Z"),
    ),
    true,
  );
  assert.equal(
    context.mensagemIndicaRetornoFuturo_(
      "Mais pra frente eu entro em contato com vocês.",
    ),
    true,
  );
});

test("a later patient message reopens a previously deferred conversation", () => {
  const conversationWithReturn = [
    {
      direcao: "IN",
      dataHora: new Date("2026-07-20T12:00:00.000Z"),
      texto: "Quando eu decidir, entro em contato.",
    },
    {
      direcao: "OUT",
      dataHora: new Date("2026-07-20T12:01:00.000Z"),
      texto: "Claro, fique à vontade.",
    },
    {
      direcao: "IN",
      dataHora: new Date("2026-07-30T12:00:00.000Z"),
      texto: "Agora gostaria de ver horários.",
    },
  ];

  assert.equal(
    context.retornoFuturoRecente_(
      conversationWithReturn,
      new Date("2026-07-30T13:00:00.000Z"),
    ),
    false,
  );
});

test("reflection keeps follow-up paused until the patient reopens the conversation", () => {
  const conversationThinking = [{
    direcao: "IN",
    dataHora: new Date("2026-07-28T12:00:00.000Z"),
    texto: "Vou pensar com calma.",
  }];

  assert.equal(
    context.retornoFuturoRecente_(
      conversationThinking,
      new Date("2026-07-30T12:00:00.000Z"),
    ),
    true,
  );
  assert.equal(
    context.retornoFuturoRecente_(
      conversationThinking,
      new Date("2026-08-02T12:00:01.000Z"),
    ),
    true,
  );

  conversationThinking.push({
    direcao: "IN",
    dataHora: new Date("2026-08-03T12:00:00.000Z"),
    texto: "Agora gostaria de verificar horários.",
  });
  assert.equal(
    context.retornoFuturoRecente_(
      conversationThinking,
      new Date("2026-08-03T13:00:00.000Z"),
    ),
    false,
  );
});

test("an answered question without a pending invitation does not create follow-up", () => {
  const lead = {
    status: "Qualificado",
    resumo: "Recebeu informações sobre a consulta.",
    proximaAcao: "Aguardar retorno",
    referencia: "M26C01W-C07H01",
    plataforma: "Meta",
  };
  const conversation = [
    {
      direcao: "IN",
      dataHora: new Date("2026-08-20T10:00:00-03:00"),
      messageId: "in-price",
      texto: "Qual o valor e o endereço?",
    },
    {
      direcao: "OUT",
      dataHora: new Date("2026-08-20T10:05:00-03:00"),
      messageId: "out-answer",
      texto: "A consulta custa R$ 500 e a clínica fica em Pinheiros.",
    },
  ];

  assert.equal(
    context.criarCandidatoRetomada_(
      "+5511999999999",
      lead,
      conversation,
      new Date("2026-08-21T10:30:00-03:00"),
      "2026-08-21",
    ),
    null,
  );
});

test("an unanswered explicit invitation remains eligible for one contextual follow-up", () => {
  const lead = {
    status: "Qualificado",
    resumo: "Interesse em avaliação.",
    proximaAcao: "Oferecer horários",
    referencia: "M26C01W-C07H01",
    plataforma: "Meta",
  };
  const conversation = [
    {
      direcao: "IN",
      dataHora: new Date("2026-08-20T10:00:00-03:00"),
      messageId: "in-context",
      texto: "O que mais me incomoda é a papada.",
    },
    {
      direcao: "OUT",
      dataHora: new Date("2026-08-20T10:05:00-03:00"),
      messageId: "out-invitation",
      texto: "Se quiser, posso verificar os próximos horários disponíveis para você.",
    },
  ];

  assert.ok(
    context.criarCandidatoRetomada_(
      "+5511999999999",
      lead,
      conversation,
      new Date("2026-08-21T10:30:00-03:00"),
      "2026-08-21",
    ),
  );
});

test("a contextual offer to send times is an invitation, while a generic closing is not", () => {
  assert.equal(
    context.conversaTemConvitePendenteRetomada_([
      {
        direcao: "IN",
        texto: "Quero comparar resultado e cicatriz com segurança.",
      },
      {
        direcao: "OUT",
        texto:
          "Caso faça sentido para você, posso enviar os próximos horários disponíveis.",
      },
    ]),
    true,
  );
  assert.equal(
    context.conversaTemConvitePendenteRetomada_([
      { direcao: "IN", texto: "Obrigada." },
      {
        direcao: "OUT",
        texto: "Me chamo Bruna e estou à disposição.",
      },
    ]),
    false,
  );
});

test("engagement controls the maximum follow-up budget", () => {
  assert.equal(
    context.classificarEngajamentoRetomada_([
      { direcao: "IN", texto: "Quero saber mais" },
      { direcao: "OUT", texto: "Claro" },
    ]),
    "passivo",
  );
  assert.equal(
    context.classificarEngajamentoRetomada_([
      { direcao: "IN", texto: "Qual o valor?" },
      { direcao: "OUT", texto: "Vou confirmar" },
    ]),
    "engajado",
  );
});

test("commercial follow-up has only the 24h and 72h stages", () => {
  const stages = vm.runInContext("RETOMADAS_ETAPAS", context);

  assert.equal(stages.length, 2);
  assert.equal(stages[0].diasMinimos, 1);
  assert.equal(stages[1].diasMinimos, 3);
  assert.match(stages[1].rotulo, /última/);
});

test("a human promise blocks commercial follow-up", () => {
  assert.equal(
    context.conversaTemPromessaHumanaPendente_([
      { direcao: "IN", texto: "Qual o valor?" },
      {
        direcao: "OUT",
        texto: "Vou confirmar com a equipe e te retorno.",
      },
    ]),
    true,
  );
});

test("never plans a commercial follow-up overnight", () => {
  assert.equal(
    context.horarioRetomadaPorIndice_(["10:30"], 0),
    "10:30",
  );
  assert.equal(
    context.horarioRetomadaPorIndice_(["17:45"], 4),
    "18:45",
  );
  assert.equal(
    context.horarioRetomadaPorIndice_(["17:45"], 5),
    "",
  );
  assert.equal(
    context.horarioRetomadaPorIndice_(["08:30"], 0),
    "",
  );
});

test("classifies only a safe first follow-up as planned for Bruna", () => {
  assert.equal(
    context.responsavelRetomada_({
      etapa: { numero: 1 },
      contextoAgenda: false,
      contextoPreco: false,
      sugestao: "Retomada contextual segura.",
    }),
    "bruna",
  );
  assert.equal(
    context.responsavelRetomada_({
      etapa: { numero: 1 },
      contextoAgenda: false,
      contextoPreco: true,
      sugestao: "Retomada de preço para revisão humana.",
    }),
    "equipe",
  );
  assert.equal(
    context.responsavelRetomada_({
      etapa: { numero: 2 },
      contextoAgenda: false,
      contextoPreco: false,
      sugestao: "Encerramento contextual.",
    }),
    "equipe",
  );
  assert.equal(
    context.responsavelRetomada_({
      etapa: { numero: 1 },
      contextoAgenda: false,
      contextoPreco: false,
      sugestao: "",
    }),
    "equipe",
  );
});

test("automatic planning uses only future slots inside each WhatsApp window", () => {
  const now = new Date("2026-08-26T08:00:00-03:00");
  const candidate = (windowEnd) => ({
    etapa: { numero: 1 },
    contextoAgenda: false,
    contextoPreco: false,
    sugestao: "Retomada contextual segura.",
    janelaWhatsappAte: new Date(windowEnd),
    janelaAutomaticaPlanejavel: null,
    horario: "",
  });
  const impossible = candidate("2026-08-26T08:45:00-03:00");
  const closingSoon = candidate("2026-08-26T10:39:00-03:00");
  const flexible = candidate("2026-08-26T18:00:00-03:00");

  context.atribuirHorariosRetomadas_(
    [impossible, closingSoon, flexible],
    now,
  );

  assert.equal(impossible.responsavel, "equipe");
  assert.equal(impossible.janelaAutomaticaPlanejavel, false);
  assert.equal(impossible.horario, "16:30");
  assert.equal(closingSoon.responsavel, "bruna");
  assert.equal(closingSoon.horario, "10:30");
  assert.equal(flexible.responsavel, "bruna");
  assert.equal(flexible.horario, "10:45");
});

function exactAutomaticTemplateConversation(outboundAt) {
  const outAt = new Date(outboundAt);
  return [
    {
      direcao: "IN",
      dataHora: new Date(outAt.getTime() - 2 * 60 * 1000),
      messageId: "in-simple-1",
      texto:
        "Olá! Quero saber sobre lifting cervical com a Dra. Amanda. Ref. TESTE-CERVICAL",
    },
    {
      direcao: "OUT",
      dataHora: outAt,
      messageId: "out-simple-1",
      texto:
        "Olá! Eu sou a Bruna, concierge da Clínica LIV. Posso te orientar sobre cervicoplastia (lifting cervical). O que você gostaria de entender primeiro?",
    },
  ];
}

function automaticTemplateLead() {
  return {
    status: "Novo",
    resumo: "",
    proximaAcao: "",
    referencia: "TESTE-CERVICAL",
    plataforma: "Meta",
    campanha: "",
    criativo: "",
    destino: "WhatsApp",
    referenciaCompleta: "TESTE-CERVICAL",
    neverFollowUp: false,
    neverBotReply: false,
    suspendAutomaticFollowUp: false,
  };
}

test("automatic template corridor is exact and duplicated before the endpoint", () => {
  const conversation = exactAutomaticTemplateConversation(
    "2026-09-01T09:02:00-03:00",
  );
  const plan = {
    etapa: 1,
    messageIdBase: "out-simple-1",
    sugestao:
      "Olá! Queria retomar nossa conversa sobre cervicoplastia (lifting cervical). Ficou alguma dúvida que eu possa esclarecer para você? Se preferir, também posso explicar como funciona a avaliação com a Dra. Amanda, para você entender esse próximo passo com calma.",
  };

  assert.equal(
    context.retomadaAutomaticaPorModeloEstrita_(plan, conversation),
    true,
  );
  assert.equal(
    context.retomadaAutomaticaPorModeloEstrita_(
      {
        ...plan,
        sugestao: plan.sugestao + " Posso te ligar?",
      },
      conversation,
    ),
    false,
  );
  assert.equal(
    context.retomadaAutomaticaPorModeloEstrita_(
      plan,
      conversation.concat({
        direcao: "IN",
        dataHora: new Date("2026-09-01T09:10:00-03:00"),
        messageId: "in-new",
        texto: "Tenho uma nova dúvida.",
      }),
    ),
    false,
  );
  assert.equal(
    context.retomadaAutomaticaPorModeloEstrita_(
      plan,
      [
        conversation[0],
        {
          ...conversation[1],
          texto:
            "Olá! Eu sou a Bruna, concierge da Clínica LIV. " +
            "Posso te orientar sobre cervicoplastia (lifting cervical). " +
            "Também posso falar de outros assuntos. O que você gostaria de entender primeiro?",
        },
      ],
    ),
    false,
  );
  assert.equal(
    context.retomadaAutomaticaPorModeloEstrita_(
      plan,
      [
        {
          ...conversation[0],
          texto: "Quero saber o preço do lifting cervical.",
        },
        conversation[1],
      ],
    ),
    false,
  );
});

test("automatic template planning starts at 24 hours and never backfills pre-activation conversations", () => {
  const now = new Date("2026-09-02T08:00:00-03:00");
  const conversation = exactAutomaticTemplateConversation(
    "2026-09-01T09:02:00-03:00",
  );
  const enabled = {
    active: true,
    activatedAt: new Date("2026-09-01T08:00:00-03:00"),
  };
  const candidate = context.criarCandidatoRetomada_(
    "+5511999990002",
    automaticTemplateLead(),
    conversation,
    now,
    "2026-09-02",
    enabled,
  );

  assert.ok(candidate);
  assert.equal(candidate.templateAutomaticoElegivel, true);
  context.atribuirHorariosRetomadas_([candidate], now);
  assert.equal(candidate.responsavel, "bruna");
  assert.equal(candidate.horario, "09:15");
  assert.equal(candidate.deliveryModePlanejado, "template");
  assert.equal(candidate.automaticoPorModelo, true);
  assert.equal(
    candidate.programadaPara.getTime() >=
      conversation[1].dataHora.getTime() + 24 * 60 * 60 * 1000,
    true,
  );

  const beforeActivation = context.criarCandidatoRetomada_(
    "+5511999990002",
    automaticTemplateLead(),
    conversation,
    now,
    "2026-09-02",
    {
      active: true,
      activatedAt: new Date("2026-09-01T10:00:00-03:00"),
    },
  );
  assert.equal(beforeActivation.templateAutomaticoElegivel, false);
  context.atribuirHorariosRetomadas_([beforeActivation], now);
  assert.equal(beforeActivation.responsavel, "equipe");
  assert.equal(beforeActivation.automaticoPorModelo, false);
});

test("automatic template moves an after-hours 24h target to the next safe morning", () => {
  const now = new Date("2026-09-02T08:00:00-03:00");
  const conversation = exactAutomaticTemplateConversation(
    "2026-09-01T19:10:00-03:00",
  );
  const candidate = context.criarCandidatoRetomada_(
    "+5511999990002",
    automaticTemplateLead(),
    conversation,
    now,
    "2026-09-02",
    {
      active: true,
      activatedAt: new Date("2026-09-01T08:00:00-03:00"),
    },
  );

  context.atribuirHorariosRetomadas_([candidate], now);
  assert.equal(candidate.horario, "09:00");
  assert.equal(candidate.futuro, true);
  assert.equal(
    context.formatarDataRetomadas_(
      candidate.programadaPara,
      "yyyy-MM-dd HH:mm",
    ),
    "2026-09-03 09:00",
  );
});

test("automatic template expires safely when no slot remains before 48 hours", () => {
  const conversation = exactAutomaticTemplateConversation(
    "2026-09-01T09:02:00-03:00",
  );
  const candidate = context.criarCandidatoRetomada_(
    "+5511999990002",
    automaticTemplateLead(),
    conversation,
    new Date("2026-09-03T08:58:00-03:00"),
    "2026-09-03",
    {
      active: true,
      activatedAt: new Date("2026-09-01T08:00:00-03:00"),
    },
  );

  context.atribuirHorariosRetomadas_(
    [candidate],
    new Date("2026-09-03T08:58:00-03:00"),
  );
  assert.equal(candidate.automaticoPorModelo, false);
  assert.equal(candidate.responsavel, "equipe");
});

test("prefill identifies the procedure but never proves scheduling intent", () => {
  const messages = [
    {
      direcao: "IN",
      texto:
        "Olá! Tenho interesse em lifting facial e gostaria de entender melhor como funciona a avaliação. Ref. G26F01-123-lifting-facial JID: J1_abc123",
    },
    {
      direcao: "OUT",
      texto: "Posso te orientar sobre lifting facial.",
    },
  ];
  const authorialContext = context.contextoAutoralRetomada_(messages);

  assert.equal(authorialContext, "");
  assert.equal(
    context.intencaoAgendaRetomada_(messages, authorialContext),
    false,
  );
  assert.equal(
    context.identificarAssuntoRetomada_(messages[0].texto),
    "lifting facial",
  );
});

test("prefill-only candidate receives a contextual continuation without agenda", () => {
  const candidate = context.criarCandidatoRetomada_(
    "+5511999999999",
    {
      status: "Novo",
      resumo: "",
      proximaAcao: "",
      referencia: "G26F01-123-lifting-facial",
      plataforma: "Meta",
      campanha: "",
      criativo: "",
      destino: "WhatsApp",
      referenciaCompleta: "G26F01-123-lifting-facial",
    },
    [
      {
        direcao: "IN",
        dataHora: new Date("2026-08-20T10:00:00-03:00"),
        messageId: "in-prefill",
        texto:
          "Olá! Tenho interesse em lifting facial com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação. Ref. G26F01-123-lifting-facial JID: J1_abc123",
      },
      {
        direcao: "OUT",
        dataHora: new Date("2026-08-20T10:01:00-03:00"),
        messageId: "out-opening",
        texto:
          "Posso te orientar sobre lifting facial. O que você gostaria de entender primeiro?",
      },
    ],
    new Date("2026-08-21T10:30:00-03:00"),
    "2026-08-21",
  );

  assert.ok(candidate);
  assert.equal(candidate.contextoAgenda, false);
  assert.equal(candidate.contextoPreco, false);
  assert.equal(candidate.assuntoRetomada, "lifting facial");
  assert.match(candidate.sugestao, /Sobre lifting facial/);
  assert.match(candidate.sugestao, /como funciona o procedimento ou como são definidos os valores/);
  assert.doesNotMatch(candidate.sugestao, /agenda|horário/);
  assert.equal(context.responsavelRetomada_(candidate), "bruna");
});

test("the latest explicit patient procedure overrides older campaign context", () => {
  const patientLead = {
    status: "Novo",
    resumo: "Interesse inicial em lifting facial",
    referencia: "G26F01-lifting-facial",
    plataforma: "Meta",
  };
  const messages = [
    {
      direcao: "IN",
      texto: "Queria entender o lifting facial.",
    },
    {
      direcao: "OUT",
      texto: "Claro, posso explicar.",
    },
    {
      direcao: "IN",
      texto: "Na verdade, minha dúvida agora é sobre otoplastia.",
    },
  ];

  assert.equal(
    context.identificarAssuntoSeguroRetomada_(patientLead, messages),
    "otoplastia",
  );
  assert.equal(
    context.materialCompativelComAssuntoRetomada_(
      {
        url: "https://draamandaschroeder.com.br/lifting-facial/",
      },
      "otoplastia",
    ),
    false,
  );
  assert.equal(
    context.identificarAssuntoSeguroRetomada_(patientLead, [{
      direcao: "IN",
      texto: "Agora quero saber sobre rinoplastia.",
    }]),
    "rinoplastia",
  );
  assert.equal(
    context.identificarAssuntoSeguroRetomada_(patientLead, [{
      direcao: "IN",
      texto: "Na verdade, estou pesquisando ginecomastia.",
    }]),
    "",
  );
});

test("an ambiguous procedure produces a gentle generic close without naming one", () => {
  const ambiguous = [
    {
      direcao: "IN",
      texto: "Estou em dúvida entre otoplastia e lifting facial.",
    },
  ];
  const subject = context.identificarAssuntoSeguroRetomada_(
    { status: "Novo" },
    ambiguous,
  );
  const message = context.sugerirMensagemRetomada_(
    2,
    false,
    null,
    false,
    false,
    "",
    false,
    subject,
    "Marina Souza",
  );

  assert.equal(subject, "");
  assert.match(message, /^Oi, Marina!/);
  assert.match(message, /retomar nossa conversa ou surgir alguma dúvida/);
  assert.doesNotMatch(message, /otoplastia|lifting facial/i);
  assert.equal(
    context.selecionarMaterialRetomada_(
      lead(),
      ambiguous,
      "otoplastia lifting facial",
      2,
      false,
      subject,
    ),
    null,
  );
});

test("scheduling requires a direct request or explicit acceptance", () => {
  assert.equal(
    context.intencaoAgendaRetomada_(
      [{ direcao: "IN", texto: "Quero marcar uma avaliação." }],
      "quero marcar uma avaliacao",
    ),
    true,
  );
  assert.equal(
    context.intencaoAgendaRetomada_(
      [
        {
          direcao: "OUT",
          texto: "Posso consultar a agenda e separar horários?",
        },
        { direcao: "IN", texto: "Sim, por favor." },
      ],
      "sim por favor",
    ),
    true,
  );
  assert.equal(
    context.intencaoAgendaRetomada_(
      [{ direcao: "IN", texto: "Como funciona a avaliação?" }],
      "como funciona a avaliacao",
    ),
    false,
  );
});

test("email fails closed when no contextual suggestion is safe", () => {
  const item = {
    telefone: "+5511999999999",
    categoria: "1ª retomada",
    automatico: false,
    sugestao: "",
  };

  assert.equal(
    context.mensagemSugeridaItemRetomada_(item),
    "SEM SUGESTÃO PRONTA",
  );
  assert.equal(
    context.converterRetomadaParaCuidadoEmail_({
      ...item,
      horario: "16:30",
      modo: "Manual",
      etapa: { rotulo: "1ª retomada" },
      lead: {
        referencia: "Paciente",
        resumo: "",
        status: "Novo",
      },
      chaveDiaria: "plano-sem-sugestao",
    }).aprovacaoBotDisponivel,
    false,
  );
});

test("contextual first follow-up names the procedure without offering agenda", () => {
  const message = context.sugerirMensagemRetomada_(
    1,
    false,
    null,
    false,
    false,
    "",
    false,
    "lifting facial",
  );

  assert.match(message, /Sobre lifting facial/);
  assert.match(message, /como funciona o procedimento ou como são definidos os valores/);
  assert.doesNotMatch(message, /Ficou alguma dúvida|como funciona a avaliação/);
  assert.doesNotMatch(message, /agenda|horário|menu|caminhos/);
});

test("consultation price and address follow-up never becomes a surgery budget message", () => {
  const candidate = context.criarCandidatoRetomada_(
    "+5511999999999",
    {
      nome: "Marina Souza",
      status: "Novo",
      resumo: "Interesse inicial em cervicoplastia",
      proximaAcao: "",
      referencia: "M26C01W-C07H01",
      plataforma: "Meta",
      campanha: "M26C01W",
      criativo: "C07H01",
      destino: "WhatsApp",
      referenciaCompleta: "M26C01W-C07H01",
    },
    [
      {
        direcao: "IN",
        dataHora: new Date("2026-08-24T14:00:00-03:00"),
        messageId: "prefill",
        texto:
          "Olá! Quero saber sobre lifting cervical. Ref. M26C01W-C07H01 JID: J1_example",
      },
      {
        direcao: "OUT",
        dataHora: new Date("2026-08-24T14:01:00-03:00"),
        messageId: "opening",
        texto: "Posso te orientar sobre cervicoplastia.",
      },
      {
        direcao: "IN",
        dataHora: new Date("2026-08-24T14:02:00-03:00"),
        messageId: "price",
        texto: "Qual o valor?",
      },
      {
        direcao: "IN",
        dataHora: new Date("2026-08-24T14:03:00-03:00"),
        messageId: "address",
        texto: "Qual o endereço?",
      },
      {
        direcao: "OUT",
        dataHora: new Date("2026-08-24T14:05:00-03:00"),
        messageId: "consultation-reply",
        texto:
          "A consulta com a Dra. Amanda custa R$ 500. A Clínica LIV fica na Rua Pais Leme, 215. Se quiser, posso verificar os próximos horários disponíveis.",
      },
    ],
    new Date("2026-08-25T08:00:00-03:00"),
    "2026-08-25",
  );

  assert.ok(candidate);
  assert.equal(candidate.contextoValorConsulta, true);
  assert.equal(candidate.contextoLocalAtendimento, true);
  assert.match(candidate.sugestao, /valor da consulta/);
  assert.match(candidate.sugestao, /endereço da Clínica LIV/);
  assert.doesNotMatch(
    candidate.sugestao,
    /orçamento|cervicoplastia|lifting|cirúrgico/i,
  );
});

test("no procedure or prior question produces no copy-ready fallback", () => {
  assert.equal(
    context.sugerirMensagemRetomada_(
      1,
      false,
      null,
      false,
      false,
      "",
      false,
      "",
    ),
    "",
  );
});

test("daily email shows the exact automatic message and drafts human actions", () => {
  const common = {
    telefone: "+5511999999999",
    horario: "10:30",
    ultimoContato: new Date("2026-07-27T12:00:00.000Z"),
    etapa: { numero: 1, rotulo: "1ª retomada" },
    lead: {
      status: "Novo",
      resumo: "Pesquisa sobre lifting facial",
      proximaAcao: "",
    },
  };
  const planned = {
    ...common,
    responsavel: "bruna",
    automatico: true,
    sugestao: "Mensagem exata da retomada automática.",
  };
  const human = {
    ...common,
    telefone: "+5511888888888",
    responsavel: "equipe",
    sugestao: "Mensagem sugerida para a equipe.",
  };
  const text = context.montarTextoEmailRetomadas_(
    [planned, human],
    [human],
    "28/07/2026",
    [],
    "https://docs.google.com/spreadsheets/d/test/edit#gid=123",
  );
  const html = context.montarHtmlEmailRetomadas_(
    [planned, human],
    [human],
    "28/07/2026",
    [],
    "https://docs.google.com/spreadsheets/d/test/edit#gid=123",
  );

  assert.match(text, /Agenda única do dia/);
  assert.match(
    text,
    /ENVIOS AUTOMÁTICOS PREVISTOS HOJE \(1\)/,
  );
  assert.match(
    text,
    /AÇÕES HUMANAS SUGERIDAS HOJE \(1\)/,
  );
  assert.match(text, /Mensagem sugerida para a equipe/);
  assert.match(text, /Mensagem exata da retomada automática/);
  assert.match(text, /Abrir a fila de decisões na Central de Atendimento/);
  assert.doesNotMatch(text, /PLANO DO DIA|AÇÃO SUGERIDA PARA/);
  assert.match(
    html,
    /Envios automáticos previstos hoje \(1\)/,
  );
  assert.match(
    html,
    /Ações humanas sugeridas hoje \(1\)/,
  );
  assert.match(html, /Mensagem sugerida para a equipe/);
  assert.match(html, /Mensagem exata da retomada automática/);
  assert.match(html, />Abrir fila de decisões</);
  assert.doesNotMatch(html, /Plano do dia|Ação sugerida para Amanda/);
  assert.equal(
    (text.match(/Mensagem sugerida para a equipe/g) || []).length,
    1,
  );
  assert.equal(
    (html.match(/Mensagem sugerida para a equipe/g) || []).length,
    1,
  );
});

test("daily email deep link opens the Central de Atendimento tab", () => {
  const spreadsheet = {
    getUrl: () =>
      "https://docs.google.com/spreadsheets/d/test/edit#gid=999",
    getSheetByName: (name) =>
      name === "Central de Atendimento"
        ? { getSheetId: () => 123 }
        : null,
  };

  assert.equal(
    context.linkCentralAtendimentoRetomadas_(spreadsheet),
    "https://docs.google.com/spreadsheets/d/test/edit#gid=123",
  );
});

test("follow-up items receive a secure cancel link with a confirmation step", () => {
  context.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (key) =>
        key === "LEADS_INGEST_SECRET"
          ? "test-secret"
          : key === "RETOMADAS_WEB_APP_URL"
            ? "https://script.google.com/macros/s/test/exec"
            : "",
    }),
  };
  context.Utilities.computeHmacSha256Signature = () => [1, 2, 3];
  context.Utilities.base64EncodeWebSafe = () => "AQID=";

  const planKey =
    "2026-08-21|+5511999990000|out-1|1";
  const link = context.linkCancelamentoRetomadas_(planKey);

  assert.match(link, /view=cancelar_retomadas/);
  assert.match(link, /cancel=AQID/);
  assert.doesNotMatch(link, /phone|5511999990000|out-1/);
  assert.doesNotMatch(link, /confirmar=1/);

  const page = context.paginaCancelamentoRetomadas_(
    "Confirmar",
    "Mensagem",
    "AQID",
  );
  assert.match(page, /Confirmar cancelamento/);
  assert.match(page, /Cancelando\.\.\./);
  assert.match(page, /google\.script\.run/);
  assert.match(page, /confirmarCancelamentoRetomada/);
  assert.doesNotMatch(page, /target="_top"|confirmar=1/);
});

test("cancel action updates only the selected plan and is idempotent", () => {
  context.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (key) =>
        key === "LEADS_INGEST_SECRET" ? "test-secret" : "",
    }),
  };
  context.Utilities.computeHmacSha256Signature = (value) =>
    String(value).endsWith("plan-a") ? [1] : [2];
  context.Utilities.base64EncodeWebSafe = (bytes) =>
    bytes[0] === 1 ? "TOKEN_A=" : "TOKEN_B=";

  const rows = [Array(17).fill(""), Array(17).fill("")];
  rows[0][0] = "plan-a";
  rows[0][2] = "+5511999990000";
  rows[0][10] = "Programada";
  rows[0][11] = new Date("2026-08-21T16:30:00-03:00");
  rows[1][0] = "plan-b";
  rows[1][2] = "+5511999990000";
  rows[1][10] = "Programada";
  const writes = [];
  const sheet = {
    getLastRow: () => rows.length + 1,
    getRange(row, column, rowCount, columnCount) {
      if (row === 2 && column === 1) {
        return { getValues: () => rows };
      }
      return {
        setValues(values) {
          writes.push({ row, column, rowCount, columnCount, values });
          if (column === 11) {
            for (let index = 0; index < columnCount; index += 1) {
              rows[row - 2][10 + index] = values[0][index];
            }
          }
        },
      };
    },
  };
  const file = {
    getSheetByName(name) {
      assert.equal(name, "_WHATSAPP_RETOMADAS");
      return sheet;
    },
  };
  const now = new Date("2026-08-21T12:00:00-03:00");

  const cancelled = context.cancelarPlanoRetomadaPorToken_(
    file,
    "TOKEN_A",
    now,
  );

  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.alreadyCancelled, false);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].row, 2);
  assert.equal(writes[0].column, 11);
  assert.equal(writes[0].columnCount, 5);
  assert.equal(
    writes[0].values[0][0],
    "Cancelada — solicitação da equipe",
  );
  assert.equal(
    writes[0].values[0][4],
    "cancelled_by_team_request",
  );
  assert.equal(rows[1][10], "Programada");

  const repeated = context.cancelarPlanoRetomadaPorToken_(
    file,
    "TOKEN_A",
    now,
  );
  assert.equal(repeated.ok, true);
  assert.equal(repeated.alreadyCancelled, true);
  assert.equal(writes.length, 1);
});

test("recognizes a manual first follow-up and schedules only the second stage", () => {
  const leadData = {
    nome: "Marina Souza",
    status: "Novo",
    resumo: "Pesquisa sobre lifting facial",
    proximaAcao: "",
    referencia: "M26F01W-C06H01",
    plataforma: "Meta",
    campanha: "M26F01W",
    criativo: "C06H01",
    destino: "WhatsApp",
    referenciaCompleta: "M26F01W-C06H01",
  };
  const conversationData = [
    {
      direcao: "IN",
      dataHora: new Date("2026-08-10T10:13:00-03:00"),
      messageId: "in-1",
      texto: "Quero saber sobre lifting facial.",
    },
    {
      direcao: "OUT",
      dataHora: new Date("2026-08-15T16:25:00-03:00"),
      messageId: "human-out-1",
      texto:
        "Olá! Passando para saber se você conseguiu ver nossa mensagem sobre a avaliação. https://draamandaschroeder.com.br/lifting-facial/",
    },
  ];

  assert.equal(
    context.proximaEtapaRetomada_(conversationData),
    2,
  );
  assert.equal(
    context.criarCandidatoRetomada_(
      "+5511999999999",
      leadData,
      conversationData,
      new Date("2026-08-17T08:00:00-03:00"),
      "2026-08-17",
    ),
    null,
  );

  const secondStage = context.criarCandidatoRetomada_(
    "+5511999999999",
    leadData,
    conversationData,
    new Date("2026-08-18T08:00:00-03:00"),
    "2026-08-18",
  );

  assert.equal(secondStage.etapa.numero, 2);
  assert.match(secondStage.sugestao, /^Oi, Marina!/);
  assert.equal(
    context.responsavelRetomada_(secondStage),
    "equipe",
  );
});

test("recognizes delayed human continuity wording as a first follow-up", () => {
  const lastInbound = new Date("2026-08-24T14:00:00-03:00");
  const delayedAt = new Date("2026-08-25T14:15:00-03:00");
  const phrases = [
    "Gostaria de dar continuidade ao atendimento.",
    "Você gostaria de mais informações sobre a consulta?",
  ];

  for (const text of phrases) {
    const conversationData = [
      {
        direcao: "IN",
        dataHora: lastInbound,
        messageId: "in-1",
        texto: "Obrigada.",
      },
      {
        direcao: "OUT",
        dataHora: delayedAt,
        messageId: "human-follow-up",
        texto: text,
      },
    ];
    assert.equal(
      context.proximaEtapaRetomada_(conversationData),
      2,
      text,
    );
  }
});

test("keeps a genuine initial reply eligible for the first follow-up", () => {
  const conversationData = [
    {
      direcao: "IN",
      dataHora: new Date("2026-08-16T18:00:00-03:00"),
      messageId: "in-1",
      texto: "Quero saber como funciona a avaliação.",
    },
    {
      direcao: "OUT",
      dataHora: new Date("2026-08-16T18:05:00-03:00"),
      messageId: "out-1",
      texto: "Claro, posso explicar como funciona a consulta.",
    },
  ];

  assert.equal(
    context.proximaEtapaRetomada_(conversationData),
    1,
  );
});

test("the same conversation stage is never planned again on another day", () => {
  const rows = [
    ["+55 11 99999-0000", "out-1", 1],
    ["+5511999990000", "scheduled-followup-1", 2],
    ["", "invalid", 1],
  ];
  const sheet = {
    getLastRow: () => rows.length + 1,
    getRange(row, column, rowCount, columnCount) {
      assert.deepEqual(
        { row, column, rowCount, columnCount },
        { row: 2, column: 3, rowCount: rows.length, columnCount: 3 },
      );
      return { getValues: () => rows };
    },
  };

  const identities =
    context.obterIdentidadesRetomadasRegistradas_(sheet);

  assert.equal(
    identities.has(
      context.chaveIdentidadeRetomada_(
        "+5511999990000",
        "out-1",
        1,
      ),
    ),
    true,
  );
  assert.equal(
    identities.has(
      context.chaveIdentidadeRetomada_(
        "+5511999990000",
        "out-1",
        2,
      ),
    ),
    false,
  );
  assert.equal(identities.size, 2);
});

test("manual commercial follow-up receives an opaque approval button for Bruna", () => {
  context.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (key) =>
        key === "LEADS_INGEST_SECRET"
          ? "test-secret"
          : key === "RETOMADAS_WEB_APP_URL"
            ? "https://script.google.com/macros/s/test/exec"
            : "",
    }),
  };
  context.ScriptApp = undefined;
  context.Utilities.computeHmacSha256Signature = () => [4, 5, 6];
  context.Utilities.base64EncodeWebSafe = () => "BAUG=";

  const candidate = {
    telefone: "+5511999990000",
    horario: "16:30",
    ultimoContato: new Date("2026-08-13T12:00:00-03:00"),
    etapa: { numero: 2, rotulo: "2ª retomada" },
    chaveDiaria:
      "2026-08-14|+5511999990000|out-1|2",
    modo: "Manual",
    automatico: false,
    responsavel: "equipe",
    sugestao: "Mensagem revisável pela equipe.",
    lead: {
      referencia: "Paciente",
      status: "Qualificado",
      resumo: "Retomada sobre valor",
      proximaAcao: "",
    },
  };
  const text = context.montarTextoEmailRetomadas_(
    [candidate],
    [candidate],
    "14/08/2026",
  );
  const html = context.montarHtmlEmailRetomadas_(
    [candidate],
    [candidate],
    "14/08/2026",
  );

  assert.match(text, /Passar para a Bruna:/);
  assert.match(html, />Passar para a Bruna</);
  assert.match(text, /Cancelar esta retomada:/);
  assert.match(html, />Cancelar esta retomada</);
  assert.doesNotMatch(text + html, /Não retomar mais/);
  assert.match(html, /approval=BAUG/);
  const approvalHref = html.match(
    /href="([^"]*view=aprovar_retomada_bot[^"]*)"/,
  )[1];
  assert.doesNotMatch(approvalHref, /5511999990000/);
  assert.doesNotMatch(approvalHref, /2026-08-14%7C/);

  const confirmationPage = context.paginaAprovacaoRetomadaBot_(
    "Confirmar",
    "Revise antes.",
    candidate.sugestao,
    "BAUG",
  );
  assert.match(confirmationPage, /<form method="get"/);
  assert.match(confirmationPage, /target="_top"/);
  assert.match(confirmationPage, /name="confirmar" value="1"/);
  assert.match(confirmationPage, /Mensagem revisável pela equipe/);
});

test("every eligible human follow-up can be passed to Bruna", () => {
  const base = {
    telefone: "+5511999990000",
    horario: "16:30",
    etapa: { numero: 2, rotulo: "2ª retomada" },
    chaveDiaria: "plan-human",
    automatico: false,
    responsavel: "equipe",
    sugestao: "Mensagem contextual revisável.",
    lead: {
      referencia: "Paciente",
      status: "Qualificado",
      resumo: "Retomada sobre recuperação",
      neverBotReply: false,
    },
  };

  for (const mode of ["Manual", "Ação humana"]) {
    assert.equal(
      context.converterRetomadaParaCuidadoEmail_({
        ...base,
        modo: mode,
      }).aprovacaoBotDisponivel,
      true,
    );
  }

  assert.equal(
    context.converterRetomadaParaCuidadoEmail_({
      ...base,
      modo: "Suspensa na planilha",
    }).aprovacaoBotDisponivel,
    false,
  );
  assert.equal(
    context.converterRetomadaParaCuidadoEmail_({
      ...base,
      modo: "Manual",
      lead: { ...base.lead, neverBotReply: true },
    }).aprovacaoBotDisponivel,
    false,
  );
});

test("approval moves only the selected manual plan to the bot queue and is idempotent", () => {
  context.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (key) =>
        key === "LEADS_INGEST_SECRET"
          ? "test-secret"
          : key === "RETOMADAS_AUTOMATICAS_ATIVAS"
            ? "true"
            : "",
    }),
  };
  context.Utilities.computeHmacSha256Signature = () => [7, 8, 9];
  context.Utilities.base64EncodeWebSafe = () => "BwgJ=";

  const row = Array(17).fill("");
  row[0] = "2026-08-14|opaque-plan";
  row[2] = "+5511999990000";
  row[3] = "out-1";
  row[4] = 2;
  row[5] = "16:30";
  row[8] = "Mensagem aprovada pela equipe.";
  row[9] = "Manual";
  row[10] = "Ação manual";
  const writes = [];
  const sheet = {
    getLastRow: () => 2,
    getRange(rowNumber, column, rowCount, columnCount) {
      if (rowNumber === 2 && column === 1) {
        return { getValues: () => [row] };
      }
      return {
        setValues(values) {
          writes.push({
            rowNumber,
            column,
            rowCount,
            columnCount,
            values,
          });
        },
      };
    },
  };
  const file = { getSheetByName: () => sheet };
  const now = new Date("2026-08-14T08:15:00-03:00");
  const approved = context.aprovarPlanoRetomadaParaBot_(
    file,
    "BwgJ",
    now,
  );

  assert.equal(approved.ok, true);
  assert.equal(approved.alreadyApproved, false);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].column, 9);
  assert.equal(writes[0].columnCount, 9);
  assert.equal(
    writes[0].values[0][0],
    "Mensagem aprovada pela equipe.",
  );
  assert.equal(writes[0].values[0][1], "Automático aprovado");
  assert.equal(writes[0].values[0][2], "Programada");
  assert.equal(writes[0].values[0][8], "E-mail diário");
  assert.equal(
    context.formatarDataRetomadas_(
      writes[0].values[0][3],
      "HH:mm",
    ),
    "16:30",
  );

  row[9] = "Automático aprovado";
  row[10] = "Programada";
  row[11] = writes[0].values[0][3];
  const repeated = context.aprovarPlanoRetomadaParaBot_(
    file,
    "BwgJ",
    now,
  );
  assert.equal(repeated.ok, true);
  assert.equal(repeated.alreadyApproved, true);
  assert.equal(writes.length, 1);
});

test("Central approval persists the exact edited message and future schedule", () => {
  context.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (key) =>
        key === "LEADS_INGEST_SECRET"
          ? "test-secret"
          : key === "RETOMADAS_AUTOMATICAS_ATIVAS"
            ? "true"
            : "",
    }),
  };
  context.Utilities.computeHmacSha256Signature = () => [7, 8, 9];
  context.Utilities.base64EncodeWebSafe = () => "BwgJ=";

  const row = Array(17).fill("");
  row[0] = "2026-08-14|central-plan";
  row[2] = "+5511999990000";
  row[3] = "out-1";
  row[5] = "16:30";
  row[8] = "Sugestão original.";
  row[9] = "Manual";
  row[10] = "Ação manual";
  const writes = [];
  const sheet = {
    getLastRow: () => 2,
    getRange(rowNumber, column, rowCount, columnCount) {
      if (rowNumber === 2 && column === 1) {
        return { getValues: () => [row] };
      }
      return {
        setValues(values) {
          writes.push({ column, columnCount, values });
        },
      };
    },
  };
  const scheduledAt = new Date("2026-08-16T10:15:00-03:00");
  const result = context.aprovarPlanoRetomadaParaBot_(
    { getSheetByName: () => sheet },
    "BwgJ",
    new Date("2026-08-14T10:00:00-03:00"),
    {
      suggestion: "Mensagem final revisada pela equipe.",
      scheduledAt,
      origin: "Central de Atendimento",
    },
  );

  assert.equal(result.ok, true);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].values[0][0], "Mensagem final revisada pela equipe.");
  assert.equal(writes[0].values[0][3].toISOString(), scheduledAt.toISOString());
  assert.equal(writes[0].values[0][8], "Central de Atendimento");
});

test("a correctable semantic failure requires a new explicit approval", () => {
  context.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (key) =>
        key === "LEADS_INGEST_SECRET"
          ? "test-secret"
          : key === "RETOMADAS_AUTOMATICAS_ATIVAS"
            ? "true"
            : "",
    }),
  };
  context.Utilities.computeHmacSha256Signature = () => [7, 8, 9];
  context.Utilities.base64EncodeWebSafe = () => "BwgJ=";

  const row = Array(17).fill("");
  row[0] = "2026-08-26|failed-plan";
  row[2] = "+5511999990000";
  row[3] = "out-1";
  row[8] = "Mensagem anterior incompatível.";
  row[9] = "Automático aprovado";
  row[10] = "Falha — revisar";
  row[14] =
    "semantic_context_review_required:procedure_mismatch";
  const writes = [];
  const sheet = {
    getLastRow: () => 2,
    getRange(rowNumber, column) {
      if (rowNumber === 2 && column === 1) {
        return { getValues: () => [row] };
      }
      return {
        setValues(values) {
          writes.push(values);
        },
      };
    },
  };
  const scheduledAt = new Date("2026-08-27T10:30:00-03:00");
  const result = context.aprovarPlanoRetomadaParaBot_(
    { getSheetByName: () => sheet },
    "BwgJ",
    new Date("2026-08-26T21:00:00-03:00"),
    {
      suggestion:
        "Olá! Queria saber se ficou alguma dúvida sobre o valor da consulta.",
      scheduledAt,
      origin: "Central de Atendimento",
    },
  );

  assert.equal(result.ok, true);
  assert.equal(writes.length, 1);
  assert.equal(writes[0][0][1], "Automático aprovado");
  assert.equal(writes[0][0][2], "Programada");
  assert.equal(writes[0][0][8], "Central de Atendimento");
  assert.equal(
    context.falhaRetomadaTerminal_(
      "semantic_context_review_required:patient_closed",
    ),
    true,
  );
  assert.equal(
    context.falhaRetomadaReaprovavel_(
      "semantic_context_review_required:patient_closed",
    ),
    false,
  );
});

test("Central approval rejects unsafe copy and invalid send times", () => {
  context.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (key) =>
        key === "LEADS_INGEST_SECRET"
          ? "test-secret"
          : key === "RETOMADAS_AUTOMATICAS_ATIVAS"
            ? "true"
            : "",
    }),
  };
  context.Utilities.computeHmacSha256Signature = () => [7, 8, 9];
  context.Utilities.base64EncodeWebSafe = () => "BwgJ=";
  const row = Array(17).fill("");
  row[0] = "2026-08-14|central-plan";
  row[2] = "+5511999990000";
  row[3] = "out-1";
  row[8] = "Sugestão original.";
  row[9] = "Manual";
  row[10] = "Ação manual";
  const sheet = {
    getLastRow: () => 2,
    getRange: () => ({
      getValues: () => [row],
      setValues: () => assert.fail("invalid approval must not write"),
    }),
  };
  const file = { getSheetByName: () => sheet };
  const now = new Date("2026-08-14T10:00:00-03:00");

  assert.equal(
    context.aprovarPlanoRetomadaParaBot_(file, "BwgJ", now, {
      suggestion: "SEM SUGESTÃO PRONTA — revisar",
      scheduledAt: new Date("2026-08-14T11:00:00-03:00"),
      origin: "Central de Atendimento",
    }).reason,
    "unsafe_message",
  );
  assert.equal(
    context.aprovarPlanoRetomadaParaBot_(file, "BwgJ", now, {
      suggestion: "Mensagem revisada.",
      scheduledAt: new Date("2026-08-15T08:30:00-03:00"),
      origin: "Central de Atendimento",
    }).reason,
    "outside_send_window",
  );
});

test("cancel link always uses the canonical deployment when runtime URLs diverge", () => {
  context.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (key) =>
        key === "LEADS_INGEST_SECRET"
          ? "test-secret"
          : key === "RETOMADAS_WEB_APP_URL"
            ? "https://script.google.com/macros/s/old-deployment/exec"
            : "",
    }),
  };
  context.ScriptApp = {
    getService: () => ({
      getUrl: () =>
        "https://script.google.com/macros/s/current-deployment/exec",
    }),
  };
  context.Utilities.computeHmacSha256Signature = () => [1, 2, 3];
  context.Utilities.base64EncodeWebSafe = () => "AQID=";

  const link = context.linkCancelamentoRetomadas_(
    "+55 11 99999-0000",
    false,
  );

  assert.equal(link.split("?")[0], productionTarget.webAppUrl);
  assert.doesNotMatch(link, /current-deployment/);
  assert.doesNotMatch(link, /old-deployment/);
});

test("cancel link rejects editor, development and malformed Apps Script URLs", () => {
  for (const invalidUrl of [
    "https://script.google.com/home/projects/test/edit",
    "https://script.google.com/macros/s/test/dev",
    "https://drive.google.com/file/d/test/view",
    "javascript:alert(1)",
  ]) {
    assert.equal(
      context.normalizarUrlAplicativoRetomadas_(invalidUrl),
      "",
    );
  }

  assert.equal(
    context.normalizarUrlAplicativoRetomadas_(
      "https://script.google.com/macros/s/current/exec?cache=old#link",
    ),
    "https://script.google.com/macros/s/current/exec",
  );
});

test("cancel action stops only pending plans for the selected phone", () => {
  const rows = [
    Array(15).fill(""),
    Array(15).fill(""),
    Array(15).fill(""),
    Array(15).fill(""),
    Array(15).fill(""),
    Array(15).fill(""),
  ];
  rows[0][2] = "+5511999990000";
  rows[0][10] = "Programada";
  rows[0][11] = new Date("2026-08-09T13:30:00-03:00");
  rows[1][2] = "+5511999990000";
  rows[1][10] = "Ação manual";
  rows[2][2] = "+5511999990000";
  rows[2][10] = "Suspensa na planilha";
  rows[3][2] = "+5511999990000";
  rows[3][10] = "Falha — revisar";
  rows[4][2] = "+5511888880000";
  rows[4][10] = "Programada";
  rows[5][2] = "+5511999990000";
  rows[5][10] = "Enviada";
  const writes = [];
  const sheet = {
    getLastRow: () => rows.length + 1,
    getRange(row, column, rowCount, columnCount) {
      if (row === 2 && column === 1) {
        return { getValues: () => rows };
      }
      return {
        setValues(values) {
          writes.push({ row, column, rowCount, columnCount, values });
        },
      };
    },
  };
  const now = new Date("2026-08-09T13:00:00-03:00");
  const cancelled = context.cancelarPlanosPendentesRetomadas_(
    { getSheetByName: () => sheet },
    "+55 11 99999-0000",
    now,
  );

  assert.equal(cancelled, 4);
  assert.deepEqual(writes.map((write) => write.row), [2, 3, 4, 5]);
  for (const write of writes) {
    assert.equal(write.values[0][0], "Cancelada — nunca retomar");
    assert.equal(write.values[0][4], "never_follow_up");
  }
});

function lead(overrides = {}) {
  return {
    plataforma: "Meta",
    referencia: "M26F02S-C06H01",
    referenciaCompleta: "M26F02S-C06H01",
    ...overrides,
  };
}

function conversation(texts) {
  return texts.map((text, index) => ({
    direcao: index % 2 === 0 ? "IN" : "OUT",
    texto: text,
  }));
}

test("reads acquisition context from the current 25-column lead layout", () => {
  const headers = Array(25).fill("");
  headers[2] = "Telefone (E.164)";
  const row = Array(25).fill("");
  row[1] = "M26F02S-C06H01";
  row[2] = "+5511999999999";
  row[4] = "Novo";
  row[18] = "WHATSAPP";
  row[19] = "Meta";
  row[20] = "M26F02S";
  row[21] = "C06H01";
  row[23] = "WhatsApp";
  row[24] = "M26F02S-C06H01";
  const sheet = {
    getLastRow: () => 2,
    getRange: (startRow, startColumn, rowCount, columnCount) => {
      assert.equal(startColumn, 1);
      assert.equal(rowCount, 1);
      assert.equal(columnCount, 25);
      return {
        getDisplayValues: () => [
          startRow === 1 ? headers : row,
        ],
      };
    },
  };

  const result = context.carregarLeadsRetomadas_(sheet);
  const loaded = result["+5511999999999"];

  assert.equal(loaded.origemEvento, "WHATSAPP");
  assert.equal(loaded.plataforma, "Meta");
  assert.equal(loaded.campanha, "M26F02S");
  assert.equal(loaded.criativo, "C06H01");
  assert.equal(loaded.destino, "WhatsApp");
  assert.equal(loaded.referenciaCompleta, "M26F02S-C06H01");
  assert.equal(loaded.nome, "");
});

test("reads the patient name from an additive LEADS column", () => {
  const headers = Array(30).fill("");
  headers[2] = "Telefone (E.164)";
  headers[29] = "Nome";
  const row = Array(30).fill("");
  row[2] = "+5511999999999";
  row[29] = "Marina Souza";
  const sheet = {
    getLastRow: () => 2,
    getLastColumn: () => 30,
    getRange: (startRow) => ({
      getDisplayValues: () => [
        startRow === 1 ? headers : row,
      ],
    }),
  };

  const loaded = context.carregarLeadsRetomadas_(sheet)[
    "+5511999999999"
  ];

  assert.equal(loaded.nome, "Marina Souza");
  assert.equal(loaded.referencia, "");
});

test("reads permanent blocks and the automatic follow-up suspension", () => {
  const headers = Array(29).fill("");
  headers[2] = "Telefone (E.164)";
  headers[25] = "Nunca retomar";
  headers[26] = "Nunca responder com robô";
  headers[27] = "Motivo / observação do bloqueio";
  headers[28] = "Suspender retomada automática";
  const row = Array(29).fill("");
  row[2] = "+5511999999999";
  row[25] = true;
  row[26] = "Sim";
  row[28] = true;
  const sheet = {
    getLastRow: () => 2,
    getLastColumn: () => 29,
    getRange: (startRow) => ({
      getDisplayValues: () => [
        startRow === 1 ? headers : row,
      ],
    }),
  };

  const loaded = context.carregarLeadsRetomadas_(sheet)[
    "+5511999999999"
  ];

  assert.equal(loaded.neverFollowUp, true);
  assert.equal(loaded.neverBotReply, true);
  assert.equal(loaded.suspendAutomaticFollowUp, true);
});

test("automatic follow-up revalidation cancels suspension and new activity", () => {
  const now = new Date("2026-08-03T10:35:00-03:00");
  const leadData = {
    status: "Novo",
    resumo: "Pesquisa sobre lifting facial",
    proximaAcao: "",
    neverFollowUp: false,
    neverBotReply: false,
    suspendAutomaticFollowUp: false,
  };
  const conversationData = [
    {
      direcao: "IN",
      dataHora: new Date("2026-08-02T18:00:00-03:00"),
      messageId: "in-1",
      texto: "Quero entender melhor o lifting facial.",
    },
    {
      direcao: "OUT",
      dataHora: new Date("2026-08-02T18:01:00-03:00"),
      messageId: "out-1",
      texto: "Claro. Se quiser, posso explicar o próximo passo.",
    },
  ];
  const plan = {
    etapa: 1,
    atrasoMinutos: 5,
    messageIdBase: "out-1",
    sugestao: "Olá! Fiquei à disposição para continuar.",
  };

  const automaticInsideWindow =
    context.validarRetomadaAutomatica_(
      plan,
      leadData,
      conversationData,
      now,
    );
  assert.equal(automaticInsideWindow.ok, true);
  assert.equal(automaticInsideWindow.deliveryMode, "text");
  assert.equal(
    context.validarRetomadaAutomatica_(
      plan,
      leadData,
      conversationData,
      new Date("2026-08-04T10:35:00-03:00"),
    ).reason,
    "whatsapp_window_closed",
  );
  assert.equal(
    context.validarRetomadaAutomatica_(
      plan,
      { ...leadData, suspendAutomaticFollowUp: true },
      conversationData,
      now,
    ).reason,
    "suspended_in_leads",
  );
  assert.equal(
    context.validarRetomadaAutomatica_(
      plan,
      leadData,
      conversationData.concat({
        direcao: "IN",
        dataHora: new Date("2026-08-03T10:31:00-03:00"),
        messageId: "in-2",
        texto: "Obrigada, já resolvi.",
      }),
      now,
    ).reason,
    "conversation_changed",
  );

  assert.equal(
    context.validarRetomadaAutomatica_(
      plan,
      leadData,
      [
        conversationData[0],
        {
          ...conversationData[1],
          texto: "Claro, a consulta acontece por vídeo.",
        },
      ],
      now,
    ).reason,
    "no_pending_invitation",
  );

  assert.equal(
    context.validarRetomadaAutomatica_(
      plan,
      leadData,
      conversationData,
      new Date("2026-08-14T10:35:00-03:00"),
    ).reason,
    "stale_context",
  );
});

test("automatic template validation requires exact context and the 24h to 48h interval", () => {
  const conversation = exactAutomaticTemplateConversation(
    "2026-09-01T09:02:00-03:00",
  );
  const plan = {
    etapa: 1,
    atrasoMinutos: 1,
    messageIdBase: "out-simple-1",
    sugestao:
      "Olá! Queria retomar nossa conversa sobre cervicoplastia (lifting cervical). Ficou alguma dúvida que eu possa esclarecer para você? Se preferir, também posso explicar como funciona a avaliação com a Dra. Amanda, para você entender esse próximo passo com calma.",
    aprovadoPelaEquipe: false,
    templateAutomaticoAutorizado: true,
  };

  const valid = context.validarRetomadaAutomatica_(
    plan,
    automaticTemplateLead(),
    conversation,
    new Date("2026-09-02T10:30:00-03:00"),
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.deliveryMode, "template");
  assert.equal(valid.automaticTemplate, true);

  assert.equal(
    context.validarRetomadaAutomatica_(
      plan,
      automaticTemplateLead(),
      conversation,
      new Date("2026-09-02T09:01:59-03:00"),
    ).reason,
    "automatic_template_timing_invalid",
  );
  assert.equal(
    context.validarRetomadaAutomatica_(
      plan,
      automaticTemplateLead(),
      conversation,
      new Date("2026-09-03T09:02:01-03:00"),
    ).reason,
    "automatic_template_timing_invalid",
  );
  assert.equal(
    context.validarRetomadaAutomatica_(
      {
        ...plan,
        sugestao: plan.sugestao + " Posso te ligar?",
      },
      automaticTemplateLead(),
      conversation,
      new Date("2026-09-02T10:30:00-03:00"),
    ).reason,
    "automatic_template_not_eligible",
  );
  assert.equal(
    context.validarRetomadaAutomatica_(
      {
        ...plan,
        ultimoAtendimentoHumano: new Date(
          "2026-09-01T09:01:00-03:00",
        ),
      },
      automaticTemplateLead(),
      conversation,
      new Date("2026-09-02T10:30:00-03:00"),
    ).reason,
    "human_takeover_active",
  );
});

test("automatic template configuration remains off without all three properties", () => {
  const makeStore = (values) => ({
    getProperty: (name) => values[name] || "",
  });
  const configNames = vm.runInContext("RETOMADAS_CONFIG", context);
  const active = context.obterConfiguracaoRetomadasAutomaticasPorModelo_(
    makeStore({
      [configNames.propriedadeAtiva]: "true",
      [configNames.propriedadeModeloAutomaticoAtivo]: "true",
      [configNames.propriedadeModeloAutomaticoAtivadoEm]:
        "2026-09-01T11:00:00.000Z",
    }),
  );
  assert.equal(active.active, true);
  assert.equal(active.activatedAt.toISOString(), "2026-09-01T11:00:00.000Z");

  const missingTimestamp =
    context.obterConfiguracaoRetomadasAutomaticasPorModelo_(
      makeStore({
        [configNames.propriedadeAtiva]: "true",
        [configNames.propriedadeModeloAutomaticoAtivo]: "true",
      }),
    );
  assert.equal(missingTimestamp.active, false);
  assert.equal(
    context.saudePermiteRetomadasAutomaticasPorModelo_({
      ok: true,
      scheduledFollowupsEnabled: true,
      automaticTemplateEnabled: true,
      templateConfigured: true,
      patientSideEffectsAllowed: true,
    }),
    true,
  );
  assert.equal(
    context.saudePermiteRetomadasAutomaticasPorModelo_({
      ok: true,
      scheduledFollowupsEnabled: true,
      automaticTemplateEnabled: false,
      templateConfigured: true,
      patientSideEffectsAllowed: true,
    }),
    false,
  );

  const activationSource = source.slice(
    source.indexOf("function ativarRetomadasAutomaticasPorModelo()"),
    source.indexOf("function desativarRetomadasAutomaticasPorModelo()"),
  );
  const healthIndex = activationSource.indexOf(
    "consultarSaudeEndpointRetomadasAutomaticas_",
  );
  const dailyTriggerIndex = activationSource.indexOf(
    "instalarEmailDiarioRetomadas()",
  );
  const processorTriggerIndex = activationSource.indexOf(
    "instalarGatilhoRetomadasAutomaticas_()",
  );
  const enableIndex = activationSource.indexOf(
    "propriedades.setProperties",
  );
  assert.equal(healthIndex >= 0, true);
  assert.equal(dailyTriggerIndex > healthIndex, true);
  assert.equal(processorTriggerIndex > healthIndex, true);
  assert.equal(enableIndex > dailyTriggerIndex, true);
  assert.equal(enableIndex > processorTriggerIndex, true);
});

test("emergency menu switch requires confirmation and preserves the base route", () => {
  const makeContext = (answer) => {
    const values = new Map([
      ["RETOMADAS_AUTOMATICAS_ATIVAS", "true"],
      ["RETOMADAS_AUTOMATICAS_MODELO_ATIVAS", "true"],
      [
        "RETOMADAS_AUTOMATICAS_MODELO_ATIVADAS_EM",
        "2026-09-12T12:00:00.000Z",
      ],
    ]);
    const alerts = [];
    const localContext = vm.createContext({ Date });
    vm.runInContext(source, localContext, {
      filename: "Retomadas.gs",
    });
    const ui = {
      Button: { YES: "YES" },
      ButtonSet: { YES_NO: "YES_NO", OK: "OK" },
      alert(...args) {
        alerts.push(args);
        return args[2] === "YES_NO" ? answer : "OK";
      },
    };
    localContext.SpreadsheetApp = { getUi: () => ui };
    localContext.PropertiesService = {
      getScriptProperties: () => ({
        getProperty: (name) => values.get(name) || "",
        setProperty: (name, value) => values.set(name, value),
        deleteProperty: (name) => values.delete(name),
      }),
    };
    return { localContext, values, alerts };
  };

  const cancelled = makeContext("NO");
  const cancelledResult =
    cancelled.localContext.desativarRetomadasAutomaticasPorModeloPelaCentral();
  assert.equal(cancelledResult.changed, false);
  assert.equal(
    cancelled.values.get("RETOMADAS_AUTOMATICAS_MODELO_ATIVAS"),
    "true",
  );
  assert.equal(cancelled.alerts.length, 1);

  const confirmed = makeContext("YES");
  const result =
    confirmed.localContext.desativarRetomadasAutomaticasPorModeloPelaCentral();
  assert.equal(result.ok, true);
  assert.equal(result.active, false);
  assert.equal(result.baseActive, true);
  assert.equal(
    confirmed.values.get("RETOMADAS_AUTOMATICAS_MODELO_ATIVAS"),
    "false",
  );
  assert.equal(
    confirmed.values.has(
      "RETOMADAS_AUTOMATICAS_MODELO_ATIVADAS_EM",
    ),
    false,
  );
  assert.equal(
    confirmed.values.get("RETOMADAS_AUTOMATICAS_ATIVAS"),
    "true",
  );
  assert.equal(confirmed.alerts.length, 2);
});

test("waiting-patient conversion registers one idempotent manual plan", () => {
  const phone = "+5511999999999";
  const leadHeaders = Array(25).fill("");
  leadHeaders[2] = "Telefone (E.164)";
  const leadRow = Array(25).fill("");
  leadRow[2] = phone;
  leadRow[4] = "Novo";
  leadRow[16] = "Paciente avaliando otoplastia";
  const leadsSheet = {
    getLastRow: () => 2,
    getLastColumn: () => 25,
    getRange(startRow) {
      return {
        getDisplayValues: () => [
          startRow === 1 ? leadHeaders : leadRow,
        ],
      };
    },
  };
  const messageRow = [
    phone,
    "IN",
    new Date("2026-08-23T10:00:00-03:00"),
    "patient-pause",
    "event-pause",
    "Vou pensar com calma sobre a otoplastia.",
    2,
  ];
  const messagesSheet = {
    getLastRow: () => 2,
    getRange: () => ({ getValues: () => [messageRow] }),
  };
  let planRows = [];
  const controlSheet = {
    getLastRow: () => planRows.length + 1,
    getRange(row, _column, rowCount) {
      if (row === 2 && rowCount === planRows.length) {
        return { getValues: () => planRows };
      }
      return {
        setValues(values) {
          if (row >= 2) planRows.push(...values);
        },
      };
    },
  };
  const spreadsheet = {
    getSheetByName(name) {
      if (name === "Google Ads - Conversões") return leadsSheet;
      if (name === "_WHATSAPP_MENSAGENS") return messagesSheet;
      if (name === "_WHATSAPP_RETOMADAS") return controlSheet;
      return null;
    },
  };
  const input = {
    phone,
    messageId: "patient-pause",
    suggestion:
      "Oi! Se quiser retomar nossa conversa sobre otoplastia, fico à disposição.",
    scheduledAt: new Date("2026-08-23T11:00:00-03:00"),
  };
  const now = new Date("2026-08-23T10:05:00-03:00");

  const first = context.registrarPlanoManualRetomadaCentral_(
    spreadsheet,
    input,
    now,
  );
  const second = context.registrarPlanoManualRetomadaCentral_(
    spreadsheet,
    input,
    now,
  );

  assert.equal(first.ok, true);
  assert.equal(first.alreadyRegistered, false);
  assert.equal(second.ok, true);
  assert.equal(second.alreadyRegistered, true);
  assert.equal(first.planKey, second.planKey);
  assert.equal(planRows.length, 1);
  assert.equal(planRows[0][3], "patient-pause");
  assert.equal(planRows[0][8], input.suggestion);
  assert.equal(planRows[0][9], "Manual");
  assert.equal(planRows[0][10], "Ação manual");
});

test("human approval permits the exact second or price follow-up but never bypasses safety", () => {
  const now = new Date("2026-08-14T10:35:00-03:00");
  const leadData = {
    status: "Qualificado",
    resumo: "Paciente perguntou o valor do procedimento",
    proximaAcao: "",
    neverFollowUp: false,
    neverBotReply: false,
    suspendAutomaticFollowUp: false,
  };
  const conversationData = [
    {
      direcao: "IN",
      dataHora: new Date("2026-08-13T18:00:00-03:00"),
      messageId: "in-1",
      texto: "Queria entender o valor.",
    },
  ];
  const plan = {
    etapa: 2,
    atrasoMinutos: 5,
    messageIdBase: "in-1",
    sugestao: "Mensagem exata revisada pela equipe.",
    aprovadoPelaEquipe: true,
  };

  const approvedInsideWindow =
    context.validarRetomadaAutomatica_(
      plan,
      leadData,
      conversationData,
      now,
    );
  assert.equal(approvedInsideWindow.ok, true);
  assert.equal(approvedInsideWindow.deliveryMode, "text");
  const approvedOldConversation =
    context.validarRetomadaAutomatica_(
      plan,
      leadData,
      conversationData,
      new Date("2026-08-16T10:35:00-03:00"),
    );
  assert.equal(approvedOldConversation.ok, true);
  assert.equal(approvedOldConversation.deliveryMode, "template");
  assert.equal(
    context.validarRetomadaAutomatica_(
      { ...plan, aprovadoPelaEquipe: false },
      leadData,
      conversationData,
      now,
    ).reason,
    "only_first_followup",
  );
  assert.equal(
    context.validarRetomadaAutomatica_(
      plan,
      { ...leadData, neverFollowUp: true },
      conversationData,
      now,
    ).reason,
    "suspended_in_leads",
  );
  assert.equal(
    context.validarRetomadaAutomatica_(
      plan,
      { ...leadData, resumo: "A aparência arruinou minha vida" },
      conversationData,
      now,
    ).reason,
    "sensitive_context",
  );
  assert.equal(
    context.validarRetomadaAutomatica_(
      plan,
      leadData,
      conversationData.concat({
        direcao: "IN",
        dataHora: new Date("2026-08-14T10:34:00-03:00"),
        messageId: "in-2",
        texto: "Não precisa mais, obrigada.",
      }),
      now,
    ).reason,
    "conversation_changed",
  );
});

test("manual approval can schedule a waiting patient but cannot cite the wrong procedure", () => {
  const now = new Date("2026-08-23T12:00:00-03:00");
  const leadData = {
    status: "Novo",
    resumo: "Campanha antiga de lifting facial",
    referencia: "G26F01-lifting-facial",
    neverFollowUp: false,
    neverBotReply: false,
    suspendAutomaticFollowUp: false,
  };
  const conversationData = [{
    direcao: "IN",
    dataHora: new Date("2026-08-23T11:00:00-03:00"),
    messageId: "patient-pause",
    texto: "Vou pensar com calma sobre a otoplastia.",
  }];
  const basePlan = {
    etapa: 2,
    atrasoMinutos: 0,
    messageIdBase: "patient-pause",
    aprovadoPelaEquipe: true,
  };

  assert.equal(
    context.validarRetomadaAutomatica_(
      {
        ...basePlan,
        sugestao:
          "Oi! Se quiser retomar nossa conversa sobre otoplastia, fico à disposição.",
      },
      leadData,
      conversationData,
      now,
    ).ok,
    true,
  );
  assert.equal(
    context.validarRetomadaAutomatica_(
      {
        ...basePlan,
        sugestao:
          "Oi! Se quiser retomar nossa conversa sobre lifting facial, fico à disposição.",
      },
      leadData,
      conversationData,
      now,
    ).reason,
    "procedure_mismatch",
  );
  assert.equal(
    context.validarRetomadaAutomatica_(
      {
        ...basePlan,
        messageIdBase: "older-message",
        sugestao: "Oi! Se quiser retomar, fico à disposição.",
      },
      leadData,
      conversationData,
      now,
    ).reason,
    "conversation_changed",
  );
});

test("first follow-up addresses the objection and second sends one proof", () => {
  const material = context.selecionarMaterialRetomada_(
    lead(),
    conversation([
      "Tenho medo de ficar com o rosto artificial",
      "A avaliação respeita sua identidade.",
    ]),
    "tenho medo de ficar com o rosto artificial lifting facial",
    2,
    false,
  );
  const first = context.sugerirMensagemRetomada_(
    1,
    false,
    null,
    false,
    false,
    "manter naturalidade, expressão e identidade",
    true,
  );
  const second = context.sugerirMensagemRetomada_(
    2,
    false,
    material,
    false,
    false,
    "manter naturalidade, expressão e identidade",
    true,
  );

  assert.equal(
    material.url,
    "https://draamandaschroeder.com.br/conteudos/naturalidade-envelhecimento/",
  );
  assert.match(first, /Você comentou sobre manter naturalidade, expressão e identidade/);
  assert.doesNotMatch(first, /principal preocupação/);
  assert.match(first, /continue por esse ponto/);
  assert.doesNotMatch(first, /avaliação com a Dra\. Amanda/);
  assert.doesNotMatch(first, /agenda|horário/);
  assert.doesNotMatch(first, /https:/);
  assert.match(second, /conteúdo da Dra\. Amanda/);
  assert.match(second, /conversa com a sua dúvida/);
  assert.match(second, /pode ler com calma/);
  assert.match(second, /continuo exatamente desse ponto/);
  assert.doesNotMatch(second, /última retomada|inconveniente/);
  assert.match(second, /https:/);
});

test("does not repeat a site link or use a generic link for price", () => {
  const cases = [
    {
      patientLead: lead(),
      contextText: "qual o valor da cirurgia",
      priority: true,
    },
    {
      patientLead: lead({
        plataforma: "Orgânico/Conteúdo",
        referencia: "SITE-PAGE-lifting-facial",
      }),
      contextText: "lifting facial",
      priority: false,
    },
  ];

  for (const item of cases) {
    assert.equal(
      context.selecionarMaterialRetomada_(
        item.patientLead,
        conversation(["Olá", "Como posso ajudar?"]),
        item.contextText,
        2,
        item.priority,
      ),
      null,
    );
  }
});

test("does not repeat a site link and reserves material for the last follow-up", () => {
  const withLink = conversation([
    "Quero saber sobre lifting",
    "Veja https://draamandaschroeder.com.br/lifting-facial/",
  ]);

  assert.equal(
    context.selecionarMaterialRetomada_(
      lead(),
      withLink,
      "lifting facial",
      2,
      false,
    ),
    null,
  );
  assert.equal(
    context.selecionarMaterialRetomada_(
      lead(),
      conversation(["Lifting", "Como posso ajudar?"]),
      "lifting facial",
      1,
      false,
    ),
    null,
  );
});

test("suppresses commercial material for intense appearance distress", () => {
  assert.equal(
    context.selecionarMaterialRetomada_(
      lead(),
      conversation([
        "Odeio meu rosto, ele acabou com minha vida",
        "Entendo como isso pode pesar.",
      ]),
      "odeio meu rosto ele acabou com minha vida",
      2,
      false,
    ),
    null,
  );
});

test("excludes intense distress and explicit opt-out from commercial follow-up", () => {
  const blockedContexts = [
    "odeio meu rosto ele acabou com minha vida",
    "nao quero mais interesse",
    "nao me envie mensagens",
    "nao entre mais em contato",
    "pode encerrar o atendimento",
    "somos uma agencia de marketing e temos uma proposta comercial",
    "oferecemos gestao de trafego pago para captar mais pacientes",
  ];

  for (const contextText of blockedContexts) {
    assert.equal(
      context.retomadaComercialPermitida_(contextText),
      false,
      contextText,
    );
  }

  assert.equal(
    context.retomadaComercialPermitida_(
      "estou pesquisando lifting facial e ainda tenho duvidas",
    ),
    true,
  );
});

test("follow-up sequence stays warm, unhurried and respectful", () => {
  const price = context.sugerirMensagemRetomada_(
    1,
    true,
    null,
    false,
    true,
    "",
    false,
    "lifting facial",
  );
  const schedule = context.sugerirMensagemRetomada_(
    1,
    true,
    null,
    true,
    false,
    "",
    false,
    "lifting facial",
  );
  const general = context.sugerirMensagemRetomada_(
    1,
    false,
    null,
    false,
    false,
    "",
    false,
    "lifting facial",
  );
  const second = context.sugerirMensagemRetomada_(
    2,
    false,
    null,
    false,
    false,
    "",
    false,
    "lifting facial",
    "Marina Souza",
  );
  assert.match(price, /os valores/);
  assert.match(schedule, /duas opções reais/);
  assert.match(general, /Sobre lifting facial/);
  assert.match(general, /como funciona o procedimento ou como são definidos os valores/);
  assert.doesNotMatch(general, /Ficou alguma dúvida|como funciona a avaliação/);
  assert.doesNotMatch(general, /agenda|horário|caminhos/);
  assert.match(second, /nossa conversa sobre lifting facial/);
  assert.match(second, /^Oi, Marina!/);
  assert.match(second, /deixar você à vontade por aqui/);
  assert.match(second, /sem novas mensagens/);
  assert.match(second, /quando for um bom momento para você/);
  assert.match(second, /Vou ficar feliz em ajudar/);
  assert.doesNotMatch(
    second,
    /encerrar minhas retomadas|última retomada|inconveniente/,
  );
});

test("every contextual follow-up uses a safe first name and the known conversation point", () => {
  const shared = ["lifting facial", "Marina Souza"];
  const consultationPrice = context.sugerirMensagemRetomada_(
    1,
    false,
    null,
    false,
    true,
    "",
    false,
    ...shared,
    true,
    true,
  );
  const surgicalPrice = context.sugerirMensagemRetomada_(
    1,
    true,
    null,
    false,
    true,
    "",
    false,
    ...shared,
  );
  const schedule = context.sugerirMensagemRetomada_(
    1,
    true,
    null,
    true,
    false,
    "",
    false,
    ...shared,
  );
  const objection = context.sugerirMensagemRetomada_(
    1,
    false,
    null,
    false,
    false,
    "manter naturalidade, expressão e identidade",
    true,
    ...shared,
  );
  const material = context.sugerirMensagemRetomada_(
    2,
    false,
    {
      sobre: "naturalidade no lifting facial",
      descricao: "Ele explica como o planejamento preserva a expressão",
      url: "https://draamandaschroeder.com.br/conteudos/naturalidade-envelhecimento/",
    },
    false,
    false,
    "",
    true,
    ...shared,
  );
  const finalPrice = context.sugerirMensagemRetomada_(
    2,
    true,
    null,
    false,
    true,
    "",
    false,
    ...shared,
  );

  for (const message of [
    consultationPrice,
    surgicalPrice,
    schedule,
    objection,
    material,
    finalPrice,
  ]) {
    assert.match(message, /^Oi, Marina!/);
  }
  assert.match(consultationPrice, /valor da consulta/);
  assert.match(consultationPrice, /endereço da Clínica LIV/);
  assert.doesNotMatch(consultationPrice, /lifting|orçamento cirúrgico/i);
  assert.match(surgicalPrice, /valores de lifting facial/);
  assert.match(schedule, /avaliação de lifting facial/);
  assert.match(objection, /naturalidade, expressão e identidade/);
  assert.match(material, /naturalidade no lifting facial/);
  assert.match(finalPrice, /valores sobre lifting facial/);
});

test("all contextual branches keep a neutral greeting when the name is unsafe", () => {
  const messages = [
    context.sugerirMensagemRetomada_(1, false, null, false, true, "", false, "lifting facial", "Clínica Exemplo", true, false),
    context.sugerirMensagemRetomada_(1, false, null, true, false, "", false, "lifting facial", "+55 11 99999-9999"),
    context.sugerirMensagemRetomada_(1, false, null, false, false, "manter naturalidade", true, "lifting facial", "Paciente"),
    context.sugerirMensagemRetomada_(2, false, { sobre: "naturalidade", descricao: "Conteúdo seguro", url: "https://example.test" }, false, false, "", false, "lifting facial", "Não informado"),
    context.sugerirMensagemRetomada_(2, false, null, false, true, "", false, "lifting facial", "Marketing"),
    context.sugerirMensagemRetomada_(2, false, null, true, false, "", false, "lifting facial", "Sem nome"),
  ];

  for (const message of messages) {
    assert.match(message, /^Olá!/);
    assert.doesNotMatch(message, /^Oi,/);
  }
});

test("last follow-up uses a neutral greeting when the LEADS name is unsafe", () => {
  const unsafeNames = [
    "",
    "Não informado",
    "+55 11 99999-9999",
    "Clínica Exemplo",
    "Paciente",
  ];

  for (const name of unsafeNames) {
    const message = context.sugerirMensagemRetomada_(
      2,
      false,
      null,
      false,
      false,
      "",
      false,
      "lifting facial",
      name,
    );
    assert.match(message, /^Olá!/);
    assert.doesNotMatch(
      message,
      /Oi, Não|Oi, Clínica|Oi, Paciente|\+55/,
    );
  }
});

test("second follow-up gives one concrete proof and closes proactive contact", () => {
  const price = context.sugerirMensagemRetomada_(
    2,
    true,
    null,
    false,
    true,
  );
  const schedule = context.sugerirMensagemRetomada_(
    2,
    true,
    null,
    true,
    false,
  );

  assert.match(price, /orçamento cirúrgico reúne/);
  assert.match(price, /honorários, hospital, anestesia, materiais e acompanhamento/);
  assert.match(price, /continuar exatamente desse ponto/);
  assert.match(schedule, /possibilidades, limites, recuperação e orçamento/);
  assert.match(schedule, /nada precisa ser decidido naquele momento/);
  assert.match(schedule, /duas opções reais de horário/);
  assert.doesNotMatch(
    price + schedule,
    /última retomada|inconveniente/,
  );
});

test("daily care agenda consolidates appointments, post-consult, birthdays and surgical follow-up", () => {
  const headers = [
    "Telefone (E.164)",
    "Nome do paciente",
    "Profissional",
    "Tema / procedimento",
    "Data agendada",
    "Horário agendado",
    "Status",
    "Consentimento para contato",
    "Data de nascimento",
    "Aniversário pelo bot",
    "Último aniversário contatado",
    "Checagem pós-consulta",
    "Data prevista da checagem",
    "Data da checagem realizada",
    "Data realizada",
    "Pós-consulta elegível em",
    "Pós-consulta enviado",
    "Pós-consulta suprimido em",
    "Erro pós-consulta",
    "Retomada pelo bot",
    "Data da próxima retomada",
    "Próxima ação",
    "Retomadas encerradas?",
    "Lembrete 48h enviado",
    "Lembrete no dia enviado",
    "Confirmação da paciente",
    "Motivo de supressão",
    "Tipo de consulta",
    "Local / modalidade",
    "ID da agenda Google",
    "ID do evento Google",
    "Sincronização Google Agenda",
  ];
  const makeRow = (values) =>
    headers.map((header) => values[header] ?? "");
  const rows = [
    makeRow({
      "Telefone (E.164)": "+5511900000001",
      "Nome do paciente": "Ana",
      Profissional: "Dra. Amanda",
      Status: "Consulta realizada",
      "Consentimento para contato": "Sim",
      "Data de nascimento": "1980-07-29",
      "Aniversário pelo bot": "Sim",
    }),
    makeRow({
      "Telefone (E.164)": "+5511900000002",
      "Nome do paciente": "Beatriz",
      Profissional: "Dra. Amanda",
      Status: "Consulta realizada",
      "Consentimento para contato": "Sim",
      "Checagem pós-consulta": "Sim",
      "Data prevista da checagem": "2026-07-29 09:00",
      "Data realizada": "2026-07-29",
      "Pós-consulta elegível em": "2026-07-29 10:00",
      "Erro pós-consulta": "post_consult_disabled",
    }),
    makeRow({
      "Telefone (E.164)": "+5511900000003",
      "Nome do paciente": "Carla",
      Profissional: "Dra. Amanda",
      "Data agendada": "2026-07-30",
      "Horário agendado": "10:00",
      Status: "Consulta agendada",
      "Consentimento para contato": "Sim",
      "Tipo de consulta": "Primeira consulta",
      "Local / modalidade": "Clínica LIV",
      "ID da agenda Google": "calendar-1",
      "ID do evento Google":
        "event:2026-07-30T10:00:00-03:00",
      "Sincronização Google Agenda":
        "Sincronizado em 29/07/2026 08:00",
    }),
    makeRow({
      "Telefone (E.164)": "+5511900000004",
      "Nome do paciente": "Diana",
      Profissional: "Dra. Amanda",
      Status: "Consulta realizada",
      "Consentimento para contato": "Sim",
      "Retomada pelo bot": "Sim",
      "Data da próxima retomada": "2026-07-29",
      "Próxima ação":
        "Confirmar hospital e data da cirurgia",
    }),
    makeRow({
      "Telefone (E.164)": "+5511900000005",
      "Nome do paciente": "Elisa",
      Profissional: "Dra. Amanda",
      Status: "Consulta realizada",
      "Consentimento para contato": "Não",
      "Data de nascimento": "1985-07-29",
      "Aniversário pelo bot": "Sim",
    }),
  ];
  const sheet = {
    getLastRow: () => rows.length + 1,
    getDataRange: () => ({
      getValues: () => [headers, ...rows],
    }),
  };
  const agenda = context.criarAgendaCuidadosConsultas_(
    careSheet(sheet),
    new Date("2026-07-29T08:00:00-03:00"),
  );
  const categories = agenda.map((item) => item.categoria);

  assert.ok(categories.includes("Aniversário"));
  assert.ok(categories.includes("Lembrete de consulta"));
  assert.ok(
    categories.includes("Pós-consulta aguardando ativação"),
  );
  assert.ok(
    categories.includes("Checagem humana pós-consulta"),
  );
  assert.ok(categories.includes("Jornada cirúrgica"));
  assert.equal(
    agenda.every((item) => String(item.sugestao || "").trim()),
    true,
  );
  assert.equal(
    agenda.some((item) => item.nome === "Elisa"),
    false,
  );
  const appointmentReminder = agenda.find(
    (item) => item.nome === "Carla",
  );
  assert.match(appointmentReminder.sugestao, /Rua Pais Leme, 215/);
  assert.match(appointmentReminder.sugestao, /maps\.google\.com/);
});

test("a cancelled reminder disappears from the daily email without cancelling the appointment", () => {
  const headers = [
    "ID da consulta",
    "Telefone (E.164)",
    "Nome do paciente",
    "Profissional",
    "Data agendada",
    "Horário agendado",
    "Status",
    "Consentimento para contato",
    "Agendamento do lembrete cancelado",
    "Tipo de consulta",
    "Local / modalidade",
    "ID da agenda Google",
    "ID do evento Google",
    "Sincronização Google Agenda",
  ];
  const values = {
    "ID da consulta": "appointment-cancelled-reminder",
    "Telefone (E.164)": "+5511999990004",
    "Nome do paciente": "Paciente Teste",
    Profissional: "Dra. Amanda",
    "Data agendada": "2026-09-02",
    "Horário agendado": "10:00",
    Status: "Consulta agendada",
    "Consentimento para contato": "Sim",
    "Agendamento do lembrete cancelado": "2026-09-02 10:00",
    "Tipo de consulta": "Primeira consulta",
    "Local / modalidade": "Clínica LIV",
    "ID da agenda Google": "calendar-1",
    "ID do evento Google":
      "event:2026-09-02T10:00:00-03:00",
    "Sincronização Google Agenda": "Sincronizado",
  };
  const sheet = {
    getLastRow: () => 2,
    getDataRange: () => ({
      getValues: () => [
        headers,
        headers.map((header) => values[header] ?? ""),
      ],
    }),
  };
  const agenda = context.criarAgendaCuidadosConsultas_(
    careSheet(sheet),
    new Date("2026-09-01T08:00:00-03:00"),
  );

  assert.equal(
    agenda.some((item) =>
      item.categoria.includes("Lembrete de consulta"),
    ),
    false,
  );
  assert.equal(values.Status, "Consulta agendada");
});

test("care agenda consumes the same single reminder target as the sender", () => {
  const appointment = new Date("2026-09-02T14:00:00-03:00");
  const targets = context.alvosLembretesConsultaAgenda_(appointment);

  assert.deepEqual(Object.keys(targets), ["principal"]);
  assert.equal(
    targets.principal.toISOString(),
    "2026-09-01T17:00:00.000Z",
  );

  const future = context.planejarLembretesConsultaFuturos_({
    consulta: appointment,
    fimHoje: new Date("2026-08-30T19:00:00-03:00"),
    lembretePrincipalEnviado: "",
    lembreteNoDiaEnviado: "",
    ultimaTentativa: "",
  });

  assert.equal(future.length, 1);
  assert.equal(future[0].horario, "14:00");
  assert.equal(future[0].dataReferencia, "2026-09-01");
});

test("care agenda turns missing reminder identity into human data review", () => {
  const headers = [
    "Telefone (E.164)",
    "Nome do paciente",
    "Profissional",
    "Data agendada",
    "Horário agendado",
    "Status",
    "Consentimento para contato",
    "Lembrete 48h enviado",
    "Lembrete no dia enviado",
    "Última tentativa de lembrete",
    "Erro do lembrete",
  ];
  const values = {
    "Telefone (E.164)": "+5511999999999",
    "Nome do paciente": "",
    Profissional: "Dra. Amanda",
    "Data agendada": "2026-09-02",
    "Horário agendado": "14:00",
    Status: "Consulta agendada",
    "Consentimento para contato": "Sim",
  };
  const sheet = {
    getLastRow: () => 2,
    getDataRange: () => ({
      getValues: () => [
        headers,
        headers.map((header) => values[header] ?? ""),
      ],
    }),
  };
  const agenda = context.criarAgendaCuidadosConsultas_(
    careSheet(sheet),
    new Date("2026-09-01T08:00:00-03:00"),
  );
  const review = agenda.find((item) =>
    item.categoria.includes("completar cadastro"),
  );

  assert.ok(review);
  assert.equal(review.automatico, false);
  assert.equal(review.responsavel, "Amanda/equipe");
  assert.equal(review.sugestao, "");
  assert.match(review.contexto, /nome confiável/i);
  assert.equal(
    agenda.some(
      (item) =>
        item.categoria === "Lembrete de consulta" &&
        item.automatico,
    ),
    false,
  );
});

test("care agenda turns an unverified Calendar link into human reconciliation", () => {
  const headers = [
    "Telefone (E.164)",
    "Nome do paciente",
    "Profissional",
    "Tipo de consulta",
    "Local / modalidade",
    "Data agendada",
    "Horário agendado",
    "Status",
    "Consentimento para contato",
    "Lembrete 48h enviado",
    "Lembrete no dia enviado",
    "Última tentativa de lembrete",
    "Erro do lembrete",
    "ID da agenda Google",
    "ID do evento Google",
    "Sincronização Google Agenda",
  ];
  const values = {
    "Telefone (E.164)": "+5511999999999",
    "Nome do paciente": "Maria Teste",
    Profissional: "Dra. Amanda",
    "Tipo de consulta": "Primeira consulta",
    "Local / modalidade": "Clínica LIV",
    "Data agendada": "2026-09-02",
    "Horário agendado": "14:00",
    Status: "Consulta agendada",
    "Consentimento para contato": "Sim",
  };
  const sheet = {
    getLastRow: () => 2,
    getDataRange: () => ({
      getValues: () => [
        headers,
        headers.map((header) => values[header] ?? ""),
      ],
    }),
  };
  const agenda = context.criarAgendaCuidadosConsultas_(
    careSheet(sheet),
    new Date("2026-09-01T08:00:00-03:00"),
  );
  const review = agenda.find((item) =>
    item.categoria.includes("reconciliar agenda"),
  );

  assert.ok(review);
  assert.equal(review.automatico, false);
  assert.equal(review.responsavel, "Amanda/equipe");
  assert.equal(review.sugestao, "");
  assert.match(review.contexto, /vínculo com o Google Agenda ausente/i);
  assert.equal(
    agenda.some(
      (item) =>
        item.categoria === "Lembrete de consulta" &&
        item.automatico,
    ),
    false,
  );
});

test("care agenda never labels a previous reminder attempt as a new automatic send", () => {
  const headers = [
    "Telefone (E.164)",
    "Nome do paciente",
    "Profissional",
    "Data agendada",
    "Horário agendado",
    "Status",
    "Consentimento para contato",
    "Lembrete 48h enviado",
    "Lembrete no dia enviado",
    "Última tentativa de lembrete",
    "Erro do lembrete",
  ];
  const values = {
    "Telefone (E.164)": "+5511999999999",
    "Nome do paciente": "Maria Teste",
    Profissional: "Dra. Amanda",
    "Data agendada": "2026-09-02",
    "Horário agendado": "14:00",
    Status: "Consulta agendada",
    "Consentimento para contato": "Sim",
    "Última tentativa de lembrete": "2026-09-01 10:00",
    "Erro do lembrete": "request_failed",
  };
  const sheet = {
    getLastRow: () => 2,
    getDataRange: () => ({
      getValues: () => [
        headers,
        headers.map((header) => values[header] ?? ""),
      ],
    }),
  };
  const agenda = context.criarAgendaCuidadosConsultas_(
    careSheet(sheet),
    new Date("2026-09-01T11:00:00-03:00"),
  );
  const review = agenda.find((item) =>
    item.categoria.includes("revisão humana"),
  );

  assert.ok(review);
  assert.equal(review.automatico, false);
  assert.match(review.contexto, /Não reenviar automaticamente/);
  assert.equal(
    agenda.some(
      (item) =>
        item.categoria === "Lembrete de consulta" &&
        item.automatico,
    ),
    false,
  );
});

test("D+15 commercial review is an internal reminder even when patient outreach is blocked", () => {
  const headers = [
    "Telefone (E.164)",
    "Nome do paciente",
    "Profissional",
    "Tema / procedimento",
    "Status",
    "Consentimento para contato",
    "Data realizada",
    "Revisão comercial prevista em",
    "Resultado comercial",
    "Revisão comercial concluída em",
    "Erro da revisão comercial",
  ];
  const values = {
    "Telefone (E.164)": "+5511900000100",
    "Nome do paciente": "Paciente Teste",
    Profissional: "Dra. Amanda",
    "Tema / procedimento": "procedimento informado na consulta",
    Status: "Consulta realizada",
    "Consentimento para contato": "Não",
    "Data realizada": "2026-08-05 14:00",
    "Revisão comercial prevista em": "2026-08-20 11:30",
    "Resultado comercial": "Pendente",
  };
  const row = headers.map((header) => values[header] ?? "");
  const sheet = {
    getLastRow: () => 2,
    getDataRange: () => ({ getValues: () => [headers, row] }),
  };
  const agenda = context.criarAgendaCuidadosConsultas_(
    careSheet(sheet),
    new Date("2026-08-20T08:00:00-03:00"),
  );
  const item = agenda.find(
    (entry) =>
      entry.categoria === "Conferir fechamento pós-consulta — D+15",
  );

  assert.ok(item);
  assert.equal(item.automatico, false);
  assert.equal(item.responsavel, "Amanda/equipe");
  assert.equal(item.futuro, false);
  assert.equal(item.sugestao, "");
  assert.match(item.contexto, /Não enviar mensagem automática/);
  assert.match(item.contexto, /Valor fechado \(R\$\)/);
});

test("completed commercial review disappears from the care queue", () => {
  const headers = [
    "Telefone (E.164)",
    "Nome do paciente",
    "Status",
    "Data realizada",
    "Revisão comercial prevista em",
    "Resultado comercial",
    "Revisão comercial concluída em",
  ];
  const values = {
    "Telefone (E.164)": "+5511900000101",
    "Nome do paciente": "Paciente Teste",
    Status: "Consulta realizada",
    "Data realizada": "2026-08-05 14:00",
    "Revisão comercial prevista em": "2026-08-20 11:30",
    "Resultado comercial": "Não fechou",
    "Revisão comercial concluída em": "2026-08-20 10:00",
  };
  const row = headers.map((header) => values[header] ?? "");
  const sheet = {
    getLastRow: () => 2,
    getDataRange: () => ({ getValues: () => [headers, row] }),
  };
  const agenda = context.criarAgendaCuidadosConsultas_(
    careSheet(sheet),
    new Date("2026-08-20T12:00:00-03:00"),
  );

  assert.equal(
    agenda.some((entry) =>
      entry.categoria === "Conferir fechamento pós-consulta — D+15"
    ),
    false,
  );
});

test("no-show appears as a gentle manual rebooking action", () => {
  const headers = [
    "Telefone (E.164)",
    "Nome do paciente",
    "Profissional",
    "Status",
    "Consentimento para contato",
    "Não comparecimento registrado em",
    "Retomada de ausência elegível em",
    "Retomada manual de ausência sugerida em",
    "Erro na retomada de ausência",
  ];
  const row = headers.map((header) => ({
    "Telefone (E.164)": "+5511900000099",
    "Nome do paciente": "Luciana",
    Profissional: "Dra. Amanda",
    Status: "Não compareceu",
    "Consentimento para contato": "Sim",
    "Não comparecimento registrado em": "2026-08-04 11:00",
    "Retomada de ausência elegível em": "2026-08-04 13:00",
    "Retomada manual de ausência sugerida em": "2026-08-04 13:00",
    "Erro na retomada de ausência": "whatsapp_window_closed_manual",
  })[header] ?? "");
  const sheet = {
    getLastRow: () => 2,
    getDataRange: () => ({ getValues: () => [headers, row] }),
  };
  const agenda = context.criarAgendaCuidadosConsultas_(
    careSheet(sheet),
    new Date("2026-08-04T12:00:00-03:00"),
  );
  const item = agenda.find(
    (entry) =>
      entry.categoria === "Não comparecimento — retomada humana",
  );

  assert.equal(item.automatico, false);
  assert.equal(item.responsavel, "Amanda/equipe");
  assert.match(item.sugestao, /esperamos que esteja tudo bem/);
  assert.doesNotMatch(item.sugestao, /penalidade|cobrança/i);
});

test("care agenda appears before commercial follow-ups and drafts only manual care", () => {
  const automatic = {
    categoria: "Lembrete de consulta",
    telefone: "+5511999999999",
    nome: "Ana",
    horario: "09:00",
    contexto: "Consulta amanhã às 10:00",
    responsavel: "Bruna/automação",
    automatico: true,
    futuro: false,
    sugestao: "",
    cancelamentoLembreteUrl:
      "https://script.google.com/macros/s/test/exec?view=cancelar_lembrete_consulta&cancel=opaque-token",
  };
  const manual = {
    categoria: "Checagem humana pós-consulta",
    telefone: "+5511888888888",
    nome: "Bia",
    horario: "11:00",
    contexto: "Confirmar se ficaram dúvidas.",
    responsavel: "Amanda/equipe",
    automatico: false,
    futuro: false,
    sugestao: "Oi, Bia! Como você ficou depois da consulta?",
  };
  const text = context.montarTextoEmailRetomadas_(
    [],
    [],
    "29/07/2026",
    [automatic, manual],
  );
  const html = context.montarHtmlEmailRetomadas_(
    [],
    [],
    "29/07/2026",
    [automatic, manual],
  );

  assert.match(
    text,
    /ENVIOS AUTOMÁTICOS PREVISTOS HOJE \(1\)/,
  );
  assert.match(
    text,
    /AÇÕES HUMANAS SUGERIDAS HOJE \(1\)/,
  );
  assert.match(text, /Checagem humana pós-consulta/);
  assert.match(text, /Como você ficou depois da consulta/);
  assert.match(
    html,
    /Envios automáticos previstos hoje \(1\)/,
  );
  assert.match(
    html,
    /Ações humanas sugeridas hoje \(1\)/,
  );
  assert.match(html, /Nada desta seção é enviado automaticamente/);
  assert.match(text, /Cancelar apenas este lembrete:/);
  assert.match(html, />Cancelar apenas este lembrete</);
});

test("later post-consult and old-client contacts stay manual with a ready message", () => {
  const headers = [
    "Telefone (E.164)",
    "Nome do paciente",
    "Profissional",
    "Tema / procedimento",
    "Status",
    "Consentimento para contato",
    "Data realizada",
    "Retomada pelo bot",
    "Periodicidade da retomada",
    "Retomadas encerradas?",
  ];
  const makeRow = (values) =>
    headers.map((header) => values[header] ?? "");
  const rows = [
    makeRow({
      "Telefone (E.164)": "+5511900000010",
      "Nome do paciente": "Fernanda",
      Profissional: "Dra. Amanda",
      "Tema / procedimento": "lifting facial",
      Status: "Consulta realizada",
      "Consentimento para contato": "Sim",
      "Data realizada": "2026-07-26",
    }),
    makeRow({
      "Telefone (E.164)": "+5511900000011",
      "Nome do paciente": "Gabriela",
      Profissional: "Dra. Amanda",
      Status: "Consulta realizada",
      "Consentimento para contato": "Sim",
      "Data realizada": "2026-01-30",
      "Retomada pelo bot": "Sim",
    }),
  ];
  const sheet = {
    getLastRow: () => rows.length + 1,
    getDataRange: () => ({
      getValues: () => [headers, ...rows],
    }),
  };
  const agenda = context.criarAgendaCuidadosConsultas_(
    careSheet(sheet),
    new Date("2026-07-29T08:00:00-03:00"),
  );
  const postConsult = agenda.find(
    (item) =>
      item.categoria === "Follow-up pós-consulta — 3 dias",
  );
  const oldClient = agenda.find(
    (item) =>
      item.categoria === "Cliente antigo — retomada humana",
  );

  assert.equal(postConsult.automatico, false);
  assert.equal(postConsult.horario, "11:00");
  assert.match(postConsult.sugestao, /avaliação sobre lifting facial/);
  assert.match(postConsult.sugestao, /continuar por ele/);
  assert.equal(oldClient.automatico, false);
  assert.equal(oldClient.horario, "16:30");
  assert.match(oldClient.sugestao, /desde seu atendimento na Clínica LIV/);
  assert.match(oldClient.sugestao, /retomar seu acompanhamento/);
  assert.doesNotMatch(oldClient.contexto, /lifting facial/i);
});

test("automatic follow-up refreshes the Central once after all durable writes", () => {
  const now = new Date("2026-08-23T12:46:00-03:00");
  const row = Array(17).fill("");
  row[0] = "2026-08-23|plan-1";
  row[1] = new Date("2026-08-23T08:00:00-03:00");
  row[2] = "+5511999990001";
  row[3] = "out-1";
  row[4] = 1;
  row[8] = "Mensagem segura de retomada.";
  row[9] = "Automático";
  row[10] = "Programada";
  row[11] = new Date("2026-08-23T12:45:00-03:00");

  const events = [];
  const controlSheet = {
    getLastRow: () => 2,
    getRange(rowNumber, column) {
      if (rowNumber === 2 && column === 1) {
        return { getValues: () => [row] };
      }
      if (rowNumber === 2 && column === 11) {
        return {
          setValues(values) {
            row.splice(10, 5, ...values[0]);
            events.push("status:" + values[0][0]);
          },
        };
      }
      throw new Error(`unexpected range ${rowNumber}:${column}`);
    },
  };
  const leadSheet = {};
  const messagesSheet = {};
  const file = {
    getSheetByName(name) {
      if (name === "Google Ads - Conversões") return leadSheet;
      if (name === "_WHATSAPP_MENSAGENS") return messagesSheet;
      return null;
    },
  };

  context.CONFIG = { spreadsheetId: "canonical-sheet" };
  context.SpreadsheetApp = {
    openById: () => file,
    flush: () => events.push("flush"),
  };
  context.garantirEstruturaPreferenciasContato_ = () => {};
  context.obterPlanilhaControleRetomadas_ = () => controlSheet;
  context.carregarLeadsRetomadas_ = () => ({
    "+5511999990001": {
      name: "Paciente",
      status: "Qualificado",
      resumo: "Pesquisa sobre avaliação",
      proximaAcao: "Aguardar resposta",
    },
  });
  context.carregarConversasRetomadas_ = () => ({
    "+5511999990001": [{
      messageId: "out-1",
      direcao: "OUT",
      dataHora: new Date("2026-08-22T12:02:00-03:00"),
      texto: "Posso explicar como funciona a avaliação.",
    }],
  });
  context.carregarDecisoesCanonicasCentral_ = () => ({});
  context.validarRetomadaAutomatica_ = () => ({
    ok: true,
    sugestao: "Mensagem segura de retomada.",
    deliveryMode: "text",
  });
  let outboundPayload;
  context.enviarRetomadaAutomatica_ = (payload) => {
    assert.equal(held,false);
    outboundPayload = payload;
    events.push("send");
    return { ok: true, sent: true };
  };
  context.registrarMensagemRetomadaAutomatica_ = () => {
    events.push("message-history");
  };
  context.atualizarCentralAtendimentoInterno_ = (
    spreadsheet,
    refreshAt,
  ) => {
    assert.equal(spreadsheet, file);
    assert.equal(refreshAt, now);
    events.push("central-refresh");
    return { ok: true };
  };

  let held=true;
  const lock={releaseLock(){held=false;events.push("release")},tryLock(){held=true;events.push("acquire");return true}};
  const result = context.processarRetomadasAutomaticasInterno_(
    now,
    "test-secret",
    {}, [], lock,
  );

  assert.equal(result.ok, true);
  assert.equal(result.sent, 1);
  assert.equal(result.reler,true);
  assert.ok(events.indexOf("release") > events.indexOf("status:Enviando"));
  assert.ok(events.indexOf("acquire") > events.indexOf("send"));
  assert.ok(events.indexOf("status:Enviada") > events.indexOf("acquire"));
  assert.equal(outboundPayload.humanApproved, false);
  assert.equal(outboundPayload.automaticTemplate, false);
  assert.equal(outboundPayload.deliveryMode, "text");
  assert.equal(outboundPayload.followupStage, 1);
  assert.equal(outboundPayload.contextAnchorMessageId, "out-1");
  assert.equal(outboundPayload.recentConversation.length, 1);
  assert.equal(
    outboundPayload.recentConversation[0].direction,
    "OUT",
  );
  assert.equal(
    outboundPayload.recentConversation[0].messageId,
    "out-1",
  );
  assert.equal(outboundPayload.leadContext.status, "Qualificado");
  assert.equal(
    events.filter((event) => event === "central-refresh").length,
    1,
  );
  assert.ok(
    events.indexOf("central-refresh") >
      events.indexOf("message-history"),
  );

  context.processarRetomadasAutomaticasInterno_(
    now,
    "test-secret",
    {}, [], lock,
  );
  assert.equal(
    events.filter((event) => event === "central-refresh").length,
    1,
  );

  for(const mutation of ["move","cancel","busy"]){
    row[0]="plan";row[10]="Programada";row[13]="";
    context.enviarRetomadaAutomatica_=()=>{
      assert.equal(held,false);
      if(mutation==="move")row[0]="another";
      if(mutation==="cancel")row[10]="Cancelada";
      if(mutation==="busy")lock.tryLock=()=>false;
      return {ok:true,sent:true};
    };
    assert.throws(()=>context.processarRetomadasAutomaticasInterno_(now,"test-secret",{},[],lock),/reconcile_required/);
    assert.equal(row[10],mutation==="cancel"?"Cancelada":"Enviando");
    assert.equal(events.filter(v=>v==="message-history").length,1);
  }
});

test("processor sends the automatic-template marker only for a post-activation plan", () => {
  const now = new Date("2026-09-02T10:30:00-03:00");
  const row = Array(18).fill("");
  row[0] = "2026-09-02|automatic-template-plan";
  row[1] = new Date("2026-09-02T08:00:00-03:00");
  row[2] = "+5511999990002";
  row[3] = "out-simple-1";
  row[4] = 1;
  row[8] = "Mensagem exata segura.";
  row[9] = "Automático";
  row[10] = "Programada";
  row[11] = new Date("2026-09-02T10:29:00-03:00");
  row[17] = true;

  const controlSheet = {
    getLastRow: () => 2,
    getRange(rowNumber, column) {
      if (rowNumber === 2 && column === 1) {
        return { getValues: () => [row] };
      }
      if (rowNumber === 2 && column === 11) {
        return {
          setValues(values) {
            row.splice(10, 5, ...values[0]);
          },
        };
      }
      throw new Error(`unexpected range ${rowNumber}:${column}`);
    },
  };
  const file = {
    getSheetByName: (name) =>
      ["Google Ads - Conversões", "_WHATSAPP_MENSAGENS"].includes(name)
        ? {}
        : null,
  };
  const properties = {
    getProperty(name) {
      const values = {
        RETOMADAS_AUTOMATICAS_ATIVAS: "true",
        RETOMADAS_AUTOMATICAS_MODELO_ATIVAS: "true",
        RETOMADAS_AUTOMATICAS_MODELO_ATIVADAS_EM:
          "2026-09-01T11:00:00.000Z",
      };
      return values[name] || "";
    },
  };

  context.CONFIG = { spreadsheetId: "canonical-sheet" };
  context.SpreadsheetApp = {
    openById: () => file,
    flush: () => {},
  };
  context.garantirEstruturaPreferenciasContato_ = () => {};
  context.obterPlanilhaControleRetomadas_ = () => controlSheet;
  context.carregarLeadsRetomadas_ = () => ({
    "+5511999990002": {
      status: "Novo",
      resumo: "",
      proximaAcao: "",
    },
  });
  context.carregarConversasRetomadas_ = () => ({
    "+5511999990002": exactAutomaticTemplateConversation(
      "2026-09-01T09:02:00-03:00",
    ),
  });
  let validationPlan;
  context.validarRetomadaAutomatica_ = (plan) => {
    validationPlan = plan;
    return {
      ok: true,
      sugestao: "Mensagem exata segura.",
      deliveryMode: "template",
      automaticTemplate: true,
    };
  };
  let outboundPayload;
  context.enviarRetomadaAutomatica_ = (payload) => {
    outboundPayload = payload;
    return { ok: true, sent: true };
  };
  context.registrarMensagemRetomadaAutomatica_ = () => {};
  context.atualizarCentralAtendimentoInterno_ = () => ({ ok: true });

  const result = context.processarRetomadasAutomaticasInterno_(
    now,
    "test-secret",
    properties,
  );

  assert.equal(result.sent, 1);
  assert.equal(validationPlan.templateAutomaticoAutorizado, true);
  assert.equal(outboundPayload.automaticTemplate, true);
  assert.equal(outboundPayload.deliveryMode, "template");
});

test("processor cancels an automatic-template backlog created before the latest activation", () => {
  const now = new Date("2026-09-11T10:30:00-03:00");
  const row = Array(18).fill("");
  row[0] = "old-automatic-template-plan";
  row[1] = new Date("2026-09-09T08:00:00-03:00");
  row[2] = "+5511999990002";
  row[3] = "out-simple-1";
  row[4] = 1;
  row[8] = "Mensagem exata segura.";
  row[9] = "Automático";
  row[10] = "Programada";
  row[11] = new Date("2026-09-11T10:29:00-03:00");
  row[17] = true;
  const writes = [];
  const controlSheet = {
    getLastRow: () => 2,
    getRange(rowNumber, column) {
      if (rowNumber === 2 && column === 1) {
        return { getValues: () => [row] };
      }
      if (rowNumber === 2 && column === 11) {
        return {
          setValues(values) {
            writes.push(values[0]);
            row.splice(10, 5, ...values[0]);
          },
        };
      }
      throw new Error(`unexpected range ${rowNumber}:${column}`);
    },
  };
  const file = {
    getSheetByName: (name) =>
      ["Google Ads - Conversões", "_WHATSAPP_MENSAGENS"].includes(name)
        ? {}
        : null,
  };
  const properties = {
    getProperty(name) {
      const values = {
        RETOMADAS_AUTOMATICAS_ATIVAS: "true",
        RETOMADAS_AUTOMATICAS_MODELO_ATIVAS: "true",
        RETOMADAS_AUTOMATICAS_MODELO_ATIVADAS_EM:
          "2026-09-10T11:00:00.000Z",
      };
      return values[name] || "";
    },
  };

  context.CONFIG = { spreadsheetId: "canonical-sheet" };
  context.SpreadsheetApp = { openById: () => file };
  context.garantirEstruturaPreferenciasContato_ = () => {};
  context.obterPlanilhaControleRetomadas_ = () => controlSheet;
  context.carregarLeadsRetomadas_ = () => ({});
  context.carregarConversasRetomadas_ = () => ({});
  context.validarRetomadaAutomatica_ = () => {
    assert.fail("pre-activation backlog must not reach validation");
  };
  context.enviarRetomadaAutomatica_ = () => {
    assert.fail("pre-activation backlog must not be sent");
  };
  context.atualizarCentralAtendimentoInterno_ = () => ({ ok: true });

  const result = context.processarRetomadasAutomaticasInterno_(
    now,
    "test-secret",
    properties,
  );

  assert.equal(result.sent, 0);
  assert.equal(result.cancelled, 1);
  assert.match(writes[0][0], /before_activation/);
});

test("semantic follow-up payload keeps only the latest 20 bounded turns in order", () => {
  const turns = Array.from({ length: 25 }, (_, index) => ({
    direcao: index % 2 === 0 ? "IN" : "OUT",
    dataHora: new Date(
      `2026-08-22T${String(index % 20).padStart(2, "0")}:00:00-03:00`,
    ),
    messageId: `message-${index}`,
    texto: `turno-${index}-` + "x".repeat(1_300),
  }));

  const prepared =
    context.prepararConversaRevisaoSemanticaRetomada_(turns);

  assert.equal(prepared.length, 20);
  assert.match(prepared[0].text, /^turno-5-/);
  assert.match(prepared[19].text, /^turno-24-/);
  assert.equal(Array.from(prepared[0].text).length, 1_200);
  assert.equal(prepared[0].direction, "OUT");
  assert.equal(prepared[1].direction, "IN");
  assert.equal(prepared[0].messageId, "message-5");
  assert.equal(prepared[19].messageId, "message-24");
  assert.match(prepared[0].at, /^2026-08-22T/);
});

test("the daily email represents every candidate without a silent legacy cap", () => {
  const candidates = Array.from({ length: 75 }, (_, index) => ({
    automatico: false,
    horario: "10:30",
    etapa: { rotulo: "1ª retomada" },
    lead: {
      referencia: `Paciente ${index + 1}`,
      resumo: `Contexto ${index + 1}`,
      neverBotReply: false,
      suspendAutomaticFollowUp: false,
    },
    telefone: `+55119${String(index).padStart(8, "0")}`,
    responsavel: "equipe",
    modo: "Manual",
    sugestao: `Mensagem ${index + 1}`,
    chaveDiaria: `2026-09-03|plan-${index + 1}`,
  }));
  const items = candidates.map(
    context.converterRetomadaParaCuidadoEmail_,
  );
  const integrity = context.criarIntegridadeEmailRetomadas_(items, []);
  const text = context.montarTextoEmailRetomadas_(
    candidates,
    candidates,
    "03/09/2026",
    [],
    "https://docs.google.com/spreadsheets/d/test/edit#gid=123",
    "https://script.google.com/macros/s/test/exec?view=decisoes_diarias",
    integrity,
  );
  const html = context.montarHtmlEmailRetomadas_(
    candidates,
    candidates,
    "03/09/2026",
    [],
    "https://docs.google.com/spreadsheets/d/test/edit#gid=123",
    "https://script.google.com/macros/s/test/exec?view=decisoes_diarias",
    integrity,
  );

  assert.equal((text.match(/\[MANUAL\]/g) || []).length, 75);
  assert.equal((html.match(/1ª retomada/g) || []).length, 75);
  assert.match(text, /encontrados 75 .* representados 75 .* omitidos 0/);
  assert.match(html, /encontrados 75 .* representados 75 .* omitidos 0/);
  assert.match(html, /Resolver pendências no painel móvel/);
  assert.doesNotMatch(source, /maximoPacientesPorEmail/);
  assert.doesNotMatch(
    source,
    /candidatos\.slice\(0,\s*RETOMADAS_CONFIG/,
  );
});

test("the email groups one contact once while preserving all actions", () => {
  const care = [
    {
      futuro: false,
      automatico: false,
      horario: "09:00",
      categoria: "Lembrete humano",
      nome: "Paciente Agrupada",
      telefone: "+5511999999999",
      responsavel: "Equipe",
      contexto: "Primeiro contexto",
      sugestao: "Primeira mensagem",
    },
    {
      futuro: false,
      automatico: false,
      horario: "11:00",
      categoria: "Checagem pós-consulta",
      nome: "Paciente Agrupada",
      telefone: "+55 (11) 99999-9999",
      responsavel: "Amanda",
      contexto: "Segundo contexto",
      sugestao: "Segunda mensagem",
    },
  ];
  const html = context.montarHtmlEmailRetomadas_(
    [],
    [],
    "03/09/2026",
    care,
    "",
    "",
    context.criarIntegridadeEmailRetomadas_(care, []),
  );

  assert.equal((html.match(/Paciente Agrupada/g) || []).length, 1);
  assert.equal((html.match(/Abrir WhatsApp/g) || []).length, 1);
  assert.match(html, /Primeira mensagem/);
  assert.match(html, /Segunda mensagem/);
  assert.match(html, /encontrados 2 .* representados 2 .* contatos únicos 1/);
});

test("integrity warnings are prominent and cannot look like a complete routine email", () => {
  const html = context.montarHtmlEmailRetomadas_(
    [],
    [],
    "03/09/2026",
    [],
    "",
    "",
    {
      encontrados: 8,
      representados: 7,
      omitidos: 1,
      contatos: 7,
      avisos: ["A origem completa não pôde ser atualizada."],
    },
  );

  assert.match(html, /<strong>ATENÇÃO<\/strong>/);
  assert.match(html, /A origem completa não pôde ser atualizada/);
  assert.match(html, /omitidos 1/);
  assert.match(source, /integridade\.avisos\.length \? "ATENÇÃO — "/);
});

test("automatic follow-up diagnosis is aggregate, authenticated and read-only", () => {
  const scheduled = Array(18).fill("");
  scheduled[1] = new Date("2026-09-11T08:00:00-03:00");
  scheduled[9] = "Automático";
  scheduled[10] = "Programada";
  scheduled[11] = new Date("2026-09-11T10:30:00-03:00");
  scheduled[17] = true;
  const sent = Array(18).fill("");
  sent[1] = new Date("2026-09-10T08:00:00-03:00");
  sent[9] = "Automático aprovado";
  sent[10] = "Enviada";
  sent[12] = new Date("2026-09-10T10:30:00-03:00");
  sent[13] = new Date("2026-09-10T10:31:00-03:00");
  const controlSheet = {
    getLastRow: () => 3,
    getRange: () => ({ getValues: () => [scheduled, sent] }),
  };
  const propertyValues = {
    RETOMADAS_AUTOMATICAS_ATIVAS: "true",
    RETOMADAS_AUTOMATICAS_MODELO_ATIVAS: "true",
    RETOMADAS_AUTOMATICAS_MODELO_ATIVADAS_EM:
      "2026-09-11T11:00:00.000Z",
    LEADS_INGEST_SECRET: "secret",
  };
  context.CONFIG = { spreadsheetId: "canonical-sheet" };
  context.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (name) => propertyValues[name] || "",
    }),
  };
  context.ScriptApp = {
    getProjectTriggers: () => [
      { getHandlerFunction: () => "processarRetomadasAutomaticas" },
      { getHandlerFunction: () => "enviarEmailDiarioRetomadas" },
    ],
  };
  context.SpreadsheetApp = {
    openById: () => ({
      getSheetByName: (name) =>
        name === "_WHATSAPP_RETOMADAS" ? controlSheet : null,
    }),
  };
  context.UrlFetchApp = {
    fetch: (_url, options) => {
      assert.equal(options.method, "get");
      assert.equal(options.headers["x-liv-secret"], "secret");
      return {
        getResponseCode: () => 200,
        getContentText: () => JSON.stringify({
          ok: true,
          scheduledFollowupsEnabled: true,
          automaticTemplateEnabled: true,
          templateConfigured: true,
          patientSideEffectsAllowed: true,
          automationMode: "active",
        }),
      };
    },
  };
  context.console = { log: () => {} };

  const result = context.diagnosticarRetomadasAutomaticas();

  assert.equal(result.automaticTemplateActive, true);
  assert.equal(result.processorTriggerCount, 1);
  assert.equal(result.dailyEmailTriggerCount, 1);
  assert.equal(result.queue.totalRows, 2);
  assert.equal(result.queue.scheduled, 1);
  assert.equal(result.queue.scheduledAutomaticTemplate, 1);
  assert.equal(result.endpoint.automaticTemplateEnabled, true);
  assert.equal(result.endpoint.templateConfigured, true);
});


test("a courtesy after a requested pause does not permit a commercial follow-up",()=>{
  const conversation=[{direcao:"IN",texto:"Prefiro pausar. Eu mesma volto quando quiser."},{direcao:"OUT",texto:"Tudo bem."},{direcao:"IN",texto:"Obrigada!"}];
  assert.equal(context.retornoFuturoRecente_(conversation,new Date()),true);
  assert.equal(context.retornoFuturoRecente_([...conversation,{direcao:"IN",texto:"Quero agendar agora."}],new Date()),false);
});

test("commitments deduplicate by the exact request and preserve distinct requests on one phone",()=>{
  const rows=[Array(14).fill("")],writes=[];
  const sheet={getMaxColumns:()=>26,getLastRow:()=>rows.length,
    getRange:(r,c,n=1,w=1)=>({getValues:()=>rows.slice(r-1,r-1+n).map(x=>x.slice(c-1,c-1+w)),
      getDisplayValues:()=>rows.slice(r-1,r-1+n).map(x=>x.slice(c-1,c-1+w).map(String)),
      setValue:v=>{rows[r-1][c-1]=v;},setValues:vs=>vs.forEach((v,i)=>rows[r-1+i].splice(c-1,w,...v))}),
    appendRow:row=>{rows.push(row);writes.push(row);}};
  const crm={getLastRow:()=>3,getRange:()=>({getValues:()=>[["synthetic-op","+5511900000000","","amanda","","","open"],["other-op","+5511900000000","","amanda","","","open"]]})};
  const runtime=vm.createContext({Date,CONFIG:{spreadsheetId:"synthetic"},SpreadsheetApp:{openById:()=>({getSheetByName:name=>name==="_CRM_OPORTUNIDADES"?crm:sheet})}});
  vm.runInContext(source,runtime);
  const base={phone:"+5511900000000",kind:"human_review",summary:"Conferir solicitação",opportunityId:"synthetic-op",professional:"amanda",requestId:"request-1",eventId:"event-1"};
  assert.equal(runtime.registrarCompromissoPaciente_(base).created,true);
  assert.equal(runtime.registrarCompromissoPaciente_(base).duplicate,true);
  assert.equal(runtime.registrarCompromissoPaciente_({...base,eventId:"same-request-alternate-event"}).duplicate,true);
  assert.equal(runtime.registrarCompromissoPaciente_({...base,eventId:"event-2",requestId:"request-2"}).created,true);
  assert.equal(runtime.registrarCompromissoPaciente_({...base,eventId:"event-3",opportunityId:"other-op",requestId:"request-1"}).created,true);
  const pending=runtime.listarCompromissosPendentesPaciente_({getSheetByName:()=>sheet},base.phone,10,{opportunityId:"synthetic-op",professional:"amanda"});
  assert.equal(pending.length,2); assert.equal(writes.length,3); assert.equal(writes[0][11],"synthetic-op");
  assert.equal(runtime.registrarCompromissoPaciente_({...base,eventId:"bad-identity",professional:"daniel"}).error,"commitment_identity_unverified");
  assert.equal(writes.length,3);
  assert.equal(runtime.resolverCompromissosPaciente_({phone:base.phone,text:"Obrigada"}).preserved,true);
});

test("manual draft continues after the team explained the consultation and offered periods", () => {
  const original = "Olá! Sobre lifting facial, você prefere entender como funciona o procedimento ou como são definidos os valores?";
  const last = "A consulta com a Dra. Amanda custa R$ 500. Para eu te passar duas opções de horário, você prefere de manhã ou à tarde?";
  const plan = { modo: "Manual", automatico: false, etapa: {numero: 1}, lead: {}, sugestao: original,
    ultimaMensagem: {direcao: "OUT", texto: last} };
  const draft = context.sugestaoManualAposOfertaRetomada_(plan);
  assert.equal(draft, "Olá! Ficou alguma dúvida sobre a consulta que eu possa esclarecer antes de você escolher um horário?");
  assert.equal(plan.sugestao, original);
  for (const change of [
    {automatico:true}, {modo:"Suspensa na planilha"}, {etapa:{numero:2}}, {sugestao:""}, {sugestao:"Mensagem específica"},
    {ultimaMensagem:{direcao:"IN", texto:last}},
    ...["Você prefere de manhã ou à tarde?", "A consulta com a Dra. Amanda custa R$ 500.",
        last+" Sua consulta está confirmada.", last.replace("Amanda","outra médica"), last.replace("consulta","cirurgia")]
      .map(texto=>({ultimaMensagem:{direcao:"OUT", texto}}))
  ]) assert.equal(context.sugestaoManualAposOfertaRetomada_({...plan,...change}), change.sugestao ?? original);
});

test("shadow classifies four simple histories and vetoes 112 unsafe variants without sending", () => {
  const scope = vm.createContext({ Date, Utilities: context.Utilities });
  vm.runInContext(source, scope);
  const now = new Date("2026-12-10T10:30:00-03:00");
  const phone = "+5511999990001";
  function fixture(kind, greetings) {
    const ears = kind === "ears";
    const topic = kind === "face" ? "o lifting facial" : "a cervicoplastia (lifting cervical)";
    const question = ears
      ? "Olá! Tenho interesse em otoplastia em adultos com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação."
      : "Olá! Gostaria de uma faixa geral de valores para " + topic + " como ponto de partida.";
    const reply = ears
      ? "Na avaliação de otoplastia, se quiser, posso verificar opções de horário com a equipe."
      : "Para " + topic + ", referência de R$ 1 a R$ 2. Posso explicar como funciona a avaliação com a Dra. Amanda.";
    const texts = [question, ...greetings, reply];
    const messages = texts.map((text,i) => {
      const out = i === texts.length - 1;
      return [phone,out?"OUT":"IN",new Date(+now-12*3600000+i*60000),"m"+i,out?"e"+(i-1)+":bruna":"e"+i,
        text,3,"opp","amanda","Google Ads - Conversões",out?"bruna":"paciente","","text"];
    });
    const plan = { telefone:phone, ancora:messages.at(-1)[3], etapa:1, modo:"Automático", modelo:false,
      motivo:"human_review_required", suspenso:false, repetido:false };
    const event = ["e","e"+(texts.length-2),"opp","automatic_reply_sent","bruna","","completed","","","amanda","","","standard_reply","",
      ears?"AMANDA-CONSULTA-INFO-01":"LIFTING-PRICE-RANGE-01","","passed","","","","snapshot"];
    return {plan, data:{mensagens:messages,eventos:[event],crm:[["opp",phone,"","amanda","Google Ads - Conversões",3,"open","Novo","new_lead","bruna","patient"]],
      humanos:[],compromissos:[],consultas:[],escolhas:[]},now};
  }
  const vetoes = [
    x=>x.plan.suspenso=true, x=>x.plan.repetido=true, x=>x.plan.etapa=2, x=>x.plan.modelo=true,
    x=>x.plan.ancora="changed", x=>x.plan.motivo="human_takeover_active", x=>x.plan.modo="Manual",
    x=>x.data.humanos.push(["","",phone]), x=>x.data.escolhas.push(["","opp"]),
    x=>x.data.consultas.push(["",phone]), x=>x.data.compromissos.push(["",phone]),
    x=>x.data.crm[0][9]="human_team", x=>x.data.crm.push(x.data.crm[0]),
    x=>x.data.eventos=[], x=>x.data.eventos.push(x.data.eventos[0]), x=>x.data.eventos[0][16]="review",
    x=>x.data.eventos[0][20]="", x=>x.data.eventos[0][14]="UNKNOWN", x=>x.data.eventos[0][6]="failed",
    x=>x.data.mensagens[0][8]="daniel", x=>x.data.mensagens[0][7]="another", x=>x.data.mensagens[0][12]="audio",
    x=>x.data.mensagens.at(-1)[10]="unknown", x=>x.data.mensagens[0][5]+=" Não me chame",
    x=>x.data.mensagens[0][5]+=" E para uma criança?", x=>x.data.mensagens[0][5]+=" Achei caro",
    x=>x.now=new Date(+now+86400000), x=>x.now=new Date(+now-10*3600000),
  ];
  assert.equal(vetoes.length,28);
  for (const args of [["face",[]],["neck",[]],["ears",[]],["ears",["Boa noite","Tudo bom ?"]]]) {
    const run = x=>scope.avaliarSombraRetomada_(x.plan,x.data,x.now);
    assert.equal(run(fixture(...args)), "candidate_"+args[0]);
    for (const mutate of vetoes) {
      const x=fixture(...args);
      mutate(x);
      assert.doesNotMatch(run(x), /^candidate_/, String(mutate));
    }
  }
  const logs=[];
  scope.console={log:s=>logs.push(s)};
  const x=fixture("face",[]);
  const values=Object.values(x.data);
  const book={getSheetByName(){const rows=values.shift();return {getLastRow:()=>rows.length+1,getRange:()=>({getValues:()=>rows})}}};
  scope.CONFIG={spreadsheetId:"test"};
  scope.SpreadsheetApp={openById:()=>book};
  scope.observarCancelamentosRetomada_([],now);
  assert.equal(logs.length,0);
  scope.observarCancelamentosRetomada_([x.plan],now);
  scope.SpreadsheetApp={openById:()=>null};
  scope.observarCancelamentosRetomada_([x.plan],now);
  assert.deepEqual(logs.map(s=>JSON.parse(s)),[
    {event:"bruna_followup_shadow",contagem:{candidate_face:1}},
    {event:"bruna_followup_quota_shadow",status:"unavailable"},
    {event:"bruna_followup_shadow",error:"unavailable"},
  ]);
});

test("shadow source failure happens after cancellation and unlock, never retries or sends", () => {
  const calls = [];
  const now = new Date();
  const phone = "+5511999990001";
  const row = ["plan",now,phone,"anchor",1,"10:30","Novo","","draft","Automático","Programada",now,"","","","","",false];
  const sheet = {getLastRow:()=>2,getRange:()=>({getValues:()=>[row],
    setValues:values=>calls.push(values[0][0])})};
  let open=0;
  const scope = vm.createContext({
    Date, CONFIG:{spreadsheetId:"test"},
    PropertiesService:{getScriptProperties:()=>({getProperty:()=>"true"})},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock:()=>calls.push("unlock")})},
    SpreadsheetApp:{openById:()=>{if(++open>1) throw Error("private");return {getSheetByName:()=>sheet};}},
    console:{log:s=>calls.push(JSON.parse(s).error)},
  });
  vm.runInContext(source,scope);
  Object.assign(scope,{
    estaNoHorarioRetomadasAutomaticas_:()=>true,
    obterPlanilhaControleRetomadas_:()=>sheet,
    carregarLeadsRetomadas_:()=>({[phone]:{status:"Novo"}}),
    carregarDecisoesCanonicasCentral_:()=>({}),
    carregarConversasRetomadas_:()=>({}),carregarAtendimentosHumanosRetomadas_:()=>({}),
    obterConfiguracaoRetomadasAutomaticasPorModelo_:()=>({active:false}),
    validarRetomadaAutomatica_:()=>({ok:false,reason:"human_review_required"}),
    enviarRetomadaAutomatica_:()=>assert.fail("transport called"),
  });
  const outcome=scope.processarRetomadasAutomaticas();
  assert.equal(outcome.sent,0);
  assert.equal(outcome.cancelled,1);
  assert.deepEqual(calls,["Cancelada — human_review_required","unlock","unavailable"]);
});

test("automatic send is bound to the fresh LEADS, CRM, Calendar and exact reviewed context", async t => {
  const {handleScheduledFollowup} = await import("../../netlify/functions/scheduled-followup.mjs");
  const {createHash,createHmac} = await import("node:crypto");
  const now = new Date("2026-12-10T16:30:00-03:00");
  class Clock extends Date { constructor(...args) { super(...(args.length ? args : [+now])); } }
  const phone = "+5511999990001";
  const input = "Olá! Quero saber sobre lifting cervical com a Dra. Amanda. Ref. TESTE-CERVICAL";
  const output = "Olá! Eu sou a Bruna, concierge da Clínica LIV. Posso te orientar sobre cervicoplastia (lifting cervical). O que você gostaria de entender primeiro?";
  const body = "Olá! Queria retomar nossa conversa sobre cervicoplastia (lifting cervical). Ficou alguma dúvida que eu possa esclarecer para você? Se preferir, também posso explicar como funciona a avaliação com a Dra. Amanda, para você entender esse próximo passo com calma.";
  const event = (title, description="", updated=new Clock(+now-86400000)) => ({
    getId:()=>"event@google.com", getTitle:()=>title, getDescription:()=>description, getLastUpdated:()=>updated,
  });
  const cases = {
    clear:()=>{},
    pilotFace:()=>{},pilotNeck:()=>{},pilotEars:()=>{},
    pilotLateTeam:x=>x.human.push({2:phone}),
    pilotLateReply:x=>x.messages.push({...x.messages[0],2:new Clock(),3:"late"}),
    pilotLateAppointment:x=>x.consultations.push({1:phone}),
    pilotLateCalendar:x=>x.events.push(event("Consulta — Luísa")),
    pilotLateCopy:x=>x.plan[8]+="!",
    pilotLateVersion:x=>x.crm[22]=5,
    pilotLateSource:x=>x.op[20]="stale",
    pilotDisabled:x=>x.props.RETOMADAS_PILOTO_ATIVO="false",
    pilotRepeated:x=>x.queue.push([...x.plan]),
    otherLinked: x=>{x.events.push(event("Consulta","Reserva operacional vinculada"));x.consultations.push({1:"+5511999990002",53:"two",54:"event",64:"unrelated"})},
    takeover:x=>x.human.push({2:phone}),
    commitment:x=>x.commitments.push({11:"op-1",7:"Pendente"}),
    appointment:x=>x.consultations.push({1:phone}),
    opportunity:x=>x.consultations.push({64:"op-1"}),
    choice:x=>x.choices.push({2:phone}),
    otherProfessional:x=>x.daniel.push({1:phone}),
    ambiguous:x=>x.leads.push(x.lead.slice()),
    switched:x=>x.lead[41]="daniel",
    suspension:x=>x.lead[28]=true,
    optOut:x=>x.lead[25]=true,
    botOff:x=>x.lead[26]=true,
    scheduled:x=>x.lead[29]=new Clock(),
    reassigned:x=>x.crm[9]="human_team",
    version:x=>x.crm[22]=x.lead[42]=5,
    crmClosed:x=>x.crm[6]="closed",
    changedEvent:x=>x.crm[21]="other",
    stale:x=>x.plan[12]=new Clock(+now-91000),
    cancelled:x=>x.plan[10]="Cancelada",
    repeated:x=>x.queue.push(x.plan.slice()),
    changedText:x=>x.plan[8]=body+" Outra frase.",
    changedReply:x=>x.messages[1][5]=output+"!",
    changedLead:x=>x.lead[16]="novo contexto",
    latest:x=>x.messages.push({...x.messages[0],2:new Clock(),3:"new"}),
    wrongAuthor:x=>x.messages[1][10]="equipe_humana",
    eventMismatch:x=>x.messages[1][4]="other:bruna",
    calendar:x=>x.events.push(event("Consulta","(11) 99999-0001")),
    nameOnly:x=>x.events.push(event("Consulta — Luísa")),
    unbound:x=>x.events.push(event("Consulta","Reserva operacional vinculada")),
    newReservation:x=>x.events.push(event("Sala reservada","",new Clock())),
    calendarDown:x=>x.offline=true,
    missingTable:x=>x.missing=true,
    disabled:x=>x.disabled=true,
    wrongRevision:x=>x.revision[0]="wrong",
    expired:x=>x.expired=true,
    sourceTimeout:x=>x.timeout=true,
    latePatient:x=>x.newPatient=true,
    lateTeam:x=>x.team=true,
    frozenReceipt:x=>x.frozen=true,
  };
  for (const [kind,mutate] of Object.entries(cases)) await t.test(kind,async()=>{
    const at = new Clock(+now-7*3600000);
    const lead = Array(56).fill("");
    Object.assign(lead,{2:phone,4:"Novo",25:false,26:false,28:false,40:"op-1",41:"amanda",42:4,43:"evt",
      44:"open",48:"new_lead",49:"bruna",50:"patient",51:"resolved",55:"Luísa"});
    const crm=["op-1",phone,"","amanda","Google Ads - Conversões",2,"open","Novo","new_lead","bruna","patient"];
    Object.assign(crm,{21:"evt",22:4});
    const plan=["plan",at,phone,"out",1,"","Novo","",body,"Automático","Enviando",new Clock(),new Clock(),"","","","",false];
    const messages = [
      [phone,"IN",at,"in","evt",input,2,"op-1","amanda","Google Ads - Conversões","paciente","","text"],
      [phone,"OUT",new Clock(+at+60000),"out","evt:bruna",output,2,"op-1","amanda","Google Ads - Conversões","bruna","","text"],
    ];
    const revision=["op-1","4","evt"];
    const payload={planId:"plan",body,patientPhone:phone,sourceRevision:revision,followupStage:1,
      contextAnchorMessageId:"out",leadContext:{status:"Novo"},
      recentConversation:messages.map(m=>({direction:m[1],at:m[2].toISOString(),messageId:m[3],text:m[5]}))};
    const x={lead,crm,plan,messages,revision,leads:[lead],queue:[plan],events:[],human:[],choices:[],consultations:[],commitments:[],daniel:[]};
    const rows={
      "_WHATSAPP_RETOMADAS":x.queue,"Google Ads - Conversões":x.leads,"_CRM_OPORTUNIDADES":[crm],
      "Leads Dr. Daniel":x.daniel,"_WHATSAPP_MENSAGENS":messages,"_WHATSAPP_COMPROMISSOS":x.commitments,
      "_AGENDAMENTOS_PENDENTES":x.choices,"_WHATSAPP_ATENDIMENTO_HUMANO":x.human,"Consultas":x.consultations,
    };
    const headers={
      "_WHATSAPP_RETOMADAS":{0:"Chave diária",2:"Telefone",3:"Message ID",10:"Status do envio",17:"Template automático seguro"},
      "Google Ads - Conversões":{2:"Telefone (E.164)",4:"Situação do lead",16:"Observação administrativa",17:"Planejamento Individual",
        25:"Nunca retomar",26:"Nunca responder com robô",28:"Suspender retomada automática",29:"Data da consulta",
        30:"Horário da consulta",40:"Opportunity ID",41:"Profissional responsável",42:"Versão da oportunidade",43:"Último Event ID",
        44:"Status operacional",48:"Relacionamento",49:"Responsável atual",50:"Aguardando ação de",51:"Status de roteamento",55:"Nome"},
      "Leads Dr. Daniel":{1:"Telefone (E.164)",2:"Nunca responder com robô"},
      "_CRM_OPORTUNIDADES":{0:"Opportunity ID",1:"Telefone (E.164)",3:"Profissional",5:"Linha visível",6:"Estado",7:"Fase",
        9:"Responsável atual",10:"Aguardando ação de",21:"Último Event ID",22:"Versão",25:"Encerrado em"},
      "_WHATSAPP_MENSAGENS":{0:"Telefone",1:"Direção",2:"Data e hora",3:"Message ID",4:"Event ID",5:"Texto",
        7:"Opportunity ID",8:"Profissional",10:"Origem",12:"Tipo de mensagem"},
      "_WHATSAPP_COMPROMISSOS":{1:"Telefone",7:"Status",11:"Opportunity ID"},
      "_AGENDAMENTOS_PENDENTES":{1:"Opportunity ID",2:"Telefone"},
      "_WHATSAPP_ATENDIMENTO_HUMANO":{2:"Telefone",3:"Data e hora"},
      "Consultas":{1:"Telefone (E.164)",53:"ID da agenda Google",54:"ID do evento Google",64:"Opportunity ID"},
    };
    const scope=vm.createContext({Date:Clock,CONFIG:{spreadsheetId:"mock"},
      Utilities:{...context.Utilities,DigestAlgorithm:{SHA_256:"sha256"},Charset:{UTF_8:"utf8"},
        computeDigest:(algo,text)=>createHash(algo).update(text).digest(),base64EncodeWebSafe:b=>b.toString("base64url")},
      PropertiesService:{getScriptProperties:()=>({getProperties:()=>({}),getProperty:k=>k==="LIV_PAUSE_CONTACT"||x.disabled?"false":"true"})},
      SpreadsheetApp:{openById:()=>({getSheetByName:name=>x.missing?null:{
        getLastRow:()=>rows[name].length+1, getLastColumn:()=>60,
        getRange:(r)=>({getDisplayValues:()=>[Array.from({length:60},(_,i)=>headers[name][i]||"")],
          getValues:()=>r===2 ? rows[name] : [headers[name],...rows[name]]}),
      }})},
      CalendarApp:{getCalendarById:id=>id==="two"&&x.offline?null:{getEvents:()=>id==="two"?x.events:[]}},
      CONSULTAS_SYNC_CONFIG:{roomCalendars:{a:"one",b:"two"}},
    });
    vm.runInContext(contactPreferencesSource,scope);
    vm.runInContext(source,scope);
    // Assert the new upstream veto first. The matrix below isolates the
    // historical pilot's downstream guards, quotas and race conditions.
    assert.equal(scope.impedimentoAutomacaoRetomada_({owner:crm[9],expectedParty:crm[10]},plan[17]),"waiting_for_patient");
    scope.carregarDecisoesCanonicasCentral_=()=>({[phone]:{owner:"bruna",state:"open",professional:"amanda"}});
    if (!kind.startsWith("pilot")) scope.impedimentoAutomacaoRetomada_=()=>"";
    let checked=0,sends=0,state="",reason="";
    const pilot=kind.startsWith("pilot");
    let reviews=0;
    if (pilot) {
      const ears=kind==="pilotEars",neck=kind==="pilotNeck";
      const question=ears?"Olá! Tenho interesse em otoplastia em adultos com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.":
        "Olá! Gostaria de uma faixa geral de valores para "+(neck?"a cervicoplastia (lifting cervical)":"o lifting facial")+" como ponto de partida.";
      const reply=ears?(await import("../../netlify/functions/lib/patient-replies.mjs")).buildConsultationInformationReply({
        procedure:"otoplastia",introduceBruna:true,consultationNextStep:"offer_availability",conversionExperienceEnabled:true}):
        (await import("../../netlify/functions/lib/surgical-price-review.mjs")).buildSurgicalPriceSuggestedReply({
          procedure:neck?"lifting_cervical":"lifting_facial",currentText:question,directToPatient:true});
      messages[0][5]=payload.recentConversation[0].text=question;
      messages[1][5]=payload.recentConversation[1].text=reply;
      x.op=["e","evt","op-1","automatic_reply_sent","bruna","","completed","","","amanda","","","standard_reply","",
        ears?"AMANDA-CONSULTA-INFO-01":"LIFTING-PRICE-RANGE-01","low","passed","","","","snapshot"];
      rows._WHATSAPP_OPERACAO_EVENTOS=[x.op];
      headers._WHATSAPP_OPERACAO_EVENTOS={1:"Parent Event ID",2:"Opportunity ID",14:"Reply code",15:"Risco",
        16:"Resultado do gate",20:"Snapshot de conhecimento"};
      x.props={RETOMADAS_AUTOMATICAS_ATIVAS:"true",RETOMADAS_PILOTO_ATIVO:"true",
        RETOMADAS_PILOTO_INICIO:new Clock(+at-60000).toISOString(),BRUNA_KB_SNAPSHOT:"snapshot",LEADS_INGEST_SECRET:"test",
        RETOMADAS_RECIBOS_PILOTO_V1:JSON.stringify({v:1,origem:"ycloud",fase:1,pausa:"",casos:[]})};
      scope.PropertiesService.getScriptProperties=()=>({getProperties:()=>x.props,getProperty:k=>x.props[k],setProperty:(k,v)=>x.props[k]=v});
      scope.Utilities.computeHmacSha256Signature=(s,k)=>createHmac("sha256",k).update(s).digest();
      plan[0]=[scope.formatarDataRetomadas_(at,"yyyy-MM-dd"),phone,"out",1].join("|");
      plan[10]="Programada";plan[12]="";plan[8]="Ficou alguma dúvida?";
      const prep={indice:0,telefone:phone,ancora:"out",hora:plan[11],texto:plan[8],revisao:revision};
      const propose=()=>scope.conferirFontesRetomada_({planId:plan[0]},prep);
      plan[10]="Cancelada";assert.equal(propose().ok,false);
      plan[10]="Programada";
      assert.equal(propose().error,"waiting_for_patient");
      scope.impedimentoAutomacaoRetomada_=()=>"";
      const proposed=propose();
      assert.ok(proposed.ok,kind+" "+proposed.error);
      assert.equal(JSON.parse(x.props.RETOMADAS_RECIBOS_PILOTO_V1).casos.length,0);
      const original=plan[0];
      const sheet={getLastRow:()=>2,getRange:(row,col,count,width)=>({
        getValues:()=>[plan.slice(col-1,col-1+width)],
        setValues:([v])=>plan.splice(col-1,width,...v),
        setValue:v=>{plan[col-1]=v},
      })};
      const log=[];
      scope.SpreadsheetApp.flush=()=>{};
      Object.assign(scope,{
        garantirEstruturaPreferenciasContato_:()=>{},
        obterPlanilhaControleRetomadas_:()=>sheet,
        carregarLeadsRetomadas_:()=>({[phone]:{status:"Novo",revisaoRetomada:revision}}),
        carregarConversasRetomadas_:()=>({[phone]:messages.map(m=>({direcao:m[1],dataHora:m[2],messageId:m[3],texto:m[5]}))}),
        carregarAtendimentosHumanosRetomadas_:()=>({}),
        enviarRetomadaAutomatica_:pedido=>{
          Object.assign(payload,pedido);
          log.push("transport");
          throw Error("stop_at_transport");
        },
      });
      const lock={releaseLock:()=>log.push("unlock"),tryLock:()=>{log.push("lock");return true}};
      const process=()=>scope.processarRetomadasAutomaticasInterno_(new Clock(),"test",scope.PropertiesService.getScriptProperties(),[],lock);
      assert.throws(process,/stop_at_transport/);
      assert.deepEqual(log,["unlock","transport","lock"]);
      assert.equal(plan[0],proposed.planId);
      assert.equal(plan[8],proposed.sugestao);
      assert.equal(plan[10],"Enviando");
      assert.equal(process().sent,0);
      assert.ok(scope.obterChavesRetomadasEnviadas_(sheet,original.split("|")[0]).has(original));
    } else mutate(x);
    const req=()=>new Request("https://test.invalid",{method:"POST",headers:{"x-liv-secret":"test"},body:JSON.stringify(payload)});
    const opts={
      env:{GOOGLE_SHEETS_WEBHOOK_SECRET:"test",WHATSAPP_AUTOMATION_MODE:"active",WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED:"true",YCLOUD_API_KEY:"test"},
      clock:()=>now,getBusinessNumberImpl:async()=>"+5511000000000",appendConversationTurnImpl:async()=>({}),
      getStoreImpl:()=>({setJSON:async(k,v,o)=>{if(o.onlyIfNew&&state)return {modified:false};state=v.status;return {modified:true}}}),
      readMarker:async()=>({found:true,status:"completed",eventId:checked&&x.newPatient?"new":"evt",markedAt:at.toISOString()}),
      noHuman:async()=>!x.team,
      checkSheets:async(action,{followup})=>{
        checked++;
        if(action!=="validate_followup_send"||x.timeout)return {status:"failed"};
        const data=scope.conferirRetomadaAntesDoEnvio_(followup);
        reason=data.error;
        if(x.expired)data.checkedAt=new Date(+now-6000).toISOString();
        if(x.frozen)data.signature="wrong";
        return {status:"completed",data};
      },
      reviewScheduledFollowupContextImpl:async()=>{reviews++;if(pilot)mutate(x);return {status:"completed",allowed:true}},
      sendYCloudPatientTextImpl:async()=>{sends++;const hash="sha256:"+"a".repeat(64);return {status:"completed",
        externalId:"liv-reply-scheduled-followup-"+payload.planId,ycloudIdKey:hash,providerMessageKey:hash}},
    };
    const result=await handleScheduledFollowup(req(),opts);
    const expected=["clear","otherLinked","pilotFace","pilotNeck","pilotEars"].includes(kind);
    if(pilot){
      assert.equal(reviews,1);
      assert.equal(JSON.parse(x.props.RETOMADAS_RECIBOS_PILOTO_V1).casos.length,Number(expected),kind+" "+reason);
    }
    // O Netlify de 8c302dac consulta a Central uma vez por tentativa.
    assert.equal(checked,1,kind);
    assert.equal(result.status===200,expected,kind+" "+reason);
    assert.equal(state,expected?"accepted":"blocked");
    assert.equal((await handleScheduledFollowup(req(),opts)).status,409);
    assert.equal(sends,Number(expected));
    assert.equal(checked,1);
  });
});

test("quota uses Sao Paulo dates, manual promotion, one then three per day, ten total",()=>{
  const s={v:1,fase:1,pausa:"",casos:[]};
  const key=i=>String(i).padStart(43,"0");
  const move=(tipo,i,day,extra={})=>context.transicaoPilotoRetomada_(s,
    {tipo,chave:key(i),...extra},new Date("2026-12-"+day+"T12:00:00-03:00"));
  const add=(i,d)=>{
    assert.equal(move("reservar",i,d),"reserved");
    assert.equal(move("concluir",i,d,{confirmado:true}),"confirmed");
  };
  add(1,13);
  assert.equal(move("reservar",1,14),"replay");
  assert.equal(context.transicaoPilotoRetomada_(s,{tipo:"reservar",chave:key(2)},new Date("2026-12-14T02:59:59Z")),"daily_limit");
  add(2,14); add(3,15);
  assert.equal(move("reservar",4,16),"review_required");
  assert.equal(move("revisao",3,15,{aprovado:true,ultimaChave:key(2)}),"review_required");
  assert.equal(move("revisao",3,15,{aprovado:true,ultimaChave:key(3)}),"reviewed");
  assert.equal(move("reservar",4,15),"daily_limit");
  add(4,16);add(5,16);add(6,16);
  assert.equal(move("reservar",7,16),"daily_limit");
  add(7,17);add(8,17);add(9,17);add(10,18);
  assert.equal(move("reservar",11,19),"complete");
  assert.equal(s.casos.length,10);
});

test("an open reservation or a failure blocks the next day and cannot self-resume",()=>{
  for(const motivo of ["timeout","uncertain","duplicate","context_changed","team","failed","unknown","lost"]){
    const s={v:1,fase:1,pausa:"",casos:[]};
    const run=(tipo,day,extra={})=>context.transicaoPilotoRetomada_(s,
      {tipo,chave:String(day).padStart(43,"a"),...extra},new Date("2026-12-"+day+"T15:00:00Z"));
    assert.equal(run("reservar",13),"reserved");
    assert.equal(run("reservar",14),"pending");
    assert.equal(run(motivo==="lost"?"concluir":"falha",14,{motivo,confirmado:true}),"paused");
    assert.equal(run("reservar",15),"paused");
    assert.equal(run("revisao",16,{aprovado:true}),"paused");
    assert.equal(s.casos.length,1);
  }
});

test("shadow quota serializes overlapping triggers, persists on restart and never stores contact details",async()=>{
  const {createHmac}=await import("node:crypto");
  let raw=null,busy=false,writes=0,overlap,failAt=0;
  const now=new Date("2026-12-13T15:30:00Z");
  const a={telefone:"5511000011111",ancora:"out-123"},b={telefone:"5511000022222",ancora:"out-234"};
  const run=items=>{
    const scope=vm.createContext({Date,Utilities:{...context.Utilities,
      computeHmacSha256Signature:(text,key)=>createHmac("sha256",key).update(text).digest(),
      base64EncodeWebSafe:v=>v.toString("base64url")},
      LockService:{getScriptLock:()=>({tryLock:()=>busy?false:(busy=true),releaseLock:()=>busy=false})},
      PropertiesService:{getScriptProperties:()=>({
        getProperty:k=>k==="RETOMADAS_COTA_SOMBRA_V1"?raw:"synthetic",
        setProperty:(k,v)=>{assert.equal(k,"RETOMADAS_COTA_SOMBRA_V1");overlap=run([b]).status;writes++;if(writes===failAt)throw Error("write_failed");raw=v},
      })}});
    vm.runInContext(source,scope);
    return scope.simularCotaRetomadas_(items,now);
  };
  assert.equal(run([a,b]).contagem.daily_limit,1);
  assert.equal(overlap,"busy");
  assert.equal(run([a]).contagem.replay,1);
  assert.equal(run([b]).total,1);
  assert.equal(writes,2);
  assert.doesNotMatch(raw,/55110000|out-123|synthetic/);
  raw=null;
  failAt=4;
  assert.equal(run([a]).status,"paused");
  assert.equal(JSON.parse(raw).pausa,"uncertain");
  assert.equal(run([b]).contagem.paused,1);
  raw="{}";
  assert.throws(()=>run([b]),/invalid_pilot_state/);
  assert.equal(busy,false);
  assert.equal(writes,5);
});

function careSheet(sheet) {
  const [header,...rows] = sheet.getDataRange().getValues();
  const tab = {getLastRow:()=>1,getLastColumn:()=>2,getRange:()=>({getDisplayValues:()=>[["Telefone (E.164)","Nunca responder com robô"]]})};
  const cols = ["ID da consulta","Canal preferido","Consentimento para contato"].filter(k=>!header.includes(k));
  context.PropertiesService = {getScriptProperties:()=>({getProperty:()=>null,getProperties:()=>({})})};
  return {...sheet,getParent:()=>({getSheetByName:()=>tab}), getDataRange:()=>({getValues:()=>[
    [...header,...cols], ...rows.map((r,i)=>[...r,...cols.map(c=>c==="ID da consulta"?"id-"+i:c==="Canal preferido"?"WhatsApp":"Sim")])
  ]})};
}

import { commercialFollowupVeto } from "../../netlify/functions/lib/scheduled-followup-context-review.mjs";

test("retomadas · Central e endpoint respeitam o mesmo impedimento comercial",()=>{
  for (const [direction,text,expected] of [
    ["IN","Já agendei a consulta com a Dra. Amanda.","patient_closed"],
    ["IN","Já marquei pelo site.","patient_closed"],
    ["IN","Oi! Já agendei. Qual o endereço?","patient_closed"],
    ["OUT","Sua consulta está confirmada para segunda às 10h.","patient_closed"],
    ["IN","Prefiro pausar. Eu mesma volto quando quiser.","patient_decision_pause"],
    ["IN","Não quero marcar agora.","patient_decision_pause"],
    ["IN","Por enquanto, eu preferia não receber novos lembretes. Se eu decidir, escrevo para vocês.","patient_decision_pause"],
    ["IN","Não quero mais receber lembretes.","patient_decision_pause"],
    ["OUT","Prefiro não receber lembretes.",""],
    ["IN","Eu gostaria de receber novos lembretes.",""],
    ["IN","Não recebi o lembrete da consulta.",""],
    ["OUT","Olá! Pedi à equipe da Dra. Amanda que confira a agenda para segunda às 10h.","human_commitment_pending"],
    ["OUT","Pedi à equipe que confira a disponibilidade para sexta.","human_commitment_pending"],
    ["IN","Ainda não marquei a consulta.",""],
    ["IN","Já marquei a viagem para São Paulo.",""],
    ["IN","A consulta está marcada?",""],
    ["IN","Como faço para marcar uma consulta?",""],
    ["OUT","Se quiser, posso conferir a agenda.",""],
  ]) {
    const turns=[{direction,text},{direction:"IN",text:"Ok, obrigada! 🙏"}];
    const messages=turns.map(m=>({direcao:m.direction,texto:m.text}));
    assert.equal(context.bloqueioRetomadaComercial_(messages,null,null,""),expected,text);
    assert.equal(commercialFollowupVeto(turns),expected,text);
  }
  for (const status of ["Consulta agendada","Consulta confirmada","Consulta marcada","appointment_scheduled","Consulta realizada"]) {
    assert.ok(context.statusRetomadaEncerrado_(status));
    assert.equal(commercialFollowupVeto([],status),"patient_closed");
  }
  assert.equal(context.falhaRetomadaTerminal_("semantic_context_review_required:contact_refused"),true);
});

test("retomadas · pausa pode terminar com novo pedido, recusa de contato não",()=>{
  const request={direcao:"IN",texto:"Agora quero agendar para segunda."};
  for(const [texto,expected] of [["Prefiro pausar.",""],["Não me mandem mais mensagens.","contact_refused"]]){
    const messages=[{direcao:"IN",texto},request];
    assert.equal(context.bloqueioRetomadaComercial_(messages,null,null,""),expected);
    assert.equal(commercialFollowupVeto(messages.map(m=>({direction:m.direcao,text:m.texto}))),expected);
  }
});

function rascunhoDuvida(texto, numero=1, extra={}) {
  return context.textoPorDuvidaRetomada_({
    etapa:{numero},lead:{nome:"Marina"},sugestao:"Texto anterior",...extra,
  },[{direcao:"IN",texto:"Qual o valor do lifting facial?"},
    {direcao:"IN",texto},{direcao:"IN",texto:"Obrigada!"},
    {direcao:"OUT",texto:"Quer agendar uma consulta?"}]);
}

for (const [texto,abertura,final] of [
  ["Qual o valor da consulta para mastopexia?",/valor da consulta/,/valor da consulta/],
  ["Quanto custa a cirurgia?",/despesas entram/,/orçamento da cirurgia/],
  ["Achei caro.",/planejamento/,/esclarecer os custos/],
  ["Como posso parcelar?",/formas de pagamento/,/formas de pagamento/],
  ["Quais os horários?",/dia ou período/,/disponibilidade/],
  ["Só consigo às 10h30.",/período que você indicou/,/disponibilidade/],
  ["Tenho medo da anestesia.",/esclarecer primeiro/,/organizar suas perguntas/],
  ["Tenho receio de ficar artificial.",/preservar/,/manter como está/],
  ["Quando posso voltar ao trabalho?",/atividade da sua rotina/,/recuperação/],
]) test("texto da retomada · "+texto,()=>{
  const primeira=rascunhoDuvida(texto);
  const segunda=rascunhoDuvida(texto,2);
  assert.match(primeira,abertura);
  assert.match(segunda,final);
  assert.equal(primeira.split("?").length,2);
  assert.doesNotMatch(segunda,/\?/);
  assert.match(segunda,/à vontade/);
  for(const mensagem of [primeira,segunda]){
    assert.match(mensagem,/^Oi, Marina!/);
    assert.doesNotMatch(mensagem,/R\$|10h|vagas?|garant|desconto|última chance|https?:|reservad|confirmad/i);
  }
  if (/consulta/.test(texto)) assert.doesNotMatch(primeira+segunda,/orçamento|cirurgia/i);
});

test("texto da retomada · não inventa objeção, nome ou permissão",()=>{
  for(const texto of ["Quero conhecer a clínica.","Não tenho medo da cirurgia.","Só consigo pagar à vista.","Qual o horário de funcionamento?","Quanto custa a cirurgia? Ref. G26F01-lifting","Não quero agendar agora."])
    assert.equal(rascunhoDuvida(texto),"Texto anterior");
  assert.equal(rascunhoDuvida("Tenho medo da cirurgia.",1,{templateAutomaticoElegivel:true}),"Texto anterior");
  assert.equal(rascunhoDuvida("Quais os horários?",1,{sugestao:""}),"");
  assert.match(rascunhoDuvida("Quanto custa a consulta?",1,{lead:{nome:"Marketing"}}),/^Olá!/);
});

test("texto da retomada · último assunto supera preço antigo e respeita os vetos",()=>{
  const candidato=(pedido,saida="O que você gostaria de entender primeiro?")=>context.criarCandidatoRetomada_(
    "+5511999999999",{status:"Novo",nome:"Marina"},
    ["Quanto custa o lifting facial?",pedido,saida].map((texto,i)=>({
      texto,direcao:i===2?"OUT":"IN",messageId:"teste-"+i,dataHora:new Date("2026-08-20T10:0"+i+":00-03:00")
    })),new Date("2026-08-21T10:30:00-03:00"),"2026-08-21");
  const pedido="Tenho medo da anestesia.";
  const v=candidato(pedido);
  assert.match(v.sugestao,/esclarecer primeiro/);
  assert.doesNotMatch(v.sugestao,/preço|valor|agendar/);
  assert.equal(context.responsavelRetomada_(v),"equipe");
  assert.equal(candidato(pedido,v.sugestao),null);
  for(const texto of ["Não me enviem mais mensagens.","Já agendei a consulta.","Prefiro pausar.","Vou pensar com calma."])
    assert.equal(candidato(texto),null,texto);
});

test("texto da retomada · endereço após preço da consulta não vira orçamento cirúrgico",()=>{
  const texto=rascunhoDuvida("Qual o endereço?",2,{contextoValorConsulta:true,contextoLocalAtendimento:true});
  assert.match(texto,/valor da consulta e o endereço da Clínica LIV/);
  assert.doesNotMatch(texto,/cirurgia|orçamento|agendar/);
});
