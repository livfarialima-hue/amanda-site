import { openingContext, foldMarketingText } from "./marketing-prefill.mjs";
import { createHash } from "node:crypto";

const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";
import {
  BRUNA_MODEL, BRUNA_REASONING_EFFORT, BRUNA_MAX_OUTPUT_TOKENS,
  BRUNA_TEXT_VERBOSITY, BRUNA_FOLLOWUP_REVIEW_TIMEOUT_MS,
} from "./bruna-model-config.mjs";

const REVIEW_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["decision", "reasonCode", "confidence"],
  properties: {
    decision: {
      type: "string",
      enum: ["send_exact", "cancel_for_review"],
    },
    reasonCode: {
      type: "string",
      enum: [
        "context_aligned",
        "conversation_changed",
        "patient_paused",
        "patient_closed",
        "procedure_mismatch",
        "human_commitment_pending",
        "sensitive_or_clinical_context",
        "message_redundant",
        "insufficient_context",
      ],
    },
    confidence: {
      type: "string",
      enum: ["low", "medium", "high"],
    },
  },
};

const REVIEW_INSTRUCTIONS = `Você é uma camada de segurança para retomadas programadas da Clínica LIV.

Leia todos os turnos recentes em ordem cronológica, o contexto operacional e a mensagem proposta. Priorize a última fala explícita da paciente e o assunto ou procedimento mais recente confirmado por ela.

Sua única decisão é:
- send_exact: a mensagem proposta pode ser enviada exatamente como foi aprovada;
- cancel_for_review: o contexto exige nova revisão humana.

Nunca reescreva a mensagem e nunca use a aprovação humana para ignorar mudança de contexto. Escolha cancel_for_review quando houver resposta posterior, pausa ou encerramento da paciente, opt-out, procedimento divergente ou ambíguo, promessa pendente da equipe, pedido de diagnóstico ou orientação clínica, sintoma, complicação, risco, medicamento, exame, imagem clínica, urgência, informação já respondida, repetição inadequada ou contexto insuficiente. A simples menção ao nome de um procedimento estético, o interesse genérico nele e a explicação de que existe uma avaliação individual não são, isoladamente, contexto clínico sensível. Escolha send_exact somente com confiança alta e quando o texto for uma continuação natural, gentil, não clínica e coerente com toda a conversa.

Esta análise apenas acrescenta um veto semântico. Ela não substitui as travas determinísticas, não autoriza agenda, preço, orientação clínica ou qualquer conteúdo novo.`;

function safeText(value, limit) {
  return Array.from(String(value || "").trim())
    .slice(0, limit)
    .join("");
}

function normalizeRecentConversation(value) {
  if (!Array.isArray(value)) return [];

  return value
    .slice(-20)
    .map((turn) => ({
      direction:
        String(turn?.direction || "").toUpperCase() === "OUT"
          ? "OUT"
          : "IN",
      at: safeText(turn?.at, 40),
      text: safeText(turn?.text, 1_200),
    }))
    .filter((turn) => turn.text);
}

function normalizeLeadContext(value) {
  const context =
    value && typeof value === "object" && !Array.isArray(value)
      ? value
      : {};

  return {
    status: safeText(context.status, 120),
    summary: safeText(context.summary, 600),
    nextAction: safeText(context.nextAction, 300),
  };
}

function safetyIdentifier(phone) {
  return createHash("sha256")
    .update(String(phone || ""))
    .digest("hex");
}

function extractOutputText(response) {
  if (typeof response?.output_text === "string") {
    return response.output_text;
  }

  for (const output of response?.output || []) {
    for (const content of output?.content || []) {
      if (
        ["output_text", "text"].includes(content?.type) &&
        typeof content?.text === "string"
      ) {
        return content.text;
      }
    }
  }

  return "";
}

function normalizeDecision(value) {
  const decision = String(value?.decision || "");
  const reasonCode = String(value?.reasonCode || "");
  const confidence = String(value?.confidence || "");
  const validDecision = REVIEW_SCHEMA.properties.decision.enum.includes(
    decision,
  );
  const validReason = REVIEW_SCHEMA.properties.reasonCode.enum.includes(
    reasonCode,
  );
  const validConfidence =
    REVIEW_SCHEMA.properties.confidence.enum.includes(confidence);

  if (!validDecision || !validReason || !validConfidence) return null;

  const allowed =
    decision === "send_exact" &&
    reasonCode === "context_aligned" &&
    confidence === "high";

  return {
    status: "completed",
    allowed,
    decision: allowed ? "send_exact" : "cancel_for_review",
    reasonCode: allowed
      ? "context_aligned"
      : decision === "send_exact"
        ? "insufficient_context"
        : reasonCode,
    confidence,
  };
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

export function commercialFollowupVeto(history, status) {
  const turns = (Array.isArray(history) ? history : []).map(turn => ({
    direction:String(turn?.direction || "").toUpperCase() === "OUT" ? "OUT" : "IN",
    text:foldMarketingText(turn?.text),
  }));
  if (turns.some(turn => turn.direction === "IN" && openingContext(turn.text).stop)) return "contact_refused";
  return impedimentoComercialAgenda_(turns, foldMarketingText(status));
}

// Apply before the fast paths too. A different plan ID is not new content.
export function repeatsSentFollowup(body, conversation) {
  const comparable = value => String(value || "").normalize("NFD").replace(/\p{M}/gu,"")
    .toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  const text = comparable(body);
  return Boolean(text && (conversation || []).some(m => String(m?.direction || "").toUpperCase() === "OUT" && comparable(m.text) === text));
}

export async function reviewScheduledFollowupContext(
  {
    patientPhone,
    body,
    recentConversation,
    leadContext,
    humanApproved = false,
  },
  { env = process.env, fetchImpl = fetch } = {},
) {
  const conversation = normalizeRecentConversation(recentConversation);
  const proposedMessage = safeText(body, 1_500);
  const veto = commercialFollowupVeto(recentConversation, leadContext?.status);
  if (veto) {
    return {status:"completed",allowed:false,decision:"cancel_for_review",reasonCode:veto === "patient_decision_pause" ? "patient_paused" : veto,confidence:"high"};
  }

  if (repeatsSentFollowup(body, recentConversation)) {
    return {status:"completed",allowed:false,decision:"cancel_for_review",reasonCode:"repeat_outbound",confidence:"high"};
  }
  const lastPatient = conversation.findLast(turn => turn.direction === "IN");
  if (lastPatient && openingContext(lastPatient.text).paused) {
    return {status:"completed",allowed:false,decision:"cancel_for_review",reasonCode:"patient_paused",confidence:"high"};
  }

  if (!proposedMessage || conversation.length < 2) {
    return {
      status: "completed",
      allowed: false,
      decision: "cancel_for_review",
      reasonCode: "insufficient_context",
      confidence: "high",
    };
  }

  const apiKey = env.OPENAI_API_KEY;
  if (!apiKey) {
    return {
      status: "skipped",
      allowed: false,
      errorCode: "configuration_missing",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), BRUNA_FOLLOWUP_REVIEW_TIMEOUT_MS);

  try {
    const response = await fetchImpl(OPENAI_RESPONSES_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({
        model: BRUNA_MODEL,
        reasoning: { effort: BRUNA_REASONING_EFFORT },
        store: false,
        max_output_tokens: BRUNA_MAX_OUTPUT_TOKENS,
        safety_identifier: safetyIdentifier(patientPhone),
        instructions: REVIEW_INSTRUCTIONS,
        input: JSON.stringify({
          workflow: "scheduled_followup_context_review",
          humanApproved: humanApproved === true,
          leadContext: normalizeLeadContext(leadContext),
          recentConversation: conversation,
          proposedMessage,
        }),
        text: {
          verbosity: BRUNA_TEXT_VERBOSITY,
          format: {
            type: "json_schema",
            name: "scheduled_followup_context_review",
            strict: true,
            schema: REVIEW_SCHEMA,
          },
        },
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        status: "failed",
        allowed: false,
        errorCode: "http_error",
        httpStatus: response.status,
      };
    }

    const data = await response.json();
    if (data?.status && data.status !== "completed") {
      return { status: "failed", allowed: false, errorCode: "incomplete_response" };
    }
    const rawDecision = extractOutputText(data);
    let parsed;

    try {
      parsed = JSON.parse(rawDecision);
    } catch {
      return {
        status: "failed",
        allowed: false,
        errorCode: "invalid_response",
      };
    }

    return normalizeDecision(parsed) || {
      status: "failed",
      allowed: false,
      errorCode: "invalid_decision",
    };
  } catch (error) {
    return {
      status: "failed",
      allowed: false,
      errorCode:
        error?.name === "AbortError" ? "timeout" : "request_failed",
    };
  } finally {
    clearTimeout(timeout);
  }
}
