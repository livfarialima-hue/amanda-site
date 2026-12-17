import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";
import {
  buildLiftingFacialInformationReply,
} from "../../netlify/functions/lib/lifting-information.mjs";

const source = fs.readFileSync(
  new URL("./CentralAtendimento.gs", import.meta.url),
  "utf8",
);

function loadContext() {
  const context = {
    console,
    Date,
    Number,
    Object,
    Set,
    Array,
    String,
    Math,
    JSON,
    Utilities: {
      formatDate(date, _timezone, format) {
        const parts = {
          yyyy: String(date.getFullYear()),
          MM: String(date.getMonth() + 1).padStart(2, "0"),
          dd: String(date.getDate()).padStart(2, "0"),
          H: String(date.getHours()),
          m: String(date.getMinutes()),
        };
        if (format === "yyyy-MM-dd") {
          return `${parts.yyyy}-${parts.MM}-${parts.dd}`;
        }
        if (format === "H") return parts.H;
        if (format === "m") return parts.m;
        return `${parts.yyyy}-${parts.MM}-${parts.dd}`;
      },
    },
  };
  vm.createContext(context);
  vm.runInContext(source, context, {
    filename: "CentralAtendimento.gs",
  });
  return context;
}

// Synthetic incidents: no names, phones or messages from the exports.
function canonicalDecision(overrides = {}) {
  return { phone: "+5511999999999", opportunityId: "synthetic-op", professional: "amanda",
    state: "open", stage: "Qualificado", relationship: "engaged_lead", owner: "human_team",
    expectedParty: "clinic", summary: "Pergunta administrativa pendente.",
    nextAction: "Informar o valor da consulta.", updatedAt: new Date("2026-09-14T12:00:00Z"),
    version: 4, ...overrides };
}

test("canonical clinic obligation survives an outgoing farewell and old waiting control", () => {
  const c = loadContext(); const phone = "+5511999999999";
  const items = { [phone]: c.criarItemCentral_({ phone, queue: "Aguardando paciente",
    owner: "Bruna/bot", mode: "Silêncio", nextAction: "Aguardar iniciativa da paciente",
    sourceKey: "conversation:farewell" }) };
  c.projetarDecisoesCanonicasCentral_(items, { [phone]: canonicalDecision() }, {}, {}, {}, new Date("2026-09-14T13:00:00Z"));
  const item = Object.values(items)[0];
  assert.equal(item.queue, "Resposta agora");
  assert.equal(item.owner, "Equipe");
  assert.match(item.nextAction, /valor da consulta/);
  assert.equal(item.approvalBrunaEligible, false);
  const controlled = c.aplicarControleCentral_(item, { [item.sourceKey]: { status: "Aguardando paciente", owner: "Bruna/bot", finalMessageDefined: true, finalMessage: "Texto antigo" } }, new Date());
  assert.equal(controlled.queue, "Resposta agora");
  assert.equal(controlled.owner, "Equipe");
  assert.notEqual(controlled.finalMessage, "Texto antigo");
});

test("canonical refusal removes stale price draft without touching a care item", () => {
  const c = loadContext(); const phone = "+5511999999999";
  const items = { [phone]: c.criarItemCentral_({ phone, queue: "Resposta agora", suggestion: "Vou confirmar valores", source: "WhatsApp — mensagem recebida" }) };
  const decision = canonicalDecision({ stage: "Não qualificado", relationship: "unknown", expectedParty: "patient", nextAction: "Encerrar oportunidade por preço; sem nova ação comercial." });
  c.projetarDecisoesCanonicasCentral_(items, { [phone]: decision }, {}, {}, {}, new Date());
  assert.equal(items[phone].mode, "Silêncio");
  assert.equal(items[phone].suggestion, "");
  assert.equal(items[phone].approvalBrunaEligible, false);
  const care = c.criarItemCentral_({ phone, queue: "Ação manual hoje", sourceKey: "care:synthetic", nextAction: "Conferir documento da consulta", source: "Cuidado programado" });
  const protectedItems = { [phone]: care };
  c.projetarDecisoesCanonicasCentral_(protectedItems, { [phone]: decision }, {}, {}, {}, new Date());
  assert.equal(protectedItems[phone].nextAction, "Conferir documento da consulta");
});

test("newer message and ambiguous identity require human review of the current conversation", () => {
  const c = loadContext(); const phone = "+5511999999999";
  for (const ambiguous of [false, true]) {
    const items = {};
    c.projetarDecisoesCanonicasCentral_(items, { [phone]: canonicalDecision({ ambiguous }) },
      { [phone]: [{ dataHora: new Date("2026-09-14T12:30:00Z"), direcao: "IN", texto: "Quero conversar novamente" }] }, {}, {}, new Date("2026-09-14T13:00:00Z"));
    assert.equal(Object.values(items)[0].owner, "Equipe");
    assert.match(Object.values(items)[0].nextAction, /Revisar/);
    assert.equal(Object.values(items)[0].suggestion, "");
  }
});

test("canonical commitment is visible even without a conversation waiting row", () => {
  const c = loadContext(); const phone = "+5511999999999"; const items = {};
  c.projetarDecisoesCanonicasCentral_(items, { [phone]: canonicalDecision({ nextAction: "Retomar em 14/09/2026 para esclarecer a consulta." }) }, {}, {}, {}, new Date("2026-09-14T13:00:00Z"));
  assert.match(items[phone].nextAction, /Retomar em 14\/09\/2026/);
  assert.equal(items[phone].owner, "Equipe");
  assert.equal(items[phone].approvalBrunaEligible, false);
});

test("missing canonical headers cannot silently restore a stale commercial draft", () => {
  const c = loadContext(), phone = "+5511999999999";
  const conversations = { [phone]: [{ texto: "Mensagem atual", dataHora: new Date() }] };
  const decisions = c.carregarDecisoesCanonicasCentral_({ getSheetByName: () => null }, conversations);
  const items = { [phone]: c.criarItemCentral_({ phone, suggestion: "Preço antigo", sourceKey: "conversation:old" }) };
  c.projetarDecisoesCanonicasCentral_(items, decisions, conversations, {}, {}, new Date());
  assert.equal(items[phone].suggestion, "");
  assert.equal(items[phone].approvalBrunaEligible, false);
  assert.equal(items[phone].owner, "Equipe");
});

test("a dated human return keeps its deadline and remains a manual task", () => {
  const c = loadContext(), phone = "+5511999999999";
  const dueAt = new Date("2026-09-21T21:00:00Z");
  const item = c.criarItemCentral_({ phone, queue: "Consultas e cuidados", dueAt,
    sourceKey: "commitment:synthetic", source: "Compromisso humano", mode: "Manual", nextAction: "Retorno combinado" });
  const items = { [phone]: item };
  c.projetarDecisoesCanonicasCentral_(items, { [phone]: canonicalDecision({ nextAction: "Retornar na próxima segunda" }) },
    {}, {}, {}, new Date("2026-09-14T13:00:00Z"));
  assert.equal(Object.keys(items).length, 1);
  assert.equal(items[phone].dueAt.toISOString(), dueAt.toISOString());
  assert.equal(items[phone].approvalBrunaEligible, false);
});

test("Central menu exposes diagnosis and the emergency off switch", () => {
  assert.match(
    source,
    /Diagnosticar retomadas automáticas[\s\S]*mostrarDiagnosticoRetomadasAutomaticas/,
  );
  assert.match(
    source,
    /Desativar retomadas automáticas \(emergência\)[\s\S]*desativarRetomadasAutomaticasPorModeloPelaCentral/,
  );
  assert.match(
    source,
    /Conversas anteriores à ativação nunca entram retroativamente/,
  );
  assert.match(
    source,
    /preserva a fila, o histórico e as retomadas humanas/,
  );
});

test("prioritizes overdue commitments over other queues", () => {
  const context = loadContext();
  const overdue = context.criarItemCentral_({
    queue: "Pendência vencida",
    phone: "+5511999999999",
    nextAction: "Confirmar orçamento",
  });
  const reply = context.criarItemCentral_({
    queue: "Resposta agora",
    phone: "+5511999999999",
    nextAction: "Responder mensagem",
  });
  const items = {};

  context.adicionarItemCentral_(items, reply);
  context.adicionarItemCentral_(items, overdue);

  assert.equal(
    items["+5511999999999"].queue,
    "Pendência vencida",
  );
  assert.match(
    items["+5511999999999"].context,
    /Também previsto: Responder mensagem/,
  );
});

test("normalizes every automatic Bruna label to the panel vocabulary", () => {
  const context = loadContext();

  assert.equal(
    context.normalizarResponsavelCentral_("Bruna/automação"),
    "Bruna/bot",
  );
  assert.equal(
    context.criarItemCentral_({
      queue: "Consultas e cuidados",
      phone: "+5511999999999",
      owner: "Bruna/automação",
    }).owner,
    "Bruna/bot",
  );
  assert.equal(
    context.normalizarResponsavelCentral_("responsável desconhecido"),
    "Equipe",
  );
});

test("price questions create a direct operational suggestion", () => {
  const context = loadContext();
  const suggestion = context.sugerirRespostaCentral_(
    "Qual é o valor da cirurgia?",
    "Marina Silva",
    "new_lead",
  );

  assert.match(suggestion, /^Oi, Marina!/);
  assert.match(suggestion, /confirmar a faixa atual/i);
  assert.equal(
    context.proximaAcaoRespostaCentral_(
      "Quanto custa o procedimento?",
    ),
    "Confirmar faixa de valor e responder",
  );
});

test("the Brenda minilifting question has the same approved answer in the bot and the Central", () => {
  const context = loadContext();
  const message =
    "Sei que tem o lifting e o mini lifting, qual a diferença de ambos";
  const centralSuggestion = context.sugerirRespostaCentral_(
    message,
    "Brenda Rebecca",
    "new_lead",
  );
  const botReply = buildLiftingFacialInformationReply({
    text: message,
    procedure: "lifting_facial",
    patientName: "Brenda Rebecca",
  });

  assert.equal(centralSuggestion, botReply);
  assert.match(centralSuggestion, /principal diferença está na extensão/i);
  assert.match(centralSuggestion, /como essa escolha é feita na consulta\?/i);
});

test("the Central uses a matching open internal review draft", () => {
  const context = loadContext();
  const phone = "+5511999999999";
  const message = "Quero entender a diferença entre as duas técnicas";
  const receivedAt = new Date("2026-08-20T12:19:00-03:00");
  const suggestion =
    "As técnicas têm extensões diferentes; a escolha é individualizada na avaliação.";
  const row = [
    "Resposta",
    "Alta",
    new Date("2026-08-20T12:19:10-03:00"),
    "Paciente Teste",
    phone,
    "Assunto: comparação\nPergunta da paciente: " + message,
    suggestion,
    "low",
    "Aberta",
    "",
    "",
    "unknown-response:evt-synthetic",
    new Date("2026-08-20T12:19:10-03:00"),
  ];
  const sheet = {
    getLastRow: () => 2,
    getRange: () => ({ getValues: () => [row] }),
  };
  const drafts = context.carregarSugestoesRevisaoCentral_({
    getSheetByName: () => sheet,
  });

  assert.equal(
    context.selecionarSugestaoRevisaoCentral_(
      drafts,
      phone,
      message,
      receivedAt,
    ),
    suggestion,
  );
});

test("the generic Central fallback is explicitly not copy-ready", () => {
  const context = loadContext();
  const suggestion = context.sugerirRespostaCentral_(
    "Tenho uma dúvida diferente.",
    "Marina",
    "new_lead",
  );

  assert.match(suggestion, /^SEM SUGESTÃO PRONTA/);
  assert.doesNotMatch(suggestion, /^Oi, Marina!/);
});

test("scheduled and active-care relationships require human continuity", () => {
  const context = loadContext();

  assert.equal(
    context.relacionamentoExigeHumanoCentral_(
      "appointment_scheduled",
    ),
    true,
  );
  assert.equal(
    context.relacionamentoExigeHumanoCentral_("active_postop"),
    true,
  );
  assert.equal(
    context.relacionamentoExigeHumanoCentral_("new_lead"),
    false,
  );
});

test("a future defer moves the item to silent waiting", () => {
  const context = loadContext();
  const now = new Date("2026-07-30T12:00:00-03:00");
  const item = context.criarItemCentral_({
    queue: "Resposta agora",
    phone: "+5511999999999",
    sourceKey: "conversation:abc",
  });
  const result = context.aplicarControleCentral_(
    item,
    {
      "conversation:abc": {
        owner: "Daniel",
        status: "Suspenso",
        deferUntil: new Date("2026-08-03T10:00:00-03:00"),
        teamNote: "Paciente pediu contato na próxima semana",
        lastTeamActionAt: now,
      },
    },
    now,
  );

  assert.equal(result.queue, "Aguardando paciente");
  assert.equal(result.mode, "Silêncio");
  assert.equal(result.owner, "Daniel");
  assert.match(result.teamNote, /próxima semana/);
});

test("an expired defer returns the item to its generated operational status", () => {
  const context = loadContext();
  const now = new Date("2026-08-04T10:00:00-03:00");
  const item = context.criarItemCentral_({
    queue: "Resposta agora",
    phone: "+5511999999999",
    status: "Aberto",
    sourceKey: "conversation:abc",
  });
  const result = context.aplicarControleCentral_(
    item,
    {
      "conversation:abc": {
        status: "Suspenso",
        deferUntil: new Date("2026-08-03T10:00:00-03:00"),
        lastTeamActionAt: new Date("2026-07-30T12:00:00-03:00"),
      },
    },
    now,
  );

  assert.equal(result.queue, "Resposta agora");
  assert.equal(result.status, "Aberto");
});

test("completed items disappear after the configured visibility window", () => {
  const context = loadContext();
  const now = new Date("2026-07-30T15:00:00-03:00");
  const item = context.criarItemCentral_({
    queue: "Resposta agora",
    phone: "+5511999999999",
    sourceKey: "conversation:abc",
  });
  const result = context.aplicarControleCentral_(
    item,
    {
      "conversation:abc": {
        status: "Concluído",
        lastTeamActionAt: new Date(
          "2026-07-29T12:00:00-03:00",
        ),
      },
    },
    now,
  );

  assert.equal(result, null);
});

test("one patient remains one row even with several actions", () => {
  const context = loadContext();
  const items = {};

  context.adicionarItemCentral_(
    items,
    context.criarItemCentral_({
      queue: "Consultas e cuidados",
      phone: "5511999999999",
      nextAction: "Lembrete de consulta",
    }),
  );
  context.adicionarItemCentral_(
    items,
    context.criarItemCentral_({
      queue: "Ação manual hoje",
      phone: "+55 (11) 99999-9999",
      nextAction: "Confirmar documento",
    }),
  );

  assert.equal(Object.keys(items).length, 1);
  assert.equal(
    items["+5511999999999"].nextAction,
    "Confirmar documento",
  );
  assert.match(
    items["+5511999999999"].context,
    /Lembrete de consulta/,
  );
});

test("an active follow-up hides cancelled duplicates and stale waiting instructions", () => {
  const context = loadContext();
  const items = {};
  const phone = "+5511999999999";

  context.adicionarItemCentral_(
    items,
    context.criarItemCentral_({
      queue: "Aguardando paciente",
      phone,
      nextAction: "Aguardar resposta",
      source: "WhatsApp — aguardando retorno",
    }),
  );
  context.adicionarItemCentral_(
    items,
    context.criarItemCentral_({
      queue: "Cancelado recentemente",
      phone,
      nextAction: "Retomada cancelada",
      source: "Retomada de marketing",
    }),
  );
  context.adicionarItemCentral_(
    items,
    context.criarItemCentral_({
      queue: "Ação manual hoje",
      phone,
      nextAction: "Revisar e aprovar a retomada",
      source: "Retomada de marketing",
      context: "Contexto atual.",
    }),
  );

  assert.equal(
    items[phone].nextAction,
    "Revisar e aprovar a retomada",
  );
  assert.equal(items[phone].context, "Contexto atual.");
});

test("a later human response removes the patient from the answer-now queue", () => {
  const context = loadContext();
  const phone = "+5511999999999";
  const inboundAt = new Date("2026-07-30T11:00:00-03:00");
  const items = context.carregarRespostasPendentesCentral_(
    {
      [phone]: [{
        direcao: "IN",
        dataHora: inboundAt,
        messageId: "patient-message",
        texto: "Vocês têm horário amanhã?",
      }],
    },
    {},
    {},
    {
      [phone]: {
        dataHora: new Date("2026-07-30T11:05:00-03:00"),
        messageId: "human-message",
        texto: "Claro, vou verificar.",
      },
    },
    new Date("2026-07-30T11:10:00-03:00"),
  );

  assert.equal(items.length, 0);
});

test("acknowledgements, automated openers and solicitations do not create false work", () => {
  const context = loadContext();

  assert.equal(
    context.mensagemExigeRespostaCentral_("Que maravilha"),
    false,
  );
  assert.equal(
    context.mensagemExigeRespostaCentral_("Ok, brigadaa!"),
    false,
  );
  assert.equal(
    context.mensagemExigeRespostaCentral_(
      "Olá! Quero saber sobre lifting facial. Ref. M26F01W-C06H01",
    ),
    false,
  );
  assert.equal(
    context.mensagemExigeRespostaCentral_(
      "Estamos com uma oferta especial para a clínica.",
    ),
    false,
  );
  assert.equal(
    context.mensagemExigeRespostaCentral_(
      "Trabalho com gestão e otimização do Perfil da Empresa no Google para conquistar clientes.",
    ),
    false,
  );
  assert.equal(
    context.mensagemExigeRespostaCentral_(
      "Pode enviar a localização da clínica no Google Maps?",
    ),
    true,
  );
  assert.equal(
    context.mensagemExigeRespostaCentral_(
      "Qual é o valor do procedimento?",
    ),
    true,
  );
  assert.equal(
    context.mensagemExigeRespostaCentral_(
      "Ok. Obrigado. Vou falar com minha esposa.",
    ),
    false,
  );
  assert.equal(
    context.mensagemExigeRespostaCentral_(
      "Preciso falar com a doutora sobre o exame.",
    ),
    true,
  );
});

test("a patient who says she will decide later stays visible without creating an answer task", () => {
  const context = loadContext();
  const phone = "+5511999999999";
  const now = new Date("2026-08-23T12:00:00-03:00");
  const conversation = [{
    direcao: "IN",
    dataHora: new Date("2026-08-23T11:50:00-03:00"),
    messageId: "patient-pause",
    texto: "Ok. Obrigada. Vou falar com meu marido.",
  }];

  const replies = context.carregarRespostasPendentesCentral_(
    { [phone]: conversation },
    {},
    {},
    {},
    now,
  );
  const waiting = context.carregarAguardandoPacienteCentral_(
    { [phone]: conversation },
    { [phone]: { nome: "Marina Souza" } },
    {},
    {},
    now,
  );

  assert.equal(replies.length, 0);
  assert.equal(waiting.length, 1);
  assert.equal(waiting[0].queue, "Aguardando paciente");
  assert.equal(waiting[0].name, "Marina Souza");
  assert.equal(waiting[0].status, "Suspenso");
  assert.equal(waiting[0].mode, "Silêncio");
  assert.equal(waiting[0].nextAction, "Aguardar iniciativa da paciente");
});

test("answer-now only includes a recent message that still needs a reply", () => {
  const context = loadContext();
  const now = new Date("2026-07-30T14:00:00-03:00");
  const oldPhone = "+5511999999998";
  const currentPhone = "+5511999999999";
  const items = context.carregarRespostasPendentesCentral_(
    {
      [oldPhone]: [{
        direcao: "IN",
        dataHora: new Date("2026-07-28T12:00:00-03:00"),
        messageId: "old-question",
        texto: "Qual é o valor?",
      }],
      [currentPhone]: [{
        direcao: "IN",
        dataHora: new Date("2026-07-30T13:30:00-03:00"),
        messageId: "current-question",
        texto: "Qual é o valor?",
      }],
    },
    { [currentPhone]: { nome: "Marina Souza" } },
    {},
    {},
    now,
  );

  assert.equal(items.length, 1);
  assert.equal(items[0].phone, currentPhone);
  assert.equal(items[0].name, "Marina Souza");
});

test("marketing follow-up is not reused for an established patient", () => {
  const context = loadContext();

  assert.equal(
    context.relacionamentoPermiteRetomadaMarketingCentral_(
      "former_patient",
    ),
    false,
  );
  assert.equal(
    context.relacionamentoPermiteRetomadaMarketingCentral_(
      "consultation_completed",
    ),
    false,
  );
  assert.equal(
    context.relacionamentoPermiteRetomadaMarketingCentral_(
      "new_lead",
    ),
    true,
  );
});

test("local ISO dates keep the intended day in scheduled actions", () => {
  const context = loadContext();
  const time = new Date("2026-07-29T10:30:00-03:00");
  const combined = context.combinarDataHorarioCentral_(
    "2026-07-30",
    time,
  );

  assert.equal(
    combined.toISOString(),
    "2026-07-30T13:30:00.000Z",
  );
});

test("the central refresh passes the current Date to the follow-up loader", () => {
  const context = loadContext();
  const now = new Date("2026-07-30T14:00:00-03:00");
  let receivedNow = null;
  let cancellationRefreshAt = null;

  context.obterOuCriarPlanilhaCentral_ = () => ({});
  context.processarCancelamentosPendentesNaAtualizacaoCentral_ = (
    _spreadsheet,
    _sheet,
    currentDate,
  ) => {
    cancellationRefreshAt = currentDate;
    return {
      ok: true,
      selected: 0,
      cancelled: 0,
      skipped: 0,
      conflicts: [],
    };
  };
  context.carregarControlesCentral_ = () => ({});
  context.escreverCentralAtendimento_ = () => {};
  context.carregarRetomadasCentral_ = (
    _spreadsheet,
    _conversations,
    _leads,
    _profiles,
    currentDate,
  ) => {
    receivedNow = currentDate;
    return [];
  };

  const result = context.atualizarCentralAtendimentoInterno_(
    {
      getSheetByName() {
        return null;
      },
    },
    now,
  );

  assert.equal(receivedNow, now);
  assert.equal(cancellationRefreshAt, now);
  assert.equal(result.automaticCancellations.cancelled, 0);
  assert.equal(result.ok, true);
});

test("excludes Dr. Henrique appointments without hiding a referral", () => {
  const context = loadContext();
  const excluded = context.identificarTelefonesProfissionaisExternosCentral_({
    "+5511999990001": [
      {
        texto: "Agendamento confirmado. Data: 05/08/2026. Horário: 15h. Médico: Dr. Henrique Lane Staniak.",
      },
    ],
    "+5511999990002": [
      { texto: "O Dr. Henrique Staniak indicou a Dra. Amanda." },
    ],
  });

  assert.equal(excluded["+5511999990001"], true);
  assert.equal(excluded["+5511999990002"], undefined);
});

test("old commercial commitments are downgraded to silent exclusion review", () => {
  const context = loadContext();
  const phone = "+5511999990001";
  const createdAt = new Date("2026-08-03T14:20:00-03:00");
  const row = [
    "evt-commercial",
    phone,
    "human_review",
    "Revisar a solicitação e responder pelo WhatsApp.",
    "Amanda/equipe",
    createdAt,
    new Date("2026-08-03T18:20:00-03:00"),
    "Pendente",
    "",
    "WhatsApp — revisão humana",
  ];
  const sheet = {
    getLastRow: () => 2,
    getRange: () => ({ getValues: () => [row] }),
  };
  const items = context.carregarCompromissosCentral_(
    { getSheetByName: () => sheet },
    new Date("2026-08-14T12:00:00-03:00"),
    {},
    {
      [phone]: [{
        direcao: "IN",
        dataHora: createdAt,
        messageId: "evt-commercial",
        texto:
          "Trabalho com gestão e otimização do Perfil da Empresa no Google para conquistar clientes.",
      }],
    },
  );

  assert.equal(items.length, 1);
  assert.equal(items[0].queue, "Revisar exclusão comercial");
  assert.equal(items[0].priority.label, "Normal");
  assert.equal(items[0].mode, "Silêncio");
  assert.equal(items[0].suggestion, "");
  assert.match(items[0].nextAction, /Encerrar/);
  assert.doesNotMatch(items[0].context, /seguir por aqui/i);
});

test("sales portals and digital-presence pitches are treated as non-patient contacts", () => {
  const context = loadContext();

  assert.equal(
    context.mensagemComercialNaoPacienteCentral_(
      "Sou fundador do Cliagenda. Temos paciente buscando esse procedimento e gostaria de enviar a página de agendamento.",
    ),
    true,
  );
  assert.equal(
    context.mensagemComercialNaoPacienteCentral_(
      "Analisei a presença digital da clínica e percebi pontos que dificultam a chegada de novos pacientes pelo Google.",
    ),
    true,
  );
  assert.equal(
    context.mensagemComercialNaoPacienteCentral_(
      "Encontrei a Dra. Amanda no Google e quero marcar uma consulta.",
    ),
    false,
  );
});

test("an unresolved human commitment never fabricates a ready-to-send answer", () => {
  const context = loadContext();
  const phone = "+5511999990001";
  const createdAt = new Date("2026-08-29T14:20:00-03:00");
  const row = [
    "evt-review",
    phone,
    "human_review",
    "Revisar a solicitação e responder pelo WhatsApp.",
    "Amanda/equipe",
    createdAt,
    new Date("2026-08-29T18:20:00-03:00"),
    "Pendente",
    "",
    "WhatsApp — revisão humana",
  ];
  const sheet = {
    getLastRow: () => 2,
    getRange: () => ({ getValues: () => [row] }),
  };

  const items = context.carregarCompromissosCentral_(
    { getSheetByName: () => sheet },
    new Date("2026-08-30T12:00:00-03:00"),
    {},
    {},
  );

  assert.equal(items.length, 1);
  assert.equal(items[0].suggestion, "");
  assert.doesNotMatch(items[0].context, /já conferimos/i);
});

test("registered history does not hide a newly eligible follow-up", () => {
  const context = loadContext();
  const oldPhone = "+5511999990001";
  const newPhone = "+5511999990002";
  const registered = context.criarItemCentral_({
    queue: "Cancelado recentemente",
    phone: oldPhone,
    status: "Cancelado",
    source: "Retomada de marketing",
  });

  context.carregarRetomadasRegistradasCentral_ = () => [registered];
  context.criarCandidatoRetomada_ = (phone) =>
    phone === newPhone
      ? {
          telefone: newPhone,
          lead: { status: "Qualificado", resumo: "Interesse em avaliação." },
          ultimoContato: new Date("2026-08-29T10:00:00-03:00"),
          etapa: { numero: 1, rotulo: "1ª retomada" },
          prioritario: true,
          horario: "",
          sugestao: "Posso verificar os próximos horários para você?",
          chaveDiaria: "2026-08-30|novo|1",
        }
      : null;
  context.atribuirHorariosRetomadas_ = (candidates) => {
    candidates.forEach((candidate) => {
      candidate.horario = "10:30";
    });
  };
  context.statusRetomadaEncerrado_ = () => false;

  const commitmentsSheet = {
    getLastRow: () => 1,
  };
  const items = context.carregarRetomadasCentral_(
    { getSheetByName: () => commitmentsSheet },
    { [newPhone]: [{ direcao: "OUT" }] },
    { [newPhone]: { status: "Qualificado" } },
    { [newPhone]: { relationship: "engaged_lead" } },
    new Date("2026-08-30T09:00:00-03:00"),
  );

  assert.equal(items.length, 2);
  assert.ok(items.some((item) => item.phone === newPhone));
});

test("commercial close status resolves, archives and records the decision", () => {
  const context = loadContext();
  const headers = vm.runInContext(
    "Array.from(CENTRAL_ATENDIMENTO_HEADERS)",
    context,
  );
  const values = Array(headers.length).fill("");
  const index = Object.fromEntries(
    headers.map((header, column) => [header, column]),
  );
  values[index.Telefone] = "+5511999990001";
  values[index["Status operacional"]] =
    "Encerrar — comercial/não paciente";
  values[index["Chave operacional"]] =
    "commitment:evt-commercial";
  const writes = [];
  const spreadsheet = {};
  const sheet = {
    getName: () => "Central de Atendimento",
    getParent: () => spreadsheet,
    getRange(row, column) {
      if (row === 1 && column === 1) {
        return { getDisplayValues: () => [headers] };
      }
      return {
        getValue: () => values[column - 1],
        setValue(value) {
          values[column - 1] = value;
          writes.push({ column, value });
        },
      };
    },
  };
  let resolved = null;
  let closed = null;
  context.resolverCompromissoCentral_ = (
    eventId,
    _now,
    file,
    reason,
  ) => {
    resolved = { eventId, file, reason };
  };
  context.encerrarContatoComercialCentral_ = (file, input) => {
    closed = { file, input };
  };

  const result = context.processarEdicaoCentralAtendimento_({
    range: {
      getSheet: () => sheet,
      getRow: () => 2,
      getColumn: () => index["Status operacional"] + 1,
    },
  });

  assert.equal(result.ok, true);
  assert.deepEqual(resolved, {
    eventId: "evt-commercial",
    file: spreadsheet,
    reason:
      "Contato comercial/marketing — não paciente. Encerrado sem resposta.",
  });
  assert.equal(closed.file, spreadsheet);
  assert.equal(closed.input.phone, "+5511999990001");
  assert.equal(closed.input.eventId, "evt-commercial");
  assert.match(
    String(values[index["Observação da equipe"]]),
    /comercial\/marketing/i,
  );
  assert.ok(writes.length >= 2);
});

test("status validation exposes one-step commercial closure", () => {
  assert.match(source, /"Encerrar — comercial\/não paciente"/);
  assert.match(source, /"Programar retomada com a Bruna"/);
});

test("central exposes batch decisions without making an on-edit send", () => {
  assert.match(source, /"Aprovar com a Bruna"/);
  assert.match(source, /"Cancelar retomada"/);
  assert.match(source, /"Processar decisões marcadas"/);
  assert.match(source, /insertCheckboxes\(\)/);
  assert.match(source, /ui\.ButtonSet\.YES_NO/);
  assert.doesNotMatch(
    source,
    /processarEdicaoCentralAtendimento_[\s\S]{0,1800}aprovarPlanoRetomadaParaBot_/,
  );
});

test("approval click suggests the best observed response window without sending", () => {
  const context = loadContext();
  const NativeDate = Date;
  context.Date = class FixedDate extends NativeDate {
    constructor(...args) {
      super(
        ...(args.length
          ? args
          : ["2026-08-23T13:00:00-03:00"]),
      );
    }
  };
  const headers = vm.runInContext(
    "Array.from(CENTRAL_ATENDIMENTO_HEADERS)",
    context,
  );
  const columns = Object.fromEntries(
    headers.map((header, index) => [header, index]),
  );
  const values = Array(headers.length).fill("");
  values[columns.Fila] = "Ação manual hoje";
  values[columns["Mensagem final"]] =
    "Oi! Posso continuar de onde paramos?";
  values[columns["Aprovar com a Bruna"]] = true;
  values[columns["Elegibilidade da Bruna"]] =
    "Elegível para aprovação";
  values[columns["Última interação"]] = new Date(
    "2026-08-23T12:00:00-03:00",
  );
  values[columns.Modo] = "Manual";
  values[columns["Status operacional"]] = "Programado";
  values[columns.Fonte] = "Retomada de marketing";
  values[columns["Chave operacional"]] = "followup:plan-1";
  values[columns.Telefone] = "+5511999990001";
  const sheet = {
    getName: () => "Central de Atendimento",
    getRange(row, column) {
      if (row === 1 && column === 1) {
        return { getDisplayValues: () => [headers] };
      }
      return {
        getValue: () => values[column - 1],
        setValue(value) {
          values[column - 1] = value;
          return this;
        },
      };
    },
  };
  context.aprovarPlanoRetomadaParaBot_ = () => {
    assert.fail("checking approval must never send or approve the plan");
  };

  const result = context.processarEdicaoCentralAtendimento_({
    range: {
      getSheet: () => sheet,
      getRow: () => 2,
      getColumn: () => columns["Aprovar com a Bruna"] + 1,
    },
  });

  assert.equal(result.ok, true);
  assert.equal(values[columns["Aprovar com a Bruna"]], true);
  assert.equal(
    values[columns["Programar para"]].toISOString(),
    "2026-08-23T20:30:00.000Z",
  );
  assert.equal(
    values[columns["Elegibilidade da Bruna"]],
    "Elegível — horário sugerido automaticamente",
  );
});

test("approval of an old suggested conversation stays checked and uses the next commercial window", () => {
  const context = loadContext();
  const NativeDate = Date;
  context.Date = class FixedDate extends NativeDate {
    constructor(...args) {
      super(
        ...(args.length
          ? args
          : ["2026-08-23T13:00:00-03:00"]),
      );
    }
  };
  const headers = vm.runInContext(
    "Array.from(CENTRAL_ATENDIMENTO_HEADERS)",
    context,
  );
  const columns = Object.fromEntries(
    headers.map((header, index) => [header, index]),
  );
  const values = Array(headers.length).fill("");
  values[columns["Mensagem final"]] =
    "Oi! Posso continuar de onde paramos?";
  values[columns["Aprovar com a Bruna"]] = true;
  values[columns["Última interação"]] = new Date(
    "2026-08-17T12:00:00-03:00",
  );
  values[columns.Modo] = "Manual";
  values[columns["Status operacional"]] = "Programado";
  values[columns.Fonte] = "Retomada de marketing";
  values[columns["Chave operacional"]] = "followup:old-plan";
  const sheet = {
    getName: () => "Central de Atendimento",
    getRange(row, column) {
      if (row === 1 && column === 1) {
        return { getDisplayValues: () => [headers] };
      }
      return {
        getValue: () => values[column - 1],
        setValue(value) {
          values[column - 1] = value;
          return this;
        },
      };
    },
  };

  const result = context.processarEdicaoCentralAtendimento_({
    range: {
      getSheet: () => sheet,
      getRow: () => 2,
      getColumn: () => columns["Aprovar com a Bruna"] + 1,
    },
  });

  assert.equal(result.ok, true);
  assert.equal(values[columns["Aprovar com a Bruna"]], true);
  assert.equal(
    values[columns["Programar para"]].toISOString(),
    "2026-08-23T20:30:00.000Z",
  );
  assert.equal(
    values[columns["Elegibilidade da Bruna"]],
    "Elegível — horário sugerido; envio por modelo do WhatsApp",
  );
});

test("response-window suggestion respects the WhatsApp deadline and late-day fallback", () => {
  const context = loadContext();
  const preferred = context.sugerirProximaJanelaRespostaCentral_(
    new Date("2026-08-23T13:00:00-03:00"),
    new Date("2026-08-23T12:00:00-03:00"),
  );
  const deadlineFallback =
    context.sugerirProximaJanelaRespostaCentral_(
      new Date("2026-08-23T13:00:00-03:00"),
      new Date("2026-08-22T13:30:00-03:00"),
    );
  const lateDay = context.sugerirProximaJanelaRespostaCentral_(
    new Date("2026-08-23T18:20:00-03:00"),
    new Date("2026-08-23T18:00:00-03:00"),
  );
  const finalSafeMinutes =
    context.sugerirProximaJanelaRespostaCentral_(
      new Date("2026-08-23T18:40:00-03:00"),
      new Date("2026-08-23T18:00:00-03:00"),
    );
  const closed = context.sugerirProximaJanelaRespostaCentral_(
    new Date("2026-08-23T18:50:00-03:00"),
    new Date("2026-08-22T19:00:00-03:00"),
  );
  const oldApproved = context.sugerirProximaJanelaRespostaCentral_(
    new Date("2026-08-23T18:50:00-03:00"),
    new Date("2026-08-17T19:00:00-03:00"),
    { allowOutsideWhatsappWindow: true },
  );

  assert.equal(preferred.toISOString(), "2026-08-23T20:30:00.000Z");
  assert.equal(
    deadlineFallback.toISOString(),
    "2026-08-23T16:15:00.000Z",
  );
  assert.equal(lateDay.toISOString(), "2026-08-23T21:45:00.000Z");
  assert.equal(
    finalSafeMinutes.toISOString(),
    "2026-08-23T21:55:00.000Z",
  );
  assert.equal(closed, null);
  assert.equal(
    oldApproved.toISOString(),
    "2026-08-24T13:30:00.000Z",
  );
});

test("the action area and urgent rows use distinct accessible colors", () => {
  assert.match(source, /"Mensagem final"/);
  assert.match(source, /"Programar para"/);
  assert.match(source, /setBackground\("#d9d2e9"\)/);
  assert.match(source, /setBackground\("#fff2cc"\)/);
  assert.match(source, /Concluído recentemente/);
  assert.match(source, /Cancelado recentemente/);
  assert.match(source, /setBackground\("#e2f0d9"\)/);
  assert.match(source, /setBackground\("#f3f3f3"\)/);
  assert.match(
    source,
    /\$C2<=NOW\(\)\+1[\s\S]{0,180}\$X2="Retomada de marketing"/,
  );
  assert.match(source, /setFrozenColumns\(5\)/);
  assert.match(source, /https:\/\/wa\.me\//);
});

test("layout migration clears legacy validation and requires the current layout marker", () => {
  const context = loadContext();
  const headers = vm.runInContext(
    "Array.from(CENTRAL_ATENDIMENTO_HEADERS)",
    context,
  );
  const sheetFor = (note) => ({
    getMaxColumns: () => headers.length,
    getRange(_row, _column, _rowCount, columnCount) {
      if (columnCount === headers.length) {
        return { getDisplayValues: () => [headers] };
      }
      return { getNote: () => note };
    },
  });

  assert.equal(context.estruturaCentralPronta_(sheetFor("")), false);
  assert.equal(
    context.estruturaCentralPronta_(sheetFor("central-liv-v5")),
    true,
  );
  assert.match(
    source,
    /getRange\(1, columns\.fonte \+ 1\)[\s\S]{0,80}setNote\(CENTRAL_ATENDIMENTO_CONFIG\.layoutVersion\)/,
  );
  assert.match(
    source,
    /if \(!structureReady\)[\s\S]{0,360}clearDataValidations\(\)/,
  );
});

test("Agir até explains the team deadline without pretending to schedule a send", () => {
  const context = loadContext();
  const headers = vm.runInContext(
    "Array.from(CENTRAL_ATENDIMENTO_HEADERS)",
    context,
  );

  assert.equal(headers[2], "Agir até");
  assert.doesNotMatch(headers.join("|"), /Prazo/);
  assert.match(
    source,
    /Agir até é o limite para a equipe revisar ou resolver a linha/,
  );
  assert.match(
    source,
    /Para a Bruna enviar, use Programar para/,
  );
});

test("a waiting patient can be reclassified into a manual Bruna schedule", () => {
  const context = loadContext();
  const now = new Date("2026-08-23T10:00:00-03:00");
  const scheduledAt = new Date("2026-08-23T12:00:00-03:00");
  const item = context.criarItemCentral_({
    queue: "Aguardando paciente",
    phone: "+5511999999999",
    lastInteractionAt: new Date("2026-08-23T09:30:00-03:00"),
    source: "WhatsApp — aguardando retorno",
    sourceKey: "conversation:patient-pause",
    status: "Suspenso",
  });

  context.aplicarControleCentral_(
    item,
    {
      "conversation:patient-pause": {
        status: "Programar retomada com a Bruna",
        finalMessageDefined: true,
        finalMessage: "Oi! Posso continuar de onde paramos, se fizer sentido.",
        programForDefined: true,
        programFor: scheduledAt,
        approveBruna: true,
        teamNote: "",
        lastTeamActionAt: now,
        deferUntil: null,
      },
    },
    now,
  );

  assert.equal(item.queue, "Ação manual hoje");
  assert.equal(item.status, "Programado");
  assert.equal(item.mode, "Manual");
  assert.equal(item.owner, "Equipe");
  assert.equal(item.approvalBrunaEligible, true);
  assert.equal(item.approveBruna, true);
  assert.equal(
    item.brunaEligibilityReason,
    "Elegível após conferência da mensagem e do procedimento",
  );
  assert.equal(item.programFor.toISOString(), scheduledAt.toISOString());
});

test("a waiting-patient schedule visibly blocks dates beyond the WhatsApp window", () => {
  const context = loadContext();

  assert.equal(
    context.avaliarProgramacaoEsperaCentral_(
      {
        finalMessage: "Oi! Posso continuar de onde paramos?",
        lastInteractionAt: new Date("2026-08-23T09:00:00-03:00"),
        programFor: new Date("2026-08-24T10:00:00-03:00"),
      },
      new Date("2026-08-23T10:00:00-03:00"),
    ),
    "Horário fora da janela atual do WhatsApp",
  );
});

test("registered manual follow-ups are eligible while approved plans are shown as automatic", () => {
  const context = loadContext();
  const manual = Array(17).fill("");
  manual[0] = "2026-08-14|manual";
  manual[1] = new Date("2026-08-14T08:00:00-03:00");
  manual[2] = "+5511999990001";
  manual[4] = 2;
  manual[5] = "16:30";
  manual[6] = "Qualificado";
  manual[8] = "Mensagem humana sugerida.";
  manual[9] = "Manual";
  manual[10] = "Ação manual";

  const automatic = Array(17).fill("");
  automatic[0] = "2026-08-14|automatic";
  automatic[1] = new Date("2026-08-14T08:00:00-03:00");
  automatic[2] = "+5511999990002";
  automatic[4] = 2;
  automatic[5] = "16:45";
  automatic[6] = "Qualificado";
  automatic[8] = "Mensagem já aprovada.";
  automatic[9] = "Automático aprovado";
  automatic[10] = "Programada";
  automatic[11] = new Date("2026-08-14T16:45:00-03:00");

  const sheet = {
    getLastRow: () => 3,
    getRange: () => ({ getValues: () => [manual, automatic] }),
  };
  const items = context.carregarRetomadasRegistradasCentral_(
    { getSheetByName: () => sheet },
    {
      "+5511999990001": { relationship: "engaged_lead" },
      "+5511999990002": { relationship: "engaged_lead" },
    },
    new Date("2026-08-14T09:00:00-03:00"),
    {
      "+5511999990001": [{
        dataHora: new Date("2026-08-14T08:40:00-03:00"),
      }],
      "+5511999990002": [{
        dataHora: new Date("2026-08-14T08:45:00-03:00"),
      }],
    },
  );

  assert.equal(items.length, 2);
  assert.equal(items[0].mode, "Manual");
  assert.equal(
    items[0].lastInteractionAt.toISOString(),
    "2026-08-14T11:40:00.000Z",
  );
  assert.equal(items[0].approvalBrunaEligible, true);
  assert.equal(items[0].cancelFollowUpEligible, true);
  assert.equal(items[0].brunaEligibilityReason, "Elegível para aprovação");
  assert.equal(items[1].mode, "Automático");
  assert.equal(items[1].owner, "Bruna/bot");
  assert.equal(items[1].approvalBrunaEligible, false);
  assert.equal(items[1].cancelFollowUpEligible, true);
  assert.equal(
    items[1].brunaEligibilityReason,
    "Já programada com a Bruna",
  );
});

test("registered manual follow-ups outside the WhatsApp window remain approvable by template", () => {
  const context = loadContext();
  const manual = Array(17).fill("");
  manual[0] = "2026-08-14|manual";
  manual[1] = new Date("2026-08-14T08:00:00-03:00");
  manual[2] = "+5511999990001";
  manual[4] = 2;
  manual[5] = "16:30";
  manual[6] = "Qualificado";
  manual[8] = "Mensagem humana sugerida.";
  manual[9] = "Manual";
  manual[10] = "Ação manual";

  const sheet = {
    getLastRow: () => 2,
    getRange: () => ({ getValues: () => [manual] }),
  };
  const items = context.carregarRetomadasRegistradasCentral_(
    { getSheetByName: () => sheet },
    { "+5511999990001": { relationship: "engaged_lead" } },
    new Date("2026-08-16T09:00:00-03:00"),
    {
      "+5511999990001": [{
        dataHora: new Date("2026-08-14T08:40:00-03:00"),
      }],
    },
  );

  assert.equal(items.length, 1);
  assert.equal(items[0].approvalBrunaEligible, true);
  assert.equal(
    items[0].brunaEligibilityReason,
    "Elegível para aprovação manual — envio por modelo do WhatsApp",
  );
});

test("semantic failures are separated into correctable manual work and terminal history", () => {
  const context = loadContext();
  const correctable = Array(17).fill("");
  correctable[0] = "2026-08-26|correctable";
  correctable[1] = new Date("2026-08-26T08:00:00-03:00");
  correctable[2] = "+5511999990001";
  correctable[4] = 1;
  correctable[5] = "09:00";
  correctable[6] = "Qualificado";
  correctable[7] = "Dúvida sobre o valor da consulta.";
  correctable[8] = "Mensagem que a equipe deve revisar.";
  correctable[9] = "Automático aprovado";
  correctable[10] = "Falha — revisar";
  correctable[12] = new Date("2026-08-26T09:01:00-03:00");
  correctable[14] =
    "semantic_context_review_required:procedure_mismatch";

  const terminal = Array(17).fill("");
  terminal[0] = "2026-08-26|terminal";
  terminal[1] = new Date("2026-08-26T08:00:00-03:00");
  terminal[2] = "+5511999990002";
  terminal[4] = 1;
  terminal[5] = "11:45";
  terminal[6] = "Novo";
  terminal[8] = "Mensagem que não deve ser reenviada.";
  terminal[9] = "Automático";
  terminal[10] = "Falha — revisar";
  terminal[12] = new Date("2026-08-26T11:46:00-03:00");
  terminal[14] =
    "semantic_context_review_required:patient_closed";

  const sheet = {
    getLastRow: () => 3,
    getRange: () => ({ getValues: () => [correctable, terminal] }),
  };
  const items = context.carregarRetomadasRegistradasCentral_(
    { getSheetByName: () => sheet },
    {
      "+5511999990001": { relationship: "engaged_lead" },
      "+5511999990002": { relationship: "engaged_lead" },
    },
    new Date("2026-08-26T13:00:00-03:00"),
    {
      "+5511999990001": [{
        dataHora: new Date("2026-08-24T14:29:00-03:00"),
      }],
      "+5511999990002": [{
        dataHora: new Date("2026-08-25T14:16:00-03:00"),
      }],
    },
  );

  assert.equal(items.length, 2);
  assert.equal(items[0].queue, "Ação manual hoje");
  assert.equal(items[0].priority.label, "Alta");
  assert.equal(items[0].mode, "Manual");
  assert.equal(items[0].owner, "Equipe");
  assert.equal(items[0].status, "Falha — revisar");
  assert.equal(items[0].approvalBrunaEligible, true);
  assert.equal(items[0].cancelFollowUpEligible, true);
  assert.match(items[0].context, /texto não confere/i);
  assert.equal(items[1].queue, "Cancelado recentemente");
  assert.equal(items[1].status, "Cancelado");
  assert.equal(items[1].approvalBrunaEligible, false);
  assert.equal(items[1].cancelFollowUpEligible, false);
  assert.match(items[1].nextAction, /revisão do contexto/i);
});

test("sent and cancelled follow-ups move to a recent history below active queues", () => {
  const context = loadContext();
  const sentAt = new Date("2026-08-23T12:46:00-03:00");
  const cancelledAt = new Date("2026-08-23T12:50:00-03:00");
  const sent = Array(17).fill("");
  sent[0] = "2026-08-22|sent";
  sent[1] = new Date("2026-08-22T08:00:00-03:00");
  sent[2] = "+5511999990001";
  sent[4] = 1;
  sent[8] = "Mensagem enviada.";
  sent[9] = "Automático";
  sent[10] = "Enviada";
  sent[11] = new Date("2026-08-23T12:45:00-03:00");
  sent[12] = sentAt;
  sent[13] = sentAt;

  const cancelled = Array(17).fill("");
  cancelled[0] = "2026-08-22|cancelled";
  cancelled[1] = new Date("2026-08-22T08:00:00-03:00");
  cancelled[2] = "+5511999990002";
  cancelled[4] = 1;
  cancelled[8] = "Mensagem cancelada.";
  cancelled[9] = "Automático";
  cancelled[10] = "Cancelada — conversation_changed";
  cancelled[12] = cancelledAt;

  const sheet = {
    getLastRow: () => 3,
    getRange: () => ({ getValues: () => [sent, cancelled] }),
  };
  const items = context.carregarRetomadasRegistradasCentral_(
    { getSheetByName: () => sheet },
    {
      "+5511999990001": { relationship: "engaged_lead" },
      "+5511999990002": { relationship: "engaged_lead" },
    },
    new Date("2026-08-23T13:00:00-03:00"),
  );

  assert.equal(items.length, 2);
  assert.equal(items[0].queue, "Concluído recentemente");
  assert.equal(items[0].status, "Concluído");
  assert.equal(items[0].priority.rank, 7);
  assert.equal(items[0].dueAt, null);
  assert.equal(items[0].lastInteractionAt.getTime(), sentAt.getTime());
  assert.equal(items[0].lastTeamActionAt.getTime(), sentAt.getTime());
  assert.match(items[0].nextAction, /aguardar resposta/i);
  assert.equal(items[1].queue, "Cancelado recentemente");
  assert.equal(items[1].status, "Cancelado");
  assert.equal(items[1].priority.rank, 8);
  assert.equal(
    items[1].lastTeamActionAt.getTime(),
    cancelledAt.getTime(),
  );
});

test("recent history is sorted newest first and expires after 24 hours", () => {
  const context = loadContext();
  const recent = context.criarItemCentral_({
    queue: "Concluído recentemente",
    phone: "+5511999990001",
    status: "Concluído",
    lastTeamActionAt: new Date("2026-08-23T12:55:00-03:00"),
  });
  const older = context.criarItemCentral_({
    queue: "Concluído recentemente",
    phone: "+5511999990002",
    status: "Concluído",
    lastTeamActionAt: new Date("2026-08-23T12:45:00-03:00"),
  });

  assert.deepEqual(
    [older, recent].sort(context.compararItensCentral_).map((item) => item.phone),
    [recent.phone, older.phone],
  );
  assert.equal(
    context.aplicarControleCentral_(
      older,
      {
        [older.sourceKey]: {
          owner: "",
          teamNote: "",
          lastTeamActionAt: older.lastTeamActionAt,
          deferUntil: null,
        },
      },
      new Date("2026-08-24T13:00:00-03:00"),
    ),
    null,
  );
});

test("refresh preserves a checked approval only while the follow-up remains eligible", () => {
  const context = loadContext();
  const now = new Date("2026-08-14T10:00:00-03:00");
  const controls = {
    "followup:plan-1": {
      approveBruna: true,
      teamNote: "",
      lastTeamActionAt: null,
      deferUntil: null,
      status: "",
    },
  };
  const eligible = context.criarItemCentral_({
    queue: "Ação manual hoje",
    phone: "+5511999990001",
    approvalBrunaEligible: true,
    sourceKey: "followup:plan-1",
  });
  const ineligible = context.criarItemCentral_({
    queue: "Consultas e cuidados",
    phone: "+5511999990002",
    approvalBrunaEligible: false,
    sourceKey: "followup:plan-1",
  });

  context.aplicarControleCentral_(eligible, controls, now);
  context.aplicarControleCentral_(ineligible, controls, now);

  assert.equal(eligible.approveBruna, true);
  assert.equal(ineligible.approveBruna, false);
});

test("refresh preserves the edited final message and Bruna schedule", () => {
  const context = loadContext();
  const scheduledAt = new Date("2026-08-25T10:30:00-03:00");
  const item = context.criarItemCentral_({
    queue: "Ação manual hoje",
    phone: "+5511999990001",
    suggestion: "Sugestão original.",
    approvalBrunaEligible: true,
    sourceKey: "followup:plan-1",
  });

  context.aplicarControleCentral_(
    item,
    {
      "followup:plan-1": {
        finalMessageDefined: true,
        finalMessage: "Mensagem revisada pela equipe.",
        programForDefined: true,
        programFor: scheduledAt,
        teamNote: "",
        lastTeamActionAt: null,
        deferUntil: null,
      },
    },
    new Date("2026-08-23T10:00:00-03:00"),
  );

  assert.equal(item.finalMessage, "Mensagem revisada pela equipe.");
  assert.equal(item.programFor.toISOString(), scheduledAt.toISOString());
});

test("WhatsApp links reuse wa.me without pre-filling or sending a message", () => {
  const context = loadContext();
  let richTexts;
  context.SpreadsheetApp = {
    newRichTextValue() {
      const value = { text: "", url: "" };
      return {
        setText(text) {
          value.text = text;
          return this;
        },
        setLinkUrl(url) {
          value.url = url;
          return this;
        },
        build() {
          return value;
        },
      };
    },
  };
  const sheet = {
    getRange: () => ({
      setRichTextValues(values) {
        richTexts = values;
      },
    }),
  };

  context.aplicarLinksWhatsappCentral_(sheet, [{
    phone: "+55 (11) 91234-5678",
  }]);

  assert.equal(richTexts[0][0].text, "Abrir conversa");
  assert.equal(richTexts[0][0].url, "https://wa.me/5511912345678");
  assert.doesNotMatch(richTexts[0][0].url, /text=/);
});

test("unresolved registered follow-ups remain visible after the email day", () => {
  const context = loadContext();
  const row = Array(17).fill("");
  row[0] = "2026-08-14|manual";
  row[1] = new Date("2026-08-14T08:00:00-03:00");
  row[2] = "+5511999990001";
  row[4] = 2;
  row[5] = "16:30";
  row[6] = "Qualificado";
  row[8] = "Mensagem humana sugerida.";
  row[9] = "Manual";
  row[10] = "Ação manual";
  const sheet = {
    getLastRow: () => 2,
    getRange: () => ({ getValues: () => [row] }),
  };

  const items = context.carregarRetomadasRegistradasCentral_(
    { getSheetByName: () => sheet },
    { "+5511999990001": { relationship: "engaged_lead" } },
    new Date("2026-08-16T09:00:00-03:00"),
  );

  assert.equal(items.length, 1);
  assert.equal(items[0].approvalBrunaEligible, false);
  assert.equal(
    items[0].brunaEligibilityReason,
    "Sem interação recente segura para programação",
  );
  assert.equal(
    context.formatarDataCentral_(items[0].dueAt, "yyyy-MM-dd"),
    "2026-08-14",
  );
});

test("stale unresolved follow-ups outside the operational window stay out of the Central", () => {
  const context = loadContext();
  const row = Array(17).fill("");
  row[0] = "2026-08-04|manual";
  row[1] = new Date("2026-08-04T08:00:00-03:00");
  row[2] = "+5511999990001";
  row[4] = 2;
  row[5] = "16:30";
  row[6] = "Qualificado";
  row[8] = "Mensagem humana antiga.";
  row[9] = "Manual";
  row[10] = "Ação manual";
  const sheet = {
    getLastRow: () => 2,
    getRange: () => ({ getValues: () => [row] }),
  };

  const items = context.carregarRetomadasRegistradasCentral_(
    { getSheetByName: () => sheet },
    { "+5511999990001": { relationship: "engaged_lead" } },
    new Date("2026-08-23T09:00:00-03:00"),
  );

  assert.equal(items.length, 0);
});

test("a final queue status wins over a stale visible follow-up control", () => {
  const context = loadContext();
  const now = new Date("2026-08-23T10:00:00-03:00");
  const item = context.criarItemCentral_({
    queue: "Ação manual hoje",
    phone: "+5511999990001",
    status: "Cancelado",
    source: "Retomada de marketing",
    sourceKey: "followup:plan-cancelled",
  });

  context.aplicarControleCentral_(
    item,
    {
      "followup:plan-cancelled": {
        status: "Programado",
        teamNote: "",
        lastTeamActionAt: null,
        deferUntil: null,
      },
    },
    now,
  );

  assert.equal(item.status, "Cancelado");
});

test("checked eligible rows are approved in one batch and ineligible rows remain human", () => {
  const context = loadContext();
  const headers = vm.runInContext(
    "Array.from(CENTRAL_ATENDIMENTO_HEADERS)",
    context,
  );
  const columns = Object.fromEntries(
    headers.map((header, index) => [header, index]),
  );
  const eligible = Array(headers.length).fill("");
  eligible[columns["Responsável"]] = "Equipe";
  eligible[columns["Modo"]] = "Manual";
  eligible[columns["Resposta sugerida"]] = "Mensagem aprovada.";
  eligible[columns["Mensagem final"]] = "Mensagem final revisada.";
  eligible[columns["Programar para"]] = new Date(
    "2026-08-14T16:40:00-03:00",
  );
  eligible[columns["Status operacional"]] = "Programado";
  eligible[columns["Aprovar com a Bruna"]] = true;
  eligible[columns.Fonte] = "Retomada de marketing";
  eligible[columns["Chave operacional"]] = "followup:plan-1";

  const ineligible = Array(headers.length).fill("");
  ineligible[columns["Responsável"]] = "Equipe";
  ineligible[columns["Modo"]] = "Manual";
  ineligible[columns["Resposta sugerida"]] = "Cuidado humano.";
  ineligible[columns["Mensagem final"]] = "Cuidado humano.";
  ineligible[columns["Programar para"]] = new Date(
    "2026-08-14T16:50:00-03:00",
  );
  ineligible[columns["Status operacional"]] = "Programado";
  ineligible[columns["Aprovar com a Bruna"]] = true;
  ineligible[columns.Fonte] = "Consultas";
  ineligible[columns["Chave operacional"]] = "appointment:1";

  const rows = [eligible, ineligible];
  const writes = [];
  const sheet = {
    getLastRow: () => 3,
    getRange(row, column, rowCount, columnCount) {
      if (row === 1 && column === 1) {
        return { getDisplayValues: () => [headers] };
      }
      if (row === 2 && column === 1 && rowCount === 2) {
        return { getValues: () => rows };
      }
      return {
        setValue(value) {
          writes.push({ row, column, value });
        },
      };
    },
  };
  context.assinaturaAprovacaoRetomadaBot_ = (key) =>
    "token:" + key;
  let approvalOptions;
  context.aprovarPlanoRetomadaParaBot_ = (
    _spreadsheet,
    token,
    _now,
    options,
  ) => {
    approvalOptions = options;
    return token === "token:plan-1"
      ? { ok: true }
      : { ok: false, reason: "plan_not_found" };
  };

  const selected = context.coletarRetomadasMarcadasCentral_(sheet);
  const result = context.aprovarRetomadasMarcadasCentralInterno_(
    {},
    sheet,
    new Date("2026-08-14T10:00:00-03:00"),
    selected,
  );

  assert.equal(selected.length, 2);
  assert.equal(selected[0].eligible, true);
  assert.equal(selected[1].eligible, false);
  assert.equal(result.approved, 1);
  assert.equal(result.skipped, 1);
  assert.equal(
    approvalOptions.suggestion,
    "Mensagem final revisada.",
  );
  assert.equal(
    approvalOptions.scheduledAt.toISOString(),
    new Date("2026-08-14T16:40:00-03:00").toISOString(),
  );
  assert.equal(approvalOptions.origin, "Central de Atendimento");
  assert.ok(
    writes.some(
      (write) =>
        write.row === 2 &&
        write.column === columns["Modo"] + 1 &&
        write.value === "Automático",
    ),
  );
  assert.equal(
    writes.filter(
      (write) =>
        write.column === columns["Aprovar com a Bruna"] + 1 &&
        write.value === false,
    ).length,
    2,
  );
  assert.ok(
    writes.some(
      (write) =>
        write.row === 3 &&
        write.column === columns["Observação da equipe"] + 1 &&
        /não programada/i.test(write.value),
    ),
  );
});

test("a checked waiting-patient conversion creates a plan before Bruna approval", () => {
  const context = loadContext();
  const headers = vm.runInContext(
    "Array.from(CENTRAL_ATENDIMENTO_HEADERS)",
    context,
  );
  const columns = Object.fromEntries(
    headers.map((header, index) => [header, index]),
  );
  const row = Array(headers.length).fill("");
  row[columns.Modo] = "Manual";
  row[columns["Status operacional"]] = "Programado";
  row[columns["Mensagem final"]] =
    "Oi! Se fizer sentido, posso continuar de onde paramos.";
  row[columns["Programar para"]] = new Date(
    "2099-08-23T12:00:00-03:00",
  );
  row[columns["Última interação"]] = new Date(
    "2099-08-23T10:00:00-03:00",
  );
  row[columns["Aprovar com a Bruna"]] = true;
  row[columns.Fonte] = "WhatsApp — aguardando retorno";
  row[columns["Chave operacional"]] = "conversation:patient-pause";
  row[columns.Telefone] = "+5511999999999";

  const writes = [];
  const sheet = {
    getLastRow: () => 2,
    getRange(rowNumber, column, rowCount) {
      if (rowNumber === 1 && column === 1) {
        return { getDisplayValues: () => [headers] };
      }
      if (rowNumber === 2 && column === 1 && rowCount === 1) {
        return { getValues: () => [row] };
      }
      return {
        setValue(value) {
          writes.push({ row: rowNumber, column, value });
        },
      };
    },
  };
  let registeredInput;
  let approvalOptions;
  context.registrarPlanoManualRetomadaCentral_ = (
    _spreadsheet,
    input,
  ) => {
    registeredInput = input;
    return { ok: true, planKey: "central-plan" };
  };
  context.assinaturaAprovacaoRetomadaBot_ = (key) =>
    "token:" + key;
  context.aprovarPlanoRetomadaParaBot_ = (
    _spreadsheet,
    token,
    _now,
    options,
  ) => {
    approvalOptions = options;
    return token === "token:central-plan"
      ? { ok: true }
      : { ok: false, reason: "plan_not_found" };
  };

  const selected = context.coletarRetomadasMarcadasCentral_(sheet);
  const result = context.aprovarRetomadasMarcadasCentralInterno_(
    {},
    sheet,
    new Date("2099-08-23T10:15:00-03:00"),
    selected,
  );

  assert.equal(selected.length, 1);
  assert.equal(selected[0].waitingConversion, true);
  assert.equal(selected[0].eligible, true);
  assert.equal(result.approved, 1);
  assert.equal(registeredInput.messageId, "patient-pause");
  assert.equal(registeredInput.phone, "+5511999999999");
  assert.equal(
    approvalOptions.suggestion,
    row[columns["Mensagem final"]],
  );
  assert.ok(
    writes.some(
      (write) =>
        write.column === columns.Modo + 1 &&
        write.value === "Automático",
    ),
  );
});

test("missing safe copy explains why Bruna approval is unavailable", () => {
  const context = loadContext();

  assert.equal(
    context.motivoElegibilidadeBrunaCentral_({
      automatic: false,
      suggestion: "",
      normalizedStatus: "acao manual",
      approvalEligible: false,
    }),
    "Sem mensagem segura preenchida",
  );
});

test("the next refresh cancels checked eligible plans and leaves unrelated rows untouched", () => {
  const context = loadContext();
  const headers = vm.runInContext(
    "Array.from(CENTRAL_ATENDIMENTO_HEADERS)",
    context,
  );
  const columns = Object.fromEntries(
    headers.map((header, index) => [header, index]),
  );
  const eligible = Array(headers.length).fill("");
  eligible[columns.Modo] = "Automático";
  eligible[columns["Status operacional"]] = "Programado";
  eligible[columns["Cancelar retomada"]] = true;
  eligible[columns.Fonte] = "Retomada de marketing";
  eligible[columns["Chave operacional"]] = "followup:plan-cancel";

  const ineligible = Array(headers.length).fill("");
  ineligible[columns.Modo] = "Manual";
  ineligible[columns["Status operacional"]] = "Programado";
  ineligible[columns["Cancelar retomada"]] = true;
  ineligible[columns.Fonte] = "Consultas";
  ineligible[columns["Chave operacional"]] = "appointment:1";

  const rows = [eligible, ineligible];
  const writes = [];
  const sheet = {
    getLastRow: () => 3,
    getRange(row, column, rowCount) {
      if (row === 1 && column === 1) {
        return { getDisplayValues: () => [headers] };
      }
      if (row === 2 && column === 1 && rowCount === 2) {
        return { getValues: () => rows };
      }
      return {
        setValue(value) {
          writes.push({ row, column, value });
        },
      };
    },
  };
  context.assinaturaCancelamentoRetomadas_ = (key) =>
    "cancel-token:" + key;
  context.cancelarPlanoRetomadaPorToken_ = (
    _spreadsheet,
    token,
  ) =>
    token === "cancel-token:plan-cancel"
      ? { ok: true }
      : { ok: false, reason: "plan_not_found" };

  const selected = context.coletarCancelamentosMarcadosCentral_(sheet);
  const result =
    context.processarCancelamentosPendentesNaAtualizacaoCentral_(
      {},
      sheet,
      new Date("2026-08-23T10:00:00-03:00"),
    );

  assert.equal(selected.length, 2);
  assert.equal(selected[0].eligible, true);
  assert.equal(selected[1].eligible, false);
  assert.equal(result.cancelled, 1);
  assert.equal(result.skipped, 1);
  assert.deepEqual(Array.from(result.conflicts), []);
  assert.equal(
    writes.filter(
      (write) =>
        write.column === columns["Cancelar retomada"] + 1 &&
        write.value === false,
    ).length,
    2,
  );
  assert.ok(
    writes.some(
      (write) =>
        write.row === 2 &&
        write.column === columns["Status operacional"] + 1 &&
        write.value === "Cancelado",
    ),
  );
});

test("the automatic refresh never chooses between approval and cancellation on the same row", () => {
  const context = loadContext();
  const headers = vm.runInContext(
    "Array.from(CENTRAL_ATENDIMENTO_HEADERS)",
    context,
  );
  const columns = Object.fromEntries(
    headers.map((header, index) => [header, index]),
  );
  const row = Array(headers.length).fill("");
  row[columns.Modo] = "Manual";
  row[columns["Status operacional"]] = "Programado";
  row[columns["Aprovar com a Bruna"]] = true;
  row[columns["Cancelar retomada"]] = true;
  row[columns["Mensagem final"]] = "Mensagem final segura.";
  row[columns["Programar para"]] = new Date(
    "2026-08-23T17:30:00-03:00",
  );
  row[columns.Fonte] = "Retomada de marketing";
  row[columns["Chave operacional"]] = "followup:plan-conflict";

  const writes = [];
  const sheet = {
    getLastRow: () => 2,
    getRange(rowNumber, column, rowCount) {
      if (rowNumber === 1 && column === 1) {
        return { getDisplayValues: () => [headers] };
      }
      if (rowNumber === 2 && column === 1 && rowCount === 1) {
        return { getValues: () => [row] };
      }
      return {
        setValue(value) {
          writes.push({ rowNumber, column, value });
        },
      };
    },
  };
  context.assinaturaCancelamentoRetomadas_ = () =>
    "cancel-token:plan-conflict";
  context.cancelarPlanoRetomadaPorToken_ = () => {
    throw new Error("a conflicting row must not be cancelled");
  };

  const result =
    context.processarCancelamentosPendentesNaAtualizacaoCentral_(
      {},
      sheet,
      new Date("2026-08-23T10:00:00-03:00"),
    );

  assert.equal(result.ok, false);
  assert.equal(result.cancelled, 0);
  assert.equal(result.skipped, 1);
  assert.deepEqual(Array.from(result.conflicts), [2]);
  assert.equal(writes.length, 0);
});

test("the daily panel projection is read-only and does not silently cap the Central", () => {
  const context = loadContext();
  const headers = vm.runInContext(
    "Array.from(CENTRAL_ATENDIMENTO_HEADERS)",
    context,
  );
  const columns = Object.fromEntries(
    headers.map((header, index) => [header, index]),
  );
  const rows = Array.from({ length: 320 }, (_, index) => {
    const row = Array(headers.length).fill("");
    row[columns.Fila] = "Resposta agora";
    row[columns.Prioridade] = "Alta";
    row[columns["Agir até"]] = new Date(
      `2026-09-03T${String(8 + (index % 10)).padStart(2, "0")}:00:00-03:00`,
    );
    row[columns.Paciente] = `Paciente ${index + 1}`;
    row[columns.Telefone] = `+55119${String(index).padStart(8, "0")}`;
    row[columns.Contexto] = "Contexto sintético";
    row[columns["Próxima ação"]] = "Responder";
    row[columns["Mensagem final"]] = "Mensagem sintética";
    row[columns.Fonte] = "WhatsApp — revisão humana";
    row[columns["Chave operacional"]] = `conversation:${index + 1}`;
    row[columns.Responsável] = "Equipe";
    row[columns.Modo] = "Manual";
    row[columns["Status operacional"]] = "Aberto";
    return row;
  });
  let writes = 0;
  const sheet = {
    getLastRow: () => rows.length + 1,
    getRange(row, column, rowCount) {
      if (row === 1 && column === 1) {
        return { getDisplayValues: () => [headers] };
      }
      if (row === 2 && column === 1 && rowCount === rows.length) {
        return { getValues: () => rows };
      }
      return {
        setValue() {
          writes += 1;
        },
      };
    },
  };

  const items = context.listarItensPainelDecisoesCentral_(
    sheet,
    new Date("2026-09-03T08:00:00-03:00"),
  );

  assert.equal(items.length, 320);
  assert.equal(writes, 0);
  assert.equal(items[0].sourceKey, "conversation:1");
  assert.equal(items[319].sourceKey, "conversation:320");
});

test("deferring from the panel revalidates the exact row and rejects automatic or changed items", () => {
  const context = loadContext();
  const headers = vm.runInContext(
    "Array.from(CENTRAL_ATENDIMENTO_HEADERS)",
    context,
  );
  const columns = Object.fromEntries(
    headers.map((header, index) => [header, index]),
  );
  const manual = Array(headers.length).fill("");
  manual[columns["Chave operacional"]] = "conversation:manual";
  manual[columns.Modo] = "Manual";
  manual[columns["Status operacional"]] = "Aberto";
  const automatic = Array(headers.length).fill("");
  automatic[columns["Chave operacional"]] = "followup:automatic";
  automatic[columns.Modo] = "Automático";
  automatic[columns["Status operacional"]] = "Programado";
  const rows = [manual, automatic];
  const writes = [];
  const sheet = {
    getLastRow: () => rows.length + 1,
    getRange(row, column, rowCount) {
      if (row === 1 && column === 1) {
        return { getDisplayValues: () => [headers] };
      }
      if (column === 1 && rowCount === 1 && row >= 2) {
        return { getValues: () => [rows[row - 2]] };
      }
      return {
        setValue(value) {
          writes.push({ row, column, value });
        },
      };
    },
  };
  const now = new Date("2026-09-03T10:00:00-03:00");
  const result = context.adiarItensCentralInterno_(sheet, now, [
    {
      rowNumber: 2,
      sourceKey: "conversation:manual",
      deferUntil: new Date("2026-09-05T09:00:00-03:00"),
    },
    {
      rowNumber: 3,
      sourceKey: "followup:automatic",
      deferUntil: new Date("2026-09-05T09:00:00-03:00"),
    },
    {
      rowNumber: 2,
      sourceKey: "conversation:stale",
      deferUntil: new Date("2026-09-05T09:00:00-03:00"),
    },
  ]);

  assert.equal(result.deferred, 1);
  assert.equal(result.skipped, 2);
  assert.equal(result.results[1].reason, "automatic_item_not_deferable");
  assert.equal(result.results[2].reason, "item_changed");
  assert.ok(
    writes.some(
      (write) =>
        write.row === 2 &&
        write.column === columns["Status operacional"] + 1 &&
        write.value === "Suspenso",
    ),
  );
  assert.equal(writes.some((write) => write.row === 3), false);
});


test("technical classification review does not replace the actual unanswered request",()=>{
  const c=loadContext(),phone="+5511999999999",items={};
  items[phone]=c.criarItemCentral_({phone,queue:"Resposta agora",owner:"Equipe",nextAction:"Conferir o documento enviado",sourceKey:"conversation:synthetic"});
  c.projetarDecisoesCanonicasCentral_(items,{[phone]:canonicalDecision()},
    {[phone]:[{direcao:"IN",texto:"Segue o documento",dataHora:new Date("2026-09-14T13:00:00Z")}]},{},{},new Date("2026-09-14T13:01:00Z"));
  assert.equal(items[phone].nextAction,"Conferir o documento enviado");
  assert.ok(Object.values(items).some(item=>item.queue==="Revisão técnica"));
});

test("verified routine response eligibility is distinct from human work and care",()=>{
  const c=loadContext(),phone="+5511999999999",items={};
  const decision=canonicalDecision({owner:"bruna",nextAction:"Bruna: esclarecer localização com a resposta administrativa aprovada, após os gates do turno."});
  const messages={[phone]:[{direcao:"IN",texto:"Qual o endereço?",dataHora:new Date("2026-09-14T11:59:00Z")}]};
  c.projetarDecisoesCanonicasCentral_(items,{[phone]:decision},messages,{},{},new Date("2026-09-14T12:01:00Z"));
  assert.equal(items[phone].owner,"Bruna/bot"); assert.equal(items[phone].mode,"Elegível para Bruna");
  const careItems={}; c.projetarDecisoesCanonicasCentral_(careItems,{[phone]:{...decision,relationship:"active_postop"}},messages,{},{},new Date());
  assert.equal(careItems[phone].owner,"Equipe");assert.equal(careItems[phone].mode,"Manual");
});

test('canonical revision carries only the latest note from the exact opportunity', () => {
  const context=loadContext();
  const item={sourceKey:'crm:synthetic:op:3:300:300',owner:'Bruna',status:'Aguardando',approveBruna:false,finalMessage:''};
  const result=context.aplicarControleCentral_(item, {
    'crm:synthetic:op:1:100:100':{teamNote:'Nota antiga',lastTeamActionAt:new Date('2026-11-10T10:00:00Z')},
    'crm:synthetic:op:2:200:200':{teamNote:'Nota atual',lastTeamActionAt:new Date('2026-11-10T11:00:00Z'),status:'Concluído',approveBruna:true,finalMessage:'Não copiar',owner:'Outro'},
    'crm:another:op:9:900:900':{teamNote:'Outra oportunidade',lastTeamActionAt:new Date('2026-11-10T12:00:00Z')}
  },new Date());
  assert.equal(result.teamNote,'Nota atual');assert.equal(result.owner,'Bruna');assert.equal(result.status,'Aguardando');
  assert.equal(result.approveBruna,false);assert.equal(result.finalMessage,'');
});

test('fresh nonpatient decision suppresses a clinical queue but a newer request requires review', () => {
  const c=loadContext(),phone='+5511999999999';
  const decision=canonicalDecision({professional:'nonpatient',expectedParty:'none',relationship:'unknown'});
  for (const newer of [false,true]) {
    const items={ [phone]:c.criarItemCentral_({phone,queue:'Resposta agora',sourceKey:'conversation:synthetic',suggestion:'Resposta clínica antiga'}) };
    const conversations={ [phone]:[{dataHora:new Date(newer?'2026-09-14T13:00:00Z':'2026-09-14T11:00:00Z'),direcao:'IN',texto:newer?'Quero marcar uma consulta':'Contato comercial'}]};
    c.projetarDecisoesCanonicasCentral_(items,{[phone]:decision},conversations,{}, {},new Date());
    const projected=Object.values(items).find(x=>x.sourceKey.startsWith('crm:'));
    assert.ok(projected);assert.equal(projected.mode,newer?'Manual':'Silêncio');
    assert.equal(projected.suggestion,'');assert.equal(projected.approvalBrunaEligible,false);
  }
});

test("revisão de uma resposta distingue falta de evidência, recibo, falha e vínculo incerto", () => {
  const ctx = loadContext();
  const phone = '+5511000000000';
  const crm = [{'Telefone (E.164)':phone,'Opportunity ID':'teste',Profissional:'amanda'}];
  const item = {Telefone:phone,'Chave operacional':'crm:teste:2','Próxima ação':'Verificar valor da cirurgia'};
  const incoming = {Telefone:phone,Profissional:'amanda','Opportunity ID':'teste','Direção':'IN','Data e hora':new Date('2026-12-01T12:00:00Z')};
  const out = {at:'2026-12-01T12:10:00Z',direction:'OUT',text:'A faixa é de R$ 8 mil a R$ 14 mil.',phone};
  const audit = (backup, source=crm) => ctx.conferirRespostaAmanda_(item,source,[incoming],backup);
  assert.match(audit([]), /Sem resposta/);
  const network = {...item, "Próxima ação":"Conferir a rede credenciada"};
  assert.match(ctx.conferirRespostaAmanda_(network,crm,[incoming],[{...out,text:"Vou checar sua rede credenciada"}]), /Sem resposta/);
  assert.match(audit([out]), /sem entrega comprovada/);
  assert.match(audit([{...out,deliveryState:'delivered'}]), /com recibo/);
  assert.match(audit([{...out,deliveryState:'failed'}]), /Falha/);
  assert.match(audit([{...out,text:'Vou verificar o valor de R$ 8 mil'}]), /Sem resposta/);
  assert.match(audit([{...out,at:'2026-11-30T12:00:00Z'}]), /Sem resposta/);
  assert.match(audit([out],crm.concat(crm)), /vínculo/);
  assert.match(audit([out,{...out,direction:'IN',at:'2026-12-01T13:00:00Z'}]), /vínculo/);
  assert.match(audit([{...out,phone:'+5511999999999'}]), /Sem resposta/);
  assert.match(audit([{...out,textTruncated:true}]), /Sem resposta/);
});

test("conferência em três fontes destaca órfãos, colisões e divergências sem editar registros", () => {
  const ctx = loadContext();
  ctx.combinarDataHorarioLembretesConsultas_ = d => d;
  const at = new Date('2026-12-21T15:00Z'), start = new Date('2026-12-10T15:00Z'), end = new Date('2026-12-29T15:00Z');
  const lead = {line:2,Profissional:'amanda','Opportunity ID':'opp','Telefone (E.164)':'+5511000000000',Fase:'Consulta agendada','Atualizado em':at};
  const visit = {...lead,Profissional:'Dra. Amanda','Data agendada':at,Status:'Confirmada','ID do evento Google':'ev','ID da agenda Google':'sala'};
  const events = [{id:'ev',at}];
  const check = (visits, cal=events) => ctx.auditarAgendaAmanda_([Object.freeze(lead)],visits,cal,'sala',start,end).join('|');
  assert.equal(check([Object.freeze(visit)]),'');
  const past = {...visit, Status:'Realizada', 'Data agendada':null, 'Data realizada':new Date('2025-11-01')};
  assert.equal(ctx.auditarAgendaAmanda_([], [past], [], 'sala', start, end).length, 0);
  assert.match(check([]),/CRM.*sem consulta.*Sala 1/);
  assert.match(check([{...visit,'Opportunity ID':''}]),/vínculo com CRM/);
  assert.match(check([visit],[{id:'ev',at:start}]),/horário divergente/);
  assert.match(check([visit,visit]),/vínculo único/);
  assert.match(check([visit],[]),/vínculo único/);
  assert.match(check([{...visit,Status:'Realizada'}]),/comparecimento/);
  assert.match(check([{...visit,Status:'Cancelada'}]),/sem consulta ativa/);
});
test('revisão da Central recusa abas com colunas ausentes ou repetidas', () => {
  const ctx=loadContext();
  for(const header of [['Outra'],['Telefone','Telefone']]){
    const ss={getSheetByName:()=>({getDataRange:()=>({getValues:()=>[header]})})};
    assert.throws(()=>ctx.linhasAuditoriaAmanda_(ss,'teste',['Telefone']),/ambiguous_schema/);
  }
});

test("menus de revisão falham fechados e não gravam em nenhum sistema", () => {
  const ctx=loadContext(), alerts=[];
  const ssId=vm.runInContext("CENTRAL_ATENDIMENTO_CONFIG.spreadsheetId",ctx);
  const ui={alert:(_,s)=>alerts.push(s),ButtonSet:{OK:'ok'}};
  const phone='+5511000000000';
  const sheetData={
    '_CRM_OPORTUNIDADES':[['Opportunity ID','Telefone (E.164)','Profissional','Fase','Atualizado em'],['op',phone,'amanda','Novo',new Date()]],
    'Central de Atendimento':[['Telefone','Chave operacional','Próxima ação','Fila','Última interação'],[phone,'crm:op:5','Conferir horário','Resposta agora',new Date()]],
    '_WHATSAPP_MENSAGENS':[['Telefone','Direção','Data e hora','Texto','Message ID','Opportunity ID','Profissional'],[phone,'IN',new Date(Date.now()-10000),'Horário?','original','op','amanda']],
    'Consultas':[['Profissional','Status','Data realizada','Data agendada','Horário agendado','Opportunity ID','Telefone (E.164)','ID do evento Google','ID da agenda Google']]
  };
  const ss={getId:()=>ssId,getActiveRange:()=>({getSheet:()=>({getName:()=>'Central de Atendimento'}),getNumRows:()=>1,getRow:()=>2}),
    getSheetByName:n=>({getDataRange:()=>({getValues:()=>sheetData[n].slice()})})};
  ctx.SpreadsheetApp={getUi:()=>ui,getActiveSpreadsheet:()=>ss};
  ctx.CONSULTAS_SYNC_CONFIG={roomCalendars:{'Sala 1':'sala'}};
  ctx.CalendarApp={getCalendarById:()=>({getEvents:()=>[]})};
  ctx.DriveApp={Access:{PRIVATE:1}};
  const hash='a'.repeat(64);
  ctx.hashArquivoConversas_=()=>hash;
  ctx.pastaPrivadaArquivoConversas_=()=>({searchFiles:()=>{
    let more=true;
    return {hasNext:()=>more,next:()=>{more=false;return {
      getSharingAccess:()=>1,getName:()=>'conversa_'+hash+'.jsonl',
      getBlob:()=>({getDataAsString:()=>'{}\n'+JSON.stringify({schemaVersion:2,phone,at:new Date().toISOString(),text:'Até 18:30',deliveryState:'read',direction:'OUT'})})
    }}};
  }});
  ctx.revisarRespostaAmandaCentral();
  ctx.revisarAgendaAmandaCentral();
  assert.match(alerts[0],/com recibo/);
  assert.match(alerts[1],/0 sinais/);
  ss.getId=()=>'outro';
  ctx.revisarRespostaAmandaCentral();
  assert.match(alerts[2],/Leitura incompleta/);
  assert.ok(alerts.every(s=>!s.includes(phone)));
});

test('arredondamento do Sheets só ignora cópia da última entrada com ID exato até 1 ms', () => {
  const ctx=loadContext(), phone='+5511000000000', start=Date.parse('2026-12-01T10:00:00Z');
  const crm=[{'Telefone (E.164)':phone,'Opportunity ID':'op',Profissional:'amanda'}];
  const item={Telefone:phone,'Chave operacional':'crm:op:7','Próxima ação':'Verificar horário'};
  const row={Telefone:phone,'Data e hora':new Date(start),'Message ID':'original','Opportunity ID':'op',Profissional:'amanda','Direção':'IN'};
  const out={phone,at:new Date(start+30000),direction:'OUT',text:'Até 18:30',deliveryState:'read'};
  const check=(ms,id,change={})=>ctx.conferirRespostaAmanda_(item,crm,[{...row,...change}],
    [{phone,at:new Date(start+ms),direction:'IN',messageId:id},out]);
  for(const ms of [-1,0,1]) assert.match(check(ms,'original'),/com recibo/);
  for(const id of ['outra','',undefined]) assert.match(check(1,id),/vínculo/);
  assert.match(check(2,'original'),/vínculo/);
  assert.match(check(1,'original',{'Opportunity ID':'outra'}),/vínculo/);
  assert.match(check(1,'original',{Profissional:'daniel'}),/vínculo/);
});

function fixturePreparoAmanda() {
  const ctx = loadContext();
  const phone = "+5511000000000", id = "op-teste", start = Date.parse("2026-12-01T04:00:00Z");
  const crm = [{ "Telefone (E.164)": phone, "Opportunity ID": id, Profissional: "amanda" }];
  const item = { Telefone: phone, "Chave operacional": "crm:" + id + ":5", "Próxima ação": "Verificar valor da cirurgia" };
  const incoming = { Telefone: Number(phone), "Direção": "IN", "Message ID": "entrada",
    "Data e hora": new Date(start - 1), "Opportunity ID": id, Profissional: "amanda" };
  const copy = { phone, direction: "IN", messageId: "entrada", at: new Date(start).toISOString() };
  const draft = { schemaVersion: 2, phone, eventId: "envio", externalId: "envio", direction: "OUT",
    messageId: "", providerMessageId: "", author: "bruna", source: "bruna_transport", at: "",
    text: "A cirurgia custa R$ 8 mil.", messageType: "text", textTruncated: false, deliveryState: "prepared_not_sent" };
  const accepted = { ...draft, at: "2026-12-01T11:00:00Z", messageId: "m1", providerMessageId: "m1",
    deliveryState: "accepted_not_delivered" };
  const receipt = { ...accepted, author: "clinic_unspecified", eventId: "status", messageId: "wamid.1",
    at: "2026-12-01T11:00:01Z", deliveryState: "delivered" };
  const check = (events, change = {}) => ctx.conferirRespostaAmanda_({ ...item, ...change }, crm, [incoming], [copy, ...events]);
  return { draft, accepted, receipt, check, copy };
}

test("preparos conciliados não bloqueiam recibos reais em nenhuma ordem, inclusive com cópia de 1 ms", () => {
  const { draft, accepted, receipt, check, copy } = fixturePreparoAmanda();
  const first = { ...draft, eventId: "inicial", externalId: "inicial", text: "Um instante" };
  const ack = { ...accepted, eventId: "inicial", externalId: "inicial", text: first.text, messageId: "m2", providerMessageId: "m2" };
  const reaction = { ...copy, messageId: "reacao", messageType: "reaction", at: "2026-12-01T11:02:00Z" };
  const events = [first, ack, draft, accepted, receipt, reaction];
  assert.match(check(events), /com recibo/);
  assert.match(check(events.reverse()), /com recibo/);
  assert.match(check([draft, accepted, { ...receipt, deliveryState: "read" }]), /com recibo/);
  assert.match(check([draft, accepted]), /sem entrega comprovada/);
  assert.match(check([draft, accepted, { ...receipt, deliveryState: "failed" }, receipt]), /Falha/);
  assert.match(check([draft, accepted, receipt, { ...reaction, messageType: "text" }]), /vínculo/);
});

test("preparo isolado, ambíguo ou divergente pede revisão mesmo com outro recibo", () => {
  const { draft, accepted, receipt, check } = fixturePreparoAmanda();
  assert.match(check([draft]), /preparo/i);
  assert.match(check([draft, receipt]), /preparo/i);
  assert.match(check([draft, accepted, accepted, receipt]), /preparo/i);
  for (const change of [
    { phone: "+5511000000001" }, { eventId: "outro" }, { externalId: "outro" }, { text: "Diferente" },
    { messageType: "template" }, { author: "human" }, { source: "outra" }, { direction: "IN" },
    { textTruncated: true }, { at: "" }, { at: "inválido" }, { deliveryState: "provider_rejected" },
    { messageId: "" }, { providerMessageId: "" },
  ]) assert.match(check([draft, { ...accepted, ...change }, receipt]), /preparo/i);
  for (const change of [{ at: accepted.at }, { messageId: "m" }, { providerMessageId: "m" },
    { textTruncated: true }, { eventId: "" }, { externalId: "" }, { author: "human" }, { direction: "IN" }]) {
    assert.match(check([{ ...draft, ...change }, accepted, receipt]), /preparo/i);
  }
});

test("outras datas ausentes, nova entrada e preparo de terceiro continuam separados", () => {
  const { draft, accepted, receipt, check } = fixturePreparoAmanda();
  assert.match(check([{ ...draft, phone: "+5511000000001" }, receipt]), /com recibo/);
  assert.match(check([draft, accepted, receipt, { ...receipt, at: "" }]), /vínculo/);
  assert.match(check([draft, accepted, receipt, { ...receipt, direction: "IN", at: "" }]), /vínculo/);
  assert.match(check([draft, accepted, { ...receipt, textTruncated: true }]), /sem entrega comprovada/);
  assert.match(check([draft, accepted, receipt], { "Próxima ação": "Verificar horário" }), /Sem resposta/);
});

test("aviso da madrugada não cumpre a promessa de explicar a avaliação pela manhã", () => {
  const { check, draft, accepted, receipt } = fixturePreparoAmanda();
  const item = { "Próxima ação": "Retomar pela manhã e explicar como funciona a avaliação." };
  const ack = text => ({ ...receipt, text: "Anotei sua mensagem sobre avaliação. Como já é madrugada, " + text });
  const night = ack("retomaremos por aqui pela manhã.");
  for (const message of [night, ack("podemos continuar por aqui no horário de atendimento."),
    ack("deixei seu atendimento organizado para retomarmos por aqui pela manhã.")]) {
    assert.match(check([message], item), /Sem resposta/);
  }
  const text = "Na avaliação, a médica explica as opções e responde suas dúvidas.";
  const morning = [{ ...draft, text }, { ...accepted, text }];
  assert.match(check([night, ...morning], item), /sem entrega comprovada/);
  assert.match(check([night, ...morning, { ...receipt, text }], item), /com recibo/);
});

function amandaReviewFixture(){
  const phone="+5511000000000",op={"Opportunity ID":"op",Profissional:"amanda"};
  const queue=[{Telefone:phone,"Chave operacional":"crm:op:3",Fila:"Resposta agora","Última interação":new Date("2026-12-11T12:00Z"),"Status operacional":"Aberto",line:3}];
  const fields={...op,"Telefone (E.164)":Number(phone)};
  const data={queue,crm:[{...fields,Estado:"open",Relacionamento:"engaged_lead",Fase:"Qualificado","Aguardando ação de":"clinic"}],leads:[fields],tasks:[],plans:[],visits:[],messages:[]};
  function push(dir,text,type="text"){
    data.messages.push({...op,Telefone:phone,"Direção":dir,Texto:text,"Tipo de mensagem":type,"Message ID":"m"+data.messages.length,
      "Data e hora":new Date(Date.parse("2026-12-11T11:00Z")+60000*data.messages.length)});
  }
  const ctx=loadContext();
  ctx.hashArquivoConversas_=()=> "b".repeat(64);
  return {ctx,data,push,run:()=>ctx.filasRevisaoAmanda_(data,new Date("2026-12-13T13:00Z")),phone,op};
}

test("promessa preserva responsável, vencimento e revisão até depois da saída",()=>{
  const {run,data,push,phone,op}=amandaReviewFixture();
  push("IN","Valor da cirurgia?");
  push("OUT","Vou confirmar o valor com a equipe.");
  push("IN","Certo");
  assert.equal(run()[0].group,"Compromissos");
  assert.equal(run()[0].later,false);
  data.tasks.push({...op,Telefone:phone,Status:"Pendente",Prazo:new Date("2026-12-12T10:00Z"),Tipo:"procedure_price",line:6});
  push("OUT","Aqui está a referência.");
  const before=JSON.stringify(data),card=run()[0];
  assert.equal(card.later,true);
  assert.equal(card.tasks[0].overdue,true);
  assert.equal(card.tasks[0].owner,"Equipe");
  assert.equal(card.draft,"");
  assert.equal(JSON.stringify(data),before);
  data.queue=[];
  assert.equal(run()[0].taskLine,6);
});

test("separa cuidado, revisão de identidade, pausas e recuperação sem expor pacientes",()=>{
  const {run,data,push,phone,op,ctx}=amandaReviewFixture();
  push("OUT","Posso verificar os horários disponíveis?");
  push("IN","Sim, por favor. Qual o valor da consulta?");
  push("OUT","O valor foi informado. Quer que eu verifique horários?");
  assert.equal(run()[0].group,"Recuperação");
  const html=ctx.painelFilasAmanda_(run(),false);
  assert.ok(!html.includes(phone));
  assert.ok(!html.includes("crm:op:3"));
  assert.match(html,/aside hidden/);
  assert.equal(ctx.riscoTextoAmanda_(run()[0].draft),"unresolved_placeholder");
  assert.equal(ctx.riscoTextoAmanda_(run()[0].draft.replace("[opção confirmada]", "terça às 16h")),"unresolved_placeholder");
  data.visits.push({"Telefone (E.164)":phone,Status:"Agendada"});
  assert.equal(run()[0].group,"Cuidado e agenda");
  data.visits=[];
  data.crm.push({...data.crm[0]});
  assert.equal(run()[0].group,"Revisão interna");
  data.crm.pop();
  for(const k of ["Nunca retomar","Nunca responder com robô","Suspender retomada automática"]){
    data.leads[0][k]=true;assert.equal(run()[0].draft,"");data.leads[0][k]=false;
  }
  data.plans.push({Telefone:phone,"Status do envio":"Programada"});
  assert.equal(run()[0].group,"Aguardar");
  data.plans=[];
  push("IN","Quando decidir, entrarei em contato.");
  assert.equal(run()[0].group,"Aguardar");
  data.crm[0].Profissional="daniel";
  assert.equal(run().length,0);
});

test("não confunde reação, convite informativo, mídia ou horário oferecido com recuperação",()=>{
  const {run,push}=amandaReviewFixture();
  push("IN","Quero uma informação.");
  assert.equal(run()[0].group,"Atendimento");
  push("OUT","Posso explicar a consulta?");
  push("IN","Sim");
  assert.equal(run()[0].draft,"");
  push("IN","Qual o último horário da semana?");
  push("OUT","Atendemos até 18h.");
  assert.match(run()[0].draft,/fim do dia/);
  push("OUT","Terça às 17h ou quarta às 18h?");
  push("IN","👍","reaction");
  assert.equal(run()[0].group,"Aguardar");
  push("IN","","audio");
  assert.equal(run()[0].group,"Revisão interna");
});

test("revisão de mensagem protege também aprovação manual e falha fechada sem fontes",()=>{
  const ctx=loadContext();
  const cols=ctx.mapearCabecalhosCentral_(["Mensagem final","Chave operacional","Fonte","Modo","Status operacional","Programar para"]);
  const check=text=>ctx.prepararAprovacaoRetomadaCentral_([text,"followup:op","Retomada de marketing","Manual","Programado",new Date("2027-01-01")],3,cols,new Date("2026-12-01"));
  const good="https://draamandaschroeder.com.br/conteudos/quanto-custa-blefaroplastia-sao-paulo/";
  assert.equal(ctx.riscoTextoAmanda_(good+"?utm_source=teste"),"");
  assert.equal(check(good).eligible,true);
  for(const bad of ["https:// draamandaschroeder.com.br/",good.replace("sao","sac"),"Você pode aproveitar que ela pediu datas.", "Segue [faixa aprovada]."]){
    assert.ok(ctx.riscoTextoAmanda_(bad));assert.equal(check(bad).eligible,false);
  }
  assert.throws(()=>ctx.carregarFilasAmanda_({getId:()=>"outra"},new Date()),/wrong_target/);
});

test("troca de linha durante a busca invalida o recibo sem revelar o registro de outra pessoa",()=>{
  const {ctx,data}=amandaReviewFixture();
  const id=vm.runInContext("CENTRAL_ATENDIMENTO_CONFIG.spreadsheetId",ctx);
  const item={...data.queue[0],line:2};
  ctx.SpreadsheetApp={getActiveSpreadsheet:()=>({getId:()=>id})};
  ctx.hashArquivoConversas_=s=>s;
  ctx.linhasAuditoriaAmanda_=(_ss,n)=>n==="_CRM_OPORTUNIDADES"?data.crm:[item];
  const key=ctx.chaveRevisaoAmanda_(item);
  let calls=0;
  ctx.consultarReciboAmanda_=()=>{calls++;return "Conferido";};
  assert.match(ctx.conferirReciboPainelAmanda(2,"invalida"),/mudou/);
  assert.equal(calls,0);
  assert.equal(ctx.conferirReciboPainelAmanda(2,key),"Conferido");
  ctx.consultarReciboAmanda_=()=>{item.Telefone="outro";return "Não mostrar";};
  assert.match(ctx.conferirReciboPainelAmanda(2,key),/mudou/);
});

test("pedido claro permanece visível para revisão sem rascunho se houver pendência",()=>{
  const {data,run,push,op,phone}=amandaReviewFixture();
  push("OUT","Bom dia, tudo bem? A senhora gostaria de verificar a disponibilidade de horários?");
  push("IN","Bom dia sim por favor e você também me passa o valor da consulta");
  push("IN","Quero entender por onde começar.");
  data.plans.push({Telefone:phone,"Status do envio":"Enviada","Enviado em":new Date("2026-09-01")});
  assert.equal(run()[0].group,"Recuperação");
  data.tasks.push({...op,Telefone:phone,Status:"Pendente",Tipo:"human_review",line:8});
  assert.equal(run()[0].recovery,true);
  assert.equal(run()[0].draft,"");
  data.leads[0]["Nunca retomar"]=true;
  assert.equal(run()[0].recovery,false);
  assert.equal(run()[0].tasks.length,1);
});

test("revisão aceita páginas oficiais e mantém a lista alinhada ao site e ao envio",()=>{
  const ctx=loadContext(), base="https://draamandaschroeder.com.br";
  const sitemap=fs.readFileSync(new URL("../../sitemap.xml",import.meta.url),"utf8");
  const delivery=fs.readFileSync(new URL("../../netlify/functions/lib/outbound-reply-gate.mjs",import.meta.url),"utf8");
  assert.ok(delivery.includes(ctx.riscoTextoAmanda_.toString()));
  const paths=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  assert.ok(paths.length>40);
  assert.ok(paths.every(url=>ctx.riscoTextoAmanda_(url)===""));
  assert.equal(ctx.riscoTextoAmanda_(base+"/pagina-nao-existente/"),"malformed_clinic_url");
});

test("Aviso da madrugada permanece pendente mesmo com agradecimento",()=>{
  const {run,push}=amandaReviewFixture();
  push("IN","Qual o valor?");push("OUT","Como já é madrugada, podemos continuar por aqui no horário de atendimento.");push("IN","Obrigada");
  assert.match(run()[0].action,/Retorno da manhã/);assert.equal(run()[0].draft,"");
  push("OUT","A consulta custa R$ 500.");assert.equal(run()[0].later,true);
});

function exemploReciboAmanda(price=false) {
  const ctx=loadContext(), phone="+5511000000000";
  const time=h=>new Date("2026-12-11T"+h+":00Z");
  const now=time("15:00");
  const decision={phone,uniqueContact:true,professional:"amanda",opportunityId:"op",stage:"Novo",
    relationship:"new_lead",state:"open",expectedParty:"clinic",updatedAt:time("05:00"),owner:"bruna",
    nextAction:"Retomar pela manhã",version:7};
  const question=price?"Olá! Gostaria de uma faixa geral de valores para o lifting facial como ponto de partida.":
    "Olá! Tenho interesse em lifting facial com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.";
  const text=price?"O lifting facial tem uma referência entre R$ 26 mil e R$ 42 mil. O orçamento é individual.":
    "Na avaliação para o lifting facial, a Dra. Amanda explica limites e recuperação.";
  const row={opportunityId:"op",professional:"amanda",direcao:"IN",messageId:"m1",dataHora:time("04:00"),texto:question};
  const log=[row,{...row,messageId:"m2",direcao:"OUT",dataHora:time("04:01"),source:"bruna",
    texto:"Como já é madrugada, retomaremos por aqui pela manhã."}];
  const base={schemaVersion:2,phone,messageType:"text",textTruncated:false};
  const anchor={...base,eventId:"in",direction:"IN",author:"patient",messageId:"m1",at:time("04:00").toISOString(),text:question+"\nRef. G26LIFT-123"};
  const out={...base,direction:"OUT",messageId:"morning",providerMessageId:"p",eventId:"reply",
    author:"bruna",text,at:time("11:00").toISOString(),deliveryState:"accepted_not_delivered"};
  const delivered={...out,author:"clinic_unspecified",eventId:"status",deliveryState:"delivered"};
  const records=[anchor,out,delivered];
  const check=(r=records)=>ctx.evidenciaFilaAmanda_(decision,log,r,now);
  const run=(read=()=>records)=>{
    const items={},ds={[phone]:decision},history={[phone]:log};
    ctx.projetarDecisoesCanonicasCentral_(items,ds,history,{},{},now);
    const status=ctx.conciliarFilaAmanda_(items,ds,history,now,read);
    return {item:items[phone],status};
  };
  return {ctx,phone,now,decision,log,anchor,out,delivered,records,check,run};
}

for(const price of [true,false]) test("retorno da manhã entregue encerra apenas a pendência visual · "+(price?"valor":"avaliação"),()=>{
  const {check,run,decision,log,records}=exemploReciboAmanda(price);
  const before=JSON.stringify([decision,log,records]);
  assert.equal(check().closed,true);
  const {item}=run();
  assert.equal(item.status,"Concluído");
  assert.equal(item.approvalBrunaEligible,false);
  assert.equal(item.finalMessage,"");
  assert.equal(item.mode,"Silêncio");
  assert.equal(JSON.stringify([decision,log,records]),before);
  assert.equal(run(()=>[]).item.queue,"Resposta agora");
  assert.equal(run(()=>{throw Error("quota")}).status,"read_incomplete");
});

test("vínculo, recibo, conteúdo, versão e entrada posterior protegem a fila",()=>{
  const {check,run,decision,log,anchor,out,delivered}=exemploReciboAmanda();
  assert.equal(check([anchor,out]).closed,false);
  assert.equal(run(()=>[anchor,out]).item.queue,"Revisão técnica");
  for(const change of [{deliveryState:"sent"},{deliveryState:"failed"},{deliveryState:"provider_rejected"},
      {textTruncated:true},{messageType:"template"},{providerMessageId:"different"},{phone:"+5511999999999"},
      {text:"Vou confirmar"},{at:"2027-01-01T00:00:00Z"}])
    assert.ok(!check([anchor,out,{...delivered,...change}])?.closed);
  for(const change of [{messageId:"other"},{text:anchor.text+" Tenho outra dúvida"},{at:""},{textTruncated:true}])
    assert.ok(!check([{...anchor,...change},out,delivered])?.closed);
  assert.equal(check([anchor,out,delivered,{...anchor,messageId:"later",at:"2026-12-11T13:00Z"}]),null);
  assert.equal(check([anchor,out,delivered,{...anchor,messageType:"reaction",messageId:"rx",at:"2026-12-11T13:00Z"}]).closed,true);
  assert.ok(!check([anchor,out,delivered,{...out,eventId:"pending",deliveryState:"prepared_not_sent",at:""}])?.closed);
  for(const patch of [{state:"closed"},{professional:"daniel"},{uniqueContact:false},{ambiguous:true},
    {stage:"Consulta agendada"},{relationship:"active_postop"},{updatedAt:new Date(0)}]){
    const old={...decision};Object.assign(decision,patch);assert.equal(check(),null);Object.assign(decision,old);
  }
  log.push({...log[0],messageId:"new",texto:"Tenho outra dúvida",dataHora:new Date("2026-12-11T12:00Z")});
  assert.equal(check(),null);
});

test("uma saída humana sobre o horário vai para conferência, sem marcar entrega",()=>{
  const {decision,log,anchor,out,check,run}=exemploReciboAmanda();
  decision.nextAction="Informar o último horário disponível";
  log[0].texto=anchor.text="Qual o último horário para consulta?";
  log.pop();
  const r=[anchor,{...out,author:"human",deliveryState:"",text:"Atendemos até 18h."}];
  assert.equal(check(r).closed,false);
  assert.equal(run(()=>r).item.queue,"Revisão técnica");
  assert.equal(check([anchor,{...r[1],text:"Vou confirmar se atende até 18h."}]),null);
});

test("arquivo privado limitado, sem usar resultados parciais ou registros adulterados",()=>{
  const {ctx,phone,now,anchor}=exemploReciboAmanda();
  const hash="a".repeat(64);
  ctx.hashArquivoConversas_=()=>hash;
  ctx.DriveApp={Access:{PRIVATE:1}};
  let count=2,access=1;
  const meta={kind:"backup_metadata",schemaVersion:2,revision:hash};
  const file={getName:()=>"conversa_"+hash+".jsonl",getSharingAccess:()=>access,
    getBlob:()=>({getDataAsString:()=>JSON.stringify(meta)+"\n"+JSON.stringify(anchor)+"\n"})};
  ctx.pastaPrivadaArquivoConversas_=()=>({searchFiles:q=>{
    assert.match(q,/trashed = false/);assert.ok(q.includes(phone.slice(1)));
    return {hasNext:()=>count>0,next:()=>{count--;return file;}};
  }});
  const read=()=>ctx.lerRecibosCentralAmanda_([phone],now);
  assert.equal(read().length,1);
  count=81;assert.throws(read,/partial_archive/);
  count=1;access=0;assert.throws(read,/archive_access/);
  count=1;access=1;meta.revision="invalid";assert.throws(read,/integrity/);
});

test("pergunta de preço seguida de certo preserva prazo e responsável sem criar tarefa externa",()=>{
  const {push,run,data,ctx}=amandaReviewFixture();
  push("IN","Qual é o valor da otoplastia?");
  push("OUT","Vou confirmar o valor com a equipe.");
  push("IN","Certo");
  const card=run()[0];
  assert.equal(card.intent,"Pesquisa inicial");
  assert.equal(card.tasks[0].overdue,true);
  assert.equal(card.tasks[0].owner,"Equipe");
  assert.equal(data.tasks.length,0);
  assert.match(ctx.painelFilasAmanda_([card],false),/prazo vencido/);
  push("OUT","Vou verificar a agenda.");
  assert.match(ctx.painelFilasAmanda_(run(),false),/Promessa anterior/);
});

test("a intenção separa pesquisa, avaliação e agenda, inclusive sem cadastro de fase nova",()=>{
  for(const [q,expected] of [
    ["Olá! Tenho interesse em lifting facial com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.","Pesquisa inicial"],
    ["Quanto custa a consulta?","Interesse na avaliação"],["Tem avaliação online?","Interesse na avaliação"],
    ["Quero agendar","Interesse em horários"],["Em janeiro eu vejo. Obrigada","Pausa ou decisão da pessoa"]]){
    const {push,run,data}=amandaReviewFixture();push("IN",q);
    assert.equal(run()[0].intent,expected);
    data.queue[0].Fila="Aguardando paciente";
    assert.equal(run()[0].draft,"");assert.equal(run()[0].recovery,false);
  }
  const {push,run}=amandaReviewFixture();
  push("IN","Quero agendar se o horário funcionar");
  assert.equal(run()[0].draft,"");
});

test("compromisso hospitalar mantém prazo e mostra a resposta da equipe sem liberar contato",()=>{
  const {data,run,push,phone,op}=amandaReviewFixture();
  data.tasks.push({...op,Telefone:phone,Status:"Pendente",Tipo:"hospital_quote",line:7,
    "Criado em":new Date("2026-12-11T10:59Z"),Prazo:new Date("2026-12-11T15:00Z")});
  data.queue.unshift({...data.queue[0],"Chave operacional":"commitment:old",Fila:"Pendência vencida"});
  push("IN","O hospital pode mudar o orçamento?");
  push("OUT","O valor do hospital depende da avaliação.");
  data.messages.at(-1).Origem="equipe_humana";
  const cards=run();
  assert.equal(cards.length,1);
  assert.match(cards[0].action,/resposta humana/);
  assert.equal(cards[0].tasks[0].overdue,true);
  assert.equal(cards[0].draft,"");
  assert.equal(data.tasks[0].Status,"Pendente");
  data.tasks[0]["Criado em"]=new Date("2026-12-11T11:03Z");
  assert.doesNotMatch(run()[0].action,/resposta humana/);
});

for(const [label,turns,signal] of [
  ["pergunta", [["IN","Qual o valor da consulta?"]],"Pergunta sem resposta registrada"],
  ["saída", [["IN","Quanto custa?"],["OUT","A consulta custa R$ 500."]],"Preço informado · sem nova pergunta"],
  ["novo pedido", [["OUT","A consulta custa R$ 500."],["IN","Queria agendar uma consulta para mastopexia."]],"Pedido de horário"],
  ["pendência", [["IN","Quero agendar segunda às 10h."],["OUT","Pedi à equipe da Dra. Amanda que confira a agenda para segunda às 10h."]],"Retorno da equipe a conferir"],
  ["oferta", [["OUT","Tenho terça às 17h ou quarta às 15h."]],"Horários oferecidos · conferir escolha"],
  ["pausa", [["IN","Vou pensar com calma."]],"Pausa solicitada"],
  ["sem registro", [["IN","Já agendei a consulta."],["IN","Obrigada!"]],"Possível agendamento sem registro"],
]) test("fila local · "+label,()=>{
  const {ctx,run,data,push,phone}=amandaReviewFixture();
  for(const turn of turns)push(...turn);
  const before=JSON.stringify(data),card=run()[0];
  assert.equal(card.signal,signal);
  const html=ctx.painelFilasAmanda_(run(),true);
  assert.ok(html.includes(signal));
  assert.ok(!html.includes(phone));
  assert.equal(JSON.stringify(data),before);
  if(label==="sem registro"){
    assert.equal(card.group,"Revisão interna");
    assert.equal(card.draft,"");
    assert.equal(card.recovery,false);
    data.visits.push({"Telefone (E.164)":phone,Status:"Agendada"});
    assert.equal(run()[0].group,"Cuidado e agenda");
    assert.ok(!run()[0].signal);
  }
  if(label==="pendência")assert.equal(card.group,"Compromissos");
});

test("fila local · pergunta sobre confirmação e telefone ambíguo não geram confirmação",()=>{
  const {run,data,push}=amandaReviewFixture();
  push("IN","Minha consulta está marcada?");
  assert.notEqual(run()[0].signal,"Possível agendamento sem registro");
  data.crm.push({...data.crm[0]});
  assert.ok(!run()[0].signal);
  assert.equal(run()[0].group,"Revisão interna");
});
