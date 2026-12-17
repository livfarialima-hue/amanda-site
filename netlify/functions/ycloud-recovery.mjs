import { BRUNA_INTRODUCTION } from "./lib/patient-facing-identity.mjs";
import { AMANDA_INSTAGRAM_URL } from "./lib/patient-replies.mjs";
import { outboundDeliveryIssue } from "./lib/outbound-reply-gate.mjs";
import processYCloudWebhook from "./ycloud-webhook.mjs";
import { dispatchInboundRecovery } from "./lib/inbound-recovery-dispatch.mjs";
export { dispatchInboundRecovery } from "./lib/inbound-recovery-dispatch.mjs";
import {
  claimDueInboundRecoveries,
  checkpointEchoAppointment,
  completeInboundRecovery,
  rescheduleInboundRecovery,
} from "./lib/inbound-recovery.mjs";
import {
  getLatestInboundReplyMarker,
} from "./lib/reply-debounce.mjs";
import {
  deliveryReviewInput,
  sendReviewAlertEmailCopy,
  sendYCloudReviewAlert,
} from "./lib/ycloud-review-alert.mjs";
import {
  logCorrelationId,
  writeOperationalLog,
} from "./lib/operational-log.mjs";
export { buildOperationalLogRecord } from "./lib/operational-log.mjs";

const MAX_JOBS_PER_RUN = 5;
const MAX_RECOVERY_ATTEMPTS = 3;
const MAX_BATCH_START_WINDOW_MS = 10 * 60_000;
const MAX_INBOUND_REPLAY_AGE_MS = 24 * 60 * 60_000;

export function inboundRecoveryReplayBlockReason(job, now = Date.now()) {
  if (Number(job.attempts) > MAX_RECOVERY_ATTEMPTS) return "attempt_limit_exceeded";
  const payload = parsePayload(job.rawBody);
  const sentAt = Date.parse(payload?.whatsappInboundMessage?.sendTime ||
    payload?.whatsappMessage?.sendTime ||
    payload?.createTime || job.createdAt || "");
  if (!Number.isFinite(sentAt)) return "inbound_time_unknown";
  if (sentAt > now + 60_000) return "inbound_time_in_future";
  return now - sentAt >= MAX_INBOUND_REPLAY_AGE_MS ? "inbound_expired" : "";
}

function parsePayload(rawBody) {
  try {
    return JSON.parse(String(rawBody || ""));
  } catch {
    return null;
  }
}

function recoveryAlert(job, reason, instagramTimeout, urgent) {
  const payload = parsePayload(job.rawBody);
  if (job.humanEcho) {
    return {
      from: String(payload?.whatsappMessage?.from || ""),
      eventId: `${job.eventId}-echo-review`,
      patientPhone: job.phone,
      patientName: "",
      messageText: "Conferência interna da LEADS. A equipe já enviou a mensagem no WhatsApp. " +
        "Verificar o registro do atendimento humano e a agenda antes de qualquer ação. " +
        "SEM SUGESTÃO PRONTA. Não reenviar a mensagem.",
    };
  }
  const message = payload?.whatsappInboundMessage || {};
  const patientName = String(message.customerProfile?.name || "").trim();
  const greeting = patientName
    ? `Olá, ${patientName.split(/\s+/)[0]}!`
    : "Olá!";

  return {
    from: String(message.to || ""),
    eventId: `${job.eventId}-recovery-failure`,
    patientName,
    patientPhone: String(message.from || job.phone || ""),
    ...(urgent ? { urgent: true } : {}),
    messageText: urgent ? [
      "URGENTE — A equipe assistencial precisa conferir a conversa imediatamente.",
      "O processamento automático não terminou. Confira o WhatsApp e o registro na LEADS.",
      "SEM SUGESTÃO PRONTA. Não iniciar atendimento comercial.",
      `Mensagem da paciente: ${String(message.text?.body || message[message.type]?.caption || "Conferir a mensagem original no WhatsApp.")}`,
    ].join("\n") : instagramTimeout ? [
      "A mensagem foi registrada na LEADS. A Bruna esgotou o tempo de resposta.",
      "Confira a conversa completa no WhatsApp. O pedido de Instagram pode estar em uma mensagem anterior.",
      "Se confirmar que a pessoa pediu o perfil da Dra. Amanda e ainda aguarda resposta, use o perfil oficial.",
      AMANDA_INSTAGRAM_URL,
      "SEM SUGESTÃO PRONTA. Confira também se há outras dúvidas pendentes.",
    ].join("\n") : [
      "FALHA DE PROCESSAMENTO — mensagem pendente na Bruna/LEADS exige conferência manual.",
      `Motivo interno: ${reason || "processing_failed_after_three_attempts"}.`,
      `Mensagem da paciente: ${String(message.text?.body || "Mensagem sem texto.")}`,
        "Ação interna: conferir o roteamento na planilha LEADS, cadastrar o contato manualmente se ainda faltar e verificar se a paciente recebeu resposta.",
      reason ? "SEM SUGESTÃO PRONTA — conferir o contexto atual antes de responder."
        : "Sugestão para copiar somente se a paciente ainda estiver sem resposta:",
      reason ? "" : `${greeting} ${BRUNA_INTRODUCTION} Obrigada pela mensagem e desculpe a demora. Posso te ajudar por aqui.`,
    ].join("\n"),
  };
}

function retryDelay(attempts) {
  return [60_000, 2 * 60_000, 5 * 60_000][attempts - 1] ||
    5 * 60_000;
}

export async function processInboundRecoveryJob(
  job,
  {
    processImpl = processYCloudWebhook,
    checkpointEchoAppointmentImpl = checkpointEchoAppointment,
    getLatestInboundReplyMarkerImpl = getLatestInboundReplyMarker,
    completeInboundRecoveryImpl = completeInboundRecovery,
    rescheduleInboundRecoveryImpl = rescheduleInboundRecovery,
    sendYCloudReviewAlertImpl = sendYCloudReviewAlert,
    sendReviewAlertEmailCopyImpl = sendReviewAlertEmailCopy,
    now = Date.now(),
  } = {},
) {
  // After an outbound failure only the internal email is retryable. A signed
  // patient message must never be replayed just to obtain an email receipt.
  const finishDeliveryReview = async (review, emailStatus) => {
    if (emailStatus === "completed") {
      const done = await completeInboundRecoveryImpl(job, {outcome: `human_alerted_${review.issue}`});
      return {status:done?.status === "completed" ? "alerted" : `completion_${done?.status || "failed"}`,
        emailStatus, deliveryIssue:review.issue};
    }
    const retry = await rescheduleInboundRecoveryImpl(job, {delayMs: 5 * 60_000, deliveryReview:review});
    return {status:retry?.status === "completed" ? "alert_failed_rescheduled" : `alert_failed_reschedule_${retry?.status || "failed"}`,
      emailStatus:emailStatus || "failed", deliveryIssue:review.issue};
  };
  if (!job.humanEcho && !job.careAlert?.urgent && outboundDeliveryIssue(job.deliveryReview?.issue)) {
    const input = deliveryReviewInput({...job.deliveryReview, phone:job.phone});
    const email = await sendReviewAlertEmailCopyImpl(input);
    return finishDeliveryReview(job.deliveryReview, email?.status);
  }
  const latest = job.humanEcho ? null : await getLatestInboundReplyMarkerImpl({
    phone: job.phone,
  });
  const storedUrgency = !job.humanEcho && job.careAlert?.urgent === true;
  if (
    !job.humanEcho && !storedUrgency && job.primaryIntake !== true &&
    latest.status === "completed" &&
    latest.found &&
    latest.eventId !== String(job.eventId)
  ) {
    const completion = await completeInboundRecoveryImpl(job, {
      outcome: "superseded_by_newer_message",
    });
    return { status: completion?.status === "completed"
      ? "superseded" : `completion_${completion?.status || "failed"}` };
  }

  // A primary intake has not reached LEADS yet. Even if a newer message arrived,
  // persist its history through the regular handler before the final reply gate
  // suppresses an outdated answer. Legacy recovery already passed that intake.

  let response;
  let body = null;
  const replayBlockReason = inboundRecoveryReplayBlockReason(job, now);
  try {
    response = replayBlockReason ? null : await processImpl(
      new Request(`${job.origin}/api/ycloud/webhook-processor`, {
        method: "POST",
        headers: {
          "content-type": job.contentType || "application/json",
          "YCloud-Signature": job.signature,
          "X-LIV-Durable-Retry": "1",
          "X-LIV-Recovery": "1",
        },
        body: job.rawBody,
      }),
      { livInboundBackground: true, ...(storedUrgency ? { livPendingUrgentAlert: true } : {}), ...(job.humanEcho ? {
        livHumanEcho: job.humanEcho,
        livHumanEchoKey: job.eventId,
        checkpointAppointment: result => checkpointEchoAppointmentImpl(job, result),
      } : {}) },
    );
    try {
      body = response ? await response.clone().json() : null;
    } catch {
      body = null;
    }
  } catch {
    response = null;
  }

  const activeStatus = String(body?.aiActiveStatus || "");
  if (!job.humanEcho && !storedUrgency && !body?.urgentAlertPending &&
      !body?.humanTakeoverToday && body?.leadRecorded === true && body?.leadRouted === true &&
      outboundDeliveryIssue(body.patientDeliveryIssue)) {
    return finishDeliveryReview({
      eventId: body.deliveryReviewEventId || job.eventId, issue: body.patientDeliveryIssue, night: body.deliveryNight === true,
      ...(body.webFallback === "review_in_chrome" ? {webFallback:body.webFallback} : {}),
    }, body.deliveryEmailStatus);
  }
  const completed = Boolean(
    response?.ok &&
    body &&
    (job.humanEcho ? body.humanTakeoverRecorded === true : body.leadRecorded !== false) &&
    body?.automaticWorkFinished === true &&
    !["failed", "deferred"].includes(activeStatus),
  );
  if (completed) {
    const completion = await completeInboundRecoveryImpl(job, {
      outcome: job.humanEcho ? "human_echo_recorded" : body?.humanTakeoverToday
        ? "human_takeover"
        : "processed",
    });
    return {
      status: completion?.status === "completed"
        ? "completed" : `completion_${completion?.status || "failed"}`,
      aiActiveStatus: activeStatus || "not_applicable",
    };
  }

  if (!replayBlockReason && job.attempts < MAX_RECOVERY_ATTEMPTS) {
    const reschedule = await rescheduleInboundRecoveryImpl(job, {
      delayMs: retryDelay(job.attempts),
    });
    return {
      status: reschedule?.status === "completed"
        ? "rescheduled"
        : `reschedule_${reschedule?.status || "failed"}`,
      httpStatus: response?.status || null,
      aiActiveStatus: activeStatus || "unknown",
      leadRouted: body?.leadRouted === true,
      leadRouteStatus: String(body?.leadRouteStatus || "unknown"),
      automaticWorkFinished:
        body?.automaticWorkFinished === true,
    };
  }

  const urgent = storedUrgency || body?.urgentAlertPending === true || body?.automation?.reason === "possible_urgent_symptoms";
  const instagramTimeout = !urgent && !replayBlockReason && !job.humanEcho && response?.ok &&
    body?.leadRecorded === true && body.leadRouted === true && activeStatus === "failed" &&
    body.aiActiveReplySent === false && body.aiReviewTopic === "instagram_timeout";
  const alertInput = recoveryAlert(job, replayBlockReason, instagramTimeout, urgent);
  const email = await sendReviewAlertEmailCopyImpl({...alertInput, requireReceipt:true});
  const alert = await sendYCloudReviewAlertImpl(alertInput, {
    sendEmailCopy: false, emailAlreadyDelivered: email?.status === "completed",
  });
  // A missing lead still requires the full email receipt. When the lead was
  // routed already, either transport can confirm the urgent escalation.
  const urgentHandoff = urgent && body?.leadRecorded === true && body?.leadRouted === true;
  if (email?.status === "completed" || (urgentHandoff && alert?.status === "completed")) {
    const completion = await completeInboundRecoveryImpl(job, {
      outcome: job.humanEcho ? "human_echo_review" : urgentHandoff ? "urgent_team_alert_accepted" : instagramTimeout
        ? "human_alerted_after_reply_timeout" : "human_alerted_by_email_after_lead_failure",
    });
    return {
      status: completion?.status === "completed"
        ? "alerted" : `completion_${completion?.status || "failed"}`,
      replayBlockReason: replayBlockReason || "none",
      emailStatus: email?.status || "unknown",
      whatsappAlertStatus: alert?.status || "unknown",
    };
  }

  const reschedule = await rescheduleInboundRecoveryImpl(job, {
    delayMs: 5 * 60_000,
  });
  return {
    status: reschedule?.status === "completed"
      ? "alert_failed_rescheduled"
      : `alert_failed_reschedule_${reschedule?.status || "failed"}`,
    emailStatus: email?.status || "failed",
    whatsappAlertStatus: alert?.status || "unknown",
  };
}

export async function runInboundRecoveryBatch({
  claimImpl = claimDueInboundRecoveries,
  processImpl = processInboundRecoveryJob,
  now = Date.now,
  logImpl = writeOperationalLog,
} = {}) {
  const startedAt = now();
  const results = [];
  let status = "idle";
  while (results.length < MAX_JOBS_PER_RUN && now() - startedAt < MAX_BATCH_START_WINDOW_MS) {
    // Reserve only the job about to run: waiting jobs must not lose their lease
    // while an earlier provider/Sheets/model request is still pending.
    const claim = await claimImpl({ limit: 1 });
    if (claim.status !== "completed") { status = "claim_failed"; break; }
    const [job] = claim.jobs;
    if (!job) break;
    const result = await processImpl(job);
    results.push({
      correlationId: logCorrelationId(job.eventId),
      attempts: job.attempts,
      ...result,
    });
    status = "processed";
  }

  const result = { status, jobs: results.length, results };
  logImpl({
    source: "ycloud_recovery_schedule",
    category: "ycloud_recovery_schedule",
    reason: status,
    fields: { ...result, execution: "background" },
  });
  return result;
}

export default async () => {
  await dispatchInboundRecovery();
};

export const config = {
  // Fallback duravel; com entrada assincrona habilitada, o webhook tambem
  // dispara este mesmo worker imediatamente depois de persistir a entrada.
  schedule: "*/5 * * * *",
};
