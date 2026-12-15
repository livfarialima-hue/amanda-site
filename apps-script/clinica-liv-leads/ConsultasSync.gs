const CONSULTAS_SYNC_CONFIG = Object.freeze({
  spreadsheetId:
    "1rZJbqYcNp8FOmQNfzVed7UQOMoRo-Q818RHRyekMuMU",
  consultationsSheetName: "Consultas",
  leadSheetNames: Object.freeze([
    "Google Ads - Conversões",
    "Leads Dr. Daniel",
  ]),
  timezone: "America/Sao_Paulo",
  startHour: 9,
  endHour: 19,
  postConsultDelayMinutes: 180,
  postConsultMaxAgeDays: 7,
  postConsultRetryMinutes: 30,
  postConsultDisabledRetryMinutes: 360,
  commercialReviewDelayDays: 15,
  commercialReviewBackfillDays: 45,
  commercialReviewHour: 11,
  commercialReviewMinute: 30,
  noShowDelayMinutes: 120,
  noShowManualDelayDays: 5,
  noShowWhatsappWindowMinutes: 1430,
  postConsultEndpoint:
    "https://draamandaschroeder.com.br/.netlify/functions/post-consult-followup",
  secretProperty: "LEADS_INGEST_SECRET",
  postConsultEndpointProperty: "POS_CONSULTA_ENDPOINT",
  noShowEndpoint:
    "https://draamandaschroeder.com.br/api/scheduled-followup",
  noShowEndpointProperty: "NAO_COMPARECEU_ENDPOINT",
  syncTriggerFunction: "sincronizarConsultasAoEditar",
  postConsultTriggerFunction: "processarPosConsulta",
  defaultAppointmentDurationMinutes: 60,
  roomCalendars: Object.freeze({
    "Sala 1":
      "257c2b41ddae349c5187ad3e422a19bd57b515435f14fa7ac4f933cdac8cb164@group.calendar.google.com",
    "Sala 2":
      "8ba6ec7ba5cfca4acf42ed4ea8fb2ceb99b31ddd88e6e36da868037374d9e0bd@group.calendar.google.com",
  }),
});

const CONSULTAS_SYNC_HEADERS = Object.freeze({
  id: "ID da consulta",
  opportunityId: "Opportunity ID",
  phone: "Telefone (E.164)",
  name: "Nome do paciente",
  professional: "Profissional",
  room: "Sala",
  consultationType: "Tipo de consulta",
  topic: "Tema / procedimento",
  location: "Local / modalidade",
  scheduledDate: "Data agendada",
  scheduledTime: "Horário agendado",
  status: "Status",
  completedDate: "Data realizada",
  preferredChannel: "Canal preferido",
  consent: "Consentimento para contato",
  source: "Origem do registro",
  notes: "Observações administrativas",
  postEligibleAt: "Pós-consulta elegível em",
  postSentAt: "Pós-consulta enviado",
  postLastAttempt: "Última tentativa pós-consulta",
  postLastError: "Erro pós-consulta",
  postSuppressedAt: "Pós-consulta suprimido em",
  patientConfirmedAt: "Confirmação da paciente",
  lastHumanInteractionAt: "Última interação humana",
  nextAction: "Próxima ação",
  suppressionReason: "Motivo de supressão",
  durationMinutes: "Duração (min)",
  calendarId: "ID da agenda Google",
  calendarEventId: "ID do evento Google",
  calendarSyncStatus: "Sincronização Google Agenda",
  calendarSyncError: "Erro Google Agenda",
  noShowAt: "Não comparecimento registrado em",
  noShowEligibleAt: "Retomada de ausência elegível em",
  noShowSentAt: "Retomada de ausência enviada",
  noShowLastAttempt: "Última tentativa de retomada de ausência",
  noShowLastError: "Erro na retomada de ausência",
  noShowSuppressedAt: "Retomada de ausência suprimida em",
  noShowManualAt: "Retomada manual de ausência sugerida em",
  commercialReviewDueAt: "Revisão comercial prevista em",
  commercialOutcome: "Resultado comercial",
  closedProcedure: "Procedimento fechado",
  closedAt: "Data do fechamento",
  closedValue: "Valor fechado (R$)",
  nextCommercialReviewAt: "Próxima revisão comercial",
  commercialReviewCompletedAt: "Revisão comercial concluída em",
  commercialNotes: "Observação comercial",
  commercialReviewError: "Erro da revisão comercial",
});

const CONSULTAS_SYNC_CALENDAR_TRIGGER_HEADERS = Object.freeze([
  CONSULTAS_SYNC_HEADERS.opportunityId,
  CONSULTAS_SYNC_HEADERS.professional,
  CONSULTAS_SYNC_HEADERS.room,
  CONSULTAS_SYNC_HEADERS.consultationType,
  CONSULTAS_SYNC_HEADERS.location,
  CONSULTAS_SYNC_HEADERS.scheduledDate,
  CONSULTAS_SYNC_HEADERS.scheduledTime,
  CONSULTAS_SYNC_HEADERS.durationMinutes,
  CONSULTAS_SYNC_HEADERS.status,
]);

const CONSULTAS_SYNC_COMMERCIAL_TRIGGER_HEADERS = Object.freeze([
  CONSULTAS_SYNC_HEADERS.status,
  CONSULTAS_SYNC_HEADERS.completedDate,
  CONSULTAS_SYNC_HEADERS.commercialOutcome,
  CONSULTAS_SYNC_HEADERS.closedProcedure,
  CONSULTAS_SYNC_HEADERS.closedAt,
  CONSULTAS_SYNC_HEADERS.closedValue,
  CONSULTAS_SYNC_HEADERS.nextCommercialReviewAt,
  CONSULTAS_SYNC_HEADERS.commercialNotes,
]);

const CONSULTAS_SYNC_ALLOWED_VALUES = Object.freeze({
  consultationTypes: Object.freeze([
    "Primeira consulta",
    "Retorno",
    "Pré-operatório",
    "Pós-operatório",
    "Outro",
  ]),
  locations: Object.freeze([
    "Clínica LIV",
    "Teleconsulta",
    "Outro",
  ]),
  commercialOutcomes: Object.freeze([
    "Pendente",
    "Procedimento fechado",
    "Não fechou",
    "Ainda decidindo",
    "Não foi possível confirmar",
  ]),
});

const CONSULTAS_SYNC_LEAD_HEADERS = Object.freeze({
  opportunityId: "Opportunity ID",
  phone: "Telefone (E.164)",
  status: "Situação do lead",
  statusDate: "Data da situação",
  reference: "Referência da campanha",
  platform: "Plataforma de aquisição",
  campaign: "Campanha",
  creative: "Criativo",
  notes: "Observação administrativa",
  appointmentDate: "Data da consulta",
  appointmentTime: "Horário da consulta",
  appointmentProfessional: "Profissional da consulta",
  appointmentRoom: "Sala da consulta",
  appointmentOutcome: "Resultado do último agendamento",
  lastNoShowAt: "Último não comparecimento",
  noShowCount: "Total de não comparecimentos",
});

function chaveProfissionalConsulta_(value) {
  const normalized = normalizarTextoConsultasSync_(value);

  if (normalized.includes("amanda")) return "amanda";
  if (normalized.includes("henrique")) return "henrique";
  if (normalized.includes("marina")) return "marina";
  if (normalized.includes("laerte")) return "laerte";
  if (normalized.includes("matheus")) return "matheus";
  if (normalized.includes("daniel")) return "daniel";

  return "";
}

function salasPermitidasProfissional_(professional) {
  const key = chaveProfissionalConsulta_(professional);

  if (key === "amanda") return ["Sala 1"];
  if (
    key === "henrique" ||
    key === "matheus" ||
    key === "daniel"
  ) {
    return ["Sala 2"];
  }
  if (key === "marina" || key === "laerte") {
    return ["Sala 1", "Sala 2"];
  }

  return [];
}

function profissionalPermitidoAutomacaoConsulta_(professional) {
  const key = chaveProfissionalConsulta_(professional);
  return key === "amanda" || key === "daniel";
}

function normalizarSalaConsulta_(value) {
  const normalized = normalizarTextoConsultasSync_(value);
  if (/\bsala\s*1\b/.test(normalized)) return "Sala 1";
  if (/\bsala\s*2\b/.test(normalized)) return "Sala 2";
  return "";
}

function consultaOcupaSala_(input) {
  const context = normalizarTextoConsultasSync_(
    [input && input.consultationType, input && input.location].join(" "),
  );

  return !/teleconsulta|online|videochamada/.test(context);
}

function duracaoConsultaMinutos_(value) {
  const duration = Number(value);
  if (Number.isFinite(duration)) {
    return Math.max(15, Math.min(480, Math.round(duration)));
  }

  return CONSULTAS_SYNC_CONFIG.defaultAppointmentDurationMinutes;
}

function intervaloConsultaAgenda_(dateValue, timeValue, durationValue) {
  const date = extrairDataConsultasSync_(dateValue);
  const time = extrairHorarioConsultasSync_(timeValue);
  if (!date || !time) return null;

  const dateParts = date.split("-").map(Number);
  const timeParts = time.split(":").map(Number);
  if (
    dateParts.length !== 3 ||
    timeParts.length !== 2 ||
    dateParts.some((part) => !Number.isInteger(part)) ||
    timeParts.some((part) => !Number.isInteger(part)) ||
    dateParts[1] < 1 ||
    dateParts[1] > 12 ||
    dateParts[2] < 1 ||
    dateParts[2] > 31 ||
    timeParts[0] < 0 ||
    timeParts[0] > 23 ||
    timeParts[1] < 0 ||
    timeParts[1] > 59
  ) {
    return null;
  }
  const start = new Date(
    dateParts[0],
    dateParts[1] - 1,
    dateParts[2],
    timeParts[0],
    timeParts[1],
    0,
    0,
  );

  if (
    Number.isNaN(start.getTime()) ||
    start.getFullYear() !== dateParts[0] ||
    start.getMonth() !== dateParts[1] - 1 ||
    start.getDate() !== dateParts[2] ||
    start.getHours() !== timeParts[0] ||
    start.getMinutes() !== timeParts[1]
  ) {
    return null;
  }

  const durationMinutes = duracaoConsultaMinutos_(durationValue);
  const end = new Date(
    start.getTime() + durationMinutes * 60 * 1000,
  );

  return { start, end, durationMinutes };
}

function estruturaConsultaSemDuplicidade_(headers) {
  const keys = headers.map(normalizarCabecalhoConsultas_).filter(Boolean);
  return new Set(keys).size === keys.length;
}

function normalizarIdEventoConsulta_(value) {
  return textoConsultasSync_(value, 240).replace(/@google\.com$/, "");
}

function localizarEventoConsulta_(calendar, eventId) {
  const id = textoConsultasSync_(eventId, 240);
  if (!id) return null;
  const event = calendar.getEventById(id);
  if (event) return event;
  if (id.indexOf("@") >= 0 && !/@google\.com$/.test(id)) return null;
  const alternative = /@google\.com$/.test(id) ? normalizarIdEventoConsulta_(id) : id + "@google.com";
  return calendar.getEventById(alternative);
}

function salaEstaLivreConsulta_(
  room,
  start,
  end,
  ignoredEventId,
) {
  const calendarId = CONSULTAS_SYNC_CONFIG.roomCalendars[room];
  const calendar = CalendarApp.getCalendarById(calendarId);

  if (!calendar) {
    throw new Error("calendar_not_accessible_" + room.replace(/\s/g, "_"));
  }

  const events = calendar.getEvents(start, end);
  const ignored = textoConsultasSync_(ignoredEventId, 240);
  const conflictingEvents = events.filter(function (event) {
    return !ignored || normalizarIdEventoConsulta_(event.getId()) !== normalizarIdEventoConsulta_(ignored);
  });

  return {
    free: conflictingEvents.length === 0,
    conflictCount: conflictingEvents.length,
    calendar,
    calendarId,
  };
}

function duracaoNovaConsultaLiv_(input) {
  if (!input || chaveProfissionalConsulta_(input.professional)!=="amanda" || (input.calendarEventId && Number(input.durationMinutes)>0)) return input && input.durationMinutes;
  const type=normalizarTextoConsultasSync_(input.consultationType);
  if (/\bretorno\b/.test(type)) return 60;
  if (!type || /^(primeira consulta|consulta nova|nova consulta|consulta presencial|consulta|avaliacao)$/.test(type)) return 90;
  return input.durationMinutes;
}

function escolherSalaDisponivelConsulta_(input) {
  if (!consultaOcupaSala_(input || {})) {
    return { ok: true, room: "", remote: true };
  }

  const interval = intervaloConsultaAgenda_(
    input && input.scheduledDate,
    input && input.scheduledTime,
    input && input.durationMinutes,
  );
  if (!interval) return { ok: false, error: "invalid_schedule" };

  const allowed = salasPermitidasProfissional_(
    input && input.professional,
  );
  if (!allowed.length) {
    return { ok: false, error: "professional_room_rule_missing" };
  }

  const preferred = normalizarSalaConsulta_(
    input && (input.room || input.preferredRoom),
  );
  const ordered = allowed.slice();
  if (preferred && allowed.includes(preferred)) {
    ordered.splice(ordered.indexOf(preferred), 1);
    ordered.unshift(preferred);
  }
  let conflictSelection = null;
  const canAcceptRoomConflict =
    input &&
    input.allowRoomConflict === true &&
    chaveProfissionalConsulta_(input.professional) !== "amanda";

  for (let index = 0; index < ordered.length; index += 1) {
    const room = ordered[index];
    const ignoredEventId =
      normalizarSalaConsulta_(input && input.currentRoom) === room
        ? input && input.calendarEventId
        : "";
    const availability = salaEstaLivreConsulta_(
      room,
      interval.start,
      interval.end,
      ignoredEventId,
    );

    if (!availability.free) {
      if (canAcceptRoomConflict && !conflictSelection) {
        conflictSelection = {
          ok: true,
          room,
          calendar: availability.calendar,
          calendarId: availability.calendarId,
          start: interval.start,
          end: interval.end,
          durationMinutes: interval.durationMinutes,
          roomConflict: true,
          conflictCount: availability.conflictCount,
        };
      }
      continue;
    }

    return {
      ok: true,
      room,
      calendar: availability.calendar,
      calendarId: availability.calendarId,
      start: interval.start,
      end: interval.end,
      durationMinutes: interval.durationMinutes,
      roomConflict: false,
      conflictCount: 0,
    };
  }

  if (conflictSelection) return conflictSelection;
  return { ok: false, error: "room_not_available" };
}

function prepararAutomacaoConsultas() {
  const spreadsheet = SpreadsheetApp.openById(
    CONSULTAS_SYNC_CONFIG.spreadsheetId,
  );
  const sheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );

  if (!sheet) {
    throw new Error("A aba Consultas não foi encontrada.");
  }

  const columns = garantirEstruturaSincronizacaoConsultas_(sheet);
  formatarEstruturaRevisaoComercialConsultas_(sheet, columns);
  const commercialReviews =
    prepararRevisoesComerciaisPendentes_(sheet, new Date());
  CONSULTAS_SYNC_CONFIG.leadSheetNames.forEach(function (sheetName) {
    const leadSheet = spreadsheet.getSheetByName(sheetName);
    if (leadSheet) garantirEstruturaAgendaVisivelLeads_(leadSheet);
  });

  return {
    ok: true,
    syncTriggerInstalled: existeGatilhoConsultas_(
      CONSULTAS_SYNC_CONFIG.syncTriggerFunction,
    ),
    postConsultTriggerInstalled: existeGatilhoConsultas_(
      CONSULTAS_SYNC_CONFIG.postConsultTriggerFunction,
    ),
    commercialReviewsPrepared: commercialReviews.prepared,
    commercialReviewsPending: commercialReviews.pending,
  };
}

function diagnosticarAgendaSalas() {
  const calendars = Object.keys(
    CONSULTAS_SYNC_CONFIG.roomCalendars,
  ).map(function (room) {
    const calendarId =
      CONSULTAS_SYNC_CONFIG.roomCalendars[room];
    const calendar = CalendarApp.getCalendarById(calendarId);

    return {
      room,
      calendarId,
      accessible: Boolean(calendar),
      calendarName: calendar ? calendar.getName() : "",
    };
  });

  return {
    ok: calendars.every(function (calendar) {
      return calendar.accessible;
    }),
    calendars,
    roomRules: {
      Amanda: salasPermitidasProfissional_("Dra. Amanda"),
      Henrique: salasPermitidasProfissional_("Dr. Henrique"),
      Marina: salasPermitidasProfissional_("Dra. Marina"),
      Laerte: salasPermitidasProfissional_("Dr. Laerte"),
      Matheus: salasPermitidasProfissional_("Matheus (ortop)"),
      Daniel: salasPermitidasProfissional_("Dr. Daniel"),
    },
  };
}

function diagnosticarCabecalhosConsultas() {
  const spreadsheet = SpreadsheetApp.openById(
    CONSULTAS_SYNC_CONFIG.spreadsheetId,
  );
  const sheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );

  if (!sheet) {
    throw new Error("A aba Consultas não foi encontrada.");
  }

  const headers = sheet
    .getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1))
    .getDisplayValues()[0];
  const diagnostic = headers.map(function (header, index) {
    return {
      column: index + 1,
      displayed: String(header || ""),
      normalized: normalizarCabecalhoConsultas_(header),
    };
  });

  console.log(JSON.stringify(diagnostic));
  return diagnostic;
}

function repararCabecalhosConsultas() {
  const spreadsheet = SpreadsheetApp.openById(
    CONSULTAS_SYNC_CONFIG.spreadsheetId,
  );
  const sheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );

  if (!sheet) {
    throw new Error("A aba Consultas não foi encontrada.");
  }

  sheet.getRange("A1").setValue("ID da consulta");
  sheet.getRange("B1").setValue("Telefone (E.164)");
  sheet
    .getRange("AM1")
    .setValue("Agendamento monitorado");
  SpreadsheetApp.flush();

  return { ok: true, repaired: ["A1", "B1", "AM1"] };
}

function ativarAutomacaoConsultas() {
  const spreadsheet = SpreadsheetApp.openById(
    CONSULTAS_SYNC_CONFIG.spreadsheetId,
  );
  const sheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );

  if (!sheet) {
    throw new Error("A aba Consultas não foi encontrada.");
  }

  garantirEstruturaSincronizacaoConsultas_(sheet);
  removerGatilhosConsultas_(
    CONSULTAS_SYNC_CONFIG.syncTriggerFunction,
  );
  removerGatilhosConsultas_(
    CONSULTAS_SYNC_CONFIG.postConsultTriggerFunction,
  );

  ScriptApp.newTrigger(
    CONSULTAS_SYNC_CONFIG.syncTriggerFunction,
  )
    .forSpreadsheet(spreadsheet)
    .onEdit()
    .create();

  ScriptApp.newTrigger(
    CONSULTAS_SYNC_CONFIG.postConsultTriggerFunction,
  )
    .timeBased()
    .everyMinutes(15)
    .create();

  return prepararAutomacaoConsultas();
}

function desativarAutomacaoConsultas() {
  removerGatilhosConsultas_(
    CONSULTAS_SYNC_CONFIG.syncTriggerFunction,
  );
  removerGatilhosConsultas_(
    CONSULTAS_SYNC_CONFIG.postConsultTriggerFunction,
  );

  return { ok: true, active: false };
}

function ativarPosConsulta() {
  removerGatilhosConsultas_(
    CONSULTAS_SYNC_CONFIG.postConsultTriggerFunction,
  );

  ScriptApp.newTrigger(
    CONSULTAS_SYNC_CONFIG.postConsultTriggerFunction,
  )
    .timeBased()
    .everyMinutes(15)
    .create();

  return {
    ok: true,
    active: existeGatilhoConsultas_(
      CONSULTAS_SYNC_CONFIG.postConsultTriggerFunction,
    ),
  };
}

function desativarPosConsulta() {
  removerGatilhosConsultas_(
    CONSULTAS_SYNC_CONFIG.postConsultTriggerFunction,
  );

  return { ok: true, active: false };
}

function existeGatilhoConsultas_(handler) {
  return ScriptApp.getProjectTriggers().some(function (trigger) {
    return trigger.getHandlerFunction() === handler;
  });
}

function removerGatilhosConsultas_(handler) {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === handler) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
}

function pausaAgendaLiv_() {
  return typeof PropertiesService !== "undefined" &&
    PropertiesService.getScriptProperties().getProperty("LIV_PAUSE_APPOINTMENTS")==="true";
}

function sincronizarConsultasAoEditar(e) {
  if (pausaAgendaLiv_()) return {ok:false,error:"appointment_paused"};
  if (!e || !e.range) {
    return { ok: false, error: "missing_edit_event" };
  }

  const sheet = e.range.getSheet();
  const sheetName = sheet.getName();

  if (
    typeof CENTRAL_ATENDIMENTO_CONFIG !== "undefined" &&
    sheetName === CENTRAL_ATENDIMENTO_CONFIG.sheetName &&
    typeof processarEdicaoCentralAtendimento_ === "function"
  ) {
    return processarEdicaoCentralAtendimento_(e);
  }

  if (
    sheetName ===
    CONSULTAS_SYNC_CONFIG.consultationsSheetName
  ) {
    return processarEdicaoNaAbaConsultas_(e);
  }

  if (
    !CONSULTAS_SYNC_CONFIG.leadSheetNames.includes(sheetName)
  ) {
    return { ok: true, ignored: true };
  }

  if (typeof normalizarNomeConversaoGoogleAdsAoEditar_ === "function") {
    normalizarNomeConversaoGoogleAdsAoEditar_(e);
  }

  return processarEdicaoNaAbaLeads_(e);
}

function processarEdicaoNaAbaLeads_(e) {
  const sheet = e.range.getSheet();
  const headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];
  const columns = mapearCabecalhosConsultas_(headers);
  const statusColumn = columns[
    CONSULTAS_SYNC_LEAD_HEADERS.status
  ];

  if (
    statusColumn === undefined ||
    e.range.getRow() < 2 ||
    statusColumn + 1 < e.range.getColumn() ||
    statusColumn + 1 >
      e.range.getLastColumn()
  ) {
    return { ok: true, ignored: true };
  }

  const spreadsheet = sheet.getParent();
  const consultationSheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );

  if (!consultationSheet) {
    throw new Error("A aba Consultas não foi encontrada.");
  }

  garantirEstruturaSincronizacaoConsultas_(consultationSheet);

  const professional =
    sheet.getName() === "Leads Dr. Daniel"
      ? "Dr. Daniel"
      : "Dra. Amanda";
  let synced = 0;
  let stageSynced = 0;
  let stageSyncErrors = 0;

  for (
    let rowNumber = Math.max(2, e.range.getRow());
    rowNumber <= e.range.getLastRow();
    rowNumber += 1
  ) {
    const row = sheet
      .getRange(rowNumber, 1, 1, sheet.getLastColumn())
      .getValues()[0];
    const status = normalizarTextoConsultasSync_(
      row[statusColumn],
    );
    const phone = valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_LEAD_HEADERS.phone,
    );
    const opportunityId = valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_LEAD_HEADERS.opportunityId,
    );
    const phaseSync = typeof sincronizarFaseOportunidadeELead_ === "function"
      ? sincronizarFaseOportunidadeELead_(spreadsheet, {
          opportunityId,
          phone,
          professional,
          stage: String(row[statusColumn] || ""),
          humanOverride: true,
          source: "human_sheet_edit",
          at: new Date(),
        })
      : { ok: false, reason: "canonical_stage_sync_unavailable" };
    if (phaseSync.ok) stageSynced += 1;
    else stageSyncErrors += 1;

    if (
      sheet.getName() === "Google Ads - Conversões" &&
      typeof recordLeadStageEvent_ === "function"
    ) {
      const displayRow = sheet
        .getRange(rowNumber, 1, 1, sheet.getLastColumn())
        .getDisplayValues()[0];
      recordLeadStageEvent_(spreadsheet, {
        opportunityId: phaseSync.opportunityId || opportunityId ||
          (typeof leadOpportunityId_ === "function"
            ? leadOpportunityId_(displayRow, phone)
            : ""),
        phone,
        source: "human_sheet_edit",
        fromStatus: e.range.getNumRows() === 1
          ? String(e.oldValue || "")
          : "",
        proposedStatus: String(row[statusColumn] || ""),
        appliedStatus: String(row[statusColumn] || ""),
        confidence: "human",
        decision: phaseSync.ok ? "human_override" : "review_required",
        evidence: phaseSync.ok
          ? "Edição manual na fase do lead"
          : "Falha fechada ao sincronizar fase: " +
            String(phaseSync.reason || "unknown"),
      });
    }

    if (!statusAgendaConsulta_(status)) continue;
    if (!phaseSync.ok) continue;

    const completed = statusConsultaRealizada_(status);
    const now = new Date();
    const canonicalOpportunityId = phaseSync.opportunityId || opportunityId;
    const result = upsertConsulta_(consultationSheet, {
      appointmentId:
        canonicalOpportunityId
          ? "lead-" + String(canonicalOpportunityId)
          : "lead-" +
            normalizarTelefoneConsultasSync_(phone).replace(/\D/g, "") +
            "-" + rowNumber,
      opportunityId: canonicalOpportunityId,
      phone,
      professional,
      room: valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_LEAD_HEADERS.appointmentRoom,
      ),
      consultationType: "Consulta presencial",
      location: "Clínica LIV Faria Lima",
      scheduledDate: valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_LEAD_HEADERS.appointmentDate,
      ),
      scheduledTime: valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_LEAD_HEADERS.appointmentTime,
      ),
      status: completed
        ? "Consulta realizada"
        : "Consulta agendada",
      completedAt: completed ? now : "",
      source: "Sincronização manual da aba de leads",
      notes: montarObservacaoLeadConsultas_(
        row,
        columns,
        sheet.getName(),
      ),
      queuePostConsult: completed,
      now,
    });

    if (result.ok) {
      synced += 1;
      const consultationHeaders = consultationSheet
        .getRange(1, 1, 1, consultationSheet.getLastColumn())
        .getDisplayValues()[0];
      const consultationColumns =
        mapearCabecalhosConsultas_(consultationHeaders);
      const consultationRow = consultationSheet
        .getRange(
          result.row,
          1,
          1,
          consultationSheet.getLastColumn(),
        )
        .getValues()[0];
      const calendarResult = sincronizarConsultaComAgendaNaLinha_(
        consultationSheet,
        result.row,
        consultationColumns,
        consultationRow,
      );
      if (calendarResult.room) {
        atualizarAgendaVisivelNoLead_(
          spreadsheet,
          valorDaLinhaConsultas_(
            row,
            columns,
            CONSULTAS_SYNC_LEAD_HEADERS.phone,
          ),
          professional,
          {
            scheduledDate: valorDaLinhaConsultas_(
              row,
              columns,
              CONSULTAS_SYNC_LEAD_HEADERS.appointmentDate,
            ),
            scheduledTime: valorDaLinhaConsultas_(
              row,
              columns,
              CONSULTAS_SYNC_LEAD_HEADERS.appointmentTime,
            ),
            room: calendarResult.room,
            outcome: completed
              ? "Consulta realizada"
              : "Consulta agendada",
          },
          canonicalOpportunityId,
        );
      }
    }
  }

  return { ok: true, synced, stageSynced, stageSyncErrors };
}

function processarEdicaoNaAbaConsultas_(e) {
  const sheet = e.range.getSheet();
  const headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];
  const columns = mapearCabecalhosConsultas_(headers);
  const editedFirstColumn = e.range.getColumn();
  const editedLastColumn = e.range.getLastColumn();
  const affectsSchedule = CONSULTAS_SYNC_CALENDAR_TRIGGER_HEADERS.some(
    function (header) {
      const column = columns[header];
      return (
        column !== undefined &&
        column + 1 >= editedFirstColumn &&
        column + 1 <= editedLastColumn
      );
    },
  );
  const affectsCommercial =
    CONSULTAS_SYNC_COMMERCIAL_TRIGGER_HEADERS.some(
      function (header) {
        const column = columns[header];
        return (
          column !== undefined &&
          column + 1 >= editedFirstColumn &&
          column + 1 <= editedLastColumn
        );
      },
    );

  if (
    e.range.getRow() < 2 ||
    (!affectsSchedule && !affectsCommercial)
  ) {
    return { ok: true, ignored: true };
  }

  garantirEstruturaSincronizacaoConsultas_(sheet);
  const refreshedHeaders = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];
  const refreshedColumns =
    mapearCabecalhosConsultas_(refreshedHeaders);
  let queued = 0;
  let noShowQueued = 0;
  let calendarSynced = 0;
  let calendarErrors = 0;
  let commercialPrepared = 0;
  let commercialSynced = 0;
  let commercialErrors = 0;

  for (
    let rowNumber = Math.max(2, e.range.getRow());
    rowNumber <= e.range.getLastRow();
    rowNumber += 1
  ) {
    let row = sheet
      .getRange(
        rowNumber,
        1,
        1,
        sheet.getLastColumn(),
      )
      .getValues()[0];
    const status = normalizarTextoConsultasSync_(
      row[refreshedColumns[CONSULTAS_SYNC_HEADERS.status]],
    );
    const now = new Date();

    if (affectsSchedule) {
      if (statusNaoCompareceuConsulta_(status)) {
        const noShowPreparation = prepararNaoComparecimentoNaLinha_(
          sheet,
          rowNumber,
          refreshedColumns,
          row,
          now,
        );
        if (noShowPreparation.queued) noShowQueued += 1;
      }

      const calendarResult = sincronizarConsultaComAgendaNaLinha_(
        sheet,
        rowNumber,
        refreshedColumns,
        row,
      );
      if (calendarResult.ok && !calendarResult.skipped) {
        calendarSynced += 1;
      } else if (!calendarResult.ok) {
        calendarErrors += 1;
      }

      const phone = valorDaLinhaConsultas_(
        row,
        refreshedColumns,
        CONSULTAS_SYNC_HEADERS.phone,
      );
      const opportunityId = valorDaLinhaConsultas_(
        row,
        refreshedColumns,
        CONSULTAS_SYNC_HEADERS.opportunityId,
      );
      const professional = valorDaLinhaConsultas_(
        row,
        refreshedColumns,
        CONSULTAS_SYNC_HEADERS.professional,
      );
      const room = calendarResult.room || valorDaLinhaConsultas_(
        row,
        refreshedColumns,
        CONSULTAS_SYNC_HEADERS.room,
      );
      if (statusNaoCompareceuConsulta_(status)) {
        atualizarResumoNaoComparecimentoNoLead_(
          sheet.getParent(),
          sheet,
          phone,
          professional,
          opportunityId,
        );
      } else {
        atualizarStatusLeadDaConsulta_(
          sheet.getParent(),
          phone,
          professional,
          valorDaLinhaConsultas_(
            row,
            refreshedColumns,
            CONSULTAS_SYNC_HEADERS.status,
          ),
          opportunityId,
          {
            scheduledDate: valorDaLinhaConsultas_(
              row,
              refreshedColumns,
              CONSULTAS_SYNC_HEADERS.scheduledDate,
            ),
            scheduledTime: valorDaLinhaConsultas_(
              row,
              refreshedColumns,
              CONSULTAS_SYNC_HEADERS.scheduledTime,
            ),
          },
        );
      }
      atualizarAgendaVisivelNoLead_(sheet.getParent(), phone, professional, {
        scheduledDate: valorDaLinhaConsultas_(
          row,
          refreshedColumns,
          CONSULTAS_SYNC_HEADERS.scheduledDate,
        ),
        scheduledTime: valorDaLinhaConsultas_(
          row,
          refreshedColumns,
          CONSULTAS_SYNC_HEADERS.scheduledTime,
        ),
        room,
        outcome: resultadoVisivelAgendamentoConsulta_(status),
      }, opportunityId);

      if (
        !statusNaoCompareceuConsulta_(status) &&
        statusConsultaRealizada_(status)
      ) {
        const preparation = prepararPosConsultaNaLinha_(
          sheet,
          rowNumber,
          refreshedColumns,
          row,
          now,
        );
        if (preparation && preparation.queued) queued += 1;
      }
    }

    if (affectsCommercial && statusConsultaRealizada_(status)) {
      row = sheet
        .getRange(
          rowNumber,
          1,
          1,
          sheet.getLastColumn(),
        )
        .getValues()[0];
      const commercialResult = processarRevisaoComercialNaLinha_(
        sheet.getParent(),
        sheet,
        rowNumber,
        refreshedColumns,
        row,
        now,
      );
      if (commercialResult.prepared) commercialPrepared += 1;
      if (commercialResult.synced || commercialResult.completed) {
        commercialSynced += 1;
      }
      if (!commercialResult.ok) commercialErrors += 1;
    }
  }

  return {
    ok: true,
    queued,
    noShowQueued,
    calendarSynced,
    calendarErrors,
    commercialPrepared,
    commercialSynced,
    commercialErrors,
  };
}

function eventoConfereComConsulta_(live, event, interval, type, professional, room) {
  return !!(live && interval && normalizarIdEventoConsulta_(live.getId()) === normalizarIdEventoConsulta_(event) &&
    +live.getStartTime() === +interval.start && +live.getEndTime() === +interval.end &&
    (!live.getTitle || live.getTitle() === rotuloAgendaTipoConsulta_(type) + " — " + professional) &&
    (!live.getLocation || live.getLocation() === "Clínica LIV Faria Lima — " + room));
}

function resolverOpportunityIdConsulta_(spreadsheet, input) {
  if (typeof resolverOportunidadeCanonica_ !== "function") {
    return { ok: false, reason: "canonical_opportunity_resolver_unavailable" };
  }
  const result = resolverOportunidadeCanonica_(spreadsheet, {
    ...input, verifyActiveIdentity:true, verifyResponseHeaders:true,
  });
  if (!result.ok) return result;
  return {
    ok: true,
    opportunityId: String(result.found.values[0] || ""),
    matchedBy: result.matchedBy,
    ownerSnapshot:JSON.stringify([4,5,9].map(i=>String(result.found.values[i]||""))),
  };
}

function upsertConsultaRecebida_(input) {
  const spreadsheet = SpreadsheetApp.openById(
    CONSULTAS_SYNC_CONFIG.spreadsheetId,
  );
  const sheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );

  if (!sheet) {
    throw new Error("A aba Consultas não foi encontrada.");
  }

  garantirEstruturaSincronizacaoConsultas_(sheet);
  const professional = input.professional || "";
  const status = input.status || "Consulta agendada";

  if (!profissionalPermitidoAutomacaoConsulta_(professional)) {
    return { ok: false, error: "unsupported_professional" };
  }
  const opportunityResult = resolverOpportunityIdConsulta_(spreadsheet, {
    opportunityId: input.opportunityId,
    phone: input.phone,
    professional,
  });
  if (!opportunityResult.ok) {
    return {
      ok: false,
      error: "opportunity_identity_required",
      reason: opportunityResult.reason,
    };
  }
  const opportunityId = opportunityResult.opportunityId;

  const result = upsertConsulta_(sheet, {
    appointmentId: input.appointmentId || input.eventId,
    opportunityId,
    phone: input.phone,
    name: input.name,
    consent: input.consent,
    preferredChannel: input.preferredChannel,
    professional,
    room: input.room,
    consultationType: input.consultationType,
    topic: input.topic,
    location:
      input.location || "Clínica LIV Faria Lima",
    scheduledDate: input.scheduledDate,
    scheduledTime: input.scheduledTime,
    durationMinutes: input.durationMinutes,
    status,
    source:
      input.source ||
      "WhatsApp — confirmação de agendamento detectada",
    notes: input.notes,
    now: new Date(),
  });

  let calendarResult = { ok: true, skipped: true, room: "" };
  if (result.ok && result.row) {
    const headers = sheet
      .getRange(1, 1, 1, sheet.getLastColumn())
      .getDisplayValues()[0];
    const columns = mapearCabecalhosConsultas_(headers);
    const row = sheet
      .getRange(result.row, 1, 1, sheet.getLastColumn())
      .getValues()[0];
    calendarResult = sincronizarConsultaComAgendaNaLinha_(
      sheet,
      result.row,
      columns,
      row,
      {
        allowRoomConflict: input.humanConfirmed === true,
      },
    );
  }

  atualizarStatusLeadDaConsulta_(
    spreadsheet,
    input.phone,
    professional,
    status,
    opportunityId,
    {
      scheduledDate: input.scheduledDate,
      scheduledTime: input.scheduledTime,
    },
  );

  atualizarAgendaVisivelNoLead_(spreadsheet, input.phone, professional, {
    scheduledDate: input.scheduledDate,
    scheduledTime: input.scheduledTime,
    room: calendarResult.room || input.room,
    outcome: resultadoVisivelAgendamentoConsulta_(status),
  }, opportunityId);

  return Object.assign({}, result, {
    calendarSynced: calendarResult.ok === true,
    room: calendarResult.room || input.room || "",
    roomConflict: calendarResult.roomConflict === true,
    conflictCount: Number(calendarResult.conflictCount || 0),
    calendarError:
      calendarResult.ok === true ? "" : calendarResult.error,
  });
}

function obterConsultaPorId_(input) {
  const appointmentId = textoConsultasSync_(
    input && (input.appointmentId || input.eventId),
    180,
  );
  if (!appointmentId) {
    return { ok: false, error: "appointment_id_required" };
  }

  const spreadsheet = SpreadsheetApp.openById(
    CONSULTAS_SYNC_CONFIG.spreadsheetId,
  );
  const sheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );
  if (!sheet) {
    return { ok: false, error: "consultations_sheet_missing" };
  }

  const headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];
  const columns = mapearCabecalhosConsultas_(headers);
  if (!estruturaConsultaSemDuplicidade_(headers)) return {ok:false,error:"ambiguous_headers"};
  const idColumn = columns[CONSULTAS_SYNC_HEADERS.id];
  if (idColumn === undefined || sheet.getLastRow() < 2) {
    return { ok: true, found: false };
  }

  const rows = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn())
    .getDisplayValues();
  const rowIndex = rows.findIndex(function (row) {
    return textoConsultasSync_(row[idColumn], 180) === appointmentId;
  });
  if (rowIndex < 0) return { ok: true, found: false };

  if (rows.some((r,i)=>i !== rowIndex && textoConsultasSync_(r[idColumn],180) === appointmentId))
    return {ok:false,error:"duplicate_appointment"};
  const row = rows[rowIndex];
  const previous = key => valorDaLinhaConsultas_(row, columns, CONSULTAS_SYNC_HEADERS[key]);
  if (input.verifyReservation) {
    if (pausaAgendaLiv_()) return {ok:false,error:"appointment_paused"};
    const canonical = resolverOpportunityIdConsulta_(spreadsheet, {
      opportunityId:input.opportunityId, phone:input.phone, professional:input.professional,
    });
    const event = previous("calendarEventId");
    const room=previous("room");
    const calendarId=previous("calendarId");
    const duration=Number(duracaoNovaConsultaLiv_(input));
    const interval=intervaloConsultaAgenda_(input.scheduledDate,input.scheduledTime,duration);
    if (!input.name || !input.opportunityId || !input.professional ||
        !duration || duration!==Number(previous("durationMinutes")) || !interval ||
        !room || CONSULTAS_SYNC_CONFIG.roomCalendars[room]!==calendarId ||
        chaveProfissionalConsulta_(previous("professional"))!==chaveProfissionalConsulta_(input.professional))
      return {ok:false,error:"appointment_mismatch"};
    const storedReceipt=PropertiesService.getScriptProperties().getProperty("LIV_RESERVATION_"+input.appointmentId);
    let binding;
    try { binding=JSON.parse(storedReceipt); } catch (_) {return {ok:false,error:"reservation_receipt_mismatch"};}
    const grade=Array.isArray(binding?.[11]) && provaGradeReserva_(spreadsheet,binding[11][0],
      chaveProfissionalConsulta_(input.professional),input.scheduledDate,input.scheduledTime,duration);
    if(!grade || storedReceipt!==JSON.stringify([input.opportunityId,calendarId,event,input.scheduledDate,input.scheduledTime,room,duration,
        previous("location"),previous("preferredChannel"),previous("consent"),canonical.ownerSnapshot,grade]))
      return {ok:false,error:"reservation_receipt_mismatch"};
    if (!canonical.ok || canonical.opportunityId !== previous("opportunityId") ||
        (input.name && normalizarTextoConsultasSync_(previous("name")) !== normalizarTextoConsultasSync_(input.name)) ||
        !event || rows.some((r,i)=>i!==rowIndex && (normalizarIdEventoConsulta_(r[columns[CONSULTAS_SYNC_HEADERS.calendarEventId]]) === normalizarIdEventoConsulta_(event) ||
          (normalizarTelefoneConsultasSync_(r[columns[CONSULTAS_SYNC_HEADERS.phone]]) === normalizarTelefoneConsultasSync_(input.phone) &&
           mesmaDataConsulta_(r[columns[CONSULTAS_SYNC_HEADERS.scheduledDate]],input.scheduledDate) &&
           mesmoHorarioConsulta_(r[columns[CONSULTAS_SYNC_HEADERS.scheduledTime]],input.scheduledTime)))))
      return {ok:false,error:"appointment_mismatch"};
    try {
      const live=localizarEventoConsulta_(CalendarApp.getCalendarById(calendarId),event);
      if (!salaEstaLivreConsulta_(room,interval.start,interval.end,event).free ||
          !eventoConfereComConsulta_(live,event,interval,previous("consultationType"),previous("professional"),room) ||
          (input.room && input.room !== room))
        return {ok:false,error:"calendar_event_mismatch"};
    } catch (_) { return {ok:false,error:"calendar_verification_pending"}; }
  }
  if ((input.phone && normalizarTelefoneConsultasSync_(previous("phone")) !== normalizarTelefoneConsultasSync_(input.phone)) ||
      (input.opportunityId && previous("opportunityId") !== input.opportunityId) ||
      (input.durationMinutes && Number(previous("durationMinutes")) !== Number(input.durationMinutes)) ||
      (input.consultationType && tipoCanonicoConsultas_(previous("consultationType")) !== tipoCanonicoConsultas_(input.consultationType)))
    return {ok:false,error:"appointment_mismatch"};
  const professional = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.professional,
  );
  const scheduledDate = extrairDataConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.scheduledDate,
    ),
  );
  const scheduledTime = extrairHorarioConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.scheduledTime,
    ),
  );
  const status = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.status,
  );
  const calendarId = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.calendarId,
  );
  const calendarEventId = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.calendarEventId,
  );
  const calendarSyncStatus = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.calendarSyncStatus,
  );

  return {
    ok: true,
    found: true,
    reservationVerified: Boolean(input.verifyReservation && input.phone && input.scheduledDate &&
      input.scheduledTime && input.consultationType && previous("opportunityId") &&
      Number(previous("durationMinutes"))>0 && normalizarTelefoneConsultasSync_(input.phone)),
    complete: Boolean(
      chaveProfissionalConsulta_(professional) &&
      scheduledDate &&
      scheduledTime &&
      !statusConsultaEncerrada_(status) && statusAgendaConsulta_(normalizarTextoConsultasSync_(status)),
    ),
    appointmentId,
    professional,
    scheduledDate,
    scheduledTime,
    status,
    room: valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.room,
    ),
    calendarSynced: Boolean(calendarId && calendarEventId && !previous("calendarSyncError") &&
      /^sincronizado(?: em \d{2}\/\d{2}\/\d{4} \d{2}:\d{2})?$/.test(String(calendarSyncStatus).trim().toLowerCase())) ,
    roomConflict: /conflito/i.test(String(calendarSyncStatus || "")),
    calendarError: valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.calendarSyncError,
    ),
  };
}

function obterRelacionamentoPaciente_(input, spreadsheetOverride) {
  const phone = normalizarTelefoneConsultasSync_(
    input.phone,
  );

  if (!phone) {
    return relacionamentoPacienteDesconhecido_();
  }
  const requestedProfessional = chaveProfissionalConsulta_(
    input && input.professional,
  );

  const spreadsheet = spreadsheetOverride || SpreadsheetApp.openById(
    CONSULTAS_SYNC_CONFIG.spreadsheetId,
  );
  const contactPreferences =
    typeof obterPreferenciasContatoLeads_ === "function"
      ? obterPreferenciasContatoLeads_(spreadsheet, phone)
      : {
          found: false,
          neverFollowUp: true,
          neverBotReply: true,
          blockReason: "contact_preferences_unavailable",
        };
  const sheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );

  if (!sheet || sheet.getLastRow() < 2) {
    return anexarPreferenciasRelacionamentoConsultas_(
      relacionamentoPacienteDesconhecido_(),
      contactPreferences,
    );
  }

  const headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];
  const columns = mapearCabecalhosConsultas_(headers);
  const values = sheet
    .getRange(
      2,
      1,
      sheet.getLastRow() - 1,
      sheet.getLastColumn(),
    )
    .getValues();
  let best = null;

  values.forEach(function (row, index) {
    const rowPhone = normalizarTelefoneConsultasSync_(
      valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_HEADERS.phone,
      ),
    );

    if (!rowPhone || rowPhone !== phone) return;
    const rowProfessional = chaveProfissionalConsulta_(
      valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_HEADERS.professional,
      ),
    );
    if (
      requestedProfessional &&
      rowProfessional !== requestedProfessional
    ) {
      return;
    }

    const completedAt = dataConsultasSync_(
      valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_HEADERS.completedDate,
      ),
    );
    const scheduledAt = dataConsultasSync_(
      valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_HEADERS.scheduledDate,
      ),
    );
    const lastHumanAt = dataConsultasSync_(
      valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_HEADERS.lastHumanInteractionAt,
      ),
    );
    const timestamp = Math.max(
      completedAt ? completedAt.getTime() : 0,
      scheduledAt ? scheduledAt.getTime() : 0,
      lastHumanAt ? lastHumanAt.getTime() : 0,
      index + 1,
    );

    if (!best || timestamp >= best.timestamp) {
      best = {
        row: row,
        timestamp: timestamp,
        completedAt: completedAt,
        scheduledAt: scheduledAt,
      };
    }
  });

  if (!best) {
    return anexarPreferenciasRelacionamentoConsultas_(
      relacionamentoPacienteDesconhecido_(),
      contactPreferences,
    );
  }

  const status = normalizarTextoConsultasSync_(
    valorDaLinhaConsultas_(
      best.row,
      columns,
      CONSULTAS_SYNC_HEADERS.status,
    ),
  );
  const nextAction = textoConsultasSync_(
    valorDaLinhaConsultas_(
      best.row,
      columns,
      CONSULTAS_SYNC_HEADERS.nextAction,
    ),
    220,
  );
  const context = normalizarTextoConsultasSync_(
    [status, nextAction].join(" "),
  );
  const state = classificarEstadoRelacionamentoPaciente_({
    status: status,
    context: context,
    completedAt: best.completedAt,
    scheduledAt: best.scheduledAt,
    now: new Date(),
  });
  const pendingTaskType =
    classificarPendenciaRelacionamentoPaciente_(context);
  const normalizedNextAction =
    normalizarTextoConsultasSync_(nextAction);
  const hasPendingHumanTask =
    Boolean(normalizedNextAction) &&
    !/^(?:nenhuma|nenhum|sem pendencia|concluida|concluido|encerrada|encerrado)$/.test(
      normalizedNextAction,
    );

  return anexarPreferenciasRelacionamentoConsultas_({
    found: true,
    relationshipState: state,
    patientName: textoConsultasSync_(
      valorDaLinhaConsultas_(
        best.row,
        columns,
        CONSULTAS_SYNC_HEADERS.name,
      ),
      120,
    ),
    professional: textoConsultasSync_(
      valorDaLinhaConsultas_(
        best.row,
        columns,
        CONSULTAS_SYNC_HEADERS.professional,
      ),
      80,
    ),
    procedureTopic: textoConsultasSync_(
      valorDaLinhaConsultas_(
        best.row,
        columns,
        CONSULTAS_SYNC_HEADERS.topic,
      ),
      160,
    ),
    hasPendingHumanTask: hasPendingHumanTask,
    pendingTaskType: hasPendingHumanTask
      ? pendingTaskType
      : "",
  }, contactPreferences);
}

function anexarPreferenciasRelacionamentoConsultas_(
  relationship,
  preferences,
) {
  if (
    typeof anexarPreferenciasContatoRelacionamento_ ===
    "function"
  ) {
    return anexarPreferenciasContatoRelacionamento_(
      relationship,
      preferences,
    );
  }

  return Object.assign({}, relationship || {}, {
    contactPreferencesFound: preferences && preferences.found === true,
    neverFollowUp:
      preferences && preferences.neverFollowUp === true,
    neverBotReply:
      preferences && preferences.neverBotReply === true,
    blockReason: String(
      (preferences && preferences.blockReason) || "",
    ).slice(0, 240),
  });
}

function relacionamentoPacienteDesconhecido_() {
  return {
    found: false,
    relationshipState: "unknown",
    patientName: "",
    professional: "",
    procedureTopic: "",
    hasPendingHumanTask: false,
    pendingTaskType: "",
    contactPreferencesFound: false,
    neverFollowUp: false,
    neverBotReply: false,
    blockReason: "",
  };
}

function classificarEstadoRelacionamentoPaciente_(input) {
  const context = normalizarTextoConsultasSync_(
    input.context,
  );

  if (
    /pos operatorio|pos cirurgia|operad|cirurgia realizada|curativo|dreno|retorno pos/.test(
      context,
    )
  ) {
    return "active_postop";
  }

  if (
    /planejamento|orcamento.{0,30}hospital|valor.{0,30}hospital|pre operatorio|exames pre|cirurgia agendada|aguardando cirurgia|programar cirurgia/.test(
      context,
    )
  ) {
    return "surgical_planning";
  }

  if (
    /consulta agendada|agendada|confirmada/.test(
      normalizarTextoConsultasSync_(input.status),
    )
  ) {
    return "appointment_scheduled";
  }

  if (
    statusConsultaRealizada_(
      normalizarTextoConsultasSync_(input.status),
    )
  ) {
    const completedAt = dataConsultasSync_(
      input.completedAt,
    );
    const now = dataConsultasSync_(input.now) || new Date();
    const recent =
      completedAt &&
      now.getTime() - completedAt.getTime() <=
        45 * 24 * 60 * 60 * 1000;

    return recent
      ? "consultation_completed"
      : "former_patient";
  }

  return "known_patient";
}

function classificarPendenciaRelacionamentoPaciente_(context) {
  const normalized = normalizarTextoConsultasSync_(context);

  if (/hospital|orcamento|valor/.test(normalized)) {
    return "quote_or_price";
  }
  if (/agenda|horario|data|confirm/.test(normalized)) {
    return "scheduling";
  }
  if (/document|exame|laudo|termo/.test(normalized)) {
    return "documents_or_exams";
  }
  if (/cirurg|pre operatorio|pos operatorio|retorno/.test(normalized)) {
    return "care_journey";
  }
  return normalized ? "other" : "";
}

function reconciliarGradeAgendamentoExistente_(
  scheduleSheet,
  requestedDate,
  requestedTime,
  professional,
  now,
) {
  const lastRow = scheduleSheet ? scheduleSheet.getLastRow() : 0;
  if (lastRow <= CONFIG.appointmentSlotsHeaderRow) {
    return { matched: false, reconciled: false };
  }

  const values = scheduleSheet
    .getRange(
      CONFIG.appointmentSlotsHeaderRow,
      1,
      lastRow - CONFIG.appointmentSlotsHeaderRow + 1,
      CONFIG.appointmentSlotsColumns,
    )
    .getDisplayValues();
  const headers = values[0] || [];
  const columns = {
    date: findScheduleColumn_(headers, "Data"),
    time: findScheduleColumn_(headers, "Horário"),
    status: findScheduleColumn_(headers, "Status"),
    professional: findScheduleColumn_(headers, "Profissional"),
    observation: findScheduleColumn_(headers, "Observação"),
  };
  if (
    columns.date < 0 ||
    columns.time < 0 ||
    columns.status < 0 ||
    columns.professional < 0
  ) {
    return {
      matched: false,
      reconciled: false,
      error: "unexpected_schedule_structure",
    };
  }

  const professionalKey = chaveProfissionalConsulta_(professional);
  for (let index = 1; index < values.length; index += 1) {
    const row = values[index];
    if (
      extrairDataConsultasSync_(row[columns.date]) !== requestedDate ||
      extrairHorarioConsultasSync_(row[columns.time]) !== requestedTime ||
      chaveProfissionalConsulta_(row[columns.professional]) !== professionalKey
    ) {
      continue;
    }

    const rowNumber = CONFIG.appointmentSlotsHeaderRow + index;
    scheduleSheet
      .getRange(rowNumber, columns.status + 1)
      .setValue("Bloqueado");
    if (columns.observation >= 0) {
      scheduleSheet
        .getRange(rowNumber, columns.observation + 1)
        .setValue(
          "Agendamento confirmado via WhatsApp em " +
            Utilities.formatDate(
              now instanceof Date ? now : new Date(),
              CONSULTAS_SYNC_CONFIG.timezone,
              "dd/MM/yyyy HH:mm",
            ),
        );
    }
    return {
      matched: true,
      reconciled: true,
      rowNumber,
    };
  }

  return { matched: false, reconciled: false };
}

// ScriptLock protects only cooperating Apps Script executions. An operator
// must also isolate manual/legacy writers before granting a short lease.
function agendaComEscritaExclusiva_() {
  const until=Number(PropertiesService.getScriptProperties().getProperty("LIV_AGENDA_EXCLUSIVE_UNTIL_MS"));
  const now=Date.now();
  return Number.isFinite(until) && until>now+30000 && until<=now+3600000 && !pausaAgendaLiv_();
}
function profissionalUnicoNaGrade_(value,key) {
  const name=normalizarTextoConsultasSync_(value).replace(/\./g,"").trim();
  return key==="amanda" ? /^(?:(?:dra|doutora) )?amanda(?: schroeder)?$/.test(name)
    : key==="daniel" && /^(?:(?:dr|doutor) )?daniel(?: added)?$/.test(name);
}
function provaGradeReserva_(spreadsheet,number,professional,date,time,duration) {
  const sheet=spreadsheet.getSheetByName(CONFIG.appointmentSlotsSheetName);
  const first=CONFIG.appointmentSlotsHeaderRow;
  const count=sheet.getLastRow()-first+1;
  if(count<1) return null;
  const [head,...rows]=sheet.getRange(first,1,count,CONFIG.appointmentSlotsColumns).getDisplayValues();
  const [d,h,p,s]=["Data","Horário","Profissional","Status"].map(k=>findScheduleColumn_(head,k));
  if(Math.min(d,h,p,s)<0 || !estruturaConsultaSemDuplicidade_(head))return null;
  const minutes=value=>{
    const match=/^(\d{1,2}):(\d{2})$/.exec(value);
    return match && Number(match[1])<24 && Number(match[2])<60 ? Number(match[1])*60+Number(match[2]) : null;
  };
  const start=minutes(time);
  if(start===null || !(Number(duration)>0)) return null;
  if(rows.some((other,i)=>{
    if (first+1+i===number || extrairDataConsultasSync_(other[d])!==date ||
        (other[p] && !normalizarTextoConsultasSync_(other[p]).includes(professional))) return false;
    const otherStart=minutes(extrairHorarioConsultasSync_(other[h]));
    if(normalizarTextoConsultasSync_(other[s])==="disponivel" && otherStart!==start) return false;
    return otherStart===null || (otherStart<start+Number(duration) && start<otherStart+90);
  })) return null;
  const candidates=rows.filter(r=>extrairDataConsultasSync_(r[d])===date &&
    extrairHorarioConsultasSync_(r[h])===time &&
    (!r[p] || normalizarTextoConsultasSync_(r[p]).includes(professional)));
  if(!number) return candidates.length===0 ? [0,head] : null;
  const row=rows[number-first-1];
  return candidates.length===1 && row===candidates[0] && row[s]==="Bloqueado" &&
    profissionalUnicoNaGrade_(row[p],professional) ? [number,head,row] : null;
}
// Compatibilidade com a Bruna publicada em 8c302dac.
function reservarHorarioEAgendarConsulta_(input) {
  if (pausaAgendaLiv_()) return {ok:false,error:"appointment_paused"};
  const spreadsheet = SpreadsheetApp.openById(
    CONSULTAS_SYNC_CONFIG.spreadsheetId,
  );
  const scheduleSheet = spreadsheet.getSheetByName(
    CONFIG.appointmentSlotsSheetName,
  );
  const consultationSheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );

  if (!scheduleSheet) {
    return { ok: false, error: "schedule_sheet_missing" };
  }
  if (!consultationSheet) {
    return { ok: false, error: "consultations_sheet_missing" };
  }

  const requestedDate =
    extrairDataConsultasSync_(input.scheduledDate);
  const requestedTime =
    extrairHorarioConsultasSync_(input.scheduledTime);
  const professionalName =
    input.professional || "Dra. Amanda";
  const requestedProfessional = normalizarTextoConsultasSync_(
    professionalName,
  );
  const requestedProfessionalKey =
    chaveProfissionalConsulta_(requestedProfessional);

  if (!profissionalPermitidoAutomacaoConsulta_(professionalName)) {
    return { ok: false, error: "unsupported_professional" };
  }

  const opportunityResult = resolverOpportunityIdConsulta_(spreadsheet, {
    opportunityId: input.opportunityId,
    phone: input.phone,
    professional: professionalName,
  });
  if (!opportunityResult.ok) {
    return {
      ok: false,
      error: "opportunity_identity_required",
      reason: opportunityResult.reason,
    };
  }
  const opportunityId = opportunityResult.opportunityId;

  if (!requestedDate || !requestedTime) {
    return { ok: false, error: "invalid_schedule" };
  }

  const consultationHeaders = consultationSheet
    .getRange(
      1,
      1,
      1,
      consultationSheet.getLastColumn(),
    )
    .getDisplayValues()[0];
  if (!estruturaConsultaSemDuplicidade_(consultationHeaders)) return {ok:false,error:"ambiguous_headers"};
  const consultationColumns = mapearCabecalhosConsultas_(consultationHeaders);
  const keys = ["id","phone","name","professional","opportunityId","room","status","scheduledDate","scheduledTime"];
  if (keys.some(key=>!Number.isInteger(consultationColumns[CONSULTAS_SYNC_HEADERS[key]])))
    return {ok:false,error:"incomplete_consultation_schema",needsReview:true};
  const existingAppointmentRow =
    localizarConsultaExistente_(
      consultationSheet,
      consultationColumns,
      {
        id: input.appointmentId || input.eventId,
        opportunityId,
        phone: input.phone,
        scheduledDate: requestedDate,
        scheduledTime: requestedTime,
        incomingStatus: "Consulta agendada",
      },
    );

  if (existingAppointmentRow) {
    const existingAppointment = consultationSheet
      .getRange(
        existingAppointmentRow,
        1,
        1,
        consultationSheet.getLastColumn(),
      )
      .getValues()[0];
    const previous = key => existingAppointment[consultationColumns[CONSULTAS_SYNC_HEADERS[key]]];
    if (consultationSheet.getLastRow()>2) {
      const rows = consultationSheet.getRange(2,1,consultationSheet.getLastRow()-1,consultationHeaders.length).getValues();
      const sameId = r => r[consultationColumns[CONSULTAS_SYNC_HEADERS.id]]===previous("id");
      const sameEvent = r => previous("calendarEventId") &&
        normalizarIdEventoConsulta_(r[consultationColumns[CONSULTAS_SYNC_HEADERS.calendarEventId]])===
        normalizarIdEventoConsulta_(previous("calendarEventId"));
      if (rows.some((r,i)=>i+2!==existingAppointmentRow && (sameId(r)||sameEvent(r))))
        return {ok:false,error:"duplicate_appointment",needsReview:true};
    }
    if (!normalizarTelefoneConsultasSync_(input.phone) ||
        normalizarTelefoneConsultasSync_(previous("phone")) !== normalizarTelefoneConsultasSync_(input.phone) ||
        (previous("opportunityId") && previous("opportunityId") !== opportunityId) ||
        chaveProfissionalConsulta_(previous("professional")) !== requestedProfessionalKey)
      return {ok:false,error:"existing_consultation_identity_conflict",needsReview:true};
    const sameSchedule =
      mesmaDataConsulta_(
        existingAppointment[
          consultationColumns[
            CONSULTAS_SYNC_HEADERS.scheduledDate
          ]
        ],
        requestedDate,
      ) &&
      mesmoHorarioConsulta_(
        existingAppointment[
          consultationColumns[
            CONSULTAS_SYNC_HEADERS.scheduledTime
          ]
        ],
        requestedTime,
      );

    if (sameSchedule) {
      const existingStatus = valorDaLinhaConsultas_(
        existingAppointment,
        consultationColumns,
        CONSULTAS_SYNC_HEADERS.status,
      );
      if (statusConsultaEncerrada_(existingStatus)) {
        return {
          ok: true,
          reserved: false,
          recorded: true,
          needsReview: true,
          duplicate: true,
          preservedClosed: true,
          appointmentRow: existingAppointmentRow,
          appointmentId: valorDaLinhaConsultas_(
            existingAppointment,
            consultationColumns,
            CONSULTAS_SYNC_HEADERS.id,
          ),
          opportunityId,
          scheduledDate: requestedDate,
          scheduledTime: requestedTime,
          room: valorDaLinhaConsultas_(
            existingAppointment,
            consultationColumns,
            CONSULTAS_SYNC_HEADERS.room,
          ),
          calendarSynced: false,
        };
      }

      const duplicateUpsert = upsertConsulta_(
        consultationSheet,
        {
          appointmentId:
            input.appointmentId || input.eventId,
          opportunityId,
          phone: input.phone,
          name: input.name,
          professional: professionalName,
          room: valorDaLinhaConsultas_(
            existingAppointment,
            consultationColumns,
            CONSULTAS_SYNC_HEADERS.room,
          ),
          consultationType:
            input.consultationType || "Consulta presencial",
          topic: input.topic,
          location:
            input.location || "Clínica LIV Faria Lima",
          scheduledDate: requestedDate,
          scheduledTime: requestedTime,
          durationMinutes: input.durationMinutes,
          status: "Consulta agendada",
          source:
            input.source ||
            "WhatsApp — comprovante de agendamento confirmado",
          preferredChannel: input.preferredChannel || "WhatsApp",
          consent: input.consent ?? "Sem consentimento",
          patientConfirmedAt: input.confirmedAt || new Date(),
          lastHumanInteractionAt: input.confirmedAt || new Date(),
          nextAction: "Aguardar a consulta agendada.",
          notes: input.notes,
          now: new Date(),
        },
      );
      if (!duplicateUpsert.ok) {
        return {
          ok: false,
          error:
            duplicateUpsert.error ||
            "duplicate_consultation_upsert_failed",
        };
      }

      const duplicateHeaders = consultationSheet
        .getRange(
          1,
          1,
          1,
          consultationSheet.getLastColumn(),
        )
        .getDisplayValues()[0];
      const duplicateColumns =
        mapearCabecalhosConsultas_(duplicateHeaders);
      const duplicateAppointment = consultationSheet
        .getRange(
          duplicateUpsert.row,
          1,
          1,
          consultationSheet.getLastColumn(),
        )
        .getValues()[0];
      const gridResult = reconciliarGradeAgendamentoExistente_(
        scheduleSheet,
        requestedDate,
        requestedTime,
        professionalName,
        new Date(),
      );
      const duplicateCalendarResult =
        sincronizarConsultaComAgendaNaLinha_(
          consultationSheet,
          duplicateUpsert.row,
          duplicateColumns,
          duplicateAppointment,
          {
            allowRoomConflict: input.humanConfirmed === true,
          },
        );
      if (!duplicateCalendarResult.ok)
        return {ok:false,recorded:true,reserved:false,needsReview:true,error:"calendar_sync_pending"};
      const duplicateRoom =
        duplicateCalendarResult.room ||
        valorDaLinhaConsultas_(
          duplicateAppointment,
          duplicateColumns,
          CONSULTAS_SYNC_HEADERS.room,
        );
      atualizarStatusLeadDaConsulta_(
        spreadsheet,
        input.phone,
        professionalName,
        "Consulta agendada",
        opportunityId,
        {
          scheduledDate: requestedDate,
          scheduledTime: requestedTime,
        },
      );
      atualizarAgendaVisivelNoLead_(
        spreadsheet,
        input.phone,
        professionalName,
        {
          scheduledDate: requestedDate,
          scheduledTime: requestedTime,
          room: duplicateRoom,
        },
        opportunityId,
      );
      SpreadsheetApp.flush();
      return {
        ok: true,
        reserved: duplicateCalendarResult.ok === true,
        recorded: true,
        duplicate: true,
        appointmentRow: duplicateUpsert.row,
        appointmentId: duplicateUpsert.appointmentId,
        opportunityId,
        scheduledDate: requestedDate,
        scheduledTime: requestedTime,
        room: duplicateRoom,
        offGrid: !gridResult.matched,
        scheduleRow: gridResult.rowNumber || null,
        gridReconciled: gridResult.reconciled === true,
        calendarSynced: duplicateCalendarResult.ok === true,
        roomConflict: duplicateCalendarResult.roomConflict === true,
        conflictCount: Number(
          duplicateCalendarResult.conflictCount || 0,
        ),
      };
    }
    return {ok:false,error:"existing_consultation_schedule_conflict",needsReview:true};
  }

  const lastRow = scheduleSheet.getLastRow();
  if (
    lastRow <= CONFIG.appointmentSlotsHeaderRow &&
    input.humanConfirmed !== true
  ) {
    return { ok: false, error: "slot_not_available" };
  }

  const values = lastRow > CONFIG.appointmentSlotsHeaderRow
    ? scheduleSheet.getRange(
        CONFIG.appointmentSlotsHeaderRow,
        1,
        lastRow - CONFIG.appointmentSlotsHeaderRow + 1,
        CONFIG.appointmentSlotsColumns,
      ).getDisplayValues()
    : [[
        "Data",
        "Dia",
        "Horário",
        "Status",
        "Profissional",
        "Observação",
        "Semana",
      ]];
  const headers = values[0] || [];
  const columns = {
    date: findScheduleColumn_(headers, "Data"),
    time: findScheduleColumn_(headers, "Horário"),
    status: findScheduleColumn_(headers, "Status"),
    professional: findScheduleColumn_(
      headers,
      "Profissional",
    ),
    observation: findScheduleColumn_(
      headers,
      "Observação",
    ),
  };

  if (
    columns.date < 0 ||
    columns.time < 0 ||
    columns.status < 0 ||
    columns.professional < 0
  ) {
    return {
      ok: false,
      error: "unexpected_schedule_structure",
    };
  }

  if (!estruturaConsultaSemDuplicidade_(headers)) return {ok:false,error:"ambiguous_schedule"};
  const matchingSlots = values.slice(1).filter(row =>
    extrairDataConsultasSync_(row[columns.date]) === requestedDate &&
    extrairHorarioConsultasSync_(row[columns.time]) === requestedTime &&
    normalizarTextoConsultasSync_(row[columns.professional]).includes(requestedProfessionalKey));
  if (matchingSlots.length>1) return {ok:false,error:"duplicate_schedule_slot",needsReview:true};
  let selectedRow = null;

  for (let index = 1; index < values.length; index += 1) {
    const row = values[index];
    const rowDate = extrairDataConsultasSync_(
      row[columns.date],
    );
    const rowTime = extrairHorarioConsultasSync_(
      row[columns.time],
    );
    const rowProfessional = normalizarTextoConsultasSync_(
      row[columns.professional],
    );

    if (
      rowDate !== requestedDate ||
      rowTime !== requestedTime ||
      (
        requestedProfessional &&
        (!requestedProfessionalKey ||
          !rowProfessional.includes(requestedProfessionalKey))
      )
    ) {
      continue;
    }

    const available =
      normalizarTextoConsultasSync_(
        row[columns.status],
      ) === "disponivel";
    if (!available) {
      if (input.humanConfirmed === true) break;
      return { ok: false, error: "slot_not_available" };
    }

    selectedRow = {
      rowNumber:
        CONFIG.appointmentSlotsHeaderRow + index,
      status: row[columns.status],
      observation:
        columns.observation >= 0
          ? row[columns.observation]
          : "",
    };
    break;
  }

  if (!selectedRow && input.humanConfirmed !== true) {
    return { ok: false, error: "slot_not_available" };
  }

  const roomSelection = escolherSalaDisponivelConsulta_({
    professional: professionalName,
    room: input.room,
    consultationType:
      input.consultationType || "Consulta presencial",
    location: input.location || "Clínica LIV Faria Lima",
    scheduledDate: requestedDate,
    scheduledTime: requestedTime,
    durationMinutes: input.durationMinutes,
    allowRoomConflict: input.humanConfirmed === true,
  });

  if (!roomSelection.ok) {
    return {
      ok: false,
      error: roomSelection.error,
    };
  }

  const statusRange = selectedRow
    ? scheduleSheet.getRange(
        selectedRow.rowNumber,
        columns.status + 1,
      )
    : null;
  const observationRange =
    selectedRow && columns.observation >= 0
      ? scheduleSheet.getRange(
          selectedRow.rowNumber,
          columns.observation + 1,
        )
      : null;

  if (pausaAgendaLiv_()) return {ok:false,error:"appointment_paused"};
  if (statusRange) {
    const current = scheduleSheet.getRange(CONFIG.appointmentSlotsHeaderRow,1,
      scheduleSheet.getLastRow()-CONFIG.appointmentSlotsHeaderRow+1,CONFIG.appointmentSlotsColumns)
      .getDisplayValues();
    if (JSON.stringify(current)!==JSON.stringify(values))
      return {ok:false,error:"schedule_changed",needsReview:true};
    statusRange.setValue("Bloqueado");
  }
  if (observationRange) {
    observationRange.setValue(
      "Agendamento confirmado via WhatsApp em " +
        Utilities.formatDate(
          new Date(),
          CONSULTAS_SYNC_CONFIG.timezone,
          "dd/MM/yyyy HH:mm",
        ),
    );
  }
  SpreadsheetApp.flush();

  try {
    const consultationResult = upsertConsulta_(
      consultationSheet,
      {
        appointmentId:
          input.appointmentId || input.eventId,
        opportunityId,
        phone: input.phone,
        name: input.name,
        professional: professionalName,
        room: roomSelection.room,
        consultationType:
          input.consultationType ||
          "Consulta presencial",
        topic: input.topic,
        location:
          input.location || "Clínica LIV Faria Lima",
        scheduledDate: requestedDate,
        scheduledTime: requestedTime,
        durationMinutes: roomSelection.durationMinutes,
        status: "Consulta agendada",
        source:
          input.source ||
          "WhatsApp — opção de horário escolhida pela paciente",
        preferredChannel: input.preferredChannel || "WhatsApp",
        consent: input.consent ?? "Sem consentimento",
        patientConfirmedAt: input.confirmedAt || new Date(),
        lastHumanInteractionAt: input.confirmedAt || new Date(),
        nextAction: "Aguardar a consulta agendada.",
        notes: input.notes,
        now: new Date(),
      },
    );

    if (!consultationResult.ok) {
      throw new Error(
        consultationResult.error || "consultation_upsert_failed",
      );
    }

    const refreshedHeaders = consultationSheet
      .getRange(1, 1, 1, consultationSheet.getLastColumn())
      .getDisplayValues()[0];
    const refreshedColumns =
      mapearCabecalhosConsultas_(refreshedHeaders);
    const consultationRow = consultationSheet
      .getRange(
        consultationResult.row,
        1,
        1,
        consultationSheet.getLastColumn(),
      )
      .getValues()[0];
    const calendarResult = sincronizarConsultaComAgendaNaLinha_(
      consultationSheet,
      consultationResult.row,
      refreshedColumns,
      consultationRow,
      {
        allowRoomConflict: input.humanConfirmed === true,
      },
    );

    if (!calendarResult.ok) return {
      ok:false, recorded:true, reserved:false, needsReview:true,
      error:calendarResult.error || "calendar_sync_pending", appointmentId:consultationResult.appointmentId,
    };
    atualizarStatusLeadDaConsulta_(
      spreadsheet,
      input.phone,
      professionalName,
      "Consulta agendada",
      opportunityId,
      {
        scheduledDate: requestedDate,
        scheduledTime: requestedTime,
      },
    );
    atualizarAgendaVisivelNoLead_(spreadsheet, input.phone, professionalName, {
      scheduledDate: requestedDate,
      scheduledTime: requestedTime,
      room: calendarResult.room || roomSelection.room,
    }, opportunityId);
    SpreadsheetApp.flush();

    return {
      ok: true,
      reserved: calendarResult.ok === true,
      recorded: true,
      offGrid: !selectedRow,
      scheduleRow: selectedRow ? selectedRow.rowNumber : null,
      appointmentRow: consultationResult.row,
      appointmentId: consultationResult.appointmentId,
      scheduledDate: requestedDate,
      scheduledTime: requestedTime,
      room: calendarResult.room || roomSelection.room,
      calendarSynced: calendarResult.ok === true,
      roomConflict:
        calendarResult.roomConflict === true ||
        roomSelection.roomConflict === true,
      conflictCount: Math.max(
        Number(calendarResult.conflictCount || 0),
        Number(roomSelection.conflictCount || 0),
      ),
      calendarError:
        calendarResult.ok === true ? "" : calendarResult.error,
    };
  } catch (error) {
    // A criação do evento pode ter sido concluída mesmo sem retorno.
    // Não devolver a vaga à grade nem repetir a reserva neste caso.
    return {ok:false, reserved:false, needsReview:true,
      appointmentId:input.appointmentId || input.eventId,
      error:"reservation_verification_pending"};
  }
}

function reservarHorarioEAgendarConsultaV2_(input) {
  if (pausaAgendaLiv_()) return {ok:false,error:"appointment_paused"};
  const spreadsheet = SpreadsheetApp.openById(
    CONSULTAS_SYNC_CONFIG.spreadsheetId,
  );
  const scheduleSheet = spreadsheet.getSheetByName(
    CONFIG.appointmentSlotsSheetName,
  );
  const consultationSheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );

  if (!scheduleSheet) {
    return { ok: false, error: "schedule_sheet_missing" };
  }
  if (!consultationSheet) {
    return { ok: false, error: "consultations_sheet_missing" };
  }

  // Schema maintenance is separate from reservation and may mutate headers.
  const requestedDate =
    extrairDataConsultasSync_(input.scheduledDate);
  const requestedTime =
    extrairHorarioConsultasSync_(input.scheduledTime);
  const professionalName =
    input.professional || "Dra. Amanda";
  const requestedProfessional = normalizarTextoConsultasSync_(
    professionalName,
  );
  const requestedProfessionalKey =
    chaveProfissionalConsulta_(requestedProfessional);

  if (!profissionalPermitidoAutomacaoConsulta_(professionalName)) {
    return { ok: false, error: "unsupported_professional" };
  }

  const opportunityResult = resolverOpportunityIdConsulta_(spreadsheet, {
    opportunityId: input.opportunityId,
    phone: input.phone,
    professional: professionalName,
  });
  if (!opportunityResult.ok) {
    return {
      ok: false,
      error: "opportunity_identity_required",
      reason: opportunityResult.reason,
    };
  }
  const opportunityId = opportunityResult.opportunityId;

  if (!requestedDate || !requestedTime) {
    return { ok: false, error: "invalid_schedule" };
  }

  const consultationHeaders = consultationSheet
    .getRange(
      1,
      1,
      1,
      consultationSheet.getLastColumn(),
    )
    .getDisplayValues()[0];
  if (!estruturaConsultaSemDuplicidade_(consultationHeaders)) return {ok:false,error:"ambiguous_headers"};
  const consultationColumns =
    mapearCabecalhosConsultas_(consultationHeaders);
  const required = ["id","phone","name","professional","opportunityId","calendarEventId",
    "calendarId","room","durationMinutes","scheduledDate","scheduledTime","status","nextAction",
    "suppressionReason","consent","preferredChannel","consultationType","location","calendarSyncStatus",
    "calendarSyncError","patientConfirmedAt","lastHumanInteractionAt","postEligibleAt"];
  const sameSchema = () => JSON.stringify(consultationHeaders) === JSON.stringify(
    consultationSheet.getRange(1,1,1,consultationSheet.getLastColumn()).getDisplayValues()[0]);
  if (required.some(key => !Number.isInteger(consultationColumns[CONSULTAS_SYNC_HEADERS[key]])))
    return {ok:false,reserved:false,needsReview:true,noWrite:true,error:"incomplete_consultation_schema"};
  const existingAppointmentRow =
    localizarConsultaExistente_(
      consultationSheet,
      consultationColumns,
      {
        id: input.appointmentId || input.eventId,
        opportunityId,
        phone: input.phone,
        scheduledDate: requestedDate,
        scheduledTime: requestedTime,
        incomingStatus: "Consulta agendada",
        professional: professionalName, includeClosedSlot: true,
      },
    );

  if (existingAppointmentRow) {
    const rows = consultationSheet.getRange(2,1,consultationSheet.getLastRow()-1,consultationSheet.getLastColumn()).getValues();
    const previousId = rows[existingAppointmentRow-2]?.[consultationColumns[CONSULTAS_SYNC_HEADERS.id]];
    const previousEvent = rows[existingAppointmentRow-2]?.[consultationColumns[CONSULTAS_SYNC_HEADERS.calendarEventId]];
    if (rows.some((r,i)=>i+2 !== existingAppointmentRow && (
        (previousId && r[consultationColumns[CONSULTAS_SYNC_HEADERS.id]]===previousId) ||
        (previousEvent && normalizarIdEventoConsulta_(r[consultationColumns[CONSULTAS_SYNC_HEADERS.calendarEventId]])===normalizarIdEventoConsulta_(previousEvent)) ||
        (normalizarTelefoneConsultasSync_(r[consultationColumns[CONSULTAS_SYNC_HEADERS.phone]])===normalizarTelefoneConsultasSync_(input.phone) &&
         mesmaDataConsulta_(r[consultationColumns[CONSULTAS_SYNC_HEADERS.scheduledDate]],requestedDate) &&
         mesmoHorarioConsulta_(r[consultationColumns[CONSULTAS_SYNC_HEADERS.scheduledTime]],requestedTime)))))
      return {ok:false,error:"duplicate_appointment"};
    const existingAppointment = consultationSheet
      .getRange(
        existingAppointmentRow,
        1,
        1,
        consultationSheet.getLastColumn(),
      )
      .getValues()[0];
    const sameSchedule =
      mesmaDataConsulta_(
        existingAppointment[
          consultationColumns[
            CONSULTAS_SYNC_HEADERS.scheduledDate
          ]
        ],
        requestedDate,
      ) &&
      mesmoHorarioConsulta_(
        existingAppointment[
          consultationColumns[
            CONSULTAS_SYNC_HEADERS.scheduledTime
          ]
        ],
        requestedTime,
      );

    if (sameSchedule) {
      const existingStatus = valorDaLinhaConsultas_(
        existingAppointment,
        consultationColumns,
        CONSULTAS_SYNC_HEADERS.status,
      );
      if (statusConsultaEncerrada_(existingStatus)) {
        return {
          ok: true,
          reserved: false,
          recorded: true,
          duplicate: true,
          preservedClosed: true,
          appointmentRow: existingAppointmentRow,
          appointmentId: valorDaLinhaConsultas_(
            existingAppointment,
            consultationColumns,
            CONSULTAS_SYNC_HEADERS.id,
          ),
          opportunityId,
          scheduledDate: requestedDate,
          scheduledTime: requestedTime,
          room: valorDaLinhaConsultas_(
            existingAppointment,
            consultationColumns,
            CONSULTAS_SYNC_HEADERS.room,
          ),
          calendarSynced: false,
        };
      }

      // A repeated receipt is read-only. A previous failure to sync or
      // a different identity must be investigated, never silently repaired.
      const previous = key => valorDaLinhaConsultas_(
        existingAppointment, consultationColumns, CONSULTAS_SYNC_HEADERS[key],
      );
      if (previous("opportunityId") !== opportunityId ||
          (input.name && normalizarTextoConsultasSync_(previous("name")) !== normalizarTextoConsultasSync_(input.name)) ||
          !normalizarTelefoneConsultasSync_(input.phone) ||
          normalizarTelefoneConsultasSync_(previous("phone")) !== normalizarTelefoneConsultasSync_(input.phone) ||
          chaveProfissionalConsulta_(previous("professional")) !== requestedProfessionalKey ||
          (input.calendarEventId && input.calendarEventId !== previous("calendarEventId"))) {
        return {ok:false, error:"existing_consultation_identity_conflict"};
      }
      const sameTerms = (!input.durationMinutes ||
        Number(previous("durationMinutes")) === Number(input.durationMinutes)) &&
        (!input.consultationType || tipoCanonicoConsultas_(previous("consultationType")) ===
          tipoCanonicoConsultas_(input.consultationType));
      const linked = Boolean(sameTerms && previous("id") && previous("calendarEventId") &&
        previous("calendarId") && /^sincronizado(?: em \d{2}\/\d{2}\/\d{4} \d{2}:\d{2})?$/.test(
          String(previous("calendarSyncStatus")).trim().toLowerCase()) &&
        !previous("calendarSyncError") && Number(previous("durationMinutes")) > 0 &&
        (requestedProfessionalKey !== "amanda" || previous("room") === "Sala 1"));
      return {
        ok: true, reserved: false, recorded: true, duplicate: true,
        preservedExisting: true, needsReview: !linked,
        appointmentRow: existingAppointmentRow, appointmentId: previous("id"),
        opportunityId, scheduledDate: requestedDate, scheduledTime: requestedTime,
        room: previous("room"), calendarSynced: false,
      };
    }
    // A booking receipt is not authorization to reschedule another event.
    return {ok:false, error:"existing_consultation_schedule_conflict"};
  }

  const lastRow = scheduleSheet.getLastRow();
  if (
    lastRow <= CONFIG.appointmentSlotsHeaderRow &&
    input.humanConfirmed !== true
  ) {
    return { ok: false, error: "slot_not_available" };
  }

  const values = lastRow > CONFIG.appointmentSlotsHeaderRow
    ? scheduleSheet.getRange(
        CONFIG.appointmentSlotsHeaderRow,
        1,
        lastRow - CONFIG.appointmentSlotsHeaderRow + 1,
        CONFIG.appointmentSlotsColumns,
      ).getDisplayValues()
    : [[
        "Data",
        "Dia",
        "Horário",
        "Status",
        "Profissional",
        "Observação",
        "Semana",
      ]];
  const headers = values[0] || [];
  const columns = {
    date: findScheduleColumn_(headers, "Data"),
    time: findScheduleColumn_(headers, "Horário"),
    status: findScheduleColumn_(headers, "Status"),
    professional: findScheduleColumn_(
      headers,
      "Profissional",
    ),
    observation: findScheduleColumn_(
      headers,
      "Observação",
    ),
  };

  if (
    columns.date < 0 ||
    columns.time < 0 ||
    columns.status < 0 ||
    columns.professional < 0
  ) {
    return {
      ok: false,
      error: "unexpected_schedule_structure",
    };
  }

  if (!estruturaConsultaSemDuplicidade_(headers)) return {ok:false,error:"ambiguous_schedule"};
  const startAt = Date.parse(requestedDate+"T"+requestedTime+":00-03:00");
  if (!Number.isFinite(startAt) || startAt <= Date.now()) return {ok:false,error:"past_or_invalid_schedule"};
  let selectedRow = null;
  const exception = input.humanConfirmed === true && input.authorizedOffGrid === true &&
    /^[A-Za-z0-9_-]{8,120}$/.test(input.offGridApprovalId || "") && input.offGridApprovalId !== input.appointmentId &&
    typeof PropertiesService !== "undefined" &&
    PropertiesService.getScriptProperties().getProperty("LIV_OFF_GRID_"+input.offGridApprovalId) ===
      JSON.stringify([input.appointmentId,opportunityId,requestedProfessionalKey,requestedDate,requestedTime,Number(duracaoNovaConsultaLiv_(input)||90),
        normalizarTextoConsultasSync_(input.name),normalizarTelefoneConsultasSync_(input.phone)] ) &&
    Boolean(normalizarTextoConsultasSync_(input.name) && normalizarTelefoneConsultasSync_(input.phone));
  const minutes = value => {
    const match = String(value).match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
    return match ? Number(match[1])*60+Number(match[2]) : null;
  };
  const start = minutes(requestedTime);
  const duration = Number(duracaoNovaConsultaLiv_(input) || 90);
  if (start === null || !(duration>0) || start+duration>1440) return {ok:false,error:"invalid_interval"};

  for (let index = 1; index < values.length; index += 1) {
    const row = values[index];
    const rowDate = extrairDataConsultasSync_(
      row[columns.date],
    );
    const rowTime = extrairHorarioConsultasSync_(
      row[columns.time],
    );
    const rowProfessional = normalizarTextoConsultasSync_(
      row[columns.professional],
    );

    if (rowDate === requestedDate && (!rowProfessional || rowProfessional.includes(requestedProfessionalKey)) &&
        normalizarTextoConsultasSync_(row[columns.status]) !== "disponivel") {
      const blocked = minutes(rowTime);
      if (blocked === null || (start < blocked+90 && blocked < start+duration))
        return {ok:false,error:"slot_not_available"};
    }
    if (
      rowDate !== requestedDate ||
      rowTime !== requestedTime ||
      (
        requestedProfessional &&
        (!requestedProfessionalKey ||
          !rowProfessional.includes(requestedProfessionalKey))
      )
    ) {
      continue;
    }

    const available =
      normalizarTextoConsultasSync_(
        row[columns.status],
      ) === "disponivel";
    if (!available) {
      return { ok: false, error: "slot_not_available" };
    }

    if (!profissionalUnicoNaGrade_(row[columns.professional],requestedProfessionalKey))
      return {ok:false,error:"ambiguous_schedule_owner"};
    if (selectedRow) return {ok:false,error:"duplicate_schedule_slot"};
    selectedRow = {
      rowNumber:
        CONFIG.appointmentSlotsHeaderRow + index,
      status: row[columns.status],
      observation:
        columns.observation >= 0
          ? row[columns.observation]
          : "",
    };
    // Keep checking duplicate rows for a conflicting block.
  }

  if (!selectedRow && !exception) {
    return { ok: false, error: "slot_not_available" };
  }


  const roomSelection = escolherSalaDisponivelConsulta_({
    professional: professionalName,
    room: input.room,
    consultationType:
      input.consultationType || "Consulta presencial",
    location: input.location || "Clínica LIV Faria Lima",
    scheduledDate: requestedDate,
    scheduledTime: requestedTime,
    durationMinutes: duracaoNovaConsultaLiv_(input),
    allowRoomConflict: input.humanConfirmed === true,
  });

  if (!roomSelection.ok) {
    return {
      ok: false,
      error: roomSelection.error,
    };
  }

  const pending = {ok:false,reserved:false,needsReview:true,error:"reservation_verification_pending"};
  const requestedId=input.appointmentId || input.eventId;
  if (!requestedId) return pending;
  // Under the doPost script lock, claim before touching either sheet or
  // Calendar. Never clear an uncertain claim on exception, deletion or retry.
  const props=PropertiesService.getScriptProperties();
  const receiptKey="LIV_RESERVATION_"+requestedId;
  const claim=JSON.stringify({pending:true,opportunityId,requestedDate,requestedTime,
    professional:requestedProfessionalKey,room:roomSelection.room,duration:roomSelection.durationMinutes,
    owner:opportunityResult.ownerSnapshot,slot:selectedRow?.rowNumber || 0});
  try {
    if (!sameSchema() || props.getProperty(receiptKey)) return pending;
    if (!agendaComEscritaExclusiva_() || pausaAgendaLiv_())
      return {ok:false,reserved:false,error:"reservation_write_disabled",needsReview:true,
        noWrite:true,appointmentId:requestedId};
    props.setProperty(receiptKey,claim);
    if (props.getProperty(receiptKey)!==claim) return pending;
  } catch (_) {return pending;}
  const statusRange = selectedRow
    ? scheduleSheet.getRange(
        selectedRow.rowNumber,
        columns.status + 1,
      )
    : null;
  const observationRange =
    selectedRow && columns.observation >= 0
      ? scheduleSheet.getRange(
          selectedRow.rowNumber,
          columns.observation + 1,
        )
      : null;

  const slotReceipt = "Agendamento confirmado via WhatsApp em " +
    Utilities.formatDate(new Date(),CONSULTAS_SYNC_CONFIG.timezone,"dd/MM/yyyy HH:mm");
  if (statusRange) {
    const latest=scheduleSheet.getRange(CONFIG.appointmentSlotsHeaderRow,1,
      scheduleSheet.getLastRow()-CONFIG.appointmentSlotsHeaderRow+1,CONFIG.appointmentSlotsColumns).getDisplayValues();
    if(!sameSchema() || !agendaComEscritaExclusiva_() || JSON.stringify(latest)!==JSON.stringify(values)) return pending;
    statusRange.setValue("Bloqueado");
  }
  if (observationRange) {
    if (!agendaComEscritaExclusiva_() || pausaAgendaLiv_()) return pending;
    if (!sameSchema()) return pending;
    observationRange.setValue(slotReceipt);
  }
  SpreadsheetApp.flush();

  const stillAuthorized = () => {
    if (!sameSchema()) return false;
    if (PropertiesService.getScriptProperties().getProperty("LIV_PAUSE_APPOINTMENTS") === "true") return false;
    const identity = resolverOpportunityIdConsulta_(spreadsheet, {
      opportunityId, phone:input.phone, professional:professionalName,
    });
    if (!identity.ok || identity.opportunityId !== opportunityId ||
        identity.ownerSnapshot!==opportunityResult.ownerSnapshot) return false;
    if(!agendaComEscritaExclusiva_()) return false;
    if (!selectedRow) return exception;
    const latest=scheduleSheet.getRange(CONFIG.appointmentSlotsHeaderRow,1,
      scheduleSheet.getLastRow()-CONFIG.appointmentSlotsHeaderRow+1,CONFIG.appointmentSlotsColumns).getDisplayValues();
    const locked=latest[selectedRow.rowNumber-CONFIG.appointmentSlotsHeaderRow];
    if (!locked || locked[columns.status]!=="Bloqueado" ||
        (observationRange && locked[columns.observation]!==slotReceipt) ||
        extrairDataConsultasSync_(locked[columns.date])!==requestedDate ||
        extrairHorarioConsultasSync_(locked[columns.time])!==requestedTime ||
        !profissionalUnicoNaGrade_(locked[columns.professional],requestedProfessionalKey)) return false;
    return !latest.slice(1).some((other,i)=>{
      if (CONFIG.appointmentSlotsHeaderRow+i+1===selectedRow.rowNumber ||
          extrairDataConsultasSync_(other[columns.date])!==requestedDate) return false;
      if (normalizarTextoConsultasSync_(other[columns.status])==="disponivel" &&
          extrairHorarioConsultasSync_(other[columns.time])!==requestedTime) return false;
      const owner=normalizarTextoConsultasSync_(other[columns.professional]);
      const otherStart=minutes(extrairHorarioConsultasSync_(other[columns.time]));
      return (!owner || owner.includes(requestedProfessionalKey)) &&
        (otherStart===null || (otherStart<start+duration && start<otherStart+90));
    });
  };
  try {
    if (!stillAuthorized()) return pending;
    const consultationResult = upsertConsulta_(
      consultationSheet,
      {
        verifyWrite:true,
        appointmentId:
          input.appointmentId || input.eventId,
        opportunityId,
        phone: input.phone,
        name: input.name,
        professional: professionalName,
        room: roomSelection.room,
        consultationType:
          input.consultationType ||
          "Consulta presencial",
        topic: input.topic,
        location:
          input.location || "Clínica LIV Faria Lima",
        scheduledDate: requestedDate,
        scheduledTime: requestedTime,
        durationMinutes: roomSelection.durationMinutes,
        status: "Consulta agendada",
        source:
          input.source ||
          "WhatsApp — opção de horário escolhida pela paciente",
        preferredChannel: input.preferredChannel || "WhatsApp",
        consent: input.consent ?? "Sem consentimento",
        patientConfirmedAt: input.confirmedAt || "",
        lastHumanInteractionAt: input.confirmedAt || new Date(),
        nextAction: "Aguardar a consulta agendada.",
        notes: exception ? "Autorização fora da grade " + input.offGridApprovalId + " " + (input.notes || "") : input.notes,
        now: new Date(),
      },
    );

    if (!consultationResult.ok) {
      if (consultationResult.error==="reservation_target_changed") return pending;
      throw new Error(
        consultationResult.error || "consultation_upsert_failed",
      );
    }

    const refreshedHeaders = consultationSheet
      .getRange(1, 1, 1, consultationSheet.getLastColumn())
      .getDisplayValues()[0];
    const refreshedColumns =
      mapearCabecalhosConsultas_(refreshedHeaders);
    const consultationRow = consultationSheet
      .getRange(
        consultationResult.row,
        1,
        1,
        consultationSheet.getLastColumn(),
      )
      .getValues()[0];
    const matchesWrite = (row, synced) => {
      if (!sameSchema() || !consultationResult.appointmentId || !input.phone) return false;
      const col = key => refreshedColumns[CONSULTAS_SYNC_HEADERS[key]];
      const keys = ["id","name","opportunityId","phone","professional","room","consultationType",
        "durationMinutes","scheduledDate","scheduledTime","location","status","preferredChannel","consent"];
      if (!synced) keys.push("calendarId","calendarEventId");
      if (row[col("calendarSyncError")] ||
          (synced && !/^sincronizado(?: em \d{2}\/\d{2}\/\d{4} \d{2}:\d{2})?$/i.test(String(row[col("calendarSyncStatus")])))) return false;
      const all=consultationSheet.getRange(2,1,consultationSheet.getLastRow()-1,consultationSheet.getLastColumn()).getValues();
      if (all.some((other,i)=> i+2!==consultationResult.row && (
          other[col("id")]===consultationResult.appointmentId ||
          (row[col("calendarEventId")] && other[col("calendarEventId")]===row[col("calendarEventId")]) ||
          (normalizarTelefoneConsultasSync_(other[col("phone")])===normalizarTelefoneConsultasSync_(input.phone) &&
            mesmaDataConsulta_(other[col("scheduledDate")],requestedDate) &&
            mesmoHorarioConsulta_(other[col("scheduledTime")],requestedTime))))) return false;
      return stillAuthorized() && consultationResult.expected && keys.every(key => {
        const stored = row[col(key)], expected = consultationResult.expected[col(key)];
        if (key === "scheduledDate") return mesmaDataConsulta_(stored,expected);
        if (key === "scheduledTime") return mesmoHorarioConsulta_(stored,expected);
        return String(stored) === String(expected);
      });
    };
    if (!matchesWrite(consultationRow,false)) return pending;
    const calendarResult = sincronizarConsultaComAgendaNaLinha_(
      consultationSheet,
      consultationResult.row,
      refreshedColumns,
      consultationRow,
      {
        beforeCreate:()=>stillAuthorized() &&
          matchesWrite(consultationSheet.getRange(consultationResult.row,1,1,consultationSheet.getLastColumn()).getValues()[0],false) &&
          props.getProperty(receiptKey)===claim && !pausaAgendaLiv_() && agendaComEscritaExclusiva_(),
        allowRoomConflict: input.humanConfirmed === true,
      },
    );

    if (!calendarResult.ok) return {
      ok:false, recorded:true, reserved:false, needsReview:true,
      error:calendarResult.error || "calendar_sync_pending", appointmentId:consultationResult.appointmentId,
    };
    const verified = () => {
      const row = consultationSheet.getRange(consultationResult.row,1,1,consultationSheet.getLastColumn()).getValues()[0];
      const value = key => row[refreshedColumns[CONSULTAS_SYNC_HEADERS[key]]];
      if (!matchesWrite(row,true) || !calendarResult.calendarEventId ||
          value("calendarEventId") !== calendarResult.calendarEventId ||
          value("calendarId") !== CONSULTAS_SYNC_CONFIG.roomCalendars[roomSelection.room] ||
          value("calendarId") !== calendarResult.calendarId) return false;
      const live = localizarEventoConsulta_(CalendarApp.getCalendarById(value("calendarId")),value("calendarEventId"));
      const interval = intervaloConsultaAgenda_(requestedDate,requestedTime,roomSelection.durationMinutes);
      return salaEstaLivreConsulta_(roomSelection.room,interval.start,interval.end,value("calendarEventId")).free &&
        eventoConfereComConsulta_(live,value("calendarEventId"),interval,
        value("consultationType"),professionalName,roomSelection.room);
    };
    SpreadsheetApp.flush();
    if (!verified() || !agendaComEscritaExclusiva_()) return pending;
    const leadStatus=atualizarStatusLeadDaConsulta_(
      spreadsheet,
      input.phone,
      professionalName,
      "Consulta agendada",
      opportunityId,
      {
        scheduledDate: requestedDate,
        scheduledTime: requestedTime,
      },
    );
    if (leadStatus?.ok!==true || leadStatus.reason==="not_found" || !agendaComEscritaExclusiva_()) return pending;
    const visible=atualizarAgendaVisivelNoLead_(spreadsheet, input.phone, professionalName, {
      scheduledDate: requestedDate,
      scheduledTime: requestedTime,
      room: calendarResult.room || roomSelection.room,
    }, opportunityId);
    if (visible!==true) return pending;
    SpreadsheetApp.flush();

    if (!verified()) return pending;
    const grade=provaGradeReserva_(spreadsheet,selectedRow?.rowNumber || 0,requestedProfessionalKey,requestedDate,requestedTime,roomSelection.durationMinutes);
    if (!grade || requestedId!==consultationResult.appointmentId || !stillAuthorized()) return pending;
    const receipt=JSON.stringify([opportunityId,calendarResult.calendarId,calendarResult.calendarEventId,
      requestedDate,requestedTime,roomSelection.room,Number(roomSelection.durationMinutes),
      ...["location","preferredChannel","consent"].map(k=>consultationResult.expected[refreshedColumns[CONSULTAS_SYNC_HEADERS[k]]]),
      opportunityResult.ownerSnapshot,grade]);
    if (props.getProperty(receiptKey)!==claim || pausaAgendaLiv_() || !agendaComEscritaExclusiva_()) return pending;
    props.setProperty(receiptKey,receipt);
    if (props.getProperty(receiptKey)!==receipt || !verified()) return pending;
    return {
      ok: true,
      reserved: calendarResult.ok === true,
      recorded: true,
      offGrid: !selectedRow,
      scheduleRow: selectedRow ? selectedRow.rowNumber : null,
      appointmentRow: consultationResult.row,
      appointmentId: consultationResult.appointmentId,
      scheduledDate: requestedDate,
      scheduledTime: requestedTime,
      room: calendarResult.room || roomSelection.room,
      calendarSynced: calendarResult.ok === true,
      roomConflict:
        calendarResult.roomConflict === true ||
        roomSelection.roomConflict === true,
      conflictCount: Math.max(
        Number(calendarResult.conflictCount || 0),
        Number(roomSelection.conflictCount || 0),
      ),
      calendarError:
        calendarResult.ok === true ? "" : calendarResult.error,
    };
  } catch (error) {
    // The calendar or consultation may already exist. Never free an uncertain slot.
    if (observationRange && agendaComEscritaExclusiva_()) observationRange.setValue("Conferir consulta e evento antes de liberar este horário.");
    SpreadsheetApp.flush();
    throw error;
  }
}

function registrarInteracaoHumanaDaConsulta_(input) {
  const spreadsheet = SpreadsheetApp.openById(
    CONSULTAS_SYNC_CONFIG.spreadsheetId,
  );
  const sheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );

  if (!sheet) {
    throw new Error("A aba Consultas não foi encontrada.");
  }

  garantirEstruturaSincronizacaoConsultas_(sheet);
  const headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];
  const columns = mapearCabecalhosConsultas_(headers);
  if (!estruturaConsultaSemDuplicidade_(headers)) return {ok:false,updated:false,error:"ambiguous_headers"};
  const now = dataConsultasSync_(input.at) || new Date();
  const rowNumber = localizarConsultaParaAtualizacao_(
    sheet,
    columns,
    input,
    now,
  );

  if (!rowNumber) {
    return { ok: true, updated: false, reason: "appointment_not_found" };
  }

  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.lastHumanInteractionAt,
    now,
  );

  return { ok: true, updated: true, row: rowNumber };
}

// Validate the CRM owner and its visible projection before changing the appointment.
// Do not create or repair visible columns as a side effect of an inbound reply.
function vinculoRespostaConsulta_(book, input) {
  try {
    if (!input.opportunityId || !input.phone || !input.professional) return "";
    const identity = resolverOpportunityIdConsulta_(book, {...input, verifyResponseHeaders:true});
    if (!identity.ok || identity.opportunityId !== input.opportunityId) return "";
    const [sheetName, leadRow] = JSON.parse(identity.ownerSnapshot);
    if (!sheetName || sheetName !== nomeAbaLeadOportunidade_(normalizarProfissionalOportunidade_(input.professional))) return "";
    const visible = book.getSheetByName(sheetName);
    if (!visible || visible.getLastRow()<2) return "";
    const headers = visible.getRange(1,1,1,visible.getLastColumn()).getDisplayValues()[0].map(x=>String(x).trim());
    // A projeção de Daniel usa "Situação" e "Data da situação" com
    // codificação antiga nas colunas E e F. A escrita também usa E e F.
    if (sheetName==="Leads Dr. Daniel" &&
        corrigirMojibakeCabecalhoConsultas_(headers[4])==="Situação" &&
        corrigirMojibakeCabecalhoConsultas_(headers[5])==="Data da situação") {
      headers[4]="Situação do lead";
      headers[5]="Data da situação";
    }
    const keys = ["Opportunity ID","Telefone (E.164)","Situação do lead","Data da situação"];
    const nonempty = headers.filter(Boolean).map(h=>h.normalize("NFC").toLowerCase());
    if (new Set(nonempty).size !== nonempty.length || keys.some(k=>!headers.includes(k))) return "";
    const ids = visible.getRange(2,headers.indexOf(keys[0])+1,visible.getLastRow()-1,1).getDisplayValues();
    const matches = ids.map((r,i)=>String(r[0]).trim()===input.opportunityId ? i+2 : 0).filter(Boolean);
    if (matches.length!==1 || matches[0]!==Number(leadRow)) return "";
    const field = name => String(visible.getRange(matches[0], headers.indexOf(name)+1).getDisplayValue() || "").trim();
    // Older projections only expose the lead keys and stage. If routing
    // metadata exists, both fields must agree with the active CRM record.
    const provider = "Profissional responsável", status = "Status operacional";
    if (headers.includes(provider) || headers.includes(status)) {
      if (!headers.includes(provider) || !headers.includes(status) ||
          normalizarProfissionalOportunidade_(field(provider)) !== normalizarProfissionalOportunidade_(input.professional) ||
          !/^(active|ativa|aberta|open)$/i.test(field(status))) return "";
    }
    const phone = field(keys[1]);
    if (!normalizarTelefoneConsultasSync_(phone) ||
        normalizarTelefoneConsultasSync_(phone)!==normalizarTelefoneConsultasSync_(input.phone)) return "";
    return identity.ownerSnapshot;
  } catch (_) { return ""; }
}

function registrarRespostaPacienteDaConsulta_(input) {
  return aplicarRespostaVerificadaConsulta_(input, true);
}

function registrarRespostaPacienteDaConsultaV2_(input) {
  return aplicarRespostaVerificadaConsulta_(input, false);
}

// A origem do protocolo é o roteador autenticado, nunca uma opção do JSON.
function aplicarRespostaVerificadaConsulta_(input, legacy) {
  const spreadsheet = SpreadsheetApp.openById(
    CONSULTAS_SYNC_CONFIG.spreadsheetId,
  );
  const sheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );

  if (!sheet) {
    throw new Error("A aba Consultas não foi encontrada.");
  }

  const pending = {ok:false,updated:false,needsReview:true,error:"appointment_review_required"};
  if (pausaAgendaLiv_()) return pending;
  const headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];
  const columns = mapearCabecalhosConsultas_(headers);
  if (!estruturaConsultaSemDuplicidade_(headers)) return {ok:false,updated:false,error:"ambiguous_headers"};
  const required = ["id","calendarEventId","phone","name","professional","opportunityId",
    "scheduledDate","scheduledTime","status","patientConfirmedAt","nextAction","suppressionReason"];
  if (required.some(key=>!Number.isInteger(columns[CONSULTAS_SYNC_HEADERS[key]]))) return pending;
  const now = dataConsultasSync_(input.at) || new Date();
  let snapshot;
  const rowNumber = localizarConsultaParaAtualizacao_(
    sheet,
    columns,
    input,
    now,
    true,
    row => { snapshot = row.slice(); },
    legacy,
  );

  if (!rowNumber) {
    return { ok: true, updated: false, reason: "appointment_not_found" };
  }

  const state = normalizarTextoConsultasSync_(input.state);

  const col = key => columns[CONSULTAS_SYNC_HEADERS[key]];
  // v1 pode omitir o profissional ou a oportunidade. Só completar a partir
  // de uma única ficha ativa encontrada e validar a projeção nos dois lados.
  if (!snapshot) return pending;
  const identity = {
    opportunityId:String(input.opportunityId || (legacy && snapshot[col("opportunityId")]) || "").trim(),
    phone:input.phone,
    professional:input.professional || (legacy && snapshot[col("professional")]),
  };
  if (!profissionalPermitidoAutomacaoConsulta_(identity.professional)) return pending;
  const scheduled = dataHoraAgendadaConsulta_(snapshot,columns);
  if (!scheduled || scheduled <= now) return pending;
  if (!identity.opportunityId || identity.opportunityId!==String(snapshot[col("opportunityId")])) return pending;
  const owner = vinculoRespostaConsulta_(spreadsheet,identity);
  if (!owner) return pending;
  const valid = () => {
    if (pausaAgendaLiv_() || owner!==vinculoRespostaConsulta_(spreadsheet,identity) ||
        JSON.stringify(sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0])!==JSON.stringify(headers)) return false;
    const row = sheet.getRange(rowNumber,1,1,headers.length).getValues()[0];
    return required.every(key=>JSON.stringify(row[col(key)])===JSON.stringify(snapshot[col(key)])) &&
      !pausaAgendaLiv_();
  };
  const put = (key,value) => {
    if (!valid()) return false;
    definirValorConsulta_(sheet,rowNumber,columns,CONSULTAS_SYNC_HEADERS[key],value);
    snapshot[col(key)] = valorCanonicoCampoConsulta_(CONSULTAS_SYNC_HEADERS[key],value);
    return true;
  };
  if (!valid()) return pending;
  const priorAction = normalizarTextoConsultasSync_(snapshot[col("nextAction")]);
  if (state === "confirmed") {
    if (snapshot[col("suppressionReason")] || /equipe|cancel|remarc|reagend|revis|responsavel/.test(priorAction)) return pending;
    if (!put("status","Consulta confirmada") || !put("patientConfirmedAt",now)) return pending;
    if (/^aguardar a consulta agendada/.test(priorAction) && !put("nextAction","")) return pending;
  } else if (state === "reschedule_requested") {
    if (/cancel|responsavel|revis/.test(priorAction)) return pending;
    if (!put("nextAction",input.changeIntent === "cancel"
      ? "Equipe: conferir o pedido de cancelamento. Consulta ainda ativa."
      : "Equipe: confirmar nova data e horário antes de nova mensagem.")) return pending;
    if (!snapshot[col("suppressionReason")] && !put("suppressionReason",input.changeIntent === "cancel"
      ? "Lembretes suspensos: paciente pediu cancelamento."
      : "Lembretes suspensos: paciente pediu reagendamento.")) return pending;
  } else return {ok:true,updated:false,reason:"unsupported_state"};
  if (!valid()) return pending;

  const refreshedRow = sheet
    .getRange(rowNumber, 1, 1, sheet.getLastColumn())
    .getValues()[0];
  const opportunityId = input.opportunityId || valorDaLinhaConsultas_(
    refreshedRow,
    columns,
    CONSULTAS_SYNC_HEADERS.opportunityId,
  );

  if (!valid()) return pending;
  if (state === "confirmed" && atualizarStatusLeadDaConsulta_(
    spreadsheet,
    input.phone,
    identity.professional,
    "Consulta confirmada",
    opportunityId,
  )?.ok !== true) return {...pending,error:"appointment_crm_pending"};

  return { ok: true, updated: true, row: rowNumber, state };
}

function statusConsultaDoMarcoClassificado_(outcome) {
  return {
    confirmed: "Confirmada",
    missed: "Não compareceu",
    attended: "Realizada",
  }[String(outcome || "")] || "";
}

function registrarMarcoAdministrativoClassificado_(spreadsheet, input) {
  if (pausaAgendaLiv_()) return {ok:false,updated:false,reason:"appointment_paused"};
  const outcome = String(input && input.outcome || "");
  const targetStatus = statusConsultaDoMarcoClassificado_(outcome);
  if (!targetStatus) {
    return { ok: true, updated: false, reason: "unsupported_outcome" };
  }

  const sheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );
  if (!sheet) {
    return { ok: true, updated: false, reason: "consultations_sheet_missing" };
  }

  garantirEstruturaSincronizacaoConsultas_(sheet);
  const headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];
  const columns = mapearCabecalhosConsultas_(headers);
  const now = dataConsultasSync_(input.at) || new Date();
  let rowNumber = localizarConsultaParaAtualizacao_(
    sheet,
    columns,
    input,
    now,
    true,
    null,
    true,
  );
  if (!rowNumber && outcome === "attended") {
    rowNumber = localizarConsultaParaAtualizacao_(
      sheet,
      columns,
      input,
      now,
      false,
    );
  }
  if (!rowNumber) {
    return { ok: true, updated: false, reason: "appointment_not_found" };
  }

  const row = sheet
    .getRange(rowNumber, 1, 1, sheet.getLastColumn())
    .getValues()[0];
  const currentStatus = String(
    valorDaLinhaConsultas_(row, columns, CONSULTAS_SYNC_HEADERS.status) || "",
  );
  const completedDate = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.completedDate,
  );
  const hasRecordedCompletion = completedDate !== "" && completedDate != null;
  if (
    outcome === "attended" &&
    hasRecordedCompletion &&
    statusConsultaRealizada_(normalizarTextoConsultasSync_(currentStatus))
  ) {
    return { ok: true, updated: false, reason: "appointment_already_attended" };
  }

  if (outcome === "missed") {
    const scheduledAt = dataHoraAgendadaConsulta_(row, columns);
    if (scheduledAt && scheduledAt.getTime() > now.getTime() + 5 * 60 * 1000) {
      return { ok: true, updated: false, reason: "appointment_not_due" };
    }
  }

  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.status,
    targetStatus,
  );

  if (outcome === "confirmed") {
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.patientConfirmedAt,
      now,
    );
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.nextAction,
      String(input.confidence) === "low"
        ? "Equipe: revisar confirmação identificada com baixa confiança."
        : "",
    );
  } else if (outcome === "missed") {
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.noShowAt,
      now,
    );
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.nextAction,
      String(input.confidence) === "low"
        ? "Equipe: revisar falta identificada com baixa confiança antes de contatar."
        : "Retomar com acolhimento para oferecer reagendamento, sem cobrança.",
    );
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.suppressionReason,
      "Automação ao paciente não disparada pela classificação da conversa.",
    );
    atualizarResumoNaoComparecimentoNoLead_(
      spreadsheet,
      sheet,
      input.phone,
      input.professional,
      input.opportunityId || valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_HEADERS.opportunityId,
      ),
    );
  } else if (outcome === "attended") {
    if (!hasRecordedCompletion) {
      definirValorConsulta_(
        sheet,
        rowNumber,
        columns,
        CONSULTAS_SYNC_HEADERS.completedDate,
        now,
      );
    }
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.nextAction,
      String(input.confidence) === "low"
        ? "Equipe: revisar comparecimento identificado com baixa confiança."
        : "",
    );
  }

  return {
    ok: true,
    updated: true,
    row: rowNumber,
    outcome,
    previousStatus: currentStatus,
    status: targetStatus,
  };
}

function localizarConsultaParaAtualizacao_(
  sheet,
  columns,
  input,
  now,
  apenasAtiva,
  capture,
  legacyReply = false,
) {
  if (sheet.getLastRow() < 2) return null;

  const appointmentId = textoConsultasSync_(
    input.appointmentId,
    180,
  );
  const phone = normalizarTelefoneConsultasSync_(input.phone);
  const requestedProfessional = chaveProfissionalConsulta_(
    input.professional,
  );
  const values = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn())
    .getValues();
  // O webhook atual pode trazer só o telefone em uma interação humana.
  // Selecionar apenas se houver uma única consulta elegível e nunca por pontuação.
  if (!phone) return null;
  if (apenasAtiva && !legacyReply && (!requestedProfessional || !input.scheduledDate || !input.scheduledTime ||
      !textoConsultasSync_(input.opportunityId,180))) return null;
  if (appointmentId && values.filter(r => textoConsultasSync_(r[columns[CONSULTAS_SYNC_HEADERS.id]],180) === appointmentId).length !== 1) return null;
  let best = null;

  for (let index = 0; index < values.length; index += 1) {
    const row = values[index];
    const rowNumber = index + 2;
    const rowId = textoConsultasSync_(
      row[columns[CONSULTAS_SYNC_HEADERS.id]],
      180,
    );

    if (appointmentId && rowId !== appointmentId) continue;
    if (
      !phone ||
      normalizarTelefoneConsultasSync_(
        row[columns[CONSULTAS_SYNC_HEADERS.phone]],
      ) !== phone
    ) {
      continue;
    }
    if (
      requestedProfessional &&
      chaveProfissionalConsulta_(
        row[columns[CONSULTAS_SYNC_HEADERS.professional]],
      ) !== requestedProfessional
    ) {
      continue;
    }

    const status = normalizarTextoConsultasSync_(
      row[columns[CONSULTAS_SYNC_HEADERS.status]],
    );
    if (!apenasAtiva && !appointmentId && (statusCancelaAgendaConsulta_(status) ||
        statusNaoCompareceuConsulta_(status) || !statusAgendaConsulta_(status))) continue;
    if (apenasAtiva && (statusConsultaEncerrada_(status) || !statusAgendaConsulta_(status))) continue;
    if (!rowId || (input.scheduledDate && !mesmaDataConsulta_(row[columns[CONSULTAS_SYNC_HEADERS.scheduledDate]],input.scheduledDate)) ||
        (input.scheduledTime && !mesmoHorarioConsulta_(row[columns[CONSULTAS_SYNC_HEADERS.scheduledTime]],input.scheduledTime)) ||
        (input.opportunityId && input.opportunityId !== row[columns[CONSULTAS_SYNC_HEADERS.opportunityId]])) continue;
    const event = textoConsultasSync_(row[columns[CONSULTAS_SYNC_HEADERS.calendarEventId]],180);
    if (apenasAtiva && (/^(?:pendente|a definir|sem evento|nao informado|x+)$/i.test(normalizarTextoConsultasSync_(event)) || !/[a-z0-9]{2}/i.test(normalizarIdEventoConsulta_(event)) ||
        !/[a-z]{2}/.test(normalizarTextoConsultasSync_(row[columns[CONSULTAS_SYNC_HEADERS.name]])) ||
        /^(?:a confirmar|nao informado|indefinido|paciente|sem nome|a definir|sem identificacao|nome sobrenome|x+)$/.test(normalizarTextoConsultasSync_(row[columns[CONSULTAS_SYNC_HEADERS.name]])))) return null;
    if (best || values.some((r,i)=>i !== index && (
        textoConsultasSync_(r[columns[CONSULTAS_SYNC_HEADERS.id]],180) === rowId ||
        (event && normalizarIdEventoConsulta_(r[columns[CONSULTAS_SYNC_HEADERS.calendarEventId]]) === normalizarIdEventoConsulta_(event))))) return null;
    if (capture) capture(row);
    best = {rowNumber};
  }
  return best ? best.rowNumber : null;
}

function upsertConsulta_(sheet, input) {
  const headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];
  const columns = mapearCabecalhosConsultas_(headers);
  const phone = normalizarTelefoneConsultasSync_(input.phone);

  if (!phone) {
    return { ok: false, error: "invalid_phone" };
  }

  const now =
    input.now instanceof Date ? input.now : new Date();
  const existingRow = localizarConsultaExistente_(
    sheet,
    columns,
    {
      id: input.appointmentId,
      opportunityId: input.opportunityId,
      phone,
      professional: input.professional,
      scheduledDate: input.scheduledDate,
      scheduledTime: input.scheduledTime,
      incomingStatus: input.status,
    },
  );
  // The reservation path already resolved idempotent requests before locking the slot.
  if (input.verifyWrite && existingRow) return {ok:false,error:"reservation_target_changed"};
  const rowNumber =
    existingRow || primeiraLinhaLivreConsultas_(sheet, columns);
  const rowRange = sheet.getRange(
    rowNumber,
    1,
    1,
    sheet.getLastColumn(),
  );
  const current = rowRange.getValues()[0];
  if (existingRow) {
    const stored = key => current[columns[CONSULTAS_SYNC_HEADERS[key]]];
    if ((stored("phone") && normalizarTelefoneConsultasSync_(stored("phone")) !== phone) ||
        (stored("opportunityId") && input.opportunityId && stored("opportunityId") !== input.opportunityId) ||
        (stored("professional") && input.professional && chaveProfissionalConsulta_(stored("professional")) !== chaveProfissionalConsulta_(input.professional)))
      return {ok:false,error:"existing_consultation_identity_conflict"};
  }
  const formulas = typeof rowRange.getFormulas === "function"
    ? rowRange.getFormulas()[0]
    : [];
  const next = current.map(function (value, index) {
    return formulas[index] || value;
  });
  const appointmentId =
    textoConsultasSync_(
      current[columns[CONSULTAS_SYNC_HEADERS.id]],
      180,
    ) ||
    textoConsultasSync_(input.appointmentId, 180) ||
    construirIdConsulta_(phone, input, rowNumber, now);

  const defineNext = function (header, value, allowEmpty) {
    const column = columns[header];
    if (column === undefined) return;
    if (!allowEmpty && (value === undefined || value === "")) return;
    const revoked = (header === CONSULTAS_SYNC_HEADERS.consent && normalizarTextoConsultasSync_(value)==="nao") ||
      (header === CONSULTAS_SYNC_HEADERS.preferredChannel && value && normalizarTextoConsultasSync_(value)!=="whatsapp");
    if (!revoked && existingRow && current[column] !== "" && current[column] != null &&
        [CONSULTAS_SYNC_HEADERS.preferredChannel, CONSULTAS_SYNC_HEADERS.consent,
         CONSULTAS_SYNC_HEADERS.consultationType, CONSULTAS_SYNC_HEADERS.durationMinutes].includes(header)) return;
    next[column] = valorCanonicoCampoConsulta_(header, value);
  };

  defineNext(CONSULTAS_SYNC_HEADERS.id, appointmentId);
  if (input.opportunityId) {
    defineNext(
      CONSULTAS_SYNC_HEADERS.opportunityId,
      textoConsultasSync_(input.opportunityId, 180),
    );
  }
  defineNext(CONSULTAS_SYNC_HEADERS.phone, phone);

  [
    [CONSULTAS_SYNC_HEADERS.name, input.name],
    [
      CONSULTAS_SYNC_HEADERS.professional,
      input.professional || "",
    ],
    [CONSULTAS_SYNC_HEADERS.room, input.room],
    [
      CONSULTAS_SYNC_HEADERS.consultationType,
      input.consultationType,
    ],
    [CONSULTAS_SYNC_HEADERS.topic, input.topic],
    [CONSULTAS_SYNC_HEADERS.location, input.location],
    [
      CONSULTAS_SYNC_HEADERS.scheduledDate,
      input.scheduledDate,
    ],
    [
      CONSULTAS_SYNC_HEADERS.scheduledTime,
      input.scheduledTime,
    ],
    [
      CONSULTAS_SYNC_HEADERS.durationMinutes,
      input.durationMinutes,
    ],
    [CONSULTAS_SYNC_HEADERS.status, input.status],
    [CONSULTAS_SYNC_HEADERS.source, input.source],
    [CONSULTAS_SYNC_HEADERS.notes, input.notes],
  ].forEach(function (entry) {
    if (entry[1] !== undefined && entry[1] !== "") {
      defineNext(entry[0], entry[1]);
    }
  });

  const changedSchedule =
    input.scheduledDate &&
    input.scheduledTime &&
    (!mesmaDataConsulta_(
      current[columns[CONSULTAS_SYNC_HEADERS.scheduledDate]],
      input.scheduledDate,
    ) ||
      !mesmoHorarioConsulta_(
        current[columns[CONSULTAS_SYNC_HEADERS.scheduledTime]],
        input.scheduledTime,
      ));

  if (changedSchedule) {
    [
      CONSULTAS_SYNC_HEADERS.patientConfirmedAt,
      CONSULTAS_SYNC_HEADERS.nextAction,
      ...(["Lembretes suspensos: paciente pediu reagendamento.", "Lembretes suspensos: paciente pediu cancelamento."]
        .includes(current[columns[CONSULTAS_SYNC_HEADERS.suppressionReason]]) ? [CONSULTAS_SYNC_HEADERS.suppressionReason] : []),
    ].forEach(function (header) {
      defineNext(header, "", true);
    });
  }

  [
    [CONSULTAS_SYNC_HEADERS.preferredChannel, input.preferredChannel],
    [CONSULTAS_SYNC_HEADERS.consent, input.consent],
    [
      CONSULTAS_SYNC_HEADERS.patientConfirmedAt,
      input.patientConfirmedAt,
    ],
    [
      CONSULTAS_SYNC_HEADERS.lastHumanInteractionAt,
      input.lastHumanInteractionAt,
    ],
    [CONSULTAS_SYNC_HEADERS.nextAction, input.nextAction],
  ].forEach(function (entry) {
    if (entry[1] !== undefined && entry[1] !== "") {
      defineNext(entry[0], entry[1]);
    }
  });

  if (input.completedAt) {
    defineNext(
      CONSULTAS_SYNC_HEADERS.completedDate,
      input.completedAt,
    );
  }

  const freshFormulas = typeof rowRange.getFormulas === "function" ? rowRange.getFormulas()[0] : [];
  if ((!existingRow && !linhaDisponivelConsulta_(current, formulas, columns)) ||
      JSON.stringify(freshFormulas) !== JSON.stringify(formulas) ||
      JSON.stringify(rowRange.getValues()[0]) !== JSON.stringify(current))
    return {ok:false,error:"consultation_changed_before_write"};
  if (input.verifyWrite && !agendaComEscritaExclusiva_()) return {ok:false,error:"exclusive_write_required"};
  rowRange.setValues([next]);

  let refreshedCompletionRow = null;
  if (
    input.queuePostConsult ||
    statusConsultaRealizada_(
      normalizarTextoConsultasSync_(input.status),
    )
  ) {
    refreshedCompletionRow = sheet
      .getRange(rowNumber, 1, 1, sheet.getLastColumn())
      .getValues()[0];
  }

  if (input.queuePostConsult) {
    prepararPosConsultaNaLinha_(
      sheet,
      rowNumber,
      columns,
      refreshedCompletionRow,
      now,
    );
  }
  if (refreshedCompletionRow) {
    prepararRevisaoComercialNaLinha_(
      sheet,
      rowNumber,
      columns,
      refreshedCompletionRow,
      now,
    );
  }

  SpreadsheetApp.flush();

  return {
    ok: true,
    ...(input.verifyWrite ? {expected: next.slice()} : {}),
    created: !existingRow,
    updated: Boolean(existingRow),
    row: rowNumber,
    appointmentId,
  };
}

function statusCancelaAgendaConsulta_(value) {
  return ["cancelada", "consulta cancelada"].includes(
    normalizarTextoConsultasSync_(value),
  );
}

function statusNaoCompareceuConsulta_(value) {
  return ["nao compareceu", "consulta nao compareceu"].includes(
    normalizarTextoConsultasSync_(value),
  );
}

function statusConsultaEncerrada_(value) {
  const normalized = normalizarTextoConsultasSync_(value);
  return (
    statusConsultaRealizada_(normalized) ||
    statusCancelaAgendaConsulta_(normalized) ||
    statusNaoCompareceuConsulta_(normalized)
  );
}

function rotuloAgendaTipoConsulta_(value) {
  const normalized = normalizarTextoConsultasSync_(value);
  if (/\bprocedimento\b/.test(normalized)) return "Procedimento";
  if (/\bretorno\b/.test(normalized)) return "Retorno";
  return "Consulta";
}

function excluirEventoAgendaConsulta_(calendarId, eventId) {
  if (!calendarId || !eventId) return false;

  const calendar = CalendarApp.getCalendarById(calendarId);
  if (!calendar) return false;

  const event = localizarEventoConsulta_(calendar, eventId);
  if (!event) return false;

  event.deleteEvent();
  return true;
}

function sincronizarConsultaComAgendaNaLinha_(
  sheet,
  rowNumber,
  columns,
  row,
  options,
) {
  if (pausaAgendaLiv_()) return {ok:false,error:"appointment_paused"};
  const opportunityId = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.opportunityId,
  );
  const professional = textoConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.professional,
    ),
    80,
  );
  const scheduledDate = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.scheduledDate,
  );
  const scheduledTime = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.scheduledTime,
  );
  const consultationType = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.consultationType,
  );
  const location = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.location,
  );
  const durationMinutes = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.durationMinutes,
  );
  const currentRoom = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.room,
  );
  const currentCalendarId = textoConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.calendarId,
    ),
    240,
  );
  const currentEventId = textoConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.calendarEventId,
    ),
    240,
  );
  const status = normalizarTextoConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.status,
    ),
  );
  const normalizedRoom = normalizarSalaConsulta_(currentRoom);

  if (!opportunityIdValidoConsulta_(opportunityId)) {
    return {
      ok: true,
      skipped: true,
      reason: "missing_or_invalid_opportunity_id",
      room: normalizedRoom,
    };
  }

  try {
    if (
      statusCancelaAgendaConsulta_(status) ||
      statusNaoCompareceuConsulta_(status)
    ) {
      if (!chaveProfissionalConsulta_(professional)) {
        return {
          ok: true,
          skipped: true,
          reason: "invalid_professional",
          room: normalizedRoom,
        };
      }
      if (!intervaloConsultaAgenda_(scheduledDate, scheduledTime, durationMinutes)) {
        return {
          ok: true,
          skipped: true,
          reason: "incomplete_or_invalid_schedule",
          room: normalizedRoom,
        };
      }
      const allowedRooms = salasPermitidasProfissional_(professional);
      const expectedCalendarId = normalizedRoom
        ? CONSULTAS_SYNC_CONFIG.roomCalendars[normalizedRoom]
        : "";
      if (
        !normalizedRoom ||
        !allowedRooms.includes(normalizedRoom) ||
        !expectedCalendarId ||
        currentCalendarId !== expectedCalendarId
      ) {
        return {
          ok: true,
          skipped: true,
          reason: "invalid_room_or_calendar_link",
          room: normalizedRoom,
        };
      }
      if (!currentEventId) {
        return {
          ok: true,
          skipped: true,
          reason: "calendar_event_link_missing",
          room: normalizedRoom,
        };
      }
      if (options?.beforeCreate) return {ok:false,error:"reservation_target_changed"};
      if (!excluirEventoAgendaConsulta_(currentCalendarId, currentEventId)) {
        throw new Error("calendar_event_not_found");
      }
      definirValorConsulta_(
        sheet,
        rowNumber,
        columns,
        CONSULTAS_SYNC_HEADERS.calendarId,
        "",
      );
      definirValorConsulta_(
        sheet,
        rowNumber,
        columns,
        CONSULTAS_SYNC_HEADERS.calendarEventId,
        "",
      );
      definirValorConsulta_(
        sheet,
        rowNumber,
        columns,
        CONSULTAS_SYNC_HEADERS.calendarSyncStatus,
        "Removido do Google Agenda",
      );
      definirValorConsulta_(
        sheet,
        rowNumber,
        columns,
        CONSULTAS_SYNC_HEADERS.calendarSyncError,
        "",
      );
      return {
        ok: true,
        removed: true,
        reason: statusCancelaAgendaConsulta_(status)
          ? "consultation_cancelled"
          : "consultation_no_show",
        room: normalizedRoom,
      };
    }

    if (!statusAgendaConsulta_(status)) {
      return {
        ok: true,
        skipped: true,
        reason: "status_not_calendar_eligible",
        room: normalizedRoom,
      };
    }

    if (!chaveProfissionalConsulta_(professional)) {
      return {
        ok: true,
        skipped: true,
        reason: "invalid_professional",
        room: normalizedRoom,
      };
    }

    if (!intervaloConsultaAgenda_(scheduledDate, scheduledTime, durationMinutes)) {
      return {
        ok: true,
        skipped: true,
        reason: "incomplete_or_invalid_schedule",
        room: normalizedRoom,
      };
    }

    const selection = escolherSalaDisponivelConsulta_({
      professional,
      room: currentRoom,
      currentRoom,
      consultationType,
      location,
      scheduledDate,
      scheduledTime,
      durationMinutes,
      calendarEventId: currentEventId,
      allowRoomConflict:
        options && options.allowRoomConflict === true,
    });

    if (!selection.ok) {
      definirValorConsulta_(
        sheet,
        rowNumber,
        columns,
        CONSULTAS_SYNC_HEADERS.calendarSyncStatus,
        "Erro de sincronização",
      );
      definirValorConsulta_(
        sheet,
        rowNumber,
        columns,
        CONSULTAS_SYNC_HEADERS.calendarSyncError,
        selection.error,
      );
      return {
        ok: false,
        error: selection.error,
        room: normalizarSalaConsulta_(currentRoom),
      };
    }

    if (selection.remote) {
      const hasCalendarLink = Boolean(
        currentCalendarId || currentEventId,
      );
      if (hasCalendarLink) {
        const expectedCurrentCalendarId = normalizedRoom
          ? CONSULTAS_SYNC_CONFIG.roomCalendars[normalizedRoom]
          : "";
        if (
          !currentCalendarId ||
          !currentEventId ||
          !expectedCurrentCalendarId ||
          currentCalendarId !== expectedCurrentCalendarId
        ) {
          throw new Error("invalid_room_or_calendar_link");
        }
        if (
          !excluirEventoAgendaConsulta_(
            currentCalendarId,
            currentEventId,
          )
        ) {
          throw new Error("calendar_event_not_found");
        }
      }
      definirValorConsulta_(
        sheet,
        rowNumber,
        columns,
        CONSULTAS_SYNC_HEADERS.room,
        "",
      );
      definirValorConsulta_(
        sheet,
        rowNumber,
        columns,
        CONSULTAS_SYNC_HEADERS.calendarId,
        "",
      );
      definirValorConsulta_(
        sheet,
        rowNumber,
        columns,
        CONSULTAS_SYNC_HEADERS.calendarEventId,
        "",
      );
      definirValorConsulta_(
        sheet,
        rowNumber,
        columns,
        CONSULTAS_SYNC_HEADERS.calendarSyncStatus,
        "Não se aplica — atendimento remoto",
      );
      definirValorConsulta_(
        sheet,
        rowNumber,
        columns,
        CONSULTAS_SYNC_HEADERS.calendarSyncError,
        "",
      );
      return { ok: true, skipped: true, remote: true, room: "" };
    }

    const title =
      rotuloAgendaTipoConsulta_(consultationType) +
      " — " +
      professional;
    const description =
      "Reserva operacional vinculada à aba Consultas. " +
      "Dados da paciente permanecem somente na planilha.";
    const eventLocation =
      "Clínica LIV Faria Lima — " + selection.room;
    let event = null;

    if (
      currentEventId &&
      currentCalendarId === selection.calendarId
    ) {
      event = localizarEventoConsulta_(selection.calendar, currentEventId);
      if (!event) throw new Error("calendar_event_not_found");
    }

    if (!event) {
      if (Boolean(currentCalendarId) !== Boolean(currentEventId)) {
        throw new Error("calendar_event_link_incomplete");
      }

      if (
        currentEventId &&
        currentCalendarId &&
        currentCalendarId !== selection.calendarId
      ) {
        const expectedCurrentCalendarId = normalizedRoom
          ? CONSULTAS_SYNC_CONFIG.roomCalendars[normalizedRoom]
          : "";
        if (
          !expectedCurrentCalendarId ||
          currentCalendarId !== expectedCurrentCalendarId
        ) {
          throw new Error("invalid_room_or_calendar_link");
        }
        if (
          !excluirEventoAgendaConsulta_(
            currentCalendarId,
            currentEventId,
          )
        ) {
          throw new Error("calendar_event_not_found");
        }

        definirValorConsulta_(
          sheet,
          rowNumber,
          columns,
          CONSULTAS_SYNC_HEADERS.calendarId,
          "",
        );
        definirValorConsulta_(
          sheet,
          rowNumber,
          columns,
          CONSULTAS_SYNC_HEADERS.calendarEventId,
          "",
        );
      }

      if (options?.beforeCreate && !options.beforeCreate())
        return {ok:false,error:"reservation_verification_pending"};
      event = selection.calendar.createEvent(
        title,
        selection.start,
        selection.end,
        {
          description,
          location: eventLocation,
        },
      );
    } else {
      if (options?.beforeCreate) return {ok:false,error:"reservation_target_changed"};
      event.setTitle(title);
      event.setTime(selection.start, selection.end);
      event.setDescription(description);
      event.setLocation(eventLocation);
    }

    const createdEventId = event.getId();
    const canWriteReservation = () => {
      if (!agendaComEscritaExclusiva_()) return false;
      const liveHeaders = sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
      return estruturaConsultaSemDuplicidade_(liveHeaders) &&
        JSON.stringify(mapearCabecalhosConsultas_(liveHeaders))===JSON.stringify(columns);
    };
    if (options?.beforeCreate && !canWriteReservation())
      return {ok:false,error:"reservation_verification_pending"};
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.room,
      selection.room,
    );
    if (options?.beforeCreate && !canWriteReservation())
      return {ok:false,error:"reservation_verification_pending"};
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.durationMinutes,
      selection.durationMinutes,
    );
    if (options?.beforeCreate && !canWriteReservation())
      return {ok:false,error:"reservation_verification_pending"};
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.calendarId,
      selection.calendarId,
    );
    if (options?.beforeCreate && !canWriteReservation())
      return {ok:false,error:"reservation_verification_pending"};
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.calendarEventId,
      createdEventId,
    );
    if (options?.beforeCreate && !canWriteReservation())
      return {ok:false,error:"reservation_verification_pending"};
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.calendarSyncStatus,
      (selection.roomConflict
        ? "Sincronizado com conflito em "
        : "Sincronizado em ") +
        Utilities.formatDate(
          new Date(),
          CONSULTAS_SYNC_CONFIG.timezone,
          "dd/MM/yyyy HH:mm",
        ),
    );
    if (options?.beforeCreate && !canWriteReservation())
      return {ok:false,error:"reservation_verification_pending"};
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.calendarSyncError,
      "",
    );

    return {
      ok: true,
      room: selection.room,
      calendarId: selection.calendarId,
      calendarEventId: event.getId(),
      roomConflict: selection.roomConflict === true,
      conflictCount: Number(selection.conflictCount || 0),
    };
  } catch (error) {
    if (options?.beforeCreate) return {ok:false,error:"reservation_verification_pending"};
    const message = textoConsultasSync_(
      error && error.message ? error.message : error,
      240,
    );
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.calendarSyncStatus,
      "Erro de sincronização",
    );
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.calendarSyncError,
      message,
    );

    return {
      ok: false,
      error: message || "calendar_sync_failed",
      room: normalizarSalaConsulta_(currentRoom),
    };
  }
}

function localizarConsultaExistente_(sheet, columns, input) {
  if (sheet.getLastRow() < 2) return null;

  const values = sheet
    .getRange(
      2,
      1,
      sheet.getLastRow() - 1,
      sheet.getLastColumn(),
    )
    .getValues();
  const requestedId = textoConsultasSync_(input.id, 180);
  const requestedOpportunityId = textoConsultasSync_(
    input.opportunityId,
    180,
  );
  const requestedPhone =
    normalizarTelefoneConsultasSync_(input.phone);
  const requestedProfessional = chaveProfissionalConsulta_(
    input.professional,
  );
  const incomingCompleted = statusConsultaRealizada_(
    normalizarTextoConsultasSync_(input.incomingStatus),
  );
  let latestActiveRow = null;
  let latestActiveTimestamp = -1;

  for (let index = 0; index < values.length; index += 1) {
    const row = values[index];
    const rowNumber = index + 2;
    const rowId = textoConsultasSync_(
      row[columns[CONSULTAS_SYNC_HEADERS.id]],
      180,
    );

    if (requestedId && rowId === requestedId) {
      return rowNumber;
    }
    const rowOpportunityId = textoConsultasSync_(
      row[columns[CONSULTAS_SYNC_HEADERS.opportunityId]],
      180,
    );
    const rowStatus = normalizarTextoConsultasSync_(
      row[columns[CONSULTAS_SYNC_HEADERS.status]],
    );
    const rowClosed = statusConsultaEncerrada_(rowStatus);
    if (
      requestedOpportunityId &&
      rowOpportunityId === requestedOpportunityId &&
      !rowClosed
    ) {
      return rowNumber;
    }

    const rowPhone = normalizarTelefoneConsultasSync_(
      row[columns[CONSULTAS_SYNC_HEADERS.phone]],
    );

    if (!rowPhone || rowPhone !== requestedPhone) continue;
    if (
      requestedProfessional &&
      chaveProfissionalConsulta_(
        row[columns[CONSULTAS_SYNC_HEADERS.professional]],
      ) !== requestedProfessional
    ) {
      continue;
    }

    if (
      (!rowClosed || input.includeClosedSlot === true) &&
      input.scheduledDate &&
      input.scheduledTime &&
      mesmaDataConsulta_(
        row[columns[CONSULTAS_SYNC_HEADERS.scheduledDate]],
        input.scheduledDate,
      ) &&
      mesmoHorarioConsulta_(
        row[columns[CONSULTAS_SYNC_HEADERS.scheduledTime]],
        input.scheduledTime,
      )
    ) {
      return rowNumber;
    }

    const active = !rowClosed;

    if (!active && !incomingCompleted) continue;
    if (!active && incomingCompleted) continue;

    const scheduledDate =
      row[columns[CONSULTAS_SYNC_HEADERS.scheduledDate]];
    const timestamp =
      scheduledDate instanceof Date
        ? scheduledDate.getTime()
        : rowNumber;

    if (timestamp >= latestActiveTimestamp) {
      latestActiveRow = rowNumber;
      latestActiveTimestamp = timestamp;
    }
  }

  return latestActiveRow;
}

function linhaDisponivelConsulta_(row, formulas, columns) {
  // Formula cells in derived columns are preserved. Never replace identity or calendar formulas.
  const protectedColumns = new Set(["id","name","phone","professional","scheduledDate","scheduledTime",
    "calendarEventId","calendarId","opportunityId","consent","notes","room","status","preferredChannel",
    "durationMinutes","location","topic","consultationType","source","nextAction","patientConfirmedAt","lastHumanInteractionAt"]
    .map(key => columns[CONSULTAS_SYNC_HEADERS[key]]));
  return row.every((value, i) => formulas[i] ? !protectedColumns.has(i)
    : value == null || value === "" || value === false);
}

function primeiraLinhaLivreConsultas_(sheet, columns) {
  const maximumRows = sheet.getMaxRows();
  for (let start = 2; start <= maximumRows; start += 100) {
    const range = sheet.getRange(start, 1, Math.min(100, maximumRows-start+1), sheet.getLastColumn());
    const values = range.getValues();
    const formulas = typeof range.getFormulas === "function" ? range.getFormulas() : [];
    const index = values.findIndex((row,i) => linhaDisponivelConsulta_(row, formulas[i] || [], columns));
    if (index >= 0) return start + index;
  }
  sheet.insertRowsAfter(maximumRows, 100);
  return maximumRows + 1;
}

function dataHoraAgendadaConsulta_(row, columns) {
  const interval = intervaloConsultaAgenda_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.scheduledDate,
    ),
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.scheduledTime,
    ),
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.durationMinutes,
    ),
  );

  return interval ? interval.start : null;
}

function contarNaoComparecimentosConsulta_(
  sheet,
  columns,
  phoneValue,
  professionalValue,
  opportunityId,
) {
  const phone = normalizarTelefoneConsultasSync_(phoneValue);
  const professional = chaveProfissionalConsulta_(professionalValue);

  if (!phone || !professional || sheet.getLastRow() < 2) return 0;

  const values = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn())
    .getValues();

  return values.filter(function (row) {
    return (
      normalizarTelefoneConsultasSync_(
        row[columns[CONSULTAS_SYNC_HEADERS.phone]],
      ) === phone &&
      chaveProfissionalConsulta_(
        row[columns[CONSULTAS_SYNC_HEADERS.professional]],
      ) === professional &&
      (!opportunityId || String(
        row[columns[CONSULTAS_SYNC_HEADERS.opportunityId]] || "",
      ) === String(opportunityId)) &&
      statusNaoCompareceuConsulta_(
        row[columns[CONSULTAS_SYNC_HEADERS.status]],
      )
    );
  }).length;
}

function proximaRetomadaManualAusencia_(date) {
  const target = new Date(
    date.getTime() +
      CONSULTAS_SYNC_CONFIG.noShowManualDelayDays *
        24 *
        60 *
        60 *
        1000,
  );
  const localDate = Utilities.formatDate(
    target,
    CONSULTAS_SYNC_CONFIG.timezone,
    "yyyy-MM-dd",
  );

  return new Date(`${localDate}T10:30:00-03:00`);
}

function prepararNaoComparecimentoNaLinha_(
  sheet,
  rowNumber,
  columns,
  row,
  now,
) {
  const scheduledAt = dataHoraAgendadaConsulta_(row, columns);

  if (!scheduledAt) {
    return { queued: false, reason: "missing_schedule" };
  }
  if (scheduledAt.getTime() > now.getTime() + 5 * 60 * 1000) {
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.nextAction,
      "Revisar: não comparecimento marcado antes do horário da consulta.",
    );
    return { queued: false, reason: "appointment_not_due" };
  }

  const sentAt = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.noShowSentAt,
  );
  const suppressedAt = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.noShowSuppressedAt,
  );
  if (sentAt || suppressedAt) {
    return { queued: false, reason: "already_resolved" };
  }

  const registeredAt =
    dataConsultasSync_(
      valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_HEADERS.noShowAt,
      ),
    ) || now;
  const baseEligibility = new Date(
    scheduledAt.getTime() +
      CONSULTAS_SYNC_CONFIG.noShowDelayMinutes * 60 * 1000,
  );
  const eligibleAt = proximoHorarioDeCuidadoConsultas_(
    new Date(
      Math.max(
        baseEligibility.getTime(),
        now.getTime() + 5 * 60 * 1000,
      ),
    ),
  );
  const phone = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.phone,
  );
  const professional = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.professional,
  );
  const count = contarNaoComparecimentosConsulta_(
    sheet,
    columns,
    phone,
    professional,
  );

  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.noShowAt,
    registeredAt,
  );
  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.noShowEligibleAt,
    eligibleAt,
  );
  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.postSuppressedAt,
    now,
  );
  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.suppressionReason,
    "Pós-consulta não se aplica: paciente não compareceu.",
  );
  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.nextAction,
    count >= 2
      ? "Equipe: avaliar pessoalmente um eventual reagendamento; há faltas anteriores."
      : "Retomar com acolhimento para oferecer reagendamento, sem cobrança.",
  );

  if (count >= 2) {
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.noShowLastError,
      "repeat_no_show_manual",
    );
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.noShowManualAt,
      eligibleAt,
    );
  }

  return {
    queued: count < 2,
    manual: count >= 2,
    count,
    eligibleAt,
  };
}

function prepararPosConsultaNaLinha_(
  sheet,
  rowNumber,
  columns,
  row,
  now,
) {
  const sentColumn =
    columns[CONSULTAS_SYNC_HEADERS.postSentAt];
  const eligibleColumn =
    columns[CONSULTAS_SYNC_HEADERS.postEligibleAt];
  const completedColumn =
    columns[CONSULTAS_SYNC_HEADERS.completedDate];
  const consentColumn =
    columns[CONSULTAS_SYNC_HEADERS.consent];
  const sourceColumn =
    columns[CONSULTAS_SYNC_HEADERS.source];

  if (
    sentColumn === undefined ||
    eligibleColumn === undefined ||
    completedColumn === undefined
  ) {
    return { queued: false, reason: "missing_columns" };
  }

  if (row[sentColumn]) {
    return { queued: false, reason: "already_sent" };
  }

  if (
    !canalPermiteWhatsAppConsulta_(row,columns) ||
    !consentimentoPermiteContatoConsultas_(
      consentColumn === undefined ? "" : row[consentColumn],
      sourceColumn === undefined ? "" : row[sourceColumn],
    )
  ) {
    return {
      queued: false,
      reason: "consent_not_confirmed",
    };
  }

  const completedAt =
    dataConsultasSync_(row[completedColumn]) || now;
  const completionCheck =
    validarRecenciaPosConsulta_(completedAt, now);

  if (!completionCheck.ok) {
    return { queued: false, reason: completionCheck.reason };
  }

  if (!row[completedColumn]) {
    sheet
      .getRange(rowNumber, completedColumn + 1)
      .setValue(now);
  }

  if (!row[eligibleColumn]) {
    sheet
      .getRange(rowNumber, eligibleColumn + 1)
      .setValue(
        proximoHorarioDeCuidadoConsultas_(
          new Date(
            now.getTime() +
              CONSULTAS_SYNC_CONFIG.postConsultDelayMinutes *
                60 *
                1000,
          ),
        ),
      );
  }

  return { queued: true, reason: "prepared" };
}

function proximoHorarioDeCuidadoConsultas_(date) {
  if (estaNoHorarioConsultasSync_(date)) return date;

  const localDate = Utilities.formatDate(
    date,
    CONSULTAS_SYNC_CONFIG.timezone,
    "yyyy-MM-dd",
  );
  const hour = Number(
    Utilities.formatDate(
      date,
      CONSULTAS_SYNC_CONFIG.timezone,
      "H",
    ),
  );

  if (hour < CONSULTAS_SYNC_CONFIG.startHour) {
    return new Date(
      `${localDate}T${String(
        CONSULTAS_SYNC_CONFIG.startHour,
      ).padStart(2, "0")}:00:00-03:00`,
    );
  }

  const nextDay = new Date(date.getTime() + 24 * 60 * 60 * 1000);
  const nextLocalDate = Utilities.formatDate(
    nextDay,
    CONSULTAS_SYNC_CONFIG.timezone,
    "yyyy-MM-dd",
  );

  return new Date(
    `${nextLocalDate}T${String(
      CONSULTAS_SYNC_CONFIG.startHour,
    ).padStart(2, "0")}:00:00-03:00`,
  );
}

function resultadoComercialCanonicoConsulta_(value) {
  const normalized = normalizarTextoConsultasSync_(value);
  const aliases = {
    "": "Pendente",
    pendente: "Pendente",
    "procedimento fechado": "Procedimento fechado",
    fechou: "Procedimento fechado",
    convertido: "Procedimento fechado",
    "nao fechou": "Não fechou",
    "nao convertido": "Não fechou",
    "ainda decidindo": "Ainda decidindo",
    pensando: "Ainda decidindo",
    "nao foi possivel confirmar": "Não foi possível confirmar",
    "sem confirmacao": "Não foi possível confirmar",
  };
  return aliases[normalized] || "";
}

function calcularRevisaoComercialEm_(completedAt) {
  const completed = dataConsultasSync_(completedAt);
  if (!completed) return null;
  const localDate = Utilities.formatDate(
    completed,
    CONSULTAS_SYNC_CONFIG.timezone,
    "yyyy-MM-dd",
  );
  const localNoon = new Date(`${localDate}T12:00:00-03:00`);
  const target = new Date(
    localNoon.getTime() +
      CONSULTAS_SYNC_CONFIG.commercialReviewDelayDays *
        24 *
        60 *
        60 *
        1000,
  );
  const targetDate = Utilities.formatDate(
    target,
    CONSULTAS_SYNC_CONFIG.timezone,
    "yyyy-MM-dd",
  );
  return new Date(
    `${targetDate}T${String(
      CONSULTAS_SYNC_CONFIG.commercialReviewHour,
    ).padStart(2, "0")}:${String(
      CONSULTAS_SYNC_CONFIG.commercialReviewMinute,
    ).padStart(2, "0")}:00-03:00`,
  );
}

function numeroMonetarioConsulta_(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  let text = String(value || "")
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .trim();
  if (!text) return null;
  if (text.includes(",")) {
    text = text.replace(/\./g, "").replace(",", ".");
  }
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function prepararRevisaoComercialNaLinha_(
  sheet,
  rowNumber,
  columns,
  row,
  now,
) {
  const required = [
    CONSULTAS_SYNC_HEADERS.status,
    CONSULTAS_SYNC_HEADERS.completedDate,
    CONSULTAS_SYNC_HEADERS.commercialReviewDueAt,
    CONSULTAS_SYNC_HEADERS.commercialOutcome,
  ];
  if (required.some(function (header) {
    return columns[header] === undefined;
  })) {
    return { ok: false, prepared: false, reason: "missing_columns" };
  }
  if (!statusConsultaRealizada_(
    normalizarTextoConsultasSync_(
      valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_HEADERS.status,
      ),
    ),
  )) {
    return { ok: true, prepared: false, reason: "not_completed" };
  }

  const referenceNow = now instanceof Date ? now : new Date();
  const completedAt = dataConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.completedDate,
    ),
  ) || referenceNow;
  const dueAt = dataConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.commercialReviewDueAt,
    ),
  );
  const rawOutcome = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.commercialOutcome,
  );
  const outcome = resultadoComercialCanonicoConsulta_(rawOutcome);
  let prepared = false;

  if (!valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.completedDate,
  )) {
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.completedDate,
      completedAt,
    );
    prepared = true;
  }
  if (!dueAt) {
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.commercialReviewDueAt,
      calcularRevisaoComercialEm_(completedAt),
    );
    prepared = true;
  }
  if (!String(rawOutcome || "").trim()) {
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.commercialOutcome,
      "Pendente",
    );
    prepared = true;
  }

  return {
    ok: true,
    prepared,
    pending: !outcome || outcome === "Pendente",
    completedAt,
    dueAt: dueAt || calcularRevisaoComercialEm_(completedAt),
  };
}

function prepararRevisoesComerciaisPendentes_(sheet, now) {
  if (!sheet || sheet.getLastRow() < 2) {
    return { ok: true, prepared: 0, pending: 0 };
  }
  const headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];
  const columns = mapearCabecalhosConsultas_(headers);
  const rows = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn())
    .getValues();
  const referenceNow = now instanceof Date ? now : new Date();
  let prepared = 0;
  let pending = 0;

  rows.forEach(function (row, index) {
    if (!statusConsultaRealizada_(
      normalizarTextoConsultasSync_(
        valorDaLinhaConsultas_(
          row,
          columns,
          CONSULTAS_SYNC_HEADERS.status,
        ),
      ),
    )) return;
    const completedAt = dataConsultasSync_(
      valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_HEADERS.completedDate,
      ),
    );
    if (!completedAt) return;
    const ageDays = Math.floor(
      (referenceNow.getTime() - completedAt.getTime()) /
        (24 * 60 * 60 * 1000),
    );
    if (
      ageDays < 0 ||
      ageDays > CONSULTAS_SYNC_CONFIG.commercialReviewBackfillDays
    ) return;

    const result = prepararRevisaoComercialNaLinha_(
      sheet,
      index + 2,
      columns,
      row,
      referenceNow,
    );
    if (result.prepared) prepared += 1;
    if (result.pending) pending += 1;
  });
  if (prepared) SpreadsheetApp.flush();
  return { ok: true, prepared, pending };
}

function localizarLinhaFunilComercialConsulta_(sheet, opportunityId) {
  if (!sheet || sheet.getLastRow() < 2) return 0;
  const found = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 1)
    .createTextFinder(String(opportunityId || ""))
    .matchEntireCell(true)
    .findNext();
  return found ? found.getRow() : 0;
}

function mesclarObservacaoComercialConsulta_(current, addition) {
  const existing = textoConsultasSync_(current, 1500);
  const next = textoConsultasSync_(addition, 700);
  if (!next) return existing;
  if (normalizarTextoConsultasSync_(existing).includes(
    normalizarTextoConsultasSync_(next),
  )) return existing;
  return [existing, next].filter(Boolean).join(" | ");
}

function sincronizarRevisaoComercialNoFunil_(spreadsheet, input) {
  const opportunityId = textoConsultasSync_(input.opportunityId, 180);
  if (!opportunityIdValidoConsulta_(opportunityId)) {
    return { ok: false, reason: "invalid_opportunity_id" };
  }
  const funnelSheet = spreadsheet.getSheetByName("Funil Comercial");
  if (!funnelSheet) {
    return { ok: false, reason: "commercial_funnel_missing" };
  }
  let rowNumber = localizarLinhaFunilComercialConsulta_(
    funnelSheet,
    opportunityId,
  );
  if (
    !rowNumber &&
    typeof atualizarLinhaFunilCanonicoPorOportunidade_ === "function"
  ) {
    const projection = atualizarLinhaFunilCanonicoPorOportunidade_(
      spreadsheet,
      opportunityId,
    );
    if (!projection.ok) {
      return {
        ok: false,
        reason: projection.reason || "commercial_projection_failed",
      };
    }
    rowNumber = localizarLinhaFunilComercialConsulta_(
      funnelSheet,
      opportunityId,
    );
  }
  if (!rowNumber) {
    return { ok: false, reason: "commercial_opportunity_not_found" };
  }

  const headers = funnelSheet
    .getRange(1, 1, 1, funnelSheet.getLastColumn())
    .getDisplayValues()[0];
  const indexes = {};
  headers.forEach(function (header, index) {
    indexes[String(header || "").trim()] = index;
  });
  const requiredHeaders = [
    "Data fechamento",
    "Valor contratado (R$)",
    "Motivo de não avanço",
    "Observação comercial",
  ];
  if (requiredHeaders.some(function (header) {
    return indexes[header] === undefined;
  })) {
    return { ok: false, reason: "commercial_funnel_schema_mismatch" };
  }
  const row = funnelSheet
    .getRange(rowNumber, 1, 1, funnelSheet.getLastColumn())
    .getValues()[0];
  const outcome = resultadoComercialCanonicoConsulta_(input.outcome);
  const existingClosedAt = row[indexes["Data fechamento"]];
  const existingClosedValue = numeroMonetarioConsulta_(
    row[indexes["Valor contratado (R$)"]],
  );
  const reasonColumn = indexes["Motivo de não avanço"];
  const existingNonAdvanceReason = textoConsultasSync_(
    row[reasonColumn],
    500,
  );

  if (outcome === "Procedimento fechado") {
    if (
      existingClosedAt &&
      !mesmaDataConsulta_(existingClosedAt, input.closedAt)
    ) {
      return { ok: false, reason: "conflicting_closed_date" };
    }
    if (
      existingClosedValue !== null &&
      Math.abs(existingClosedValue - input.closedValue) > 0.01
    ) {
      return { ok: false, reason: "conflicting_closed_value" };
    }
    funnelSheet
      .getRange(rowNumber, indexes["Data fechamento"] + 1)
      .setValue(input.closedAt);
    funnelSheet
      .getRange(rowNumber, indexes["Valor contratado (R$)"] + 1)
      .setValue(input.closedValue)
      .setNumberFormat('R$ #,##0.00');
    if ([
      "nao fechou",
      "nao foi possivel confirmar",
    ].includes(normalizarTextoConsultasSync_(existingNonAdvanceReason))) {
      funnelSheet
        .getRange(rowNumber, reasonColumn + 1)
        .setValue("");
    }
  } else if (existingClosedAt || existingClosedValue !== null) {
    return {
      ok: false,
      reason: "outcome_conflicts_with_existing_closure",
    };
  }

  if (
    outcome === "Não fechou" ||
    outcome === "Não foi possível confirmar"
  ) {
    if (!existingNonAdvanceReason) {
      funnelSheet
        .getRange(rowNumber, reasonColumn + 1)
        .setValue(outcome);
    }
  }

  const observation = [
    outcome === "Procedimento fechado" && input.closedProcedure
      ? "Procedimento fechado: " + input.closedProcedure + "."
      : "Revisão comercial D+15: " + outcome + ".",
    input.notes,
  ].filter(Boolean).join(" ");
  const observationColumn = indexes["Observação comercial"];
  const mergedObservation = mesclarObservacaoComercialConsulta_(
    row[observationColumn],
    observation,
  );
  if (mergedObservation !== row[observationColumn]) {
    funnelSheet
      .getRange(rowNumber, observationColumn + 1)
      .setValue(mergedObservation);
  }
  return { ok: true, row: rowNumber, outcome };
}

function registrarErroRevisaoComercialConsulta_(
  sheet,
  rowNumber,
  columns,
  message,
) {
  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.commercialReviewError,
    textoConsultasSync_(message, 240),
  );
  return { ok: false, reason: message };
}

function processarRevisaoComercialNaLinha_(
  spreadsheet,
  sheet,
  rowNumber,
  columns,
  row,
  now,
) {
  const referenceNow = now instanceof Date ? now : new Date();
  const preparation = prepararRevisaoComercialNaLinha_(
    sheet,
    rowNumber,
    columns,
    row,
    referenceNow,
  );
  if (!preparation.ok) return preparation;
  const refreshed = sheet
    .getRange(rowNumber, 1, 1, sheet.getLastColumn())
    .getValues()[0];
  const rawOutcome = valorDaLinhaConsultas_(
    refreshed,
    columns,
    CONSULTAS_SYNC_HEADERS.commercialOutcome,
  );
  const outcome = resultadoComercialCanonicoConsulta_(rawOutcome);
  const completedAt = valorDaLinhaConsultas_(
    refreshed,
    columns,
    CONSULTAS_SYNC_HEADERS.commercialReviewCompletedAt,
  );

  if (String(rawOutcome || "").trim() && !outcome) {
    return Object.assign(
      registrarErroRevisaoComercialConsulta_(
        sheet,
        rowNumber,
        columns,
        "Resultado comercial inválido.",
      ),
      { prepared: preparation.prepared },
    );
  }

  if (!outcome || outcome === "Pendente") {
    if (completedAt) {
      definirValorConsulta_(
        sheet,
        rowNumber,
        columns,
        CONSULTAS_SYNC_HEADERS.commercialReviewCompletedAt,
        "",
      );
    }
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.commercialReviewError,
      "",
    );
    return {
      ok: true,
      prepared: preparation.prepared,
      pending: true,
    };
  }

  if (outcome === "Ainda decidindo") {
    const nextReviewAt = dataConsultasSync_(
      valorDaLinhaConsultas_(
        refreshed,
        columns,
        CONSULTAS_SYNC_HEADERS.nextCommercialReviewAt,
      ),
    );
    if (!nextReviewAt || nextReviewAt.getTime() <= referenceNow.getTime()) {
      return Object.assign(
        registrarErroRevisaoComercialConsulta_(
          sheet,
          rowNumber,
          columns,
          "Informe uma Próxima revisão comercial futura.",
        ),
        { prepared: preparation.prepared },
      );
    }
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.commercialReviewDueAt,
      nextReviewAt,
    );
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.commercialReviewCompletedAt,
      "",
    );
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.commercialReviewError,
      "",
    );
    return {
      ok: true,
      prepared: preparation.prepared,
      postponed: true,
      dueAt: nextReviewAt,
    };
  }

  const opportunityId = valorDaLinhaConsultas_(
    refreshed,
    columns,
    CONSULTAS_SYNC_HEADERS.opportunityId,
  );
  const closedProcedure = textoConsultasSync_(
    valorDaLinhaConsultas_(
      refreshed,
      columns,
      CONSULTAS_SYNC_HEADERS.closedProcedure,
    ),
    180,
  );
  const closedAt = dataConsultasSync_(
    valorDaLinhaConsultas_(
      refreshed,
      columns,
      CONSULTAS_SYNC_HEADERS.closedAt,
    ),
  );
  const closedValue = numeroMonetarioConsulta_(
    valorDaLinhaConsultas_(
      refreshed,
      columns,
      CONSULTAS_SYNC_HEADERS.closedValue,
    ),
  );

  if (outcome === "Procedimento fechado") {
    const missing = [];
    if (!closedProcedure) missing.push("Procedimento fechado");
    if (!closedAt) missing.push("Data do fechamento");
    if (!(closedValue > 0)) missing.push("Valor fechado (R$)");
    if (missing.length) {
      return Object.assign(
        registrarErroRevisaoComercialConsulta_(
          sheet,
          rowNumber,
          columns,
          "Preencha: " + missing.join(", ") + ".",
        ),
        { prepared: preparation.prepared },
      );
    }
  }

  const funnelResult = sincronizarRevisaoComercialNoFunil_(
    spreadsheet,
    {
      opportunityId,
      outcome,
      closedProcedure,
      closedAt,
      closedValue,
      notes: valorDaLinhaConsultas_(
        refreshed,
        columns,
        CONSULTAS_SYNC_HEADERS.commercialNotes,
      ),
    },
  );
  if (!funnelResult.ok) {
    return Object.assign(
      registrarErroRevisaoComercialConsulta_(
        sheet,
        rowNumber,
        columns,
        funnelResult.reason,
      ),
      { prepared: preparation.prepared },
    );
  }

  if (outcome === "Procedimento fechado") {
    if (typeof sincronizarFaseOportunidadeELead_ !== "function") {
      return Object.assign(
        registrarErroRevisaoComercialConsulta_(
          sheet,
          rowNumber,
          columns,
          "canonical_stage_sync_unavailable",
        ),
        { prepared: preparation.prepared },
      );
    }
    const phaseResult = sincronizarFaseOportunidadeELead_(
      spreadsheet,
      {
        opportunityId,
        phone: valorDaLinhaConsultas_(
          refreshed,
          columns,
          CONSULTAS_SYNC_HEADERS.phone,
        ),
        professional: valorDaLinhaConsultas_(
          refreshed,
          columns,
          CONSULTAS_SYNC_HEADERS.professional,
        ),
        stage: "Paciente convertido",
        humanOverride: true,
        source: "commercial_review",
        at: referenceNow,
        relationship: "surgical_planning",
        owner: "human",
        expectedParty: "clinic",
        summary:
          "Fechamento de procedimento confirmado pela equipe.",
        nextAction:
          "Organizar o planejamento e os próximos passos do procedimento.",
      },
    );
    if (!phaseResult.ok) {
      return Object.assign(
        registrarErroRevisaoComercialConsulta_(
          sheet,
          rowNumber,
          columns,
          phaseResult.reason || "commercial_stage_sync_failed",
        ),
        { prepared: preparation.prepared },
      );
    }
    if (
      phaseResult.changed &&
      typeof recordLeadStageEvent_ === "function"
    ) {
      recordLeadStageEvent_(spreadsheet, {
        opportunityId: phaseResult.opportunityId || opportunityId,
        phone: valorDaLinhaConsultas_(
          refreshed,
          columns,
          CONSULTAS_SYNC_HEADERS.phone,
        ),
        professional: valorDaLinhaConsultas_(
          refreshed,
          columns,
          CONSULTAS_SYNC_HEADERS.professional,
        ),
        source: "commercial_review",
        fromStatus: phaseResult.previousStage || "Consulta realizada",
        proposedStatus: "Paciente convertido",
        appliedStatus: phaseResult.stage || "Paciente convertido",
        confidence: "human",
        decision: "human_override",
        evidence:
          "Fechamento e valor confirmados pela equipe na aba Consultas",
        at: referenceNow,
      });
    }
  }

  if (!completedAt) {
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.commercialReviewCompletedAt,
      referenceNow,
    );
  }
  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.nextCommercialReviewAt,
    "",
  );
  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.commercialReviewError,
    "",
  );
  SpreadsheetApp.flush();
  return {
    ok: true,
    prepared: preparation.prepared,
    completed: true,
    synced: true,
    outcome,
    funnelRow: funnelResult.row,
  };
}

function processarPosConsulta() {
  const now = new Date();

  if (!estaNoHorarioConsultasSync_(now)) {
    return {
      ok: true,
      sent: 0,
      reason: "outside_send_window",
    };
  }

  const properties = PropertiesService.getScriptProperties();
  const secret = properties.getProperty(
    CONSULTAS_SYNC_CONFIG.secretProperty,
  );

  if (!secret) {
    throw new Error(
      "A propriedade LEADS_INGEST_SECRET não está configurada.",
    );
  }

  const lock = LockService.getScriptLock();

  if (!lock.tryLock(5000)) {
    return { ok: false, sent: 0, error: "busy_retry" };
  }

  try {
    return processarPosConsultaInterno_(
      now,
      secret,
      properties,
    );
  } finally {
    lock.releaseLock();
  }
}

function processarPosConsultaInterno_(
  now,
  secret,
  properties,
) {
  const spreadsheet = SpreadsheetApp.openById(
    CONSULTAS_SYNC_CONFIG.spreadsheetId,
  );
  const sheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );

  if (!sheet) {
    throw new Error("A aba Consultas não foi encontrada.");
  }

  garantirEstruturaSincronizacaoConsultas_(sheet);

  if (sheet.getLastRow() < 2) {
    return { ok: true, sent: 0, failed: 0 };
  }

  const values = sheet.getDataRange().getValues();
  if (!cabecalhosConsultaUnicos_(values[0]))
    return {ok:false,sent:0,failed:0,error:"ambiguous_consultation_headers"};
  const columns = mapearCabecalhosConsultas_(values[0]);
  if (typeof mapaPreferenciasClinica_ !== "function") throw new Error("contact_preferences_unavailable");
  const preferencesByPhone = mapaPreferenciasClinica_(spreadsheet);
  const messagesSheet = spreadsheet.getSheetByName(
    typeof CONFIG !== "undefined" && CONFIG.messageSheetName
      ? CONFIG.messageSheetName
      : "_WHATSAPP_MENSAGENS",
  );
  const conversationsByPhone =
    messagesSheet &&
    typeof carregarConversasRetomadas_ === "function"
      ? carregarConversasRetomadas_(messagesSheet)
      : {};
  let sent = 0;
  let failed = 0;
  let suppressed = 0;
  const duplicateIds = identificadoresDuplicadosConsulta_(values,columns[CONSULTAS_SYNC_HEADERS.id],columns[CONSULTAS_SYNC_HEADERS.calendarEventId]);
  let noShowSent = 0;
  let noShowManual = 0;
  let noShowSuppressed = 0;
  const skipped = {};

  for (let index = 1; index < values.length; index += 1) {
    const row = values[index];
    const snapshot = row.slice();
    const rowNumber = index + 1;

    const normalizedPhone =
      typeof normalizarTelefonePreferenciaContato_ ===
      "function"
        ? normalizarTelefonePreferenciaContato_(
            row[columns[CONSULTAS_SYNC_HEADERS.phone]],
          )
        : "";
    const contactPreferences =
      preferencesByPhone[normalizedPhone] || {};
    try {
      const value = key => String(row[columns[CONSULTAS_SYNC_HEADERS[key]]] || "").trim();
      if (!normalizedPhone || !value("id") || duplicateIds.has(value("id")) || duplicateIds.has(normalizarIdEventoConsulta_(value("calendarEventId"))) ||
          !chaveProfissionalConsulta_(value("professional")) || recusaWhatsAppAtiva_(normalizedPhone)) {
        skipped.review = (skipped.review || 0)+1;
        continue;
      }
      const rowStatus = valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_HEADERS.status,
      );
      if (statusNaoCompareceuConsulta_(rowStatus)) {
        const noShowResult = processarRetomadaNaoComparecimentoNaLinha_(
          sheet,
          rowNumber,
          columns,
          row,
          now,
          secret,
          properties,
          contactPreferences,
          conversationsByPhone[normalizedPhone] || [],
        );
        if (noShowResult.sent) noShowSent += 1;
        if (noShowResult.manual) noShowManual += 1;
        if (noShowResult.suppressed) noShowSuppressed += 1;
        if (noShowResult.failed) failed += 1;
        if (noShowResult.reason) {
          skipped[noShowResult.reason] =
            (skipped[noShowResult.reason] || 0) + 1;
        }
        continue;
      }

      if (
        contactPreferences.neverFollowUp === true ||
        contactPreferences.neverBotReply === true
      ) {
        skipped.contact_preference =
          (skipped.contact_preference || 0) + 1;
        continue;
      }

      const eligibility = avaliarElegibilidadePosConsulta_(
        row,
        columns,
        now,
      );

    if (!eligibility.eligible) {
      skipped[eligibility.reason] =
        (skipped[eligibility.reason] || 0) + 1;
      continue;
    }

    const completedAt = eligibility.completedAt;
    const humanInteractionAt = dataConsultasSync_(
      row[
        columns[CONSULTAS_SYNC_HEADERS.lastHumanInteractionAt]
      ],
    );

    if (
      completedAt &&
      humanInteractionAt &&
      humanInteractionAt.getTime() >= completedAt.getTime()
    ) {
      sheet
        .getRange(
          rowNumber,
          columns[CONSULTAS_SYNC_HEADERS.postSuppressedAt] + 1,
        )
        .setValue(now);
      sheet
        .getRange(
          rowNumber,
          columns[CONSULTAS_SYNC_HEADERS.suppressionReason] + 1,
        )
        .setValue(
          "Pós-consulta dispensado: houve interação humana posterior.",
        );
      suppressed += 1;
      continue;
    }

    const lastAttempt = dataConsultasSync_(
      row[columns[CONSULTAS_SYNC_HEADERS.postLastAttempt]],
    );
    const lastError = String(
      row[columns[CONSULTAS_SYNC_HEADERS.postLastError]] ||
        "",
    );
    const retryMinutes = /disabled|template|http_400/i.test(
      lastError,
    )
      ? CONSULTAS_SYNC_CONFIG.postConsultDisabledRetryMinutes
      : CONSULTAS_SYNC_CONFIG.postConsultRetryMinutes;

    if (
      lastAttempt && (!/disabled|template|http_400/i.test(lastError) ||
      now.getTime() - lastAttempt.getTime() < retryMinutes * 60 * 1000)
    ) {
      skipped.retry_wait = (skipped.retry_wait || 0) + 1;
      continue;
    }

    const unchanged = ()=>fichaContatoInalterada_(sheet,values[0],index,snapshot,
      columns[CONSULTAS_SYNC_HEADERS.id],columns[CONSULTAS_SYNC_HEADERS.calendarEventId],[]);
    const current = ()=>{
      const fresh = obterPreferenciasContatoLeads_(spreadsheet,normalizedPhone);
      return !fresh.neverBotReply && !fresh.neverFollowUp && !fresh.suspendAutomaticFollowUp &&
        !value("suppressionReason") && unchanged();
    };
    if (!current()) {
      skipped.contact_preference = (skipped.contact_preference || 0)+1;
      continue;
    }
    sheet.getRange(rowNumber,columns[CONSULTAS_SYNC_HEADERS.postLastAttempt]+1).setValue(now);
    sheet.getRange(rowNumber,columns[CONSULTAS_SYNC_HEADERS.postLastError]+1).setValue("Pendente de confirmação");
    SpreadsheetApp.flush();
    snapshot[columns[CONSULTAS_SYNC_HEADERS.postLastAttempt]] = now;
    snapshot[columns[CONSULTAS_SYNC_HEADERS.postLastError]] = "Pendente de confirmação";
    if (!unchanged()) {
      skipped.contact_preference = (skipped.contact_preference || 0)+1;
      continue;
    }
    row[columns[CONSULTAS_SYNC_HEADERS.postLastAttempt]] = now;
    const dispatch = {
      consultationVersion: versaoDisparoConsulta_(values[0],row),
      appointmentId:
        row[columns[CONSULTAS_SYNC_HEADERS.id]] ||
        `consulta-linha-${index + 1}`,
      patientPhone:
        row[columns[CONSULTAS_SYNC_HEADERS.phone]],
      patientName:
        row[columns[CONSULTAS_SYNC_HEADERS.name]],
      professional:
        row[columns[CONSULTAS_SYNC_HEADERS.professional]],
    };
    // O Netlify vigente não faz a segunda consulta à Central. Verificar
    // a tentativa localmente antes de qualquer chamada externa.
    if (!verificarDisparoConsulta_("post",dispatch,now).allowed) {
      skipped.contact_preference=(skipped.contact_preference || 0)+1;
      continue;
    }
    const response = enviarPosConsulta_(dispatch,secret,properties);
    if (!unchanged()) { failed++; continue; }

    if (response.ok && response.sent) {
      sheet
        .getRange(
          rowNumber,
          columns[CONSULTAS_SYNC_HEADERS.postSentAt] + 1,
        )
        .setValue(now);
      sheet
        .getRange(
          rowNumber,
          columns[
            CONSULTAS_SYNC_HEADERS.postLastError
          ] + 1,
        )
        .clearContent();
      sent += 1;
    } else {
      sheet
        .getRange(
          rowNumber,
          columns[
            CONSULTAS_SYNC_HEADERS.postLastError
          ] + 1,
        )
        .setValue(
          String(
            response.error || "delivery_failed",
          ).slice(0, 180),
        );
      failed += 1;
    }
    } catch (error) {
      failed += 1;
      registrarFalhaLinhaPosConsulta_(
        sheet,
        rowNumber,
        columns,
        now,
        error,
      );
    }
  }

  return {
    ok: failed === 0,
    sent,
    failed,
    suppressed,
    noShowSent,
    noShowManual,
    noShowSuppressed,
    skipped,
  };
}

function enviarPosConsulta_(payload, secret, properties) {
  const endpoint =
    properties.getProperty(
      CONSULTAS_SYNC_CONFIG.postConsultEndpointProperty,
    ) || CONSULTAS_SYNC_CONFIG.postConsultEndpoint;

  try {
    const response = UrlFetchApp.fetch(endpoint, {
      method: "post",
      contentType: "application/json; charset=utf-8",
      headers: {
        "x-liv-secret": secret,
      },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    const responseCode = response.getResponseCode();
    let body = {};

    try {
      body = JSON.parse(response.getContentText() || "{}");
    } catch (error) {
      body = {};
    }

    return {
      ok:
        responseCode >= 200 &&
        responseCode < 300 &&
        body.ok === true,
      sent: body.sent === true,
      error: body.error || `http_${String(responseCode)}`,
    };
  } catch (error) {
    return {
      ok: false,
      sent: false,
      error: "request_failed",
    };
  }
}

function avaliarElegibilidadeRetomadaNaoComparecimento_(
  row,
  columns,
  now,
) {
  const requiredHeaders = [
    CONSULTAS_SYNC_HEADERS.status,
    CONSULTAS_SYNC_HEADERS.noShowAt,
    CONSULTAS_SYNC_HEADERS.noShowEligibleAt,
    CONSULTAS_SYNC_HEADERS.noShowSentAt,
    CONSULTAS_SYNC_HEADERS.noShowSuppressedAt,
  ];
  if (
    requiredHeaders.some(function (header) {
      return columns[header] === undefined;
    })
  ) {
    return { eligible: false, reason: "missing_columns" };
  }
  if (
    !statusNaoCompareceuConsulta_(
      row[columns[CONSULTAS_SYNC_HEADERS.status]],
    )
  ) {
    return { eligible: false, reason: "not_no_show" };
  }
  if (row[columns[CONSULTAS_SYNC_HEADERS.noShowSentAt]]) {
    return { eligible: false, reason: "already_sent" };
  }
  if (row[columns[CONSULTAS_SYNC_HEADERS.noShowSuppressedAt]]) {
    return { eligible: false, reason: "already_suppressed" };
  }
  if (
    !canalPermiteWhatsAppConsulta_(row,columns) ||
    !consentimentoPermiteContatoConsultas_(
      valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_HEADERS.consent,
      ),
      valorDaLinhaConsultas_(
        row,
        columns,
        CONSULTAS_SYNC_HEADERS.source,
      ),
    )
  ) {
    return { eligible: false, reason: "consent_not_confirmed" };
  }

  const lastError = String(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.noShowLastError,
    ) || "",
  );
  if (/manual|whatsapp_window_closed/i.test(lastError)) {
    return { eligible: false, reason: "manual_required" };
  }
  const lastAttempt = dataConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.noShowLastAttempt,
    ),
  );
  if (
    lastAttempt &&
    now.getTime() - lastAttempt.getTime() <
      CONSULTAS_SYNC_CONFIG.postConsultRetryMinutes * 60 * 1000
  ) {
    return { eligible: false, reason: "retry_wait" };
  }

  const noShowAt = dataConsultasSync_(
    row[columns[CONSULTAS_SYNC_HEADERS.noShowAt]],
  );
  const eligibleAt = dataConsultasSync_(
    row[columns[CONSULTAS_SYNC_HEADERS.noShowEligibleAt]],
  );
  if (!noShowAt || !eligibleAt) {
    return { eligible: false, reason: "missing_schedule" };
  }
  if (eligibleAt.getTime() > now.getTime()) {
    return { eligible: false, reason: "not_due" };
  }
  if (
    now.getTime() - noShowAt.getTime() >
    14 * 24 * 60 * 60 * 1000
  ) {
    return { eligible: false, reason: "historical_no_show" };
  }

  return { eligible: true, noShowAt, eligibleAt };
}

function mensagemRetomadaNaoComparecimento_(row, columns) {
  const name = textoConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.name,
    ),
    120,
  );
  const firstName = name ? name.split(/\s+/)[0] : "";
  const professional = textoConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.professional,
    ),
    120,
  ) || "Dra. Amanda";
  const article = chaveProfissionalConsulta_(professional) === "daniel"
    ? "o "
    : "a ";

  return (
    "Oi" +
    (firstName ? ", " + firstName : "") +
    ". Sentimos sua falta na consulta de hoje e esperamos que esteja tudo bem. " +
    "Se ainda fizer sentido para você, posso te ajudar a encontrar um novo horário com " +
    article +
    professional +
    ", com calma."
  );
}

function marcarRetomadaAusenciaManual_(
  sheet,
  rowNumber,
  columns,
  now,
  reason,
) {
  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.noShowLastAttempt,
    now,
  );
  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.noShowLastError,
    reason,
  );
  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.noShowManualAt,
    proximoHorarioDeCuidadoConsultas_(now),
  );
  return { manual: true, reason };
}

function enviarRetomadaNaoComparecimento_(
  payload,
  secret,
  properties,
) {
  const endpoint =
    properties.getProperty(
      CONSULTAS_SYNC_CONFIG.noShowEndpointProperty,
    ) || CONSULTAS_SYNC_CONFIG.noShowEndpoint;

  try {
    const response = UrlFetchApp.fetch(endpoint, {
      method: "post",
      contentType: "application/json; charset=utf-8",
      headers: { "x-liv-secret": secret },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    const responseCode = response.getResponseCode();
    let body = {};
    try {
      body = JSON.parse(response.getContentText() || "{}");
    } catch (error) {
      body = {};
    }

    return {
      ok:
        responseCode >= 200 &&
        responseCode < 300 &&
        body.ok === true,
      sent: body.sent === true,
      error: body.error || `http_${String(responseCode)}`,
    };
  } catch (error) {
    return { ok: false, sent: false, error: "request_failed" };
  }
}

function registrarMensagemNaoComparecimento_(
  spreadsheet,
  row,
  columns,
  phone,
  appointmentId,
  text,
  now,
) {
  const professional = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.professional,
  );
  const leadSheetName = nomePlanilhaLeadProfissional_(professional);
  const leadSheet = leadSheetName
    ? spreadsheet.getSheetByName(leadSheetName)
    : null;
  const leadRow =
    leadSheet && typeof findLeadRowByPhone_ === "function"
      ? findLeadRowByPhone_(leadSheet, phone)
      : null;
  const identifier =
    "no-show-followup-" +
    String(appointmentId || now.getTime())
      .replace(/[^A-Za-z0-9_-]/g, "-")
      .slice(0, 120);

  if (
    leadSheet &&
    leadRow &&
    typeof recordLeadMessageAndQueue_ === "function"
  ) {
    recordLeadMessageAndQueue_(
      spreadsheet,
      leadRow,
      {
        phone,
        messageId: identifier,
        eventId: identifier,
        contactAt: now,
        text,
        source: "bruna",
      },
      "OUT",
    );
    return;
  }

  const messageSheet = spreadsheet.getSheetByName(
    typeof CONFIG !== "undefined" && CONFIG.messageSheetName
      ? CONFIG.messageSheetName
      : "_WHATSAPP_MENSAGENS",
  );
  if (messageSheet) {
    messageSheet.appendRow([
      phone,
      "OUT",
      now,
      identifier,
      identifier,
      text,
      leadRow || "",
      "",
      "",
      "",
      "bruna",
    ]);
  }
}

function processarRetomadaNaoComparecimentoNaLinha_(
  sheet,
  rowNumber,
  columns,
  row,
  now,
  secret,
  properties,
  contactPreferences,
  conversation,
) {
  const eligibility = avaliarElegibilidadeRetomadaNaoComparecimento_(
    row,
    columns,
    now,
  );
  if (!eligibility.eligible) {
    return {
      manual: eligibility.reason === "manual_required",
      reason: eligibility.reason,
    };
  }

  if (
    contactPreferences.neverFollowUp === true ||
    contactPreferences.neverBotReply === true
  ) {
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.noShowSuppressedAt,
      now,
    );
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.suppressionReason,
      "Retomada de ausência suprimida pelas preferências de contato.",
    );
    return { suppressed: true, reason: "contact_preference" };
  }

  const humanInteractionAt = dataConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.lastHumanInteractionAt,
    ),
  );
  const changedAfterNoShow = (conversation || []).some(function (message) {
    return (
      message.dataHora &&
      message.dataHora.getTime() >= eligibility.noShowAt.getTime()
    );
  });
  if (
    changedAfterNoShow ||
    (humanInteractionAt &&
      humanInteractionAt.getTime() >= eligibility.noShowAt.getTime())
  ) {
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.noShowSuppressedAt,
      now,
    );
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.suppressionReason,
      "Retomada de ausência dispensada: houve interação posterior.",
    );
    return { suppressed: true, reason: "conversation_changed" };
  }

  const phone = normalizarTelefoneConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.phone,
    ),
  );
  const professional = valorDaLinhaConsultas_(
    row,
    columns,
    CONSULTAS_SYNC_HEADERS.professional,
  );
  const noShowCount = contarNaoComparecimentosConsulta_(
    sheet,
    columns,
    phone,
    professional,
  );
  if (noShowCount >= 2) {
    return marcarRetomadaAusenciaManual_(
      sheet,
      rowNumber,
      columns,
      now,
      "repeat_no_show_manual",
    );
  }

  const lastInbound = (conversation || [])
    .slice()
    .reverse()
    .find(function (message) {
      return message.direcao === "IN";
    });
  const minutesSinceInbound = lastInbound
    ? Math.floor(
        (now.getTime() - lastInbound.dataHora.getTime()) / 60000,
      )
    : Infinity;
  if (
    !lastInbound ||
    minutesSinceInbound < 0 ||
    minutesSinceInbound >
      CONSULTAS_SYNC_CONFIG.noShowWhatsappWindowMinutes
  ) {
    return marcarRetomadaAusenciaManual_(
      sheet,
      rowNumber,
      columns,
      now,
      "whatsapp_window_closed_manual",
    );
  }

  const text = mensagemRetomadaNaoComparecimento_(row, columns);
  const appointmentId = textoConsultasSync_(
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_HEADERS.id,
    ),
    160,
  ) || `consulta-linha-${rowNumber}`;
  const result = enviarRetomadaNaoComparecimento_(
    {
      planId: `no-show-${appointmentId}`,
      patientPhone: phone,
      body: text,
    },
    secret,
    properties,
  );
  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.noShowLastAttempt,
    now,
  );

  if (result.ok && result.sent) {
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.noShowSentAt,
      now,
    );
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.noShowLastError,
      "",
    );
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.noShowManualAt,
      proximaRetomadaManualAusencia_(now),
    );
    definirValorConsulta_(
      sheet,
      rowNumber,
      columns,
      CONSULTAS_SYNC_HEADERS.nextAction,
      "Aguardar resposta; se não houver, avaliar uma última retomada manual em 5 dias.",
    );
    registrarMensagemNaoComparecimento_(
      sheet.getParent(),
      row,
      columns,
      phone,
      appointmentId,
      text,
      now,
    );
    return { sent: true };
  }

  const error = String(result.error || "delivery_failed");
  if (/disabled|http_400|window|template/i.test(error)) {
    return marcarRetomadaAusenciaManual_(
      sheet,
      rowNumber,
      columns,
      now,
      error + "_manual",
    );
  }
  definirValorConsulta_(
    sheet,
    rowNumber,
    columns,
    CONSULTAS_SYNC_HEADERS.noShowLastError,
    error,
  );
  return { failed: true, reason: error };
}

function diagnosticarPosConsultaSemEnvio() {
  const now = new Date();
  const spreadsheet = SpreadsheetApp.openById(
    CONSULTAS_SYNC_CONFIG.spreadsheetId,
  );
  const sheet = spreadsheet.getSheetByName(
    CONSULTAS_SYNC_CONFIG.consultationsSheetName,
  );

  if (!sheet) {
    throw new Error("A aba Consultas não foi encontrada.");
  }

  if (sheet.getLastRow() < 2) {
    return { ok: true, candidates: 0, counts: {} };
  }

  const values = sheet.getDataRange().getValues();
  const columns = mapearCabecalhosConsultas_(values[0]);
  const counts = {};
  let candidates = 0;

  for (let index = 1; index < values.length; index += 1) {
    const eligibility = avaliarElegibilidadePosConsulta_(
      values[index],
      columns,
      now,
    );
    const reason = eligibility.eligible
      ? "eligible"
      : eligibility.reason;

    counts[reason] = (counts[reason] || 0) + 1;
    if (eligibility.eligible) candidates += 1;
  }

  const result = {
    ok: true,
    checked: Math.max(values.length - 1, 0),
    candidates,
    counts,
  };
  console.log(JSON.stringify(result));
  return result;
}

function avaliarElegibilidadePosConsulta_(row, columns, now) {
  const requiredHeaders = [
    CONSULTAS_SYNC_HEADERS.status,
    CONSULTAS_SYNC_HEADERS.completedDate,
    CONSULTAS_SYNC_HEADERS.consent,
    CONSULTAS_SYNC_HEADERS.source,
    CONSULTAS_SYNC_HEADERS.postEligibleAt,
    CONSULTAS_SYNC_HEADERS.postSentAt,
    CONSULTAS_SYNC_HEADERS.postSuppressedAt,
  ];

  if (
    requiredHeaders.some(function (header) {
      return columns[header] === undefined;
    })
  ) {
    return { eligible: false, reason: "missing_columns" };
  }

  const status = normalizarTextoConsultasSync_(
    row[columns[CONSULTAS_SYNC_HEADERS.status]],
  );

  if (!statusConsultaRealizada_(status)) {
    return { eligible: false, reason: "not_completed" };
  }
  if (row[columns[CONSULTAS_SYNC_HEADERS.postSentAt]]) {
    return { eligible: false, reason: "already_sent" };
  }
  if (row[columns[CONSULTAS_SYNC_HEADERS.postSuppressedAt]]) {
    return { eligible: false, reason: "already_suppressed" };
  }
  if (
    !canalPermiteWhatsAppConsulta_(row,columns) ||
    !consentimentoPermiteContatoConsultas_(
      row[columns[CONSULTAS_SYNC_HEADERS.consent]],
      row[columns[CONSULTAS_SYNC_HEADERS.source]],
    )
  ) {
    return {
      eligible: false,
      reason: "consent_not_confirmed",
    };
  }

  const completedAt = dataConsultasSync_(
    row[columns[CONSULTAS_SYNC_HEADERS.completedDate]],
  );
  const completionCheck = validarRecenciaPosConsulta_(
    completedAt,
    now,
  );

  if (!completionCheck.ok) {
    return {
      eligible: false,
      reason: completionCheck.reason,
    };
  }

  const eligibleAt = dataConsultasSync_(
    row[columns[CONSULTAS_SYNC_HEADERS.postEligibleAt]],
  );

  if (!eligibleAt) {
    return { eligible: false, reason: "missing_eligible_at" };
  }
  if (eligibleAt.getTime() > now.getTime()) {
    return { eligible: false, reason: "not_due" };
  }

  return { eligible: true, reason: "eligible", completedAt };
}

function validarRecenciaPosConsulta_(completedAt, now) {
  if (!completedAt) {
    return { ok: false, reason: "missing_completed_at" };
  }

  const ageMilliseconds = now.getTime() - completedAt.getTime();

  if (ageMilliseconds < -5 * 60 * 1000) {
    return { ok: false, reason: "future_completed_at" };
  }
  if (
    ageMilliseconds >
    CONSULTAS_SYNC_CONFIG.postConsultMaxAgeDays *
      24 *
      60 *
      60 *
      1000
  ) {
    return { ok: false, reason: "historical_completed_at" };
  }

  return { ok: true, reason: "recent_completed_at" };
}

function registrarFalhaLinhaPosConsulta_(
  sheet,
  rowNumber,
  columns,
  now,
  error,
) {
  const errorCode = "row_processing_failed";

  try {
    const attemptColumn =
      columns[CONSULTAS_SYNC_HEADERS.postLastAttempt];
    const errorColumn =
      columns[CONSULTAS_SYNC_HEADERS.postLastError];

    if (attemptColumn !== undefined) {
      sheet
        .getRange(rowNumber, attemptColumn + 1)
        .setValue(now);
    }
    if (errorColumn !== undefined) {
      sheet
        .getRange(rowNumber, errorColumn + 1)
        .setValue(errorCode);
    }
  } catch (writeError) {
    console.error(
      JSON.stringify({
        event: "post_consult_error_record_failed",
        row: rowNumber,
      }),
    );
  }

  console.error(
    JSON.stringify({
      event: "post_consult_row_failed",
      row: rowNumber,
      code: errorCode,
      detail: textoConsultasSync_(
        error && error.message ? error.message : error,
        120,
      ),
    }),
  );
}

function statusCanonicoLeadDaConsulta_(status) {
  const normalized = normalizarTextoConsultasSync_(status);
  if (statusConsultaRealizada_(normalized)) {
    return "Consulta realizada";
  }
  if ([
    "agendada",
    "confirmada",
    "remarcada",
    "consulta agendada",
    "consulta confirmada",
  ].includes(normalized)) {
    return "Consulta agendada";
  }
  return "";
}

function resultadoVisivelAgendamentoConsulta_(status) {
  const normalized = normalizarTextoConsultasSync_(status);
  if (statusNaoCompareceuConsulta_(normalized)) return "Não compareceu";
  if (statusCancelaAgendaConsulta_(normalized)) return "Cancelada";
  if (statusConsultaRealizada_(normalized)) return "Consulta realizada";
  if (statusAgendaConsulta_(normalized)) return "Consulta agendada";
  return "";
}

function atualizarStatusLeadDaConsulta_(
  spreadsheet,
  phoneValue,
  professional,
  status,
  opportunityId,
  appointment,
) {
  const canonicalStatus = statusCanonicoLeadDaConsulta_(status);
  if (!canonicalStatus) {
    return { ok: true, changed: false, reason: "non_stage_status" };
  }

  const phone = normalizarTelefoneConsultasSync_(phoneValue);
  if (!phone || typeof sincronizarFaseOportunidadeELead_ !== "function") {
    return { ok: false, reason: phone
      ? "canonical_stage_sync_unavailable"
      : "invalid_phone" };
  }

  const syncInput = {
    opportunityId,
    phone,
    professional,
    stage: canonicalStatus,
    source: "consultas_sync",
    at: new Date(),
  };
  if (canonicalStatus === "Consulta agendada") {
    const scheduledDate = appointment &&
      formatarDataVisivelConsulta_(appointment.scheduledDate);
    const scheduledTime = appointment &&
      extrairHorarioConsultasSync_(appointment.scheduledTime);
    const scheduleLabel = scheduledDate && scheduledTime
      ? " para " + scheduledDate + " às " + scheduledTime
      : "";
    Object.assign(syncInput, {
      relationship: "appointment_scheduled",
      owner: "human",
      expectedParty: "patient",
      objection: "",
      summary:
        "Consulta com " + professional + " agendada" + scheduleLabel + ".",
      nextAction: "Aguardar a consulta agendada.",
    });
  }
  const result = sincronizarFaseOportunidadeELead_(
    spreadsheet,
    syncInput,
  );
  if (
    result.ok &&
    result.changed &&
    nomePlanilhaLeadProfissional_(professional) ===
      "Google Ads - Conversões" &&
    typeof recordLeadStageEvent_ === "function"
  ) {
    recordLeadStageEvent_(spreadsheet, {
      opportunityId: result.opportunityId,
      phone,
      source: "consultas_sync",
      fromStatus: result.previousStage || "",
      proposedStatus: canonicalStatus,
      appliedStatus: result.stage,
      confidence: "structured",
      decision: "applied",
      evidence: "Status estruturado da aba Consultas",
    });
  }
  return result;
}

function nomePlanilhaLeadProfissional_(professional) {
  const key = chaveProfissionalConsulta_(professional);
  if (key === "amanda") return "Google Ads - Conversões";
  if (key === "daniel") return "Leads Dr. Daniel";
  return "";
}

function garantirEstruturaAgendaVisivelLeads_(sheet) {
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet
    .getRange(1, 1, 1, lastColumn)
    .getDisplayValues()[0]
    .map(function (value) {
      return String(value || "").trim();
    });
  const appointmentHeaders = [
    CONSULTAS_SYNC_LEAD_HEADERS.appointmentDate,
    CONSULTAS_SYNC_LEAD_HEADERS.appointmentTime,
    CONSULTAS_SYNC_LEAD_HEADERS.appointmentProfessional,
    CONSULTAS_SYNC_LEAD_HEADERS.appointmentRoom,
    CONSULTAS_SYNC_LEAD_HEADERS.appointmentOutcome,
    CONSULTAS_SYNC_LEAD_HEADERS.lastNoShowAt,
    CONSULTAS_SYNC_LEAD_HEADERS.noShowCount,
  ];

  appointmentHeaders.forEach(function (header) {
    if (mapearCabecalhosConsultas_(headers)[header] !== undefined) {
      return;
    }
    if (
      typeof sheet.getMaxColumns === "function" &&
      typeof sheet.insertColumnsAfter === "function" &&
      headers.length >= sheet.getMaxColumns()
    ) {
      sheet.insertColumnsAfter(sheet.getMaxColumns(), 7);
    }
    headers.push(header);
    sheet.getRange(1, headers.length).setValue(header);
  });

  const columns = mapearCabecalhosConsultas_(headers);
  const widths = {
    [CONSULTAS_SYNC_LEAD_HEADERS.appointmentDate]: 125,
    [CONSULTAS_SYNC_LEAD_HEADERS.appointmentTime]: 125,
    [CONSULTAS_SYNC_LEAD_HEADERS.appointmentProfessional]: 180,
    [CONSULTAS_SYNC_LEAD_HEADERS.appointmentRoom]: 110,
    [CONSULTAS_SYNC_LEAD_HEADERS.appointmentOutcome]: 170,
    [CONSULTAS_SYNC_LEAD_HEADERS.lastNoShowAt]: 170,
    [CONSULTAS_SYNC_LEAD_HEADERS.noShowCount]: 160,
  };
  Object.keys(widths).forEach(function (header) {
    sheet.setColumnWidth(columns[header] + 1, widths[header]);
  });

  return columns;
}

function formatarDataVisivelConsulta_(value) {
  const iso = extrairDataConsultasSync_(value);
  if (!iso) return "";
  const parts = iso.split("-");
  return [parts[2], parts[1], parts[0]].join("/");
}

function atualizarAgendaVisivelNoLead_(
  spreadsheet,
  phoneValue,
  professional,
  appointment,
  opportunityId,
) {
  const phone = normalizarTelefoneConsultasSync_(phoneValue);
  const preferredSheet = nomePlanilhaLeadProfissional_(professional);
  if (!phone || !preferredSheet) return false;

  const sheet = spreadsheet.getSheetByName(preferredSheet);
  if (!sheet || sheet.getLastRow() < 2) return false;

  const columns = garantirEstruturaAgendaVisivelLeads_(sheet);
  const leadResult = typeof resolverLinhaLeadCanonica_ === "function"
    ? resolverLinhaLeadCanonica_(sheet, opportunityId, phone)
    : { ok: false, reason: "canonical_lead_resolver_unavailable" };
  if (!leadResult.ok) return false;
  const rowNumber = leadResult.row;
  const values = [
      [
        CONSULTAS_SYNC_LEAD_HEADERS.appointmentDate,
        formatarDataVisivelConsulta_(appointment.scheduledDate),
      ],
      [
        CONSULTAS_SYNC_LEAD_HEADERS.appointmentTime,
        extrairHorarioConsultasSync_(appointment.scheduledTime),
      ],
      [
        CONSULTAS_SYNC_LEAD_HEADERS.appointmentProfessional,
        professional,
      ],
      [
        CONSULTAS_SYNC_LEAD_HEADERS.appointmentRoom,
        normalizarSalaConsulta_(appointment.room),
      ],
      [
        CONSULTAS_SYNC_LEAD_HEADERS.appointmentOutcome,
        appointment.outcome || "Consulta agendada",
      ],
  ];

  values.forEach(function (entry) {
    if (entry[1] === "") return;
    sheet
      .getRange(rowNumber, columns[entry[0]] + 1)
      .setValue(entry[1]);
  });
  return true;
}

function atualizarResumoNaoComparecimentoNoLead_(
  spreadsheet,
  consultationSheet,
  phoneValue,
  professional,
  opportunityId,
) {
  const phone = normalizarTelefoneConsultasSync_(phoneValue);
  const preferredSheet = nomePlanilhaLeadProfissional_(professional);
  if (!phone || !preferredSheet) return false;

  const leadSheet = spreadsheet.getSheetByName(preferredSheet);
  if (!leadSheet || leadSheet.getLastRow() < 2) return false;

  const consultationHeaders = consultationSheet
    .getRange(1, 1, 1, consultationSheet.getLastColumn())
    .getDisplayValues()[0];
  const consultationColumns = mapearCabecalhosConsultas_(
    consultationHeaders,
  );
  const count = contarNaoComparecimentosConsulta_(
    consultationSheet,
    consultationColumns,
    phone,
    professional,
    opportunityId,
  );
  const rows = consultationSheet.getLastRow() >= 2
    ? consultationSheet
        .getRange(
          2,
          1,
          consultationSheet.getLastRow() - 1,
          consultationSheet.getLastColumn(),
        )
        .getValues()
    : [];
  let latest = null;

  rows.forEach(function (row) {
    if (
      normalizarTelefoneConsultasSync_(
        row[consultationColumns[CONSULTAS_SYNC_HEADERS.phone]],
      ) !== phone ||
      chaveProfissionalConsulta_(
        row[consultationColumns[CONSULTAS_SYNC_HEADERS.professional]],
      ) !== chaveProfissionalConsulta_(professional) ||
      (opportunityId && String(
        row[consultationColumns[CONSULTAS_SYNC_HEADERS.opportunityId]] || "",
      ) !== String(opportunityId)) ||
      !statusNaoCompareceuConsulta_(
        row[consultationColumns[CONSULTAS_SYNC_HEADERS.status]],
      )
    ) {
      return;
    }

    const candidate =
      dataConsultasSync_(
        row[consultationColumns[CONSULTAS_SYNC_HEADERS.noShowAt]],
      ) ||
      dataConsultasSync_(
        row[consultationColumns[CONSULTAS_SYNC_HEADERS.scheduledDate]],
      );
    if (candidate && (!latest || candidate.getTime() > latest.getTime())) {
      latest = candidate;
    }
  });

  const columns = garantirEstruturaAgendaVisivelLeads_(leadSheet);
  const leadResult = typeof resolverLinhaLeadCanonica_ === "function"
    ? resolverLinhaLeadCanonica_(leadSheet, opportunityId, phone)
    : { ok: false, reason: "canonical_lead_resolver_unavailable" };
  if (!leadResult.ok) return false;
  const rowNumber = leadResult.row;
  leadSheet
    .getRange(
      rowNumber,
      columns[CONSULTAS_SYNC_LEAD_HEADERS.appointmentOutcome] + 1,
    )
    .setValue("Não compareceu");
  leadSheet
    .getRange(
      rowNumber,
      columns[CONSULTAS_SYNC_LEAD_HEADERS.noShowCount] + 1,
    )
    .setValue(count);
  if (latest) {
    leadSheet
      .getRange(
        rowNumber,
        columns[CONSULTAS_SYNC_LEAD_HEADERS.lastNoShowAt] + 1,
      )
      .setValue(latest);
  }
  return true;
}

function garantirEstruturaSincronizacaoConsultas_(sheet) {
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet
    .getRange(1, 1, 1, lastColumn)
    .getDisplayValues()[0]
    .map(function (value) {
      return String(value || "").trim();
    });
  const columns = mapearCabecalhosConsultas_(headers);
  const requiredExisting = [
    CONSULTAS_SYNC_HEADERS.id,
    CONSULTAS_SYNC_HEADERS.phone,
    CONSULTAS_SYNC_HEADERS.professional,
    CONSULTAS_SYNC_HEADERS.status,
  ];

  requiredExisting.forEach(function (header) {
    if (columns[header] === undefined) {
      throw new Error(
        `Coluna obrigatória ausente em Consultas: ${header}`,
      );
    }
  });

  [
    CONSULTAS_SYNC_HEADERS.opportunityId,
    CONSULTAS_SYNC_HEADERS.room,
    CONSULTAS_SYNC_HEADERS.durationMinutes,
    CONSULTAS_SYNC_HEADERS.calendarId,
    CONSULTAS_SYNC_HEADERS.calendarEventId,
    CONSULTAS_SYNC_HEADERS.calendarSyncStatus,
    CONSULTAS_SYNC_HEADERS.calendarSyncError,
    CONSULTAS_SYNC_HEADERS.noShowAt,
    CONSULTAS_SYNC_HEADERS.noShowEligibleAt,
    CONSULTAS_SYNC_HEADERS.noShowSentAt,
    CONSULTAS_SYNC_HEADERS.noShowLastAttempt,
    CONSULTAS_SYNC_HEADERS.noShowLastError,
    CONSULTAS_SYNC_HEADERS.noShowSuppressedAt,
    CONSULTAS_SYNC_HEADERS.noShowManualAt,
    CONSULTAS_SYNC_HEADERS.postEligibleAt,
    CONSULTAS_SYNC_HEADERS.postSentAt,
    CONSULTAS_SYNC_HEADERS.postLastAttempt,
    CONSULTAS_SYNC_HEADERS.postLastError,
    CONSULTAS_SYNC_HEADERS.postSuppressedAt,
    CONSULTAS_SYNC_HEADERS.patientConfirmedAt,
    CONSULTAS_SYNC_HEADERS.lastHumanInteractionAt,
    CONSULTAS_SYNC_HEADERS.nextAction,
    CONSULTAS_SYNC_HEADERS.suppressionReason,
    CONSULTAS_SYNC_HEADERS.commercialReviewDueAt,
    CONSULTAS_SYNC_HEADERS.commercialOutcome,
    CONSULTAS_SYNC_HEADERS.closedProcedure,
    CONSULTAS_SYNC_HEADERS.closedAt,
    CONSULTAS_SYNC_HEADERS.closedValue,
    CONSULTAS_SYNC_HEADERS.nextCommercialReviewAt,
    CONSULTAS_SYNC_HEADERS.commercialReviewCompletedAt,
    CONSULTAS_SYNC_HEADERS.commercialNotes,
    CONSULTAS_SYNC_HEADERS.commercialReviewError,
  ].forEach(function (header) {
    if (columns[header] === undefined) {
      if (
        typeof sheet.getMaxColumns === "function" &&
        typeof sheet.insertColumnsAfter === "function" &&
        headers.length >= sheet.getMaxColumns()
      ) {
        sheet.insertColumnsAfter(sheet.getMaxColumns(), 10);
      }
      headers.push(header);
      sheet.getRange(1, headers.length).setValue(header);
      columns[header] = headers.length - 1;
    }
  });

  const controlWidths = {
    [CONSULTAS_SYNC_HEADERS.opportunityId]: 190,
    [CONSULTAS_SYNC_HEADERS.room]: 90,
    [CONSULTAS_SYNC_HEADERS.durationMinutes]: 105,
    [CONSULTAS_SYNC_HEADERS.calendarId]: 210,
    [CONSULTAS_SYNC_HEADERS.calendarEventId]: 210,
    [CONSULTAS_SYNC_HEADERS.calendarSyncStatus]: 210,
    [CONSULTAS_SYNC_HEADERS.calendarSyncError]: 220,
    [CONSULTAS_SYNC_HEADERS.noShowAt]: 190,
    [CONSULTAS_SYNC_HEADERS.noShowEligibleAt]: 210,
    [CONSULTAS_SYNC_HEADERS.noShowSentAt]: 190,
    [CONSULTAS_SYNC_HEADERS.noShowLastAttempt]: 220,
    [CONSULTAS_SYNC_HEADERS.noShowLastError]: 210,
    [CONSULTAS_SYNC_HEADERS.noShowSuppressedAt]: 210,
    [CONSULTAS_SYNC_HEADERS.noShowManualAt]: 230,
    [CONSULTAS_SYNC_HEADERS.postEligibleAt]: 170,
    [CONSULTAS_SYNC_HEADERS.postSentAt]: 155,
    [CONSULTAS_SYNC_HEADERS.postLastAttempt]: 195,
    [CONSULTAS_SYNC_HEADERS.postLastError]: 180,
    [CONSULTAS_SYNC_HEADERS.postSuppressedAt]: 180,
    [CONSULTAS_SYNC_HEADERS.patientConfirmedAt]: 170,
    [CONSULTAS_SYNC_HEADERS.lastHumanInteractionAt]: 180,
    [CONSULTAS_SYNC_HEADERS.nextAction]: 220,
    [CONSULTAS_SYNC_HEADERS.suppressionReason]: 260,
    [CONSULTAS_SYNC_HEADERS.commercialReviewDueAt]: 190,
    [CONSULTAS_SYNC_HEADERS.commercialOutcome]: 190,
    [CONSULTAS_SYNC_HEADERS.closedProcedure]: 210,
    [CONSULTAS_SYNC_HEADERS.closedAt]: 165,
    [CONSULTAS_SYNC_HEADERS.closedValue]: 155,
    [CONSULTAS_SYNC_HEADERS.nextCommercialReviewAt]: 190,
    [CONSULTAS_SYNC_HEADERS.commercialReviewCompletedAt]: 210,
    [CONSULTAS_SYNC_HEADERS.commercialNotes]: 260,
    [CONSULTAS_SYNC_HEADERS.commercialReviewError]: 230,
  };

  Object.keys(controlWidths).forEach(function (header) {
    const column = columns[header];
    if (column !== undefined) {
      sheet.setColumnWidth(
        column + 1,
        controlWidths[header],
      );
    }
  });
  return columns;
}

function formatarEstruturaRevisaoComercialConsultas_(sheet, columns) {
  if (!sheet || !columns) return { ok: false, reason: "missing_sheet" };
  const headers = [
    CONSULTAS_SYNC_HEADERS.commercialReviewDueAt,
    CONSULTAS_SYNC_HEADERS.commercialOutcome,
    CONSULTAS_SYNC_HEADERS.closedProcedure,
    CONSULTAS_SYNC_HEADERS.closedAt,
    CONSULTAS_SYNC_HEADERS.closedValue,
    CONSULTAS_SYNC_HEADERS.nextCommercialReviewAt,
    CONSULTAS_SYNC_HEADERS.commercialReviewCompletedAt,
    CONSULTAS_SYNC_HEADERS.commercialNotes,
    CONSULTAS_SYNC_HEADERS.commercialReviewError,
  ];
  if (headers.some(function (header) {
    return columns[header] === undefined;
  })) {
    return { ok: false, reason: "commercial_columns_missing" };
  }

  const firstColumn = columns[headers[0]] + 1;
  const lastColumn = columns[headers[headers.length - 1]] + 1;
  sheet
    .getRange(1, firstColumn, 1, lastColumn - firstColumn + 1)
    .setBackground("#2F6554")
    .setFontColor("#FFFFFF")
    .setFontWeight("bold")
    .setHorizontalAlignment("center");
  const maximumRows = Math.max(sheet.getMaxRows() - 1, 1);
  const manualHeaders = [
    CONSULTAS_SYNC_HEADERS.commercialOutcome,
    CONSULTAS_SYNC_HEADERS.closedProcedure,
    CONSULTAS_SYNC_HEADERS.closedAt,
    CONSULTAS_SYNC_HEADERS.closedValue,
    CONSULTAS_SYNC_HEADERS.nextCommercialReviewAt,
    CONSULTAS_SYNC_HEADERS.commercialNotes,
  ];
  manualHeaders.forEach(function (header) {
    sheet
      .getRange(2, columns[header] + 1, maximumRows, 1)
      .setBackground("#FFF2CC");
  });
  sheet
    .getRange(
      2,
      columns[CONSULTAS_SYNC_HEADERS.commercialReviewDueAt] + 1,
      maximumRows,
      1,
    )
    .setBackground("#D9EAF7");
  sheet
    .getRange(
      2,
      columns[CONSULTAS_SYNC_HEADERS.commercialReviewCompletedAt] + 1,
      maximumRows,
      1,
    )
    .setBackground("#E2F0D9");
  sheet
    .getRange(
      2,
      columns[CONSULTAS_SYNC_HEADERS.commercialReviewError] + 1,
      maximumRows,
      1,
    )
    .setBackground("#F4CCCC");

  const validation = SpreadsheetApp.newDataValidation()
    .requireValueInList(
      [...CONSULTAS_SYNC_ALLOWED_VALUES.commercialOutcomes],
      true,
    )
    .setAllowInvalid(false)
    .setHelpText(
      "Informe o desfecho comercial confirmado pela equipe.",
    )
    .build();
  sheet
    .getRange(
      2,
      columns[CONSULTAS_SYNC_HEADERS.commercialOutcome] + 1,
      maximumRows,
      1,
    )
    .setDataValidation(validation);
  [
    CONSULTAS_SYNC_HEADERS.commercialReviewDueAt,
    CONSULTAS_SYNC_HEADERS.nextCommercialReviewAt,
    CONSULTAS_SYNC_HEADERS.commercialReviewCompletedAt,
  ].forEach(function (header) {
    sheet
      .getRange(2, columns[header] + 1, maximumRows, 1)
      .setNumberFormat("dd/mm/yyyy hh:mm");
  });
  sheet
    .getRange(
      2,
      columns[CONSULTAS_SYNC_HEADERS.closedAt] + 1,
      maximumRows,
      1,
    )
    .setNumberFormat("dd/mm/yyyy");
  sheet
    .getRange(
      2,
      columns[CONSULTAS_SYNC_HEADERS.closedValue] + 1,
      maximumRows,
      1,
    )
    .setNumberFormat('R$ #,##0.00');
  sheet
    .getRange(1, firstColumn)
    .setNote(
      "Gerado automaticamente 15 dias após Data realizada.",
    );
  sheet
    .getRange(
      1,
      columns[CONSULTAS_SYNC_HEADERS.commercialOutcome] + 1,
    )
    .setNote(
      "Escolha o resultado. Se ainda estiver decidindo, informe Próxima revisão comercial.",
    );
  sheet
    .getRange(
      1,
      columns[CONSULTAS_SYNC_HEADERS.closedValue] + 1,
    )
    .setNote(
      "Obrigatório quando Resultado comercial for Procedimento fechado.",
    );
  return { ok: true, firstColumn, lastColumn };
}

function mapearCabecalhosConsultas_(headers) {
  const result = {};
  const normalizedIndexes = {};

  headers.forEach(function (value, index) {
    const header = String(value || "").trim();
    if (header && result[header] === undefined) {
      result[header] = index;
    }
    const normalized = normalizarCabecalhoConsultas_(header);
    if (
      normalized &&
      normalizedIndexes[normalized] === undefined
    ) {
      normalizedIndexes[normalized] = index;
    }
  });

  [
    ...Object.values(CONSULTAS_SYNC_HEADERS),
    ...Object.values(CONSULTAS_SYNC_LEAD_HEADERS),
  ].forEach(function (canonicalHeader) {
    if (result[canonicalHeader] !== undefined) return;

    const normalized = normalizarCabecalhoConsultas_(
      canonicalHeader,
    );
    const index = normalizedIndexes[normalized];

    if (index !== undefined) {
      result[canonicalHeader] = index;
    }
  });

  const aliases = {
    [CONSULTAS_SYNC_HEADERS.source]: [
      "origem do lead",
      "fonte da sincronizacao",
    ],
    [CONSULTAS_SYNC_HEADERS.notes]: [
      "resumo administrativo",
    ],
  };

  Object.keys(aliases).forEach(function (canonicalHeader) {
    if (result[canonicalHeader] !== undefined) return;

    for (let index = 0; index < aliases[canonicalHeader].length; index += 1) {
      const alias = aliases[canonicalHeader][index];
      if (normalizedIndexes[alias] !== undefined) {
        result[canonicalHeader] =
          normalizedIndexes[alias];
        break;
      }
    }
  });

  return result;
}

function normalizarCabecalhoConsultas_(value) {
  return corrigirMojibakeCabecalhoConsultas_(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .toLowerCase();
}

function corrigirMojibakeCabecalhoConsultas_(value) {
  return String(value || "")
    .replace(/Ã¡/g, "á")
    .replace(/Ã¢/g, "â")
    .replace(/Ã£/g, "ã")
    .replace(/Ã©/g, "é")
    .replace(/Ãª/g, "ê")
    .replace(/Ã­/g, "í")
    .replace(/Ã³/g, "ó")
    .replace(/Ã´/g, "ô")
    .replace(/Ãµ/g, "õ")
    .replace(/Ãº/g, "ú")
    .replace(/Ã§/g, "ç")
    .replace(/Â/g, "");
}

function definirValorConsulta_(
  sheet,
  row,
  columns,
  header,
  value,
) {
  const column = columns[header];
  if (column === undefined) return;
  const safeValue = valorCanonicoCampoConsulta_(header, value);
  sheet.getRange(row, column + 1).setValue(safeValue);
}

function valorCanonicoCampoConsulta_(header, value) {
  if (header === CONSULTAS_SYNC_HEADERS.status) {
    return statusCanonicoConsultas_(value);
  }
  if (header === CONSULTAS_SYNC_HEADERS.consultationType) {
    return tipoCanonicoConsultas_(value);
  }
  if (header === CONSULTAS_SYNC_HEADERS.location) {
    return localCanonicoConsultas_(value);
  }
  return value;
}

function tipoCanonicoConsultas_(value) {
  const text = textoConsultasSync_(value, 80);
  if (CONSULTAS_SYNC_ALLOWED_VALUES.consultationTypes.includes(text)) {
    return text;
  }

  const normalized = normalizarTextoConsultasSync_(text);
  if (/\bretorno\b/.test(normalized)) return "Retorno";
  if (/\bpre operatorio\b/.test(normalized)) return "Pré-operatório";
  if (/\bpos operatorio\b/.test(normalized)) return "Pós-operatório";
  if (/\b(?:consulta|avaliacao|teleconsulta)\b/.test(normalized)) {
    return "Primeira consulta";
  }
  return "Outro";
}

function localCanonicoConsultas_(value) {
  const text = textoConsultasSync_(value, 120);
  if (CONSULTAS_SYNC_ALLOWED_VALUES.locations.includes(text)) return text;

  const normalized = normalizarTextoConsultasSync_(text);
  if (/\b(?:teleconsulta|online|video)\b/.test(normalized)) {
    return "Teleconsulta";
  }
  if (/\b(?:clinica liv|pais leme|pinheiros)\b/.test(normalized)) {
    return "Clínica LIV";
  }
  return "Outro";
}

function statusCanonicoConsultas_(value) {
  const normalized = normalizarTextoConsultasSync_(value);
  const statuses = {
    "aguardando confirmacao": "Aguardando confirmação",
    agendada: "Agendada",
    "consulta agendada": "Agendada",
    confirmada: "Confirmada",
    "consulta confirmada": "Confirmada",
    realizada: "Realizada",
    "consulta realizada": "Realizada",
    remarcada: "Remarcada",
    "reagendamento solicitado": "Remarcada",
    cancelada: "Cancelada",
    "nao compareceu": "Não compareceu",
  };

  return statuses[normalized] || value;
}

function valorDaLinhaConsultas_(row, columns, header) {
  const column = columns[header];
  return column === undefined ? "" : row[column];
}

function montarObservacaoLeadConsultas_(
  row,
  columns,
  sheetName,
) {
  const details = [
    `Origem: ${sheetName}`,
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_LEAD_HEADERS.reference,
    ),
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_LEAD_HEADERS.platform,
    ),
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_LEAD_HEADERS.campaign,
    ),
    valorDaLinhaConsultas_(
      row,
      columns,
      CONSULTAS_SYNC_LEAD_HEADERS.creative,
    ),
  ]
    .map(function (value) {
      return String(value || "").trim();
    })
    .filter(Boolean);

  return details.join(" | ").slice(0, 500);
}

function construirIdConsulta_(phone, input, row, now) {
  const date =
    extrairDataConsultasSync_(input.scheduledDate) ||
    Utilities.formatDate(
      now,
      CONSULTAS_SYNC_CONFIG.timezone,
      "yyyyMMdd",
    );
  const time =
    extrairHorarioConsultasSync_(input.scheduledTime) ||
    String(row);

  return (
    "consulta-" +
    phone.replace(/\D/g, "") +
    "-" +
    date.replace(/\D/g, "") +
    "-" +
    time.replace(/\D/g, "")
  ).slice(0, 180);
}

function mesmaDataConsulta_(left, right) {
  return (
    extrairDataConsultasSync_(left) &&
    extrairDataConsultasSync_(left) ===
      extrairDataConsultasSync_(right)
  );
}

function mesmoHorarioConsulta_(left, right) {
  return (
    extrairHorarioConsultasSync_(left) &&
    extrairHorarioConsultasSync_(left) ===
      extrairHorarioConsultasSync_(right)
  );
}

function extrairDataConsultasSync_(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return Utilities.formatDate(
      value,
      CONSULTAS_SYNC_CONFIG.timezone,
      "yyyy-MM-dd",
    );
  }

  const text = String(value || "").trim();
  let match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;

  match = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!match) return "";

  return [
    match[3],
    String(match[2]).padStart(2, "0"),
    String(match[1]).padStart(2, "0"),
  ].join("-");
}

function extrairHorarioConsultasSync_(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return Utilities.formatDate(
      value,
      CONSULTAS_SYNC_CONFIG.timezone,
      "HH:mm",
    );
  }

  const match = String(value || "")
    .trim()
    .match(/^(\d{1,2}):(\d{2})/);

  if (!match) return "";

  return (
    String(Number(match[1])).padStart(2, "0") +
    ":" +
    match[2]
  );
}

function dataConsultasSync_(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value;
  }

  const text = String(value || "").trim();
  let parts = text.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/,
  );
  if (parts) {
    return new Date(
      parts[3] +
        "-" +
        String(parts[2]).padStart(2, "0") +
        "-" +
        String(parts[1]).padStart(2, "0") +
        "T" +
        String(parts[4] || "12").padStart(2, "0") +
        ":" +
        String(parts[5] || "00").padStart(2, "0") +
        ":00-03:00",
    );
  }

  parts = text.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{1,2}):(\d{2}))?/,
  );
  if (parts) {
    return new Date(
      parts[1] +
        "-" +
        parts[2] +
        "-" +
        parts[3] +
        "T" +
        String(parts[4] || "12").padStart(2, "0") +
        ":" +
        String(parts[5] || "00").padStart(2, "0") +
        ":00-03:00",
    );
  }

  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizarTelefoneConsultasSync_(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15
    ? `+${digits}`
    : "";
}

function textoConsultasSync_(value, maximumLength) {
  return String(value || "")
    .trim()
    .slice(0, maximumLength);
}

function opportunityIdValidoConsulta_(value) {
  const opportunityId = String(value || "").trim();
  return (
    opportunityId.length > 0 &&
    opportunityId.length <= 180 &&
    /^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(opportunityId)
  );
}

function normalizarTextoConsultasSync_(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function statusAgendaConsulta_(status) {
  return [
    "agendada",
    "confirmada",
    "consulta agendada",
    "consulta confirmada",
    "realizada",
    "consulta realizada",
  ].includes(status);
}

function statusConsultaRealizada_(status) {
  return ["realizada", "consulta realizada"].includes(status);
}

function consentimentoPermiteContatoConsultas_(value, source) {
  return ["sim","autorizado","autorizada","permitido","permitida","true","verdadeiro","1"]
    .includes(normalizarTextoConsultasSync_(String(value ?? "")));
}

function canalPermiteWhatsAppConsulta_(row,columns) {
  const value = row[columns[CONSULTAS_SYNC_HEADERS.preferredChannel]];
  return normalizarTextoConsultasSync_(value) === "whatsapp";
}

function estaNoHorarioConsultasSync_(date) {
  const hour = Number(
    Utilities.formatDate(
      date,
      CONSULTAS_SYNC_CONFIG.timezone,
      "H",
    ),
  );

  return (
    hour >= CONSULTAS_SYNC_CONFIG.startHour &&
    hour < CONSULTAS_SYNC_CONFIG.endHour
  );
}

// A equipe já reservou a sala. Não usar o fluxo de criação/edição de eventos.
// Esta leitura não abre oportunidades, não altera a fila e não copia a conversa.
function lerFontesVinculoConsulta_(book, now) {
  function read(name, fields, tail) {
    const sheet = book.getSheetByName(name);
    if (!sheet || !sheet.getLastRow()) throw new Error("missing_source");
    const width = sheet.getLastColumn();
    const headers = sheet.getRange(1, 1, 1, width).getDisplayValues()[0];
    const indexes = fields.map(function (field) {
      const index = headers.indexOf(field);
      if (index < 0 || headers.lastIndexOf(field) !== index) throw new Error("invalid_header");
      return index;
    });
    const last = sheet.getLastRow();
    const size = Math.min(last - 1, tail || last);
    if (!size) return [];
    const first = last - size + 1;
    const start = Math.min(...indexes);
    const range = sheet.getRange(first, start + 1, size, Math.max(...indexes) - start + 1);
    return range.getDisplayValues().map(function (row, i) {
      return indexes.map(function (index) { return row[index - start].trim(); }).concat(first + i);
    });
  }
  const leads = read(CONSULTAS_SYNC_CONFIG.leadSheetNames[0], [
    "Opportunity ID", "Telefone (E.164)", "Profissional responsável", "Nome",
    "Situação do lead", "Nunca responder com robô", "Data da consulta", "Horário da consulta",
    "Profissional da consulta", "Sala da consulta", "Resultado do último agendamento",
  ]);
  const crm = read("_CRM_OPORTUNIDADES", [
    "Opportunity ID", "Telefone (E.164)", "Profissional", "Aba visível",
    "Linha visível", "Estado", "Fase",
  ]);
  const messages = read("_WHATSAPP_MENSAGENS", [
    "Opportunity ID", "Telefone", "Profissional", "Origem", "Direção",
    "Data e hora", "Texto", "Tipo de mensagem", "Aba do lead",
  ], 1200);
  return { leads, crm, messages, now };
}

function conversaConfirmaVinculoConsulta_(source, lead, start, created) {
  const normalize = normalizarTextoLembretesConsultas_;
  const day = formatarDataLembretesConsultas_(start, "dd/MM");
  const hour = formatarDataLembretesConsultas_(start, "HH:mm");
  const time = new RegExp("\\b0?" + Number(hour.slice(0, 2)) +
    (hour.endsWith(":00") ? "(?::00|h(?:00)?)" : "[:h]" + hour.slice(-2)) + "\\b");
  const date = new RegExp("\\b0?" + Number(day.slice(0, 2)) + "/0?" + Number(day.slice(-2)) + "\\b");
  const phone = normalizarTelefoneLembretesConsultas_(lead[1]);
  const history = [];
  for (const [id, number, doctor, author, direction, stamp, body, type, tab] of source.messages) {
    if (id !== lead[0] && normalizarTelefoneLembretesConsultas_(number) !== phone) continue;
    const match = stamp.match(/^(\d\d)\/(\d\d)\/(\d{4}) (\d\d:\d\d:\d\d)$/);
    if (!match) return false;
    const at = Date.parse(match[3] + "-" + match[2] + "-" + match[1] + "T" + match[4] + "-03:00");
    if (!Number.isFinite(at) || at > source.now.getTime()) return false;
    if (at < created.getTime() - 24 * 3600000) continue;
    if (id !== lead[0] || normalizarTelefoneLembretesConsultas_(number) !== phone ||
        doctor !== "amanda" || tab !== CONSULTAS_SYNC_CONFIG.leadSheetNames[0]) return false;
    history.push({ at, author, direction, type, text: normalize(body).replace(/\s+/g, " ") });
  }
  history.sort((a, b) => a.at - b.at);
  let accepted = 0;
  let confirmed = 0;
  let explicitSlot = false;
  for (const m of history) {
    const patient = m.author === "paciente" && m.direction === "IN";
    const team = m.author === "equipe_humana" && m.direction === "OUT";
    const text = m.text;
    const wrongDay = /\bdia\s+(\d{1,2})\b/.exec(text);
    if ((accepted || (patient && time.test(text))) &&
        ((wrongDay && Number(wrongDay[1]) !== Number(day.slice(0, 2))) ||
         /\b(?:deixa pra|deixa para|esquece|sem interesse|nao|negativo|outra data|outro dia|parar|pare|bloquear|suspender)\b/.test(text))) return false;
    if (/\b(cancel\w*|remarc\w*|reagend\w*|desmarc\w*|adiar|desist\w*|nao (?:vou|posso|consigo|quero|poderei)|trocar (?:o )?horario|outro horario|teleconsulta|online|nao me|nao envie|pare de|sair)\b/.test(text)) return false;
    if (confirmed) {
      if (!text || m.type !== "text" || /\b(lembre\w*|confirmando|amanha|mud\w*|alter\w*|encaixe|troca\w*|outro dia|imprevisto|atras\w*|desculpa|desist\w*|nao da|nao vai)\b/.test(text) ||
          /\b\d{1,2}(?:h\d{0,2}|:\d\d)\b/.test(text)) return false;
      continue;
    }
    if (accepted && patient && /\b\d{1,2}(?:h\d{0,2}|:\d\d)\b/.test(text)) return false;
    if (accepted && patient && /\b(?:mudar|mudou|troca|outro dia|outro horario|deixar para|desculpa|melhor|prefiro|espera)\b/.test(text)) return false;
    if (accepted && (m.type !== "text" || !text)) return false;
    if (m.type !== "text" || !text || (text.includes("?") && patient)) continue;
    const slot = date.test(text) && time.test(text);
    if (patient && time.test(text) && /\b(vou agendar|pode ser|confirmo|quero agendar|prefiro|pode marcar)\b/.test(text)) {
      if (/\b(?:nao|mas|talvez|ou|se)\b/.test(text) ||
          (text.match(/\b\d{1,2}(?:h\d{0,2}|:\d\d)\b/g) || []).length !== 1 ||
          (text.match(/\b\d{1,2}\/\d{1,2}\b/g) || []).some(d => !date.test(d))) return false;
      accepted = m.at;
      explicitSlot = slot;
    }
    if (team && accepted && m.at > accepted && Math.abs(m.at - created.getTime()) <= 3600000) {
      const statement = text.split(/[.!?]/)[0];
      const reserved = /\breservei (?:o )?seu horario\b/.test(statement) &&
        date.test(statement) && time.test(statement);
      const booked = /\b(?:sua )?consulta (?:foi |esta )?(?:agendada|confirmada|marcada)[.! ]*$/.test(text);
      if ((text.match(/\b\d{1,2}(?:h\d{0,2}|:\d\d)\b/g) || []).some(t => !time.test(t)) ||
          (text.match(/\b\d{1,2}\/\d{1,2}\b/g) || []).some(d => !date.test(d))) return false;
      if ((reserved || (booked && (slot || explicitSlot))) &&
          !/\b(nao|ainda|se|mas|talvez|ou|aguardando|pendente|provisori\w*)\b/.test(text.split("?")[0]) &&
          !/\b(?:agendada|confirmada|marcada)\s*\?/.test(text)) confirmed = m.at;
    }
  }
  return Boolean(confirmed);
}

// Uma opção na fila ou um primeiro nome coincidente nunca bastam.
function identificarVinculoConsulta_(source, event) {
  const start = event.getStartTime();
  const created = event.getDateCreated();
  const normalize = normalizarTextoLembretesConsultas_;
  const time = formatarDataLembretesConsultas_(start, "HH:mm");
  const title = normalize(event.getTitle()).replace(/\s+/g, " ");
  const match = title.match(/^(\d\d?:\d\d) consulta nova ([a-z'-]+(?: [a-z'-]+)*)$/);
  if (!match || match[1].padStart(5, "0") !== time || !event.getId() ||
      event.isRecurringEvent() || ![3600000,5400000].includes(event.getEndTime() - start) ||
      !Number.isFinite(created.getTime()) || created > source.now ||
      start <= source.now || created >= start || start - created > 90 * 86400000 ||
      event.getLastUpdated() - created > 60000 ||
      String(event.getDescription() || "").trim() || String(event.getLocation() || "").trim()) return null;
  const normalizePhone = normalizarTelefoneLembretesConsultas_;
  const candidates = source.leads.filter(function (lead) {
    const [id, number, doctor, name, status, blocked, date, hour, professional, room, result, row] = lead;
    const patient = validarDadosPacienteLembreteConsulta_({ phone: number, name });
    if (!opportunityIdValidoConsulta_(id) || !patient.ok || doctor !== "amanda" ||
        !/^[a-z'-]+(?: [a-z'-]+)*$/.test(normalize(name)) ||
        ![normalize(name), normalize(patient.firstName)].includes(match[2]) ||
        !statusPermiteLembreteConsulta_(status) || !/^(false|falso|nao|0)$/.test(normalize(blocked)) ||
        (date && extrairDataLembretesConsultas_(date) !== formatarDataLembretesConsultas_(start, "yyyy-MM-dd")) ||
        (hour && extrairHorarioLembretesConsultas_(hour) !== time) ||
        (professional && !/^(?:dra\.? )?amanda$/.test(normalize(professional))) ||
        (room && room !== "Sala 1") || (result && !statusPermiteLembreteConsulta_(result))) return false;
    if (source.leads.filter(l => l[0] === id || normalizePhone(l[1]) === patient.phone).length !== 1) return false;
    const records = source.crm.filter(r => r[0] === id || normalizePhone(r[1]) === patient.phone);
    if (records.length !== 1) return false;
    const r = records[0];
    return r[0] === id && normalizePhone(r[1]) === patient.phone && r[2] === doctor &&
      r[3] === CONSULTAS_SYNC_CONFIG.leadSheetNames[0] && Number(r[4]) === row && r[5] === "open" &&
      statusPermiteLembreteConsulta_(r[6]) && conversaConfirmaVinculoConsulta_(source, lead, start, created);
  });
  if (candidates.length !== 1) return null;
  const [opportunityId, number, , name] = candidates[0];
  return { opportunityId, phone: normalizePhone(number), name, start, durationMinutes:(event.getEndTime()-start)/60000, eventId: event.getId() };
}

// O chamador detém o mesmo lock do disparador. Não reutilizar linha anterior:
// cancelamentos, tentativas, remarcações e recibos existentes são preservados.
function vincularEventoExistenteConsulta_(sheet, candidate, calendarId) {
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const c = mapearColunasLembretesConsultas_(headers);
  const opp = headers.indexOf(CONSULTAS_SYNC_HEADERS.opportunityId);
  if (opp < 0 || values.slice(1).some(row =>
    row[opp] === candidate.opportunityId ||
    normalizarTelefoneLembretesConsultas_(row[c.phone]) === candidate.phone ||
    normalizarIdEventoConsulta_(row[c.calendarEventId]) === normalizarIdEventoConsulta_(candidate.eventId) ||
    combinarDataHorarioLembretesConsultas_(row[c.date], row[c.time])?.getTime() === candidate.start.getTime()
  )) return false;
  const fields = {
    id: "vinculo-liv-" + Utilities.getUuid(),
    opportunityId: candidate.opportunityId, phone: candidate.phone, name: candidate.name,
    professional: "Dra. Amanda", room: "Sala 1", consultationType: "Primeira consulta",
    location: "Clínica LIV", scheduledDate: formatarDataLembretesConsultas_(candidate.start, "dd/MM/yyyy"),
    scheduledTime: formatarDataLembretesConsultas_(candidate.start, "HH:mm"),
    durationMinutes: candidate.durationMinutes || 60, status: "Agendada", calendarId, calendarEventId: candidate.eventId,
    calendarSyncStatus: "Sincronizado",
  };
  const row = headers.map(() => "");
  for (const key of Object.keys(fields)) {
    const header = CONSULTAS_SYNC_HEADERS[key];
    const index = headers.indexOf(header);
    if (index < 0 || headers.lastIndexOf(header) !== index) throw new Error("invalid_header");
    row[index] = fields[key];
  }
  row[c.monitoredAppointment] = formatarDataLembretesConsultas_(candidate.start, "yyyy-MM-dd HH:mm");
  sheet.appendRow(row);
  SpreadsheetApp.flush();
  return true;
}
