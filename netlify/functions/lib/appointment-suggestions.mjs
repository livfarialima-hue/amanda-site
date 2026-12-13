import { BRUNA_INTRODUCTION } from "./patient-facing-identity.mjs";
import { usableProfileFirstName } from "./profile-name.mjs";
import { assessBrunaReplyExperience, classifyBrunaCta, BRUNA_CTA_TYPES } from "./bruna-conversion-experience.mjs";

const MAX_ALERT_TEXT_LENGTH = 650;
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

function limitText(value, maximumLength = MAX_ALERT_TEXT_LENGTH) {
  return Array.from(String(value || "").trim())
    .slice(0, maximumLength)
    .join("");
}

function displayProfessional(value) {
  return value === "daniel" ? "Dr. Daniel" : "Dra. Amanda";
}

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
  const text = normalize(value).replace(/\bsegunda\s+opiniao\b/g, " ");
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
  const fee = /\b(?:qual (?:e )?o (?:preco|valor|custo)|quanto (?:custa|e|fica)) (?:d[ae] |a )?(?:primeira )?(?:consulta|avaliacao)\s*[?.!]*$/;
  const preference = text.replace(fee, "").trim().replace(/\?$/, "");
  // Never turn a limit ("after 17h") into an available slot at 17h.
  // Keep the entire original message in the manual queue.
  const request = preference.replace(/[.!?]+$/, "").trim();
  const bound = request.match(/^(?:(?:eu )?(?:so (?:consigo|posso|tenho disponibilidade)|prefiro|posso) )?(depois das|apos as|antes das|a partir das|ate as) ([01]?\d|2[0-3])(?:h([0-5]\d)?|:([0-5]\d)| horas?)$/);
  if (bound) {
    const minutes = bound[3] || bound[4] || "";
    return { manual: true, feeQuestion: fee.test(text),
      detail: "sua preferência (" + bound[1] + " " + bound[2] + "h" + minutes + ")" };
  }
  if (/^(?:tem|ha|atendem|voces atendem|tem horarios?|ha horarios?) (?:aos? |no |de )?sabados?$/.test(request)) {
    return { manual: true, feeQuestion: fee.test(text), detail: "se há atendimento aos sábados" };
  }
  if (/^(?:(?:qual (?:e )?|e )?o )?(?:primeiro|ultimo) horario(?: (?:disponivel|da semana|do dia|de atendimento)){0,2}$/.test(request)) {
    return { manual: true, feeQuestion: fee.test(text), detail: "qual é o " + (request.includes("ultimo") ? "último" : "primeiro") + " horário" };
  }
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

export function buildFacePreferenceReceipt({ patientName, preference, feeQuestion, detail, feeReply = "" }) {
  const { days, periods, hours } = extractAppointmentPreferences(preference);
  const day = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const period = { morning: "de manhã", afternoon: "à tarde", evening: "à noite" };
  const simple = days.length <= 1 && periods.length <= 1 && !hours.length;
  const when = simple && days.length ? [day[days[0]], period[periods[0]]].filter(Boolean).join(" ") : "";
  const name = usableProfileFirstName(patientName);
  const intro = name ? "Olá, " + name + "! " : "Olá! ";
  if (feeQuestion && feeReply) {
    const handoff = detail
      ? "Pedi à equipe que confira " + detail + " na agenda da Dra. Amanda."
      : (when ? "Anotei sua preferência para " + when + ". " : "Anotei sua preferência de horário. ") +
        "Pedi à equipe que confira a agenda.";
    return intro + feeReply + " " + handoff;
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

export function buildAppointmentPreferenceCollectionReply({
  patientName,
  confirmPriorPreference = false,
  feeReply = "",
  introduceBruna = false,
} = {}) {
  const firstName = usableProfileFirstName(patientName);
  const greeting = firstName ? `Olá, ${firstName}!` : "Olá!";
  const introduction = introduceBruna
    ? ` ${BRUNA_INTRODUCTION}`
    : "";

  if (feeReply) {
    return greeting + introduction + " " + feeReply + (confirmPriorPreference
      ? " Se mudou sua preferência de horário, pode me avisar por aqui."
      : " Me diga quais dias e qual período você prefere para eu conferir até duas opções com a equipe.");
  }
  if (confirmPriorPreference) {
    return greeting + introduction + " Para a consulta com a Dra. Amanda, a preferência de horário que você indicou continua valendo?";
  }
  return `${greeting}${introduction} Claro, posso te ajudar com o agendamento. Quais dias da semana e qual período — manhã ou tarde — costumam funcionar melhor para você?`;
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

  if (!APPOINTMENT_ACCEPTANCE_PATTERN.test(current)) return false;
  const history = Array.isArray(recentConversation) ? recentConversation : [];
  const lastClinic = history.findLastIndex(turn => turn?.role === "assistant" ||
    ["bruna", "equipe_humana"].includes(turn?.source));
  if (lastClinic < 0) return false;
  // A later informational offer or refusal invalidates an older scheduling offer.
  if (history.slice(lastClinic + 1).some(turn =>
    /\b(?:nao quero|nao vou|prefiro nao|vou pensar|so estou pesquisando)\b/.test(normalize(turn?.text)))) return false;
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
  const text = normalize(preferenceText);
  const late = /\b(?:ultimo horario|horario mais tarde|(?:fim|final) (?:do dia|da tarde))\b/.test(text);
  const pref = extractAppointmentPreferences(text.replace(/\bboa (?:tarde|noite)\b/g, ""));
  const after = text.match(/\b(depois das|apos as|a partir das) (\d{1,2})(?:h|:)(\d{2})?\b/);
  if (/\b(?:nao (?:posso|consigo|quero|prefiro)|menos (?:na|de)|exceto|somente em|so em|antes das|ate (?:as )?\d|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/.test(text)) return [];
  if (/\b(?:nao (?:quero|preciso|vou|posso|consigo|gostaria)|agora nao|outro mes|daqui a|cancelar|desmarcar|reagendar)\b/.test(text)) return [];
  const limit = after && Number(after[2]) * 60 + Number(after[3] || 0);
  if (after && (Number(after[2]) > 23 || Number(after[3] || 0) > 59 || pref.hours.length !== 1)) return [];
  // A date or a compound restriction needs human interpretation.
  if (/\b(?:dia \d{1,2}|[0-3]?\d\/\d{1,2}|amanha|semana que vem|proxima semana|depois de|exceto|menos|nao quero|nao da)\b/.test(text) ||
      (!after && /\b(?:depois das|apos as|a partir das|ate as)\b/.test(text))) return [];
  const seen = new Set();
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

export function buildLiveConsultationOffer(slots, preferenceText = "") {
  const unique = new Map();
  for (const slot of slots || []) {
    if (!/\bamanda\b/i.test(slot?.professional) || slot.room !== "Sala 1" ||
        !/^\d{2}\/\d{2}\/\d{4}$/.test(slot.date) || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(slot.time)) continue;
    unique.set(slot.date + " " + slot.time, slot);
  }
  const options = compatibleAmandaSlots([...unique.values()], preferenceText)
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
    return names?.[0] || "";
  });
  const periodNames = preferences.periods.map((period) => ({
    morning: "manhã",
    afternoon: "tarde",
    evening: "noite",
  })[period]);
  const parts = [];

  if (dayNames.length) parts.push(dayNames.join(" e "));
  if (periodNames.length) parts.push(`período da ${periodNames.join(" ou ")}`);

  return parts.length ? `Preferência: ${parts.join(", ")}.` : "";
}

export function buildAppointmentSuggestion({
  patientName,
  professional,
  procedure,
  slots,
  preferenceText = "",
}) {
  const clinician = displayProfessional(professional);
  const normalizedSlots = professional === "amanda"
    ? compatibleAmandaSlots(slots, preferenceText)
    : selectAppointmentSlots(slots, preferenceText);
  const procedureLabel = String(procedure || "").trim();
  const subject = procedureLabel
    ? `a avaliação de ${procedureLabel.replaceAll("_", " ")}`
    : "a avaliação";
  const patientFirstName = usableProfileFirstName(patientName);
  const patientGreeting = patientFirstName
    ? `Olá, ${patientFirstName}!`
    : "Olá!";

  if (!normalizedSlots.length) {
    const fallbackReply = String(preferenceText || "").trim()
      ? `${patientGreeting} Vou conferir outras opções compatíveis com essa preferência e retorno por aqui assim que possível.`
      : `${patientGreeting} Vou conferir os horários disponíveis com a equipe e retorno por aqui. Se puder me dizer quais dias e se manhã ou tarde costumam funcionar melhor, isso ajuda a buscar opções mais adequadas.`;

    return limitText(
      [
        "AGENDAMENTO — revisão necessária",
        `${patientFirstName || "Paciente"} pediu horários para ${subject} com ${clinician}.`,
        displayPreference(preferenceText),
        slots?.length ? "Revisar a preferência antes de propor horários." : "Não há horários disponíveis cadastrados em Datas Consulta.",
        "Sugestão para copiar ao paciente:",
        fallbackReply,
      ].filter(Boolean).join("\n"),
    );
  }

  const options = normalizedSlots
    .map((slot, index) => `${index + 1}. ${displaySlot(slot)}`)
    .join("\n");
  return limitText(
    [
      `AGENDAMENTO — ${clinician}`,
      displayPreference(preferenceText),
      "Sugestão para copiar ao paciente:",
      `${patientGreeting} ${clinician} consegue avaliar esse ponto e explicar qual abordagem faz mais sentido. Neste momento, há ${normalizedSlots.length === 1 ? "uma opção na agenda" : "duas opções reais na agenda"} para ${subject}:`,
      options,
      normalizedSlots.length === 1 ? "Esse horário funciona para você?" : "Alguma delas funciona para você? Se não, me diga quais dias ou períodos costumam ser melhores e procuro outras opções.",
    ].filter(Boolean).join("\n"),
  );
}

export function isAppointmentAlertEnabled(env = process.env) {
  return String(env.WHATSAPP_APPOINTMENT_REVIEW_ENABLED || "")
    .trim()
    .toLowerCase() === "true";
}
