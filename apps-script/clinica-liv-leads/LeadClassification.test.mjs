import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const codeSource = readFileSync(
  new URL("./Code.gs", import.meta.url),
  "utf8",
);
const classificationSource = readFileSync(
  new URL("./LeadClassification.gs", import.meta.url),
  "utf8",
);

test("canonical ledger fills recovered text once without rewriting identity or chronology", () => {
  const at = new Date("2026-09-25T20:00:00Z");
  const row = ["+5511900000000", "IN", at, "synthetic-wamid", "synthetic-original-event", "", 8, "synthetic-opp", "amanda", "Google Ads - Conversões", "paciente", "", "unknown", ""];
  const sheet = { getRange(_r, column, _height = 1, width = 1) { return {
    getValues: () => [row.slice(column - 1, column - 1 + width)],
    getDisplayValue: () => String(row[column - 1] || ""),
    setValue: value => { row[column - 1] = value; },
    setValues: values => { row.splice(column - 1, width, ...values[0]); },
  }; } };
  const sandbox = { Date, console };
  vm.runInNewContext(codeSource + "\n" + classificationSource, sandbox);
  sandbox.getOrCreateLeadAuxiliarySheet_ = () => sheet;
  sandbox.findMessageRowInSheet_ = () => 2;
  const lead = { phone: row[0], messageId: row[3], eventId: "synthetic-new-event", contactAt: at,
    text: "Quero saber sobre lifting cervical.", messageType: "text" };
  const result = sandbox.recordLeadMessageOnly_({}, 8, lead, "IN");
  assert.equal(result.contentRecovered, true);
  assert.equal(result.eventId, "synthetic-original-event");
  assert.equal(row[5], lead.text);
  assert.equal(row[12], "text");
  assert.equal(row[2], at);
  assert.equal(row[4], "synthetic-original-event");
  sandbox.recordLeadMessageOnly_({}, 8, { ...lead, text: "Outro texto" }, "IN");
  assert.equal(row[5], lead.text);
  const before = JSON.stringify(row);
  assert.equal(sandbox.recordLeadMessageOnly_({}, 99, { ...lead, phone: "+5511900000002" }, "IN"), null);
  assert.equal(JSON.stringify(row), before);
});

function loadFunctions() {
  const scriptProperties = new Map([
    ["GOOGLE_ADS_TRANSACTION_HMAC_SECRET", "S".repeat(43)],
    ["LEAD_IDENTITY_HMAC_SECRET", "I".repeat(43)],
    ["LEAD_IDENTITY_HMAC_KEY_VERSION", "k1"],
  ]);
  const sandbox = {
    console,
    Date,
    JSON,
    Math,
    Number,
    Object,
    Set,
    String,
    Utilities: {
      DigestAlgorithm: { SHA_256: "SHA_256" },
      Charset: { UTF_8: "UTF_8" },
      computeDigest(_algorithm, value) {
        const bytes = Array.from(String(value || ""), (character) =>
          character.charCodeAt(0) % 256,
        );
        return Array.from({ length: 32 }, (_, index) =>
          bytes[index % Math.max(bytes.length, 1)] || index,
        );
      },
      computeHmacSha256Signature(value, secret) {
        const input = `${value}|${secret}`;
        return Array.from({ length: 32 }, (_, index) =>
          input.charCodeAt(index % input.length) % 256,
        );
      },
      base64EncodeWebSafe(bytes) {
        const alphabet =
          "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
        return Array.from({ length: 43 }, (_, index) =>
          alphabet[Math.abs(bytes[index % bytes.length]) % alphabet.length],
        ).join("");
      },
      getUuid: () => "test-uuid",
      formatDate(_date, _timezone, pattern) {
        if (pattern === "yyyyMMdd") return "20260802";
        if (pattern.includes("XXX")) return "2026-08-02 12:00:00-03:00";
        if (pattern.endsWith("Z")) return "2026-08-02 12:00:00-0300";
        return "02/08/2026";
      },
    },
    PropertiesService: {
      getScriptProperties() {
        return {
          getProperty: (key) => scriptProperties.get(key) || null,
          setProperty: (key, value) => scriptProperties.set(key, value),
        };
      },
    },
    SpreadsheetApp: { flush() {} },
  };
  sandbox.SpreadsheetApp.openById = () => {
    if (!sandbox.__googleAdsAdjustmentProjectionSpreadsheet) {
      throw new Error("missing adjustment projection fixture");
    }
    return sandbox.__googleAdsAdjustmentProjectionSpreadsheet;
  };

  vm.runInNewContext(
    `${codeSource}\n${classificationSource}\n${readFileSync(new URL("./KnowledgeBase.gs", import.meta.url), "utf8")}\n` +
      "globalThis.__test = { findLeadRowByPhone_, " +
      "shouldApplyLeadStatus_, ensureQualifiedGoogleConversion_, " +
      "compareClassificationCandidates_, classificationLeaseMatches_, findClassificationQueueRow_, " +
      "collectLeadMessagesForOpportunity_, collectHumanTakeoverMessagesForPhone_, " +
      "mergeConversationMessages_, classificationAdministrativeSignal_, " +
      "normalizeLeadMessageSource_, boundedConversationText_, " +
      "administrativeLeadStatus_, effectiveLeadStatusFromClassification_, " +
      "relationshipFromClassification_, expectedPartyFromClassification_, ownerFromClassificationContext_, safeAdministrativeClassification_, classificationRecoveryCandidates20260918_, " +
      "shouldAlertLowConfidenceAdministrativeChange_, " +
      "validarLinhaImportacaoGoogleAds_, GOOGLE_ADS_IMPORT_HEADERS, " +
      "googleAdsTransactionIdSeguro_, googleConversionTransactionId_, " +
      "pseudonimoIdentidadeLead_, " +
      "leadOpportunityId_, " +
      "linhaExigeNomeConversaoQualificadoGoogleAds_, " +
      "motivoVinculoVisivelGoogleAds_, motivoVinculoLedgerGoogleAds_, " +
      "invalidarConversoesGoogleAdsOportunidade_, " +
      "googleAdsQualificationMilestone_, GOOGLE_ADS_ADJUSTMENT_HEADERS, " +
      "GOOGLE_ADS_ADJUSTMENT_RECEIPT_HEADERS, " +
      "ensureGoogleAdsRetractionRow_, googleAdsAdjustmentReceiptRecorded_, " +
      "googleAdsAdjustmentRowsThroughCutoff_, " +
      "reativarGoogleAdsMilestoneExistente_, " +
      "classificarAcaoReaperClassificacao_, categoriaExcecaoClassificacao_, " +
      "resetClassificationAttemptCycle_, staleAttemptCycleRepairCandidates_ };",
    sandbox,
  );
  sandbox.__test.setGoogleAdsAdjustmentProjectionSpreadsheet = (spreadsheet) => {
    sandbox.__googleAdsAdjustmentProjectionSpreadsheet = spreadsheet;
  };
  return sandbox.__test;
}

test("a leased older queue row is selected even when a later duplicate already completed", () => {
  const { findClassificationQueueRow_ } = loadFunctions();
  const earlier = Array(20).fill(""); Object.assign(earlier, { 0: "551100000099", 4: "running", 15: "exact-lease", 16: "opp-duplicate", 17: "amanda" });
  const later = [...earlier]; later[4] = "done"; later[15] = "";
  const rows = [earlier, later], sheet = { getLastRow: () => rows.length + 1, getRange: () => ({ getDisplayValues: () => rows }) };
  assert.equal(findClassificationQueueRow_(sheet, "opp-duplicate", "+551100000099", "amanda", "exact-lease"), 2);
  assert.equal(findClassificationQueueRow_(sheet, "opp-duplicate", "+551100000099", "amanda", "stale-token"), null);
  assert.equal(findClassificationQueueRow_(sheet, "opp-duplicate", "+551100000098", "amanda", "exact-lease"), null);
  assert.equal(findClassificationQueueRow_(sheet, "opp-duplicate", "+551100000099", "daniel", "exact-lease"), null);
  rows.push([...earlier]);
  assert.equal(findClassificationQueueRow_(sheet, "opp-duplicate", "+551100000099", "amanda", "exact-lease"), null, "ambiguous identical leases must fail closed");
});

test("a later legacy phone row cannot replace an explicit opportunity match", () => {
  const { findClassificationQueueRow_ } = loadFunctions();
  const exact = Array(20).fill(""); Object.assign(exact, { 0: "551100000099", 16: "opp-specific", 17: "amanda" });
  const legacy = [...exact]; legacy[16] = "";
  const sheet = { getLastRow: () => 3, getRange: () => ({ getDisplayValues: () => [exact, legacy] }) };
  assert.equal(findClassificationQueueRow_(sheet, "opp-specific", "+551100000099", "amanda"), 2);
});

test("explicit expected party replaces wording heuristics", () => {
  const { expectedPartyFromClassification_ } = loadFunctions();

  assert.equal(
    expectedPartyFromClassification_({
      expectedParty: "patient",
      nextAction: "Oferecer novas informações.",
    }),
    "patient",
  );
  assert.equal(
    expectedPartyFromClassification_({
      expectedParty: "clinic",
      nextAction: "Aguardar retorno.",
    }),
    "clinic",
  );
});

test("a Bruna receipt keeps the pending task with the clinic despite classifier wording", () => {
  const { expectedPartyFromClassification_ } = loadFunctions();
  const messages = [{ direction: "OUT", source: "bruna", eventId: "synthetic-human-resume-holding:bruna", text: "Recebi sua mensagem. A equipe foi avisada para conferir e retornar por aqui assim que possível." }];
  assert.equal(expectedPartyFromClassification_({ expectedParty: "patient" }, { messages }), "clinic");
  messages.push({ direction: "OUT", source: "equipe_humana", text: "Resolvemos o pedido." });
  assert.equal(expectedPartyFromClassification_({ expectedParty: "patient" }, { messages }), "patient");
});

test("legacy classifications recognize broader patient-wait wording", () => {
  const { expectedPartyFromClassification_ } = loadFunctions();

  assert.equal(
    expectedPartyFromClassification_({
      nextAction: "Aguardar uma mensagem pessoal sobre dúvidas.",
    }),
    "patient",
  );
  assert.equal(
    expectedPartyFromClassification_({
      nextAction: "Informar a faixa prometida e convidar para avaliação.",
    }),
    "clinic",
  );
});

test("Google Ads import preserves the mapped conversion value header", () => {
  const { GOOGLE_ADS_IMPORT_HEADERS } = loadFunctions();

  assert.equal(GOOGLE_ADS_IMPORT_HEADERS[6], "Valor (R$)");
});

test("confirmed adjustment receipts permanently suppress re-projection", () => {
  const {
    ensureGoogleAdsRetractionRow_,
    googleAdsAdjustmentReceiptRecorded_,
    GOOGLE_ADS_ADJUSTMENT_RECEIPT_HEADERS,
  } = loadFunctions();
  const transactionId = `LIV-QL-v1-${"R".repeat(43)}`;
  const receiptSheet = {
    getLastRow: () => 2,
    getRange(row, column) {
      assert.equal(row, 2);
      assert.equal(column, 1);
      return {
        createTextFinder(search) {
          assert.equal(search, transactionId);
          return {
            matchEntireCell() { return this; },
            findNext() { return { getRow: () => 2 }; },
          };
        },
      };
    },
  };
  const spreadsheet = {
    getSheetByName(name) {
      if (name === "_GOOGLE_ADS_AJUSTE_RECIBOS") return receiptSheet;
      throw new Error(`active queue should not be touched after receipt: ${name}`);
    },
  };

  assert.equal(GOOGLE_ADS_ADJUSTMENT_RECEIPT_HEADERS.length, 10);
  assert.equal(
    googleAdsAdjustmentReceiptRecorded_(spreadsheet, transactionId),
    true,
  );
  assert.equal(
    ensureGoogleAdsRetractionRow_(spreadsheet, {
      transactionId,
      conversionName: "Lead qualificado GCLID",
      adjustmentAt: new Date("2026-08-23T12:00:00-03:00"),
    }),
    false,
  );
});

test("receipt reconciliation selects only safe confirmed historical retractions", () => {
  const { googleAdsAdjustmentRowsThroughCutoff_, GOOGLE_ADS_ADJUSTMENT_HEADERS } =
    loadFunctions();
  const oldId = `LIV-QL-v1-${"A".repeat(43)}`;
  const futureId = `LIV-QL-v1-${"B".repeat(43)}`;
  const rows = [
    Array.from(GOOGLE_ADS_ADJUSTMENT_HEADERS),
    [oldId, "Lead qualificado GCLID", "2026-08-22 06:00:00-0300", "RETRACT", "", ""],
    [futureId, "Lead qualificado GCLID", "2026-08-23 06:00:00-0300", "RETRACT", "", ""],
    ["unsafe-id", "Lead qualificado GCLID", "2026-08-20 06:00:00-0300", "RETRACT", "", ""],
    [`LIV-QL-v1-${"C".repeat(43)}`, "Lead qualificado GCLID", "2026-08-20 06:00:00-0300", "RESTATEMENT", "", ""],
  ];
  const selected = googleAdsAdjustmentRowsThroughCutoff_(
    rows,
    "2026-08-22 23:59:59-0300",
  );

  assert.equal(selected.length, 1);
  assert.equal(selected[0].transactionId, oldId);
  assert.equal(selected[0].rowNumber, 2);
});

test("audited false positives invalidate the ledger and leave the import queue", () => {
  const {
    invalidarConversoesGoogleAdsOportunidade_,
    setGoogleAdsAdjustmentProjectionSpreadsheet,
  } = loadFunctions();
  const ledgerRow = [
    "ga-1",
    "opp-1",
    "qualified_lead",
    "GCLID",
    "click-1",
    "Lead qualificado GCLID",
    "2026-08-20 12:00:00-03:00",
    1,
    "BRL",
    `LIV-QL-v1-${"A".repeat(43)}`,
    "ready",
    "",
    "created",
    "updated",
    "amanda",
  ];
  const importRows = [[ledgerRow[9]]];
  const adjustmentRows = [];
  const projectionRows = [];
  const eventSheet = {
    getLastRow: () => 2,
    getRange(row, column) {
      return {
        getDisplayValues() {
          if (row === 2 && column === 1) return [ledgerRow.slice()];
          throw new Error("unexpected event read");
        },
        setValues(values) {
          assert.equal(row, 2);
          assert.equal(column, 11);
          ledgerRow.splice(10, 4, ...values[0]);
        },
      };
    },
  };
  const importSheet = {
    getLastRow: () => importRows.length + 1,
    getRange(row, column) {
      return {
        getDisplayValues() {
          assert.equal(row, 2);
          assert.equal(column, 1);
          return importRows.map((entry) => entry.slice());
        },
      };
    },
    deleteRow(row) {
      importRows.splice(row - 2, 1);
    },
  };
  const adjustmentSheet = {
    getLastRow: () => adjustmentRows.length + 1,
    getLastColumn: () => 6,
    getRange(row, column, rowCount = 1, columnCount = 1) {
      return {
        getDisplayValues() {
          if (row === 1) {
            return [[
              "Order ID",
              "Conversion Name",
              "Adjustment Time",
              "Adjustment Type",
              "Adjusted Value",
              "Adjusted Value Currency",
            ]];
          }
          return Array.from({ length: rowCount }, (_, rowOffset) =>
            Array.from({ length: columnCount }, (_, columnOffset) =>
              String(
                adjustmentRows[row - 2 + rowOffset]?.[
                  column - 1 + columnOffset
                ] ?? "",
              ),
            ),
          );
        },
        createTextFinder(search) {
          return {
            matchEntireCell() { return this; },
            findNext() {
              const index = adjustmentRows.findIndex(
                (entry) => String(entry[column - 1] || "") === String(search),
              );
              return index < 0 ? null : { getRow: () => index + 2 };
            },
          };
        },
      };
    },
    appendRow(row) { adjustmentRows.push(row.slice()); },
    showSheet() {},
  };
  const projectionSheet = {
    getLastRow: () => projectionRows.length + 1,
    getRange(row, column, rowCount = 1, columnCount = 1) {
      return {
        getDisplayValues() {
          if (row === 1) {
            return [[
              "Order ID",
              "Conversion Name",
              "Adjustment Time",
              "Adjustment Type",
              "Adjusted Value",
              "Adjusted Value Currency",
            ]];
          }
          return Array.from({ length: rowCount }, (_, rowOffset) =>
            Array.from({ length: columnCount }, (_, columnOffset) =>
              String(
                projectionRows[row - 2 + rowOffset]?.[
                  column - 1 + columnOffset
                ] ?? "",
              ),
            ),
          );
        },
        createTextFinder(search) {
          return {
            matchEntireCell() { return this; },
            findNext() {
              const index = projectionRows.findIndex(
                (entry) => String(entry[column - 1] || "") === String(search),
              );
              return index < 0 ? null : { getRow: () => index + 2 };
            },
          };
        },
      };
    },
    appendRow(row) { projectionRows.push(row.slice()); },
  };
  setGoogleAdsAdjustmentProjectionSpreadsheet({
    getSheets: () => [projectionSheet],
  });
  const spreadsheet = {
    getSheetByName(name) {
      if (name === "_GOOGLE_ADS_EVENTOS") return eventSheet;
      if (name === "IMPORT_GOOGLE_ADS") return importSheet;
      if (name === "AJUSTES_GOOGLE_ADS") return adjustmentSheet;
      return null;
    },
  };

  const count = invalidarConversoesGoogleAdsOportunidade_(
    spreadsheet,
    "opp-1",
    {
      state: "invalidated_not_qualified",
      reason: "Somente prefill estruturado.",
    },
  );

  assert.equal(count, 1);
  assert.equal(ledgerRow[10], "invalidated_not_qualified");
  assert.equal(ledgerRow[11], "Somente prefill estruturado.");
  assert.equal(importRows.length, 0);
  assert.equal(adjustmentRows.length, 1);
  assert.equal(adjustmentRows[0][0], ledgerRow[9]);
  assert.equal(adjustmentRows[0][2], "2026-08-02 12:00:00-0300");
  assert.equal(adjustmentRows[0][3], "RETRACT");
  assert.equal(projectionRows.length, 1);
  assert.deepEqual(projectionRows[0], adjustmentRows[0]);
});

test("a requalification after retraction uses a fresh transaction cycle", () => {
  const { googleAdsQualificationMilestone_ } = loadFunctions();
  const rows = [
    [
      "ga-1",
      "opp-1",
      "qualified_lead",
      "GCLID",
      "click-1",
      "Lead qualificado GCLID",
      "2026-08-20 12:00:00-03:00",
      1,
      "BRL",
      `LIV-QL-v1-${"A".repeat(43)}`,
      "invalidated_downgraded_to_new",
      "",
      "created",
      "updated",
      "amanda",
    ],
  ];
  const eventSheet = {
    getLastRow: () => rows.length + 1,
    getRange: () => ({ getDisplayValues: () => rows.map((row) => row.slice()) }),
  };
  const spreadsheet = {
    getSheetByName: (name) => name === "_GOOGLE_ADS_EVENTOS"
      ? eventSheet
      : null,
  };

  assert.equal(
    googleAdsQualificationMilestone_(spreadsheet, "opp-1"),
    "qualified_lead_v2",
  );
});

test("a corrected opportunity can create a fresh ready ledger state later", () => {
  const { reativarGoogleAdsMilestoneExistente_ } = loadFunctions();
  const ledgerRow = [
    "ga-1",
    "opp-1",
    "qualified_lead",
    "GCLID",
    "click-1",
    "Lead qualificado GCLID",
    "2026-08-20 12:00:00-03:00",
    1,
    "BRL",
    `LIV-QL-v1-${"A".repeat(43)}`,
    "invalidated_not_qualified",
    "Auditoria anterior",
    "created",
    "updated",
    "amanda",
  ];
  const sheet = {
    getRange(row, column) {
      return {
        getValue() {
          assert.equal(row, 2);
          assert.equal(column, 13);
          return ledgerRow[12];
        },
        setValues(values) {
          assert.equal(row, 2);
          assert.equal(column, 2);
          ledgerRow.splice(1, 14, ...values[0]);
        },
      };
    },
  };
  const result = reativarGoogleAdsMilestoneExistente_(sheet, 2, {
    opportunityId: "opp-1",
    milestone: "qualified_lead",
    identifierType: "GCLID",
    clickId: "click-1",
    conversionName: "Lead qualificado GCLID",
    conversionTimestamp: "2026-08-21 09:00:00-03:00",
    value: 1,
    currency: "BRL",
    transactionId: `LIV-QL-v1-${"A".repeat(43)}`,
    professional: "amanda",
  });

  assert.equal(result.reactivated, true);
  assert.equal(ledgerRow[10], "ready");
  assert.equal(ledgerRow[11], "");
});

test("Google Ads import accepts exactly one click id and all required fields", () => {
  const { validarLinhaImportacaoGoogleAds_ } = loadFunctions();
  const valid = validarLinhaImportacaoGoogleAds_([
    `LIV-QL-v1-${"A".repeat(43)}`,
    "gclid-1",
    "",
    "",
    "Lead qualificado GCLID",
    "2026-08-14 12:00:00-03:00",
    1,
    "BRL",
  ]);
  assert.equal(valid.ok, true);
  assert.equal(valid.identifierType, "GCLID");

  const invalid = validarLinhaImportacaoGoogleAds_([
    `LIV-QL-v1-${"B".repeat(43)}`,
    "gclid-2",
    "gbraid-2",
    "",
    "Lead qualificado GCLID",
    "2026-08-14 12:00:00-03:00",
    1,
    "BRL",
  ]);
  assert.equal(invalid.ok, false);
  assert.deepEqual(Array.from(invalid.errors), ["click_id_cardinality"]);
});

test("Google Ads import rejects legacy or personally-derived transaction ids", () => {
  const { validarLinhaImportacaoGoogleAds_ } = loadFunctions();
  const invalid = validarLinhaImportacaoGoogleAds_([
    "WA-legacy-last4",
    "gclid-1",
    "",
    "",
    "Lead qualificado GCLID",
    "2026-08-14 12:00:00-03:00",
    1,
    "BRL",
  ]);
  assert.equal(invalid.ok, false);
  assert.deepEqual(Array.from(invalid.errors), ["unsafe_transaction_id"]);
});

test("Google Ads transaction ids use the opaque HMAC v1 contract", () => {
  const {
    googleAdsTransactionIdSeguro_,
    googleConversionTransactionId_,
  } = loadFunctions();
  const transactionId = googleConversionTransactionId_(
    "opp_synthetic",
    "qualified_lead",
  );
  assert.equal(googleAdsTransactionIdSeguro_(transactionId), true);
  assert.match(transactionId, /^LIV-QL-v1-[A-Za-z0-9_-]{43}$/);
  assert.doesNotMatch(transactionId, /opp_synthetic|qualified_lead/);
});

test("person pseudonyms use a versioned HMAC and never expose the phone", () => {
  const { pseudonimoIdentidadeLead_ } = loadFunctions();
  const phone = "+5511900000000";
  const first = pseudonimoIdentidadeLead_(phone);
  const second = pseudonimoIdentidadeLead_(phone);

  assert.equal(first, second);
  assert.match(first, /^pid_k1_[A-Za-z0-9_-]{43}$/);
  assert.equal(first.includes(phone.replace(/\D/g, "")), false);
});

test("legacy opportunity fallback is deterministic HMAC rather than raw-event hash", () => {
  const { leadOpportunityId_ } = loadFunctions();
  const row = ["15/08/2026 10:00", "M26F02S"];
  const phone = "+5511900000000";
  const first = leadOpportunityId_(row, phone);
  const second = leadOpportunityId_(row, phone);

  assert.equal(first, second);
  assert.match(first, /^opp_legacy_k1_[A-Za-z0-9_-]{43}$/);
  assert.equal(first.includes(phone.replace(/\D/g, "")), false);
});

test("visible Google Ads rows use the canonical name only with one click id", () => {
  const { linhaExigeNomeConversaoQualificadoGoogleAds_ } = loadFunctions();
  const columns = {
    "Enviar ao Google Ads?": 7,
    "Nome da conversão": 8,
    GCLID: 11,
    GBRAID: 12,
    WBRAID: 13,
  };
  const eligible = Array(13).fill("");
  eligible[6] = "Sim";
  eligible[10] = "gclid-1";
  assert.equal(
    linhaExigeNomeConversaoQualificadoGoogleAds_(eligible, columns),
    true,
  );

  const notSent = eligible.slice();
  notSent[6] = "Não";
  assert.equal(
    linhaExigeNomeConversaoQualificadoGoogleAds_(notSent, columns),
    false,
  );

  const ambiguous = eligible.slice();
  ambiguous[11] = "gbraid-1";
  assert.equal(
    linhaExigeNomeConversaoQualificadoGoogleAds_(ambiguous, columns),
    false,
  );
});

test("Google Ads reconciliation accepts only exact visible and ledger identities", () => {
  const {
    motivoVinculoVisivelGoogleAds_,
    motivoVinculoLedgerGoogleAds_,
  } = loadFunctions();
  const details = {
    identifierType: "GCLID",
    clickId: "gclid-1",
  };
  const visible = [{
    opportunityId: "opp-1",
    professional: "amanda",
    clickIdCount: 1,
    identifierType: "GCLID",
    clickId: "gclid-1",
  }];

  assert.equal(
    motivoVinculoVisivelGoogleAds_(visible, details, "opp-1"),
    "",
  );
  assert.equal(
    motivoVinculoVisivelGoogleAds_(visible, details, "opp-2"),
    "visible_opportunity_mismatch",
  );
  assert.equal(
    motivoVinculoVisivelGoogleAds_(
      [{ ...visible[0], clickId: "other-click" }],
      details,
      "opp-1",
    ),
    "visible_click_id_mismatch",
  );
  assert.equal(
    motivoVinculoVisivelGoogleAds_([visible[0], visible[0]], details, "opp-1"),
    "ambiguous_visible_transaction",
  );
  const ledger = Array(15).fill("");
  ledger[1] = "opp-1";
  ledger[3] = "GCLID";
  ledger[4] = "gclid-1";
  ledger[14] = "amanda";
  assert.equal(
    motivoVinculoLedgerGoogleAds_(ledger, details, "opp-1"),
    "",
  );
  const wrongLedger = Array.from(ledger);
  wrongLedger[4] = "other-click";
  assert.equal(
    motivoVinculoLedgerGoogleAds_(wrongLedger, details, "opp-1"),
    "ledger_click_id_mismatch",
  );
});

test("classification reaper separates retries, dead letters and orphan review", () => {
  const { classificarAcaoReaperClassificacao_ } = loadFunctions();
  const now = new Date("2026-08-14T15:00:00.000Z");
  const row = () => Array(20).fill("");

  const expired = row();
  expired[4] = "running";
  expired[5] = "2026-08-14T14:00:00.000Z";
  expired[14] = 2;
  assert.equal(
    classificarAcaoReaperClassificacao_(expired, now).action,
    "requeue",
  );

  const exhausted = row();
  exhausted[4] = "failed";
  exhausted[13] = "request_failed";
  exhausted[14] = 8;
  assert.equal(
    classificarAcaoReaperClassificacao_(exhausted, now).action,
    "dead_letter",
  );

  const orphan = row();
  orphan[4] = "orphaned";
  orphan[13] = "lead_not_found";
  orphan[14] = 170;
  assert.equal(
    classificarAcaoReaperClassificacao_(orphan, now).action,
    "exception_review",
  );
});

test("a new inbound activity starts a fresh classification attempt cycle", () => {
  const { resetClassificationAttemptCycle_ } = loadFunctions();
  const writes = [];
  const sheet = {
    getRange(row, column, rows, columns) {
      return {
        setValues(values) {
          writes.push({ row, column, rows, columns, values });
        },
        setValue(value) {
          writes.push({ row, column, rows: 1, columns: 1, value });
        },
      };
    },
  };

  resetClassificationAttemptCycle_(sheet, 12);

  assert.deepEqual(JSON.parse(JSON.stringify(writes)), [
    { row: 12, column: 14, rows: 1, columns: 2, values: [["", 0]] },
    { row: 12, column: 16, rows: 1, columns: 1, value: "" },
  ]);
});

test("one-time repair selects only dead letters poisoned by stale attempts", () => {
  const { staleAttemptCycleRepairCandidates_ } = loadFunctions();
  const row = () => Array(20).fill("");
  const eligible = row();
  eligible[2] = "2026-08-25T17:30:16.000Z";
  eligible[4] = "dead_letter";
  eligible[6] = "2026-07-28T03:12:28.812Z";
  eligible[13] = "max_attempts_exceeded:unknown";
  eligible[14] = 170;
  eligible[16] = "opp-opaque";
  eligible[17] = "amanda";
  eligible[18] = "Google Ads - Conversões";

  const alreadyCurrent = Array.from(eligible);
  alreadyCurrent[6] = "2026-08-26T03:12:28.812Z";
  const differentFailure = Array.from(eligible);
  differentFailure[13] = "request_failed";
  const missingCanonicalLink = Array.from(eligible);
  missingCanonicalLink[16] = "";

  assert.deepEqual(
    Array.from(
      staleAttemptCycleRepairCandidates_(
        [Array(20).fill("header"), eligible, alreadyCurrent, differentFailure, missingCanonicalLink],
        "2026-08-30T23:59:59-03:00",
      ),
      (candidate) => candidate.rowNumber,
    ),
    [2],
  );
});

test("business exclusion is not reported as a technical failure", () => {
  const { categoriaExcecaoClassificacao_ } = loadFunctions();

  assert.equal(
    categoriaExcecaoClassificacao_("completed", "business_exclusion"),
    "business_exclusion",
  );
  assert.equal(
    categoriaExcecaoClassificacao_("failed", "request_failed"),
    "technical_failure",
  );
});

test("one phone always resolves to the first canonical lead row", () => {
  const { findLeadRowByPhone_ } = loadFunctions();
  const sheet = {
    getLastRow: () => 5,
    getRange: () => ({
      getDisplayValues: () => [
        ["+5511999990001"],
        ["+55 (11) 98888-7777"],
        ["+5511988887777"],
        ["+5511977776666"],
      ],
    }),
  };

  assert.equal(findLeadRowByPhone_(sheet, "5511988887777"), 3);
});

test("classification recovers later unknown messages only for a verified opportunity", () => {
  const { collectLeadMessagesForOpportunity_ } = loadFunctions();
  const row = ({
    id,
    opportunity = "",
    professional = "unknown",
    templateId = "",
  }) => [
    "+5511900005416",
    "IN",
    "2026-08-12T15:00:00.000Z",
    id,
    `evt-${id}`,
    `texto ${id}`,
    "",
    opportunity,
    professional,
    "",
    "paciente",
    templateId,
  ];
  const values = [
    row({ id: "unknown-before" }),
    row({
      id: "linked",
      opportunity: "opp-amanda",
      professional: "amanda",
      templateId: "procedure_evaluation_v1",
    }),
    row({ id: "unknown-after" }),
    row({ id: "explicit-amanda", professional: "amanda" }),
    row({ id: "explicit-daniel", professional: "daniel" }),
    row({ id: "other-opportunity", opportunity: "opp-other", professional: "amanda" }),
  ];
  const sheet = {
    getLastRow: () => values.length + 1,
    getRange: () => ({ getValues: () => values }),
  };

  const withoutRecovery = collectLeadMessagesForOpportunity_(
    sheet,
    "opp-amanda",
    "+5511900005416",
    "amanda",
    24,
    false,
  );
  assert.deepEqual(
    Array.from(withoutRecovery, (message) => message.messageId),
    ["linked", "explicit-amanda"],
  );

  const withRecovery = collectLeadMessagesForOpportunity_(
    sheet,
    "opp-amanda",
    "+5511900005416",
    "amanda",
    24,
    true,
  );
  assert.deepEqual(
    Array.from(withRecovery, (message) => message.messageId),
    ["linked", "unknown-after", "explicit-amanda"],
  );
  assert.equal(withRecovery[0].templateId, "procedure_evaluation_v1");
});

test("conversation context recovers unassigned patient and human turns before an opportunity exists", () => {
  const {
    collectLeadMessagesForOpportunity_,
    collectHumanTakeoverMessagesForPhone_,
    mergeConversationMessages_,
  } = loadFunctions();
  const phone = "+5511900005417";
  const messageValues = [
    [
      phone,
      "IN",
      new Date("2026-08-19T23:50:31.000Z"),
      "patient-opening",
      "evt-opening",
      "Quero saber sobre lifting facial",
      "",
      "",
      "unknown",
      "",
      "paciente",
      "",
    ],
    [
      phone,
      "IN",
      new Date("2026-08-20T09:21:37.000Z"),
      "patient-context",
      "evt-context",
      "Cicatrizes de acne, flacidez no rosto e pescoço, Mounjaro face",
      "",
      "",
      "unknown",
      "",
      "paciente",
      "",
    ],
  ];
  const takeoverValues = [[
    "evt-human",
    "human-reply",
    phone,
    new Date("2026-08-19T23:56:51.000Z"),
    "2026-08-19",
    "Se quiser, pode me contar o que mais te incomoda hoje no rosto ou pescoço.",
  ]];
  const messageSheet = {
    getLastRow: () => messageValues.length + 1,
    getRange: () => ({ getValues: () => messageValues }),
  };
  const takeoverSheet = {
    getLastRow: () => takeoverValues.length + 1,
    getRange: () => ({ getValues: () => takeoverValues }),
  };

  const patientTurns = collectLeadMessagesForOpportunity_(
    messageSheet,
    "",
    phone,
    "",
    32,
    true,
  );
  const humanTurns = collectHumanTakeoverMessagesForPhone_(
    takeoverSheet,
    phone,
    32,
  );
  const history = mergeConversationMessages_(
    [patientTurns, humanTurns],
    32,
  );

  assert.deepEqual(
    Array.from(history, (turn) => turn.messageId),
    ["patient-opening", "human-reply", "patient-context"],
  );
  assert.equal(history[1].source, "equipe_humana");
  assert.match(history[1].text, /rosto ou pescoço/i);
});

test("conversation ledger keeps explicit authorship and conservatively maps legacy output", () => {
  const { normalizeLeadMessageSource_ } = loadFunctions();

  assert.equal(
    normalizeLeadMessageSource_("IN", "", "patient-message", "patient-event"),
    "paciente",
  );
  assert.equal(
    normalizeLeadMessageSource_("OUT", "bruna", "reply", "event"),
    "bruna",
  );
  assert.equal(
    normalizeLeadMessageSource_("OUT", "human", "reply", "event"),
    "equipe_humana",
  );
  assert.equal(
    normalizeLeadMessageSource_("OUT", "", "retomada-1", "event"),
    "bruna",
  );
  assert.equal(
    normalizeLeadMessageSource_("OUT", "", "legacy-out", "legacy-event"),
    "equipe_humana",
  );
});

test("durable context truncation preserves both the question opening and ending", () => {
  const { boundedConversationText_ } = loadFunctions();
  const value = `INICIO ${"x".repeat(2_000)} PERGUNTA FINAL?`;
  const bounded = boundedConversationText_(value, 200);

  assert.equal(Array.from(bounded).length, 200);
  assert.match(bounded, /^INICIO/);
  assert.match(bounded, /PERGUNTA FINAL\?$/);
});

test("automatic classification advances but never downgrades the funnel", () => {
  const { shouldApplyLeadStatus_ } = loadFunctions();

  assert.equal(shouldApplyLeadStatus_("Novo", "Qualificado", "high"), true);
  assert.equal(
    shouldApplyLeadStatus_("Consulta agendada", "Qualificado", "high"),
    false,
  );
  assert.equal(shouldApplyLeadStatus_("Novo", "Não qualificado", "low"), false);
});

test("administrative milestones protect funnel updates", () => {
  const {
    administrativeLeadStatus_,
    effectiveLeadStatusFromClassification_,
    shouldApplyLeadStatus_,
  } = loadFunctions();

  assert.equal(
    effectiveLeadStatusFromClassification_("Consulta realizada", {
      recommendedStatus: "Paciente convertido",
      procedureMilestone: "quote_sent",
    }),
    "Consulta realizada",
  );
  assert.equal(
    administrativeLeadStatus_({ procedureMilestone: "accepted" }),
    "Paciente convertido",
  );
  assert.equal(
    administrativeLeadStatus_({ appointmentOutcome: "attended" }),
    "Consulta realizada",
  );
  assert.equal(
    administrativeLeadStatus_({
      appointmentOutcome: "attended",
      procedureMilestone: "payment_confirmed",
      summary: "A paciente confirmou o pagamento da consulta via Pix.",
      evidence: "A videochamada aconteceu e a consulta foi paga.",
    }),
    "Consulta realizada",
  );
  assert.equal(
    shouldApplyLeadStatus_("Novo", "Consulta agendada", "low", true),
    false,
  );
});

test("high-confidence non-qualified classification is explicitly allowed in canonical sync", () => {
  assert.match(
    classificationSource,
    /allowNonQualified:\s*statusToKeep === "Não qualificado"/,
  );
});

test("low-confidence administrative changes are flagged for email review", () => {
  const {
    relationshipFromClassification_,
    shouldAlertLowConfidenceAdministrativeChange_,
  } = loadFunctions();

  assert.equal(
    shouldAlertLowConfidenceAdministrativeChange_({
      confidence: "low",
      appointmentOutcome: "confirmed",
      procedureMilestone: "none",
    }),
    true,
  );
  assert.equal(
    shouldAlertLowConfidenceAdministrativeChange_({
      confidence: "medium",
      appointmentOutcome: "attended",
      procedureMilestone: "none",
    }),
    false,
  );
  assert.equal(
    relationshipFromClassification_("Paciente convertido", {
      procedureMilestone: "completed",
    }),
    "active_postop",
  );
  assert.equal(
    relationshipFromClassification_("Consulta realizada", {
      procedureMilestone: "quote_sent",
    }),
    "surgical_planning",
  );
});

test("fresh queue items run before poison retries and oldest wins ties", () => {
  const { compareClassificationCandidates_ } = loadFunctions();
  const candidates = [
    { index: 0, attempts: 7, dueAt: new Date("2026-08-01") },
    { index: 1, attempts: 0, dueAt: new Date("2026-08-03") },
    { index: 2, attempts: 0, dueAt: new Date("2026-08-02") },
  ];

  candidates.sort(compareClassificationCandidates_);
  assert.deepEqual(candidates.map((item) => item.index), [2, 1, 0]);
});

test("a stale worker cannot complete a newer lease", () => {
  const { classificationLeaseMatches_ } = loadFunctions();
  const sheet = {
    getRange: () => ({ getDisplayValue: () => "current-lease" }),
  };

  assert.equal(
    classificationLeaseMatches_(sheet, 2, "old-lease"),
    false,
  );
  assert.equal(
    classificationLeaseMatches_(sheet, 2, "current-lease"),
    true,
  );
});

test("a qualified row with GCLID becomes ready for IMPORT_GOOGLE_ADS", () => {
  const { ensureQualifiedGoogleConversion_ } = loadFunctions();
  const writes = [];
  const values = Array(25).fill("");
  values[1] = "G26F03";
  values[10] = "test-gclid";
  const sheet = {
    getRange(row, column, rows, columns) {
      return {
        getDisplayValues: () => [values],
        setValues(next) {
          writes.push({ row, column, rows, columns, values: next });
        },
      };
    },
  };

  assert.equal(
    ensureQualifiedGoogleConversion_(
      sheet,
      7,
      "+5511988887777",
      new Date("2026-08-02T15:00:00Z"),
    ),
    true,
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(writes[0].values)),
    [["Sim", "Lead qualificado GCLID", 1]],
  );
  assert.match(
    writes[1].values[0][1],
    /^LIV-QL-v1-[A-Za-z0-9_-]{43}$/,
  );
});

test("GBRAID and WBRAID are eligible even without GCLID", () => {
  const { ensureQualifiedGoogleConversion_ } = loadFunctions();

  for (const clickColumn of [11, 12]) {
    const values = Array(25).fill("");
    values[0] = "02/08/2026";
    values[1] = "campanha-mobile";
    values[clickColumn] = "mobile-click-id";
    const writes = [];
    const sheet = {
      getRange(row, column, rows, columns) {
        return {
          getDisplayValues: () => [values],
          setValues(next) {
            writes.push({ row, column, rows, columns, values: next });
          },
        };
      },
    };

    assert.equal(
      ensureQualifiedGoogleConversion_(
        sheet,
        3,
        "+5511988887777",
        new Date("2026-08-02T15:00:00Z"),
      ),
      true,
    );
    assert.equal(writes[0].values[0][0], "Sim");
  }
});

test("an event already marked for Google preserves a safe transaction id", () => {
  const { ensureQualifiedGoogleConversion_ } = loadFunctions();
  const values = Array(25).fill("");
  values[6] = "Sim";
  values[10] = "existing-gclid";
  values[14] = `LIV-QL-v1-${"C".repeat(43)}`;
  const writes = [];
  const sheet = {
    getRange() {
      return {
        getDisplayValues: () => [values],
        setValues(next) {
          writes.push(next);
        },
      };
    },
  };

  ensureQualifiedGoogleConversion_(
    sheet,
    2,
    "+5511988887777",
    new Date("2026-08-02T15:00:00Z"),
  );
  assert.equal(writes[1][0][1], `LIV-QL-v1-${"C".repeat(43)}`);
});

test("an unsafe legacy transaction is quarantined instead of re-exported", () => {
  const { ensureQualifiedGoogleConversion_ } = loadFunctions();
  const values = Array(25).fill("");
  values[6] = "Sim";
  values[10] = "existing-gclid";
  values[14] = "WA-legacy-last4";
  const writes = [];
  const sheet = {
    getRange() {
      return {
        getDisplayValues: () => [values],
        setValues(next) { writes.push(next); },
      };
    },
  };

  assert.equal(
    ensureQualifiedGoogleConversion_(
      sheet,
      2,
      "+5511900000000",
      new Date("2026-08-02T15:00:00Z"),
    ),
    false,
  );
  assert.equal(writes[0][0][0], "Não");
  assert.match(writes[1][0][1], /^LIV-QL-v1-[A-Za-z0-9_-]{43}$/);
});

test("Daniel is never eligible for the Google Ads import", () => {
  const { ensureQualifiedGoogleConversion_ } = loadFunctions();
  const values = Array(25).fill("");
  values[10] = "gclid-that-must-not-be-used";
  let writes = 0;
  const sheet = {
    getName: () => "Leads Dr. Daniel",
    getRange() {
      return {
        getDisplayValues: () => [values],
        setValues() { writes += 1; },
      };
    },
  };
  assert.equal(
    ensureQualifiedGoogleConversion_(
      sheet,
      2,
      "+5511900000000",
      new Date(),
      { opportunityId: "opp-daniel", professional: "daniel" },
    ),
    false,
  );
  assert.equal(writes, 0);
});


test("known pending human obligation survives a thanks after the holding receipt",()=>{
  const f=loadFunctions();
  assert.equal(f.expectedPartyFromClassification_({expectedParty:"patient"},{messages:[
    {direction:"OUT",source:"bruna",eventId:"request-human-resume-holding"},
    {direction:"IN",text:"Obrigada, aguardo o retorno."},
  ],patientRelationship:{hasPendingHumanTask:true}}),"clinic");
});

test("routine questions can leave a stale human owner only with verified operational context",()=>{
  const f=loadFunctions(), classification={confidence:"low"};
  const job={operationalContextVerified:true,professional:"amanda",checkedAt:"2026-09-18T00:00:00Z",humanTakeoverToday:false,
    patientRelationship:{hasPendingHumanTask:false},messages:[
      {direction:"OUT",source:"equipe_humana",at:"2026-09-15T12:00:00Z",text:"Obrigada"},
      {direction:"IN",messageType:"text",text:"Qual o endereço?"},
    ]};
  assert.equal(f.ownerFromClassificationContext_(classification,job,"engaged_lead","human_team"),"bruna");
  for(const [patch,relationship] of [
    [{operationalContextVerified:false},"engaged_lead"], [{humanTakeoverToday:true},"engaged_lead"],
    [{patientRelationship:{hasPendingHumanTask:true}},"engaged_lead"], [{},"active_postop"],
    [{professional:"daniel"},"engaged_lead"], [{messages:[{direction:"IN",text:"Qual cirurgia devo fazer?"}]},"engaged_lead"],
  ]) assert.equal(f.ownerFromClassificationContext_(classification,{...job,...patch},relationship,"human_team"),"human_team");
  assert.equal(f.ownerFromClassificationContext_(classification,job,"engaged_lead","human"),"human_team");
});

function reservationFixture() {
  const rows=[Array(20).fill(""),...Array.from({length:2},(_,i)=>{
    const row=Array(20).fill(""); row[0]="+551190000000"+i; row[3]=new Date(Date.now()-60000);
    row[4]="pending";row[8]="m"+i;row[16]="synthetic-op-"+i;row[17]="amanda";row[18]="Google Ads - Conversões";return row;
  })];
  const sheet={getLastRow:()=>rows.length,getRange:(r,c,n=1,w=1)=>({getValues:()=>rows.slice(r-1,r-1+n).map(row=>row.slice(c-1,c-1+w)),getDisplayValues:()=>rows.slice(r-1,r-1+n).map(row=>row.slice(c-1,c-1+w).map(String)),getValue:()=>rows[r-1][c-1],getDisplayValue:()=>String(rows[r-1][c-1]||""),setValue:v=>{rows[r-1][c-1]=v;},setValues:values=>values.forEach((v,i)=>rows[r-1+i].splice(c-1,w,...v))})};
  const sandbox={Date,console,CONFIG:{spreadsheetId:"synthetic",classificationSheetName:"queue",classificationLeaseMinutes:10,classificationMaxAttempts:8},
    SpreadsheetApp:{openById:()=>({}),flush(){}},getOrCreateLeadAuxiliarySheet_:()=>sheet,
    Utilities:{getUuid:()=>"synthetic-lease"},normalizePhone_:v=>v,parseClassificationDate_:v=>v?new Date(v):null,
    executarReaperFilaClassificacaoInterno_:()=>({}),};
  vm.createContext(sandbox);vm.runInContext(classificationSource,sandbox);
  sandbox.getOrCreateLeadAuxiliarySheet_=()=>sheet;
  return {rows,sandbox};
}

test("Apps Script returns the existing lease on an idempotent claim retry",()=>{
  const {rows,sandbox}=reservationFixture();
  const id=`claim-${Date.now()}-00000000-0000-4000-8000-000000000001`;
  const first=sandbox.claimDueLeadClassifications_(1,id),second=sandbox.claimDueLeadClassifications_(1,id);
  assert.equal(first.jobs.length,1); assert.equal(second.jobs[0].leaseToken,first.jobs[0].leaseToken);
  assert.equal(second.recoveredReservation,true); assert.equal(rows[1][14],1); assert.equal(rows[2][4],"pending");
  assert.equal(sandbox.claimDueLeadClassifications_(1,`claim-${Date.now()-360000}-00000000-0000-4000-8000-000000000001`).error,"invalid_claim_request");
});

test("completion and failure mutate the reserved row while preserving a later duplicate", () => {
  for (const operation of ["complete", "fail"]) {
    const { rows, sandbox } = reservationFixture();
    const job = sandbox.claimDueLeadClassifications_(1).jobs[0];
    const historical = [...rows[1]]; historical[4] = "done"; historical[15] = ""; rows.push(historical);
    sandbox.safeText_ = value => String(value || "");
    sandbox.SpreadsheetApp.openById = () => ({ getSheetByName: () => ({ getLastColumn: () => 1, getRange: () => ({ getDisplayValues: () => [["2"]] }) }) });
    sandbox.localizarLeadPorOportunidadeOuTelefone_ = () => 2;
    sandbox.mapaCabecalhosOportunidade_ = () => ({ "Versão da oportunidade": 1 });
    const result = operation === "complete"
      ? sandbox.completeLeadClassification_({ ...job, claimedVersion: 1 }, {})
      : sandbox.failLeadClassification_({ ...job, errorCode: "synthetic_failure" });
    if (operation === "complete") assert.equal(result.error, "stale_row_version");
    else assert.equal(result.status, "failed");
    assert.equal(rows[1][4], operation === "complete" ? "pending" : "failed");
    assert.equal(rows[1][15], "");
    assert.deepEqual(rows.at(-1), historical);
  }
});

function professionalCompletionFixture(professional = "amanda", currentStatus = "Novo") {
  const job = { phone: "+5511900000090", professional, opportunityId: `synthetic-${professional}-review`,
    leaseToken: "synthetic-review-lease", throughMessageId: "synthetic-review-message", claimedVersion: 3 };
  const lead = ["", "", job.phone, "", currentStatus, "", "Sim", job.opportunityId, "engaged_lead", "human_team", "3"];
  const reserved = Array(20).fill("");
  reserved[0] = job.phone; reserved[4] = "running"; reserved[8] = job.throughMessageId;
  reserved[14] = 2; reserved[15] = job.leaseToken; reserved[16] = job.opportunityId; reserved[17] = professional;
  const historical = [...reserved]; historical[4] = "done"; historical[15] = "";
  const rows = [Array(20).fill(""), reserved, historical];
  const queueWrites = [], leadWrites = [], reviews = [], effects = [];
  const queue = { getRange(row, column, height = 1, width = 1) { return {
    getValue: () => rows[row - 1][column - 1],
    getDisplayValue: () => String(rows[row - 1][column - 1] || ""),
    setValue(value) { queueWrites.push([row, column]); rows[row - 1][column - 1] = value; },
    setValues(values) {
      queueWrites.push([row, column]);
      values.forEach((value, index) => rows[row - 1 + index].splice(column - 1, width, ...value));
    },
  }; } };
  const leads = { getLastColumn: () => lead.length, getRange() { return {
    getDisplayValues: () => [[...lead]], getDisplayValue: () => "Sim",
    setValue: value => leadWrites.push(value), setValues: values => leadWrites.push(values),
  }; } };
  const spreadsheet = { getSheetByName: () => leads };
  const sandbox = { Date, console, SpreadsheetApp: { openById: () => spreadsheet, flush() {} } };
  vm.runInNewContext(codeSource + "\n" + classificationSource + "\n" +
    readFileSync(new URL("./OpportunityStore.gs", import.meta.url), "utf8"), sandbox);
  Object.assign(sandbox, {
    getOrCreateLeadAuxiliarySheet_: () => queue,
    findClassificationQueueRow_: (_sheet, opportunityId, phone, owner, leaseToken) => {
      assert.deepEqual([opportunityId, phone, owner, leaseToken], [job.opportunityId, job.phone, job.professional, job.leaseToken]);
      return 2;
    },
    localizarLeadPorOportunidadeOuTelefone_: () => 2,
    mapaCabecalhosOportunidade_: () => ({ "Situação do lead": 5, "Opportunity ID": 8, "Relacionamento": 9,
      "Responsável atual": 10, "Versão da oportunidade": 11 }),
    collectLeadMessagesForOpportunity_: () => [],
    classificationOperationalContext_: () => ({ operationalContextVerified: true, pendingCommitments: [],
      patientRelationship: { hasPendingHumanTask: false } }),
    safeAdministrativeClassification_: () => null,
    lastMessageIsHumanResumeReceipt_: () => false,
    ownerFromClassificationContext_: () => "human_team",
    expectedPartyFromClassification_: () => "clinic",
    registrarRevisaoClassificacaoBot_: input => { reviews.push(input); return { ok: true, created: true, row: 8 }; },
    sincronizarFaseOportunidadeELead_: (_sheet, input) => { effects.push(["phase", input]); throw new Error("canonical_phase_boundary"); },
  });
  for (const name of ["registrarMarcoAdministrativoClassificado_", "registrarMarcoOportunidade_", "recordLeadStageEvent_",
    "arquivarContatoNaoLead_", "sendReviewAlertEmail_"]) {
    sandbox[name] = () => { effects.push([name]); throw new Error(`unexpected_effect:${name}`); };
  }
  const classification = { professional: professional === "amanda" ? "daniel" : "amanda", confidence: "high",
    recommendedStatus: "Paciente convertido", appointmentOutcome: "attended", procedureMilestone: "accepted",
    summary: "Tratamento aceito com outro profissional.", evidence: "Aceitou o tratamento com o outro profissional.",
    nextAction: "Conferir o próximo passo.", expectedParty: "clinic", commercialReason: "Em andamento" };
  return { sandbox, job, classification, rows, lead, queueWrites, leadWrites, reviews, effects };
}

test("explicit professional disagreement creates human review and ends only its lease without journey effects", () => {
  for (const professional of ["amanda", "daniel"]) {
    for (const confidence of ["low", "medium", "high"]) {
      for (const currentStatus of ["Novo", "Qualificado"]) {
        const f = professionalCompletionFixture(professional, currentStatus);
        const beforeLead = [...f.lead], beforeHistorical = [...f.rows[2]];
        const result = f.sandbox.completeLeadClassification_(f.job, { ...f.classification, confidence });
        assert.equal(result.status, "completed");
        assert.equal(result.reason, "professional_mismatch");
        assert.equal(result.reviewRequired, true);
        assert.equal(result.appliedStatus, currentStatus);
        assert.equal(result.professional, professional);
        assert.equal(result.classifiedProfessional, f.classification.professional);
        assert.equal(result.googleConversionReady, false);
        assert.equal(result.appointmentUpdated, false);
        assert.equal(result.businessMilestoneRecorded, false);
        assert.equal(f.reviews.length, 1);
        assert.equal(f.reviews[0].key, `${f.job.opportunityId}:${f.job.throughMessageId}:professional_mismatch`);
        assert.match(f.reviews[0].context, new RegExp(`Profissional da oportunidade: ${professional}`));
        assert.match(f.reviews[0].suggestion, /Fase sugerida, não aplicada: Paciente convertido/);
        assert.equal(f.rows[1][4], "done");
        assert.equal(f.rows[1][15], "");
        assert.equal(f.rows[1][13], "professional_mismatch_review_required");
        assert.deepEqual(f.rows[2], beforeHistorical);
        assert.deepEqual(f.lead, beforeLead);
        assert.deepEqual(f.leadWrites, []);
        assert.deepEqual(f.effects, []);
        // A completion retry cannot create another review after releasing the lease.
        assert.equal(f.sandbox.completeLeadClassification_(f.job, f.classification).error, "stale_lease");
        assert.equal(f.reviews.length, 1);
      }
    }
  }
});

test("professional disagreement obeys lease, row-version and conversation guards before review", () => {
  for (const kind of ["lease", "version", "revision", "latest_message"]) {
    const f = professionalCompletionFixture();
    if (kind === "lease") f.rows[1][15] = "another-lease";
    if (kind === "version") f.lead[10] = "4";
    if (kind === "revision") {
      f.job.conversationRevision = "old-revision";
      f.sandbox.revisaoHistoricoClassificacao_ = () => "new-revision";
    }
    if (kind === "latest_message") f.rows[1][8] = "newer-message";
    const result = f.sandbox.completeLeadClassification_(f.job, f.classification);
    assert.equal(result.status, "ignored");
    assert.equal(result.error, kind === "lease" ? "stale_lease" : kind === "version" ? "stale_row_version" : "stale_conversation_revision");
    assert.deepEqual(f.reviews, []);
    assert.deepEqual(f.leadWrites, []);
    assert.deepEqual(f.effects, []);
  }
});

test("a missing or unsuccessful human review cannot silently complete a conflicting professional", () => {
  for (const failure of ["missing", "rejected", "exception"]) {
    const f = professionalCompletionFixture();
    if (failure === "missing") delete f.sandbox.registrarRevisaoClassificacaoBot_;
    if (failure === "rejected") f.sandbox.registrarRevisaoClassificacaoBot_ = () => ({ ok: false });
    if (failure === "exception") f.sandbox.registrarRevisaoClassificacaoBot_ = () => { throw new Error("synthetic_review_failure"); };
    assert.throws(() => f.sandbox.completeLeadClassification_(f.job, f.classification),
      /professional_mismatch_review_(?:unavailable|failed)|synthetic_review_failure/);
    assert.deepEqual(f.queueWrites, []);
    assert.deepEqual(f.leadWrites, []);
    assert.deepEqual(f.effects, []);
    // The existing worker failure path can still release this exact lease.
    const released = f.sandbox.failLeadClassification_({ ...f.job, errorCode: "complete_review_failed" });
    assert.equal(released.status, "failed");
    assert.equal(f.rows[1][15], "");
  }
});

test("same and unknown professionals retain the existing canonical classification path", () => {
  for (const professional of ["amanda", "daniel", "unknown"]) {
    for (const classifiedProfessional of [professional, "unknown"]) {
      const f = professionalCompletionFixture(professional);
      assert.throws(() => f.sandbox.completeLeadClassification_(f.job,
        { ...f.classification, professional: classifiedProfessional }), /canonical_phase_boundary/);
      assert.deepEqual(f.reviews, []);
      assert.equal(f.effects.length, 1);
      assert.equal(f.effects[0][0], "phase");
      assert.equal(f.effects[0][1].professional, professional);
    }
  }
});

test("explicit external and nonpatient classifications keep the existing exact-opportunity exclusion", () => {
  for (const professional of ["external", "nonpatient"]) {
    const f = professionalCompletionFixture();
    f.sandbox.recordLeadStageEvent_ = (_sheet, input) => f.effects.push(["stage_event", input]);
    f.sandbox.arquivarContatoNaoLead_ = (_sheet, input) => { f.effects.push(["archive", input]); return { archivedLeadRows: 1 }; };
    const result = f.sandbox.completeLeadClassification_(f.job, { ...f.classification, professional });
    assert.equal(result.status, "completed");
    assert.equal(result.excluded, true);
    assert.equal(result.archivedLeadRows, 1);
    assert.equal(result.googleConversionReady, false);
    assert.deepEqual(f.reviews, []);
    assert.deepEqual(f.effects.map(effect => effect[0]), ["stage_event", "archive"]);
    assert.equal(f.effects[1][1].opportunityId, f.job.opportunityId);
    assert.equal(f.rows[1][4], "excluded");
    assert.equal(f.rows[1][15], "");
  }
});

test("bounded recovery selects only the dated technical failures with one exact open opportunity",()=>{
  const {classificationRecoveryCandidates20260918_:select}=loadFunctions();
  const q=Array(20).fill(""); q[0]="+5511900000000";q[2]="2026-09-15T12:00:00Z";q[4]="dead_letter";q[6]="2026-09-14T12:00:00Z";
  q[8]="synthetic-message";q[13]="max_attempts_exceeded:reaper_requeued:expired_lease";q[14]=8;q[16]="synthetic-op";q[17]="amanda";
  const crm=Array(26).fill("");crm[0]=q[16];crm[1]=q[0];crm[3]="amanda";crm[6]="open";crm[7]="Qualificado";crm[22]=7;
  assert.equal(select([[],q],[[],crm]).length,1);
  assert.equal(select([[],q],[[],crm,crm]).length,0);
  for(const [index,value] of [[4,"done"],[13,"clinical_review"],[17,"daniel"],[2,"2026-09-18T00:00:00Z"]]){
    const changed=[...q];changed[index]=value;assert.equal(select([[],changed],[[],crm]).length,0);
  }
  assert.equal(crm[7],"Qualificado");
});

test("commercial disposition requires exact unowned event and verifies write; repeats are inert", () => {
  const at = "2026-10-01T12:00:00Z";
  const ctx={Date}; vm.runInNewContext(codeSource+"\n"+classificationSource,ctx);
  const phone="+5511900000000", key={phone,at,messageId:"m",eventId:"e",disposition:"commercial_terminal"};
  let writes=0, row=["m","e",phone,at,"","route_pending","","unknown","pending"];
  ctx.findProcessedEvent_=()=>({eventRow:2});
  const sheet={getRange:(_r,c,_n,w)=>({getValues:()=>[row.slice(c-1,c-1+w)],setValues:([v])=>{writes++;row.splice(c-1,w,...v)}})};
  const apply=(i)=>ctx.registrarDestinoEventoRecebido_({getSheetByName:()=>sheet},i);
  for(const broken of [{messageId:"other"},{eventId:"other"},{phone:"+5511900000001"}])assert.equal(apply({...key,...broken}).ok,false);
  row[6]="existing";assert.equal(apply(key).ok,false);row[6]="";assert.equal(writes,0);
  assert.equal(apply(key).disposition,"commercial_terminal");assert.equal(apply(key).ok,true);assert.equal(writes,1);
  let saved;ctx.recordLeadMessageOnly_=(_s,leadRow,input,direction)=>{saved={leadRow,input,direction};return {eventId:"e"}};
  assert.equal(apply({...key,disposition:"external_context_review",text:"teste",messageType:"text"}).messageEventId,"e");
  assert.equal(saved.direction,"IN");assert.equal(saved.input.opportunityId,null);assert.equal(writes,1);
});
