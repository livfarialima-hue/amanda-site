import { faceTimesRequest, openingContext, withoutTrailingAreaReference } from "./marketing-prefill.mjs";
import { asksForAppointmentAlternatives } from "./appointment-confirmation.mjs";
import { NO_SAFE_REVIEW_SUGGESTION } from "./human-review-envelope.mjs";
import { latestConsultationModality } from "./patient-turn-context.mjs";
import { isAutomatedAppointmentProfessional, professionalByKey, resolveAutomatedAppointmentProfessional } from "./professional-registry.mjs";
import { BRUNA_INTRODUCTION } from "./patient-facing-identity.mjs";
import { usableProfileFirstName } from "./profile-name.mjs";
import { assessBrunaReplyExperience, classifyBrunaCta, BRUNA_CTA_TYPES } from "./bruna-conversion-experience.mjs";

const SCHEDULING_CONTEXT_PATTERN =
  /\b(?:agend|horari|disponib|periodo|dia|data|avaliacao|consulta)\w*/i;
const APPOINTMENT_OFFER_PATTERN =
  /\b(?:duas?\s+op[cç][oõ]es|ver\s+(?:os\s+)?hor[aá]rios|ver\s+(?:a\s+)?agenda|posso\s+(?:verificar|separar|mostrar)|quer\s+(?:que\s+eu\s+)?(?:veja|ver|receber)|agendar|marcar\s+(?:uma\s+)?(?:consulta|avalia[cç][aã]o))\b/i;
const APPOINTMENT_ACCEPTANCE_PATTERN =
  /^(?:sim|claro|pode(?:\s+sim)?|por\s+favor|sim[,!]?\s+por\s+favor|quero|gostaria|vamos|pode\s+ser|quero\s+sim)[.!\s]*$/i;
const PERIODS = {
  morning: ["manha", "matutino"],
  afternoon: ["tarde", "vespertino"],
  evening: ["noite", "noturno"],
};
const WEEKDAYS = [
  { value: 0, names: ["domingo", "dom"] },
  { value: 1, names: ["segunda", "segunda-feira", "seg"] },
  { value: 2, names: ["terca", "terca-feira", "ter"] },
  { value: 3, names: ["quarta", "quarta-feira", "qua"] },
  { value: 4, names: ["quinta", "quinta-feira", "qui"] },
  { value: 5, names: ["sexta", "sexta-feira", "sex"] },
  { value: 6, names: ["sabado", "sab"] },
];

function displaySlot(slot) {
  const day = String(slot?.day || "").trim().toLowerCase();
  const date = String(slot?.date || "").trim();
  const time = String(slot?.time || "").trim();

  return [day, date && `(${date})`, time && `às ${time}`]
    .filter(Boolean)
    .join(" ");
}

function normalize(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

function includesWord(text, word) {
  return new RegExp(`\\b${word.replace("-", "[- ]?")}\\b`, "i").test(text);
}

function slotWeekday(slot) {
  const normalizedDay = normalize(slot?.day);

  for (const weekday of WEEKDAYS) {
    if (weekday.names.some((name) => includesWord(normalizedDay, name))) {
      return weekday.value;
    }
  }

  const match = String(slot?.date || "").match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/,
  );

  if (!match) return null;

  return new Date(
    Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1]), 12),
  ).getUTCDay();
}

function slotMinutes(slot) {
  const match = String(slot?.time || "").match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;

  return Number(match[1]) * 60 + Number(match[2]);
}

function periodForMinutes(minutes) {
  if (!Number.isFinite(minutes)) return null;
  if (minutes < 12 * 60) return "morning";
  if (minutes < 18 * 60) return "afternoon";
  return "evening";
}

export function extractAppointmentPreferences(value) {
  // Greetings and the infinitive "ter" are not appointment preferences.
  const text = normalize(value)
    .replace(/\b(?:segunda\s+opiniao|boa\s+(?:tarde|noite))\b/g, " ")
    .replace(/\bter (?=(?:uma?|outra|mais|alguma?|como|horarios?|vagas?|consulta|certeza|disponibilidade|opcoes|retorno|ideia|acesso|tempo|que)\b)/g, " ");
  const days = WEEKDAYS.filter((weekday) =>
    weekday.names.some((name) => includesWord(text, name)),
  ).map((weekday) => weekday.value);
  const periods = Object.entries(PERIODS)
    .filter(([, names]) => names.some((name) => includesWord(text, name)))
    .map(([period]) => period);
  const hours = [];

  for (const match of text.matchAll(/\b([01]?\d|2[0-3])(?::|h)([0-5]\d)?\b/g)) {
    hours.push(Number(match[1]) * 60 + Number(match[2] || 0));
  }

  for (const match of text.matchAll(/\b([01]?\d|2[0-3])\s*horas?\b/g)) {
    const minutes = Number(match[1]) * 60;
    if (!hours.includes(minutes)) hours.push(minutes);
  }

  return { days, periods, hours };
}

export function hasAppointmentPreference(value) {
  const preferences = extractAppointmentPreferences(value);
  return Boolean(
    preferences.days.length ||
      preferences.periods.length ||
      preferences.hours.length,
  );
}

// The initial marketing question is never a preference. Accept only a
// bounded, affirmative day/period/time added by the person. In particular,
// a symptom, refusal or free-form question cannot be echoed as availability.
export function facePreferenceForReview(addition) {
  const text = normalize(addition);
  if (!text || text.length > 220) return null;
  // The question requests availability, never a reservation or a specific slot.
  if (/^(?:qual (?:e )?o valor da|quanto custa a) (?:consulta|avaliacao) e quais (?:sao )?os horarios(?: disponiveis)?[?.!]*$/.test(text)) {
    return {manual:true, feeQuestion:true, visitRequested:true, detail:"os horários disponíveis"};
  }
  const fee = /\b(?:qual (?:e )?o (?:preco|valor|custo)|quanto (?:custa|e|fica)) (?:d[ae] |a )?(?:primeira )?(?:consulta|avaliacao)\s*[?.!]*$/;
  const preference = text.replace(fee, "").trim().replace(/\?$/, "");
  // Never turn a limit ("after 17h") into an available slot at 17h.
  // Keep the entire original message in the manual queue.
  const request = preference.replace(/[.!?]+$/, "").trim();
  const bound = request.match(/^(?:(?:eu )?(?:so (?:consigo|posso|tenho disponibilidade)|prefiro|posso) )?(depois das|apos as|antes das|a partir das|ate as) ([01]?\d|2[0-3])(?:h([0-5]\d)?|:([0-5]\d)| horas?)$/);
  if (bound) {
    const minutes = bound[3] || bound[4] || "";
    return { manual: true, feeQuestion: fee.test(text),
      detail: (/^(?:eu )?so /.test(request) ? "sua restrição de horário (" : "sua preferência (") + bound[1] + " " + bound[2] + "h" + minutes + ")" };
  }
  if (/^(?:tem|ha|atendem|voces atendem|tem horarios?|ha horarios?) (?:aos? |no |de )?sabados?$/.test(request)) {
    return { manual: true, feeQuestion: fee.test(text), detail: "se há atendimento aos sábados" };
  }
  if (/^(?:(?:qual (?:e )?|e )?o )?(?:primeiro|ultimo) horario(?: (?:disponivel|da semana|do dia|de atendimento)){0,2}$/.test(request)) {
    return { manual: true, feeQuestion: fee.test(text), detail: "qual é o " + (request.includes("ultimo") ? "último" : "primeiro") + " horário" };
  }
  const window = requestedWindow(request, { allowAlternatives:true });
  if (window && (window.reviewOnly || window.strict || window.excluded || window.monthUnknown || /cedo|se possivel|marcar|consigo/.test(request))) return {...window, feeQuestion:fee.test(text)};
  if (!hasAppointmentPreference(preference)) return null;
  const remaining = preference
    .replace(/\b(?:[01]?\d|2[0-3])(?::[0-5]\d|h(?:[0-5]\d)?|\s+horas?)\b/g, " ")
    .replace(/\b(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[- ]feira)?\b/g, " ")
    .replace(/\b(?:manha|tarde|noite|matutino|vespertino|noturno)\b/g, " ")
    .replace(/\b(?:eu|prefiro|preferencia|minha|de|na|no|pela|a|as|da|do|das|ou|e|periodo|por|favor|pode ser|tenho disponibilidade|seria|melhor|para mim|obrigada|obrigado)\b/g, " ")
    .replace(/[\s.,!;]+/g, "");
  if (remaining) return null;
  return { preference, feeQuestion: fee.test(text) };
}

export function buildFacePreferenceReceipt({ patientName, afterFee, preference, feeQuestion, detail, needsPeriod, monthUnknown, requestedTime, feeReply = "" }) {
  const { days, periods, hours } = extractAppointmentPreferences(preference);
  const day = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const period = { morning: "de manhã", afternoon: "à tarde", evening: "à noite" };
  const simple = days.length <= 1 && periods.length <= 1 && !hours.length;
  const when = simple && days.length ? [day[days[0]], period[periods[0]]].filter(Boolean).join(" ") : "";
  const name = usableProfileFirstName(patientName);
  const intro = afterFee ? "" : name ? "Olá, " + name + "! " : "Olá! ";
  if (monthUnknown && requestedTime) {
    return intro + (feeQuestion && feeReply ? feeReply + " " : "") +
      "Você pensou no dia " + requestedTime + " de qual mês? A equipe ainda precisa conferir a agenda da Dra. Amanda.";
  }
  if (feeQuestion && feeReply) {
    const handoff = detail
      ? "Pedi à equipe que confira " + detail + " na agenda da Dra. Amanda."
      : (when ? "Anotei sua preferência para " + when + ". " : "Anotei sua preferência de horário. ") +
        "Pedi à equipe que confira a agenda.";
    return intro + feeReply + " " + handoff;
  }
  if (detail?.startsWith("a disponibilidade para ") && !feeQuestion) {
    return intro + "Pedi à equipe da Dra. Amanda que confira a agenda para " + detail.slice("a disponibilidade para ".length) + "." + (needsPeriod ? " Você prefere de manhã ou à tarde?" : "");
  }
  if (detail) return intro + "Pedi à equipe que confira " + detail +
    " para a consulta com a Dra. Amanda." +
    (feeQuestion ? " Encaminhei também sua pergunta sobre o valor da consulta." : "");
  if (feeQuestion) return intro + "Encaminhei sua preferência de horário e sua pergunta sobre o valor da consulta para a equipe. O retorno será por aqui.";
  return intro + (when ? "Anotei sua preferência para " + when + ". " : "Anotei sua preferência de horário. ") +
    "A equipe vai conferir a agenda da Dra. Amanda e te responder por aqui.";
}

export function hasAppointmentPreferenceInConversation(
  value,
  recentConversation = [],
) {
  if (hasAppointmentPreference(value)) return true;

  return recentConversation
    .filter((turn) => turn?.role !== "assistant" && turn?.source !== "bruna")
    .slice(-4)
    .some((turn) => hasAppointmentPreference(turn?.text));
}

const PREFERENCE_QUESTION = "Quais dias da semana e qual período ficam melhores para você? Assim a equipe pode conferir a agenda da Dra. Amanda.";
const PRIOR_PREFERENCE_QUESTION = "Quais dias da semana e qual período você prefere para a equipe conferir a agenda da Dra. Amanda?";

export function buildAppointmentPreferenceCollectionReply({
  patientName,
  confirmPriorPreference = false,
  feeReply = "",
  introduceBruna = false,
} = {}) {
  const firstName = usableProfileFirstName(patientName);
  const greeting = firstName ? `Olá, ${firstName}!` : "Olá!";
  const opening = introduceBruna ? `${greeting} ${BRUNA_INTRODUCTION} ` : "";

  if (feeReply) {
    return opening + feeReply + (confirmPriorPreference
      ? " Se mudou sua preferência de horário, pode me avisar por aqui."
      : " Me diga quais dias e qual período ficam melhores para você. A equipe pode conferir até duas opções.");
  }
  return opening + (confirmPriorPreference
    ? "A preferência de horário que você passou para a consulta com a Dra. Amanda continua valendo?"
    : PREFERENCE_QUESTION);
}

export function isAppointmentPreferenceReply(
  value,
  recentConversation = [],
) {
  const current = normalize(value);

  if (!hasAppointmentPreference(current)) return false;

  return recentConversation.some((turn) => {
    const isClinic =
      turn?.role === "assistant" ||
      ["bruna", "equipe_humana"].includes(turn?.source);

    return (
      isClinic &&
      SCHEDULING_CONTEXT_PATTERN.test(normalize(turn?.text))
    );
  });
}

export function isAppointmentOfferAcceptance(
  value,
  recentConversation = [],
) {
  const current = String(value || "").trim();

  // These short replies accept a single invitation to check availability.
  // They never select a slot or confirm a booking.
  const acceptsCheck = /^(?:pode (?:ver|verificar|conferir|olhar)(?: (?:os )?horarios?)?|me (?:manda|mande|envie) (?:os )?horarios)(?:,? por favor)?[.!]*$/.test(normalize(current));
  if (!APPOINTMENT_ACCEPTANCE_PATTERN.test(current) && !acceptsCheck) return false;
  const history = Array.isArray(recentConversation) ? recentConversation : [];
  const lastClinic = history.findLastIndex(turn => turn?.role === "assistant" ||
    ["bruna", "equipe_humana"].includes(turn?.source));
  if (lastClinic < 0) return false;
  if (acceptsCheck && history.length !== lastClinic + 1) return false;
  // A later informational offer or refusal invalidates an older scheduling offer.
  if (history.slice(lastClinic + 1).some(turn =>
    /\b(?:nao quero|nao vou|prefiro nao|vou pensar|so estou pesquisando|agora nao|ficou caro|fora do meu orcamento|vou esperar|deixa pra depois|desisti)\b/.test(normalize(turn?.text)))) return false;
  const lastOffer = String(history[lastClinic]?.text || "");
  // A short yes cannot select among different offers or answer two questions.
  // Keep CTA detection conservative for the outbound gate, and use that same
  // owner to distinguish the objects of coordinated clauses here.
  if (assessBrunaReplyExperience({ body: lastOffer }).questionCount > 1) return false;
  const isAvailabilityOffer = offer => {
    const type = classifyBrunaCta(offer);
    const appointmentOffer = offer.match(APPOINTMENT_OFFER_PATTERN);
    return type === BRUNA_CTA_TYPES.AVAILABILITY || Boolean(appointmentOffer &&
      /\b(?:horarios?|agenda|agendar|marcar|disponibilidade|duas? opcoes)\b/.test(normalize(offer)) &&
      (!type || classifyBrunaCta(appointmentOffer[0]) === type));
  };
  // Bind the answer to the complete final question, not an earlier mention
  // or only the last fragment of a choice. Keep short title abbreviations.
  const segmentedOffer = lastOffer.replace(/(?<!\p{L})(\p{L}{1,3})\.(?=\s+\p{L})/gu, "$1");
  const questionEnd = segmentedOffer.indexOf("?");
  const question = questionEnd >= 0 ? segmentedOffer.slice(0, questionEnd) : segmentedOffer;
  const lastSentence = question.split(/[.!\n]+/).map(clause => clause.trim()).filter(Boolean).at(-1) || "";
  const offerQuestion = lastSentence.replace(/^(?:se|caso)\b[^,;.!?\n]+,\s*/i, "");
  if (!isAvailabilityOffer(offerQuestion)) return false;
  const isPreferenceObject = clause => Object.values(PERIODS).some(names => names.includes(normalize(clause))) ||
    WEEKDAYS.some(day => day.names.includes(normalize(clause)));
  const objects = offerQuestion.split(/[,;]|\b(?:e|ou)\b/i).map(clause => clause.trim()).filter(Boolean);
  // Unknown coordinated objects require clarification, in either order.
  // Descriptions separated only by a comma also remain conservative here.
  return objects.every(clause => isAvailabilityOffer(clause) ||
    isAvailabilityOffer("Posso " + clause) || isPreferenceObject(clause));
}

export function selectAppointmentSlots(slots, preferenceText = "") {
  const normalizedSlots = Array.isArray(slots) ? slots : [];
  const preferences = extractAppointmentPreferences(preferenceText);

  return normalizedSlots
    .map((slot, index) => {
      const weekday = slotWeekday(slot);
      const minutes = slotMinutes(slot);
      let score = 0;

      if (preferences.days.length) {
        score += preferences.days.includes(weekday) ? 0 : 20;
      }

      if (preferences.periods.length) {
        score += preferences.periods.includes(periodForMinutes(minutes))
          ? 0
          : 10;
      }

      if (preferences.hours.length) {
        score += preferences.hours.includes(minutes) ? 0 : 30;
      }

      return { slot, index, score };
    })
    .sort((left, right) => left.score - right.score || left.index - right.index)
    .slice(0, 2)
    .map(({ slot }) => slot);
}

// Select only supplied availability. Never infer a closing time or book a slot.
function compatibleAmandaSlots(slots, preferenceText) {
  if (asksForAppointmentAlternatives(preferenceText)) return [];
  let text = normalize(preferenceText);
  // Only discard a negated weekday when a different one is explicit.
  const veto = text.match(/^(segunda|terca|quarta|quinta|sexta|sabado|domingo)(?: feira)? nao\b(.*)$/);
  if (veto) {
    const excluded = extractAppointmentPreferences(veto[1]).days[0];
    const alternative = extractAppointmentPreferences(veto[2]).days;
    if (alternative.length !== 1 || alternative.includes(excluded)) return [];
    text = veto[2].trim();
  } else if (/\b(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)(?: feira)? nao\b/.test(text)) return [];
  if (/\b(?:almoco|meio dia|depois do trabalho|antes do trabalho|apos o expediente)\b/.test(text)) return [];
  // A prior objection or an unsupported time constraint needs a human check.
  if (/\b(?:vou pensar|vou esperar|desisti|deixa pra depois|prefiro nao|so (?:estou )?pesquisando|ficou caro|fora do meu orcamento|nao tenho interesse|nao me (?:ligue|chame|mande)|sem interesse|nao agora|nao agendar|mais pra frente|outro dia|remarcar)\b/.test(text)) return [];
  if (/\b(?:menos|exceto|entre(?: as)? (?=\d)|das? \d{1,2}(?:h\d{0,2})? as|hoje|proxim[oa]|nesta|nesse|esta semana|so (?:as )?\d{1,2}(?![\dh:])\b)\b/.test(text)) return [];
  const late = /\b(?:ultimo horario|horario mais tarde|(?:fim|final) (?:do dia|da tarde))\b/.test(text);
  const pref = extractAppointmentPreferences(text.replace(/\bboa (?:tarde|noite)\b/g, ""));
  const after = text.match(/\b(depois das|apos as|a partir das) (\d{1,2})(?:h|:)(\d{2})?\b/);
  if (/\b(?:nao (?:posso|consigo|quero|prefiro)|menos (?:na|de)|exceto|somente em|so em|antes das|ate (?:as )?\d|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/.test(text)) return [];
  if (/\b(?:nao (?:quero|preciso|vou|posso|consigo|gostaria)|agora nao|outro mes|daqui a|cancelar|desmarcar|reagendar)\b/.test(text)) return [];
  if (/\b(?:depois das|apos as|a partir das) \d{1,2}:(?!\d{2}\b)/.test(text)) return [];
  const limit = after && Number(after[2]) * 60 + Number(after[3] || 0);
  if (after && (Number(after[2]) > 23 || Number(after[3] || 0) > 59 || pref.hours.length !== 1)) return [];
  // A date or a compound restriction needs human interpretation.
  if (/\b(?:dia \d{1,2}|[0-3]?\d\/\d{1,2}|amanha|semana que vem|proxima semana|depois de|exceto|menos|nao quero|nao da)\b/.test(text) ||
      (!after && /\b(?:depois das|apos as|a partir das|ate as)\b/.test(text))) return [];
  const seen = new Set();
  const now = Date.now();
  const matches = (Array.isArray(slots) ? slots : []).filter(slot => {
    if (!slot?.date || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(slot.time) ||
        (slot.room && slot.room !== "Sala 1") ||
        (slot.professional && !/\bamanda\b/i.test(slot.professional))) return false;
    const date = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(slot.date);
    if (!date) return false;
    const iso = date[3] + "-" + date[2] + "-" + date[1];
    const parsed = new Date(iso);
    if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0,10) !== iso ||
        slotWeekday(slot) !== parsed.getUTCDay()) return false;
    // The source uses São Paulo wall time. Recheck even on a cached response.
    const start = Date.parse(iso + "T" + slot.time + ":00-03:00");
    const weekday = parsed.getUTCDay();
    const window = weekday === 1 ? [9,19] : [3,4].includes(weekday) ? [13,18] :
      weekday === 6 && slot.saturdayAuthorized === true ? [10,12] : null;
    if (!window || !Number.isFinite(start) || start <= now || slotMinutes(slot) < window[0]*60 ||
        slotMinutes(slot) + (slot.durationMinutes ?? 60) > window[1]*60) return false;
    const key = slot.date + " " + slot.time;
    if (seen.has(key)) return false;
    seen.add(key);
    const minutes = slotMinutes(slot);
    if (pref.days.length && !pref.days.includes(slotWeekday(slot))) return false;
    if (/durante a semana|dias uteis/.test(text) && [0, 6].includes(slotWeekday(slot))) return false;
    if (pref.periods.length && !pref.periods.includes(periodForMinutes(minutes))) return false;
    // For an explicit end-of-day preference never substitute an early slot.
    if (late && minutes < 16 * 60) return false;
    if (after) return after[1] === "a partir das" ? minutes >= limit : minutes > limit;
    return !pref.hours.length || pref.hours.includes(minutes);
  });
  const order = slot => slot.date.split("/").reverse().join("") + slot.time;
  matches.sort((x,y) => order(x).localeCompare(order(y)));
  if (!late) return matches.slice(0, 2);
  const byDay = new Map();
  for (const slot of matches) {
    if (!byDay.has(slot.date) || slotMinutes(slot) > slotMinutes(byDay.get(slot.date))) byDay.set(slot.date, slot);
  }
  return [...byDay.values()].slice(0, 2);
}

// A negative record wins over a stale copy, regardless of input order.
// Patient offers and team drafts require the same scheduling evidence.
function eligibleAmandaSlots(slots, {consultationType} = {}) {
  const duration = normalize(consultationType) === "retorno" ? 60 : 90;
  const rejected = new Set();
  const eligible = [];
  const key = slot => slot.date + " " + slot.time;
  for (const slot of Array.isArray(slots) ? slots : []) {
    if (!slot?.date || !slot.time) continue;
    if (slot.room && slot.room !== "Sala 1") continue;
    if (slot.professional && !/\bamanda\b/i.test(slot.professional)) continue;
    // Central v193 checks the room for a 60 min interval in v1 and omits the
    // field. Only use that contract for the original first-consultation offer.
    // An explicit duration must meet the requested interval. Never use a
    // v1 record as evidence for a return visit or automatic reservation.
    const legacyFirstVisit = !Object.hasOwn(slot, 'durationMinutes') && !consultationType;
    if ((!legacyFirstVisit && slot.durationMinutes !== duration) ||
        (slot.available != null && slot.available !== true) ||
        (slot.blocked != null && slot.blocked !== false)) {
      rejected.add(key(slot));
      continue;
    }
    if (!slot.professional || !slot.room) continue;
    eligible.push(slot);
  }
  return eligible.filter(slot => !rejected.has(key(slot)));
}

export function buildLiveConsultationOffer(slots, preferenceText = "") {
  const options = compatibleAmandaSlots(eligibleAmandaSlots(slots), preferenceText)
    .map((slot, index) => (index + 1) + ". " + displaySlot(slot));
  if (!options.length) return "";
  const heading = options.length === 1 ? "Horário disponível" : "Horários";
  const question = options.length === 1 ? "Esse horário funciona para você?" : "Qual fica melhor para você?";
  return [heading + " para a consulta presencial com a Dra. Amanda:", ...options, question].join("\n");
}

function displayPreference(value) {
  const preferences = extractAppointmentPreferences(value);
  const dayNames = preferences.days.map((day) => {
    const names = WEEKDAYS.find((weekday) => weekday.value === day)?.names;
    return (names?.[0] || "").replace("terca","terça").replace("sabado","sábado");
  });
  const periodNames = preferences.periods.map((period) => ({
    morning: "manhã",
    afternoon: "tarde",
    evening: "noite",
  })[period]);
  const parts = [];

  if (dayNames.length) parts.push(dayNames.join(" e "));
  if (periodNames.length) parts.push(`período da ${periodNames.join(" ou ")}`);
  if (preferences.hours.length === 1) {
    const minutes = preferences.hours[0];
    const qualifier = normalize(value).match(/\b(depois das|apos as|a partir das)\b/)?.[1] || "as";
    const hour = Math.floor(minutes / 60) + "h" + (minutes % 60 ? String(minutes % 60).padStart(2,"0") : "");
    parts.push(qualifier.replace("apos","após").replace(/^as$/,"às") + " " + hour);
  }

  return parts.length ? `Preferência: ${parts.join(", ")}.` : "";
}

// A previous menu can only exclude candidates from a fresh availability
// read. Never treat dates seen in a conversation as available slots.
function reviewedAlternatives(request, history, slots) {
  const match = normalize(request).match(/^(?:(?:tem|teria|ha|pode ser|prefiro|quero) )?(outro dia|outra data|outro horario|outros horarios|outras opcoes)(?: (de manha|pela manha|a tarde|de tarde))?[?!. ]*$/);
  if (!match || !Array.isArray(history)) return null;
  const turns = history.slice(-12);
  if (["patient","user"].includes(turns.at(-1)?.role) &&
      normalize(turns.at(-1).text) === normalize(request)) turns.pop();
  const last = turns.at(-1);
  if (last?.role !== "assistant" || last.messageType === "audio") return null;
  const excludeDay = ["outro dia","outra data"].includes(match[1]);
  const requestedPeriod = extractAppointmentPreferences(match[2]).periods[0];
  const excluded = new Set();
  const key = (date,time) => excludeDay ? date : date + " " + time;
  for (const turn of turns) {
    if (turn?.role !== "assistant") {
      // Earlier restrictions must be checked by the team before broadening
      // the search. Don't silently replace a stated day or time constraint.
      if (turn?.messageType === "audio") return null;
      const prior = normalize(faceTimesRequest(turn?.text)?.addition ?? turn?.text);
      const onlyPeriod = /^(?:(?:eu )?prefiro |tem outro dia )?(?:de manha|pela manha|a tarde|de tarde)[.?! ]*$/.test(prior);
      if (onlyPeriod && requestedPeriod && extractAppointmentPreferences(prior).periods[0] === requestedPeriod) continue;
      if (hasAppointmentPreference(prior) ||
          /\b(?:somente|apenas|exceto|nao posso|nao consigo|depois das|antes das|semana que vem|remarcar|retorno)\b/.test(prior)) return null;
      continue;
    }
    const text = String(turn.text || "").trim();
    const lines = text.split(/\r?\n/);
    const title = lines.findIndex(line =>
      /^(Horários|Horário disponível) para a consulta presencial com a Dra\. Amanda:$/.test(line));
    if (title < 0) {
      if (turn === last || /\b\d{2}\/\d{2}\/\d{4}\b/.test(text)) return null;
      continue;
    }
    const count = lines[title].startsWith("Horários") ? 2 : 1;
    if (lines.length !== title + count + 2 ||
        lines.at(-1) !== (count === 2 ? "Qual fica melhor para você?" : "Esse horário funciona para você?") ||
        lines.slice(0,title).some(line => /\d{2}\/\d{2}|desconsidere|cancelad|remarcar|indispon[ií]vel/i.test(line))) return null;
    for (let i=1; i<=count; i++) {
      const row = lines[title+i].match(/^([12])\. (?:([a-zçáãé-]+) )?\((\d\d\/\d\d\/\d{4})\) às ((?:[01]\d|2[0-3]):[0-5]\d)$/i);
      if (!row || Number(row[1]) !== i) return null;
      const [, , day, date, time] = row;
      const iso = date.split("/").reverse().join("-");
      const parsed = new Date(iso);
      if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0,10) !== iso ||
          (day && !WEEKDAYS.find(w => w.value === parsed.getUTCDay()).names.includes(normalize(day)))) return null;
      excluded.add(key(date,time));
    }
  }
  return compatibleAmandaSlots(slots.filter(s => !excluded.has(key(s.date,s.time))), match[2] || "");
}

function appointmentReviewOnly(action) {
  // The transport must never derive a second suggestion from internal instructions.
  return ["REVISÃO INTERNA — " + action, NO_SAFE_REVIEW_SUGGESTION].join("\n");
}

function reviewPreference(text, history) {
  const hasConstraint = value => hasAppointmentPreference(value) ||
    /\b(?:hoje|amanha|semana|mes|dia \d{1,2}|cedo|mais tarde|ultimo horario|primeiro horario|antes|depois|apenas|somente|ate as|apos as|a partir|menos|exceto|almoco|expediente|trabalho|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b|\d{1,2}\/\d{1,2}|\b(?:as|so) \d/.test(value);
  const constraints = [...new Set([...history, text].map(raw =>
    normalize(faceTimesRequest(raw)?.addition ?? raw)).filter(hasConstraint))];
  // Never merge separate day/time pairs into a broader cross-product of slots.
  if (constraints.length > 1) return null;
  const preference = constraints[0] || "";
  const { days, periods, hours } = extractAppointmentPreferences(preference);
  if ((preference && !days.length && !periods.length && !hours.length &&
       !/\b(?:ultimo horario|dias uteis|durante a semana)\b/.test(preference)) ||
      (/\b(?:as|so) \d/.test(preference) && !hours.length) ||
      (days.length > 1 && (periods.length > 1 || hours.length)) ||
      (hours.length > 1 && periods.length) ||
      /\b(?:nao|nem|exceto|menos|cedo|primeiro horario|entre|antes|ate|almoco|expediente|trabalho|hoje|amanha|semana que vem|mes que vem|dia \d{1,2})\b|\d{1,2}\/\d{1,2}/.test(preference)) return null;
  return preference;
}

export function buildAppointmentSuggestion({
  patientName,
  professional,
  slots,
  availabilityOk = Array.isArray(slots),
  consultationType,
  recentConversation = [],
  preferenceText = "",
}) {
  const history = Array.isArray(recentConversation) ? recentConversation.slice(-12) : [];
  const patientTurns = history.filter(turn => ["patient","user"].includes(turn?.role))
    .map(turn => String(turn.text || ""));
  const request = [...patientTurns, preferenceText].join("\n");
  const clinician = professionalByKey(professional);
  const text = normalize(request);
  if (!isAutomatedAppointmentProfessional(professional) || clinician.key !== professional ||
      /\b(?:dra?|doutora?)\.?\s+(?!(?:amanda|daniel)\b)[a-z]{3,}\b/.test(text) ||
      resolveAutomatedAppointmentProfessional({ text: request, professionalHint: professional }) !== clinician.displayName) {
    return appointmentReviewOnly("Confirme com qual profissional a pessoa quer se consultar antes de oferecer horários.");
  }
  const opening = openingContext(preferenceText);
  if (opening.stop || opening.paused || opening.declined ||
      /\b(?:nao (?:quero|tenho interesse|me (?:chame|ligue|mande)|agendar)|agora nao|prefiro nao|vou pensar|vou esperar|desisti|ficou caro|fora do meu orcamento|so (?:estou )?pesquisando|deixa pra depois|sem interesse)\b/.test(text))
    return appointmentReviewOnly(clinician.displayName + ". Há sinal de pausa ou objeção. Confira a conversa e a autorização antes de qualquer contato. Não oferecer horários.");
  if (/\b(?:remarcar|reagendar|desmarcar|cancelar|trocar (?:o )?horario|nao consigo ir)\b/.test(text))
    return appointmentReviewOnly(clinician.displayName + ". Confira a reserva atual e o pedido de alteração com a equipe antes de sugerir outra data.");

  const remote = /\b(?:online|on[- ]line|teleconsulta|videochamada|videoconsulta|remot[oa]|a distancia|por video|chamada de video|videoconferencia|virtual)\b/;
  // An assistant's mention of an in-person visit cannot discard a patient's online request.
  const modality = [...patientTurns, preferenceText]
    .findLast(value => remote.test(normalize(value)) || /\bpresencial\b/.test(normalize(value))) ||
    [consultationType, ...history.map(turn => turn?.text)].findLast(value => remote.test(normalize(value)));
  const remoteRequest = remote.test(normalize(modality));
  if ((remoteRequest && latestConsultationModality(modality) !== "remote") ||
      (/\bpresencial\b/.test(normalize(modality)) && latestConsultationModality(modality) !== "presencial"))
    return appointmentReviewOnly("Confirme se a consulta é online ou presencial antes de verificar horários.");

  const readOk = availabilityOk === true && Array.isArray(slots);
  const failedRead = "Não foi possível consultar a agenda. Confira a disponibilidade antes de responder.";
  const eligible = readOk && !remoteRequest && professional === "amanda"
    ? eligibleAmandaSlots(slots, {consultationType}).filter(slot =>
      professionalByKey(slot.professional)?.key === professional &&
      (!slot.day || WEEKDAYS.some(day => day.names.includes(normalize(slot.day))))) : [];
  if (asksForAppointmentAlternatives(preferenceText)) {
    const choices = !consultationType || normalize(consultationType) === "consulta nova"
      ? reviewedAlternatives(preferenceText,history,eligible) : null;
    if (!choices?.length) {
      return appointmentReviewOnly([clinician.displayName + ". Pedido de alternativa.",
        !readOk && failedRead,
        "Conferir as opções anteriores e as restrições na conversa antes de sugerir um novo horário."].filter(Boolean).join("\n"));
    }
    return ["AGENDAMENTO — Dra. Amanda",displayPreference(preferenceText),
      "Conferir a preferência e a Sala 1 antes de responder.",
      "Sugestão para copiar após conferir:",
      buildLiveConsultationOffer(choices)].filter(Boolean).join("\n");
  }

  const preference = reviewPreference(preferenceText, patientTurns);
  if (preference === null) {
    return appointmentReviewOnly([clinician.displayName + ". Confira as restrições de dia e horário na conversa antes de propor opções.",
      !readOk && failedRead].filter(Boolean).join("\n"));
  }
  const normalizedSlots = professional === "amanda"
    ? compatibleAmandaSlots(eligible, preference)
    : readOk && !remoteRequest && !preference
      ? selectAppointmentSlots(slots.filter(slot => slot?.room === "Sala 2" &&
          professionalByKey(slot.professional)?.key === professional && !slot.blocked && slot.available !== false &&
          /^\d{2}\/\d{2}\/\d{4}$/.test(slot.date) && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(slot.time) &&
          Date.parse(slot.date.split("/").reverse().join("-") + "T" + slot.time + ":00-03:00") > Date.now()))
      : [];
  const patientFirstName = usableProfileFirstName(patientName);
  const greeting = patientFirstName ? "Olá, " + patientFirstName + "!" : "Olá!";
  const subject = (remoteRequest ? "consulta online" : "consulta") + " com " +
    (professional === "amanda" ? "a " : "o ") + clinician.displayName;
  const detail = requestedWindow(preference)?.when;
  const preferenceNote = detail ? "Preferência: " + detail + "." : displayPreference(preference);

  if (!normalizedSlots.length) {
    const reason = !readOk ? failedRead
      : remoteRequest ? "Conferir a agenda de atendimento online. Não usar horários presenciais."
      : !slots.length ? "Não há horários disponíveis na consulta à agenda."
      : "Conferir duração, sala e preferência antes de propor horários.";
    const when = detail ? (/^(?:sábado|domingo)/.test(detail) ? "no " : "na ") + detail : "dentro da sua preferência";
    const reply = preference
      ? greeting + " Para a " + subject + ", vou conferir se há horário " + when + " e te respondo por aqui."
      : greeting + " Vou conferir os horários disponíveis para a " + subject + ". Quais dias e períodos funcionam melhor para você?";
    return ["AGENDAMENTO — revisão necessária", clinician.displayName, preferenceNote,
      reason, "Só use a sugestão se assumir a conferência e ainda houver resposta pendente.",
      "Sugestão para copiar ao paciente:", reply].filter(Boolean).join("\n");
  }

  const options = normalizedSlots.map((slot, index) => {
    const weekday = WEEKDAYS[slotWeekday(slot)];
    const day = weekday.names.includes(normalize(slot.day)) ? slot.day : "";
    return (index + 1) + ". " + displaySlot({...slot, day});
  });
  // Only bounded, validated fields reach the draft. Never cut a reply mid-sentence.
  return [
    "AGENDAMENTO — " + clinician.displayName,
    preferenceNote,
    "Confira a disponibilidade e a sala antes de responder.",
    "Sugestão para copiar ao paciente:",
    greeting + " Para a " + subject + ", há " + (options.length === 1 ? "uma opção na agenda" : "duas opções reais na agenda") + ":",
    ...options,
    options.length === 1 ? "Esse horário funciona para você?" : "Alguma delas funciona para você?",
  ].filter(Boolean).join("\n");
}

export function isAppointmentAlertEnabled(env = process.env) {
  return String(env.WHATSAPP_APPOINTMENT_REVIEW_ENABLED || "")
    .trim()
    .toLowerCase() === "true";
}

// A complete request or an explicit clock/alternative is for human review.
// Never turn a time limit into a slot, or mix the two days' periods.
const VISIT_PREFIX = /^(?:(?:oi|ola)[!,.]? )?(?:eu )?(?:quero|queria|gostaria de) (?:marcar|agendar) (?:uma |a )?(?:primeira )?(?:consulta|avaliacao)(?: com a dra\.? amanda)?(?: (?:para|de|sobre) (?:mastopexia(?: com protese)?|protese de mama|mamoplastia redutora|abdominoplastia|cirurgia de mama|(?:cirurgia de )?contorno corporal|lifting facial|lifting cervical|blefaroplastia|lipoaspiracao))?(?:[,.!;]? )/;
const REVIEW_DAY = /^(?:(?:na|no|para|pra) )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?(?:,? (.*))?$/;
const REVIEW_TIME = /^(as|depois das|apos as|antes das|a partir das|ate as) ([01]?\d|2[0-3])(?:h([0-5]\d)?|:([0-5]\d)| horas?)$/;

function reviewDay(clause) {
  const match = REVIEW_DAY.exec(clause);
  if (!match) return null;
  const [, name, period = ""] = match;
  const clock = REVIEW_TIME.exec(period);
  if (!clock && !/^(?:de manha|pela manha|a tarde|a noite|cedo)?$/.test(period)) return null;
  const day = name.replace("terca","terça").replace("sabado","sábado");
  const time = clock
    ? clock[1].replace(/^as$/, "às").replace(/^apos /,"após ").replace(/^ate /,"até ") +
      " " + clock[2] + "h" + (clock[3] || clock[4] || "")
    : period.replace("manha","manhã").replace(/^a /,"à ");
  return { day, time, exact:clock?.[1] === "as", clock:Boolean(clock) };
}

function manualConsultationWindow(value, allowAlternatives) {
  const spoken = withoutTrailingAreaReference(value);
  const text = normalize(spoken).replace(/\s+/g," ").replace(/[?.!]+$/, "");
  const prefix = VISIT_PREFIX.exec(text);
  if (!prefix && spoken !== String(value || "").trim()) return null;
  const clause = text.slice(prefix?.[0].length || 0)
    .replace(/^(?:posso ir|prefiro|pode ser|(?:eu )?(?:so|apenas|somente) (?:consigo|posso)(?: ir)?) /, "");
  const choices = clause.split(" ou ");
  if (choices.length > (allowAlternatives ? 2 : 1)) return null;
  const [first, second] = choices.map(reviewDay);
  if (!first || (choices.length === 2 && (!second || second.day === first.day))) return null;
  if (!prefix && !second && !first.exact) return null;
  const only = /\b(?:so|apenas|somente) (?:consigo|posso)\b/.test(text);
  const when = [first.day, first.time, second && "ou", second?.day, second?.time].filter(Boolean).join(" ");
  return { manual:true, reviewOnly:true, visitRequested:Boolean(prefix), when, needsPeriod:!first.time && !second?.time,
    strict:only || first.clock || Boolean(second?.clock),
    detail:"a disponibilidade para " + (only ? "somente " : "") + when };
}

// Only return a bounded preference. Never copy arbitrary prose to the receipt.
export function requestedWindow(value, { allowAlternatives = false } = {}) {
  const manual = manualConsultationWindow(value, allowAlternatives);
  if (manual) return manual;
  const text = normalize(value).replace(/\s+/g," ").replace(/[?.!]+$/, "");
  const day = "(domingo|segunda|terca|quarta|quinta|sexta|sabado)";
  const exact = text.match(/^dia ([1-9]|[12]\d|3[01]) as ([01]?\d|2[0-3])h(?: da)?$/);
  if (exact) return { manual:true, monthUnknown:true, requestedTime:exact[1] + " às " + exact[2] + "h", detail:"o mês e a disponibilidade para o dia " + exact[1] + " às " + exact[2] + "h" };
  const match = text.match(new RegExp("^(?:(?:quinta|sexta|segunda|terca|quarta) nao, |(?:quanto custa a (?:consulta|avaliacao) e )?(?:queria marcar|quero marcar|tem|(?:eu )?(?:so|apenas|somente) (?:consigo|posso)|pode ser|prefiro|quero agendar) )?(?:na |pra |para )?" + day + "(?:-feira)?(?: (cedo|de manha|pela manha|a tarde|a noite|(?:depois das|apos as|antes das|a partir das|ate as) (?:[01]?\\d|2[0-3])h(?:[0-5]\\d)?))?(?:,? se possivel|\\? quero marcar)?$"));
  if (!match) return null;
  const period = (match[2] || "").replace("manha","manhã").replace(/^a (tarde|noite)/,"à $1").replace(/^apos /,"após ").replace(/^ate /,"até ");
  const when = [match[1].replace("terca","terça").replace("sabado","sábado"),period].filter(Boolean).join(" ");
  return { manual:true, when, detail:"a disponibilidade para " + (/(?:so|apenas|somente) (?:consigo|posso) /.test(text) ? "somente " : "") + when, needsPeriod:!period,
    strict:/^(?:depois|após|antes|a partir|até)/.test(period) || /(?:so|apenas|somente) (?:consigo|posso) /.test(text), excluded:text.match(/^(\w+) nao, /)?.[1] };
}

// Echo only explicit alternatives, without interpreting a date or inferring availability.
export function datedAlternatives(value) {
  const clause = normalize(value).match(/\btenho disponibilidade ([^.?!]+)[.?!]/)?.[1];
  if (!clause) return "";
  const options = clause.split(/,?\s+(?:e|ou)\s+/);
  if (options.length < 2 || options.length > 3) return "";
  const labels = options.map(option=>{
    const m = option.trim().match(/^(?:na |no )?(segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:-feira)?,? ([1-9]|[12]\d|3[01]) de (janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro),? (pela manha|de manha|a tarde|o dia todo)$/);
    if (!m) return "";
    const period = m[4]==="o dia todo" ? "o dia todo" : m[4]==="a tarde" ? "à tarde" : "pela manhã";
    return m[1].replace("terca","terça").replace("sabado","sábado") + ", " + m[2] + " de " + m[3].replace("marco","março") + ", " + period;
  });
  return labels.every(Boolean) ? labels.join(" ou ") : "";
}

// Link a short answer only to an immediately preceding first-visit exchange.
// No free-form patient text is copied into a proposal or appointment record.
export function firstVisitPreferenceAnswer(text, history, at, feeReply = "") {
  if (!Array.isArray(history) || history.length !== 2) return null;
  const [request, question] = history;
  const elapsed = Date.parse(at) - Date.parse(question?.at);
  if (question?.role !== "assistant" || question.source !== "bruna" ||
      request?.role !== "patient" || request.source !== "paciente" ||
      question.messageType === "audio" || request.messageType === "audio" ||
      !Number.isFinite(elapsed) || elapsed < 0 || elapsed > 24 * 60 * 60 * 1000 ||
      !(Date.parse(request.at) <= Date.parse(question.at)) ||
      latestConsultationModality(request.text) === "remote" ||
      /\b(?:retorno|cancelar|remarcar|daniel|online|video|teleconsulta|depois das|antes das|semana que vem|amanha)\b/.test(normalize(request.text))) return null;
  const value = normalize(text).replace(/[!?. ]+$/,"");
  const questionText = String(question.text || "");
  // Only the patient's new explicit scheduling request opens a review after
  // the standard in-person fee. Never interpret a day alone as consent.
  const prior = feeReply && questionText.includes(feeReply) ? openingContext(request.text) : null;
  if (prior && !prior.human && !prior.paused && !prior.interestEnded &&
      /\b(?:consulta|avaliacao)\b/.test(normalize(request.text)) &&
      !prior.stop && !prior.declined &&
      !/\b(?:filh[oa]|menor|crianca|mae|pai|nao quero|desisti)\b/.test(normalize(request.text)) &&
      /^(?:(?:eu )?(?:quero|queria|gostaria de) (?:marcar|agendar)|tem horarios?) /.test(value)) {
    const window = requestedWindow(value.replace(/^tem horarios? /,"tem "), {allowAlternatives:true});
    if (window?.when) return {...window,reviewOnly:true,afterFee:true};
  }
  if ((questionText.endsWith(PREFERENCE_QUESTION) || questionText.endsWith(PRIOR_PREFERENCE_QUESTION)) &&
      !hasAppointmentPreference(request.text)) {
    const window = requestedWindow(text, { allowAlternatives:true });
    if (window && !/quanto custa/.test(value)) return window;
    const period = /^(?:prefiro )?(de manha|pela manha|a tarde|a noite)$/.exec(value)?.[1];
    if (period) {
      const when = period.replace("manha","manhã").replace(/^a /,"à ");
      return {when,manual:true,detail:"a disponibilidade para o período " + when};
    }
  }
  const day = requestedWindow(request.text);
  if (!day?.monthUnknown || !questionText.endsWith("Você pensou no dia " + day.requestedTime +
      " de qual mês? A equipe ainda precisa conferir a agenda da Dra. Amanda.")) return null;
  const month = /^(?:(?:em|de) )?(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)$/.exec(value)?.[1];
  if (!month) return null;
  const [number, time] = day.requestedTime.split(" às ");
  if (Number(number) > (month === "fevereiro" ? 29 : ["abril","junho","setembro","novembro"].includes(month) ? 30 : 31)) {
    return {manual:true,detail:"a data solicitada, pois o dia e o mês precisam ser revistos"};
  }
  const when = "o dia " + number + " de " + month.replace("marco","março") + " às " + time;
  return {manual:true,dated:true,when,detail:"a disponibilidade para " + when};
}
