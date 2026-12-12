import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

const source = readFileSync(new URL("./google-ads-search-review-email.js", import.meta.url), "utf8");

function loadFunction(name) {
  return runInNewContext(`${source}\n;${name};`, {
    console,
    Date,
    Intl,
    Number,
    String,
    Object,
    Array,
    Set,
    Map,
    RegExp,
    Math,
    JSON,
    Utilities: {
      formatDate(date) {
        return date.toISOString().slice(0, 10);
      },
    },
  });
}

test("a rotina não contém chamadas de mutação do Google Ads", () => {
  const forbidden = [
    ".createNegativeKeyword(",
    ".newKeywordBuilder(",
    ".setBudget(",
    ".setAmount(",
    ".setBid(",
    ".pause(",
    ".enable(",
    "AdsApp.mutate(",
    "AdsApp.mutateAll(",
  ];
  forbidden.forEach((token) => assert.equal(source.includes(token), false, token));
});

test("protege linguagem leiga legítima de negativa automática", () => {
  const classify = loadFunction("classifySearchTerm");
  assert.equal(classify("plástica das pálpebras").kind, "protected_lay_term");
  assert.equal(classify("cirurgia de orelha de abano").kind, "protected_lay_term");
});

test("separa preço de irrelevância", () => {
  const classify = loadFunction("classifySearchTerm");
  assert.equal(classify("quanto custa lifting facial").kind, "price_intent");
  assert.equal(classify("lifting facial preço").kind, "price_intent");
  assert.equal(classify("curso de blefaroplastia").kind, "negative_candidate");
});

test("reconhece os procedimentos dos pilotos secundários e o orçamento total vigente", () => {
  const classify = loadFunction("classifySearchTerm");
  const config = loadFunction("CONFIG");
  assert.equal(classify("mastopexia sem prótese").kind, "relevant");
  assert.equal(classify("lipoaspiração em são paulo").kind, "relevant");
  assert.equal(classify("abdominoplastia").kind, "relevant");
  assert.equal(config.totalDailyBudgetReference, 103);
});

test("sugere positiva exata apenas para termo compatível com evidência mínima", () => {
  const buildSuggestions = loadFunction("buildSuggestions");
  const suggestions = buildSuggestions({
    searchTerms: [{
      campaign: "S_BR_SP_BLEFAROPLASTIA",
      adGroup: "AG_BLEFAROPLASTIA",
      searchTerm: "blefaroplastia superior",
      clicks: 4,
      cost: 12,
      conversions: 0,
    }],
    keywords: [],
    directNegatives: [],
    thirtyDayCampaigns: [],
    conversionActions: [],
    changes: [],
  });
  assert.equal(suggestions.some((row) => row.change.includes("[blefaroplastia superior]")), true);
});

test("negativa proposta é exata e nunca aplicada", () => {
  const buildSuggestions = loadFunction("buildSuggestions");
  const suggestions = buildSuggestions({
    searchTerms: [{
      campaign: "S_BR_SP_BLEFAROPLASTIA",
      adGroup: "AG_BLEFAROPLASTIA",
      searchTerm: "curso de blefaroplastia",
      clicks: 3,
      cost: 8,
      conversions: 0,
    }],
    keywords: [],
    directNegatives: [],
    thirtyDayCampaigns: [],
    conversionActions: [],
    changes: [],
  });
  assert.equal(suggestions[0].change.includes("adicionar [curso de blefaroplastia] como negativa exata"), true);
  assert.equal(suggestions[0].guardrail.includes("nunca aplicar automaticamente"), true);
});

test("segunda-feira gera revisão semanal", () => {
  const createContext = loadFunction("createRunContext");
  const context = createContext(new Date("2026-08-17T12:00:00.000Z"));
  assert.equal(context.today, "2026-08-17");
  assert.equal(context.isWeekly, true);
  assert.equal(context.week.start, "2026-08-10");
  assert.equal(context.week.end, "2026-08-16");
});

test("primeiro dia útil do mês é identificado sem marcar fim de semana", () => {
  const firstBusinessDay = loadFunction("isFirstBusinessDay");
  assert.equal(firstBusinessDay("2026-08-03"), true);
  assert.equal(firstBusinessDay("2026-08-01"), false);
  assert.equal(firstBusinessDay("2026-08-04"), false);
});

test("HTML escapa conteúdo potencialmente interpretável", () => {
  const escapeHtml = loadFunction("html");
  assert.equal(escapeHtml("<script>'x' & \"y\"</script>"), "&lt;script&gt;&#39;x&#39; &amp; &quot;y&quot;&lt;/script&gt;");
});

test("falha de fonte não vira falso zero de lead qualificado", () => {
  const buildAlerts = loadFunction("buildCriticalAlerts");
  const alerts = buildAlerts({
    sourceStatus: {
      yesterdayCampaigns: false,
      dailyCampaigns: false,
      policyIssues: false,
      thirtyDayCampaigns: true,
      conversionActions: false,
      conversionSettings: false,
      landingHealth: false,
    },
    thirtyDayCampaigns: [{ impressions: 1000, clicks: 100, cost: 500, conversions: 0, allConversions: 0 }],
    conversionActions: [],
  });
  assert.equal(alerts.some((row) => row.title.includes("Nenhum lead qualificado")), false);
});

test("zero qualificado só gera alerta quando a consulta foi concluída", () => {
  const buildAlerts = loadFunction("buildCriticalAlerts");
  const alerts = buildAlerts({
    sourceStatus: {
      yesterdayCampaigns: false,
      dailyCampaigns: false,
      policyIssues: false,
      thirtyDayCampaigns: true,
      conversionActions: true,
      conversionSettings: false,
      landingHealth: false,
    },
    thirtyDayCampaigns: [{ impressions: 1000, clicks: 100, cost: 500, conversions: 0, allConversions: 0 }],
    conversionActions: [],
  });
  assert.equal(alerts.some((row) => row.title.includes("Nenhum lead qualificado")), true);
  assert.equal(alerts[0].evidence.includes("não prova zero leads reais"), true);
});

test("anomalia usa o mesmo dia da semana e exige diferença absoluta", () => {
  const anomaly = loadFunction("accountSameWeekdayAnomaly");
  const rows = [
    { date: "2026-08-14", cost: 100 },
    { date: "2026-08-07", cost: 20 },
    { date: "2026-07-31", cost: 20 },
    { date: "2026-07-24", cost: 20 },
    { date: "2026-07-17", cost: 20 },
  ];
  const result = anomaly(rows);
  assert.equal(result.samples, 4);
  assert.equal(result.isAnomaly, true);
});

test("decisões do e-mail usam as quatro filas operacionais", () => {
  const normalize = loadFunction("normalizeDecision");
  assert.equal(normalize("corrigir"), "Corrigir agora");
  assert.equal(normalize("testar"), "Pode testar");
  assert.equal(normalize("observar"), "Aguardar dados");
  assert.equal(normalize("não alterar"), "Não alterar");
});

test("consolida variações de preço por campanha e grupo", () => {
  const buildSuggestions = loadFunction("buildSuggestions");
  const suggestions = buildSuggestions({
    searchTerms: [
      { campaign: "S_BR_SP_BLEFAROPLASTIA", adGroup: "AG_BLEFAROPLASTIA", searchTerm: "blefaroplastia preço", clicks: 2, cost: 8, conversions: 0 },
      { campaign: "S_BR_SP_BLEFAROPLASTIA", adGroup: "AG_BLEFAROPLASTIA", searchTerm: "valor blefaroplastia", clicks: 3, cost: 12, conversions: 1 },
    ],
    keywords: [], directNegatives: [], sharedNegatives: [], thirtyDayCampaigns: [],
    conversionActions: [], changes: [], funnelAggregates: [],
  });
  const price = suggestions.filter((row) => row.problem.includes("Intenção explícita de preço"));
  assert.equal(price.length, 1);
  assert.equal(price[0].evidence.includes("2 consulta(s); 5 cliques; R$ 20,00"), true);
});

test("preserva roteamentos verificados e sinaliza autobloqueio cervical", () => {
  const buildSuggestions = loadFunction("buildSuggestions");
  const suggestions = buildSuggestions({
    searchTerms: [], keywords: [], sharedNegatives: [], thirtyDayCampaigns: [],
    conversionActions: [], changes: [], funnelAggregates: [],
    directNegatives: [
      { level: "campanha", campaign: "S_BR_SP_BLEFAROPLASTIA", adGroup: "—", text: "lipo de papada", matchType: "PHRASE" },
      { level: "campanha", campaign: "S_BR_SP_LIFTING_CERVICAL", adGroup: "—", text: "lipoaspiração de papada", matchType: "PHRASE" },
    ],
  });
  const risks = suggestions.filter((row) => row.problem === "Negativa com risco de bloquear busca legítima");
  assert.equal(risks.length, 1);
  assert.equal(risks[0].area.includes("LIFTING_CERVICAL"), true);
});

test("registra como intencionais as seis negativas exatas dos novos grupos de preço", () => {
  const routes = loadFunction("INTENTIONAL_ROUTING_NEGATIVES");
  const secondary = routes.filter((row) =>
    ["S_BR_SP_CIRURGIA_MAMA", "S_BR_SP_CONTORNO_CORPORAL"].includes(row.campaign),
  );
  assert.equal(secondary.length, 6);
  assert.equal(secondary.every((row) => row.matchType === "EXACT"), true);
});

test("meta personalizada válida prevalece sobre categoria/origem não biddable", () => {
  const findMissing = loadFunction("findCampaignsMissingQualifiedGoal");
  const setting = { resourceName: "customers/1/conversionActions/10", category: "QUALIFIED_LEAD", origin: "UPLOAD" };
  const missing = findMissing({
    campaignGoalConfigs: [{ campaign: "S_BR_SP_BLEFAROPLASTIA", goalConfigLevel: "CAMPAIGN", customConversionGoal: "customers/1/customConversionGoals/20" }],
    customConversionGoals: [{ resourceName: "customers/1/customConversionGoals/20", status: "ENABLED", conversionActions: [setting.resourceName] }],
    campaignGoals: [{ campaign: "S_BR_SP_BLEFAROPLASTIA", category: setting.category, origin: setting.origin, biddable: false }],
  }, setting);
  assert.equal(missing.length, 0);
});

test("meta personalizada sem a ação qualificada é sinalizada", () => {
  const findMissing = loadFunction("findCampaignsMissingQualifiedGoal");
  const setting = { resourceName: "customers/1/conversionActions/10", category: "QUALIFIED_LEAD", origin: "UPLOAD" };
  const missing = findMissing({
    campaignGoalConfigs: [{ campaign: "S_BR_SP_OTOPLASTIA", goalConfigLevel: "CAMPAIGN", customConversionGoal: "customers/1/customConversionGoals/20" }],
    customConversionGoals: [{ resourceName: "customers/1/customConversionGoals/20", status: "ENABLED", conversionActions: [] }],
    campaignGoals: [],
  }, setting);
  assert.equal(missing.length, 1);
  assert.equal(missing[0], "S_BR_SP_OTOPLASTIA");
});

test("consultas evitam combinações e campos não suportados observados ao vivo", () => {
  const conversionQuery = loadFunction("conversionActionQuery")("2026-07-01", "2026-07-31");
  const assetQuery = loadFunction("assetPerformanceQuery")("2026-07-01", "2026-07-31");
  assert.equal(conversionQuery.includes("metrics.cost_micros"), false);
  assert.equal(assetQuery.includes("policy_summary"), false);
});

test("e-mail declara quando uma seção foi truncada", () => {
  const buildEmail = loadFunction("buildPlainTextEmail");
  const rows = Array.from({ length: 41 }, (_, index) => ({
    priority: "P3", decision: "Aguardar dados", area: `Área ${index}`, problem: "P", evidence: "E",
    change: "C", minimum: "M", metric: "M", guardrail: "G", rollback: "R",
  }));
  const report = { accountName: "Conta", accountId: "1", generatedAt: "2026-08-22", accountTimeZone: "America/Sao_Paulo", criticalAlerts: [], suggestions: rows, funnelAggregates: [], warnings: [] };
  const context = { week: { start: "2026-08-10", end: "2026-08-16" } };
  assert.equal(buildEmail(report, context).includes("exibindo 40; 1 omitida(s)"), true);
});

test("funil soma aliases documentados na cobertura e alerta captura recente", () => {
  const addFunnelSuggestions = loadFunction("addFunnelSuggestions");
  const suggestions = [];
  addFunnelSuggestions(suggestions, {
    thirtyDayCampaigns: [{ cost: 500, clicks: 100, impressions: 1000 }],
    funnelAggregates: [
      {
        windowDays: 7,
        campaign: "__TOTAL__",
        contacts: 7,
        canonicalAttribution: 2,
        legacyAliasAttribution: 4,
      },
      {
        windowDays: 30,
        campaign: "__TOTAL__",
        contacts: 10,
        validContacts: 4,
        qualified: 2,
        scheduled: 0,
        completed: 0,
        canonicalAttribution: 4,
        legacyAliasAttribution: 4,
      },
    ],
  });

  assert.equal(
    suggestions.some((row) => row.problem.includes("menos de 80%")),
    false,
  );
  const aliasAlert = suggestions.find((row) =>
    row.problem === "Alias legado ainda aparece em contatos recentes");
  assert.ok(aliasAlert);
  assert.match(aliasAlert.evidence, /4 contato\(s\)/);
  assert.match(aliasAlert.evidence, /2 canônicos/);
});

test("leitura cruzada do agregado novo e custos por etapa, sem inventar cobertura no legado", () => {
  const owner = readFileSync(new URL("../apps-script/clinica-liv-leads/GoogleAdsFunnelReview.gs", import.meta.url), "utf8");
  const now = new Date();
  const env = {Date, Utilities: {formatDate: (date, zone, fmt) => fmt.includes("HH") ? date.toISOString() : date.toISOString().slice(0, 10)}};
  const get = name => runInNewContext(owner + "\n;" + name, { ...env });
  const leads = [["Opportunity ID", "Profissional", "Estado", "Fase", "Data do contato", "Plataforma de aquisição", "Campanha"],
    ["private", "amanda", "open", "Novo", new Date(+now - 2 * 86400000), "Google", "G26LIFT"]];
  const flags = () => new Set(["replied_to_bruna", "appointment_offered"]);
  const sheets = {
    Agregados: [get("GOOGLE_ADS_FUNNEL_AGGREGATE_HEADERS"), ...get("construirAgregadosFunilGoogleAds_")(leads, [], now, flags)],
    Google_Rotas: [get("GOOGLE_ADS_ROUTE_AGGREGATE_HEADERS"), ...get("construirAgregadosRotasGoogleAds_")(leads, [], [], now, flags)],
  };
  const read = runInNewContext(source + "\n;readFunnelAggregates", {Date, SpreadsheetApp: {openById: () => ({getSheetByName: k => ({getDataRange: () => ({getValues: () => sheets[k]})})})}});
  const row = sheets.Agregados.find(r => r[2] === 30);
  const context = {thirtyDays: {start: row[3], end: row[4]}};
  const summarize = () => loadFunction("commercialSummary")({funnelAggregates: read([], context), thirtyDayCampaigns: [{campaign: "S_BR_SP_LIFTING_FACIAL", cost: 50}]}).join(" ");
  assert.match(summarize(), /Processados 1 .*100,00%/);
  assert.match(summarize(), /Resposta à Bruna 1 \(R\$ 50,00\)/);
  assert.match(summarize(), /Grupo N\/D/);
  assert.doesNotMatch(summarize(), /private/);
  context.thirtyDays.start = "outro período";
  assert.doesNotMatch(summarize(), /R\$ 50,00/);
  sheets.Agregados = sheets.Agregados.map(r => r.slice(0, 19));
  sheets.Agregados.slice(1).forEach(r => r[0] = "google_ads_funnel_aggregate_v2");
  assert.match(summarize(), /interação N\/D/);
});

test("grupo exato usa gasto próprio e evita somar rotas de outra execução", () => {
  const headers = ["schema_version", "generated_at", "campaign", "ad_group", "window_days", "contacts_identified", "contacts_classified", "qualified_or_later", "scheduled_or_later", "completed_or_later", ...Object.keys(loadFunction("FUNNEL_SIGNALS"))];
  const generatedAt = new Date();
  const row = ["google_ads_route_aggregate_v2", generatedAt, "C", "A", 30, 1, 1, 0, 0, 0, ...headers.slice(10).map(() => 0)];
  const sheet = {getSheetByName: () => ({getDataRange: () => ({getValues: () => [headers, row, row]})})};
  let seen = false;
  const read = runInNewContext(source + "\n;readProcedureFunnel", { Date, AdsApp: {search: () => ({
    hasNext: () => !seen, next: () => {
      seen = true;
      return {campaign: {name: "C"}, adGroup: {name: "A"}, metrics: {costMicros: 25000000}};
    },
  })}});
  const total = {schemaVersion: "google_ads_funnel_aggregate_v3", generatedAt, contacts: 2, aligned: true};
  const context = {thirtyDays: {start: "2026-11-12", end: "2026-12-11"}};
  const groups = read(sheet, total, context, []);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].media.cost, 25);
  assert.equal(groups[0].contacts, 2);
  const funnelAggregates = [];
  funnelAggregates.procedures = groups;
  assert.match(loadFunction("commercialSummaryHtml")({funnelAggregates}), /R\$ 12,50/);
  row[1] = new Date(+generatedAt - 1000);
  assert.equal(read(sheet, total, context, []).length, 0);
});
