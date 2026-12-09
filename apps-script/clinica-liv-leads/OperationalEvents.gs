const OPERATIONAL_EVENT_HEADERS = Object.freeze([
  "Event ID",
  "Parent Event ID",
  "Opportunity ID",
  "Tipo",
  "Autoria",
  "Data e hora",
  "Resultado",
  "Criado em",
  "Decision ID",
  "Profissional",
  "Relação",
  "Etapa da jornada",
  "Rota",
  "Motivo da decisão",
  "Reply code",
  "Risco",
  "Resultado do gate",
  "Motivo do gate",
  "Versão da política",
  "Versão do prompt",
  "Snapshot de conhecimento",
  "Modelo",
  "Follow-up ID",
  "Latência ms",
  "Responsável da revisão",
  "Situação da sugestão",
]);

const OPERATIONAL_EVENT_TYPES = Object.freeze([
  "automatic_reply_sent",
  "outbound_reply_blocked",
  "knowledge_catalog_truncated",
  "human_reply_sent",
  "human_handoff_queued",
  "automation_paused",
  "processing_closed",
]);

const OPERATIONAL_RELATIONSHIP_STATES = Object.freeze([
  "new_lead",
  "engaged_lead",
  "known_patient",
  "appointment_scheduled",
  "consultation_completed",
  "surgical_planning",
  "active_postop",
  "former_patient",
  "unknown",
]);

const OPERATIONAL_JOURNEY_PHASES = Object.freeze([
  "initial_contact",
  "qualification",
  "appointment",
  "consultation",
  "decision",
  "procedure",
  "post_procedure",
  "relationship",
  "unknown",
]);

function codigoTecnicoEventoOperacional_(value, maxLength) {
  const text = String(value || "").trim();
  const limit = Number(maxLength) || 120;
  return /^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(text)
    ? text.slice(0, limit)
    : "";
}

function enumEventoOperacional_(value, allowed, fallback) {
  const normalized = String(value || "").trim().toLowerCase();
  return allowed.indexOf(normalized) >= 0
    ? normalized
    : fallback || "";
}

function latenciaEventoOperacional_(value) {
  const latency = Number(value);
  return Number.isFinite(latency) && latency >= 0 && latency <= 86400000
    ? Math.round(latency)
    : "";
}

const BOT_SLA_SUMMARY_SHEET = "_BOT_METRICAS";
const BOT_SLA_START_HOUR = 8;
const BOT_SLA_END_HOUR = 20;
const BOT_SLA_SUMMARY_HEADERS = Object.freeze([
  "Atualizado em",
  "Período (dias)",
  "Entradas inbound elegíveis",
  "Respostas mensuráveis",
  "Cobertura da primeira resposta",
  "Primeiras respostas automáticas",
  "Primeiras respostas humanas",
  "Mediana da primeira resposta (min úteis)",
  "P95 da primeira resposta (min úteis)",
  "Handoffs no período",
  "Pausas no período",
  "Fechamentos no período",
  "Janela do SLA",
  "Regra",
  "Entradas com rota válida",
  "Rotas pendentes",
  "Rotas inválidas",
  "Entradas não lead excluídas",
  "Cobertura de rota válida",
  "Gate cobertura SLA >=95%",
  "Gate rota válida >=99%",
  "P0/P1 vencidos",
  "Gate P0/P1",
  "Gate operacional",
  "Respostas anteriores ao inbound excluídas",
  "Respostas futuras excluídas",
  "Intervalos inválidos excluídos",
  "Entradas com data inválida excluídas",
]);

const BOT_SLA_VALID_ROUTE_STATUSES = Object.freeze([
  "resolved",
  "resolved_by_acquisition",
  "resolved_by_open_opportunity",
]);

function obterOuCriarEventosOperacionais_(spreadsheet) {
  let sheet = spreadsheet.getSheetByName(CONFIG.operationalEventSheetName);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(CONFIG.operationalEventSheetName);
    sheet.setFrozenRows(1);
    sheet.hideSheet();
  }
  garantirCabecalhosAditivos_(sheet, OPERATIONAL_EVENT_HEADERS);
  sheet
    .getRange(1, 1, 1, OPERATIONAL_EVENT_HEADERS.length)
    .setValues([[...OPERATIONAL_EVENT_HEADERS]]);
  return sheet;
}

function normalizarEventoOperacional_(input) {
  const eventId = boundedText_(input && input.eventId, 220);
  const parentEventId = boundedText_(input && input.parentEventId, 220);
  const type = boundedText_(input && input.type, 80);
  const source = boundedText_(input && input.source, 80);
  const outcome = boundedText_(input && input.outcome, 120);
  const at = new Date(input && input.at || Date.now());
  if (!eventId) return { ok: false, reason: "event_id_required" };
  if (OPERATIONAL_EVENT_TYPES.indexOf(type) < 0) {
    return { ok: false, reason: "invalid_operational_event_type" };
  }
  if (!source) return { ok: false, reason: "source_required" };
  if (Number.isNaN(at.getTime())) {
    return { ok: false, reason: "invalid_operational_event_date" };
  }
  return {
    ok: true,
    eventId,
    parentEventId,
    opportunityId: boundedText_(input && input.opportunityId, 120),
    phone: normalizePhone_(input && input.phone),
    professional: boundedText_(input && input.professional, 80),
    type,
    source,
    at,
    outcome,
    decisionId:
      codigoTecnicoEventoOperacional_(input && input.decisionId, 220) ||
      codigoTecnicoEventoOperacional_(eventId, 220),
    relationship: enumEventoOperacional_(
      input && input.relationship,
      OPERATIONAL_RELATIONSHIP_STATES,
      "unknown",
    ),
    journeyPhase: enumEventoOperacional_(
      input && input.journeyPhase,
      OPERATIONAL_JOURNEY_PHASES,
      "unknown",
    ),
    route: codigoTecnicoEventoOperacional_(input && input.route, 80),
    decisionReason: codigoTecnicoEventoOperacional_(
      input && input.decisionReason,
      120,
    ),
    replyCode: codigoTecnicoEventoOperacional_(input && input.replyCode, 100),
    risk: enumEventoOperacional_(
      input && input.risk,
      ["low", "medium", "high", "unknown"],
      "unknown",
    ),
    gateResult: enumEventoOperacional_(
      input && input.gateResult,
      ["passed", "blocked", "review", "not_applicable", "unknown"],
      "unknown",
    ),
    gateReason: codigoTecnicoEventoOperacional_(
      input && input.gateReason,
      120,
    ),
    policyVersion: codigoTecnicoEventoOperacional_(
      input && input.policyVersion,
      100,
    ),
    promptVersion: codigoTecnicoEventoOperacional_(
      input && input.promptVersion,
      100,
    ),
    knowledgeSnapshot: codigoTecnicoEventoOperacional_(
      input && input.knowledgeSnapshot,
      100,
    ),
    model: codigoTecnicoEventoOperacional_(input && input.model, 100),
    followupId: codigoTecnicoEventoOperacional_(
      input && input.followupId,
      220,
    ),
    latencyMs: latenciaEventoOperacional_(input && input.latencyMs),
    reviewOwner: enumEventoOperacional_(
      input && input.reviewOwner,
      ["amanda_team", "daniel_team", "clinic_team", "external_admin", "none"],
      "none",
    ),
    suggestionStatus: enumEventoOperacional_(
      input && input.suggestionStatus,
      ["ready_for_human_review", "ready_in_context", "none_safe", "not_applicable"],
      "not_applicable",
    ),
  };
}

function resolverOportunidadeEventoOperacional_(spreadsheet, event) {
  if (event.type === "outbound_reply_blocked" || event.type === "knowledge_catalog_truncated") {
    // A first inquiry may have no assigned opportunity. Its exact inbound ID
    // still identifies the turn, even if this phone has several opportunities.
    const inbound = spreadsheet.getSheetByName(CONFIG.eventSheetName);
    if (!event.parentEventId || !inbound || inbound.getLastRow() < 2) {
      return { ok: false, reason: "inbound_event_required" };
    }
    const parent = inbound.getRange(2, 2, inbound.getLastRow() - 1, 1)
      .createTextFinder(event.parentEventId).matchEntireCell(true).matchCase(true).findNext();
    if (!parent) return { ok: false, reason: "inbound_event_required" };
    const [opportunityId, professional] = inbound.getRange(parent.getRow(), 7, 1, 2).getDisplayValues()[0];
    if (event.opportunityId && opportunityId && event.opportunityId !== opportunityId) {
      return { ok: false, reason: "opportunity_conflict" };
    }
    return { ok: true, opportunityId, professional };
  }
  if (event.opportunityId) {
    const resolution = resolverOportunidadeCanonica_(spreadsheet, {
      opportunityId: event.opportunityId,
    });
    return resolution.ok
      ? {
          ok: true,
          opportunityId: String(resolution.found.values[0] || ""),
          professional: normalizarProfissionalOportunidade_(
            resolution.found.values[3],
          ),
        }
      : resolution;
  }
  const context = localizarContextoRotaUnicoPorTelefone_(
    spreadsheet,
    event.phone,
  );
  if (!context) return { ok: false, reason: "opportunity_identity_required" };
  if (
    event.professional &&
    normalizarProfissionalOportunidade_(event.professional) !==
      context.professional
  ) {
    return { ok: false, reason: "professional_conflict" };
  }
  return {
    ok: true,
    opportunityId: context.opportunityId,
    professional: context.professional,
  };
}

function registrarEventoOperacionalInterno_(spreadsheet, input) {
  const event = normalizarEventoOperacional_(input || {});
  if (!event.ok) return event;
  const identity = resolverOportunidadeEventoOperacional_(
    spreadsheet,
    event,
  );
  if (!identity.ok) return identity;
  const sheet = obterOuCriarEventosOperacionais_(spreadsheet);
  const duplicateKey = event.eventId + "|" + event.type;
  if (sheet.getLastRow() >= 2) {
    const duplicate = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, 4)
      .getDisplayValues()
      .some(function sameEvent(row) {
        return String(row[0] || "") + "|" + String(row[3] || "") ===
          duplicateKey;
      });
    if (duplicate) {
      return {
        ok: true,
        created: false,
        duplicate: true,
        opportunityId: identity.opportunityId,
      };
    }
  }
  sheet.appendRow([
    event.eventId,
    event.parentEventId,
    identity.opportunityId,
    event.type,
    event.source,
    event.at,
    event.outcome,
    new Date(),
    event.decisionId,
    codigoTecnicoEventoOperacional_(identity.professional, 80),
    event.relationship,
    event.journeyPhase,
    event.route,
    event.decisionReason,
    event.replyCode,
    event.risk,
    event.gateResult,
    event.gateReason,
    event.policyVersion,
    event.promptVersion,
    event.knowledgeSnapshot,
    event.model,
    event.followupId,
    event.latencyMs,
    event.reviewOwner,
    event.suggestionStatus,
  ]);
  return {
    ok: true,
    created: true,
    duplicate: false,
    opportunityId: identity.opportunityId,
  };
}

function registrarEventoOperacional_(input) {
  const spreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  return registrarEventoOperacionalInterno_(spreadsheet, input);
}

function encontrarUltimoEventoEntradaOportunidade_(
  spreadsheet,
  opportunityId,
  before,
) {
  const sheet = spreadsheet.getSheetByName(CONFIG.eventSheetName);
  if (!sheet || sheet.getLastRow() < 2 || !opportunityId) return "";
  const limit = before instanceof Date ? before.getTime() : Date.now();
  const rows = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 9)
    .getValues();
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    const row = rows[index];
    const at = parseDataEventoOperacional_(row[3]);
    if (
      String(row[6] || "") === String(opportunityId) &&
      at &&
      at.getTime() <= limit
    ) {
      return String(row[1] || "");
    }
  }
  return "";
}

function parseDataEventoOperacional_(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  const text = String(value || "").trim();
  const brazilian = text.match(
    /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/,
  );
  if (brazilian) {
    const parsed = new Date(
      Number(brazilian[3]),
      Number(brazilian[2]) - 1,
      Number(brazilian[1]),
      Number(brazilian[4]),
      Number(brazilian[5]),
      Number(brazilian[6] || 0),
    );
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function percentileOperacional_(values, percentile) {
  if (!values.length) return null;
  const sorted = values.slice().sort(function ascending(left, right) {
    return left - right;
  });
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(sorted.length * percentile) - 1),
  );
  return sorted[index];
}

function minutosUteisSlaOperacional_(startedAt, finishedAt) {
  const start = parseDataEventoOperacional_(startedAt);
  const finish = parseDataEventoOperacional_(finishedAt);
  if (!start || !finish || finish.getTime() < start.getTime()) return null;
  if (finish.getTime() === start.getTime()) return 0;

  let totalMinutes = 0;
  const cursor = new Date(start.getTime());
  cursor.setHours(0, 0, 0, 0);
  const finalDay = new Date(finish.getTime());
  finalDay.setHours(0, 0, 0, 0);

  while (cursor.getTime() <= finalDay.getTime()) {
    const windowStart = new Date(cursor.getTime());
    windowStart.setHours(BOT_SLA_START_HOUR, 0, 0, 0);
    const windowEnd = new Date(cursor.getTime());
    windowEnd.setHours(BOT_SLA_END_HOUR, 0, 0, 0);
    const overlapStart = Math.max(start.getTime(), windowStart.getTime());
    const overlapEnd = Math.min(finish.getTime(), windowEnd.getTime());
    if (overlapEnd > overlapStart) {
      totalMinutes += (overlapEnd - overlapStart) / 60000;
    }
    cursor.setDate(cursor.getDate() + 1);
  }
  return totalMinutes;
}

function classificarRotaInboundSla_(row) {
  const result = String(row && row[5] || "").trim().toLowerCase();
  const opportunityId = String(row && row[6] || "").trim();
  const professional = String(row && row[7] || "").trim().toLowerCase();
  const routeStatus = String(row && row[8] || "").trim().toLowerCase();
  if (routeStatus === "nonlead" || result === "nonlead") return "nonlead";
  if (routeStatus === "pending" || result === "route_pending") return "pending";
  if (
    opportunityId &&
    ["amanda", "daniel"].includes(professional) &&
    BOT_SLA_VALID_ROUTE_STATUSES.includes(routeStatus)
  ) return "valid";
  return "invalid";
}

function gateCompostoSla_(states) {
  if (states.some(function failed(state) { return state === false; })) {
    return false;
  }
  return states.every(function passed(state) { return state === true; })
    ? true
    : null;
}

function rotuloGateSla_(value) {
  return value === true ? "APROVADO" : value === false ? "REPROVADO" : "N/D";
}

function valorMetricaSla_(value) {
  return value === null || value === undefined ||
    (typeof value === "number" && !Number.isFinite(value))
    ? "N/D"
    : value;
}

function auditarSlaOperacionalInterno_(spreadsheet, options) {
  const config = options && typeof options === "object" ? options : {};
  const now = parseDataEventoOperacional_(config.now) || new Date();
  const parsedDays = Number(config.periodDays);
  const periodDays = Number.isFinite(parsedDays) && parsedDays >= 1
    ? Math.min(90, Math.floor(parsedDays))
    : 7;
  const cutoff = new Date(now.getTime() - periodDays * 24 * 60 * 60 * 1000);
  const inboundSheet = spreadsheet.getSheetByName(CONFIG.eventSheetName);
  const operationalSheet = spreadsheet.getSheetByName(
    CONFIG.operationalEventSheetName,
  );
  const result = {
    ok: true,
    inboundEvents: 0,
    validRouteEvents: 0,
    pendingRouteEvents: 0,
    invalidRouteEvents: 0,
    excludedNonLeadEvents: 0,
    invalidInboundDates: 0,
    routeCoverage: null,
    measurableResponses: 0,
    coverage: null,
    automaticResponses: 0,
    humanResponses: 0,
    medianMinutes: null,
    p95Minutes: null,
    handoffs: 0,
    pauses: 0,
    closures: 0,
    preInboundResponsesExcluded: 0,
    futureResponsesExcluded: 0,
    invalidResponseIntervals: 0,
    responseCoverageGate: null,
    routeCoverageGate: null,
    overdueP0P1: Number.isInteger(config.overdueP0P1) &&
      config.overdueP0P1 >= 0
      ? config.overdueP0P1
      : null,
    overdueP0P1Gate: null,
    operationalGate: null,
    periodDays,
    slaWindow: `${BOT_SLA_START_HOUR}:00-${BOT_SLA_END_HOUR}:00`,
  };
  result.overdueP0P1Gate = result.overdueP0P1 === null
    ? null
    : result.overdueP0P1 === 0;
  if (!inboundSheet || inboundSheet.getLastRow() < 2) {
    result.operationalGate = gateCompostoSla_([
      result.responseCoverageGate,
      result.routeCoverageGate,
      result.overdueP0P1Gate,
    ]);
    return result;
  }
  const inbound = {};
  inboundSheet
    .getRange(2, 1, inboundSheet.getLastRow() - 1, 9)
    .getValues()
    .forEach(function indexInbound(row) {
      const eventId = String(row[1] || "");
      const opportunityId = String(row[6] || "");
      const at = parseDataEventoOperacional_(row[3]);
      if (!eventId) return;
      if (!at) {
        result.invalidInboundDates += 1;
        return;
      }
      if (at.getTime() < cutoff.getTime() || at.getTime() > now.getTime()) {
        return;
      }
      const route = classificarRotaInboundSla_(row);
      if (route === "nonlead") {
        result.excludedNonLeadEvents += 1;
        return;
      }
      inbound[eventId] = { opportunityId, at, route };
    });
  result.inboundEvents = Object.keys(inbound).length;
  Object.keys(inbound).forEach(function countRoute(eventId) {
    const route = inbound[eventId].route;
    if (route === "valid") result.validRouteEvents += 1;
    else if (route === "pending") result.pendingRouteEvents += 1;
    else result.invalidRouteEvents += 1;
  });
  result.routeCoverage = result.inboundEvents
    ? result.validRouteEvents / result.inboundEvents
    : null;
  result.routeCoverageGate = result.routeCoverage === null
    ? null
    : result.routeCoverage >= 0.99;
  if (!operationalSheet) {
    result.coverage = null;
    result.responseCoverageGate = null;
    result.operationalGate = gateCompostoSla_([
      result.responseCoverageGate,
      result.routeCoverageGate,
      result.overdueP0P1Gate,
    ]);
    return result;
  }
  if (operationalSheet.getLastRow() < 2) {
    result.coverage = result.inboundEvents ? 0 : null;
    result.responseCoverageGate = result.coverage === null
      ? null
      : result.coverage >= 0.95;
    result.operationalGate = gateCompostoSla_([
      result.responseCoverageGate,
      result.routeCoverageGate,
      result.overdueP0P1Gate,
    ]);
    return result;
  }
  const firstResponse = {};
  operationalSheet
    .getRange(
      2,
      1,
      operationalSheet.getLastRow() - 1,
      OPERATIONAL_EVENT_HEADERS.length,
    )
    .getValues()
    .forEach(function inspectEvent(row) {
      const parentEventId = String(row[1] || "");
      const type = String(row[3] || "");
      const at = parseDataEventoOperacional_(row[5]);
      const inPeriod = at &&
        at.getTime() >= cutoff.getTime() &&
        at.getTime() <= now.getTime();
      if (inPeriod && type === "human_handoff_queued") result.handoffs += 1;
      if (inPeriod && type === "automation_paused") result.pauses += 1;
      if (inPeriod && type === "processing_closed") result.closures += 1;
      if (
        !inbound[parentEventId] ||
        !["automatic_reply_sent", "human_reply_sent"].includes(type)
      ) return;
      if (!at) {
        result.invalidResponseIntervals += 1;
        return;
      }
      if (at.getTime() > now.getTime()) {
        result.futureResponsesExcluded += 1;
        return;
      }
      if (at.getTime() < inbound[parentEventId].at.getTime()) {
        result.preInboundResponsesExcluded += 1;
        return;
      }
      const responseOpportunityId = String(row[2] || "").trim();
      if (
        responseOpportunityId &&
        inbound[parentEventId].opportunityId &&
        responseOpportunityId !== inbound[parentEventId].opportunityId
      ) {
        result.invalidResponseIntervals += 1;
        return;
      }
      const latency = minutosUteisSlaOperacional_(
        inbound[parentEventId].at,
        at,
      );
      if (latency === null) {
        result.invalidResponseIntervals += 1;
        return;
      }
      if (
        !firstResponse[parentEventId] ||
        at < firstResponse[parentEventId].at
      ) {
        firstResponse[parentEventId] = { at, latency, type };
      }
    });
  const responses = Object.keys(firstResponse).map(function response(key) {
    return firstResponse[key];
  });
  result.measurableResponses = responses.length;
  result.coverage = result.inboundEvents
    ? responses.length / result.inboundEvents
    : null;
  result.responseCoverageGate = result.coverage === null
    ? null
    : result.coverage >= 0.95;
  result.automaticResponses = responses.filter(function automatic(response) {
    return response.type === "automatic_reply_sent";
  }).length;
  result.humanResponses = responses.length - result.automaticResponses;
  const latencies = responses.map(function latency(response) {
    return response.latency;
  });
  result.medianMinutes = percentileOperacional_(latencies, 0.5);
  result.p95Minutes = percentileOperacional_(latencies, 0.95);
  result.operationalGate = gateCompostoSla_([
    result.responseCoverageGate,
    result.routeCoverageGate,
    result.overdueP0P1Gate,
  ]);
  return result;
}

function auditarSlaOperacional(options) {
  const spreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  return auditarSlaOperacionalInterno_(spreadsheet, options || {});
}

function obterOuCriarResumoSlaOperacional_(spreadsheet) {
  let sheet = spreadsheet.getSheetByName(BOT_SLA_SUMMARY_SHEET);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(BOT_SLA_SUMMARY_SHEET);
    sheet.setFrozenRows(1);
    sheet.hideSheet();
  }
  if (sheet.getMaxColumns() < BOT_SLA_SUMMARY_HEADERS.length) {
    sheet.insertColumnsAfter(
      sheet.getMaxColumns(),
      BOT_SLA_SUMMARY_HEADERS.length - sheet.getMaxColumns(),
    );
  }
  sheet
    .getRange(1, 1, 1, BOT_SLA_SUMMARY_HEADERS.length)
    .setValues([[...BOT_SLA_SUMMARY_HEADERS]]);
  return sheet;
}

function atualizarResumoSlaOperacionalInterno_(spreadsheet, options) {
  const audit = auditarSlaOperacionalInterno_(spreadsheet, options || {});
  const sheet = obterOuCriarResumoSlaOperacional_(spreadsheet);
  sheet.getRange(2, 1, 1, BOT_SLA_SUMMARY_HEADERS.length).setValues([[
    new Date(),
    audit.periodDays,
    audit.inboundEvents,
    audit.measurableResponses,
    valorMetricaSla_(audit.coverage),
    audit.automaticResponses,
    audit.humanResponses,
    valorMetricaSla_(audit.medianMinutes),
    valorMetricaSla_(audit.p95Minutes),
    audit.handoffs,
    audit.pauses,
    audit.closures,
    audit.slaWindow,
    "Denominador: inbound elegível, incluindo rota pendente e excluindo nonlead; intervalos inválidos são N/D; gates SLA >=95%, rota >=99% e P0/P1 vencidos = 0",
    audit.validRouteEvents,
    audit.pendingRouteEvents,
    audit.invalidRouteEvents,
    audit.excludedNonLeadEvents,
    valorMetricaSla_(audit.routeCoverage),
    rotuloGateSla_(audit.responseCoverageGate),
    rotuloGateSla_(audit.routeCoverageGate),
    valorMetricaSla_(audit.overdueP0P1),
    rotuloGateSla_(audit.overdueP0P1Gate),
    rotuloGateSla_(audit.operationalGate),
    audit.preInboundResponsesExcluded,
    audit.futureResponsesExcluded,
    audit.invalidResponseIntervals,
    audit.invalidInboundDates,
  ]]);
  return audit;
}

function atualizarResumoSlaOperacional(periodDays, overdueP0P1) {
  const spreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  return atualizarResumoSlaOperacionalInterno_(spreadsheet, {
    periodDays: periodDays || 7,
    overdueP0P1,
    now: new Date(),
  });
}

/** Uma semana fechada. O chamador fornece os limites locais e o catálogo de códigos aprovados. */
function agregarQualidadeSemanal_(entradas, eventos, inicio, fim, catalogo, candidatos) {
  if (!(inicio < fim)) throw new Error("Intervalo semanal inválido");
  const ausente = "sem_registro";
  const grupos = new Map();
  const turnos = new Map();
  const vistos = new Set();
  let invalidas = 0;
  let buscasTruncadas = 0;

  function codigo(campo, valor) {
    return (catalogo[campo] || []).includes(valor) ? valor : ausente;
  }
  function incrementar(contagens, chave) {
    contagens[chave] = (contagens[chave] || 0) + 1;
  }
  function criarGrupo() {
    return { entradas: 0, vinculadas: 0, automaticas: 0, rotas: Object.create(null),
      taxas: Object.create(null), revisoes: Object.create(null), bloqueios: Object.create(null),
      sugestoes: Object.create(null), latencias: Object.create(null) };
  }
  for (const linha of entradas) {
    const data = parseDataEventoOperacional_(linha[3]);
    if (!data || !linha[1]) { invalidas++; continue; }
    if (data < inicio || data >= fim || classificarRotaInboundSla_(linha) === "nonlead") continue;
    if (!turnos.has(linha[1])) turnos.set(linha[1], { data, oportunidade: linha[6], eventos: [] });
  }
  for (const linha of eventos) {
    if (linha[3] === "knowledge_catalog_truncated") {
      const data = parseDataEventoOperacional_(linha[5]);
      const chave = JSON.stringify([linha[0], linha[3]]);
      if (data && data >= inicio && data < fim && linha[0] && linha[1] && !vistos.has(chave)) {
        vistos.add(chave);
        buscasTruncadas++;
      }
      continue;
    }
    const turno = turnos.get(linha[1]);
    if (!turno) continue;
    const data = parseDataEventoOperacional_(linha[5]);
    if (!data || data < turno.data || !linha[0] || !OPERATIONAL_EVENT_TYPES.includes(linha[3]) ||
        (linha[2] && turno.oportunidade && linha[2] !== turno.oportunidade)) { invalidas++; continue; }
    const chaveEvento = JSON.stringify([linha[0], linha[3]]);
    if (data >= fim || vistos.has(chaveEvento)) continue;
    vistos.add(chaveEvento);
    turno.eventos.push({ data, linha });
  }
  function grupoDaPolitica(linha) {
    const versao = /^\d{4}-\d{2}-\d{2}\.\d{1,3}$/.test(linha[18]) ? linha[18] : ausente;
    if (!grupos.has(versao)) grupos.set(versao, criarGrupo());
    return grupos.get(versao);
  }
  for (const turno of turnos.values()) {
    const linhas = turno.eventos.sort((a,b) => a.data-b.data || String(a.linha[0]).localeCompare(String(b.linha[0]))).map(e => e.linha);
    const desfecho = linhas.find(l => l[3] !== "outbound_reply_blocked" && (l[12] || l[18]));
    const decisao = desfecho || linhas.find(l => l[18]) || [];
    const g = grupoDaPolitica(decisao);
    g.entradas++;
    if (linhas.length) g.vinculadas++;
    const auto = linhas.some(l => l[3] === "automatic_reply_sent");
    if (auto) {
      g.automaticas++;
      if (candidatos) {
        for (const linha of linhas) {
          if (linha[3] === "automatic_reply_sent" && /^evt_[A-Za-z0-9_-]{8,180}$/.test(linha[8])) candidatos.add(linha[8]);
        }
      }
    }
    const rota = codigo("rotas", desfecho && desfecho[12]);
    incrementar(g.rotas, rota);
    const etapa = enumEventoOperacional_(decisao[11], OPERATIONAL_JOURNEY_PHASES, ausente);
    const familia = codigo("familias", String(decisao[14] || "").split("-")[0]);
    const chave = familia + "/" + etapa;
    const taxa = g.taxas[chave] || (g.taxas[chave] = { entradas: 0, automaticas: 0 });
    taxa.entradas++;
    if (auto) taxa.automaticas++;
    const ms = decisao[23];
    if (typeof ms === "number" && Number.isFinite(ms) && ms >= 0 && ms <= 86400000) {
      (g.latencias[rota] || (g.latencias[rota] = [])).push(ms);
    }
    const revisoes = new Map(), bloqueios = new Map();
    for (const l of linhas) {
      if (!l[8]) continue;
      if (l[3] !== "outbound_reply_blocked" && l[12] === "human_review") revisoes.set(l[8], l);
      if (l[16] === "blocked") bloqueios.set(l[8], l);
    }
    for (const l of revisoes.values()) {
      incrementar(g.revisoes, codigo("motivos", l[13]));
      incrementar(g.sugestoes, codigo("situacoes", l[25]));
    }
    for (const l of bloqueios.values()) incrementar(grupoDaPolitica(l).bloqueios, codigo("motivosGate", l[17]));
  }
  function ranking(obj) {
    return Object.entries(obj).sort((a,b) => b[1]-a[1] || a[0].localeCompare(b[0])).slice(0,15);
  }
  for (const g of grupos.values()) {
    for (const [rota, valores] of Object.entries(g.latencias)) {
      valores.sort((a,b) => a-b);
      const meio = Math.floor(valores.length / 2);
      g.latencias[rota] = { n: valores.length, mediana: (valores[meio] + valores[Math.floor((valores.length-1)/2)])/2,
        p95: percentileOperacional_(valores, 0.95) };
    }
    g.revisoes = ranking(g.revisoes);
    g.bloqueios = ranking(g.bloqueios);
    for (const taxa of Object.values(g.taxas)) taxa.fracao = taxa.automaticas / taxa.entradas;
  }
  return { entradas: turnos.size, invalidas, buscasTruncadas, versoes: Object.fromEntries(grupos) };
}

function auditarQualidadeSemanalBruna(segundaFeira) {
  return lerQualidadeSemanalBruna_(SpreadsheetApp.openById(CONFIG.spreadsheetId), segundaFeira);
}

function lerQualidadeSemanalBruna_(planilha, segundaFeira, candidatos) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(segundaFeira)) throw new Error("Informe a segunda-feira em AAAA-MM-DD");
  const inicio = new Date(segundaFeira + "T00:00:00-03:00");
  if (!Number.isFinite(inicio.getTime()) || inicio.getUTCDay() !== 1 ||
      inicio.toISOString().slice(0,10) !== segundaFeira) throw new Error("Segunda-feira inválida");
  const fim = new Date(inicio.getTime() + 7 * 86400000);
  if (fim > new Date()) throw new Error("Semana ainda aberta");
  function ler(nome, largura) {
    const aba = planilha.getSheetByName(nome);
    if (!aba) throw new Error("Fonte ausente: " + nome);
    return aba.getLastRow() < 2 ? [] : aba.getRange(2,1,aba.getLastRow()-1,largura).getValues();
  }
  const eventos = ler(CONFIG.operationalEventSheetName, OPERATIONAL_EVENT_HEADERS.length);
  for (const linha of eventos) {
    // O sufixo do digest pode conter texto derivado da conversa.
    if (String(linha[13]).startsWith("unknown_digest:")) linha[13] = "unknown_digest";
    if (String(linha[13]).startsWith("knowledge:")) linha[13] = "knowledge";
    if (String(linha[14]).startsWith("KB:")) linha[14] = "KB";
  }
  return agregarQualidadeSemanal_(ler(CONFIG.eventSheetName,9), eventos, inicio, fim, {
    rotas: ["standard_reply","human_review","daniel_greeting_and_alert","ignore"],
    familias: ["LIFTING","MARKETING","UNKNOWN","AMANDA","ORG","KB","ADMIN","DANIEL","OTOPLASTY","BLEF"],
    situacoes: ["ready_for_human_review","ready_in_context","none_safe","not_applicable"],
    motivosGate: [
      "completed","human_review_alert_queued","appointment_review_queued","unknown_review_alert_delivered",
      "reply_too_long","empty_reply","empty_semantic_reply","google_review_requires_approved_care",
      "internal_reference_exposure","contact_card_content","unresolved_placeholder","malformed_clinic_url",
      "duplicated_time","pending_human_commitment_acknowledged","conversation_action_blocks_reply",
      "patient_decision_pause","patient_closed_or_deferred","patient_answer_belongs_to_human_context",
      "planned_reply_restarts_context","reply_continuity_no_progress","substantially_repeated_reply","repeated_resource",
      "surgical_range_not_authorized","surgical_range_already_sent","surgical_range_procedure_mismatch",
      "unapproved_monetary_amount","mechanical_result_disclaimer","mechanical_safety_disclaimer",
      "internal_policy_disclosure","internal_review_disclosure","false_human_identity","generic_holding_reply",
      "consultation_credit_claim","tax_benefit_claim","reimbursement_promise","unapproved_payment_specifics",
      "internal_confirmation_language","unverified_appointment_confirmation","remote_diagnosis_or_indication",
      "medical_or_result_promise","menu_like_continuation","too_many_questions_for_context",
      "too_many_links_for_context","cta_not_allowed_for_context","cta_type_not_allowed_for_context",
      "mechanical_photo_disclaimer","incomplete_photo_safety_reply"
    ],
    motivos: ["unknown_digest","knowledge","known_procedure","known_patient_active_care","lifting_price_range_direct",
      "amanda_scheduling_without_procedure","price_without_confirmed_procedure","short_direct_initial_inquiry",
      "open_question_for_ai","unsupported_or_empty_message","official_instagram_request","consultation_information_request",
      "insurance_acceptance_request","pending_hospital_quote_followup","otoplasty_price_range_direct","cardiology_or_dr_daniel",
      "commercial_supplier","consultation_question_bundle","returning_patient_reconnection"]
  }, candidatos);
}

const QUALIDADE_SEMANAL_HEADERS = ["Semana", "Versão da política", "Métrica", "Grupo", "Valor"];
const AMOSTRA_SEMANAL_HEADERS = ["Decision ID da amostra", "Nota de 1 a 5", "Código da avaliação"];
const MOTIVOS_AVALIACAO_SEMANAL = ["adequada", "clareza", "tom", "contexto", "precisao", "seguranca"];

function linhasQualidadeSemanal_(semana, resumo) {
  const linhas = [];
  function incluir(versao, metrica, grupo, valor) {
    linhas.push([semana, versao, metrica, grupo, valor]);
  }
  incluir("", "entradas", "total", resumo.entradas);
  incluir("", "buscas_truncadas_registradas", "total", resumo.buscasTruncadas || 0);
  incluir("", "linhas_invalidas", "total", resumo.invalidas);
  for (const [versao, g] of Object.entries(resumo.versoes)) {
    for (const nome of ["entradas","vinculadas","automaticas"]) incluir(versao, nome, "total", g[nome]);
    for (const nome of ["rotas","sugestoes","revisoes","bloqueios"]) {
      const itens = Array.isArray(g[nome]) ? g[nome] : Object.entries(g[nome]);
      for (const [grupo, valor] of itens) incluir(versao, nome, grupo, valor);
    }
    for (const nome of ["taxas","latencias"]) {
      for (const [grupo, valores] of Object.entries(g[nome])) {
        for (const [medida, valor] of Object.entries(valores)) incluir(versao, nome+"_"+medida, grupo, valor);
      }
    }
  }
  return linhas;
}

function garantirLinhasQualidade_(aba, ultima) {
  if (ultima > aba.getMaxRows()) aba.insertRowsAfter(aba.getMaxRows(), ultima - aba.getMaxRows());
}

function atualizarQualidadeSemanalInterna_(planilha, segunda, resumo, candidatos) {
  // O prefixo mantém a chave semanal textual em qualquer locale da planilha.
  const semana = "semana_" + segunda;
  const nome = "_BOT_QUALIDADE_SEMANAL";
  let painel = planilha.getSheetByName(nome);
  if (!painel) {
    painel = planilha.insertSheet(nome);
    painel.getRange(1,1,1,5).setValues([QUALIDADE_SEMANAL_HEADERS]);
  }
  if (!painel.isSheetHidden()) painel.hideSheet();
  garantirCabecalhosAditivos_(painel, QUALIDADE_SEMANAL_HEADERS);
  const cabecalhos = painel.getRange(1,1,1,5).getDisplayValues()[0];
  if (!QUALIDADE_SEMANAL_HEADERS.every((h,i) => h === cabecalhos[i])) throw new Error("Cabeçalho inesperado no painel semanal");
  const tamanho = painel.getLastRow() - 1;
  const anteriores = tamanho ? painel.getRange(2,1,tamanho,5).getValues() : [];
  const amostra = new Set(anteriores.filter(l => l[0] === semana && l[2] === "amostra").map(l => l[3]));
  for (const id of Array.from(candidatos).sort()) {
    if (amostra.size >= 10) break;
    amostra.add(id);
  }
  const atuais = linhasQualidadeSemanal_(semana, resumo);
  for (const id of amostra) atuais.push([semana,"","amostra",id,1]);
  const resultado = anteriores.filter(l => l[0] && l[0] !== semana).concat(atuais);
  while (resultado.length < tamanho) resultado.push(["","","","",""]);
  garantirLinhasQualidade_(painel, resultado.length + 1);
  painel.getRange(2,1,resultado.length,5).setValues(resultado);

  const revisoes = obterPlanilhaRevisoesBot_(planilha);
  garantirCabecalhosAditivos_(revisoes, AMOSTRA_SEMANAL_HEADERS);
  const headers = revisoes.getRange(1,1,1,revisoes.getLastColumn()).getDisplayValues()[0];
  const [colId,colNota,colMotivo] = AMOSTRA_SEMANAL_HEADERS.map(h => headers.indexOf(h)+1);
  const n = revisoes.getLastRow()-1;
  const existentes = new Set(n ? revisoes.getRange(2,colId,n,1).getDisplayValues().map(l => l[0]) : []);
  const novas = Array.from(amostra).filter(id => !existentes.has(id));
  if (novas.length) {
    const primeira = revisoes.getLastRow()+1;
    garantirLinhasQualidade_(revisoes, primeira+novas.length-1);
    function validar(coluna, opcoes) {
      const regra = SpreadsheetApp.newDataValidation().requireValueInList(opcoes,true).setAllowInvalid(false).build();
      revisoes.getRange(primeira,coluna,novas.length,1).setDataValidation(regra);
    }
    validar(colNota, ["1","2","3","4","5"]);
    validar(colMotivo, MOTIVOS_AVALIACAO_SEMANAL);
    revisoes.getRange(primeira,colId,novas.length,1).setValues(novas.map(id => [id]));
  }
  return { semana: segunda, amostra: amostra.size, adicionadas: novas.length };
}

function atualizarQualidadeSemanalBruna(segunda) {
  if (!segunda) {
    const hoje = Utilities.formatDate(new Date(), "America/Sao_Paulo", "yyyy-MM-dd");
    const dia = new Date(hoje + "T12:00:00Z");
    dia.setUTCDate(dia.getUTCDate() - (dia.getUTCDay()+6)%7 - 7);
    segunda = dia.toISOString().slice(0,10);
  }
  const planilha = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const candidatos = new Set();
  const trava = LockService.getScriptLock();
  trava.waitLock(30000);
  try {
    const resumo = lerQualidadeSemanalBruna_(planilha, segunda, candidatos);
    return atualizarQualidadeSemanalInterna_(planilha, segunda, resumo, candidatos);
  } finally {
    try { SpreadsheetApp.flush(); } finally { trava.releaseLock(); }
  }
}
