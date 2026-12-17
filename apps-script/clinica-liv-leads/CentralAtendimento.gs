const CENTRAL_ATENDIMENTO_CONFIG = Object.freeze({
  spreadsheetId:
    "1rZJbqYcNp8FOmQNfzVed7UQOMoRo-Q818RHRyekMuMU",
  sheetName: "Central de Atendimento",
  consultationsSheetName: "Consultas",
  messagesSheetName: "_WHATSAPP_MENSAGENS",
  leadsSheetName: "Google Ads - Conversões",
  commitmentsSheetName: "_WHATSAPP_COMPROMISSOS",
  followUpsSheetName: "_WHATSAPP_RETOMADAS",
  reviewSheetName: "Revisões do Bot",
  triggerFunction: "atualizarCentralAtendimento",
  timezone: "America/Sao_Paulo",
  activeConversationDays: 14,
  pendingResponseHours: 36,
  completedVisibilityHours: 24,
  whatsappWindowMinutes: 1430,
  maximumRows: 300,
  followUpColumns: 17,
  layoutVersion: "central-liv-v5",
});

const CENTRAL_ATENDIMENTO_HEADERS = Object.freeze([
  "Fila",
  "Prioridade",
  "Agir até",
  "Paciente",
  "Abrir WhatsApp",
  "Próxima ação",
  "Mensagem final",
  "Programar para",
  "Aprovar com a Bruna",
  "Cancelar retomada",
  "Elegibilidade da Bruna",
  "Resposta sugerida",
  "Contexto",
  "Responsável",
  "Status operacional",
  "Adiar até",
  "Observação da equipe",
  "Última interação",
  "Relacionamento",
  "Origem",
  "Modo",
  "Última ação da equipe",
  "Atualizado em",
  "Fonte",
  "Chave operacional",
  "Telefone",
]);

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Central LIV")
    .addItem("Orçamentos da Amanda e valores para a Bruna", "abrirOrcamentosLiv")
    .addItem(
      "Atualizar Central de Atendimento",
      "atualizarCentralAtendimento",
    )
    .addItem("Revisar filas e mensagens da Amanda", "abrirFilasAmandaCentral")
    .addItem("Conferir resposta da Amanda na linha selecionada", "revisarRespostaAmandaCentral")
    .addItem("Conferir agenda da Amanda", "revisarAgendaAmandaCentral")
    .addItem(
      "Diagnosticar Central",
      "diagnosticarCentralAtendimento",
    )
    .addItem(
      "Diagnosticar retomadas automáticas",
      "mostrarDiagnosticoRetomadasAutomaticas",
    )
    .addItem(
      "Desativar retomadas automáticas (emergência)",
      "desativarRetomadasAutomaticasPorModeloPelaCentral",
    )
    .addItem(
      "Como usar a Central",
      "comoUsarCentralAtendimento",
    )
    .addSeparator()
    .addItem("Atualizar qualidade da última semana fechada", "atualizarQualidadeSemanalBruna")
    .addItem("Consultar dúvidas abertas da última semana", "mostrarDuvidasSemanaBruna")
    .addItem("Aprovar resposta selecionada da Bruna", "aprovarRespostaSelecionadaBruna")
    .addItem(
      "Processar decisões marcadas",
      "processarDecisoesMarcadasCentral",
    )
    .addToUi();
}

function comoUsarCentralAtendimento() {
  SpreadsheetApp.getUi().alert(
    "Como usar a Central",
    [
      "1. Comece pelas linhas críticas ou de alta prioridade e abra a conversa pelo link do WhatsApp.",
      "2. Agir até é o limite para a equipe revisar ou resolver a linha. Essa coluna não programa mensagem.",
      "3. Se a paciente disse que vai pensar, conversar ou retornar, mantenha como Aguardando paciente. Adiar até apenas faz a linha voltar para revisão humana depois; também não envia mensagem.",
      "4. Quando a função estiver explicitamente ativada, somente a primeira retomada de um interesse genérico e inequívoco em procedimento conhecido poderá ser programada automaticamente, a partir de 24 horas, por modelo aprovado. Conversas anteriores à ativação nunca entram retroativamente.",
      "5. Preço, agenda, contexto clínico, nova mensagem, intervenção humana, opt-out ou qualquer ambiguidade continuam exigindo ação humana.",
      "6. Para transformar outro Aguardando paciente em retomada com a Bruna, escolha Programar retomada com a Bruna em Status operacional, escreva Mensagem final e preencha Programar para.",
      "7. Confira a elegibilidade e marque Aprovar com a Bruna. A Central sugere automaticamente a próxima faixa de maior resposta em Programar para; você pode ajustar o horário antes de usar Central LIV > Processar decisões marcadas.",
      "8. Para impedir somente uma retomada já registrada, marque Cancelar retomada. A próxima atualização automática processará a decisão; para aplicar na hora, use Central LIV > Processar decisões marcadas.",
      "9. A Bruna revalida conversa, procedimento, tempo, opt-out, takeover humano e segurança antes de qualquer envio. Use Central LIV > Diagnosticar retomadas automáticas para conferir as travas sem alterar a fila.",
      "10. Se houver qualquer erro, use Central LIV > Desativar retomadas automáticas (emergência). A contenção preserva a fila, o histórico e as retomadas humanas.",
      "11. Depois do envio ou cancelamento, a Central se reorganiza automaticamente. Essas linhas descem para Concluído recentemente ou Cancelado recentemente e saem da visualização após 24 horas.",
    ].join("\n\n"),
    SpreadsheetApp.getUi().ButtonSet.OK,
  );
}

function prepararCentralAtendimento() {
  const spreadsheet = SpreadsheetApp.openById(
    CENTRAL_ATENDIMENTO_CONFIG.spreadsheetId,
  );
  obterOuCriarPlanilhaCentral_(spreadsheet);

  return atualizarCentralAtendimentoInterno_(
    spreadsheet,
    new Date(),
  );
}

function ativarCentralAtendimento() {
  removerGatilhosCentralAtendimento_(
    CENTRAL_ATENDIMENTO_CONFIG.triggerFunction,
  );

  ScriptApp.newTrigger(
    CENTRAL_ATENDIMENTO_CONFIG.triggerFunction,
  )
    .timeBased()
    .everyMinutes(15)
    .create();

  const result = prepararCentralAtendimento();
  return {
    ...result,
    active: true,
    triggerInstalled: existeGatilhoCentralAtendimento_(
      CENTRAL_ATENDIMENTO_CONFIG.triggerFunction,
    ),
  };
}

function desativarCentralAtendimento() {
  removerGatilhosCentralAtendimento_(
    CENTRAL_ATENDIMENTO_CONFIG.triggerFunction,
  );
  return { ok: true, active: false };
}

function atualizarCentralAtendimento() {
  const spreadsheet = SpreadsheetApp.openById(
    CENTRAL_ATENDIMENTO_CONFIG.spreadsheetId,
  );
  return atualizarCentralAtendimentoInterno_(
    spreadsheet,
    new Date(),
  );
}

function diagnosticarCentralAtendimento() {
  const spreadsheet = SpreadsheetApp.openById(
    CENTRAL_ATENDIMENTO_CONFIG.spreadsheetId,
  );
  const result = atualizarCentralAtendimentoInterno_(
    spreadsheet,
    new Date(),
  );
  console.log(JSON.stringify(result));
  return result;
}

function atualizarCentralAtendimentoInterno_(
  spreadsheet,
  now,
) {
  const scheduleMaintenance =
    typeof expirarHorariosPassadosInterno_ === "function"
      ? expirarHorariosPassadosInterno_(spreadsheet, now, {
          apply: true,
        })
      : null;
  const sheet = obterOuCriarPlanilhaCentral_(spreadsheet);
  const automaticCancellations =
    processarCancelamentosPendentesNaAtualizacaoCentral_(
      spreadsheet,
      sheet,
      now,
    );
  const controls = carregarControlesCentral_(sheet);
  const consultationSheet = spreadsheet.getSheetByName(
    CENTRAL_ATENDIMENTO_CONFIG.consultationsSheetName,
  );
  const messagesSheet = spreadsheet.getSheetByName(
    CENTRAL_ATENDIMENTO_CONFIG.messagesSheetName,
  );
  const leadsSheet = spreadsheet.getSheetByName(
    CENTRAL_ATENDIMENTO_CONFIG.leadsSheetName,
  );
  const profiles = consultationSheet
    ? carregarPerfisConsultasCentral_(consultationSheet, now)
    : {};
  const humanTakeovers =
    carregarAtendimentosHumanosCentral_(spreadsheet);
  const reviewSuggestions =
    carregarSugestoesRevisaoCentral_(spreadsheet);
  const conversations =
    messagesSheet &&
    typeof carregarConversasRetomadas_ === "function"
      ? carregarConversasRetomadas_(messagesSheet, { includeAuthorship: true })
      : {};
  const leads =
    leadsSheet &&
    typeof carregarLeadsRetomadas_ === "function"
      ? carregarLeadsRetomadas_(leadsSheet)
      : {};
  const externalProfessionalPhones =
    identificarTelefonesProfissionaisExternosCentral_(conversations);
  Object.keys(externalProfessionalPhones).forEach(function (phone) {
    delete conversations[phone];
    delete leads[phone];
    delete profiles[phone];
  });
  const itemsByPatient = {};

  carregarCompromissosCentral_(
    spreadsheet,
    now,
    profiles,
    conversations,
  ).forEach(function (item) {
    adicionarItemCentral_(itemsByPatient, item);
  });

  carregarRespostasPendentesCentral_(
    conversations,
    leads,
    profiles,
    humanTakeovers,
    now,
    reviewSuggestions,
  ).forEach(function (item) {
    adicionarItemCentral_(itemsByPatient, item);
  });

  carregarCuidadosCentral_(
    consultationSheet,
    profiles,
    now,
  ).forEach(function (item) {
    adicionarItemCentral_(itemsByPatient, item);
  });

  carregarRetomadasCentral_(
    spreadsheet,
    conversations,
    leads,
    profiles,
    now,
  ).forEach(function (item) {
    adicionarItemCentral_(itemsByPatient, item);
  });

  carregarConsultasAgendadasCentral_(
    profiles,
    now,
  ).forEach(function (item) {
    adicionarItemCentral_(itemsByPatient, item);
  });

  carregarAguardandoPacienteCentral_(
    conversations,
    leads,
    profiles,
    humanTakeovers,
    now,
  ).forEach(function (item) {
    adicionarItemCentral_(itemsByPatient, item);
  });

  const decisions = carregarDecisoesCanonicasCentral_(spreadsheet, conversations, now);
  const canonicalProjection = projetarDecisoesCanonicasCentral_(
    itemsByPatient, decisions,
    conversations, leads, profiles, now,
  );
  // Optional read-only enrichment. Never make Central availability depend on Drive.
  canonicalProjection.receipts = "disabled";
  try {
    if (PropertiesService.getScriptProperties().getProperty("CENTRAL_RECIBOS_AMANDA") === "true" &&
        spreadsheet.getId() === CENTRAL_ATENDIMENTO_CONFIG.spreadsheetId) {
      canonicalProjection.receipts = conciliarFilaAmanda_(itemsByPatient, decisions, conversations, now, lerRecibosCentralAmanda_);
    }
  } catch (_) { canonicalProjection.receipts = "unavailable"; }
  const items = Object.keys(itemsByPatient)
    .map(function (key) {
      return aplicarControleCentral_(
        itemsByPatient[key],
        controls,
        now,
      );
    })
    .filter(Boolean)
    .sort(compararItensCentral_);

  escreverCentralAtendimento_(sheet, items, now);

  const sla = typeof atualizarResumoSlaOperacionalInterno_ === "function"
    ? atualizarResumoSlaOperacionalInterno_(spreadsheet, {
        periodDays: 7,
        now,
      })
    : null;

  const counts = items.reduce(function (result, item) {
    result[item.queue] = (result[item.queue] || 0) + 1;
    return result;
  }, {});

  return {
    ok: true,
    updatedAt: formatarDataCentral_(now, "yyyy-MM-dd'T'HH:mm:ssXXX"),
    total: items.length,
    queues: counts,
    sheetName: CENTRAL_ATENDIMENTO_CONFIG.sheetName,
    sla,
    scheduleMaintenance,
    automaticCancellations,
    canonicalProjection,
  };
}

// Read the canonical opportunity; never create sheets, reclassify or send here.
function carregarDecisoesCanonicasCentral_(spreadsheet, conversations, now) {
  function unavailable() {
    const result = {};
    Object.keys(conversations || {}).forEach(function (phone) {
      result[phone] = { phone, opportunityId: "unavailable", professional: "", relationship: "unknown",
        expectedParty: "", updatedAt: null, ambiguous: true, version: 0 };
    });
    return result;
  }
  const sheet = spreadsheet.getSheetByName("_CRM_OPORTUNIDADES");
  if (!sheet || sheet.getLastRow() < 2) return unavailable();
  const rows = sheet.getRange(1, 1, sheet.getLastRow(), 26).getValues();
  const headers = rows.shift().map(String);
  const index = {};
  headers.forEach(function (header, i) { index[header] = i; });
  const required = ["Opportunity ID", "Telefone (E.164)", "Profissional", "Estado", "Fase",
    "Relacionamento", "Responsável atual", "Aguardando ação de", "Próxima ação automática", "Atualizado em"];
  if (required.some(function (header) { return index[header] === undefined; })) return unavailable();
  const grouped = {}, idCounts = new Map(), phoneCounts = new Map();
  rows.forEach(function (row) {
    const get = function (header) { return row[index[header]]; };
    const phone = normalizarTelefoneCentral_(get("Telefone (E.164)"));
    const opportunityId = textoCentral_(get("Opportunity ID"), 120);
    const professional = String(get("Profissional") || "");
    idCounts.set(opportunityId,(idCounts.get(opportunityId)||0)+1);
    phoneCounts.set(phone,(phoneCounts.get(phone)||0)+1);
    if (!phone || !opportunityId || !["amanda", "daniel", "nonpatient"].includes(professional)) return;
    (grouped[phone] || (grouped[phone] = [])).push({ phone, opportunityId, professional,
      state: String(get("Estado") || ""), stage: String(get("Fase") || ""),
      relationship: String(get("Relacionamento") || "unknown"), owner: String(get("Responsável atual") || ""),
      expectedParty: String(get("Aguardando ação de") || ""), summary: textoCentral_(get("Resumo automático"), 600),
      nextAction: textoCentral_(get("Próxima ação automática"), 300),
      version: Number(get("Versão") || 0), updatedAt: dataCentralValida_(get("Atualizado em")) });
  });
  const result = {};
  const blocks = bloqueiosDeRespostaCentral_(spreadsheet);
  Object.keys(grouped).forEach(function (phone) {
    const candidates = grouped[phone].sort(function (a, b) {
      return (b.updatedAt ? b.updatedAt.getTime() : 0) - (a.updatedAt ? a.updatedAt.getTime() : 0);
    });
    const messages = conversations[phone] || [];
    const last = messages[messages.length - 1] || {};
    const exact = last.opportunityId && candidates.filter(function (item) {
      return item.opportunityId === last.opportunityId && (!last.professional || item.professional === last.professional);
    });
    const open = candidates.filter(function (item) { return item.state === "open"; });
    const selected = exact && exact.length === 1 ? exact[0] : open.length === 1 ? open[0] : candidates[0];
    result[phone] = Object.assign({}, selected, {
      uniqueContact: phoneCounts.get(phone) === 1 && idCounts.get(selected.opportunityId) === 1,
      ambiguous: Boolean(last.opportunityId && (!exact || exact.length !== 1)) ||
        !(exact && exact.length === 1) && open.length > 1,
    });
    const decision = result[phone];
    if (decision.ambiguous || idCounts.get(selected.opportunityId) !== 1 || !last.opportunityId) return;
    // Never recreate an old task from a historical attachment or conversation.
    // Recorded obligations remain independent of this recent-turn check.
    const lastAt = dataCentralValida_(last.dataHora);
    const asOf = now || new Date();
    if (!lastAt || (asOf && asOf - lastAt > CENTRAL_ATENDIMENTO_CONFIG.activeConversationDays*86400000)) return;
    const pending = pendenciaInternaCentral_(messages, decision, blocks.get(selected.opportunityId));
    if (pending) Object.assign(decision, {owner:"human_team", expectedParty:"clinic",
      nextAction:pending.action, updatedAt:new Date(Math.max(+decision.updatedAt || 0, pending.at))});
  });
  return result;
}

function projetarDecisoesCanonicasCentral_(items, decisions, conversations, leads, profiles, now) {
  const counts = { projected: 0, disagreements: 0, stale: 0, ambiguous: 0 };
  Object.keys(decisions || {}).forEach(function (phone) {
    const decision = decisions[phone];
    const messages = conversations[phone] || [];
    const last = messages[messages.length - 1];
    const lastAt = last && dataCentralValida_(last.dataHora);
    const stale = !decision.updatedAt || Boolean(lastAt && lastAt.getTime() > decision.updatedAt.getTime());
    const confirmedNonpatient = decision.professional === "nonpatient" && !stale && !decision.ambiguous;
    const uncertain = stale || decision.ambiguous || (!confirmedNonpatient && !["clinic", "patient"].includes(decision.expectedParty));
    if (stale) counts.stale += 1;
    if (decision.ambiguous) counts.ambiguous += 1;
    const profile = profiles[phone] || {};
    const lead = leads[phone] || {};
    const current = items[phone];
    if (!current && !messages.length && decision.expectedParty !== "clinic") return;
    const care = ["active_postop", "surgical_planning", "appointment_scheduled", "consultation_completed", "known_patient", "former_patient"].includes(decision.relationship);
    const closed = !care && (confirmedNonpatient || decision.stage === "Não qualificado" || ["closed", "archived"].includes(decision.state));
    const pause = /(?:iniciativa (?:da|d[eo])|sem nova a[cç][aã]o comercial|aguardar retorno informado|aguardar.*fim do m[eê]s)/i.test(decision.nextAction);
    const clinic = !confirmedNonpatient && (uncertain || decision.expectedParty === "clinic");
    const protectedItem = current && (/^(?:care:|appointment:|consultation:|commitment:)/.test(current.sourceKey) ||
      current.source === "Jornada de cuidado");
    if (protectedItem && !clinic) return;
    if (current && /^commitment:/.test(current.sourceKey) && !uncertain && !closed &&
        (!current.dueAt || current.dueAt <= now) && current.opportunityId && current.opportunityId === decision.opportunityId &&
        (!current.professional || current.professional === decision.professional) &&
        current.queue !== "Revisar exclusão comercial" && clinic) {
      // Keep the commitment's identity, controls and original deadline.
      const details = [current.context, decision.nextAction].filter(Boolean);
      current.context = textoCentral_(Array.from(new Set(details)).join(" "), 900);
      current.canonicalExpectedParty = "clinic";
      return;
    }
    if (current && /^commitment:/.test(current.sourceKey) && !uncertain && !current.opportunityId &&
      /(?:retorn|retomar|contato combinado)/i.test(decision.nextAction)) return;
    // Preserve legitimately approved follow-ups and care. A canonical pending
    // response gets its own item when a care item is already on this phone.
    if (!uncertain && !clinic && !closed && !pause && current &&
      normalizarTextoCentral_(current.source) === "retomada de marketing" &&
      current.approvedFollowup && current.cancelFollowUpEligible) return;
    if (!current && !clinic) return;
    const waiting = !uncertain && (closed || !clinic);
    const nextAction = uncertain
      ? decision.ambiguous
        ? "Revisar quem será atendido e a oportunidade correta antes de orientar a próxima ação."
        : "Revisar as mensagens mais recentes e atualizar a classificação antes de confirmar a próxima ação."
      : confirmedNonpatient ? "Contato não paciente; sem abordagem clínica ou retomada comercial automática."
      : decision.nextAction || (waiting ? "Aguardar manifestação da pessoa" : "Conferir a solicitação pendente e responder");
    const technical = stale && !decision.ambiguous && !care && !protectedItem;
    const safeBruna = !uncertain && !care && !protectedItem && decision.owner === "bruna" &&
      /^Bruna: esclarecer /.test(nextAction) && last && last.direcao === "IN";
    const owner = safeBruna ? "Bruna/bot" : clinic || care || decision.owner === "human_team" ? "Equipe" : "Bruna/bot";
    const queue = technical ? "Revisão técnica" : waiting ? "Aguardando paciente" : "Resposta agora";
    if (current && (current.queue !== queue || current.owner !== owner || current.nextAction !== nextAction)) counts.disagreements += 1;
    const item = criarItemCentral_({ phone, queue, name: profile.name || lead.nome,
      relationship: decision.relationship, owner, mode: safeBruna ? "Elegível para Bruna" : waiting ? "Silêncio" : "Manual",
      dueAt: waiting ? null : prazoRespostaCentral_(lastAt || decision.updatedAt || now),
      nextAction, suggestion: "", context: uncertain
        ? "A decisão anterior não comprova o estado atual. Conferir a conversa e o vínculo antes de agir."
        : decision.summary,
      lastInteractionAt: lastAt || decision.updatedAt,
      origin: profile.origin || lead.plataforma || lead.origemEvento || "",
      status: closed || pause ? "Suspenso" : waiting ? "Aguardando paciente" : "Aberto",
      source: "CRM — oportunidade",
      sourceKey: "crm:" + decision.opportunityId + ":" + decision.version + ":" +
        (decision.updatedAt ? decision.updatedAt.getTime() : "unknown") + ":" + (lastAt ? lastAt.getTime() : "none"),
    });
    item.canonicalExpectedParty = waiting ? "patient" : "clinic";
    items[protectedItem || technical && current && current.queue === "Resposta agora"
      ? phone + ":crm:" + decision.opportunityId : phone] = item;
    counts.projected += 1;
  });
  return counts;
}

function identificarTelefonesProfissionaisExternosCentral_(conversations) {
  const result = {};

  Object.keys(conversations || {}).forEach(function (phone) {
    const text = (conversations[phone] || [])
      .map(function (message) {
        return String(message && message.texto || "");
      })
      .join(" ");
    const normalized = normalizarTextoCentral_(text);
    const namesDoctor = /\bdr\.? henrique(?: lane)? staniak\b/.test(
      normalized,
    );
    const structuredAppointment =
      /\b(?:agendamento confirmado|medico:)\b/.test(normalized) &&
      /\bdata:/.test(normalized) &&
      /\bhorario:/.test(normalized);

    if (namesDoctor && structuredAppointment) {
      result[phone] = true;
    }
  });

  return result;
}

function carregarCompromissosCentral_(
  spreadsheet,
  now,
  profiles,
  conversations,
) {
  const sheet = spreadsheet.getSheetByName(
    CENTRAL_ATENDIMENTO_CONFIG.commitmentsSheetName,
  );

  if (!sheet || sheet.getLastRow() < 2) return [];

  return sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 13)
    .getValues()
    .reduce(function (items, row) {
      if (normalizarTextoCentral_(row[7]) !== "pendente") {
        return items;
      }

      const phone = normalizarTelefoneCentral_(row[1]);
      const dueAt = dataCentralValida_(row[6]);
      const profile = profiles[phone] || {};
      const overdue = dueAt && dueAt.getTime() < now.getTime();
      const eventId = textoCentral_(row[0], 180);
      const sourceMessage = mensagemOrigemCompromissoCentral_(
        conversations && conversations[phone],
        eventId,
        row[5],
      );
      const commercialContact = mensagemComercialNaoPacienteCentral_(
        sourceMessage,
      );
      const summary =
        textoCentral_(row[3], 300) ||
        "Solicitação aguardando retorno da equipe.";

      if (!phone) return items;

      items.push(criarItemCentral_({
        queue: commercialContact
          ? "Revisar exclusão comercial"
          : dueAt && formatarDataCentral_(dueAt, "yyyy-MM-dd") > formatarDataCentral_(now, "yyyy-MM-dd")
            ? "Consultas e cuidados"
          : overdue
            ? "Pendência vencida"
            : "Ação manual hoje",
        dueAt: dueAt || now,
        name: profile.name,
        phone: phone,
        relationship: commercialContact
          ? "Não paciente"
          : profile.relationship,
        origin: commercialContact
          ? "WhatsApp — oferta comercial"
          : profile.origin || textoCentral_(row[9], 80),
        lastInteractionAt: profile.lastHumanAt,
        nextAction: commercialContact
          ? "Selecionar “Encerrar — comercial/não paciente”"
          : textoCentral_(row[2], 100) ||
            "Resolver pendência prometida à paciente",
        owner:
          textoCentral_(row[4], 80) || "Amanda/equipe",
        mode: commercialContact ? "Silêncio" : "Manual",
        suggestion: commercialContact
          ? ""
          : "",
        context: commercialContact
          ? "Oferta comercial detectada. Não responder. Confirme o encerramento para arquivar o contato e cancelar qualquer retomada pendente."
          : summary,
        status: "Aberto",
        opportunityId: row[11], professional: row[12],
        source: "Compromisso humano",
        sourceKey: "commitment:" + eventId,
      }));

      return items;
    }, []);
}

function mensagemOrigemCompromissoCentral_(
  conversation,
  eventId,
  createdAtValue,
) {
  const messages = Array.isArray(conversation) ? conversation : [];
  const exact = messages.find(function (message) {
    return String(message && message.messageId || "").trim() === eventId;
  });
  if (exact) return String(exact.texto || "");

  const createdAt = dataCentralValida_(createdAtValue);
  if (!createdAt) return "";
  const minimum = createdAt.getTime() - 20 * 60 * 1000;
  const maximum = createdAt.getTime() + 2 * 60 * 1000;
  const closest = messages.reduce(function (best, message) {
    const messageAt = dataCentralValida_(message && message.dataHora);
    if (
      !messageAt ||
      (message && message.direcao === "OUT") ||
      messageAt.getTime() < minimum ||
      messageAt.getTime() > maximum
    ) {
      return best;
    }
    if (!best || messageAt.getTime() > best.dataHora.getTime()) {
      return {
        dataHora: messageAt,
        texto: String(message && message.texto || ""),
      };
    }
    return best;
  }, null);
  return closest ? closest.texto : "";
}

function carregarRespostasPendentesCentral_(
  conversations,
  leads,
  profiles,
  humanTakeovers,
  now,
  reviewSuggestions,
) {
  reviewSuggestions = reviewSuggestions || {};
  const minimumDate = new Date(
    now.getTime() -
      CENTRAL_ATENDIMENTO_CONFIG.activeConversationDays *
        24 *
        60 *
        60 *
        1000,
  );
  const pendingResponseDate = new Date(
    now.getTime() -
      CENTRAL_ATENDIMENTO_CONFIG.pendingResponseHours *
        60 *
        60 *
        1000,
  );

  return Object.keys(conversations).reduce(function (
    items,
    phone,
  ) {
    const conversation = conversations[phone] || [];
    const last = conversation[conversation.length - 1];
    const lastHuman = humanTakeovers[phone];

    if (
      !last ||
      last.direcao !== "IN" ||
      last.dataHora.getTime() < minimumDate.getTime() ||
      last.dataHora.getTime() < pendingResponseDate.getTime() ||
      !mensagemExigeRespostaCentral_(last.texto) ||
      (
        lastHuman &&
        lastHuman.dataHora.getTime() >=
          last.dataHora.getTime()
      )
    ) {
      return items;
    }

    const profile = profiles[phone] || {};
    const lead = leads[phone] || {};
    const relationship =
      profile.relationship ||
      relacionamentoLeadCentral_(lead.status);

    items.push(criarItemCentral_({
      queue: "Resposta agora",
      dueAt: prazoRespostaCentral_(last.dataHora),
      name: profile.name || lead.nome,
      phone: phone,
      relationship: relationship,
      origin:
        profile.origin ||
        lead.plataforma ||
        lead.origemEvento ||
        "",
      lastInteractionAt: last.dataHora,
      nextAction: proximaAcaoRespostaCentral_(last.texto),
      owner: relacionamentoExigeHumanoCentral_(relationship)
        ? "Amanda/equipe"
        : "Equipe",
      mode: "Manual",
      suggestion:
        selecionarSugestaoRevisaoCentral_(
          reviewSuggestions,
          phone,
          last.texto,
          last.dataHora,
        ) ||
        sugerirRespostaCentral_(
          last.texto,
          profile.name,
          relationship,
        ),
      context: textoCentral_(last.texto, 420),
      status: "Aberto",
      source: "WhatsApp — mensagem recebida",
      sourceKey:
        "conversation:" +
        textoCentral_(last.messageId, 220),
    }));

    return items;
  }, []);
}

function carregarSugestoesRevisaoCentral_(spreadsheet) {
  const sheet = spreadsheet.getSheetByName(
    CENTRAL_ATENDIMENTO_CONFIG.reviewSheetName,
  );
  if (!sheet || sheet.getLastRow() < 2) return {};

  const rows = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 13)
    .getValues();
  const suggestions = {};

  rows.forEach(function (row) {
    const type = normalizarTextoCentral_(row[0]);
    const status = normalizarTextoCentral_(row[8]);
    const phone = normalizarTelefoneCentral_(row[4]);
    const suggestion = textoCentral_(row[6], 1200);
    const at = dataCentralValida_(row[2]) ||
      dataCentralValida_(row[12]);
    if (
      type !== "resposta" ||
      !["aberta", "aguardando aprovacao"].includes(status) ||
      !phone ||
      !suggestion ||
      !at
    ) {
      return;
    }

    if (!suggestions[phone]) suggestions[phone] = [];
    suggestions[phone].push({
      at: at,
      context: textoCentral_(row[5], 1600),
      suggestion: suggestion,
    });
  });

  Object.keys(suggestions).forEach(function (phone) {
    suggestions[phone].sort(function (left, right) {
      return right.at.getTime() - left.at.getTime();
    });
  });
  return suggestions;
}

function selecionarSugestaoRevisaoCentral_(
  reviewSuggestions,
  phone,
  message,
  messageAt,
) {
  const candidates = reviewSuggestions[
    normalizarTelefoneCentral_(phone)
  ] || [];
  const normalizedMessage = normalizarTextoCentral_(message);
  const receivedAt = dataCentralValida_(messageAt);
  if (!normalizedMessage || !receivedAt) return "";

  const minimumDraftAt = receivedAt.getTime() - 5 * 60 * 1000;
  const match = candidates.find(function (candidate) {
    return candidate.at.getTime() >= minimumDraftAt &&
      normalizarTextoCentral_(candidate.context).includes(
        normalizedMessage,
      );
  });
  return match ? match.suggestion : "";
}

function carregarCuidadosCentral_(
  consultationSheet,
  profiles,
  now,
) {
  if (
    !consultationSheet ||
    typeof criarAgendaCuidadosConsultas_ !== "function"
  ) {
    return [];
  }

  const careConversations = typeof contextoOperacionalCuidados_ === "function" && typeof consultationSheet.getParent === "function" ? contextoOperacionalCuidados_(consultationSheet.getParent()).conversations : {};
  return criarAgendaCuidadosConsultas_(
    consultationSheet,
    now,
  ).map(function (care) {
    const phone = normalizarTelefoneCentral_(care.telefone);
    const profile = profiles[phone] || {};
    const dueAt = combinarDataHorarioCentral_(
      care.dataReferencia,
      care.horario,
    );
    const queue = care.futuro
      ? "Consultas e cuidados"
      : care.automatico
        ? "Automático hoje"
        : "Ação manual hoje";

    return criarItemCentral_({
      queue: queue,
      dueAt: dueAt,
      name: care.nome || profile.name,
      phone: phone,
      relationship: profile.relationship,
      origin: profile.origin,
      lastInteractionAt: profile.lastHumanAt,
      nextAction: care.categoria,
      owner: care.responsavel || (
        care.automatico ? "Bruna/bot" : "Equipe"
      ),
      mode: care.automatico ? "Automático" : "Manual",
      suggestion: care.sugestao,
      context: care.contexto,
      status: care.futuro ? "Programado" : "Aberto",
      source: "Jornada de cuidado",
      approvalBrunaEligible: Boolean(care.care && care.care.purpose && typeof entregaCuidadoAtiva_ === "function" && entregaCuidadoAtiva_(care.care.purpose) && care.care.consultationId && care.care.opportunityId && !care.approvalBlocked && !care.automatico && care.care.consent && ["amanda", "daniel"].includes(care.care.professional)),
      programFor: typeof janelaRespostaCuidado_ === "function" ? janelaRespostaCuidado_(now, careConversations[phone] || [], care.care && care.care.purpose, care.futuro ? dueAt : null) : null,
      sourceKey: care.sourceKey || [
        "care",
        care.categoria,
        phone || care.nome,
        care.dataReferencia || "",
      ].join(":"),
    });
  });
}

function carregarRetomadasCentral_(
  spreadsheet,
  conversations,
  leads,
  profiles,
  now,
) {
  const logged = carregarRetomadasRegistradasCentral_(
    spreadsheet,
    profiles,
    now,
    conversations,
  );

  if (
    typeof criarCandidatoRetomada_ !== "function" ||
    typeof atribuirHorariosRetomadas_ !== "function"
  ) {
    return logged;
  }

  const localDate = formatarDataCentral_(now, "yyyy-MM-dd");
  const candidates = [];
  const history = spreadsheet.getSheetByName(CENTRAL_ATENDIMENTO_CONFIG.followUpsSheetName);
  const registered = history && typeof obterIdentidadesRetomadasRegistradas_ === "function"
    ? obterIdentidadesRetomadasRegistradas_(history) : null;
  const activeLoggedPhones = new Set(
    logged
      .filter(function (item) {
        return normalizarTextoCentral_(item.status) === "programado";
      })
      .map(function (item) {
        return normalizarTelefoneCentral_(item.phone);
      })
      .filter(Boolean),
  );
  const pendingCommitmentPhones =
    telefonesComCompromissoPendenteCentral_(spreadsheet);

  Object.keys(conversations).forEach(function (phone) {
    const lead = leads[phone];

    if (
      !lead ||
      lead.neverFollowUp ||
      activeLoggedPhones.has(phone) ||
      pendingCommitmentPhones.has(phone) ||
      (
        typeof statusRetomadaEncerrado_ === "function" &&
        statusRetomadaEncerrado_(lead.status)
      )
    ) {
      return;
    }

    const candidate = criarCandidatoRetomada_(
      phone,
      lead,
      conversations[phone],
      now,
      localDate,
    );

    if (!candidate) return;
    if (registered && registered.has(chaveIdentidadeRetomada_(candidate.telefone,
        candidate.ultimaMensagem.messageId, candidate.etapa.numero))) return;
    candidates.push(candidate);
  });

  candidates.sort(function (left, right) {
    if (left.prioritario !== right.prioritario) {
      return left.prioritario ? -1 : 1;
    }
    return left.ultimoContato.getTime() -
      right.ultimoContato.getTime();
  });
  atribuirHorariosRetomadas_(candidates, now);

  const generated = candidates
    .filter(function (candidate) {
      return Boolean(candidate.horario);
    })
    .filter(function (candidate) {
      const profile = profiles[candidate.telefone] || {};
      const relationship =
        profile.relationship ||
        relacionamentoLeadCentral_(
          candidate.lead.status,
        );

      return relacionamentoPermiteRetomadaMarketingCentral_(
        relationship,
      );
    })
    .map(function (candidate) {
      const profile = profiles[candidate.telefone] || {};
      return criarItemCentral_({
        queue: "Ação manual hoje",
        dueAt: combinarDataHorarioCentral_(
          localDate,
          candidate.horario,
        ),
        name:
          profile.name ||
          (candidate.lead && candidate.lead.nome),
        phone: candidate.telefone,
        relationship:
          profile.relationship ||
          relacionamentoLeadCentral_(
            candidate.lead.status,
          ),
        origin:
          profile.origin ||
          candidate.lead.plataforma ||
          candidate.lead.origemEvento,
        lastInteractionAt: candidate.ultimoContato,
        nextAction: candidate.etapa.rotulo,
        owner: "Equipe",
        mode: "Manual",
        suggestion: candidate.sugestao,
        context:
          candidate.lead.resumo ||
          candidate.lead.proximaAcao,
        status: "Programado",
        approvalBrunaEligible: false,
        cancelFollowUpEligible: false,
        brunaEligibilityReason:
          "Plano ainda não registrado na fila diária",
        source: "Retomada de marketing",
        sourceKey:
          "followup:" + candidate.chaveDiaria,
      });
    });

  return logged.concat(generated);
}

function telefonesComCompromissoPendenteCentral_(spreadsheet) {
  const sheet = spreadsheet.getSheetByName(
    CENTRAL_ATENDIMENTO_CONFIG.commitmentsSheetName,
  );
  const phones = new Set();
  if (!sheet || sheet.getLastRow() < 2) return phones;

  sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 8)
    .getValues()
    .forEach(function (row) {
      if (normalizarTextoCentral_(row[7]) !== "pendente") return;
      const phone = normalizarTelefoneCentral_(row[1]);
      if (phone) phones.add(phone);
    });
  return phones;
}

function carregarRetomadasRegistradasCentral_(
  spreadsheet,
  profiles,
  now,
  conversations,
) {
  const sheet = spreadsheet.getSheetByName(
    CENTRAL_ATENDIMENTO_CONFIG.followUpsSheetName,
  );

  if (!sheet || sheet.getLastRow() < 2) return [];

  const today = formatarDataCentral_(now, "yyyy-MM-dd");
  const maximumActiveDays =
    typeof RETOMADAS_CONFIG !== "undefined"
      ? Number(RETOMADAS_CONFIG.maximoDiasSemResposta || 10)
      : 10;
  const activeSince = new Date(
    now.getTime() - maximumActiveDays * 24 * 60 * 60 * 1000,
  );
  const scheduledSince = new Date(
    now.getTime() - 4 * 60 * 60 * 1000,
  );
  return sheet
    .getRange(
      2,
      1,
      sheet.getLastRow() - 1,
      CENTRAL_ATENDIMENTO_CONFIG.followUpColumns,
    )
    .getValues()
    .reduce(function (items, row) {
      const recordDate = dataCentralValida_(row[1]);
      if (!recordDate) return items;

      const phone = normalizarTelefoneCentral_(row[2]);
      const profile = profiles[phone] || {};
      const conversation =
        (conversations && conversations[phone]) || [];
      const lastConversationMessage =
        conversation[conversation.length - 1] || null;
      const lastConversationAt = dataCentralValida_(
        lastConversationMessage && lastConversationMessage.dataHora,
      );
      const relationship =
        profile.relationship ||
        relacionamentoLeadCentral_(row[6]);

      if (
        !relacionamentoPermiteRetomadaMarketingCentral_(
          relationship,
        )
      ) {
        return items;
      }

      const planMode = textoCentral_(row[9], 80);
      const sendStatus = textoCentral_(row[10], 120);
      const failureError = textoCentral_(row[14], 260);
      const normalizedMode = normalizarTextoCentral_(planMode);
      const normalizedStatus = normalizarTextoCentral_(sendStatus);
      const automaticPlan = normalizedMode.indexOf("automatico") === 0;
      const failureReview = statusFalhaRevisarCentral_(normalizedStatus);
      const terminalSemanticFailure =
        failureReview && falhaSemanticaTerminalCentral_(failureError);
      const retryableSemanticFailure =
        failureReview && falhaSemanticaReaprovavelCentral_(failureError);
      const automatic = automaticPlan && !failureReview;
      const sent = normalizedStatus === "enviada";
      const cancelled =
        normalizedStatus.indexOf("cancelada") === 0 ||
        terminalSemanticFailure;
      const active = [
        "programada",
        "acao manual",
        "suspensa na planilha",
      ].includes(normalizedStatus) ||
        (failureReview && !terminalSemanticFailure);
      const scheduledAt = dataCentralValida_(row[11]);
      const lastAttemptAt = dataCentralValida_(row[12]);
      const sentAt = dataCentralValida_(row[13]);
      const terminalAt = sent
        ? sentAt || lastAttemptAt || scheduledAt || recordDate
        : cancelled
          ? lastAttemptAt || scheduledAt || recordDate
          : null;
      const recordDay = formatarDataCentral_(
        recordDate,
        "yyyy-MM-dd",
      );

      const stillOperationallyRelevant =
        active &&
        (
          recordDate.getTime() >= activeSince.getTime() ||
          (
            scheduledAt &&
            scheduledAt.getTime() >= scheduledSince.getTime()
          )
        );
      const terminalRecently =
        Boolean(terminalAt) &&
        now.getTime() - terminalAt.getTime() <=
          CENTRAL_ATENDIMENTO_CONFIG.completedVisibilityHours *
            60 *
            60 *
            1000;

      if (
        recordDay !== today &&
        !stillOperationallyRelevant &&
        !terminalRecently
      ) {
        return items;
      }

      // "Ação manual" is a daily suggestion, not a promise to the patient.
      // Keep explicit approvals, appointments, care, failures and commitments.
      if (normalizedMode === "manual" && normalizedStatus === "acao manual" && !row[15] &&
          row[3] && (recordDay !== today || (lastConversationMessage &&
            lastConversationMessage.messageId && String(lastConversationMessage.messageId) !== String(row[3])))) return items;
      const rawSuggestion = textoCentral_(row[8], 900);
      const suggestion = rawSuggestion || "SEM SUGESTÃO PRONTA";
      const baseApprovalEligible =
        (
          (
            normalizedMode === "manual" &&
            normalizedStatus === "acao manual"
          ) ||
          retryableSemanticFailure
        ) &&
        Boolean(rawSuggestion);
      const nextSafeApprovalWindow =
        baseApprovalEligible && lastConversationAt
          ? sugerirProximaJanelaRespostaCentral_(
              now,
              lastConversationAt,
              { allowOutsideWhatsappWindow: true },
            )
          : null;
      const approvalEligible =
        baseApprovalEligible && Boolean(nextSafeApprovalWindow);
      const cancellationEligible = [
        "programada",
        "acao manual",
        "suspensa na planilha",
      ].includes(normalizedStatus) ||
        (failureReview && !terminalSemanticFailure);
      const terminalQueue = sent
        ? "Concluído recentemente"
        : cancelled
          ? "Cancelado recentemente"
          : "";

      items.push(criarItemCentral_({
        queue:
          terminalQueue ||
          (
            failureReview
              ? "Ação manual hoje"
              : automatic
                ? "Automático hoje"
                : "Ação manual hoje"
          ),
        dueAt: terminalQueue
          ? null
          : approvalEligible
            ? nextSafeApprovalWindow
            : scheduledAt ||
            combinarDataHorarioCentral_(recordDay, row[5]),
        programFor:
          approvalEligible
            ? nextSafeApprovalWindow
            : scheduledAt ||
              combinarDataHorarioCentral_(recordDay, row[5]),
        name: profile.name,
        phone: phone,
        relationship: relationship,
        origin: profile.origin,
        lastInteractionAt: sent
          ? terminalAt
          : lastConversationAt,
        lastTeamActionAt: terminalAt,
        nextAction: sent
          ? "Retomada enviada; aguardar resposta"
          : cancelled
            ? terminalSemanticFailure
              ? "Retomada cancelada após a revisão do contexto"
              : "Retomada cancelada; nenhuma mensagem será enviada"
            : failureReview
              ? "Revisar a mensagem e decidir se a retomada ainda faz sentido"
              : textoCentral_(row[4], 60) + "ª retomada",
        owner: automatic ? "Bruna/bot" : "Equipe",
        mode: automatic ? "Automático" : "Manual",
        suggestion: suggestion,
        context: [
          textoCentral_(row[7], 420),
          failureReview
            ? "Falha anterior: " + rotuloFalhaRetomadaCentral_(failureError)
            : "",
        ].filter(Boolean).join(" "),
        status: sent
          ? "Concluído"
          : cancelled
            ? "Cancelado"
            : failureReview
              ? "Falha — revisar"
              : "Programado",
        approvalBrunaEligible: approvalEligible,
        approvedFollowup: normalizedMode === "automatico aprovado" && Boolean(row[15]),
        cancelFollowUpEligible: cancellationEligible,
        brunaEligibilityReason: motivoElegibilidadeBrunaCentral_({
          automatic: automatic,
          suggestion: rawSuggestion,
          normalizedStatus: normalizedStatus,
          baseApprovalEligible: baseApprovalEligible,
          lastInteractionAt: lastConversationAt,
          nextSafeApprovalWindow: nextSafeApprovalWindow,
          approvalEligible: approvalEligible,
          failureReview: failureReview,
          failureError: failureError,
          retryableSemanticFailure: retryableSemanticFailure,
        }),
        source: "Retomada de marketing",
        sourceKey:
          "followup:" + textoCentral_(row[0], 260),
      }));
      return items;
    }, []);
}

function motivoElegibilidadeBrunaCentral_(input) {
  const data = input || {};
  if (data.approvalEligible === true) {
    const ultimaInteracao = dataCentralValida_(
      data.lastInteractionAt,
    );
    const proximaJanela = dataCentralValida_(
      data.nextSafeApprovalWindow,
    );
    if (
      ultimaInteracao &&
      proximaJanela &&
      proximaJanela.getTime() - ultimaInteracao.getTime() >
        CENTRAL_ATENDIMENTO_CONFIG.whatsappWindowMinutes *
          60 *
          1000
    ) {
      return "Elegível para aprovação manual — envio por modelo do WhatsApp";
    }
    return "Elegível para aprovação";
  }
  if (data.automatic === true) {
    return "Já programada com a Bruna";
  }
  if (
    data.failureReview === true &&
    data.retryableSemanticFailure !== true
  ) {
    return (
      "Falha exige revisão humana — " +
      rotuloFalhaRetomadaCentral_(data.failureError)
    );
  }
  if (!String(data.suggestion || "").trim()) {
    return "Sem mensagem segura preenchida";
  }

  if (data.baseApprovalEligible === true) {
    if (!dataCentralValida_(data.lastInteractionAt)) {
      return "Sem interação recente segura para programação";
    }
    if (!dataCentralValida_(data.nextSafeApprovalWindow)) {
      return "Fora da janela atual do WhatsApp — ação humana necessária";
    }
  }

  const status = String(data.normalizedStatus || "").trim();
  if (status.indexOf("cancelada") === 0) {
    return "Retomada cancelada";
  }
  if (status === "enviada") {
    return "Mensagem já enviada";
  }
  if (status === "suspensa na planilha") {
    return "Automação suspensa na planilha";
  }
  return "Estado atual exige atendimento humano";
}

function statusFalhaRevisarCentral_(value) {
  return normalizarTextoCentral_(value)
    .replace(/[—–/\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim() === "falha revisar";
}

function codigoFalhaRetomadaCentral_(error) {
  const parts = String(error || "").trim().split(":");
  return parts.length > 1 ? parts[parts.length - 1] : parts[0];
}

function falhaSemanticaTerminalCentral_(error) {
  if (
    String(error || "").indexOf(
      "semantic_context_review_required:",
    ) !== 0
  ) {
    return false;
  }

  return [
    "conversation_changed",
    "repeat_outbound",
    "patient_paused",
    "patient_closed",
    "human_commitment_pending",
    "sensitive_or_clinical_context",
  ].includes(codigoFalhaRetomadaCentral_(error));
}

function falhaSemanticaReaprovavelCentral_(error) {
  if (
    String(error || "").indexOf(
      "semantic_context_review_required:",
    ) !== 0
  ) {
    return false;
  }

  return [
    "procedure_mismatch",
    "message_redundant",
    "insufficient_context",
  ].includes(codigoFalhaRetomadaCentral_(error));
}

function rotuloFalhaRetomadaCentral_(error) {
  const labels = {
    conversation_changed: "a conversa mudou",
    repeat_outbound: "essa mensagem já foi enviada",
    patient_paused: "a paciente pediu para aguardar",
    patient_closed: "a paciente encerrou a conversa",
    procedure_mismatch: "o texto não confere com o procedimento ou assunto",
    human_commitment_pending: "há uma promessa pendente da equipe",
    sensitive_or_clinical_context: "o contexto exige revisão humana",
    message_redundant: "a mensagem ficou redundante",
    insufficient_context: "faltou contexto seguro",
    timeout: "a revisão semântica não respondeu a tempo",
    configuration_missing: "a revisão semântica está indisponível",
  };
  const code = codigoFalhaRetomadaCentral_(error);
  return labels[code] || textoCentral_(error, 180) || "envio não concluído";
}

function statusProgramavelRetomadaCentral_(value) {
  const status = normalizarTextoCentral_(value)
    .replace(/[—–/\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return ["programado", "falha revisar"].includes(status);
}

function carregarConsultasAgendadasCentral_(profiles, now) {
  const limit = new Date(
    now.getTime() + 30 * 24 * 60 * 60 * 1000,
  );

  return Object.keys(profiles).reduce(function (items, phone) {
    const profile = profiles[phone];

    if (
      profile.relationship !== "appointment_scheduled" ||
      !profile.scheduledAt ||
      profile.scheduledAt.getTime() < now.getTime() ||
      profile.scheduledAt.getTime() > limit.getTime()
    ) {
      return items;
    }

    items.push(criarItemCentral_({
      queue: "Consultas e cuidados",
      dueAt: profile.scheduledAt,
      name: profile.name,
      phone: phone,
      relationship: profile.relationship,
      origin: profile.origin,
      lastInteractionAt: profile.lastHumanAt,
      nextAction: "Acompanhar consulta agendada",
      owner: "Bruna/bot",
      mode: "Automático",
      suggestion:
        "Lembretes serão conduzidos pela rotina de consultas, respeitando confirmação e horário adequado.",
      context: [
        profile.professional,
        profile.topic,
        profile.status,
      ].filter(Boolean).join(" — "),
      status: "Programado",
      source: "Consulta agendada",
      sourceKey:
        "appointment:" + textoCentral_(profile.id, 180),
    }));
    return items;
  }, []);
}

function carregarAguardandoPacienteCentral_(
  conversations,
  leads,
  profiles,
  humanTakeovers,
  now,
) {
  const minimumDate = new Date(
    now.getTime() -
      CENTRAL_ATENDIMENTO_CONFIG.activeConversationDays *
        24 *
        60 *
        60 *
        1000,
  );

  return Object.keys(conversations).reduce(function (
    items,
    phone,
  ) {
    const conversation = conversations[phone] || [];
    let last = conversation[conversation.length - 1];
    const lastHuman = humanTakeovers[phone];

    if (
      lastHuman &&
      (
        !last ||
        lastHuman.dataHora.getTime() >
          last.dataHora.getTime()
      )
    ) {
      last = {
        direcao: "OUT",
        dataHora: lastHuman.dataHora,
        messageId: lastHuman.messageId,
        texto: lastHuman.texto,
      };
    }

    const waitForPatient =
      Boolean(last) &&
      (
        mensagemIndicaPausaPacienteCentral_(last.texto) ||
        (
          typeof retornoFuturoRecente_ === "function" &&
          retornoFuturoRecente_(conversation, now)
        )
      );

    if (
      !last ||
      (
        last.direcao !== "OUT" &&
        !(last.direcao === "IN" && waitForPatient)
      ) ||
      last.dataHora.getTime() < minimumDate.getTime()
    ) {
      return items;
    }

    const profile = profiles[phone] || {};
    const lead = leads[phone] || {};

    items.push(criarItemCentral_({
      queue: "Aguardando paciente",
      dueAt: null,
      name: profile.name || lead.nome,
      phone: phone,
      relationship:
        profile.relationship ||
        relacionamentoLeadCentral_(lead.status),
      origin:
        profile.origin ||
        lead.plataforma ||
        lead.origemEvento,
      lastInteractionAt: last.dataHora,
      nextAction: waitForPatient
        ? "Aguardar iniciativa da paciente"
        : "Aguardar resposta; não retomar antes da regra aplicável",
      owner: "Bruna/bot",
      mode: "Silêncio",
      suggestion: "",
      context: textoCentral_(last.texto, 420),
      status: waitForPatient
        ? "Suspenso"
        : "Aguardando paciente",
      source: "WhatsApp — aguardando retorno",
      sourceKey:
        "conversation:" +
        textoCentral_(last.messageId, 220),
    }));
    return items;
  }, []);
}

function carregarAtendimentosHumanosCentral_(spreadsheet) {
  const sheet = spreadsheet.getSheetByName(
    typeof CONFIG !== "undefined"
      ? CONFIG.humanTakeoverSheetName
      : "_WHATSAPP_ATENDIMENTO_HUMANO",
  );
  const result = {};

  if (!sheet || sheet.getLastRow() < 2) return result;

  sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 6)
    .getValues()
    .forEach(function (row) {
      const phone = normalizarTelefoneCentral_(row[2]);
      const date = dataCentralValida_(row[3]);
      if (!phone || !date) return;

      if (
        !result[phone] ||
        date.getTime() >= result[phone].dataHora.getTime()
      ) {
        result[phone] = {
          messageId: textoCentral_(row[1] || row[0], 220),
          dataHora: date,
          texto: textoCentral_(row[5], 500),
        };
      }
    });

  return result;
}

function carregarPerfisConsultasCentral_(sheet, now) {
  if (!sheet || sheet.getLastRow() < 2) return {};

  const values = sheet.getDataRange().getValues();
  const columns = mapearCabecalhosCentral_(values[0]);
  const result = {};

  values.slice(1).forEach(function (row, index) {
    const phone = normalizarTelefoneCentral_(
      valorLinhaCentral_(row, columns, "telefone e 164"),
    );

    if (!phone) return;

    const completedAt = dataCentralValida_(
      valorLinhaCentral_(row, columns, "data realizada"),
    );
    const scheduledAt = combinarDataHorarioCentral_(
      valorLinhaCentral_(row, columns, "data agendada"),
      valorLinhaCentral_(row, columns, "horario agendado"),
    );
    const lastHumanAt = dataCentralValida_(
      valorLinhaCentral_(
        row,
        columns,
        "ultima interacao humana",
      ),
    );
    const timestamp = Math.max(
      completedAt ? completedAt.getTime() : 0,
      scheduledAt ? scheduledAt.getTime() : 0,
      lastHumanAt ? lastHumanAt.getTime() : 0,
      index + 1,
    );
    const status = normalizarTextoCentral_(
      valorLinhaCentral_(row, columns, "status"),
    );
    const nextAction = textoCentral_(
      valorLinhaCentral_(row, columns, "proxima acao"),
      260,
    );
    const relationship =
      typeof classificarEstadoRelacionamentoPaciente_ === "function"
        ? classificarEstadoRelacionamentoPaciente_({
          status: status,
          context: [status, nextAction].join(" "),
          completedAt: completedAt,
          scheduledAt: scheduledAt,
          now: now,
        })
        : relacionamentoConsultaCentral_(
          status,
          completedAt,
          now,
        );
    const profile = {
      id: textoCentral_(
        valorLinhaCentral_(row, columns, "id da consulta"),
        180,
      ),
      phone: phone,
      name: textoCentral_(
        valorLinhaCentral_(row, columns, "nome do paciente"),
        140,
      ),
      professional: textoCentral_(
        valorLinhaCentral_(row, columns, "profissional"),
        100,
      ),
      topic: textoCentral_(
        valorLinhaCentral_(
          row,
          columns,
          "tema procedimento",
        ),
        160,
      ),
      status: status,
      nextAction: nextAction,
      origin: textoCentral_(
        valorLinhaCentral_(row, columns, "origem do lead"),
        100,
      ),
      relationship: relationship,
      scheduledAt: scheduledAt,
      completedAt: completedAt,
      lastHumanAt: lastHumanAt,
      timestamp: timestamp,
    };

    if (!result[phone] || timestamp >= result[phone].timestamp) {
      result[phone] = profile;
    }
  });

  return result;
}

function criarItemCentral_(input) {
  const queue = input.queue || "Aguardando paciente";
  const suggestion = textoCentral_(input.suggestion, 900);
  const approvalBrunaEligible =
    input.approvalBrunaEligible === true;
  return {
    queue: queue,
    priority: prioridadeCentralPorFila_(queue),
    opportunityId: textoCentral_(input.opportunityId, 120),
    professional: textoCentral_(input.professional, 32),
    approvedFollowup: input.approvedFollowup === true,
    dueAt: dataCentralValida_(input.dueAt),
    name: textoCentral_(input.name, 140),
    phone: normalizarTelefoneCentral_(input.phone),
    relationship: input.relationship || "unknown",
    origin: textoCentral_(input.origin, 120),
    lastInteractionAt: dataCentralValida_(
      input.lastInteractionAt,
    ),
    nextAction: textoCentral_(input.nextAction, 260),
    owner: normalizarResponsavelCentral_(input.owner),
    mode: input.mode || "Manual",
    suggestion: suggestion,
    finalMessage: textoCentral_(
      input.finalMessage === undefined
        ? suggestion
        : input.finalMessage,
      900,
    ),
    programFor:
      dataCentralValida_(input.programFor) ||
      (approvalBrunaEligible
        ? dataCentralValida_(input.dueAt)
        : null),
    context: textoCentral_(input.context, 700),
    status: input.status || "Aberto",
    deferUntil: null,
    teamNote: "",
    lastTeamActionAt: dataCentralValida_(
      input.lastTeamActionAt,
    ),
    updatedAt: new Date(),
    approvalBrunaEligible: approvalBrunaEligible,
    approveBruna: false,
    cancelFollowUpEligible:
      input.cancelFollowUpEligible === true,
    cancelFollowUp: false,
    brunaEligibilityReason: textoCentral_(
      input.brunaEligibilityReason ||
        (input.approvalBrunaEligible === true
          ? "Elegível para aprovação"
          : "Não se aplica"),
      180,
    ),
    source: textoCentral_(input.source, 100),
    sourceKey:
      textoCentral_(input.sourceKey, 300) ||
      [
        input.source || "item",
        input.phone || input.name || "",
        input.nextAction || "",
      ].join(":"),
  };
}

function adicionarItemCentral_(itemsByPatient, item) {
  if (!item) return;

  const key =
    normalizarTelefoneCentral_(item.phone) ||
    normalizarTextoCentral_(item.name);
  if (!key) return;

  const current = itemsByPatient[key];
  if (!current) {
    itemsByPatient[key] = item;
    return;
  }

  const better = compararItensCentral_(item, current) < 0;
  const main = better ? item : current;
  const secondary = better ? current : item;
  const complementary = textoCentral_(
    secondary.nextAction,
    180,
  );
  const secondaryIsTerminal =
    secondary.priority && secondary.priority.rank >= 7;
  const activeFollowUpSupersedesWaiting =
    normalizarTextoCentral_(main.source) ===
      "retomada de marketing" &&
    ["acao manual hoje", "automatico hoje"].includes(
      normalizarTextoCentral_(main.queue),
    ) &&
    normalizarTextoCentral_(secondary.queue) ===
      "aguardando paciente";

  if (
    complementary &&
    !secondaryIsTerminal &&
    !activeFollowUpSupersedesWaiting &&
    normalizarTextoCentral_(main.nextAction) !==
      normalizarTextoCentral_(complementary)
  ) {
    main.context = textoCentral_(
      [
        main.context,
        "Também previsto: " + complementary + ".",
      ].filter(Boolean).join(" "),
      700,
    );
  }

  itemsByPatient[key] = main;
}

function aplicarControleCentral_(item, controls, now) {
  let control = controls[item.sourceKey];
  if (!control && String(item.sourceKey || "").indexOf("crm:") === 0) {
    // Preserve only a team's note across revisions of this exact opportunity.
    // A draft, approval, owner or status from another revision is never inherited.
    const opportunityKey = String(item.sourceKey).replace(/:[^:]+:[^:]+:[^:]+$/, "");
    const notes = Object.keys(controls).filter(function (key) {
      return key.indexOf("crm:") === 0 && key.replace(/:[^:]+:[^:]+:[^:]+$/, "") === opportunityKey && controls[key].teamNote;
    }).map(function (key) { return controls[key]; });
    notes.sort(function (a, b) {
      return (new Date(b.lastTeamActionAt).getTime() || 0) - (new Date(a.lastTeamActionAt).getTime() || 0);
    });
    if (notes.length) control = { teamNote: notes[0].teamNote, lastTeamActionAt: notes[0].lastTeamActionAt };
  }

  if (!control) return item;

  // A local panel label or stale draft is not evidence that the clinic answered.
  // Canonical items are refreshed by the opportunity owner after actual action.
  if (String(item.sourceKey || "").indexOf("crm:") === 0) {
    item.teamNote = control.teamNote || "";
    item.lastTeamActionAt = control.lastTeamActionAt || item.lastTeamActionAt;
    return item;
  }

  const generatedStatus = item.status;

  item.owner = control.owner || item.owner;
  item.teamNote = control.teamNote || "";
  item.lastTeamActionAt =
    control.lastTeamActionAt || item.lastTeamActionAt;
  item.deferUntil = control.deferUntil;
  if (control.finalMessageDefined) {
    item.finalMessage = control.finalMessage;
  }
  if (control.programForDefined) {
    item.programFor = control.programFor;
  }
  item.approveBruna =
    item.approvalBrunaEligible && control.approveBruna === true;
  item.cancelFollowUp =
    item.cancelFollowUpEligible && control.cancelFollowUp === true;

  const sourceStatusIsFinal =
    normalizarTextoCentral_(item.source) ===
      "retomada de marketing" &&
    ["concluido", "cancelado"].includes(
      normalizarTextoCentral_(item.status),
    );
  if (control.status && !sourceStatusIsFinal) {
    item.status = control.status;
  }

  const retomadaManualDeEspera =
    fonteAguardandoPacienteCentral_(item.source) &&
    [
      "programar retomada com a bruna",
      "programado",
    ].includes(normalizarTextoCentral_(item.status));

  if (retomadaManualDeEspera) {
    item.queue = "Ação manual hoje";
    item.priority = prioridadeCentralPorFila_(item.queue);
    item.dueAt = item.programFor || now;
    item.nextAction =
      "Revisar mensagem e horário; depois aprovar com a Bruna";
    item.owner = "Equipe";
    item.mode = "Manual";
    item.status = "Programado";
    item.deferUntil = null;
    item.approvalBrunaEligible = true;
    item.approveBruna = control.approveBruna === true;
    item.cancelFollowUpEligible = false;
    item.cancelFollowUp = false;
    item.brunaEligibilityReason =
      avaliarProgramacaoEsperaCentral_(item, now, {
        allowOutsideWhatsappWindow: true,
      });
  }

  if (item.status === "Aguardando paciente") {
    item.queue = "Aguardando paciente";
    item.priority = prioridadeCentralPorFila_(item.queue);
    item.dueAt = null;
    item.mode = "Silêncio";
    item.approveBruna = false;
  }

  if (
    ["concluido", "cancelado"].includes(
      normalizarTextoCentral_(item.status),
    ) &&
    item.lastTeamActionAt &&
    now.getTime() - item.lastTeamActionAt.getTime() >
      CENTRAL_ATENDIMENTO_CONFIG.completedVisibilityHours *
        60 *
        60 *
        1000
  ) {
    return null;
  }

  if (
    !retomadaManualDeEspera &&
    item.deferUntil &&
    item.deferUntil.getTime() > now.getTime()
  ) {
    item.queue = "Aguardando paciente";
    item.priority = prioridadeCentralPorFila_(item.queue);
    item.dueAt = item.deferUntil;
    item.status = "Suspenso";
    item.mode = "Silêncio";
  } else if (
    !retomadaManualDeEspera &&
    item.deferUntil &&
    normalizarTextoCentral_(control.status) === "suspenso" &&
    !sourceStatusIsFinal
  ) {
    item.status = generatedStatus;
  }

  return item;
}

function avaliarProgramacaoEsperaCentral_(item, now, options) {
  const mensagem = textoCentral_(item && item.finalMessage, 900);
  const programadaPara = dataCentralValida_(item && item.programFor);
  const ultimaInteracao = dataCentralValida_(
    item && item.lastInteractionAt,
  );
  const instante = dataCentralValida_(now) || new Date();
  const allowOutsideWhatsappWindow =
    options && options.allowOutsideWhatsappWindow === true;

  if (!mensagem) return "Preencha Mensagem final";
  if (
    normalizarTextoCentral_(mensagem).indexOf(
      "sem sugestao pronta",
    ) === 0
  ) {
    return "Substitua a mensagem provisória por um texto seguro";
  }
  if (!programadaPara) return "Preencha Programar para";
  if (programadaPara.getTime() <= instante.getTime()) {
    return "Escolha um horário futuro";
  }

  const hora = Number(formatarDataCentral_(programadaPara, "H"));
  if (hora < 9 || hora >= 19) {
    return "Use um horário entre 09:00 e 18:59";
  }
  if (
    !allowOutsideWhatsappWindow &&
    ultimaInteracao &&
    programadaPara.getTime() - ultimaInteracao.getTime() >
      CENTRAL_ATENDIMENTO_CONFIG.whatsappWindowMinutes * 60 * 1000
  ) {
    return "Horário fora da janela atual do WhatsApp";
  }

  return "Elegível após conferência da mensagem e do procedimento";
}

function sugerirProximaJanelaRespostaCentral_(
  now,
  lastInteractionAt,
  options,
) {
  const instant = dataCentralValida_(now) || new Date();
  const lastInteraction = dataCentralValida_(lastInteractionAt);
  const allowOutsideWhatsappWindow =
    options && options.allowOutsideWhatsappWindow === true;
  const earliest = new Date(
    instant.getTime() + 15 * 60 * 1000,
  );
  const deadline = allowOutsideWhatsappWindow
    ? new Date(instant.getTime() + 7 * 24 * 60 * 60 * 1000)
    : lastInteraction
      ? new Date(
          lastInteraction.getTime() +
            CENTRAL_ATENDIMENTO_CONFIG.whatsappWindowMinutes *
              60 *
              1000,
        )
      : new Date(instant.getTime() + 24 * 60 * 60 * 1000);
  const currentDay = formatarDataCentral_(
    instant,
    "yyyy-MM-dd",
  );
  const sameDayPreferences = [
    "17:30",
    "18:15",
    "15:30",
    "10:30",
  ];

  for (let index = 0; index < sameDayPreferences.length; index += 1) {
    const candidate = combinarDataHorarioCentral_(
      currentDay,
      sameDayPreferences[index],
    );
    if (
      candidate &&
      candidate.getTime() >= earliest.getTime() &&
      candidate.getTime() <= deadline.getTime()
    ) {
      return candidate;
    }
  }

  const quarterHour = 15 * 60 * 1000;
  let nearby = new Date(
    Math.ceil(earliest.getTime() / quarterHour) * quarterHour,
  );
  let nearbyHour = Number(
    formatarDataCentral_(nearby, "H"),
  );
  if (nearbyHour >= 19) {
    const fiveMinutes = 5 * 60 * 1000;
    nearby = new Date(
      Math.ceil(earliest.getTime() / fiveMinutes) * fiveMinutes,
    );
    nearbyHour = Number(formatarDataCentral_(nearby, "H"));
  }
  if (
    formatarDataCentral_(nearby, "yyyy-MM-dd") === currentDay &&
    nearbyHour >= 9 &&
    nearbyHour < 19 &&
    nearby.getTime() <= deadline.getTime()
  ) {
    return nearby;
  }

  const nextDayBase = new Date(
    instant.getTime() + 24 * 60 * 60 * 1000,
  );
  const nextDay = formatarDataCentral_(
    nextDayBase,
    "yyyy-MM-dd",
  );
  const nextMorning = combinarDataHorarioCentral_(
    nextDay,
    "10:30",
  );
  if (
    nextMorning &&
    nextMorning.getTime() >= earliest.getTime() &&
    nextMorning.getTime() <= deadline.getTime()
  ) {
    return nextMorning;
  }

  return null;
}

function fonteAguardandoPacienteCentral_(value) {
  return normalizarTextoCentral_(value)
    .replace(/[—–/\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim() === "whatsapp aguardando retorno";
}

function carregarControlesCentral_(sheet) {
  const result = {};
  if (!sheet || sheet.getLastRow() < 2) return result;

  const values = sheet
    .getRange(
      1,
      1,
      sheet.getLastRow(),
      CENTRAL_ATENDIMENTO_HEADERS.length,
    )
    .getValues();
  const columns = mapearCabecalhosCentral_(values[0]);
  const finalMessageColumn = columns["mensagem final"];
  const programForColumn = columns["programar para"];

  values.slice(1).forEach(function (row) {
    const sourceKey = textoCentral_(
      valorLinhaCentral_(
        row,
        columns,
        "chave operacional",
      ),
      300,
    );

    if (!sourceKey) return;

    result[sourceKey] = {
      owner: textoCentral_(
        valorLinhaCentral_(row, columns, "responsavel"),
        80,
      ),
      status: textoCentral_(
        valorLinhaCentral_(
          row,
          columns,
          "status operacional",
        ),
        80,
      ),
      deferUntil: dataCentralValida_(
        valorLinhaCentral_(row, columns, "adiar ate"),
      ),
      teamNote: textoCentral_(
        valorLinhaCentral_(
          row,
          columns,
          "observacao da equipe",
        ),
        500,
      ),
      lastTeamActionAt: dataCentralValida_(
        valorLinhaCentral_(
          row,
          columns,
          "ultima acao da equipe",
        ),
      ),
      approveBruna: valorCheckboxCentral_(
        valorLinhaCentral_(
          row,
          columns,
          "aprovar com a bruna",
        ),
      ),
      cancelFollowUp: valorCheckboxCentral_(
        valorLinhaCentral_(
          row,
          columns,
          "cancelar retomada",
        ),
      ),
      finalMessageDefined: finalMessageColumn !== undefined,
      finalMessage: textoCentral_(
        finalMessageColumn === undefined
          ? ""
          : row[finalMessageColumn],
        900,
      ),
      programForDefined: programForColumn !== undefined,
      programFor: dataCentralValida_(
        programForColumn === undefined
          ? null
          : row[programForColumn],
      ),
    };
  });

  return result;
}

function processarEdicaoCentralAtendimento_(event) {
  if (!event || !event.range) {
    return { ok: false, error: "missing_edit_event" };
  }

  const sheet = event.range.getSheet();
  if (
    sheet.getName() !==
    CENTRAL_ATENDIMENTO_CONFIG.sheetName
  ) {
    return { ok: true, ignored: true };
  }

  const row = event.range.getRow();
  if (row < 2) return { ok: true, ignored: true };

  const headers = sheet
    .getRange(
      1,
      1,
      1,
      CENTRAL_ATENDIMENTO_HEADERS.length,
    )
    .getDisplayValues()[0];
  const columns = mapearCabecalhosCentral_(headers);
  const statusColumn = columns["status operacional"];
  const ownerColumn = columns.responsavel;
  const deferColumn = columns["adiar ate"];
  const noteColumn = columns["observacao da equipe"];
  const finalMessageColumn = columns["mensagem final"];
  const programForColumn = columns["programar para"];
  const approvalColumn = columns["aprovar com a bruna"];
  const actionColumn = columns["ultima acao da equipe"];
  const keyColumn = columns["chave operacional"];
  const phoneColumn = columns.telefone;
  const editedColumn = event.range.getColumn() - 1;

  if (
    ![
      statusColumn,
      ownerColumn,
      deferColumn,
      noteColumn,
      finalMessageColumn,
      programForColumn,
      approvalColumn,
    ].includes(editedColumn)
  ) {
    return { ok: true, ignored: true };
  }

  const now = new Date();
  sheet.getRange(row, actionColumn + 1).setValue(now);

  const status = normalizarTextoCentral_(
    sheet.getRange(row, statusColumn + 1).getValue(),
  );
  const statusAction = status
    .replace(/[—–/\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const sourceKey = textoCentral_(
    sheet.getRange(row, keyColumn + 1).getValue(),
    300,
  );
  const source = textoCentral_(
    sheet.getRange(row, columns.fonte + 1).getValue(),
    100,
  );
  const phone = normalizarTelefoneCentral_(
    sheet.getRange(row, phoneColumn + 1).getValue(),
  );

  if (status === "aguardando paciente") {
    const modeColumn = columns.modo;
    const approvalColumn = columns["aprovar com a bruna"];
    if (modeColumn !== undefined) {
      sheet.getRange(row, modeColumn + 1).setValue("Silêncio");
    }
    if (approvalColumn !== undefined) {
      const approvalCell = sheet.getRange(row, approvalColumn + 1);
      approvalCell.setValue(false);
      if (typeof approvalCell.clearDataValidations === "function") {
        approvalCell.clearDataValidations();
      }
    }
  }

  const reclassificarEspera =
    fonteAguardandoPacienteCentral_(source) &&
    sourceKey.indexOf("conversation:") === 0 &&
    [
      "programar retomada com a bruna",
      "programado",
    ].includes(statusAction);

  if (reclassificarEspera) {
    const programFor = dataCentralValida_(
      sheet.getRange(row, programForColumn + 1).getValue(),
    );
    const finalMessage = textoCentral_(
      sheet.getRange(row, finalMessageColumn + 1).getValue(),
      900,
    );
    const lastInteractionColumn = columns["ultima interacao"];
    const lastInteractionAt = lastInteractionColumn === undefined
      ? null
      : dataCentralValida_(
          sheet.getRange(row, lastInteractionColumn + 1).getValue(),
        );
    const eligibilityReason = avaliarProgramacaoEsperaCentral_(
      {
        finalMessage: finalMessage,
        programFor: programFor,
        lastInteractionAt: lastInteractionAt,
      },
      now,
    );

    sheet.getRange(row, statusColumn + 1).setValue("Programado");
    sheet.getRange(row, columns.fila + 1).setValue("Ação manual hoje");
    sheet.getRange(row, columns.prioridade + 1).setValue("Alta");
    const actionDueColumn = columns["agir ate"] === undefined
      ? columns.prazo
      : columns["agir ate"];
    if (actionDueColumn !== undefined) {
      sheet
        .getRange(row, actionDueColumn + 1)
        .setValue(programFor || now);
    }
    sheet
      .getRange(row, columns["proxima acao"] + 1)
      .setValue(
        "Revisar mensagem e horário; depois aprovar com a Bruna",
      );
    sheet.getRange(row, ownerColumn + 1).setValue("Equipe");
    sheet.getRange(row, columns.modo + 1).setValue("Manual");
    sheet.getRange(row, deferColumn + 1).setValue("");
    sheet
      .getRange(row, columns["elegibilidade da bruna"] + 1)
      .setValue(eligibilityReason);

    const approvalColumn = columns["aprovar com a bruna"];
    if (approvalColumn !== undefined) {
      const approvalCell = sheet.getRange(row, approvalColumn + 1);
      if (typeof approvalCell.insertCheckboxes === "function") {
        approvalCell.insertCheckboxes();
      }
      approvalCell.setValue(false);
    }
  }

  if (
    approvalColumn !== undefined &&
    editedColumn === approvalColumn
  ) {
    const approvalCell = sheet.getRange(
      row,
      approvalColumn + 1,
    );
    const approvalChecked = valorCheckboxCentral_(
      approvalCell.getValue(),
    );

    if (approvalChecked) {
      const mode = normalizarTextoCentral_(
        sheet.getRange(row, columns.modo + 1).getValue(),
      );
      const currentStatus = normalizarTextoCentral_(
        sheet.getRange(row, statusColumn + 1).getValue(),
      );
      const finalMessage = textoCentral_(
        sheet.getRange(row, finalMessageColumn + 1).getValue(),
        900,
      );
      const safeMessage =
        Boolean(finalMessage) && !riscoTextoAmanda_(finalMessage) &&
        normalizarTextoCentral_(finalMessage).indexOf(
          "sem sugestao pronta",
        ) !== 0;
      const registeredFollowUp =
        normalizarTextoCentral_(source) ===
          "retomada de marketing" &&
        sourceKey.indexOf("followup:") === 0;
      const waitingConversion =
        fonteAguardandoPacienteCentral_(source) &&
        sourceKey.indexOf("conversation:") === 0;
      const lastInteractionColumn = columns["ultima interacao"];
      const lastInteractionAt = lastInteractionColumn === undefined
        ? null
        : dataCentralValida_(
            sheet
              .getRange(row, lastInteractionColumn + 1)
              .getValue(),
          );
      const suggestedAt =
        mode === "manual" &&
        statusProgramavelRetomadaCentral_(currentStatus) &&
        safeMessage &&
        (registeredFollowUp || waitingConversion || sourceKey.indexOf("care:") === 0)
          ? sugerirProximaJanelaRespostaCentral_(
              now,
              lastInteractionAt,
              { allowOutsideWhatsappWindow: true },
            )
          : null;
      let eligibilityReason =
        "Linha não elegível para programação automática";

      if (suggestedAt) {
        sheet
          .getRange(row, programForColumn + 1)
          .setValue(suggestedAt);
        eligibilityReason = waitingConversion
          ? avaliarProgramacaoEsperaCentral_(
              {
                finalMessage: finalMessage,
                programFor: suggestedAt,
                lastInteractionAt: lastInteractionAt,
              },
              now,
              { allowOutsideWhatsappWindow: true },
            )
          : lastInteractionAt &&
              suggestedAt.getTime() - lastInteractionAt.getTime() >
                CENTRAL_ATENDIMENTO_CONFIG.whatsappWindowMinutes *
                  60 *
                  1000
            ? "Elegível — horário sugerido; envio por modelo do WhatsApp"
            : "Elegível — horário sugerido automaticamente";
      }

      const careConversion = sourceKey.indexOf("care:") === 0 && mode === "manual" && safeMessage;
      const eligible =
        Boolean(suggestedAt) &&
        (
          registeredFollowUp || careConversion ||
          eligibilityReason ===
            "Elegível após conferência da mensagem e do procedimento"
        );
      if (!eligible) {
        approvalCell.setValue(false);
        if (
          safeMessage &&
          (registeredFollowUp || waitingConversion) &&
          !suggestedAt
        ) {
          eligibilityReason =
            "Sem horário seguro dentro da janela atual do WhatsApp";
        }
      }

      sheet
        .getRange(
          row,
          columns["elegibilidade da bruna"] + 1,
        )
        .setValue(eligibilityReason);
    }
  }

  if (
    (
      status === "concluido" ||
      statusAction === "encerrar comercial nao paciente"
    ) &&
    sourceKey.indexOf("commitment:") === 0
  ) {
    const spreadsheet = typeof sheet.getParent === "function"
      ? sheet.getParent()
      : null;
    resolverCompromissoCentral_(
      sourceKey.slice("commitment:".length),
      now,
      spreadsheet,
      statusAction === "encerrar comercial nao paciente"
        ? "Contato comercial/marketing — não paciente. Encerrado sem resposta."
        : "Concluído pela equipe na Central de Atendimento.",
    );

    if (statusAction === "encerrar comercial nao paciente") {
      encerrarContatoComercialCentral_(spreadsheet, {
        phone: phone,
        eventId: sourceKey.slice("commitment:".length),
        now: now,
      });
      const noteCell = sheet.getRange(row, noteColumn + 1);
      if (!textoCentral_(noteCell.getValue(), 500)) {
        noteCell.setValue(
          "Contato comercial/marketing — não paciente. Encerrado sem resposta.",
        );
      }
    }
  }

  return {
    ok: true,
    updated: true,
    sourceKey: sourceKey,
  };
}

function processarDecisoesMarcadasCentral() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName(
    CENTRAL_ATENDIMENTO_CONFIG.sheetName,
  );
  const ui = SpreadsheetApp.getUi();

  if (!sheet) {
    ui.alert("A aba Central de Atendimento não foi encontrada.");
    return { ok: false, error: "central_not_found" };
  }

  const approvals = coletarRetomadasMarcadasCentral_(sheet);
  const cancellations = coletarCancelamentosMarcadosCentral_(sheet);
  const approvalRows = new Set(
    approvals.map(function (item) {
      return item.rowNumber;
    }),
  );
  const conflicts = cancellations.filter(function (item) {
    return approvalRows.has(item.rowNumber);
  });

  if (conflicts.length) {
    ui.alert(
      "Há " +
        conflicts.length +
        " linha(s) marcadas ao mesmo tempo para a Bruna e para cancelamento. Desmarque uma das decisões antes de continuar.",
    );
    return {
      ok: false,
      error: "conflicting_decisions",
      conflicts: conflicts.map(function (item) {
        return item.rowNumber;
      }),
    };
  }

  if (!approvals.length && !cancellations.length) {
    ui.alert(
      "Marque pelo menos uma caixa em “Aprovar com a Bruna” ou “Cancelar retomada”.",
    );
    return { ok: true, approved: 0, cancelled: 0, skipped: 0 };
  }

  const confirmation = ui.alert(
    "Processar decisões marcadas?",
    approvals.length +
      " retomada(s) serão avaliadas para a Bruna e " +
      cancellations.length +
      " serão avaliadas para cancelamento. Cada conversa será revalidada antes da alteração.",
    ui.ButtonSet.YES_NO,
  );

  if (confirmation !== ui.Button.YES) {
    return {
      ok: true,
      cancelledByUser: true,
      approved: 0,
      cancelled: 0,
      skipped: 0,
    };
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) {
    ui.alert(
      "A Central está sendo atualizada. Tente novamente em alguns segundos.",
    );
    return { ok: false, error: "busy_retry" };
  }

  try {
    const now = new Date();
    const approvalResult = approvals.length
      ? aprovarRetomadasMarcadasCentralInterno_(
          spreadsheet,
          sheet,
          now,
          approvals,
        )
      : { ok: true, approved: 0, skipped: 0, results: [] };
    const cancellationResult = cancellations.length
      ? cancelarRetomadasMarcadasCentralInterno_(
          spreadsheet,
          sheet,
          now,
          cancellations,
        )
      : { ok: true, cancelled: 0, skipped: 0, results: [] };

    atualizarCentralAtendimentoInterno_(spreadsheet, new Date());

    const skipped =
      Number(approvalResult.skipped || 0) +
      Number(cancellationResult.skipped || 0);
    ui.alert(
      "Decisões processadas",
      Number(approvalResult.approved || 0) +
        " retomada(s) programada(s) com a Bruna, " +
        Number(cancellationResult.cancelled || 0) +
        " cancelada(s) e " +
        skipped +
        " mantida(s) sem alteração.",
      ui.ButtonSet.OK,
    );

    return {
      ok: approvalResult.ok && cancellationResult.ok,
      approved: Number(approvalResult.approved || 0),
      cancelled: Number(cancellationResult.cancelled || 0),
      skipped: skipped,
      approvalResults: approvalResult.results || [],
      cancellationResults: cancellationResult.results || [],
    };
  } finally {
    lock.releaseLock();
  }
}

function processarCancelamentosPendentesNaAtualizacaoCentral_(
  spreadsheet,
  sheet,
  now,
) {
  const selected = coletarCancelamentosMarcadosCentral_(sheet);
  if (!selected.length) {
    return {
      ok: true,
      selected: 0,
      cancelled: 0,
      skipped: 0,
      conflicts: [],
    };
  }

  const approvalRows = new Set(
    coletarRetomadasMarcadasCentral_(sheet).map(function (item) {
      return item.rowNumber;
    }),
  );
  const conflicts = selected.filter(function (item) {
    return approvalRows.has(item.rowNumber);
  });
  const conflictRows = new Set(
    conflicts.map(function (item) {
      return item.rowNumber;
    }),
  );
  const cancellable = selected.filter(function (item) {
    return !conflictRows.has(item.rowNumber);
  });
  const result = cancellable.length
    ? cancelarRetomadasMarcadasCentralInterno_(
        spreadsheet,
        sheet,
        now,
        cancellable,
      )
    : {
        ok: true,
        selected: 0,
        cancelled: 0,
        skipped: 0,
        results: [],
      };

  return {
    ...result,
    ok: result.ok === true && conflicts.length === 0,
    selected: selected.length,
    skipped: Number(result.skipped || 0) + conflicts.length,
    conflicts: conflicts.map(function (item) {
      return item.rowNumber;
    }),
  };
}

function aprovarRetomadasMarcadasCentral() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName(
    CENTRAL_ATENDIMENTO_CONFIG.sheetName,
  );
  const ui = SpreadsheetApp.getUi();

  if (!sheet) {
    ui.alert("A aba Central de Atendimento não foi encontrada.");
    return { ok: false, error: "central_not_found" };
  }

  const selected = coletarRetomadasMarcadasCentral_(sheet);
  if (!selected.length) {
    ui.alert(
      "Marque pelo menos uma caixa em “Aprovar com a Bruna”.",
    );
    return { ok: true, approved: 0, skipped: 0 };
  }

  const confirmation = ui.alert(
    "Aprovar retomadas com a Bruna?",
    "Você selecionou " +
      selected.length +
      " mensagem(ns). Elas serão programadas exatamente como aparecem em “Mensagem final”, para “Programar para”, e serão revalidadas antes do disparo.",
    ui.ButtonSet.YES_NO,
  );

  if (confirmation !== ui.Button.YES) {
    return {
      ok: true,
      cancelled: true,
      approved: 0,
      skipped: 0,
    };
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) {
    ui.alert(
      "A Central está sendo atualizada. Tente novamente em alguns segundos.",
    );
    return { ok: false, error: "busy_retry" };
  }

  try {
    const result = aprovarRetomadasMarcadasCentralInterno_(
      spreadsheet,
      sheet,
      new Date(),
      selected,
    );

    atualizarCentralAtendimentoInterno_(spreadsheet, new Date());

    ui.alert(
      "Aprovação concluída",
      result.approved +
        " retomada(s) programada(s) com a Bruna. " +
        result.skipped +
        " retomada(s) não programada(s) e mantida(s) com a equipe.",
      ui.ButtonSet.OK,
    );
    return result;
  } finally {
    lock.releaseLock();
  }
}

function prepararAprovacaoRetomadaCentral_(row, rowNumber, columns, now) {
  const sourceKey = textoCentral_(
    valorLinhaCentral_(row, columns, "chave operacional"),
    300,
  );
  const source = normalizarTextoCentral_(
    valorLinhaCentral_(row, columns, "fonte"),
  );
  const mode = normalizarTextoCentral_(
    valorLinhaCentral_(row, columns, "modo"),
  );
  const status = normalizarTextoCentral_(
    valorLinhaCentral_(row, columns, "status operacional"),
  );
  const finalMessage = textoCentral_(
    valorLinhaCentral_(row, columns, "mensagem final"),
    900,
  );
  let programFor = dataCentralValida_(
    valorLinhaCentral_(row, columns, "programar para"),
  );
  if (sourceKey.indexOf("care:") === 0 && typeof janelaRespostaCuidado_ === "function" && (!programFor || programFor <= (now || new Date()))) {
    const label = normalizarTextoCentral_(valorLinhaCentral_(row, columns, "proxima acao"));
    const dueAt = dataCentralValida_(valorLinhaCentral_(row, columns, "agir ate"));
    programFor = janelaRespostaCuidado_(now || new Date(), [], /aniversario/.test(label) ? "birthday" : "post_consult", dueAt);
  }
  const safeSuggestion =
    Boolean(finalMessage) && !riscoTextoAmanda_(finalMessage) &&
    normalizarTextoCentral_(finalMessage).indexOf(
      "sem sugestao pronta",
    ) !== 0;
  const registeredFollowUp =
    source === "retomada de marketing" &&
    sourceKey.indexOf("followup:") === 0 &&
    mode === "manual" &&
    statusProgramavelRetomadaCentral_(status);
  const waitingConversion =
    fonteAguardandoPacienteCentral_(
      valorLinhaCentral_(row, columns, "fonte"),
    ) &&
    sourceKey.indexOf("conversation:") === 0 &&
    mode === "manual" &&
    status === "programado";
  const phone = normalizarTelefoneCentral_(
    valorLinhaCentral_(row, columns, "telefone"),
  );
  const lastInteractionAt = dataCentralValida_(
    valorLinhaCentral_(row, columns, "ultima interacao"),
  );
  const waitingReason = waitingConversion
    ? avaliarProgramacaoEsperaCentral_(
        {
          finalMessage: finalMessage,
          programFor: programFor,
          lastInteractionAt: lastInteractionAt,
        },
        dataCentralValida_(now) || new Date(),
        { allowOutsideWhatsappWindow: true },
      )
    : "";
  const birthdayManual = normalizarTextoCentral_(valorLinhaCentral_(row, columns, "proxima acao")) === "aniversario";
  if (birthdayManual) programFor = null;
  const careConversion = !birthdayManual && /^elegivel/.test(normalizarTextoCentral_(valorLinhaCentral_(row, columns, "elegibilidade da bruna"))) && sourceKey.indexOf("care:") === 0 && source === "jornada de cuidado" && mode === "manual" && safeSuggestion && Boolean(programFor) && !/lembrete|fechamento|confirmar profissional/i.test(String(valorLinhaCentral_(row, columns, "proxima acao")));
  const eligible =
    safeSuggestion &&
    Boolean(programFor) &&
    (
      registeredFollowUp || careConversion ||
      (
        waitingConversion &&
        waitingReason ===
          "Elegível após conferência da mensagem e do procedimento"
      )
    );

  return {
    rowNumber: rowNumber,
    sourceKey: sourceKey,
    planKey:
      sourceKey.indexOf("followup:") === 0
        ? sourceKey.slice("followup:".length)
        : "",
    finalMessage: finalMessage,
    programFor: programFor,
    phone: phone,
    messageId: waitingConversion
      ? sourceKey.slice("conversation:".length)
      : "",
    careConversion: careConversion,
    waitingConversion: waitingConversion,
    eligible: eligible,
  };
}

function coletarRetomadasMarcadasCentral_(sheet, now) {
  if (!sheet || sheet.getLastRow() < 2) return [];

  const headers = sheet
    .getRange(
      1,
      1,
      1,
      CENTRAL_ATENDIMENTO_HEADERS.length,
    )
    .getDisplayValues()[0];
  const columns = mapearCabecalhosCentral_(headers);
  const approvalColumn = columns["aprovar com a bruna"];

  if (approvalColumn === undefined) return [];

  const rows = sheet
    .getRange(
      2,
      1,
      sheet.getLastRow() - 1,
      CENTRAL_ATENDIMENTO_HEADERS.length,
    )
    .getValues();

  return rows.reduce(function (selected, row, index) {
    if (!valorCheckboxCentral_(row[approvalColumn])) {
      return selected;
    }
    selected.push(
      prepararAprovacaoRetomadaCentral_(
        row,
        index + 2,
        columns,
        now,
      ),
    );
    return selected;
  }, []);
}

function prepararCancelamentoRetomadaCentral_(row, rowNumber, columns) {
  const sourceKey = textoCentral_(
    valorLinhaCentral_(row, columns, "chave operacional"),
    300,
  );
  const source = normalizarTextoCentral_(
    valorLinhaCentral_(row, columns, "fonte"),
  );
  const status = normalizarTextoCentral_(
    valorLinhaCentral_(row, columns, "status operacional"),
  );
  const planKey = sourceKey.indexOf("followup:") === 0
    ? sourceKey.slice("followup:".length)
    : "";

  return {
    rowNumber: rowNumber,
    sourceKey: sourceKey,
    planKey: planKey,
    eligible:
      source === "retomada de marketing" &&
      Boolean(planKey) &&
      statusProgramavelRetomadaCentral_(status),
  };
}

function coletarCancelamentosMarcadosCentral_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];

  const headers = sheet
    .getRange(
      1,
      1,
      1,
      CENTRAL_ATENDIMENTO_HEADERS.length,
    )
    .getDisplayValues()[0];
  const columns = mapearCabecalhosCentral_(headers);
  const cancellationColumn = columns["cancelar retomada"];

  if (cancellationColumn === undefined) return [];

  const rows = sheet
    .getRange(
      2,
      1,
      sheet.getLastRow() - 1,
      CENTRAL_ATENDIMENTO_HEADERS.length,
    )
    .getValues();

  return rows.reduce(function (selected, row, index) {
    if (!valorCheckboxCentral_(row[cancellationColumn])) {
      return selected;
    }

    selected.push(
      prepararCancelamentoRetomadaCentral_(
        row,
        index + 2,
        columns,
      ),
    );
    return selected;
  }, []);
}

function listarItensPainelDecisoesCentral_(sheet, now) {
  if (!sheet || sheet.getLastRow() < 2) return [];

  const instant = dataCentralValida_(now) || new Date();
  const localDay = formatarDataCentral_(instant, "yyyy-MM-dd");
  const startToday = combinarDataHorarioCentral_(localDay, "00:00");
  const endToday = new Date(
    startToday.getTime() + 24 * 60 * 60 * 1000,
  );
  const futureLimit = new Date(
    endToday.getTime() + 7 * 24 * 60 * 60 * 1000,
  );
  const headers = sheet
    .getRange(
      1,
      1,
      1,
      CENTRAL_ATENDIMENTO_HEADERS.length,
    )
    .getDisplayValues()[0];
  const columns = mapearCabecalhosCentral_(headers);
  const rows = sheet
    .getRange(
      2,
      1,
      sheet.getLastRow() - 1,
      CENTRAL_ATENDIMENTO_HEADERS.length,
    )
    .getValues();

  return rows.reduce(function (items, row, index) {
    const rowNumber = index + 2;
    const sourceKey = textoCentral_(
      valorLinhaCentral_(row, columns, "chave operacional"),
      300,
    );
    const queue = textoCentral_(
      valorLinhaCentral_(row, columns, "fila"),
      120,
    );
    const normalizedQueue = normalizarTextoCentral_(queue);
    const status = textoCentral_(
      valorLinhaCentral_(row, columns, "status operacional"),
      100,
    );
    const normalizedStatus = normalizarTextoCentral_(status);
    const mode = textoCentral_(
      valorLinhaCentral_(row, columns, "modo"),
      80,
    );
    const normalizedMode = normalizarTextoCentral_(mode);
    const dueAt = dataCentralValida_(
      valorLinhaCentral_(row, columns, "agir ate"),
    );
    const automatic = normalizedMode === "automatico";
    const terminal =
      ["concluido", "cancelado"].includes(normalizedStatus) ||
      ["concluido recentemente", "cancelado recentemente"].includes(
        normalizedQueue,
      );
    const silentWithoutReview =
      normalizedQueue === "aguardando paciente" && !dueAt;
    const outsideFutureWindow =
      Boolean(dueAt) && dueAt.getTime() > futureLimit.getTime();

    if (
      !sourceKey ||
      terminal ||
      silentWithoutReview ||
      outsideFutureWindow
    ) {
      return items;
    }

    const approval = prepararAprovacaoRetomadaCentral_(
      row,
      rowNumber,
      columns,
      instant,
    );
    const cancellation = prepararCancelamentoRetomadaCentral_(
      row,
      rowNumber,
      columns,
    );
    const future = Boolean(dueAt) && dueAt.getTime() >= endToday.getTime();
    const manualToday = !automatic && !future;

    items.push({
      rowNumber: rowNumber,
      sourceKey: sourceKey,
      queue: queue,
      priority: textoCentral_(
        valorLinhaCentral_(row, columns, "prioridade"),
        80,
      ),
      dueAt: dueAt,
      name: textoCentral_(
        valorLinhaCentral_(row, columns, "paciente"),
        140,
      ),
      phone: normalizarTelefoneCentral_(
        valorLinhaCentral_(row, columns, "telefone"),
      ),
      nextAction: textoCentral_(
        valorLinhaCentral_(row, columns, "proxima acao"),
        260,
      ),
      finalMessage: textoCentral_(
        valorLinhaCentral_(row, columns, "mensagem final"),
        900,
      ),
      programFor: approval.careConversion ? approval.programFor : dataCentralValida_(
        valorLinhaCentral_(row, columns, "programar para"),
      ),
      context: textoCentral_(
        valorLinhaCentral_(row, columns, "contexto"),
        700,
      ),
      owner: textoCentral_(
        valorLinhaCentral_(row, columns, "responsavel"),
        100,
      ),
      status: status,
      source: textoCentral_(
        valorLinhaCentral_(row, columns, "fonte"),
        120,
      ),
      mode: mode,
      automatic: automatic,
      future: future,
      manualToday: manualToday,
      approvalAvailable: approval.eligible === true,
      cancellationAvailable: cancellation.eligible === true,
      dismissAvailable: (sourceKey.indexOf("care:") === 0 && typeof dispensaCuidadoPermitida_ === "function" && dispensaCuidadoPermitida_(valorLinhaCentral_(row, columns, "proxima acao"))) || cancellation.eligible === true,
      deferAvailable:
        normalizarTextoCentral_(valorLinhaCentral_(row, columns, "proxima acao")) !== "aniversario" &&
        !automatic &&
        !["concluido", "cancelado"].includes(normalizedStatus),
      approvalDecision: approval,
      cancellationDecision: cancellation,
    });
    return items;
  }, []);
}

function adiarItensCentralInterno_(sheet, now, selected) {
  const rowsToDefer = Array.isArray(selected) ? selected : [];
  if (!sheet || !rowsToDefer.length) {
    return {
      ok: true,
      selected: rowsToDefer.length,
      deferred: 0,
      skipped: 0,
      results: [],
    };
  }

  const instant = dataCentralValida_(now) || new Date();
  const maximumDay = formatarDataCentral_(new Date(
    instant.getTime() + 30 * 24 * 60 * 60 * 1000,
  ), "yyyy-MM-dd");
  const headers = sheet
    .getRange(
      1,
      1,
      1,
      CENTRAL_ATENDIMENTO_HEADERS.length,
    )
    .getDisplayValues()[0];
  const columns = mapearCabecalhosCentral_(headers);
  let deferred = 0;
  let skipped = 0;
  const results = [];

  rowsToDefer.forEach(function (item) {
    const rowNumber = Number(item && item.rowNumber || 0);
    const sourceKey = textoCentral_(item && item.sourceKey, 300);
    const deferUntil = dataCentralValida_(item && item.deferUntil);
    let reason = "";

    if (
      !Number.isInteger(rowNumber) ||
      rowNumber < 2 ||
      rowNumber > sheet.getLastRow()
    ) {
      reason = "item_not_found";
    }

    const row = reason
      ? null
      : sheet
          .getRange(
            rowNumber,
            1,
            1,
            CENTRAL_ATENDIMENTO_HEADERS.length,
          )
          .getValues()[0];
    const liveSourceKey = row
      ? textoCentral_(
          valorLinhaCentral_(row, columns, "chave operacional"),
          300,
        )
      : "";
    const liveMode = row
      ? normalizarTextoCentral_(
          valorLinhaCentral_(row, columns, "modo"),
        )
      : "";
    const liveStatus = row
      ? normalizarTextoCentral_(
          valorLinhaCentral_(row, columns, "status operacional"),
        )
      : "";

    if (!reason && (!sourceKey || sourceKey !== liveSourceKey)) {
      reason = "item_changed";
    }
    if (
      !reason &&
      (
        !deferUntil ||
        deferUntil.getTime() <= instant.getTime() ||
        formatarDataCentral_(deferUntil, "yyyy-MM-dd") > maximumDay
      )
    ) {
      reason = "invalid_defer_date";
    }
    if (!reason && liveMode === "automatico") {
      reason = "automatic_item_not_deferable";
    }
    if (
      !reason &&
      ["concluido", "cancelado"].includes(liveStatus)
    ) {
      reason = "item_not_eligible";
    }

    if (reason) {
      skipped += 1;
      results.push({
        rowNumber: rowNumber,
        ok: false,
        reason: reason,
      });
      return;
    }

    if (sourceKey.indexOf("care:") === 0 && typeof decidirCuidadoCentral_ === "function") {
      const persisted = decidirCuidadoCentral_(sheet.getParent(), { sourceKey: sourceKey, deferUntil: deferUntil }, "defer", instant);
      if (!persisted.ok) { skipped += 1; results.push({ rowNumber: rowNumber, ok: false, reason: persisted.reason }); return; }
    }

    sheet
      .getRange(rowNumber, columns["adiar ate"] + 1)
      .setValue(deferUntil);
    sheet
      .getRange(rowNumber, columns["agir ate"] + 1)
      .setValue(deferUntil);
    sheet
      .getRange(rowNumber, columns["status operacional"] + 1)
      .setValue("Suspenso");
    sheet
      .getRange(rowNumber, columns.fila + 1)
      .setValue("Aguardando paciente");
    sheet
      .getRange(rowNumber, columns.modo + 1)
      .setValue("Silêncio");
    sheet
      .getRange(rowNumber, columns.responsavel + 1)
      .setValue("Equipe");
    sheet
      .getRange(rowNumber, columns["aprovar com a bruna"] + 1)
      .setValue(false);
    sheet
      .getRange(rowNumber, columns["cancelar retomada"] + 1)
      .setValue(false);
    sheet
      .getRange(rowNumber, columns["ultima acao da equipe"] + 1)
      .setValue(instant);
    sheet
      .getRange(rowNumber, columns["observacao da equipe"] + 1)
      .setValue(
        "Revisão adiada pela equipe até " +
          formatarDataCentral_(deferUntil, "dd/MM/yyyy HH:mm") +
          ". Nenhuma mensagem foi enviada.",
      );

    deferred += 1;
    results.push({
      rowNumber: rowNumber,
      ok: true,
      reason: "",
    });
  });

  return {
    ok: skipped === 0,
    selected: rowsToDefer.length,
    deferred: deferred,
    skipped: skipped,
    results: results,
  };
}

function aprovarRetomadasMarcadasCentralInterno_(
  spreadsheet,
  sheet,
  now,
  selected,
) {
  const rows = selected || coletarRetomadasMarcadasCentral_(sheet);
  const headers = sheet
    .getRange(
      1,
      1,
      1,
      CENTRAL_ATENDIMENTO_HEADERS.length,
    )
    .getDisplayValues()[0];
  const columns = mapearCabecalhosCentral_(headers);
  let approved = 0;
  let skipped = 0;
  const results = [];

  rows.forEach(function (item) {
    let result = { ok: false, reason: "plan_not_eligible" };
    let planKey = item.planKey;
    let planReady = !item.waitingConversion;

    if (riscoTextoAmanda_(item.finalMessage)) {
      result = { ok: false, reason: "unsafe_message" };
    } else if (item.careConversion && item.eligible && typeof decidirCuidadoCentral_ === "function") {
      result = decidirCuidadoCentral_(spreadsheet, item, "approve", now);
    } else if (
      item.eligible &&
      typeof assinaturaAprovacaoRetomadaBot_ === "function" &&
      typeof aprovarPlanoRetomadaParaBot_ === "function"
    ) {
      if (item.waitingConversion) {
        const registered =
          typeof registrarPlanoManualRetomadaCentral_ === "function"
            ? registrarPlanoManualRetomadaCentral_(
                spreadsheet,
                {
                  phone: item.phone,
                  messageId: item.messageId,
                  suggestion: item.finalMessage,
                  scheduledAt: item.programFor,
                },
                now,
              )
            : { ok: false, reason: "approval_unavailable" };
        if (!registered.ok) {
          result = registered;
        } else {
          planKey = registered.planKey;
          planReady = true;
        }
      }

      if (planReady && planKey) {
        const token = assinaturaAprovacaoRetomadaBot_(planKey);
        result = token
          ? aprovarPlanoRetomadaParaBot_(
              spreadsheet,
              token,
              now,
              {
                suggestion: item.finalMessage,
                scheduledAt: item.programFor,
                origin: "Central de Atendimento",
              },
            )
          : { ok: false, reason: "approval_token_missing" };
      }
    }

    const note = result.ok
      ? "Retomada aprovada em lote para a Bruna em " +
        formatarDataCentral_(now, "yyyy-MM-dd") +
        "."
      : "Retomada não programada: " +
        rotuloFalhaAprovacaoCentral_(result.reason) +
        ".";

    sheet
      .getRange(
        item.rowNumber,
        columns["aprovar com a bruna"] + 1,
      )
      .setValue(false);
    sheet
      .getRange(
        item.rowNumber,
        columns["observacao da equipe"] + 1,
      )
      .setValue(note);
    sheet
      .getRange(
        item.rowNumber,
        columns["ultima acao da equipe"] + 1,
      )
      .setValue(now);

    if (result.ok) {
      sheet
        .getRange(item.rowNumber, columns.responsavel + 1)
        .setValue("Bruna/bot");
      sheet
        .getRange(item.rowNumber, columns.modo + 1)
        .setValue("Automático");
      approved += 1;
    } else {
      skipped += 1;
    }

    results.push({
      rowNumber: item.rowNumber,
      ok: result.ok === true,
      reason: result.reason || "",
    });
  });

  return {
    ok: skipped === 0,
    selected: rows.length,
    approved: approved,
    skipped: skipped,
    results: results,
  };
}

function cancelarRetomadasMarcadasCentralInterno_(
  spreadsheet,
  sheet,
  now,
  selected,
) {
  const rows = selected || coletarCancelamentosMarcadosCentral_(sheet);
  const headers = sheet
    .getRange(
      1,
      1,
      1,
      CENTRAL_ATENDIMENTO_HEADERS.length,
    )
    .getDisplayValues()[0];
  const columns = mapearCabecalhosCentral_(headers);
  let cancelled = 0;
  let skipped = 0;
  const results = [];

  rows.forEach(function (item) {
    let result = { ok: false, reason: "plan_not_eligible" };

    if (
      item.eligible &&
      item.planKey &&
      typeof assinaturaCancelamentoRetomadas_ === "function" &&
      typeof cancelarPlanoRetomadaPorToken_ === "function"
    ) {
      const token = assinaturaCancelamentoRetomadas_(item.planKey);
      result = token
        ? cancelarPlanoRetomadaPorToken_(spreadsheet, token, now)
        : { ok: false, reason: "cancellation_token_missing" };
    }

    const note = result.ok
      ? "Retomada cancelada pela equipe em " +
        formatarDataCentral_(now, "yyyy-MM-dd") +
        "."
      : "Retomada não cancelada: " +
        rotuloFalhaCancelamentoCentral_(result.reason) +
        ".";

    sheet
      .getRange(
        item.rowNumber,
        columns["cancelar retomada"] + 1,
      )
      .setValue(false);
    sheet
      .getRange(
        item.rowNumber,
        columns["observacao da equipe"] + 1,
      )
      .setValue(note);
    sheet
      .getRange(
        item.rowNumber,
        columns["ultima acao da equipe"] + 1,
      )
      .setValue(now);

    if (result.ok) {
      sheet
        .getRange(
          item.rowNumber,
          columns["status operacional"] + 1,
        )
        .setValue("Cancelado");
      sheet
        .getRange(item.rowNumber, columns.modo + 1)
        .setValue("Silêncio");
      cancelled += 1;
    } else {
      skipped += 1;
    }

    results.push({
      rowNumber: item.rowNumber,
      ok: result.ok === true,
      reason: result.reason || "",
    });
  });

  return {
    ok: skipped === 0,
    selected: rows.length,
    cancelled: cancelled,
    skipped: skipped,
    results: results,
  };
}

function rotuloFalhaCancelamentoCentral_(reason) {
  const labels = {
    plan_not_found: "plano não encontrado",
    plan_not_eligible: "item não elegível",
    cancellation_token_missing: "cancelamento indisponível",
  };
  return labels[reason] || "estado da conversa alterado";
}

function rotuloFalhaAprovacaoCentral_(reason) {
  const labels = {
    automation_disabled: "automação desligada",
    outside_send_window: "fora do horário permitido",
    invalid_schedule: "data ou horário inválido",
    schedule_must_be_future: "o horário precisa estar no futuro",
    unsafe_message: "mensagem final vazia ou insegura",
    plan_not_found: "plano não encontrado",
    plan_not_eligible: "item não elegível",
    missing_context: "contexto incompleto",
    approval_token_missing: "aprovação indisponível",
    approval_unavailable: "aprovação indisponível",
    whatsapp_window_closed: "janela atual do WhatsApp encerrada",
    conversation_changed: "a conversa mudou depois da programação",
    procedure_mismatch: "o procedimento da mensagem não confere com a conversa",
    followup_not_appropriate: "a retomada deixou de ser apropriada",
    sensitive_context: "contexto exige revisão humana",
  };
  return labels[reason] || "estado da conversa alterado";
}

function resolverCompromissoCentral_(
  eventId,
  now,
  spreadsheetOverride,
  resolutionReason,
) {
  if (!eventId) return { ok: false, error: "missing_event_id" };

  const spreadsheet = spreadsheetOverride || SpreadsheetApp.openById(
    CENTRAL_ATENDIMENTO_CONFIG.spreadsheetId,
  );
  const sheet = spreadsheet.getSheetByName(
    CENTRAL_ATENDIMENTO_CONFIG.commitmentsSheetName,
  );

  if (!sheet || sheet.getLastRow() < 2) {
    return { ok: false, error: "commitment_not_found" };
  }

  const values = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 9)
    .getValues();
  let resolved = 0;

  values.forEach(function (row, index) {
    if (
      textoCentral_(row[0], 180) !== eventId ||
      normalizarTextoCentral_(row[7]) !== "pendente"
    ) {
      return;
    }

    sheet.getRange(index + 2, 8).setValue("Resolvido");
    sheet.getRange(index + 2, 9).setValue(now);
    if (resolutionReason) {
      if (
        typeof sheet.getMaxColumns === "function" &&
        sheet.getMaxColumns() < 11 &&
        typeof sheet.insertColumnsAfter === "function"
      ) {
        sheet.insertColumnsAfter(
          sheet.getMaxColumns(),
          11 - sheet.getMaxColumns(),
        );
      }
      sheet.getRange(1, 11).setValue("Motivo da resolução");
      sheet.getRange(index + 2, 11).setValue(
        textoCentral_(resolutionReason, 300),
      );
    }
    resolved += 1;
  });

  return { ok: true, resolved: resolved };
}

function encerrarContatoComercialCentral_(spreadsheetOverride, input) {
  const spreadsheet = spreadsheetOverride || SpreadsheetApp.openById(
    CENTRAL_ATENDIMENTO_CONFIG.spreadsheetId,
  );
  const phone = normalizarTelefoneCentral_(input && input.phone);
  const eventId = textoCentral_(input && input.eventId, 180);
  const now = dataCentralValida_(input && input.now) || new Date();

  if (!phone) return { ok: false, error: "invalid_phone" };

  const cancelledFollowUps =
    typeof cancelarPlanosPendentesRetomadas_ === "function"
      ? cancelarPlanosPendentesRetomadas_(spreadsheet, phone, now)
      : 0;
  const archiveResult =
    typeof arquivarContatoNaoLead_ === "function"
      ? arquivarContatoNaoLead_(spreadsheet, {
          phone: phone,
          professional: "commercial",
          reason: "Contato comercial/marketing confirmado pela Central de Atendimento",
          eventId: eventId,
          at: now,
        })
      : { archivedLeadRows: 0 };

  return {
    ok: true,
    phone: phone,
    cancelledFollowUps: cancelledFollowUps,
    archivedLeadRows: Number(archiveResult.archivedLeadRows || 0),
  };
}

function escreverCentralAtendimento_(sheet, items, now) {
  garantirDimensoesCentral_(sheet, items.length + 1);
  const structureReady = estruturaCentralPronta_(sheet);
  const existingFilter = sheet.getFilter();
  if (existingFilter) existingFilter.remove();

  if (!structureReady) {
    sheet
      .getRange(
        1,
        1,
        sheet.getMaxRows(),
        CENTRAL_ATENDIMENTO_HEADERS.length,
      )
      .clearDataValidations();
    sheet
      .getRange(1, 1, 1, CENTRAL_ATENDIMENTO_HEADERS.length)
      .clearNote();
  }

  sheet.clearContents();
  sheet
    .getRange(
      1,
      1,
      1,
      CENTRAL_ATENDIMENTO_HEADERS.length,
    )
    .setValues([Array.from(CENTRAL_ATENDIMENTO_HEADERS)]);

  if (items.length) {
    const rows = items.map(function (item) {
      return [
        item.queue,
        item.priority.label,
        item.dueAt || "",
        item.name || "Não informado",
        item.phone ? "Abrir conversa" : "",
        item.nextAction,
        item.finalMessage,
        item.programFor || "",
        item.approvalBrunaEligible
          ? item.approveBruna === true
          : "",
        item.cancelFollowUpEligible
          ? item.cancelFollowUp === true
          : "",
        item.brunaEligibilityReason,
        item.suggestion,
        item.context,
        normalizarResponsavelCentral_(item.owner),
        item.status,
        item.deferUntil || "",
        item.teamNote,
        item.lastInteractionAt || "",
        rotuloRelacionamentoCentral_(item.relationship),
        item.origin,
        item.mode,
        item.lastTeamActionAt || "",
        now,
        item.source,
        item.sourceKey,
        item.phone,
      ];
    });

    sheet
      .getRange(
        2,
        1,
        rows.length,
        CENTRAL_ATENDIMENTO_HEADERS.length,
      )
      .setValues(rows);

    aplicarLinksWhatsappCentral_(sheet, items);
  }

  if (structureReady) {
    const filterRows = Math.max(items.length + 1, 2);
    sheet
      .getRange(
        1,
        1,
        filterRows,
        CENTRAL_ATENDIMENTO_HEADERS.length,
      )
      .createFilter();
  } else {
    formatarCentralAtendimento_(sheet, items.length);
  }

  configurarDecisoesRetomadasCentral_(sheet, items);
  if (typeof sinalizarConferenciaArquivo_ === "function") {
    try { sinalizarConferenciaArquivo_(sheet); }
    catch (_) { console.warn("archive_check_display_unavailable"); }
  }
}

function aplicarLinksWhatsappCentral_(sheet, items) {
  if (
    !sheet ||
    !items ||
    !items.length ||
    typeof SpreadsheetApp === "undefined" ||
    typeof SpreadsheetApp.newRichTextValue !== "function"
  ) {
    return;
  }

  const columns = mapearCabecalhosCentral_(
    Array.from(CENTRAL_ATENDIMENTO_HEADERS),
  );
  const linkColumn = columns["abrir whatsapp"];
  if (linkColumn === undefined) return;

  const richTexts = items.map(function (item) {
    const digits = String(item.phone || "").replace(/\D/g, "");
    const builder = SpreadsheetApp.newRichTextValue();
    if (!digits) return [builder.setText("").build()];
    return [
      builder
        .setText("Abrir conversa")
        .setLinkUrl("https://wa.me/" + digits)
        .build(),
    ];
  });

  const range = sheet.getRange(
    2,
    linkColumn + 1,
    richTexts.length,
    1,
  );
  if (typeof range.setRichTextValues === "function") {
    range.setRichTextValues(richTexts);
  }
}

function configurarDecisoesRetomadasCentral_(sheet, items) {
  const headers = mapearCabecalhosCentral_(
    Array.from(CENTRAL_ATENDIMENTO_HEADERS),
  );
  const approvalColumn = headers["aprovar com a bruna"];
  const cancellationColumn = headers["cancelar retomada"];
  if (
    approvalColumn === undefined ||
    cancellationColumn === undefined
  ) {
    return;
  }

  const approvalSheetColumn = approvalColumn + 1;
  const cancellationSheetColumn = cancellationColumn + 1;
  const validationRows = Math.max(
    CENTRAL_ATENDIMENTO_CONFIG.maximumRows,
    (items || []).length + 1,
  );
  sheet.showColumns(approvalSheetColumn, 2);
  sheet
    .getRange(2, approvalSheetColumn, validationRows - 1, 2)
    .clearDataValidations();

  const approvalRanges = [];
  const cancellationRanges = [];
  (items || []).forEach(function (item, index) {
    if (item.approvalBrunaEligible) {
      approvalRanges.push(
        sheet
          .getRange(index + 2, approvalSheetColumn)
          .getA1Notation(),
      );
    }
    if (item.cancelFollowUpEligible) {
      cancellationRanges.push(
        sheet
          .getRange(index + 2, cancellationSheetColumn)
          .getA1Notation(),
      );
    }
  });

  if (approvalRanges.length) {
    sheet.getRangeList(approvalRanges).insertCheckboxes();
  }
  if (cancellationRanges.length) {
    sheet.getRangeList(cancellationRanges).insertCheckboxes();
  }
}

function estruturaCentralPronta_(sheet) {
  if (
    !sheet ||
    sheet.getMaxColumns() <
      CENTRAL_ATENDIMENTO_HEADERS.length
  ) {
    return false;
  }

  const headers = sheet
    .getRange(
      1,
      1,
      1,
      CENTRAL_ATENDIMENTO_HEADERS.length,
    )
    .getDisplayValues()[0];

  const headersReady = CENTRAL_ATENDIMENTO_HEADERS.every(function (
    header,
    index,
  ) {
    return headers[index] === header;
  });

  if (!headersReady) return false;

  const layoutMarkerColumn =
    CENTRAL_ATENDIMENTO_HEADERS.indexOf("Fonte") + 1;
  return sheet
    .getRange(1, layoutMarkerColumn)
    .getNote() === CENTRAL_ATENDIMENTO_CONFIG.layoutVersion;
}

function formatarCentralAtendimento_(sheet, itemCount) {
  const columnCount = CENTRAL_ATENDIMENTO_HEADERS.length;
  const columns = mapearCabecalhosCentral_(
    Array.from(CENTRAL_ATENDIMENTO_HEADERS),
  );
  const validationRows = Math.max(
    CENTRAL_ATENDIMENTO_CONFIG.maximumRows,
    itemCount + 1,
  );
  const dataRows = Math.max(itemCount, 1);
  const visibleColumnCount = columns.fonte;

  sheet.setFrozenRows(1);
  if (typeof sheet.setFrozenColumns === "function") {
    sheet.setFrozenColumns(5);
  }
  sheet.showColumns(1, columnCount);
  sheet
    .getRange(1, 1, 1, columnCount)
    .setBackground("#356854")
    .setFontColor("#ffffff")
    .setFontWeight("bold")
    .setVerticalAlignment("middle")
    .setWrap(true);
  sheet.setRowHeight(1, 38);

  sheet
    .getRange(2, 1, dataRows, columnCount)
    .setBackground("#ffffff")
    .setVerticalAlignment("top");
  if (typeof sheet.setRowHeights === "function") {
    sheet.setRowHeights(2, dataRows, 72);
  }

  [
    "agir ate",
    "programar para",
    "adiar ate",
    "ultima interacao",
    "ultima acao da equipe",
    "atualizado em",
  ].forEach(function (header) {
    sheet
      .getRange(2, columns[header] + 1, dataRows, 1)
      .setNumberFormat("dd/mm/yyyy hh:mm");
  });
  [
    "proxima acao",
    "mensagem final",
    "elegibilidade da bruna",
    "resposta sugerida",
    "contexto",
    "observacao da equipe",
  ].forEach(function (header) {
    sheet
      .getRange(2, columns[header] + 1, dataRows, 1)
      .setWrap(true);
  });

  sheet
    .getRange(
      2,
      columns.responsavel + 1,
      validationRows - 1,
      1,
    )
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(
          ["Bruna/bot", "Amanda", "Daniel", "Equipe", "Amanda/equipe"],
          true,
        )
        .setAllowInvalid(false)
        .build(),
    );
  sheet
    .getRange(
      2,
      columns.modo + 1,
      validationRows - 1,
      1,
    )
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(
          ["Automático", "Manual", "Silêncio"],
          true,
        )
        .setAllowInvalid(false)
        .build(),
    );
  sheet
    .getRange(
      2,
      columns["status operacional"] + 1,
      validationRows - 1,
      1,
    )
    .setDataValidation(
      SpreadsheetApp.newDataValidation()
        .requireValueInList(
          [
            "Aberto",
            "Programado",
            "Em andamento",
            "Aguardando paciente",
            "Programar retomada com a Bruna",
            "Concluído",
            "Cancelado",
            "Falha — revisar",
            "Encerrar — comercial/não paciente",
            "Suspenso",
          ],
          true,
        )
        .setAllowInvalid(false)
        .build(),
    );

  const widths = [
    160, 85, 140, 175, 115, 220, 360, 145, 125, 130,
    215, 300, 300, 115, 145, 145, 235, 145, 155, 130,
    95, 145, 145, 150, 220, 135,
  ];
  widths.forEach(function (width, index) {
    sheet.setColumnWidth(index + 1, width);
  });
  sheet
    .getRange(
      2,
      columns["mensagem final"] + 1,
      validationRows - 1,
      2,
    )
    .setBackground("#fff2cc");
  sheet
    .getRange(
      2,
      columns["aprovar com a bruna"] + 1,
      validationRows - 1,
      1,
    )
    .setBackground("#d9ead3")
    .setHorizontalAlignment("center");
  sheet
    .getRange(
      2,
      columns["cancelar retomada"] + 1,
      validationRows - 1,
      1,
    )
    .setBackground("#f4cccc")
    .setHorizontalAlignment("center");
  sheet
    .getRange(
      2,
      columns.responsavel + 1,
      validationRows - 1,
      4,
    )
    .setBackground("#fff8e1");
  sheet.hideColumns(columns.fonte + 1, 3);
  sheet
    .getRange(1, columns.fila + 1)
    .setNote(
      "As filas ativas ficam no topo. Retomadas enviadas ou canceladas descem para o histórico recente e desaparecem após 24 horas.",
    );
  sheet
    .getRange(1, columns["agir ate"] + 1)
    .setNote(
      "Limite para a equipe agir ou revisar a linha. Não programa envio. Para a Bruna enviar, use Programar para.",
    );
  sheet
    .getRange(1, columns["mensagem final"] + 1)
    .setNote(
      "Edite aqui o texto exato que a Bruna deverá enviar. A edição é preservada nas atualizações da Central.",
    );
  sheet
    .getRange(1, columns.fonte + 1)
    .setNote(CENTRAL_ATENDIMENTO_CONFIG.layoutVersion);
  sheet
    .getRange(1, columns["programar para"] + 1)
    .setNote(
      "Data e hora exatas do envio pela Bruna. Use um horário futuro entre 09:00 e 18:59 e ainda dentro da janela do WhatsApp. O envio será revalidado.",
    );
  sheet
    .getRange(1, columns["aprovar com a bruna"] + 1)
    .setNote(
      "Ao marcar, a Central sugere em Programar para a próxima faixa com maior chance observada de resposta, respeitando a janela do WhatsApp. Revise ou ajuste o horário e depois use Central LIV > Processar decisões marcadas. Marcar a caixa sozinho não envia mensagem.",
    );
  sheet
    .getRange(1, columns["cancelar retomada"] + 1)
    .setNote(
      "Cancela somente esta retomada, sem marcar Nunca retomar. A próxima atualização automática processa a decisão e move a linha para Cancelado recentemente, com destaque reduzido; para aplicar na hora, use Central LIV > Processar decisões marcadas.",
    );
  sheet
    .getRange(1, columns["adiar ate"] + 1)
    .setNote(
      "Adia a revisão pela equipe e não envia mensagem. Para envio pela Bruna, use Programar para.",
    );

  const filterRows = Math.max(itemCount + 1, 2);
  sheet
    .getRange(1, 1, filterRows, columnCount)
    .createFilter();

  const rules = [
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(
        '=OR($A2="Pendência vencida",$O2="Falha — revisar",AND($C2<>"",$C2<NOW(),OR($O2="Aberto",$O2="Programado",$O2="Em andamento")))',
      )
      .setBackground("#f4cccc")
      .setFontColor("#990000")
      .setRanges([
        sheet.getRange(
          2,
          1,
          validationRows - 1,
          visibleColumnCount,
        ),
      ])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(
        '=AND($C2<>"",$C2>=NOW(),$C2<=NOW()+1,$X2="Retomada de marketing",$U2="Manual",$O2="Programado")',
      )
      .setBackground("#d9d2e9")
      .setFontColor("#351c75")
      .setRanges([
        sheet.getRange(
          2,
          1,
          validationRows - 1,
          visibleColumnCount,
        ),
      ])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$A2="Resposta agora"')
      .setBackground("#fce5cd")
      .setFontColor("#783f04")
      .setRanges([
        sheet.getRange(
          2,
          1,
          validationRows - 1,
          visibleColumnCount,
        ),
      ])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$A2="Ação manual hoje"')
      .setBackground("#fff2cc")
      .setFontColor("#7f6000")
      .setRanges([
        sheet.getRange(
          2,
          1,
          validationRows - 1,
          visibleColumnCount,
        ),
      ])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$A2="Automático hoje"')
      .setBackground("#d9ead3")
      .setFontColor("#274e13")
      .setRanges([
        sheet.getRange(
          2,
          1,
          validationRows - 1,
          visibleColumnCount,
        ),
      ])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$A2="Aguardando paciente"')
      .setBackground("#eeeeee")
      .setFontColor("#666666")
      .setRanges([
        sheet.getRange(
          2,
          1,
          validationRows - 1,
          visibleColumnCount,
        ),
      ])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$A2="Concluído recentemente"')
      .setBackground("#e2f0d9")
      .setFontColor("#38761d")
      .setRanges([
        sheet.getRange(
          2,
          1,
          validationRows - 1,
          visibleColumnCount,
        ),
      ])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$A2="Cancelado recentemente"')
      .setBackground("#f3f3f3")
      .setFontColor("#777777")
      .setRanges([
        sheet.getRange(
          2,
          1,
          validationRows - 1,
          visibleColumnCount,
        ),
      ])
      .build(),
    SpreadsheetApp.newConditionalFormatRule()
      .whenTextEqualTo("Concluído")
      .setBackground("#d9ead3")
      .setFontColor("#274e13")
      .setRanges([
        sheet.getRange(
          2,
          columns["status operacional"] + 1,
          validationRows - 1,
          1,
        ),
      ])
      .build(),
  ];
  sheet.setConditionalFormatRules(rules);
}

function obterOuCriarPlanilhaCentral_(spreadsheet) {
  let sheet = spreadsheet.getSheetByName(
    CENTRAL_ATENDIMENTO_CONFIG.sheetName,
  );

  if (!sheet) {
    sheet = spreadsheet.insertSheet(
      CENTRAL_ATENDIMENTO_CONFIG.sheetName,
      0,
    );
  }

  garantirDimensoesCentral_(sheet);
  return sheet;
}

function garantirDimensoesCentral_(sheet, requiredRows) {
  const missingColumns =
    CENTRAL_ATENDIMENTO_HEADERS.length -
    sheet.getMaxColumns();
  if (missingColumns > 0) {
    sheet.insertColumnsAfter(
      sheet.getMaxColumns(),
      missingColumns,
    );
  }

  const targetRows = Math.max(
    CENTRAL_ATENDIMENTO_CONFIG.maximumRows + 1,
    Number(requiredRows || 0),
  );
  const missingRows = targetRows - sheet.getMaxRows();
  if (missingRows > 0) {
    sheet.insertRowsAfter(sheet.getMaxRows(), missingRows);
  }
}

function existeGatilhoCentralAtendimento_(handler) {
  return ScriptApp.getProjectTriggers().some(function (trigger) {
    return trigger.getHandlerFunction() === handler;
  });
}

function removerGatilhosCentralAtendimento_(handler) {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (trigger.getHandlerFunction() === handler) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
}

function prioridadeCentralPorFila_(queue) {
  const priorities = {
    "Pendência vencida": { rank: 0, label: "Crítica" },
    "Resposta agora": { rank: 1, label: "Alta" },
    "Revisão técnica": { rank: 2, label: "Alta" },
    "Ação manual hoje": { rank: 2, label: "Alta" },
    "Automático hoje": { rank: 3, label: "Normal" },
    "Consultas e cuidados": { rank: 4, label: "Normal" },
    "Aguardando paciente": { rank: 6, label: "Baixa" },
    "Concluído recentemente": { rank: 7, label: "Resolvida" },
    "Cancelado recentemente": { rank: 8, label: "Arquivada" },
  };
  return priorities[queue] || { rank: 5, label: "Normal" };
}

function compararItensCentral_(left, right) {
  const rankDifference =
    left.priority.rank - right.priority.rank;
  if (rankDifference) return rankDifference;

  if (left.priority.rank >= 7) {
    const leftAction = left.lastTeamActionAt
      ? left.lastTeamActionAt.getTime()
      : 0;
    const rightAction = right.lastTeamActionAt
      ? right.lastTeamActionAt.getTime()
      : 0;
    if (leftAction !== rightAction) {
      return rightAction - leftAction;
    }
  }

  const leftDue = left.dueAt
    ? left.dueAt.getTime()
    : Number.MAX_SAFE_INTEGER;
  const rightDue = right.dueAt
    ? right.dueAt.getTime()
    : Number.MAX_SAFE_INTEGER;
  if (leftDue !== rightDue) return leftDue - rightDue;

  return String(left.name || left.phone).localeCompare(
    String(right.name || right.phone),
    "pt-BR",
  );
}

function sugerirRespostaCentral_(
  message,
  name,
  relationship,
) {
  const normalized = normalizarTextoCentral_(message);
  const firstName =
    textoCentral_(name, 120).split(/\s+/)[0] || "";
  const greeting = firstName ? "Oi, " + firstName + "! " : "Olá! ";

  const withoutMiniLifting = normalized.replace(
    /\bmini\s*lifting\b/g,
    " ",
  );
  if (
    /\bmini\s*lifting\b/.test(normalized) &&
    /\blifting\b/.test(withoutMiniLifting) &&
    /\b(?:diferenca|diferenciam|qual|comparar|comparacao|ambos|cada um|versus|vs)\b/.test(
      normalized,
    )
  ) {
    const opening = firstName
      ? "Claro, " + firstName + "."
      : "Claro.";
    return opening +
      " A principal diferença está na extensão do tratamento. O minilifting costuma ser considerado quando as alterações são mais localizadas e a anatomia permite uma abordagem de menor extensão. O lifting facial possibilita um planejamento mais amplo, podendo envolver bochechas, contorno da mandíbula, terço inferior do rosto e, conforme o caso, o pescoço.\n\n" +
      "A melhor opção não é definida apenas pelo nome da cirurgia, mas pelo que a Dra. Amanda identifica durante a avaliação. Quer que eu te explique como essa escolha é feita na consulta?";
  }

  if (
    /valor|preco|quanto custa|orcamento|pagamento/.test(
      normalized,
    )
  ) {
    return greeting +
      "Obrigada pela pergunta. Vou confirmar a faixa atual e as condições de pagamento para te responder com clareza.";
  }

  if (
    /horario|agenda|disponibilidade|dia|data/.test(
      normalized,
    )
  ) {
    return greeting +
      "Claro. Vou consultar os horários disponíveis e já te envio as opções mais adequadas.";
  }

  if (relacionamentoExigeHumanoCentral_(relationship)) {
    return greeting +
      "Obrigada por nos avisar. Vou conferir seu histórico e essa informação com a equipe para dar continuidade com segurança.";
  }

  return "SEM SUGESTÃO PRONTA — leia o histórico completo antes de responder e trate exatamente a dúvida atual. Se ainda houver ambiguidade, peça uma única explicação específica à paciente.";
}

function mensagemExigeRespostaCentral_(message) {
  const normalized = normalizarTextoCentral_(message);

  if (!normalized) return false;

  if (mensagemInicialAutomatizadaCentral_(normalized)) {
    return false;
  }

  if (mensagemEncerramentoCentral_(normalized)) {
    return false;
  }

  if (mensagemIndicaPausaPacienteCentral_(normalized)) {
    return false;
  }

  if (mensagemComercialNaoPacienteCentral_(normalized)) {
    return false;
  }

  return true;
}

function mensagemIndicaPausaPacienteCentral_(message) {
  const normalized = normalizarTextoCentral_(message);
  if (!normalized) return false;

  return /(?:vou|irei|preciso) (?:falar|conversar) com (?:(?:meu|minha) (?:espos[oa]|marido|mulher|familia|filh[oa]|mae|pai|companheir[oa])|(?:a|o) (?:familia|espos[oa]|marido|mulher))|(?:vou|preciso) (?:pensar|avaliar|ver com calma)|(?:entro|entrarei|retorno|retornarei|chamo|falarei|procuro|procurarei) (?:em contato|depois|mais tarde|voces|quando)|(?:te|lhes?) (?:chamo|aviso|procuro)|mais pra frente|quando (?:eu )?(?:decidir|puder|conseguir)/.test(
    normalized,
  );
}

function mensagemInicialAutomatizadaCentral_(normalized) {
  return (
    /\bref\.?\s*[a-z0-9-]{5,}/.test(normalized) &&
    /quero saber|gostaria de saber|gostaria de agendar|consultar disponibilidade/.test(
      normalized,
    )
  );
}

function mensagemEncerramentoCentral_(normalized) {
  const compact = normalized
    .replace(/[!.,;:()[\]{}'"`~_\-\/\\]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (
    /^(?:ok|okay|certo|perfeito|entendi|combinado|beleza|show|legal|otimo|excelente|que maravilha|valeu|agradeco|muito obrigad[oa]+|obrigad[oa]+|brigad[oa]+)(?:\s+(?:viu|mesmo|pela ajuda|pelo retorno|por tudo|obrigad[oa]+|brigad[oa]+))*$/.test(
      compact,
    )
  ) {
    return true;
  }

  return /^[\u{1F300}-\u{1FAFF}\u2600-\u27BF\s]+$/u.test(
    compact,
  );
}

function mensagemComercialNaoPacienteCentral_(normalized) {
  const text = normalizarTextoCentral_(normalized);
  return [
    /(?:proposta|contato) (?:comercial|de parceria)/,
    /(?:propor|fazer) (?:uma )?parceria/,
    /(?:gostaria|queria|venho) (?:de )?(?:apresentar|oferecer) (?:nossos?|meus?) (?:servicos?|produtos?|solucoes?)/,
    /(?:estamos|estou) com (?:uma )?oferta especial/,
    /(?:somos|falo da) (?:uma )?(?:empresa|agencia|fornecedor|representante)/,
    /servico de (?:marketing|trafego|divulgacao)/,
    /(?:gestao de trafego|social media|marketing digital|seo|criacao de sites?)/,
    /apresentar (?:uma )?(?:proposta|solucao comercial)/,
    /parceria comercial/,
    /aumentar (?:seus|os) (?:clientes|agendamentos|resultados)/,
    /(?:gestao|otimizacao) (?:e (?:gestao|otimizacao) )?d[oa] (?:perfil da empresa|google meu negocio|google business profile)/,
    /(?:perfil da empresa no google|google meu negocio|google business profile)/,
    /(?:google|google maps).{0,90}(?:visibilidade|posicionamento|captacao|atrair|conquistar).{0,55}(?:clientes|pacientes|agendamentos)/,
    /(?:visibilidade|posicionamento|captacao|atrair|conquistar).{0,55}(?:clientes|pacientes|agendamentos).{0,90}(?:google|google maps|buscas)/,
    /(?:sou|somos) fundador(?:a|es)? d[oa].{0,120}(?:temos paciente buscando|pagina de agendamento|portal)/,
    /temos paciente buscando.{0,120}(?:enviar|mandar|compartilhar) (?:a )?pagina de agendamento/,
    /presenca digital.{0,160}(?:novos? pacientes?|pacientes? pelo google)/,
    /(?:novos? pacientes?|pacientes? pelo google).{0,160}(?:presenca digital|google)/,
    /(?:publipost|permuta|patrocinio|parceria (?:paga|comercial|de divulgacao))/,
    /(?:maquininha|maquina) de cartao/,
    /(?:trabalho|represento|atuo) com (?:seguros?|planos? de saude)/,
    /(?:quero|gostaria|posso) (?:de )?(?:vender|oferecer|apresentar) (?:um )?(?:seguro|plano de saude)/,
    /(?:procuro|busco|quero|gostaria de) (?:uma )?(?:vaga|emprego|oportunidade de trabalho)/,
    /(?:estao|tem|ha) (?:com )?(?:vaga|vagas|contratando)/,
    /(?:posso|gostaria de|quero) (?:enviar|mandar|encaminhar) (?:meu )?curriculo/,
    /curriculo.{0,60}(?:vaga|emprego|trabalho|contratacao)/,
  ].some(function (pattern) {
    return pattern.test(text);
  });
}

function proximaAcaoRespostaCentral_(message) {
  const normalized = normalizarTextoCentral_(message);

  if (/valor|preco|quanto custa|orcamento/.test(normalized)) {
    return "Confirmar faixa de valor e responder";
  }
  if (/horario|agenda|disponibilidade|dia|data/.test(normalized)) {
    return "Consultar agenda e oferecer horários válidos";
  }
  if (/hospital|exame|laudo|document/.test(normalized)) {
    return "Conferir informação com a equipe e responder";
  }
  return "Responder diretamente à última mensagem";
}

function prazoRespostaCentral_(messageDate) {
  const base = new Date(
    messageDate.getTime() + 20 * 60 * 1000,
  );
  const hour = Number(
    formatarDataCentral_(base, "H"),
  );

  if (hour >= 9 && hour < 19) return base;

  const localDate = formatarDataCentral_(
    base,
    "yyyy-MM-dd",
  );
  if (hour < 9) {
    return new Date(localDate + "T09:00:00-03:00");
  }

  const next = new Date(base.getTime() + 24 * 60 * 60 * 1000);
  return new Date(
    formatarDataCentral_(next, "yyyy-MM-dd") +
      "T09:00:00-03:00",
  );
}

function relacionamentoExigeHumanoCentral_(relationship) {
  return [
    "appointment_scheduled",
    "consultation_completed",
    "surgical_planning",
    "active_postop",
  ].includes(relationship);
}

function relacionamentoPermiteRetomadaMarketingCentral_(
  relationship,
) {
  return ["new_lead", "engaged_lead", "unknown"].includes(
    relationship || "unknown",
  );
}

function relacionamentoLeadCentral_(status) {
  const normalized = normalizarTextoCentral_(status);
  if (/qualificad|agend|interessad/.test(normalized)) {
    return "engaged_lead";
  }
  return "new_lead";
}

function relacionamentoConsultaCentral_(
  status,
  completedAt,
  now,
) {
  const normalized = normalizarTextoCentral_(status);
  if (/agendada|confirmada/.test(normalized)) {
    return "appointment_scheduled";
  }
  if (/realizada/.test(normalized)) {
    if (
      completedAt &&
      now.getTime() - completedAt.getTime() <=
        45 * 24 * 60 * 60 * 1000
    ) {
      return "consultation_completed";
    }
    return "former_patient";
  }
  return "known_patient";
}

function rotuloRelacionamentoCentral_(relationship) {
  const labels = {
    new_lead: "Lead novo",
    engaged_lead: "Lead engajado",
    appointment_scheduled: "Consulta agendada",
    consultation_completed: "Consulta recente",
    surgical_planning: "Planejamento cirúrgico",
    active_postop: "Pós-operatório ativo",
    former_patient: "Paciente antigo",
    known_patient: "Paciente conhecido",
    unknown: "Não identificado",
  };
  return labels[relationship] || labels.unknown;
}

function combinarDataHorarioCentral_(dateValue, timeValue) {
  const date = dataCentralValida_(dateValue);
  if (!date) return null;

  let hours = 9;
  let minutes = 0;

  if (timeValue instanceof Date) {
    hours = Number(formatarDataCentral_(timeValue, "H"));
    minutes = Number(formatarDataCentral_(timeValue, "m"));
  } else {
    const match = String(timeValue || "").match(
      /(?:^|\D)(\d{1,2}):(\d{2})(?:\D|$)/,
    );
    if (match) {
      hours = Number(match[1]);
      minutes = Number(match[2]);
    }
  }

  const localDate = formatarDataCentral_(
    date,
    "yyyy-MM-dd",
  );
  return new Date(
    localDate +
      "T" +
      String(hours).padStart(2, "0") +
      ":" +
      String(minutes).padStart(2, "0") +
      ":00-03:00",
  );
}

function mapearCabecalhosCentral_(headers) {
  return headers.reduce(function (result, header, index) {
    const normalized = normalizarTextoCentral_(header)
      .replace(/[()/.]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (normalized) result[normalized] = index;
    return result;
  }, {});
}

function valorLinhaCentral_(row, columns, header) {
  const normalized = normalizarTextoCentral_(header)
    .replace(/[()/.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const index = columns[normalized];
  return index === undefined ? "" : row[index];
}

function valorCheckboxCentral_(value) {
  if (value === true) return true;
  return ["true", "sim", "1", "yes"].includes(
    normalizarTextoCentral_(value),
  );
}

function normalizarTelefoneCentral_(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) return "";
  return "+" + digits;
}

function normalizarTextoCentral_(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizarResponsavelCentral_(value) {
  const original = textoCentral_(value, 80);
  const normalized = normalizarTextoCentral_(original);

  if (!normalized) return "Equipe";
  if (normalized.includes("bruna")) return "Bruna/bot";
  if (
    normalized.includes("amanda") &&
    normalized.includes("equipe")
  ) {
    return "Amanda/equipe";
  }
  if (normalized === "amanda") return "Amanda";
  if (normalized === "daniel") return "Daniel";
  if (normalized.includes("equipe")) return "Equipe";
  return "Equipe";
}

function textoCentral_(value, limit) {
  return Array.from(String(value || "").trim())
    .slice(0, limit || 500)
    .join("");
}

function dataCentralValida_(value) {
  if (!value) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    const isoLocalDate = trimmed.match(
      /^(\d{4})-(\d{2})-(\d{2})$/,
    );
    if (isoLocalDate) {
      return new Date(
        Number(isoLocalDate[1]),
        Number(isoLocalDate[2]) - 1,
        Number(isoLocalDate[3]),
        0,
        0,
        0,
        0,
      );
    }
    const brazilian = trimmed.match(
      /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[,\s]+(\d{1,2}):(\d{2}))?$/,
    );
    if (brazilian) {
      return new Date(
        Number(brazilian[3]),
        Number(brazilian[2]) - 1,
        Number(brazilian[1]),
        Number(brazilian[4] || 0),
        Number(brazilian[5] || 0),
        0,
        0,
      );
    }
  }
  const date = value instanceof Date
    ? new Date(value.getTime())
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatarDataCentral_(date, format) {
  return Utilities.formatDate(
    date,
    CENTRAL_ATENDIMENTO_CONFIG.timezone,
    format,
  );
}

// Read-only. A matching reply is evidence for review, never authority to close or send.
function linhasAuditoriaAmanda_(ss, name, required) {
  const sheet = ss.getSheetByName(name);
  if (!sheet) throw new Error("missing_sheet");
  const table = sheet.getDataRange().getValues();
  const headers = table.shift().map(String);
  if (required.some(key => headers.indexOf(key) < 0 || headers.indexOf(key) !== headers.lastIndexOf(key))) {
    throw new Error("ambiguous_schema");
  }
  return table.map((row, i) => {
    const data = { line: i + 2 };
    required.forEach(key => { data[key] = row[headers.indexOf(key)]; });
    return data;
  });
}

function conferirRespostaAmanda_(item, crm, ledger, archive) {
  const review = "Conferir vínculo ou contexto antes de agir.";
  const phone = normalizarTelefoneCentral_(item["Telefone"]);
  const matches = crm.filter(r => phone && normalizarTelefoneCentral_(r["Telefone (E.164)"]) === phone);
  if (matches.length !== 1 || matches[0].Profissional !== "amanda") return review;
  const id = matches[0]["Opportunity ID"];
  if (!id || crm.filter(r => r["Opportunity ID"] === id).length !== 1 ||
      !String(item["Chave operacional"]).startsWith("crm:" + id + ":")) return review;
  const rows = ledger.filter(r => normalizarTelefoneCentral_(r.Telefone) === phone);
  const inbound = rows.filter(r => r["Direção"] === "IN" && r["Opportunity ID"] === id && r.Profissional === "amanda")
    .map(r => dataCentralValida_(r["Data e hora"])).filter(Boolean);
  if (!inbound.length) return review;
  const start = Math.max(...inbound.map(Number));
  const repeated = r => r.direction === "IN" && r.messageId && rows.some(row =>
    row["Direção"] === "IN" && row["Message ID"] === r.messageId &&
    row["Opportunity ID"] === id && row.Profissional === "amanda" &&
    +dataCentralValida_(row["Data e hora"]) === start &&
    Math.abs(+dataCentralValida_(r.at) - start) <= 1);
  // The archive writes a pre-send snapshot without a timestamp. Only its
  // matching provider acceptance can account for it. Neither proves delivery.
  const history = archive.filter(r => normalizarTelefoneCentral_(r.phone) === phone);
  const prepared = history.filter(r => r.deliveryState === "prepared_not_sent");
  const reconciled = draft => {
    if (draft.direction !== "OUT" || draft.author !== "bruna" || draft.at !== "" ||
        draft.messageId !== "" || draft.providerMessageId !== "" ||
        !draft.eventId || draft.externalId !== draft.eventId || !draft.text ||
        draft.textTruncated !== false || !draft.source || !draft.messageType) return false;
    const accepted = history.filter(r => r.eventId === draft.eventId &&
      r.deliveryState === "accepted_not_delivered");
    if (accepted.length !== 1) return false;
    const record = accepted[0];
    return record.direction === "OUT" && record.author === draft.author &&
      record.externalId === draft.externalId && record.source === draft.source &&
      record.messageType === draft.messageType && record.text === draft.text &&
      record.textTruncated === false && record.messageId && record.providerMessageId &&
      !!dataCentralValida_(record.at);
  };
  if (!prepared.every(reconciled)) return "Conferir vínculo do preparo com o envio antes de agir.";
  const evidence = rows.map(r => ({
    at: dataCentralValida_(r["Data e hora"]), direction: r["Direção"], text: r.Texto,
    conflict: r["Opportunity ID"] !== id || r.Profissional !== "amanda"
  })).concat(history.filter(r => r.deliveryState !== "prepared_not_sent" && !repeated(r))
    .map(r => ({...r, at: dataCentralValida_(r.at), fromBackup: true})));
  if (evidence.some(r => !r.at || (+r.at >= start && (r.conflict || (+r.at > start && r.direction === "IN" && r.messageType !== "reaction"))))) return review;
  const action = normalizarTextoCentral_(item["Próxima ação"]);
  const related = body => {
    const text = normalizarTextoCentral_(body);
    if (/vou (?:checar|conferir|confirmar|verificar)|equipe foi avisada|retornaremos|um instante/.test(text)) return false;
    // Keep the historical and current night acknowledgements out of reply evidence.
    if (/como ja e madrugada.*(?:(?:retom(?:amos|ar|aremos)|seguimos).*pela manha|podemos continuar por aqui no horario de atendimento)/.test(text)) return false;
    if (/rede credenciada|convenio|hospital/.test(action)) return /credenciad|cobertura|hospital/.test(text);
    if (/valor|preco/.test(action)) {
      if (/consulta/.test(action)) return /consulta|avaliacao/.test(text) && /r\$ ?500\b/.test(text);
      return /(?:\d ?mil|\d\.\d{3})/.test(text);
    }
    if (/horario/.test(action)) return /\d{1,2}(?:h\b|:\d{2})/.test(text);
    return /manha/.test(action) && /avaliacao|consulta/.test(text);
  };
  const out = evidence.filter(r => +r.at > start && r.direction === "OUT" && !r.textTruncated &&
    r.messageType !== "template" && related(r.text));
  if (out.some(r => r.deliveryState === "failed")) return "Falha registrada. Conferir o recibo e possíveis reenvios.";
  if (out.some(r => ["read", "delivered"].includes(r.deliveryState))) return "Possível resposta com recibo. Conferir conteúdo antes de repetir.";
  if (out.length) return "Saída relacionada sem entrega comprovada. Conferir antes de repetir.";
  return "Sem resposta correspondente nas fontes lidas. Conferir a promessa e os demais canais.";
}

function auditarAgendaAmanda_(crm, visits, events, calendarId, now, end) {
  const notes = [];
  const linked = new Set();
  const ids = new Map();
  for (const c of crm) {
    const id = c["Opportunity ID"];
    if (id) ids.set(id, ids.has(id) ? null : c);
  }
  for (const v of visits) {
    if (!/^(?:dra\.? )?amanda\b/.test(normalizarTextoCentral_(v.Profissional))) continue;
    const status = normalizarTextoCentral_(v.Status);
    if (!["agendada", "confirmada", "realizada", "aguardando confirmacao"].includes(status)) continue;
    const date = combinarDataHorarioLembretesConsultas_(v["Data agendada"], v["Horário agendado"]);
    const label = "Consultas · linha " + v.line + " — ";
    if (!date || !Number.isFinite(+date)) {
      // Older completed consultations may only have an actual visit date.
      const done = status === "realizada" && dataCentralValida_(v["Data realizada"]);
      if (done && (+done + 86400000 < +now || done >= end)) continue;
      notes.push(label + "conferir data e hora");
      continue;
    }
    if (date < now || date >= end) continue;
    const id = v["Opportunity ID"], c = ids.get(id);
    const phone = normalizarTelefoneCentral_(v["Telefone (E.164)"]);
    if (!c || c.Profissional !== "amanda" || !phone || phone !== normalizarTelefoneCentral_(c["Telefone (E.164)"])) {
      notes.push(label + "vínculo com CRM ausente ou divergente");
    } else {
      linked.add(id);
      if (status !== "realizada" && c.Fase === "Consulta realizada") notes.push(label + "verificar comparecimento antes de manter realizada no CRM");
      if (status === "realizada" && c.Fase === "Consulta agendada") notes.push(label + "comparecimento pendente no CRM");
    }
    const key = v["ID do evento Google"];
    const eventKey = s=>String(s||"").replace(/@google\.com$/,"");
    const matches = events.filter(e => key && eventKey(e.id) === eventKey(key));
    if (v["ID da agenda Google"] !== calendarId || matches.length !== 1 ||
        visits.filter(other => key && eventKey(other["ID do evento Google"]) === eventKey(key)).length > 1) {
      notes.push(label + "conferir vínculo único com Sala 1");
    } else if (+date !== +matches[0].at) notes.push(label + "horário divergente da Sala 1");
  }
  for (const c of crm) {
    const when = dataCentralValida_(c["Atualizado em"]);
    if (c.Profissional === "amanda" && ["Consulta agendada","Consulta realizada"].includes(c.Fase) && when && when >= now && when < end &&
        !linked.has(c["Opportunity ID"])) notes.push("CRM · linha " + c.line + " — sem consulta vinculada nesta janela");
  }
  for (const e of events) {
    if (!visits.some(v => e.id && String(v["ID do evento Google"]||"").replace(/@google\.com$/,"") === String(e.id).replace(/@google\.com$/,"") && v["ID da agenda Google"] === calendarId &&
      /^(agendada|confirmada|realizada|aguardando confirmacao)$/.test(normalizarTextoCentral_(v.Status)))) {
      notes.push("Sala 1 · " + formatarDataCentral_(e.at, "dd/MM HH:mm") + " — evento sem consulta ativa vinculada. Verificar se é atendimento.");
    }
  }
  return notes;
}

function executarRevisaoAmanda_(review) {
  const ui = SpreadsheetApp.getUi();
  let report;
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (ss.getId() !== CENTRAL_ATENDIMENTO_CONFIG.spreadsheetId) throw new Error("wrong_target");
    const crm = linhasAuditoriaAmanda_(ss, "_CRM_OPORTUNIDADES",
      ["Opportunity ID", "Telefone (E.164)", "Profissional", "Fase", "Atualizado em"]);
    report = review(ss, crm);
  } catch (_) {
    report = "Leitura incompleta. Verifique permissões, fontes e vínculos antes de agir.";
  }
  ui.alert("Amanda · somente leitura", report + "\nNenhuma mensagem ou alteração realizada.", ui.ButtonSet.OK);
}

function revisarRespostaAmandaCentral() {
  executarRevisaoAmanda_(function (ss, crm) {
    const selected = ss.getActiveRange();
    const name = CENTRAL_ATENDIMENTO_CONFIG.sheetName;
    if (!selected || selected.getSheet().getName() !== name || selected.getNumRows() !== 1) return "Selecione uma linha da Central.";
    const item = linhasAuditoriaAmanda_(ss, name, ["Telefone", "Chave operacional", "Próxima ação", "Fila", "Última interação"])[selected.getRow() - 2];
    if (!item || item.Fila !== "Resposta agora") return "Selecione uma pendência de Resposta agora.";
    return consultarReciboAmanda_(ss,crm,item);
  });
}

function consultarReciboAmanda_(ss,crm,item) {
    const ledger = linhasAuditoriaAmanda_(ss, CENTRAL_ATENDIMENTO_CONFIG.messagesSheetName,
      ["Telefone", "Direção", "Data e hora", "Texto", "Message ID", "Opportunity ID", "Profissional"]);
    const date = dataCentralValida_(item["Última interação"]);
    if (!date) return "Conferir data da interação.";
    // Limit the manual lookup. A gap must never be interpreted as silence.
    const since = new Date(+date - 3600000);
    const until = new Date(+date + 36 * 3600000);
    const files = pastaPrivadaArquivoConversas_().searchFiles("trashed = false and modifiedDate >= '" +
      since.toISOString() + "' and modifiedDate < '" + until.toISOString() + "'");
    const records = [];
    let count = 0, incomplete = false;
    while (files.hasNext()) {
      if (++count > 100) { incomplete = true; break; }
      const file = files.next();
      if (!/^conversa_[a-f0-9]{64}\.jsonl$/.test(file.getName())) continue;
      if (file.getSharingAccess() !== DriveApp.Access.PRIVATE) throw new Error("archive_access");
      const lines = file.getBlob().getDataAsString("UTF-8").trim().split("\n");
      if (lines.length !== 2 || file.getName() !== "conversa_" + hashArquivoConversas_(lines[1]) + ".jsonl") throw new Error("integrity");
      const record = JSON.parse(lines[1]);
      if (record.schemaVersion !== 2) throw new Error("schema");
      records.push(record);
    }
    return conferirRespostaAmanda_(item, crm, ledger, records) +
      "\nBackup por data de arquivo de 1 h antes até 36 h após a interação. " +
      (incomplete ? "Leitura parcial. " : "") + "Verifique também respostas posteriores.";
}

function revisarAgendaAmandaCentral() {
  executarRevisaoAmanda_(function (ss, crm) {
    const visits = linhasAuditoriaAmanda_(ss, "Consultas", ["Profissional", "Status", "Data realizada", "Data agendada",
      "Horário agendado", "Opportunity ID", "Telefone (E.164)", "ID do evento Google", "ID da agenda Google"]);
    const id = CONSULTAS_SYNC_CONFIG.roomCalendars["Sala 1"];
    const now = Date.now(), start = new Date(now - 30 * 86400000), end = new Date(now + 45 * 86400000);
    const events = CalendarApp.getCalendarById(id).getEvents(start, end)
      .filter(e => !e.isAllDayEvent() && (typeof TITULO_VAGA_LIV_ === "undefined" || e.getTitle()!==TITULO_VAGA_LIV_)).map(e => ({ id: e.getId(), at: e.getStartTime() }));
    const notes = auditarAgendaAmanda_(crm, visits, events, id, start, end);
    return "Últimos 30 e próximos 45 dias · " + notes.length + " sinais para revisão. Eventos podem ser bloqueios ou de outros profissionais.\n" +
      notes.slice(0, 25).join("\n") + (notes.length > 25 ? "\nExibidos os primeiros 25." : "");
  });
}

// Keep these checks in sync across the Sheets approval and WhatsApp delivery boundaries.
function riscoTextoAmanda_(value) {
  const raw = String(value || "");
  const t = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");
  if (/\b(?:voce pode aproveitar (?:que|o gancho)|sugestao de resposta\s*[:\-]|(?:responda|diga|explique) (?:a|para a|ao) paciente|(?:nota|orientacao) interna\s*:|copie e cole (?:a|o) (?:resposta|texto)|(?:prompt|system message)\s*:)/.test(t)) return "internal_instruction";
  if (/\[(?:dia|data|horario|opcao|outra opcao|segunda opcao|faixa|valor|resultado|escopo|itens|link|nome)\b[^\]]*\]/.test(t)) return "unresolved_placeholder";
  if (/https?\s*:\s*\/\s*\/\s|https?:\/(?!\/)|https?:\/\/[^/\s]*\s+\.(?:com|br)\b|draamandaschroeder\.com\.br\s+\/|draamandaschroeder\.com\.br\/\S*\s+[-/]|https?:\/\/\S*[\u200b-\u200d]/i.test(raw)) return "malformed_clinic_url";
  const paths = "/abdominoplastia /avaliacao-facial /blefaroplastia /braquioplastia /conteudos /conteudos/blefaroplastia-quando-faz-sentido /conteudos/botox-preenchimento-bioestimulador /conteudos/cicatrizes-cirurgia-de-mama /conteudos/cirurgia-plastica-apos-emagrecimento /conteudos/como-escolher-cirurgiao-plastico /conteudos/como-escolher-protese-de-mama /conteudos/como-se-preparar-cirurgia-plastica /conteudos/consulta-cirurgia-plastica /conteudos/cuidados-cicatrizacao-cirurgia /conteudos/lifting-facial-ou-injetaveis /conteudos/lip-lifting-ou-preenchimento-labial /conteudos/lipoaspiracao-ou-abdominoplastia /conteudos/lipoenxertia-facial /conteudos/mastopexia-com-ou-sem-protese /conteudos/minilifting-lifting-facial-deep-plane /conteudos/naturalidade-envelhecimento /conteudos/otomodelacao-ou-otoplastia /conteudos/papada-contorno-cervical /conteudos/quanto-custa-blefaroplastia-sao-paulo /conteudos/quanto-custa-cirurgia-plastica-corporal-sao-paulo /conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo /conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo /conteudos/quanto-custa-lifting-cervical-sao-paulo /conteudos/quanto-custa-lifting-facial-sao-paulo /conteudos/recuperacao-blefaroplastia /conteudos/recuperacao-lifting-cervical /conteudos/recuperacao-lifting-facial /conteudos/seguranca-cirurgia-plastica /contorno-corporal /dra-amanda-schroeder /injetaveis /lifting-cervical /lifting-facial /lip-lifting /lipo-de-papada /lipoaspiracao /mama /mamoplastia-redutora /mastopexia /mastopexia-com-protese /ninfoplastia /otoplastia /otoplastia-adulto /otoplastia-infantil /pos-bariatrica /privacidade /procedimentos /protese-de-mama".split(" ");
  for (const url of raw.match(/(?:https?:\/\/)?(?:www\.)?draamandaschroeder\.com\.br[^\s]*/gi) || []) {
    const path = url.replace(/^(?:https?:\/\/)?(?:www\.)?draamandaschroeder\.com\.br/i, "").split(/[?#]/)[0].replace(/[.,;:!)}\]]+$/, "").replace(/\/$/, "");
    if (path && !paths.includes(path)) return "malformed_clinic_url";
  }
  return "";
}

// A separate, read-only projection. Do not replace the canonical care/response
// queues or feed these suggestions into scheduled follow-ups.
function analisarHistoricoAmanda_(messages) {
  const out = { topic: "", promise: null, later: false, accepted: false, offered: false,
    pause: false, review: false, error: "", answered: false, shift: "", interest: false,
    intent: "", promises: [] };
  let invitation = false;
  const entries = messages.map(m => ({m, at: dataCentralValida_(m["Data e hora"])}));
  if (entries.some(e => !e.at)) out.review = true;
  const seen = new Set();
  for (const {m,at} of entries.sort((a,b) => +a.at - +b.at)) {
    const key = m["Message ID"];
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    if (m["Tipo de mensagem"] === "reaction") continue;
    const t = normalizarTextoCentral_(m.Texto);
    if (!t || !at) { out.review = true; invitation = false; continue; }
    if (m["Direção"] === "IN") {
      if (/nao (?:me |quero |precisa )(?:mand|envi|receb|retom|lig|entr|contat|agend)|nao tenho interesse|nao quero|prefiro nao|depois eu|eu (?:te |vos )?(?:aviso|procuro|chamo)|entrarei em contato|vou (?:pensar|avaliar)|quando (?:eu )?decidir|parar de receber|descadastr/.test(t)) out.pause = true;
      if (/urgente|sangramento|pos.operatorio|dor forte|fornecedor|ofereco servicos/.test(t)) out.review = true;
      if (/^(?:ok|certo|obrigad[oa]|entendi|combinado)[.! ]*$/.test(t)) { invitation = false; continue; }
      out.lastRequest = true;
      out.priceSent = false;
      if (/(?:^|[.!;,]\s*)(?:ja (?:agendei|marquei)(?: (?:a |uma |minha )?(?:consulta|avaliacao))?|(?:minha |a )?consulta (?:ja )?(?:esta |foi )?(?:confirmada|agendada|marcada))(?:[.!;,]|$| (?:para|com|na|no|pelo)\b)/.test(t) && !t.includes("?")) out.bookingClue = true;
      const prefill = /^ola[!, ]+.*(?:como ponto de partida|gostaria de entender melhor como funciona a avaliacao|como o orcamento .* e montado e como funciona a avaliacao)[.! ]*$/.test(t);
      const postponed = /(?:em \w+ eu vejo|eu vejo (?:depois|em )|depois (?:eu )?(?:vejo|volto)|so (?:estou )?pesquisando|vou me programar|para mim e caro|nao consigo agora)/.test(t);
      if (postponed) out.pause = true;
      if (!prefill && /(?:como (?:funciona|e) (?:a )?(?:consulta|avaliacao)|(?:valor|preco|custa).{0,18}(?:consulta|avaliacao)|(?:consulta|avaliacao) (?:online|presencial)|explica(?:r)? (?:a |sobre a )?(?:consulta|avaliacao))/.test(t))
        out.intent = "Interesse na avaliação";
      else if (!out.intent && (prefill || /preco|valor|quanto custa|orcamento|faixa/.test(t))) out.intent = "Pesquisa inicial";
      const yes = /^(?:(?:bom dia|boa tarde|boa noite|oi|ola)[,! ]+)?(?:sim|pode sim|pode verificar|por favor|quero sim)(?:[!. ,]|$)/.test(t);
      const request = /(?:quero|gostaria de|pode|quais|verificar|passar|enviar).{0,35}(?:datas|horarios)|(?:quero|queria|gostaria de) (?:agendar|marcar)|^tem horarios? (?:na |no )?(?:segunda|terca|quarta|quinta|sexta|sabado)/.test(t);
      const conditional = /\b(?:mas|nao|depois|antes|se|talvez|depende|caso|ainda|primeiro)\b/.test(t);
      const accepted = !conditional && !prefill && (request || (invitation && yes));
      if (conditional && (request || (invitation && yes))) out.review = true;
      out.accepted = accepted || (out.accepted && !out.answered) || (out.accepted && /valor|preco|consulta|avaliacao|horario|periodo|tarde|manha/.test(t));
      if (accepted) out.offered = false;
      out.interest = out.interest || /ultimo horario|fim (?:do|de) dia/.test(t);
      if (/fim (?:do|de) dia|ultimo horario/.test(t)) out.shift = "fim do dia";
      else if (/de manha|pela manha|a tarde|de tarde/.test(t)) out.shift = /manha/.test(t) ? "manhã" : "tarde";
      invitation = false;
      out.answered = false;
      continue;
    }
    if (m["Direção"] !== "OUT") { out.review = true; continue; }
    if (m["Tipo de mensagem"] === "template") { invitation = false; continue; }
    const problem = riscoTextoAmanda_(m.Texto);
    if (problem) out.error = problem;
    const morning = /madrugada.*(?:pela manha|horario de atendimento)/.test(t);
    if (/\br\$\s*\d|(?:valor|preco) (?:da consulta|da cirurgia) (?:e|foi informado)/.test(t)) out.priceSent = true;
    if (/\b(?:sua )?consulta (?:foi |esta )?(?:agendada|confirmada|marcada)\b/.test(t) && !t.includes("?") && !/\b(?:se|nao|quando)\b/.test(t)) out.bookingClue = true;
    const promise = morning || /pedi a equipe(?: da dra\.? amanda)? que confira|encaminhei sua preferencia de horario/.test(t) || /\b(?:vou|vamos|irei|iremos|equipe vai) (?:checar|conferir|confirmar|verificar|consultar|te retornar|retornar|enviar)|retomaremos|te retorno|retornaremos|equipe foi avisada/.test(t);
    if (promise) {
      out.promise = at;
      out.morning = morning;
      out.topic = /hospital|rede credenciada|convenio/.test(t) ? "Rede hospitalar" :
        /valor|preco|orcamento/.test(t) ? "Valores" : /agenda|horario|datas/.test(t) ? "Horários" : "Retorno combinado";
      out.later = false;
      out.promises.push({at,topic:out.topic});
    } else if (out.promise && at > out.promise) out.later = true;
    out.answered = !promise;
    invitation = /(?:posso|quer|gostaria|podemos).{0,55}(?:datas|horarios|ver a agenda)/.test(t) &&
      (t.replace(/^(?:bom dia|boa (?:tarde|noite)|ola|oi)[,! ]+tudo bem\?\s*/, "").match(/\?/g) || []).length <= 1 && !/\bou\b|explicar|valores/.test(t.split(/[.!]/).filter(Boolean).pop() || "");
    if (!promise && /\b(?:\d{1,2}\/\d{1,2}|segunda|terca|quarta|quinta|sexta|sabado|amanha)\b.*\b\d{1,2}(?::\d\d|h)/.test(t)) out.offered = true;
  }
  if (out.accepted || out.interest) out.intent = "Interesse em horários";
  if (out.pause) out.intent = "Pausa ou decisão da pessoa";
  if (out.review || out.error) out.intent = "Conferir contexto";
  return out;
}

// Read-only triage. A signal is neither a conversion nor permission to contact.
function sinalJornadaAmanda_(history, pending) {
  if (history.pause) return "Pausa solicitada";
  if (history.bookingClue) return "Possível agendamento sem registro";
  if (history.error || history.review) return "Histórico a conferir";
  if (pending.length || history.promise) return "Retorno da equipe a conferir";
  if (history.offered) return "Horários oferecidos · conferir escolha";
  if (history.accepted || history.interest) return "Pedido de horário";
  if (history.priceSent && history.answered) return "Preço informado · sem nova pergunta";
  if (!history.answered && history.lastRequest) return "Pergunta sem resposta registrada";
  return "";
}

function filasRevisaoAmanda_(data, now) {
  const by = (rows, key) => {
    const result = new Map();
    rows.forEach(r => { const k = key(r); if (!k) return;
      if (!result.has(k)) result.set(k, []);
      result.get(k).push(r); });
    return k => result.get(k) || [];
  };
  const id = r => r["Opportunity ID"], phone = r => normalizarTelefoneCentral_(r["Telefone (E.164)"] || r.Telefone);
  const crm = by(data.crm, id), contacts = by(data.crm, phone), leads = by(data.leads, id);
  const messages = by(data.messages, phone), visits = by(data.visits,phone), plans = by(data.plans,phone);
  const open = data.tasks.filter(r => normalizarTextoCentral_(r.Status) === "pendente");
  const tasks = by(open, phone), handled = new Set(), includedTasks = new Set(), result = [];
  const mark = x => !["false","nao","0",""].includes(normalizarTextoCentral_(x));
  const topics = {scheduling:"Conferência de agenda",hospital_quote:"Hospital",procedure_price:"Preço da cirurgia",human_review:"Conferência humana"};
  const obligations = rows => rows.map(r => {
    const due = dataCentralValida_(r.Prazo);
    return {topic: topics[r.Tipo] || "Compromisso", owner: r["Responsável"] === "bruna" ? "Bruna" : "Equipe",
      due, overdue: !!due && due < now};
  });
  for (const item of data.queue) {
    const key = String(item["Chave operacional"] || "");
    const number = phone(item), people = contacts(number);
    const person = people.find(r => key.startsWith("crm:" + id(r) + ":")) || people[0];
    if (!person || person.Profissional !== "amanda" || !id(person)) continue;
    const op = id(person), pending = tasks(number);
    const when = dataCentralValida_(item["Última interação"]);
    const receiptReview = item.Fila === "Revisão técnica" && /^Há resposta relacionada no backup/.test(item["Próxima ação"] || "");
    const waiting = item.Fila === "Aguardando paciente" && person.Estado === "open" && !!when &&
      key.startsWith("crm:" + op + ":");
    if (item.Fila !== "Resposta agora" && !receiptReview && !waiting && !pending.length) continue;
    if (when && now - when > 30 * 86400000 && !pending.length) continue;
    if (handled.has(op)) continue;
    // A secondary commitment must not mask the linked CRM response on another row.
    if (!key.startsWith("crm:" + op + ":") && data.queue.some(other =>
        ["Resposta agora","Revisão técnica"].includes(other.Fila) && phone(other) === number &&
        String(other["Chave operacional"] || "").startsWith("crm:" + op + ":"))) continue;
    handled.add(op);
    const lead = leads(op)[0], log = messages(number);
    const ambiguous = !number || people.length !== 1 || crm(op).length !== 1 || !key.startsWith("crm:" + op + ":") ||
      !when || when > now || leads(op).length !== 1 || phone(lead) !== number ||
      log.some(m => id(m) !== op || m.Profissional !== "amanda") ||
      pending.some(r => id(r) !== op || r.Profissional !== "amanda");
    const history = analisarHistoricoAmanda_(log.filter(m => id(m) === op && m.Profissional === "amanda"));
    const care = !["Novo","Qualificado"].includes(person.Fase) ||
      !["new_lead","engaged_lead","unknown"].includes(person.Relacionamento) ||
      visits(number).some(r=>!["cancelada","cancelado"].includes(normalizarTextoCentral_(r.Status)));
    const blocked = !lead || ["Nunca retomar","Nunca responder com robô","Suspender retomada automática","Motivo / observação do bloqueio"].some(k => mark(lead[k])) ||
      person.Estado !== "open" || item["Status operacional"] !== "Aberto" || item["Adiar até"] ||
      plans(number).some(r => {
        const status = normalizarTextoCentral_(r["Status do envio"]);
        const day = dataCentralValida_(r["Enviado em"] || r["Data do e-mail"]);
        return /programad|aprovad|agendad|pendente/.test(status) ||
          (/enviad/.test(status) && (!day || !when || +day + 86400000 > +when));
      });
    const card = {line:item.line, recovery:!ambiguous && !care && !blocked && !history.pause && !history.offered && person["Aguardando ação de"] === "clinic" && (history.accepted || history.interest), interest:!ambiguous && history.interest, signature:!ambiguous && item.Fila === "Resposta agora" ? chaveRevisaoAmanda_(item) : "", tasks:ambiguous ? [] : obligations(pending), when, owner:person["Responsável atual"] === "bruna" ? "Bruna" : "Equipe",
      promise:ambiguous ? null : history.promise, topic:history.topic, later:history.later, draft:"", accepted:history.accepted};
    const set = (group,action) => {card.group=group;card.action=action;};
    if (!ambiguous && !care) {
      // Do not close a formal commitment from a matching sentence. A human
      // can reconcile it against the task after checking receipt and scope.
      const hospitalReview = pending.some(task => {
        const start = dataCentralValida_(task["Criado em"]);
        return task.Tipo === "hospital_quote" && start && log.some(m => {
          const at = dataCentralValida_(m["Data e hora"]);
          return m["Direção"] === "OUT" && ["equipe_humana","human"].includes(m.Origem) &&
            at && at > start && at <= now && /hospital/.test(normalizarTextoCentral_(m.Texto)) &&
            /valor|faixa|orcamento|custo/.test(normalizarTextoCentral_(m.Texto));
        });
      });
      card.hospitalReview = hospitalReview;
      card.signal = blocked ? "" : sinalJornadaAmanda_(history, pending);
      card.intent = history.intent;
      card.promises = history.promises;
      if (history.promise && !history.later && !pending.length && !waiting && !receiptReview) {
        const due = dataCentralValida_(item["Agir até"]) || prazoRespostaCentral_(history.promise);
        card.tasks.push({topic:history.topic + " · conferir retorno", owner:"Equipe", due, overdue:!!due && due < now});
      }
    }
    if (ambiguous || receiptReview || waiting || history.bookingClue || history.review || history.error || care || blocked || history.pause) {
      card.accepted = false;
      card.recovery = false;
    }
    if (!ambiguous) pending.forEach(t=>includedTasks.add(t));
    if (ambiguous) set("Revisão interna","Conferir vínculo, telefone e oportunidade. Não contatar.");
    else if (care) set("Cuidado e agenda","Verificar assistência, consulta ou orçamento com a equipe. Fora da recuperação comercial.");
    else if (history.bookingClue && !blocked && !history.pause) set("Revisão interna","Conferir a conversa, a agenda e o registro da consulta antes de qualquer contato. Não contar como agendamento confirmado.");
    else if (card.hospitalReview) {
      card.recovery = false;
      set("Compromissos","Há resposta humana sobre custos hospitalares. Conferir entrega e resolver a tarefa na origem antes de repetir.");
    }
    else if (receiptReview) set("Revisão interna","Saída no backup sem comprovação suficiente. Conferir no WhatsApp e evitar repetição.");
    else if (waiting && !pending.length) set("Aguardar","Aguardar iniciativa da pessoa. O interesse indicado é apenas informativo.");
    else if (blocked || history.pause) set("Aguardar","Respeitar a preferência, pausa ou ação já registrada. Verificar obrigações internamente.");
    else if (history.error) set("Revisão interna",history.error === "malformed_clinic_url" ? "Conferir link possivelmente quebrado no histórico." : "Revisar possível instrução interna ou campo incompleto.");
    else if (history.morning && !history.later && !history.pause) set("Compromissos","Retorno da manhã pendente. Conferir resposta efetiva e recibo antes de agir.");
    else if (pending.length || history.promise) set("Compromissos",history.later ? "Há saída posterior. Verificar conteúdo e recibo antes de qualquer retorno." : "Conferir se a promessa foi cumprida, inclusive no backup. Não reenviar por suposição.");
    else if (!log.length || history.review || person["Aguardando ação de"] !== "clinic")
      set("Revisão interna","Conferir histórico, mídias e quem deve responder.");
    else if (history.offered) set("Aguardar","Já há indicação de horário. Conferir se houve escolha ou reserva.");
    else if (history.accepted || history.interest) {
      set("Recuperação",history.accepted ? "Já pediu datas. Responder às outras dúvidas e conferir até duas opções reais, sem repetir o convite." : "Perguntou pelo limite de horário. Conferir o período e a disponibilidade antes de oferecer.");
      card.draft = "Para a avaliação com a Dra. Amanda" + (history.shift ? " no período de " + history.shift : "") +
        ", temos [opção confirmada] ou [outra opção confirmada]. Alguma funciona para você?";
    } else if (history.answered) set("Aguardar","Há uma saída registrada. Verificar se respondeu à dúvida, sem presumir entrega.");
    else set("Atendimento","Conferir a pergunta em aberto e responder ao assunto antes de sugerir agenda.");
    result.push(card);
  }
  // Do not hide commitments that have fallen outside the visible queue.
  for (const task of open) {
    if (task.Profissional !== "amanda" || includedTasks.has(task)) continue;
    result.push({group:"Compromissos",line:null,taskLine:task.line,tasks:obligations([task]),action:"Conferir o compromisso na origem e o vínculo com a Central.",draft:""});
  }
  return result.sort((a,b) => Number(b.tasks.some(t=>t.overdue))-Number(a.tasks.some(t=>t.overdue)) ||
    (+a.when || 0) - (+b.when || 0));
}
function carregarFilasAmanda_(ss, now) {
  const read = (sheet, fields) => linhasAuditoriaAmanda_(ss,sheet,fields.split("|"));
  const cfg = CENTRAL_ATENDIMENTO_CONFIG;
  if (ss.getId() !== cfg.spreadsheetId) throw new Error("wrong_target");
  return filasRevisaoAmanda_({
    queue:read(cfg.sheetName,"Telefone|Chave operacional|Fila|Última interação|Status operacional|Adiar até|Próxima ação|Agir até"),
    crm:read("_CRM_OPORTUNIDADES","Opportunity ID|Telefone (E.164)|Profissional|Fase|Estado|Relacionamento|Responsável atual|Aguardando ação de"),
    tasks:read(cfg.commitmentsSheetName,"Opportunity ID|Telefone|Profissional|Status|Tipo|Prazo|Responsável|Criado em"),
    leads:read(cfg.leadsSheetName,"Opportunity ID|Telefone (E.164)|Nunca retomar|Nunca responder com robô|Suspender retomada automática|Motivo / observação do bloqueio"),
    visits:read(cfg.consultationsSheetName,"Telefone (E.164)|Status"),
    plans:read(cfg.followUpsSheetName,"Telefone|Status do envio|Enviado em|Data do e-mail"),
    messages:read(cfg.messagesSheetName,"Opportunity ID|Profissional|Telefone|Direção|Data e hora|Message ID|Texto|Tipo de mensagem|Origem")
  },now);
}

function painelFilasAmanda_(cards, demo) {
  const date = x => x ? formatarDataCentral_(x,"dd/MM HH:mm") : "sem prazo";
  const groups = ["Compromissos","Recuperação","Atendimento","Cuidado e agenda","Revisão interna","Aguardar"];
  const esc = v => String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
  const tabs = ["Tudo"].concat(groups).map((name,i) => '<button aria-pressed="' + (i===0) + '" data-g="'+(i-1)+'">'+
    name+" · "+cards.filter(c=>!i || c.group===name || (name==="Recuperação" && c.recovery)).length+"</button>").join("");
  const list = cards.map(c => '<article data-kind="'+groups.indexOf(c.group)+'" data-recovery="'+(c.recovery?"yes":"no")+'"><small>'+esc(c.group)+' · '+
    (c.line ? "Central, linha "+Number(c.line) : "Compromissos, linha "+Number(c.taskLine))+'</small>'+
    (c.when ? '<div>Última interação em '+date(c.when)+' · '+esc(c.owner)+'</div>' : "")+
    (c.signal ? '<p class="task">'+esc(c.signal)+'</p>' : '')+
    (c.intent ? '<p><b>'+esc(c.intent)+'</b></p>' : '')+
    '<h3>'+esc(c.action)+'</h3>'+
    (c.promises || []).slice(0,-1).map(p=>'<p>Promessa anterior em '+date(p.at)+' · '+esc(p.topic)+' · conferir desfecho</p>').join("")+
    (c.accepted ? '<p>Pedido de datas identificado no histórico. Não repetir a pergunta de interesse.</p>' : '')+
    (c.interest && !c.accepted ? '<p>Interesse no fim do dia. Não equivale a autorização de reserva.</p>' : "")+
    (c.promise ? '<p>Possível promessa em '+date(c.promise)+' · '+esc(c.topic)+(c.later?' · saída posterior registrada':' · conferir desfecho')+'</p>':'')+
    c.tasks.map(t=>'<p class="'+(t.overdue?'late':'task')+'">'+esc(t.topic)+' · '+esc(t.owner)+' · '+(t.overdue?'prazo vencido em ':'')+date(t.due)+'</p>').join("")+
    (c.signature ? '<div><button data-check="'+Number(c.line)+'" data-key="'+esc(c.signature)+'">Conferir recibo</button><output aria-live="polite"></output></div>' : "")+
    (c.recovery && !c.draft ? '<p class="task">Interesse em horários com pendência. Sem rascunho até revisão da equipe.</p>' : "")+
    (c.draft ? '<label><input type="checkbox"> Conferi histórico, preferência de contato e agenda. Quero revisar o rascunho.</label>'+
      '<aside hidden><p>Confira as opções disponíveis e retire a segunda se houver apenas uma. Revise a mensagem antes de qualquer contato.</p>'+
      '<textarea aria-label="Rascunho" rows="5">'+esc(c.draft)+'</textarea><output aria-live="polite"></output><button type="button" data-review disabled>Aprovar texto nesta sessão</button><div role="status"></div></aside>' : '')+'</article>').join("");
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
    '<title>Central LIV · Revisão da Amanda</title><style>*{box-sizing:border-box}body{background:#f6f6ef;color:#153b34;font:15px/1.5 Arial;margin:auto;max-width:1020px;padding:18px}header{background:#103e38;color:white;padding:24px;border-radius:16px}h1{font:32px Georgia;margin:8px 0}h3{font-size:17px;margin:10px 0}small{font-weight:bold;letter-spacing:.03em}nav{margin:16px 0;display:flex;flex-wrap:wrap;gap:6px}button{cursor:pointer;border-radius:22px;border:1px solid #aac0ba;background:white;color:#153b34;padding:10px}button[aria-pressed=true]{color:white;background:#146454}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:12px}article,section{background:white;border:1px solid #dddcd3;padding:18px;border-radius:14px;min-width:0}article small{color:#79572d}article div{color:#47605b;font-size:13px}.late,.task,aside{padding:10px;background:#e7f4ef;border-radius:9px}.late{color:#903713;background:#fff0df}label{cursor:pointer}textarea{width:100%;padding:9px;resize:vertical;font:inherit}section{margin:16px 0}output{display:block;font-weight:bold;padding:7px 0}a{color:#14564d;overflow-wrap:anywhere}</style></head><body>'+
    '<header><small>CLÍNICA LIV · '+(demo?'PRÉVIA LOCAL · DADOS FICTÍCIOS':'REVISÃO MANUAL · SOMENTE LEITURA')+'</small><h1>Fila da Amanda</h1>Últimos 30 dias e compromissos pendentes. O filtro Recuperação também mostra interesses com pendências. Os totais podem se sobrepor. Confira a linha e o WhatsApp atual antes de agir. Uma saída não comprova entrega. Esta tela não envia, não agenda e não salva alterações.</header>'+
    '<section><b>Conferir texto antes do envio manual</b><textarea aria-label="Mensagem para conferir" rows="2" placeholder="Cole o rascunho aqui. A conferência ocorre nesta tela."></textarea><output aria-live="polite"></output>'+
    'Guias oficiais de custos · <a target="_blank" rel="noreferrer" href="https://draamandaschroeder.com.br/conteudos/quanto-custa-blefaroplastia-sao-paulo/">Blefaroplastia</a> · <a target="_blank" rel="noreferrer" href="https://draamandaschroeder.com.br/conteudos/quanto-custa-lifting-facial-sao-paulo/">Lifting facial</a></section>'+
    '<nav>'+tabs+'</nav><main>'+list+'</main><p id="empty" hidden>Nenhum item neste filtro.</p>'+
    '<script>'+riscoTextoAmanda_.toString()+'\n'+interagirFilasAmanda_.toString()+'\ninteragirFilasAmanda_();</script></body></html>';
}

function interagirFilasAmanda_() {
  const buttons = document.querySelectorAll("nav button");
  const cards = document.querySelectorAll("article");
  buttons.forEach(b=>b.onclick=()=>{
    buttons.forEach(btn=>btn.setAttribute("aria-pressed",String(btn===b)));
    cards.forEach(c=>c.hidden=b.dataset.g!=="-1" && b.dataset.g!==c.dataset.kind && !(b.dataset.g==="1" && c.dataset.recovery==="yes"));
    document.getElementById("empty").hidden=!!document.querySelector("article:not([hidden])");
  });
  buttons[0].click();
  document.querySelectorAll("[data-check]").forEach(b=>b.onclick=()=>{
    const result = b.nextElementSibling;
    const finish = msg => {result.textContent=msg;b.disabled=false;};
    result.textContent="Conferindo o backup…";b.disabled=true;
    if (typeof google === "undefined") return finish("Simulação local. Nenhuma consulta ao backup foi feita.");
    google.script.run.withSuccessHandler(finish).withFailureHandler(()=>finish("Leitura incompleta. Confira o WhatsApp."))
      .conferirReciboPainelAmanda(Number(b.dataset.check),b.dataset.key);
  });
  const messages = {internal_instruction:"Confira a possível instrução interna.", malformed_clinic_url:"Corrija o link antes de enviar.", unresolved_placeholder:"Preencha ou retire os campos entre colchetes."};
  document.querySelectorAll("textarea").forEach(area=>{
    const output = area.parentElement.querySelector("output") || area.parentElement.appendChild(document.createElement("output"));
    area.oninput=()=>{
      const problem = riscoTextoAmanda_(area.value);
      const approve = area.parentElement.querySelector("[data-review]");
      if (approve) {
        approve.disabled=!!problem || !area.value.trim();
        approve.nextElementSibling.textContent="";
        approve.onclick=()=>{
          if (!area.value.trim() || riscoTextoAmanda_(area.value)) return;
          approve.nextElementSibling.textContent="Texto aprovado apenas para revisão local. Nada foi enviado ou programado.";
          approve.disabled=true;
        };
      }
      output.textContent = !area.value.trim() ? "" : messages[problem] || "Sem alertas de formato. Confira conteúdo, destinatário e destino dos links manualmente.";
    };
    area.oninput();
  });
  document.querySelectorAll("input").forEach(box=>box.onchange=()=>{
    const aside=box.closest("article").querySelector("aside");
    aside.hidden=!box.checked;
    if (!box.checked) {const area=aside.querySelector("textarea");area.value=area.defaultValue;area.oninput();}
  });
}

function abrirFilasAmandaCentral() {
  const ui = SpreadsheetApp.getUi();
  try {
    const cards = carregarFilasAmanda_(SpreadsheetApp.getActiveSpreadsheet(),new Date());
    ui.showModalDialog(HtmlService.createHtmlOutput(painelFilasAmanda_(cards,false)).setWidth(980).setHeight(710),"Central LIV · Amanda");
  } catch (_) {
    ui.alert("Não foi possível conferir as fontes. Revise os vínculos e as permissões antes de agir.");
  }
}

function chaveRevisaoAmanda_(item) {
  return hashArquivoConversas_(JSON.stringify([item.line,item["Chave operacional"],item.Telefone,
    item["Última interação"],item["Próxima ação"],item.Fila]));
}

function conferirReciboPainelAmanda(line, signature) {
  const stale = "A fila mudou. Reabra o painel e confira a linha.";
  try {
    if (!Number.isInteger(line) || line < 2 || !signature) return stale;
    const ss = SpreadsheetApp.getActiveSpreadsheet(), cfg = CENTRAL_ATENDIMENTO_CONFIG;
    if (ss.getId() !== cfg.spreadsheetId) return stale;
    const current = () => linhasAuditoriaAmanda_(ss,cfg.sheetName,["Telefone","Chave operacional","Última interação","Próxima ação","Fila"])[line-2];
    const item = current();
    if (!item || item.Fila !== "Resposta agora" || chaveRevisaoAmanda_(item) !== signature) return stale;
    const crm = linhasAuditoriaAmanda_(ss,"_CRM_OPORTUNIDADES",["Opportunity ID","Telefone (E.164)","Profissional"]);
    const report = consultarReciboAmanda_(ss,crm,item);
    const after = current();
    return after && chaveRevisaoAmanda_(after) === signature ? report : stale;
  } catch (_) { return "Leitura incompleta. Conferir manualmente antes de agir."; }
}

// Recibos modificam apenas a fila derivada. O CRM e os compromissos seguem
// nos respectivos proprietários. Ausência no índice do Drive não prova silêncio.
function lerRecibosCentralAmanda_(phones, since) {
  const numbers = phones.map(p => normalizarTelefoneCentral_(p).slice(1));
  if (!numbers.length || numbers.some(p => !/^\d{10,15}$/.test(p))) throw new Error("invalid_scope");
  const started = Date.now();
  const query = numbers.map(p => "fullText contains '" + p + "'").join(" or ");
  const files = pastaPrivadaArquivoConversas_().searchFiles("trashed = false and modifiedDate >= '" +
    since.toISOString() + "' and (" + query + ")");
  const records = [], seen = new Set();
  let count = 0;
  while (files.hasNext()) {
    if (++count > 80 || Date.now() - started > 8000) throw new Error("partial_archive");
    const file = files.next();
    if (file.getSharingAccess() !== DriveApp.Access.PRIVATE) throw new Error("archive_access");
    const lines = file.getBlob().getDataAsString("UTF-8").trim().split("\n");
    if (lines.length !== 2) throw new Error("invalid_record");
    const meta = JSON.parse(lines[0]), record = JSON.parse(lines[1]);
    if (meta.kind !== "backup_metadata" || meta.schemaVersion !== 2 || record.schemaVersion !== 2 ||
        !record.eventId || meta.revision !== hashArquivoConversas_(lines[1]) ||
        file.getName() !== "conversa_" + meta.revision + ".jsonl") throw new Error("integrity");
    if (!seen.has(meta.revision) && phones.includes(normalizarTelefoneCentral_(record.phone))) records.push(record);
    seen.add(meta.revision);
  }
  return records;
}

function evidenciaFilaAmanda_(decision, messages, records, now) {
  if (!messages.length || !decision.uniqueContact || decision.professional !== "amanda" ||
      decision.state !== "open" || decision.ambiguous || decision.expectedParty !== "clinic" ||
      !["Novo","Qualificado"].includes(decision.stage) ||
      !["new_lead","engaged_lead","unknown"].includes(decision.relationship)) return null;
  const log = messages.slice().sort((a,b) => +a.dataHora - +b.dataHora);
  if (log.some(m => !m.messageId || !dataCentralValida_(m.dataHora) || m.dataHora > now ||
      m.professional !== "amanda" || m.opportunityId !== decision.opportunityId)) return null;
  const incoming = log.filter(m => m.direcao === "IN");
  const last = incoming[incoming.length - 1];
  if (!last || !decision.updatedAt || decision.updatedAt < log[log.length-1].dataHora ||
      decision.updatedAt > now || now - last.dataHora > 30 * 86400000) return null;
  const action = normalizarTextoCentral_(decision.nextAction);
  const incomingText = normalizarTextoCentral_(last.texto);
  const morning = /pela manha/.test(action) && log.some(m => m.direcao === "OUT" &&
    m.dataHora > last.dataHora && /madrugada.*pela manha/.test(normalizarTextoCentral_(m.texto)));
  const hours = /ultimo horario/.test(incomingText) && /horario/.test(action);
  if (!morning && !hours) return null;
  const history = records.filter(r => normalizarTelefoneCentral_(r.phone) === decision.phone);
  const anchor = history.filter(r => r.direction === "IN" && r.author === "patient" &&
    r.messageId === last.messageId && r.messageType === "text" && r.textTruncated === false &&
    Math.abs(+dataCentralValida_(r.at) - +last.dataHora) <= 1000);
  if (anchor.length !== 1 || history.some(r => r.deliveryState !== "prepared_not_sent" &&
      (!dataCentralValida_(r.at) || +dataCentralValida_(r.at) > +now ||
       (r.direction === "IN" && r.messageId !== last.messageId && r.messageType !== "reaction" &&
        +dataCentralValida_(r.at) >= +last.dataHora - 1000)))) return null;
  const after = history.filter(r => r.direction === "OUT" && +dataCentralValida_(r.at) > +last.dataHora);
  if (after.some(r => ["failed","provider_rejected"].includes(r.deliveryState) || r.textTruncated !== false ||
      r.messageType !== "text" || typeof r.text !== "string")) return null;
  const candidates = after.filter(r => {
    const text = normalizarTextoCentral_(r.text);
    if (/madrugada|vou (?:verificar|confirmar|checar)|retornaremos|um instante/.test(text)) return false;
    if (hours) return /(?:ate|ultimo horario).{0,20}\d{1,2}(?:h|:\d\d)/.test(text);
    if (/valor|preco/.test(incomingText)) return /lifting facial/.test(text) &&
      /r\$ ?\d+ mil e r\$ ?\d+ mil/.test(text) && /orcamento/.test(text);
    return /avaliacao/.test(text) && /lifting facial/.test(text) && /recuperacao/.test(text);
  });
  if (!candidates.length) return null;
  // A single, known prefill followed by a night acknowledgement is the only
  // case eligible for automatic closure. Other evidence needs human review.
  const exact = /^(?:ola! gostaria de uma faixa geral de valores para o lifting facial como ponto de partida\.|ola! tenho interesse em lifting facial com a dra\. amanda e gostaria de entender melhor como funciona a avaliacao\.)$/;
  const receipt = candidates.find(r => ["delivered","read"].includes(r.deliveryState) && r.messageId &&
    r.providerMessageId && r.textTruncated === false && candidates.some(a => a.author === "bruna" &&
      a.deliveryState === "accepted_not_delivered" && a.providerMessageId === r.providerMessageId &&
      a.text === r.text && a.textTruncated === false));
  const original = normalizarTextoCentral_(anchor[0].text).replace(/ (?:ref\. |referencia: )(?:site-|g26)[a-z0-9_-]+(?: jid: [a-z0-9_-]+)?$/, "");
  const closed = Boolean(receipt && morning && exact.test(incomingText) && original === incomingText && incoming.length === 1 &&
    log.length === 2 && log[1].source === "bruna" && decision.owner === "bruna" &&
    +dataCentralValida_(receipt.at) > +log[1].dataHora &&
    +dataCentralValida_(receipt.at) - +last.dataHora <= 24*3600000 &&
    candidates.every(r => r.text === receipt.text) &&
    !after.some(r => +dataCentralValida_(r.at) > +log[1].dataHora + 60000 && r.text !== receipt.text) &&
    !/vou |retornaremos|confirmarei|pendente|preciso conferir|aguarde|erro|indisponivel/.test(normalizarTextoCentral_(receipt.text)) &&
    !after.some(r => r.author === "human") &&
    !history.some(r => r.deliveryState === "prepared_not_sent" && !after.some(a =>
      a.eventId === r.eventId && a.text === r.text && a.deliveryState === "accepted_not_delivered")));
  return {closed, at:dataCentralValida_((receipt || candidates[0]).at)};
}

function conciliarFilaAmanda_(items, decisions, conversations, now, read) {
  const keys = Object.keys(items).filter(k => {
    const item = items[k], d = decisions[item.phone];
    return d && d.uniqueContact && d.professional === "amanda" && item.queue === "Resposta agora" &&
      item.sourceKey.startsWith("crm:" + d.opportunityId + ":") &&
      /pela manha|ultimo horario/.test(normalizarTextoCentral_(d.nextAction)) &&
      item.lastInteractionAt && now - item.lastInteractionAt <= 30 * 86400000 &&
      !Object.keys(items).some(other => other !== k && items[other].phone === item.phone);
  });
  if (!keys.length) return "no_candidates";
  if (keys.length > 8) return "manual_review";
  let records;
  try {
    records = read(keys.map(k=>items[k].phone),new Date(+now - 31*86400000));
  } catch (_) { return "read_incomplete"; }
  const changes = [];
  for (const k of keys) {
    const item = items[k], phone = item.phone;
    const evidence = evidenciaFilaAmanda_(decisions[phone], conversations[phone] || [], records, now);
    if (!evidence) continue;
    const queue = evidence.closed ? "Concluído recentemente" : "Revisão técnica";
    changes.push([k, Object.assign({},item,{
      queue, priority:prioridadeCentralPorFila_(queue), owner:"Equipe", mode:"Silêncio",
      status:evidence.closed ? "Concluído" : "Aberto", approvalBrunaEligible:false,
      approveBruna:false, suggestion:"", finalMessage:"", programFor:null,
      lastInteractionAt:evidence.at, dueAt:evidence.closed ? null : item.dueAt,
      nextAction:evidence.closed ? "Retorno da manhã entregue. Não repetir." :
        "Há resposta relacionada no backup. Conferir conteúdo e entrega antes de responder.",
      context:"Conferência do WhatsApp na Central. A oportunidade permanece inalterada."
    })]);
  }
  changes.forEach(([k,v])=>{items[k]=v;});
  return "checked";
}

// Read-only. The outbound safety gate records an attempted reply, never proof
// of delivery. A newer turn or a different opportunity invalidates this signal.
function bloqueiosDeRespostaCentral_(book) {
  const blocks = new Map();
  const sheet = book.getSheetByName("_WHATSAPP_OPERACAO_EVENTOS");
  if (!sheet || sheet.getLastRow() < 2) return blocks;
  const h = sheet.getRange(1,1,1,18).getValues()[0];
  if (!h || h[2] !== "Opportunity ID" || h[3] !== "Tipo" || h[5] !== "Data e hora" ||
      h[9] !== "Profissional" || h[17] !== "Motivo do gate") return blocks;
  const end = sheet.getLastRow(), first = Math.max(2, end - 999);
  sheet.getRange(first,1,end-first+1,18).getValues().forEach(function (r) {
    if (!r[2] || r[3] !== "outbound_reply_blocked" || !["amanda","daniel"].includes(r[9]) ||
        !/^unapproved_entity:money\b/.test(String(r[17]))) return;
    const at = +new Date(r[5]);
    if (at && (!blocks.has(r[2]) || blocks.get(r[2]).at < at))
      blocks.set(r[2], {at, professional:r[9], opportunityId:r[2], parent:r[1]});
  });
  return blocks;
}

function pendenciaInternaCentral_(messages, decision, block) {
  if (!decision || !decision.opportunityId || decision.ambiguous || decision.state !== "open" ||
      decision.stage === "Não qualificado" || !["amanda","daniel"].includes(decision.professional) ||
      /(?:sem nova a[cç][aã]o comercial|n[aã]o contatar|contato recusado|opt.out)/i.test(decision.nextAction)) return null;
  const turns = [];
  for (const m of messages.slice(-24)) {
    if (m.opportunityId !== decision.opportunityId || (m.professional && m.professional !== decision.professional)) {
      turns.length = 0;
      continue;
    }
    turns.push({at:+new Date(m.dataHora || m.at), direction:m.direcao || m.direction,
      text:normalizarTextoCentral_(m.texto || m.text), eventId:m.eventId, source:m.source,
      type:m.messageType});
  }
  const last = turns[turns.length-1];
  if (!last || !last.at) return null;
  const index = turns.map(t=>t.direction).lastIndexOf("IN");
  if (index < 0 || last.at - turns[index].at > 86400000) return null;
  let start = index;
  while (start && turns[start-1].direction === "IN" && turns[index].at-turns[start-1].at < 1800000) start--;
  const inbound = turns.slice(start,index+1);
  const request = inbound.map(t=>t.text).join(" ");
  if (/nao (?:quero (?:mais )?(?:mensagem|contato)|me (?:chame|mande|envie|contate))|pare de (?:mandar|enviar)/.test(request)) return null;
  const outgoing = turns.slice(index+1);
  if (!outgoing.length && block && block.opportunityId === decision.opportunityId &&
      block.professional === decision.professional && block.at >= last.at &&
      (block.parent && inbound.some(t=>t.eventId === block.parent) || block.at-last.at <= 3600000)) {
    return {at:block.at, action:"Equipe: a resposta sobre valores foi bloqueada. Confira se houve retorno por outro canal antes de responder."};
  }
  if (!["surgical_planning","active_postop","known_patient","consultation_completed","appointment_scheduled"].includes(decision.relationship)) return null;
  const reply = outgoing.map(t=>t.text).join(" ");
  const split = /\b(?:dois|2)\s*pix\b|pix.{0,60}(?:outro|restante|saldo|duas vezes|2x)|(?:dividir|parcelar).{0,40}pix/;
  if (split.test(request) && /(?:desconto|a vista|reembolso|outr[oa]|parte|restante)/.test(request) &&
      (!reply || (/pix|pagamento/.test(reply) && !/desconto|a vista|dois pix|2 pix|nao (?:e possivel|podemos)|aprovad|autorizad/.test(reply)))) {
    return {at:last.at, action:"Equipe: conferir as datas dos dois Pix e se o desconto se aplica. Aguardar a aprovação do financeiro antes de confirmar condições."};
  }
  if (decision.relationship === "surgical_planning" &&
      (inbound.some(t=>t.type === "document") || /\b(?:exames?|laudos?|documentos?|pdf|risco cirurgico)\b/.test(request)) &&
      (!outgoing.length || /^(?:ok|recebi|recebemos|obrigad[ao]|vou encaminhar)[!., ]*$/.test(reply))) {
    return {at:last.at, action:"Equipe: conferir os documentos pré-operatórios e encaminhar à médica para revisão. Aguardar orientação médica."};
  }
  return null;
}
