import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(
  new URL("./OpportunityStore.gs", import.meta.url),
  "utf8",
);

function load({
  schemaEnabled = true,
  spreadsheet = null,
  reconcileGoogleAds = null,
  pendingStubs = null,
} = {}) {
  const sandbox = {
    Object,
    String,
    Number,
    Date,
    Utilities: {
      DigestAlgorithm: { SHA_256: "sha" },
      Charset: { UTF_8: "utf8" },
      computeDigest(_algorithm, value) {
        return Array.from({ length: 32 }, (_, index) =>
          String(value || "").charCodeAt(index % Math.max(String(value || "").length, 1)) || index,
        );
      },
      getUuid: () => "uuid",
      formatDate: () => "14/08/2026",
    },
    LockService: {
      getDocumentLock: () => ({
        waitLock() {},
        releaseLock() {},
      }),
      getScriptLock: () => ({
        waitLock() {},
        releaseLock() {},
      }),
    },
    SpreadsheetApp: {
      flush() {},
      openById() {
        if (!spreadsheet) throw new Error("test_spreadsheet_not_configured");
        return spreadsheet;
      },
    },
    CONFIG: {
      spreadsheetId: "synthetic-sheet",
      leadStageEventSheetName: "_LEAD_FASE_EVENTOS",
      eventSheetName: "_WHATSAPP_EVENTOS",
    },
    WHATSAPP_EVENT_HEADERS: Object.freeze([
      "Message ID",
      "Event ID",
      "Origem inicial canônica",
    ]),
    normalizePhone_(value) {
      const digits = String(value || "").replace(/\D/g, "");
      return digits ? `+${digits}` : "";
    },
    attributionSchemaEnabled_: () => schemaEnabled,
    segredoIdentidadeLead_: () => "s".repeat(43),
    versaoChaveIdentidadeLead_: () => "k1",
    pseudonimoIdentidadeLead_: (value) => `pid_k1_${String(value || "").replace(/\D/g, "")}`,
  };
  if (typeof reconcileGoogleAds === "function") {
    sandbox.reconciliarConversaoGoogleAdsComFase_ = reconcileGoogleAds;
  }
  vm.runInNewContext(
    `${source}\nglobalThis.__test = { registrarSelecaoPendenteAgendamento_, selecaoCadastroAindaPendente_, resolverRotaLead_, resolverRotaLeadComContexto_, criarOpportunityId_, resolverLinhaLeadCanonica_, resolverFaseSincronizada_, sincronizarFaseOportunidadeELead_, aplicarAtribuicaoOportunidade_, lerAtribuicaoOportunidade_, atribuicaoLegadaOportunidade_, normalizarAtribuicaoOportunidade_, vincularOportunidadeAoLead_, migrarPseudonimosIdentidadeLead, migrarSchemaAtribuicaoV1, garantirEstruturaIntegradaLead_, alinharCabecalhosSelecaoPendente_, OPPORTUNITY_STORE_CONFIG, OPPORTUNITY_HEADERS, OPPORTUNITY_ALL_HEADERS, OPPORTUNITY_ATTRIBUTION_HEADERS, OPPORTUNITY_STAGE_VALUES, LEAD_INTEGRATION_HEADERS, LEAD_ALL_INTEGRATION_HEADERS, LEAD_PROFILE_HEADERS };`,
    sandbox,
  );
  if (pendingStubs) Object.assign(sandbox, pendingStubs);
  return sandbox.__test;
}

function makeSheet(name, headers, rows) {
  const data = [headers.slice(), ...rows.map((row) => row.slice())];
  let writeCount = 0;
  let rangeCallCount = 0;
  let maxColumns = Math.max(...data.map((row) => row.length));
  return {
    data,
    getWriteCount: () => writeCount,
    getRangeCallCount: () => rangeCallCount,
    getName: () => name,
    getLastRow: () => data.length,
    getLastColumn: () => Math.max(...data.map((row) => row.length)),
    getMaxColumns: () => maxColumns,
    getMaxRows: () => data.length,
    insertColumnsAfter(_after, count) {
      writeCount += 1;
      maxColumns += Number(count) || 0;
    },
    getRange(row, column, rowCount = 1, columnCount = 1) {
      rangeCallCount += 1;
      const range = {
        getValue: () => data[row - 1]?.[column - 1] ?? "",
        getDisplayValue: () => String(data[row - 1]?.[column - 1] ?? ""),
        getValues: () => Array.from({ length: rowCount }, (_, rowOffset) =>
          Array.from({ length: columnCount }, (_, columnOffset) =>
            data[row - 1 + rowOffset]?.[column - 1 + columnOffset] ?? "",
          ),
        ),
        getFormulas: () => range.getValues().map((values) =>
          values.map((value) => typeof value === "string" && value.startsWith("=") ? value : ""),
        ),
        isBlank: () => range.getValues().every((values) => values.every((value) => value === "")),
        getDisplayValues: () => Array.from(
          { length: rowCount },
          (_, rowOffset) => Array.from(
            { length: columnCount },
            (_, columnOffset) => String(
              data[row - 1 + rowOffset]?.[column - 1 + columnOffset] ?? "",
            ),
          ),
        ),
        setValue(value) {
          writeCount += 1;
          while (data.length < row) data.push([]);
          data[row - 1][column - 1] = value;
          return range;
        },
        setValues(values) {
          writeCount += 1;
          values.forEach((valuesRow, rowOffset) => {
            valuesRow.forEach((value, columnOffset) => {
              while (data.length < row + rowOffset) data.push([]);
              data[row - 1 + rowOffset][column - 1 + columnOffset] = value;
            });
          });
          return range;
        },
        clearDataValidations() {
          return range;
        },
        createTextFinder(search) {
          return {
            matchEntireCell() {
              return this;
            },
            findAll() {
              return Array.from({length:rowCount}, (_,i) => row+i)
                .filter(r => String(data[r-1][column-1]).toLowerCase() === String(search).toLowerCase())
                .map(r => ({getRow:() => r}));
            },
            findNext() {
              for (let rowOffset = 0; rowOffset < rowCount; rowOffset += 1) {
                for (
                  let columnOffset = 0;
                  columnOffset < columnCount;
                  columnOffset += 1
                ) {
                  if (
                    String(
                      data[row - 1 + rowOffset]?.[
                        column - 1 + columnOffset
                      ] ?? "",
                    ) === String(search)
                  ) {
                    return { getRow: () => row + rowOffset };
                  }
                }
              }
              return null;
            },
          };
        },
      };
      return range;
    },
  };
}

test("one workbook keeps Amanda as the only Google Ads source", () => {
  const { OPPORTUNITY_STORE_CONFIG } = load();
  assert.equal(
    OPPORTUNITY_STORE_CONFIG.amandaSheetName,
    "Google Ads - Conversões",
  );
  assert.equal(OPPORTUNITY_STORE_CONFIG.danielSheetName, "Leads Dr. Daniel");
});

test("routing separates Amanda, Daniel, external and unresolved contacts", () => {
  const { resolverRotaLead_ } = load();
  assert.equal(
    resolverRotaLead_({ professional: "daniel" }).professional,
    "daniel",
  );
  assert.equal(
    resolverRotaLead_({ professional: "henrique" }).routeStatus,
    "nonlead",
  );
  assert.equal(
    resolverRotaLead_({ platform: "Google", reference: "G26LIFT" }).professional,
    "amanda",
  );
  assert.equal(
    resolverRotaLead_({ platform: "WhatsApp direto" }).routeStatus,
    "pending",
  );
});

test("the same event produces different opportunity ids by professional", () => {
  const { criarOpportunityId_ } = load();
  assert.notEqual(
    criarOpportunityId_("amanda", "event-1"),
    criarOpportunityId_("daniel", "event-1"),
  );
});

test("first attribution is immutable while a newer current touch advances", () => {
  const {
    aplicarAtribuicaoOportunidade_,
    lerAtribuicaoOportunidade_,
    OPPORTUNITY_ALL_HEADERS,
    OPPORTUNITY_STORE_CONFIG,
  } = load();
  const row = Array(OPPORTUNITY_ALL_HEADERS.length).fill("");
  row[0] = "opp-1";
  row[OPPORTUNITY_ALL_HEADERS.indexOf("Origem inicial canônica")] = "Meta Ads";
  row[OPPORTUNITY_ALL_HEADERS.indexOf("Canal inicial")] = "meta_ads";
  row[OPPORTUNITY_ALL_HEADERS.indexOf("Campanha inicial")] = "M26F02S";
  row[OPPORTUNITY_ALL_HEADERS.indexOf("Último toque em")] =
    "2026-08-15T10:00:00.000Z";
  const sheet = makeSheet(
    OPPORTUNITY_STORE_CONFIG.sheetName,
    Array.from(OPPORTUNITY_ALL_HEADERS),
    [row],
  );

  aplicarAtribuicaoOportunidade_(sheet, 2, {
    "Origem inicial canônica": "Google Ads",
    "Canal inicial": "google_ads",
    "Campanha inicial": "G26LIFT",
    "Origem da conversa atual": "Acesso direto",
    "Canal da conversa atual": "direct",
    "Caminho de conversão atual": "meta_site_return_whatsapp",
    "Campanha atual": "M26F02S",
    "Criativo atual": "C01H01",
    "Último toque em": "2026-08-15T12:00:00.000Z",
    "Status da jornada": "resolved",
  });
  const attribution = lerAtribuicaoOportunidade_(sheet, 2);

  assert.equal(attribution["Origem inicial canônica"], "Meta Ads");
  assert.equal(attribution["Canal inicial"], "meta_ads");
  assert.equal(attribution["Campanha inicial"], "M26F02S");
  assert.equal(attribution["Origem da conversa atual"], "Acesso direto");
  assert.equal(attribution["Canal da conversa atual"], "direct");
  assert.equal(attribution["Último toque em"], "2026-08-15T12:00:00.000Z");
});

test("reported origin fills CRM separately without overwriting observed touches", () => {
  const {
    aplicarAtribuicaoOportunidade_,
    lerAtribuicaoOportunidade_,
    OPPORTUNITY_ALL_HEADERS,
    OPPORTUNITY_STORE_CONFIG,
  } = load();
  const row = Array(OPPORTUNITY_ALL_HEADERS.length).fill("");
  row[0] = "opp-reported-1";
  row[OPPORTUNITY_ALL_HEADERS.indexOf("Origem inicial canônica")] = "Meta Ads";
  row[OPPORTUNITY_ALL_HEADERS.indexOf("Canal inicial")] = "meta_ads";
  row[OPPORTUNITY_ALL_HEADERS.indexOf("Origem da conversa atual")] = "Google Ads";
  row[OPPORTUNITY_ALL_HEADERS.indexOf("Canal da conversa atual")] = "google_ads";
  row[OPPORTUNITY_ALL_HEADERS.indexOf("Último toque em")] =
    "2026-08-15T12:00:00.000Z";
  const sheet = makeSheet(
    OPPORTUNITY_STORE_CONFIG.sheetName,
    Array.from(OPPORTUNITY_ALL_HEADERS),
    [row],
  );

  aplicarAtribuicaoOportunidade_(sheet, 2, {
    "Origem informada pelo paciente": "Indicação",
    "Confiança da origem informada": "patient_reported",
  });
  aplicarAtribuicaoOportunidade_(sheet, 2, {
    "Origem informada pelo paciente": "Instagram",
    "Confiança da origem informada": "patient_reported",
  });
  const attribution = lerAtribuicaoOportunidade_(sheet, 2);

  assert.equal(attribution["Origem inicial canônica"], "Meta Ads");
  assert.equal(attribution["Canal inicial"], "meta_ads");
  assert.equal(attribution["Origem da conversa atual"], "Google Ads");
  assert.equal(attribution["Canal da conversa atual"], "google_ads");
  assert.equal(attribution["Origem informada pelo paciente"], "Indicação");
  assert.equal(
    attribution["Confiança da origem informada"],
    "patient_reported",
  );
});

test("reported origin projects to LEADS only into blank dedicated fields", () => {
  const {
    vincularOportunidadeAoLead_,
    LEAD_ALL_INTEGRATION_HEADERS,
    OPPORTUNITY_STORE_CONFIG,
  } = load();
  const headers = Array.from(LEAD_ALL_INTEGRATION_HEADERS);
  const row = Array(headers.length).fill("");
  const sheet = makeSheet(
    OPPORTUNITY_STORE_CONFIG.amandaSheetName,
    headers,
    [row],
  );
  const baseOpportunity = {
    opportunityId: "opp-reported-1",
    professional: "amanda",
    lastEventId: "event-1",
    attribution: {
      "Origem inicial canônica": "Meta Ads",
      "Canal inicial": "meta_ads",
      "Origem da conversa atual": "Google Ads",
      "Canal da conversa atual": "google_ads",
      "Origem informada pelo paciente": "Indicação",
      "Confiança da origem informada": "patient_reported",
    },
  };

  vincularOportunidadeAoLead_(sheet, 2, baseOpportunity, "resolved");
  assert.equal(
    sheet.data[1][headers.indexOf("Origem informada pelo paciente")],
    "Indicação",
  );
  assert.equal(
    sheet.data[1][headers.indexOf("Confiança da origem informada")],
    "patient_reported",
  );

  vincularOportunidadeAoLead_(sheet, 2, {
    ...baseOpportunity,
    attribution: {
      ...baseOpportunity.attribution,
      "Origem informada pelo paciente": "Instagram",
    },
  }, "resolved");
  assert.equal(
    sheet.data[1][headers.indexOf("Origem informada pelo paciente")],
    "Indicação",
  );
  assert.equal(
    sheet.data[1][headers.indexOf("Origem inicial canônica")],
    "Meta Ads",
  );
  assert.equal(
    sheet.data[1][headers.indexOf("Origem da conversa atual")],
    "Google Ads",
  );
});

test("a later event never becomes first touch for a legacy blank opportunity", () => {
  const {
    aplicarAtribuicaoOportunidade_,
    lerAtribuicaoOportunidade_,
    OPPORTUNITY_ALL_HEADERS,
    OPPORTUNITY_STORE_CONFIG,
  } = load();
  const row = Array(OPPORTUNITY_ALL_HEADERS.length).fill("");
  row[0] = "opp-v1-legacy";
  row[OPPORTUNITY_ALL_HEADERS.indexOf("Referência inicial")] = "SITE-avaliacao-facial";
  row[OPPORTUNITY_ALL_HEADERS.indexOf("Plataforma inicial")] = "Orgânico/Conteúdo";
  const sheet = makeSheet(
    OPPORTUNITY_STORE_CONFIG.sheetName,
    Array.from(OPPORTUNITY_ALL_HEADERS),
    [row],
  );

  aplicarAtribuicaoOportunidade_(sheet, 2, {
    "Origem inicial canônica": "Google Ads",
    "Canal inicial": "google_ads",
    "Caminho de conversão inicial": "google_site_whatsapp",
    "Campanha inicial": "G26LIFT",
    "Origem da conversa atual": "Google Ads",
    "Canal da conversa atual": "google_ads",
    "Caminho de conversão atual": "google_site_whatsapp",
    "Campanha atual": "G26LIFT",
    "Último toque em": "2026-08-15T12:00:00.000Z",
    "Status da jornada": "resolved",
  }, { allowInitialFill: false });
  const attribution = lerAtribuicaoOportunidade_(sheet, 2);

  assert.equal(attribution["Origem inicial canônica"], "");
  assert.equal(attribution["Canal inicial"], "");
  assert.equal(attribution["Campanha inicial"], "");
  assert.equal(attribution["Origem da conversa atual"], "Google Ads");
  assert.equal(attribution["Campanha atual"], "G26LIFT");
});

test("ambiguous SITE history is not rewritten as organic or given a synthetic first-touch time", () => {
  const {
    atribuicaoLegadaOportunidade_,
    OPPORTUNITY_HEADERS,
  } = load();
  const columns = Object.fromEntries(
    OPPORTUNITY_HEADERS.map((header, index) => [header, index + 1]),
  );
  const row = Array(OPPORTUNITY_HEADERS.length).fill("");
  row[columns["Referência inicial"] - 1] = "SITE-avaliacao-facial";
  row[columns["Plataforma inicial"] - 1] = "Orgânico/Conteúdo";
  row[columns["Atribuição fixada em"] - 1] = "15/08/2026 10:00:00";
  row[columns["Criado em"] - 1] = "15/08/2026 10:01:00";
  const attribution = atribuicaoLegadaOportunidade_(row, columns);
  assert.equal(attribution["Origem inicial canônica"], "Desconhecida");
  assert.equal(attribution["Canal inicial"], "unknown");
  assert.equal(attribution["Caminho de conversão inicial"], "unknown");
  assert.equal(attribution["Confiança inicial"], "unknown");
  assert.equal(attribution["Motivo fallback inicial"], "legacy_source_ambiguous");
  assert.equal(attribution["Primeiro toque em"], "");
});

test("conflicting M26O01W history never invents a direct WhatsApp path", () => {
  const {
    atribuicaoLegadaOportunidade_,
    OPPORTUNITY_HEADERS,
  } = load();
  const columns = Object.fromEntries(
    OPPORTUNITY_HEADERS.map((header, index) => [header, index + 1]),
  );
  const row = Array(OPPORTUNITY_HEADERS.length).fill("");
  row[columns["Referência inicial"] - 1] = "M26O01W-C01H01-OT02";
  row[columns["Plataforma inicial"] - 1] = "Meta";

  const attribution = atribuicaoLegadaOportunidade_(row, columns);

  assert.equal(attribution["Origem inicial canônica"], "Meta Ads");
  assert.equal(attribution["Canal inicial"], "meta_ads");
  assert.equal(attribution["Caminho de conversão inicial"], "unknown");
  assert.equal(attribution["Motivo fallback inicial"], "legacy_path_conflict");
});

test("cervical campaign codes preserve distinct site and WhatsApp paths", () => {
  const {
    atribuicaoLegadaOportunidade_,
    OPPORTUNITY_HEADERS,
  } = load();
  const columns = Object.fromEntries(
    OPPORTUNITY_HEADERS.map((header, index) => [header, index + 1]),
  );

  const siteRow = Array(OPPORTUNITY_HEADERS.length).fill("");
  siteRow[columns["Referência inicial"] - 1] = "M26C02S-C07H01-lifting-cervical";
  siteRow[columns["Plataforma inicial"] - 1] = "Meta";
  const site = atribuicaoLegadaOportunidade_(siteRow, columns);
  assert.equal(site["Caminho de conversão inicial"], "meta_site_whatsapp");

  const directRow = Array(OPPORTUNITY_HEADERS.length).fill("");
  directRow[columns["Referência inicial"] - 1] = "M26C01W-C07H01";
  directRow[columns["Plataforma inicial"] - 1] = "Meta";
  const direct = atribuicaoLegadaOportunidade_(directRow, columns);
  assert.equal(direct["Caminho de conversão inicial"], "meta_whatsapp_direct");
});

test("resolved first and current campaign dimensions remain separate", () => {
  const { normalizarAtribuicaoOportunidade_ } = load();
  const attribution = normalizarAtribuicaoOportunidade_({
    platform: "Orgânico/Conteúdo",
    reference: "M26F02S-C01H01-avaliacao-facial",
    attribution: {
      resolved: true,
      initialOrigin: "Google orgânico",
      initialChannel: "organic_search",
      initialCampaignCode: "",
      initialCreativeCode: "",
      currentOrigin: "Meta Ads",
      currentChannel: "meta_ads",
      currentCampaignCode: "M26F02S",
      currentAdgroupCode: "ADSET01",
      currentCreativeCode: "C01H01",
      currentMetaCampaignId: "120000000000000000",
      currentMetaAdsetId: "120000000000000001",
      currentMetaAdId: "120000000000000002",
      conversionPath: "meta_site_return_whatsapp",
      reportedOrigin: " indicação ",
      reportedOriginConfidence: "observed",
    },
  });
  assert.equal(attribution["Origem inicial canônica"], "Google orgânico");
  assert.equal(attribution["Campanha inicial"], "");
  assert.equal(attribution["Criativo inicial"], "");
  assert.equal(attribution["Origem da conversa atual"], "Meta Ads");
  assert.equal(attribution["Campanha atual"], "M26F02S");
  assert.equal(attribution["Grupo/conjunto atual"], "ADSET01");
  assert.equal(attribution["Criativo atual"], "C01H01");
  assert.equal(attribution["Meta Adset ID atual"], "120000000000000001");
  assert.equal(attribution["Meta Ad ID atual"], "120000000000000002");
  assert.equal(attribution["Origem informada pelo paciente"], "Indicação");
  assert.equal(
    attribution["Confiança da origem informada"],
    "patient_reported",
  );
});

test("a later Google reference cannot replace a resolved Meta first touch", () => {
  const { normalizarAtribuicaoOportunidade_ } = load();
  const attribution = normalizarAtribuicaoOportunidade_({
    platform: "Google",
    reference: "G26BLEF-C03H01-blefaroplastia",
    attribution: {
      resolved: true,
      initialOrigin: "Meta Ads",
      initialChannel: "meta_ads",
      initialCampaignCode: "M26F02S",
      initialCreativeCode: "C01H01",
      currentOrigin: "Google Ads",
      currentChannel: "google_ads",
      currentCampaignCode: "G26BLEF",
      currentCreativeCode: "C03H01",
      conversionPath: "google_site_whatsapp",
    },
  });
  assert.equal(attribution["Origem inicial canônica"], "Meta Ads");
  assert.equal(attribution["Campanha inicial"], "M26F02S");
  assert.equal(attribution["Criativo inicial"], "C01H01");
  assert.equal(attribution["Origem da conversa atual"], "Google Ads");
  assert.equal(attribution["Campanha atual"], "G26BLEF");
  assert.equal(attribution["Criativo atual"], "C03H01");
});

test("identity migration dry-run performs zero sheet writes", () => {
  const opportunityHeaders = [
    "Opportunity ID",
    "Telefone (E.164)",
    "Telefone hash",
  ];
  const opportunitySheet = makeSheet(
    "_CRM_OPORTUNIDADES",
    opportunityHeaders,
    [["opp-1", "+5511900000000", "legacy-hash"]],
  );
  const stageSheet = makeSheet(
    "_LEAD_FASE_EVENTOS",
    ["Opportunity ID", "Telefone hash"],
    [["opp-1", "legacy-hash"]],
  );
  const spreadsheet = {
    getSheetByName(name) {
      if (name === "_CRM_OPORTUNIDADES") return opportunitySheet;
      if (name === "_LEAD_FASE_EVENTOS") return stageSheet;
      return null;
    },
  };
  const { migrarPseudonimosIdentidadeLead } = load({ spreadsheet });
  const result = migrarPseudonimosIdentidadeLead({ apply: false });
  assert.equal(result.ok, true);
  assert.equal(result.mode, "dry_run");
  assert.equal(result.opportunityRowsToUpdate, 1);
  assert.equal(result.stageRowsToUpdate, 1);
  assert.equal(opportunitySheet.getWriteCount(), 0);
  assert.equal(stageSheet.getWriteCount(), 0);
  assert.equal(opportunitySheet.data[1][2], "legacy-hash");
  assert.equal(stageSheet.data[1][1], "legacy-hash");
});

test("identity migration apply changes only the two pseudonym cells after confirmation", () => {
  const opportunitySheet = makeSheet(
    "_CRM_OPORTUNIDADES",
    ["Opportunity ID", "Telefone (E.164)", "Telefone hash", "Fase"],
    [["opp-1", "+5511900000000", "legacy-hash", "Qualificado"]],
  );
  const stageSheet = makeSheet(
    "_LEAD_FASE_EVENTOS",
    ["Opportunity ID", "Telefone hash", "Evento"],
    [["opp-1", "legacy-hash", "lead_qualified"]],
  );
  const spreadsheet = {
    getSheetByName(name) {
      if (name === "_CRM_OPORTUNIDADES") return opportunitySheet;
      if (name === "_LEAD_FASE_EVENTOS") return stageSheet;
      return null;
    },
  };
  const { migrarPseudonimosIdentidadeLead } = load({ spreadsheet });
  const result = migrarPseudonimosIdentidadeLead({
    apply: true,
    confirmation: "APLICAR_HMAC_IDENTIDADE_K1",
  });
  assert.equal(result.ok, true);
  assert.equal(result.mode, "applied");
  assert.equal(opportunitySheet.getWriteCount(), 1);
  assert.equal(stageSheet.getWriteCount(), 1);
  assert.equal(opportunitySheet.data[1][2], "pid_k1_5511900000000");
  assert.equal(stageSheet.data[1][1], "pid_k1_5511900000000");
  assert.equal(opportunitySheet.data[1][3], "Qualificado");
  assert.equal(stageSheet.data[1][2], "lead_qualified");
});

test("attribution schema dry-run reports the known duplicate without any writes", () => {
  const base = load();
  const headers = Array.from(base.OPPORTUNITY_HEADERS).concat("Encerrado em");
  const row = Array(headers.length).fill("");
  row[headers.indexOf("Opportunity ID")] = "opp-1";
  row[headers.indexOf("Referência inicial")] = "M26F02S-C01H01";
  row[headers.indexOf("Plataforma inicial")] = "Meta";
  const opportunitySheet = makeSheet("_CRM_OPORTUNIDADES", headers, [row]);
  const eventSheet = makeSheet(
    "_WHATSAPP_EVENTOS",
    ["Message ID", "Event ID"],
    [],
  );
  const amandaSheet = makeSheet("Google Ads - Conversões", ["Opportunity ID"], []);
  const danielSheet = makeSheet("Leads Dr. Daniel", ["Opportunity ID"], []);
  const spreadsheet = {
    getSheetByName(name) {
      if (name === "_CRM_OPORTUNIDADES") return opportunitySheet;
      if (name === "_WHATSAPP_EVENTOS") return eventSheet;
      if (name === "Google Ads - Conversões") return amandaSheet;
      if (name === "Leads Dr. Daniel") return danielSheet;
      return null;
    },
  };
  const { migrarSchemaAtribuicaoV1 } = load({ spreadsheet });
  const result = migrarSchemaAtribuicaoV1({ apply: false });
  assert.equal(result.ok, true);
  assert.equal(result.blocked, false);
  assert.equal(result.mode, "dry_run");
  assert.equal(result.duplicateHeaders.length, 1);
  assert.equal(result.duplicateHeaders[0].header, "Encerrado em");
  assert.equal(result.opportunityRowsToBackfill, 1);
  assert.equal(opportunitySheet.getWriteCount(), 0);
  assert.equal(eventSheet.getWriteCount(), 0);
  assert.equal(amandaSheet.getWriteCount(), 0);
  assert.equal(danielSheet.getWriteCount(), 0);
  assert.equal(headers.filter((header) => header === "Encerrado em").length, 2);
});

test("attribution schema dry-run blocks an unsupported duplicate without writes", () => {
  const base = load();
  const headers = Array.from(base.OPPORTUNITY_HEADERS).concat("Fase");
  const opportunitySheet = makeSheet("_CRM_OPORTUNIDADES", headers, []);
  const eventSheet = makeSheet(
    "_WHATSAPP_EVENTOS",
    ["Message ID", "Event ID"],
    [],
  );
  const amandaSheet = makeSheet("Google Ads - Conversões", ["Opportunity ID"], []);
  const danielSheet = makeSheet("Leads Dr. Daniel", ["Opportunity ID"], []);
  const spreadsheet = {
    getSheetByName(name) {
      if (name === "_CRM_OPORTUNIDADES") return opportunitySheet;
      if (name === "_WHATSAPP_EVENTOS") return eventSheet;
      if (name === "Google Ads - Conversões") return amandaSheet;
      if (name === "Leads Dr. Daniel") return danielSheet;
      return null;
    },
  };
  const { migrarSchemaAtribuicaoV1 } = load({ spreadsheet });
  const result = migrarSchemaAtribuicaoV1({ apply: false });
  assert.equal(result.ok, true);
  assert.equal(result.blocked, true);
  assert.equal(result.unsupportedDuplicateHeaders, 1);
  assert.equal(opportunitySheet.getWriteCount(), 0);
  assert.equal(eventSheet.getWriteCount(), 0);
});

test("attribution schema apply preserves existing first-touch dimensions and duplicate-column data", () => {
  const base = load();
  const headers = Array.from(base.OPPORTUNITY_HEADERS).concat(
    "Encerrado em",
    "Origem inicial canônica",
    "Campanha inicial",
  );
  const row = Array(headers.length).fill("");
  row[headers.indexOf("Opportunity ID")] = "opp-1";
  row[headers.indexOf("Referência inicial")] = "M26F02S-C01H01";
  row[headers.indexOf("Plataforma inicial")] = "Meta";
  row[headers.lastIndexOf("Encerrado em")] = "legacy-duplicate-value";
  row[headers.indexOf("Origem inicial canônica")] = "Google Ads";
  row[headers.indexOf("Campanha inicial")] = "G26FACE";
  const opportunitySheet = makeSheet("_CRM_OPORTUNIDADES", headers, [row]);
  const eventSheet = makeSheet(
    "_WHATSAPP_EVENTOS",
    ["Message ID", "Event ID"],
    [],
  );
  const amandaSheet = makeSheet("Google Ads - Conversões", ["Opportunity ID"], []);
  const danielSheet = makeSheet("Leads Dr. Daniel", ["Opportunity ID"], []);
  const spreadsheet = {
    getSheetByName(name) {
      if (name === "_CRM_OPORTUNIDADES") return opportunitySheet;
      if (name === "_WHATSAPP_EVENTOS") return eventSheet;
      if (name === "Google Ads - Conversões") return amandaSheet;
      if (name === "Leads Dr. Daniel") return danielSheet;
      return null;
    },
  };
  const { migrarSchemaAtribuicaoV1 } = load({ spreadsheet });
  const result = migrarSchemaAtribuicaoV1({
    apply: true,
    confirmation: "APLICAR_SCHEMA_ATRIBUICAO_V1",
  });
  assert.equal(result.ok, true);
  assert.equal(result.blocked, false);
  const finalHeaders = opportunitySheet.data[0];
  const finalRow = opportunitySheet.data[1];
  assert.equal(finalHeaders.filter((header) => header === "Encerrado em").length, 1);
  const legacyColumn = finalHeaders.indexOf("Encerrado em (legado duplicado)");
  assert.notEqual(legacyColumn, -1);
  assert.equal(finalRow[legacyColumn], "legacy-duplicate-value");
  assert.equal(
    finalRow[finalHeaders.indexOf("Origem inicial canônica")],
    "Google Ads",
  );
  assert.equal(finalRow[finalHeaders.indexOf("Campanha inicial")], "G26FACE");
  assert.equal(finalRow[finalHeaders.indexOf("Canal inicial")] || "", "");
});

test("attribution schema apply uses bounded batch calls for a production-sized workbook", () => {
  const base = load();
  const opportunityHeaders = Array.from(base.OPPORTUNITY_HEADERS);
  const opportunityRows = Array.from({ length: 220 }, (_, index) => {
    const row = Array(opportunityHeaders.length).fill("");
    row[opportunityHeaders.indexOf("Opportunity ID")] = `opp-${index + 1}`;
    row[opportunityHeaders.indexOf("Referência inicial")] = "G26FACE-C01H01";
    row[opportunityHeaders.indexOf("Plataforma inicial")] = "Google Ads";
    return row;
  });
  const opportunitySheet = makeSheet(
    "_CRM_OPORTUNIDADES",
    opportunityHeaders,
    opportunityRows,
  );
  const eventSheet = makeSheet(
    "_WHATSAPP_EVENTOS",
    ["Message ID", "Event ID"],
    [],
  );
  const visibleRows = opportunityRows.map((_, index) => [`opp-${index + 1}`]);
  const amandaSheet = makeSheet(
    "Google Ads - Conversões",
    ["Opportunity ID"],
    visibleRows,
  );
  const danielSheet = makeSheet(
    "Leads Dr. Daniel",
    ["Opportunity ID"],
    [],
  );
  const spreadsheet = {
    getSheetByName(name) {
      if (name === "_CRM_OPORTUNIDADES") return opportunitySheet;
      if (name === "_WHATSAPP_EVENTOS") return eventSheet;
      if (name === "Google Ads - Conversões") return amandaSheet;
      if (name === "Leads Dr. Daniel") return danielSheet;
      return null;
    },
  };
  const { migrarSchemaAtribuicaoV1 } = load({ spreadsheet });
  const result = migrarSchemaAtribuicaoV1({
    apply: true,
    confirmation: "APLICAR_SCHEMA_ATRIBUICAO_V1",
  });
  assert.equal(result.ok, true);
  assert.equal(result.opportunityRowsScanned, 220);
  assert.ok(opportunitySheet.getRangeCallCount() < 150);
  assert.ok(amandaSheet.getRangeCallCount() < 100);
});

test("schema flag off makes attribution writes and reads inert", () => {
  const {
    aplicarAtribuicaoOportunidade_,
    lerAtribuicaoOportunidade_,
    vincularOportunidadeAoLead_,
    OPPORTUNITY_HEADERS,
    OPPORTUNITY_STORE_CONFIG,
    LEAD_INTEGRATION_HEADERS,
  } = load({ schemaEnabled: false });
  const sheet = makeSheet(
    OPPORTUNITY_STORE_CONFIG.sheetName,
    Array.from(OPPORTUNITY_HEADERS),
    [Array(OPPORTUNITY_HEADERS.length).fill("")],
  );
  aplicarAtribuicaoOportunidade_(sheet, 2, {
    "Origem inicial canônica": "Meta Ads",
  }, { allowInitialFill: true });
  assert.deepEqual(
    JSON.parse(JSON.stringify(lerAtribuicaoOportunidade_(sheet, 2))),
    {},
  );
  assert.equal(sheet.data[0].length, OPPORTUNITY_HEADERS.length);

  const leadSheet = makeSheet(
    OPPORTUNITY_STORE_CONFIG.amandaSheetName,
    Array.from(LEAD_INTEGRATION_HEADERS),
    [Array(LEAD_INTEGRATION_HEADERS.length).fill("")],
  );
  vincularOportunidadeAoLead_(leadSheet, 2, {
    opportunityId: "opp-reported-off",
    professional: "amanda",
    attribution: {
      "Origem informada pelo paciente": "Indicação",
      "Confiança da origem informada": "patient_reported",
    },
  }, "resolved");
  assert.equal(
    leadSheet.data[0].includes("Origem informada pelo paciente"),
    false,
  );
});

test("integrated LEADS schema appends the patient name without shifting existing columns", () => {
  const {
    garantirEstruturaIntegradaLead_,
    LEAD_PROFILE_HEADERS,
  } = load({ schemaEnabled: false });
  const originalHeaders = [
    "Data do contato",
    "Referência da campanha",
    "Telefone (E.164)",
    "E-mail",
  ];
  const sheet = makeSheet("Google Ads - Conversões", originalHeaders, []);

  garantirEstruturaIntegradaLead_(sheet);

  assert.deepEqual(sheet.data[0].slice(0, 4), originalHeaders);
  assert.equal(
    sheet.data[0].filter(
      (header) => header === LEAD_PROFILE_HEADERS[0],
    ).length,
    1,
  );
});

test("a follow-up without attribution inherits its open Amanda opportunity", () => {
  const {
    resolverRotaLeadComContexto_,
    OPPORTUNITY_HEADERS,
    OPPORTUNITY_STORE_CONFIG,
  } = load();
  const opportunityRow = Array(OPPORTUNITY_HEADERS.length).fill("");
  opportunityRow[0] = "opp-amanda-1";
  opportunityRow[1] = "+5511900005416";
  opportunityRow[3] = "amanda";
  opportunityRow[4] = OPPORTUNITY_STORE_CONFIG.amandaSheetName;
  opportunityRow[5] = "127";
  opportunityRow[6] = "open";
  const opportunitySheet = {
    getLastRow: () => 2,
    getRange: () => ({
      getDisplayValues: () => [opportunityRow],
    }),
  };
  const spreadsheet = {
    getSheetByName: (name) =>
      name === OPPORTUNITY_STORE_CONFIG.sheetName
        ? opportunitySheet
        : null,
  };

  const route = resolverRotaLeadComContexto_(spreadsheet, {
    phone: "+5511900005416",
    platform: "WhatsApp direto",
    text: "Aonde fica seu endereço?",
  });

  assert.equal(route.professional, "amanda");
  assert.equal(route.routeStatus, "resolved_by_open_opportunity");
  assert.equal(route.opportunityId, "opp-amanda-1");
  assert.equal(route.leadRow, 127);
  assert.equal(route.sheetName, "Google Ads - Conversões");
});

test("an ambiguous open opportunity never crosses Amanda and Daniel", () => {
  const {
    resolverRotaLeadComContexto_,
    OPPORTUNITY_HEADERS,
    OPPORTUNITY_STORE_CONFIG,
  } = load();
  const amanda = Array(OPPORTUNITY_HEADERS.length).fill("");
  amanda[0] = "opp-amanda-1";
  amanda[1] = "+5511999999999";
  amanda[3] = "amanda";
  amanda[4] = OPPORTUNITY_STORE_CONFIG.amandaSheetName;
  amanda[6] = "open";
  const daniel = [...amanda];
  daniel[0] = "opp-daniel-1";
  daniel[3] = "daniel";
  daniel[4] = OPPORTUNITY_STORE_CONFIG.danielSheetName;
  const opportunitySheet = {
    getLastRow: () => 3,
    getRange: () => ({ getDisplayValues: () => [amanda, daniel] }),
  };
  const spreadsheet = {
    getSheetByName: (name) =>
      name === OPPORTUNITY_STORE_CONFIG.sheetName
        ? opportunitySheet
        : null,
  };

  const route = resolverRotaLeadComContexto_(spreadsheet, {
    phone: "+5511999999999",
    platform: "WhatsApp direto",
  });

  assert.equal(route.professional, "unknown");
  assert.equal(route.routeStatus, "pending");
  assert.equal(route.sheetName, "");
});

test("an explicit opportunity id wins and a phone-only duplicate fails closed", () => {
  const {
    resolverLinhaLeadCanonica_,
    LEAD_INTEGRATION_HEADERS,
  } = load();
  const headers = [
    "Data do contato",
    "ReferÃªncia da campanha",
    "Telefone (E.164)",
    "Nome",
    "SituaÃ§Ã£o do lead",
    "Data da situaÃ§Ã£o",
    ...Array.from(LEAD_INTEGRATION_HEADERS),
  ];
  const opportunityColumn = headers.indexOf("Opportunity ID");
  const first = Array(headers.length).fill("");
  first[2] = "+5511999999999";
  first[opportunityColumn] = "opp-1";
  const second = first.slice();
  second[opportunityColumn] = "opp-2";
  const sheet = makeSheet("Google Ads - ConversÃµes", headers, [first, second]);

  assert.equal(
    resolverLinhaLeadCanonica_(sheet, "opp-1", "+5511999999999").row,
    2,
  );
  assert.equal(
    resolverLinhaLeadCanonica_(sheet, "", "+5511999999999").reason,
    "ambiguous_phone",
  );
  assert.equal(
    resolverLinhaLeadCanonica_(sheet, "opp-missing", "+5511999999999")
      .reason,
    "opportunity_id_not_found_in_visible_sheet",
  );
});

test("canonical phase sync updates CRM and visible row once and permits human correction", () => {
  const reconciliationCalls = [];
  const {
    sincronizarFaseOportunidadeELead_,
    OPPORTUNITY_HEADERS,
    OPPORTUNITY_STAGE_VALUES,
    LEAD_INTEGRATION_HEADERS,
    OPPORTUNITY_STORE_CONFIG,
  } = load({
    reconcileGoogleAds(_spreadsheet, details) {
      reconciliationCalls.push({ ...details });
      return { ok: true, ready: details.stage !== "Novo" };
    },
  });
  const opportunity = Array(OPPORTUNITY_HEADERS.length).fill("");
  opportunity[0] = "opp-1";
  opportunity[1] = "+5511999999999";
  opportunity[3] = "amanda";
  opportunity[4] = OPPORTUNITY_STORE_CONFIG.amandaSheetName;
  opportunity[5] = 2;
  opportunity[6] = "open";
  opportunity[7] = "Novo";
  opportunity[22] = 1;
  const opportunitySheet = makeSheet(
    OPPORTUNITY_STORE_CONFIG.sheetName,
    Array.from(OPPORTUNITY_HEADERS),
    [opportunity],
  );
  const leadHeaders = [
    "Data do contato",
    "ReferÃªncia da campanha",
    "Telefone (E.164)",
    "Nome",
    "SituaÃ§Ã£o do lead",
    "Data da situaÃ§Ã£o",
    ...Array.from(LEAD_INTEGRATION_HEADERS),
  ];
  const versionHeader = Array.from(LEAD_INTEGRATION_HEADERS).find(
    (header) => header.startsWith("Vers"),
  );
  const lead = Array(leadHeaders.length).fill("");
  lead[2] = "+5511999999999";
  lead[4] = "Novo";
  lead[leadHeaders.indexOf("Opportunity ID")] = "opp-1";
  lead[leadHeaders.indexOf(versionHeader)] = 1;
  const leadSheet = makeSheet(
    OPPORTUNITY_STORE_CONFIG.amandaSheetName,
    leadHeaders,
    [lead],
  );
  const spreadsheet = {
    getSheetByName(name) {
      if (name === OPPORTUNITY_STORE_CONFIG.sheetName) return opportunitySheet;
      if (name === OPPORTUNITY_STORE_CONFIG.amandaSheetName) return leadSheet;
      return null;
    },
  };

  const advanced = sincronizarFaseOportunidadeELead_(spreadsheet, {
    opportunityId: "opp-1",
    stage: "Consulta agendada",
    at: new Date("2026-08-14T12:00:00Z"),
  });
  assert.equal(advanced.ok, true);
  assert.equal(advanced.changed, true);
  assert.equal(opportunitySheet.data[1][7], "Consulta agendada");
  assert.equal(leadSheet.data[1][4], "Consulta agendada");
  assert.equal(opportunitySheet.data[1][22], 2);
  assert.equal(
    leadSheet.data[1][leadHeaders.indexOf(versionHeader)],
    2,
  );

  const repeated = sincronizarFaseOportunidadeELead_(spreadsheet, {
    opportunityId: "opp-1",
    stage: "Consulta agendada",
  });
  assert.equal(repeated.changed, false);
  assert.equal(opportunitySheet.data[1][22], 2);

  const corrected = sincronizarFaseOportunidadeELead_(spreadsheet, {
    opportunityId: "opp-1",
    stage: "Qualificado",
    humanOverride: true,
  });
  assert.equal(corrected.ok, true);
  assert.equal(opportunitySheet.data[1][7], "Qualificado");
  assert.equal(leadSheet.data[1][4], "Qualificado");
  assert.equal(opportunitySheet.data[1][22], 3);
  assert.deepEqual(
    reconciliationCalls.map((entry) => entry.stage),
    ["Consulta agendada", "Consulta agendada", "Qualificado"],
  );
});

test("automatic sync refuses an equal-rank qualified/non-qualified conflict", () => {
  const { resolverFaseSincronizada_ } = load();
  assert.equal(
    resolverFaseSincronizada_("Qualificado", "N\u00e3o qualificado", {
      stage: "Qualificado",
    }).reason,
    "ambiguous_stage_conflict",
  );
});

test("aligns the known pending appointment headers without moving existing data", () => {
  const { alinharCabecalhosSelecaoPendente_ } = load();
  const headers = ["Event ID", "Opportunity ID", "Telefone", "Profissional",
    "Data escolhida", "Horário escolhido", "Estado", "Criado em", "Confirmado em"];
  const row = ["synthetic-event", "synthetic-opportunity", "+5511999990101", "amanda",
    "2026-11-20", "15:00", "selected_pending_human", new Date("2026-11-10T14:00:00Z"), ""];
  const sheet = makeSheet("_AGENDAMENTOS_PENDENTES", ["", ...headers, "Extra"], [[...row, "", "other"]]);

  assert.equal(alinharCabecalhosSelecaoPendente_(sheet, headers), true);
  assert.deepEqual(sheet.data, [[...headers, "", "Extra"], [...row, "", "other"]]);
  assert.equal(alinharCabecalhosSelecaoPendente_(sheet, headers), true);
  assert.equal(sheet.getWriteCount(), 1);
});

test("leaves unknown pending appointment layouts and populated column J untouched", () => {
  const { alinharCabecalhosSelecaoPendente_ } = load();
  const headers = ["Event ID", "Opportunity ID", "Telefone", "Profissional",
    "Data escolhida", "Horário escolhido", "Estado", "Criado em", "Confirmado em"];
  const altered = ["Extra", ...headers];
  const occupied = ["", ...headers];
  const sheetWithOtherHeaders = makeSheet("_AGENDAMENTOS_PENDENTES", altered, []);
  const sheetWithDataInJ = makeSheet("_AGENDAMENTOS_PENDENTES", occupied, [
    Array(9).fill("").concat("preserve-me"),
  ]);

  for (const sheet of [sheetWithOtherHeaders, sheetWithDataInJ]) {
    assert.equal(alinharCabecalhosSelecaoPendente_(sheet, headers), false);
    assert.equal(sheet.getWriteCount(), 0);
  }
});

test("shared service opening with acquisition hints waits for the patient choice", () => {
  const { resolverRotaLead_ } = load();
  const opening = { professional: "amanda", reference: "SITE-LIV", text:
    "Meu interesse e: cirurgia plastica/estetica, cardiologia ou duvida sobre procedimento. Origem do contato: site LIV Faria Lima" };
  assert.equal(resolverRotaLead_(opening).routeStatus, "pending");
  const next = resolverRotaLead_({ professional: "daniel", text: "Preciso de avaliação cardiológica." });
  assert.equal(next.professional, "daniel");
});

function activeOpportunity(stage = "Novo") {
  const { OPPORTUNITY_ALL_HEADERS: headers } = load();
  const row = Array(headers.length).fill("");
  row.splice(0, 8, "opp", "+55000", "", "amanda", "lead", "2", "open", stage);
  return makeSheet("_CRM_OPORTUNIDADES", headers, [row]);
}

test("cadastro exige a última escolha pendente da mesma pessoa, oportunidade, data e hora", () => {
  const { selecaoCadastroAindaPendente_: pending } = load();
  const headers = "Event ID|Opportunity ID|Telefone|Profissional|Data escolhida|Horário escolhido|Estado|Criado em|Confirmado em".split("|");
  const row = ["evt", "opp", "+55000", "amanda", "2026-12-21", "14:00", "selected_pending_human", new Date(), ""];
  const input = { phone: "+55000", professional: "amanda", registration: {
    selectionId: "evt", opportunityId: "opp", scheduledDate: "2026-12-21", scheduledTime: "14:00",
  } };
  const crm = activeOpportunity();
  const check = (...rows) => pending({ getSheetByName: name => name === crm.getName() ? crm : makeSheet("pending", headers, rows) }, input);
  assert.equal(check(row), true);
  assert.equal(check(row, row), false);
  assert.equal(check([...row.slice(0, 8), false]), false);
  assert.equal(check(["prior", ...row.slice(1, 6), "confirmed_human", new Date(), new Date()], row), false);
  for (const i of [0,1,2,3,4,5,6,8]) {
    const changed = row.slice();
    changed[i] = "changed";
    assert.equal(check(changed), false);
    if (i !== 2) assert.equal(check(row, changed), false);
  }
  for (const [index, value] of [[1, "+55123"], [3, "daniel"], [6, "closed"], [7, "Consulta agendada"], [7, ""]]) {
    const saved = crm.data[1][index];
    crm.data[1][index] = value;
    assert.equal(check(row), false);
    crm.data[1][index] = saved;
  }
  assert.equal(crm.getWriteCount(), 0);
});


function replaySelection(rows, changes = {}, stage = "Novo") {
  const headers = ["Event ID", "Opportunity ID", "Telefone", "Profissional",
    "Data escolhida", "Horário escolhido", "Estado", "Criado em", "Confirmado em"];
  const sheet = makeSheet("_AGENDAMENTOS_PENDENTES", headers, rows);
  const crm = activeOpportunity(stage);
  let updates = 0;
  sheet.appendRow = row => sheet.data.push(row);
  const api = load({
    spreadsheet: { getSheetByName: name => name === sheet.getName() ? sheet : name === crm.getName() ? crm : null },
    pendingStubs: {
      Utilities: {formatDate(date,zone,pattern) {
        assert.equal(zone,"America/Sao_Paulo");
        const format = new Intl.DateTimeFormat("sv-SE",{timeZone:zone,
          year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit"});
        const [day,time] = format.format(date).split(" ");
        return pattern === "yyyy-MM-dd" ? day : time;
      }},
      atualizarOportunidadeClassificada_: () => { updates++; },
    },
  });
  const result = api.registrarSelecaoPendenteAgendamento_({
    phone:"+55000", professional:"Dra. Amanda", opportunityId:"opp", eventId:"evt",
    scheduledDate:"2026-12-21", scheduledTime:"14:00", ...changes,
  });
  return { result, updates, writes:sheet.getWriteCount() + crm.getWriteCount(), rows:sheet.data.length - 1 };
}

function selectionEndpoint(action, appointment, write, secret = "synthetic-secret") {
  let locked = false;
  const api = {
    LockService: { getScriptLock: () => ({
      tryLock: () => (locked = true), hasLock: () => locked, releaseLock: () => { locked = false; },
    }) },
    PropertiesService: { getScriptProperties: () => ({getProperty: () => "synthetic-secret"}) },
    registrarSelecaoPendenteAgendamento_: payload => {
      assert.ok(locked);
      return write(payload);
    },
  };
  vm.runInNewContext(readFileSync(new URL("./Code.gs", import.meta.url), "utf8"), api);
  api.json_ = data => data;
  const response = api.doPost({postData: {contents: JSON.stringify({secret, action, appointment})}});
  assert.equal(locked, false);
  return response;
}

test("Central compatível mantém a ação anterior e identifica a escolha na nova", () => {
  const appointment = {eventId: "evt", scheduledDate: "2026-12-21", scheduledTime: "14:00"};
  for (const action of ["record_pending_appointment_selection", "record_checked_pending_appointment_selection"]) {
    let writes = 0;
    const process = payload => {
      writes++;
      return replaySelection([], payload).result;
    };
    assert.equal(selectionEndpoint(action, appointment, process, "wrong").error, "unauthorized");
    const receipt = selectionEndpoint(action, appointment, process);
    assert.equal(writes, 1);
    assert.equal(receipt.created, true);
    assert.equal(receipt.selectionId, action === "record_checked_pending_appointment_selection" ? "evt" : undefined);
    assert.equal(receipt.state, "selected_pending_human");
  }
});

const closedSelection = ["evt","opp","+55000","amanda","2026-12-21","14:00",
  "confirmed_human", new Date(), new Date("2026-12-13T15:00:00Z")];

test("a confirmed selection replay preserves the clinic decision and produces no alert", async () => {
  const {result,updates,writes,rows} = replaySelection([closedSelection]);
  assert.equal(result.preservedClosed,true);
  assert.deepEqual([updates,writes,rows],[0,0,1]);
  const {completeSelectedAppointment} = await import("../../netlify/functions/ycloud-webhook.mjs");
  const forbidden = () => assert.fail("unexpected effect");
  const answer = await completeSelectedAppointment({
    eventId:"evt", opportunityId:"opp", patientPhone:"+55000", text:"confirmo",
    selection:{professional:"Dra. Amanda",scheduledDate:"2026-12-21",scheduledTime:"14:00"},
  }, {
    deliverSheetsActionImpl:async (action, {appointment}) => {
      assert.equal(action,"record_checked_pending_appointment_selection");
      const receipt = selectionEndpoint(action, appointment, payload => replaySelection([closedSelection], payload).result);
      return {ok:receipt.ok,responseData:receipt};
    },
    sendAppointmentEmailImpl:forbidden, completeReviewAlertImpl:forbidden, beginRegistrationImpl:forbidden,
  });
  assert.equal(answer.status,"preserved_closed");
  assert.equal(answer.reserved,false);
});

test("ambiguous, incomplete or conflicting receipts never reopen the lead or suppress review", () => {
  for (const [i,value] of [[1,"other"],[2,"+55001"],[3,"daniel"],[4,"2026-12-22"],
    [5,"14:30"],[6,"selected_pending_human"],[6,"unknown"],[8,""],[8,"invalid"]]) {
    const row = [...closedSelection];
    row[i] = value;
    const {result,updates,writes} = replaySelection([row]);
    assert.equal(result.ok,false, String(i));
    assert.equal(result.preservedClosed,undefined);
    assert.deepEqual([updates,writes],[0,0]);
  }
  assert.equal(replaySelection([closedSelection,closedSelection]).result.ok,false);
});

test("uma escolha diferente permanece disponível e a repetição não regrava a ficha", () => {
  const pending = [...closedSelection.slice(0,6),"selected_pending_human",new Date(),""];
  const fresh = replaySelection([closedSelection],{eventId:"new",scheduledTime:"15:30"});
  assert.equal(fresh.result.created,true);
  assert.equal(fresh.rows,2);
  const retry = replaySelection([pending]);
  assert.equal(retry.result.duplicate,true);
  assert.equal(retry.result.preservedClosed,undefined);
  assert.equal(retry.rows,1);
  assert.equal(retry.updates,0);
  assert.equal(retry.writes,0);
});

test("outro evento no horário confirmado e cadastros já agendados pedem conferência sem reabrir", () => {
  for (const replay of [
    replaySelection([closedSelection], {eventId: "new"}),
    replaySelection([], {eventId: "new"}, "Consulta agendada"),
    replaySelection([], {eventId: "new"}, "Consulta realizada"),
    replaySelection([], {eventId: "new"}, ""),
    replaySelection([], {eventId: ""}),
    replaySelection([], {phone: "+55123"}),
  ]) {
    assert.equal(replay.result.ok,false);
    assert.equal(replay.result.preservedClosed,undefined);
    assert.equal(replay.updates,0);
    assert.equal(replay.writes,0);
  }
});


test("date and time cells are matched in Sao Paulo and never override an explicit conflicting id", () => {
  const row = [...closedSelection];
  row[4] = new Date("2026-12-21T03:00:00Z");
  row[5] = new Date("2026-12-21T17:00:00Z");
  assert.equal(replaySelection([row]).result.preservedClosed,true);
  for (const change of [{opportunityId:"other"},{scheduledTime:"17:00"},{scheduledDate:"2026-12-22"}]) {
    const replay = replaySelection([row],change);
    assert.equal(replay.result.ok,false);
    assert.equal(replay.updates,0);
  }
});

test("uma resposta não cria colunas nem grava em CRM com destinos divergentes", () => {
  const context = vm.createContext({});
  vm.runInContext(source, context);
  const headers = vm.runInContext("cabecalhosOportunidadeAtivos_().slice()", context);
  let row = headers;
  const sheet = {getLastColumn: () => row.length, getRange: () => ({getDisplayValues: () => [row]})};
  const book = {getSheetByName: () => sheet};
  assert.equal(context.planilhaValidaParaResposta_(book), sheet);
  for (const index of [0, 4, 7, 12, 22, 24]) {
    row = headers.slice();
    [row[index], row[index + 1]] = [row[index + 1], row[index]];
    assert.equal(context.planilhaValidaParaResposta_(book), null);
  }
  for (row of [headers.slice(1), headers.concat("  FASE "), headers.filter(h => h !== "Fase")]) {
    assert.equal(context.resolverOportunidadeCanonica_(book, {verifyResponseHeaders:true}).reason, "opportunity_headers_mismatch");
  }
});

test("o CRM real admite somente a coluna histórica conhecida depois do núcleo", () => {
  const ctx=vm.createContext({attributionSchemaEnabled_:()=>true});
  vm.runInContext(source,ctx);
  const headers=vm.runInContext("OPPORTUNITY_ALL_HEADERS.slice()",ctx);
  const n=vm.runInContext("OPPORTUNITY_HEADERS.length",ctx);
  const sheet={getLastColumn:()=>headers.length,getRange:()=>({getDisplayValues:()=>[headers]})};
  const book={getSheetByName:()=>sheet};
  headers.splice(n,0,"Encerrado em (legado duplicado)");
  assert.equal(ctx.planilhaValidaParaResposta_(book),sheet);
  headers[n]="Outra coluna"; assert.equal(ctx.planilhaValidaParaResposta_(book),null);
  headers[n]="Encerrado em (legado duplicado)";
  headers.splice(5,0,headers[n]); assert.equal(ctx.planilhaValidaParaResposta_(book),null);
});
