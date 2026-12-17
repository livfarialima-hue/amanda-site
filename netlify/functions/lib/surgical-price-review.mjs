import { BRUNA_INTRODUCTION } from "./patient-facing-identity.mjs";
import { resolveContactIdentity, usableProfileFirstName } from "./profile-name.mjs";
import { liftingOpeningDetails, asksPapadaStartingPrice, resolveOfferedInformationChoice, consultationQuestionTopics, offersOptionalPhoto, isPatientPhotoAssessmentRequest, isPersonalAppearanceConcern, wantsInformationOnly, expressedConcern } from "./patient-turn-context.mjs";
import { approvedProcedureInformationFacts, procedureReplyExample } from "./lifting-information.mjs";
import { hasApprovedGlobalSurgicalPriceDisclosure, isAutomaticSurgicalPriceProcedure, hasIsolatedLipoPapadaScope, hasBlefaroplastiaRangeScope, BLEFAROPLASTIA_PRICE_LINE, facialPriceLines, earPriceScope, SURGICAL_PRICE_DISCLOSURE, FIRST_PRICE_DISCLOSURE } from "./surgical-price-policy.mjs";
import { asksForResults, declinesLink, isDirectSiteRequest, getRecommendedSiteResource } from "./site-content.mjs";
import {
  NATURAL_RESULT_REPLY,
  buildConsultationInformationReply,
  buildBeforeAfterReply,
  hasClinicLocationInConversation,
  hasConsultationExplanationInConversation,
} from "./patient-replies.mjs";

import { faceConversationText, faceHospitalQuestion, foldMarketingText } from "./marketing-prefill.mjs";

export function globalCompositionReply(text, history) {
  const last = history?.at(-1);
  if (last?.role !== "assistant" || last.source !== "bruna" || !hasApprovedGlobalSurgicalPriceDisclosure(last.text)) return "";
  if (!/^(?:isso [eé] s[oó] honor[aá]rios?\?\s*)?o hospital (?:entra|est[aá] inclu[ií]do)\??$/i.test(String(text).trim())) return "";
  return HOSPITAL_REFERENCE;
}
const HOSPITAL_REFERENCE = "A referência global considera as despesas hospitalares. O total pode mudar conforme o hospital. O orçamento mostra o que está incluído e o que é cobrado à parte.";
const PAYMENT_TERMS = "O pagamento pode ser parcelado antecipadamente, com quitação antes da cirurgia. Há desconto à vista.";
const CERVICAL_RANGE = "entre R$ 18 mil e R$ 26 mil";
const CERVICAL_REFERENCE = `Para você ter uma noção de valores, a cervicoplastia (lifting cervical) tem uma referência ${CERVICAL_RANGE}.`;
const OTOPLASTY_RANGE = "entre R$ 8 mil e R$ 14 mil";
const CONSULTATION_PRICE = 500;
const PRICE_GUIDES = Object.freeze({
  facial: Object.freeze({
    path: "/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/",
    label: "uma cirurgia facial",
  }),
  breast: Object.freeze({
    path: "/conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo/",
    label: "uma cirurgia da mama",
  }),
  body: Object.freeze({
    path: "/conteudos/quanto-custa-cirurgia-plastica-corporal-sao-paulo/",
    label: "uma cirurgia corporal",
  }),
});
const LIFTING_PRICE_GUIDE_PATH =
  "/conteudos/quanto-custa-lifting-facial-sao-paulo/";
const LIFTING_PRICE_GUIDE_URL =
  `https://draamandaschroeder.com.br${LIFTING_PRICE_GUIDE_PATH}`;
const INVISIBLE_LINK_CHARACTERS = /[\u200B-\u200D\u2060\uFEFF]/g;
const PRICE_RANGE_LOWER_FACTOR = 0.9;
const PRICE_RANGE_UPPER_FACTOR = 1.1;
const CLINIC_LOCATION_REPLY = [
  "A Clínica LIV fica na R. Pais Leme, 215, cj. 710 — Pinheiros, São Paulo, CEP 05424-150.",
  "Google Maps: https://maps.app.goo.gl/yDFBmbcn5oDpHSM46",
].join("\n");
const LOCATION_REQUEST_PATTERN =
  /\b(?:onde\s+(?:voc[eê]s\s+)?ficam?|qual\s+(?:e|é)\s+o\s+endere[cç]o|endere[cç]o|localiza[cç][aã]o|como\s+chegar)\b/i;
const INITIAL_PRICE_TERMS_PATTERN =
  /\b(?:parcel(?:am|amento|ar)|quantas?\s+vezes|formas?\s+de\s+pagamento)\b|\b(?:inclu[ií](?:do|da|dos|das)?|inclus[oa]s?)\b.{0,55}\b(?:hospital|anestes(?:ia|ista))\b|\b(?:hospital|anestes(?:ia|ista))\b.{0,55}\b(?:inclu[ií](?:do|da|dos|das)?|inclus[oa]s?)\b/i;
const OTOPLASTY_OVERVIEW_REQUEST_PATTERN =
  /\botomodela[cç][aã]o\b|\bdiferen[cç]a\b.{0,80}\botoplastia\b|\botoplastia\b.{0,80}\bdiferen[cç]a\b|^\s*tudo\b/i;
const OTOPLASTY_OVERVIEW_REPLY_PATTERN =
  /(?:o termo )?[“\"]?otomodela[cç][aã]o[”\"]? (?:[eé] usado|[eé] um nome usado) para (?:t[eé]cnicas|abordagens) diferentes|a dra\. amanda examina (?:cada|as duas) orelhas?/i;

const FACIAL_PRICE_GUIDE_PROCEDURES = new Set([
  "lifting_facial",
  "lifting_cervical",
  "blefaroplastia",
  "otoplastia",
  "rinoplastia",
  "frontoplastia",
  "lip_lifting",
  "lipo_papada",
]);
const BREAST_PRICE_GUIDE_PROCEDURES = new Set([
  "mastopexia",
  "protese_mama",
  "mamoplastia_redutora",
]);
const BODY_PRICE_GUIDE_PROCEDURES = new Set([
  "lipoaspiracao",
  "abdominoplastia",
  "braquioplastia",
  "ninfoplastia",
  "contorno_corporal",
  "cirurgias_combinadas",
]);

const PRICE_REFERENCES = Object.freeze({
  lifting_facial: Object.freeze({
    label: "o lifting facial",
    cashProfessional: 26422.2,
    installmentProfessional: 28435.32,
    hospitalReference: 10000,
    rangeMinimumOverride: 26000,
    source: "CIRURGIAS 2025!A14:C14 + Página7!A11:D11",
  }),
  blefaroplastia: Object.freeze({
    label: "a blefaroplastia completa",
    cashProfessional: 14401.8,
    installmentProfessional: 15499.08,
    hospitalReference: 5500,
    source: "CIRURGIAS 2025!A4:C4 + Página7!A2:D2",
  }),
  otoplastia: Object.freeze({
    label: "a otoplastia",
    cashProfessional: 14401.8,
    installmentProfessional: 15499.08,
    hospitalReference: 6000,
    rangeMinimumOverride: 8000,
    rangeMaximumOverride: 14000,
    source: "Faixa operacional autorizada em 19/08/2026",
  }),
  rinoplastia: Object.freeze({
    label: "a rinoplastia com a equipe completa",
    cashProfessional: 23530.5,
    installmentProfessional: 25323.3,
    hospitalReference: 8800,
    source: "CIRURGIAS 2025!A24:C24 + Página7!A18:D18",
  }),
  lipoaspiracao: Object.freeze({
    label: "a lipoaspiração",
    cashProfessional: 23133.6,
    installmentProfessional: 24896.16,
    hospitalReference: 8765,
    source: "CIRURGIAS 2025!A15:C15 + Página7!A12:D12",
  }),
  abdominoplastia: Object.freeze({
    label: "a abdominoplastia",
    cashProfessional: 17860.5,
    installmentProfessional: 19221.3,
    hospitalReference: 10245,
    source: "CIRURGIAS 2025!A6:C6 + Página7!A4:D4",
  }),
  protese_mama: Object.freeze({
    label: "a inclusão de prótese de mama",
    cashProfessional: 18601.8,
    installmentProfessional: 20019.08,
    hospitalReference: 7225,
    source: "CIRURGIAS 2025!A13:C13 + Página7!A10:D10",
  }),
  mamoplastia_redutora: Object.freeze({
    label: "a mamoplastia sem prótese",
    cashProfessional: 20128.5,
    installmentProfessional: 21662.1,
    hospitalReference: 9345,
    source: "CIRURGIAS 2025!A18:C18 + Página7!A14:D14",
  }),
  braquioplastia: Object.freeze({
    label: "a braquioplastia",
    cashProfessional: 15422.4,
    installmentProfessional: 16597.44,
    hospitalReference: 10000,
    source: "CIRURGIAS 2025!A8:C8 + Página7!A6:D6",
  }),
  ninfoplastia: Object.freeze({
    label: "a ninfoplastia em ambiente hospitalar",
    cashProfessional: 10773,
    installmentProfessional: 11593.8,
    hospitalReference: 4000,
    source: "CIRURGIAS 2025!A20:C20 + Página7!A16:D16",
  }),
});

const PROCEDURE_LABELS = Object.freeze({
  lifting_cervical: "lifting cervical",
  frontoplastia: "frontoplastia",
  avaliacao_facial: "avaliação facial",
  lip_lifting: "lifting labial",
  lipo_papada: "lipoaspiração de papada",
  mastopexia: "mastopexia",
  contorno_corporal: "cirurgia de contorno corporal",
  cirurgias_combinadas: "cirurgias combinadas",
});

function firstName(value) {
  const name = usableProfileFirstName(value);
  if (!name) return "";

  if (name === name.toLowerCase() || name === name.toUpperCase()) {
    return `${name.charAt(0).toUpperCase()}${name.slice(1).toLowerCase()}`;
  }

  return name;
}

function limitText(value, maximumLength) {
  return Array.from(String(value || "").trim())
    .slice(0, maximumLength)
    .join("");
}

function safeLink(value) {
  return String(value || "")
    .replace(INVISIBLE_LINK_CHARACTERS, "")
    .trim();
}

function greeting(value) {
  const name = firstName(value);
  return name ? `Olá, ${name}!` : "Olá!";
}

function waitingGreeting(value) {
  const name = firstName(value);
  return name
    ? `${name}, obrigada por aguardar.`
    : "Obrigada por aguardar.";
}

function directPriceGreeting(
  value,
  recentConversation,
  introduceBruna = true,
) {
  const name = firstName(value);
  const hasPriorClinicTurn = (Array.isArray(recentConversation)
    ? recentConversation
    : []
  ).some(
    (turn) =>
      turn?.role === "assistant" ||
      ["bruna", "human", "equipe_humana"].includes(
        String(turn?.source || ""),
      ),
  );

  if (hasPriorClinicTurn || introduceBruna === false) {
    return name ? `Claro, ${name}.` : "Claro.";
  }

  const hello = name ? `Olá, ${name}!` : "Olá!";
  return `${hello} ${BRUNA_INTRODUCTION}`;
}

function roundedThousands(value) {
  return Math.round(Number(value || 0) / 1000) * 1000;
}

function formatBRL(value) {
  return `R$ ${roundedThousands(value) / 1_000} mil`;
}

function priceGuideForProcedure(procedure) {
  if (FACIAL_PRICE_GUIDE_PROCEDURES.has(procedure)) {
    return PRICE_GUIDES.facial;
  }
  if (BREAST_PRICE_GUIDE_PROCEDURES.has(procedure)) {
    return PRICE_GUIDES.breast;
  }
  if (BODY_PRICE_GUIDE_PROCEDURES.has(procedure)) {
    return PRICE_GUIDES.body;
  }
  return null;
}

function priceGuideUrl(guide) {
  return guide
    ? `https://draamandaschroeder.com.br${guide.path}`
    : "";
}

function conversationContainsPriceGuide(recentConversation, guide) {
  if (!guide?.path) return false;
  const pathWithoutTrailingSlash = guide.path.replace(/\/$/, "");
  return (Array.isArray(recentConversation)
    ? recentConversation
    : []
  ).some((turn) => {
    const text = String(turn?.text || "");
    return text.includes(pathWithoutTrailingSlash);
  });
}

function conversationContainsFacialPriceGuide(recentConversation) {
  return (
    conversationContainsPriceGuide(
      recentConversation,
      PRICE_GUIDES.facial,
    ) ||
    conversationContainsPriceGuide(
      recentConversation,
      { path: LIFTING_PRICE_GUIDE_PATH },
    )
  );
}

function priceGuideParagraph(procedure, recentConversation) {
  const guide = priceGuideForProcedure(procedure);
  const alreadyShared = guide === PRICE_GUIDES.facial
    ? conversationContainsFacialPriceGuide(recentConversation)
    : conversationContainsPriceGuide(recentConversation, guide);
  if (!guide || alreadyShared) {
    return "";
  }
  return `Aqui você pode ver o que entra no orçamento de ${guide.label}.\n${safeLink(priceGuideUrl(guide))}`;
}

function requestedPriceGuide(procedure, currentText, recentConversation) {
  if (declinesLink(currentText)) return "";
  if (!isDirectSiteRequest(currentText) && !/\b(?:mand[ae]|envi[ae]|quero|gostaria|pode.*(?:mandar|enviar))\b.{0,70}\b(?:artigo|guia|link|material|conte[uú]do)\b/i.test(currentText)) return '';
  if (procedure === 'lifting_facial' && !conversationContainsFacialPriceGuide(recentConversation)) {
    return `Veja o que compõe o valor: ${safeLink(LIFTING_PRICE_GUIDE_URL)}`;
  }
  return priceGuideParagraph(procedure, recentConversation);
}

// Keep the older "faixa geral ... como ponto de partida" exchange unchanged.
// The separate follow-up pilot verifies that exchange word for word.
const liftingPriceOpenings = new Set([
  "Olá! Gostaria de uma referência de valores para o lifting facial.",
  "Olá! Gostaria de uma referência de valor para o lifting facial. O que está incluído?",
]);

function priceNextStep(recentConversation, currentText, procedure) {
  if (/\b(?:s[oó]|apenas|somente)\s+(?:(?:quero|gostaria de)\s+(?:saber\s+)?)?(?:o[s]?\s+)?(?:valor(?:es)?|pre[çc]os?)\b/i.test(currentText)) return '';
  if (/n[aã]o\s+(?:quero|pretendo|vou)\s+(?:agendar|marcar)|vou pensar|prefiro pensar|s[oó]\s+(?:estou\s+)?pesquisando/i.test(currentText)) return '';
  if (hasConsultationExplanationInConversation(recentConversation, procedure)) return "";
  // One offer only. A short acceptance must refer to the explanation, not a booking.
  const offer = "Se quiser, posso te explicar como funciona a avaliação com a Dra. Amanda.";
  const firstLiftingRequest = procedure === "lifting_facial" && !recentConversation?.length &&
    liftingPriceOpenings.has(String(currentText).trim());
  return firstLiftingRequest ? "Incluir o pescoço pode mudar o valor. " + offer : offer;
}

function otoplastyOverviewParagraphs({
  procedure,
  currentText,
  recentConversation,
}) {
  if (procedure !== "otoplastia") return [];

  const turns = Array.isArray(recentConversation)
    ? recentConversation.slice(-8)
    : [];
  const alreadyAnswered = turns.some(
    (turn) =>
      (
        turn?.role === "assistant" ||
        ["bruna", "human", "equipe_humana"].includes(
          String(turn?.source || ""),
        )
      ) &&
      OTOPLASTY_OVERVIEW_REPLY_PATTERN.test(String(turn?.text || "")),
  );
  if (alreadyAnswered) return [];

  const patientContext = turns
    .filter(
      (turn) =>
        turn?.role !== "assistant" &&
        !["bruna", "human", "equipe_humana"].includes(
          String(turn?.source || ""),
        ),
    )
    .map((turn) => String(turn?.text || ""))
    .concat(String(currentText || ""))
    .join(" ");
  if (!OTOPLASTY_OVERVIEW_REQUEST_PATTERN.test(patientContext)) return [];

  return [
    "“Otomodelação” é um nome usado para abordagens diferentes, em geral para correções mais limitadas. Na otoplastia, o planejamento considera projeção, dobras e assimetrias de cada orelha.",
    "A Dra. Amanda examina as duas orelhas e ouve o que você gostaria de mudar. Na consulta, vocês conversam sobre as opções, cicatrizes, anestesia e recuperação.",
  ];
}

function initialPriceDiscoveryQuestion(procedure) {
  return procedure
    ? ""
    : "Você está pesquisando qual cirurgia?";
}

function clarificationFor(
  procedure,
  patientName,
  recentConversation = [],
) {
  const hello = greeting(patientName);

  if (!procedure) {
    return `${hello} Você pode me contar qual cirurgia está pesquisando?`;
  }

  if (procedure === "mastopexia") {
    return `${hello} Você está pensando em fazer a mastopexia com ou sem prótese? Isso muda o valor. O orçamento é feito depois da avaliação.`;
  }

  if (procedure === "cirurgias_combinadas") {
    return `${hello} Quais cirurgias você está pensando em fazer juntas? O valor depende dessa combinação e o orçamento é feito depois da avaliação.`;
  }

  if (procedure === "contorno_corporal") {
    return `${hello} O valor depende da cirurgia. Qual região do corpo você gostaria de avaliar?`;
  }

  if (procedure === "avaliacao_facial") {
    return buildConsultationInformationReply({
      patientName,
      consultationContextPreviouslyShared:
        hasConsultationExplanationInConversation(
          recentConversation,
          procedure,
        ),
      consultationPriceRequested: true,
      introduceBruna: false,
      locationPreviouslyShared:
        hasClinicLocationInConversation(recentConversation),
    });
  }

  const label = PROCEDURE_LABELS[procedure] || "esse procedimento";
  return `${hello} Preciso confirmar os valores atuais para ${label}. Posso verificar e te responder por aqui.`;
}

export function getSurgicalPriceReference(procedure) {
  const reference = PRICE_REFERENCES[procedure];
  if (!reference) return null;

  return {
    ...reference,
    cashTotal:
      reference.cashProfessional + reference.hospitalReference,
    installmentTotal:
      reference.installmentProfessional +
      reference.hospitalReference,
    rangeMinimum: roundedThousands(
      reference.rangeMinimumOverride ||
        (
          reference.cashProfessional +
          reference.hospitalReference
        ) * PRICE_RANGE_LOWER_FACTOR,
    ),
    rangeMaximum: roundedThousands(
      reference.rangeMaximumOverride ||
        (
          reference.installmentProfessional +
          reference.hospitalReference
        ) * PRICE_RANGE_UPPER_FACTOR,
    ),
  };
}

function internalPriceReferenceForConversation(procedure, currentText, recentConversation = []) {
  if ((!procedure || procedure === 'otoplastia') && earPriceScope(currentText, recentConversation)) return null;
  const patientTurns = (Array.isArray(recentConversation) ? recentConversation : [])
    .filter(t => t?.role === "user" || t?.source === "paciente");
  const specific = [String(currentText || ""), ...patientTurns.slice().reverse().map(t => String(t.text || ""))]
    .find(t => /superior|inferior|completa|consult[oó]rio|hospitalar|secund[aá]ria|revis[aã]o|incompleta/i.test(t)) || "";
  if (procedure === "blefaroplastia") {
    if (/superior/i.test(specific) && !/inferior|completa/i.test(specific)) {
      return {
        label: "a blefaroplastia superior", rangeMinimum: 14000, rangeMaximum: 18000,
        source: "CIRURGIAS 2025!A5:C5 + Página7!A3:D3",
      };
    }
    if (/inferior/i.test(specific) && !/superior|completa/i.test(specific)) return null;
  }
  if (procedure === "ninfoplastia" && /consult[oó]rio/i.test(specific)) return null;
  if (procedure === "rinoplastia" && /secund[aá]ria|revis[aã]o|incompleta/i.test(specific)) return null;
  return getSurgicalPriceReference(procedure);
}

export function buildSurgicalInitialPriceReply({
  patientName,
  procedure,
  recentConversation = [],
  currentText = "",
  introduceBruna = true,
}) {
  const location = LOCATION_REQUEST_PATTERN.test(String(currentText || ""))
    ? CLINIC_LOCATION_REPLY
    : "";
  if (procedure === "lifting_facial" && faceHospitalQuestion(currentText)) {
    return [
      directPriceGreeting(patientName, recentConversation, introduceBruna),
      HOSPITAL_REFERENCE,
      "A extensão do lifting e a combinação com outras cirurgias também influenciam o valor. Na avaliação, a Dra. Amanda conversa com você sobre quais regiões tratar.",
    ].filter(Boolean).join("\n\n");
  }
  const asksAboutTerms = INITIAL_PRICE_TERMS_PATTERN.test(
    String(currentText || ""),
  );
  const paymentContext = asksAboutTerms
    ? `O orçamento mostra o que está incluído e o que é cobrado à parte. ${PAYMENT_TERMS}`
    : "";
  const initialExplanation =
    procedure === "lifting_cervical"
      ? "O valor da cervicoplastia depende da extensão da cirurgia no pescoço e pode mudar se incluir o rosto. A Dra. Amanda avalia essas opções na consulta."
      : "O valor depende do que será feito na cirurgia. A Dra. Amanda confirma o orçamento depois da avaliação.";
  const guide = requestedPriceGuide(procedure, currentText, recentConversation);
  const otoplastyOverview = otoplastyOverviewParagraphs({
    procedure,
    currentText,
    recentConversation,
  });
  return [
    directPriceGreeting(
      patientName,
      recentConversation,
      introduceBruna,
    ),
    location,
    ...otoplastyOverview,
    asksAboutTerms ? '' : initialExplanation,
    guide,
    paymentContext,
    initialPriceDiscoveryQuestion(procedure),
  ].filter(Boolean).join("\n\n");
}

// Wording only, after the existing price decision. Match the entire request:
// a concern, a refusal or a second question must keep its own context.
function firstPriceOpening(procedure, currentText) {
  const text = faceConversationText(currentText).normalize("NFD").replace(/\p{M}/gu, "")
    .toLowerCase().trim().replace(/\s+/g, " ").replace(/^(?:ola|oi|bom dia|boa tarde|boa noite)[!,.\s]+/, "");
  const match = /^(?:quanto custa|qual (?:e )?o (?:valor|preco) (?:de|do|da)|(?:gostaria de |quero )?(?:saber )?(?:(?:o )?(?:valor|preco) (?:de|do|da)|uma referencia de valores? para)) (?:[oa] )?(.+?)[.!?]*$/.exec(text);
  const topic = match?.[1] ?? (asksPapadaStartingPrice(currentText) ? "lipo de papada" : null);
  if (procedure === "lifting_facial") {
    if (/^lifting facial (?:so|apenas|somente) (?:do|no) rosto$/.test(topic)) {
      return { faceOnly: true, invitation: "Se quiser, me conta o que você gostaria de melhorar no rosto." };
    }
    if (topic === "lifting facial") return { invitation: "Se quiser, me conta o que te fez pensar no lifting facial." };
    if (topic === "minilifting") return { invitation: "Se quiser, me conta o que te fez pensar no minilifting." };
  }
  if (procedure === "lifting_cervical" && ["lifting cervical", "cervicoplastia"].includes(topic)) {
    return { invitation: "Se quiser, me conta o que você gostaria de melhorar na região do pescoço." };
  }
  if (procedure === "lipo_papada" && /^lipo de papada(?: isolada)?$/.test(topic)) {
    return { invitation: "Se quiser, me conta o que você gostaria de mudar nessa região." };
  }
  if (procedure === "otoplastia" && topic === "otoplastia") {
    return { invitation: "Se quiser, me conta o que te fez pensar na otoplastia." };
  }
  if (procedure === "blefaroplastia" && /^(?:blefaroplastia|blefaroplastia superior e inferior|blefaroplastia das palpebras superiores e inferiores juntas)$/.test(topic)) {
    return { invitation: "Se quiser, me conta o que você gostaria de melhorar na região dos olhos." };
  }
  return null;
}

function facialReferenceParagraph(currentText, recentConversation, opening) {
  const lines = facialPriceLines(currentText, recentConversation);
  if (lines.length > 1) return ['Como referências iniciais:', ...lines].join('\n');
  const [label, range] = lines[0].replace(/^•\s*/, '').split(': ');
  if (opening) {
    if (opening.facialAd) return "Para o lifting facial do anúncio, a estimativa fica " + range + ".";
    const scope = opening.faceOnly ? " só do rosto, sem incluir o pescoço" : "";
    return "Para o " + label.toLowerCase() + scope + ", a estimativa fica " + range + ".";
  }
  return `Para você ter uma noção de valores, o ${label.toLowerCase()} tem uma referência ${range}.`;
}

// The price belongs to the named procedure. The person's concern is not a diagnosis.
function liftingConcernReply(details) {
  if (!details || details.conflict) return "";
  const {region, looseSkin, expression} = details;
  const focus = looseSkin ? "a flacidez " + region : "o que te incomoda " + region;
  const concern = region
    ? "O valor para tratar " + focus + " pode ser diferente. A Dra. Amanda avalia a região na consulta antes de dizer se há indicação de cirurgia."
    : looseSkin ? "Na consulta, a Dra. Amanda avalia a flacidez e explica se há indicação de cirurgia." : "";
  return [
    concern,
    expression ? NATURAL_RESULT_REPLY : "",
  ].filter(Boolean).join("\n\n");
}

export function buildSurgicalPriceSuggestedReply({
  patientName,
  procedure,
  recentConversation = [],
  referenceCategory = "",
  sourceReference = "",
  directToPatient = false,
  currentText = "",
  introduceBruna = true,
  offerNextStep = true,
  includeGreeting = true,
}) {
  const lifting = liftingOpeningDetails(currentText, recentConversation);
  if (lifting?.conflict || ((!procedure || procedure === 'otoplastia') && earPriceScope(currentText, recentConversation))) {
    return buildSurgicalPriceHoldingReply({patientName, procedure, recentConversation, currentText, introduceBruna});
  }
  const approvedBlefaroplastia = procedure === 'blefaroplastia' &&
    hasBlefaroplastiaRangeScope(currentText, recentConversation);
  if (directToPatient && (!isAutomaticSurgicalPriceProcedure(procedure) ||
      (procedure === 'blefaroplastia' && !approvedBlefaroplastia))) {
    return buildSurgicalPriceHoldingReply({patientName, procedure, recentConversation, currentText, introduceBruna});
  }
  if (procedure === 'lipo_papada' && !hasIsolatedLipoPapadaScope(currentText, recentConversation)) {
    return buildSurgicalPriceHoldingReply({patientName, procedure, recentConversation, currentText, introduceBruna});
  }
  const paymentContext = /parcel|pagamento|desconto|[àa]\s+vista|quantas?\s+vezes/i.test(currentText)
    ? PAYMENT_TERMS
    : "";
  if (directToPatient || procedure === 'lipo_papada' || approvedBlefaroplastia) {
    const concern = lifting?.procedure === procedure ? liftingConcernReply(lifting) : "";
    const opening = concern ? {facialAd:lifting.ad} : directToPatient && includeGreeting && introduceBruna && !recentConversation.length
      ? firstPriceOpening(procedure, currentText) : null;
    const gallery = asksForResults(currentText);
    const photoEstimate = procedure === "lifting_facial" && !includeGreeting && !offerNextStep &&
      isPatientPhotoAssessmentRequest(currentText) && /\blifting facial\b/i.test(currentText);
    const shortEstimate = opening || (photoEstimate || (gallery && ['lifting_facial','lifting_cervical'].includes(procedure)) ? {} : null);
    const range = procedure === 'lifting_facial'
      ? facialReferenceParagraph(currentText, recentConversation, shortEstimate)
      : procedure === 'lifting_cervical'
        ? (shortEstimate
          ? `Para a cervicoplastia (lifting cervical), a estimativa fica ${CERVICAL_RANGE}.`
          : CERVICAL_REFERENCE)
        : procedure === 'lipo_papada'
          ? 'Para a lipo de papada isolada, a estimativa fica entre R$ 12 mil e R$ 18 mil.'
          : approvedBlefaroplastia ? BLEFAROPLASTIA_PRICE_LINE
          : opening
            ? `Para a otoplastia, a estimativa fica ${OTOPLASTY_RANGE}.`
            : `A otoplastia tem uma referência ${OTOPLASTY_RANGE}.`;
    return [
      includeGreeting ? directPriceGreeting(patientName, recentConversation, introduceBruna) + (opening && !concern ? " 😊" : "") : '',
      procedure === "lifting_facial" && faceHospitalQuestion(currentText)
        ? "A referência global considera as despesas hospitalares." : "",
      range,
      concern,
      shortEstimate ? FIRST_PRICE_DISCLOSURE : SURGICAL_PRICE_DISCLOSURE,
      approvedBlefaroplastia
        ? 'Na consulta, a Dra. Amanda examina as pálpebras e explica as opções e o acompanhamento pós-operatório.'
        : '',
      ...otoplastyOverviewParagraphs({procedure,currentText,recentConversation}),
      paymentContext,
      LOCATION_REQUEST_PATTERN.test(currentText) && !hasClinicLocationInConversation(recentConversation) ? CLINIC_LOCATION_REPLY.split('\n')[0] : '',
      gallery
        ? buildBeforeAfterReply({siteResource:getRecommendedSiteResource({procedure, currentMessage:currentText, recentConversation})})
        : requestedPriceGuide(procedure, currentText, recentConversation),
      offerNextStep && !concern && !gallery && !expressedConcern(currentText) && !wantsInformationOnly(currentText, recentConversation) ? opening?.invitation || priceNextStep(recentConversation, currentText, procedure) : '',
    ].filter(Boolean).join('\n\n');
  }
  if (procedure === "lifting_cervical") {
    const guide = conversationContainsFacialPriceGuide(recentConversation)
      ? ""
      : `Veja o que compõe o valor: ${safeLink(priceGuideUrl(PRICE_GUIDES.facial))}`;
    const location =
      directToPatient &&
      LOCATION_REQUEST_PATTERN.test(String(currentText || ""))
        ? CLINIC_LOCATION_REPLY
        : "";
    return [
      directToPatient
        ? directPriceGreeting(
            patientName,
            recentConversation,
            introduceBruna,
          )
        : waitingGreeting(patientName),
      location,
      CERVICAL_REFERENCE,
      SURGICAL_PRICE_DISCLOSURE,
      paymentContext,
      guide,
    ].filter(Boolean).join("\n\n");
  }

  if (procedure === "lifting_facial") {
    const guide = conversationContainsFacialPriceGuide(recentConversation)
      ? ""
      : `Veja o que compõe o valor: ${safeLink(LIFTING_PRICE_GUIDE_URL)}`;
    const location =
      directToPatient &&
      LOCATION_REQUEST_PATTERN.test(String(currentText || ""))
        ? CLINIC_LOCATION_REPLY
        : "";

    return [
      waitingGreeting(patientName),
      location,
      facialReferenceParagraph(currentText, recentConversation),
      SURGICAL_PRICE_DISCLOSURE,
      paymentContext,
      guide,
    ].filter(Boolean).join("\n\n");
  }

  const priceReference = internalPriceReferenceForConversation(procedure, currentText, recentConversation);
  if (!priceReference) {
    return clarificationFor(
      procedure,
      patientName,
      recentConversation,
    );
  }

  const priceContext = [
    waitingGreeting(patientName),
    `Para ${priceReference.label}, a estimativa fica entre ${formatBRL(priceReference.rangeMinimum)} e ${formatBRL(priceReference.rangeMaximum)}.`,
  ].join(" ");
  const budgetContext =
    SURGICAL_PRICE_DISCLOSURE;
  const careAndPayment = [
    paymentContext,
  ].filter(Boolean).join(" ");
  const procedureGuide = priceGuideForProcedure(procedure);
  const guide = procedureGuide && !conversationContainsPriceGuide(
    recentConversation,
    procedureGuide,
  )
    ? `Veja o que entra no orçamento.\n${safeLink(priceGuideUrl(procedureGuide))}`
    : "";
  return [
    priceContext,
    budgetContext,
    careAndPayment,
    guide,
  ].filter(Boolean).join("\n\n");
}

// Shared by inbound and human-resume. Only existing approved facts and a
// price plan already authorized by surgical-price-policy can enter this reply.
export function buildAcceptedProcedurePriceReply({plan, currentText, recentConversation = []} = {}) {
  const choice = resolveOfferedInformationChoice({text:currentText,recentConversation});
  const cervical = plan?.procedure === 'lifting_cervical' && plan.reason === 'lifting_price_range_direct' &&
    (!plan.professional || plan.professional === 'amanda');
  if (plan?.procedure === 'lifting_facial' && plan.reason === 'lifting_price_range_direct' &&
      plan.automaticAllowed === true && (!plan.professional || plan.professional === 'amanda') &&
      isPatientPhotoAssessmentRequest(currentText)) {
    const identity = resolveContactIdentity({currentText, recentConversation});
    const name = usableProfileFirstName(identity.name);
    const areas = [];
    if (/\bbochechas?\b/iu.test(currentText)) areas.push('nas bochechas');
    if (/\bboca\b/iu.test(currentText)) areas.push('perto da boca');
    const explainsLifting = /\b(?:informa[cç][oõ]es|saber mais|entender|explique|explicar|como funciona)\s+(?:(?:sobre|d[oe]|a respeito d[oe])\s+)?(?:o\s+)?lifting facial\b/iu.test(currentText);
    const explanation = explainsLifting
      ? procedureReplyExample({topic:"procedure_explanation"},plan.procedure).split(". ")[0] : "";
    const concern = areas.join(' e ');
    const photo = (name ? name + ', obrigada' : 'Obrigada') + ' pela confiança! Se você se sentir à vontade, pode enviar as fotos por aqui.' +
      (areas.length ? ' Elas podem ajudar a mostrar o que te incomoda ' + concern + '.' : '') +
      ' A indicação e o orçamento individual dependem da consulta.';
    const price = buildSurgicalPriceSuggestedReply({procedure:plan.procedure,currentText,recentConversation,
      directToPatient:true,includeGreeting:false,introduceBruna:false,offerNextStep:false});
    return {status:'completed', model:'deterministic-photo-price',
      coveredIntents:['price_surgery','photo_assessment_request',
        ...(explanation ? ['procedure_information'] : []),
        ...(areas.length && isPersonalAppearanceConcern(currentText) ? ['appearance_concerns'] : [])],
      decision:{route:'standard_reply',confidence:'high',automaticAllowed:true,urgent:false,
        professional:'amanda',procedure:plan.procedure,replyCode:plan.replyCode,replyWording:'approved_exact',
        suggestedReply:photo + '\n\n' + (explanation ? explanation + '. ' : '') + price,reviewReason:''}};
  }
  if (!choice && !cervical && plan?.procedure !== 'lipo_papada') return null;
  if (!['lifting_price_range_direct','otoplasty_price_range_direct','lipo_papada_price_range_direct','blefaroplastia_price_range_direct'].includes(plan?.reason) || plan.automaticAllowed !== true ||
      !isAutomaticSurgicalPriceProcedure(plan.procedure) ||
      (plan.procedure === 'lipo_papada' && !hasIsolatedLipoPapadaScope(currentText,recentConversation))) return null;
  const approved = approvedProcedureInformationFacts({text:currentText,procedure:plan.procedure,recentConversation});
  const facts = approved?.facts.filter(fact => ['procedure_explanation','neck_procedure_explanation','recovery'].includes(fact.topic)) || [];
  const combined = cervical && /\b(?:lipo(?:aspira[çc][aã]o)?|associa\w*|associa[çc][aã]o|combinad[ao]s?|junto[as]?)\b/iu.test(choice?.requestText || currentText);
  if (!facts.length && !cervical) return null;
  const optionalPhoto = cervical && !combined && offersOptionalPhoto(currentText);
  const coveredIntents = new Set(['price_surgery']);
  if (optionalPhoto) coveredIntents.add('photo_assessment_request');
  for (const fact of facts) {
    if (['procedure_explanation','neck_procedure_explanation'].includes(fact.topic)) coveredIntents.add('procedure_information');
    if (fact.topic === 'recovery') coveredIntents.add('recovery');
    if (plan.procedure === 'lifting_facial') coveredIntents.add(`lifting_${fact.topic}`);
  }
  const price = buildSurgicalPriceSuggestedReply({procedure:plan.procedure,currentText:choice?.requestText || currentText,
    recentConversation,directToPatient:true,introduceBruna:optionalPhoto,includeGreeting:optionalPhoto,offerNextStep:!combined && !optionalPhoto});
  // Credit the gallery only when its approved destination is in the actual reply.
  if (optionalPhoto && asksForResults(currentText)) {
    const gallery = getRecommendedSiteResource({procedure:plan.procedure, currentMessage:currentText, recentConversation});
    if (gallery?.url && price.includes(gallery.url)) coveredIntents.add("resource");
  }
  return {
    status:'completed', model:optionalPhoto ? 'deterministic-photo-price' : 'deterministic-approved-procedure-price',
    // Internal coverage, not model output. Extra requests still veto selection.
    coveredIntents:[...coveredIntents],
    pendingDetails:combined ? ['o orçamento da associação com a cervicoplastia'] : [],
    decision:{route:'standard_reply',confidence:'high',automaticAllowed:true,urgent:false,
      professional:'amanda',procedure:plan.procedure,replyCode:plan.replyCode,reviewReason:'',
      ...(cervical ? {replyWording:'approved_exact'} : {}),
      suggestedReply:[choice ? 'Claro, te explico os dois.' : '',...facts.map(fact=>fact.statement),cervical && !optionalPhoto && (combined || !asksForResults(currentText)) ? 'Referência para a cervicoplastia isolada:\n' + price : price,
        optionalPhoto ? 'Obrigada pela confiança! Se você se sentir à vontade, pode enviar a foto por aqui. Ela pode ajudar a gente a entender melhor a sua dúvida. A Dra. Amanda avalia a indicação na consulta.' : '',
        combined ? 'Essa faixa vale apenas para a cervicoplastia isolada. O orçamento dos procedimentos associados precisa ser confirmado pela equipe.' : ''].filter(Boolean).join('\n\n')},
  };
}

export function buildSurgicalPriceHoldingReply({
  patientName,
  procedure,
  overnight = false,
  currentText = "",
  recentConversation = [],
  introduceBruna = true,
}) {
  const opening = directPriceGreeting(
    patientName,
    recentConversation,
    introduceBruna,
  );
  if (liftingOpeningDetails(currentText, recentConversation)?.conflict) {
    return [opening, "Vou confirmar com a equipe qual referência de valor se aplica ao que você descreveu."].join("\n\n");
  }
  const reference = PRICE_REFERENCES[procedure];
  const returnTiming = overnight ? "pela manhã" : "por aqui";
  const text = String(currentText || "");
  const earScope = !procedure || procedure === 'otoplastia' ? earPriceScope(currentText, recentConversation) : '';
  if (earScope) return [opening,
    earScope === 'size'
      ? 'Vou confirmar com a equipe os valores para a redução do tamanho das orelhas e te responder por aqui. O plano e o orçamento dependem da avaliação com a Dra. Amanda.'
      : 'Você quer diminuir o tamanho da orelha ou corrigir o afastamento em relação à cabeça? Isso muda a cirurgia e o valor.',
  ].join('\n\n');
  const unresolvedFacialProcedure =
    !procedure || procedure === "avaliacao_facial";
  const location =
    LOCATION_REQUEST_PATTERN.test(text) &&
    !hasClinicLocationInConversation(recentConversation)
      ? CLINIC_LOCATION_REPLY
      : "";

  if (unresolvedFacialProcedure) {
    const clarification = procedure === "avaliacao_facial"
        ? "Você quer saber o valor de uma cirurgia nas pálpebras, no rosto, no pescoço ou na papada?"
        : "Você quer saber o valor de qual procedimento?";
    return [
      opening,
      location,
      clarification,
    ].filter(Boolean).join("\n\n");
  }

  const pendingTopic = /quantas?\s+vezes|parcel/i.test(text)
    ? "a quantidade de parcelas disponível"
    : /desconto|[àa]\s+vista/i.test(text)
      ? "a condição atual de desconto à vista"
      : /inclu[ií]|hospital|anestes/i.test(text)
        ? "quais itens se aplicam ao orçamento"
        : procedure === 'lipo_papada'
          ? hasIsolatedLipoPapadaScope(currentText,recentConversation)
            ? 'sua dúvida sobre o valor da lipo de papada isolada'
            : 'a referência de valor para o tratamento solicitado'
        : reference
          ? `a faixa atual de valor para ${procedure === "blefaroplastia" ? "a blefaroplastia" : reference.label}`
          : "a faixa atual de valor desse procedimento";
  const paymentContext =
    /parcel|quantas?\s+vezes|desconto|[àa]\s+vista/i.test(text)
      ? PAYMENT_TERMS
      : "";

  const approved = approvedProcedureInformationFacts({text:currentText,procedure,recentConversation});
  const facts = approved?.facts.filter(fact => ['procedure_explanation','neck_procedure_explanation','recovery'].includes(fact.topic)) || [];

  return [
    opening,
    location,
    ...facts.map(fact => fact.statement),
    `Vou confirmar ${pendingTopic} com a equipe e te retorno ${returnTiming}.`,
    paymentContext,
  ].filter(Boolean).join("\n\n");
}

export function isSurgicalPriceReview(decision, plan) {
  if (decision?.route !== "human_review") return false;
  if (consultationQuestionTopics(String(decision.reviewReason || '').replace(/_/g,' ')).includes('remote_consultation')) return false;

  // UNKNOWN-REVIEW carries the actual unresolved subject. A price keyword in
  // the earlier deterministic plan cannot overwrite that semantic decision.
  if (decision.replyCode === 'UNKNOWN-REVIEW-01') {
    return /(?:price|preco|valor|orcamento)/i.test(decision.reviewReason || '');
  }

  const reason = [
    decision?.reviewReason,
    plan?.reason,
    plan?.requestReason,
  ]
    .filter(Boolean)
    .join(" ");
  if (/pending_hospital_quote_followup/i.test(reason)) return false;
  return /(?:price|preco|valor|orcamento)/i.test(reason);
}

export function buildPendingHospitalQuoteAlert({
  patientName,
  patientMessage,
}) {
  const hello = greeting(patientName);
  const suggestion = `${hello} Obrigada pela visita e pela mensagem. Estamos confirmando o valor do hospital e retornaremos assim que tivermos essa informa\u00e7\u00e3o.`;

  return [
    "OR\u00c7AMENTO HOSPITALAR \u2014 RESPOSTA HUMANA NECESS\u00c1RIA",
    `Paciente: ${limitText(patientMessage, 180) || "Mensagem sem texto."}`,
    "N\u00c3O RESPONDER AUTOMATICAMENTE. Sugest\u00e3o para revisar e copiar:",
    suggestion,
  ].join("\n");
}

export function buildPriceReviewSourceNote({procedure, currentText = "", recentConversation = []}) {
  const reference = internalPriceReferenceForConversation(procedure, currentText, recentConversation);
  if (isAutomaticSurgicalPriceProcedure(procedure) && (procedure !== 'lipo_papada' || hasIsolatedLipoPapadaScope(currentText, recentConversation)) &&
      (procedure !== 'blefaroplastia' || hasBlefaroplastiaRangeScope(currentText, recentConversation))) {
    return "Base: faixa operacional já autorizada para este procedimento. Reenvio ou negociação continuam sujeitos à sua revisão.";
  }
  return reference
    ? `Base histórica interna: TABELA DR. JOÃO 2025.xlsx — ${reference.source}. Estimativa sugerida, não tabela atual da Dra. Amanda: confirmar valores atuais, variante, hospital e itens antes de enviar.`
    : "SEM FAIXA SEGURA para o procedimento/variante informado. Falta referência compatível; definir a faixa atual ou esclarecer o procedimento antes de enviar valores.";
}

export function buildPriceReviewAlert({
  patientName,
  patientMessage,
  procedure,
  recentConversation = [],
  referenceCategory = "",
  sourceReference = "",
}) {
  const suggestion = buildSurgicalPriceSuggestedReply({
    patientName,
    procedure,
    recentConversation,
    referenceCategory,
    sourceReference,
    currentText: patientMessage,
  });
  const sourceNote = buildPriceReviewSourceNote({procedure, currentText: patientMessage, recentConversation});

  return [
    "PREÇO CIRÚRGICO — REVISAR",
    `Pergunta: ${limitText(patientMessage, 80) || "Mensagem sem texto."}`,
    sourceNote,
    "Ação: conferir faixa e texto; depois enviar manualmente no WhatsApp. Este e-mail não agenda nem autoriza o envio de preço pela Bruna.",
    "VALOR NÃO ENVIADO. Revise e copie manualmente:",
    suggestion,
  ].join("\n");
}
