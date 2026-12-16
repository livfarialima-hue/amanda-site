import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

const source = readFileSync(new URL("./GoogleAdsFunnelReview.gs", import.meta.url), "utf8");

function load(name) {
  return runInNewContext(`${source}\n;${name};`, {
    Date,
    Set,
    Map,
    Object,
    Array,
    String,
    Number,
    Utilities: {
      formatDate(date, zone, pattern) {
        if (pattern.includes("HH")) return "2026-08-15T08:15:00-03:00";
        return date.toISOString().slice(0, 10);
      },
    },
  });
}

test("o agregado contém somente dimensões e contagens anônimas", () => {
  const build = load("construirAgregadosFunilGoogleAds_");
  const headers = ["Opportunity ID", "Profissional", "Estado", "Fase", "Data do contato", "Data da situação", "Plataforma de aquisição", "Campanha"];
  const rows = build([
    headers,
    ["opp_sintetica_1", "amanda", "open", "Qualificado", new Date("2026-08-14T12:00:00Z"), new Date(), "Google", "G26BLEF"],
    ["opp_sintetica_2", "amanda", "open", "Não qualificado", new Date("2026-08-13T12:00:00Z"), new Date(), "Google", "LEGADO"],
    ["opp_sintetica_3", "daniel", "open", "Qualificado", new Date("2026-08-14T12:00:00Z"), new Date(), "Google", "G26BLEF"],
  ], [["Event ID", "Opportunity ID", "Marco"], ["evt_sintetico", "opp_sintetica_1", "accepted"]], new Date("2026-08-15T15:00:00Z"));
  const total7 = rows.find((row) => row[2] === 7 && row[5] === "__TOTAL__");
  assert.equal(total7[6], 2);
  assert.equal(total7[8], 1);
  assert.equal(total7[9], 1);
  assert.equal(total7[13], 1);
  assert.equal(total7[14], 1);
  assert.equal(total7[15], 0);
  assert.equal(total7[16], 1);
  const serialized = JSON.stringify(rows);
  assert.equal(serialized.includes("opp_sintetica"), false);
  assert.equal(serialized.includes("evt_sintetico"), false);
});

test("tolera o cabeçalho histórico com mojibake sem aceitar campo arbitrário", () => {
  const build = load("construirAgregadosFunilGoogleAds_");
  const rows = build([
    ["Opportunity ID", "Profissional", "Estado", "Fase", "Data do contato", "Plataforma de aquisiÃ§Ã£o", "Campanha"],
    ["opp_sintetica_1", "amanda", "open", "NÃ£o qualificado", new Date("2026-08-14T12:00:00Z"), "Google", "G26BLEF"],
  ], [], new Date("2026-08-15T15:00:00Z"));
  const total7 = rows.find((row) => row[2] === 7 && row[5] === "__TOTAL__");
  assert.equal(total7[6], 1);
  assert.equal(total7[8], 0);
});

test("ignora marco de fechamento explicitamente invalidado", () => {
  const build = load("construirAgregadosFunilGoogleAds_");
  const rows = build([
    ["Opportunity ID", "Profissional", "Estado", "Fase", "Data do contato", "Plataforma de aquisição", "Campanha"],
    ["opp_sintetica_1", "amanda", "open", "Consulta realizada", new Date("2026-08-14T12:00:00Z"), "Google", "G26BLEF"],
  ], [
    ["Event ID", "Opportunity ID", "Marco", "Estado"],
    ["evt_sintetico", "opp_sintetica_1", "payment_confirmed", "voided"],
  ], new Date("2026-08-15T15:00:00Z"));
  const total7 = rows.find((row) => row[2] === 7 && row[5] === "__TOTAL__");
  assert.equal(total7[13], 0);
});

test("corrigir fase e anular accepted preserva a qualificação legítima no Google", () => {
  const build = load("construirAgregadosFunilGoogleAds_");
  const aggregate = (phase, milestoneState) => build([
    ["Opportunity ID", "Profissional", "Estado", "Fase", "Data do contato", "Plataforma de aquisição", "Campanha"],
    ["opp_auditada", "amanda", "open", phase, new Date("2026-08-14T12:00:00Z"), "Google", "G26BLEF"],
  ], [
    ["Event ID", "Opportunity ID", "Marco", "Estado"],
    ["evt_aceite_incorreto", "opp_auditada", "accepted", milestoneState],
  ], new Date("2026-08-15T15:00:00Z"))
    .find((row) => row[2] === 7 && row[5] === "__TOTAL__");

  const before = aggregate("Paciente convertido", "recorded");
  const after = aggregate("Qualificado", "voided");
  assert.deepEqual(aggregate("Qualificado", "review_required"), after);
  assert.equal(aggregate("Qualificado", "recorded")[13], 1);
  assert.equal(before[9], 1);
  assert.equal(before[12], 1);
  assert.equal(before[13], 1);
  assert.equal(after[6], 1);
  assert.equal(after[8], 1);
  assert.equal(after[9], 1);
  assert.equal(after[10], 0);
  assert.equal(after[11], 0);
  assert.equal(after[12], 0);
  assert.equal(after[13], 0);
});

test("alias legado documentado é resolvido sem ser contado como código canônico", () => {
  const resolve = load("resolverAtribuicaoCampanhaGoogleAds_");
  assert.deepEqual(
    JSON.parse(JSON.stringify(resolve("G26BLEF"))),
    {
      campaign: "S_BR_SP_BLEFAROPLASTIA",
      kind: "canonical",
      code: "G26BLEF",
    },
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(resolve("G26F03"))),
    {
      campaign: "S_BR_SP_BLEFAROPLASTIA",
      kind: "legacy_alias_resolved",
      code: "G26F03",
    },
  );
  assert.equal(resolve("BF01").campaign, null);
  assert.equal(resolve("BF01").kind, "unknown");
});

test("as campanhas secundárias de mama e corpo são resolvidas sem aproximação", () => {
  const resolve = load("resolverAtribuicaoCampanhaGoogleAds_");
  assert.deepEqual(
    JSON.parse(JSON.stringify(resolve("g26mama"))),
    {
      campaign: "S_BR_SP_CIRURGIA_MAMA",
      kind: "canonical",
      code: "G26MAMA",
    },
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(resolve("G26CORP"))),
    {
      campaign: "S_BR_SP_CONTORNO_CORPORAL",
      kind: "canonical",
      code: "G26CORP",
    },
  );
  assert.equal(resolve("G26MAM").kind, "unknown");
});

test("o agregado separa alias histórico, código canônico e código ambíguo", () => {
  const build = load("construirAgregadosFunilGoogleAds_");
  const rows = build([
    ["Opportunity ID", "Profissional", "Estado", "Fase", "Data do contato", "Plataforma de aquisição", "Campanha"],
    ["opp_1", "amanda", "open", "Novo", new Date("2026-08-14T12:00:00Z"), "Google", "G26BLEF"],
    ["opp_2", "amanda", "open", "Novo", new Date("2026-08-14T12:00:00Z"), "Google", "G26F03"],
    ["opp_3", "amanda", "open", "Novo", new Date("2026-08-14T12:00:00Z"), "Google", "BF01"],
  ], [], new Date("2026-08-15T15:00:00Z"));
  const total7 = rows.find((row) => row[2] === 7 && row[5] === "__TOTAL__");
  const blef7 = rows.find((row) => row[2] === 7 && row[5] === "S_BR_SP_BLEFAROPLASTIA");

  assert.equal(total7[0], "google_ads_funnel_aggregate_v3");
  assert.equal(total7[14], 1);
  assert.equal(total7[15], 1);
  assert.equal(total7[16], 1);
  assert.equal(blef7[6], 2);
  assert.equal(blef7[14], 1);
  assert.equal(blef7[15], 1);
  assert.equal(blef7[16], 0);
});

test("o agregado de rotas publica apenas grupo, landing e CTA registrados", () => {
  const build = load("construirAgregadosRotasGoogleAds_");
  const rows = build([
    ["Opportunity ID", "Profissional", "Estado", "Fase", "Data do contato", "Plataforma de aquisição", "Campanha"],
    ["opp_route_1", "amanda", "open", "Qualificado", new Date("2026-08-14T12:00:00Z"), "Google", "G26BLEF"],
  ], [
    ["Event ID", "Opportunity ID", "Marco"],
    ["evt_route_1", "opp_route_1", "accepted"],
  ], [
    ["Opportunity ID", "Grupo/conjunto inicial", "Landing page inicial", "Local do CTA inicial"],
    ["opp_route_1", "ag_blefaroplastia", "/conteudos/quanto-custa-blefaroplastia-sao-paulo/", "price_planning"],
  ], new Date("2026-08-15T15:00:00Z"));

  const route7 = rows.find((row) => row[2] === 7);
  assert.equal(route7[0], "google_ads_route_aggregate_v2");
  assert.equal(route7[5], "S_BR_SP_BLEFAROPLASTIA");
  assert.equal(route7[6], "AG_BLEFAROPLASTIA");
  assert.equal(route7[7], "/conteudos/quanto-custa-blefaroplastia-sao-paulo/");
  assert.equal(route7[8], "price_planning");
  assert.equal(route7[9], 1);
  assert.equal(route7[12], 1);
  assert.equal(route7[16], 1);
  assert.equal(route7[20], "resolved");
  const serialized = JSON.stringify(rows);
  assert.equal(serialized.includes("opp_route_1"), false);
  assert.equal(serialized.includes("evt_route_1"), false);
});

test("o agregado preserva as dez rotas secundárias atuais e transitórias", () => {
  const build = load("construirAgregadosRotasGoogleAds_");
  const sourceHeaders = ["Opportunity ID", "Profissional", "Estado", "Fase", "Data do contato", "Plataforma de aquisição", "Campanha"];
  const attributionHeaders = ["Opportunity ID", "Grupo/conjunto inicial", "Landing page inicial", "Local do CTA inicial"];
  const fixtures = [
    ["opp_mama_preco_transitorio", "G26MAMA", "ag_cirurgia_mama_preco", "/conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo/"],
    ["opp_masto", "G26MAMA", "ag_mastopexia", "/mastopexia/"],
    ["opp_redutora", "G26MAMA", "ag_mamoplastia_redutora", "/mamoplastia-redutora/"],
    ["opp_protese", "G26MAMA", "ag_protese_mama", "/protese-de-mama/"],
    ["opp_masto_preco", "G26MAMA", "ag_mastopexia_preco", "/conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo/"],
    ["opp_protese_preco", "G26MAMA", "ag_protese_mama_preco", "/conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo/"],
    ["opp_abd", "G26CORP", "ag_abdominoplastia", "/abdominoplastia/"],
    ["opp_corp_preco_transitorio", "G26CORP", "ag_contorno_corporal_preco", "/conteudos/quanto-custa-cirurgia-plastica-corporal-sao-paulo/"],
    ["opp_lipo", "G26CORP", "ag_lipoaspiracao", "/lipoaspiracao/"],
    ["opp_lipo_preco", "G26CORP", "ag_lipoaspiracao_preco", "/conteudos/quanto-custa-cirurgia-plastica-corporal-sao-paulo/"],
  ];
  const rows = build(
    [
      sourceHeaders,
      ...fixtures.map(([opportunityId, campaign]) => [
        opportunityId,
        "amanda",
        "open",
        "Qualificado",
        new Date("2026-08-14T12:00:00Z"),
        "Google",
        campaign,
      ]),
    ],
    [],
    [
      attributionHeaders,
      ...fixtures.map(([opportunityId, , adGroup, landing]) => [
        opportunityId,
        adGroup,
        landing,
        "hero",
      ]),
    ],
    new Date("2026-08-15T15:00:00Z"),
  );

  const resolved7 = rows.filter((row) => row[2] === 7);
  assert.equal(resolved7.length, 10);
  assert.deepEqual(
    JSON.parse(JSON.stringify(
      resolved7.map((row) => [row[5], row[6], row[7], row[20]]),
    )),
    [
      ["S_BR_SP_CIRURGIA_MAMA", "AG_CIRURGIA_MAMA_PRECO", "/conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo/", "resolved"],
      ["S_BR_SP_CIRURGIA_MAMA", "AG_MAMOPLASTIA_REDUTORA", "/mamoplastia-redutora/", "resolved"],
      ["S_BR_SP_CIRURGIA_MAMA", "AG_MASTOPEXIA_PRECO", "/conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo/", "resolved"],
      ["S_BR_SP_CIRURGIA_MAMA", "AG_MASTOPEXIA", "/mastopexia/", "resolved"],
      ["S_BR_SP_CIRURGIA_MAMA", "AG_PROTESE_MAMA_PRECO", "/conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo/", "resolved"],
      ["S_BR_SP_CIRURGIA_MAMA", "AG_PROTESE_MAMA", "/protese-de-mama/", "resolved"],
      ["S_BR_SP_CONTORNO_CORPORAL", "AG_ABDOMINOPLASTIA", "/abdominoplastia/", "resolved"],
      ["S_BR_SP_CONTORNO_CORPORAL", "AG_CONTORNO_CORPORAL_PRECO", "/conteudos/quanto-custa-cirurgia-plastica-corporal-sao-paulo/", "resolved"],
      ["S_BR_SP_CONTORNO_CORPORAL", "AG_LIPOASPIRACAO_PRECO", "/conteudos/quanto-custa-cirurgia-plastica-corporal-sao-paulo/", "resolved"],
      ["S_BR_SP_CONTORNO_CORPORAL", "AG_LIPOASPIRACAO", "/lipoaspiracao/", "resolved"],
    ],
  );
});

test("o agregado de rotas falha fechado quando o schema rico ainda não existe", () => {
  const build = load("construirAgregadosRotasGoogleAds_");
  const rows = build([
    ["Opportunity ID", "Profissional", "Estado", "Fase", "Data do contato", "Plataforma de aquisição", "Campanha"],
    ["opp_schema_1", "amanda", "open", "Novo", new Date("2026-08-14T12:00:00Z"), "Google", "G26CERV"],
  ], [], [
    ["Opportunity ID", "Profissional", "Estado"],
    ["opp_schema_1", "amanda", "open"],
  ], new Date("2026-08-15T15:00:00Z"));

  const route7 = rows.find((row) => row[2] === 7);
  assert.equal(route7[6], "__UNKNOWN_AD_GROUP__");
  assert.equal(route7[7], "__UNKNOWN_LANDING_ROUTE__");
  assert.equal(route7[8], "__UNKNOWN_CTA_LOCATION__");
  assert.equal(route7[20], "schema_unavailable");
});

test("dimensões livres não vazam para o agregado e permanecem não registradas", () => {
  const build = load("construirAgregadosRotasGoogleAds_");
  const rows = build([
    ["Opportunity ID", "Profissional", "Estado", "Fase", "Data do contato", "Plataforma de aquisição", "Campanha"],
    ["opp_unknown_1", "amanda", "open", "Novo", new Date("2026-08-14T12:00:00Z"), "Google", "G26LIFT"],
  ], [], [
    ["Opportunity ID", "Grupo/conjunto inicial", "Landing page inicial", "Local do CTA inicial"],
    ["opp_unknown_1", "grupo-livre-sensivel", "/rota-livre-sensivel/", "cta-livre-sensivel"],
  ], new Date("2026-08-15T15:00:00Z"));

  const route7 = rows.find((row) => row[2] === 7);
  assert.equal(route7[6], "__UNKNOWN_AD_GROUP__");
  assert.equal(route7[7], "__UNKNOWN_LANDING_ROUTE__");
  assert.equal(route7[8], "__UNKNOWN_CTA_LOCATION__");
  assert.equal(route7[20], "unregistered");
  const serialized = JSON.stringify(rows);
  assert.equal(serialized.includes("livre-sensivel"), false);
  assert.equal(serialized.includes("opp_unknown_1"), false);
});

test("cervicoplastia preserva as seis oportunidades com os dois nomes de grupo", () => {
  const build = load("construirAgregadosRotasGoogleAds_");
  const ids = Array.from({ length: 6 }, (_, i) => "opp_cervical_" + i);
  const source = [
    ["Opportunity ID", "Profissional", "Estado", "Fase", "Data do contato", "Plataforma de aquisição", "Campanha"],
    ...ids.map(id => [id, "amanda", "open", "Novo", new Date("2026-08-14T12:00:00Z"), "Google", "G26CERV"]),
  ];
  const attrs = [
    ["Opportunity ID", "Grupo/conjunto inicial", "Landing page inicial", "Local do CTA inicial"],
    ...ids.map((id, i) => [id, i < 2 ? " AG_CERVICOPLASTIA " : "AG_LIFTING_CERVICAL",
      i < 2 ? "/conteudos/quanto-custa-lifting-cervical-sao-paulo/" : "/lifting-cervical/",
      i % 2 ? "header" : "price_range_reference"]),
  ];
  attrs.push([ids[0], "ag_lifting_cervical", ...attrs[1].slice(2)]);
  const rows = build(source, [], attrs, new Date("2026-08-15T15:00:00Z"));
  for (const days of [7, 30, 90]) {
    const cohort = rows.filter(r => r[2] === days);
    assert.equal(cohort.reduce((n, r) => n + r[9], 0), 6);
    assert.equal(cohort.filter(r => r[7].startsWith("/conteudos/")).reduce((n, r) => n + r[9], 0), 2);
    assert.ok(cohort.every(r => r[6] === "AG_CERVICOPLASTIA" && r[20] === "resolved"));
  }
});

test("atribuições conflitantes para a mesma oportunidade permanecem N/D", () => {
  const build = load("construirAgregadosRotasGoogleAds_");
  const rows = build([
    ["Opportunity ID", "Profissional", "Estado", "Fase", "Data do contato", "Plataforma de aquisição", "Campanha"],
    ["opp_conflict_1", "amanda", "open", "Novo", new Date("2026-08-14T12:00:00Z"), "Google", "G26BLEF"],
  ], [], [
    ["Opportunity ID", "Grupo/conjunto inicial", "Landing page inicial", "Local do CTA inicial"],
    ["opp_conflict_1", "ag_blefaroplastia", "/blefaroplastia/", "hero"],
    ["opp_conflict_1", "ag_lifting_cervical", "/lifting-cervical/", "footer"],
  ], new Date("2026-08-15T15:00:00Z"));

  const route7 = rows.find((row) => row[2] === 7);
  assert.equal(route7[6], "__UNKNOWN_AD_GROUP__");
  assert.equal(route7[7], "__UNKNOWN_LANDING_ROUTE__");
  assert.equal(route7[8], "__UNKNOWN_CTA_LOCATION__");
  assert.equal(route7[20], "conflict");
});

test("arquivo não envia e-mail nem contém campos de PII", () => {
  ["MailApp", "GmailApp", "Telefone", "Nome do paciente", "Mensagem"].forEach((token) => {
    assert.equal(source.includes(token), false, token);
  });
});

const queueHeaders = ["Opportunity ID", "Profissional", "Estado", "Última classificação", "Até Message ID", "Último Message ID", "Quantidade de mensagens"];
const messageHeaders = ["Opportunity ID", "Profissional", "Data e hora", "Message ID", "Direção", "Origem", "Template ID", "Texto", "Tipo de mensagem"];
const cut = new Date("2026-12-12T15:00:00Z");
function scenario(turns, hours = 49) {
  const history = turns.map(([who, text, template, type], i) => [
    "private", "amanda", new Date(+cut - hours * 3600000 + i), "msg" + i,
    who === "paciente" ? "IN" : "OUT", who, template || "", text, type || "text",
  ]);
  const last = history.at(-1)[3];
  return load("indiceAnaliticoGoogleAds_")([queueHeaders, ["private", "amanda", "done", cut, last, last, history.length]], [messageHeaders, ...history], cut)("private");
}

test("26 processados incluindo 22 Novo, quatro qualificados+ e uma consulta, sem dados individuais", () => {
  const queue = [queueHeaders], messages = [messageHeaders];
  const sourceRows = [["Opportunity ID", "Profissional", "Estado", "Fase", "Data do contato", "Plataforma de aquisição", "Campanha"]];
  for (let i = 0; i < 26; i++) {
    const id = "private" + i;
    queue.push([id, "amanda", "done", cut, "mid", "mid", 1]);
    messages.push([id, "amanda", cut, "mid", "IN", "paciente", "", "valor secreto", "text"]);
    sourceRows.push([id, "amanda", "open", i < 22 ? "Novo" : i < 25 ? "Qualificado" : "Consulta realizada", new Date("2026-12-01"), "Google", "G26LIFT"]);
  }
  const analytics = load("indiceAnaliticoGoogleAds_")(queue, messages, cut);
  for (const [build, headers, args] of [
    ["construirAgregadosFunilGoogleAds_", "GOOGLE_ADS_FUNNEL_AGGREGATE_HEADERS", [sourceRows, []]],
    ["construirAgregadosRotasGoogleAds_", "GOOGLE_ADS_ROUTE_AGGREGATE_HEADERS", [sourceRows, [], []]],
  ]) {
    const row = load(build)(...args, cut, analytics).find(r => r[2] === 30);
    const cols = load(headers);
    assert.equal(row.length, cols.length);
    assert.deepEqual(["contacts_classified", "new_phase", "qualified_or_later", "completed_or_later", "price_inquiry"].map(k => row[cols.indexOf(k)]), [26, 22, 4, 1, 26]);
    assert.doesNotMatch(JSON.stringify(row), /private|secreto/);
  }
});

test("fila ausente, duplicada, de outro profissional ou desatualizada não prova processamento", () => {
  const index = load("indiceAnaliticoGoogleAds_");
  const job = ["a", "amanda", "done", cut, "m", "m", 1];
  for (const rows of [[], [job, job], [["a", "daniel", ...job.slice(2)]]]) {
    assert.ok(index([queueHeaders, ...rows], [], cut)("a").has("processing_unknown"));
  }
  assert.ok(index([queueHeaders, [...job.slice(0, 5), "m2", 2]], [], cut)("a").has("processing_pending"));
  assert.ok(index([queueHeaders, job], [messageHeaders, ["a", "amanda", cut, "m2"]], cut)("a").has("processing_unknown"));
});

test("mensagem pronta repetida não comprova resposta e silêncio não é objeção", () => {
  const inbound = ["paciente", "Quero agendar", "procedure_evaluation_v1"];
  const price = ["bruna", "O valor é R$ 500."];
  const flags = scenario([inbound, price, inbound]);
  assert.ok(flags.has("prefill_only") && !flags.has("replied_to_bruna") && !flags.has("appointment_interest"));
  assert.ok(scenario([inbound, price]).has("price_unanswered_48h"));
  assert.ok(!scenario([inbound, price], 24).has("price_unanswered_48h"));
  assert.ok(!scenario([inbound, price, ["paciente", "ok"]]).has("price_unanswered_48h"));
  assert.ok(!flags.has("financial_objection") && !flags.has("not_interested"));
  assert.ok(scenario([["paciente", "Olá! Gostaria de uma faixa geral de valores para o lifting facial como ponto de partida. Ref. G26LIFT"]]).has("prefill_only"));
});

test("aceite curto depende da oferta imediata e inequívoca", () => {
  const yes = ["paciente", "Sim!"];
  const offer = ["bruna", "Posso verificar os horários disponíveis?"];
  assert.ok(scenario([offer, yes]).has("offer_accepted"));
  for (const t of ["Posso explicar a consulta?", "Prefere horários ou informações?", "Não temos horários disponíveis."]) {
    assert.ok(!scenario([["bruna", t], yes]).has("offer_accepted"));
  }
  assert.ok(!scenario([offer, ["equipe_humana", "Posso explicar?"], yes]).has("offer_accepted"));
});

test("distingue preço, informação, interesse, objeções, recusa e lacunas", () => {
  for (const [text, key] of [
    ["valor?", "price_inquiry"], ["Como funciona?", "information_interest"],
    ["Quero fazer um lifting", "personal_interest"], ["Quais os horários?", "appointment_interest"],
    ["Para mim é caro", "financial_objection"], ["É muito longe", "logistic_objection"],
    ["Desisti", "not_interested"], ["Número errado", "incompatible"], ["Olá", "insufficient_evidence"],
  ]) assert.ok(scenario([["paciente", text]]).has(key), text);
  assert.ok(!scenario([["paciente", "Não quero agendar"]]).has("appointment_interest"));
  assert.ok(!scenario([["paciente", "Não achei muito caro"]]).has("financial_objection"));
});

test("aceite de avançar, pedido de agenda e horários concretos são sinais independentes", () => {
  const offer = ["bruna", "Posso verificar um horário para consulta, manhã ou tarde?"];
  const yes = scenario([offer, ["paciente", "Eu quero agendar sim. Não sei quando ela abre a agenda."]]);
  assert.ok(yes.has("offer_accepted") && yes.has("appointment_interest"));
  assert.ok(!scenario([offer, ["paciente", "Sim"]]).has("offer_accepted"));
  const slots = ["equipe_humana", "Próximos horários disponíveis são terça 10:00 e quinta 14h. Algum te atende?"];
  assert.ok(scenario([slots]).has("appointment_offered"));
  assert.ok(!scenario([["equipe_humana", "Não temos horários disponíveis às 10h"]]).has("appointment_offered"));
  for (const text of ["Quais opções de agenda?", "Qual o último horário no agendamento?", "Quero agendar. Não consigo viajar hoje."]) {
    assert.ok(scenario([["paciente", text]]).has("appointment_interest"), text);
  }
  assert.ok(!scenario([["paciente", "Não quero agendar"]]).has("appointment_interest"));
});

test("as doze páginas geradas separam as escolhas no agregado sem enviar o texto", async () => {
  const { render, routes } = await import("../../scripts/face/render.mjs");
  const resolve = load("resolverDimensoesRotasGoogleAds_");
  const buttonCounts = { mama: 9, "contorno-corporal": 9, "custos-mama": 10, "custos-corpo": 10, procedimentos: 10,
    inicio: 10, amanda: 9, avaliacao: 8, blefaroplastia: 8,
    "lifting-facial": 8, "preco-blefaroplastia": 8, "preco-lifting": 8 };
  for (const [page, landingRoute] of Object.entries(routes)) {
    const html = render(page);
    let buttons = 0;
    const intents = new Map();
    for (const [tag, id] of html.matchAll(/<a\s+[^>]*data-chat="([^"]+)"[^>]*>/g)) {
      const ctaLocation = tag.match(/data-cta-location="([^"]+)"/)[1];
      const result = resolve({ adGroup: "ag_marca", landingRoute, ctaLocation });
      assert.equal(result.status, "resolved", landingRoute + ctaLocation);
      assert.equal(result.ctaLocation, ctaLocation);
      assert.equal(result.landingRoute, landingRoute);
      assert.equal(intents.get(ctaLocation) ?? id, id, page + " " + ctaLocation);
      intents.set(ctaLocation, id);
      buttons++;
    }
    assert.equal(buttons, buttonCounts[page], page);
    if (page === "lifting-facial" || page === "blefaroplastia" || page === "avaliacao") {
      assert.equal(intents.get("page"), "equipe");
      assert.equal(intents.get("hero"), "agenda");
    }
    if (page === "inicio" || page === "amanda") {
      assert.equal(intents.get("consultation"), "equipe");
      assert.equal(intents.get("price_explanation"), "equipe");
      assert.equal(intents.get("final_cta"), "agenda");
    }
    assert.equal(intents.get("sticky"), "agenda");
    if (page.startsWith("custos-")) {
      assert.equal(intents.get("hero"), "agenda");
      for (const key of ["price_planning", "price_explanation", "sticky_price_planning"])
        assert.equal(intents.get(key), "preco");
    } else if (page.startsWith("preco-")) {
      assert.equal(intents.get("hero"), "agenda");
      const price = page === "preco-lifting" ? "price_range_reference" : "price_planning";
      assert.equal(intents.get(price), "preco");
      assert.equal(intents.get("sticky_" + price), "preco");
      assert.match(html, /data-track="content-depth" data-track-id="procedure_overview"/);
    } else {
      assert.equal(intents.get("sticky_question"), "equipe");
    }
    if (page === "avaliacao") assert.equal(intents.get("second_opinion"), "opiniao");
  }
});

test("complemento pessoal e objeto do preço sobrevivem à origem",()=>{
  const prefix="Olá! Tenho interesse em lifting facial com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação. Ref. G26LIFT";
  const flags=scenario([["paciente",prefix+" Quero agendar","procedure_evaluation_v1"],["bruna","A consulta custa R$ 500."]]);
  assert.ok(flags.has("appointment_interest") && !flags.has("prefill_only"));
  assert.ok(flags.has("consultation_price_sent") && !flags.has("surgery_price_sent"));
  assert.ok(scenario([["bruna","O hospital custa R$ 1000."]]).has("hospital_price_sent"));
  assert.ok(scenario([["bruna","A cirurgia custa R$ 1000."]]).has("surgery_price_sent"));
  assert.ok(scenario([["bruna","R$ 1000."]]).has("price_subject_unknown"));
});
