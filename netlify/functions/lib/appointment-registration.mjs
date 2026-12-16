import { createHash } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { allowsPatientSideEffects } from "./automation-mode.mjs";
import { sendControlledPatientReply } from "./outbound-reply-gate.mjs";
import { readConversationTurns } from "./conversation-memory.mjs";
import { confirmNoHumanControl, getHumanResumeControl } from "./human-resume-queue.mjs";
import { hasVerifiedContactPreference, normalizePatientRelationship } from "./patient-relationship.mjs";
import { callClassificationSheets } from "./sheets-classification-client.mjs";
import { isExtremeNight } from "./extreme-night-policy.mjs";
import { usableKnownPatientName, usableProfileName } from "./profile-name.mjs";

const HOUR = 3600000;
const CPF = /(?<!\d)\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g;
const enabled = env => allowsPatientSideEffects(env.WHATSAPP_AUTOMATION_MODE) &&
  env.APPOINTMENT_REGISTRATION_ENABLED === "true";
const queue = () => getStore({ name: "liv-appointment-registration-v1", consistency: "strong" });
const hash = value => createHash("sha256").update(value).digest("hex");
const read = (store, key) => store.getWithMetadata(key, { type: "json", consistency: "strong" });

function validCpf(value) {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 11 || /^(\d)\1+$/.test(digits)) return false;
  for (const size of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += Number(digits[i]) * (size + 1 - i);
    if ((sum * 10 % 11) % 10 !== Number(digits[size])) return false;
  }
  return true;
}

// Use the original only during this turn. No document number in replies, jobs or alerts.
export function maskRegistrationCpf(text) {
  return text.replace(CPF, (value, offset) =>
    validCpf(value) || value === text.trim() || value.includes(".") || /cpf\s*[:=-]?\s*$/i.test(text.slice(0, offset))
      ? "[CPF omitido]" : value);
}

const pause = /\b(?:não|nao|cancel\w*|desist\w*|pare|parar|sair|depois|outro|outra|remarcar|trocar|mudou|aguarde|mais tarde|indisponível)\b|\?/iu;
export function registrationFields(text, onlyData = false) {
  const numbers = text.match(CPF) || [];
  const cpf = numbers.length === 1 && validCpf(numbers[0]) &&
    !/\b(?:celular|telefone|whats|contato)\b/i.test(text);
  const pieces = text.replace(CPF, "\n").split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
  let name = false;
  let other = numbers.length > 1;
  let incomplete = false;
  for (const piece of pieces) {
    const label = /^(?:me chamo |meu nome(?: completo)? (?:é|e) |nome(?: completo)?\s*[:=-]\s*|sou (?:o |a )?)/i;
    const candidate = piece.replace(label, "").replace(/\b(?:meu )?cpf(?: é)?\s*[:=-]?\s*$/i, "").trim();
    if (!candidate) continue;
    const words = candidate.split(/\s+/).filter(w => !/^(?:e|d[aeo]s?)$/i.test(w));
    if (usableKnownPatientName(candidate) && usableProfileName(words.slice(0, 4).join(" ")) &&
        (onlyData || label.test(piece) || numbers.length || pieces.length > 1) && words.length >= 2 &&
        words.length <= 8 && words.every(w => /^\p{L}[\p{L}'’-]+$/u.test(w)) &&
        !/\b(?:oi|bom|boa|tarde|dia|noite|obrigad[oa]|vou|depois|posso|prefiro|pode|quero|tenho|agora|enviar|mandar|falta|meu|meus|dados|nome|completo|cpf|consulta|confirmo|sim|ok|tudo|bem|certo|hora|horário|primeira|segunda|opção|ser|para|favor|minha|filh[oa]|mãe|pai|mandei|enviei|aguarde|claro|por|isso|não|nao|informado|valor|quanto|custa|endereço|estacionamento|convênio|aceita|saúde|urgente|dor|passando|febre|muito|mal|preciso|ajuda|espera|aguardo|resposta)\b/i.test(candidate)) {
      name = true;
    } else if (onlyData && (/^(?:cpf\s*[:=-]?\s*)?[\d.-]{3,14}$/i.test(candidate) ||
        (words.length === 1 && /^\p{Lu}\p{Ll}{1,17}$/u.test(candidate) && usableProfileName(candidate) &&
        !/^(?:sim|obrigad[oa]|claro|oi|olá|bom|boa|depois|aguarde|cancelar|urgente|ajuda|dor|febre|ok|tudo|certo|perfeito|combinado|aguardo|enviei|mandei)$/i.test(candidate)))) {
      incomplete = true;
    } else other = true;
  }
  return { name, cpf, onlyData: !other && Boolean(name || numbers.length || incomplete), pause: pause.test(text) };
}

export function registrationCopy({ name, cpf }, reminder = false) {
  if (name && cpf) return "Obrigada! A equipe vai conferir os dados e a disponibilidade do horário antes de confirmar a consulta.";
  const missing = name ? "CPF" : cpf ? "nome completo" : "nome completo e o CPF";
  return reminder
    ? "Oi! Para confirmar a consulta, ainda precisamos do " + missing + " de quem vai se consultar. Pode me enviar por aqui?"
    : "Para confirmar a consulta, precisamos do " + missing + " de quem vai se consultar. Pode me enviar por aqui?";
}

function current(job, now) {
  return job && now >= job.receivedAt && now - job.receivedAt < 23 * HOUR && now < job.slot;
}

async function checkRegistrationContact(job, deps) {
  const { phone, professional, selectionId, opportunityId, scheduledDate, scheduledTime } = job;
  let result;
  try {
    result = await (deps.lookup || callClassificationSheets)("get_patient_relationship", {
      patient: { phone, professional, registration: { selectionId, opportunityId, scheduledDate, scheduledTime } },
    });
  } catch {
    return { shouldSend: false };
  }
  const raw = result?.data?.relationship;
  if (result?.status !== "completed" || !hasVerifiedContactPreference(raw)) return { shouldSend: false };
  if (raw.neverBotReply || raw.neverFollowUp === true || raw.suspendAutomaticFollowUp === true) {
    return { shouldSend: false, status: "blocked_contact_preference" };
  }
  const relationship = normalizePatientRelationship(raw);
  const shouldSend = raw.registrationPending === true &&
    raw.neverFollowUp === false && raw.suspendAutomaticFollowUp === false &&
    !relationship.hasPendingHumanTask &&
    !relationship.found && ["unknown", "new_lead", "engaged_lead"].includes(relationship.state);
  return { shouldSend };
}

async function send(job, key, deps, reminder = false) {
  const { store, now, env } = deps;
  if (isExtremeNight(new Date(now).toISOString(), env)) return false;
  const eventId = "registration-" + key + "-" + (reminder ? "reminder" : job.step);
  const stillCurrent = async () => {
    const entry = await read(store, key);
    if (entry?.data?.anchor !== job.anchor || !enabled(env) ||
        !current(job, deps.clock?.() ?? Date.now())) return false;
    const memory = await (deps.memory || readConversationTurns)(job.phone);
    const last = memory.turns?.at(-1);
    if (memory.status !== "completed" || last?.eventId !== job.anchor ||
        (reminder ? last.source !== "bruna" : last.role !== "user")) return false;
    const control = await (deps.control || getHumanResumeControl)(job.phone);
    return control ? control.status === "bruna_resumed" :
      (deps.noControl || confirmNoHumanControl)(job.phone);
  };
  const checkContactPreferenceImpl = () => checkRegistrationContact(job, deps);
  if (!await stillCurrent() || !(await checkContactPreferenceImpl()).shouldSend) return false;
  const result = await (deps.reply || sendControlledPatientReply)({
    from: job.from, to: job.phone, eventId, parentEventId: job.anchor,
    professional: job.professional, opportunityId: job.opportunityId,
    currentText: "Cadastro para consulta", recentConversation: [],
    body: registrationCopy(job, reminder), requireExactBody: true,
    conversationAction: { action: "respond", allowHoldingReply: false,
      replyContract: { version: "reply-contract-v1", allowedResponseKind: "direct_answer",
        maxQuestions: 1, maxLinks: 0, allowCta: false, allowAppointmentConfirmation: false } },
  }, { beforeSendImpl: stillCurrent, checkContactPreferenceImpl });
  if (result.status !== "completed") return false;
  const entry = await read(store, key);
  if (entry?.data?.anchor === job.anchor) {
    const updated = { ...job, anchor: eventId + ":bruna", due: (deps.clock?.() ?? Date.now()) + 2 * HOUR,
      reminded: reminder || job.reminded };
    await store.setJSON(key, updated, { onlyIfMatch: entry.etag });
  }
  return true;
}

function dependencies(deps) {
  return { ...deps, env: deps.env || process.env, now: deps.clock?.() ?? Date.now(), store: deps.store || queue() };
}

export async function beginRegistration(input, deps = {}) {
  if (!enabled(deps.env || process.env) || !input.opportunityId || !input.from || !input.phone ||
      !input.selectionId || !input.anchor || !input.text) return false;
  const { text, phone, from, professional, opportunityId, selectionId, anchor, scheduledDate, scheduledTime } = input;
  const { name, cpf, pause } = registrationFields(text);
  const job = { phone, from, professional, opportunityId, selectionId, anchor, scheduledDate, scheduledTime,
    slot: Date.parse(scheduledDate + "T" + scheduledTime + ":00-03:00"),
    receivedAt: Date.parse(input.at), name, cpf, step: 1, reminded: false };
  const config = dependencies(deps);
  if (pause || !current(job, config.now)) return false;
  const key = hash(phone + "/" + selectionId);
  const claim = await config.store.setJSON(key, job, { onlyIfNew: true });
  return claim.modified && send(job, key, config);
}

export function registrationAnchor(turn) {
  return turn?.source === "bruna" && /^registration-([a-f0-9]{64})-(?:\d+|reminder):bruna$/.exec(turn.eventId)?.[1];
}

export async function continueRegistration(input, deps = {}) {
  const key = registrationAnchor(input.previous);
  if (!key || !enabled(deps.env || process.env)) return null;
  const config = dependencies(deps);
  const entry = await read(config.store, key);
  const old = entry?.data;
  if (!current(old, config.now) || old.phone !== input.phone ||
      (old.anchor !== input.previous.eventId && old.anchor !== input.previousInboundId) ||
      old.opportunityId !== input.opportunityId || old.professional !== input.professional ||
      (old.name && old.cpf)) return null;
  const fields = registrationFields(input.text, true);
  if (fields.pause || !fields.onlyData) return null;
  const job = { ...old, name: fields.name || old.name, cpf: fields.cpf || old.cpf,
    step: old.step + 1, anchor: input.anchor, due: null };
  const write = await config.store.setJSON(key, job, { onlyIfMatch: entry.etag });
  if (!write.modified) return { status: "review" };
  const sent = job.step <= 4 && await send(job, key, config);
  return { status: !sent ? "review" : job.name && job.cpf ? "received" : "partial" };
}

export async function processRegistrationReminders(deps = {}) {
  if (!enabled(deps.env || process.env)) return;
  const config = dependencies(deps);
  const { store, now } = config;
  const hour = Number(new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23",
  }).format(now));
  const { blobs } = await store.list();
  for (const { key } of blobs) {
    const entry = await read(store, key);
    const job = entry?.data;
    if (!job) continue;
    // One immutable selection per key. Never reuse a phone-wide job for another booking.
    if (!current(job, now) || (job.name && job.cpf)) {
      await store.delete(key);
      continue;
    }
    if (!job.due || job.due > now || job.reminded || hour < 9 || hour >= 19) continue;
    const claimed = await store.setJSON(key, { ...job, reminded: true }, { onlyIfMatch: entry.etag });
    if (claimed.modified) await send(job, key, config, true);
  }
}
