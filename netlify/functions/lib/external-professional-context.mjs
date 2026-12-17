import { createHash } from "node:crypto";
import { getStore } from "@netlify/blobs";
import {
  findProfessionalMentions,
  normalizeProfessionalText,
} from "./professional-registry.mjs";

const STORE_NAME = "liv-external-professional-context-v1";
const VERSION = 1;
const CONTEXT_TTL_MS = 45 * 24 * 60 * 60 * 1_000;

function normalize(value) {
  return normalizeProfessionalText(value);
}

function normalizedPhone(value) {
  const compact = String(value || "").replace(/[\s()-]/g, "");
  return /^\+\d{8,15}$/.test(compact) ? compact : "";
}

function key(phone) {
  return createHash("sha256")
    .update(`liv-external-professional-v1:${normalizedPhone(phone)}`)
    .digest("hex");
}

function store(getStoreImpl = getStore) {
  return getStoreImpl({
    name: STORE_NAME,
    consistency: "strong",
  });
}

export function isDrHenriqueStaniakAppointmentMessage(text) {
  const value = normalize(text);
  const namesDoctor =
    /\bdr\.? henrique(?: lane)? staniak\b/.test(value);
  const structuredAppointment =
    /\b(?:agendamento confirmado|medico:)\b/.test(value) &&
    /\bdata:/.test(value) &&
    /\bhorario:/.test(value);

  return namesDoctor && structuredAppointment;
}

export function isDrHenriqueOperationalAppointmentRequest(text) {
  const value = normalize(text);
  const namesDoctor = /\bdr\.? henrique(?: lane)?(?: staniak)?\b/.test(
    value,
  );
  const requestsAppointment =
    /\b(?:agendar|agendamento|marcar|consulta|paciente)\b/.test(value);
  const containsSchedulingDetail =
    /\b(?:segunda|terca|quarta|quinta|sexta|sabado|domingo|amanha|hoje)\b/.test(
      value,
    ) ||
    /\b\d{1,2}(?::\d{2}|h(?:\d{2})?)\b/.test(value) ||
    /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/.test(value);

  return namesDoctor && requestsAppointment && containsSchedulingDetail;
}

function hasAppointmentIntent(value) {
  return /\b(?:agendar|agendamento|marcar|consulta|consultar|horario|agenda|paciente|confirmad[oa])\b/.test(
    value,
  );
}

function hasSchedulingDetail(value) {
  return (
    /\b(?:segunda|terca|quarta|quinta|sexta|sabado|domingo|amanha|hoje)\b/.test(
      value,
    ) ||
    /\b\d{1,2}(?::\d{2}|h(?:\d{2})?)\b/.test(value) ||
    /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/.test(value)
  );
}

function titleCase(value) {
  return String(value || "")
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

// The CRM stores generic names without accents. Use the same word boundaries
// when reading older classifications and parsing new scheduling messages.
const NON_NAME_WORDS = new Set((
  "esta estao estava estara esteve estaria fica ficou vai vem ira foi tem tera teria atende atender disponivel ocupada ocupado livre " +
  "atendendo atenderia atendera faz fara pode poderia consegue conseguiria precisa pediu solicitou " +
  "quer disse falou avisou informou indicou orientou confirmou liberou retorna retornou voltara volta saiu " +
  "entra verificar verifica confere confirmar consulta consultas horario agenda cirurgia operando " +
  "nao sim hoje amanha ontem dia segunda terca quarta quinta sexta sabado domingo ainda ja tambem so agora " +
  "quando qual como onde tudo bom boa obrigada obrigado favor por para com que se mais sobre pelo pela " +
  "da das de do dos em na nas no nos ao aos seu sua voce ela ele uma um"
).split(" "));

function genericProfessional(value) {
  for (const match of value.matchAll(/\b(dr|dra)\.?\s+([a-z]{3,}(?:\s+[a-z]{2,}){0,2})\b/g)) {
    const parts = [];
    for (const word of match[2].split(" ")) {
      if (NON_NAME_WORDS.has(word)) break;
      parts.push(word);
    }
    if (!parts.length || ["amanda", "daniel"].includes(parts[0])) continue;
    const name = parts.join(" ");
    const title = match[1] === "dra" ? "Dra." : "Dr.";
    return {
      key: `external_${createHash("sha256").update(name).digest("hex").slice(0, 12)}`,
      displayName: `${title} ${titleCase(name)}`,
    };
  }
  return null;
}

export function detectExternalProfessionalAppointment(text) {
  const value = normalize(text);
  const structuredAppointment =
    /\b(?:agendamento confirmado|medico:)\b/.test(value) &&
    /\bdata:/.test(value) &&
    /\bhorario:/.test(value);
  const schedulingContext =
    structuredAppointment ||
    (hasAppointmentIntent(value) && hasSchedulingDetail(value));

  if (!schedulingContext) return null;

  const knownExternal = findProfessionalMentions(value).find(
    (professional) => professional.external,
  );
  if (knownExternal) return knownExternal;

  return genericProfessional(value);
}

// Compare evidence in event order. Greetings, signatures and automated
// suggestions cannot take ownership away from a named professional.
function clinicDestination(value) {
  return /\b(?:com|para|retorno da|agenda da|agenda do|medic[oa]:)\s+(?:(?:a|o) )?(?:dra\.? amanda|dr\.? daniel)\b/.test(value) &&
    !/\b(?:nao|nem|exceto|menos|desisti)\b/.test(value);
}

export function resolveExternalAppointment({ text, turns, stored }) {
  const current = normalize(text);
  const direct = detectExternalProfessionalAppointment(current);
  const externalTarget = /\b(?:com|para) (?:[ao] )?dra?\.? (?!amanda\b|daniel\b)/.test(current);
  const clinicTarget = clinicDestination(current) || isExplicitAmandaInquiry(current);
  if (direct && (externalTarget || !clinicTarget)) return direct;
  if (clinicTarget && !/\b(?:nao|nem|exceto|menos|desisti)\b.{0,35}\b(?:amanda|daniel)\b/.test(current)) return null;

  // A persisted route beats undated or older history. Only an explicit
  // destination or a new appointment can supersede an actual external route.
  for (let i = turns.length - 1; i >= 0; i--) {
    const turn = turns[i];
    if (!["patient", "human"].includes(turn.source)) continue;
    if (stored && !(Date.parse(turn.at) > Date.parse(stored.updatedAt))) continue;
    const value = normalize(turn.text);
    const external = detectExternalProfessionalAppointment(value);
    if (clinicDestination(value)) return null;
    if (external) return external;
    if (!stored && turn.source === "human" && !/\b(?:nao|nem|exceto|menos|desisti)\b/.test(value) && /\b(?:dra\.? amanda|dr\.? daniel)\b/.test(value) &&
        !findProfessionalMentions(value).some(p => p.external)) return null;
  }
  return stored ? { key: stored.professional, displayName: stored.displayName } : null;
}

export function isExternalProfessionalAppointmentMessage(text) {
  return Boolean(detectExternalProfessionalAppointment(text));
}

export function isExplicitAmandaInquiry(text) {
  const value = normalize(text);
  return (
    /\b(?:dra\.? )?amanda(?: schroeder)?\b/.test(value) ||
    /\b(?:blefaroplastia|cirurgia plastica|frontoplastia|lifting facial|lifting cervical|lipo de papada|otoplastia|rinoplastia)\b/.test(
      value,
    )
  );
}

export async function markExternalProfessionalContext(
  { phone, at, professional, displayName },
  { getStoreImpl = getStore, now = Date.now() } = {},
) {
  const normalized = normalizedPhone(phone);
  if (!normalized) return { status: "skipped" };

  try {
    await store(getStoreImpl).setJSON(key(normalized), {
      version: VERSION,
      professional: String(professional || "external_professional"),
      displayName: String(displayName || "Outro profissional"),
      updatedAt: new Date(at || now).toISOString(),
      expiresAt: new Date(now + CONTEXT_TTL_MS).toISOString(),
    });
    return { status: "completed" };
  } catch {
    return { status: "failed" };
  }
}

export async function getExternalProfessionalContext(
  phone,
  { getStoreImpl = getStore, now = Date.now() } = {},
) {
  const normalized = normalizedPhone(phone);
  if (!normalized) return null;

  try {
    const context = await store(getStoreImpl).get(key(normalized), {
      type: "json",
      consistency: "strong",
    });
    const expiresAt = new Date(context?.expiresAt || 0).getTime();
    if (
      context?.version !== VERSION ||
      !String(context?.professional || "") ||
      !Number.isFinite(expiresAt) ||
      expiresAt <= now
    ) {
      return null;
    }
    // Ignore positively identified legacy parsing errors without deleting or rewriting a live route.
    const firstWord = normalize(context.displayName).match(/^dra?\.?\s+([a-z]+)\b/)?.[1];
    if (/^external_[0-9a-f]{12}$/.test(context.professional) && NON_NAME_WORDS.has(firstWord)) return null;
    return context;
  } catch {
    return null;
  }
}

export async function clearExternalProfessionalContext(
  phone,
  { getStoreImpl = getStore } = {},
) {
  const normalized = normalizedPhone(phone);
  if (!normalized) return { status: "skipped" };

  try {
    await store(getStoreImpl).delete(key(normalized));
    return { status: "completed" };
  } catch {
    return { status: "failed" };
  }
}
