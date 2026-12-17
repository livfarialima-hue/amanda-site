import { isConsultationCostInquiry, consultationQuestionTopics, asksPostoperativeStay, expressedConcern, liftingOpeningDetails, wantsInformationOnly } from "./patient-turn-context.mjs";
import { BRUNA_INTRODUCTION } from "./patient-facing-identity.mjs";
import { usableProfileFirstName } from "./profile-name.mjs";
import {
  CONTEXT_CLARIFICATION_CODE,
  CONTEXT_CONTINUATION_CODE,
} from "./semantic-reply-policy.mjs";
import { procedureOpeningHistory, procedureOpeningMicrovalue } from "./bruna-conversion-experience.mjs";
import { isOnlyNamedProcedure } from "./procedure-context.mjs";
import { globalCompositionReply } from "./surgical-price-review.mjs";
import { datedAlternatives, requestedWindow } from "./appointment-suggestions.mjs";
import { openingContext, foldMarketingText, guideQuestionIntent } from "./marketing-prefill.mjs";

export const AMANDA_CONSULTATION_PRICE_REPLY = 'A consulta presencial com a Dra. Amanda custa R$ 500.';
// Daniel confirmed both facts on 2026-10-14; they do not reserve an appointment.
export const AMANDA_REMOTE_CONSULTATION_REPLY = 'A Dra. Amanda atende por consulta online, inclusive quem está no exterior.';
export const AMANDA_REMOTE_CONSULTATION_PRICE_REPLY = 'A consulta online com a Dra. Amanda custa R$ 500.';
// Keep the night receipt (used for duplicate suppression and morning review).
// Only first-contact, approved administrative facts belong here.
export function nightConsultationDetails(text) {
  const topics = consultationQuestionTopics(text);
  const value = foldMarketingText(text);
  if (/\b(?:retorno|desconto|promocao|paguei|sinal|urgente|pos operatorio|daniel|cardiolog\w*|nao quero|nao preciso)\b/.test(value)) return "";
  const remote = !/\b(?:presencial|nao quero online)\b/.test(value) && /\b(?:outro estado|viajar|viagem|ficar em sao paulo|estarei indo|online|on-line|teleconsulta)\b/.test(value);
  const details = [];
  if (isConsultationCostInquiry(text)) {
    const travel = remote && /\b(?:outro estado|viajar|viagem|estarei indo|ficar em sao paulo)\b/.test(value);
    if (travel && /resultado natural/.test(value) && /seguranca/.test(value)) {
      details.push("Você pode começar por vídeo e conversar com a Dra. Amanda sobre naturalidade e segurança.");
    } else if (travel) details.push("Para planejar sua viagem, você pode começar pela avaliação online.");
    details.push(remote ? AMANDA_REMOTE_CONSULTATION_PRICE_REPLY : AMANDA_CONSULTATION_PRICE_REPLY);
  } else if (topics.includes("remote_consultation")) details.push(AMANDA_REMOTE_CONSULTATION_REPLY);
  if (topics.includes("insurance")) details.push(AMANDA_PRIVATE_REIMBURSEMENT_REPLY);
  if (/\b(?:qual (?:e )?o endereco|onde (?:fica|e) a clinica)\b/.test(value)) details.push("A clínica fica em " + CLINIC_ADDRESS + ".");
  if (/\b(?:tem|ha|possui) estacionamento\b/.test(value)) details.push(CLINIC_PARKING_REPLY);
  if (!details.length) return "";
  let evaluation = "";
  if (/\b(?:como funciona|como e) a avaliacao\b/.test(value)) {
    evaluation = /\b(?:mamoplastia redutora|reducao)\b/.test(value) && /\bmastopexia\b/.test(value) && /\bsem (?:implantes?|protese)\b/.test(value)
      ? "Na avaliação, a Dra. Amanda examina a região e conversa com você sobre a redução com mastopexia sem implantes."
      : "Na avaliação, a Dra. Amanda conversa sobre o que você deseja e explica as opções e os limites para o seu caso.";
  }
  const combinedPrice = /\b(?:facelift|lifting|face|rosto)\b/.test(value) && /\bpescoco\b/.test(value) &&
    /\b(?:investimento|faixa|orcamento|estimativa)\b/.test(value);
  if (asksPostoperativeStay(text)) {
    details.push("O tempo em São Paulo após a cirurgia depende do procedimento. A Dra. Amanda pode orientar na avaliação.");
  }
  const window = requestedWindow(text);
  const alternatives = datedAlternatives(text);
  const asksAvailability = /\b(?:horarios?|datas?|disponibilidade|agendar|marcar)\b/.test(value);
  const hasDay = /\b(?:segunda|terca|quarta|quinta|sexta|sabado|dia \d+)\b/.test(value);
  if (alternatives) details.push("Você tem disponibilidade na " + alternatives + ".");
  const pending = [];
  if (alternatives) pending.push("a agenda");
  else if (window?.when) pending.push("a disponibilidade para " + window.when);
  else if (asksAvailability) pending.push(hasDay ? "a disponibilidade nas datas que você indicou" : "a agenda");
  if (combinedPrice) pending.push("a faixa de valores para rosto e pescoço juntos");
  if (pending.length) details.push("A equipe ainda precisa conferir " + pending.join(" e ") + ".");
  if (evaluation) details.push(evaluation);
  return details.join("\n\n");
}

export const AMANDA_CONSULTATION_PAYMENT_REPLY = 'O pagamento pode ser feito por Pix, débito ou parcelamento, com emissão de nota fiscal.';
export const AMANDA_PRIVATE_REIMBURSEMENT_REPLY = 'O atendimento da Dra. Amanda é particular. Emitimos nota fiscal para solicitar eventual reembolso, que depende das regras e da análise do seu plano.';

const PROCEDURE_LABELS = Object.freeze({
  lifting_facial: "lifting facial",
  lifting_cervical: "cervicoplastia (lifting cervical)",
  blefaroplastia: "blefaroplastia",
  frontoplastia: "frontoplastia",
  otoplastia: "otoplastia",
  avaliacao_facial: "avaliação facial",
  lip_lifting: "lifting labial",
  lipo_papada: "lipo de papada",
  rinoplastia: "rinoplastia",
  lipoaspiracao: "lipoaspiração",
  abdominoplastia: "abdominoplastia",
  mastopexia: "mastopexia",
  protese_mama: "prótese de mama",
  mamoplastia_redutora: "mamoplastia redutora",
  braquioplastia: "braquioplastia",
  ninfoplastia: "ninfoplastia",
  contorno_corporal: "cirurgia de contorno corporal",
  cirurgias_combinadas: "cirurgias combinadas",
});

const SENSITIVE_PROCEDURES = new Set([
  "ninfoplastia",
]);

const PROCEDURE_REPLY_CODES = new Set([
  "M-C06-WA-01",
  "G-LIFT-CERV-01",
  "G-BLEF-01",
  "X-FRONTO-01",
  "G-OTO-01",
  "M-C01-WA-01",
  "X-LIPLIFT-01",
  "X-LIPOPAP-01",
  "X-RINO-01",
  "X-LIPO-01",
  "X-ABD-01",
  "X-MASTO-01",
  "X-PROTESE-01",
  "X-REDUTORA-01",
  "X-BRAQ-01",
  "X-NINFO-01",
  "X-CONTORNO-01",
  "X-COMB-01",
  "G-LIFT-FAC-01",
]);

export const AMANDA_INSTAGRAM_URL =
  "https://www.instagram.com/dra.amanda_plastica/";
export const AMANDA_SITE_URL =
  "https://draamandaschroeder.com.br/";
export const CLINIC_ADDRESS =
  "R. Pais Leme, 215, cj. 710 — Pinheiros, São Paulo, CEP 05424-150";
// Confirmed by Daniel on 2026-10-16. No tariff, reservation, accessibility,
// walking distance or operating hours were approved.
export const CLINIC_PARKING_REPLY = "Sim, há estacionamento pago no local.";
export const CLINIC_TRANSIT_REPLY = "A clínica fica próxima à estação Pinheiros do metrô.";

// Narrow factual assistance during a human-owned conversation. A full match
// excludes compound clinical/scheduling requests; semantics must also confirm.
export function buildAdministrativeSideAnswer({ text, professional, relationship } = {}) {
  if (professional !== "amanda" || relationship?.neverBotReply === true) return null;
  const value = String(text || "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
    .replace(/\boendereco\b/g, "o endereco").replace(/\bpor\s*fafor\b|\bporfavor\b/g, "por favor")
    .replace(/^(?:oi|ola|bom dia|boa tarde|boa noite)[,! .]+/, "")
    .replace(/[,! .]+(?:por favor|por gentileza|obrigad[ao])[.!? ]*$/, "")
    .replace(/[.!?]+$/, "").trim();
  const facts = [
    { code: "ADMIN-SIDE-PARKING-01", pattern: /^(?:(?:(?:voces|a clinica) )?(?:tem|temos|ha|possui|possuem|oferece|oferecem) estacionamento(?: (?:ai|aqui|no local|na clinica))?|(?:o )?estacionamento(?: (?:ai|aqui|no local|da clinica))? e (?:pago|gratuito))$/,
      answer: value.endsWith(" e gratuito") ? "Não. Há estacionamento pago no local." : CLINIC_PARKING_REPLY },
    { code: "ADMIN-SIDE-TRANSIT-01", pattern: /^(?:(?:a clinica |voces )?(?:fica|ficam|e) (?:perto|proxim[ao]) (?:do metro|da estacao pinheiros(?: do metro)?)|(?:tem|ha) (?:metro|estacao de metro) (?:perto|proxim[ao])(?: (?:ai|da clinica))?|qual (?:e )?a estacao(?: de metro)? (?:mais proxima|perto da clinica))$/, answer: CLINIC_TRANSIT_REPLY },
    { code: "ADMIN-SIDE-LOCATION-01", pattern: /^(?:onde (?:fica(?: a clinica)?|voces (?:ficam|atendem))|qual (?:e )?o endereco(?: da clinica)?|(?:(?:pode|podem|consegue)(?: me)? (?:passar|mandar|enviar)|(?:me )?(?:envia|envie|manda|mande|passa|passe)) o endereco(?: da clinica)?)$/, answer: `A Clínica LIV fica na ${CLINIC_ADDRESS}.` },
    { code: "ADMIN-SIDE-INVOICE-01", pattern: /^(?:(?:voces )?(?:emitem|fornecem|dao) nota fiscal(?: da consulta)?|(?:a )?consulta (?:tem|inclui) nota fiscal)$/, answer: "Emitimos nota fiscal da consulta." },
    { code: "ADMIN-SIDE-INSURANCE-01", pattern: /^(?:(?:voces )?(?:aceitam|atendem|trabalham com)(?: por)? (?:convenio|plano(?: de saude)?)|a consulta e particular|a consulta tem reembolso)$/, answer: AMANDA_PRIVATE_REIMBURSEMENT_REPLY },
  ];
  const fact = facts.find(item => item.pattern.test(value));
  return fact ? { status: "completed", decision: { route: "standard_reply", confidence: "high", automaticAllowed: true,
    urgent: false, professional: "amanda", procedure: "", replyCode: fact.code, replyWording: "approved_exact", suggestedReply: fact.answer, reviewReason: "" } } : null;
}

// This recognizes the question only; it grants no permission to send and is
// used to avoid a pointless receipt when the known answer is gated for review.
export function isKnownSimpleAdministrativeQuestion(text) {
  return Boolean(buildAdministrativeSideAnswer({ text, professional: "amanda" }));
}
const CLINIC_MAPS_URL =
  "https://maps.app.goo.gl/yDFBmbcn5oDpHSM46";
const CLINIC_LOCATION_PATTERNS = Object.freeze([
  /\bpais\s+leme\b/i,
  /\b05424[\s-]?150\b/i,
  /maps\.app\.goo\.gl\/yDFBmbcn5oDpHSM46/i,
  /\bthera\s+office\b/i,
  /\b(?:atend(?:emos|imento)|cl[ií]nica)\b.{0,80}\bpinheiros\b|\bpinheiros\b.{0,80}\b(?:atend(?:emos|imento)|cl[ií]nica)\b/i,
]);
const CONSULTATION_EXPLANATION_PATTERNS = Object.freeze([
  /\b(?:na|durante\s+a)\s+(?:consulta|avalia[cç][aã]o)\b.{0,220}\b(?:entende|conversa|examina|avalia|explica)\b/i,
  /\b(?:consulta|avalia[cç][aã]o)\b.{0,220}\b(?:possibilidades|limites|recupera[cç][aã]o|planejamento|pr[oó]ximos\s+passos)\b/i,
  /\bn[aã]o\s+(?:é\s+preciso|precisa)\s+decidir\s+nada\b/i,
]);
export const LIFTING_FACIAL_URL =
  "https://draamandaschroeder.com.br/lifting-facial/";

export const REACTIVATION_REPLY = [
  "Olá! Obrigada por retomar o contato.",
  "Como já faz alguns dias desde nossa última conversa, vou direcionar sua mensagem à equipe para retomarmos seu atendimento com o contexto correto.",
  "Em breve, continuaremos por aqui.",
].join(" ");

function firstName(value) {
  return usableProfileFirstName(value);
}

function greeting(name) {
  const rawName = firstName(name);
  const normalizedName =
    rawName &&
    (rawName === rawName.toLowerCase() ||
      rawName === rawName.toUpperCase())
      ? rawName.charAt(0).toUpperCase() +
        rawName.slice(1).toLowerCase()
      : rawName;
  return normalizedName ? `Olá, ${normalizedName}!` : "Olá!";
}

export function hasClinicLocationInConversation(
  recentConversation = [],
) {
  return (Array.isArray(recentConversation)
    ? recentConversation
    : []
  ).some((turn) => {
    const text = typeof turn === "string"
      ? turn
      : String(turn?.text || turn?.content || "");
    return CLINIC_LOCATION_PATTERNS.some((pattern) =>
      pattern.test(text),
    );
  });
}

const evaluationOpenings = Object.keys(PROCEDURE_LABELS)
  .filter(key => !SENSITIVE_PROCEDURES.has(key))
  .flatMap(key => procedureOpeningHistory(key).map(text => [key, text]))
  .filter(([, explanation]) => explanation);

export function hasConsultationExplanationInConversation(
  recentConversation = [], procedure = "",
) {
  return (Array.isArray(recentConversation)
    ? recentConversation
    : []
  ).some((turn) => {
    const text = typeof turn === "string"
      ? turn
      : String(turn?.text || turn?.content || "");
    if (["user", "patient"].includes(turn?.role) || ["patient", "paciente"].includes(turn?.source) ||
        turn?.direction === "IN" || turn?.professional === "daniel") return false;
    // Recognize the approved wording before falling back to generic patterns.
    // An opening for another procedure must not suppress this explanation.
    const opening = evaluationOpenings.find(([, explanation]) => text.includes(explanation));
    if (opening) return !procedure || opening[0] === procedure;
    return CONSULTATION_EXPLANATION_PATTERNS.some((pattern) =>
      pattern.test(text),
    );
  });
}

// Only use a page selected by site-content. Never attach a patient's image.
export function buildBeforeAfterReply({ patientName, introduceBruna = false, siteResource, currentText = "" } = {}) {
  const hello = introduceBruna ? greeting(patientName) + " " + BRUNA_INTRODUCTION : "";
  const {natural, month} = officialChannelContext(currentText);
  const visit = month
    ? "Quando voltar em " + month + ", a Dra. Amanda pode te mostrar outros casos na consulta"
    : "Na consulta, a Dra. Amanda pode te mostrar outros casos";
  const topic = natural ? " e conversar sobre o que seria um resultado natural para você." : " e tirar suas dúvidas.";
  const page = siteResource?.url || "";
  const link = /^https:\/\/draamandaschroeder\.com\.br\/[a-z-]+\/#resultados$/.test(page) ? page : "";
  const intro = siteResource?.scope === "combined"
    ? "No site, você pode ver o antes e depois de uma cirurgia combinada de mama e abdômen. O acesso às fotos é para maiores de 18 anos."
    : "Temos alguns exemplos de antes e depois no site.";
  return [
    hello,
    [intro, link].filter(Boolean).join("\n"),
    "A gente faz questão de preservar a privacidade de cada paciente. " + visit + topic,
  ].filter(Boolean).join("\n\n");
}

export function buildOfficialChannelsReply({
  patientName, introduceBruna = false, currentText = "",
}) {
  const opening = introduceBruna
    ? `${greeting(patientName)} ${BRUNA_INTRODUCTION} Claro!`
    : "Claro!";
  const link = opening + " Este é o Instagram oficial da Dra. Amanda:\n" + AMANDA_INSTAGRAM_URL;
  const context = officialChannelContext(currentText);
  const natural = context.natural
    ? "Na consulta, vale contar à Dra. Amanda o que seria um resultado natural para você e quais traços quer preservar." : "";
  const timing = context.month
    ? "Quando voltar em " + context.month + ", estou por aqui para tirar suas dúvidas." : "";
  return [link, natural, timing].filter(Boolean).join("\n\n");
}

// Only acknowledge an explicit preference or a stated return. Never infer a date,
// offer an appointment, predict results or promise photos are available.
export function officialChannelContext(text) {
  const value = String(text).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const natural = /\b(?:quero|busco|procuro|prefiro|gostaria de) (?:um |algo |ficar )?(?:resultado |efeito |aspecto )?(?:bem |mais )?natural\b|\b(?:nao quero|medo de|receio de)[^.!?\n]{0,45}\bartificial\b/.test(value) &&
    !/\bnao (?:quero|busco|procuro|prefiro) (?:um )?(?:resultado )?(?:bem )?natural\b/.test(value);
  const dates = [...value.matchAll(/(?:^|[.!\n,]\s*|\b(?:mas |e ))(?:eu )?(?:volto|retorno)(?: ao brasil| para o brasil| pro brasil)? em (janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/g)];
  const month = dates.length === 1 && !/^\s*(?:\?|ou\b|e em\b|,?\s*talvez)/.test(value.slice(dates[0].index + dates[0][0].length)) && !/\b(?:talvez|nao sei|ou|ainda nao|desisti|na verdade|nao volto|nao quero)\b[^.\n]{0,35}\b(?:volto|retorno|contato|agendar|marcar)\b|\b(?:talvez|na verdade|desisti|nao me chamem|nao entrar em contato)\b/.test(value)
    ? dates[0][1].replace("marco","março") : "";
  return {natural, month};
}

export function buildCampaignReferenceExplanationReply({
  patientName,
  introduceBruna = false,
}) {
  const opening = introduceBruna
    ? `${greeting(patientName)} ${BRUNA_INTRODUCTION}`
    : "";

  return [
    opening,
    "Pode desconsiderar essa referência. Ela não muda seu atendimento.",
  ]
    .filter(Boolean)
    .join(" ");
}

// Only for the first, generic campaign turn. A question added by the person
// takes priority in the router. Never ask for photos or imply an indication.
const EVALUATION_OPENING_QUESTIONS = Object.freeze({
  lifting_facial: "Que mudança você gostaria de ver no rosto?",
  lifting_cervical: "O que você percebeu no contorno do pescoço?",
  blefaroplastia: "O que você tem notado na região dos olhos?",
  frontoplastia: "O que você percebeu na testa ou nas sobrancelhas?",
  otoplastia: "O que você gostaria de mudar no formato ou na posição das orelhas?",
  avaliacao_facial: "Tem alguma região do rosto que você gostaria de avaliar primeiro?",
  lip_lifting: "O que você gostaria de mudar no lábio?",
  lipo_papada: "Qual é a sua dúvida sobre a lipo de papada?",
  rinoplastia: "O que fez você pensar na rinoplastia?",
  lipoaspiracao: "Qual região você gostaria de avaliar primeiro?",
  abdominoplastia: "Qual é a sua dúvida sobre a abdominoplastia?",
  mastopexia: "Que mudança você tem em mente para as mamas?",
  protese_mama: "O que você gostaria de saber sobre a escolha da prótese?",
  mamoplastia_redutora: "O que você gostaria de saber primeiro sobre a redução das mamas?",
  braquioplastia: "O que você tem notado nos braços?",
  contorno_corporal: "Qual região você tem em mente?",
  cirurgias_combinadas: "Quais procedimentos você tem em mente?",
});

export const NATURAL_RESULT_REPLY = "Você pode contar à Dra. Amanda quais traços da sua expressão quer preservar e o que seria um resultado natural para você. Na avaliação, ela explica o que pode mudar e quais são os limites.";

// These replies describe the consultation and the team's role. They cannot
// decide whether an individual patient needs surgery or can safely defer it.
export function buildFaceQuestionReply({ question, patientName, introduceBruna }) {
  const answers = {
    continuity: "A própria Dra. Amanda faz a avaliação, realiza a cirurgia no hospital e acompanha você nos retornos. Depois da alta, você também pode falar com a equipe da LIV.",
    follow_up: "A própria Dra. Amanda acompanha você nos retornos. Depois da alta, você também pode falar com a equipe da LIV.",
    natural_result: NATURAL_RESULT_REPLY,
    second_opinion: "A Dra. Amanda atende para segunda opinião. Você pode levar a proposta que recebeu e as dúvidas que ficaram. Na consulta, ela examina a região e explica as opções e os limites de cada uma.",
    can_wait: "Na avaliação, você pode perguntar à Dra. Amanda o que mudaria se preferisse esperar. Ela precisa examinar você para orientar sobre o momento da cirurgia.",
    undecided: "Você não precisa decidir pela cirurgia na consulta. A Dra. Amanda ouve suas dúvidas, examina a região e conversa com você sobre as opções, inclusive a de esperar.",
  };
  if (!Object.hasOwn(answers, question)) return "";
  const intro = introduceBruna ? greeting(patientName) + " " + BRUNA_INTRODUCTION + " " : "";
  return intro + answers[question];
}

// Keep the original inbound and template for attribution and eligibility.
// Only a literal approved opening can supply a removable prefix. Anything
// else in this campaign needs an answer to the patient's own words.
const META_LIFTING_ENTRIES = Object.freeze({
  lifting_facial: {
    references: ["M26F01W-C06H01", "M26F01W-C06H02"],
    prefix: "Olá! Quero saber sobre lifting facial com a Dra. Amanda.",
    opening: "Na consulta, a Dra. Amanda examina o rosto e o pescoço e pergunta quais traços quer preservar. O que fez você pensar no lifting facial?",
  },
  lifting_cervical: {
    references: ["M26C01W-C07H01", "M26C01W-C07H02"],
    prefix: "Olá! Quero saber sobre lifting cervical com a Dra. Amanda.",
    opening: "Na consulta, a Dra. Amanda examina o contorno do pescoço e da mandíbula e explica o que o lifting cervical pode mudar. O que você tem notado nessa região?",
  },
});

export function metaLiftingEntry({ procedure, reference, text, patientName }) {
  if (!Object.hasOwn(META_LIFTING_ENTRIES, procedure)) return null;
  const entry = META_LIFTING_ENTRIES[procedure];
  if (!entry.references.includes(reference)) return null;
  const original = entry.prefix + " Ref. " + reference;
  const value = String(text || "").trim();
  const intro = greeting(patientName) + " " + BRUNA_INTRODUCTION + " ";
  // The webhook already requires the Meta template and a matching reference.
  // An identified H01 ad can lose its suffix. With no suffix, only a
  // complete, exact FAQ is eligible. Never strip away extra patient context.
  const mappedWithoutSuffix = reference.endsWith("H01") && !value.startsWith(original);
  const prefix = mappedWithoutSuffix ? entry.prefix : original;
  if (value === prefix) return { opening: intro + entry.opening };
  if (!value.startsWith(prefix) || !/\s/.test(value.charAt(prefix.length))) return {};
  const addition = value.slice(prefix.length).trim();
  const question = addition.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
    .replace(/[?!.]+$/, "").replace(/\s+/g, " ").trim();
  if (/^(?:quais (?:sao )?os horarios(?: disponiveis)?|(?:quero|gostaria de) (?:marcar|agendar)(?: (?:uma |a )?consulta)?|tem horario disponivel)$/.test(question)) {
    return { times: true };
  }
  if (/^(?:(?:a dra\.? amanda |voces? )?(?:faz|fazem|tem|oferece|oferecem) consulta (?:online|on-line)|(?:ela )?atende (?:online|on-line))$/.test(question)) {
    return { answer: intro + AMANDA_REMOTE_CONSULTATION_REPLY };
  }
  if (/^(?:preciso|quero|gostaria de) me (?:planejar|organizar) financeiramente$/.test(question)) {
    return { answer: intro + "Sua dúvida é sobre o valor da consulta ou sobre uma faixa de valores da cirurgia?" };
  }
  if (mappedWithoutSuffix && !/^(?:onde fica a clinica|qual o endereco|tem estacionamento)$/.test(question)) return {};
  const administrative = openingAdministrativeAnswer({ text: addition, procedure, patientName });
  return administrative ? { administrative } : {};
}

// Bind a single confirmed administrative answer to the current procedure so
// the final check can verify provenance. Compound questions stay with the model.
export function openingAdministrativeAnswer({ text, procedure, patientName, introduceBruna = true }) {
  const intro = introduceBruna ? greeting(patientName) + " " + BRUNA_INTRODUCTION + " " : "";
  const question = foldMarketingText(text).replace(/[.?!]+$/, "")
    .replace(/^moro (?:bem longe|longe|fora|em outra cidade|no exterior)[.,]?\s+/, "");
  if (/^(?:(?:da (?:pra|para)|posso|consigo) fazer (?:a |uma )?|(?:a |uma )?)(?:primeira consulta|consulta|avaliacao|primeira)(?: pode ser| e)? (?:online|on-line|por video|a distancia)$/.test(question)) {
    return { status: "completed", decision: {
      route: "standard_reply", confidence: "high", automaticAllowed: true, urgent: false,
      professional: "amanda", procedure, replyCode: "AMANDA-CONSULTA-INFO-01",
      replyWording: "approved_exact", suggestedReply: intro + AMANDA_REMOTE_CONSULTATION_REPLY, reviewReason: "",
    } };
  }
  const fact = buildAdministrativeSideAnswer({ text, professional: "amanda" });
  if (!fact) return null;
  return { ...fact, decision: { ...fact.decision, procedure,
    suggestedReply: intro + fact.decision.suggestedReply } };
}

export function buildMarketingPrefilledOpeningReply({
  patientName,
  procedure,
  currentText = "",
  introduceBruna = true,
  conversionExperienceEnabled = false,
}) {
  const procedureLabel = PROCEDURE_LABELS[procedure] || "";
  const hasUsableName = Boolean(firstName(patientName));
  const introduction = introduceBruna
    ? `${greeting(patientName)} ${BRUNA_INTRODUCTION}`
    : "Claro.";
  const asksAboutEvaluation = /\bcomo (?:funciona|é|seria) (?:a |uma )?(?:avalia[çc][aã]o|consulta)\b/iu.test(currentText) ||
    (conversionExperienceEnabled && /\bentender (?:melhor )?(?:a |uma )?avalia[çc][aã]o\b/iu.test(currentText));
  const explanation = asksAboutEvaluation && procedureLabel && !SENSITIVE_PROCEDURES.has(procedure)
    ? procedureOpeningMicrovalue(procedure)
    : "";
  if (explanation) {
    const question = introduceBruna && !hasUsableName
      ? "Como posso te chamar?"
      : introduceBruna && conversionExperienceEnabled && EVALUATION_OPENING_QUESTIONS[procedure]
        ? EVALUATION_OPENING_QUESTIONS[procedure]
        : "Que dúvida você tem sobre a consulta?";
    return `${introduction} ${explanation} ${question}`;
  }
  const microvalue = conversionExperienceEnabled && SENSITIVE_PROCEDURES.has(procedure)
    ? procedureOpeningMicrovalue(procedure)
    : "";
  const context = procedureLabel
    ? microvalue
      ? `Posso te orientar sobre ${procedureLabel}. ${microvalue}`
      : SENSITIVE_PROCEDURES.has(procedure)
        ? `Posso te orientar sobre ${procedureLabel}. Essa conversa é tratada com privacidade e cuidado.`
        : `Posso te orientar sobre ${procedureLabel}.`
    : "Posso te orientar.";
  const question = introduceBruna && !hasUsableName
    ? "Como posso te chamar?"
    : conversionExperienceEnabled && procedureLabel
      ? SENSITIVE_PROCEDURES.has(procedure)
        ? "Qual é a sua principal dúvida sobre a avaliação?"
        : "Qual é a sua principal dúvida?"
      : procedure === "lifting_cervical"
        ? "O que mais chamou sua atenção no pescoço quando decidiu procurar uma avaliação?"
        : "O que você gostaria de entender primeiro?";

  return `${introduction} ${context} ${question}`;
}

export function buildProcedureContinuationReply({ currentText, procedure, recentConversation = [] } = {}) {
  if (!isOnlyNamedProcedure(currentText, procedure)) return "";
  const previous = recentConversation.findLast(turn => turn?.role === "assistant");
  if (previous?.source !== "bruna" || !/o que.*(?:entender|saber)|qual.*d[uú]vida|como posso.*ajudar/i.test(previous.text || "")) return "";
  return procedureOpeningMicrovalue(procedure);
}

export function buildInsuranceCoverageReply({ text, procedure }) {
  const normalizedText = String(text || "");
  const mentionsInsurance =
    /\b(?:conv[eê]nio|plano\s+de\s+sa[uú]de|cobertura)\b/i.test(
      normalizedText,
    );
  const asksAboutCoverage =
    /\b(?:cobr(?:e|ir|iria)|pag(?:a|ar|aria)|aceit(?:a|am)|autoriz(?:a|ar|aria)|realiz(?:ar|ado|ada)|faz(?:er)?|pelo|atrav[eé]s)\b/i.test(
      normalizedText,
    ) || /\?\s*$/.test(normalizedText);

  if (
    !mentionsInsurance ||
    !asksAboutCoverage ||
    procedure !== "blefaroplastia"
  ) {
    return null;
  }

  return [
    "A autorização e a cobertura da blefaroplastia dependem da análise do convênio. Na consulta, a Dra. Amanda verifica se há indicação funcional, por exemplo, se as pálpebras atrapalham o campo visual.",
    "A consulta é particular. Se houver indicação, emitimos a documentação necessária.",
  ].join("\n\n");
}

export function buildInsuranceAcceptanceReply({
  text,
  patientName,
  professional,
  introduceBruna = true,
}) {
  const normalizedText = String(text || "");
  const insurerMatch = normalizedText.match(
    /\b(amil|unimed|bradesco\s+sa[uú]de|sul(?:am[eé]rica| america)|porto\s+sa[uú]de|omint|care\s+plus|notredame|hapvida)\b/i,
  );
  const mentionsInsurance =
    Boolean(insurerMatch) ||
    /\b(?:conv[eê]nio|plano\s+de\s+sa[uú]de)\b/i.test(normalizedText);
  const asksAcceptance =
    /\b(?:aceit(?:a|am)|atend(?:e|em)|trabalh(?:a|am)|passa)\b/i.test(
      normalizedText,
    );

  if (!mentionsInsurance || !asksAcceptance) return null;

  const insurer = insurerMatch
    ? insurerMatch[1]
        .split(/\s+/)
        .map((part) =>
          part.length <= 3
            ? part.toUpperCase()
            : part[0].toUpperCase() + part.slice(1).toLowerCase(),
        )
        .join(" ")
    : "";
  const insurerDestination = insurer
    ? `ao plano ${insurer}`
    : "ao seu plano de saúde";
  const introduction = introduceBruna
    ? `${greeting(patientName)} ${BRUNA_INTRODUCTION} `
    : "";
  const reimbursement = `Emitimos nota fiscal para você pedir reembolso ${insurerDestination}. A aprovação depende das regras do seu contrato e da análise do plano.`;

  if (professional === "amanda") {
    return `${introduction}A consulta com a Dra. Amanda é particular. ${reimbursement}`;
  }

  if (professional === "daniel") {
    return `${introduction}A consulta com o Dr. Daniel é particular. ${reimbursement} Vou encaminhar sua mensagem à equipe de cardiologia.`;
  }

  return `${introduction}Os atendimentos da clínica são particulares. ${reimbursement} Você procura a Dra. Amanda, de cirurgia plástica e estética, ou o Dr. Daniel, de cardiologia?`;
}

function evaluationLabel(procedure) {
  const label = PROCEDURE_LABELS[procedure];
  if (!label) return "avaliação";
  return procedure === "avaliacao_facial" ? label : `avaliação de ${label}`;
}

function consultationDescription(procedure) {
  if (procedure === "otoplastia") {
    // The follow-up pilot in Retomadas.gs checks the complete reply by hash.
    return "Na avaliação de otoplastia, a Dra. Amanda escuta o que você gostaria de mudar e examina a projeção, as dobras e as assimetrias de cada orelha. A partir disso, explica as possibilidades e a recuperação. Você pode tirar suas dúvidas com calma, sem precisar decidir pela cirurgia nesse momento.";
  }
  if (procedure === "lifting_facial") {
    return [
      "A avaliação de lifting facial começa com uma conversa sobre o que você gostaria de mudar e quais traços quer preservar.",
      "A Dra. Amanda examina a face e o pescoço em repouso e em movimento. Ela explica se o lifting facial faz sentido, o que ele pode mudar no contorno e como seria a recuperação.",
      "Você não precisa decidir nada nesse momento.",
    ].join(" ");
  }

  if (SENSITIVE_PROCEDURES.has(procedure)) {
    return [
      `A ${evaluationLabel(procedure)} é individual e reservada. Não precisa contar detalhes íntimos por aqui.`,
      "A Dra. Amanda ouve suas dúvidas, examina a região e explica o que a cirurgia pode mudar, os limites e como seria a recuperação.",
      "Você não precisa decidir na hora.",
    ].join(" ");
  }

  const evaluation = evaluationLabel(procedure);
  const exam = {
    lifting_cervical: "a pele e o contorno do pescoço e da mandíbula",
    blefaroplastia: "as pálpebras de cima e de baixo",
    avaliacao_facial: "o rosto e o pescoço em conjunto",
    lipo_papada: "a gordura abaixo do queixo e a firmeza da pele",
    cirurgias_combinadas: "as regiões que você tem em mente",
  }[procedure] || "a região";
  const options = procedure === "cirurgias_combinadas"
    ? "se é possível fazer as cirurgias juntas ou em etapas"
    : "quais são as opções e os limites de cada uma";
  return `Na ${evaluation}, você conta à Dra. Amanda o que gostaria de mudar. Ela examina ${exam} e explica ${options}. Vocês também conversam sobre a recuperação. Você não precisa decidir na hora.`;
}

export function consultationPlanningReply(procedure) {
  if (procedure === "lifting_facial") {
    return "Na consulta, você mostra à Dra. Amanda o que gostaria de mudar no rosto e quais traços quer preservar. Ela examina o rosto e o pescoço e explica o que o lifting pode ou não mudar. Se houver indicação, vocês conversam sobre a volta à rotina e você recebe um orçamento individual.";
  }
  const opening = SENSITIVE_PROCEDURES.has(procedure) ? "A conversa é reservada. Na consulta" : `Na ${evaluationLabel(procedure)}`;
  return `${opening}, você conta à Dra. Amanda o que gostaria de mudar. Ela examina a região, explica as opções e conversa com você sobre a recuperação e a volta à rotina. Se houver indicação de cirurgia, você recebe um orçamento individual.`;
}

const GUIDE_REPLIES = Object.freeze({
  first_visit: "Na primeira consulta, a Dra. Amanda ouve o que você gostaria de mudar, examina a região e explica as opções, os limites e a recuperação. Você pode levar suas dúvidas e os exames que já tiver.",
  face_question: "Qual é a sua dúvida sobre a avaliação facial com a Dra. Amanda?",
  face_visit: "Na avaliação facial, a Dra. Amanda conversa sobre o que incomoda você e o que gostaria de preservar. Ela observa seu rosto em repouso e em movimento e explica as opções. Qual região você gostaria de avaliar?",
  adult_ear_visit: "Na avaliação de otoplastia em adultos, a Dra. Amanda ouve o que incomoda você nas orelhas, examina o formato e a posição e explica o que pode mudar e como é a recuperação.",
  neck_options: "A lipo de papada e o lifting cervical têm objetivos diferentes. Na consulta, a Dra. Amanda avalia a gordura localizada, a pele e o contorno do pescoço para explicar quais opções fazem sentido no seu caso.",
  work_planning: "Para planejar a volta ao trabalho, conte à Dra. Amanda como é sua rotina e se há esforço físico. Na consulta, ela explica o que considerar na recuperação. Que tipo de trabalho você faz?",
  area_cost: "Os itens variam conforme a cirurgia. Vale conferir na proposta o que está incluído nos honorários da equipe, na anestesia e nas despesas do hospital. Se já tiver uma proposta, você pode levar suas dúvidas à consulta.",
  "face_comparison": "O lifting facial trata a flacidez do rosto. Dependendo do produto, os injetáveis podem suavizar linhas de expressão ou repor volume. O que você gostaria de mudar ou preservar no rosto?",
  "lip_comparison": "O lip lifting é uma cirurgia que encurta a distância entre o nariz e o lábio superior. O preenchimento pode mudar o contorno ou o volume dos lábios. O que você gostaria de mudar?",
  "ear_comparison": "A otoplastia é a cirurgia que pode mudar a forma ou a posição das orelhas. O nome “otomodelação” é usado para técnicas diferentes, inclusive com fios. Você sabe qual técnica foi proposta?",
  "facial_cost": "O orçamento depende da cirurgia. Vale conferir o que está incluído nos honorários da equipe, na anestesia e nas despesas do hospital. Você está pesquisando alguma cirurgia em particular?",
  "intimate_prep": "Podemos conversar sobre isso com privacidade. Você já tem data para a ninfoplastia ou quer entender o preparo antes de decidir?",
  "implant_question": "A mastopexia pode ser feita com ou sem prótese. A Dra. Amanda avalia o tecido da própria mama e conversa com você sobre o volume que gostaria de manter ou ganhar.",
  "scar_question": "Os cuidados com a cicatriz dependem da cirurgia e da fase de recuperação. Você já operou ou está se planejando?",
  "prep_question": "Leve a lista dos medicamentos que usa e os exames que já tiver. Na consulta, a Dra. Amanda revê seu histórico e explica como se preparar para a cirurgia."
});

export function buildConsultationInformationReply({
  patientName,
  siteResource,
  procedure,
  availabilityRequested = false,
  consultationNextStep = "",
  currentText = "",
  conciseFee = false,
  briefOpening = false,
  consultationContextPreviouslyShared = false,
  consultationPriceRequested = false,
  conversionExperienceEnabled = false,
  introduceBruna = false,
  locationRequested = false,
  locationPreviouslyShared = false,
  siteRequested = false,
}) {
  const concern = expressedConcern(currentText);
  const introduction = introduceBruna
    ? [
        greeting(patientName),
        BRUNA_INTRODUCTION,
      ].join(" ")
    : concern ? "" : "Claro.";
  const question = guideQuestionIntent(currentText);
  if (question === "follow_up") return buildFaceQuestionReply({question, patientName, introduceBruna});
  const answer = GUIDE_REPLIES[question];
  if (answer) return [introduceBruna && introduction, answer].filter(Boolean).join(" ");
  const lifting = consultationPriceRequested && liftingOpeningDetails(currentText);
  const feeOnly = lifting && wantsInformationOnly(currentText) &&
    !/como funciona|pagamento|parcel|endere[çc]o|nota fiscal|pix|hor[áa]rio/i.test(currentText);
  const regionDetail = lifting?.region && !lifting.conflict && !consultationContextPreviouslyShared
    ? "Na consulta, a Dra. Amanda avalia " + (lifting.looseSkin ? "a flacidez " : "o que te incomoda ") +
      lifting.region + " e explica quais são as opções."
    : "";
  if ((conciseFee || feeOnly) && consultationPriceRequested && !locationRequested && !availabilityRequested && !siteRequested) {
    return [introduceBruna && introduction, AMANDA_CONSULTATION_PRICE_REPLY, regionDetail,
      !feeOnly && !concern && consultationNextStep === "offer_availability" && "Se quiser, posso verificar opções de horário com a equipe."].filter(Boolean).join(" ");
  }
  if (briefOpening && !concern && !consultationPriceRequested && !locationRequested && !siteRequested &&
      !availabilityRequested && !consultationNextStep && !consultationContextPreviouslyShared) {
    if (procedure === "lifting_cervical") {
      return introduction + " Na avaliação de lifting cervical, a Dra. Amanda examina o contorno do pescoço e conversa sobre o que você gostaria de mudar. Ela explica as opções, os limites e como seria a recuperação.";
    }
    const privacy = SENSITIVE_PROCEDURES.has(procedure) ? "A conversa é reservada. " : "";
    const region = procedure === "lifting_facial" ? "o rosto e o pescoço" :
      procedure === "otoplastia" ? "as orelhas" : "a região";
    return introduction + " " + privacy + "Na " + evaluationLabel(procedure) +
      ", a Dra. Amanda ouve o que você gostaria de melhorar, examina " + region +
      " e explica as opções e os limites de cada uma. Que dúvida você tem sobre a consulta?";
  }
  const detail = concern === "expression" && ["lifting_facial", "lifting_cervical", "blefaroplastia", "avaliacao_facial"].includes(procedure)
    ? NATURAL_RESULT_REPLY
    : concern === "scar" && PROCEDURE_LABELS[procedure] && !SENSITIVE_PROCEDURES.has(procedure)
      ? "Na consulta, você pode perguntar à Dra. Amanda onde ficaria a cicatriz e como ela costuma mudar com o tempo. Ela examina a região e explica as opções."
      : "";
  const consultationContext = detail || regionDetail || (consultationPriceRequested
    ? consultationContextPreviouslyShared
      ? ""
      : conversionExperienceEnabled && ["otoplastia", "blefaroplastia"].includes(procedure)
        ? "Na avaliação, você conta o que gostaria de mudar " +
          (procedure === "otoplastia" ? "nas orelhas" : "nas pálpebras") +
          ". A Dra. Amanda examina a região e explica o que a cirurgia pode ou não mudar."
        : "Na avaliação, a Dra. Amanda examina a região e explica as opções. Você pode tirar suas dúvidas sem obrigação de decidir pela cirurgia."
    : consultationDescription(procedure));
  const opening = [introduction, consultationPriceRequested ? AMANDA_CONSULTATION_PRICE_REPLY : consultationContext]
    .filter(Boolean).join(" ");
  const paymentInformation = consultationPriceRequested
    ? AMANDA_CONSULTATION_PAYMENT_REPLY
    : "";
  const resourceUrl = /^https:\/\/draamandaschroeder\.com\.br\//i.test(
    String(siteResource?.url || ""),
  )
    ? siteResource.url
    : "";
  const shouldIncludeLocation =
    !locationPreviouslyShared &&
    !siteRequested &&
    (
      availabilityRequested ||
      (
        consultationPriceRequested &&
        (!conversionExperienceEnabled || locationRequested)
      )
    );
  const location = shouldIncludeLocation
    ? [
        `A consulta presencial acontece na Clínica LIV, ${CLINIC_ADDRESS}.`,
        availabilityRequested && !consultationPriceRequested
          ? `Google Maps: ${CLINIC_MAPS_URL}`
          : "",
      ].filter(Boolean).join("\n")
    : "";
  const nextStep = availabilityRequested
    ? [
        "Quais dias da semana e qual período — manhã ou tarde — costumam funcionar melhor para você?",
      ].join(" ")
    : siteRequested && resourceUrl.endsWith("#resultados")
      ? buildBeforeAfterReply({ siteResource })
    : siteRequested && resourceUrl
      ? [
          /casos reais|antes e depois/i.test(
            String(siteResource?.context || ""),
          )
            ? "Esta página reúne explicações sobre o procedimento, a consulta, a recuperação e casos reais em contexto educativo:"
            : "Esta página reúne explicações sobre o procedimento e a consulta:",
          resourceUrl,
        ].join(" ")
      : !concern && consultationNextStep === "offer_availability" && conversionExperienceEnabled
        ? "Se quiser, posso verificar opções de horário com a equipe."
      : !concern && consultationPriceRequested && consultationNextStep !== "answer_only"
        ? "Se quiser, posso verificar opções de horário."
        : "";
  const explorationQuestion =
    !concern &&
    !availabilityRequested &&
    !consultationPriceRequested &&
    !consultationNextStep &&
    !siteRequested
      ? "O que mais você gostaria de saber?"
      : "";

  return [
    opening,
    consultationPriceRequested ? consultationContext : "",
    paymentInformation,
    location,
    nextStep,
    explorationQuestion,
  ].filter(Boolean).join("\n\n");
}

export function buildImageAcknowledgementReply({
  patientName,
  greetPatient = true,
  introduceBruna = true,
}) {
  const opening = [
    greetPatient ? greeting(patientName) : "",
    introduceBruna
      ? BRUNA_INTRODUCTION
      : "",
  ].filter(Boolean).join(" ");
  const acknowledgement = [
    "Obrigada por compartilhar sua foto e confiar na gente.",
    "Vou mostrar a foto à Dra. Amanda.",
    "Na avaliação presencial, ela poderá examinar com cuidado e conversar sobre as possibilidades, respeitando suas características.",
  ].join(" ");

  return [opening, acknowledgement].filter(Boolean).join(" ");
}

export function buildMissingInboundTextClarificationReply({
  patientName,
  introduceBruna = true,
  professional = "unknown",
} = {}) {
  if (!introduceBruna) return "Como posso ajudar você agora?";
  const canIntroduceAmanda = ["", "unknown", "amanda"].includes(
    String(professional || "").trim().toLowerCase(),
  );
  return [
    `${greeting(patientName)} ${BRUNA_INTRODUCTION}`,
    canIntroduceAmanda
      ? "A Dra. Amanda Schroeder é cirurgiã plástica e atende aqui na clínica. Me conta: o que você gostaria de avaliar ou melhorar?"
      : "Como posso ajudar com seu atendimento?",
  ].join("\n\n");
}

export function buildContextRoutingClarificationReply({
  patientName,
  introduceBruna = false,
  askForProfessional = false,
} = {}) {
  const opening = introduceBruna
    ? `${greeting(patientName)} ${BRUNA_INTRODUCTION}`
    : "";
  return [
    opening,
    ...(askForProfessional
      ? ["Qual profissional ou especialidade você procura?"]
      : ["Quero entender direitinho para te orientar.",
        "Você pode me explicar um pouco melhor qual atendimento ou dúvida gostaria de tratar conosco?"]),
  ].filter(Boolean).join(" ");
}

export function buildAppearanceDistressReviewReply({ patientName }) {
  return [
    greeting(patientName),
    "Obrigada por confiar em nós e compartilhar algo tão sensível.",
    "Sinto muito que isso esteja sendo difícil.",
    "Quero acolher você com cuidado e sem julgamentos; antes de falarmos sobre qualquer procedimento, posso entender um pouco melhor como você está se sentindo?",
  ].join(" ");
}

const RETURN_DAY_QUESTION = "Qual dia costuma funcionar melhor para o seu retorno?";
const RETURN_DAY = /(?<!\p{L})(?:(?:segunda|ter[çc]a|quarta|quinta|sexta)(?:-feira)?|s[áa]bado|domingo|amanh[ãa]|hoje)(?!\p{L})|\b(?:dia )?\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b|\bdia \d{1,2}\b/iu;

function returnAvailability(text) {
  const scheduled = /\b(?:retorno|reconsulta)(?: com o (?:dr\.? )?daniel)?(?: já)?(?: está| foi| ficou| tá)? (?:marcad[oa]|agendad[oa]|confirmad[oa])\b|\b(?:marquei|agendei|confirmei)\s+(?:meu |o )?retorno\b/iu;
  for (const sentence of text.split(/(?<!Dr)[.!?;\n]+/iu)) {
    if (scheduled.test(sentence) && !/\b(?:não|nao|ainda preciso|desmarquei|cancelei|remarcar|reagendar)\b/iu.test(sentence)) {
      return { detail: sentence.trim(), scheduled: true };
    }
  }
  if (/(?:qualquer dia|sem preferência de dia|não tenho preferência de dia)/iu.test(text)) {
    return {detail: text.trim(), label: ""};
  }
  for (const clause of text.split(/[.!?;\n]+|,\s*(?=(?:preciso|consigo|prefiro|devo|posso)\b)/iu).reverse()) {
    const day = RETURN_DAY.exec(clause);
    if (!day) continue;
    const before = clause.slice(0, day.index).trim();
    if (before && !/^(?:na|no)$/iu.test(before) && !/(?:consigo|posso|prefiro|disponibilidade|pode ser|melhor|para o retorno|retorno|disponível)\s*(?:ir|voltar|na|no|para)?\s*$/iu.test(before)) continue;
    if (/\b(?:exames?|coleta|laboratório)\b/iu.test(clause.slice(day.index)) || /\b(?:fazer|fiz|colher|colhi)\b/iu.test(before)) continue;
    const rest = clause.slice(day.index + day[0].length);
    const period = /^\s+(?:de manhã|pela manhã|à tarde|à noite|às \d{1,2}(?::\d{2}|h\d{0,2})?)/iu.exec(rest);
    const simple = !/\b(?:não|nao|exceto|menos|ou|mas)\b/iu.test(clause) &&
      !rest.slice(period?.[0].length || 0).trim();
    return { detail: clause.trim(), label: simple ? day[0].toLowerCase() + (period?.[0] || "") : "" };
  }
  return null;
}

export function buildDanielExamReturn({ text, recentConversation = [], receivedAt }) {
  const last = recentConversation.at(-1);
  let availability = returnAvailability(text);
  const dayReply = availability && !text.includes("?") && last?.role === "assistant" &&
    last.source === "bruna" && last.text?.includes(RETURN_DAY_QUESTION);
  if (!dayReply && !(/\bexames?\b/iu.test(text) &&
      /\b(?:retorno|retornar|reconsulta|voltar)\b/iu.test(text) &&
      /\b(?:precis[oa]|necess[áa]ri[oa]s?|necessidade|devo|tenho que|tem que|quais|algum|pedir|repetir|levar|solicitar)\b/iu.test(text))) return null;
  if (!availability) {
    const otherCare = recentConversation.findLastIndex(turn =>
      /\b(?:amanda|cirurgia|cirúrgic[oa]|pré-operatório)\b/iu.test(turn.text));
    const returnContext = otherCare < 0 ? recentConversation : recentConversation.slice(otherCare + 1);
    const danielStart = otherCare < 0 ? 0 : returnContext.findIndex(turn => /\b(?:daniel|cardiologia)\b/iu.test(turn.text));
    const sameCare = danielStart < 0 ? [] : returnContext.slice(danielStart);
    for (const turn of sameCare.slice().reverse()) {
      if (!["patient", "user"].includes(turn.role)) continue;
      availability = returnAvailability(turn.text);
      // Keep a relative date in its original context rather than echoing it as today's date.
      if (availability && /(?:amanh[ãa]|hoje)/iu.test(availability.detail) && turn.at) {
        const localDate = date => new Date(date).toLocaleDateString("pt-BR", {timeZone:"America/Sao_Paulo"});
        if (localDate(turn.at) !== localDate(receivedAt)) {
          availability = {detail: `${availability.detail} (mensagem de ${localDate(turn.at)})`, label: ""};
        }
      }
      if (availability) break;
    }
  }
  if (availability?.scheduled) {
    return {
      patientReply: "Encaminhei sua dúvida à equipe para confirmar com o Dr. Daniel se você precisa de mais algum exame antes do retorno.",
      teamRequest: `Confirmar com o Dr. Daniel a necessidade de exames. O paciente informou que já marcou o retorno: ${availability.detail}.`,
    };
  }
  let next = RETURN_DAY_QUESTION;
  if (availability) next = availability.label
    ? `Pedi à equipe que confira as opções para ${availability.label}.`
    : "Passei sua disponibilidade à equipe para conferir as opções de retorno.";
  return {
    patientReply: dayReply ? next : `Encaminhei à equipe sua dúvida sobre os exames para o Dr. Daniel confirmar. ${next}`,
    teamRequest: "Confirmar com o Dr. Daniel a necessidade de exames para o retorno. " +
      (availability ? `Disponibilidade informada: ${availability.detail}. Conferir opções de retorno.` : "Preferência de dia ainda não informada."),
  };
}

export function buildPatientReply({
  replyCode,
  currentText = "",
  patientName,
  procedure,
}) {
  const hello = greeting(patientName);

  if (replyCode === "MANUAL-RETURN-7D-01") {
    return REACTIVATION_REPLY;
  }

  if (replyCode === "ORG-DIR-01") {
    return [
      hello,
      BRUNA_INTRODUCTION,
      "Você procura uma avaliação com a Dra. Amanda ou uma consulta de cardiologia com o Dr. Daniel?",
    ].join(" ");
  }

  if (replyCode === "DANIEL-ENC-01") {
    if (isConsultationCostInquiry(currentText)) {
      return [hello, BRUNA_INTRODUCTION, "A consulta com o Dr. Daniel custa R$ 700,00."].join(" ");
    }
    return [
      hello,
      BRUNA_INTRODUCTION,
      "Recebemos sua procura pela cardiologia com o Dr. Daniel.",
      "Em breve continuaremos o atendimento por aqui.",
    ].join(" ");
  }

  if (replyCode === "AMANDA-HOSPITAL-01") {
    const procedureLabel =
      procedure === "lifting_facial"
        ? "o lifting facial"
        : procedure === "lifting_cervical"
          ? "a cervicoplastia (lifting cervical)"
          : "o lifting cervical e o lifting facial";
    return [
      hello,
      BRUNA_INTRODUCTION,
      `Sim. Com a equipe da Dra. Amanda, ${procedureLabel} ${
        procedure ? "é uma cirurgia realizada" : "são cirurgias realizadas"
      } em hospital, com anestesista e equipe cirúrgica.`,
      "Na consulta, a Dra. Amanda avalia se há indicação e explica como seria a cirurgia.",
    ].filter(Boolean).join(" ");
  }

  if (replyCode === "P-PRECO-01") {
    return [
      hello,
      "O preço depende do que a cirurgia vai incluir. A Dra. Amanda confirma o valor exato depois da avaliação.",
      procedure
        ? ""
        : `Qual cirurgia você está pesquisando?`,
    ].filter(Boolean).join(" ");
  }

  if (PROCEDURE_REPLY_CODES.has(replyCode)) {
    const procedureLabel =
      PROCEDURE_LABELS[procedure] || "esse procedimento";

    return [
      hello,
      BRUNA_INTRODUCTION,
      `Sobre ${procedureLabel}, a Dra. Amanda examina a região e conversa com você sobre o que gostaria de mudar.`,
      "Posso te explicar como funciona a consulta?",
    ].join(" ");
  }

  return null;
}

export function hasPendingReactivationHandoff(recentConversation) {
  const turns = Array.isArray(recentConversation)
    ? recentConversation
    : [];
  const handoffIndex = turns.findLastIndex(
    (turn) =>
      turn?.role === "assistant" &&
      String(turn?.text || "").trim() === REACTIVATION_REPLY,
  );

  if (handoffIndex < 0) return false;

  return !turns
    .slice(handoffIndex + 1)
    .some((turn) => turn?.source === "equipe_humana");
}

export function shouldSendAutomaticPatientReply({
  mode,
  plan,
  humanTakeoverToday,
  exactDuplicate,
  schedulingRequest,
  reviewAlertConfigured,
}) {
  if (
    mode !== "active" ||
    humanTakeoverToday ||
    exactDuplicate ||
    schedulingRequest ||
    plan?.automaticAllowed !== true
  ) {
    return false;
  }

  if (
    ![
      "standard_reply",
      "daniel_greeting_and_alert",
      "reactivation_notice",
    ].includes(
      plan?.route,
    )
  ) {
    return false;
  }

  if (
    plan.route === "daniel_greeting_and_alert" &&
    !reviewAlertConfigured
  ) {
    return false;
  }

  return Boolean(plan.replyCode);
}

export function shouldSendOpenAIPatientReply({
  mode,
  plan,
  decision,
  humanTakeoverToday,
  exactDuplicate,
  schedulingRequest,
  allowHumanContextContinuation = false,
}) {
  const continuationDecision =
    decision?.replyCode === CONTEXT_CONTINUATION_CODE &&
    String(decision?.reviewReason || "").startsWith(
      "context_continue:",
    );
  const clarificationDecision =
    decision?.replyCode === CONTEXT_CLARIFICATION_CODE &&
    String(decision?.reviewReason || "").startsWith(
      "context_clarification:",
    );
  const validatedHumanContextContinuation = Boolean(
    allowHumanContextContinuation === true &&
      humanTakeoverToday === true &&
      plan?.humanContextContinuationCandidate === true &&
      (continuationDecision || clarificationDecision),
  );

  if (
    mode !== "active" ||
    (humanTakeoverToday && !validatedHumanContextContinuation) ||
    exactDuplicate ||
    schedulingRequest ||
    plan?.automaticAllowed !== true ||
    plan?.route !== "standard_reply"
  ) {
    return false;
  }

  return Boolean(
    decision?.automaticAllowed === true &&
      decision?.urgent !== true &&
      decision?.route === "standard_reply" &&
      decision?.confidence === "high" &&
      String(decision?.suggestedReply || "").trim(),
  );
}

export function personalOpeningCandidate(plan, text, introduce, history, allowCervicalConcern = false) {
  const opening = openingContext(text);
  const own = foldMarketingText(opening.addition);
  let answer = "";
  if (plan.reason === "automation_identity") {
    return {status:"completed", model:"deterministic-identity", decision:{
      route:"standard_reply",confidence:"high",automaticAllowed:true,urgent:false,professional:"amanda",
      procedure:"",replyCode:"AMANDA-OPENING-INFO-01",replyWording:"approved_exact",reviewReason:"",
      suggestedReply:(introduce ? "Olá! " : "") + "Sou a Bruna, assistente virtual da Clínica LIV. Se preferir, você pode pedir para falar com a equipe."}};
  }
  if (plan.reason === "global_composition") answer = globalCompositionReply(text,history);
  else if (plan.reason === "opening_correction") {
    if (plan.procedure === "blefaroplastia") answer = "Na avaliação, a Dra. Amanda examina as pálpebras de cima e de baixo e explica o que a blefaroplastia pode ou não mudar.";
    else if (/\bonde fica\b/.test(own)) answer = "A clínica fica na " + CLINIC_ADDRESS + ".";
    else if (/faixa geral de valores/i.test(opening.origin)) answer = AMANDA_CONSULTATION_PRICE_REPLY;
    else answer = "Qual é a sua dúvida sobre a consulta?";
  } else if (plan.reason === "personal_addition") {
    if (opening.naturalResultConcern)
      answer = NATURAL_RESULT_REPLY;
    else if (/^a avaliacao e (?:atraves de uma consulta )?presencial[?.! ]*$/.test(own))
      answer = "Sim, a Dra. Amanda faz a avaliação presencial na Clínica LIV, em Pinheiros. Também há consulta online.";
    else if (/^(?:queria|quero|gostaria de) melhorar (?:a )?regiao dos olhos[!. ]*$/.test(own))
      answer = "Na consulta, você pode mostrar o que gostaria de mudar na região dos olhos. A Dra. Amanda examina as pálpebras e explica as opções e os limites de cada uma.";
    else if (opening.beneficiary) answer = "Na avaliação, sua mãe pode contar à Dra. Amanda o que gostaria de mudar. Depois do exame, a médica explica as opções e os limites de cada uma.";
    else if (/\bquero online\b/.test(own)) answer = "Sim, a Dra. Amanda atende por consulta online. Você pode fazer a avaliação por vídeo.";
  } else if (plan.reason === "known_procedure" && plan.procedure === "lifting_cervical" &&
      allowCervicalConcern && plan.professional === "amanda" &&
      META_LIFTING_ENTRIES.lifting_cervical.references.some(ref => {
        const prefix = META_LIFTING_ENTRIES.lifting_cervical.prefix + " Ref. " + ref;
        return text.startsWith(prefix) && /^\s+papada[.!?]*\s*$/iu.test(text.slice(prefix.length));
      })) {
    answer = "O contorno da papada pode ter relação com a gordura, a pele e o formato do queixo. Na consulta, a Dra. Amanda avalia esses fatores e explica o que a cervicoplastia (lifting cervical) pode mudar.";
    // A previous question can suppress a new one. Keep the approved copy intact.
    if (introduce) answer += " O que mais incomoda você nessa região, o volume, a pele mais solta ou os dois?";

  } else if (plan.reason === "known_procedure" && plan.procedure === "lifting_cervical" && /^ola[!. ]+quero saber sobre lifting cervical com a dra\.? amanda[.! ]*$/.test(own)) {
    answer = "O lifting cervical é uma cirurgia voltada ao contorno do pescoço. Você quer saber como funciona a avaliação ou tem uma dúvida específica?";
  }
  if (!answer) return null;
  return {status:"completed",model:"deterministic-personal-opening",decision:{
    route:"standard_reply",confidence:"high",automaticAllowed:true,urgent:false,professional:"amanda",
    procedure:plan.procedure || "",replyCode:"AMANDA-OPENING-INFO-01",reviewReason:"",
    suggestedReply:(introduce ? "Olá! " + BRUNA_INTRODUCTION + " " : "") + answer}};
}
