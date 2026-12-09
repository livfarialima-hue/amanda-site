import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(
  new URL("./OperationalEvents.gs", import.meta.url),
  "utf8",
);

function load() {
  const sandbox = {
    Array,
    Date,
    JSON,
    Math,
    Number,
    Object,
    String,
    CONFIG: {
      operationalEventSheetName: "_WHATSAPP_OPERACAO_EVENTOS",
      eventSheetName: "_WHATSAPP_EVENTOS",
    },
    boundedText_(value, length) {
      return String(value || "").trim().slice(0, length);
    },
    normalizePhone_(value) {
      const digits = String(value || "").replace(/\D/g, "");
      return digits ? `+${digits}` : "";
    },
  };
  vm.runInNewContext(
    `${source}\nglobalThis.__test = { ` +
      "normalizarEventoOperacional_, percentileOperacional_, " +
      "parseDataEventoOperacional_, minutosUteisSlaOperacional_, " +
      "auditarSlaOperacionalInterno_, atualizarResumoSlaOperacionalInterno_, " +
      "resolverOportunidadeEventoOperacional_, OPERATIONAL_EVENT_TYPES };",
    sandbox,
  );
  return sandbox.__test;
}

test("operational ledger accepts only typed events without message content", () => {
  const { normalizarEventoOperacional_ } = load();
  const result = normalizarEventoOperacional_({
    eventId: "evt-1",
    parentEventId: "inbound-1",
    opportunityId: "opp-1",
    phone: "+55 11 90000-0000",
    type: "automatic_reply_sent",
    source: "bruna",
    at: "2026-08-14T15:00:00.000Z",
    outcome: "completed",
    decisionId: "decision-1",
    relationship: "new_lead",
    journeyPhase: "initial_contact",
    route: "standard_reply",
    decisionReason: "known_procedure",
    replyCode: "MARKETING-PREFILL-OPENING-01",
    risk: "low",
    gateResult: "passed",
    gateReason: "completed",
    policyVersion: "2026-09-01.1",
    promptVersion: "bruna-concierge-2026-09-01.1",
    knowledgeSnapshot: "kb-2026-09-01.1",
    model: "gpt-5.6-terra",
    latencyMs: 1250,
    reviewOwner: "none",
    suggestionStatus: "not_applicable",
    text: "must never be persisted",
  });

  assert.equal(result.ok, true);
  assert.equal(result.phone, "+5511900000000");
  assert.equal(Object.hasOwn(result, "text"), false);
  assert.equal(result.decisionId, "decision-1");
  assert.equal(result.relationship, "new_lead");
  assert.equal(result.replyCode, "MARKETING-PREFILL-OPENING-01");
  assert.equal(result.latencyMs, 1250);
  assert.equal(
    normalizarEventoOperacional_({
      eventId: "evt-2",
      type: "untyped_event",
      source: "bruna",
    }).ok,
    false,
  );
});

test("decision telemetry rejects free text and keeps privacy-safe codes only", () => {
  const { normalizarEventoOperacional_ } = load();
  const result = normalizarEventoOperacional_({
    eventId: "evt-safe",
    opportunityId: "opp-safe",
    type: "human_handoff_queued",
    source: "bruna",
    at: "2026-08-14T15:00:00.000Z",
    route: "human review with patient details",
    decisionReason: "paciente Maria descreveu sintomas",
    gateReason: "possible_urgent_symptoms",
    reviewOwner: "amanda_team",
    suggestionStatus: "none_safe",
  });

  assert.equal(result.route, "");
  assert.equal(result.decisionReason, "");
  assert.equal(result.gateReason, "possible_urgent_symptoms");
  assert.equal(result.reviewOwner, "amanda_team");
  assert.equal(result.suggestionStatus, "none_safe");
});

test("SLA counts only minutes inside the published 8am to 8pm window", () => {
  const { minutosUteisSlaOperacional_ } = load();

  assert.equal(
    minutosUteisSlaOperacional_(
      new Date(2026, 7, 14, 19, 50),
      new Date(2026, 7, 15, 8, 10),
    ),
    20,
  );
  assert.equal(
    minutosUteisSlaOperacional_(
      new Date(2026, 7, 14, 21, 0),
      new Date(2026, 7, 15, 7, 0),
    ),
    0,
  );
  assert.equal(
    minutosUteisSlaOperacional_(
      new Date(2026, 7, 15, 9, 0),
      new Date(2026, 7, 15, 8, 59),
    ),
    null,
  );
  assert.equal(
    minutosUteisSlaOperacional_("invalid", new Date(2026, 7, 15, 9, 0)),
    null,
  );
});

test("SLA denominator includes pending routes and rejects invalid response time", () => {
  const { auditarSlaOperacionalInterno_ } = load();
  const now = new Date(2026, 7, 14, 12, 0);
  const inboundRows = [
    ["message-1", "inbound-1", "", new Date(2026, 7, 14, 9, 0), "", "", "opp-1", "amanda", "resolved"],
    ["message-2", "inbound-2", "", new Date(2026, 7, 14, 10, 0), "", "route_pending", "", "unknown", "pending"],
    ["message-nonlead", "inbound-nonlead", "", new Date(2026, 7, 14, 10, 30), "", "nonlead", "", "unknown", "nonlead"],
    ["message-future", "inbound-future", "", new Date(2026, 7, 14, 13, 0), "", "", "opp-future", "amanda", "resolved"],
    ["message-invalid-date", "inbound-invalid-date", "", "not-a-date", "", "", "opp-invalid", "amanda", "resolved"],
    ["message-old", "inbound-old", "", new Date(2026, 6, 1, 10, 0), "", "", "opp-old", "amanda", "resolved"],
  ];
  const operationalRows = [
    ["reply-before", "inbound-1", "opp-1", "human_reply_sent", "equipe_humana", new Date(2026, 7, 14, 8, 59), "recorded", now],
    ["reply-1", "inbound-1", "opp-1", "human_reply_sent", "equipe_humana", new Date(2026, 7, 14, 9, 30), "recorded", now],
    ["reply-mismatch", "inbound-1", "opp-other", "human_reply_sent", "equipe_humana", new Date(2026, 7, 14, 9, 10), "recorded", now],
    ["reply-future", "inbound-1", "opp-1", "automatic_reply_sent", "bruna", new Date(2026, 7, 14, 13, 0), "completed", now],
    ["pause-1", "inbound-1", "opp-1", "automation_paused", "equipe_humana", new Date(2026, 7, 14, 9, 31), "human_takeover", now],
    ["handoff-2", "inbound-2", "", "human_handoff_queued", "bruna", new Date(2026, 7, 14, 10, 5), "queued", now],
  ];
  const buildSheet = (rows) => ({
    getLastRow: () => rows.length + 1,
    getRange: () => ({ getValues: () => rows }),
  });
  const spreadsheet = {
    getSheetByName(name) {
      if (name === "_WHATSAPP_EVENTOS") return buildSheet(inboundRows);
      if (name === "_WHATSAPP_OPERACAO_EVENTOS") {
        return buildSheet(operationalRows);
      }
      return null;
    },
  };

  const result = auditarSlaOperacionalInterno_(spreadsheet, {
    periodDays: 7,
    now,
    overdueP0P1: 0,
  });

  assert.equal(result.inboundEvents, 2);
  assert.equal(result.validRouteEvents, 1);
  assert.equal(result.pendingRouteEvents, 1);
  assert.equal(result.invalidRouteEvents, 0);
  assert.equal(result.excludedNonLeadEvents, 1);
  assert.equal(result.invalidInboundDates, 1);
  assert.equal(result.routeCoverage, 0.5);
  assert.equal(result.measurableResponses, 1);
  assert.equal(result.coverage, 0.5);
  assert.equal(result.humanResponses, 1);
  assert.equal(result.medianMinutes, 30);
  assert.equal(result.p95Minutes, 30);
  assert.equal(result.handoffs, 1);
  assert.equal(result.pauses, 1);
  assert.equal(result.preInboundResponsesExcluded, 1);
  assert.equal(result.futureResponsesExcluded, 1);
  assert.equal(result.invalidResponseIntervals, 1);
  assert.equal(result.responseCoverageGate, false);
  assert.equal(result.routeCoverageGate, false);
  assert.equal(result.overdueP0P1Gate, true);
  assert.equal(result.operationalGate, false);
});

test("zero eligible inbound is N/D rather than zero coverage", () => {
  const { auditarSlaOperacionalInterno_ } = load();
  const now = new Date(2026, 7, 14, 12, 0);
  const inboundRows = [
    ["message-nonlead", "inbound-nonlead", "", new Date(2026, 7, 14, 10, 0), "", "nonlead", "", "unknown", "nonlead"],
    ["message-future", "inbound-future", "", new Date(2026, 7, 14, 13, 0), "", "", "opp-future", "amanda", "resolved"],
  ];
  const buildSheet = (rows) => ({
    getLastRow: () => rows.length + 1,
    getRange: () => ({ getValues: () => rows }),
  });
  const result = auditarSlaOperacionalInterno_({
    getSheetByName(name) {
      if (name === "_WHATSAPP_EVENTOS") return buildSheet(inboundRows);
      if (name === "_WHATSAPP_OPERACAO_EVENTOS") return buildSheet([]);
      return null;
    },
  }, { now, periodDays: 7, overdueP0P1: 0 });

  assert.equal(result.inboundEvents, 0);
  assert.equal(result.coverage, null);
  assert.equal(result.routeCoverage, null);
  assert.equal(result.responseCoverageGate, null);
  assert.equal(result.routeCoverageGate, null);
  assert.equal(result.overdueP0P1Gate, true);
  assert.equal(result.operationalGate, null);
});

test("operational gate requires SLA 95%, valid route 99% and no overdue P0/P1", () => {
  const { auditarSlaOperacionalInterno_ } = load();
  const now = new Date(2026, 7, 14, 12, 0);
  const inboundRows = [];
  const operationalRows = [];
  for (let index = 0; index < 100; index += 1) {
    const eventId = `inbound-${index}`;
    const validRoute = index < 99;
    inboundRows.push([
      `message-${index}`,
      eventId,
      "",
      new Date(2026, 7, 14, 9, index % 60),
      "",
      validRoute ? "inserted" : "route_pending",
      validRoute ? `opp-${index}` : "",
      validRoute ? "amanda" : "unknown",
      validRoute ? "resolved" : "pending",
    ]);
    if (index < 95) {
      operationalRows.push([
        `reply-${index}`,
        eventId,
        `opp-${index}`,
        "automatic_reply_sent",
        "bruna",
        new Date(2026, 7, 14, 11, index % 60),
        "completed",
        now,
      ]);
    }
  }
  const buildSheet = (rows) => ({
    getLastRow: () => rows.length + 1,
    getRange: () => ({ getValues: () => rows }),
  });
  const spreadsheet = {
    getSheetByName(name) {
      if (name === "_WHATSAPP_EVENTOS") return buildSheet(inboundRows);
      if (name === "_WHATSAPP_OPERACAO_EVENTOS") {
        return buildSheet(operationalRows);
      }
      return null;
    },
  };

  const passed = auditarSlaOperacionalInterno_(spreadsheet, {
    now,
    periodDays: 7,
    overdueP0P1: 0,
  });
  assert.equal(passed.coverage, 0.95);
  assert.equal(passed.routeCoverage, 0.99);
  assert.equal(passed.responseCoverageGate, true);
  assert.equal(passed.routeCoverageGate, true);
  assert.equal(passed.overdueP0P1Gate, true);
  assert.equal(passed.operationalGate, true);

  const overdue = auditarSlaOperacionalInterno_(spreadsheet, {
    now,
    periodDays: 7,
    overdueP0P1: 1,
  });
  assert.equal(overdue.overdueP0P1Gate, false);
  assert.equal(overdue.operationalGate, false);
});

test("summary writes N/D when the denominator or critical-source evidence is absent", () => {
  const { atualizarResumoSlaOperacionalInterno_ } = load();
  const now = new Date(2026, 7, 14, 12, 0);
  let summaryRow = null;
  const emptySheet = {
    getLastRow: () => 1,
    getRange: () => ({ getValues: () => [] }),
  };
  const summarySheet = {
    getMaxColumns: () => 40,
    insertColumnsAfter() {},
    getRange(row) {
      return {
        setValues(values) {
          if (row === 2) summaryRow = values[0];
          return this;
        },
      };
    },
  };
  const spreadsheet = {
    getSheetByName(name) {
      if (name === "_WHATSAPP_EVENTOS") return emptySheet;
      if (name === "_WHATSAPP_OPERACAO_EVENTOS") return emptySheet;
      if (name === "_BOT_METRICAS") return summarySheet;
      return null;
    },
  };

  const result = atualizarResumoSlaOperacionalInterno_(spreadsheet, {
    now,
    periodDays: 7,
  });
  assert.equal(result.coverage, null);
  assert.equal(result.overdueP0P1, null);
  assert.equal(summaryRow[4], "N/D");
  assert.equal(summaryRow[7], "N/D");
  assert.equal(summaryRow[8], "N/D");
  assert.equal(summaryRow[18], "N/D");
  assert.equal(summaryRow[19], "N/D");
  assert.equal(summaryRow[20], "N/D");
  assert.equal(summaryRow[21], "N/D");
  assert.equal(summaryRow[22], "N/D");
  assert.equal(summaryRow[23], "N/D");
});

test("SLA percentiles are deterministic for small operational samples", () => {
  const { percentileOperacional_, parseDataEventoOperacional_ } = load();

  assert.equal(percentileOperacional_([30, 5, 10, 20], 0.5), 10);
  assert.equal(percentileOperacional_([30, 5, 10, 20], 0.95), 30);
  assert.equal(percentileOperacional_([], 0.5), null);
  assert.equal(
    parseDataEventoOperacional_("14/08/2026 12:30:45").getFullYear(),
    2026,
  );
});

function semana(entradas, eventos) {
  const agregar = vm.runInNewContext(source + "\nagregarQualidadeSemanal_", {Date});
  return agregar(entradas, eventos, new Date("2026-11-02T03:00Z"), new Date("2026-11-09T03:00Z"),
    {rotas:["human_review","standard_reply"], familias:["ADMIN"], motivos:["review_required"],
      motivosGate:["unsafe","medical_or_result_promise"], situacoes:["none_safe"]});
}
const instante = "2026-11-03T12:00Z";
function entrada(id) { return ["",id,"",instante,"","","opp","amanda","valid"]; }
function evento(id, pai, tipo, rota) {
  const linha = [id,pai,"opp",tipo,"",instante,"","","d-"+pai,"","","qualification",rota,
    "review_required","ADMIN-01","","blocked","unsafe","2026-11-02.1"];
  linha[25]="none_safe";
  return linha;
}
test("weekly quality handles empty weeks and rejects invalid input dates", () => {
  const r=semana([["","bad","","not a date"]],[]);
  assert.equal(r.entradas,0);
  assert.equal(r.invalidas,1);
  assert.equal(Object.keys(r.versoes).length,0);
});
test("weekly quality counts each inbound once and preserves missing evidence", () => {
  const a=evento("evt1","a","automatic_reply_sent","standard_reply");
  const b=evento("evt2","b","human_handoff_queued","human_review");
  a[23]=100;
  b[18]="2026-11-03.2";
  b[13]="Paciente Exemplo +55 11999999999";
  const r=semana(["a","b","c","c"].map(entrada),[a,b,b]);
  assert.equal(r.entradas,3);
  const g=r.versoes["2026-11-02.1"];
  assert.equal(g.automaticas,1);
  assert.equal(g.taxas["ADMIN/qualification"].fracao,1);
  assert.equal(g.latencias.standard_reply.p95,100);
  const h=r.versoes["2026-11-03.2"];
  assert.equal(h.revisoes[0][0],"sem_registro");
  assert.equal(h.bloqueios[0][1],1);
  assert.equal(h.sugestoes.none_safe,1);
  assert.equal(r.versoes.sem_registro.vinculadas,0);
  assert.doesNotMatch(JSON.stringify(r),/Paciente|11999999999/);
});

test("weekly distribution measures four eligible turns and five valid latencies", () => {
  const ids=["a","b","c","d","e","f"];
  const linhas=ids.map((id,i) => evento("out-"+id,id,"automatic_reply_sent","standard_reply"));
  [100,200,300,400,900,""].forEach((v,i) => {linhas[i][23]=v;});
  const g=semana(ids.map(entrada),linhas).versoes["2026-11-02.1"];
  assert.deepEqual({...g.latencias.standard_reply},{n:5,mediana:300,p95:900});
  linhas[2][3]="human_handoff_queued";
  linhas[2][12]="human_review";
  const r=semana(ids.slice(0,4).map(entrada),linhas.slice(0,3));
  assert.equal(r.entradas,4);
  assert.equal(r.versoes["2026-11-02.1"].automaticas,2);
  assert.equal(r.versoes["2026-11-02.1"].rotas.human_review,1);
  assert.equal(r.versoes.sem_registro.entradas,1);
});
test("weekly quality excludes mismatched opportunities and events after closing", () => {
  const a=evento("a1","a","automatic_reply_sent","standard_reply");
  a[2]="another-opportunity";
  const b=evento("a2","a","automatic_reply_sent","standard_reply");
  b[5]="2026-11-09T03:00:00Z";
  const r=semana([entrada("a")],[a,b]);
  assert.equal(r.invalidas,1);
  assert.equal(r.versoes.sem_registro.automaticas,0);
});

test("weekly rankings retain the fifteen most common codes across distinct decisions", () => {
  const reasons = Array.from({ length: 16 }, (_, i) => "reason_" + String(i).padStart(2,"0"));
  const events = [...reasons,reasons[15]].map((reason,i) => {
    const row = evento("out-"+i,"in-"+i,"human_handoff_queued","human_review");
    row[13] = reason;
    return row;
  });
  const aggregate = vm.runInNewContext(source + "\nagregarQualidadeSemanal_", {Date});
  const result = aggregate(events.map(row => entrada(row[1])),events,
    new Date("2026-11-02T03:00Z"),new Date("2026-11-09T03:00Z"),{motivos:reasons});
  const ranking = result.versoes["2026-11-02.1"].revisoes;
  assert.equal(ranking.length,15);
  assert.equal(ranking[0][0],"reason_15");
  assert.equal(ranking[0][1],2);
  assert.equal(ranking[1][0],"reason_00");
});

test("weekly review freezes ten decisions and preserves grades, reasons and other weeks on retry", () => {
  function sheet(initial) {
    const rows = initial;
    return {
      rows, hidden:false, validations:[],
      getLastRow: () => rows.length,
      getMaxRows: () => 1000,
      getLastColumn: () => rows[0].length,
      isSheetHidden() { return this.hidden; },
      hideSheet() { this.hidden=true; },
      getRange(r,c,h,w) {
        const read = () => Array.from({length:h},(_,i) => Array.from({length:w},(_,j) => rows[r+i-1]?.[c+j-1] ?? ""));
        return { getValues:read, getDisplayValues:read,
          setDataValidation: rule => this.validations.push({c,rule}),
          setValues(values) {
            for (let i=0;i<h;i++) {
              rows[r+i-1] ||= [];
              for (let j=0;j<w;j++) rows[r+i-1][c+j-1]=values[i][j];
            }
          }
        };
      }
    };
  }
  const review=sheet([["Tipo"],["Resposta"]]);
  let hidden;
  const book={getSheetByName:()=>hidden,insertSheet:()=>(hidden=sheet([]))};
  const api={Date, obterPlanilhaRevisoesBot_:()=>review,
    garantirCabecalhosAditivos_(s,headers) { for(const h of headers) if(!s.rows[0].includes(h)) s.rows[0].push(h); },
    SpreadsheetApp:{newDataValidation:()=>({requireValueInList(options){this.options=options;return this;},
      setAllowInvalid(allowed){assert.equal(allowed,false);return this;},build(){return this.options;}})}
  };
  let interromper = false;
  const abrirRevisoes = api.obterPlanilhaRevisoesBot_;
  api.obterPlanilhaRevisoesBot_ = () => {
    if (interromper) throw new Error("interrupção simulada");
    return abrirRevisoes();
  };
  const update=vm.runInNewContext(source+"\natualizarQualidadeSemanalInterna_",api);
  const summary=semana([entrada("a")],[]);
  const ids=Array.from({length:15},(_,i)=>"evt_synthetic"+String(i).padStart(2,"0"));
  assert.equal(update(book,"2026-11-02",summary,ids).adicionadas,10);
  assert.equal(hidden.hidden,true);
  assert.equal(review.rows.length,12);
  assert.deepEqual(review.rows[1],["Resposta"]);
  const graded=review.rows[2];
  graded[2]=4;
  graded[3]="clareza";
  const snapshot=JSON.stringify(review.rows);
  assert.equal(update(book,"2026-11-02",summary,["evt_00000000",...ids.reverse()]).adicionadas,0);
  assert.equal(JSON.stringify(review.rows),snapshot);
  const original=hidden.rows.filter(r=>r[0]==="semana_2026-11-02");
  interromper = true;
  assert.throws(() => update(book,"2026-11-09",summary,["evt_another01"]), /interrupção simulada/);
  interromper = false;
  assert.equal(update(book,"2026-11-09",summary,[]).adicionadas,1);
  assert.equal(update(book,"2026-11-09",summary,[]).amostra,1);
  assert.deepEqual(hidden.rows.filter(r=>r[0]==="semana_2026-11-02"),original);
  assert.equal(JSON.stringify(review.rows.slice(0,12)),snapshot);
  assert.deepEqual(Array.from(review.validations[0].rule),["1","2","3","4","5"]);
});
test("sample candidates come only from linked automatic sends with a technical decision ID", () => {
  const candidates=new Set();
  const rows=["automatic_reply_sent","human_reply_sent","automatic_reply_sent"].map((type,i)=>{
    const row=evento("out-"+i,"a",type,"standard_reply");
    row[8]=["evt_valid12345","evt_human12345","Paciente Exemplo"][i];
    return row;
  });
  const agg=vm.runInNewContext(source+"\nagregarQualidadeSemanal_",{Date});
  agg([entrada("a")],rows,new Date("2026-11-02T03:00Z"),new Date("2026-11-09T03:00Z"),{},candidates);
  assert.deepEqual([...candidates],["evt_valid12345"]);
});

test("a blocked attempt, handoff and subsequent send remain distinct on replay", () => {
  const block = evento("shared","a","outbound_reply_blocked","standard_reply");
  block[17]="medical_or_result_promise";
  const handoff = evento("shared","a","human_handoff_queued","human_review");
  handoff[16]="review";
  const sent = evento("shared","a","automatic_reply_sent","standard_reply");
  sent[16]="passed";
  const group=semana([entrada("a")],[block,block,handoff,sent,sent]).versoes["2026-11-02.1"];
  assert.equal(group.entradas,1);
  assert.equal(group.automaticas,1);
  assert.equal(group.rotas.human_review,1);
  assert.equal(group.revisoes[0][1],1);
  assert.equal(group.bloqueios.length,1);
  assert.deepEqual(Array.from(group.bloqueios[0]),["medical_or_result_promise",1]);
});

test("gate observations use the exact inbound identity even before assignment", () => {
  const resolve = load().resolverOportunidadeEventoOperacional_;
  let identity = ["",""];
  const finder = {
    matchEntireCell(flag) { assert.equal(flag,true); return this; },
    matchCase(flag) { assert.equal(flag,true); return this; },
    findNext() { return {getRow:()=>2}; },
  };
  const sheet = {getLastRow:()=>2, getRange:(r,c) => c===2 ? {
    createTextFinder(id) { assert.equal(id,"inbound-a"); return finder; },
  } : {getDisplayValues:()=>[identity]}};
  const db = {getSheetByName:()=>sheet};
  const event = {type:"outbound_reply_blocked",parentEventId:"inbound-a"};
  assert.equal(resolve(db,event).opportunityId,"");
  identity = ["opp-a","amanda"];
  assert.equal(resolve(db,event).opportunityId,"opp-a");
  assert.equal(resolve(db,{...event,opportunityId:"opp-b"}).reason,"opportunity_conflict");
  assert.equal(resolve(db,{...event,parentEventId:""}).ok,false);
});

test("weekly panel counts truncated lookups once, without treating them as reply outcomes", () => {
  const lookup = evento("lookup-a", "turn", "knowledge_catalog_truncated", "");
  const duplicate = lookup.slice();
  const second = evento("lookup-b", "turn", "knowledge_catalog_truncated", "");
  const outside = evento("lookup-c", "turn", "knowledge_catalog_truncated", "");
  outside[5]="2026-11-09T03:00Z";
  const summary=semana([entrada("turn")],[lookup,duplicate,second,outside]);
  assert.equal(summary.buscasTruncadas,2);
  assert.equal(summary.versoes.sem_registro.vinculadas,0);
  const rows=vm.runInNewContext(source+"\nlinhasQualidadeSemanal_", {Date})("2026-11-02",summary);
  assert.equal(rows.find(row=>row[2]==="buscas_truncadas_registradas")[4],2);
});
