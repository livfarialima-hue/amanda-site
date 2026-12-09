const BOT_KNOWLEDGE_CONFIG = Object.freeze({
  approvedSheetName: "Respostas Aprovadas",
  questionsSheetName: "_WHATSAPP_DUVIDAS",
  usageSheetName: "_WHATSAPP_USO_RESPOSTAS",
  reviewSheetName: "Revisões do Bot",
  timezone: "America/Sao_Paulo",
  maximumCandidates: 40,
  maximumOpenQuestionsInDigest: 12,
  maximumRulesInDigest: 8,
  humanLearningProtocol: "human-learning-v2",
});

// Administrative facts already approved in patient-replies.mjs. This catalog
// is versioned code; the Sheet is its reviewed operational projection.
const BRUNA_ADMIN_KNOWLEDGE_20260918 = Object.freeze([
  { id: "KB-ADMIN-LOCAL", subject: "Localização da clínica",
    examples: "Onde fica a clínica?; Qual o endereço?; Onde vocês atendem?",
    pattern: "^(?:onde fica(?: a clinica)?|qual (?:e )?o endereco(?: da clinica)?|onde voces (?:atendem|ficam)|(?:(?:pode|podem|consegue)(?: me)? (?:passar|mandar|enviar)|(?:me )?(?:envia|envie|manda|mande|passa|passe)) o endereco(?: da clinica)?)$",
    answer: "A Clínica LIV fica na R. Pais Leme, 215, cj. 710 — Pinheiros, São Paulo, CEP 05424-150." },
  { id: "KB-ADMIN-CONSULTA-VALOR", subject: "Valor da consulta presencial com a Dra. Amanda",
    examples: "Qual o valor da consulta?; Quanto custa a avaliação?; A consulta é paga?",
    pattern: "^(?:qual (?:e )?o (?:valor|preco) (?:da|de uma) (?:consulta|avaliacao)|quanto custa (?:a |uma )?(?:consulta|avaliacao)|a consulta e paga)$",
    answer: "A consulta presencial com a Dra. Amanda custa R$ 500." },
  { id: "KB-ADMIN-CONSULTA-PAGAMENTO", subject: "Formas de pagamento da consulta",
    examples: "Quais as formas de pagamento da consulta?; Posso pagar a consulta por Pix?; Parcelam a consulta?",
    pattern: "^(?:quais (?:sao )?(?:as )?formas de pagamento da consulta|posso pagar a consulta (?:por|com) pix|(?:voces )?parcelam a consulta)$",
    answer: "O pagamento da consulta pode ser feito por Pix, débito ou parcelamento, com emissão de nota fiscal." },
  { id: "KB-ADMIN-CONSULTA-FUNCIONAMENTO", subject: "Como funciona a avaliação",
    examples: "Como funciona a consulta?; Como é a avaliação?",
    pattern: "^(?:como (?:funciona|e) (?:a |uma )?(?:consulta|avaliacao))$",
    answer: "Na avaliação, você conversa com a Dra. Amanda sobre o que gostaria de melhorar ou preservar. Ela avalia a região e explica as possibilidades, os limites e a recuperação. Você não precisa decidir pela cirurgia nesse momento." },
  { id: "KB-ADMIN-PARTICULAR", subject: "Consulta particular e reembolso",
    examples: "A consulta é particular?; Vocês atendem por convênio?; A consulta tem reembolso?",
    pattern: "^(?:a consulta e particular|(?:voces )?atendem (?:por )?convenio|a consulta tem reembolso)$",
    answer: "A consulta com a Dra. Amanda é particular. Emitimos nota fiscal, que pode ser apresentada ao seu plano para uma eventual solicitação de reembolso, conforme as regras do contrato e a análise do próprio plano." },
]);

function classificarPerguntaAdministrativaSegura_(text, professional) {
  if (professional !== "amanda") return null;
  const value = String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/\boendereco\b/g, "o endereco").replace(/\bpor\s*fafor\b|\bporfavor\b/g, "por favor")
    .replace(/^(?:oi|ola|bom dia|boa tarde|boa noite)[,! .]+/, "")
    .replace(/[,! .]+(?:por favor|por gentileza|obrigad[ao])[.!? ]*$/, "")
    .replace(/[.!?]+$/, "").trim();
  return BRUNA_ADMIN_KNOWLEDGE_20260918.find(function (rule) { return new RegExp(rule.pattern).test(value); }) || null;
}

function diagnosticarBibliotecaAdministrativa20260918() {
  const sheet = SpreadsheetApp.openById(CONFIG.spreadsheetId).getSheetByName(BOT_KNOWLEDGE_CONFIG.approvedSheetName);
  const rows = !sheet || sheet.getLastRow() < 2 ? [] : sheet.getRange(2, 1, sheet.getLastRow() - 1, 22).getValues();
  const conflicts = rows.filter(function (row) {
    if (!String(row[0] || "").trim()) return false;
    const rule = BRUNA_ADMIN_KNOWLEDGE_20260918.find(function (item) { return item.id === row[0]; });
    return !rule || row[6] !== rule.answer || row[1] !== "Aprovada" || row[2] !== "Automática" ||
      row[3] !== "Baixo" || row[17] !== "active" || row[18] !== "kb-2026-09-18.1";
  });
  return { ok: !conflicts.length, existing: rows.length, expected: BRUNA_ADMIN_KNOWLEDGE_20260918.length, conflicts: conflicts.length };
}

function publicarBibliotecaAdministrativa20260918() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error("busy_retry");
  try {
    const preflight = diagnosticarBibliotecaAdministrativa20260918();
    if (!preflight.ok) throw new Error("knowledge_catalog_changed_review_required");
    const sheet = obterPlanilhaRespostasAprovadas_(SpreadsheetApp.openById(CONFIG.spreadsheetId));
    const existing = sheet.getLastRow() < 2 ? [] : sheet.getRange(2, 1, sheet.getLastRow() - 1, 22).getValues();
    const version = "kb-2026-09-18.1", now = new Date();
    let created = 0;
    BRUNA_ADMIN_KNOWLEDGE_20260918.forEach(function (rule) {
      if (existing.some(function (row) { return row[0] === rule.id; })) return;
      const approvedRow = [rule.id, "Aprovada", "Automática", "Baixo", rule.subject, rule.examples, rule.answer,
        "Somente dúvida administrativa isolada sobre a Dra. Amanda. Não usar para outros profissionais, orçamento de cirurgia, indicação clínica, condição individual, confirmação de agenda, desconto ou número de parcelas. Respeitar pausa, cuidado e pendência humana.",
        "", "Daniel — autorização do pacote de 18/09/2026", now, new Date("2026-12-18T23:59:59-03:00"),
        0, "", 0, "Contrato vigente em patient-replies.mjs", "1", "active", version,
        "Daniel — autorização do pacote de 18/09/2026", now, "", "amanda"];
      sheet.appendRow(approvedRow);
      PropertiesService.getScriptProperties().setProperty(chaveAprovacaoConhecimento_(approvedRow), assinaturaAprovacaoConhecimento_(approvedRow));
      created += 1;
    });
    SpreadsheetApp.flush();
    const rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, BOT_KNOWLEDGE_HEADERS.length).getValues();
    const recibos = PropertiesService.getScriptProperties().getProperties();
    if (BRUNA_ADMIN_KNOWLEDGE_20260918.some(function (rule) {
      return !rows.some(function (row) { return row[0] === rule.id && row[6] === rule.answer && row[17] === "active" && row[18] === version && correspondeAprovacaoConhecimento_(row, recibos); });
    })) throw new Error("knowledge_readback_mismatch");
    PropertiesService.getScriptProperties().setProperty("BRUNA_KB_SNAPSHOT", version);
    const result = { ok: true, created: created, active: BRUNA_ADMIN_KNOWLEDGE_20260918.length, snapshotVersion: version };
    console.log(JSON.stringify(result));
    return result;
  } finally { lock.releaseLock(); }
}

const BOT_KNOWLEDGE_HEADERS = Object.freeze([
  "ID da regra",
  "Status",
  "Modo de uso",
  "Risco",
  "Assunto",
  "Perguntas equivalentes",
  "Resposta aprovada",
  "Limites / quando não usar",
  "Procedimento",
  "Aprovado por",
  "Aprovado em",
  "Válida até",
  "Usos",
  "Último uso",
  "Correções",
  "Origem",
  "Versão da regra",
  "Estado de promoção",
  "Versão do snapshot",
  "Aprovador da promoção",
  "Promovida em",
  "Substitui",
  "Escopo profissional",
]);

const BOT_UNKNOWN_HEADERS = Object.freeze([
  "Event ID",
  "Telefone",
  "Paciente",
  "Recebida em",
  "Pergunta",
  "Assunto",
  "Contexto",
  "Risco",
  "Esclarecimentos feitos",
  "Status",
  "Resposta humana",
  "ID da regra candidata",
  "Atualizada em",
  "Prioridade",
  "Procedimento",
  "Profissional da dúvida",
]);

const BOT_USAGE_HEADERS = Object.freeze([
  "Data e hora",
  "Event ID",
  "Telefone",
  "ID da regra",
  "Pergunta",
  "Resposta enviada",
  "Resultado",
]);

const BOT_REVIEW_HEADERS = Object.freeze([
  "Tipo",
  "Prioridade",
  "Data e hora",
  "Paciente",
  "Telefone",
  "Contexto",
  "Sugestão do bot",
  "Confiança",
  "Status",
  "Decisão da equipe",
  "Observação da equipe",
  "Chave",
  "Atualizado em",
]);

function normalizarTextoConhecimento_(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function textoSeguroConhecimento_(value, maximumLength) {
  const text = Array.from(String(value || "").trim())
    .slice(0, maximumLength)
    .join("");
  return /^[=+\-@]/.test(text) ? "'" + text : text;
}

function normalizarTelefoneConhecimento_(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits ? "+" + digits : "";
}

function garantirPlanilhaConhecimento_(spreadsheet, name, headers, hidden) {
  let sheet = spreadsheet.getSheetByName(name);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    if (hidden) sheet.hideSheet();
  }
  if (name === BOT_KNOWLEDGE_CONFIG.approvedSheetName || name === BOT_KNOWLEDGE_CONFIG.questionsSheetName) {
    if (sheet.getMaxColumns() < headers.length) sheet.insertColumnsAfter(sheet.getMaxColumns(), headers.length - sheet.getMaxColumns());
    const column = sheet.getRange(1, headers.length);
    if (column.getValue() !== headers[headers.length - 1]) {
      if (column.getValue() || sheet.getLastColumn() >= headers.length) throw new Error("Conferir coluna de escopo em " + name);
      column.setValue(headers[headers.length - 1]);
    }
  }
  return sheet;
}

function obterPlanilhaRespostasAprovadas_(spreadsheet) {
  return garantirPlanilhaConhecimento_(
    spreadsheet,
    BOT_KNOWLEDGE_CONFIG.approvedSheetName,
    BOT_KNOWLEDGE_HEADERS,
    false,
  );
}

function obterPlanilhaDuvidasBot_(spreadsheet) {
  return garantirPlanilhaConhecimento_(
    spreadsheet,
    BOT_KNOWLEDGE_CONFIG.questionsSheetName,
    BOT_UNKNOWN_HEADERS,
    true,
  );
}

function obterPlanilhaUsoRespostas_(spreadsheet) {
  return garantirPlanilhaConhecimento_(
    spreadsheet,
    BOT_KNOWLEDGE_CONFIG.usageSheetName,
    BOT_USAGE_HEADERS,
    true,
  );
}

function obterPlanilhaRevisoesBot_(spreadsheet) {
  return garantirPlanilhaConhecimento_(
    spreadsheet,
    BOT_KNOWLEDGE_CONFIG.reviewSheetName,
    BOT_REVIEW_HEADERS,
    false,
  );
}

function garantirEstruturaAprendizadoBot() {
  const spreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  obterPlanilhaRespostasAprovadas_(spreadsheet);
  obterPlanilhaDuvidasBot_(spreadsheet);
  obterPlanilhaUsoRespostas_(spreadsheet);
  obterPlanilhaRevisoesBot_(spreadsheet);
  return {
    ok: true,
    sheets: [
      BOT_KNOWLEDGE_CONFIG.approvedSheetName,
      BOT_KNOWLEDGE_CONFIG.questionsSheetName,
      BOT_KNOWLEDGE_CONFIG.usageSheetName,
      BOT_KNOWLEDGE_CONFIG.reviewSheetName,
    ],
  };
}

function tokensConhecimento_(value) {
  const stopWords = new Set([
    "a", "ao", "aos", "as", "com", "como", "da", "das", "de", "do",
    "dos", "e", "em", "eu", "me", "na", "nas", "no", "nos", "o",
    "os", "para", "por", "que", "se", "sobre", "tem", "uma", "voce",
    "voces",
  ]);
  return new Set(
    normalizarTextoConhecimento_(value)
      .replace(/\b(?:convenio|plano de saude|plano medico|seguro saude)\b/g, "convenio")
      .replace(/\b(?:estacionar|estacionamento|vaga para carro|deixar o carro)\b/g, "estacionamento")
      .replace(/\b(?:endereco|localizacao|onde fica|onde atendem)\b/g, "localizacao")
      .split(" ")
      .filter(function (token) {
        return token.length >= 3 && !stopWords.has(token);
      }),
  );
}

function pontuarConhecimento_(question, subject, examples, procedure) {
  const questionTokens = tokensConhecimento_(question);
  const ruleTokens = tokensConhecimento_(
    [subject, examples, procedure].filter(Boolean).join(" "),
  );
  if (!questionTokens.size || !ruleTokens.size) return 0;

  let intersection = 0;
  questionTokens.forEach(function (token) {
    if (ruleTokens.has(token)) intersection += 1;
  });
  const normalizedSubject = normalizarTextoConhecimento_(subject);
  const normalizedQuestion = normalizarTextoConhecimento_(question);
  const subjectBonus = normalizedSubject &&
    normalizedQuestion.indexOf(normalizedSubject) >= 0 ? 0.4 : 0;
  return intersection / Math.max(questionTokens.size, 1) + subjectBonus;
}

function dataConhecimentoValida_(value) {
  if (!value) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function snapshotConhecimentoAtivo_() {
  return String(
    PropertiesService.getScriptProperties().getProperty(
      "BRUNA_KB_SNAPSHOT",
    ) || "",
  ).trim();
}

function regraConhecimentoAtiva_(row, now, activeSnapshot) {
  const status = normalizarTextoConhecimento_(row[1]);
  const mode = normalizarTextoConhecimento_(row[2]);
  const risk = normalizarTextoConhecimento_(row[3]);
  const validUntil = dataConhecimentoValida_(row[11]);
  const promotionState = normalizarTextoConhecimento_(row[17]);
  const snapshotVersion = String(row[18] || "").trim();
  return status === "aprovada" &&
    ["automatica", "sugestao interna"].includes(mode) &&
    risk !== "alto" &&
    promotionState === "active" &&
    Boolean(activeSnapshot) &&
    snapshotVersion === activeSnapshot &&
    String(row[6] || "").trim() &&
    (!validUntil || validUntil.getTime() >= now.getTime());
}

function hashRevisaoConhecimento_(value) {
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
    JSON.stringify(value), Utilities.Charset.UTF_8);
  return digest.map(function (value) { return (value & 255).toString(16).padStart(2, "0"); }).join("");
}

// Script properties are independent of edits made in the review sheet.
function chaveAprovacaoConhecimento_(row) {
  return "BRUNA_KB_APPROVAL_" + String(row[0]);
}

function assinaturaAprovacaoConhecimento_(row) {
  return hashRevisaoConhecimento_([row[0], ...row.slice(2, 9), row[11], row[22]].map(v => v == null ? "" : v));
}

function correspondeAprovacaoConhecimento_(row, recibos) {
  const assinatura = recibos[chaveAprovacaoConhecimento_(row)];
  return Boolean(assinatura) && assinatura === assinaturaAprovacaoConhecimento_(row);
}

function revisaoDuvidaConhecimento_(row) {
  return hashRevisaoConhecimento_(row.slice(0, row[15] ? BOT_UNKNOWN_HEADERS.length : 15));
}

function obterReciboConhecimento_(spreadsheet, key) {
  const sheet = spreadsheet.getSheetByName && spreadsheet.getSheetByName(BOT_KNOWLEDGE_CONFIG.reviewSheetName);
  if (!key || !sheet || sheet.getLastRow() < 2) return null;
  const match = sheet.getRange(2, 12, sheet.getLastRow() - 1, 1).createTextFinder(key).matchEntireCell(true).findNext();
  return match ? { sheet: sheet, row: match.getRow(), values: sheet.getRange(match.getRow(), 1, 1, 13).getValues()[0] } : null;
}

function reciboConhecimentoExiste_(spreadsheet, key) {
  return Boolean(obterReciboConhecimento_(spreadsheet, key));
}

function concluirReciboEsclarecimento_(receipt, now) {
  if (!receipt) return;
  receipt.sheet.getRange(receipt.row, 9).setValue("Aplicado");
  receipt.sheet.getRange(receipt.row, 13).setValue(now);
}

function eventoAprendizadoProcessado_(spreadsheet, eventId) {
  return Boolean(eventId && reciboConhecimentoExiste_(spreadsheet, "knowledge-answer:" + eventId));
}

// Identity comes from persisted messages, never the newest lead for a phone.
// An absent or ambiguous legacy link leaves the question for human review.
function obterDuvidaPendentePorTelefone_(sheet, phone, spreadsheet, input) {
  if (!sheet || sheet.getLastRow() < 2 || !phone) return null;
  input = input || {};
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, BOT_UNKNOWN_HEADERS.length).getValues();
  const pendingStatuses = new Set(["aguardando esclarecimento", "aguardando resposta humana"]);
  const pendingRows = values.map(function (row, index) { return { row: index + 2, values: row }; })
    .filter(function (item) { return normalizarTelefoneConhecimento_(item.values[1]) === phone &&
      pendingStatuses.has(normalizarTextoConhecimento_(item.values[9])); });
  if (!pendingRows.length) return null;
  const messageSheet = spreadsheet && spreadsheet.getSheetByName && spreadsheet.getSheetByName(CONFIG.messageSheetName);
  if (!messageSheet || messageSheet.getLastRow() < 2 || !input.eventId) return null;
  const messages = messageSheet.getRange(2, 1, messageSheet.getLastRow() - 1, 14).getValues()
    .filter(function (row) { return normalizarTelefoneConhecimento_(row[0]) === phone; });
  function evento_(id) {
    const rows = messages.filter(function (row) { return String(row[4] || "") === id; });
    if (rows.length !== 1 || !rows[0][7] || !rows[0][8]) return null;
    return rows[0];
  }
  const current = evento_(String(input.eventId));
  if (!current || input.opportunityId && String(input.opportunityId) !== String(current[7]) ||
      input.professional && String(input.professional) !== String(current[8])) return null;
  if (input.forLearning && (current[1] !== "OUT" || current[10] !== "human" ||
      eventoAprendizadoProcessado_(spreadsheet, String(input.eventId)))) return null;
  const conversationRevision = hashRevisaoConhecimento_(messages);
  if (input.conversationRevision && input.conversationRevision !== conversationRevision) return null;
  if (input.forLearning) {
    const humanAt = dataConhecimentoValida_(current[2]);
    if (!humanAt || messages.some(function (row) {
      const at = dataConhecimentoValida_(row[2]);
      return !at || at.getTime() > humanAt.getTime();
    }) || messages[messages.length - 1] !== current) return null;
    if (input.answer && (Array.from(String(input.answer).trim()).length > 2000 ||
        textoSeguroConhecimento_(current[5], 2000) !== textoSeguroConhecimento_(input.answer, 2000))) return null;
  }

  const matches = [];
  const relatedMessageId = String(input.relatedMessageId || current[13] || "");
  if (input.relatedMessageId && String(input.relatedMessageId) !== String(current[13] || "")) return null;
  if (input.forLearning && !input.sourceQuestionId && !relatedMessageId && pendingRows.length !== 1) return null;
  for (const item of pendingRows) {
      const row = item.values;
      if (input.sourceQuestionId && String(row[0]) !== String(input.sourceQuestionId)) continue;
      const origin = evento_(String(row[0]));
      // A legacy unresolved question could belong to either opportunity.
      if (!origin) return null;
      if (String(origin[7]) !== String(current[7]) || String(origin[8]) !== String(current[8])) continue;
      if (relatedMessageId && String(origin[3]) !== relatedMessageId) continue;
      const questionAt = dataConhecimentoValida_(origin[2]);
      const currentAt = dataConhecimentoValida_(current[2]);
      if (!questionAt || !currentAt || currentAt.getTime() < questionAt.getTime()) return null;
      const revisedAt = dataConhecimentoValida_(row[12]);
      if (input.forLearning && (!revisedAt || currentAt.getTime() < revisedAt.getTime())) return null;
      matches.push({ ...item, opportunityId: String(origin[7]), professional: String(origin[8]),
        questionRevision: revisaoDuvidaConhecimento_(row), conversationRevision: conversationRevision });
  }
  return matches.length === 1 ? matches[0] : null;
}

// Retries of the same inbound, scope and snapshot represent one lookup.
function registrarTruncamentoBuscaConhecimento_(input, result, lock) {
  if (!result.catalogTruncated || input.forLearning === true || !input.eventId) return;
  try {
    if (!lock.tryLock(5000)) {
      console.warn("knowledge_truncation_ledger_busy");
      return;
    }
    const id = hashRevisaoConhecimento_([String(input.eventId), normalizarTextoConhecimento_(input.professional),
      normalizarTextoConhecimento_(input.procedure), result.snapshotVersion]);
    const registrado = registrarEventoOperacional_({eventId: "kb-cut-" + id, parentEventId: input.eventId,
      opportunityId: input.opportunityId, type: "knowledge_catalog_truncated", source: "knowledge_lookup",
      outcome: "catalog_truncated", knowledgeSnapshot: result.snapshotVersion});
    if (!registrado.ok) console.warn("knowledge_truncation_ledger_rejected");
  } catch (error) {
    console.warn("knowledge_truncation_ledger_unavailable");
  }
}

function escopoConhecimentoPermitido_(escopo, profissional) {
  return escopo === "clinica" || (["amanda", "daniel"].includes(profissional) && escopo === profissional);
}

function obterContextoConhecimentoBot_(input) {
  input = input || {};
  const question = textoSeguroConhecimento_(input && input.question, 2000);
  const phone = normalizarTelefoneConhecimento_(input && input.phone);
  const procedure = normalizarTextoConhecimento_(input.procedure);
  const filterByProcedure = procedure && !["unknown", "desconhecido", "geral", "nao identificado", "indefinido"].includes(procedure);
  const spreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const approvedSheet = obterPlanilhaRespostasAprovadas_(spreadsheet);
  const questionsSheet = obterPlanilhaDuvidasBot_(spreadsheet);
  const now = new Date();
  const activeSnapshot = snapshotConhecimentoAtivo_();
  const candidates = [];
  const learningCandidates = [];
  const pending = obterDuvidaPendentePorTelefone_(questionsSheet, phone, spreadsheet, input);

  if (approvedSheet.getLastRow() >= 2 && (question || input.forLearning === true)) {
    const rows = approvedSheet
      .getRange(
        2,
        1,
        approvedSheet.getLastRow() - 1,
        BOT_KNOWLEDGE_HEADERS.length,
      )
      .getValues();

    const recibos = PropertiesService.getScriptProperties().getProperties();
    rows.forEach(function (row) {
      const aprovada = normalizarTextoConhecimento_(row[1]) === "aprovada";
      if (aprovada && !correspondeAprovacaoConhecimento_(row, recibos)) return;
      if (input.forLearning === true && pending && escopoConhecimentoPermitido_(row[22], pending.professional) && learningCandidates.length < 20 &&
          normalizarTextoConhecimento_(row[3]) === "baixo" &&
          ["revisar", "aprovada"].includes(normalizarTextoConhecimento_(row[1])) &&
          String(row[15] || "").startsWith("Proposta geral extraída")) {
        learningCandidates.push({ id: String(row[0]), subject: String(row[4]), answer: String(row[6]), boundaries: String(row[7]) });
      }
      if (!escopoConhecimentoPermitido_(row[22], input.professional) || !regraConhecimentoAtiva_(row, now, activeSnapshot)) return;
      const ruleProcedure = normalizarTextoConhecimento_(row[8]);
      if (filterByProcedure && ruleProcedure && ruleProcedure !== "geral" && ruleProcedure !== procedure) return;
      const score = pontuarConhecimento_(question, row[4], row[5], row[8]);
      // The model selects by meaning. Lexical overlap ranks a bounded library;
      // it is not a requirement for seeing an approved, current fact.
      candidates.push({
        id: String(row[0] || "").trim(),
        mode: String(row[2] || "").trim(),
        risk: String(row[3] || "").trim(),
        subject: String(row[4] || "").trim(),
        examples: String(row[5] || "").trim(),
        answer: String(row[6] || "").trim(),
        boundaries: String(row[7] || "").trim(),
        procedure: String(row[8] || "").trim(),
        version: String(row[16] || "").trim(),
        snapshotVersion: String(row[18] || "").trim(),
        source: String(row[15] || "").trim(),
        validUntil: dataConhecimentoValida_(row[11]) ? dataConhecimentoValida_(row[11]).toISOString() : "",
        score: Math.round(score * 100) / 100,
      });
    });
  }

  candidates.sort(function (left, right) {
    return right.score - left.score;
  });


  return {
    humanLearningProtocol: BOT_KNOWLEDGE_CONFIG.humanLearningProtocol,
    snapshotVersion: activeSnapshot,
    candidateCount: candidates.length,
    catalogTruncated: candidates.length > BOT_KNOWLEDGE_CONFIG.maximumCandidates,
    ...(input.forLearning === true ? { learningCandidates: learningCandidates } : {}),
    candidates: candidates.slice(0, BOT_KNOWLEDGE_CONFIG.maximumCandidates),
    pendingQuestion: pending ? {
      eventId: String(pending.values[0] || "").trim(),
      questionRevision: pending.questionRevision,
      conversationRevision: pending.conversationRevision,
      opportunityId: pending.opportunityId,
      professional: pending.professional,
      question: String(pending.values[4] || "").trim(),
      subject: String(pending.values[5] || "").trim(),
      risk: String(pending.values[7] || "Médio").trim(),
      clarificationCount: Number(pending.values[8] || 0),
      status: String(pending.values[9] || "").trim(),
      procedure: String(pending.values[14] || "").trim(),
    } : null,
  };
}

function encontrarDuvidaPorEvento_(sheet, eventId) {
  if (!eventId || !sheet || sheet.getLastRow() < 2) return null;
  const match = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 1)
    .createTextFinder(String(eventId))
    .matchEntireCell(true)
    .findNext();
  return match ? match.getRow() : null;
}

function rascunhoInternoAprendizadoSeguro_(input, risk) {
  if (normalizarTextoConhecimento_(risk) === "alto") return "";
  return textoSeguroConhecimento_(
    input && input.suggestedReply,
    1200,
  );
}

function registrarRevisaoDuvidaBot_(
  spreadsheet,
  input,
  risk,
  question,
  context,
  now,
) {
  if (
    normalizarTextoConhecimento_(input && input.status) !==
      "aguardando resposta humana"
  ) {
    return { ok: true, skipped: true };
  }

  const suggestion = rascunhoInternoAprendizadoSeguro_(input, risk);
  const subject = textoSeguroConhecimento_(
    input && input.subject || "Dúvida ainda não mapeada",
    160,
  );
  const reviewContext = [
    "Assunto: " + subject,
    "Pergunta da paciente: " +
      textoSeguroConhecimento_(question, 2000),
    context
      ? "Histórico recente:\n" +
        textoSeguroConhecimento_(context, 1000)
      : "",
  ].filter(Boolean).join("\n");

  return registrarRevisaoBot_(spreadsheet, {
    type: "Resposta",
    priority:
      normalizarTextoConhecimento_(risk) === "baixo"
        ? "Normal"
        : "Alta",
    at: dataConhecimentoValida_(input && input.receivedAt) || now,
    patientName: input && input.patientName,
    phone: input && input.phone,
    context: reviewContext,
    suggestion: suggestion,
    confidence: suggestion
      ? textoSeguroConhecimento_(input && input.confidence || "low", 40)
      : "Sem rascunho seguro",
    status: "Aberta",
    key: "unknown-response:" +
      textoSeguroConhecimento_(input && input.eventId, 200),
  });
}

function registrarDuvidaBot_(input) {
  const eventId = textoSeguroConhecimento_(input && input.eventId, 200);
  const phone = normalizarTelefoneConhecimento_(input && input.phone);
  const question = textoSeguroConhecimento_(input && input.question, 2000);
  if (!eventId || !phone || !question) {
    return { ok: false, error: "invalid_learning_question" };
  }

  const spreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const sheet = obterPlanilhaDuvidasBot_(spreadsheet);
  const now = new Date();
  const risk = textoSeguroConhecimento_(input.risk || "Médio", 40);
  const context = textoSeguroConhecimento_(input.context, 1000);
  let clarificationReceipt = obterReciboConhecimento_(spreadsheet, "knowledge-clarification:" + eventId);
  let receiptBinding = null;
  if (clarificationReceipt) {
    try { receiptBinding = JSON.parse(String(clarificationReceipt.values[9] || "")); } catch (_) { /* Preserve the new question separately. */ }
  }
  function finalizarRegistro_(result, recordedQuestion) {
    const review = registrarRevisaoDuvidaBot_(
      spreadsheet,
      input,
      risk,
      recordedQuestion,
      context,
      now,
    );
    return { ...result, review: review };
  }
  const duplicateRow = encontrarDuvidaPorEvento_(sheet, eventId);
  if (duplicateRow) {
    concluirReciboEsclarecimento_(clarificationReceipt, now);
    return finalizarRegistro_(
      { ok: true, duplicate: true, row: duplicateRow },
      question,
    );
  }
  if (clarificationReceipt && clarificationReceipt.values[8] === "Aplicado") {
    return finalizarRegistro_({ ok: true, duplicate: true }, question);
  }
  if (receiptBinding) {
    const parentRow = encontrarDuvidaPorEvento_(sheet, receiptBinding.sourceQuestionId);
    const parentValues = parentRow ? sheet.getRange(parentRow, 1, 1, BOT_UNKNOWN_HEADERS.length).getValues()[0] : null;
    if (parentValues && revisaoDuvidaConhecimento_(parentValues) === receiptBinding.afterRevision) {
      concluirReciboEsclarecimento_(clarificationReceipt, now);
      return finalizarRegistro_({ ok: true, duplicate: true, updated: true, row: parentRow }, parentValues[4]);
    }
  }

  const pending = input.sourceQuestionId && input.questionRevision && input.conversationRevision
    ? obterDuvidaPendentePorTelefone_(sheet, phone, spreadsheet, input) : null;
  const clarificationCount = Math.min(
    Math.max(Number(input.clarificationCount || 0), 0),
    1,
  );
  const status = textoSeguroConhecimento_(
    input.status || "Aguardando resposta humana",
    80,
  );

  if (pending && input.questionRevision === pending.questionRevision && normalizarTextoConhecimento_(pending.values[9]) ===
      "aguardando esclarecimento" && Array.from(String(pending.values[4]) + "\nEsclarecimento: " + question).length <= 3000) {
    const originalQuestion = String(pending.values[4] || "").trim();
    const recordedQuestion = textoSeguroConhecimento_(
      originalQuestion + "\nEsclarecimento: " + question,
      3000,
    );
    const operationAt = clarificationReceipt ? dataConhecimentoValida_(clarificationReceipt.values[2]) || now : now;
    const updatedColumns = [
      recordedQuestion,
      textoSeguroConhecimento_(input.subject || pending.values[5], 160),
      context || textoSeguroConhecimento_(pending.values[6], 1000),
      risk || textoSeguroConhecimento_(pending.values[7] || "Médio", 40),
      1,
      status,
      "",
      "",
      operationAt,
      textoSeguroConhecimento_(input.priority || "Resumo diário", 40),
      textoSeguroConhecimento_(input.procedure || pending.values[14], 120),
    ];
    const updatedRow = pending.values.slice();
    updatedRow.splice(4, 11, ...updatedColumns);
    const binding = { sourceQuestionId: String(pending.values[0]), beforeRevision: pending.questionRevision,
      afterRevision: revisaoDuvidaConhecimento_(updatedRow) };
    if (!clarificationReceipt || receiptBinding && receiptBinding.sourceQuestionId === binding.sourceQuestionId &&
        receiptBinding.beforeRevision === binding.beforeRevision && receiptBinding.afterRevision === binding.afterRevision) {
      if (!clarificationReceipt) {
        registrarRevisaoBot_(spreadsheet, { type: "Esclarecimento de dúvida", phone: phone, at: operationAt,
          context: recordedQuestion, status: "Em preparo", key: "knowledge-clarification:" + eventId,
          teamDecision: JSON.stringify(binding) });
        clarificationReceipt = obterReciboConhecimento_(spreadsheet, "knowledge-clarification:" + eventId);
      }
      sheet.getRange(pending.row, 5, 1, 11).setValues([updatedColumns]);
      concluirReciboEsclarecimento_(clarificationReceipt, now);
      return finalizarRegistro_(
        { ok: true, updated: true, row: pending.row },
        recordedQuestion,
      );
    }
  }

  // A changed/ambiguous parent or an oversized clarification stays as a new
  // question. Neither the original nor the new patient request is discarded.
  sheet.appendRow([
    eventId,
    phone,
    textoSeguroConhecimento_(input.patientName, 120),
    dataConhecimentoValida_(input.receivedAt) || now,
    question,
    textoSeguroConhecimento_(input.subject || "Dúvida ainda não mapeada", 160),
    context,
    risk,
    clarificationCount,
    status,
    "",
    "",
    now,
    textoSeguroConhecimento_(input.priority || "Resumo diário", 40),
    textoSeguroConhecimento_(input.procedure, 120),
    textoSeguroConhecimento_(input.professional, 80),
  ]);
  concluirReciboEsclarecimento_(clarificationReceipt, now);
  return finalizarRegistro_(
    { ok: true, created: true, row: sheet.getLastRow() },
    question,
  );
}

function idRegraConhecimento_(eventId, now) {
  const compact = normalizarTextoConhecimento_(eventId)
    .replace(/\s/g, "")
    .slice(-8)
    .toUpperCase();
  return "KB-" + Utilities.formatDate(now, BOT_KNOWLEDGE_CONFIG.timezone, "yyyyMMdd") +
    "-" + (compact || Utilities.getUuid().slice(0, 8).toUpperCase());
}

function limitesPadraoConhecimento_(risk) {
  const normalized = normalizarTextoConhecimento_(risk);
  if (normalized === "alto") {
    return "Nunca responder automaticamente. Caso individual, clínico, urgente ou negociado.";
  }
  if (normalized === "medio") {
    return "Usar somente quando a pergunta tiver o mesmo sentido. Não aplicar a indicação individual, técnica, recuperação pessoal, preço exato ou condição negociada.";
  }
  return "Usar somente quando a pergunta tiver o mesmo sentido e não houver informação contraditória no histórico.";
}

function modoPadraoConhecimento_(risk) {
  const normalized = normalizarTextoConhecimento_(risk);
  if (normalized === "alto") return "Nunca automática";
  if (normalized === "medio") return "Sugestão interna";
  return "Automática";
}

function registrarRevisaoBot_(spreadsheet, input) {
  const sheet = obterPlanilhaRevisoesBot_(spreadsheet);
  const key = textoSeguroConhecimento_(input && input.key, 240);
  if (key && sheet.getLastRow() >= 2) {
    const duplicate = sheet
      .getRange(2, 12, sheet.getLastRow() - 1, 1)
      .createTextFinder(key)
      .matchEntireCell(true)
      .findNext();
    if (duplicate) return { ok: true, duplicate: true, row: duplicate.getRow() };
  }

  const now = new Date();
  sheet.appendRow([
    textoSeguroConhecimento_(input.type || "Resposta", 80),
    textoSeguroConhecimento_(input.priority || "Normal", 40),
    dataConhecimentoValida_(input.at) || now,
    textoSeguroConhecimento_(input.patientName, 120),
    normalizarTelefoneConhecimento_(input.phone),
    textoSeguroConhecimento_(input.context, 1600),
    textoSeguroConhecimento_(input.suggestion, 1200),
    textoSeguroConhecimento_(input.confidence, 40),
    textoSeguroConhecimento_(input.status || "Aberta", 60),
    textoSeguroConhecimento_(input.teamDecision, 600),
    textoSeguroConhecimento_(input.teamNote, 600),
    key,
    now,
  ]);
  return { ok: true, created: true, row: sheet.getLastRow() };
}

function registrarRespostaHumanaAprendizado_(input) {
  if (!input || input.humanLearningProtocol !== BOT_KNOWLEDGE_CONFIG.humanLearningProtocol) {
    return { ok: true, captured: false, correction: false, reason: "human_learning_protocol_unavailable" };
  }
  // The versioned field also fails closed if deployment rolls back after the
  // capability read: an older receiver requires `answer` and rejects this body.
  input = { ...input, answer: input.humanAnswer };
  const phone = normalizarTelefoneConhecimento_(input && input.phone);
  const answer = textoSeguroConhecimento_(input && input.answer, 2000);
  if (!phone || !answer) {
    return { ok: false, error: "invalid_human_learning_answer" };
  }

  const spreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const questionsSheet = obterPlanilhaDuvidasBot_(spreadsheet);
  if (eventoAprendizadoProcessado_(spreadsheet, input.eventId)) {
    return { ok: true, captured: false, duplicate: true, reason: "human_answer_already_processed" };
  }
  const pending = input.sourceQuestionId && input.questionRevision && input.conversationRevision
    ? obterDuvidaPendentePorTelefone_(questionsSheet, phone, spreadsheet, { ...input, forLearning: true }) : null;
  const now = dataConhecimentoValida_(input.at) || new Date();
  // A partial reply can leave another question pending. An explicit correction
  // must still suspend the rule already used before capturing that other answer.
  const explicitCorrection = respostaCorrigeConhecimento_(answer) &&
    registrarCorrecaoRecenteConhecimento_(spreadsheet, phone, answer, now);

  if (pending) {
    const eventId = String(pending.values[0] || "").trim();
    // Bind the proposal to the exact question read before inference. Another
    // patient turn may have arrived while the model was drafting it.
    const proposal = input.questionRevision === pending.questionRevision &&
      input.proposal && input.proposal.opportunityId === pending.opportunityId &&
      input.proposal.conversationRevision === pending.conversationRevision &&
      input.proposal.professional === pending.professional && !respostaPendenteConhecimento_(answer)
      ? validarPropostaConhecimento_(input.proposal, pending.values) : null;
    if (!proposal) return { ok: true, captured: false, correction: Boolean(explicitCorrection), reason: "proposal_missing_context_changed_or_unsafe" };
    const approvedSheet = obterPlanilhaRespostasAprovadas_(spreadsheet);
    const rows = approvedSheet.getLastRow() < 2 ? [] : approvedSheet.getRange(2, 1, approvedSheet.getLastRow() - 1, BOT_KNOWLEDGE_HEADERS.length).getValues();
    const duplicate = proposal ? rows.find(function (row) {
      return row[22] === pending.professional && ["revisar", "aprovada"].includes(normalizarTextoConhecimento_(row[1])) &&
        normalizarTextoConhecimento_(row[6]) === normalizarTextoConhecimento_(proposal.answer) &&
        normalizarTextoConhecimento_(row[7]) === normalizarTextoConhecimento_(proposal.boundaries) &&
        String(row[8] || "") === String(pending.values[14] || "");
    }) : null;
    const ruleId = proposal ? (duplicate ? String(duplicate[0]) : idRegraConhecimento_(eventId, now)) : "";
    const risk = String(pending.values[7] || "Médio").trim();
    if (proposal && !duplicate) approvedSheet.appendRow([
      ruleId,
      "Revisar",
      modoPadraoConhecimento_(risk),
      risk,
      proposal.subject,
      proposal.question,
      proposal.answer,
      proposal.boundaries,
      textoSeguroConhecimento_(pending.values[14], 120),
      "",
      "",
      "",
      0,
      "",
      0,
      "Proposta geral extraída de resposta humana; requer revisão de conteúdo e limites",
      "", "", "", "", "", "", pending.professional,
    ]);
    // This existing review key is also the durable receipt for the human event.
    // Write it before closing the question; a partial failure stays for review.
    registrarRevisaoBot_(spreadsheet, {
      type: "Regra de resposta",
      priority: risk === "Alto" ? "Alta" : "Normal",
      at: now,
      patientName: pending.values[2],
      phone: phone,
      context: pending.values[4],
      suggestion: proposal ? proposal.answer : "Resposta preservada na dúvida original. Sem regra geral segura; conferir manualmente.",
      confidence: proposal ? "Proposta geral — não aprovada" : "Resposta individual — não reutilizar",
      status: duplicate ? "Consolidada" : "Aguardando aprovação",
      teamDecision: "Pergunta: " + eventId + "; candidata: " + ruleId + "; sem aprovação automática",
      key: "knowledge-answer:" + input.eventId,
    });
    questionsSheet.getRange(pending.row, 10, 1, 4).setValues([[
      "Resposta capturada", answer, ruleId, now,
    ]]);
    return { ok: true, captured: true, ruleId: ruleId, consolidated: Boolean(duplicate), proposalCreated: Boolean(proposal && !duplicate) };
  }

  const correction = explicitCorrection || registrarCorrecaoRecenteConhecimento_(
    spreadsheet,
    phone,
    answer,
    now,
  );
  return { ok: true, captured: false, correction: correction };
}

function respostaPendenteConhecimento_(answer) {
  return /\b(?:vou|vamos|iremos|preciso|precisamos)\s+(?:verificar|conferir|confirmar|consultar|perguntar|checar)|\b(?:aguarde|ainda nao sei|nao sei informar)\b/.test(normalizarTextoConhecimento_(answer));
}

function validarPropostaConhecimento_(proposal, pending) {
  if (!proposal || proposal.version !== "learning-proposal-v2" || proposal.risk !== "Baixo" ||
      proposal.answersQuestion !== true || proposal.questionRevision !== revisaoDuvidaConhecimento_(pending) ||
      proposal.sourceQuestionId !== String(pending[0] || "") || normalizarTextoConhecimento_(pending[7]) !== "baixo") return null;
  const nameParts = normalizarTextoConhecimento_(pending[2]).split(" ").filter(function (part) { return part.length >= 3; });
  const output = {};
  const limits = { subject: 160, question: 500, answer: 1200, boundaries: 500 };
  for (const key of Object.keys(limits)) {
    const value = String(proposal[key] || "").trim();
    const normalized = normalizarTextoConhecimento_(value);
    if (!value || value.length > limits[key] || /@|https?:\/\/|\d{6,}/i.test(value) ||
        nameParts.some(function (part) { return (" " + normalized + " ").includes(" " + part + " "); })) return null;
    output[key] = value;
  }
  return output;
}

function respostaCorrigeConhecimento_(answer) {
  return /\b(?:corrigindo|retificando|informacao anterior (?:esta )?(?:incorreta|errada)|na verdade)\b/.test(normalizarTextoConhecimento_(answer));
}

function registrarCorrecaoRecenteConhecimento_(spreadsheet, phone, answer, now) {
  const usageSheet = obterPlanilhaUsoRespostas_(spreadsheet);
  if (usageSheet.getLastRow() < 2) return false;
  const values = usageSheet
    .getRange(2, 1, usageSheet.getLastRow() - 1, BOT_USAGE_HEADERS.length)
    .getValues();
  const maximumAge = 45 * 60 * 1000;

  for (let index = values.length - 1; index >= 0; index -= 1) {
    const usedAt = dataConhecimentoValida_(values[index][0]);
    if (!usedAt || now.getTime() - usedAt.getTime() > maximumAge) break;
    if (normalizarTelefoneConhecimento_(values[index][2]) !== phone) continue;
    const ruleId = String(values[index][3] || "").trim();
    if (!ruleId) return false;
    const approvedSheet = obterPlanilhaRespostasAprovadas_(spreadsheet);
    if (approvedSheet.getLastRow() >= 2) {
      const match = approvedSheet
        .getRange(2, 1, approvedSheet.getLastRow() - 1, 1)
        .createTextFinder(ruleId)
        .matchEntireCell(true)
        .findNext();
      if (match) {
        const corrections = Number(approvedSheet.getRange(match.getRow(), 15).getValue() || 0) + 1;
        approvedSheet.getRange(match.getRow(), 15).setValue(corrections);
        if (respostaCorrigeConhecimento_(answer)) {
          // An explicit correction suspends reuse until the team reviews the
          // source. The patient's individual reply never replaces that source.
          approvedSheet.getRange(match.getRow(), 2).setValue("Revisar");
          approvedSheet.getRange(match.getRow(), 18).setValue("review");
        }
      }
    }
    usageSheet.getRange(index + 2, 7).setValue("Resposta humana posterior — revisar");
    registrarRevisaoBot_(spreadsheet, {
      type: "Correção de resposta",
      priority: "Alta",
      at: now,
      phone: phone,
      context: "A equipe respondeu após o uso da regra " + ruleId + ".",
      suggestion: answer,
      confidence: "Possível correção",
      status: "Aberta",
      key: "correction:" + ruleId + ":" + now.getTime(),
    });
    return true;
  }
  return false;
}

function registrarUsoConhecimentoBot_(input) {
  const ruleId = textoSeguroConhecimento_(input && input.ruleId, 120);
  const eventId = textoSeguroConhecimento_(input && input.eventId, 200);
  if (!ruleId || !eventId) return { ok: false, error: "invalid_knowledge_usage" };

  const spreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const usageSheet = obterPlanilhaUsoRespostas_(spreadsheet);
  if (usageSheet.getLastRow() >= 2) {
    const duplicate = usageSheet
      .getRange(2, 2, usageSheet.getLastRow() - 1, 1)
      .createTextFinder(eventId)
      .matchEntireCell(true)
      .findNext();
    if (duplicate) return { ok: true, duplicate: true };
  }

  const now = dataConhecimentoValida_(input.at) || new Date();
  usageSheet.appendRow([
    now,
    eventId,
    normalizarTelefoneConhecimento_(input.phone),
    ruleId,
    textoSeguroConhecimento_(input.question, 1200),
    textoSeguroConhecimento_(input.answer, 1200),
    textoSeguroConhecimento_(input.result || "Enviada", 80),
  ]);

  const approvedSheet = obterPlanilhaRespostasAprovadas_(spreadsheet);
  if (approvedSheet.getLastRow() >= 2) {
    const match = approvedSheet
      .getRange(2, 1, approvedSheet.getLastRow() - 1, 1)
      .createTextFinder(ruleId)
      .matchEntireCell(true)
      .findNext();
    if (match) {
      const row = match.getRow();
      const uses = Number(approvedSheet.getRange(row, 13).getValue() || 0) + 1;
      approvedSheet.getRange(row, 13, 1, 2).setValues([[uses, now]]);
    }
  }
  return { ok: true, recorded: true };
}

function registrarRevisaoClassificacaoBot_(input) {
  const spreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  return registrarRevisaoBot_(spreadsheet, {
    type: "Classificação",
    priority: input && input.confidence === "low" ? "Alta" : "Normal",
    at: new Date(),
    phone: input && input.phone,
    context: input && input.context,
    suggestion: input && input.suggestion,
    confidence: input && input.confidence,
    status: "Aberta",
    key: "classification:" + String(input && input.key || ""),
  });
}

function carregarOrientacoesClassificacaoBot_(spreadsheet) {
  const sheet = spreadsheet.getSheetByName(BOT_KNOWLEDGE_CONFIG.reviewSheetName);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, BOT_REVIEW_HEADERS.length)
    .getDisplayValues();
  return values
    .filter(function (row) {
      return normalizarTextoConhecimento_(row[0]) === "classificacao" &&
        normalizarTextoConhecimento_(row[8]) === "concluida" &&
        String(row[9] || "").trim();
    })
    .slice(-8)
    .map(function (row) {
      return {
        context: textoSeguroConhecimento_(row[5], 600),
        teamDecision: textoSeguroConhecimento_(row[9], 300),
        note: textoSeguroConhecimento_(row[10], 300),
      };
    });
}

function carregarRascunhosRespostaAprendizado_(spreadsheet) {
  const sheet = spreadsheet.getSheetByName(
    BOT_KNOWLEDGE_CONFIG.reviewSheetName,
  );
  if (!sheet || sheet.getLastRow() < 2) return {};

  const values = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, BOT_REVIEW_HEADERS.length)
    .getValues();
  return values.reduce(function (drafts, row) {
    if (
      normalizarTextoConhecimento_(row[0]) !== "resposta" ||
      !["aberta", "aguardando aprovacao"].includes(
        normalizarTextoConhecimento_(row[8]),
      ) ||
      !String(row[6] || "").trim()
    ) {
      return drafts;
    }
    const phone = normalizarTelefoneConhecimento_(row[4]);
    if (!phone) return drafts;
    drafts[phone] = drafts[phone] || [];
    drafts[phone].push({
      at: dataConhecimentoValida_(row[2]) ||
        dataConhecimentoValida_(row[12]) || new Date(0),
      context: String(row[5] || ""),
      suggestion: String(row[6] || "").trim(),
    });
    return drafts;
  }, {});
}

function rascunhoRespostaParaDuvida_(drafts, phone, question) {
  const normalizedQuestion = normalizarTextoConhecimento_(question);
  const candidates = drafts[normalizarTelefoneConhecimento_(phone)] || [];
  const match = candidates
    .filter(function (candidate) {
      return normalizedQuestion &&
        normalizarTextoConhecimento_(candidate.context).includes(
          normalizedQuestion,
        );
    })
    .sort(function (left, right) {
      return right.at.getTime() - left.at.getTime();
    })[0];
  return match ? match.suggestion : "";
}

function carregarAgendaAprendizadoBot_(spreadsheet, now) {
  const items = [];
  const responseDrafts =
    carregarRascunhosRespostaAprendizado_(spreadsheet);
  const questionsSheet = spreadsheet.getSheetByName(
    BOT_KNOWLEDGE_CONFIG.questionsSheetName,
  );
  if (questionsSheet && questionsSheet.getLastRow() >= 2) {
    const questions = questionsSheet
      .getRange(2, 1, questionsSheet.getLastRow() - 1, BOT_UNKNOWN_HEADERS.length)
      .getValues();
    questions.forEach(function (row) {
      if (items.length >= BOT_KNOWLEDGE_CONFIG.maximumOpenQuestionsInDigest) return;
      if (normalizarTextoConhecimento_(row[9]) !== "aguardando resposta humana") return;
      const responseDraft = rascunhoRespostaParaDuvida_(
        responseDrafts,
        row[1],
        row[4],
      );
      items.push({
        categoria: "Dúvida aguardando resposta",
        telefone: normalizarTelefoneConhecimento_(row[1]),
        nome: String(row[2] || ""),
        horario: "",
        dataReferencia: Utilities.formatDate(
          dataConhecimentoValida_(row[3]) || now,
          BOT_KNOWLEDGE_CONFIG.timezone,
          "yyyy-MM-dd",
        ),
        contexto: String(row[5] || "Dúvida nova") + " — " + String(row[4] || ""),
        responsavel: "Amanda/equipe",
        automatico: false,
        futuro: false,
        prioridade: normalizarTextoConhecimento_(row[7]) === "alto" ? 0 : 2,
        sugestao: responseDraft ||
          "SEM SUGESTÃO PRONTA — leia o histórico completo antes de responder; a resposta humana poderá virar regra candidata depois de revisão.",
      });
    });
  }

  const approvedSheet = spreadsheet.getSheetByName(
    BOT_KNOWLEDGE_CONFIG.approvedSheetName,
  );
  if (approvedSheet && approvedSheet.getLastRow() >= 2) {
    const rules = approvedSheet
      .getRange(2, 1, approvedSheet.getLastRow() - 1, BOT_KNOWLEDGE_HEADERS.length)
      .getValues();
    let included = 0;
    rules.forEach(function (row) {
      if (included >= BOT_KNOWLEDGE_CONFIG.maximumRulesInDigest) return;
      if (normalizarTextoConhecimento_(row[1]) !== "revisar") return;
      included += 1;
      items.push({
        categoria: "Regra aguardando aprovação",
        telefone: "",
        nome: "",
        horario: "",
        dataReferencia: Utilities.formatDate(now, BOT_KNOWLEDGE_CONFIG.timezone, "yyyy-MM-dd"),
        contexto: String(row[4] || "Resposta nova") + " — " + String(row[5] || ""),
        responsavel: "Amanda/equipe",
        automatico: false,
        futuro: false,
        prioridade: 3,
        sugestao: "Proposta: " + String(row[6] || "") + "\nLimites: " + String(row[7] || "") + "\nRevisar na aba Respostas Aprovadas, marcar Aprovada e promover no snapshot; Descartada impede reutilização.",
      });
    });
  }
  return items;
}

function aprovarRespostaSelecionadaBruna() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  if (spreadsheet.getId() !== CONFIG.spreadsheetId) throw new Error("Abra a planilha LEADS canônica.");
  const sheet = spreadsheet.getActiveSheet();
  const rowNumber = sheet.getActiveRange().getRow();
  if (sheet.getName() !== BOT_KNOWLEDGE_CONFIG.approvedSheetName || rowNumber < 2) throw new Error("Selecione uma regra na aba Respostas Aprovadas.");
  const row = sheet.getRange(rowNumber, 1, 1, BOT_KNOWLEDGE_HEADERS.length).getValues()[0];
  const ui = SpreadsheetApp.getUi();
  const decision = ui.alert("Aprovar resposta da Bruna", "Assunto: " + row[4] + "\nResposta: " + row[6] +
    "\nEscopo profissional: " + (row[22] || "pendente") + "\nLimites: " + row[7] + "\nRisco: " + row[3] + "\nModo: " + row[2] + "\nVálida até: " + (row[11] || "sem prazo definido") +
    "\n\nConfirma que este conteúdo é geral, atual e não contém dados pessoais?", ui.ButtonSet.YES_NO);
  if (decision !== ui.Button.YES) return;
  // Promotion re-reads under the existing lock and checks the reviewed content.
  const result = promoverSnapshotConhecimentoBot("kb-" + new Date().getTime(), [String(row[0])], {
    id: String(row[0]), reviewed: JSON.stringify([...row.slice(0, 12), row[22]]), keepActive: true,
  });
  ui.alert("Resposta aprovada. Biblioteca atualizada: " + result.snapshotVersion);
}

function promoverSnapshotConhecimentoBot(snapshotVersion, ruleIds, approval) {
  const version = textoSeguroConhecimento_(snapshotVersion, 80);
  const selectedIds = new Set(
    (Array.isArray(ruleIds) ? ruleIds : [])
      .map(function normalizeId(value) {
        return String(value || "").trim();
      })
      .filter(Boolean),
  );
  if (!version || !selectedIds.size) {
    throw new Error("Informe a versão do snapshot e ao menos uma regra.");
  }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error("busy_retry");
  try {
    const spreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
    const sheet = obterPlanilhaRespostasAprovadas_(spreadsheet);
    if (sheet.getLastRow() < 2) throw new Error("Nenhuma regra disponível.");
    const rows = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, BOT_KNOWLEDGE_HEADERS.length)
      .getValues();
    const now = new Date();
    const props = PropertiesService.getScriptProperties();
    const recibos = props.getProperties();
    const snapshotAnterior = snapshotConhecimentoAtivo_();
    let reviewedRow = null;
    if (approval) {
      reviewedRow = rows.find(function (row) { return String(row[0]) === approval.id; });
      if (!reviewedRow || JSON.stringify([...reviewedRow.slice(0, 12), reviewedRow[22]]) !== approval.reviewed ||
          !["revisar", "aprovada"].includes(normalizarTextoConhecimento_(reviewedRow[1]))) throw new Error("A resposta mudou. Leia novamente antes de aprovar.");
      if (!["amanda", "daniel", "clinica"].includes(reviewedRow[22])) throw new Error("Classifique o escopo profissional antes de aprovar.");
      const validade = dataConhecimentoValida_(reviewedRow[11]);
      if (!validade || validade < now) throw new Error("Informe uma validade futura antes de aprovar.");
      if (approval.keepActive) rows.forEach(function (row) {
        if (regraConhecimentoAtiva_(row, now, snapshotAnterior) && correspondeAprovacaoConhecimento_(row, recibos)) selectedIds.add(String(row[0]));
      });
      reviewedRow[1] = "Aprovada";
    }
    // Validate the whole selection before any write: one invalid ID must not
    // retire the live library or partially promote unreviewed answers.
    if ([...selectedIds].some(function (id) {
      const matches = rows.filter(row => String(row[0] || "").trim() === id);
      const row = matches[0];
      return matches.length !== 1 || normalizarTextoConhecimento_(row[1]) !== "aprovada" ||
        !String(row[6] || "").trim() || !String(row[7] || "").trim() ||
        (row !== reviewedRow && !correspondeAprovacaoConhecimento_(row, recibos));
    })) throw new Error("Todas as regras selecionadas precisam existir, estar aprovadas e ter resposta e limites revisados.");
    if (reviewedRow) {
      reviewedRow[9] = Session.getActiveUser().getEmail() || "revisão humana";
      reviewedRow[10] = now;
      const rowNumber = rows.indexOf(reviewedRow) + 2;
      sheet.getRange(rowNumber, 2).setValue("Aprovada");
      sheet.getRange(rowNumber, 10, 1, 2).setValues([[reviewedRow[9], now]]);
    }
    let promoted = 0;
    rows.forEach(function promote(row, index) {
      const id = String(row[0] || "").trim();
      const approved = normalizarTextoConhecimento_(row[1]) === "aprovada";
      const selected = selectedIds.has(id);
      if (selected && !approved) {
        throw new Error("A regra " + id + " ainda não está aprovada.");
      }
      row[16] = row[16] || "1";
      row[17] = selected ? "active" : row[17] === "active" ? "retired" : row[17];
      if (selected) {
        row[18] = version;
        row[19] = Session.getActiveUser().getEmail() || "revisão humana";
        row[20] = now;
        promoted += 1;
      }
      sheet
        .getRange(index + 2, 17, 1, 5)
        .setValues([[row[16], row[17], row[18], row[19], row[20]]]);
    });
    if (promoted !== selectedIds.size) {
      throw new Error("Uma ou mais regras selecionadas não foram encontradas.");
    }
    SpreadsheetApp.flush();
    if (reviewedRow) props.setProperty(chaveAprovacaoConhecimento_(reviewedRow), assinaturaAprovacaoConhecimento_(reviewedRow));
    props.setProperty("BRUNA_KB_SNAPSHOT", version);
    return { ok: true, snapshotVersion: version, promoted };
  } finally {
    lock.releaseLock();
  }
}

function resumirDuvidasSemana_(duvidas, regras, inicio, fim, agora) {
  const grupos = new Map();
  const candidatas = new Map();
  const ids = new Set();
  const normalizar = normalizarTextoConhecimento_;
  const regrasPorId = new Map(regras.map((r, i) => [String(r[0]), { regra: r, linha: i + 2 }]));
  for (const d of duvidas) {
    const assunto = normalizar(d[5]);
    const procedimento = normalizar(d[14]);
    if (!d[0] || !assunto) continue;
    const chave = JSON.stringify([assunto, procedimento, String(d[15] || "")]);
    const status = normalizar(d[9]);
    if (status === "resposta capturada") {
      const candidata = regrasPorId.get(String(d[11]));
      if (!candidata || !escopoConhecimentoPermitido_(candidata.regra[22], d[15]) || normalizar(d[7]) !== "baixo") continue;
      const r = candidata.regra;
      const validade = dataConhecimentoValida_(r[11]);
      if (normalizar(r[1]) !== "revisar" || normalizar(r[3]) !== "baixo" ||
          !String(r[15]).startsWith("Proposta geral extraída") || normalizar(r[8]) !== procedimento ||
          !r[6] || !r[7] || (r[17] && normalizar(r[17]) !== "review") ||
          (r[11] && (!validade || validade < agora))) continue;
      if (!candidatas.has(chave)) candidatas.set(chave, new Set());
      candidatas.get(chave).add(candidata);
      continue;
    }
    const data = dataConhecimentoValida_(d[3]);
    if (!["aguardando resposta humana", "aguardando esclarecimento"].includes(status) ||
        !data || data < inicio || data >= fim || ids.has(String(d[0]))) continue;
    ids.add(String(d[0]));
    // Assuntos são texto livre. Ocultar rótulos com identificadores pessoais conhecidos.
    const rotulo = [d[5], d[14], ["amanda", "daniel"].includes(d[15]) ? d[15] : ""].filter(Boolean).join(" — ");
    const nome = normalizar(d[2]).split(" ").filter(p => p.length >= 3);
    const ocultar = /@|https?:|(?:\D*\d){6}/i.test(rotulo) ||
      nome.some(p => (" " + normalizar(rotulo) + " ").includes(" " + p + " "));
    const grupo = grupos.get(chave) || { assunto: rotulo, quantidade: 0, risco: 0, ocultar: false };
    grupo.ocultar = grupo.ocultar || ocultar;
    grupo.quantidade++;
    const risco = normalizar(d[7]);
    grupo.risco = Math.max(grupo.risco, risco === "baixo" ? 0 : risco === "medio" ? 1 : 2);
    grupos.set(chave, grupo);
  }
  return Array.from(grupos, ([chave, g]) => {
    const opcoes = candidatas.get(chave);
    const candidata = !g.ocultar && !g.risco && opcoes && opcoes.size === 1 ? Array.from(opcoes)[0] : null;
    return {
      assunto: g.ocultar ? "Assunto reservado à equipe" : g.assunto,
      quantidade: g.quantidade, risco: ["Baixo", "Médio", "Alto ou indefinido"][g.risco],
      rascunho: candidata ? String(candidata.regra[6]) : "",
      limites: candidata ? String(candidata.regra[7]) : "",
      linha: candidata ? candidata.linha : null,
    };
  }).sort((a, b) => b.quantidade - a.quantidade || a.assunto.localeCompare(b.assunto, "pt-BR")).slice(0, 10);
}

function mostrarDuvidasSemanaBruna() {
  const agora = new Date();
  const fuso = BOT_KNOWLEDGE_CONFIG.timezone;
  const hoje = Utilities.formatDate(agora, fuso, "yyyy-MM-dd");
  const fim = new Date(hoje + "T00:00:00-03:00");
  fim.setUTCDate(fim.getUTCDate() - (fim.getUTCDay() + 6) % 7);
  const inicio = new Date(fim.getTime() - 7 * 86400000);
  const planilha = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  function ler(nome, largura) {
    const aba = planilha.getSheetByName(nome);
    if (!aba) throw new Error("Aba ausente: " + nome);
    return aba.getLastRow() < 2 ? [] : aba.getRange(2, 1, aba.getLastRow() - 1, largura).getValues();
  }
  const duvidas = ler(BOT_KNOWLEDGE_CONFIG.questionsSheetName, BOT_UNKNOWN_HEADERS.length);
  const regras = ler(BOT_KNOWLEDGE_CONFIG.approvedSheetName, BOT_KNOWLEDGE_HEADERS.length);
  const resumo = resumirDuvidasSemana_(duvidas, regras, inicio, fim, agora);
  const data = d => Utilities.formatDate(d, fuso, "dd/MM/yyyy");
  const linhas = resumo.map(g => g.quantidade + " × " + g.assunto + " (risco " + g.risco + ")\n" +
    (g.linha ? "Rascunho: " + g.rascunho + "\nLimites: " + g.limites + "\nRevisar profissional e validade na linha " + g.linha + " de Respostas Aprovadas." :
    "Equipe: revisar e definir uma resposta."));
  const snapshot = snapshotConhecimentoAtivo_();
  const limite = agora.getTime() + 30 * 86400000;
  const prazos = [];
  regras.forEach((r, i) => {
    if (!snapshot || r[18] !== snapshot || r[17] !== "active" || normalizarTextoConhecimento_(r[1]) !== "aprovada") return;
    const validade = dataConhecimentoValida_(r[11]);
    if (!validade || validade.getTime() <= limite) prazos.push("Linha " + (i + 2) + " — " +
      (!validade ? "definir validade" : (validade < agora ? "vencida em " : "vence em ") + data(validade)));
  });
  if (!resumo.length) linhas.push("Nenhuma dúvida aberta no período.");
  linhas.push("Validades para revisar em Respostas Aprovadas\n" + (prazos.join("\n") || "Nenhuma nos próximos 30 dias."));
  SpreadsheetApp.getUi().alert("Dúvidas ainda abertas recebidas de " + data(inicio) + " a " + data(new Date(fim - 1)) +
    "\n\n" + (linhas.join("\n\n") || "Nenhuma dúvida aberta no período."));
}
