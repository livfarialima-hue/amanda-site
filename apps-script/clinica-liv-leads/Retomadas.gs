const RETOMADAS_CONFIG = Object.freeze({
  destinatario:
    "amandaschh@hotmail.com, daniel.added@gmail.com",
  planilhaMensagens: "_WHATSAPP_MENSAGENS",
  planilhaLeads: "Google Ads - Conversões",
  planilhaConsultas: "Consultas",
  planilhaControle: "_WHATSAPP_RETOMADAS",
  planilhaCompromissos: "_WHATSAPP_COMPROMISSOS",
  fusoHorario: "America/Sao_Paulo",
  horaEmail: 8,
  minutoEmail: 0,
  horaInicioRetomadas: 9,
  horaFimRetomadas: 19,
  intervaloMesmoContatoHoras: 6,
  minimoHorasAposPromessaRetorno: 24,
  maximoDiasSemResposta: 10,
  maximoAtrasoAutomaticoMinutos: 240,
  minimoHorasRetomadaAutomaticaModelo: 24,
  maximoHorasRetomadaAutomaticaModelo: 48,
  intervaloPlanejamentoAutomaticoMinutos: 15,
  janelaWhatsAppMinutos: 1430,
  margemExecucaoPlanejadaMinutos: 5,
  endpointRetomadaAutomatica:
    "https://draamandaschroeder.com.br/.netlify/functions/scheduled-followup",
  propriedadeEndpointRetomadaAutomatica:
    "RETOMADAS_AUTOMATICAS_ENDPOINT",
  propriedadeSegredo: "LEADS_INGEST_SECRET",
  propriedadeAtiva: "RETOMADAS_AUTOMATICAS_ATIVAS",
  propriedadeModeloAutomaticoAtivo:
    "RETOMADAS_AUTOMATICAS_MODELO_ATIVAS",
  propriedadeModeloAutomaticoAtivadoEm:
    "RETOMADAS_AUTOMATICAS_MODELO_ATIVADAS_EM",
  funcaoGatilhoAutomatico: "processarRetomadasAutomaticas",
  urlAplicativoCanonico:
    "https://script.google.com/macros/s/AKfycby-ylkJVFEcq5cfABOkazHBIszpissNJh2P8CEqYFMo0Hog5XP-e5KT3bcbSZuBUKX79A/exec",
  horariosPrioritarios: [
    "10:30",
    "10:45",
    "11:00",
    "11:15",
    "11:30",
    "11:45",
  ],
  horariosResgateAutomaticos: [
    "10:15",
    "10:00",
    "09:45",
    "09:30",
    "09:15",
    "09:00",
  ],
  horariosRegulares: [
    "16:30",
    "16:45",
    "17:00",
    "17:15",
    "17:30",
    "17:45",
  ],
});

function assinaturaCancelamentoRetomadas_(chavePlano) {
  if (
    typeof PropertiesService === "undefined" ||
    typeof Utilities === "undefined"
  ) {
    return "";
  }

  const segredo = PropertiesService
    .getScriptProperties()
    .getProperty(RETOMADAS_CONFIG.propriedadeSegredo);
  const chave = String(chavePlano || "").trim().slice(0, 500);

  if (!segredo || !chave) return "";

  const assinatura = Utilities.computeHmacSha256Signature(
    "cancelar_retomada_plano|" + chave,
    segredo,
  );

  return Utilities.base64EncodeWebSafe(assinatura).replace(/=+$/g, "");
}

function linkCancelamentoRetomadas_(chavePlano) {
  if (typeof PropertiesService === "undefined") return "";

  const assinatura = assinaturaCancelamentoRetomadas_(chavePlano);
  const baseUrl = urlAplicativoRetomadas_();

  if (!baseUrl || !assinatura) return "";

  return (
    baseUrl +
    "?view=cancelar_retomadas&cancel=" +
    encodeURIComponent(assinatura)
  );
}

function normalizarUrlAplicativoRetomadas_(value) {
  const url = String(value || "")
    .trim()
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");

  return /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/i.test(
    url,
  )
    ? url
    : "";
}

function urlAplicativoRetomadas_() {
  return normalizarUrlAplicativoRetomadas_(
    RETOMADAS_CONFIG.urlAplicativoCanonico,
  );
}

function localizarPlanoRetomadaPorCancelamento_(planilha, token) {
  const recebido = String(token || "").trim();

  if (!planilha || planilha.getLastRow() < 2 || !recebido) {
    return null;
  }

  const linhas = planilha
    .getRange(
      2,
      1,
      planilha.getLastRow() - 1,
      RETOMADAS_CONTROLE_HEADERS.length,
    )
    .getValues();

  for (let indice = linhas.length - 1; indice >= 0; indice -= 1) {
    const linha = linhas[indice];
    const esperado = assinaturaCancelamentoRetomadas_(linha[0]);

    if (
      esperado &&
      esperado.length === recebido.length &&
      esperado === recebido
    ) {
      return { numeroLinha: indice + 2, valores: linha };
    }
  }

  return null;
}

function renderCancelamentoRetomadas_(parameters) {
  const params = parameters || {};
  const token = String(params.cancel || "").trim();
  const arquivo = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const planilha = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaControle,
  );
  const plano = localizarPlanoRetomadaPorCancelamento_(
    planilha,
    token,
  );

  if (!plano) {
    return HtmlService.createHtmlOutput(
      paginaCancelamentoRetomadas_(
        "Link inválido ou expirado",
        "Não foi possível localizar esta retomada. Nenhuma mensagem foi cancelada e nenhuma preferência do contato foi alterada.",
        "",
      ),
    ).setTitle("Clínica LIV — retomadas");
  }

  return HtmlService.createHtmlOutput(
    paginaCancelamentoRetomadas_(
      "Cancelar somente esta retomada?",
      "Esta ação retira apenas esta mensagem da fila. Ela não marca “Nunca retomar” na LEADS e não impede uma nova retomada se a paciente voltar a conversar por outro motivo.",
      token,
    ),
  ).setTitle("Clínica LIV — confirmar cancelamento");
}

function cancelarPlanoRetomadaPorToken_(arquivo, token, agora) {
  const planilha = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaControle,
  );
  const plano = localizarPlanoRetomadaPorCancelamento_(
    planilha,
    token,
  );

  if (!plano) return { ok: false, reason: "plan_not_found" };

  const linha = plano.valores;
  const statusEnvio = String(linha[10] || "").trim();

  if (statusEnvio === "Cancelada — solicitação da equipe") {
    return { ok: true, alreadyCancelled: true };
  }

  if (
    ![
      "Programada",
      "Ação manual",
      "Suspensa na planilha",
      "Falha — revisar",
    ].includes(statusEnvio)
  ) {
    return { ok: false, reason: "plan_not_eligible" };
  }

  planilha
    .getRange(plano.numeroLinha, 11, 1, 5)
    .setValues([[
      "Cancelada — solicitação da equipe",
      linha[11] || "",
      agora,
      "",
      "cancelled_by_team_request",
    ]]);

  return { ok: true, alreadyCancelled: false };
}

function confirmarCancelamentoRetomada(token) {
  const lock = LockService.getScriptLock();

  if (!lock.tryLock(1000)) {
    return {
      ok: false,
      reason: "busy_retry",
      message:
        "A fila está sendo atualizada. Tente novamente em alguns segundos.",
    };
  }

  try {
    const arquivo = SpreadsheetApp.openById(CONFIG.spreadsheetId);
    const resultado = cancelarPlanoRetomadaPorToken_(
      arquivo,
      token,
      new Date(),
    );

    if (!resultado.ok) {
      const mensagens = {
        plan_not_found:
          "Esta retomada não foi localizada. Nenhuma preferência foi alterada.",
        plan_not_eligible:
          "Esta retomada já foi enviada ou mudou de estado e não pode mais ser cancelada.",
      };
      return {
        ok: false,
        reason: resultado.reason,
        message:
          mensagens[resultado.reason] ||
          "Não foi possível cancelar esta retomada.",
      };
    }

    return {
      ok: true,
      alreadyCancelled: resultado.alreadyCancelled === true,
      message: resultado.alreadyCancelled
        ? "Esta retomada já estava cancelada. A preferência futura do contato permanece inalterada."
        : "Pronto. Somente esta retomada foi cancelada. A preferência futura do contato permanece inalterada.",
    };
  } finally {
    lock.releaseLock();
  }
}

function paginaCancelamentoRetomadas_(titulo, mensagem, confirmToken) {
  const tokenSeguro = JSON.stringify(
    String(confirmToken || ""),
  ).replace(/</g, "\\u003c");
  const botao = confirmToken
    ? '<button id="confirmar-cancelamento" type="button" onclick="confirmarCancelamento()" style="border:0;margin-top:18px;padding:12px 18px;border-radius:8px;background:#9a3412;color:#fff;font-weight:bold;cursor:pointer;">Confirmar cancelamento</button>'
    : "";
  const script = confirmToken
    ? '<script>function atualizarResultado(titulo,mensagem,sucesso){document.querySelector("h1").textContent=titulo;document.querySelector("#mensagem").textContent=mensagem;var botao=document.querySelector("#confirmar-cancelamento");if(botao){if(sucesso){botao.remove();}else{botao.disabled=false;botao.textContent="Tentar novamente";}}}function confirmarCancelamento(){var botao=document.querySelector("#confirmar-cancelamento");botao.disabled=true;botao.textContent="Cancelando...";google.script.run.withSuccessHandler(function(resultado){atualizarResultado(resultado&&resultado.ok?"Retomada cancelada":"Não foi possível cancelar",resultado&&resultado.message?resultado.message:"Não foi possível concluir a ação.",Boolean(resultado&&resultado.ok));}).withFailureHandler(function(){atualizarResultado("Não foi possível cancelar","Houve uma falha temporária. Tente novamente em alguns segundos.",false);}).confirmarCancelamentoRetomada(' +
      tokenSeguro +
      ");}</script>"
    : "";

  return (
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;background:#f3f4f6;font-family:Arial,sans-serif;color:#111827;"><main style="max-width:560px;margin:48px auto;padding:28px;background:#fff;border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.08);">' +
    '<div style="color:#075e54;font-size:14px;font-weight:bold;">CLÍNICA LIV</div><h1 style="font-size:24px;margin:10px 0 12px;">' +
    escaparHtmlRetomadas_(titulo) +
    '</h1><p id="mensagem" style="line-height:1.6;color:#4b5563;">' +
    escaparHtmlRetomadas_(mensagem) +
    "</p>" +
    botao +
    script +
    "</main></body></html>"
  );
}

function assinaturaAprovacaoRetomadaBot_(chavePlano) {
  if (
    typeof PropertiesService === "undefined" ||
    typeof Utilities === "undefined"
  ) {
    return "";
  }

  const segredo = PropertiesService
    .getScriptProperties()
    .getProperty(RETOMADAS_CONFIG.propriedadeSegredo);
  const chave = String(chavePlano || "").trim().slice(0, 500);

  if (!segredo || !chave) return "";

  const assinatura = Utilities.computeHmacSha256Signature(
    "aprovar_retomada_bot|" + chave,
    segredo,
  );

  return Utilities.base64EncodeWebSafe(assinatura).replace(/=+$/g, "");
}

function linkAprovacaoRetomadaBot_(chavePlano, confirmar) {
  const token = assinaturaAprovacaoRetomadaBot_(chavePlano);
  const baseUrl = urlAplicativoRetomadas_();

  if (!baseUrl || !token) return "";

  return (
    baseUrl +
    "?view=aprovar_retomada_bot&approval=" +
    encodeURIComponent(token) +
    (confirmar ? "&confirmar=1" : "")
  );
}

function localizarPlanoRetomadaPorAprovacao_(planilha, token) {
  const recebido = String(token || "").trim();

  if (!planilha || planilha.getLastRow() < 2 || !recebido) {
    return null;
  }

  const linhas = planilha
    .getRange(
      2,
      1,
      planilha.getLastRow() - 1,
      RETOMADAS_CONTROLE_HEADERS.length,
    )
    .getValues();

  for (let indice = linhas.length - 1; indice >= 0; indice -= 1) {
    const linha = linhas[indice];
    const esperado = assinaturaAprovacaoRetomadaBot_(linha[0]);

    if (
      esperado &&
      esperado.length === recebido.length &&
      esperado === recebido
    ) {
      return { numeroLinha: indice + 2, valores: linha };
    }
  }

  return null;
}

function dataHoraAprovacaoRetomadaBot_(agora, horarioPlanejado) {
  const partes = formatarDataRetomadas_(agora, "HH:mm")
    .split(":")
    .map(Number);
  const minutos = partes[0] * 60 + partes[1];
  const inicio = RETOMADAS_CONFIG.horaInicioRetomadas * 60;
  const fim = RETOMADAS_CONFIG.horaFimRetomadas * 60;

  if (minutos >= fim) return null;

  const horario = String(horarioPlanejado || "").trim();
  const planejada = /^\d{2}:\d{2}$/.test(horario)
    ? dataHoraProgramadaRetomada_(agora, horario)
    : null;

  if (planejada && planejada.getTime() > agora.getTime()) {
    return planejada;
  }

  if (minutos < inicio) {
    return dataHoraProgramadaRetomada_(agora, "09:00");
  }

  return agora;
}

function aprovarPlanoRetomadaParaBot_(arquivo, token, agora, options) {
  const propriedades = PropertiesService.getScriptProperties();

  if (
    propriedades.getProperty(
      RETOMADAS_CONFIG.propriedadeAtiva,
    ) !== "true"
  ) {
    return { ok: false, reason: "automation_disabled" };
  }

  const planilha = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaControle,
  );
  const plano = localizarPlanoRetomadaPorAprovacao_(
    planilha,
    token,
  );

  if (!plano) return { ok: false, reason: "plan_not_found" };

  const linha = plano.valores;
  const modo = String(linha[9] || "").trim();
  const statusEnvio = String(linha[10] || "").trim();
  const approvalOptions = options || {};

  if (
    modo === "Automático aprovado" &&
    statusEnvio === "Programada"
  ) {
    return {
      ok: true,
      alreadyApproved: true,
      scheduledAt: dataRetomadaValida_(linha[11]),
    };
  }

  const reaprovacaoAposFalha =
    statusEnvio === "Falha — revisar" &&
    falhaRetomadaReaprovavel_(linha[14]);

  if (
    !reaprovacaoAposFalha &&
    (modo !== "Manual" || statusEnvio !== "Ação manual")
  ) {
    return { ok: false, reason: "plan_not_eligible" };
  }

  if (
    !String(linha[2] || "").trim() ||
    !String(linha[3] || "").trim()
  ) {
    return { ok: false, reason: "missing_context" };
  }

  if (!reaprovacaoAposFalha) {
    const criada = dataRetomadaValida_(linha[1]);
    const dia = criada ? formatarDataRetomadas_(criada,"yyyy-MM-dd") : String(linha[0]).split("|")[0];
    if (dia !== formatarDataRetomadas_(agora,"yyyy-MM-dd")) {
      return {ok:false, reason:"daily_suggestion_expired"};
    }
  }
  const hasSuggestionOverride = Object.prototype.hasOwnProperty.call(
    approvalOptions,
    "suggestion",
  );
  const finalSuggestion = String(
    hasSuggestionOverride
      ? approvalOptions.suggestion || ""
      : linha[8] || "",
  ).trim();
  if (
    !finalSuggestion ||
    Array.from(finalSuggestion).length > 900 ||
    normalizarTextoRetomadas_(finalSuggestion).indexOf(
      "sem sugestao pronta",
    ) === 0
  ) {
    return { ok: false, reason: "unsafe_message" };
  }

  const hasScheduleOverride = Object.prototype.hasOwnProperty.call(
    approvalOptions,
    "scheduledAt",
  );
  let programadaPara;

  if (hasScheduleOverride) {
    programadaPara = dataRetomadaValida_(
      approvalOptions.scheduledAt,
    );
    if (!programadaPara) {
      return { ok: false, reason: "invalid_schedule" };
    }
    if (programadaPara.getTime() <= agora.getTime()) {
      return { ok: false, reason: "schedule_must_be_future" };
    }

    const scheduleParts = formatarDataRetomadas_(
      programadaPara,
      "HH:mm",
    ).split(":").map(Number);
    const scheduleMinutes = scheduleParts[0] * 60 + scheduleParts[1];
    if (
      !Number.isFinite(scheduleMinutes) ||
      scheduleMinutes < RETOMADAS_CONFIG.horaInicioRetomadas * 60 ||
      scheduleMinutes >= RETOMADAS_CONFIG.horaFimRetomadas * 60
    ) {
      return { ok: false, reason: "outside_send_window" };
    }
  } else {
    programadaPara = dataHoraAprovacaoRetomadaBot_(
      agora,
      linha[5],
    );
  }
  if (!programadaPara) {
    return { ok: false, reason: "outside_send_window" };
  }

  const approvalOrigin =
    String(approvalOptions.origin || "").trim() ===
    "Central de Atendimento"
      ? "Central de Atendimento"
      : "E-mail diário";

  planilha
    .getRange(plano.numeroLinha, 9, 1, 9)
    .setValues([[
      finalSuggestion,
      "Automático aprovado",
      "Programada",
      programadaPara,
      "",
      "",
      "",
      agora,
      approvalOrigin,
    ]]);

  return {
    ok: true,
    alreadyApproved: false,
    scheduledAt: programadaPara,
  };
}

function renderAprovacaoRetomadaBot_(parameters) {
  const params = parameters || {};
  const token = String(params.approval || "").trim();
  const arquivo = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const planilha = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaControle,
  );
  const plano = localizarPlanoRetomadaPorAprovacao_(planilha, token);

  if (!plano) {
    return HtmlService.createHtmlOutput(
      paginaAprovacaoRetomadaBot_(
        "Link inválido ou expirado",
        "Não foi possível localizar esta retomada. Nenhuma mensagem foi programada.",
        "",
        "",
      ),
    ).setTitle("Clínica LIV — retomada com a Bruna");
  }

  const sugestao = String(plano.valores[8] || "").trim();

  if (String(params.confirmar || "") !== "1") {
    return HtmlService.createHtmlOutput(
      paginaAprovacaoRetomadaBot_(
        "Aprovar esta mensagem para a Bruna?",
        "Confirme somente depois de revisar o histórico no WhatsApp. O envio não é imediato: ele entra na fila e será validado novamente antes do disparo.",
        sugestao,
        token,
      ),
    ).setTitle("Clínica LIV — confirmar retomada");
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) {
    return HtmlService.createHtmlOutput(
      paginaAprovacaoRetomadaBot_(
        "Tente novamente",
        "A agenda está sendo atualizada. Volte ao e-mail e tente novamente em alguns segundos.",
        sugestao,
        "",
      ),
    ).setTitle("Clínica LIV — retomada com a Bruna");
  }

  try {
    const resultado = aprovarPlanoRetomadaParaBot_(
      arquivo,
      token,
      new Date(),
    );

    if (!resultado.ok) {
      const mensagens = {
        automation_disabled:
          "A automação de retomadas está desligada. A mensagem continua como ação humana e não será enviada pelo bot.",
        outside_send_window:
          "Já passou do horário permitido para retomadas automáticas. A mensagem continua como ação humana.",
        daily_suggestion_expired:
          "A sugestão era válida apenas naquele dia. Confira a conversa na Central antes de decidir se cabe um novo contato.",
        plan_not_eligible:
          "Esta retomada já mudou de estado ou não está mais disponível para envio automático.",
        missing_context:
          "Faltam dados seguros para programar esta retomada. Ela continuará como ação humana.",
      };
      return HtmlService.createHtmlOutput(
        paginaAprovacaoRetomadaBot_(
          "Mensagem não programada",
          mensagens[resultado.reason] ||
            "A retomada não está mais disponível. Nenhuma mensagem foi programada.",
          sugestao,
          "",
        ),
      ).setTitle("Clínica LIV — retomada com a Bruna");
    }

    const quando = resultado.scheduledAt
      ? formatarDataRetomadas_(
          resultado.scheduledAt,
          "dd/MM/yyyy HH:mm",
        )
      : "próximo processamento";
    return HtmlService.createHtmlOutput(
      paginaAprovacaoRetomadaBot_(
        resultado.alreadyApproved
          ? "Mensagem já aprovada"
          : "Mensagem aprovada",
        "A Bruna fará uma nova validação da conversa antes do envio previsto para " +
          quando +
          ". Se o paciente responder, a equipe intervier ou surgir um bloqueio, o envio será cancelado.",
        sugestao,
        "",
      ),
    ).setTitle("Clínica LIV — retomada aprovada");
  } finally {
    lock.releaseLock();
  }
}

function paginaAprovacaoRetomadaBot_(
  titulo,
  mensagem,
  sugestao,
  confirmToken,
) {
  const blocoMensagem = sugestao
    ? '<div style="margin-top:18px;padding:14px;border-left:4px solid #075e54;background:#eef8f4;border-radius:8px;line-height:1.55;white-space:pre-wrap;">' +
      escaparHtmlRetomadas_(sugestao) +
      "</div>"
    : "";
  const actionUrl = urlAplicativoRetomadas_();
  const botao = confirmToken && actionUrl
    ? '<form method="get" target="_top" action="' +
      escaparHtmlRetomadas_(actionUrl) +
      '" style="margin:18px 0 0;"><input type="hidden" name="view" value="aprovar_retomada_bot"><input type="hidden" name="approval" value="' +
      escaparHtmlRetomadas_(confirmToken) +
      '"><input type="hidden" name="confirmar" value="1"><button type="submit" style="border:0;padding:12px 18px;border-radius:8px;background:#075e54;color:#fff;font-weight:bold;cursor:pointer;">Confirmar e passar para a Bruna</button></form>'
    : "";

  return (
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;background:#f3f4f6;font-family:Arial,sans-serif;color:#111827;"><main style="max-width:620px;margin:48px auto;padding:28px;background:#fff;border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.08);">' +
    '<div style="color:#075e54;font-size:14px;font-weight:bold;">CLÍNICA LIV</div><h1 style="font-size:24px;margin:10px 0 12px;">' +
    escaparHtmlRetomadas_(titulo) +
    '</h1><p style="line-height:1.6;color:#4b5563;">' +
    escaparHtmlRetomadas_(mensagem) +
    "</p>" +
    blocoMensagem +
    botao +
    "</main></body></html>"
  );
}

function cancelarPlanosPendentesRetomadas_(arquivo, telefone, agora) {
  const planilha = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaControle,
  );
  const normalizado = normalizarTelefoneRetomadas_(telefone);

  if (!planilha || planilha.getLastRow() < 2 || !normalizado) return 0;

  const linhas = planilha
    .getRange(
      2,
      1,
      planilha.getLastRow() - 1,
      RETOMADAS_CONTROLE_HEADERS.length,
    )
    .getValues();
  let cancelados = 0;

  linhas.forEach(function (linha, indice) {
    if (
      normalizarTelefoneRetomadas_(linha[2]) !== normalizado ||
      ![
        "Programada",
        "Ação manual",
        "Suspensa na planilha",
        "Falha — revisar",
      ].includes(String(linha[10] || "").trim())
    ) {
      return;
    }

    planilha
      .getRange(indice + 2, 11, 1, 5)
      .setValues([[
        "Cancelada — nunca retomar",
        linha[11] || "",
        agora,
        "",
        "never_follow_up",
      ]]);
    cancelados += 1;
  });

  return cancelados;
}

const RETOMADAS_CONTROLE_HEADERS = Object.freeze([
  "Chave diária",
  "Data do e-mail",
  "Telefone",
  "Message ID",
  "Etapa",
  "Horário planejado",
  "Status do lead",
  "Resumo",
  "Sugestão",
  "Modo",
  "Status do envio",
  "Data/hora programada",
  "Última tentativa",
  "Enviado em",
  "Erro do envio",
  "Aprovada pela equipe em",
  "Origem da aprovação",
  "Template automático seguro",
]);

const RETOMADAS_ETAPAS = Object.freeze([
  Object.freeze({
    numero: 1,
    diasMinimos: 1,
    diasMaximos: 2,
    rotulo: "1ª retomada — cerca de 24h",
  }),
  Object.freeze({
    numero: 2,
    diasMinimos: 3,
    diasMaximos: 4,
    rotulo: "2ª e última retomada — cerca de 72h",
  }),
]);

const RETOMADAS_MODELO_PROCEDIMENTOS = Object.freeze([
  Object.freeze({
    id: "cervical",
    padrao: /\b(cervicoplastia|lifting cervical|lipo de papada)\b/,
    frases: Object.freeze([
      "cervicoplastia lifting cervical",
      "cervicoplastia",
      "lifting cervical",
      "lipo de papada",
    ]),
  }),
  Object.freeze({
    id: "facial",
    padrao: /\b(lifting facial|minilifting|minilift)\b/,
    frases: Object.freeze([
      "lifting facial",
      "minilifting",
      "minilift",
    ]),
  }),
  Object.freeze({
    id: "blefaroplastia",
    padrao: /\b(blefaroplastia|cirurgia das palpebras)\b/,
    frases: Object.freeze([
      "blefaroplastia",
      "cirurgia das palpebras",
    ]),
  }),
  Object.freeze({
    id: "otoplastia",
    padrao: /\b(otoplastia|cirurgia das orelhas)\b/,
    frases: Object.freeze([
      "otoplastia",
      "cirurgia das orelhas",
    ]),
  }),
  Object.freeze({
    id: "rinoplastia",
    padrao: /\b(rinoplastia|cirurgia do nariz)\b/,
    frases: Object.freeze([
      "rinoplastia",
      "cirurgia do nariz",
    ]),
  }),
]);

const RETOMADAS_MODELO_CONTEXTO_SENSIVEL =
  /\b(dor|sangr|ferid|infecc|febre|medic|remedio|diagnostic|cancer|gravidez|urgent|emergenc|complic|risco|anestesia|laudo|exame|foto|imagem|pos operator|pre operator|contraindic|doenca|alerg|pressao|diabet|cardiac|hospital|internad|valor|preco|orcamento)\b/;

const RETOMADAS_STATUS_ENCERRADOS = Object.freeze([
  "consulta agendada",
  "consulta realizada",
  "paciente convertido",
  "nao qualificado",
  "sem interesse",
  "perdido",
]);

const RETOMADAS_MATERIAIS = Object.freeze([
  Object.freeze({
    padrao:
      /consulta|avaliacao|agendar|agendamento|horario|disponibilidade/,
    sobre: "sobre como funciona a consulta de cirurgia plástica",
    descricao:
      "O material mostra o que é avaliado e como possibilidades, limites, recuperação e próximos passos são discutidos sem pressupor cirurgia",
    url:
      "https://draamandaschroeder.com.br/conteudos/consulta-cirurgia-plastica/",
  }),
  Object.freeze({
    padrao:
      /artificial|esticad|exagerad|naturalidade|expressao|identidade|nao parecer eu/,
    sobre: "sobre naturalidade, identidade e planejamento facial",
    descricao:
      "Ele explica como proporções, limites e preservação da expressão entram no planejamento",
    url:
      "https://draamandaschroeder.com.br/conteudos/naturalidade-envelhecimento/",
  }),
  Object.freeze({
    padrao:
      /(recuperacao|pos operatorio|incha|voltar ao trabalho).*(lifting|face|facial|pescoco)|(lifting|face|facial|pescoco).*(recuperacao|pos operatorio|incha|voltar ao trabalho)/,
    sobre: "sobre recuperação do lifting facial e cervical",
    descricao:
      "Ele explica edema, rotina, apoio e retornos com calma",
    url:
      "https://draamandaschroeder.com.br/conteudos/recuperacao-lifting-facial/",
  }),
  Object.freeze({
    padrao: /seguranca|medo da cirurgia|risco|anestesia|hospital/,
    sobre: "sobre segurança em cirurgia plástica",
    descricao:
      "Ele explica avaliação, estrutura, equipe e planejamento de segurança",
    url:
      "https://draamandaschroeder.com.br/conteudos/seguranca-cirurgia-plastica/",
  }),
  Object.freeze({
    padrao:
      /(cicatriz|cicatrizes|marca).*(mama|seio|mastopexia|protese|reducao)|(mama|seio|mastopexia|protese|reducao).*(cicatriz|cicatrizes|marca)/,
    sobre: "sobre cicatrizes em cirurgia de mama",
    descricao:
      "Ele explica os padrões de cicatriz e os fatores que influenciam sua evolução",
    url:
      "https://draamandaschroeder.com.br/conteudos/cicatrizes-cirurgia-de-mama/",
  }),
  Object.freeze({
    padrao: /cicatriz|cicatrizes|cicatrizacao|queloide/,
    sobre: "sobre cuidados com a cicatrização",
    descricao:
      "Ele explica a evolução e os cuidados gerais com cicatrizes cirúrgicas",
    url:
      "https://draamandaschroeder.com.br/conteudos/cuidados-cicatrizacao-cirurgia/",
  }),
  Object.freeze({
    padrao:
      /(lifting|cirurgia).*(botox|toxina|preenchimento|bioestimulador|injetavel)|(botox|toxina|preenchimento|bioestimulador|injetavel).*(lifting|cirurgia)/,
    sobre: "comparando lifting facial e procedimentos injetáveis",
    descricao:
      "Ele mostra o que cada abordagem consegue tratar e por que a avaliação continua importante",
    url:
      "https://draamandaschroeder.com.br/conteudos/lifting-facial-ou-injetaveis/",
  }),
  Object.freeze({
    padrao: /blefaroplastia|palpebra|bolsa nos olhos|olhar cansado/,
    sobre: "sobre blefaroplastia",
    descricao:
      "A página reúne explicações, dúvidas frequentes e casos reais em contexto educativo",
    url: "https://draamandaschroeder.com.br/blefaroplastia/",
  }),
  Object.freeze({
    padrao: /lifting cervical|pescoco|papada|contorno cervical/,
    sobre: "sobre contorno do pescoço e lifting cervical",
    descricao:
      "A página explica as estruturas envolvidas e as possibilidades avaliadas em consulta",
    url:
      "https://draamandaschroeder.com.br/conteudos/papada-contorno-cervical/",
  }),
  Object.freeze({
    padrao: /lifting facial|facelift|ritidoplastia/,
    sobre: "sobre lifting facial",
    descricao:
      "A página reúne explicações, dúvidas frequentes e casos reais em contexto educativo",
    url: "https://draamandaschroeder.com.br/lifting-facial/",
  }),
  Object.freeze({
    padrao: /otoplastia|orelha/,
    sobre: "sobre otoplastia",
    descricao:
      "A página reúne explicações, dúvidas frequentes e casos reais em contexto educativo",
    url: "https://draamandaschroeder.com.br/otoplastia/",
  }),
  Object.freeze({
    padrao: /lip lifting|lifting labial|labio/,
    sobre: "sobre lifting labial",
    descricao:
      "A página explica o procedimento, a avaliação e dúvidas frequentes",
    url: "https://draamandaschroeder.com.br/lip-lifting/",
  }),
  Object.freeze({
    padrao: /lipo de papada|papada/,
    sobre: "sobre papada e contorno cervical",
    descricao:
      "O material explica por que estruturas diferentes podem alterar esse contorno",
    url:
      "https://draamandaschroeder.com.br/conteudos/papada-contorno-cervical/",
  }),
  Object.freeze({
    padrao: /abdominoplastia/,
    sobre: "sobre abdominoplastia",
    descricao:
      "A página reúne explicações, dúvidas frequentes e casos reais em contexto educativo",
    url: "https://draamandaschroeder.com.br/abdominoplastia/",
  }),
  Object.freeze({
    padrao: /lipoaspiracao|\blipo\b/,
    sobre: "sobre lipoaspiração",
    descricao:
      "A página explica o procedimento, recuperação e dúvidas frequentes",
    url: "https://draamandaschroeder.com.br/lipoaspiracao/",
  }),
  Object.freeze({
    padrao: /mastopexia|mama caida|seio caido/,
    sobre: "sobre mastopexia",
    descricao:
      "A página reúne explicações, dúvidas frequentes e casos reais em contexto educativo",
    url: "https://draamandaschroeder.com.br/mastopexia/",
  }),
  Object.freeze({
    padrao: /protese de mama|silicone|implante mamario/,
    sobre: "sobre prótese de mama",
    descricao:
      "A página reúne explicações, dúvidas frequentes e casos reais em contexto educativo",
    url:
      "https://draamandaschroeder.com.br/protese-de-mama/",
  }),
  Object.freeze({
    padrao: /mamoplastia redutora|reducao de mama|reduzir (a )?mama/,
    sobre: "sobre mamoplastia redutora",
    descricao:
      "A página reúne explicações, dúvidas frequentes e casos reais em contexto educativo",
    url:
      "https://draamandaschroeder.com.br/mamoplastia-redutora/",
  }),
  Object.freeze({
    padrao: /braquioplastia|braco/,
    sobre: "sobre braquioplastia",
    descricao:
      "A página explica o procedimento, a recuperação e dúvidas frequentes",
    url: "https://draamandaschroeder.com.br/braquioplastia/",
  }),
  Object.freeze({
    padrao: /ninfoplastia/,
    sobre: "sobre ninfoplastia",
    descricao:
      "A página explica o procedimento, a avaliação e dúvidas frequentes",
    url: "https://draamandaschroeder.com.br/ninfoplastia/",
  }),
  Object.freeze({
    padrao: /contorno corporal|pos bariatrica|emagreci|emagrecimento/,
    sobre: "sobre cirurgia plástica após emagrecimento",
    descricao:
      "O material explica prioridades, etapas e planejamento depois da perda de peso",
    url:
      "https://draamandaschroeder.com.br/conteudos/cirurgia-plastica-apos-emagrecimento/",
  }),
  Object.freeze({
    padrao: /avaliacao facial|rosto|face|facial|dra amanda/,
    sobre: "sobre o trabalho facial da Dra. Amanda",
    descricao:
      "A página explica como funciona a avaliação facial e as possibilidades discutidas em consulta",
    url:
      "https://draamandaschroeder.com.br/avaliacao-facial/",
  }),
]);

const RETOMADAS_MATERIAL_GERAL = Object.freeze({
  sobre: "sobre o trabalho da Dra. Amanda",
  descricao:
    "O site reúne sua formação, foco de atuação e acesso aos procedimentos",
  url: "https://draamandaschroeder.com.br/",
});

function instalarEmailDiarioRetomadas() {
  const nomeFuncao = "enviarEmailDiarioRetomadas";

  ScriptApp.getProjectTriggers()
    .filter(function (acionador) {
      return acionador.getHandlerFunction() === nomeFuncao;
    })
    .forEach(function (acionador) {
      ScriptApp.deleteTrigger(acionador);
    });

  ScriptApp.newTrigger(nomeFuncao)
    .timeBased()
    .everyDays(1)
    .atHour(RETOMADAS_CONFIG.horaEmail)
    .nearMinute(RETOMADAS_CONFIG.minutoEmail)
    .inTimezone(RETOMADAS_CONFIG.fusoHorario)
    .create();

  return {
    ok: true,
    funcao: nomeFuncao,
    horarioAproximado:
      String(RETOMADAS_CONFIG.horaEmail).padStart(2, "0") +
      ":" +
      String(RETOMADAS_CONFIG.minutoEmail).padStart(2, "0"),
    destinatario: RETOMADAS_CONFIG.destinatario,
  };
}

function ativarRetomadasAutomaticas() {
  const arquivo = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const planilhaLeads = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaLeads,
  );

  if (!planilhaLeads) {
    throw new Error("Aba de leads da Dra. Amanda não encontrada.");
  }

  if (typeof garantirEstruturaPreferenciasContato_ === "function") {
    garantirEstruturaPreferenciasContato_(planilhaLeads);
  }

  obterPlanilhaControleRetomadas_(arquivo);
  PropertiesService.getScriptProperties().setProperty(
    RETOMADAS_CONFIG.propriedadeAtiva,
    "true",
  );
  instalarGatilhoRetomadasAutomaticas_();

  return {
    ok: true,
    active: true,
    intervalMinutes: 5,
  };
}

function obterConfiguracaoRetomadasAutomaticasPorModelo_(
  propriedades,
) {
  const store = propriedades ||
    (typeof PropertiesService !== "undefined"
      ? PropertiesService.getScriptProperties()
      : null);
  if (!store || typeof store.getProperty !== "function") {
    return {
      active: false,
      baseActive: false,
      modelActive: false,
      activatedAt: null,
    };
  }

  const baseActive =
    store.getProperty(RETOMADAS_CONFIG.propriedadeAtiva) ===
    "true";
  const modelActive =
    store.getProperty(
      RETOMADAS_CONFIG.propriedadeModeloAutomaticoAtivo,
    ) === "true";
  const activatedAt = dataRetomadaValida_(
    store.getProperty(
      RETOMADAS_CONFIG.propriedadeModeloAutomaticoAtivadoEm,
    ),
  );

  return {
    active: baseActive && modelActive && Boolean(activatedAt),
    baseActive: baseActive,
    modelActive: modelActive,
    activatedAt: activatedAt,
  };
}

function consultarSaudeEndpointRetomadasAutomaticas_(
  propriedades,
  segredo,
) {
  const endpoint =
    propriedades.getProperty(
      RETOMADAS_CONFIG.propriedadeEndpointRetomadaAutomatica,
    ) || RETOMADAS_CONFIG.endpointRetomadaAutomatica;
  let resposta;

  try {
    resposta = UrlFetchApp.fetch(endpoint, {
      method: "get",
      headers: { "x-liv-secret": segredo },
      muteHttpExceptions: true,
    });
  } catch (error) {
    return {
      ok: false,
      error: "endpoint_health_request_failed",
    };
  }

  let corpo = {};
  try {
    corpo = JSON.parse(resposta.getContentText() || "{}");
  } catch (error) {
    corpo = {};
  }

  return {
    ok:
      resposta.getResponseCode() >= 200 &&
      resposta.getResponseCode() < 300 &&
      corpo.ok === true,
    httpStatus: resposta.getResponseCode(),
    scheduledFollowupsEnabled:
      corpo.scheduledFollowupsEnabled === true,
    automaticTemplateEnabled:
      corpo.automaticTemplateEnabled === true,
    templateConfigured: corpo.templateConfigured === true,
    careEnabled: corpo.careEnabled === true,
    birthdayEnabled: corpo.birthdayEnabled === true,
    birthdayTemplateConfigured: corpo.birthdayTemplateConfigured === true,
    patientSideEffectsAllowed:
      corpo.patientSideEffectsAllowed === true,
    automationMode: String(corpo.automationMode || "unknown"),
    error: String(corpo.error || ""),
  };
}

function saudePermiteRetomadasAutomaticasPorModelo_(saude) {
  return Boolean(
    saude &&
      saude.ok === true &&
      saude.scheduledFollowupsEnabled === true &&
      saude.automaticTemplateEnabled === true &&
      saude.templateConfigured === true &&
      saude.patientSideEffectsAllowed === true,
  );
}

function ativarRetomadasAutomaticasPorModelo() {
  const arquivo = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const planilhaLeads = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaLeads,
  );
  if (!planilhaLeads) {
    throw new Error("Aba de leads da Dra. Amanda não encontrada.");
  }

  const propriedades = PropertiesService.getScriptProperties();
  const segredo = propriedades.getProperty(
    RETOMADAS_CONFIG.propriedadeSegredo,
  );
  if (!segredo) {
    throw new Error(
      "A propriedade LEADS_INGEST_SECRET não está configurada.",
    );
  }

  const saude = consultarSaudeEndpointRetomadasAutomaticas_(
    propriedades,
    segredo,
  );
  if (!saudePermiteRetomadasAutomaticasPorModelo_(saude)) {
    throw new Error(
      "O endpoint de retomadas ainda não passou pelo preflight seguro. " +
        "Nenhuma automação foi ativada.",
    );
  }

  if (typeof garantirEstruturaPreferenciasContato_ === "function") {
    garantirEstruturaPreferenciasContato_(planilhaLeads);
  }
  obterPlanilhaControleRetomadas_(arquivo);

  instalarEmailDiarioRetomadas();
  instalarGatilhoRetomadasAutomaticas_();
  const ativadaEm = new Date().toISOString();
  propriedades.setProperties({
    [RETOMADAS_CONFIG.propriedadeAtiva]: "true",
    [RETOMADAS_CONFIG.propriedadeModeloAutomaticoAtivo]: "true",
    [RETOMADAS_CONFIG.propriedadeModeloAutomaticoAtivadoEm]:
      ativadaEm,
  });

  return {
    ok: true,
    active: true,
    automaticTemplateActive: true,
    activatedAt: ativadaEm,
    dailyPlannerTime: "08:00",
    intervalMinutes: 5,
    endpointHealth: saude,
  };
}

function desativarRetomadasAutomaticasPorModelo() {
  const propriedades = PropertiesService.getScriptProperties();
  propriedades.setProperty(
    RETOMADAS_CONFIG.propriedadeModeloAutomaticoAtivo,
    "false",
  );
  propriedades.deleteProperty(
    RETOMADAS_CONFIG.propriedadeModeloAutomaticoAtivadoEm,
  );

  return {
    ok: true,
    active: false,
    baseActive:
      propriedades.getProperty(
        RETOMADAS_CONFIG.propriedadeAtiva,
      ) === "true",
  };
}

function desativarRetomadasAutomaticasPorModeloPelaCentral() {
  const ui = SpreadsheetApp.getUi();
  const resposta = ui.alert(
    "Desativar retomadas automáticas por modelo?",
    "Esta contenção interrompe imediatamente novos planejamentos e envios automáticos por modelo. Retomadas humanas, fila e histórico serão preservados.",
    ui.ButtonSet.YES_NO,
  );

  if (resposta !== ui.Button.YES) {
    return { ok: true, cancelled: true, changed: false };
  }

  const resultado = desativarRetomadasAutomaticasPorModelo();
  ui.alert(
    "Retomadas automáticas desativadas",
    "A trava do Apps Script está inativa e a fila foi preservada. Para concluir a contenção dupla, desligue também a chave automática do endpoint no Netlify e confirme pelo diagnóstico.",
    ui.ButtonSet.OK,
  );
  return resultado;
}

function desativarRetomadasAutomaticas() {
  if (typeof desativarCuidadosProgramados === "function") desativarCuidadosProgramados();
  const propriedades = PropertiesService.getScriptProperties();
  propriedades.setProperty(
    RETOMADAS_CONFIG.propriedadeAtiva,
    "false",
  );
  propriedades.setProperty(
    RETOMADAS_CONFIG.propriedadeModeloAutomaticoAtivo,
    "false",
  );
  propriedades.deleteProperty(
    RETOMADAS_CONFIG.propriedadeModeloAutomaticoAtivadoEm,
  );
  removerGatilhosRetomadasAutomaticas_();
  return { ok: true, active: false };
}

function instalarGatilhoRetomadasAutomaticas_() {
  removerGatilhosRetomadasAutomaticas_();
  ScriptApp.newTrigger(
    RETOMADAS_CONFIG.funcaoGatilhoAutomatico,
  )
    .timeBased()
    .everyMinutes(5)
    .create();
}

function removerGatilhosRetomadasAutomaticas_() {
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    if (
      trigger.getHandlerFunction() ===
      RETOMADAS_CONFIG.funcaoGatilhoAutomatico
    ) {
      ScriptApp.deleteTrigger(trigger);
    }
  });
}

function maiorDataRetomadas_(valores) {
  return (valores || []).reduce(function (maior, valor) {
    const data = dataRetomadaValida_(valor);
    if (!data) return maior;
    return !maior || data.getTime() > maior.getTime()
      ? data
      : maior;
  }, null);
}

function diagnosticarRetomadasAutomaticas() {
  const propriedades = PropertiesService.getScriptProperties();
  const configuracaoModelo =
    obterConfiguracaoRetomadasAutomaticasPorModelo_(propriedades);
  const triggers = ScriptApp.getProjectTriggers();
  const arquivo = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const planilha = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaControle,
  );
  const linhas =
    planilha && planilha.getLastRow() >= 2
      ? planilha
          .getRange(
            2,
            1,
            planilha.getLastRow() - 1,
            RETOMADAS_CONTROLE_HEADERS.length,
          )
          .getValues()
      : [];
  const programadas = linhas.filter(function (linha) {
    return String(linha[10] || "").trim() === "Programada";
  });
  const segredo = propriedades.getProperty(
    RETOMADAS_CONFIG.propriedadeSegredo,
  );
  const endpointHealth = segredo
    ? consultarSaudeEndpointRetomadasAutomaticas_(
        propriedades,
        segredo,
      )
    : { ok: false, error: "secret_missing" };
  const resultado = {
    ok: true,
    checkedAt: new Date().toISOString(),
    baseActive: configuracaoModelo.baseActive,
    automaticTemplateActive: configuracaoModelo.active,
    automaticTemplateFlag: configuracaoModelo.modelActive,
    activatedAt: configuracaoModelo.activatedAt
      ? configuracaoModelo.activatedAt.toISOString()
      : "",
    processorTriggerCount: triggers.filter(function (trigger) {
      return (
        trigger.getHandlerFunction() ===
        RETOMADAS_CONFIG.funcaoGatilhoAutomatico
      );
    }).length,
    dailyEmailTriggerCount: triggers.filter(function (trigger) {
      return trigger.getHandlerFunction() ===
        "enviarEmailDiarioRetomadas";
    }).length,
    queue: {
      totalRows: linhas.length,
      scheduled: programadas.length,
      scheduledAutomaticTemplate: programadas.filter(function (linha) {
        return linha[17] === true;
      }).length,
      scheduledLegacyAutomatic: programadas.filter(function (linha) {
        return (
          linha[17] !== true &&
          String(linha[9] || "").trim() === "Automático"
        );
      }).length,
      scheduledManualApproved: programadas.filter(function (linha) {
        return String(linha[9] || "").trim() ===
          "Automático aprovado";
      }).length,
      lastPlanAt: maiorDataRetomadas_(
        linhas.map(function (linha) {
          return linha[1];
        }),
      ),
      lastAttemptAt: maiorDataRetomadas_(
        linhas.map(function (linha) {
          return linha[12];
        }),
      ),
      lastSentAt: maiorDataRetomadas_(
        linhas.map(function (linha) {
          return linha[13];
        }),
      ),
    },
    endpoint: endpointHealth,
  };

  ["lastPlanAt", "lastAttemptAt", "lastSentAt"].forEach(
    function (campo) {
      resultado.queue[campo] = resultado.queue[campo]
        ? resultado.queue[campo].toISOString()
        : "";
    },
  );
  console.log(JSON.stringify(resultado));
  return resultado;
}

function mostrarDiagnosticoRetomadasAutomaticas() {
  const resultado = diagnosticarRetomadasAutomaticas();
  const endpoint = resultado.endpoint || {};
  const fila = resultado.queue || {};
  const linhas = [
    "Automação-base: " +
      (resultado.baseActive ? "ativa" : "inativa"),
    "Template automático seguro: " +
      (resultado.automaticTemplateActive ? "ativo" : "inativo"),
    "Gatilho do processador: " +
      resultado.processorTriggerCount,
    "Gatilho do e-mail diário: " +
      resultado.dailyEmailTriggerCount,
    "Fila programada: " + fila.scheduled,
    "Fila automática por modelo: " +
      fila.scheduledAutomaticTemplate,
    "Última tentativa: " + (fila.lastAttemptAt || "nenhuma"),
    "Último envio: " + (fila.lastSentAt || "nenhum"),
    "Endpoint pronto: " +
      (saudePermiteRetomadasAutomaticasPorModelo_(endpoint)
        ? "sim"
        : "não"),
  ];

  SpreadsheetApp.getUi().alert(
    "Diagnóstico das retomadas automáticas",
    linhas.join("\n\n"),
    SpreadsheetApp.getUi().ButtonSet.OK,
  );
  return resultado;
}

function enviarEmailDiarioRetomadas() {
  return enviarEmailDiarioRetomadasInterno_(new Date());
}

function testarEmailDiarioRetomadas() {
  return enviarEmailDiarioRetomadasInterno_(new Date());
}

function obterPlanilhaCompromissos_(arquivo) {
  let planilha = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaCompromissos,
  );

  if (planilha) {
    if (
      typeof planilha.getMaxColumns === "function" &&
      planilha.getMaxColumns() < 14 &&
      typeof planilha.insertColumnsAfter === "function"
    ) {
      planilha.insertColumnsAfter(
        planilha.getMaxColumns(),
        14 - planilha.getMaxColumns(),
      );
    }
    planilha.getRange(1, 11).setValue("Motivo da resolução");
    planilha.getRange(1, 12, 1, 3).setValues([["Opportunity ID", "Profissional", "Request ID"]]);
    return planilha;
  }

  planilha = arquivo.insertSheet(
    RETOMADAS_CONFIG.planilhaCompromissos,
  );
  planilha
    .getRange(1, 1, 1, 14)
    .setValues([[
      "Event ID",
      "Telefone",
      "Tipo",
      "Resumo operacional",
      "Responsável",
      "Criado em",
      "Prazo",
      "Status",
      "Resolvido em",
      "Origem",
      "Motivo da resolução",
      "Opportunity ID", "Profissional", "Request ID",
    ]]);
  planilha.setFrozenRows(1);
  planilha.hideSheet();

  return planilha;
}

// A date here creates a manual team task, never an automatic WhatsApp send.
function extrairRetornoHumanoCombinado_(input, previousPatientText) {
  const text = normalizarTextoRetomadas_(input.text);
  const previous = normalizarTextoRetomadas_(previousPatientText);
  if ((input.messageType && input.messageType !== "text") || !text ||
    /\b(?:nao|talvez|posso tentar|se der|quem sabe)\b/.test(text)) return null;
  const action = /\b(?:te (?:chamo|chamarei|ligo|ligarei|retorno|retornarei)|(?:vou|vamos) (?:te |lhe )?(?:chamar|ligar|retornar|entrar em contato)|(?:retorno|retornaremos) (?:para|pra|a voce))\b/;
  const request = /\b(?:me (?:cham(?:ar|[ae])|lig(?:ar|[ae])|retorn(?:ar|[ae]))|entrar em contato comigo|pode retornar)\b/;
  const agreement = /^(?:sim[,.! ]*)?(?:combinado|tudo bem|pode deixar|certo|ok|perfeito)[.! ]*$/;
  const dateText = action.test(text) ? text : agreement.test(text) && request.test(previous) ? previous : "";
  if (!dateText) return null;
  const at = dataRetomadaValida_(input.at);
  if (!at) return null;
  const local = Utilities.formatDate(at, "America/Sao_Paulo", "yyyy-MM-dd");
  const day = new Date(local + "T12:00:00-03:00");
  const explicit = dateText.match(/\b(?:dia\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\b/);
  if (explicit) {
    const year = Number(explicit[3] || local.slice(0, 4));
    const month = Number(explicit[2]), date = Number(explicit[1]);
    const candidate = new Date(Date.UTC(year, month - 1, date, 15));
    if (candidate.getUTCFullYear() !== year || candidate.getUTCMonth() !== month - 1 ||
      candidate.getUTCDate() !== date) return null;
    day.setTime(candidate.getTime());
  } else if (/\bamanha\b/.test(dateText)) {
    day.setUTCDate(day.getUTCDate() + 1);
  } else if (!/\bhoje\b/.test(dateText)) {
    const weekday = dateText.match(/\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?\b/);
    if (!weekday) return null;
    const days = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
    let offset = (days.indexOf(weekday[1]) - day.getUTCDay() + 7) % 7;
    if (offset === 0 && /\b(?:proxima|que vem)\b/.test(dateText)) offset = 7;
    day.setUTCDate(day.getUTCDate() + offset);
  }
  // The default is an internal deadline, not a promised contact time.
  const hour = dateText.match(/\b(?:as|pelas)\s+(\d{1,2})(?::(\d{2})|h(?:(\d{2}))?)?\b/);
  const hours = hour ? Number(hour[1]) : 18;
  const minutes = hour ? Number(hour[2] || hour[3] || 0) : 0;
  if (hours > 23 || minutes > 59) return null;
  day.setUTCHours(hours + 3, minutes, 0, 0);
  if (day.getTime() < at.getTime() || day.getTime() - at.getTime() > 180 * 86400000) return null;
  return { kind: "Retorno combinado", owner: "Equipe", dueAt: day,
    summary: "Cumprir o retorno combinado para " + Utilities.formatDate(day, "America/Sao_Paulo", "dd/MM/yyyy") +
      ". Conferir o assunto e quem será atendido antes de entrar em contato.", source: "WhatsApp — compromisso humano" };
}

function registrarCompromissoPaciente_(input) {
  input = input || {};
  if (input.source === "human_echo") {
    const spreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
    const opportunity = typeof localizarOportunidadeMaisRecentePorTelefone_ === "function"
      ? localizarOportunidadeMaisRecentePorTelefone_(spreadsheet, input.phone) : null;
    const messages = opportunity && typeof collectLeadMessagesForOpportunity_ === "function"
      ? collectLeadMessagesForOpportunity_(spreadsheet.getSheetByName(CONFIG.messageSheetName),
          opportunity.opportunityId, input.phone, opportunity.professional, 24, false) : [];
    const previous = messages.filter(function (message) {
      const age = new Date(input.at).getTime() - new Date(message.at).getTime();
      return message.direction === "IN" && age >= 0 && age <= 86400000;
    }).pop();
    const promise = extrairRetornoHumanoCombinado_(input, previous && previous.text || "");
    if (!promise) return { ok: true, created: false, ignored: true };
    input = Object.assign({}, input, promise);
  }
  const telefone = normalizarTelefoneRetomadas_(
    input.phone,
  );
  const eventId = String(input.eventId || "").trim();

  if (!telefone || !eventId) {
    return { ok: false, error: "invalid_commitment" };
  }

  const arquivo = SpreadsheetApp.openById(
    CONFIG.spreadsheetId,
  );
  const planilha = obterPlanilhaCompromissos_(arquivo);
  const ultimaLinha = planilha.getLastRow();
  const kind = textoCompromissoPaciente_(
    input.kind,
    80,
  );

  const opportunityId = textoCompromissoPaciente_(input.opportunityId, 120);
  const professional = textoCompromissoPaciente_(input.professional, 80);
  const requestId = textoCompromissoPaciente_(input.requestId || eventId, 200);
  if (opportunityId || professional) {
    const crm = arquivo.getSheetByName("_CRM_OPORTUNIDADES");
    const matches = !crm || crm.getLastRow() < 2 ? [] : crm.getRange(2, 1, crm.getLastRow() - 1, 7).getValues()
      .filter(function (row) { return String(row[0] || "") === opportunityId; });
    if (!opportunityId || !professional || matches.length !== 1 ||
      normalizarTelefoneRetomadas_(matches[0][1]) !== telefone || matches[0][3] !== professional || matches[0][6] === "voided") {
      return { ok: false, error: "commitment_identity_unverified" };
    }
  }

  if (ultimaLinha >= 2) {
    const compromissos = planilha
      .getRange(2, 1, ultimaLinha - 1, 14)
      .getDisplayValues();
    const duplicado = compromissos.some(function (linha) {
      return (
        String(linha[0] || "").trim() === eventId ||
        (
          normalizarTelefoneRetomadas_(linha[1]) === telefone &&
          normalizarTextoRetomadas_(linha[2]) ===
            normalizarTextoRetomadas_(kind) && opportunityId && professional && requestId &&
          String(linha[11] || "") === opportunityId &&
          String(linha[12] || "") === professional &&
          String(linha[13] || "") === requestId &&
          normalizarTextoRetomadas_(linha[7]) === "pendente"
        )
      );
    });

    if (duplicado) {
      return { ok: true, duplicate: true };
    }
  }

  const agora = new Date();
  const prazo =
    dataRetomadaValida_(input.dueAt) ||
    new Date(agora.getTime() + 4 * 60 * 60 * 1000);
  planilha.appendRow([
    eventId,
    telefone,
    kind,
    textoCompromissoPaciente_(input.summary, 180),
    textoCompromissoPaciente_(
      input.owner || "Amanda/equipe",
      80,
    ),
    agora,
    prazo,
    "Pendente",
    "",
    textoCompromissoPaciente_(
      input.source || "WhatsApp",
      80,
    ),
    "", opportunityId, professional, requestId,
  ]);

  return { ok: true, created: true };
}

function resolverCompromissosPaciente_(input) {
  input = input || {};
  // Replies do not prove that a commitment was fulfilled. Close one exact task
  // with an explicit reason, as the human Central action already does.
  const commitmentEventId = String(input.commitmentEventId || "").trim();
  const resolutionReason = textoCompromissoPaciente_(input.resolutionReason, 300);
  if (!commitmentEventId || !resolutionReason) {
    return { ok: true, resolved: 0, preserved: true, reason: "explicit_resolution_required" };
  }
  const telefone = normalizarTelefoneRetomadas_(
    input.phone,
  );

  if (!telefone) {
    return { ok: false, error: "invalid_phone" };
  }

  const arquivo = SpreadsheetApp.openById(
    CONFIG.spreadsheetId,
  );
  const planilha = obterPlanilhaCompromissos_(arquivo);

  if (planilha.getLastRow() < 2) {
    return { ok: true, resolved: 0 };
  }

  const valores = planilha
    .getRange(
      2,
      1,
      planilha.getLastRow() - 1,
      10,
    )
    .getValues();
  let resolvidos = 0;
  const agora =
    dataRetomadaValida_(input.at) || new Date();

  valores.forEach(function (linha, indice) {
    if (
      normalizarTelefoneRetomadas_(linha[1]) !== telefone ||
      String(linha[0] || "") !== commitmentEventId ||
      normalizarTextoRetomadas_(linha[7]) !== "pendente"
    ) {
      return;
    }

    planilha.getRange(indice + 2, 8).setValue("Resolvido");
    planilha.getRange(indice + 2, 9).setValue(agora);
    planilha.getRange(indice + 2, 11).setValue(resolutionReason);
    resolvidos += 1;
  });

  return { ok: true, resolved: resolvidos };
}

function listarCompromissosPendentesPaciente_(
  arquivo,
  telefoneInput,
  limiteInput,
  contextInput,
) {
  const telefone = normalizarTelefoneRetomadas_(telefoneInput);
  const limite = Math.max(1, Math.min(10, Number(limiteInput) || 5));

  if (!arquivo || !telefone) return [];

  const planilha = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaCompromissos,
  );
  if (!planilha || planilha.getLastRow() < 2) return [];

  return planilha
    .getRange(2, 1, planilha.getLastRow() - 1, Math.min(14, typeof planilha.getMaxColumns === "function" ? planilha.getMaxColumns() : 10))
    .getValues()
    .reduce(function (pendentes, linha) {
      if (
        normalizarTelefoneRetomadas_(linha[1]) !== telefone ||
        normalizarTextoRetomadas_(linha[7]) !== "pendente" ||
        (contextInput && contextInput.opportunityId && linha[11] && String(linha[11]) !== String(contextInput.opportunityId)) ||
        (contextInput && contextInput.professional && linha[12] && String(linha[12]) !== String(contextInput.professional))
      ) {
        return pendentes;
      }

      const criadoEm = dataRetomadaValida_(linha[5]);
      const prazo = dataRetomadaValida_(linha[6]);
      pendentes.push({
        eventId: textoCompromissoPaciente_(linha[0], 200),
        kind: textoCompromissoPaciente_(linha[2], 80),
        summary: textoCompromissoPaciente_(linha[3], 180),
        owner: textoCompromissoPaciente_(linha[4], 80),
        createdAt: criadoEm ? criadoEm.toISOString() : "",
        dueAt: prazo ? prazo.toISOString() : "",
        status: "pending",
        source: textoCompromissoPaciente_(linha[9], 80),
        opportunityId: textoCompromissoPaciente_(linha[11], 120),
        professional: textoCompromissoPaciente_(linha[12], 80),
        requestId: textoCompromissoPaciente_(linha[13], 200),
      });
      return pendentes;
    }, [])
    .sort(function (a, b) {
      const prazoA = dataRetomadaValida_(a.dueAt);
      const prazoB = dataRetomadaValida_(b.dueAt);
      return (
        (prazoA ? prazoA.getTime() : Number.MAX_SAFE_INTEGER) -
        (prazoB ? prazoB.getTime() : Number.MAX_SAFE_INTEGER)
      );
    })
    .slice(0, limite);
}

function carregarAgendaCompromissosPendentes_(arquivo, agora) {
  const planilha = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaCompromissos,
  );

  if (!planilha || planilha.getLastRow() < 2) return [];

  const hoje = formatarDataRetomadas_(agora, "yyyy-MM-dd");
  const valores = planilha
    .getRange(
      2,
      1,
      planilha.getLastRow() - 1,
      10,
    )
    .getValues();

  return valores.reduce(function (itens, linha) {
    if (normalizarTextoRetomadas_(linha[7]) !== "pendente") {
      return itens;
    }

    const prazo = dataRetomadaValida_(linha[6]);
    if (!prazo) return itens;

    const diasAte = diferencaDiasLocaisRetomadas_(
      agora,
      prazo,
    );
    if (diasAte > 7) return itens;

    const tipo = String(linha[2] || "pendência");
    const resumo =
      String(linha[3] || "").trim() ||
      "Solicitação aguardando retorno humano.";
    const primeiroNome = "paciente";

    itens.push({
      categoria:
        diasAte < 0
          ? "Pendência humana atrasada"
          : "Pendência humana",
      telefone: normalizarTelefoneRetomadas_(linha[1]),
      nome: "",
      horario: formatarDataRetomadas_(prazo, "HH:mm"),
      dataReferencia: formatarDataRetomadas_(
        prazo,
        "yyyy-MM-dd",
      ),
      contexto: tipo + " — " + resumo,
      responsavel:
        String(linha[4] || "").trim() || "Amanda/equipe",
      automatico: false,
      futuro:
        formatarDataRetomadas_(prazo, "yyyy-MM-dd") > hoje,
      prioridade: diasAte < 0 ? 0 : 1,
      sugestao: "",
    });

    return itens;
  }, []);
}

function textoCompromissoPaciente_(valor, limite) {
  return Array.from(String(valor || "").trim())
    .slice(0, limite)
    .join("");
}

function enviarEmailDiarioRetomadasInterno_(agora) {
  const arquivo = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const centralUrl = linkCentralAtendimentoRetomadas_(arquivo);
  const avisosIntegridade = [];
  if (
    typeof atualizarCentralAtendimentoInterno_ === "function"
  ) {
    try {
      atualizarCentralAtendimentoInterno_(arquivo, agora);
    } catch (error) {
      avisosIntegridade.push(
        "A Central não pôde ser atualizada antes do e-mail; confira os dados na planilha antes de decidir.",
      );
      console.error(
        "Não foi possível atualizar a Central de Atendimento antes do e-mail diário.",
        error,
      );
    }
  }
  const planilhaLeads = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaLeads,
  );
  const planilhaMensagens = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaMensagens,
  );
  const planilhaConsultas = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaConsultas,
  );

  if (!planilhaLeads) {
    throw new Error("Aba de leads da Dra. Amanda não encontrada.");
  }

  if (!planilhaMensagens) {
    throw new Error("Histórico de mensagens não encontrado.");
  }

  if (typeof garantirEstruturaPreferenciasContato_ === "function") {
    garantirEstruturaPreferenciasContato_(planilhaLeads);
  }

  if (planilhaConsultas && typeof avisosAgendaProxima_ === "function") {
    try { avisosIntegridade.push(...avisosAgendaProxima_(planilhaConsultas, agora)); }
    catch (_) { avisosIntegridade.push("Não foi possível conferir canal e consentimento das próximas consultas. Revisar os registros internamente."); }
  }
  const agendaCuidadosConsultas = planilhaConsultas
    ? criarAgendaCuidadosConsultas_(planilhaConsultas, agora)
    : [];
  const agendaAprendizado =
    typeof carregarAgendaAprendizadoBot_ === "function"
      ? carregarAgendaAprendizadoBot_(arquivo, agora)
      : [];
  const agendaCuidados = agendaCuidadosConsultas.concat(
    carregarAgendaCompromissosPendentes_(arquivo, agora),
    agendaAprendizado,
  );
  const telefonesComCompromisso = new Set(
    agendaCuidados
      .filter(function (item) {
        return /^Pendência humana/.test(item.categoria);
      })
      .map(function (item) {
        return item.telefone;
      }),
  );
  const planilhaControle = obterPlanilhaControleRetomadas_(arquivo);
  const dataLocal = formatarDataRetomadas_(agora, "yyyy-MM-dd");
  const chavesEnviadasHoje = obterChavesRetomadasEnviadas_(
    planilhaControle,
    dataLocal,
  );
  const identidadesRetomadasRegistradas =
    obterIdentidadesRetomadasRegistradas_(planilhaControle);
  const leadsPorTelefone = carregarLeadsRetomadas_(planilhaLeads);
  const conversasPorTelefone = carregarConversasRetomadas_(
    planilhaMensagens, {includeAuthorship:true},
  );
  const decisoesRetomada = carregarDecisoesCanonicasCentral_(arquivo, conversasPorTelefone, agora);
  const configuracaoModeloAutomatico =
    obterConfiguracaoRetomadasAutomaticasPorModelo_();
  const ultimosHumanos = carregarAtendimentosHumanosRetomadas_(arquivo);
  const candidatos = [];

  Object.keys(conversasPorTelefone).forEach(function (telefone) {
    const lead = leadsPorTelefone[telefone];

    if (
      !lead ||
      lead.neverFollowUp ||
      statusRetomadaEncerrado_(lead.status) ||
      telefonesComCompromisso.has(telefone)
    ) {
      return;
    }

    const conversa = conversasPorTelefone[telefone];
    if (bloqueioRetomadaComercial_(conversa, decisoesRetomada[telefone] || {ambiguous:true},
        ultimosHumanos[telefone])) return;
    const candidato = criarCandidatoRetomada_(
      telefone,
      lead,
      conversa,
      agora,
      dataLocal,
      configuracaoModeloAutomatico,
    );

    const identidadeRetomada = candidato
      ? chaveIdentidadeRetomada_(
          candidato.telefone,
          candidato.ultimaMensagem.messageId,
          candidato.etapa.numero,
        )
      : "";

    if (
      !candidato ||
      chavesEnviadasHoje.has(candidato.chaveDiaria) ||
      identidadesRetomadasRegistradas.has(identidadeRetomada)
    ) {
      return;
    }

    candidatos.push(candidato);
  });

  candidatos.sort(function (a, b) {
    if (a.prioritario !== b.prioritario) {
      return a.prioritario ? -1 : 1;
    }

    if (a.etapa.numero !== b.etapa.numero) {
      return b.etapa.numero - a.etapa.numero;
    }

    return a.ultimoContato.getTime() - b.ultimoContato.getTime();
  });

  const selecionados = candidatos.slice();
  atribuirHorariosRetomadas_(selecionados, agora);

  selecionados.forEach(function (candidato) {
    candidato.responsavel = responsavelRetomada_(candidato);
    candidato.automatico =
      candidato.automaticoPorModelo === true &&
      candidato.responsavel === "bruna" &&
      Boolean(candidato.horario) &&
      !candidato.lead.neverBotReply &&
      !candidato.lead.suspendAutomaticFollowUp;
    if (!candidato.automatico) {
      candidato.responsavel = "equipe";
      candidato.automaticoPorModelo = false;
    }
    candidato.modo = candidato.lead.suspendAutomaticFollowUp
      ? "Suspensa na planilha"
      : candidato.automatico
        ? "Automático"
        : "Manual";
    candidato.sugestao = sugestaoManualAposOfertaRetomada_(candidato);
  });
  // Check the final wording, after personalisation, before writing the queue.
  for (let i=selecionados.length-1;i>=0;i--) {
    const c=selecionados[i];
    if (bloqueioRetomadaComercial_(conversasPorTelefone[c.telefone],decisoesRetomada[c.telefone],
      ultimosHumanos[c.telefone],c.sugestao)) selecionados.splice(i,1);
  }
  selecionados.forEach(function(candidato) {
    if (candidato.automatico && impedimentoAutomacaoRetomada_(decisoesRetomada[candidato.telefone],
      candidato.automaticoPorModelo === true)) {
      candidato.automatico=false; candidato.modo="Manual"; candidato.responsavel="equipe";
      candidato.automaticoPorModelo=false;
    }
  });

  const sugeridosParaEquipe = selecionados.filter(function (candidato) {
    return candidato.responsavel === "equipe";
  });
  const dataApresentacao = formatarDataRetomadas_(
    agora,
    "dd/MM/yyyy",
  );
  const painelUrl =
    typeof linkPainelDecisoesDiarias_ === "function"
      ? linkPainelDecisoesDiarias_(agora)
      : "";
  if (!painelUrl) {
    avisosIntegridade.push(
      "O painel móvel está indisponível; use os links individuais e a Central.",
    );
  }
  let practical = null;
  let registeredBeforeEmail = false;
  if (typeof montarResumoPraticoCuidados_ === "function" && painelUrl) {
    try {
      registrarRetomadasEnviadas_(planilhaControle, selecionados, agora);
      registeredBeforeEmail = true;
      atualizarCentralAtendimentoInterno_(arquivo, agora);
      const panelItems = listarItensPainelDecisoesCentral_(arquivo.getSheetByName(CENTRAL_ATENDIMENTO_CONFIG.sheetName), agora);
      practical = montarResumoPraticoCuidados_(panelItems, dataApresentacao, painelUrl, centralUrl, avisosIntegridade);
    } catch (error) { avisosIntegridade.push("Não foi possível consolidar o resumo do painel. Confira a Central antes de decidir."); }
  }
  const cuidadosEmail = agendaCuidados.concat(
    selecionados.map(converterRetomadaParaCuidadoEmail_),
  );
  const manuaisHoje = cuidadosEmail.filter(function (item) {
    return !item.futuro && !item.automatico;
  }).length;
  const automaticosHoje = cuidadosEmail.filter(function (item) {
    return !item.futuro && item.automatico;
  }).length;
  const futuros = cuidadosEmail.filter(function (item) {
    return item.futuro;
  }).length;
  const integridade = criarIntegridadeEmailRetomadas_(
    cuidadosEmail,
    avisosIntegridade,
  );
  const assunto = practical ? "Clínica LIV — " + practical.manual + " decisões • " + practical.automatic + " envios previstos — " + dataApresentacao :
    (integridade.avisos.length ? "ATENÇÃO — " : "") +
    "Clínica LIV — " +
    manuaisHoje +
    " decisões • " +
    automaticosHoje +
    " automáticos • " +
    futuros +
    " próximos — " +
    dataApresentacao +
    (agendaAprendizado.length
      ? " • " + agendaAprendizado.length + " revisões do bot"
      : "");
  const corpoTexto = montarTextoEmailRetomadas_(
    selecionados,
    sugeridosParaEquipe,
    dataApresentacao,
    agendaCuidados,
    centralUrl,
    painelUrl,
    integridade,
  );
  const corpoHtml = montarHtmlEmailRetomadas_(
    selecionados,
    sugeridosParaEquipe,
    dataApresentacao,
    agendaCuidados,
    centralUrl,
    painelUrl,
    integridade,
  );

  MailApp.sendEmail({
    to: RETOMADAS_CONFIG.destinatario,
    subject: assunto,
    body: practical ? practical.text : corpoTexto,
    htmlBody: practical ? practical.html : corpoHtml,
    name: "Clínica LIV — Agenda de cuidado",
  });

  if (!registeredBeforeEmail) registrarRetomadasEnviadas_(planilhaControle, selecionados, agora);
  if (
    typeof atualizarCentralAtendimentoInterno_ === "function"
  ) {
    try {
      atualizarCentralAtendimentoInterno_(arquivo, agora);
    } catch (error) {
      avisosIntegridade.push(
        "A Central não pôde ser atualizada depois do registro da fila diária; o e-mail contém os itens, mas o painel pode exigir a próxima atualização.",
      );
      console.error(
        "Não foi possível atualizar a Central de Atendimento depois de registrar a fila diária.",
        error,
      );
    }
  }
  limparControleRetomadasAntigo_(planilhaControle, agora);

  return {
    ok: true,
    enviados: selecionados.length,
    ignoradosPorLimite: 0,
    semHorarioSeguro: selecionados.filter(function (candidato) {
      return !candidato.horario;
    }).length,
    sugeridosParaEquipe: sugeridosParaEquipe.length,
    cuidadosHoje: agendaCuidados.filter(function (item) {
      return !item.futuro;
    }).length,
    cuidadosFuturos: agendaCuidados.filter(function (item) {
      return item.futuro;
    }).length,
    revisoesBot: agendaAprendizado.length,
    destinatario: RETOMADAS_CONFIG.destinatario,
    assunto: assunto,
    integridade: integridade,
  };
}

function carregarLeadsRetomadas_(planilha) {
  const ultimaLinha = planilha.getLastRow();
  const resultado = {};

  if (ultimaLinha < 2) {
    return resultado;
  }

  const totalColumns = Math.max(
    typeof planilha.getLastColumn === "function"
      ? planilha.getLastColumn()
      : 25,
    25,
  );
  const headers = planilha
    .getRange(1, 1, 1, totalColumns)
    .getDisplayValues()[0];
  const valores = planilha
    .getRange(2, 1, ultimaLinha - 1, totalColumns)
    .getDisplayValues();
  const neverFollowUpColumn =
    typeof indiceCabecalhoPreferenciaContato_ === "function"
      ? indiceCabecalhoPreferenciaContato_(
          headers,
          "Nunca retomar",
        )
      : -1;
  const neverBotReplyColumn =
    typeof indiceCabecalhoPreferenciaContato_ === "function"
      ? indiceCabecalhoPreferenciaContato_(
          headers,
          "Nunca responder com robô",
        )
      : -1;
  const suspendAutomaticFollowUpColumn =
    typeof indiceCabecalhoPreferenciaContato_ === "function"
      ? indiceCabecalhoPreferenciaContato_(
          headers,
          "Suspender retomada automática",
        )
      : -1;
  const nameColumn = ["Nome", "Nome do paciente"].reduce(
    function (found, header) {
      if (found >= 0) return found;
      return typeof indiceCabecalhoPreferenciaContato_ === "function"
        ? indiceCabecalhoPreferenciaContato_(headers, header)
        : -1;
    },
    -1,
  );

  valores.forEach(function (linha, indice) {
    const telefone = normalizarTelefoneRetomadas_(linha[2]);

    if (!telefone) {
      return;
    }

    resultado[telefone] = {
      linha: indice + 2,
      revisaoRetomada: [40,42,43].map(i => String(linha[i] || "").trim()),
      opportunityId: String(linha[headers.indexOf("Opportunity ID")] || ""),
      owner: String(linha[headers.indexOf("Responsável atual")] || ""),
      expectedParty: String(linha[headers.indexOf("Aguardando ação de")] || ""),
      state: String(linha[headers.indexOf("Status operacional")] || ""),
      nome:
        nameColumn >= 0
          ? String(linha[nameColumn] || "").trim()
          : "",
      referencia: String(linha[1] || "").trim(),
      status: String(linha[4] || "Novo").trim(),
      resumo: String(linha[16] || "").trim(),
      proximaAcao: String(linha[17] || "").trim(),
      origemEvento: String(linha[18] || "").trim(),
      plataforma: String(linha[19] || "").trim(),
      campanha: String(linha[20] || "").trim(),
      criativo: String(linha[21] || "").trim(),
      destino: String(linha[23] || "").trim(),
      referenciaCompleta: String(linha[24] || "").trim(),
      neverFollowUp:
        neverFollowUpColumn >= 0 &&
        typeof valorAtivoPreferenciaContato_ === "function" &&
        valorAtivoPreferenciaContato_(
          linha[neverFollowUpColumn],
        ),
      neverBotReply:
        neverBotReplyColumn >= 0 &&
        typeof valorAtivoPreferenciaContato_ === "function" &&
        valorAtivoPreferenciaContato_(
          linha[neverBotReplyColumn],
        ),
      suspendAutomaticFollowUp:
        suspendAutomaticFollowUpColumn >= 0 &&
        typeof valorAtivoPreferenciaContato_ === "function" &&
        valorAtivoPreferenciaContato_(
          linha[suspendAutomaticFollowUpColumn],
        ),
    };
  });

  return resultado;
}

function carregarConversasRetomadas_(planilha, options) {
  const ultimaLinha = planilha.getLastRow();
  const resultado = {};

  if (ultimaLinha < 2) {
    return resultado;
  }

  const valores = planilha
    .getRange(2, 1, ultimaLinha - 1, options && options.includeAuthorship ? 13 : 7)
    .getValues();

  valores.forEach(function (linha) {
    const telefone = normalizarTelefoneRetomadas_(linha[0]);
    const dataHora = dataRetomadaValida_(linha[2]);
    const texto = String(linha[5] || "").trim();
    const messageId = String(linha[3] || "").trim();

    if (!telefone || !dataHora || !messageId) {
      return;
    }

    if (!resultado[telefone]) {
      resultado[telefone] = [];
    }

    resultado[telefone].push({
      direcao:
        String(linha[1] || "").toUpperCase() === "OUT"
          ? "OUT"
          : "IN",
      dataHora: dataHora,
      messageId: messageId,
      texto: texto,
      ...(options && options.includeAuthorship ? { source: ["human", "humano", "equipe_humana", "equipe humana"].includes(String(linha[10] || "").trim().toLowerCase()) ? "human" :
        ["bruna", "patient"].includes(String(linha[10] || "")) ? String(linha[10]) : "unknown", opportunityId: String(linha[7] || ""), professional: String(linha[8] || ""), messageType: String(linha[12] || ""), eventId: String(linha[4] || "") } : {}),
    });
  });

  Object.keys(resultado).forEach(function (telefone) {
    resultado[telefone].sort(function (a, b) {
      return a.dataHora.getTime() - b.dataHora.getTime();
    });
  });

  return resultado;
}

function carregarAtendimentosHumanosRetomadas_(arquivo) {
  const nomePlanilha =
    typeof CONFIG !== "undefined" && CONFIG.humanTakeoverSheetName
      ? CONFIG.humanTakeoverSheetName
      : "_WHATSAPP_ATENDIMENTO_HUMANO";
  const planilha = arquivo.getSheetByName(nomePlanilha);
  const resultado = {};
  if (!planilha || planilha.getLastRow() < 2) return resultado;

  planilha
    .getRange(2, 1, planilha.getLastRow() - 1, 6)
    .getValues()
    .forEach(function (linha) {
      const telefone = normalizarTelefoneRetomadas_(linha[2]);
      const dataHora = dataRetomadaValida_(linha[3]);
      if (!telefone || !dataHora) return;
      if (
        !resultado[telefone] ||
        dataHora.getTime() >= resultado[telefone].getTime()
      ) {
        resultado[telefone] = dataHora;
      }
    });

  return resultado;
}

// A sugestão comercial nunca assume uma obrigação assistencial ou uma decisão
// da equipe. O mesmo veto vale no resumo diário, na Central e no disparador.
function textoComparavelRetomada_(texto) {
  return normalizarTextoRetomadas_(texto).replace(/[^a-z0-9]+/g, " ").trim();
}

function impedimentoAutomacaoRetomada_(decisao, seguro) {
  if (!decisao || decisao.ambiguous) return "unverified_opportunity";
  if (decisao.owner === "human_team") return "human_takeover_active";
  if (decisao.expectedParty === "patient") return "waiting_for_patient";
  if (decisao.owner !== "bruna" || decisao.expectedParty !== "clinic") return "unverified_opportunity";
  if (seguro !== true) return "automatic_template_not_eligible";
  return "";
}

// Same bounded commercial veto in Retomadas.gs and the scheduled endpoint.
// A courtesy is not a new request. Never treat this signal as proof of booking.
function impedimentoComercialAgenda_(turns, status) {
  if (/^(?:consulta (?:agendada|marcada|confirmada|realizada)|appointment_scheduled|consultation_completed|paciente convertido)$/.test(status))
    return "patient_closed";
  const courtesy = /^(?:muito |super )?(?:obrigad[ao]|obg|ok|certo|entendi|ta bom|tudo bem|combinado|perfeito|valeu)(?:[,!.\s]+(?:obrigad[ao]|obg|ok))*[!.\s👍🙏❤️]*$/u;
  const booked = /(?:^|[.!;,]\s*)(?:(?:eu )?ja (?:(?:marquei|agendei)(?: (?:a |uma |minha )?(?:consulta|avaliacao))?|tenho (?:a )?consulta (?:agendada|marcada))|(?:a |minha |sua )?consulta (?:ja )?(?:(?:esta|foi|ficou) )?(?:agendada|marcada|confirmada))(?:$|[.!;,]| (?:com |para |pra |na |no |pelo |as |dia ))/;
  let reason = "";
  for (const turn of turns) {
    if (!turn.text || courtesy.test(turn.text) || /^(?:👍|🙏|❤️)+$/u.test(turn.text)) continue;
    const declared = turn.text.split(/[!;]|\.(?=\s|$)/).some(part =>
      !part.includes("?") && booked.test(part.trim()));
    if (turn.direction === "IN") {
      if (/\b(?:(?:prefiro|preferia) nao receber|nao (?:quero|desejo|gostaria de) (?:mais )?receber|nao (?:me )?(?:mandem?|enviem?)) (?:mais )?(?:novos? |outros? |nenhum )?lembretes?\b/.test(turn.text) ||
          /\b(?:prefiro (?:pausar|parar)|(?:eu )?mesm[ao] (?:volto|retorno|entro em contato)|(?:volto|retorno|entro em contato) quando (?:eu )?(?:quiser|puder|decidir)|nao quero (?:marcar|agendar) (?:agora|por enquanto))\b/.test(turn.text))
        reason = "patient_decision_pause";
      else if (declared) reason = "patient_closed";
      else reason = "";
    } else if (turn.direction === "OUT") {
      if (declared) reason = "patient_closed";
      else if (/\b(?:pedi a equipe(?: da dra\.? amanda)? que confira|a equipe vai conferir a agenda|encaminhei (?:sua preferencia de horario|seu pedido de agendamento)|vou conferir (?:a agenda|os horarios))\b/.test(turn.text))
        reason = "human_commitment_pending";
      else if (reason === "human_commitment_pending" && /\b(?:conferi a agenda|tenho estes horarios|horarios disponiveis|nao encontrei horario)\b/.test(turn.text))
        reason = "";
    }
  }
  return reason;
}

function bloqueioRetomadaComercial_(conversa, decisao, atendimento, sugestao) {
  const mensagens = conversa || [];
  if (mensagens.some(m => m.direcao === "IN" &&
      contatoRecusadoPelaPessoa_(normalizarTextoRetomadas_(m.texto)))) return "contact_refused";
  const agenda = impedimentoComercialAgenda_(mensagens.map(m => ({direction:m.direcao, text:normalizarTextoRetomadas_(m.texto)})), normalizarTextoRetomadas_(decisao?.status));
  if (agenda) return agenda;
  const pedido = ultimaEntradaRelevanteRetomada_(mensagens);
  if (pedido && interesseEncerradoPelaPessoa_(normalizarTextoRetomadas_(pedido.texto))) return "patient_decision_pause";
  const entrada = mensagens.slice().reverse().find(m => m.direcao === "IN");
  const ultima = mensagens[mensagens.length - 1];
  const humana = dataRetomadaValida_(atendimento);
  if (entrada && ((humana && humana >= entrada.dataHora) ||
      mensagens.slice(mensagens.lastIndexOf(entrada)+1).some(m =>
        m.direcao === "OUT" && ["human","humano","equipe_humana","equipe humana"].includes(m.source || m.origem)))) {
    return "human_takeover_active";
  }
  if (decisao) {
    if (decisao.owner === "human_team" || decisao.responsavelAtual === "human_team") return "human_takeover_active";
    if (decisao.expectedParty === "patient" || decisao.waitingFor === "patient" ||
        decisao.aguardandoAcaoDe === "patient") return "waiting_for_patient";
    if (decisao.ambiguous || (decisao.state && decisao.state !== "open") ||
        (decisao.professional && decisao.professional !== "amanda") ||
        (ultima && ultima.opportunityId && decisao.opportunityId && ultima.opportunityId !== decisao.opportunityId) ||
        (decisao.updatedAt && ultima && ultima.dataHora > decisao.updatedAt)) return "unverified_opportunity";
  }
  const proposto = textoComparavelRetomada_(sugestao);
  if (proposto && mensagens.some(m => m.direcao === "OUT" &&
      textoComparavelRetomada_(m.texto) === proposto)) return "repeat_outbound";
  return "";
}

function criarCandidatoRetomada_(
  telefone,
  lead,
  conversa,
  agora,
  dataLocal,
  configuracaoModeloAutomatico,
) {
  if (!conversa.length) {
    return null;
  }

  if (bloqueioRetomadaComercial_(conversa, lead, lead.ultimoAtendimentoHumano)) return null;
  const ultimaMensagem = conversa[conversa.length - 1];

  if (
    ultimaMensagem.direcao !== "OUT" ||
    !ultimaMensagem.texto ||
    (typeof mensagemConviteAvaliacaoGoogle_ === "function" && mensagemConviteAvaliacaoGoogle_(ultimaMensagem.texto)) ||
    mensagemSemRetomada_(ultimaMensagem.texto)
  ) {
    return null;
  }

  if (retornoFuturoRecente_(conversa, agora)) {
    return null;
  }

  if (conversaTemPromessaHumanaPendente_(conversa)) {
    return null;
  }

  if (!conversaTemConvitePendenteRetomada_(conversa)) {
    return null;
  }

  const diasSemResposta = diferencaDiasLocaisRetomadas_(
    ultimaMensagem.dataHora,
    agora,
  );

  if (
    diasSemResposta < 1 ||
    diasSemResposta > RETOMADAS_CONFIG.maximoDiasSemResposta
  ) {
    return null;
  }

  const quantidadeContatos = proximaEtapaRetomada_(conversa);
  const engajamento = classificarEngajamentoRetomada_(conversa);
  const maximoContatos = 2;

  if (
    quantidadeContatos < 1 ||
    quantidadeContatos > maximoContatos
  ) {
    return null;
  }

  const etapa = RETOMADAS_ETAPAS[Math.min(
    quantidadeContatos,
    RETOMADAS_ETAPAS.length,
  ) - 1];

  if (
    diasSemResposta < etapa.diasMinimos ||
    diasSemResposta > etapa.diasMaximos
  ) {
    return null;
  }

  const contextoPaciente = normalizarTextoRetomadas_([
    lead.status,
    lead.resumo,
    lead.proximaAcao,
    lead.referencia,
    lead.plataforma,
    lead.campanha,
    lead.criativo,
    lead.destino,
    lead.referenciaCompleta,
    conversa
      .filter(function (mensagem) {
        return mensagem.direcao === "IN";
      })
      .map(function (mensagem) {
        return mensagem.texto;
      })
      .join(" "),
  ].join(" "));
  const contextoAutoral = contextoAutoralRetomada_(conversa);
  const contextoAgenda = intencaoAgendaRetomada_(
    conversa,
    contextoAutoral,
  );
  const contextoPreco =
    /valor|preco|orcamento|pagamento|parcel/.test(
      contextoAutoral,
    );
  const contextoValorConsulta =
    contextoPreco &&
    contextoValorConsultaRetomada_(
      conversa,
      contextoAutoral,
    );
  const contextoLocalAtendimento =
    /endereco|onde fica|localizacao|qual (?:e )?o local|como chegar/.test(
      contextoAutoral,
    );
  const contextoQualificado =
    normalizarTextoRetomadas_(lead.status) === "qualificado" ||
    /interesse real|quer (?:fazer|marcar|agendar)|gostaria de (?:fazer|marcar|agendar)/.test(
      contextoAutoral,
    );
  const objecao = classificarObjecaoRetomada_(contextoAutoral);
  const assuntoRetomada = identificarAssuntoSeguroRetomada_(
    lead,
    conversa,
  );
  const ultimaEntrada = conversa
    .slice()
    .reverse()
    .find(function (mensagem) {
      return mensagem.direcao === "IN";
    });
  const janelaWhatsappAte = ultimaEntrada
    ? new Date(
        ultimaEntrada.dataHora.getTime() +
          RETOMADAS_CONFIG.janelaWhatsAppMinutos * 60 * 1000,
      )
    : null;

  if (!retomadaComercialPermitida_(contextoPaciente)) {
    return null;
  }

  const prioritario = contextoAgenda || contextoPreco;
  const material = selecionarMaterialRetomada_(
    lead,
    conversa,
    contextoPaciente,
    etapa.numero,
    prioritario,
    assuntoRetomada,
  );

  const candidato = {
    telefone: telefone,
    lead: lead,
    ultimaMensagem: ultimaMensagem,
    ultimoContato: ultimaMensagem.dataHora,
    diasSemResposta: diasSemResposta,
    etapa: etapa,
    prioritario: prioritario,
    contextoAgenda: contextoAgenda,
    contextoPreco: contextoPreco,
    contextoValorConsulta: contextoValorConsulta,
    contextoLocalAtendimento: contextoLocalAtendimento,
    contextoQualificado: contextoQualificado,
    objecao: objecao,
    assuntoRetomada: assuntoRetomada,
    engajamento: engajamento,
    ultimaEntrada: ultimaEntrada || null,
    janelaWhatsappAte: janelaWhatsappAte,
    janelaAutomaticaPlanejavel: null,
    horario: "",
    sugestao: sugerirMensagemRetomada_(
      etapa.numero,
      prioritario,
      material,
      contextoAgenda,
      contextoPreco,
      objecao,
      contextoQualificado,
      assuntoRetomada,
      lead.nome,
      contextoValorConsulta,
      contextoLocalAtendimento,
      conversa,
    ),
    chaveDiaria: [
      dataLocal,
      telefone,
      ultimaMensagem.messageId,
      etapa.numero,
    ].join("|"),
  };

  const configuracao = configuracaoModeloAutomatico || {
    active: false,
    activatedAt: null,
  };
  const ativadaEm = dataRetomadaValida_(configuracao.activatedAt);
  candidato.templateAutomaticoElegivel = Boolean(
    configuracao.active === true &&
      ativadaEm &&
      lead.neverBotReply !== true &&
      lead.suspendAutomaticFollowUp !== true &&
      ultimaMensagem.dataHora.getTime() >= ativadaEm.getTime() &&
      retomadaAutomaticaPorModeloEstrita_(
        {
          etapa: etapa.numero,
          messageIdBase: ultimaMensagem.messageId,
          sugestao: candidato.sugestao,
        },
        conversa,
      ),
  );
  candidato.alvoAutomaticoModelo = candidato.templateAutomaticoElegivel
    ? new Date(
        ultimaMensagem.dataHora.getTime() +
          RETOMADAS_CONFIG.minimoHorasRetomadaAutomaticaModelo *
            60 *
            60 *
            1000,
      )
    : null;

  if (bloqueioRetomadaComercial_(conversa, lead, null, candidato.sugestao)) return null;
  const revisada = textoPorDuvidaRetomada_(candidato, conversa);
  if (revisada !== candidato.sugestao && bloqueioRetomadaComercial_(conversa, lead, null, revisada)) return null;
  // Preserve empty drafts and template eligibility. Route an existing cost question to the same review as "qual o valor".
  if (revisada && !candidato.templateAutomaticoElegivel && /\b(?:quanto custa|custa quanto)\b/.test(contextoAutoral)) {
    candidato.contextoPreco = true;
  }
  candidato.sugestao = revisada;
  return candidato;
}

function normalizarTextoRetomadaModelo_(texto) {
  return normalizarTextoRetomadas_(texto)
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function identificarProcedimentoRetomadaModelo_(texto) {
  const normalizado = normalizarTextoRetomadaModelo_(texto);
  const encontrado = RETOMADAS_MODELO_PROCEDIMENTOS.find(
    function (procedimento) {
      return procedimento.padrao.test(normalizado);
    },
  );
  return encontrado ? encontrado.id : "";
}

function frasesProcedimentoRetomadaModelo_(procedimentoId) {
  const procedimento = RETOMADAS_MODELO_PROCEDIMENTOS.find(
    function (item) {
      return item.id === procedimentoId;
    },
  );
  return procedimento ? procedimento.frases : [];
}

function removerSufixoOperacionalRetomadaModelo_(texto) {
  return String(texto || "").replace(
    /\b(?:ref(?:er[eê]ncia)?\.?|jid)\s*:?.*$/i,
    "",
  );
}

function entradaGenericaExataRetomadaModelo_(
  texto,
  procedimentoId,
) {
  const normalizado = normalizarTextoRetomadaModelo_(
    removerSufixoOperacionalRetomadaModelo_(texto),
  ).replace(/^ola\s+/, "");
  const frases = frasesProcedimentoRetomadaModelo_(procedimentoId);

  return frases.some(function (frase) {
    return [
      "quero saber sobre " + frase,
      "quero saber sobre " + frase + " com a dra amanda",
      "tenho interesse em " + frase,
      "tenho interesse em " + frase + " com a dra amanda",
      "tenho interesse em " +
        frase +
        " e gostaria de entender melhor como funciona a avaliacao",
      "tenho interesse em " +
        frase +
        " com a dra amanda e gostaria de entender melhor como funciona a avaliacao",
    ].includes(normalizado);
  });
}

function saidaBrunaExataRetomadaModelo_(texto, procedimentoId) {
  const normalizado = normalizarTextoRetomadaModelo_(texto);
  const marcador = " eu sou a bruna concierge da clinica liv";
  const indiceMarcador = normalizado.indexOf(marcador);

  if (indiceMarcador <= 0) return false;

  const saudacao = normalizado.slice(0, indiceMarcador);
  if (!/^ola(?: [a-z0-9]{1,40}){0,4}$/.test(saudacao)) {
    return false;
  }

  let restante = normalizado
    .slice(indiceMarcador + marcador.length)
    .trim();
  if (restante.indexOf("faria lima ") === 0) {
    restante = restante.slice("faria lima ".length);
  }

  const frases = frasesProcedimentoRetomadaModelo_(procedimentoId);
  return frases.some(function (frase) {
    const perguntas = [
      "o que voce gostaria de entender primeiro",
      "como posso te chamar",
      "qual e a sua principal duvida",
      "o que voce gostaria de entender primeiro sobre " + frase,
    ];
    if (procedimentoId === "cervical") {
      perguntas.push(
        "o que mais chamou sua atencao no pescoco quando decidiu procurar uma avaliacao",
      );
    }

    return perguntas.some(function (pergunta) {
      return (
        restante ===
        "posso te orientar sobre " + frase + " " + pergunta
      );
    });
  });
}

function sugestaoExataRetomadaModelo_(texto, procedimentoId) {
  const normalizado = normalizarTextoRetomadaModelo_(texto);
  const frases = frasesProcedimentoRetomadaModelo_(procedimentoId);

  return frases.some(function (frase) {
    return [
      "ola queria retomar nossa conversa sobre " +
        frase +
        " ficou alguma duvida que eu possa esclarecer para voce se preferir tambem posso explicar como funciona a avaliacao com a dra amanda para voce entender esse proximo passo com calma",
      "ola voce comentou que queria saber sobre " + frase +
        " me conta voce ja tem alguma mudanca em mente ou esta comecando a pesquisar",
      "ola voce comentou que queria saber sobre " + frase +
        " podemos comecar por uma duvida pratica voce prefere saber sobre o procedimento ou sobre a recuperacao",
      "ola sobre " + frase +
        " posso te ajudar com uma duvida pratica como se organizar para a recuperacao quer que eu te explique",
      "ola sobre " + frase +
        " voce prefere entender como funciona o procedimento ou como sao definidos os valores",
    ].includes(normalizado);
  });
}

function retomadaAutomaticaPorModeloEstrita_(
  plano,
  conversa,
) {
  if (
    !plano ||
    Number(plano.etapa || 0) !== 1 ||
    !Array.isArray(conversa) ||
    conversa.length !== 2
  ) {
    return false;
  }

  const entrada = conversa[0];
  const saida = conversa[1];
  const entradaEm = dataRetomadaValida_(entrada && entrada.dataHora);
  const saidaEm = dataRetomadaValida_(saida && saida.dataHora);
  if (
    !entrada ||
    !saida ||
    entrada.direcao !== "IN" ||
    saida.direcao !== "OUT" ||
    !entradaEm ||
    !saidaEm ||
    saidaEm.getTime() < entradaEm.getTime() ||
    !plano.messageIdBase ||
    String(saida.messageId || "").trim() !==
      String(plano.messageIdBase || "").trim()
  ) {
    return false;
  }

  const textoEntrada = normalizarTextoRetomadaModelo_(entrada.texto);
  const textoSaida = normalizarTextoRetomadaModelo_(saida.texto);
  const sugestao = normalizarTextoRetomadaModelo_(plano.sugestao);
  const procedimento = identificarProcedimentoRetomadaModelo_(
    textoEntrada,
  );
  if (
    !procedimento ||
    identificarProcedimentoRetomadaModelo_(textoSaida) !==
      procedimento ||
    identificarProcedimentoRetomadaModelo_(sugestao) !==
      procedimento ||
    RETOMADAS_MODELO_CONTEXTO_SENSIVEL.test(
      [textoEntrada, textoSaida, sugestao].join(" "),
    )
  ) {
    return false;
  }

  return Boolean(
    entradaGenericaExataRetomadaModelo_(
      entrada.texto,
      procedimento,
    ) &&
      saidaBrunaExataRetomadaModelo_(
        saida.texto,
        procedimento,
      ) &&
      sugestaoExataRetomadaModelo_(
        plano.sugestao,
        procedimento,
      ) &&
      !/https?:\/\//i.test(String(plano.sugestao || "")),
  );
}

function contarContatosSaidaRetomadas_(conversa) {
  let ultimaEntrada = -1;

  for (let indice = conversa.length - 1; indice >= 0; indice -= 1) {
    if (conversa[indice].direcao === "IN") {
      ultimaEntrada = indice;
      break;
    }
  }

  const saidas = conversa
    .slice(ultimaEntrada + 1)
    .filter(function (mensagem) {
      return mensagem.direcao === "OUT";
    });

  if (!saidas.length) {
    return 0;
  }

  const limiteMesmoContato =
    RETOMADAS_CONFIG.intervaloMesmoContatoHoras *
    60 *
    60 *
    1000;
  let contatos = 1;
  let inicioContato = saidas[0].dataHora.getTime();

  for (let indice = 1; indice < saidas.length; indice += 1) {
    const instante = saidas[indice].dataHora.getTime();

    if (instante - inicioContato > limiteMesmoContato) {
      contatos += 1;
      inicioContato = instante;
    }
  }

  return contatos;
}

function proximaEtapaRetomada_(conversa) {
  const quantidadeContatos = contarContatosSaidaRetomadas_(
    conversa,
  );

  if (!quantidadeContatos) return 0;

  return (
    quantidadeContatos +
    (primeiroContatoSaidaEhRetomada_(conversa) ? 1 : 0)
  );
}

function primeiroContatoSaidaEhRetomada_(conversa) {
  let ultimaEntrada = -1;

  for (let indice = conversa.length - 1; indice >= 0; indice -= 1) {
    if (conversa[indice].direcao === "IN") {
      ultimaEntrada = indice;
      break;
    }
  }

  const saidas = conversa
    .slice(ultimaEntrada + 1)
    .filter(function (mensagem) {
      return mensagem.direcao === "OUT";
    });

  if (!saidas.length) return false;

  const inicioPrimeiroContato = saidas[0].dataHora.getTime();
  const limiteMesmoContato =
    RETOMADAS_CONFIG.intervaloMesmoContatoHoras *
    60 *
    60 *
    1000;
  const ultimaMensagemEntrada =
    ultimaEntrada >= 0 ? conversa[ultimaEntrada] : null;

  return saidas.some(function (mensagem) {
    if (
      mensagem.dataHora.getTime() - inicioPrimeiroContato >
      limiteMesmoContato
    ) {
      return false;
    }

    const messageId = String(mensagem.messageId || "")
      .trim()
      .toLowerCase();
    const texto = normalizarTextoRetomadas_(mensagem.texto);
    const dataEntrada = dataRetomadaValida_(
      ultimaMensagemEntrada && ultimaMensagemEntrada.dataHora,
    );
    const dataSaida = dataRetomadaValida_(mensagem.dataHora);
    const intervaloDesdeEntrada =
      dataEntrada && dataSaida
        ? dataSaida.getTime() - dataEntrada.getTime()
        : 0;
    const retomadaHumanaTardia =
      intervaloDesdeEntrada > limiteMesmoContato &&
      /(?:^|\s)(?:(?:gostaria|queria)\s+de\s+dar\s+continuidade\s+(?:ao|a)\s+(?:atendimento|conversa)|voce\s+gostaria\s+de\s+mais\s+informacoes?\s+sobre\s+(?:a\s+)?(?:consulta|avaliacao))/.test(
        texto,
      );

    return (
      messageId.indexOf("scheduled-followup-") === 0 ||
      retomadaHumanaTardia ||
      /(?:^|\s)(?:so\s+)?pass(?:ando|ei)\s+(?:por\s+aqui\s+)?para\s+(?:saber|ver|perguntar)|(?:^|\s)(?:queria|vim)\s+retomar\s+(?:a\s+|nossa\s+)?(?:conversa|mensagem|avaliacao|contato)|(?:^|\s)retomando\s+(?:a\s+|nossa\s+)?(?:conversa|mensagem|avaliacao|contato)|(?:^|\s)volt(?:ando|ei)\s+(?:a|ao|para)\s+(?:nossa\s+)?(?:conversa|mensagem|avaliacao|contato)|(?:^|\s)lembrei\s+(?:da|de)\s+(?:nossa\s+)?(?:conversa|mensagem)/.test(
        texto,
      )
    );
  });
}

function atribuirHorariosRetomadas_(candidatos, agora) {
  const instante = dataRetomadaValida_(agora) || new Date();
  const horariosAutomaticosOcupados = {};
  let indiceManual = 0;

  candidatos
    .filter(function (candidato) {
      return responsavelRetomada_(candidato) === "bruna";
    })
    .sort(function (a, b) {
      const limiteA = dataRetomadaValida_(a.janelaWhatsappAte);
      const limiteB = dataRetomadaValida_(b.janelaWhatsappAte);
      return (
        (limiteA ? limiteA.getTime() : Number.MAX_SAFE_INTEGER) -
        (limiteB ? limiteB.getTime() : Number.MAX_SAFE_INTEGER)
      );
    })
    .forEach(function (candidato) {
      const planejamentoModelo = candidato.templateAutomaticoElegivel
        ? planejarRetomadaAutomaticaPorModelo_(
            candidato,
            instante,
            horariosAutomaticosOcupados,
          )
        : null;
      if (planejamentoModelo) {
        candidato.janelaAutomaticaPlanejavel = true;
        candidato.responsavel = "bruna";
        candidato.horario = planejamentoModelo.horario;
        candidato.programadaPara = planejamentoModelo.programadaPara;
        candidato.deliveryModePlanejado = "template";
        candidato.automaticoPorModelo = true;
        candidato.futuro =
          formatarDataRetomadas_(
            planejamentoModelo.programadaPara,
            "yyyy-MM-dd",
          ) > formatarDataRetomadas_(instante, "yyyy-MM-dd");
        horariosAutomaticosOcupados[
          planejamentoModelo.chaveHorario
        ] = true;
        if (!candidato.futuro) {
          horariosAutomaticosOcupados[
            planejamentoModelo.horario
          ] = true;
        }
        return;
      }

      const horario = horarioAutomaticoCompativelRetomada_(
        candidato,
        instante,
        horariosAutomaticosOcupados,
      );

      candidato.janelaAutomaticaPlanejavel = Boolean(horario);
      candidato.responsavel = horario ? "bruna" : "equipe";
      candidato.horario = horario;
      candidato.programadaPara = horario
        ? dataHoraProgramadaRetomada_(instante, horario)
        : "";
      candidato.deliveryModePlanejado = horario ? "text" : "";
      candidato.automaticoPorModelo = false;
      candidato.futuro = false;
      if (horario) {
        horariosAutomaticosOcupados[horario] = true;
      }
    });

  candidatos.forEach(function (candidato) {
    candidato.responsavel = responsavelRetomada_(candidato);

    if (candidato.responsavel === "bruna" && candidato.horario) {
      return;
    }

    candidato.horario = horarioRetomadaPorIndice_(
      RETOMADAS_CONFIG.horariosRegulares,
      indiceManual,
    );
    candidato.programadaPara = "";
    candidato.deliveryModePlanejado = "";
    candidato.automaticoPorModelo = false;
    candidato.futuro = false;
    indiceManual += 1;
  });
}

function planejarRetomadaAutomaticaPorModelo_(
  candidato,
  agora,
  horariosOcupados,
) {
  const ultimoContato = dataRetomadaValida_(
    candidato && candidato.ultimoContato,
  );
  const alvo = dataRetomadaValida_(
    candidato && candidato.alvoAutomaticoModelo,
  );
  const instante = dataRetomadaValida_(agora);
  if (
    !candidato ||
    candidato.templateAutomaticoElegivel !== true ||
    !ultimoContato ||
    !alvo ||
    !instante
  ) {
    return null;
  }

  const limite = new Date(
    ultimoContato.getTime() +
      RETOMADAS_CONFIG.maximoHorasRetomadaAutomaticaModelo *
        60 *
        60 *
        1000 -
      RETOMADAS_CONFIG.margemExecucaoPlanejadaMinutos *
        60 *
        1000,
  );
  const margem =
    RETOMADAS_CONFIG.margemExecucaoPlanejadaMinutos * 60 * 1000;
  const intervalo =
    RETOMADAS_CONFIG.intervaloPlanejamentoAutomaticoMinutos *
    60 *
    1000;
  let cursor = new Date(
    Math.ceil(
      Math.max(alvo.getTime(), instante.getTime() + margem) /
        intervalo,
    ) * intervalo,
  );
  const ocupados = horariosOcupados || {};

  for (let tentativa = 0; tentativa < 300; tentativa += 1) {
    if (cursor.getTime() > limite.getTime()) return null;

    const horario = formatarDataRetomadas_(cursor, "HH:mm");
    const partes = horario.split(":").map(Number);
    const minutos = partes[0] * 60 + partes[1];
    const inicio = RETOMADAS_CONFIG.horaInicioRetomadas * 60;
    const fim = RETOMADAS_CONFIG.horaFimRetomadas * 60;

    if (minutos < inicio) {
      cursor = dataHoraProgramadaRetomada_(cursor, "09:00");
      continue;
    }
    if (minutos >= fim) {
      cursor = dataHoraProgramadaRetomada_(
        new Date(cursor.getTime() + 24 * 60 * 60 * 1000),
        "09:00",
      );
      continue;
    }

    const chaveHorario =
      formatarDataRetomadas_(cursor, "yyyy-MM-dd") +
      "|" +
      horario;
    const mesmaData =
      formatarDataRetomadas_(cursor, "yyyy-MM-dd") ===
      formatarDataRetomadas_(instante, "yyyy-MM-dd");
    if (
      !ocupados[chaveHorario] &&
      !(mesmaData && ocupados[horario])
    ) {
      return {
        horario: horario,
        programadaPara: cursor,
        chaveHorario: chaveHorario,
      };
    }

    cursor = new Date(cursor.getTime() + intervalo);
  }

  return null;
}

function horarioAutomaticoCompativelRetomada_(
  candidato,
  agora,
  horariosOcupados,
) {
  const limite = dataRetomadaValida_(
    candidato && candidato.janelaWhatsappAte,
  );
  const instante = dataRetomadaValida_(agora);
  if (!limite || !instante || limite.getTime() <= instante.getTime()) {
    return "";
  }

  const preferencias = RETOMADAS_CONFIG.horariosPrioritarios.concat(
    RETOMADAS_CONFIG.horariosResgateAutomaticos || [],
  );
  const ocupados = horariosOcupados || {};
  const margemExecucao =
    RETOMADAS_CONFIG.margemExecucaoPlanejadaMinutos * 60 * 1000;

  for (let indice = 0; indice < preferencias.length; indice += 1) {
    const horario = preferencias[indice];
    if (ocupados[horario]) continue;

    const programadaPara = dataHoraProgramadaRetomada_(
      instante,
      horario,
    );
    if (
      programadaPara &&
      programadaPara.getTime() > instante.getTime() &&
      programadaPara.getTime() + margemExecucao <= limite.getTime()
    ) {
      return horario;
    }
  }

  return "";
}

function responsavelRetomada_(candidato) {
  if (!String(candidato && candidato.sugestao || "").trim()) {
    return "equipe";
  }

  if (
    candidato.etapa.numero === 1 &&
    !candidato.contextoAgenda &&
    !candidato.contextoPreco &&
    candidato.janelaAutomaticaPlanejavel !== false
  ) {
    return "bruna";
  }

  return "equipe";
}

function horarioRetomadaPorIndice_(horarios, indice) {
  let minutos;

  if (indice < horarios.length) {
    const partes = horarios[indice].split(":");
    minutos = Number(partes[0]) * 60 + Number(partes[1]);
  } else {
    const ultimo = horarios[horarios.length - 1];
    const partes = ultimo.split(":");
    const minutosBase =
      Number(partes[0]) * 60 + Number(partes[1]);
    minutos =
      minutosBase + (indice - horarios.length + 1) * 15;
  }

  const inicio = RETOMADAS_CONFIG.horaInicioRetomadas * 60;
  const fim = RETOMADAS_CONFIG.horaFimRetomadas * 60;

  if (minutos < inicio || minutos >= fim) {
    return "";
  }

  const hora = Math.floor(minutos / 60);
  const minuto = minutos % 60;

  return (
    String(hora).padStart(2, "0") +
    ":" +
    String(minuto).padStart(2, "0")
  );
}

// Só adapta o rascunho depois da decisão de envio. Nunca cria um plano.
// Refine an existing draft only. Never derive a hesitation from the campaign,
// the team's wording, or silence. Keep approved templates byte-for-byte.
function textoPorDuvidaRetomada_(candidato, conversa) {
  const original = candidato.sugestao;
  if (!original || candidato.templateAutomaticoElegivel) return original;
  const ultima = ultimaEntradaRelevanteRetomada_(conversa);
  if (!ultima || mensagemContextualAutomaticaRetomada_(ultima.texto)) return original;
  const texto = normalizarTextoRetomadas_(ultima.texto);
  if (!texto || /\b(?:nao quero|nao tenho interesse|desisti|retorno|ja operei|ja fiz a cirurgia|remarcar|cancelar)\b/.test(texto)) return original;
  const nome = primeiroNomeSeguroRetomada_(candidato.lead.nome);
  const inicio = nome ? "Oi, " + nome + "! " : "Olá! ";
  const ultimaEtapa = candidato.etapa.numero === 2;
  function sugestao(pergunta, fechamento) {
    return inicio + (ultimaEtapa ? fechamento + " Vou deixar você à vontade por aqui." : pergunta);
  }

  if (/\b(?:medo|receio|insegur[ao]|preocupad[ao]|preocupa)\b/.test(texto) &&
      !/\b(?:sem|nao tenho|nao sinto) (?:mais )?(?:medo|receio)\b/.test(texto)) {
    if (/\b(?:artificial|esticad[ao]|naturalidade|expressao|identidade)\b/.test(texto))
      return sugestao("O que você mais gostaria de preservar na sua aparência?",
        "Se quiser conversar sobre o resultado, podemos começar pelo que você prefere manter como está.");
    if (/\b(?:cirurgia|operar|anestesia|riscos?|cirurgico)\b/.test(texto))
      return sugestao("O que você gostaria de esclarecer primeiro com a Dra. Amanda sobre a cirurgia?",
        "Se quiser retomar, posso ajudar a organizar suas perguntas para a Dra. Amanda, sem precisar decidir sobre a cirurgia agora.");
  }
  if (/\b(?:recuperacao|voltar ao trabalho|volta ao trabalho|retomar a rotina|retomar os treinos|afastamento)\b/.test(texto))
    return sugestao("Pensando na recuperação, qual atividade da sua rotina você gostaria de planejar primeiro?",
      "Se quiser retomar, podemos partir da sua rotina e das dúvidas sobre a recuperação.");

  const preco = /\b(?:valor(?:es)?|precos?|quanto (?:custa|fica)|custa quanto|orcamento|parcelamento|pagamento)\b/.test(texto);
  const consulta = /\b(?:consulta|avaliacao)\b/.test(texto);
  const cirurgia = /\b(?:cirurgia|procedimento|lifting|mastopexia|abdominoplastia|protese|otoplastia|blefaroplastia)\b/.test(texto);
  if (/\b(?:parcelamento|parcelar|formas? de pagamento|pagar em parcelas)\b/.test(texto))
    return sugestao("Quer que eu confira com a equipe as formas de pagamento para o seu caso?",
      "Se quiser retomar, posso conferir as formas de pagamento com a equipe.");
  const localAposValor = candidato.contextoValorConsulta && /\b(?:endereco|onde fica|como chegar)\b/.test(texto);
  if (localAposValor || (preco && consulta && (!cirurgia || /\b(?:valor da|preco da|quanto custa a|quanto fica a) (?:consulta|avaliacao) (?:de|para|sobre)\b/.test(texto)))) {
    const assunto = "o valor da consulta" + (candidato.contextoLocalAtendimento ? " e o endereço da Clínica LIV" : "");
    return sugestao("Ficou alguma dúvida sobre " + assunto + "?",
      "Se surgir alguma dúvida sobre " + assunto + ", pode me chamar.");
  }
  if (/\b(?:ficou caro|achei car[oa]|fora do meu orcamento|acima do que eu esperava|preciso me organizar financeiramente)\b/.test(texto))
    return sugestao("Para ajudar no seu planejamento, quer que eu explique o que está incluído no valor?",
      "Se quiser voltar ao assunto em outro momento, posso ajudar a esclarecer os custos.");
  if (preco && cirurgia && !consulta && !/parcelamento|pagamento/.test(texto))
    return sugestao("Quer que eu explique quais despesas entram no orçamento da cirurgia?",
      "Se quiser comparar os custos com calma, posso explicar o que entra no orçamento da cirurgia.");
  if (!preco && !/horario de funcionamento|horario de atendimento|pagar|pagamento/.test(texto) &&
      /\b(?:horarios?|disponibilidade|so (?:posso|consigo) (?:ir|na|no|as|de|pela|segunda|terca|quarta|quinta|sexta|sabado)|(?:quero|queria) (?:marcar|agendar))\b/.test(texto)) {
    const restricao = /\b(?:segunda|terca|quarta|quinta|sexta|sabado|domingo|manha|tarde|noite|\d{1,2}(?:h(?:\d\d)?|:\d\d))\b/.test(texto);
    return sugestao(restricao
      ? "Quer que eu confira a agenda da Dra. Amanda para o período que você indicou?"
      : "Qual dia ou período costuma funcionar melhor para você?",
      "Se quiser retomar, posso conferir a agenda da Dra. Amanda respeitando sua disponibilidade.");
  }
  return original;
}

function sugestaoManualAposOfertaRetomada_(candidato) {
  const original = candidato.sugestao;
  const ultima = candidato.ultimaMensagem;
  if (
    candidato.automatico !== false ||
    candidato.modo !== "Manual" ||
    candidato.etapa.numero !== 1 ||
    !ultima || ultima.direcao !== "OUT" ||
    !/prefere entender como funciona o procedimento ou como são definidos os valores\?$/i.test(original || "")
  ) return original;

  const texto = normalizarTextoRetomadas_(ultima.texto);
  if (
    !/\bconsulta com a dra\.? amanda\b/.test(texto) ||
    !/opcoes de horarios?,? (?:voce )?prefere (?:de |pela )?manha ou (?:a |de |pela )?tarde\?$/.test(texto) ||
    /\b(?:cancelada|confirmada|agendada|reservada|remarcar|retorno|daniel)\b/.test(texto)
  ) return original;

  const nome = primeiroNomeSeguroRetomada_(candidato.lead.nome);
  const saudacao = nome ? "Oi, " + nome + "!" : "Olá!";
  return saudacao + " Ficou alguma dúvida sobre a consulta que eu possa esclarecer antes de você escolher um horário?";
}

function sugerirMensagemRetomada_(
  etapa,
  prioritario,
  material,
  contextoAgenda,
  contextoPreco,
  objecao,
  contextoQualificado,
  assuntoRetomada,
  nomePaciente,
  contextoValorConsulta,
  contextoLocalAtendimento,
  conversa,
) {
  const assunto = String(assuntoRetomada || "").trim();
  const primeiroNome = primeiroNomeSeguroRetomada_(nomePaciente);
  const saudacao = primeiroNome
    ? "Oi, " + primeiroNome + "!"
    : "Olá!";
  const complementoAssunto = assunto ? " sobre " + assunto : "";
  const complementoAvaliacao = assunto ? " de " + assunto : "";
  const complementoOrcamento = assunto
    ? " de " + assunto
    : "";

  if (etapa === 1 && contextoPreco && contextoValorConsulta) {
    return (
      saudacao +
      " Você tinha perguntado sobre o valor da consulta" +
      (contextoLocalAtendimento
        ? " e o endereço da Clínica LIV"
        : "") +
      ". Quer esclarecer algum ponto sobre isso antes de pensar no próximo passo?"
    );
  }

  if (etapa === 1 && contextoPreco) {
    return (
      saudacao +
      " Você tinha perguntado sobre os valores" +
      complementoOrcamento +
      ". Quer que eu ajude a esclarecer algum ponto sobre isso?"
    );
  }

  if (etapa === 1 && contextoAgenda) {
    return (
      saudacao +
      " Você tinha comentado que gostaria de marcar uma avaliação" +
      complementoAvaliacao +
      ". Posso verificar duas opções reais de horário para continuarmos de onde paramos?"
    );
  }

  if (etapa === 1 && objecao) {
    return (
      saudacao +
      " Você comentou sobre " +
      objecao +
      ". Quer que a gente continue por esse ponto?"
    );
  }

  if (etapa === 1 && assunto) {
    const assuntoCurto = assunto.replace(/^cervicoplastia \(lifting cervical\)$/i, "lifting cervical");
    const recuperacaoComBase = /^(?:lifting cervical|cervicoplastia|lifting facial|otoplastia|cirurgia das orelhas)$/i.test(assuntoCurto);
    if (!recuperacaoComBase) {
      const mensagens = Array.isArray(conversa) ? conversa : [];
      const procedimento = identificarProcedimentoRetomadaModelo_(assuntoCurto);
      const mencionadoPelaPaciente = procedimento && mensagens.some(function (mensagem) {
        return mensagem.direcao === "IN" && identificarProcedimentoRetomadaModelo_(mensagem.texto) === procedimento;
      });
      return saudacao + (mencionadoPelaPaciente ? " Você comentou que queria saber sobre " : " Podemos conversar sobre ") +
        assuntoCurto + ". Me conta: você já tem alguma mudança em mente ou está começando a pesquisar?";
    }
    return (
      saudacao + " Sobre " +
      assuntoCurto +
      ", você prefere entender como funciona o procedimento ou como são definidos os valores?"
    );
  }

  if (etapa === 1) {
    return "";
  }

  if (etapa === 2 && material) {
    return (
      saudacao +
      " Separei um conteúdo da Dra. Amanda que conversa com a sua dúvida " +
      material.sobre +
      ". " +
      material.descricao +
      ". Se quiser, pode ler com calma: " +
      material.url +
      " Se surgir alguma pergunta, continuo exatamente desse ponto."
    );
  }

  if (etapa === 2 && contextoPreco) {
    return (
      saudacao +
      " Queria retomar sua dúvida sobre valores" +
      complementoAssunto +
      ". O orçamento cirúrgico reúne honorários, hospital, anestesia, materiais e acompanhamento, e o valor final depende do planejamento definido após a avaliação. Se quiser, posso esclarecer o que está incluído e continuar exatamente desse ponto."
    );
  }

  if (etapa === 2 && contextoAgenda) {
    return (
      saudacao +
      " Você tinha demonstrado interesse na avaliação" +
      complementoAvaliacao +
      ". Nela, a Dra. Amanda examina a região e conversa sobre possibilidades, limites, recuperação e orçamento; nada precisa ser decidido naquele momento. Se quiser retomar, posso verificar duas opções reais de horário dentro da sua preferência."
    );
  }

  if (etapa === 2) {
    return (
      saudacao +
      " Vou deixar você à vontade por aqui, sem novas mensagens. Se mais adiante quiser retomar nossa conversa" +
      (assunto ? " sobre " + assunto : "") +
      " ou surgir alguma dúvida, pode me chamar quando for um bom momento para você. Vou ficar feliz em ajudar."
    );
  }

  return "";
}

function primeiroNomeSeguroRetomada_(valor) {
  const nome = String(valor || "")
    .replace(/\s+/g, " ")
    .trim();
  const normalizado = normalizarTextoRetomadas_(nome);

  if (
    !nome ||
    nome.length > 80 ||
    !/^[A-Za-zÀ-ÖØ-öø-ÿ'’.\-\s]+$/.test(nome) ||
    /\b(?:solucoes|servicos|digital|digitais|tecnologia|empreendimentos|sou|estou|estamos|somos|feliz|felizes|deus|fiel|aposentad[oa]|casad[oa]|solteir[oa]|interessad[oa])\b/.test(normalizado) ||
    /\b(?:nao informado|sem nome|cliente|paciente|contato|desconhecido|clinica|consultorio|hospital|empresa|loja|studio|estudio|oficial|atendimento|recepcao|comercial|vendas|marketing|equipe|grupo|familia|mamae|papai|trabalho)\b/.test(
      normalizado,
    )
  ) {
    return "";
  }

  const palavras = nome.split(" ").filter(Boolean);
  if (palavras.length > 4) return "";

  const primeiro = palavras[0].replace(
    /[^A-Za-zÀ-ÖØ-öø-ÿ'’-]/g,
    "",
  );
  if (primeiro.length < 2 || primeiro.length > 18) return "";
  if (palavras.length === 1 && !/[aeiou]/.test(normalizado)) return "";

  return (
    primeiro.charAt(0).toUpperCase() +
    primeiro.slice(1).toLowerCase()
  );
}

function mensagemContextualAutomaticaRetomada_(texto) {
  const normalizado = normalizarTextoRetomadas_(texto);

  return /(?:^|\s)(?:ref\.?|jid)\s*:?\s*[a-z0-9_-]{5,}/.test(
    normalizado,
  );
}

function contextoAutoralRetomada_(conversa) {
  return normalizarTextoRetomadas_(
    (conversa || [])
      .filter(function (mensagem) {
        return (
          mensagem.direcao === "IN" &&
          !mensagemContextualAutomaticaRetomada_(mensagem.texto)
        );
      })
      .map(function (mensagem) {
        return mensagem.texto;
      })
      .join(" "),
  );
}

function contextoValorConsultaRetomada_(
  conversa,
  contextoAutoral,
) {
  const textoPaciente = normalizarTextoRetomadas_(contextoAutoral);
  const pediuValor =
    /\b(?:valor|preco|quanto\s+(?:custa|fica)|custa\s+quanto)\b/.test(
      textoPaciente,
    );
  if (!pediuValor) return false;

  const mencaoConsulta =
    /(?:valor|preco|quanto\s+(?:custa|fica)).{0,80}(?:consulta|avaliacao)|(?:consulta|avaliacao).{0,80}(?:valor|preco|quanto\s+(?:custa|fica))/.test(
      textoPaciente,
    );
  if (mencaoConsulta) return true;

  const mencaoCirurgia =
    /(?:valor|preco|quanto\s+(?:custa|fica)).{0,100}(?:cirurgia|procedimento|operacao|lifting|cervicoplastia|otoplastia|blefaroplastia|rinoplastia)|(?:cirurgia|procedimento|operacao|lifting|cervicoplastia|otoplastia|blefaroplastia|rinoplastia).{0,100}(?:valor|preco|quanto\s+(?:custa|fica))/.test(
      textoPaciente,
    );
  if (mencaoCirurgia) return false;

  return (conversa || [])
    .slice(-8)
    .filter(function (mensagem) {
      return mensagem.direcao === "OUT";
    })
    .some(function (mensagem) {
      const texto = normalizarTextoRetomadas_(mensagem.texto);
      return /(?:consulta|avaliacao).{0,160}(?:r\$\s*500|valor|custa)|(?:r\$\s*500|valor|custa).{0,160}(?:consulta|avaliacao)/.test(
        texto,
      );
    });
}

function intencaoAgendaRetomada_(conversa, contextoAutoral) {
  const texto = normalizarTextoRetomadas_(contextoAutoral);
  const intencaoDireta = [
    /\b(?:quero|gostaria|preciso|pretendo|vamos|podemos|posso)\s+(?:marcar|agendar)\b/,
    /\b(?:marcar|agendar)\s+(?:uma\s+)?(?:consulta|avaliacao)\b/,
    /\b(?:consultar|ver|saber)\s+(?:a\s+)?(?:agenda|disponibilidade|horarios?|datas?)\b/,
    /\b(?:tem|teria|quais?|qual)\s+(?:algum(?:a)?\s+)?(?:horarios?|datas?|disponibilidade)\b/,
  ].some(function (padrao) {
    return padrao.test(texto);
  });

  if (intencaoDireta) return true;

  const mensagens = conversa || [];
  for (let indice = 1; indice < mensagens.length; indice += 1) {
    const atual = mensagens[indice];
    const anterior = mensagens[indice - 1];
    const resposta = normalizarTextoRetomadas_(atual.texto);
    const convite = normalizarTextoRetomadas_(anterior.texto);

    if (
      atual.direcao === "IN" &&
      anterior.direcao === "OUT" &&
      /^(?:sim|pode|claro|quero|gostaria|por favor|vamos)\b/.test(
        resposta,
      ) &&
      /(?:consultar|ver|separar).*(?:agenda|horarios?|datas?|disponibilidade)/.test(
        convite,
      )
    ) {
      return true;
    }
  }

  return false;
}

function listarAssuntosRetomada_(contexto) {
  const texto = normalizarTextoRetomadas_(contexto);
  const assuntos = [
    [/lipo(?:aspiracao)? (?:de )?papada/, "lipo de papada"],
    [
      /cervicoplastia|lifting cervical|lifting (?:de )?pescoco|contorno cervical/,
      "cervicoplastia (lifting cervical)",
    ],
    [
      /lifting facial|facelift|ritidoplastia|mini lifting|rejuvenescimento facial/,
      "lifting facial",
    ],
    [
      /frontoplastia|reducao da testa|avanco da linha capilar/,
      "frontoplastia",
    ],
    [/otoplastia|otomodelacao|orelha (?:de )?abano/, "otoplastia"],
    [
      /blefaroplastia|cirurgia (?:da|das) palpebras?/,
      "blefaroplastia",
    ],
    [
      /avaliacao facial|harmonizacao facial/,
      "avaliação facial",
    ],
    [/rinoplastia|cirurgia (?:do|no) nariz/, "rinoplastia"],
    [/lip lifting|lifting labial/, "lip lifting"],
    [
      /abdominoplastia|cirurgia (?:do|no) abdomen/,
      "abdominoplastia",
    ],
    [/mastopexia|lifting (?:de )?mamas?/, "mastopexia"],
    [
      /protese (?:de )?mama|implante mamario|silicone (?:nos? )?seios?/,
      "prótese de mama",
    ],
    [
      /mamoplastia redutora|reducao (?:de )?mamas?/,
      "mamoplastia redutora",
    ],
    [/braquioplastia|lifting (?:de )?bracos?/, "braquioplastia"],
    [/ninfoplastia|labioplastia/, "ninfoplastia"],
    [
      /lipoaspiracao(?!\s+(?:de\s+)?papada)|\blipo\b(?!\s+(?:de\s+)?papada)/,
      "lipoaspiração",
    ],
    [
      /contorno corporal|pos bariatrica|cirurgia apos emagrecimento/,
      "cirurgia plástica após emagrecimento",
    ],
    [
      /mommy makeover|cirurgias? combinadas?/,
      "cirurgias combinadas",
    ],
  ];
  const encontrados = [];

  for (let indice = 0; indice < assuntos.length; indice += 1) {
    if (assuntos[indice][0].test(texto)) {
      encontrados.push(assuntos[indice][1]);
    }
  }

  if (
    /papada|pescoco/.test(texto) &&
    encontrados.indexOf("lipo de papada") < 0 &&
    encontrados.indexOf("cervicoplastia (lifting cervical)") < 0
  ) {
    encontrados.push("contorno da papada e do pescoço");
  }
  if (/\blifting\b/.test(texto) && !encontrados.length) {
    encontrados.push("lifting facial");
  }

  return encontrados.filter(function (assunto, indice) {
    return encontrados.indexOf(assunto) === indice;
  });
}

function identificarAssuntoRetomada_(contexto) {
  const assuntos = listarAssuntosRetomada_(contexto);
  return assuntos.length === 1 ? assuntos[0] : "";
}

function identificarAssuntoSeguroRetomada_(lead, conversa) {
  const mensagensAutorais = (conversa || []).filter(function (mensagem) {
    return (
      mensagem.direcao === "IN" &&
      !mensagemContextualAutomaticaRetomada_(mensagem.texto)
    );
  });

  for (
    let indice = mensagensAutorais.length - 1;
    indice >= 0;
    indice -= 1
  ) {
    const assuntos = listarAssuntosRetomada_(
      mensagensAutorais[indice].texto,
    );
    if (assuntos.length > 1) return "";
    if (assuntos.length === 1) return assuntos[0];
    if (
      mencionaProcedimentoNaoMapeadoRetomada_(
        mensagensAutorais[indice].texto,
      )
    ) {
      return "";
    }
  }

  const contextoOrigem = [
    lead && lead.status,
    lead && lead.resumo,
    lead && lead.proximaAcao,
    lead && lead.referencia,
    lead && lead.plataforma,
    lead && lead.campanha,
    lead && lead.criativo,
    lead && lead.destino,
    lead && lead.referenciaCompleta,
    (conversa || [])
      .filter(function (mensagem) {
        return (
          mensagem.direcao === "IN" &&
          mensagemContextualAutomaticaRetomada_(mensagem.texto)
        );
      })
      .map(function (mensagem) {
        return mensagem.texto;
      })
      .join(" "),
  ].filter(Boolean).join(" ");

  return identificarAssuntoRetomada_(contextoOrigem);
}

function mencionaProcedimentoNaoMapeadoRetomada_(contexto) {
  const texto = normalizarTextoRetomadas_(contexto);
  return /\b(?:cruroplastia|lifting de coxas|ginecomastia|bichectomia|gluteoplastia|botox|toxina botulinica|preenchimento|bioestimulador|implante capilar|transplante capilar)\b/.test(
    texto,
  );
}

function classificarObjecaoRetomada_(contexto) {
  const texto = normalizarTextoRetomadas_(contexto);
  const regras = [
    {
      padrao: /artificial|esticad|exagerad|naturalidade|expressao|identidade/,
      descricao: "manter naturalidade, expressão e identidade",
    },
    {
      padrao: /seguranca|medo da cirurgia|risco|anestesia|hospital/,
      descricao: "a segurança da cirurgia e da anestesia",
    },
    {
      padrao: /recuperacao|pos operatorio|incha|voltar ao trabalho/,
      descricao: "a recuperação e o tempo para retomar sua rotina",
    },
    {
      padrao: /cicatriz|cicatrizes|cicatrizacao|queloide/,
      descricao: "as cicatrizes e como elas evoluem",
    },
    {
      padrao: /jovem|idade|experiencia|formacao|confiar|confiança|qualificacao/,
      descricao: "a formação, a experiência e o critério da Dra. Amanda",
    },
  ];

  for (let indice = 0; indice < regras.length; indice += 1) {
    if (regras[indice].padrao.test(texto)) {
      return regras[indice].descricao;
    }
  }

  return "";
}

function selecionarMaterialRetomada_(
  lead,
  conversa,
  contexto,
  etapa,
  prioritario,
  assuntoSeguro,
) {
  if (
    etapa !== 2 ||
    origemSiteRetomada_(lead) ||
    conversaTemLinkSiteRetomada_(conversa) ||
    contextoSensivelRetomada_(contexto) ||
    /valor|preco|orcamento|pagamento|parcel/.test(contexto)
  ) {
    return null;
  }

  if (arguments.length >= 6 && !String(assuntoSeguro || "").trim()) {
    return null;
  }

  for (
    let indice = 0;
    indice < RETOMADAS_MATERIAIS.length;
    indice += 1
  ) {
    if (
      RETOMADAS_MATERIAIS[indice].padrao.test(contexto) &&
      (
        arguments.length < 6 ||
        materialCompativelComAssuntoRetomada_(
          RETOMADAS_MATERIAIS[indice],
          assuntoSeguro,
        )
      )
    ) {
      return RETOMADAS_MATERIAIS[indice];
    }
  }

  return RETOMADAS_MATERIAL_GERAL;
}

function materialCompativelComAssuntoRetomada_(material, assunto) {
  const procedimento = normalizarTextoRetomadas_(assunto);
  const url = String(material && material.url || "").toLowerCase();

  if (!procedimento || !url) return false;
  if (
    /consulta-cirurgia-plastica|seguranca-cirurgia-plastica|cuidados-cicatrizacao-cirurgia/.test(
      url,
    )
  ) {
    return true;
  }

  const grupos = [
    {
      url: /naturalidade-envelhecimento|lifting-facial-ou-injetaveis|avaliacao-facial/,
      assunto: /lifting facial|cervicoplastia|contorno da papada|lipo de papada|blefaroplastia|otoplastia|lip lifting/,
    },
    {
      url: /recuperacao-lifting-facial/,
      assunto: /lifting facial|cervicoplastia|contorno da papada|lipo de papada/,
    },
    {
      url: /cicatrizes-cirurgia-de-mama/,
      assunto: /mastopexia|protese de mama|mamoplastia redutora/,
    },
    {
      url: /papada-contorno-cervical/,
      assunto: /cervicoplastia|contorno da papada|lipo de papada/,
    },
    { url: /\/lifting-facial\//, assunto: /lifting facial/ },
    { url: /\/blefaroplastia\//, assunto: /blefaroplastia/ },
    { url: /\/otoplastia\//, assunto: /otoplastia/ },
    { url: /\/lip-lifting\//, assunto: /lip lifting/ },
    { url: /\/abdominoplastia\//, assunto: /abdominoplastia/ },
    { url: /\/lipoaspiracao\//, assunto: /lipoaspiracao/ },
    { url: /\/mastopexia\//, assunto: /mastopexia/ },
    { url: /\/protese-de-mama\//, assunto: /protese de mama/ },
    {
      url: /\/mamoplastia-redutora\//,
      assunto: /mamoplastia redutora/,
    },
    { url: /\/braquioplastia\//, assunto: /braquioplastia/ },
    { url: /\/ninfoplastia\//, assunto: /ninfoplastia/ },
    {
      url: /cirurgia-plastica-apos-emagrecimento/,
      assunto: /cirurgia plastica apos emagrecimento|contorno corporal/,
    },
  ];

  return grupos.some(function (grupo) {
    return grupo.url.test(url) && grupo.assunto.test(procedimento);
  });
}

function origemSiteRetomada_(lead) {
  const contexto = normalizarTextoRetomadas_([
    lead.plataforma,
    lead.referencia,
    lead.referenciaCompleta,
  ].join(" "));

  return (
    contexto.indexOf("organico/conteudo") >= 0 ||
    contexto.indexOf("site-") >= 0 ||
    contexto.indexOf("site_") >= 0
  );
}

function conversaTemLinkSiteRetomada_(conversa) {
  return conversa.some(function (mensagem) {
    return /https?:\/\/(?:www\.)?draamandaschroeder\.com\.br\//i.test(
      String(mensagem.texto || ""),
    );
  });
}

function contextoSensivelRetomada_(contexto) {
  return /arruinou minha vida|acabou com minha vida|salvar (meu |o )?(casamento|relacionamento|emprego|trabalho)|preciso ser perfeita|nunca vou ficar satisfeita|odeio meu rosto|nao aguento mais minha aparencia/.test(
    contexto,
  );
}

// Input is already folded. A preference about links, dates or prices alone
// is not a refusal of all contact. Mirrored in marketing-prefill.mjs, tested for parity.
function interesseEncerradoPelaPessoa_(folded) {
  return /(?:^|[.!?;,]\s*)(?:obrigad[ao][,.! ]+)?(?:eu )?(?:nao tenho (?:mais )?interesse|sem interesse|nao quero mais|desisti)(?: (?:por enquanto|nessa cirurgia|nesse procedimento))?(?:[,!.\s]+(?:muito )?(?:obrigad[ao]|obg))?[.! ]*$/.test(folded);
}

function contatoRecusadoPelaPessoa_(folded) {
  const channel = /\b(?:nao (?:me )?(?:chamem?|contatem?|contactem?|procurem?|liguem?) mais|nao (?:entrem?|entrar) (?:mais )?em contato|nao (?:quero|desejo) (?:mais )?que (?:voces? )?me (?:chamem?|liguem?|procurem?|contatem?|contactem?) (?:mais|de novo)|(?:retirem?|removam?|tirem?) (?:o )?meu (?:numero|contato) da lista)\b/;
  const sending = /\b(?:nao (?:me )?(?:mand(?:a|e|em)|envi(?:a|e|em))|par(?:a|e|em) de (?:me )?(?:mandar|enviar)|nao (?:quero|desejo|gostaria de) (?:mais )?receber|prefiro nao receber) (?:mais )?(?:(?:nenhuma )?(?:mensage(?:m|ns)|msgs?)|(?:nenhum )?contato|nada)(?! (?:de |com |sobre |por )?(?:links?|fotos?|videos?|horarios?|precos?|valores?)\b)\b/;
  const request = /\bnao (?:quero|desejo|gostaria de) (?:mais )?(?:(?:nenhuma )?(?:mensage(?:m|ns)|msgs?)|(?:nenhum )?contato)\b(?! (?:com |sobre )?(?:links?|fotos?|videos?|horarios?|precos?|valores?)\b)/;
  return channel.test(folded) || sending.test(folded) || request.test(folded);
}

function retomadaComercialPermitida_(contexto) {
  if (contatoRecusadoPelaPessoa_(normalizarTextoRetomadas_(contexto))) return false;
  if (contextoSensivelRetomada_(contexto)) {
    return false;
  }

  if (
    (typeof mensagemComercialNaoPacienteCentral_ === "function" &&
      mensagemComercialNaoPacienteCentral_(contexto)) ||
    /(?:agencia|assessoria|consultoria|empresa) (?:de )?(?:marketing|publicidade|trafego|comunicacao)|(?:servico|gestao) de (?:marketing|trafego pago|redes sociais|instagram|seo)|captar (?:mais )?(?:pacientes|clientes)|proposta (?:comercial|de parceria)|parceria comercial|melhorar (?:seu )?posicionamento digital|(?:sou|somos) fundador(?:a|es)? d[oa]|temos paciente buscando|enviar (?:a )?pagina de agendamento|presenca digital.{0,100}(?:novos )?pacientes pelo google|conversa rapida de 15 minutos/.test(
      contexto,
    )
  ) {
    return false;
  }

  return !/nao (?:quero|tenho)(?: mais)? interesse|sem interesse|nao quero (?:seguir|continuar|agendar|marcar)|nao me (?:envie|mande) mensagens|nao entre mais em contato|pare de (?:me )?(?:enviar|mandar|ligar|contatar)|pode encerrar (?:o )?(?:atendimento|contato)/.test(
    contexto,
  );
}

function mensagemSemRetomada_(texto) {
  const normalizado = normalizarTextoRetomadas_(texto);

  return (
    /samu|pronto atendimento|ligue 192|emergencia/.test(normalizado) ||
    /nao entraremos mais em contato|encerramos por aqui/.test(
      normalizado,
    )
  );
}

function ultimaEntradaRelevanteRetomada_(conversa) {
  return conversa.slice().reverse().find(function (mensagem) {
    return mensagem.direcao === "IN" && !/^(?:obrigad[ao]|ok|certo|entendi|t[aá] bom)[.!\s]*$/i.test(String(mensagem.texto || "").trim());
  });
}

function retornoFuturoRecente_(conversa, agora) {
  const ultimaEntrada = ultimaEntradaRelevanteRetomada_(conversa);
  if (!ultimaEntrada) return false;
  if (mensagemIndicaRetornoFuturo_(ultimaEntrada.texto)) {
    return true;
  }

  if (!mensagemIndicaReflexao_(ultimaEntrada.texto)) {
    return false;
  }

  return true;
}

function mensagemIndicaRetornoFuturo_(texto) {
  const normalizado = normalizarTextoRetomadas_(texto);
  if (interesseEncerradoPelaPessoa_(normalizado)) return true;
  if (/\b(?:prefiro (?:pausar|parar)|(?:eu |eu mesma |eu mesmo )?(?:volto|retorno|entro em contato) quando (?:eu )?(?:quiser|puder|decidir))\b/.test(normalizado)) return true;

  return /(?:vou|irei|pretendo) (?:entrar em contato|chamar|falar|retornar|procurar)|(?:entro|entrarei|retorno|retornarei|chamo|falarei|procuro|procurarei) (?:em contato|depois|mais tarde|voces|quando)|(?:te|lhes?) (?:chamo|aviso|procuro)|(?:falo|volto a falar) com (?:voces|a clinica)|mais pra frente|quando (?:eu )?(?:decidir|puder|conseguir)/.test(
    normalizado,
  );
}

function mensagemIndicaReflexao_(texto) {
  const normalizado = normalizarTextoRetomadas_(texto);

  return /vou (?:pensar|avaliar|ver com calma|conversar com)|preciso (?:pensar|avaliar|conversar com)|ainda estou (?:pensando|avaliando)/.test(
    normalizado,
  );
}

function conversaTemPromessaHumanaPendente_(conversa) {
  if (!conversa.length) return false;

  const ultima = conversa[conversa.length - 1];
  if (ultima.direcao !== "OUT") return false;

  const texto = normalizarTextoRetomadas_(ultima.texto);

  return /vou (?:confirmar|verificar|checar|alinhar)|estou (?:confirmando|verificando|checando)|retorn(?:o|aremos?) (?:assim que|com|pela manha)|vou falar com a equipe/.test(
    texto,
  );
}

function conversaTemConvitePendenteRetomada_(conversa) {
  if (!Array.isArray(conversa) || !conversa.length) return false;

  let ultimaEntrada = -1;
  for (let indice = conversa.length - 1; indice >= 0; indice -= 1) {
    if (conversa[indice].direcao === "IN") {
      ultimaEntrada = indice;
      break;
    }
  }

  const saidasPendentes = conversa
    .slice(ultimaEntrada + 1)
    .filter(function (mensagem) {
      return mensagem.direcao === "OUT" && mensagem.texto;
    })
    .map(function (mensagem) {
      return normalizarTextoRetomadas_(mensagem.texto);
    })
    .join(" ");

  if (!saidasPendentes) return false;
  if (
    /(?:qualquer duvida|ficamos|estamos|estou) (?:a sua )?disposicao|pode contar conosco|agradecemos (?:o )?contato/.test(
      saidasPendentes,
    )
  ) {
    return false;
  }

  return /(?:\?|se (?:quiser|preferir|fizer sentido)|caso (?:queira|prefira|faca sentido|fizer sentido)|posso (?:verificar|consultar|separar|explicar|ajudar|enviar)|gostaria de (?:verificar|agendar|saber|continuar)|voce (?:gostaria|prefere|quer)|prefere (?:que|verificar)|qual (?:dia|periodo|horario)|quais (?:dias|horarios)|algum desses|quer que eu|passando para saber se|ficou alguma duvida|me (?:conte|diga)|podemos (?:agendar|verificar|continuar))/.test(
    saidasPendentes,
  );
}

function classificarEngajamentoRetomada_(conversa) {
  const entradas = conversa.filter(function (mensagem) {
    return (
      mensagem.direcao === "IN" &&
      String(mensagem.texto || "").trim()
    );
  });
  const caracteres = entradas.reduce(function (total, mensagem) {
    return total + String(mensagem.texto || "").trim().length;
  }, 0);
  const contexto = normalizarTextoRetomadas_(
    entradas
      .map(function (mensagem) {
        return mensagem.texto;
      })
      .join(" "),
  );

  if (
    entradas.length >= 2 ||
    caracteres >= 80 ||
    /valor|preco|orcamento|agenda|horario|disponibilidade/.test(
      contexto,
    )
  ) {
    return "engajado";
  }

  return "passivo";
}

function statusRetomadaEncerrado_(status) {
  const normalizado = normalizarTextoRetomadas_(status);

  return RETOMADAS_STATUS_ENCERRADOS.indexOf(normalizado) >= 0 || impedimentoComercialAgenda_([], normalizado) === "patient_closed";
}

function obterPlanilhaControleRetomadas_(arquivo) {
  let planilha = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaControle,
  );

  if (!planilha) {
    planilha = arquivo.insertSheet(
      RETOMADAS_CONFIG.planilhaControle,
    );
    planilha.setFrozenRows(1);
    planilha.hideSheet();
  }

  planilha
    .getRange(1, 1, 1, RETOMADAS_CONTROLE_HEADERS.length)
    .setValues([RETOMADAS_CONTROLE_HEADERS]);

  return planilha;
}

function registrarPlanoManualRetomadaCentral_(arquivo, input, agora) {
  const dados = input || {};
  const telefone = normalizarTelefoneRetomadas_(dados.phone);
  const messageId = String(dados.messageId || "").trim().slice(0, 300);
  const sugestao = String(dados.suggestion || "").trim();
  const programadaPara = dataRetomadaValida_(dados.scheduledAt);
  const instante = dataRetomadaValida_(agora) || new Date();

  if (!telefone || !messageId) {
    return { ok: false, reason: "missing_context" };
  }
  if (
    !sugestao ||
    Array.from(sugestao).length > 900 ||
    normalizarTextoRetomadas_(sugestao).indexOf(
      "sem sugestao pronta",
    ) === 0
  ) {
    return { ok: false, reason: "unsafe_message" };
  }
  if (!programadaPara) {
    return { ok: false, reason: "invalid_schedule" };
  }
  if (programadaPara.getTime() <= instante.getTime()) {
    return { ok: false, reason: "schedule_must_be_future" };
  }

  const horario = formatarDataRetomadas_(programadaPara, "HH:mm");
  const partesHorario = horario.split(":").map(Number);
  const minutosHorario = partesHorario[0] * 60 + partesHorario[1];
  if (
    !Number.isFinite(minutosHorario) ||
    minutosHorario < RETOMADAS_CONFIG.horaInicioRetomadas * 60 ||
    minutosHorario >= RETOMADAS_CONFIG.horaFimRetomadas * 60
  ) {
    return { ok: false, reason: "outside_send_window" };
  }

  const planilhaLeads = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaLeads,
  );
  const planilhaMensagens = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaMensagens,
  );
  if (!planilhaLeads || !planilhaMensagens) {
    return { ok: false, reason: "missing_context" };
  }

  const lead = carregarLeadsRetomadas_(planilhaLeads)[telefone];
  const conversa =
    carregarConversasRetomadas_(planilhaMensagens)[telefone] || [];
  const validacao = validarRetomadaAutomatica_(
    {
      etapa: 2,
      atrasoMinutos: 0,
      messageIdBase: messageId,
      sugestao: sugestao,
      aprovadoPelaEquipe: true,
    },
    lead,
    conversa,
    programadaPara,
  );
  if (!validacao.ok) return validacao;

  const chavePlano = [
    "central",
    telefone,
    messageId,
    formatarDataRetomadas_(programadaPara, "yyyyMMddHHmm"),
  ].join("|").slice(0, 500);
  const planilhaControle = obterPlanilhaControleRetomadas_(arquivo);
  const ultimaLinha = planilhaControle.getLastRow();

  if (ultimaLinha >= 2) {
    const linhas = planilhaControle
      .getRange(
        2,
        1,
        ultimaLinha - 1,
        RETOMADAS_CONTROLE_HEADERS.length,
      )
      .getValues();
    for (let indice = linhas.length - 1; indice >= 0; indice -= 1) {
      if (String(linhas[indice][0] || "").trim() !== chavePlano) {
        continue;
      }
      const modo = String(linhas[indice][9] || "").trim();
      const status = String(linhas[indice][10] || "").trim();
      if (
        (modo === "Manual" && status === "Ação manual") ||
        (modo === "Automático aprovado" && status === "Programada")
      ) {
        return {
          ok: true,
          planKey: chavePlano,
          alreadyRegistered: true,
        };
      }
      return { ok: false, reason: "plan_not_eligible" };
    }
  }

  planilhaControle
    .getRange(
      planilhaControle.getLastRow() + 1,
      1,
      1,
      RETOMADAS_CONTROLE_HEADERS.length,
    )
    .setValues([[
      chavePlano,
      instante,
      telefone,
      messageId,
      2,
      horario,
      lead.status,
      lead.resumo || "Retomada manual criada na Central de Atendimento",
      sugestao,
      "Manual",
      "Ação manual",
      "",
      "",
      "",
      "",
      "",
      "",
      false,
    ]]);

  return {
    ok: true,
    planKey: chavePlano,
    alreadyRegistered: false,
  };
}

function obterChavesRetomadasEnviadas_(planilha, dataLocal) {
  const resultado = new Set();
  const ultimaLinha = planilha.getLastRow();

  if (ultimaLinha < 2) {
    return resultado;
  }

  const valores = planilha
    .getRange(2, 1, ultimaLinha - 1, 5)
    .getValues();

  valores.forEach(function (linha) {
    const data = dataRetomadaValida_(linha[1]);
    const chave = String(linha[0] || "").trim();

    if (
      chave &&
      data &&
      formatarDataRetomadas_(data, "yyyy-MM-dd") === dataLocal
    ) {
      resultado.add(chave);
      if (chave.startsWith("pilot-v1-"))
        resultado.add([dataLocal,normalizarTelefoneRetomadas_(linha[2]),linha[3],linha[4]].join("|"));
    }
  });

  return resultado;
}

function chaveIdentidadeRetomada_(telefone, messageId, etapa) {
  const telefoneNormalizado = normalizarTelefoneRetomadas_(telefone);
  const identificadorMensagem = String(messageId || "").trim();
  const numeroEtapa = Number(etapa || 0);

  if (
    !telefoneNormalizado ||
    !identificadorMensagem ||
    !Number.isInteger(numeroEtapa) ||
    numeroEtapa < 1
  ) {
    return "";
  }

  return [
    telefoneNormalizado,
    identificadorMensagem,
    numeroEtapa,
  ].join("|");
}

function obterIdentidadesRetomadasRegistradas_(planilha) {
  const resultado = new Set();
  const ultimaLinha = planilha.getLastRow();

  if (ultimaLinha < 2) {
    return resultado;
  }

  planilha
    .getRange(2, 3, ultimaLinha - 1, 3)
    .getValues()
    .forEach(function (linha) {
      const identidade = chaveIdentidadeRetomada_(
        linha[0],
        linha[1],
        linha[2],
      );

      if (identidade) {
        resultado.add(identidade);
      }
    });

  return resultado;
}

function registrarRetomadasEnviadas_(planilha, candidatos, agora) {
  if (!candidatos.length) {
    return;
  }

  const linhas = candidatos.map(function (candidato) {
    return [
      candidato.chaveDiaria,
      agora,
      candidato.telefone,
      candidato.ultimaMensagem.messageId,
      candidato.etapa.numero,
      candidato.horario,
      candidato.lead.status,
      candidato.lead.resumo,
      candidato.sugestao,
      candidato.modo || "Manual",
      candidato.automatico
        ? "Programada"
        : candidato.lead.suspendAutomaticFollowUp
          ? "Suspensa na planilha"
          : "Ação manual",
      candidato.automatico
        ? dataRetomadaValida_(candidato.programadaPara) ||
          dataHoraProgramadaRetomada_(agora, candidato.horario)
        : "",
      "",
      "",
      "",
      "",
      "",
      candidato.automaticoPorModelo === true,
    ];
  });

  planilha
    .getRange(
      planilha.getLastRow() + 1,
      1,
      linhas.length,
      RETOMADAS_CONTROLE_HEADERS.length,
    )
    .setValues(linhas);
}

function processarRetomadasAutomaticas() {
  const propriedades = PropertiesService.getScriptProperties();
  const careActive = typeof CUIDADOS_PROGRAMADOS !== "undefined" && propriedades.getProperty(CUIDADOS_PROGRAMADOS.enabled) === "true";

  if (
    propriedades.getProperty(
      RETOMADAS_CONFIG.propriedadeAtiva,
    ) !== "true" && !careActive
  ) {
    return { ok: true, active: false, sent: 0 };
  }

  const agora = new Date();

  if (!estaNoHorarioRetomadasAutomaticas_(agora)) {
    return {
      ok: true,
      active: true,
      sent: 0,
      reason: "outside_send_window",
    };
  }

  const segredo = propriedades.getProperty(
    RETOMADAS_CONFIG.propriedadeSegredo,
  );

  if (!segredo) {
    throw new Error(
      "A propriedade LEADS_INGEST_SECRET não está configurada.",
    );
  }

  const lock = LockService.getScriptLock();

  if (!lock.tryLock(5000)) {
    return { ok: false, active: true, sent: 0, error: "busy_retry" };
  }

  const sombra = [];
  try {
    const care = typeof processarCuidadosProgramados_ === "function" ? processarCuidadosProgramados_(agora, segredo, propriedades) : null;
    const ativo = propriedades.getProperty(RETOMADAS_CONFIG.propriedadeAtiva) === "true";
    const marketing = {ok:true,active:ativo,sent:0,cancelled:0,failed:0};
    // Após ceder a trava, nunca continuar com uma fotografia antiga da fila.
    while (ativo && marketing.sent + marketing.failed < 10) {
      const lote = processarRetomadasAutomaticasInterno_(new Date(), segredo, propriedades, sombra, lock,
        10 - marketing.sent - marketing.failed);
      for (const campo of ["sent","cancelled","failed"]) marketing[campo] += lote[campo] || 0;
      if (!lote.ok) marketing.ok = false;
      if (!lote.reler || !estaNoHorarioRetomadasAutomaticas_(new Date()) ||
          propriedades.getProperty(RETOMADAS_CONFIG.propriedadeAtiva) !== "true") break;
    }
    return Object.assign({}, marketing, { care: care });
  } finally {
    if (!lock.hasLock || lock.hasLock()) lock.releaseLock();
    if (sombra.length) observarCancelamentosRetomada_(sombra, agora);
  }
}

function estaNoHorarioRetomadasAutomaticas_(data) {
  const partes = formatarDataRetomadas_(data, "HH:mm")
    .split(":")
    .map(Number);
  const minutos = partes[0] * 60 + partes[1];

  return (
    minutos >= RETOMADAS_CONFIG.horaInicioRetomadas * 60 &&
    minutos < RETOMADAS_CONFIG.horaFimRetomadas * 60
  );
}

// Observação somente após a fila gravar o cancelamento. Sem transporte ou escrita na LEADS.
function avaliarSombraRetomada_(plano, fontes, agora) {
  const { mensagens, eventos, crm, compromissos, consultas, escolhas, humanos } = fontes;
  const { telefone, ancora, etapa, modo, modelo, motivo, suspenso, repetido } = plano;
  if (motivo === "human_takeover_active") return "human";
  if (motivo !== "human_review_required" || modo !== "Automático" || etapa !== 1 ||
      modelo !== false || suspenso !== false || repetido !== false || !telefone || !ancora) return "blocked";
  const mesmoTelefone = v => normalizarTelefoneRetomadas_(v) === telefone;
  const conversa = mensagens.filter(m => mesmoTelefone(m[0])).sort((a,b) => a[2] - b[2]);
  if (conversa.length < 2 || conversa.length > 4) return "context";
  const saida = conversa[conversa.length - 1];
  const ultimaEntrada = conversa[conversa.length - 2];
  const id = saida[7];
  if (!id || saida[3] !== ancora || saida[1] !== "OUT" || saida[10] !== "bruna" ||
      saida[4] !== ultimaEntrada[4] + ":bruna" ||
      new Set(conversa.map(m => m[3])).size !== conversa.length ||
      conversa.some((m,i) => !m[3] || !m[4] || !m[5] || m[7] !== id ||
        m[8] !== "amanda" || m[9] !== RETOMADAS_CONFIG.planilhaLeads || m[12] !== "text" ||
        !(m[2] instanceof Date) || !Number.isFinite(+m[2]) || m[2] > agora ||
        (i && m[2] <= conversa[i-1][2]) ||
        (m !== saida && (m[1] !== "IN" || m[10] !== "paciente")))) return "context";
  const hora = Number(formatarDataRetomadas_(agora, "HH"));
  if (!(hora >= RETOMADAS_CONFIG.horaInicioRetomadas && hora < RETOMADAS_CONFIG.horaFimRetomadas) ||
      agora - saida[2] < RETOMADAS_CONFIG.intervaloMesmoContatoHoras * 3600000 ||
      agora - ultimaEntrada[2] > RETOMADAS_CONFIG.janelaWhatsAppMinutos * 60000) return "window";
  const registros = crm.filter(r => r[0] === id || mesmoTelefone(r[1]));
  const r = registros[0];
  if (registros.length !== 1 || r[0] !== id || !mesmoTelefone(r[1]) || r[3] !== "amanda" ||
      r[4] !== saida[9] || Number(r[5]) !== Number(saida[6]) || r[6] !== "open" ||
      r[7] !== "Novo" || r[8] !== "new_lead" || r[9] !== "bruna" || r[10] !== "patient" ||
      humanos.some(x => mesmoTelefone(x[2])) ||
      consultas.some(x => mesmoTelefone(x[1]) || x[64] === id) ||
      escolhas.some(x => mesmoTelefone(x[2]) || x[1] === id) ||
      compromissos.some(x => (x[11] === id || mesmoTelefone(x[1])) && x[7] !== "Resolvido")) return "pending";
  const recibos = eventos.filter(e => e[2] === id);
  const e = recibos[0];
  if (recibos.length !== 1 || e[1] !== ultimaEntrada[4] || e[3] !== "automatic_reply_sent" ||
      e[4] !== "bruna" || e[6] !== "completed" || e[9] !== "amanda" ||
      e[12] !== "standard_reply" || e[16] !== "passed" || !e[20]) return "receipt";
  const pedido = conversa[0][5].trim().replace(/\s+Ref\.\s+[\w-]+$/, "");
  const texto = saida[5].trim();
  const faixa = pedido.match(/^Olá! Gostaria de uma faixa geral de valores para (o lifting facial|a cervicoplastia \(lifting cervical\)) como ponto de partida\.$/);
  if (faixa && conversa.length === 2 && e[14] === "LIFTING-PRICE-RANGE-01" &&
      texto.includes(faixa[1]) && /R\$\s*\d.*R\$\s*\d/.test(texto) &&
      texto.endsWith("explicar como funciona a avaliação com a Dra. Amanda.")) {
    return faixa[1] === "o lifting facial" ? "candidate_face" : "candidate_neck";
  }
  if (pedido === "Olá! Tenho interesse em otoplastia em adultos com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação." &&
      conversa.slice(1,-1).every(m => /^(bom dia|boa tarde|boa noite|tudo bom|tudo bem)\s*[!.?]?$/i.test(m[5].trim())) &&
      e[14] === "AMANDA-CONSULTA-INFO-01" && texto.includes("otoplastia") &&
      texto.endsWith("verificar opções de horário com a equipe.")) return "candidate_ears";
  return "review";
}

// O registro da sombra jamais é usado como autorização ou cota de envio real.
// A transição só aceita uma tentativa em aberto. A reserva conta mesmo sem retorno.
function transicaoPilotoRetomada_(estado, evento, agora) {
  const dia = formatarDataRetomadas_(agora, "yyyy-MM-dd");
  const valido = k => typeof k === "string" && /^[\w-]{43}$/.test(k);
  const s = estado;
  if (!s || s.v !== 1 || ![1,2].includes(s.fase) || !Array.isArray(s.casos) ||
      s.casos.length > 10 || (s.fase === 2 && s.casos.length < 3) ||
      (s.fase === 1 && s.casos.length > 3) || typeof s.pausa !== "string" ||
      !/^\d{4}-\d\d-\d\d$/.test(dia) ||
      s.casos.some((c,i) => !valido(c.chave) || !/^\d{4}-\d\d-\d\d$/.test(c.dia) ||
        (i && c.dia < s.casos[i-1].dia) || c.dia > dia ||
        !(c.status === "ok" || (i === s.casos.length-1 && c.status === "pendente"))) ||
      new Set(s.casos.map(c=>c.chave)).size !== s.casos.length) throw Error("invalid_pilot_state");
  const ultimo = s.casos[s.casos.length-1];
  if (s.pausa) return "paused";
  if (evento.tipo === "falha") {
    s.pausa = ["timeout","uncertain","duplicate","context_changed","team","failed"].includes(evento.motivo)
      ? evento.motivo : "failed";
    return "paused";
  }
  if (evento.tipo === "concluir") {
    if (!ultimo || ultimo.status !== "pendente" || evento.chave !== ultimo.chave || evento.confirmado !== true) {
      s.pausa = "uncertain";
      return "paused";
    }
    ultimo.status = "ok";
    return "confirmed";
  }
  if (ultimo && ultimo.status === "pendente") return "pending";
  if (evento.tipo === "revisao") {
    if (s.fase !== 1 || s.casos.length !== 3 || evento.aprovado !== true ||
        evento.ultimaChave !== ultimo.chave) return "review_required";
    s.fase = 2;
    return "reviewed";
  }
  if (evento.tipo !== "reservar" || !valido(evento.chave)) throw Error("invalid_pilot_event");
  if (s.casos.some(c=>c.chave===evento.chave)) return "replay";
  if (s.casos.length === 10) return "complete";
  if (s.fase === 1 && s.casos.length === 3) return "review_required";
  // A mudança de fase não aumenta a cota do dia da terceira tentativa.
  const limite = s.fase === 1 || s.casos[2].dia === dia ? 1 : 3;
  if (s.casos.filter(c=>c.dia===dia).length >= limite) return "daily_limit";
  s.casos.push({chave:evento.chave,dia,status:"pendente"});
  return "reserved";
}

function simularCotaRetomadas_(candidatos, agora) {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(1000)) return {status:"busy"};
  try {
    const props = PropertiesService.getScriptProperties();
    const nome = "RETOMADAS_COTA_SOMBRA_V1";
    const raw = props.getProperty(nome);
    const estado = raw === null ? {v:1,fase:1,pausa:"",casos:[]} : JSON.parse(raw);
    const segredo = props.getProperty(RETOMADAS_CONFIG.propriedadeSegredo);
    if (!segredo) throw Error("missing_secret");
    function salvar() {
      const valor = JSON.stringify(estado);
      props.setProperty(nome,valor);
      if (props.getProperty(nome) !== valor) throw Error("quota_not_saved");
    }
    const contagem = {};
    for (const plano of candidatos) {
      const assinatura = Utilities.computeHmacSha256Signature(
        JSON.stringify(["quota-shadow-v1",plano.telefone,plano.ancora]),segredo);
      const chave = Utilities.base64EncodeWebSafe(assinatura).replace(/=+$/g,"");
      const decisao = transicaoPilotoRetomada_(estado,{tipo:"reservar",chave},agora);
      contagem[decisao] = (contagem[decisao] || 0) + 1;
      if (decisao === "reserved") {
        // Uma interrupção entre essas gravações conserva o bloqueio, inclusive no dia seguinte.
        try {
          salvar();
          // Confirma apenas a simulação, sem transporte ou crédito para uma fase real.
          transicaoPilotoRetomada_(estado,{tipo:"concluir",chave,confirmado:true},agora);
          salvar();
        } catch (_) {
          transicaoPilotoRetomada_(estado,{tipo:"falha",motivo:"uncertain"},agora);
          salvar();
          return {status:"paused"};
        }
      }
    }
    return {status:"shadow",total:estado.casos.length,contagem};
  } finally {
    trava.releaseLock();
  }
}

function observarCancelamentosRetomada_(planos, agora) {
  if (!planos.length) return;
  try {
    const arquivo = SpreadsheetApp.openById(CONFIG.spreadsheetId);
    function ler(nome, colunas) {
      const aba = arquivo.getSheetByName(nome);
      const n = aba.getLastRow() - 1;
      if (n < 0) throw Error("missing_schema");
      return n ? aba.getRange(2,1,n,colunas).getValues() : [];
    }
    const fontes = {
      mensagens: ler(RETOMADAS_CONFIG.planilhaMensagens,13),
      eventos: ler("_WHATSAPP_OPERACAO_EVENTOS",21),
      crm: ler("_CRM_OPORTUNIDADES",11),
      compromissos: ler(RETOMADAS_CONFIG.planilhaCompromissos,12),
      consultas: ler(RETOMADAS_CONFIG.planilhaConsultas,65),
      escolhas: ler("_AGENDAMENTOS_PENDENTES",3),
      humanos: ler("_WHATSAPP_ATENDIMENTO_HUMANO",3),
    };
    const contagem = {}, candidatos = [];
    planos.forEach(plano => {
      const resultado = avaliarSombraRetomada_(plano, fontes, agora);
      contagem[resultado] = (contagem[resultado] || 0) + 1;
      if (["candidate_face","candidate_neck","candidate_ears"].includes(resultado)) candidatos.push(plano);
    });
    console.log(JSON.stringify({event:"bruna_followup_shadow", contagem}));
    if (candidatos.length) {
      let resumo;
      try { resumo = simularCotaRetomadas_(candidatos, agora); }
      catch (_) { resumo = {status:"unavailable"}; }
      console.log(JSON.stringify({event:"bruna_followup_quota_shadow", ...resumo}));
    }
  } catch (_) {
    console.log(JSON.stringify({event:"bruna_followup_shadow", error:"unavailable"}));
  }
}


// Só substitui o veto por menção a preço/horário. Nunca autoriza transporte.
function textoPilotoRetomada_(plano, fontes, lead, agora, snapshot) {
  const tipo = avaliarSombraRetomada_(plano,fontes,agora);
  const regras = {
    candidate_face: [/^(?:SITE|G26LIFT(?:-[0-9]{12})?)-lifting-facial-preco$/,
      "ad17495a718fac1353f23898c3d57cdbdc8b566cdcce03f34cb5fd4706d94586",
      "Olá! Ficou alguma dúvida sobre o que pode mudar o valor do lifting facial?"],
    candidate_neck: [/^(?:SITE|G26CERV(?:-[0-9]{12})?)-lifting-cervical-preco$/,
      "39dd118507ff32bbb4ea9b6cec62dd94853d5e3ae3f114ce6c16ccdc45b36ecb",
      "Olá! Ficou alguma dúvida sobre a faixa de valores que te passei para a cervicoplastia isolada?"],
    candidate_ears: [/^(?:(?:SITE|G26OTO(?:-[0-9]{12})?)-)?OT01$/,
      "be45ed5067acd43c1a3340360f6b1d8b3aee320e9d5a68c1065211bcbca90751",
      "Olá! Ficou alguma dúvida sobre a avaliação de otoplastia com a Dra. Amanda?"]
  };
  const regra = regras[tipo];
  if (!regra || !snapshot || lead.status !== "Novo" || lead.proximaAcao ||
      !["","Contato inicial recebido automaticamente pelo WhatsApp."].includes(lead.resumo)) return "";
  const msgs = fontes.mensagens.filter(m=>normalizarTelefoneRetomadas_(m[0])===plano.telefone).sort((a,b)=>a[2]-b[2]);
  const saida = msgs[msgs.length-1], id = saida[7];
  const evento = fontes.eventos.find(e=>e[2]===id);
  if (evento[15]!=="low" || evento[20]!==snapshot || lead.revisaoRetomada[0]!==id ||
      msgs.some(m=>Number(m[6])!==lead.linha)) return "";
  const pedido = msgs[0][5].trim().replace(/\r\n/g,"\n");
  const referencia = pedido.match(/\s+Ref\.\s+([\w-]+)$/);
  if (referencia && (!referencia[0].startsWith("\n\nRef. ") || !regra[0].test(referencia[1]))) return "";
  let texto = saida[5].trim().replace(/\r\n/g,"\n");
  const nome = primeiroNomeSeguroRetomada_(lead.nome);
  const inicio = "Olá, "+nome+"!";
  if (nome && texto.startsWith(inicio)) texto = "Olá!"+texto.slice(inicio.length);
  const hash = Array.from(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,texto,Utilities.Charset.UTF_8),
    n=>("0"+(n&255).toString(16)).slice(-2)).join("");
  return hash===regra[1] ? regra[2] : "";
}

function idPilotoRetomada_(segredo,telefone,ancora,id) {
  const hmac = Utilities.computeHmacSha256Signature(JSON.stringify(["pilot-v1",telefone,ancora,id]),segredo);
  return "pilot-v1-"+Utilities.base64EncodeWebSafe(hmac).replace(/=+$/g,"");
}

// Cota real separada da sombra. O chamador já possui a trava do script.
// Não criar estado na chegada de um webhook nem liberar caso pendente por idade.
const PILOTO_RECIBOS_RETOMADA = "RETOMADAS_RECIBOS_PILOTO_V1";

function gravarRecibosPiloto_(props, estado) {
  const proximo = JSON.stringify(estado);
  props.setProperty(PILOTO_RECIBOS_RETOMADA, proximo);
  if (props.getProperty(PILOTO_RECIBOS_RETOMADA) !== proximo) throw Error("pilot_write_uncertain");
}

function reservarPilotoRetomada_(props, plano, telefone, ancora, oportunidade, agora, apenasConferir) {
  if (props.getProperty("RETOMADAS_PILOTO_ATIVO") !== "true") return false;
  const segredo = props.getProperty(RETOMADAS_CONFIG.propriedadeSegredo);
  const raw = props.getProperty(PILOTO_RECIBOS_RETOMADA);
  if (!segredo || !raw) return false;
  if (plano !== idPilotoRetomada_(segredo,telefone,ancora,oportunidade)) return false;
  const chave = plano.slice("pilot-v1-".length);
  const estado = JSON.parse(raw);
  if (estado.origem !== "ycloud" || !estado.casos.every(c =>
      c.status === "ok" && c.aceite === true && ["delivered","read"].includes(c.entrega) &&
      (chaveHashCustoWhatsApp_(c.id) || chaveHashCustoWhatsApp_(c.wamid)))) return false;
  if (transicaoPilotoRetomada_(estado,{tipo:"reservar",chave},agora) !== "reserved") return false;
  if (!apenasConferir) gravarRecibosPiloto_(props,estado);
  return true;
}

// Só uma identidade externa exata ou um identificador do provedor já vinculado
// pode alterar a cota. Uma falha tardia prevalece mesmo depois de leitura.
function aplicarReciboPiloto_(props, recibo, tipo, agora) {
  const prefixo = "liv-reply-scheduled-followup-pilot-v1-";
  const externo = String(recibo.externalId || "");
  const doPiloto = externo.startsWith(prefixo);
  const raw = props.getProperty(PILOTO_RECIBOS_RETOMADA);
  if (!raw) return "ignored";
  const estado = JSON.parse(raw);
  if (estado.origem !== "ycloud" || !Array.isArray(estado.casos)) throw Error("invalid_pilot_ledger");
  if (estado.pausa) return "paused";
  const id = chaveHashCustoWhatsApp_(recibo.ycloudIdKey);
  const wamid = chaveHashCustoWhatsApp_(recibo.whatsappIdKey);
  const conhecidos = estado.casos.filter(c => (id && c.id === id) || (wamid && c.wamid === wamid));
  const pelaChave = doPiloto && estado.casos.find(c => prefixo+c.chave === externo);
  if (!doPiloto && !conhecidos.length) {
    const ultimo = estado.casos[estado.casos.length-1];
    if (externo || tipo !== "status" || ultimo?.status !== "pendente" || (ultimo.id && ultimo.wamid) ||
        (!id && !wamid) || !["sent","delivered","read","failed"].includes(recibo.status)) return "ignored";
    // Sem referência e antes do aceite, não atribuir a mensagem por proximidade.
    // Manter somente hashes até poder conferir os dois identificadores.
    const fila = estado.antecipados || [];
    if (fila.some(x=>x.id===id && x.wamid===wamid && x.status===recibo.status)) return "pending";
    if (fila.length >= 8) return pausar("uncertain");
    estado.antecipados = fila.concat({id,wamid,status:recibo.status});
    gravarRecibosPiloto_(props,estado);
    return "pending";
  }
  function pausar(motivo) {
    transicaoPilotoRetomada_(estado,{tipo:"falha",motivo},agora);
    gravarRecibosPiloto_(props,estado);
    return "paused";
  }
  const caso = pelaChave || conhecidos[0];
  if (!caso || (externo && !pelaChave) || conhecidos.some(c => c !== caso) ||
      (caso.id && id && caso.id !== id) || (caso.wamid && wamid && caso.wamid !== wamid))
    return pausar("duplicate");
  if (tipo === "erro" || recibo.status === "failed") return pausar(tipo === "erro" ? "uncertain" : "failed");
  if ((!id && !wamid) || (wamid || id) !== recibo.providerMessageKey ||
      ((caso.id || caso.wamid) && !conhecidos.length)) return pausar("uncertain");
  if (id) caso.id = id;
  if (wamid) caso.wamid = wamid;
  if (tipo === "aceite") {
    caso.aceite = true;
  } else if (tipo === "status" && ["sent","delivered","read"].includes(recibo.status)) {
    if (!caso.entrega || WHATSAPP_MESSAGE_STATUS_RANK[recibo.status] > WHATSAPP_MESSAGE_STATUS_RANK[caso.entrega])
      caso.entrega = recibo.status;
  } else return pausar("uncertain");
  if (estado.antecipados && caso.status === "pendente") {
    // Aprender o segundo identificador somente através de uma correspondência exata.
    const fila = estado.antecipados.slice();
    let i;
    while ((i=fila.findIndex(x=>(x.id && x.id===caso.id) || (x.wamid && x.wamid===caso.wamid))) >= 0) {
      const [x] = fila.splice(i,1);
      if ((caso.id && x.id && caso.id!==x.id) || (caso.wamid && x.wamid && caso.wamid!==x.wamid))
        return pausar("duplicate");
      if (x.status === "failed") return pausar("failed");
      if (x.id) caso.id = x.id;
      if (x.wamid) caso.wamid = x.wamid;
      if (!caso.entrega || WHATSAPP_MESSAGE_STATUS_RANK[x.status] > WHATSAPP_MESSAGE_STATUS_RANK[caso.entrega])
        caso.entrega = x.status;
    }
    if (fila.length && !(caso.id && caso.wamid)) estado.antecipados = fila;
    else delete estado.antecipados;
  }
  if (caso.status === "pendente" && caso.aceite === true && ["delivered","read"].includes(caso.entrega)) {
    if (estado.antecipados?.some(x=>x.status==="failed" &&
        ((!caso.wamid && !x.id) || (!caso.id && !x.wamid)))) return pausar("uncertain");
    delete estado.antecipados;
    transicaoPilotoRetomada_(estado,{tipo:"concluir",chave:caso.chave,confirmado:true},agora);
  }
  if (JSON.stringify(estado) !== raw) gravarRecibosPiloto_(props,estado);
  return caso.status;
}

function registrarResultadoPiloto_(props, pedido, resultado) {
  const externo = "liv-reply-scheduled-followup-"+pedido.planId;
  const recibo = resultado.pilotReceipt;
  if (!resultado.ok || !resultado.sent || resultado.uncertain || !recibo || recibo.externalId !== externo) {
    // Uma negativa de cota não é tentativa. Só interromper se a reserva existe.
    const estado = JSON.parse(props.getProperty(PILOTO_RECIBOS_RETOMADA) || "null");
    if (!estado?.casos?.some(c=>"pilot-v1-"+c.chave === pedido.planId && c.status === "pendente")) return;
    return aplicarReciboPiloto_(props,{externalId:externo},"erro",new Date());
  }
  return aplicarReciboPiloto_(props,recibo,"aceite",new Date());
}

// Chamado somente pelo webhook autenticado. Nenhuma criação ou reparo de abas.
function conferirRetomadaAntesDoEnvio_(pedido) {
  return conferirFontesRetomada_(pedido,null);
}

// A preparação só pode partir do processador interno com a fila travada.
function conferirFontesRetomada_(pedido, preparar) {
  try {
    const arquivo = SpreadsheetApp.openById(CONFIG.spreadsheetId);
    const propriedades = PropertiesService.getScriptProperties();
    const ler = (nome, titulos) => {
      const aba = arquivo.getSheetByName(nome);
      const largura = Math.max(...Object.keys(titulos).map(Number)) + 1;
      const dados = aba.getRange(1, 1, aba.getLastRow(), largura).getValues();
      const cabecalho = dados.shift();
      if (Object.keys(titulos).some(i => cabecalho[i] !== titulos[i])) throw Error("schema");
      return dados;
    };
    const config = RETOMADAS_CONFIG;
    const planos = ler(config.planilhaControle, {0:"Chave diária",2:"Telefone",3:"Message ID",10:"Status do envio",17:"Template automático seguro"});
    const encontrados = planos.filter(p => p[0] === pedido.planId);
    if (!pedido.planId || encontrados.length !== 1) return {ok:false,error:"plan_changed"};
    const p = encontrados[0];
    const piloto = !!preparar || String(p[0]).startsWith("pilot-");
    const telefone = normalizarTelefonePreferenciaContato_(p[2]);
    const mesmo = v => normalizarTelefonePreferenciaContato_(v) === telefone;
    const agora = new Date();
    const bloqueio = motivo => ({ok:false, error:motivo});
    const preference = obterPreferenciasContatoLeads_(arquivo,telefone);
    if (preference.neverBotReply || preference.neverFollowUp || preference.suspendAutomaticFollowUp)
      return bloqueio("contact_preference");
    if (pedido.humanApproved === true && !preparar) {
      if (!telefone || p[9] !== "Automático aprovado" || p[10] !== "Enviando" || !p[3] || !p[8] ||
          !(p[12] instanceof Date) || !(agora >= p[12] && agora-p[12]<=90000) || p[13] || p[14] ||
          propriedades.getProperty("LIV_PAUSE_CONTACT")==="true") return bloqueio("plan_changed");
      const signature = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
        JSON.stringify([pedido.planId,telefone,p[3],String(p[8]).trim()]),Utilities.Charset.UTF_8)).replace(/=+$/,"");
      if (signature !== pedido.signature) return bloqueio("plan_changed");
      return {ok:true,allowed:true,checkedAt:agora.toISOString(),signature};
    }
    if (!telefone || p[9] !== "Automático" || p[10] !== (preparar ? "Programada" : "Enviando") || p[4] !== 1 ||
        !p[3] || !p[8] || !(p[11] instanceof Date) || !Number.isFinite(+p[11]) ||
        (preparar ? (p[12] || planos.indexOf(p)!==preparar.indice || p[3]!==preparar.ancora ||
          telefone!==preparar.telefone || p[8]!==preparar.texto || +p[11]!==+preparar.hora) :
          (!(p[12] instanceof Date) || !Number.isFinite(+p[12]) || agora < p[12] || agora - p[12] > 90000)) || p[13] || p[14] || p[15] ||
        typeof p[17] !== "boolean" || !estaNoHorarioRetomadasAutomaticas_(agora) ||
        planos.some(x => x !== p && mesmo(x[2]) && (x[10] === "Enviando" ||
          (x[3] === p[3] && (x[13] || x[12] || x[10] === "Programada"))))) return bloqueio("plan_changed");
    const modo = obterConfiguracaoRetomadasAutomaticasPorModelo_(propriedades);
    if (!modo.baseActive || (p[17] && !(modo.active && p[1] instanceof Date && p[1] >= modo.activatedAt)))
      return bloqueio("followup_disabled");

    const leads = ler(config.planilhaLeads, {
      2:"Telefone (E.164)",4:"Situação do lead",16:"Observação administrativa",17:"Planejamento Individual",
      25:"Nunca retomar",26:"Nunca responder com robô",28:"Suspender retomada automática",
      29:"Data da consulta",30:"Horário da consulta",40:"Opportunity ID",41:"Profissional responsável",
      42:"Versão da oportunidade",43:"Último Event ID",44:"Status operacional",48:"Relacionamento",
      49:"Responsável atual",50:"Aguardando ação de",51:"Status de roteamento",55:"Nome"
    });
    const ids = leads.filter(l => mesmo(l[2]));
    if (ids.length !== 1) return bloqueio("identity_changed");
    const l = ids[0], numero = leads.indexOf(l) + 2, id = l[40];
    if (!id || !l[43] || !(Number(l[42]) > 0) || l[41] !== "amanda" || l[44] !== "open" ||
        l[4] !== "Novo" || l[48] !== "new_lead" || l[49] !== "bruna" || l[50] !== "patient" ||
        l[51] !== "resolved" || [25,26,28].some(i => l[i] !== false) ||
        l.slice(29,36).some(Boolean) || leads.some(x => x !== l && x[40] === id) ||
        ler("Leads Dr. Daniel",{1:"Telefone (E.164)"}).some(x => mesmo(x[1]))) return bloqueio("lead_changed");

    const crm = ler("_CRM_OPORTUNIDADES",{0:"Opportunity ID",1:"Telefone (E.164)",3:"Profissional",
      5:"Linha visível",6:"Estado",7:"Fase",9:"Responsável atual",10:"Aguardando ação de",
      21:"Último Event ID",22:"Versão",25:"Encerrado em"}).filter(x => x[0] === id || mesmo(x[1]));
    const r = crm[0];
    if (crm.length !== 1 || r[0] !== id || !mesmo(r[1]) || r[3] !== l[41] || r[4] !== config.planilhaLeads ||
        Number(r[5]) !== numero || r[6] !== l[44] || r[7] !== l[4] || r[8] !== l[48] ||
        r[9] !== l[49] || r[10] !== l[50] || r[21] !== l[43] || Number(r[22]) !== Number(l[42]) ||
        r[25]) return bloqueio("crm_changed");
    const impedimento = impedimentoAutomacaoRetomada_({owner:r[9],expectedParty:r[10]},p[17] === true);
    if (impedimento) return bloqueio(impedimento);
    const mensagens = ler(config.planilhaMensagens,{0:"Telefone",1:"Direção",2:"Data e hora",3:"Message ID",
      4:"Event ID",5:"Texto",7:"Opportunity ID",8:"Profissional",10:"Origem",12:"Tipo de mensagem"})
      .filter(m => mesmo(m[0]) || m[7] === id).sort((a,b)=>a[2]-b[2]);
    if (mensagens.length < 2 || mensagens.length > 20 ||
        new Set(mensagens.map(m=>m[3])).size !== mensagens.length ||
        mensagens.some((m,i) => !mesmo(m[0]) || m[7] !== id || m[8] !== l[41] ||
          m[9] !== config.planilhaLeads || Number(m[6]) !== numero || m[12] !== "text" ||
          !m[3] || !m[4] || !m[5] || !(m[2] instanceof Date) || !Number.isFinite(+m[2]) ||
          m[2] > agora || (i && m[2] <= mensagens[i-1][2]) ||
          !((m[1] === "IN" && m[10] === "paciente") || (m[1] === "OUT" && m[10] === "bruna"))))
      return bloqueio("conversation_changed");
    const entrada = mensagens.filter(m => m[1] === "IN").pop();
    const saida = mensagens[mensagens.length-1];
    if (!entrada || saida[1] !== "OUT" || saida[3] !== p[3] || saida[4] !== entrada[4]+":bruna" ||
        agora - saida[2] < config.intervaloMesmoContatoHoras*3600000) return bloqueio("conversation_changed");
    const conversa = mensagens.map(m=>({direcao:m[1],dataHora:m[2],messageId:m[3],texto:m[5]}));
    const lead = {status:l[4],resumo:String(l[16]||"").trim(),proximaAcao:String(l[17]||"").trim()};
    let revisao = validarRetomadaAutomatica_({
      telefone, messageIdBase:p[3], etapa:p[4], sugestao:String(p[8]).trim(),
      atrasoMinutos:Math.floor((agora-p[11])/60000), aprovadoPelaEquipe:false,
      templateAutomaticoAutorizado:p[17]
    },lead,conversa,agora);
    if (piloto) {
      const inicio = Date.parse(propriedades.getProperty("RETOMADAS_PILOTO_INICIO") || "");
      if (revisao.reason!=="human_review_required" || p[17] || p[16] ||
          propriedades.getProperty("RETOMADAS_PILOTO_ATIVO")!=="true" ||
          !Number.isFinite(inicio) || !(p[1] instanceof Date) || !(+p[1]>=inicio && p[1]<=agora) ||
          planos.some(x=>x!==p && mesmo(x[2]))) return bloqueio("pilot_ineligible");
      const eventos = ler("_WHATSAPP_OPERACAO_EVENTOS",{1:"Parent Event ID",2:"Opportunity ID",
        14:"Reply code",15:"Risco",16:"Resultado do gate",20:"Snapshot de conhecimento"});
      const texto = textoPilotoRetomada_({telefone,ancora:p[3],etapa:p[4],modo:p[9],modelo:p[17],
        motivo:revisao.reason,suspenso:false,repetido:false},
        {mensagens,eventos,crm,compromissos:[],humanos:[],escolhas:[],consultas:[]},
        {...lead,nome:l[55],linha:numero,revisaoRetomada:[id]},agora,propriedades.getProperty("BRUNA_KB_SNAPSHOT"));
      if (!texto || (!preparar && p[8]!==texto)) return bloqueio("pilot_context_changed");
      revisao = {ok:true,sugestao:texto,deliveryMode:"text"};
    }
    if (!revisao.ok) return bloqueio("policy_changed");
    if (ler(config.planilhaCompromissos,{1:"Telefone",7:"Status",11:"Opportunity ID"})
          .some(x=>(mesmo(x[1]) || x[11] === id) && x[7] !== "Resolvido") ||
        ler("_AGENDAMENTOS_PENDENTES",{1:"Opportunity ID",2:"Telefone"}).some(x=>mesmo(x[2]) || x[1] === id) ||
        ler("_WHATSAPP_ATENDIMENTO_HUMANO",{2:"Telefone",3:"Data e hora"}).some(x=>mesmo(x[2])))
      return bloqueio("pending_or_human");
    const consultas = ler(config.planilhaConsultas,{1:"Telefone (E.164)",53:"ID da agenda Google",
      54:"ID do evento Google",64:"Opportunity ID"});
    if (consultas.some(x=>mesmo(x[1]) || x[64] === id) ||
        conflitoAgendaRetomada_(agora,entrada[2],telefone,id,l[55],consultas))
      return bloqueio("appointment_or_ambiguous");

    if (preparar) {
      const segredo = propriedades.getProperty(config.propriedadeSegredo);
      if (!segredo || !propriedades.getProperty(PILOTO_RECIBOS_RETOMADA) ||
          !Array.isArray(preparar.revisao) || JSON.stringify(preparar.revisao)!==JSON.stringify([id,String(l[42]),String(l[43])]) ||
          p[0]!==[formatarDataRetomadas_(p[1],"yyyy-MM-dd"),telefone,p[3],1].join("|"))
        return bloqueio("pilot_unavailable");
      const planId = idPilotoRetomada_(segredo,telefone,p[3],id);
      if (!reservarPilotoRetomada_(propriedades,planId,telefone,p[3],id,agora,true))
        return bloqueio("pilot_unavailable");
      return {...revisao,planId};
    }
    // Mesma sequência de campos do endpoint. Nunca devolver conversa, nome ou telefone.
    const campos = [p[0],telefone,revisao.sugestao,revisao.deliveryMode,p[17],p[4],p[3],
      prepararConversaRevisaoSemanticaRetomada_(conversa).map(m=>[m.direction,m.at,m.messageId,m.text]),
      lead.status,Array.from(lead.resumo).slice(0,600).join(""),Array.from(lead.proximaAcao).slice(0,300).join(""),
      String(id),String(l[42]),String(l[43]),String(entrada[4])];
    const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(campos), Utilities.Charset.UTF_8);
    const assinatura = Utilities.base64EncodeWebSafe(digest).replace(/=+$/g,"");
    if (assinatura !== pedido.signature) return bloqueio("snapshot_changed");
    if (piloto && (p[17] || !reservarPilotoRetomada_(propriedades,p[0],telefone,p[3],id,new Date())))
      return bloqueio("pilot_unavailable");
    return {ok:true,allowed:true,signature:assinatura,checkedAt:new Date().toISOString(),
      ...(piloto ? {pilotReserved:true} : {})};
  } catch (_) {
    return {ok:false,error:"followup_sources_unavailable"};
  }
}

function conflitoAgendaRetomada_(agora,entrada,telefone,id,nome,consultas) {
  const salas = Object.values(CONSULTAS_SYNC_CONFIG.roomCalendars);
  if (new Set(salas).size < 2 || salas.some(s=>!s)) return true;
  const dia = 86400000;
  const primeiro = normalizarTextoRetomadas_(nome).split(/\s+/)[0];
  const limparId = v => String(v||"").trim().replace(/@google\.com$/,"");
  return salas.some(sala=>{
    const agenda = CalendarApp.getCalendarById(sala);
    if (!agenda) return true;
    const eventos = agenda.getEvents(new Date(+agora-7*dia),new Date(+agora+180*dia));
    return eventos.some(evento=>{
      const chave = limparId(evento.getId());
      if (!chave) return true;
      const titulo = evento.getTitle() || "";
      const descricao = evento.getDescription() || "";
      const texto = normalizarTextoRetomadas_(titulo+" "+descricao);
      const numeros = texto.match(/(?:\+?55[\s.-]*)?\(?\d{2}\)?[\s.-]*9?\d{4}[\s.-]*\d{4}/g) || [];
      if (numeros.some(v=>normalizarTelefonePreferenciaContato_(v)===telefone) ||
          texto.includes(normalizarTextoRetomadas_(id))) return true;
      const vinculos = consultas.filter(x=>x[53]===sala && limparId(x[54])===chave);
      if (vinculos.length===1 && vinculos[0][1] && vinculos[0][64]) return false;
      if (vinculos.length>1 || /reserva operacional vinculada/.test(texto)) return true;
      // Um nome isolado é veto por dúvida, nunca prova de identidade.
      if (primeiro && texto.split(/[^a-z0-9]+/).includes(primeiro)) return true;
      const atualizado = evento.getLastUpdated();
      return !(atualizado instanceof Date) || !Number.isFinite(+atualizado) ||
        (atualizado >= entrada && !numeros.length);
    });
  });
}

function processarRetomadasAutomaticasInterno_(
  agora,
  segredo,
  propriedades,
  sombra = [],
  trava,
  limite = 10,
) {
  let reler = false;
  const arquivo = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const planilhaControle = obterPlanilhaControleRetomadas_(arquivo);
  const planilhaLeads = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaLeads,
  );
  const planilhaMensagens = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaMensagens,
  );

  if (!planilhaLeads || !planilhaMensagens) {
    throw new Error("Estrutura de leads ou mensagens não encontrada.");
  }

  if (typeof garantirEstruturaPreferenciasContato_ === "function") {
    garantirEstruturaPreferenciasContato_(planilhaLeads);
  }

  const ultimaLinha = planilhaControle.getLastRow();

  if (ultimaLinha < 2) {
    return { ok: true, active: true, sent: 0, cancelled: 0 };
  }

  const linhas = planilhaControle
    .getRange(
      2,
      1,
      ultimaLinha - 1,
      RETOMADAS_CONTROLE_HEADERS.length,
    )
    .getValues();
  const leadsPorTelefone = carregarLeadsRetomadas_(planilhaLeads);
  const conversasPorTelefone = carregarConversasRetomadas_(
    planilhaMensagens, {includeAuthorship:true},
  );
  const decisoesRetomada = carregarDecisoesCanonicasCentral_(arquivo, conversasPorTelefone, agora);
  const atendimentosHumanosPorTelefone =
    carregarAtendimentosHumanosRetomadas_(arquivo);
  const configuracaoModeloAutomatico =
    obterConfiguracaoRetomadasAutomaticasPorModelo_(propriedades);
  let enviados = 0;
  let cancelados = 0;
  let falhas = 0;

  for (let indice = 0; indice < linhas.length; indice += 1) {
    if (reler || enviados + falhas >= limite) break;

    const linha = linhas[indice];
    const numeroLinha = indice + 2;
    const modo = String(linha[9] || "").trim();
    const statusEnvio = String(linha[10] || "").trim();
    const programadaPara = dataRetomadaValida_(linha[11]);
    const etapaRetomada = Number(linha[4] || 0);
    const messageIdBase = String(linha[3] || "").trim();
    const criadoEm = dataRetomadaValida_(linha[1]);
    const templateAutomatico = linha[17] === true;

    const aprovadoPelaEquipe = modo === "Automático aprovado";

    if (
      !["Automático", "Automático aprovado"].includes(modo) ||
      statusEnvio !== "Programada" ||
      !programadaPara ||
      programadaPara.getTime() > agora.getTime()
    ) {
      continue;
    }

    if (
      templateAutomatico &&
      configuracaoModeloAutomatico.active !== true
    ) {
      continue;
    }

    const templateAutomaticoAutorizado = Boolean(
      templateAutomatico &&
        configuracaoModeloAutomatico.active === true &&
        criadoEm &&
        configuracaoModeloAutomatico.activatedAt &&
        criadoEm.getTime() >=
          configuracaoModeloAutomatico.activatedAt.getTime(),
    );
    if (templateAutomatico && !templateAutomaticoAutorizado) {
      planilhaControle
        .getRange(numeroLinha, 11, 1, 5)
        .setValues([[
          "Cancelada — automatic_template_before_activation",
          programadaPara,
          agora,
          "",
          "automatic_template_before_activation",
        ]]);
      cancelados += 1;
      continue;
    }

    const atrasoMinutos = Math.floor(
      (agora.getTime() - programadaPara.getTime()) / 60000,
    );
    const telefone = normalizarTelefoneRetomadas_(linha[2]);
    const lead = leadsPorTelefone[telefone];
    const conversa = conversasPorTelefone[telefone] || [];
    let validacao = validarRetomadaAutomatica_(
      {
        telefone: telefone,
        messageIdBase: messageIdBase,
        etapa: etapaRetomada,
        sugestao: String(linha[8] || "").trim(),
        atrasoMinutos: atrasoMinutos,
        aprovadoPelaEquipe: aprovadoPelaEquipe,
        templateAutomaticoAutorizado:
          templateAutomaticoAutorizado,
        decisao: decisoesRetomada[telefone] || {ambiguous:true},
        modoAutomatico: modo === "Automático",
        ultimoAtendimentoHumano:
          atendimentosHumanosPorTelefone[telefone] || null,
      },
      lead,
      conversa,
      agora,
    );

    if (validacao.reason==="human_review_required" && modo==="Automático" && linha[17]===false &&
        trava && propriedades.getProperty("RETOMADAS_PILOTO_ATIVO")==="true") {
      const proposta = conferirFontesRetomada_({planId:linha[0]}, {indice,telefone,ancora:messageIdBase,
        hora:programadaPara,texto:linha[8],revisao:lead.revisaoRetomada});
      if (proposta.ok) {
        validacao = proposta;
        linha[0] = proposta.planId;
        linha[8] = proposta.sugestao;
      }
    }
    if (!validacao.ok) {
      planilhaControle
        .getRange(numeroLinha, 11, 1, 5)
        .setValues([[
          "Cancelada — " + validacao.reason,
          programadaPara,
          agora,
          "",
          validacao.reason,
        ]]);
      cancelados += 1;
      if (modo === "Automático" && etapaRetomada === 1 && linha[17] === false &&
          ["human_review_required","human_takeover_active"].includes(validacao.reason)) {
        sombra.push({
          telefone, ancora: messageIdBase, etapa: etapaRetomada, modo, modelo: linha[17],
          motivo: validacao.reason,
          suspenso: !lead || lead.status !== "Novo" || lead.neverFollowUp !== false ||
            lead.neverBotReply !== false || lead.suspendAutomaticFollowUp !== false,
          repetido: linhas.some((outra,i) => i !== indice &&
            normalizarTelefoneRetomadas_(outra[2]) === telefone),
        });
      }
      continue;
    }

    planilhaControle
      .getRange(numeroLinha, 11, 1, 5)
      .setValues([[
        "Enviando",
        programadaPara,
        agora,
        "",
        "",
      ]]);
    if (validacao.planId) {
      // Uma interrupção não pode deixar a linha programada para nova tentativa.
      SpreadsheetApp.flush();
      planilhaControle.getRange(numeroLinha,1).setValue(validacao.planId);
      planilhaControle.getRange(numeroLinha,9).setValue(validacao.sugestao);
    }
    SpreadsheetApp.flush();

    const pedido = {
        sourceRevision: lead.revisaoRetomada,
        planId: String(linha[0] || "").trim(),
        patientPhone: telefone,
        body: validacao.sugestao,
        humanApproved: aprovadoPelaEquipe,
        automaticTemplate:
          validacao.automaticTemplate === true,
        deliveryMode: validacao.deliveryMode,
        followupStage: etapaRetomada,
        contextAnchorMessageId: messageIdBase,
        recentConversation:
          prepararConversaRevisaoSemanticaRetomada_(conversa),
        leadContext: {
          status: String(lead.status || "").trim().slice(0, 120),
          summary: Array.from(
            String(lead.resumo || "").trim(),
          ).slice(0, 600).join(""),
          nextAction: Array.from(
            String(lead.proximaAcao || "").trim(),
          ).slice(0, 300).join(""),
        },
      };
    let resultado;
    if (trava) {
      reler = true;
      trava.releaseLock();
      try {
        resultado = enviarRetomadaAutomatica_(pedido, segredo, propriedades);
      } finally {
        if (!trava.tryLock(5000)) throw Error("followup_reconcile_required");
      }
      const atual = planilhaControle.getRange(numeroLinha, 1, 1, RETOMADAS_CONTROLE_HEADERS.length).getValues()[0];
      if (atual[0] !== pedido.planId || atual[10] !== "Enviando" || atual[3] !== messageIdBase ||
          normalizarTelefoneRetomadas_(atual[2]) !== telefone || atual[13] ||
          !(atual[12] instanceof Date) || !Number.isFinite(+atual[12]) ||
          Math.abs(+atual[12]-agora.getTime()) >= 1000 || atual[9] !== modo || atual[8] !== pedido.body) {
        throw Error("followup_reconcile_required");
      }
    } else {
      resultado = enviarRetomadaAutomatica_(pedido, segredo, propriedades);
    }

    const piloto = pedido.planId.startsWith("pilot-");
    if (!resultado.ok || !resultado.sent) {
      if (piloto) registrarResultadoPiloto_(propriedades,pedido,resultado);
      const erroEnvio = resultado.error || "send_failed";
      const falhaTerminal = falhaRetomadaTerminal_(erroEnvio);
      planilhaControle
        .getRange(numeroLinha, 11, 1, 5)
        .setValues([[
          falhaTerminal
            ? "Cancelada — " + motivoFalhaSemanticaRetomada_(erroEnvio)
            : "Falha — revisar",
          programadaPara,
          agora,
          "",
          erroEnvio,
        ]]);
      if (falhaTerminal) {
        cancelados += 1;
      } else {
        falhas += 1;
      }
      continue;
    }

    planilhaControle
      .getRange(numeroLinha, 11, 1, 5)
      .setValues([[
        "Enviada",
        programadaPara,
        agora,
        agora,
        "",
      ]]);
    registrarMensagemRetomadaAutomatica_(
      arquivo,
      lead,
      telefone,
      String(linha[0] || "").trim(),
      validacao.sugestao,
      agora,
    );
    if (piloto) {
      SpreadsheetApp.flush();
      registrarResultadoPiloto_(propriedades,pedido,resultado);
    }
    enviados += 1;
  }

  const houveAlteracaoNaFila =
    enviados + cancelados + falhas > 0;
  if (
    houveAlteracaoNaFila &&
    typeof atualizarCentralAtendimentoInterno_ === "function"
  ) {
    try {
      SpreadsheetApp.flush();
      atualizarCentralAtendimentoInterno_(arquivo, agora);
    } catch (error) {
      console.error(
        "A retomada foi processada, mas a Central de Atendimento não pôde ser atualizada imediatamente.",
        error,
      );
    }
  }

  return {
    ...(reler ? {reler:true} : {}),
    ok: falhas === 0,
    active: true,
    sent: enviados,
    cancelled: cancelados,
    failed: falhas,
  };
}

function motivoFalhaSemanticaRetomada_(erro) {
  const valor = String(erro || "").trim();
  const partes = valor.split(":");
  return partes.length > 1 ? partes[partes.length - 1] : valor;
}

function falhaRetomadaTerminal_(erro) {
  if (
    String(erro || "").indexOf(
      "semantic_context_review_required:",
    ) !== 0
  ) {
    return false;
  }

  return [
    "conversation_changed",
    "repeat_outbound",
    "contact_refused",
    "patient_paused",
    "patient_closed",
    "human_commitment_pending",
    "sensitive_or_clinical_context",
  ].includes(motivoFalhaSemanticaRetomada_(erro));
}

function falhaRetomadaReaprovavel_(erro) {
  if (
    String(erro || "").indexOf(
      "semantic_context_review_required:",
    ) !== 0
  ) {
    return false;
  }

  return [
    "procedure_mismatch",
    "message_redundant",
    "insufficient_context",
  ].includes(motivoFalhaSemanticaRetomada_(erro));
}

function validarRetomadaAutomatica_(plano, lead, conversa, agora) {
  if (!lead) return { ok: false, reason: "lead_not_found" };
  if (
    plano.templateAutomaticoAutorizado === true &&
    plano.etapa !== 1
  ) {
    return {
      ok: false,
      reason: "automatic_template_only_first_followup",
    };
  }
  if (plano.etapa !== 1 && !plano.aprovadoPelaEquipe) {
    return { ok: false, reason: "only_first_followup" };
  }
  if (
    lead.neverFollowUp ||
    lead.neverBotReply ||
    lead.suspendAutomaticFollowUp
  ) {
    return { ok: false, reason: "suspended_in_leads" };
  }
  if (statusRetomadaEncerrado_(lead.status)) {
    return { ok: false, reason: "lead_closed" };
  }
  if (
    plano.atrasoMinutos < 0 ||
    plano.atrasoMinutos >
      RETOMADAS_CONFIG.maximoAtrasoAutomaticoMinutos
  ) {
    return { ok: false, reason: "stale_schedule" };
  }
  if (!plano.sugestao || !conversa.length) {
    return { ok: false, reason: "missing_context" };
  }

  const ultima = conversa[conversa.length - 1];

  const ultimaDirecaoPermitida =
    ultima.direcao === "OUT" ||
    (plano.aprovadoPelaEquipe && ultima.direcao === "IN");
  if (
    !ultimaDirecaoPermitida ||
    ultima.messageId !== plano.messageIdBase
  ) {
    return { ok: false, reason: "conversation_changed" };
  }
  if (
    ultima.direcao === "OUT" &&
    !conversaTemConvitePendenteRetomada_(conversa)
  ) {
    return { ok: false, reason: "no_pending_invitation" };
  }

  const diasDesdeContexto = diferencaDiasLocaisRetomadas_(
    ultima.dataHora,
    agora,
  );
  if (
    diasDesdeContexto < 0 ||
    diasDesdeContexto > RETOMADAS_CONFIG.maximoDiasSemResposta
  ) {
    return { ok: false, reason: "stale_context" };
  }
  if (
    mensagemSemRetomada_(ultima.texto) ||
    (!plano.aprovadoPelaEquipe &&
      retornoFuturoRecente_(conversa, agora)) ||
    conversaTemPromessaHumanaPendente_(conversa)
  ) {
    return { ok: false, reason: "followup_not_appropriate" };
  }

  const ultimaEntrada = conversa
    .slice()
    .reverse()
    .find(function (mensagem) {
      return mensagem.direcao === "IN";
    });

  if (!ultimaEntrada) {
    return { ok: false, reason: "no_inbound_message" };
  }

  const ultimoAtendimentoHumano = dataRetomadaValida_(
    plano.ultimoAtendimentoHumano,
  );
  if (
    ultimoAtendimentoHumano &&
    ultimoAtendimentoHumano.getTime() >=
      ultimaEntrada.dataHora.getTime()
  ) {
    return { ok: false, reason: "human_takeover_active" };
  }

  const veto = bloqueioRetomadaComercial_(conversa, plano.aprovadoPelaEquipe ? null : plano.decisao || lead,
    ultimoAtendimentoHumano, plano.sugestao);
  if (veto) return {ok:false, reason:veto};
  if (plano.modoAutomatico) {
    const trava = impedimentoAutomacaoRetomada_(plano.decisao, plano.templateAutomaticoAutorizado === true);
    if (trava) return {ok:false, reason:trava};
  }

  const minutosDesdeEntrada = Math.floor(
    (agora.getTime() - ultimaEntrada.dataHora.getTime()) / 60000,
  );

  if (minutosDesdeEntrada < 0) {
    return { ok: false, reason: "whatsapp_window_closed" };
  }
  const janelaWhatsappAberta =
    minutosDesdeEntrada <= RETOMADAS_CONFIG.janelaWhatsAppMinutos;
  const templateAutomaticoEstrito = Boolean(
    plano.templateAutomaticoAutorizado === true &&
      retomadaAutomaticaPorModeloEstrita_(plano, conversa),
  );
  if (
    plano.templateAutomaticoAutorizado === true &&
    !templateAutomaticoEstrito
  ) {
    return {
      ok: false,
      reason: "automatic_template_not_eligible",
    };
  }
  if (templateAutomaticoEstrito) {
    const horasDesdeUltimoContato =
      (agora.getTime() - ultima.dataHora.getTime()) /
      (60 * 60 * 1000);
    if (
      horasDesdeUltimoContato <
        RETOMADAS_CONFIG.minimoHorasRetomadaAutomaticaModelo ||
      horasDesdeUltimoContato >
        RETOMADAS_CONFIG.maximoHorasRetomadaAutomaticaModelo
    ) {
      return {
        ok: false,
        reason: "automatic_template_timing_invalid",
      };
    }
  }
  if (
    !janelaWhatsappAberta &&
    !plano.aprovadoPelaEquipe &&
    !templateAutomaticoEstrito
  ) {
    return { ok: false, reason: "whatsapp_window_closed" };
  }

  const contexto = normalizarTextoRetomadas_([
    lead.status,
    lead.resumo,
    lead.proximaAcao,
    conversa.map(function (mensagem) {
      return mensagem.texto;
    }).join(" "),
  ].join(" "));

  if (!retomadaComercialPermitida_(contexto)) {
    return { ok: false, reason: "sensitive_context" };
  }

  const procedimentosMensagem = listarAssuntosRetomada_(
    plano.sugestao,
  );
  if (procedimentosMensagem.length) {
    const procedimentoSeguro = identificarAssuntoSeguroRetomada_(
      lead,
      conversa,
    );
    if (
      !procedimentoSeguro ||
      procedimentosMensagem.some(function (procedimento) {
        return procedimento !== procedimentoSeguro;
      })
    ) {
      return { ok: false, reason: "procedure_mismatch" };
    }
  }
  if (
    !plano.aprovadoPelaEquipe &&
    /valor|preco|orcamento|pagamento|parcel|agend|horar/.test(contexto)
  ) {
    return { ok: false, reason: "human_review_required" };
  }

  return {
    ok: true,
    sugestao: plano.sugestao,
    deliveryMode: templateAutomaticoEstrito
      ? "template"
      : janelaWhatsappAberta
        ? "text"
        : "template",
    automaticTemplate: templateAutomaticoEstrito,
  };
}

function enviarRetomadaAutomatica_(payload, segredo, propriedades) {
  if (!payload.statusOnly) {
    if (propriedades.getProperty("LIV_PAUSE_CONTACT")==="true")
      return {ok:false,sent:false,error:"contact_paused"};
    if (payload.patientPhone) {
      const preference = obterPreferenciasContatoLeads_(SpreadsheetApp.openById(CONFIG.spreadsheetId),payload.patientPhone);
      if (preference.neverBotReply || preference.neverFollowUp || preference.suspendAutomaticFollowUp)
        return {ok:false,sent:false,error:"contact_preference"};
    }
  }
  const endpoint =
    propriedades.getProperty(
      RETOMADAS_CONFIG.propriedadeEndpointRetomadaAutomatica,
    ) || RETOMADAS_CONFIG.endpointRetomadaAutomatica;
  let resposta;

  try {
    resposta = UrlFetchApp.fetch(endpoint, {
      method: "post",
      contentType: "application/json; charset=utf-8",
      headers: { "x-liv-secret": segredo },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
  } catch (error) {
    return { ok: false, sent: false, uncertain: true, error: "request_failed" };
  }

  let corpo = {};

  try {
    corpo = JSON.parse(resposta.getContentText() || "{}");
  } catch (error) {
    corpo = {};
  }

  return {
    ok:
      resposta.getResponseCode() >= 200 &&
      resposta.getResponseCode() < 300 &&
      corpo.ok === true,
    sent: corpo.sent === true,
    uncertain: corpo.uncertain === true,
    ...(corpo.pilotReceipt ? {pilotReceipt:corpo.pilotReceipt} : {}),
    effectiveBody: corpo.effectiveBody || "",
    error: [
      corpo.error ||
        "http_" + String(resposta.getResponseCode()),
      corpo.semanticReason || "",
    ].filter(Boolean).join(":"),
  };
}

function prepararConversaRevisaoSemanticaRetomada_(conversa) {
  return (conversa || [])
    .slice(-20)
    .map(function (mensagem) {
      const dataHora = dataRetomadaValida_(mensagem.dataHora);
      return {
        direction:
          String(mensagem.direcao || "").toUpperCase() === "OUT"
            ? "OUT"
            : "IN",
        at: dataHora ? dataHora.toISOString() : "",
        messageId: Array.from(
          String(mensagem.messageId || "").trim(),
        ).slice(0, 300).join(""),
        text: Array.from(String(mensagem.texto || "").trim())
          .slice(0, 1200)
          .join(""),
      };
    })
    .filter(function (mensagem) {
      return Boolean(mensagem.text);
    });
}

function registrarMensagemRetomadaAutomatica_(
  arquivo,
  lead,
  telefone,
  planId,
  texto,
  agora,
) {
  const identificador =
    "scheduled-followup-" +
    String(planId || agora.getTime())
      .replace(/[^A-Za-z0-9_-]/g, "-")
      .slice(0, 120);

  if (typeof recordLeadMessageAndQueue_ === "function") {
    recordLeadMessageAndQueue_(
      arquivo,
      lead.linha,
      {
        phone: telefone,
        messageId: identificador,
        eventId: identificador,
        contactAt: agora,
        text: texto,
        source: "bruna",
      },
      "OUT",
    );
    return;
  }

  const planilha = arquivo.getSheetByName(
    RETOMADAS_CONFIG.planilhaMensagens,
  );
  planilha.appendRow([
    telefone,
    "OUT",
    agora,
    identificador,
    identificador,
    texto,
    lead.linha,
    "",
    "",
    "",
    "bruna",
  ]);
}

function dataHoraProgramadaRetomada_(dataBase, horario) {
  const dataLocal = formatarDataRetomadas_(dataBase, "yyyy-MM-dd");
  const partesData = dataLocal.split("-").map(Number);
  const partesHora = String(horario || "").split(":").map(Number);

  if (
    partesData.length !== 3 ||
    partesHora.length !== 2 ||
    partesData.concat(partesHora).some(function (valor) {
      return !Number.isFinite(valor);
    })
  ) {
    return "";
  }

  return new Date(
    partesData[0],
    partesData[1] - 1,
    partesData[2],
    partesHora[0],
    partesHora[1],
    0,
    0,
  );
}

function limparControleRetomadasAntigo_(planilha, agora) {
  const ultimaLinha = planilha.getLastRow();

  if (ultimaLinha < 2) {
    return;
  }

  const datas = planilha
    .getRange(2, 2, ultimaLinha - 1, 1)
    .getValues();
  const limite = agora.getTime() - 90 * 24 * 60 * 60 * 1000;
  const linhasExcluir = [];

  datas.forEach(function (linha, indice) {
    const data = dataRetomadaValida_(linha[0]);

    if (data && data.getTime() < limite) {
      linhasExcluir.push(indice + 2);
    }
  });

  for (let indice = linhasExcluir.length - 1; indice >= 0; indice -= 1) {
    planilha.deleteRow(linhasExcluir[indice]);
  }
}

function linkCentralAtendimentoRetomadas_(spreadsheet) {
  if (!spreadsheet) return "";

  const baseUrl = typeof spreadsheet.getUrl === "function"
    ? String(spreadsheet.getUrl() || "").replace(/#.*$/, "")
    : "";
  if (!baseUrl) return "";

  const central = typeof spreadsheet.getSheetByName === "function"
    ? spreadsheet.getSheetByName("Central de Atendimento")
    : null;
  const sheetId = central && typeof central.getSheetId === "function"
    ? central.getSheetId()
    : "";

  return sheetId === "" ? baseUrl : baseUrl + "#gid=" + sheetId;
}

function montarTextoEmailRetomadas_(
  candidatos,
  sugeridosParaEquipe,
  dataApresentacao,
  agendaCuidados,
  centralUrl,
  painelUrl,
  integridade,
) {
  const cuidados = (agendaCuidados || []).concat(
    (candidatos || []).map(converterRetomadaParaCuidadoEmail_),
  );
  const grupos = agruparCuidadosAgendaPorContato_(cuidados);
  const secoes = classificarGruposAgendaCuidados_(grupos);
  const automaticosHoje = secoes.automaticosHoje;
  const manuaisHoje = secoes.manuaisHoje;
  const cuidadosFuturos = secoes.futuros;
  const resumoIntegridade = normalizarIntegridadeEmailRetomadas_(
    integridade,
    cuidados,
  );
  const linhas = [
    "Clínica LIV — agenda de cuidado de " + dataApresentacao,
    "",
    "Agenda única do dia: cada ação aparece uma vez; ações do mesmo contato são agrupadas dentro de cada seção.",
    "",
  ];
  if (painelUrl) {
    linhas.push(
      "Resolver as pendências no painel móvel: " + painelUrl,
      "",
    );
  }
  if (centralUrl) {
    linhas.push(
      "Abrir a fila de decisões na Central de Atendimento: " +
        centralUrl,
      "",
    );
  }
  linhas.push(
    "ENVIOS AUTOMÁTICOS PREVISTOS HOJE (" +
      automaticosHoje.length +
      ")",
  );

  if (!automaticosHoje.length) {
    linhas.push("Nenhum envio automático previsto.");
  }

  automaticosHoje.forEach(function (grupo, indice) {
    adicionarGrupoCuidadosTexto_(linhas, grupo, indice);
  });

  linhas.push("");
  linhas.push(
    "AÇÕES HUMANAS SUGERIDAS HOJE (" +
      manuaisHoje.length +
      ")",
  );
  linhas.push(
    "Nada desta seção é enviado automaticamente sem aprovação. Revise o histórico e, se a mensagem estiver apropriada, use o link “Passar para a Bruna”.",
  );

  if (!manuaisHoje.length) {
    linhas.push("Nenhuma ação manual sugerida.");
  }

  manuaisHoje.forEach(function (grupo, indice) {
    adicionarGrupoCuidadosTexto_(linhas, grupo, indice);
  });

  linhas.push("");
  linhas.push(
    "PRÓXIMOS MARCOS DE CUIDADO — 7 DIAS (" +
      cuidadosFuturos.length +
      ")",
  );

  if (!cuidadosFuturos.length) {
    linhas.push("Nenhum marco futuro identificado.");
  }

  cuidadosFuturos.forEach(function (grupo, indice) {
    adicionarGrupoCuidadosTexto_(linhas, grupo, indice);
  });

  linhas.push("");
  linhas.push(
    "Somente os itens listados em ENVIOS AUTOMÁTICOS PREVISTOS são disparados sem ação humana. Toda retomada humana elegível e com mensagem segura oferece “Passar para a Bruna”; a confirmação preserva a validação final da conversa. “Cancelar esta retomada” retira somente aquele plano da fila e não altera a preferência futura do contato.",
  );
  linhas.push("");
  linhas.push(
    "INTEGRIDADE: encontrados " +
      resumoIntegridade.encontrados +
      " • representados " +
      resumoIntegridade.representados +
      " • omitidos " +
      resumoIntegridade.omitidos +
      " • contatos únicos " +
      resumoIntegridade.contatos,
  );
  resumoIntegridade.avisos.forEach(function (aviso) {
    linhas.push("ATENÇÃO: " + aviso);
  });

  return linhas.join("\n");
}

function criarIntegridadeEmailRetomadas_(items, warnings) {
  const cuidados = Array.isArray(items) ? items : [];
  const grupos = typeof agruparCuidadosAgendaPorContato_ === "function"
    ? agruparCuidadosAgendaPorContato_(cuidados)
    : cuidados.map(function (item) {
        return { itens: [item] };
      });

  return {
    encontrados: cuidados.length,
    representados: cuidados.length,
    omitidos: 0,
    contatos: grupos.length,
    avisos: (warnings || []).filter(Boolean),
  };
}

function normalizarIntegridadeEmailRetomadas_(integrity, items) {
  const fallback = criarIntegridadeEmailRetomadas_(items, []);
  const data = integrity && typeof integrity === "object"
    ? integrity
    : fallback;
  const found = Math.max(0, Number(data.encontrados || 0));
  const represented = Math.max(
    0,
    Number(data.representados === undefined
      ? found
      : data.representados),
  );
  const omitted = Math.max(
    0,
    Number(data.omitidos === undefined
      ? found - represented
      : data.omitidos),
  );

  return {
    encontrados: found,
    representados: represented,
    omitidos: omitted,
    contatos: Math.max(0, Number(data.contatos || fallback.contatos)),
    avisos: Array.isArray(data.avisos)
      ? data.avisos.filter(Boolean)
      : [],
  };
}

function adicionarGrupoCuidadosTexto_(lines, group, index) {
  const items = group && Array.isArray(group.itens)
    ? group.itens
    : [];
  lines.push("");
  lines.push(
    String(index + 1) +
      ". " +
      String(group && (group.nome || group.telefone) || "Contato"),
  );

  items.forEach(function (item, itemIndex) {
    lines.push(
      "  " +
        String(itemIndex + 1) +
        ") [" +
        (item.futuro
          ? "FUTURO"
          : item.automatico
            ? "AUTOMÁTICO"
            : "MANUAL") +
        "] " +
        (item.dataReferencia
          ? item.dataReferencia + " "
          : "") +
        (item.horario || "A definir") +
        " — " +
        item.categoria,
    );
    lines.push("     Responsável: " + item.responsavel);
    lines.push("     Contexto: " + item.contexto);
    lines.push(
      "     Mensagem prevista ou sugerida: " +
        mensagemSugeridaItemRetomada_(item),
    );
    adicionarLinksItemRetomadaTexto_(lines, item);
  });
}

function mensagemSugeridaItemRetomada_(item) {
  return (
    String(item && item.sugestao ? item.sugestao : "").trim() ||
    "SEM SUGESTÃO PRONTA"
  );
}

function itemPermiteCancelamentoRetomada_(item) {
  if (!item || !item.chavePlanoRetomada) return false;

  return /retomada|follow-up|cliente antigo|aniversario|pos-consulta|nao comparecimento|jornada cirurgica/.test(
    normalizarTextoRetomadas_(item.categoria),
  );
}

function adicionarLinksItemRetomadaTexto_(linhas, item) {
  if (!item) return;

  if (item.telefone) {
    linhas.push(
      "Abrir WhatsApp: https://wa.me/" +
        item.telefone.replace(/\D/g, ""),
    );
  }

  if (item.cancelamentoLembreteUrl) {
    linhas.push(
      "Cancelar apenas este lembrete: " +
        item.cancelamentoLembreteUrl,
    );
  }

  if (itemPermiteCancelamentoRetomada_(item)) {
    const cancelUrl = linkCancelamentoRetomadas_(
      item.chavePlanoRetomada,
    );
    if (cancelUrl) {
      linhas.push("Cancelar esta retomada: " + cancelUrl);
    }
  }

  if (item.aprovacaoBotDisponivel && item.chavePlanoRetomada) {
    const approvalUrl = linkAprovacaoRetomadaBot_(
      item.chavePlanoRetomada,
      false,
    );
    if (approvalUrl) {
      linhas.push("Passar para a Bruna: " + approvalUrl);
    }
  }
}

function montarAcoesItemRetomadaHtml_(item, options) {
  if (!item) return "";

  const includeWhatsapp =
    !options || options.includeWhatsapp !== false;
  let html = "";

  if (includeWhatsapp && item.telefone) {
    const whatsapp =
      "https://wa.me/" + item.telefone.replace(/\D/g, "");
    html +=
      '<a href="' +
      whatsapp +
      '" style="display:inline-block;margin-top:10px;padding:8px 11px;border-radius:7px;background:#075e54;color:#fff;text-decoration:none;font-size:13px;font-weight:bold;">Abrir WhatsApp</a>';
  }

  if (item.cancelamentoLembreteUrl) {
    html +=
      ' <a href="' +
      escaparHtmlRetomadas_(item.cancelamentoLembreteUrl) +
      '" style="display:inline-block;margin-top:10px;padding:8px 11px;border:1px solid #c2410c;border-radius:7px;color:#9a3412;text-decoration:none;font-size:13px;font-weight:bold;">Cancelar apenas este lembrete</a>';
  }

  if (item.telefone && itemPermiteCancelamentoRetomada_(item)) {
    const cancelUrl = linkCancelamentoRetomadas_(
      item.chavePlanoRetomada,
    );
    if (cancelUrl) {
      html +=
        ' <a href="' +
        escaparHtmlRetomadas_(cancelUrl) +
        '" style="display:inline-block;margin-top:10px;padding:8px 11px;border:1px solid #c2410c;border-radius:7px;color:#9a3412;text-decoration:none;font-size:13px;font-weight:bold;">Cancelar esta retomada</a>';
    }
  }

  if (
    item.telefone &&
    item.aprovacaoBotDisponivel &&
    item.chavePlanoRetomada
  ) {
    const approvalUrl = linkAprovacaoRetomadaBot_(
      item.chavePlanoRetomada,
      false,
    );
    if (approvalUrl) {
      html +=
        ' <a href="' +
        escaparHtmlRetomadas_(approvalUrl) +
        '" style="display:inline-block;margin-top:10px;padding:8px 11px;border-radius:7px;background:#2563eb;color:#fff;text-decoration:none;font-size:13px;font-weight:bold;">Passar para a Bruna</a>';
    }
  }

  return html;
}

function converterRetomadaParaCuidadoEmail_(candidato) {
  const programadaPara = dataRetomadaValida_(
    candidato.programadaPara,
  );
  return {
    futuro: candidato.futuro === true,
    automatico: candidato.automatico === true,
    horario:
      candidato.futuro === true && programadaPara
        ? formatarDataRetomadas_(programadaPara, "dd/MM HH:mm")
        : candidato.horario,
    categoria: candidato.etapa.rotulo,
    nome: candidato.lead.referencia || candidato.telefone,
    telefone: candidato.telefone,
    responsavel:
      candidato.automatico === true
        ? "Bruna — envio automático"
        : "Amanda/equipe — envio manual",
    contexto:
      candidato.lead.resumo ||
      "Primeira retomada simples após contato inicial",
    sugestao: candidato.sugestao,
    chavePlanoRetomada: candidato.chaveDiaria,
    aprovacaoBotDisponivel:
      candidato.automatico !== true &&
      candidato.modo !== "Suspensa na planilha" &&
      candidato.lead.neverBotReply !== true &&
      Boolean(String(candidato.sugestao || "").trim()),
  };
}

function montarHtmlEmailRetomadas_(
  candidatos,
  sugeridosParaEquipe,
  dataApresentacao,
  agendaCuidados,
  centralUrl,
  painelUrl,
  integridade,
) {
  const cuidados = (agendaCuidados || []).concat(
    (candidatos || []).map(converterRetomadaParaCuidadoEmail_),
  );
  const agendaHtml = montarHtmlAgendaCuidados_(cuidados);
  const resumoIntegridade = normalizarIntegridadeEmailRetomadas_(
    integridade,
    cuidados,
  );

  const painelButton = painelUrl
    ? '<p style="margin:18px 0 10px;"><a href="' +
      escaparHtmlRetomadas_(painelUrl) +
      '" style="display:block;text-align:center;padding:14px 16px;border-radius:12px;background:#1d7a4c;color:#fff;text-decoration:none;font-weight:bold;font-size:16px;">Resolver pendências no painel móvel</a></p>'
    : "";

  const centralButton = centralUrl
    ? '<p style="margin:8px 0 24px;"><a href="' +
      escaparHtmlRetomadas_(centralUrl) +
      '" style="display:block;text-align:center;padding:11px 16px;border:1px solid #356854;border-radius:12px;background:#fff;color:#356854;text-decoration:none;font-weight:bold;">Abrir fila de decisões</a></p>'
    : "";
  const warningsHtml = resumoIntegridade.avisos.length
    ? '<div style="margin:14px 0;padding:12px;background:#fff1e8;color:#9a3412;border-radius:10px;"><strong>ATENÇÃO</strong><ul style="margin:7px 0 0;padding-left:20px;">' +
      resumoIntegridade.avisos.map(function (warning) {
        return "<li>" + escaparHtmlRetomadas_(warning) + "</li>";
      }).join("") +
      "</ul></div>"
    : "";

  return (
    '<div style="max-width:680px;margin:auto;padding:8px;font-family:Arial,sans-serif;color:#111827;">' +
    '<div style="padding:18px;background:#356854;color:#fff;border-radius:16px;"><div style="font-size:12px;font-weight:bold;letter-spacing:.12em;">CLÍNICA LIV</div><h2 style="margin:7px 0 6px;">Pendências e cuidados do dia</h2>' +
    '<p style="margin:0;color:#eaf5ef;">Resumo operacional de ' +
    escaparHtmlRetomadas_(dataApresentacao) +
    ". Cada ação aparece uma única vez, agrupada por contato dentro de sua seção.</p></div>" +
    warningsHtml +
    painelButton +
    centralButton +
    agendaHtml +
    '<p style="margin-top:20px;padding:12px;background:#fff7ed;color:#9a3412;border-radius:8px;">' +
    "Somente os itens em <strong>Envios automáticos previstos</strong> são disparados sem ação humana. Toda retomada humana elegível e com mensagem segura oferece <strong>Passar para a Bruna</strong>; a confirmação preserva a validação final da conversa. <strong>Cancelar esta retomada</strong> retira somente aquele plano da fila e não altera a preferência futura do contato." +
    '</p><p style="margin-top:14px;padding:11px;background:#f3f4f6;color:#4b5563;border-radius:8px;font-size:13px;"><strong>Conferência de integridade:</strong> encontrados ' +
    resumoIntegridade.encontrados +
    " • representados " +
    resumoIntegridade.representados +
    " • omitidos " +
    resumoIntegridade.omitidos +
    " • contatos únicos " +
    resumoIntegridade.contatos +
    ".</p></div>"
  );
}

function normalizarTelefoneRetomadas_(valor) {
  const digitos = String(valor || "").replace(/\D/g, "");
  return digitos ? "+" + digitos : "";
}

function normalizarTextoRetomadas_(valor) {
  return String(valor || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

function dataRetomadaValida_(valor) {
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    return valor;
  }

  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data;
}

function formatarDataRetomadas_(data, formato) {
  return Utilities.formatDate(
    data,
    RETOMADAS_CONFIG.fusoHorario,
    formato,
  );
}

function diferencaDiasLocaisRetomadas_(inicio, fim) {
  const chaveInicio = formatarDataRetomadas_(inicio, "yyyy-MM-dd");
  const chaveFim = formatarDataRetomadas_(fim, "yyyy-MM-dd");
  const partesInicio = chaveInicio.split("-").map(Number);
  const partesFim = chaveFim.split("-").map(Number);
  const utcInicio = Date.UTC(
    partesInicio[0],
    partesInicio[1] - 1,
    partesInicio[2],
  );
  const utcFim = Date.UTC(
    partesFim[0],
    partesFim[1] - 1,
    partesFim[2],
  );

  return Math.floor((utcFim - utcInicio) / (24 * 60 * 60 * 1000));
}

function escaparHtmlRetomadas_(valor) {
  return String(valor || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}


function prepararCompromissosPorSolicitacao20260918() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error("busy_retry");
  try {
    const spreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
    const previous = spreadsheet.getSheetByName(RETOMADAS_CONFIG.planilhaCompromissos);
    const rowCount = previous ? previous.getLastRow() : 0;
    const before = !previous || rowCount < 2 ? [] : previous.getRange(2, 1, rowCount - 1, 11).getValues();
    const headers = previous ? previous.getRange(1, 12, 1, 3).getValues()[0] : [];
    const expected = ["Opportunity ID", "Profissional", "Request ID"];
    if (headers.some(function (value, index) { return value && value !== expected[index]; })) throw new Error("commitment_schema_conflict");
    const sheet = obterPlanilhaCompromissos_(spreadsheet);
    const after = sheet.getLastRow() < 2 ? [] : sheet.getRange(2, 1, sheet.getLastRow() - 1, 11).getValues();
    if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error("commitment_legacy_data_changed");
    const result = { ok: true, protectedRows: before.length, legacyDataPreserved: true, identityColumns: 3 };
    console.log(JSON.stringify(result));
    return result;
  } finally { lock.releaseLock(); }
}
