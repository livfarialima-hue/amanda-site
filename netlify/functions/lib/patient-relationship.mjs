import { isCommercialSolicitation } from "./commercial-contact.mjs";
import { consultationQuestionTopics } from "./patient-turn-context.mjs";

const RELATIONSHIP_STATES = new Set([
  "new_lead",
  "engaged_lead",
  "appointment_scheduled",
  "consultation_completed",
  "surgical_planning",
  "active_postop",
  "former_patient",
  "known_patient",
  "unknown",
]);

const ACTIVE_CARE_STATES = new Set([
  "appointment_scheduled",
  "consultation_completed",
  "surgical_planning",
  "active_postop",
]);

const KNOWN_PATIENT_STATES = new Set([
  ...ACTIVE_CARE_STATES,
  "former_patient",
  "known_patient",
]);

const LABELS = Object.freeze({
  new_lead: "lead novo",
  engaged_lead: "lead em conversa",
  appointment_scheduled: "consulta agendada",
  consultation_completed: "consulta recente",
  surgical_planning: "planejamento em andamento",
  active_postop: "acompanhamento pós-operatório",
  former_patient: "paciente antiga",
  known_patient: "paciente já conhecida",
  unknown: "histórico não localizado",
});

function limitText(value, maximumLength) {
  return Array.from(String(value || "").trim())
    .slice(0, maximumLength)
    .join("");
}

function activeBoolean(value) {
  if (value === true || value === 1) return true;

  return ["true", "sim", "1", "yes"].includes(
    String(value || "").trim().toLowerCase(),
  );
}

export function normalizePatientRelationship(value) {
  const state = String(value?.state || value?.relationshipState || "unknown")
    .trim()
    .toLowerCase();
  const normalizedState = RELATIONSHIP_STATES.has(state)
    ? state
    : "unknown";

  return {
    found:
      value?.found === true ||
      KNOWN_PATIENT_STATES.has(normalizedState),
    state: normalizedState,
    label: LABELS[normalizedState],
    patientName: limitText(value?.patientName, 120),
    professional: limitText(value?.professional, 80),
    procedureTopic: limitText(value?.procedureTopic, 160),
    hasPendingHumanTask: value?.hasPendingHumanTask === true,
    pendingTaskType: limitText(value?.pendingTaskType, 80),
    contactPreferencesFound:
      value?.contactPreferencesFound === true,
    neverFollowUp: activeBoolean(value?.neverFollowUp),
    neverBotReply: activeBoolean(value?.neverBotReply),
    // Administrative only. Never include this field in model prompts or
    // patient-facing copy.
    blockReason: limitText(value?.blockReason, 240),
  };
}

// Check the original Sheets response. Normalization supplies defaults for missing fields.
export function hasVerifiedContactPreference(raw) {
  return raw?.contactPreferenceChecked === true && typeof raw.neverBotReply === "boolean";
}

export function blocksAutomatedPatientMessages(value) {
  return normalizePatientRelationship(value).neverBotReply;
}

export function isKnownPatientRelationship(value) {
  return KNOWN_PATIENT_STATES.has(
    normalizePatientRelationship(value).state,
  );
}

export function applyPatientRelationshipPolicy(
  plan,
  relationshipValue,
) {
  const relationship =
    normalizePatientRelationship(relationshipValue);

  if (relationship.neverBotReply) {
    return {
      ...plan,
      route: "human_review",
      requestReason:
        plan?.requestReason || plan?.reason || "",
      reason: "contact_preference_no_bot",
      replyCode: null,
      automaticAllowed: false,
      patientRelationship: relationship,
    };
  }

  if (!isKnownPatientRelationship(relationship)) {
    return { ...plan, patientRelationship: relationship };
  }

  if (
    ACTIVE_CARE_STATES.has(relationship.state) ||
    relationship.hasPendingHumanTask
  ) {
    return {
      ...plan,
      route: "human_review",
      requestReason:
        plan?.requestReason || plan?.reason || "",
      reason:
        relationship.state === "active_postop"
          ? "known_patient_active_postop"
          : relationship.hasPendingHumanTask
            ? "known_patient_pending_human_task"
            : "known_patient_active_care",
      replyCode: null,
      automaticAllowed: false,
      patientRelationship: relationship,
    };
  }

  if (plan?.route === "human_review" || plan?.route === "ignore") {
    return { ...plan, patientRelationship: relationship };
  }

  return {
    ...plan,
    route: "standard_reply",
    reason: plan?.procedure
      ? "returning_patient_new_interest"
      : "returning_patient_reconnection",
    automaticAllowed: true,
    patientRelationship: relationship,
  };
}

export function patientRelationshipPromptContext(value) {
  const relationship = normalizePatientRelationship(value);

  return {
    knownPatient: isKnownPatientRelationship(relationship),
    state: relationship.state,
    label: relationship.label,
    hasPendingHumanTask: relationship.hasPendingHumanTask,
  };
}

export function buildRelationshipAlertMessage({
  messageText,
  relationship: relationshipValue,
  patientName,
}) {
  const relationship =
    normalizePatientRelationship(relationshipValue);
  const original =
    limitText(messageText, 420) || "Mensagem sem texto.";

  if (!isKnownPatientRelationship(relationship)) return original;

  return prependRelationshipAlertContext({
    messageText: original,
    relationship,
  });
}

export function prependRelationshipAlertContext({
  messageText,
  relationship: relationshipValue,
}) {
  const relationship =
    normalizePatientRelationship(relationshipValue);
  const raw =
    String(messageText || "").trim() || "Mensagem sem texto.";

  if (!isKnownPatientRelationship(relationship)) return raw;

  const original = limitText(raw, 980);

  return [
    `Relacionamento: ${relationship.label}.`,
    original,
  ].join("\n");
}

export function buildPatientCommitment({
  eventId,
  phone,
  plan,
  appointmentReview = false,
  receivedAt,
  messageText,
  semanticDecision,
}) {
  if (
    !eventId ||
    !phone ||
    isCommercialSolicitation(messageText) ||
    (
      plan?.route !== "human_review" &&
      !appointmentReview
    )
  ) {
    return null;
  }

  // Keep identity, due time and existing pending work. Only the subject of this
  // new commitment follows the completed semantic review when one is present.
  const reviewed = semanticDecision?.route === 'human_review' ? semanticDecision : null;
  const reason = reviewed ? String(reviewed.reviewReason || '').replace(/_/g,' ') : [plan?.reason, plan?.requestReason]
    .filter(Boolean)
    .join(" ");
  let kind = "human_review";
  let summary = "Revisar a solicitação e responder pelo WhatsApp.";

  if (reviewed?.urgent === true || plan?.reason === 'possible_urgent_symptoms') {
    kind = 'care_journey';
    summary = 'Revisar imediatamente os sintomas relatados e responder pelo WhatsApp.';
  } else if (plan?.reason === "other_professional_fee") {
    summary = "Verificar se o profissional indicado atende na Clínica LIV e confirmar o valor da consulta. Responder pelo WhatsApp mesmo se o profissional não atender na clínica.";
  } else if (plan?.paymentReview === true) {
    summary = /\be-?mail\b/i.test(messageText) && /\blink\b/i.test(messageText)
      ? "Conferir com a equipe o endereço de e-mail solicitado e o link de pagamento pendente. A mensagem não confirma pagamento nem reserva."
      : "Conferir internamente a dúvida de valor ou pagamento e a quem ela se refere. Verificar comprovantes e restrições de contato antes de responder. A mensagem não confirma pagamento nem reserva.";
  } else if (plan?.reason === "surgical_cardiology_package") {
    summary = "Conferir o preparo cardiológico da cirurgia com a equipe da Dra. Amanda e responder também às demais perguntas.";
  } else if (plan?.reason === "surgical_price_review" && plan.questionTopics?.includes("price_consultation")) {
    kind = "procedure_price";
    summary = "Conferir o escopo da cirurgia e responder separadamente sobre o valor da consulta.";
  } else if (reviewed && consultationQuestionTopics(reason).includes('remote_consultation')) {
    summary = 'Confirmar a possibilidade de avaliação online e orientar a paciente.';
  } else if (appointmentReview || /schedul|agenda|appointment/.test(reason)) {
    kind = "scheduling";
    summary = "Conferir agenda e responder com opções válidas.";
  } else if (/hospital/.test(reason)) {
    kind = "hospital_quote";
    summary = "Confirmar a informação hospitalar prometida.";
  } else if (/price|preco|valor|orcamento/.test(reason)) {
    kind = "procedure_price";
    summary = "Conferir a faixa atual e responder manualmente.";
  } else if (/postop|active_care|pending_human_task/.test(reason)) {
    kind = "care_journey";
    summary = "Revisar o contexto de cuidado antes de responder.";
  }

  const base = new Date(receivedAt || Date.now());
  const due = Number.isNaN(base.getTime())
    ? new Date(Date.now() + 4 * 60 * 60 * 1000)
    : new Date(base.getTime() + 4 * 60 * 60 * 1000);

  return {
    eventId: String(eventId),
    phone: String(phone),
    kind,
    summary,
    owner: "Amanda/equipe",
    dueAt: due.toISOString(),
    source: "WhatsApp — revisão humana",
  };
}

// Reuse only a short scope clarification tied to one exact pending price task.
// This never answers the question, resolves the task, changes its deadline or
// grants consent. The new inbound remains in the canonical conversation.
export function reusablePriceCommitment({ text, procedure, professional, opportunityId,
  pendingCommitments = [], recentConversation = [], decision } = {}) {
  const state = decision?.conversationState;
  const fragment = String(text || '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
  if (!procedure || !opportunityId || !professional || decision?.route !== 'human_review' ||
      decision?.urgent === true || decision?.confidence !== 'high' ||
      decision?.professional !== professional || decision?.procedure !== procedure ||
      state?.contextConfidence !== 'high' || state?.ambiguity || !state?.refersToEventId ||
      !/^(?:(?:e |a |as |o |os |das |dos |para |seria |seriam |so |somente )*)(?:inferior(?:es)?|superior(?:es)?|inferior(?:es)? e superior(?:es)?|superior(?:es)? e inferior(?:es)?|ambas?|ambos?|as duas|os dois|bilateral|unilateral)[?.! ]*$/.test(fragment)) return null;
  const matches = pendingCommitments.filter(item => item.status === 'pending' &&
    item.kind === 'procedure_price' && item.opportunityId === opportunityId && item.professional === professional);
  if (matches.length !== 1) return null;
  const task = matches[0];
  const origin = recentConversation.find(turn => turn.eventId === task.eventId || turn.eventId === task.requestId);
  if (!origin || !['user','patient'].includes(origin.role) || !['patient','paciente'].includes(origin.source)) return null;
  const reference = recentConversation.find(turn => turn.eventId === state.refersToEventId);
  const linked = state.refersToEventId === origin.eventId ||
    (reference?.source === 'bruna' && [task.eventId + ':price-holding',task.eventId + '-price-holding'].includes(reference.eventId));
  return linked ? task : null;
}
