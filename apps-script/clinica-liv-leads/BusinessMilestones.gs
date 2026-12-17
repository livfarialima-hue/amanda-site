const BUSINESS_MILESTONE_SHEET = "_OPORTUNIDADE_MARCOS";

const BUSINESS_MILESTONE_HEADERS = Object.freeze([
  "Event ID",
  "Opportunity ID",
  "Marco",
  "Data e hora",
  "Origem",
  "Confiança",
  "Estado",
  "Criado em",
]);

const BUSINESS_MILESTONE_TYPES = Object.freeze([
  "quote_sent",
  "accepted",
  "completed",
  "payment_confirmed",
]);

function normalizarMarcoOportunidade_(input) {
  const opportunityId = boundedText_(input && input.opportunityId, 120);
  const milestone = boundedText_(input && input.milestone, 80);
  const eventId = boundedText_(input && input.eventId, 220);
  const source = boundedText_(input && input.source, 80);
  const confidence = boundedText_(input && input.confidence, 20);
  const at = new Date(input && input.at || Date.now());
  if (!eventId) return { ok: false, reason: "event_id_required" };
  if (!opportunityId) {
    return { ok: false, reason: "opportunity_id_required" };
  }
  if (BUSINESS_MILESTONE_TYPES.indexOf(milestone) < 0) {
    return { ok: false, reason: "invalid_business_milestone" };
  }
  if (Number.isNaN(at.getTime())) {
    return { ok: false, reason: "invalid_business_milestone_date" };
  }
  return {
    ok: true,
    eventId,
    opportunityId,
    milestone,
    at,
    source: source || "unknown",
    confidence: ["high", "medium", "low"].includes(confidence)
      ? confidence
      : "low",
  };
}

function registrarMarcoOportunidade_(spreadsheet, input) {
  const milestone = normalizarMarcoOportunidade_(input || {});
  if (!milestone.ok) return milestone;
  const identity = resolverOportunidadeCanonica_(spreadsheet, {
    opportunityId: milestone.opportunityId,
  });
  if (!identity.ok) return identity;
  const sheet = getOrCreateLeadAuxiliarySheet_(
    spreadsheet,
    BUSINESS_MILESTONE_SHEET,
    BUSINESS_MILESTONE_HEADERS,
  );
  if (sheet.getLastRow() >= 2) {
    const duplicate = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, 1)
      .createTextFinder(milestone.eventId)
      .matchEntireCell(true)
      .findNext();
    if (duplicate) {
      return { ok: true, created: false, duplicate: true };
    }
    // A new classifier job is not a new sale. A later proposal/version must
    // be recorded through the explicit quote workflow, not inferred again.
    if (milestone.source === "whatsapp_classifier" && ["accepted","quote_sent"].includes(milestone.milestone)) {
      const recorded = sheet.getRange(2,2,sheet.getLastRow()-1,6).getValues().some(row =>
        row[0] === milestone.opportunityId && row[1] === milestone.milestone && row[5] === "recorded");
      if (recorded) return {ok:true,created:false,duplicate:true,reason:"already_recorded_for_opportunity"};
    }
  }
  sheet.appendRow([
    milestone.eventId,
    milestone.opportunityId,
    milestone.milestone,
    milestone.at,
    milestone.source,
    milestone.confidence,
    milestone.confidence === "low" ? "review_required" : "recorded",
    new Date(),
  ]);
  return { ok: true, created: true, duplicate: false };
}

// Administrative invalidation is an owner operation. It preserves the original
// event and all evidence columns; consumers already exclude the typed voided state.
function planejarInvalidacaoMarcoAuditada_(spreadsheet, input, preview) {
  if (!input || !/^opp_[A-Za-z0-9_-]{8,160}$/.test(String(input.opportunityId || "")) ||
      !String(input.eventId || "").trim() || String(input.eventId).length > 220 ||
      input.expectedMilestone !== "accepted" ||
      !["recorded", "review_required"].includes(input.expectedState) ||
      input.reasonCode !== "no_concrete_proposal_acceptance") {
    throw new Error("administrative_milestone_input_invalid");
  }
  const sheet = spreadsheet.getSheetByName(BUSINESS_MILESTONE_SHEET);
  if (!sheet || sheet.getLastRow() < 2) throw new Error("administrative_milestone_missing");
  const headers = sheet.getRange(1, 1, 1, BUSINESS_MILESTONE_HEADERS.length).getDisplayValues()[0];
  if (JSON.stringify(headers) !== JSON.stringify(BUSINESS_MILESTONE_HEADERS)) {
    throw new Error("administrative_milestone_schema_invalid");
  }
  const matches = [];
  sheet.getRange(2, 1, sheet.getLastRow() - 1, BUSINESS_MILESTONE_HEADERS.length)
    .getValues().forEach(function match(row, index) {
      if (row[0] === input.eventId) matches.push({ row: index + 2, values: row });
    });
  if (matches.length !== 1) throw new Error("administrative_milestone_not_unique");
  const target = matches[0];
  if (target.values[1] !== input.opportunityId || target.values[2] !== "accepted" ||
      target.values[6] !== input.expectedState) {
    throw new Error("administrative_milestone_precondition_failed");
  }
  const opportunities = linhasReconciliacaoAdministrativa_(spreadsheet,
    OPPORTUNITY_STORE_CONFIG.sheetName, OPPORTUNITY_HEADERS.length)
    .filter(function same(row) { return row[0] === input.opportunityId; });
  if (opportunities.length !== 1) throw new Error("administrative_milestone_identity_invalid");
  const stateHash = hashReconciliacaoAdministrativa_(target.values);
  if (input.expectedStateHash !== stateHash && !(preview && !input.expectedStateHash)) {
    throw new Error("administrative_milestone_state_changed");
  }
  return { stateHash, eventId: input.eventId, opportunityId: input.opportunityId,
    beforeState: input.expectedState, afterState: "voided", row: target.row, values: target.values };
}

function invalidarMarcoOportunidadeAuditado_(spreadsheet, item) {
  const receipt = reciboReconciliacaoAdministrativa_(spreadsheet, item);
  if (!receipt || receipt[3] !== "prepared") {
    throw new Error("administrative_milestone_receipt_required");
  }
  const plan = planejarInvalidacaoMarcoAuditada_(spreadsheet, item.payload, false);
  const sheet = spreadsheet.getSheetByName(BUSINESS_MILESTONE_SHEET);
  sheet.getRange(plan.row, 7).setValue("voided");
  SpreadsheetApp.flush();
  const expected = plan.values.slice();
  expected[6] = "voided";
  const actual = sheet.getRange(plan.row, 1, 1, BUSINESS_MILESTONE_HEADERS.length).getValues()[0];
  if (JSON.stringify(expected) !== JSON.stringify(actual)) {
    throw new Error("administrative_milestone_postflight_failed");
  }
  registrarReciboReconciliacaoAdministrativa_(spreadsheet, item, "milestone_voided", plan);
  return { ok: true, changed: true };
}

// Review only. Never infer which event is true from order or frequency.
// Preserve explicit quote revisions and all original evidence for adjudication.
function revisarMarcosComerciaisRepetidos_(book, from, until) {
  const sheet = book.getSheetByName(BUSINESS_MILESTONE_SHEET);
  if (!sheet || !from || !until || !(+until > +from)) throw Error("invalid_milestone_review_window");
  const rows = sheet.getDataRange().getValues();
  const headers = rows.shift();
  if (BUSINESS_MILESTONE_HEADERS.some((h,i)=>headers[i] !== h)) throw Error("invalid_milestone_schema");
  const groups = new Map();
  const summary = {accepted:{events:0,opportunities:0},quote_sent:{events:0,opportunities:0},review:[]};
  for (const row of rows) {
    const [event,id,kind,at,source,,state] = row;
    if (!event || !id || !["accepted","quote_sent"].includes(kind) || state !== "recorded" ||
        !(+new Date(at) >= +from && +new Date(at) < +until)) continue;
    const key = kind + "|" + id;
    if (!groups.has(key)) {
      groups.set(key,{kind,ref:stableLeadHash_("marco-v1|"+id).slice(0,16),events:0,classifier:0});
      summary[kind].opportunities++;
    }
    summary[kind].events++;
    const group = groups.get(key);
    group.events++;
    if (source === "whatsapp_classifier") group.classifier++;
  }
  summary.review = Array.from(groups.values()).filter(group=>group.events > 1 && group.classifier);
  return summary;
}

// Read-only reconciliation. Resolve the exact message used to create each
// event, even when later turns contain very similar wording. No fuzzy matching.
function revisarEvidenciaMarcosComerciais_(book, from, until) {
  if (!from || !until || !(+until > +from)) throw Error("invalid_milestone_review_window");
  function read(name, headers) {
    const sheet = book.getSheetByName(name);
    if (!sheet || !sheet.getLastRow()) throw Error("missing_milestone_review_source");
    const rows = sheet.getRange(1,1,sheet.getLastRow(),headers.length).getValues();
    const head = rows.shift();
    if (headers.some((v,i)=>v !== head[i])) throw Error("invalid_milestone_review_schema");
    return rows;
  }
  const events = read(BUSINESS_MILESTONE_SHEET, BUSINESS_MILESTONE_HEADERS);
  const targets = events.filter(r=>["accepted","quote_sent"].includes(r[2]) && r[4] === "whatsapp_classifier" &&
    r[6] === "recorded" && +new Date(r[3]) >= +from && +new Date(r[3]) < +until);
  const ids = new Map(), counts = new Map(), owners = new Map(), matches = new Map();
  for (const row of events) counts.set(row[0], (counts.get(row[0]) || 0)+1);
  for (const [event,id,kind] of targets) {
    if (!ids.has(id)) ids.set(id,new Set());
    ids.get(id).add(kind);
    matches.set(event,[]);
  }
  if (!targets.length) return [];
  for (const row of read(OPPORTUNITY_STORE_CONFIG.sheetName, OPPORTUNITY_HEADERS.slice(0,4))) {
    if (ids.has(row[0])) owners.set(row[0],owners.has(row[0]) ? null : row);
  }
  for (const row of read(CONFIG.messageSheetName, LEAD_MESSAGE_HEADERS.slice(0,13))) {
    const id = row[7];
    if (!ids.has(id) || !row[3]) continue;
    for (const kind of ids.get(id)) {
      const event = "milestone_" + stableLeadHash_([id,String(row[3]),kind].join("|"));
      if (matches.has(event)) matches.get(event).push(row);
    }
  }
  return targets.map(function ([event,id,kind]) {
    const owner = owners.get(id), found = matches.get(event), m = found[0];
    const receipt = {ref:stableLeadHash_("marco-v1|"+id).slice(0,16),
      eventRef:stableLeadHash_("evento-v1|"+event).slice(0,16),kind};
    if (!id || !event || counts.get(event) !== 1 || !owner || !["amanda","daniel"].includes(owner[3]) ||
        found.length !== 1 || m[7] !== id || m[8] !== owner[3] || !normalizePhone_(m[0]) ||
        normalizePhone_(m[0]) !== normalizePhone_(owner[1])) {
      receipt.reason = "unverified_link";
    } else if (m[1] !== (kind === "accepted" ? "IN" : "OUT")) {
      receipt.reason = "wrong_direction";
    } else {
      const msg = {direction:m[1],text:String(m[5] || ""),source:m[10],templateId:m[11],
        messageType:normalizarTipoMensagemClassificacao_(m[12],m[5])};
      receipt.reason = commercialMessageProvesMilestone(msg,kind) ? "explicit_text" : "review_context";
    }
    return receipt;
  });
}
