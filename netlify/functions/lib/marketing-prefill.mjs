export const MARKETING_PREFILL_TEMPLATE_ID = "procedure_evaluation_v1";

const CAMPAIGN_REFERENCE_CODE_PATTERN = /\b(?:M26|G26)[A-Z0-9_-]+\b/i;

export function normalizeMarketingPrefillTemplateId(value) {
  const normalized = String(value || "").trim().toLowerCase();
  return normalized === MARKETING_PREFILL_TEMPLATE_ID ? normalized : "";
}

export function foldMarketingText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function isSiteServicePickerPrefill(text) {
  const normalizedText = foldMarketingText(text);
  return (
    /\borigem do contato\s*:\s*site liv faria lima\b/i.test(
      normalizedText,
    ) &&
    /\bgostaria de (?:agendar|marcar) uma consulta\b/i.test(
      normalizedText,
    ) &&
    /\bcirurgia plastica\/estetica\b/i.test(normalizedText) &&
    /\bcardiologia\b/i.test(normalizedText)
  );
}

export function inboundReplyPriority(text) {
  const normalizedText = foldMarketingText(text);
  if (isSiteServicePickerPrefill(normalizedText)) return 10;
  if (/^(?:oi|ola|bom dia|boa tarde|boa noite)[!.\s]*$/i.test(normalizedText)) {
    return 30;
  }
  return 100;
}

export function isLikelyMarketingPrefilledMessage({ templateId } = {}) {
  return Boolean(normalizeMarketingPrefillTemplateId(templateId));
}

export function hasCampaignReferenceCode(value) {
  return CAMPAIGN_REFERENCE_CODE_PATTERN.test(String(value || ""));
}

// Only the site emits these machine lines. The full message remains available
// to attribution. Never discard another line, e.g. a question after the code.
const FACE_REFERENCE = /(?:^|\r?\n)Ref\.[ \t]+[A-Za-z0-9_-]{1,220}-(?:home|avaliacao-facial|blefaroplastia(?:-preco)?|lifting-facial(?:-preco)?)(?=[ \t]*(?:\r?\n|$))/i;

// Only recognize the new transport suffixes alongside a literal website
// opening. Keep the original attribution text, including any patient addition.
const AREA_REFERENCE = /(?:^|\r?\n)Ref\.[ \t]+[A-Za-z0-9_-]{1,220}-(?:mastopexia|mastopexia-com-protese|mamoplastia-redutora|protese-de-mama|injetaveis|lifting-cervical|lipo-de-papada|lip-lifting|otoplastia|lipoaspiracao|abdominoplastia|pos-bariatrica|braquioplastia|ninfoplastia|mama|contorno-corporal|custos-cirurgia-(?:mama|corporal)|procedimentos)(?=[ \t]*(?:\r?\n|$))/i;
// New exact openings reuse the same preference collection as the area pages.
// Pediatric contact remains for individual review, never an automatic slot.
const PROCEDURE_TOPICS = ["mastopexia", "mastopexia com prótese", "mamoplastia redutora", "prótese de mama", "procedimentos injetáveis", "cervicoplastia (lifting cervical)", "lipo de papada", "lip lifting", "otoplastia", "lipoaspiração", "abdominoplastia", "cirurgia pós-bariátrica", "braquioplastia", "ninfoplastia"];
const AREA_TOPICS = [...PROCEDURE_TOPICS, "cirurgia de mama", "cirurgia de contorno corporal", "cirurgia plástica"];

// A patient can replace the entire opening while keeping its final reference.
// Use this view only for matching an affirmative, complete consultation request.
export function withoutTrailingAreaReference(value) {
  const text = String(value || "").trim();
  const suffix = AREA_REFERENCE.exec(text);
  return suffix?.index > 0 && suffix.index + suffix[0].length === text.length
    ? text.slice(0, suffix.index).trimEnd() : text;
}
// Match only complete guide questions. Never discard text added by a patient.
const ADULT_OTO_INFO = "Olá! Tenho interesse em otoplastia em adultos com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.";
const FIRST_VISIT_TIMES = "Olá! Gostaria de saber quais horários estão disponíveis para uma primeira consulta com a Dra. Amanda.";
const GUIDE_QUESTIONS = new Map([
  [ADULT_OTO_INFO, "adult_ear_visit"],
  ["Olá! Gostaria de saber como funciona o orçamento de uma cirurgia com a Dra. Amanda.", "area_cost"],
  ["Olá! Gostaria de tirar uma dúvida com a equipe sobre a avaliação facial com a Dra. Amanda.", "face_question"],
  ["Olá! Gostaria de entender como funciona a avaliação facial com a Dra. Amanda.", "face_visit"],
  ["Olá! Gostaria de saber como funciona a primeira consulta com a Dra. Amanda.", "first_visit"],
  ["Olá! Tenho uma dúvida sobre a diferença entre lipo de papada e lifting cervical. Como isso é avaliado?", "neck_options"],
  ["Olá! Quem me acompanha depois de uma cirurgia com a Dra. Amanda?", "follow_up"],
  ...["lifting facial", "blefaroplastia", "cervicoplastia (lifting cervical)"].map(topic =>
    ["Olá! Estou pensando em fazer " + topic + " e quero conversar sobre a volta ao trabalho na consulta com a Dra. Amanda.", "work_planning"]),
  ...["cirurgia de mama", "cirurgia de contorno corporal"].map(area =>
    ["Olá! Gostaria de entender o que está incluído no orçamento de uma " + area + " com a Dra. Amanda.", "area_cost"]),
  ["Olá! Qual é a diferença entre lifting facial e tratamentos injetáveis?", "face_comparison"],
  ["Olá! Qual é a diferença entre lip lifting e preenchimento labial?", "lip_comparison"],
  ["Olá! Qual é a diferença entre otomodelação e otoplastia?", "ear_comparison"],
  ["Olá! Gostaria de entender o que entra no orçamento de uma cirurgia plástica facial.", "facial_cost"],
  ["Olá! Como funciona o preparo para a ninfoplastia?", "intimate_prep"],
  ["Olá! Como a Dra. Amanda avalia se a mastopexia pode ser feita com ou sem prótese?", "implant_question"],
  ["Olá! Gostaria de falar com a equipe da Dra. Amanda sobre cuidados com a cicatriz.", "scar_question"],
  ["Olá! Gostaria de saber como funciona o preparo para a cirurgia e o que levar à consulta.", "prep_question"]
].map(([text,intent])=>[foldMarketingText(text),intent]));

export function guideQuestionIntent(value) {
  const question = String(value || "").trim()
    .replace(/ Ref\. OT01$/i, "")
    .replace(/(?:\r?\n)+JID:\s*J1_[A-Za-z0-9_-]{22}\.?$/i,"")
    .replace(/(?:\r?\n)+(?:Ref\. [A-Za-z0-9_-]{1,220}|Referência: (?:conteúdo educativo|custos de cirurgia (?:plástica )?facial))$/iu,"");
  return GUIDE_QUESTIONS.get(foldMarketingText(question));
}

const AREA_SLOTS = AREA_TOPICS.map(area =>
  "Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda sobre " + area + ".");
const AREA_QUESTIONS = new Map([...AREA_TOPICS, "tratamentos sem cirurgia"].map(area =>
  ["Olá! Gostaria de tirar uma dúvida com a equipe da Dra. Amanda sobre " + area + ".", area]));
const FIRST_VISIT_QUESTION = "Olá! Gostaria de tirar uma dúvida com a equipe sobre a primeira consulta com a Dra. Amanda.";
AREA_QUESTIONS.set(FIRST_VISIT_QUESTION, "a primeira consulta com a Dra. Amanda");
const AREA_OPENINGS = [
  ...AREA_SLOTS,
  ...AREA_QUESTIONS.keys(),
  ...["cirurgia de mama", "cirurgia de contorno corporal"].map(area =>
    "Olá! Gostaria de entender o que está incluído no orçamento de uma " + area + " com a Dra. Amanda."),
];

const ADULT_OTO_TIMES = "Olá! Quais são os horários disponíveis para uma consulta de otoplastia em adultos com a Dra. Amanda?";
const ADULT_OTO_REFERENCE = /(?:\r?\n| )Ref\.[ \t]+(?:[A-Za-z0-9_-]{1,220}-)?OT01(?=[ \t]*(?:\r?\n|$))/i;
export function faceConversationText(value) {
  const raw = String(value || "");
  if (raw.startsWith(FIRST_VISIT_TIMES)) {
    return raw.replace(/(?:^|\r?\n)Ref\.[ \t]+(?:[A-Za-z0-9_-]{1,220}-)?consulta(?=[ \t]*(?:\r?\n|$))/i, "").trim();
  }
  const adultOpening = [ADULT_OTO_TIMES, ADULT_OTO_INFO].some(phrase => raw.startsWith(phrase) && /\s/.test(raw.charAt(phrase.length)));
  const reference = adultOpening && ADULT_OTO_REFERENCE.test(raw) ? ADULT_OTO_REFERENCE :
    FACE_REFERENCE.test(raw) ? FACE_REFERENCE : AREA_REFERENCE;
  if (reference === AREA_REFERENCE &&
      (!AREA_REFERENCE.test(raw) || !AREA_OPENINGS.some(phrase => raw.startsWith(phrase) &&
        /\s/.test(raw.charAt(phrase.length))))) return raw;
  const spoken = raw.replace(reference, "")
    .replace(/(?:^|\r?\n)(?:GCLID|GBRAID|WBRAID|FBCLID):[ \t]+[A-Za-z0-9_.-]+[ \t]*(?=\r?\n|$)/gi, "")
    .trim();
  return spoken || raw;
}

// Exact text can request a preference even without attribution. It cannot
// assert an origin, qualify the lead or authorize an appointment.
const SLOT_REQUESTS = new Set([
  FIRST_VISIT_TIMES,
  ADULT_OTO_TIMES,
  ...AREA_SLOTS,
  "Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda.",
  "Olá! Gostaria de saber quais horários estão disponíveis para uma avaliação facial com a Dra. Amanda.",
  "Olá! Gostaria de marcar uma consulta de segunda opinião com a Dra. Amanda sobre cirurgia da face. Quais horários estão disponíveis?",
  ...["lifting facial","blefaroplastia"].map(area =>
    "Olá! Quais são os horários disponíveis para uma consulta de " + area + " com a Dra. Amanda?"),
  ...["lifting facial","minilifting","lifting de face e pescoço","blefaroplastia",
    "blefaroplastia das pálpebras superiores","blefaroplastia das pálpebras inferiores",
    "blefaroplastia das pálpebras superiores e inferiores"].map(area =>
    "Olá! Quais são os horários disponíveis para uma consulta com a Dra. Amanda sobre " + area + "?"),
]);

// Extract only the patient's contribution. A known button never supplies an
// indication, a quote, a request for surgery or an independent booking.
const FACE_TEAM_OPENING = /^ola! gostaria de tirar uma duvida com a equipe sobre (?:o atendimento|a primeira consulta|a avaliacao facial|a avaliacao para (?:lifting facial|blefaroplastia)|a blefaroplastia|o lifting facial) com a dra\. amanda\.(?:\s+|$)/;
const NATURAL_RESULT_CONCERN = /^(?:eu )?(?:(?:tenho|estou com|to com) (?:medo|receio) de (?:ficar (?:muito )?artificial|perder (?:a )?minha expressao)|nao quero (?:ficar (?:muito )?artificial|perder (?:a )?minha expressao)|quero (?:um )?resultado natural)[.! ]*$/;

// Only for matching a complete, reviewed answer. Keep the full text for the
// model, the safety checks and attribution, including anything after the button.
export function siteQuestionAddition(text) {
  const raw = String(text || "").trim();
  for (const opening of AREA_QUESTIONS.keys()) {
    if (raw.startsWith(opening) && /\s/.test(raw.charAt(opening.length))) {
      return raw.slice(opening.length).trim();
    }
  }
  const message = foldMarketingText(raw);
  return FACE_TEAM_OPENING.test(message) ? message.replace(FACE_TEAM_OPENING, "").trim() : "";
}

export function faceTeamQuestion(text) {
  const message = foldMarketingText(text);
  if (/^ola! quem me acompanha depois de uma cirurgia com a dra\. amanda\?(?: ref\. site-conteudos| referencia: conteudo educativo)?$/.test(message)) return "follow_up";
  const opening = message.match(FACE_TEAM_OPENING)?.[0];
  if (!opening) return "";
  const added = message.slice(opening.length).replace(/[.!?]+$/, "").trim();
  if (!added) return "";
  if (/^quem (?:faz|realiza) a cirurgia e quem (?:me )?acompanha (?:depois|no pos[- ]operatorio)$/.test(added)) return "continuity";
  if (/^quem (?:me )?acompanha (?:depois da alta|apos a alta|os retornos|nos retornos)$/.test(added)) return "follow_up";
  if (/^(?:ja passei por (?:outro cirurgiao|outr[oa] medic[oa])[.,] )?(?:quero|gostaria de) (?:uma )?segunda opiniao$/.test(added)) return "second_opinion";
  // Match the whole addition only. A different procedure or a second request
  // must remain with contextual review, even if the first clause is familiar.
  const facialLift = opening.includes("lifting facial");
  const eyelids = opening.includes("blefaroplastia");
  if ((facialLift || eyelids) && NATURAL_RESULT_CONCERN.test(added)) return "natural_result";
  const opinion = /^(?:quero|gostaria de) (?:uma )?segunda opiniao sobre (o lifting(?: facial)?|a blefaroplastia)$/.exec(added);
  if (opinion && (opinion[1] === "a blefaroplastia" ? eyelids : facialLift)) return "second_opinion";
  if (/^preciso operar ou (?:posso|da para) esperar$/.test(added)) return "can_wait";
  if (/^(?:eu )?(?:ainda )?nao sei se (?:eu )?quero (?:me )?operar$/.test(added)) return "undecided";
  return "";
}

// Only the single, additional general hospital question can accompany
// the reference. Individual proposals and other clauses need their own review.
export function faceHospitalQuestion(text) {
  const message = foldMarketingText(text);
  const suffix = / (?:e )?o hospital (?:ja )?(?:esta |fica |vem )?inclu(?:ido|so)[?.!]*$/;
  if (!suffix.test(message)) return "";
  const opening = message.replace(suffix, "");
  if ([
    "ola! gostaria de uma referencia de valor para o lifting facial. o que esta incluido?",
    "ola! gostaria de uma referencia de valor para o minilifting. o que costuma estar incluido?",
    "ola! gostaria de uma referencia de valores para lifting facial so do rosto.",
  ].includes(opening)) return "reference";
  if (opening === "ola! quero entender o que pode mudar o custo do lifting facial. estou em duvida sobre a extensao da cirurgia.") return "scope";
  return "";
}

// This literal request has no patient question yet. No assumption about origin.
export function faceQuestionTopic(text) {
  const match = /^Olá! Gostaria de tirar uma dúvida com a equipe sobre (a blefaroplastia|a avaliação para blefaroplastia|a avaliação para lifting facial|o lifting facial) com a Dra\. Amanda\.$/.exec(String(text || "").trim());
  return match?.[1] || AREA_QUESTIONS.get(String(text || "").trim()) || "";
}

export function isFaceTimesOpening(text) {
  return SLOT_REQUESTS.has(String(text || "").trim());
}

// Only the patient's own addition can supply a preference. Do not match
// fragments, campaign codes or a question copied inside another message.
export function faceTimesRequest(text) {
  const value = String(text || "").trim();
  if (isFaceTimesOpening(value)) return { addition: "" };
  for (const phrase of SLOT_REQUESTS) {
    if (!value.startsWith(phrase)) continue;
    const extra = value.slice(phrase.length);
    if (/^\s/.test(extra)) return { addition: extra.trim() };
  }
  return null;
}

// Input is already folded. A preference about links, dates or prices alone
// is not a refusal of all contact. Mirrored in Retomadas.gs, tested for parity.
function interesseEncerradoPelaPessoa_(folded) {
  return /(?:^|[.!?;,]\s*)(?:obrigad[ao][,.! ]+)?(?:eu )?(?:nao tenho (?:mais )?interesse|sem interesse|nao quero mais|desisti)(?: (?:por enquanto|nessa cirurgia|nesse procedimento))?(?:[,!.\s]+(?:muito )?(?:obrigad[ao]|obg))?[.! ]*$/.test(folded);
}

function contatoRecusadoPelaPessoa_(folded) {
  const channel = /\b(?:nao (?:me )?(?:chamem?|contatem?|contactem?|procurem?|liguem?) mais|nao (?:entrem?|entrar) (?:mais )?em contato|nao (?:quero|desejo) (?:mais )?que (?:voces? )?me (?:chamem?|liguem?|procurem?|contatem?|contactem?) (?:mais|de novo)|(?:retirem?|removam?|tirem?) (?:o )?meu (?:numero|contato) da lista)\b/;
  const sending = /\b(?:nao (?:me )?(?:mand(?:a|e|em)|envi(?:a|e|em))|par(?:a|e|em) de (?:me )?(?:mandar|enviar)|nao (?:quero|desejo|gostaria de) (?:mais )?receber|prefiro nao receber) (?:mais )?(?:(?:nenhuma )?(?:mensage(?:m|ns)|msgs?)|(?:nenhum )?contato|nada)(?! (?:de |com |sobre |por )?(?:links?|fotos?|videos?|horarios?|precos?|valores?)\b)\b/;
  const request = /\bnao (?:quero|desejo|gostaria de) (?:mais )?(?:(?:nenhuma )?(?:mensage(?:m|ns)|msgs?)|(?:nenhum )?contato)\b(?! (?:com |sobre )?(?:links?|fotos?|videos?|horarios?|precos?|valores?)\b)/;
  return channel.test(folded) || sending.test(folded) || request.test(folded);
}

// Keep attribution and verbatim text separate from the patient's own addition.
export function openingContext(text) {
  const original = String(text || "").trim();
  const prefix = original.match(/^ol[áa][!. ]+[\s]*(?:tenho interesse em [^.!?]{1,90} com a dra\.? amanda e gostaria de entender melhor como funciona a avalia[çc][ãa]o|gostaria de uma faixa geral de valores para [^.!?]{1,90} como ponto de partida)[.!]\s*(?:ref\.\s*(?:g26|m26|site-)[\w-]+\s*)?/iu);
  const addition = prefix ? original.slice(prefix[0].length).replace(/^JID:\s*J1_[A-Za-z0-9_-]{22}\.?($|(?=\s))/,"").trim() : original;
  const folded = foldMarketingText(addition);
  // Close only the current inquiry. A later substantive request can start a new one.
  const interestEnded = interesseEncerradoPelaPessoa_(foldMarketingText(addition.split(/\n/).at(-1)));
  const correction = /\b(?:na verdade|corrigindo|mudei de ideia|nao e lifting)\b/.test(folded);
  // A refusal of automation is a channel preference, distinct from refusing contact.
  const humanRequest = /\b(?:quero|gostaria de|preciso|posso|prefiro|tem como|poderia) falar com (?:(?:uma |outra )?pessoa(?: da equipe)?|(?:um )?humano|alguem da equipe|(?:algum|um) funcionario|(?:alguma|uma) funcionaria|(?:um |uma )?atendente)\b/;
  const refusesBot = /\b(?:nao (?:quero|gostaria de|vou)|prefiro nao) (?:falar|conversar) com (?:um |uma |o |a )?(?:robo|bot|ia|inteligencia artificial|assistente virtual)\b/.test(folded);
  const human = refusesBot || humanRequest.test(folded.replace(/\bnao (?:quero|gostaria de|preciso|posso|prefiro|tem como|poderia) falar com\b/g, ""));
  const identityQuestion = /^(?:oi[!. ,]+|ola[!. ,]+)?(?:bruna[, ]+)?(?:voce|vc) e (?:um |uma )?(?:robo|bot|ia|assistente virtual|pessoa|humana|humano|inteligencia artificial)[?.! ]*$/.test(folded);
  const naturalResultConcern = NATURAL_RESULT_CONCERN.test(folded);
  return { original, origin:prefix?.[0].trim() || "", addition, correction, human, refusesBot, identityQuestion, naturalResultConcern,
    beneficiary:/\b(?:pra|para) (?:a )?minha mae\b/.test(folded) ? "mother" : "",
    referrer:/\bdra?\.? [a-z]+ me indicou a dra\.? amanda\b/.test(folded) ? "other" : "",
    interestEnded,
    stop: contatoRecusadoPelaPessoa_(folded),
    paused:!folded.includes("?") && (/^(?:entendi[.!, ]+)?(?:(?:muito )?obrigad[ao][.!, ]+)?(?:assim que|quando) (?:eu )?puder (?:eu )?vou (?:marcar|agendar)(?: (?:a |uma )?consulta)?(?:\s*\([^?()]*\))?[!. ]*$/.test(folded) ||
      /\b(?:vou pensar|era so isso mesmo)\b/.test(folded) ||
      /\b(?:preciso pensar|vou avaliar com calma|vou deixar (?:pra|para) depois|ficou (?:acima|fora) do (?:meu )?orcamento)(?: melhor| com calma)?[.! ,]*(?:obrigad[ao][.!]*)?$/.test(folded)),
    declined:/\bnao (?:quero|preciso|vou) (?:marcar|agendar)\b/.test(folded),
  };
}
