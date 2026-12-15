const GOOGLE_ADS_FUNNEL_REVIEW_CONFIG = Object.freeze({
  sourceSheet: "_FUNIL_CANONICO",
  milestoneSheet: "_OPORTUNIDADE_MARCOS",
  attributionSheet: "_CRM_OPORTUNIDADES",
  aggregateSpreadsheetId: "1ofyZRGRyo8S90u1Na9FnVUBjVCjoRGicBCkdw4yQOz0",
  aggregateSheet: "Agregados",
  routeAggregateSheet: "Google_Rotas",
  timeZone: "America/Sao_Paulo",
  triggerHour: 8,
  triggerMinute: 15,
  windows: [7, 30, 90],
});

const GOOGLE_ADS_CAMPAIGN_REGISTRY = Object.freeze({
  G26BLEF: "S_BR_SP_BLEFAROPLASTIA",
  G26FACE: "S_BR_SP_CIRURGIA_FACIAL",
  G26CERV: "S_BR_SP_LIFTING_CERVICAL",
  G26CORP: "S_BR_SP_CONTORNO_CORPORAL",
  G26LIFT: "S_BR_SP_LIFTING_FACIAL",
  G26MAMA: "S_BR_SP_CIRURGIA_MAMA",
  G26MARCA: "S_BR_SP_MARCA",
  G26OTO: "S_BR_SP_OTOPLASTIA",
});

// Aliases removidos dos anúncios em 22/08/2026 após inspeção ao vivo da
// sobrescrita de parâmetros. Eles são resolvidos apenas para atribuição
// histórica e continuam separados dos códigos canônicos na métrica de saúde.
const GOOGLE_ADS_LEGACY_CAMPAIGN_ALIAS_REGISTRY = Object.freeze({
  G26F00: "S_BR_SP_CIRURGIA_FACIAL",
  G26F01: "S_BR_SP_LIFTING_FACIAL",
  G26F02: "S_BR_SP_LIFTING_CERVICAL",
  G26F03: "S_BR_SP_BLEFAROPLASTIA",
  G26B01: "S_BR_SP_MARCA",
});

// Leitura analítica. Não grava decisões no CRM nem devolve texto ou identidade ao Ads.
const GOOGLE_ADS_SIGNALS = Object.freeze([
  "processing_pending", "processing_unknown", "new_phase", "history_unknown",
  "prefill_only", "replied_to_bruna", "price_inquiry", "information_interest",
  "personal_interest", "appointment_interest", "financial_objection",
  "logistic_objection", "not_interested", "incompatible", "insufficient_evidence",
  "consultation_price_sent", "surgery_price_sent", "hospital_price_sent", "price_subject_unknown",
  "price_sent", "price_unanswered_48h", "appointment_offered", "offer_accepted",
]);

function linhasAnaliticasGoogleAds_(values, required) {
  const headers = (values[0] || []).map(normalizarTextoAgregadoGoogleAds_);
  const keys = ["opportunity id", "profissional", ...required];
  if (keys.some(k => !headers.includes(k) || headers.indexOf(k) !== headers.lastIndexOf(k))) return null;
  const columns = keys.map(k => headers.indexOf(k));
  const groups = new Map();
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (!linhaAmandaGoogleAds_(row[columns[1]])) continue;
    const id = String(row[columns[0]] || "").trim();
    if (!id) continue;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(columns.slice(2).map(col => row[col]));
  }
  return groups;
}

function indiceAnaliticoGoogleAds_(queue, ledger, now) {
  const jobs = linhasAnaliticasGoogleAds_(queue, [
    "estado", "ultima classificacao", "ate message id", "ultimo message id", "quantidade de mensagens",
  ]);
  const messages = linhasAnaliticasGoogleAds_(ledger, [
    "data e hora", "message id", "direcao", "origem", "template id", "texto", "tipo de mensagem",
  ]);
  const cache = new Map();
  return id => {
    if (cache.has(id)) return cache.get(id);
    const rows = jobs && jobs.get(id);
    const history = messages && messages.get(id);
    const flags = new Set();
    cache.set(id, flags);
    if (!rows || rows.length !== 1) return flags.add("processing_unknown").add("history_unknown");
    const [state, date, through, latest, size] = rows[0];
    const done = state === "done" && date instanceof Date && date <= now &&
      String(through || "").trim() && through === latest;
    if (!done) flags.add(["pending", "processing", "waiting_messages", "done"].includes(state)
      ? "processing_pending" : "processing_unknown");
    if (!history || !history.length || history.length !== Number(size) ||
        history.some(([at, mid]) => !(at instanceof Date && at <= now) || !mid) ||
        new Set(history.map(m => m[1])).size !== history.length) {
      return flags.add("history_unknown");
    }
    history.sort((a, b) => a[0] - b[0]);
    if (history[history.length - 1][1] !== latest) {
      if (done) flags.add("processing_unknown");
      return flags.add("history_unknown");
    }
    return sinaisHistoricoGoogleAds_(flags, history, now);
  };
}

// Sinais observados podem coexistir. A resposta curta só vale para a oferta imediatamente anterior.
function sinaisHistoricoGoogleAds_(flags, history, now) {
  let shortAcceptance = false;
  let sawBruna = false, offered = false, lastPrice = null, prefill = false, personalTurn = false;
  for (const [at, , direction, origin, template, raw, type] of history) {
    let t = normalizarTextoAgregadoGoogleAds_(raw);
    if (direction === "OUT" && ["bruna", "equipe_humana"].includes(origin)) {
      if (origin === "bruna") sawBruna = true;
      if (/r\s*\$\s*\d/.test(t)) {
        flags.add("price_sent");
        for (const part of t.split(/[!?\n]|\. (?=[a-z])/)) {
          if (!/r\s*\$\s*\d/.test(part)) continue;
          const subjects = [["consultation",/\b(?:consulta|avaliacao|teleconsulta)\b/],["hospital",/\bhospital\b/],["surgery",/\b(?:cirurgia|lifting|lipo|blefaroplastia|honorarios)\b/]].filter(pair => pair[1].test(part));
          flags.add(subjects.length === 1 ? subjects[0][0] + "_price_sent" : "price_subject_unknown");
        }
        lastPrice = at;
      }
      const invitation = /\b(?:posso|podemos|quer|gostaria|prefere|vamos|verificar|verificasse)\b.{0,75}\b(?:horarios?|datas?|agendar|marcar (?:a |uma )?consulta)\b/.test(t);
      const concrete = /\b(?:proximos horarios|horarios disponiveis|temos|tenho|funcionaria|te atende)\b/.test(t) &&
        /\b(?:[01]?\d|2[0-3])(?:h(?:[0-5]\d)?|:[0-5]\d)\b/.test(t);
      offered = (invitation || concrete) && !/\b(?:cancelar|remarcar|reagendar|reagendada|retorno|nao temos|nao posso|nao podemos|nao ha)\b/.test(t);
      if (offered) flags.add("appointment_offered");
      offered = offered && !/\bnao\b/.test(t);
      shortAcceptance = offered && !/\bou\b|explicar|duvida|informacoes/.test(t) && (t.match(/\?/g) || []).length <= 1;
      continue;
    }
    if (direction !== "IN" || origin !== "paciente") {
      flags.add("history_unknown");
      offered = false;
      lastPrice = null;
      continue;
    }
    lastPrice = null;
    // As páginas de preço antigas enviam texto fixo com referência, sem Template ID.
    if (template === "procedure_evaluation_v1" ||
        /^ola! tenho interesse em [^.!?]{1,80} com a dra\. amanda e gostaria de entender melhor como funciona a avaliacao\. ref\.? g26/.test(t) ||
        /^ola! gostaria de (?:uma faixa geral de valores para (?:o lifting facial|a cervicoplastia \(lifting cervical\)) como ponto de partida|entender como o orcamento da blefaroplastia e montado e como funciona a avaliacao)\. ref\.? g26/.test(t)) {
      prefill = true;
      offered = false;
      const addition = t.match(/^(?:ola! )?.*?(?:como funciona a avaliacao|como ponto de partida)\.\s*(?:ref\.? (?:g26|m26)[\w-]+\s*)?(.*)$/);
      if (!addition || !addition[1].trim() || /^ref\.? (?:g26|m26)[\w-]+$/.test(addition[1])) continue;
      t = addition[1].replace(/^jid:\s*j1_[\w-]{22}\.?(?=\s|$)/,"").trim();
      if (!t) continue;
    }
    personalTurn = true;
    if (sawBruna) flags.add("replied_to_bruna");
    if (!t || (type && type !== "text")) {
      flags.add("insufficient_evidence");
      offered = false;
      continue;
    }
    const explicitYes = /^(?:eu )?(?:quero (?:agendar|marcar)(?: uma consulta)?[,]? sim|sim[,]? quero (?:agendar|marcar)|pode (?:verificar|enviar) (?:os )?horarios)(?:[.!]|$)/.test(t);
    const shortYes = /^(?:sim|claro|pode|pode ser|quero|pode verificar|sim por favor)[.! ,]*$/.test(t);
    if (offered && (explicitYes || (shortAcceptance && shortYes))) {
      flags.add("offer_accepted").add("appointment_interest");
    }
    offered = false;
    if (/\b(?:numero errado|mandei por engano|sou fornecedor|oferecemos servicos de marketing)\b/.test(t)) {
      flags.add("incompatible");
      continue;
    }
    if (/\b(?:nao tenho interesse|nao quero mais|desisti|nao quero (?:agendar|marcar consulta))\b/.test(t)) flags.add("not_interested");
    if (/\b(?:nao consigo pagar|fora do meu orcamento|muito car[oa]|para mim e caro|acima do que posso pagar)\b/.test(t) && !/nao (?:e|achei|esta) (?:muito )?car/.test(t)) flags.add("financial_objection");
    if (/\b(?:muito longe|nao consigo ir|nao tenho disponibilidade|nao consigo viajar|horarios nao funcionam)\b/.test(t)) flags.add("logistic_objection");
    if (/\b(?:valor(?:es)?|preco|quanto custa|quanto fica|orcamento|faixa de valor)\b/.test(t)) flags.add("price_inquiry");
    if (/\b(?:como funciona|explicar|avaliacao|recuperacao|tecnica|endoscopico|convenio|internacao|anestesia|pesquisando)\b/.test(t)) flags.add("information_interest");
    for (const clause of t.split(/[.!?;]+/)) {
      if (/\b(?:nao|desisti|apenas pesquisando|so pesquisando|somente pesquisando)\b/.test(clause)) continue;
      if (/\b(?:quero|gostaria de|preciso de|pretendo|penso em) (?:fazer (?:um |uma |a |o )?|tratar |corrigir |operar )(?:lifting|blefaroplastia|cirurgia|otoplastia|minh[ao]s? |as |o |a |lipo|mamoplastia|mastopexia|abdominoplastia)/.test(clause)) flags.add("personal_interest");
      if (/\b(?:quero agendar|gostaria de agendar|marcar (?:a |uma )?(?:consulta|avaliacao)|tem (?:algum )?horarios?|quais (?:os )?(?:horarios|dias)|datas disponiveis|opcoes de agenda|ultimo horario (?:no|para) agendamento|quando (?:ela )?abre a agenda)\b/.test(clause)) flags.add("appointment_interest");
    }
  }
  if (prefill && !personalTurn && !flags.has("history_unknown")) flags.add("prefill_only");
  if (lastPrice && !flags.has("history_unknown") && now - lastPrice >= 48 * 3600000) flags.add("price_unanswered_48h");
  const intent = ["prefill_only", "price_inquiry", "information_interest", "personal_interest",
    "appointment_interest", "financial_objection", "logistic_objection", "not_interested", "incompatible"];
  if (!intent.some(k => flags.has(k))) flags.add("insufficient_evidence");
  return flags;
}

function gravarAgregadoGoogleAds_(sheet, headers, rows) {
  const width = headers.length;
  const oldRows = sheet.getLastRow();
  if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns());
  const values = [headers.slice(), ...rows];
  while (values.length < oldRows) values.push(Array(width).fill(""));
  sheet.getRange(1, 1, values.length, width).setValues(values);
  sheet.setFrozenRows(1);
}

const GOOGLE_ADS_FUNNEL_AGGREGATE_HEADERS = Object.freeze([
  "schema_version",
  "generated_at",
  "window_days",
  "window_start",
  "window_end",
  "campaign",
  "contacts_identified",
  "contacts_classified",
  "valid_contacts_classified",
  "qualified_or_later",
  "scheduled_or_later",
  "completed_or_later",
  "patient_converted",
  "procedure_closed_milestone",
  "canonical_campaign_attribution",
  "legacy_alias_resolved_attribution",
  "unknown_campaign_attribution",
  "source_rows",
  "definition_note",
  ...GOOGLE_ADS_SIGNALS,
]);

const GOOGLE_ADS_ROUTE_AGGREGATE_HEADERS = Object.freeze([
  "schema_version",
  "generated_at",
  "window_days",
  "window_start",
  "window_end",
  "campaign",
  "ad_group",
  "landing_route",
  "cta_location",
  "contacts_identified",
  "contacts_classified",
  "valid_contacts_classified",
  "qualified_or_later",
  "scheduled_or_later",
  "completed_or_later",
  "patient_converted",
  "procedure_closed_milestone",
  "canonical_campaign_attribution",
  "legacy_alias_resolved_attribution",
  "unknown_campaign_attribution",
  "dimension_status",
  "source_rows",
  "definition_note",
  ...GOOGLE_ADS_SIGNALS,
]);

const GOOGLE_ADS_AD_GROUP_REGISTRY = Object.freeze({
  ag_abdominoplastia: "AG_ABDOMINOPLASTIA",
  ag_blefaroplastia: "AG_BLEFAROPLASTIA",
  ag_cirurgia_facial: "AG_CIRURGIA_FACIAL",
  ag_cirurgia_mama_preco: "AG_CIRURGIA_MAMA_PRECO",
  ag_contorno_corporal_preco: "AG_CONTORNO_CORPORAL_PRECO",
  ag_lifting_cervical: "AG_CERVICOPLASTIA",
  ag_cervicoplastia: "AG_CERVICOPLASTIA",
  ag_lipoaspiracao: "AG_LIPOASPIRACAO",
  ag_lipoaspiracao_preco: "AG_LIPOASPIRACAO_PRECO",
  ag_lipo_papada: "AG_LIPO_PAPADA",
  ag_lifting_facial: "AG_LIFTING_FACIAL",
  ag_lifting_facial_preco: "AG_LIFTING_FACIAL_PRECO",
  ag_mamoplastia_redutora: "AG_MAMOPLASTIA_REDUTORA",
  ag_marca: "AG_MARCA",
  ag_mastopexia: "AG_MASTOPEXIA",
  ag_mastopexia_preco: "AG_MASTOPEXIA_PRECO",
  ag_otoplastia_adulto: "Adulto",
  ag_otoplastia_infantil: "AG_OTOPLASTIA_INFANTIL",
  ag_protese_mama: "AG_PROTESE_MAMA",
  ag_protese_mama_preco: "AG_PROTESE_MAMA_PRECO",
});

const GOOGLE_ADS_LANDING_ROUTE_REGISTRY = Object.freeze({
  "/mama/": "/mama/",
  "/contorno-corporal/": "/contorno-corporal/",
  "/procedimentos/": "/procedimentos/",
  "/": "/",
  "/abdominoplastia/": "/abdominoplastia/",
  "/avaliacao-facial/": "/avaliacao-facial/",
  "/dra-amanda-schroeder/": "/dra-amanda-schroeder/",
  "/blefaroplastia/": "/blefaroplastia/",
  "/lifting-cervical/": "/lifting-cervical/",
  "/lifting-facial/": "/lifting-facial/",
  "/lipoaspiracao/": "/lipoaspiracao/",
  "/lipo-de-papada/": "/lipo-de-papada/",
  "/mamoplastia-redutora/": "/mamoplastia-redutora/",
  "/mastopexia/": "/mastopexia/",
  "/otoplastia/": "/otoplastia/",
  "/otoplastia-adulto/": "/otoplastia-adulto/",
  "/otoplastia-infantil/": "/otoplastia-infantil/",
  "/protese-de-mama/": "/protese-de-mama/",
  "/conteudos/quanto-custa-blefaroplastia-sao-paulo/": "/conteudos/quanto-custa-blefaroplastia-sao-paulo/",
  "/conteudos/quanto-custa-cirurgia-plastica-corporal-sao-paulo/": "/conteudos/quanto-custa-cirurgia-plastica-corporal-sao-paulo/",
  "/conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo/": "/conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo/",
  "/conteudos/quanto-custa-lifting-cervical-sao-paulo/": "/conteudos/quanto-custa-lifting-cervical-sao-paulo/",
  "/conteudos/quanto-custa-lifting-facial-sao-paulo/": "/conteudos/quanto-custa-lifting-facial-sao-paulo/",
});

const GOOGLE_ADS_CTA_LOCATION_REGISTRY = Object.freeze([
  "article_aside",
  "content",
  "second_opinion",
  "sticky_question",
  "consultation",
  "final",
  "final_cta",
  "final_price_planning",
  "final_price_range_reference",
  "floating",
  "footer",
  "header",
  "hero",
  "page",
  "price_explanation",
  "price_planning",
  "price_range_reference",
  "sticky",
  "sticky_price_continuity_v1",
  "sticky_price_planning",
  "sticky_price_range_reference",
  "video",
].reduce((map, value) => {
  map[value] = value;
  return map;
}, {}));

/**
 * Atualiza diariamente um arquivo separado, compartilhável e sem PII.
 * A rotina do Google Ads lê apenas este agregado; nunca recebe acesso à LEADS.
 */
function publicarAgregadosFunilGoogleAds() {
  const sourceSpreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const sourceSheet = sourceSpreadsheet.getSheetByName(
    GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.sourceSheet,
  );
  if (!sourceSheet) throw new Error("google_ads_funnel_source_missing");

  const milestoneSheet = sourceSpreadsheet.getSheetByName(
    GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.milestoneSheet,
  );
  const attributionSheet = sourceSpreadsheet.getSheetByName(
    GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.attributionSheet,
  );
  const sourceValues = sourceSheet.getDataRange().getValues();
  const milestoneValues = milestoneSheet
    ? milestoneSheet.getDataRange().getValues()
    : [];
  const attributionValues = attributionSheet
    ? attributionSheet.getDataRange().getValues()
    : [];
  const now = new Date();
  const read = name => {
    const sheet = sourceSpreadsheet.getSheetByName(name);
    return sheet ? sheet.getDataRange().getValues() : [];
  };
  const analytics = indiceAnaliticoGoogleAds_(read("_WHATSAPP_CLASSIFICACAO"), read("_WHATSAPP_MENSAGENS"), now);
  const rows = construirAgregadosFunilGoogleAds_(
    sourceValues,
    milestoneValues,
    now,
    analytics,
  );
  const routeRows = construirAgregadosRotasGoogleAds_(
    sourceValues,
    milestoneValues,
    attributionValues,
    now,
    analytics,
  );

  const targetSpreadsheet = SpreadsheetApp.openById(
    GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.aggregateSpreadsheetId,
  );
  let targetSheet = targetSpreadsheet.getSheetByName(
    GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.aggregateSheet,
  );
  if (!targetSheet) {
    targetSheet = targetSpreadsheet.insertSheet(
      GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.aggregateSheet,
    );
  }

  gravarAgregadoGoogleAds_(targetSheet, GOOGLE_ADS_FUNNEL_AGGREGATE_HEADERS, rows);

  let routeSheet = targetSpreadsheet.getSheetByName(
    GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.routeAggregateSheet,
  );
  if (!routeSheet) {
    routeSheet = targetSpreadsheet.insertSheet(
      GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.routeAggregateSheet,
    );
  }
  gravarAgregadoGoogleAds_(routeSheet, GOOGLE_ADS_ROUTE_AGGREGATE_HEADERS, routeRows);
  SpreadsheetApp.flush();

  return {
    ok: true,
    rows: rows.length,
    routeRows: routeRows.length,
    routeSchemaAvailable: esquemaRotasGoogleAdsDisponivel_(attributionValues),
    generatedAt: rows.length ? rows[0][1] : null,
    containsPii: false,
  };
}

function configurarRotinaAgregadosFunilGoogleAds() {
  const handler = "publicarAgregadosFunilGoogleAds";
  ScriptApp.getProjectTriggers().forEach((trigger) => {
    if (trigger.getHandlerFunction() === handler) ScriptApp.deleteTrigger(trigger);
  });
  const trigger = ScriptApp.newTrigger(handler)
    .timeBased()
    .everyDays(1)
    .atHour(GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.triggerHour)
    .nearMinute(GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.triggerMinute)
    .inTimezone(GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.timeZone)
    .create();
  return {
    ok: true,
    handler,
    triggerId: trigger.getUniqueId(),
    schedule: "diário, aproximadamente 08:15 BRT",
  };
}

function construirAgregadosFunilGoogleAds_(sourceValues, milestoneValues, now, analytics) {
  if (!Array.isArray(sourceValues) || sourceValues.length < 1) {
    throw new Error("google_ads_funnel_source_unreadable");
  }
  const headers = sourceValues[0].map((value) => String(value || "").trim());
  const indexes = indexarCabecalhosAgregadoGoogleAds_(headers);
  [
    "Opportunity ID",
    "Profissional",
    "Estado",
    "Fase",
    "Data do contato",
    "Plataforma de aquisição",
    "Campanha",
  ].forEach((header) => {
    if (indexes[header] === undefined) {
      throw new Error(`google_ads_funnel_header_missing:${header}`);
    }
  });

  const closedOpportunityIds = marcosFechamentoGoogleAds_(milestoneValues);
  const generatedAt = Utilities.formatDate(
    now,
    GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.timeZone,
    "yyyy-MM-dd'T'HH:mm:ssXXX",
  );
  const yesterday = inicioDiaGoogleAds_(new Date(now.getTime() - 86400000));
  const sourceRows = Math.max(0, sourceValues.length - 1);
  const results = [];

  GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.windows.forEach((windowDays) => {
    const start = inicioDiaGoogleAds_(
      new Date(yesterday.getTime() - (windowDays - 1) * 86400000),
    );
    const endExclusive = new Date(yesterday.getTime() + 86400000);
    const buckets = new Map();
    buckets.set("__TOTAL__", novoBucketFunilGoogleAds_());

    sourceValues.slice(1).forEach((row) => {
      if (!linhaAmandaGoogleAds_(row[indexes["Profissional"]])) return;
      if (!linhaGoogleAds_(row, indexes)) return;
      const contactDate = dataGoogleAds_(row[indexes["Data do contato"]]);
      if (!contactDate || contactDate < start || contactDate >= endExclusive) return;

      const attribution = resolverAtribuicaoCampanhaGoogleAds_(
        row[indexes.Campanha],
      );
      const campaign = attribution.campaign;
      const bucketName = campaign || "__UNKNOWN_CAMPAIGN__";
      if (!buckets.has(bucketName)) buckets.set(bucketName, novoBucketFunilGoogleAds_());
      const opportunityId = String(row[indexes["Opportunity ID"]] || "").trim();
      const phase = normalizarTextoAgregadoGoogleAds_(row[indexes.Fase]);
      const state = normalizarTextoAgregadoGoogleAds_(row[indexes.Estado]);
      [buckets.get("__TOTAL__"), buckets.get(bucketName)].forEach((bucket) => {
        acumularLinhaFunilGoogleAds_(
          bucket,
          phase,
          state,
          attribution,
          opportunityId,
          closedOpportunityIds,
          analytics,
        );
      });
    });

    Array.from(buckets.entries())
      .sort((left, right) => left[0].localeCompare(right[0]))
      .forEach(([campaign, bucket]) => {
        results.push([
          "google_ads_funnel_aggregate_v3",
          generatedAt,
          windowDays,
          formatarDiaGoogleAds_(start),
          formatarDiaGoogleAds_(yesterday),
          campaign,
          bucket.contacts,
          classificadosGoogleAds_(bucket),
          bucket.valid,
          bucket.qualified,
          bucket.scheduled,
          bucket.completed,
          bucket.converted,
          bucket.closed,
          bucket.canonical,
          bucket.legacyAlias,
          bucket.unknown,
          sourceRows,
          "Coorte por data do contato; fases refletem o estado atual. Classificação atual = fila concluída até a última mensagem, inclusive Novo. Válidos por fase excluem Novo e Não qualificado. Sinais cumulativos. Silêncio de 48h não prova desistência. Aliases históricos resolvidos permanecem separados da captura canônica. Procedimento fechado = somente marco canônico registrado; ausência de marco não prova ausência real.",
          ...bucket.signals,
        ]);
      });
  });
  return results;
}

/**
 * Publica uma segunda visão anônima, com as mesmas métricas da aba Agregados.
 * As dimensões só são expostas quando correspondem exatamente aos registros
 * canônicos abaixo. Ausência de schema, valores livres e conflitos viram N/D.
 */
function construirAgregadosRotasGoogleAds_(sourceValues, milestoneValues, attributionValues, now, analytics) {
  if (!Array.isArray(sourceValues) || sourceValues.length < 1) {
    throw new Error("google_ads_route_source_unreadable");
  }
  const headers = sourceValues[0].map((value) => String(value || "").trim());
  const indexes = indexarCabecalhosAgregadoGoogleAds_(headers);
  [
    "Opportunity ID",
    "Profissional",
    "Estado",
    "Fase",
    "Data do contato",
    "Plataforma de aquisição",
    "Campanha",
  ].forEach((header) => {
    if (indexes[header] === undefined) {
      throw new Error(`google_ads_route_header_missing:${header}`);
    }
  });

  const attributionIndex = indexarAtribuicoesRotasGoogleAds_(attributionValues);
  const closedOpportunityIds = marcosFechamentoGoogleAds_(milestoneValues);
  const generatedAt = Utilities.formatDate(
    now,
    GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.timeZone,
    "yyyy-MM-dd'T'HH:mm:ssXXX",
  );
  const yesterday = inicioDiaGoogleAds_(new Date(now.getTime() - 86400000));
  const sourceRows = Math.max(0, sourceValues.length - 1);
  const results = [];

  GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.windows.forEach((windowDays) => {
    const start = inicioDiaGoogleAds_(
      new Date(yesterday.getTime() - (windowDays - 1) * 86400000),
    );
    const endExclusive = new Date(yesterday.getTime() + 86400000);
    const buckets = new Map();

    sourceValues.slice(1).forEach((row) => {
      if (!linhaAmandaGoogleAds_(row[indexes["Profissional"]])) return;
      if (!linhaGoogleAds_(row, indexes)) return;
      const contactDate = dataGoogleAds_(row[indexes["Data do contato"]]);
      if (!contactDate || contactDate < start || contactDate >= endExclusive) return;

      const opportunityId = String(row[indexes["Opportunity ID"]] || "").trim();
      const campaignAttribution = resolverAtribuicaoCampanhaGoogleAds_(
        row[indexes.Campanha],
      );
      const route = resolverRotaOportunidadeGoogleAds_(
        opportunityId,
        attributionIndex,
      );
      const campaign = campaignAttribution.campaign || "__UNKNOWN_CAMPAIGN__";
      const key = JSON.stringify([
        campaign,
        route.adGroup,
        route.landingRoute,
        route.ctaLocation,
        route.status,
      ]);
      if (!buckets.has(key)) {
        buckets.set(key, {
          campaign,
          adGroup: route.adGroup,
          landingRoute: route.landingRoute,
          ctaLocation: route.ctaLocation,
          dimensionStatus: route.status,
          metrics: novoBucketFunilGoogleAds_(),
        });
      }
      acumularLinhaFunilGoogleAds_(
        buckets.get(key).metrics,
        normalizarTextoAgregadoGoogleAds_(row[indexes.Fase]),
        normalizarTextoAgregadoGoogleAds_(row[indexes.Estado]),
        campaignAttribution,
        opportunityId,
        closedOpportunityIds,
        analytics,
      );
    });

    Array.from(buckets.values())
      .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)))
      .forEach((bucket) => {
        const metrics = bucket.metrics;
        results.push([
          "google_ads_route_aggregate_v2",
          generatedAt,
          windowDays,
          formatarDiaGoogleAds_(start),
          formatarDiaGoogleAds_(yesterday),
          bucket.campaign,
          bucket.adGroup,
          bucket.landingRoute,
          bucket.ctaLocation,
          metrics.contacts,
          classificadosGoogleAds_(metrics),
          metrics.valid,
          metrics.qualified,
          metrics.scheduled,
          metrics.completed,
          metrics.converted,
          metrics.closed,
          metrics.canonical,
          metrics.legacyAlias,
          metrics.unknown,
          bucket.dimensionStatus,
          sourceRows,
          "Coorte por data do contato e junção exata por Opportunity ID. Grupo, landing e CTA só são publicados por allowlist; ausências, conflitos e valores não registrados permanecem N/D. Fases refletem o estado atual e não devem ser somadas à aba Agregados.",
          ...metrics.signals,
        ]);
      });
  });
  return results;
}

function esquemaRotasGoogleAdsDisponivel_(values) {
  if (!Array.isArray(values) || values.length < 1) return false;
  const indexes = indexarCabecalhosAgregadoGoogleAds_(
    values[0].map((value) => String(value || "").trim()),
  );
  return [
    "Opportunity ID",
    "Grupo/conjunto inicial",
    "Landing page inicial",
    "Local do CTA inicial",
  ].every((header) => indexes[header] !== undefined);
}

function indexarAtribuicoesRotasGoogleAds_(values) {
  const schemaAvailable = esquemaRotasGoogleAdsDisponivel_(values);
  const byOpportunityId = new Map();
  if (!schemaAvailable) return { schemaAvailable, byOpportunityId };

  const indexes = indexarCabecalhosAgregadoGoogleAds_(
    values[0].map((value) => String(value || "").trim()),
  );
  values.slice(1).forEach((row) => {
    const opportunityId = String(row[indexes["Opportunity ID"]] || "").trim();
    if (!opportunityId) return;
    const raw = {
      adGroup: normalizarChaveRotaGoogleAds_(row[indexes["Grupo/conjunto inicial"]]),
      landingRoute: normalizarChaveRotaGoogleAds_(row[indexes["Landing page inicial"]]),
      ctaLocation: normalizarChaveRotaGoogleAds_(row[indexes["Local do CTA inicial"]]),
    };
    // The same opportunity can carry the historical and current group names.
    // Compare registered aliases together, retaining distinct unknown values.
    const fingerprint = JSON.stringify({
      ...raw,
      adGroup: Object.prototype.hasOwnProperty.call(GOOGLE_ADS_AD_GROUP_REGISTRY, raw.adGroup)
        ? GOOGLE_ADS_AD_GROUP_REGISTRY[raw.adGroup] : raw.adGroup,
    });
    const resolved = resolverDimensoesRotasGoogleAds_(raw);
    const existing = byOpportunityId.get(opportunityId);
    if (!existing) {
      byOpportunityId.set(opportunityId, { ...resolved, fingerprint });
      return;
    }
    if (existing.fingerprint !== fingerprint) {
      byOpportunityId.set(opportunityId, {
        adGroup: "__UNKNOWN_AD_GROUP__",
        landingRoute: "__UNKNOWN_LANDING_ROUTE__",
        ctaLocation: "__UNKNOWN_CTA_LOCATION__",
        status: "conflict",
        fingerprint: null,
      });
    }
  });
  return { schemaAvailable, byOpportunityId };
}

function resolverRotaOportunidadeGoogleAds_(opportunityId, attributionIndex) {
  if (!attributionIndex.schemaAvailable) {
    return {
      adGroup: "__UNKNOWN_AD_GROUP__",
      landingRoute: "__UNKNOWN_LANDING_ROUTE__",
      ctaLocation: "__UNKNOWN_CTA_LOCATION__",
      status: "schema_unavailable",
    };
  }
  if (!opportunityId || !attributionIndex.byOpportunityId.has(opportunityId)) {
    return {
      adGroup: "__MISSING_AD_GROUP__",
      landingRoute: "__MISSING_LANDING_ROUTE__",
      ctaLocation: "__MISSING_CTA_LOCATION__",
      status: "missing",
    };
  }
  const route = attributionIndex.byOpportunityId.get(opportunityId);
  return {
    adGroup: route.adGroup,
    landingRoute: route.landingRoute,
    ctaLocation: route.ctaLocation,
    status: route.status,
  };
}

function resolverDimensoesRotasGoogleAds_(raw) {
  const adGroup = resolverDimensaoRotaGoogleAds_(
    raw.adGroup,
    GOOGLE_ADS_AD_GROUP_REGISTRY,
    "__MISSING_AD_GROUP__",
    "__UNKNOWN_AD_GROUP__",
  );
  const landingRoute = resolverDimensaoRotaGoogleAds_(
    raw.landingRoute,
    GOOGLE_ADS_LANDING_ROUTE_REGISTRY,
    "__MISSING_LANDING_ROUTE__",
    "__UNKNOWN_LANDING_ROUTE__",
  );
  const ctaLocation = resolverDimensaoRotaGoogleAds_(
    raw.ctaLocation,
    GOOGLE_ADS_CTA_LOCATION_REGISTRY,
    "__MISSING_CTA_LOCATION__",
    "__UNKNOWN_CTA_LOCATION__",
  );
  const statuses = [adGroup.status, landingRoute.status, ctaLocation.status];
  const status = statuses.includes("unregistered")
    ? "unregistered"
    : statuses.includes("missing")
      ? "missing"
      : "resolved";
  return {
    adGroup: adGroup.value,
    landingRoute: landingRoute.value,
    ctaLocation: ctaLocation.value,
    status,
  };
}

function resolverDimensaoRotaGoogleAds_(raw, registry, missingValue, unknownValue) {
  if (!raw) return { value: missingValue, status: "missing" };
  if (Object.prototype.hasOwnProperty.call(registry, raw)) {
    return { value: registry[raw], status: "resolved" };
  }
  return { value: unknownValue, status: "unregistered" };
}

function normalizarChaveRotaGoogleAds_(value) {
  return String(value || "").trim().toLowerCase();
}

function indexarCabecalhosAgregadoGoogleAds_(headers) {
  return headers.reduce((map, header, index) => {
    if (header && map[header] === undefined) map[header] = index;
    const normalized = normalizarTextoAgregadoGoogleAds_(header);
    // Algumas abas históricas preservam mojibake no cabeçalho de aquisição.
    // O alias canônico evita interromper a publicação sem aceitar um campo diferente.
    if (
      normalized.indexOf("plataforma de aquisi") === 0 &&
      map["Plataforma de aquisição"] === undefined
    ) {
      map["Plataforma de aquisição"] = index;
    }
    return map;
  }, {});
}

function linhaAmandaGoogleAds_(value) {
  return normalizarTextoAgregadoGoogleAds_(value) === "amanda";
}

function linhaGoogleAds_(row, indexes) {
  const platform = normalizarTextoAgregadoGoogleAds_(row[indexes["Plataforma de aquisição"]]);
  const campaign = String(row[indexes.Campanha] || "").trim().toUpperCase();
  return platform === "google" || platform === "google ads" || /^G26/.test(campaign);
}

function resolverCampanhaGoogleAds_(value) {
  return resolverAtribuicaoCampanhaGoogleAds_(value).campaign;
}

function resolverAtribuicaoCampanhaGoogleAds_(value) {
  const code = String(value || "").trim().toUpperCase();
  if (GOOGLE_ADS_CAMPAIGN_REGISTRY[code]) {
    return {
      campaign: GOOGLE_ADS_CAMPAIGN_REGISTRY[code],
      kind: "canonical",
      code,
    };
  }
  if (GOOGLE_ADS_LEGACY_CAMPAIGN_ALIAS_REGISTRY[code]) {
    return {
      campaign: GOOGLE_ADS_LEGACY_CAMPAIGN_ALIAS_REGISTRY[code],
      kind: "legacy_alias_resolved",
      code,
    };
  }
  return { campaign: null, kind: "unknown", code };
}

function classificadosGoogleAds_(bucket) {
  const unknown = bucket.signals[GOOGLE_ADS_SIGNALS.indexOf("processing_unknown")];
  return bucket.contacts && unknown === bucket.contacts ? "" : bucket.classified;
}

function novoBucketFunilGoogleAds_() {
  return { signals: GOOGLE_ADS_SIGNALS.map(() => 0), contacts: 0, classified: 0, valid: 0, qualified: 0, scheduled: 0, completed: 0, converted: 0, closed: 0, canonical: 0, legacyAlias: 0, unknown: 0 };
}

function acumularLinhaFunilGoogleAds_(bucket, phase, state, attribution, opportunityId, closedIds, analytics) {
  bucket.contacts += 1;
  const flags = analytics ? analytics(opportunityId) : new Set(["processing_unknown", "history_unknown"]);
  if (!flags.has("processing_unknown") && !flags.has("processing_pending")) bucket.classified += 1;
  GOOGLE_ADS_SIGNALS.forEach((key, i) => {
    if (key === "price_unanswered_48h" && rankFaseGoogleAds_(phase) >= 2) return;
    if (key === "new_phase" ? phase === "novo" : flags.has(key)) bucket.signals[i]++;
  });
  if (phase && phase !== "novo" && phase !== "nao qualificado") bucket.valid += 1;
  const rank = rankFaseGoogleAds_(phase);
  if (rank >= 1) bucket.qualified += 1;
  if (rank >= 2) bucket.scheduled += 1;
  if (rank >= 3) bucket.completed += 1;
  if (rank >= 4) bucket.converted += 1;
  if (opportunityId && closedIds.has(opportunityId)) bucket.closed += 1;
  if (attribution.kind === "canonical") bucket.canonical += 1;
  else if (attribution.kind === "legacy_alias_resolved") bucket.legacyAlias += 1;
  else bucket.unknown += 1;
  if (["closed", "voided", "encerrada"].includes(state) && rank < 1) {
    // O registro continua contado como contato; não é promovido no funil.
  }
}

function rankFaseGoogleAds_(phase) {
  if (phase === "qualificado") return 1;
  if (phase === "consulta agendada" || phase === "consulta confirmada") return 2;
  if (phase === "consulta realizada") return 3;
  if (phase === "paciente convertido") return 4;
  return 0;
}

function marcosFechamentoGoogleAds_(values) {
  const ids = new Set();
  if (!Array.isArray(values) || values.length < 2) return ids;
  const headers = values[0].map((value) => String(value || "").trim());
  const indexes = indexarCabecalhosAgregadoGoogleAds_(headers);
  if (indexes["Opportunity ID"] === undefined || indexes.Marco === undefined) return ids;
  values.slice(1).forEach((row) => {
    const state = indexes.Estado === undefined
      ? ""
      : normalizarTextoAgregadoGoogleAds_(row[indexes.Estado]);
    if (["voided", "invalid", "rejected", "review_required"].includes(state)) return;
    const milestone = normalizarTextoAgregadoGoogleAds_(row[indexes.Marco]);
    if (!["accepted", "procedure_closed", "payment_confirmed", "completed"].includes(milestone)) return;
    const opportunityId = String(row[indexes["Opportunity ID"]] || "").trim();
    if (opportunityId) ids.add(opportunityId);
  });
  return ids;
}

function dataGoogleAds_(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return inicioDiaGoogleAds_(value);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : inicioDiaGoogleAds_(parsed);
}

function inicioDiaGoogleAds_(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function formatarDiaGoogleAds_(date) {
  return Utilities.formatDate(date, GOOGLE_ADS_FUNNEL_REVIEW_CONFIG.timeZone, "yyyy-MM-dd");
}

function normalizarTextoAgregadoGoogleAds_(value) {
  return repararMojibakeAgregadoGoogleAds_(String(value || ""))
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function repararMojibakeAgregadoGoogleAds_(value) {
  return String(value || "")
    .replace(/\u00c3\u00a1/g, "\u00e1")
    .replace(/\u00c3\u00a2/g, "\u00e2")
    .replace(/\u00c3\u00a3/g, "\u00e3")
    .replace(/\u00c3\u00a9/g, "\u00e9")
    .replace(/\u00c3\u00aa/g, "\u00ea")
    .replace(/\u00c3\u00ad/g, "\u00ed")
    .replace(/\u00c3\u00b3/g, "\u00f3")
    .replace(/\u00c3\u00b4/g, "\u00f4")
    .replace(/\u00c3\u00b5/g, "\u00f5")
    .replace(/\u00c3\u00ba/g, "\u00fa")
    .replace(/\u00c3\u00a7/g, "\u00e7")
    .replace(/\u00c3\u0081/g, "\u00c1")
    .replace(/\u00c3\u0083/g, "\u00c3")
    .replace(/\u00c3\u0089/g, "\u00c9")
    .replace(/\u00c3\u0087/g, "\u00c7");
}
