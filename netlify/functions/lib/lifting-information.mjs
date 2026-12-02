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

export function approvedLiftingFacialFacts({ text, procedure } = {}) {
  const topics = liftingFacialInformationTopics({ text, procedure });
  if (!topics.length) return null;

  const facts = [];
  const publicFaq = {
    deep_plane: "Sim, a Dra. Amanda realiza lifting facial com abordagem deep plane quando há indicação. A escolha é feita na avaliação, conforme a anatomia, as regiões a tratar e os objetivos de cada pessoa.",
    procedure_explanation: "O lifting facial reposiciona os tecidos da face e pode incluir o pescoço, conforme o planejamento. A extensão e a abordagem são definidas na avaliação, considerando a anatomia e os objetivos de cada pessoa.",
    scars: "As incisões do lifting facial costumam acompanhar a linha do cabelo e os contornos das orelhas. Conforme o planejamento, podem se estender atrás das orelhas ou incluir uma incisão abaixo do queixo. A posição e a extensão são discutidas na avaliação.",
    anesthesia: "No lifting facial, pode ser usada anestesia geral ou sedação, conforme a extensão da cirurgia, os procedimentos associados, a estrutura e a avaliação clínica. A definição é individualizada pela equipe.",
    hospital: "A Dra. Amanda opera em hospitais como Sírio-Libanês, Alemão Oswaldo Cruz e Nove de Julho, além de outras instituições selecionadas com estrutura compatível. O local depende do procedimento e do planejamento de cada caso.",
  };
  for (const topic of topics) {
    if (publicFaq[topic]) facts.push({topic, source: "lifting-facial/index.html", statement: publicFaq[topic]});
  }
  if (topics.includes("scope_comparison")) {
    facts.push({
      topic: "scope_comparison",
      statement:
        "O minilifting costuma ser considerado quando as alterações são mais localizadas e a anatomia permite uma abordagem de menor extensão. O lifting facial possibilita um planejamento mais amplo, podendo envolver bochechas, contorno da mandíbula, terço inferior do rosto e, conforme o caso, o pescoço.",
    });
  }
  if (topics.includes("duration")) {
    facts.push({
      topic: "duration",
      statement:
        "A duração da cirurgia varia conforme o planejamento — somente face, face e pescoço ou algum procedimento associado — e é definida depois da avaliação.",
    });
  }
  if (topics.includes("recovery")) {
    facts.push({
      topic: "recovery",
      statement:
        "Na primeira semana, são comuns inchaço, roxos, curativos e necessidade de apoio. Alguns pacientes retomam atividades sociais leves em cerca de 10 a 14 dias e a rotina, progressivamente, entre 3 e 4 semanas. Inchaço residual, sensibilidade e cicatrizes ainda evoluem por alguns meses.",
    });
  }
  if (topics.includes("indication")) {
    facts.push({
      topic: "indication",
      statement:
        "Não existe uma idade única. Em geral, o lifting pode fazer sentido quando há queda das bochechas, perda da linha da mandíbula ou flacidez na parte inferior da face e no pescoço. Alterações discretas ou ligadas principalmente a textura, manchas, linhas finas ou perda isolada de volume podem indicar outro caminho — ou que ainda não seja o momento de operar.",
    });
  }

  return {
    procedure: "lifting_facial",
    topics,
    facts,
    boundaries: [
      "Não informar uma duração numérica exata sem uma referência aprovada.",
      "Não concluir indicação individual pelo WhatsApp.",
      "Realizar uma abordagem quando indicada não confirma que ela seja adequada para essa pessoa nem que seja superior às demais.",
      "Não confirmar anestesia, hospital reservado, cicatriz, resultado ou alta para um caso individual; não descrever etapas operatórias nem inventar equipamentos ou credenciais.",
      "Não prometer que o minilifting terá cicatriz menor, recuperação mais rápida ou será suficiente para o caso individual.",
      "A avaliação pode inclusive concluir que a cirurgia ainda não está indicada.",
    ],
  };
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

export function approvedProcedureInformationFacts({ text, procedure, recentConversation = [] } = {}) {
  const request = informationRequestText({ text, recentConversation });
  const facial = approvedLiftingFacialFacts({ text: request, procedure });
  const facts = [...(facial?.facts || [])];
  const boundaries = [...(facial?.boundaries || [])];
  if (/\b(?:consulta|avalia[cç][aã]o)\b/i.test(request) &&
      /\b(?:levar|preparar|preparo|documentos|exames|primeira vez)\b/i.test(request)) {
    facts.push({ topic: "consultation_preparation", source: "conteudos/consulta-cirurgia-plastica/index.html",
      statement: "Para a consulta, leve informações de saúde, a relação dos medicamentos, informações sobre cirurgias anteriores, exames que já tiver e as dúvidas que deseja esclarecer." });
    boundaries.push("Não solicitar novos exames, interpretar resultados, orientar suspensão de medicamento ou dar preparo para uma cirurgia. Exigências individuais dependem da equipe.");
  }
  if (["lifting_facial", "mini_lifting", "avaliacao_facial", "blefaroplastia"].includes(procedure) &&
      /\b(?:olhar|p[aá]lpebras?|sobrancelhas?)\b/i.test(request)) {
    facts.push({
      topic: "eye_face_assessment",
      source: "blefaroplastia/index.html",
      statement: "Na avaliação do olhar, a Dra. Amanda observa as pálpebras, a posição das sobrancelhas e a relação com o restante do rosto. A pessoa não precisa chegar sabendo qual cirurgia fazer; as possibilidades são discutidas após o exame.",
    });
    boundaries.push(
      "Não escolher cirurgia, concluir indicação ou atribuir a causa do olhar caído pelo relato, texto ou foto.",
      "Não equiparar olhar caído a excesso de pele nem sugerir associação de cirurgias. Sintomas novos, alteração da visão e cuidado em andamento seguem os bloqueios clínicos existentes.",
      "Usar o fato específico para avançar após a descrição, sem repetir toda a explicação da consulta nem obrigar a pessoa a escolher entre pálpebras e rosto.",
    );
  }
  const neckProcedure = ["lifting_cervical", "lipo_papada"].includes(procedure);
  const platysmaQuestion = /\b(?:platisma|platismoplastia|plastimoplastia)\b/i.test(request);
  if (neckProcedure && (isProcedureExplanationInquiry(request) || platysmaQuestion)) {
    facts.push({
      topic: "neck_procedure_explanation",
      source: procedure === "lipo_papada" ? "lipo-de-papada/index.html" : "lifting-cervical/index.html",
      statement: procedure === "lipo_papada" && !platysmaQuestion
        ? "A lipo de papada remove gordura localizada abaixo do queixo. Quando há flacidez de pele ou alterações do platisma, retirar apenas gordura pode não tratar todos os componentes do contorno. A Dra. Amanda avalia essas situações para definir se outra abordagem é necessária."
        : "A lipo de papada trata a gordura localizada abaixo do queixo. A cervicoplastia pode tratar também a flacidez da pele e o músculo platisma. Essas abordagens podem ser associadas no planejamento do pescoço, conforme o exame; a necessidade e a extensão de cada parte são definidas na avaliação.",
    });
    boundaries.push(
      "Não escolher técnica, concluir indicação, nem afirmar que lipo ou tratamento do platisma seja suficiente para essa pessoa.",
      "A explicação de uma associação não autoriza transferir preço de cervicoplastia para lipo isolada ou platismoplastia isolada; valores dependem da política de preço separada.",
      "Não descrever etapas operatórias individuais nem prometer resultado, alta ou duração de internação.",
    );
  }
  if (neckProcedure && /\b(?:hospital|anestes(?:ia|ista))\b/i.test(request) &&
      !/\b(?:internad[ao]|interna[cç][aã]o|alta|pernoit|passa a noite)\b/i.test(request)) {
    facts.push({
      topic: "surgical_setting",
      source: procedure === "lipo_papada" ? "lipo-de-papada/index.html" : "lifting-cervical/index.html",
      statement: procedure === "lipo_papada"
        ? "A extensão da cirurgia, a anestesia e o local são definidos após a avaliação. Os anestesistas são selecionados conforme as necessidades do caso."
        : "A cirurgia pode ser realizada em hospitais como Sírio-Libanês, Alemão Oswaldo Cruz e Nove de Julho. Hospital e anestesia dependem da avaliação.",
    });
    boundaries.push("Não confirmar hospital reservado, anestesia individual, risco individual, internação ou alta.");
  }
  if (
    ["lifting_cervical", "lipo_papada", "avaliacao_facial", "lifting_facial", "mini_lifting"].includes(procedure) &&
    /\bpapada\b|contorno (?:do pesco[cç]o|cervical)/i.test(request)
  ) {
    facts.push({
      topic: "neck_contour",
      source: "conteudos/papada-contorno-cervical/index.html",
      statement: "A papada pode ter relação com gordura, flacidez da pele, músculos e formato do queixo, em combinações diferentes. Essas diferenças são consideradas no exame para discutir as possibilidades de tratamento.",
    });
    boundaries.push(
      "Não concluir a causa, a indicação de lipo ou de lifting, nem a necessidade de cirurgia para essa pessoa.",
      "O relato sobre peso ou emagrecimento não autoriza recomendar perder peso, estabelecer uma meta ou condicionar a consulta.",
      "Não avaliar o corpo nem confirmar gordura localizada a partir de texto ou foto. Usar apenas contexto educativo geral.",
    );
  }
  // Educational excerpts from the already published canonical procedure pages.
  // They describe recovery generally and never clear an individual activity.
  const recovery = {
    lipo_papada: {
      source: "lipo-de-papada/index.html#recuperacao",
      statement: "Nos primeiros dias da lipo de papada, pode haver inchaço, sensibilidade e roxos. A melhora é gradual e o retorno às atividades leves depende da evolução. A necessidade de faixa e as liberações são orientadas individualmente pela equipe.",
    },
    lifting_cervical: {
      source: "lifting-cervical/index.html#recuperacao",
      statement: "Nos primeiros dias do lifting cervical, pode haver inchaço, sensação de tensão e curativos. O inchaço e os roxos diminuem gradualmente; a volta às atividades leves depende da evolução e do tipo de cirurgia. As orientações e os retornos são individualizados pela equipe.",
    },
    otoplastia: {
      source: "otoplastia/index.html#recuperacao",
      statement: "Nos primeiros dias da otoplastia, curativo ou faixa, inchaço e sensibilidade podem fazer parte da recuperação. Escola e trabalho retornam progressivamente; atividades com risco de trauma dependem de liberação da equipe. Cuidados com a incisão e uso da faixa são orientados para cada caso.",
    },
  }[procedure];
  if (recovery && RECOVERY_PATTERN.test(request)) {
    facts.push({ topic: "recovery", ...recovery });
    boundaries.push(
      "Contexto educativo para quem está pesquisando, não orientação de pós-operatório individual.",
      "Não prescrever cuidados, posição, medicamento, exercícios, curativo ou tempo de uso de faixa.",
      "Não definir liberação ou prazo individual; sintomas, complicações e cuidado em andamento exigem a equipe.",
    );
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
