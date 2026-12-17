import { createHash } from "node:crypto";

const MESSAGE_STATUSES = new Set([
  "failed",
  "sent",
  "delivered",
  "read",
]);
const TEMPLATE_EVENT_TYPES = new Set([
  "whatsapp.template.category_updated",
  "whatsapp.template.quality_updated",
  "whatsapp.template.reviewed",
]);
const TEMPLATE_CATEGORIES = new Set([
  "authentication",
  "authentication_international",
  "marketing",
  "otp",
  "transactional",
  "utility",
  "service",
  "unknown",
]);
const TEMPLATE_STATUSES = new Set([
  "approved",
  "archived",
  "deleted",
  "disabled",
  "in_appeal",
  "paused",
  "pending",
  "rejected",
  "unknown",
]);
const PRICING_MODELS = new Set(["cbp", "pmp", "unknown"]);
const PRICING_TYPES = new Set([
  "free_customer_service",
  "free_entry_point",
  "regular",
  "unknown",
]);
const TEMPLATE_ACTION_EVENTS = new Set([
  "archived",
  "disabled",
  "flagged",
  "paused",
  "pending_deletion",
  "rejected",
]);
const QUALITY_RATINGS = new Set([
  "green",
  "high",
  "low",
  "medium",
  "red",
  "unknown",
  "yellow",
]);

function cleanTechnicalValue(value, maximumLength = 160) {
  const normalized = String(value || "").trim();
  if (!normalized || !/^[A-Za-z0-9_.:@/-]+$/.test(normalized)) {
    return "";
  }
  return normalized.slice(0, maximumLength);
}

function enumValue(value, allowed, fallback = "unknown") {
  const normalized = String(value || "").trim().toLowerCase();
  return allowed.has(normalized) ? normalized : fallback;
}

function dateValue(value) {
  if (value === null || value === undefined || value === "") return "";
  const numeric = Number(value);
  const candidate = Number.isFinite(numeric)
    ? new Date(numeric < 10_000_000_000 ? numeric * 1000 : numeric)
    : new Date(value);
  return Number.isNaN(candidate.getTime())
    ? ""
    : candidate.toISOString();
}

function priceValue(value) {
  if (value === null || value === undefined || value === "") return null;
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0 || numeric > 1_000_000) {
    return null;
  }
  return numeric;
}

function templateNameOf(message) {
  return cleanTechnicalValue(
    message?.template?.name ||
      message?.templateName ||
      message?.template?.templateName,
    160,
  );
}

function purposeOf(externalId, templateName) {
  const external = String(externalId || "").toLowerCase();
  const template = String(templateName || "").toLowerCase();
  if (external.startsWith("liv-appointment-")) return "appointment_reminder";
  if (external.startsWith("liv-post-consult-")) return "post_consult_care";
  if (external.includes("scheduled-followup") || template.includes("retomada")) {
    return "scheduled_followup";
  }
  if (external.startsWith("liv-reply-")) return "patient_reply";
  if (template.includes("alerta_revisao")) return "internal_review_alert";
  return "other_outbound";
}

export function hashYCloudIdentifier(value, namespace = "message") {
  const normalized = String(value || "").trim();
  if (!normalized) return "";
  return `sha256:${createHash("sha256")
    .update(`${namespace}:${normalized}`, "utf8")
    .digest("hex")}`;
}

// A REST acceptance can precede assignment of the WhatsApp id. Keep the
// two namespaces distinct and never forward the original ids to the ledger.
function receiptKeys(id, wamid) {
  return {
    ycloudIdKey: hashYCloudIdentifier(id, "ycloud-message"),
    whatsappIdKey: hashYCloudIdentifier(wamid, "ycloud-message"),
  };
}

// The HTTP envelope and the provider receipt are independent. An empty 2xx
// cannot authorize another attempt or a successful conversation turn.
export function classifyYCloudReceipt(payload, { externalId = "", to = "" } = {}) {
  const unconfirmed = { status:"failed", errorCode:"receipt_unconfirmed", deliveryState:"uncertain" };
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return unconfirmed;
  const message = payload.whatsappMessage ?? payload.data ?? payload;
  const parts = [payload, message].filter(Boolean);
  const status = String(message?.status ?? payload.status ?? "").trim().toLowerCase();
  const rejected = parts.some(p => p.error || p.errorCode || p.errors?.length || p.success === false || p.ok === false ||
    /^(failed|rejected|error|undeliverable|canceled|cancelled)$/i.test(String(p.status).trim()));
  if (rejected || payload.code === "BALANCE_INSUFFICIENT") {
    const insufficient = parts.some(p => (p.error?.code ?? p.errorCode ?? p.code) === "BALANCE_INSUFFICIENT");
    return { status:"failed", errorCode:"provider_rejected", deliveryState:"provider_rejected",
      ...(insufficient ? { providerErrorCode:"BALANCE_INSUFFICIENT" } : {}) };
  }
  const digits = value => String(value).replace(/\D/g,"");
  if (parts.some(p => (externalId && p.externalId != null && p.externalId !== externalId) ||
      (to && p.to != null && digits(p.to) !== digits(to)))) return unconfirmed;
  if (parts.some(p => p.duplicate === true || (p.status != null &&
      !["accepted","sent","delivered","read"].includes(String(p.status).trim().toLowerCase())))) return unconfirmed;
  const id = message?.wamid || message?.id || payload.id;
  const hasId = typeof id === "string" && /^[A-Za-z0-9_.:+/=-]{1,512}$/.test(id);
  if (!["accepted","sent","delivered","read"].includes(status) && (status || !hasId)) return unconfirmed;
  return {
    deliveryState: "accepted_not_delivered",
    externalId: cleanTechnicalValue(externalId || message.externalId || payload.externalId, 128),
    providerMessageKey: hasId ? hashYCloudIdentifier(id,"ycloud-message") : "",
    providerStatus: status || "accepted",
    ...(externalId.startsWith("liv-reply-scheduled-followup-pilot-") ? receiptKeys(message.id || payload.id, message.wamid) : {}),
  };
}

export async function readYCloudAcceptance(response, { externalId = "", to = "" } = {}) {
  let payload;
  try {
    const text = await response.text();
    if (text.length <= 100_000) payload = JSON.parse(text);
  } catch { /* No usable receipt. Never log the body. */ }
  const receipt = classifyYCloudReceipt(payload,{externalId,to});
  if (!response?.ok) return { status:"failed", errorCode:"http_error",
    ...(receipt.providerErrorCode ? {providerErrorCode:receipt.providerErrorCode} : {}) };
  return receipt.status === "failed"
    ? { ...receipt, externalId: cleanTechnicalValue(externalId,128), providerMessageKey:"" }
    : receipt;
}

export function normalizeYCloudMessageUpdated(payload) {
  if (payload?.type !== "whatsapp.message.updated") {
    return { ok: false, error: "unsupported_event_type" };
  }

  const message = payload.whatsappMessage;
  if (!message || typeof message !== "object") {
    return { ok: false, error: "missing_message" };
  }

  const status = enumValue(message.status, MESSAGE_STATUSES, "");
  const providerIdentity = message.wamid || message.id;
  const providerMessageKey = hashYCloudIdentifier(
    providerIdentity,
    "ycloud-message",
  );
  if (!providerMessageKey || !status) {
    return { ok: false, error: "invalid_message_status" };
  }

  const externalId = cleanTechnicalValue(message.externalId, 128);
  const templateName = templateNameOf(message);
  const totalPrice = priceValue(
    message.totalPrice ?? message.pricing?.totalPrice,
  );
  const pricingCategory = enumValue(
    message.pricingCategory ?? message.pricing?.category,
    TEMPLATE_CATEGORIES,
  );
  const pricingModel = enumValue(
    message.pricingModel ?? message.pricing?.pricingModel,
    PRICING_MODELS,
  );
  const pricingType = enumValue(
    message.pricingType ?? message.pricing?.type,
    PRICING_TYPES,
  );
  const currencyRaw = String(
    message.currency ?? message.pricing?.currency ?? "",
  ).trim().toUpperCase();
  const currency = /^[A-Z]{3}$/.test(currencyRaw) ? currencyRaw : "";
  const regionCode = cleanTechnicalValue(
    message.regionCode ?? message.pricing?.regionCode,
    20,
  ).toUpperCase();

  return {
    ok: true,
    messageStatus: {
      providerMessageKey,
      ...(!externalId || externalId.startsWith("liv-reply-scheduled-followup-pilot-")
        ? receiptKeys(message.id, message.wamid) : {}),
      externalId,
      status,
      messageType: cleanTechnicalValue(message.type, 40).toLowerCase(),
      templateName,
      pricingCategory,
      pricingModel,
      pricingType,
      totalPrice,
      currency,
      regionCode,
      businessNumberKey: hashYCloudIdentifier(
        message.from,
        "ycloud-business-number",
      ),
      conversationOrigin: cleanTechnicalValue(
        message.conversation?.originType ||
          message.conversation?.origin?.type ||
          message.conversation?.origin ||
          message.origin,
        80,
      ).toLowerCase(),
      finalPrice:
        ["delivered", "read"].includes(status) && totalPrice !== null,
      sentAt: dateValue(message.sendTime || message.sentAt),
      deliveredAt: dateValue(
        message.deliverTime || message.deliveryTime || message.deliveredAt,
      ),
      readAt: dateValue(message.readTime || message.readAt),
      updatedAt: dateValue(
        message.updateTime ||
          message.statusUpdateTime ||
          payload.createTime ||
          payload.timestamp,
      ),
      purpose: purposeOf(externalId, templateName),
      source: "ycloud_message_updated",
    },
  };
}

export function normalizeYCloudTemplateEvent(payload) {
  const type = String(payload?.type || "").trim();
  if (!TEMPLATE_EVENT_TYPES.has(type)) {
    return { ok: false, error: "unsupported_event_type" };
  }

  const template = payload.whatsappTemplate;
  if (!template || typeof template !== "object") {
    return { ok: false, error: "missing_template" };
  }
  const name = cleanTechnicalValue(template.name, 160);
  const language = cleanTechnicalValue(
    template.language || template.languageCode,
    24,
  );
  if (!name) return { ok: false, error: "invalid_template" };

  const occurredAt = dateValue(
    payload.createTime || payload.timestamp || template.updateTime,
  );
  const eventIdentity =
    payload.id || `${type}:${name}:${language}:${occurredAt || "undated"}`;
  const status = enumValue(template.status, TEMPLATE_STATUSES);
  const statusUpdateEvent = cleanTechnicalValue(
    template.statusUpdateEvent,
    80,
  ).toLowerCase();
  const qualityRating = enumValue(
    template.qualityRating,
    QUALITY_RATINGS,
  );

  return {
    ok: true,
    templateEvent: {
      eventKey: hashYCloudIdentifier(
        eventIdentity,
        "ycloud-template-event",
      ),
      type,
      templateName: name,
      language,
      category: enumValue(template.category, TEMPLATE_CATEGORIES),
      previousCategory: enumValue(
        template.previousCategory,
        TEMPLATE_CATEGORIES,
        "",
      ),
      status,
      qualityRating,
      statusUpdateEvent,
      actionRequired:
        ["archived", "disabled", "paused", "rejected"].includes(status) ||
        ["low", "red"].includes(qualityRating) ||
        TEMPLATE_ACTION_EVENTS.has(statusUpdateEvent),
      occurredAt,
      source: "ycloud_template_event",
    },
  };
}
