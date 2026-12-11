import { catalogForDecision } from "./automation-mode.mjs";
import catalog from "./bruna-policy/approved-facts.json" with { type: "json" };
import { BRUNA_INTRODUCTION } from "./patient-facing-identity.mjs";
import { usableProfileFirstName } from "./profile-name.mjs";
import { informationRequestText, isProcedureExplanationInquiry } from "./patient-turn-context.mjs";

export const LIFTING_FACIAL_INFORMATION_REPLY_CODE =
  "LIFTING-FACIAL-INFORMATION-01";
export const LIFTING_SCOPE_COMPARISON_REPLY_CODE =
  "LIFTING-SCOPE-COMPARISON-01";

const DURATION_PATTERN =
  /\b(?:quanto\s+tempo\s+(?:leva|dura)|dura[cç][aã]o|tempo\s+(?:da\s+)?cirurgia|tempo\s+cir[uú]rgico)\b/i;
const RECOVERY_PATTERN =
  /\b(?:recupera[cç][aã]o|p[oó]s[-\s]?operat[oó]rio|afastamento|repouso|incha[cç]o|roxos?|hematomas?|retomar\s+(?:o\s+)?trabalho|voltar\s+(?:ao\s+)?trabalho|voltar\s+[àa]\s+rotina)\b/i;
const INDICATION_PATTERN =
  /\b(?:indica[cç](?:[aã]o|[oõ]es)|indicado|indicada|(?:se|talvez|acho\s+que)\s+(?:eu\s+)?(?:ainda\s+)?(?:n[aã]o\s+)?precis[oa]|necess[aá]rio|necess[aá]ria|faz\s+sentido|idade\s+certa|momento\s+de\s+operar)\b/i;
const MINI_LIFTING_PATTERN = /\bmini\s*lifting\b/i;
const LIFTING_PATTERN = /\blifting(?:\s+facial)?\b/i;
const SCOPE_COMPARISON_PATTERN =
  /\b(?:diferen[cç]a|diferenciam?|qual|compar(?:ar|a[cç][aã]o)|ambos|cada\s+um|versus|vs\.?)\b/i;

function formattedFirstName(value) {
  const raw = usableProfileFirstName(value);
  if (!raw) return "";
  if (raw === raw.toLowerCase() || raw === raw.toUpperCase()) {
    return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
  }
  return raw;
}

export function liftingFacialInformationTopics({
  text,
  procedure,
} = {}) {
  const value = String(text || "");
  const procedureValue = String(procedure || "");
  const topics = [];
  const withoutMiniLifting = value.replace(MINI_LIFTING_PATTERN, " ");
  const comparesLiftingScopes =
    ["lifting_facial", "mini_lifting"].includes(procedureValue) &&
    MINI_LIFTING_PATTERN.test(value) &&
    LIFTING_PATTERN.test(withoutMiniLifting) &&
    SCOPE_COMPARISON_PATTERN.test(value);

  if (comparesLiftingScopes) topics.push("scope_comparison");
  if (procedureValue !== "lifting_facial") return topics;

  if (/\bdeep[\s-]*plane\b/i.test(value)) topics.push("deep_plane");
  if (isProcedureExplanationInquiry(value)) topics.push("procedure_explanation");
  if (/\b(?:onde|como|quais)\b[^.!?\n]{0,70}\bcicatriz(?:es)?\b|\bcicatriz(?:es)?\b[^.!?\n]{0,40}\b(?:ficam|fica|ficar[aã]o|s[aã]o|vis[ií]veis|aparentes)\b|(?:^|[.!?\n])\s*(?:e\s+)?(?:a\s+|as\s+)?cicatriz(?:es)?\s*\?/i.test(value)) topics.push("scars");
  if (/\banestesia\b/i.test(value)) topics.push("anesthesia");
  if (/\b(?:hospital|hospitais)\b/i.test(value)) topics.push("hospital");
  if (DURATION_PATTERN.test(value)) topics.push("duration");
  if (RECOVERY_PATTERN.test(value)) topics.push("recovery");
  if (INDICATION_PATTERN.test(value)) topics.push("indication");
  return topics;
}

export function liftingFacialInformationReplyCode({
  text,
  procedure,
} = {}) {
  return liftingFacialInformationTopics({ text, procedure }).includes(
    "scope_comparison",
  )
    ? LIFTING_SCOPE_COMPARISON_REPLY_CODE
    : LIFTING_FACIAL_INFORMATION_REPLY_CODE;
}

const activeFacts = new Map(catalog
  .filter(entry => entry.status === "approved" && entry.automatic && entry.risk === "low")
  .map(entry => [entry.id, entry]));

function selectedFact(entry) {
  const { topic, statement, referencePage } = entry;
  return referencePage ? { topic, source: referencePage, statement } : { topic, statement };
}

export function approvedLiftingFacialFacts(options) {
  return catalogForDecision(process.env.WHATSAPP_AUTOMATION_MODE) ? selectLiftingFacts(options) : null;
}

function selectLiftingFacts({ text, procedure } = {}) {
  const topics = liftingFacialInformationTopics({ text, procedure });
  if (!topics.length) return null;
  // Catalog order preserves the original FAQ-first ordering for combined questions.
  const selected = [...activeFacts.values()].filter(entry =>
    entry.id.startsWith("lifting_facial.") && topics.includes(entry.topic));
  if (!selected.length) return null;
  return { procedure: "lifting_facial", topics, facts: selected.map(selectedFact),
    boundaries: [...new Set(selected.flatMap(entry => entry.boundaries))] };
}

const procedureReplyExamples = Object.freeze({
  "deep_plane": "Sim. A Dra. Amanda é cirurgiã plástica com atuação focada em face e realiza o lifting deep plane quando há indicação. Na consulta, ela examina o rosto e conversa com você sobre o que gostaria de mudar e o que quer preservar.",
  "procedure_explanation": "O lifting reposiciona tecidos que dão sustentação ao rosto. Dependendo do que mudou, o planejamento pode incluir o pescoço. O que fez você começar a pesquisar o lifting?",
  "scars": "As incisões costumam acompanhar a linha do cabelo e os contornos das orelhas. Em alguns casos também há uma incisão sob o queixo. Na avaliação, a Dra. Amanda pode mostrar onde elas ficariam no seu planejamento.",
  "anesthesia": "Pode ser anestesia geral ou sedação. A escolha depende da extensão da cirurgia e da avaliação clínica. Se você seguir para a cirurgia, o pacote cirúrgico inclui a consulta cardiológica pré-operatória aqui na LIV.",
  "hospital": "O lifting pode ser programado no Sírio-Libanês, no Alemão Oswaldo Cruz, no Nove de Julho ou em outra instituição adequada. A Dra. Amanda conversa com você sobre as opções depois de definir a extensão da cirurgia.",
  "scope_comparison": "O minilifting costuma ter alcance mais limitado. O lifting facial pode incluir bochechas, mandíbula e pescoço. Se você está em dúvida entre os dois, pode chegar à consulta contando o que incomoda, mesmo sem ter escolhido um procedimento.",
  "lifting_facial:recovery": "Algumas pessoas retomam atividades sociais leves em cerca de 10 a 14 dias. A volta à rotina é progressiva e depende da evolução. Qual atividade você tem em mente quando pensa na recuperação?",
  "indication": "A idade, sozinha, não define a indicação. A Dra. Amanda avalia a pele, a sustentação do rosto e o que incomoda você. A consulta também pode ajudar a decidir se vale esperar.",
  "consultation_preparation": "Leve a lista dos medicamentos que usa, os exames que já tiver e informações sobre cirurgias anteriores. Vale anotar o que você quer perguntar para aproveitar a conversa com a Dra. Amanda.",
  "eye_face_assessment": "Sim. A Dra. Amanda examina as pálpebras, a posição das sobrancelhas e a região ao redor dos olhos. Como a atuação dela é focada em face, você pode começar contando o que mudou no seu olhar, mesmo sem saber o nome da cirurgia.",
  "lipo_papada:neck_procedure_explanation": "A lipo de papada trata a gordura localizada abaixo do queixo. Pele, musculatura e formato do queixo também influenciam o contorno. Na avaliação, a Dra. Amanda examina esses pontos e explica o que a lipo conseguiria tratar.",
  "platisma": "O platisma é um músculo do pescoço. A lipo atua na gordura, e a avaliação do músculo ajuda a entender se outra abordagem precisa ser discutida. O que você percebeu no contorno do pescoço?",
  "lifting_cervical:neck_procedure_explanation": "A cervicoplastia pode tratar a pele e o músculo do pescoço, além da gordura, conforme o exame. Na consulta, a Dra. Amanda avalia pescoço, queixo e mandíbula em conjunto e explica as possibilidades para a sua queixa.",
  "lipo_papada:surgical_setting": "A anestesia e o local da lipo são definidos depois da avaliação, conforme a extensão do procedimento. Você pode levar essa dúvida à consulta e entender como seria feito o seu planejamento.",
  "lifting_cervical:surgical_setting": "Entre as opções estão Sírio-Libanês, Alemão Oswaldo Cruz e Nove de Julho. O hospital é definido conforme o planejamento da cirurgia e a estrutura necessária para o caso.",
  "neck_contour": "A gordura é um dos fatores. A pele, os músculos do pescoço e o formato do queixo também influenciam o contorno. O que você percebe nessa região que gostaria de conversar com a Dra. Amanda?",
  "lipo_papada:recovery": "Nos primeiros dias podem aparecer inchaço, sensibilidade e roxos. Atividades leves voltam aos poucos. A equipe orienta se você precisa de faixa e quando pode retomar cada atividade.",
  "lifting_cervical:recovery": "Nos primeiros dias pode haver inchaço, sensação de tensão e curativo. A volta às atividades é gradual. Você está tentando planejar o trabalho ou algum compromisso específico?",
  "otoplastia:recovery": "No início pode haver curativo ou faixa, inchaço e sensibilidade. A volta ao trabalho é progressiva, e atividades com risco de bater a orelha dependem de liberação da equipe."
});

export function procedureReplyExample(fact, procedure) {
  if (procedure === "lipo_papada" && fact.topic === "neck_procedure_explanation" && fact.statement.includes("cervicoplastia")) return procedureReplyExamples.platisma;
  return procedureReplyExamples[procedure + ":" + fact.topic] || procedureReplyExamples[fact.topic] || "";
}

export function approvedProcedureInformationFacts(options) {
  return catalogForDecision(process.env.WHATSAPP_AUTOMATION_MODE) ? selectProcedureFacts(options) : null;
}

export function selectProcedureFacts({ text, procedure, recentConversation = [] } = {}) {
  const request = informationRequestText({ text, recentConversation });
  const facial = selectLiftingFacts({ text: request, procedure });
  const facts = [...(facial?.facts || [])];
  const boundaries = [...(facial?.boundaries || [])];
  function appendFact(id) {
    const entry = activeFacts.get(id);
    if (!entry) return;
    facts.push(selectedFact(entry));
    boundaries.push(...entry.boundaries);
  }
  if (/\b(?:consulta|avalia[cç][aã]o)\b/i.test(request) &&
      /\b(?:levar|preparar|preparo|documentos|exames|primeira vez)\b/i.test(request)) {
    appendFact("consultation_preparation");
  }
  if (["lifting_facial", "mini_lifting", "avaliacao_facial", "blefaroplastia"].includes(procedure) &&
      /\b(?:olhar|p[aá]lpebras?|sobrancelhas?)\b/i.test(request)) {
    appendFact("eye_face_assessment");
  }
  const neckProcedure = ["lifting_cervical", "lipo_papada"].includes(procedure);
  const platysmaQuestion = /\b(?:platisma|platismoplastia|plastimoplastia)\b/i.test(request);
  if (neckProcedure && (isProcedureExplanationInquiry(request) || platysmaQuestion)) {
    appendFact(procedure === "lipo_papada" && platysmaQuestion ? "lipo_papada.platisma" : procedure + ".explanation");
  }
  if (neckProcedure && /\b(?:hospital|anestes(?:ia|ista))\b/i.test(request) &&
      !/\b(?:internad[ao]|interna[cç][aã]o|alta|pernoit|passa a noite)\b/i.test(request)) {
    appendFact(procedure + ".setting");
  }
  if (
    ["lifting_cervical", "lipo_papada", "avaliacao_facial", "lifting_facial", "mini_lifting"].includes(procedure) &&
    /\bpapada\b|contorno (?:do pesco[cç]o|cervical)/i.test(request)
  ) {
    appendFact("neck_contour");
  }
  if (RECOVERY_PATTERN.test(request) && ["lipo_papada", "lifting_cervical", "otoplastia"].includes(procedure)) {
    appendFact(procedure + ".recovery");
  }
  return facts.length ? { procedure, topics: facts.map(fact => fact.topic), facts, boundaries } : null;
}

export function buildLiftingFacialInformationReply({
  text,
  procedure,
  patientName,
  introduceBruna = false,
} = {}) {
  const approved = approvedLiftingFacialFacts({ text, procedure });
  if (!approved) return "";

  const name = formattedFirstName(patientName);
  if (approved.topics.some(topic => ["deep_plane", "procedure_explanation", "scars", "anesthesia", "hospital"].includes(topic))) {
    const opening = introduceBruna
      ? `${name ? `Olá, ${name}!` : "Olá!"} ${BRUNA_INTRODUCTION}`
      : "";
    return [opening, ...approved.facts.map(fact => fact.statement)].filter(Boolean).join("\n\n");
  }
  if (
    approved.topics.length === 1 &&
    approved.topics[0] === "scope_comparison"
  ) {
    const opening = introduceBruna
      ? `${name ? `Olá, ${name}!` : "Olá!"} ${BRUNA_INTRODUCTION}`
      : name
        ? `Claro, ${name}.`
        : "Claro.";
    return [
      `${opening} A principal diferença está na extensão do tratamento. ${approved.facts[0].statement}`,
      "A melhor opção não é definida apenas pelo nome da cirurgia, mas pelo que a Dra. Amanda identifica durante a avaliação. Quer que eu te explique como essa escolha é feita na consulta?",
    ].join("\n\n");
  }

  const greeting = name ? `Olá, ${name}!` : "Olá!";
  const opening = introduceBruna
    ? `${greeting} ${BRUNA_INTRODUCTION}`
    : greeting;
  const introduction = approved.topics.length > 1
    ? "Essas são dúvidas muito válidas, principalmente quando você ainda está entendendo se a cirurgia faz sentido."
    : approved.topics.includes("indication")
      ? "Essa é uma dúvida muito válida, porque a avaliação não pressupõe que você precise operar."
      : "Essa é uma dúvida importante para planejar a cirurgia com tranquilidade.";
  const paragraphs = [opening, introduction];

  for (const topic of approved.topics) {
    const fact = approved.facts.find((item) => item.topic === topic);
    if (fact?.statement) paragraphs.push(fact.statement);
  }

  paragraphs.push(
    "A avaliação com a Dra. Amanda serve para diferenciar essas possibilidades, sem compromisso de operar. Quer que eu te explique como funciona essa avaliação?",
  );

  return paragraphs.join("\n\n");
}
