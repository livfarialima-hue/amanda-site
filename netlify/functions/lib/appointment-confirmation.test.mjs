import assert from "node:assert/strict";
import test from "node:test";
import { appendConversationTurn, hydrateConversationMemory } from "./conversation-memory.mjs";
import {
  buildBookedAppointmentReply,
  detectConfirmedAppointment,
  detectManualAppointment,
  detectPatientAppointmentSelection,
  detectPatientAppointmentReply,
  isManualAppointmentSyncCommand,
} from "./appointment-confirmation.mjs";

test("audio evidence cannot authorize a later appointment after memory persistence or ledger hydration", async () => {
  let value, etag = 0;
  const options = { now: Date.parse("2026-10-14T12:00:00Z"), getStoreImpl: () => ({
    getWithMetadata: async () => value ? { data: structuredClone(value), etag: String(etag) } : null,
    setJSON: async (_key, next) => { value = structuredClone(next); return { modified: true, etag: String(++etag) }; },
  }) };
  const phone = "+5511900000000", at = "2026-10-14T11:59:00Z";
  const text = "Sua consulta com a Dra. Amanda ficou agendada para 16/10/2026 às 14:00.";
  await appendConversationTurn({ phone, role: "assistant", source: "human", messageType: "audio", eventId: "voice", at, text }, options);
  assert.equal(value.turns[0].messageType, "audio");
  for (const history of [value.turns, [{ role: "assistant", source: "human", text: "[Transcrição automática de áudio] " + text, at }]]) {
    for (const detect of [detectPatientAppointmentSelection, detectManualAppointment, detectConfirmedAppointment]) {
      assert.equal(detect({ currentText: "Ok", recentConversation: history, at, professionalHint: "amanda" }), null);
    }
  }
  const hydrated = await hydrateConversationMemory({ phone, turns: [{ role: "user", source: "patient", messageType: "audio", eventId: "voice-patient", at: "2026-10-14T11:59:05Z", text: "Quero o primeiro horário." }] }, options);
  assert.equal(hydrated.historyAfter.find(t => t.eventId === "voice-patient").messageType, "audio");
  const oldOffer = { role: "assistant", text: "Sua consulta com a Dra. Amanda ficou agendada para 16/10/2026 às 14:00.", at };
  assert.equal(detectPatientAppointmentSelection({ currentText: "Ok", recentConversation: [oldOffer, ...hydrated.historyAfter], at, professionalHint: "amanda" }), null);
  assert.ok(detectPatientAppointmentSelection({ currentText: "Ok", recentConversation: [...hydrated.historyAfter, oldOffer], at, professionalHint: "amanda" }));
});

test("detects a confirmed appointment from recent Portuguese context", () => {
  const result = detectConfirmedAppointment({
    currentText: "Confirmado!",
    at: "2026-07-27T16:50:00-03:00",
    professionalHint: "amanda",
    recentConversation: [
      { text: "Terça" },
      { text: "Manhã às 09h ou à tarde 16h?" },
      { text: "Umas 11 pode" },
      { text: "Pode sim! Dá pra te receber às 11h" },
    ],
  });

  assert.deepEqual(result, {
    scheduledDate: "2026-07-28",
    scheduledTime: "11:00",
    professional: "Dra. Amanda",
    consultationType: "Consulta presencial",
    location: "Clínica LIV Faria Lima",
    status: "Consulta agendada",
    source: "WhatsApp — confirmação de agendamento detectada",
  });
});

test("requires confirmation plus both date and time", () => {
  assert.equal(
    detectConfirmedAppointment({
      currentText: "Confirmado!",
      at: "2026-07-27T16:50:00-03:00",
      recentConversation: [{ text: "Pode ser às 11h" }],
    }),
    null,
  );
  assert.equal(
    detectConfirmedAppointment({
      currentText: "Obrigada!",
      at: "2026-07-27T16:50:00-03:00",
      recentConversation: [
        { text: "Amanhã às 11h" },
      ],
    }),
    null,
  );
});

test("understands explicit dates and teleconsultation", () => {
  const result = detectConfirmedAppointment({
    currentText:
      "Sua teleconsulta ficou agendada para 30/07 às 14:30.",
    at: "2026-07-27T10:00:00-03:00",
    professionalHint: "amanda",
  });

  assert.equal(result.scheduledDate, "2026-07-30");
  assert.equal(result.scheduledTime, "14:30");
  assert.equal(result.consultationType, "Teleconsulta");
  assert.equal(result.location, "Teleconsulta");
});

test("records a clear patient confirmation only in confirmed appointment context", () => {
  const result = detectPatientAppointmentReply({
    currentText: "Ok, obrigada!",
    at: "2026-07-27T16:55:00-03:00",
    recentConversation: [
      {
        role: "assistant",
        text: "Perfeito, sua consulta ficou agendada para amanhã às 11h.",
      },
      { role: "user", text: "Obrigada" },
    ],
  });

  assert.deepEqual(result, {
    scheduledDate: "2026-07-28",
    scheduledTime: "11:00",
    state: "confirmed",
  });
});

test("recognizes attendance confirmation with a greeting and does not book the slot again", () => {
  const context = [
    {
      role: "assistant",
      source: "equipe_humana",
      text:
        "Bom dia, tudo bem? Você tem um horário agendado com a Dra. Amanda hoje às 15:00. Posso confirmar sua presença?",
    },
    {
      role: "user",
      text: "Bom dia! Pode sim",
    },
  ];

  assert.equal(
    detectPatientAppointmentSelection({
      currentText: "Bom dia! Pode sim",
      recentConversation: context,
      at: "2026-08-13T09:59:00-03:00",
    }),
    null,
  );
  assert.deepEqual(
    detectPatientAppointmentReply({
      currentText: "Bom dia! Pode sim",
      recentConversation: context,
      at: "2026-08-13T09:59:00-03:00",
    }),
    {
      scheduledDate: "2026-08-13",
      scheduledTime: "15:00",
      state: "confirmed",
    },
  );
});

test("uses an existing scheduled relationship when the reminder is absent from memory", () => {
  assert.deepEqual(
    detectPatientAppointmentReply({
      currentText: "Bom dia! Pode sim",
      recentConversation: [],
      at: "2026-08-13T09:59:00-03:00",
      appointmentScheduled: true,
    }),
    { state: "confirmed" },
  );
});

test("records a rescheduling request without treating a thank-you as confirmation", () => {
  const context = [
    {
      role: "assistant",
      text: "Sua consulta ficou agendada para 30/07 às 14h.",
    },
  ];

  assert.equal(
    detectPatientAppointmentReply({
      currentText: "Obrigada!",
      at: "2026-07-27T16:55:00-03:00",
      recentConversation: context,
    }),
    null,
  );

  assert.deepEqual(
    detectPatientAppointmentReply({
      currentText: "Não vou conseguir ir, podemos remarcar?",
      at: "2026-07-27T16:55:00-03:00",
      recentConversation: context,
    }),
    {
      scheduledDate: "2026-07-30",
      scheduledTime: "14:00",
      state: "reschedule_requested",
    },
  );
});

test("mudanças em outros compromissos não suspendem o lembrete da consulta", () => {
  for (const currentText of [
    "Quero mudar a data da viagem.", "Preciso alterar a data de vencimento da fatura.",
    "Não vou conseguir viajar.", "Não posso ir ao cinema.", "Não vou conseguir cancelar o voo.",
    "Não vou conseguir comparecer ao trabalho.", "Não posso ir trabalhar amanhã.",
    "Não posso comparecer à reunião.", "Não vou conseguir.", "Não vou conseguir ir ao trabalho.",
    "Preciso remarcar o exame, a consulta está confirmada.", "Quero cancelar a viagem para ir à consulta.",
    "Gostaria de cancelar minha cirurgia.", "Preciso remarcar a consulta do dentista.",
    "Minha tia quer remarcar.", "Preciso mudar a consulta do meu filho.", "Outro dia eu ligo.",
  ]) {
    assert.equal(detectPatientAppointmentReply({ currentText, appointmentScheduled: true }), null, currentText);
  }
});

test("prazo, política, hipóteses e recusas não são pedidos de mudança", () => {
  for (const currentText of [
    "Até quando posso remarcar a consulta?", "Qual é o prazo para cancelar?",
    "Qual é o prazo para trocar a data da consulta?", "Posso trocar a data até quando?",
    "Como faço para remarcar?", "Tem multa para cancelar?", "É possível remarcar?",
    "Preciso remarcar?", "Se eu não puder ir, posso reagendar?", "Talvez precise de outro horário.",
    "Não precisa remarcar.", "Prefiro não alterar o horário.", "Não quero mudar a data.",
    "Não tenho interesse em cancelar.", "Não quero cancelar nem remarcar.",
    "Confirmo minha presença, não vou remarcar.",
    "Não quero cancelar/remarcar.", "Posso cancelar a consulta", "Posso remarcar?",
    "Pensei em cancelar, mas vou comparecer.", "Só quero confirmar, sem alterar a data.",
    "Quero remarcar, mas ainda não decidi.", "Confirmo a consulta, não quero outro dia.",
    "Oi, tudo bem? Qual o prazo para remarcar a consulta?",
    "Preciso remarcar o exame porque vou viajar.",
    "Vou cancelar a consulta do dentista porque estou doente.",
    "Quero remarcar a consulta, mas mudei de ideia.",
    "Oi, tudo bem? Preciso remarcar a consulta?",
  ]) {
    assert.equal(detectPatientAppointmentReply({ currentText, appointmentScheduled: true }), null, currentText);
  }
});

test("pedido direto e impossibilidade de ir sinalizam revisão da consulta já marcada", () => {
  const reminder = {
    role: "assistant",
    text: "Sua consulta ficou agendada para 18/12/2026 às 14h. Pode confirmar sua presença?",
  };
  for (const currentText of [
    "Oi, gostaria de remarcar minha consulta, por favor!", "Preciso cancelar a consulta.",
    "Oi, tudo bem? Preciso remarcar minha consulta.",
    "Preciso desmarcar minha consulta, tive um imprevisto.",
    "Preciso remarcar minha consulta porque vou viajar.",
    "Por favor, pode remarcar a consulta para quarta de manhã?",
    "Não vou conseguir comparecer amanhã, estou doente.",
    "Desculpa, mas não consigo ir à consulta de amanhã.",
    "Posso trocar a data?", "Podemos reagendar para outro dia?", "Pode mudar o horário da consulta?",
    "Preciso de outro horário.", "Pode ser outro dia?", "Quero alterar minha consulta para amanhã.",
    "Podem reagendar para o dia 22/12 às 10h?", "Preciso adiar minha consulta para terça-feira.",
    "Não quero cancelar, preciso remarcar.", "Não quero reagendar, prefiro cancelar.",
    "Não quero cancelar a consulta, só trocar o dia.", "Não consigo ir nesse horário.",
    "Não quero cancelar, quero apenas remarcar.", "Não consigo comparecer e preciso reagendar.",
    "Não vou comparecer.", "Não posso ir.", "Amanhã não consigo ir à consulta.",
    "Surgiu um imprevisto, não poderei comparecer.", "Não vou conseguir ir, podemos remarcar?",
    "Não consigo nesse horário.", "Não poderei estar presente.", "Infelizmente não vou conseguir.",
  ]) {
    assert.equal(detectPatientAppointmentReply({ currentText }), null, currentText);
    for (const recentConversation of [[reminder], [reminder, { role: "user", text: currentText }]]) {
      const reply = detectPatientAppointmentReply({ currentText, recentConversation, at: "2026-12-16T13:00:00Z" });
      assert.deepEqual(reply, {
        state: "reschedule_requested", scheduledDate: "2026-12-18", scheduledTime: "14:00",
      }, currentText);
    }
  }
});

test("áudio não autoriza a alteração, mesmo com consulta agendada", () => {
  const currentText = "Quero remarcar a consulta.";
  for (const prefix of ["[Transcrição automática de áudio]", "[Transcrição incerta de áudio]", "[Áudio]"]) {
    assert.equal(detectPatientAppointmentReply({ currentText: prefix + " " + currentText, appointmentScheduled: true }), null);
  }
  assert.equal(detectPatientAppointmentReply({
    currentText, appointmentScheduled: true,
    recentConversation: [{ role: "user", messageType: "audio", text: currentText }],
  }), null);
});

test("recognizes an exact numbered option from the proposed slots", () => {
  const result = detectPatientAppointmentSelection({
    currentText: "Pode ser a segunda opção, por favor",
    recentConversation: [
      {
        role: "assistant",
        source: "human",
        text: [
          "Para a avaliação com a Dra. Amanda, temos estas opções:",
          "1. segunda-feira (03/08/2026) às 08:00",
          "2. terça-feira (04/08/2026) às 10:00",
          "3. quinta-feira (06/08/2026) às 14:00",
        ].join("\n"),
      },
      {
        role: "user",
        text: "Pode ser a segunda opção, por favor",
      },
    ],
  });

  assert.deepEqual(result, {
    option: 2,
    scheduledDate: "2026-08-04",
    scheduledTime: "10:00",
    professional: "Dra. Amanda",
    consultationType: "Consulta presencial",
    location: "Clínica LIV Faria Lima",
    status: "Consulta agendada",
    source:
      "WhatsApp — opção de horário escolhida pela paciente",
  });
});

test("recognizes a unique weekday and time from the proposed slots", () => {
  const result = detectPatientAppointmentSelection({
    currentText: "Terça às 10h funciona para mim",
    at: "2026-08-02T10:00:00-03:00",
    professionalHint: "amanda",
    recentConversation: [
      {
        role: "assistant",
        text: [
          "1. segunda-feira (03/08/2026) às 08:00",
          "2. terça-feira (04/08/2026) às 10:00",
          "3. quinta-feira (06/08/2026) às 10:00",
        ].join("\n"),
      },
    ],
  });

  assert.equal(result?.scheduledDate, "2026-08-04");
  assert.equal(result?.scheduledTime, "10:00");
});

test("resolves weekday plus day-of-month against the offered slot instead of the next weekday", () => {
  const result = detectPatientAppointmentSelection({
    currentText: "Quinta 24 às 14",
    at: "2026-08-20T09:21:00-03:00",
    professionalHint: "amanda",
    recentConversation: [
      {
        role: "assistant",
        at: "2026-08-20T08:26:00-03:00",
        text: [
          "Na última semana de setembro temos horários:",
          "Segunda 21/09 às 10:00",
          "Terça 22/09 às 15:00",
          "Quinta 24/09 às 14:00",
        ].join("\n"),
      },
    ],
  });

  assert.equal(result?.scheduledDate, "2026-09-24");
  assert.equal(result?.scheduledTime, "14:00");
});

test("does not choose an ambiguous or unoffered slot", () => {
  const context = [
    {
      role: "assistant",
      text: [
        "1. segunda-feira (03/08/2026) às 08:00",
        "2. terça-feira (04/08/2026) às 10:00",
        "3. quinta-feira (06/08/2026) às 10:00",
      ].join("\n"),
    },
  ];

  assert.equal(
    detectPatientAppointmentSelection({
      currentText: "Pode ser às 10h",
      recentConversation: context,
    }),
    null,
  );
  assert.equal(
    detectPatientAppointmentSelection({
      currentText: "Prefiro sexta às 11h",
      recentConversation: context,
    }),
    null,
  );
});

test("captures a manually negotiated slot from natural conversation", () => {
  const recentConversation = [
    {
      role: "assistant",
      at: "2026-08-01T15:40:04-03:00",
      text: [
        "Temos segunda 03/08 às 10h",
        "segunda 10/08 às 10h",
        "sexta 28/08 às 14h.",
      ].join("\n"),
    },
    {
      role: "assistant",
      at: "2026-08-01T17:45:27-03:00",
      text: "Consegui segunda às 08h, te atenderia?",
    },
    {
      role: "assistant",
      at: "2026-08-01T17:47:18-03:00",
      text: "Caso sábado fique melhor, dia 22/08 às 08h também é possível.",
    },
    { role: "user", text: "essa segunda agora?" },
    { role: "user", text: "pode sim" },
  ];

  const result = detectPatientAppointmentSelection({
    currentText: "pode sim",
    recentConversation,
    at: "2026-08-01T18:08:04-03:00",
    professionalHint: "amanda",
  });

  assert.equal(result?.scheduledDate, "2026-08-03");
  assert.equal(result?.scheduledTime, "08:00");
});

test("assembles a day and time negotiated across messages and confirms silently", () => {
  const recentConversation = [
    {
      role: "assistant",
      source: "equipe_humana",
      text: "Temos horário nos dias 12 ou 13.",
    },
    {
      role: "user",
      text: "Pode ser no dia 12, poderia ser às 11h?",
    },
    {
      role: "assistant",
      source: "equipe_humana",
      text: "Este horário está perfeito. Podemos combinar?",
    },
    {
      role: "user",
      text: "Podemos! Combinado",
    },
  ];

  const result = detectPatientAppointmentSelection({
    currentText: "Podemos! Combinado",
    recentConversation,
    at: "2026-08-03T20:56:00-03:00",
    professionalHint: "amanda",
  });

  assert.equal(result?.scheduledDate, "2026-08-12");
  assert.equal(result?.scheduledTime, "11:00");
  assert.equal(result?.professional, "Dra. Amanda");
  assert.equal(result?.silentConfirmation, true);
});

test("recognizes the manual closing used after the patient accepted", () => {
  const result = detectManualAppointment({
    currentText: "Combinado então! Agradecemos e até lá",
    at: "2026-08-01T18:08:22-03:00",
    professionalHint: "amanda",
    recentConversation: [
      {
        role: "assistant",
        at: "2026-08-01T17:45:27-03:00",
        text: "Consegui segunda às 08h, te atenderia?",
      },
      { role: "user", text: "essa segunda agora?" },
      { role: "user", text: "pode sim" },
    ],
  });

  assert.equal(result?.confidence, "confirmed");
  assert.equal(result?.scheduledDate, "2026-08-03");
  assert.equal(result?.scheduledTime, "08:00");
});

test("treats a complete structured booking receipt as a confirmed Daniel appointment", () => {
  const result = detectManualAppointment({
    currentText: `*Comprovante de Agendamento:*

*Nome:* Paciente Exemplo

*Data:* 18/08/2026 - 3\u00aa Feira
*Hor\u00e1rio:* 14h00
*M\u00e9dico:* Dr. Daniel Added
*Endere\u00e7o:* Rua Pais Leme, 215, Conjunto 710, Pinheiros, S\u00e3o Paulo - SP
*Retorno*: Em at\u00e9 30 dias

*Valor da consulta:* R$ 700,00
*Formas de pagamento:* Dinheiro ou PIX

Atenciosamente, Bruna`,
    at: "2026-08-15T10:00:00-03:00",
  });

  assert.deepEqual(result, {
    patientName: "Paciente Exemplo",
    scheduledDate: "2026-08-18",
    scheduledTime: "14:00",
    professional: "Dr. Daniel",
    consultationType: "Consulta presencial",
    location: "Clínica LIV Faria Lima",
    status: "Consulta agendada",
    source: "WhatsApp - comprovante estruturado de agendamento",
    confidence: "confirmed",
  });
});

test("accepts the same structured receipt for Dra. Amanda", () => {
  const result = detectManualAppointment({
    currentText: `Comprovante de Agendamento:
Nome: Ana Maria
Data: 19/08/2026 - 4\u00aa Feira
Hor\u00e1rio: 09:30
M\u00e9dico: Dra. Amanda Schroeder`,
    at: "2026-08-15T10:00:00-03:00",
  });

  assert.equal(result?.patientName, "Ana Maria");
  assert.equal(result?.professional, "Dra. Amanda");
  assert.equal(result?.scheduledDate, "2026-08-19");
  assert.equal(result?.scheduledTime, "09:30");
  assert.equal(result?.confidence, "confirmed");
});

test("classifies the zero-value Amanda receipt pattern as a procedure", () => {
  const result = detectManualAppointment({
    currentText: `Comprovante de Agendamento:
Nome: Paciente Procedimento
Data: 20/08/2026 - 5ª Feira
Horário: 10h00
Médico: Dra. Amanda Schroeder
Endereço: Rua Pais Leme, 215, Conjunto 710, Pinheiros, São Paulo - SP
Retorno: não se aplica

Valor da consulta: R$ 0,00
Formas de pagamento: não se aplica

Atenciosamente, Bruna`,
    at: "2026-08-17T12:42:00-03:00",
  });

  assert.equal(result?.professional, "Dra. Amanda");
  assert.equal(result?.consultationType, "Procedimento");
  assert.equal(result?.scheduledDate, "2026-08-20");
  assert.equal(result?.scheduledTime, "10:00");
  assert.equal(result?.confidence, "confirmed");
});

test("does not schedule an incomplete or internally inconsistent structured receipt", () => {
  const missingDoctor = detectManualAppointment({
    currentText: `Comprovante de Agendamento:
Nome: Ana Maria
Data: 19/08/2026
Hor\u00e1rio: 09:30`,
    at: "2026-08-15T10:00:00-03:00",
  });
  const wrongWeekday = detectManualAppointment({
    currentText: `Comprovante de Agendamento:
Nome: Ana Maria
Data: 19/08/2026 - 3\u00aa Feira
Hor\u00e1rio: 09:30
M\u00e9dico: Dra. Amanda`,
    at: "2026-08-15T10:00:00-03:00",
  });
  const invalidDate = detectManualAppointment({
    currentText: `Comprovante de Agendamento:
Nome: Ana Maria
Data: 31/02/2026
Hor\u00e1rio: 09:30
M\u00e9dico: Dra. Amanda`,
    at: "2026-01-15T10:00:00-03:00",
  });

  assert.equal(missingDoctor, null);
  assert.equal(wrongWeekday, null);
  assert.equal(invalidDate, null);
});

test("does not schedule a structured receipt for an unsupported professional", () => {
  const result = detectManualAppointment({
    currentText: `Comprovante de Agendamento:
Nome: Ana Maria
Data: 19/08/2026
Hor\u00e1rio: 09:30
M\u00e9dico: Dr. Henrique Lane Staniak`,
    at: "2026-08-15T10:00:00-03:00",
  });

  assert.equal(result, null);
});

test("preserves a confirmed manual appointment when the closing omits the time", () => {
  const result = detectManualAppointment({
    currentText: "Combinado então! Agradecemos e até lá",
    at: "2026-08-01T18:08:22-03:00",
    professionalHint: "amanda",
    recentConversation: [
      {
        role: "assistant",
        at: "2026-08-01T17:45:27-03:00",
        text: "Consegui segunda 03/08, te atender?",
      },
      { role: "user", text: "essa segunda agora?" },
      { role: "user", text: "pode sim" },
    ],
  });

  assert.equal(result?.confidence, "confirmed_partial");
  assert.equal(result?.scheduledDate, "2026-08-03");
  assert.equal(result?.scheduledTime, null);
  assert.deepEqual(result?.missingFields, ["scheduledTime"]);
});

test("recognizes the natural negotiation used for a Tuesday evening slot", () => {
  const result = detectManualAppointment({
    currentText: "Combinado!",
    at: "2026-08-01T19:39:20-03:00",
    professionalHint: "amanda",
    recentConversation: [
      {
        role: "assistant",
        at: "2026-08-01T19:38:00-03:00",
        text: "Terça às 16h ou 20h funcionaria para você?",
      },
      { role: "user", text: "Às 20 seria ótimo" },
    ],
  });

  assert.equal(result?.confidence, "confirmed");
  assert.equal(result?.scheduledDate, "2026-08-04");
  assert.equal(result?.scheduledTime, "20:00");
});

test("recognizes a sent reminder as an explicit complete appointment record", () => {
  const result = detectManualAppointment({
    currentText:
      "Este é um lembrete da sua consulta com Dra. Amanda, marcada para 03/08/2026, amanhã, às 08:00.",
    at: "2026-08-02T15:08:00-03:00",
    recentConversation: [],
  });

  assert.equal(result?.confidence, "confirmed");
  assert.equal(result?.scheduledDate, "2026-08-03");
  assert.equal(result?.scheduledTime, "08:00");
});

test("never records or blocks a slot for Dr. Henrique Staniak", () => {
  const result = detectManualAppointment({
    currentText:
      "Agendamento confirmado. Nome: José Carlos. Data: 05/08/2026. Horário: 15h00. Médico: Dr. Henrique Lane Staniak.",
    at: "2026-08-03T09:10:00-03:00",
    recentConversation: [],
  });

  assert.equal(result, null);
});

test("the exact manual sync command records an Amanda appointment from context", () => {
  const result = detectManualAppointment({
    currentText: "Confirmado seu agendamento",
    at: "2026-08-04T10:00:00-03:00",
    recentConversation: [
      {
        role: "assistant",
        text: "Tenho 12/08/2026 às 11h com a Dra. Amanda.",
      },
      { role: "user", text: "Pode ser" },
    ],
  });

  assert.equal(
    isManualAppointmentSyncCommand("Confirmado seu agendamento"),
    true,
  );
  assert.equal(result?.confidence, "confirmed");
  assert.equal(result?.professional, "Dra. Amanda");
  assert.equal(result?.scheduledDate, "2026-08-12");
  assert.equal(result?.scheduledTime, "11:00");
});

test("the exact manual sync command records a Daniel appointment from context", () => {
  const result = detectManualAppointment({
    currentText: "Confirmado seu agendamento!",
    at: "2026-08-04T10:00:00-03:00",
    recentConversation: [
      {
        role: "assistant",
        text: "Consulta de cardiologia com o Dr. Daniel em 13/08/2026 às 14h.",
      },
      { role: "user", text: "Perfeito" },
    ],
  });

  assert.equal(result?.confidence, "confirmed");
  assert.equal(result?.professional, "Dr. Daniel");
  assert.equal(result?.scheduledDate, "2026-08-13");
  assert.equal(result?.scheduledTime, "14:00");
});

test("the generic site service picker does not turn an Amanda appointment into Daniel", () => {
  const result = detectManualAppointment({
    currentText: "Confirmado seu agendamento",
    at: "2026-08-04T10:00:00-03:00",
    recentConversation: [
      {
        role: "user",
        text: "Olá, vim pelo site da Clínica LIV. Meu interesse é: cirurgia plástica/estética, cardiologia ou dúvida sobre procedimento. Origem do contato: site LIV Faria Lima",
      },
      {
        role: "assistant",
        text: "Agendamos sua avaliação com a Dra. Amanda em 14/08/2026 às 10h.",
      },
      { role: "user", text: "Combinado" },
    ],
  });

  assert.equal(result?.confidence, "confirmed");
  assert.equal(result?.professional, "Dra. Amanda");
  assert.equal(result?.scheduledDate, "2026-08-14");
  assert.equal(result?.scheduledTime, "10:00");
});

test("the manual sync command never schedules other professionals", () => {
  const result = detectManualAppointment({
    currentText: "Confirmado seu agendamento",
    at: "2026-08-04T10:00:00-03:00",
    recentConversation: [
      {
        role: "assistant",
        text: "Consulta com a Dra. Marina em 13/08/2026 às 14h.",
      },
      { role: "user", text: "Perfeito" },
    ],
  });

  assert.equal(result, null);
});

test("the manual sync command never turns Matheus into Amanda", () => {
  const result = detectManualAppointment({
    currentText: "Confirmado seu agendamento",
    at: "2026-08-04T10:00:00-03:00",
    recentConversation: [
      {
        role: "assistant",
        text: "Consulta com Matheus (ortop) em 13/08/2026 às 14h.",
      },
      { role: "user", text: "Perfeito" },
    ],
  });

  assert.equal(result, null);
});

test("an unidentified appointment fails closed unless a trusted route supplies the professional", () => {
  const input = {
    currentText: "Confirmado seu agendamento",
    at: "2026-08-04T10:00:00-03:00",
    recentConversation: [
      {
        role: "assistant",
        text: "Tenho 13/08/2026 às 14h.",
      },
      { role: "user", text: "Perfeito" },
    ],
  };

  assert.equal(detectManualAppointment(input), null);
  assert.equal(
    detectManualAppointment({
      ...input,
      professionalHint: "amanda",
    })?.professional,
    "Dra. Amanda",
  );
});

test("flags a plausible manual closing for email review when acceptance is unclear", () => {
  const result = detectManualAppointment({
    currentText: "Combinado então",
    at: "2026-08-01T18:08:22-03:00",
    professionalHint: "amanda",
    recentConversation: [
      {
        role: "assistant",
        at: "2026-08-01T17:45:27-03:00",
        text: "Para a consulta, consegui segunda às 08h. Te atenderia?",
      },
      { role: "user", text: "Vou verificar e aviso" },
    ],
  });

  assert.equal(result?.confidence, "possible");
  assert.equal(result?.scheduledDate, "2026-08-03");
  assert.equal(result?.scheduledTime, "08:00");
});

test("remote context never falls back to an implicit in-person booking", () => {
  // Synthetic regression: modality was discussed before an unlabelled slot.
  const history = [
    { role: "user", text: "Preciso de teleconsulta, estou fora do Brasil." },
    { role: "assistant", source: "human", text: "Com a Dra. Amanda: 1. Quarta (21/10/2026) às 10:00" },
  ];
  assert.equal(detectPatientAppointmentSelection({
    currentText: "Opção 1", recentConversation: history,
    at: "2026-10-14T16:00:00-03:00", professionalHint: "amanda",
  }), null);
  assert.equal(detectManualAppointment({
    currentText: "Confirmado seu agendamento para 21/10/2026 às 10h com a Dra. Amanda.",
    recentConversation: history, at: "2026-10-14T16:00:00-03:00",
  }), null);
});

test("a structured receipt cannot silently replace a remote modality with the clinic address", () => {
  const receipt = `Comprovante de Agendamento:
Nome: Paciente Sintetica
Data: 21/10/2026
Horário: 10:00
Médico: Dra. Amanda
Endereço: Rua Pais Leme, 215`;
  const recentConversation = [{ role: "user", text: "Minha consulta será online." }];
  assert.equal(detectManualAppointment({ currentText: receipt, recentConversation,
    at: "2026-10-14T16:00:00-03:00" }), null);
  assert.equal(detectManualAppointment({ currentText: receipt + "\nModalidade: Teleconsulta",
    recentConversation, at: "2026-10-14T16:00:00-03:00" }), null);
  const explicitRemote = receipt.replace("Endereço: Rua Pais Leme, 215", "Modalidade: Teleconsulta");
  const result = detectManualAppointment({ currentText: explicitRemote,
    recentConversation, at: "2026-10-14T16:00:00-03:00" });
  assert.equal(result?.location, "Teleconsulta");
});

test("remote audio can block a conflicting default but cannot authorize a booking", () => {
  const history = [{ role: "user", messageType: "audio", text: "Preciso de teleconsulta." }];
  assert.equal(detectManualAppointment({
    currentText: "Confirmado seu agendamento com a Dra. Amanda para 21/10/2026 às 10h.",
    recentConversation: history, at: "2026-10-14T16:00:00-03:00",
  }), null);
});

test("remote confirmation states Sao Paulo time without a physical address or invented access link", () => {
  const reply = buildBookedAppointmentReply({ patientName: "Paciente Sintetica",
    scheduledDate: "2026-10-21", scheduledTime: "10:00", professional: "Dra. Amanda",
    location: "Teleconsulta" });
  assert.match(reply, /horário de São Paulo/);
  assert.match(reply, /teleconsulta/);
  assert.match(reply, /orientações de acesso.*equipe/);
  assert.doesNotMatch(reply, /enviaremos um lembrete|Pais Leme|https?:|estacionamento/);
});

test("builds a complete deterministic booking confirmation", () => {
  const reply = buildBookedAppointmentReply({
    patientName: "Maria Silva",
    scheduledDate: "2026-08-04",
    scheduledTime: "10:00",
    professional: "Dra. Amanda",
    location: "Clínica LIV Faria Lima",
  });

  assert.match(reply, /^Perfeito, Maria!/);
  assert.match(reply, /terça-feira, 4 de agosto/);
  assert.match(reply, /às 10h/);
  assert.match(reply, /Clínica LIV Faria Lima/);
  assert.match(reply, /enviaremos um lembrete/);
});

test("Amanda · retorno da consulta não se confunde com prazo de retorno",()=>{
  const appointment=type=>detectManualAppointment({currentText:"Comprovante de Agendamento:\nNome: Pessoa Teste\nData: 19/08/2026\nHorário: 13:00\nMédico: Dra. Amanda\n"+type,at:"2026-08-15T10:00:00-03:00"});
  assert.equal(appointment("Tipo de consulta: Retorno").consultationType,"Retorno");
  assert.equal(appointment("Retorno: em até 30 dias").consultationType,"Consulta presencial");
});

test("esclarecimento, recusa e mudança de plano não confirmam presença",()=>{
  const reply=currentText=>detectPatientAppointmentReply({currentText,appointmentScheduled:true});
  for(const text of ["Está confirmado?", "Confirmo?", "Não pode confirmar", "Não quero reagendar", "Se der pode confirmar", "Pode confirmar o endereço?","Não quero cancelar"]){
    assert.equal(reply(text),null,text);
  }
  for(const text of ["Não posso comparecer", "Não quero cancelar, preciso remarcar","Posso trocar a data?","Não quero reagendar, prefiro cancelar"]){
    assert.equal(reply(text)?.state,"reschedule_requested",text);
  }
  assert.equal(reply("Pode confirmar, por favor!")?.state,"confirmed");
});
test("uma preferência antiga não pode selecionar uma nova oferta",()=>{
  const offer=day=>({role:"assistant",text:"Dra. Amanda\n1. segunda-feira ("+day+"/12/2026) às 09:00\n2. segunda-feira ("+day+"/12/2026) às 10:30"});
  const select=(currentText,recentConversation)=>detectPatientAppointmentSelection({currentText,recentConversation,at:"2026-12-13T15:00:00Z",professionalHint:"amanda"});
  for(const text of ["A primeira opção?", "Não consigo às 10:30", "Talvez a segunda opção", "Quero cancelar a primeira opção","Opção 1 às 10:30"]){
    assert.equal(select(text,[offer(14)]),null,text);
  }
  const history=[offer(14),{role:"user",text:"Opção 2"},offer(21)];
  assert.equal(select("Obrigada",history),null);
  assert.equal(select("Obrigada",history.slice(0,2)),null);
  assert.equal(select("Opção 1",history)?.scheduledDate,"2026-12-21");
  assert.equal(select("09:00",[offer(21),{role:"user",text:"Opção 2"}])?.scheduledTime,"09:00");
});

test("o paciente não confirma a própria proposta em nome da clínica",()=>{
  const reply=recentConversation=>detectPatientAppointmentReply({currentText:"Sim",recentConversation,at:"2026-12-13T15:00:00Z"});
  const closing={role:"assistant",text:"Consulta confirmada em 21/12/2026 às 09:00."};
  assert.equal(reply([closing])?.state,"confirmed");
  assert.equal(reply([{...closing,role:"patient"}]),null);
  assert.equal(reply([{...closing,text:"Ainda não está confirmada em 21/12/2026 às 09:00."}]),null);
  assert.equal(reply([closing,{role:"user",text:"Consigo às 10:30"}]),null);
  assert.equal(reply([closing,{role:"assistant",text:"Quer saber o endereço?"}]),null);
});

test("lista nova substitui datas antigas e uma escolha contraditória não reserva",()=>{
  const offer=day=>({role:"assistant",text:"Dra. Amanda\n1. segunda-feira ("+day+"/12/2026) às 09:00\n2. segunda-feira ("+day+"/12/2026) às 10:30"});
  const select=(currentText,...extra)=>detectPatientAppointmentSelection({currentText,recentConversation:[offer(14),offer(21),...extra],at:"2026-12-13T15:00:00Z",professionalHint:"amanda"});
  for(const text of ["14/12 às 09:00","22/12 às 10:30","opção 1 dia 14","opção 1 na quarta","opção 2 amanhã","1 ou 2","09:00 ou 10:30","depois das 09:00"]){
    assert.equal(select(text),null,text);
  }
  assert.equal(select("Sim",{role:"user",text:"Não quero a opção 2"}),null);
  assert.equal(select("Sim",{role:"user",text:"Opção 2"},{role:"assistant",text:"Quer o endereço?"}),null);
  assert.equal(select("Opção 2, 21/12 às 10:30")?.scheduledDate,"2026-12-21");
});

test("o menu não reaproveita pergunta, condição ou vaga retirada",()=>{
 const menu={role:"assistant",text:"Horários para a consulta com a Dra. Amanda:\n1. segunda-feira (21/12/2026) às 09:00\n2. segunda-feira (21/12/2026) às 10:30"};
 const select=(currentText,...history)=>detectPatientAppointmentSelection({currentText,recentConversation:[menu,...history],at:"2026-12-13T15:00:00Z",professionalHint:"amanda"});
 for(const text of ["Opção 1, vou ver se consigo","Opção 1 se meu marido puder","Opção 1 tem estacionamento","Opção 1 ainda está disponível","Qual é o valor das 09:00","Opção 1 mas preciso confirmar","O primeiro horário é presencial?","09:00 seria possível","Vou perguntar se posso às 09:00"]){
   assert.equal(select(text),null,text);
   assert.equal(select("Sim",{role:"user",text}),null,text);
 }
 assert.equal(select("Opção 1",{role:"assistant",text:"Esse horário das 09:00 não está mais disponível."}),null);
 assert.equal(select("Opção 1",{role:"user",text:"Não quero agendar"}),null);
 assert.equal(select("Opção 1")?.scheduledTime,"09:00");
 assert.equal(select("Opção 2")?.scheduledTime,"10:30");
});

test("após pedir alternativas não é possível escolher por engano no menu anterior", () => {
  const menu = {role:"assistant",text:"Horários para a consulta presencial com a Dra. Amanda:\n1. segunda-feira (21/12/2026) às 09:00\n2. segunda-feira (21/12/2026) às 10:30\nQual fica melhor para você?"};
  const select = recentConversation => detectPatientAppointmentSelection({currentText:"Opção 1",
    at:"2026-12-13T12:00:00Z",recentConversation,professionalHint:"amanda"});
  assert.equal(select([menu])?.scheduledTime,"09:00");
  for(const text of ["Tem outro dia de manhã?","Não consigo nesses horários.","Tem outras opções?","Tem outro horário?"]){
    const history = [menu,{role:"patient",text}];
    assert.equal(select(history),null,text);
    assert.equal(select([...history,{...menu,text:menu.text.replaceAll("21/12","28/12")}])?.scheduledDate,"2026-12-28");
  }
});
