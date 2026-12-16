import { withoutNegatedSchedulingMentions } from "./patient-turn-context.mjs";

export const BRUNA_CONVERSION_EXPERIENCE_VERSION =
  "bruna-conversion-v1";

// Only a standalone comparison can add guidance. A counteroffer, a request
// for prices, or a second concern must still pass through the normal policy.
const otherProvider = / (?:em outro (?:lugar|consultorio)|(?:na|em) outra clinica|(?:com|no|na) (?:um |uma |outr[oa] )?(?:dentista|esteticista|medic[oa]|profissional|cirurgiao|cirurgia))$/;
const cheaperOffer = /^(?:achei|encontrei|vi|me ofereceram) (?:(?:(?:o|um|a|uma) )?(?:lifting(?: facial)?|cirurgia|procedimento|orcamento|consulta|avaliacao|preenchimento) )?(?:mais barat[oa]|mais em conta|por menos|(?:um )?(?:preco|valor) menor)$/;
const otherQuote = /^(?:em outro lugar|(?:na|em) outra clinica|a outra clinica|outr[oa] (?:medic[oa]|profissional|cirurgiao|cirurgia)) (?:me )?(?:cobr(?:a|ou) menos|(?:sai|fica|ficou|e) mais (?:em conta|barat[oa]))(?: (?:pela|na) (?:cirurgia|consulta|avaliacao))?$/;

export function amandaComparisonTopic(value) {
  const text = String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .trim().replace(/[.!?]+$/, "").replace(/\s+/g, " ").replace(/^(?:mas )?(?:eu )?/, "");
  if (/^(?:so )?(?:estou|to) (?:pesquisando|comparando) (?:com )?outros cirurgioes$/.test(text) ||
      /^como (?:(?:posso )?escolher|escolho) (?:um|o meu|meu) cirurgiao(?: plastico)?$/.test(text) ||
      /^como (?:posso )?comparar (?:dois |os )?orcamentos$/.test(text)) return "choice";
  if (otherQuote.test(text) || cheaperOffer.test(text.replace(otherProvider, "").replace("bem mais ", "mais "))) return "cost";
  return "";
}

// Internal guidance only. Never produce a patient message, change the
// routing decision, open a task, or authorize a new contact here.
export function amandaReviewGuidance({ professional, reason, relationship, urgent, text }) {
  const state = relationship?.state || relationship?.relationshipState ||
    (relationship?.found === false && relationship.lookupStatus === "completed" ? "unknown" : "");
  if (professional !== "amanda" || urgent || relationship?.hasPendingHumanTask ||
      relationship?.neverBotReply || relationship?.neverFollowUp || relationship?.knownPatient ||
      !["unknown","new_lead","engaged_lead"].includes(state) ||
      !["ai_safety_triage","deterministic_context_mismatch","short_direct_initial_inquiry"].includes(reason)) return "";
  const message = String(text || "").normalize("NFD").replace(/\p{M}/gu,"")
    .trim().toLowerCase().replace(/[.!]+$/,"");
  if (/^(?:achei caro|ficou caro|esta fora do meu orcamento)$/.test(message))
    return "Conferir qual valor foi citado. Se houver dúvida, separar consulta e cirurgia. Explicar apenas inclusões confirmadas, sem oferecer desconto ou insistir em agenda.";
  if (amandaComparisonTopic(message))
    return "Respeitar a pesquisa. Sugerir conferir a formação de quem realiza o procedimento e como funciona o acompanhamento. Sem julgar outro profissional, prometer resultado, oferecer desconto ou insistir em agenda.";
  if (/^ja (?:fiz uma avaliacao com outro medico|passei em outra avaliacao)$/.test(message))
    return "Respeitar a outra avaliação. Se a pessoa quiser uma segunda opinião, perguntar o que deseja esclarecer sem julgar a conduta anterior.";
  if (message === "tenho medo de ficar artificial")
    return "Acolher o receio e explicar que a Dra. Amanda discute o que a pessoa gostaria de preservar e os limites do planejamento, sem garantir resultado.";
  if (/^(?:vou conversar com (?:meu marido|minha esposa|minha familia)|preciso pensar melhor|vou pensar com calma)$/.test(message))
    return "Respeitar o tempo da pessoa. Não propor horários nem programar novo contato por conta própria.";
  return "";
}

export function hasKnownPriorClinicInteraction({ recentConversation = [], delivery = {} } = {}) {
  const history = Array.isArray(recentConversation) ? recentConversation : [];
  if (history.some(turn => turn?.role === "assistant" ||
    ["bruna", "human", "human_team", "equipe_humana", "clinica_autoria_desconhecida"].includes(turn?.source))) return true;
  // Several unanswered patient inputs (including greetings) are still the first
  // clinic reply. Retain the legacy continuation hint only when history is absent;
  // a retry of the same message is never evidence that the clinic answered it.
  return history.length === 0 && delivery.updated === true &&
    delivery.duplicateReason !== "message_id" && delivery.recoveredAfterTransientFailure !== true;
}

export const BRUNA_CTA_TYPES = Object.freeze({
  INFORMATION: "informational_continuation",
  PRICE_REFERENCE: "price_reference_offer",
  AVAILABILITY: "availability_exploration",
  PREFERENCE: "preference_capture",
});

const ENABLED_VALUES = new Set([
  "1",
  "true",
  "enabled",
  "on",
  "yes",
]);

// Match prior clinic replies across a rollout. Never generate these historical lines.
const PRIOR_PROCEDURE_OPENINGS = Object.freeze({
  lifting_facial:
    "Na avaliação, a Dra. Amanda considera o rosto e o pescoço em conjunto para entender quais possibilidades fazem sentido para você.",
  lifting_cervical:
    "Na avaliação, a Dra. Amanda observa pele, volumes e contorno do pescoço para entender quais possibilidades fazem sentido.",
  blefaroplastia:
    "Na avaliação, a Dra. Amanda considera as pálpebras superiores e inferiores e sua relação com o restante da face.",
  frontoplastia:
    "Na avaliação, a Dra. Amanda considera a testa, a posição das sobrancelhas e sua relação com o restante da face.",
  otoplastia:
    "Na avaliação, a Dra. Amanda observa projeção, dobras e assimetrias de cada orelha.",
  avaliacao_facial:
    "A avaliação considera o rosto como um todo e o que você deseja melhorar ou preservar.",
  lip_lifting:
    "Na avaliação, a Dra. Amanda considera as proporções entre o lábio, o nariz e o sorriso.",
  lipo_papada:
    "Na avaliação, a Dra. Amanda examina a gordura abaixo do queixo e a firmeza da pele para explicar o que a lipo pode melhorar.",
  rinoplastia:
    "Na avaliação, a Dra. Amanda considera forma, proporção e função nasal em conjunto.",
  lipoaspiracao:
    "Na avaliação, a Dra. Amanda considera a distribuição de volume, a pele e o contorno corporal.",
  abdominoplastia:
    "Na avaliação, a Dra. Amanda considera pele, parede abdominal e contorno de forma conjunta.",
  mastopexia:
    "Na avaliação, a Dra. Amanda considera posição, volume e proporções das mamas.",
  protese_mama:
    "Na avaliação, a Dra. Amanda conversa sobre volume, proporções e as possibilidades de planejamento.",
  mamoplastia_redutora:
    "Na avaliação, a Dra. Amanda considera volume, proporções e os sintomas que a pessoa relata.",
  braquioplastia:
    "Na avaliação, a Dra. Amanda considera pele, volume e contorno dos braços.",
  ninfoplastia:
    "A conversa é reservada, e a avaliação é conduzida de forma individual e cuidadosa.",
  contorno_corporal:
    "A avaliação considera as regiões que mais importam para você e como planejar o contorno de forma integrada.",
  cirurgias_combinadas:
    "A combinação só é considerada depois de entender suas prioridades e avaliar um planejamento seguro.",
});

const PROCEDURE_OPENING_MICROVALUES = Object.freeze({
  lifting_facial:
    "Na consulta, a Dra. Amanda examina o rosto e o pescoço e conversa com você sobre os traços que quer preservar.",
  lifting_cervical:
    "A Dra. Amanda examina pele, volumes e contorno do pescoço. Na consulta, ela explica o que o lifting pode mudar nessa região.",
  blefaroplastia:
    "Na consulta, a Dra. Amanda examina as pálpebras de cima e de baixo e conversa com você sobre o que gostaria de mudar no olhar.",
  frontoplastia:
    "A posição das sobrancelhas faz parte da avaliação. A Dra. Amanda observa a testa e conversa com você sobre a sua expressão.",
  otoplastia:
    "Na consulta, a Dra. Amanda examina as dobras de cada orelha e o quanto elas se afastam da cabeça.",
  avaliacao_facial:
    "Você pode começar a consulta contando o que gostaria de mudar no rosto e o que prefere manter como está.",
  lip_lifting:
    "Na consulta, a Dra. Amanda observa a distância entre o nariz e o lábio de cima e como o lábio aparece quando você sorri.",
  lipo_papada:
    "A Dra. Amanda examina a gordura abaixo do queixo e a firmeza da pele. Na consulta, ela explica o que a lipo pode ou não mudar.",
  rinoplastia:
    "Na consulta, além de examinar o formato do nariz, a Dra. Amanda conversa com você sobre como respira.",
  lipoaspiracao:
    "Na consulta, você pode mostrar a região que tem em mente. A Dra. Amanda examina a pele e a distribuição de gordura nessa área.",
  abdominoplastia:
    "A Dra. Amanda examina a pele e a parede do abdômen e explica na consulta o que a cirurgia pode mudar no contorno da barriga.",
  mastopexia:
    "Na consulta, a Dra. Amanda observa a posição das mamas e conversa com você sobre o volume que gostaria de manter ou mudar.",
  protese_mama:
    "Você pode ir à consulta sem ter escolhido o tamanho da prótese. A Dra. Amanda conversa com você sobre o volume e as proporções das mamas.",
  mamoplastia_redutora:
    "Na consulta, além de examinar as mamas, a Dra. Amanda ouve como o peso e o volume delas interferem na sua rotina.",
  braquioplastia:
    "Na consulta, a Dra. Amanda examina a pele e o volume dos braços e explica o que a cirurgia pode mudar no contorno.",
  ninfoplastia:
    "A conversa é reservada. Você pode deixar os detalhes mais íntimos para conversar com a Dra. Amanda.",
  contorno_corporal:
    "Na consulta, você pode mostrar quais regiões gostaria de avaliar e conversar com a Dra. Amanda sobre por onde começar.",
  cirurgias_combinadas:
    "Na consulta, a Dra. Amanda examina as regiões que você quer tratar e explica se as cirurgias podem ser feitas juntas ou em etapas.",
});

const MECHANICAL_POLICY_PATTERNS = Object.freeze([
  {
    reason: "mechanical_result_disclaimer",
    pattern:
      /\b(?:sem\s+prometer|n[aã]o\s+posso\s+prometer|n[aã]o\s+podemos\s+prometer)\s+(?:um\s+)?resultado(?:\s+espec[ií]fico)?\b/i,
  },
  {
    reason: "mechanical_safety_disclaimer",
    pattern:
      /\bpor\s+seguran[cç]a\s*(?:,|eu|n[oó]s)?\s*n[aã]o\s+(?:posso|podemos)\b/i,
  },
  {
    reason: "internal_policy_disclosure",
    pattern:
      /\b(?:conforme|seguindo|para\s+cumprir)\s+(?:as\s+|nossas\s+)?(?:diretrizes|pol[ií]ticas|regras\s+internas)\b/i,
  },
  {
    reason: "internal_review_disclosure",
    pattern:
      /\b(?:esta|essa|a)\s+resposta\s+(?:precisa|deve)\s+ser\s+(?:revisada|aprovada)\b/i,
  },
]);

function normalized(value) {
  return String(value || "").trim();
}

export function isBrunaConversionExperienceEnabled(env = {}) {
  return ENABLED_VALUES.has(
    normalized(env.BRUNA_CONVERSION_EXPERIENCE_V1).toLowerCase(),
  );
}

export function procedureOpeningMicrovalue(procedure) {
  const key = normalized(procedure);
  return Object.hasOwn(PROCEDURE_OPENING_MICROVALUES, key) ? PROCEDURE_OPENING_MICROVALUES[key] : "";
}

export function procedureOpeningHistory(procedure) {
  const current = procedureOpeningMicrovalue(procedure);
  return current ? [current, PRIOR_PROCEDURE_OPENINGS[normalized(procedure)]].filter(Boolean) : [];
}

export function patientFacingPolicyLanguageReason(value) {
  const text = normalized(value);
  if (!text) return "";

  return (
    MECHANICAL_POLICY_PATTERNS.find(({ pattern }) => pattern.test(text))
      ?.reason || ""
  );
}

export function classifyBrunaCta(value) {
  const text = normalized(withoutNegatedSchedulingMentions(value));
  if (!text) return "";

  if (
    /\b(?:faixa|refer[eê]ncia)\s+(?:geral\s+)?(?:de\s+valores?|como\s+ponto\s+de\s+partida)\b/i.test(
      text,
    ) &&
    /\b(?:posso|podemos)\s+(?:te|lhe)?\s*passar\b/i.test(text)
  ) {
    return BRUNA_CTA_TYPES.PRICE_REFERENCE;
  }

  if (
    /\b(?:quais?\s+dias?|qual\s+per[ií]odo|manh[aã]\s+ou\s+tarde|prefere\s+(?:de\s+)?manh[aã]|prefere\s+(?:[àa]\s+)?tarde)\b/i.test(
      text,
    )
  ) {
    return BRUNA_CTA_TYPES.PREFERENCE;
  }

  if (
    /horários? (?:para a consulta presencial|disponível para a consulta presencial)/i.test(text) ||
    /\b(?:verificar|ver|consultar|conferir|confira)\s+(?:(?:as?|os?)\s+)?(?:pr[oó]ximos?\s+)?(?:op[cç][oõ]es\s+de\s+)?(?:hor[aá]rios?|disponibilidade)\b/i.test(
      text,
    ) ||
    /\b(?:podemos|posso|vamos|quer|gostaria(?:\s+de)?)\s+(?:agendar|marcar)\b/i.test(text) ||
    /\b(?:quer|gostaria)\s+que\s+eu\s+(?:agende|marque)\b/i.test(text) ||
    /\b(?:ajudar|ajudo)\s+(?:(?:voc[eê]|te|lhe)\s+)?a\s+(?:agendar|marcar)\b/i.test(text) ||
    /\b(?:posso|podemos|quer|gostaria)\b[^.!?\n]{0,100}\b(?:ou|e)\s+(?:agendar|marcar)\b/i.test(text)
  ) {
    return BRUNA_CTA_TYPES.AVAILABILITY;
  }

  if (
    /\b(?:quer\s+que\s+eu\s+(?:te|lhe)?|se\s+quiser,?\s+posso\s+(?:te|lhe)?|posso\s+(?:te|lhe)?)\s*(?:explicar|explique|contar|conte|detalhar|detalhe|mostrar|mostre)\b/i.test(
      text,
    )
  ) {
    return BRUNA_CTA_TYPES.INFORMATION;
  }

  return "";
}

function questionCount(value) {
  return (normalized(value).match(/\?+/g) || []).length;
}

function hasPressureLanguage(value) {
  return /\b(?:[uú]ltimas?\s+vagas?|aproveite|n[aã]o\s+perca|imperd[ií]vel|realize\s+seu\s+sonho|cabe\s+no\s+seu\s+bolso)\b/i.test(
    normalized(value),
  );
}

export function assessBrunaReplyExperience({
  body,
  procedure = "",
  kind = "standard",
}) {
  const text = normalized(body);
  const ctaType = classifyBrunaCta(text);
  const policyLanguageReason = patientFacingPolicyLanguageReason(text);
  const preferredMaximum = kind === "approved_price_range" ? 650 : 420;
  const procedureToken = normalized(procedure)
    .replaceAll("_", " ")
    .split(/\s+/)
    .filter((token) => token.length >= 5)
    .some((token) => text.toLowerCase().includes(token));
  const hasConcreteDetail = /\b(?:R\$\s*500|p[aá]lpebras?|rosto\s+e\s+(?:o\s+)?pesco[cç]o|pele,?\s+(?:os\s+)?volumes?|proje[cç][aã]o,?\s+dobras?|l[aá]bio,?\s+(?:o\s+)?nariz|parede\s+abdominal|nota\s+fiscal|Pix|d[eé]bito|parcelamento)\b/i.test(
    text,
  );
  const toneScore = Math.max(
    0,
    2 - Number(hasPressureLanguage(text)) - Number(Boolean(policyLanguageReason)),
  );
  const specificityScore = Math.min(
    2,
    Number(procedureToken || /\bconsulta\b/i.test(text)) +
      Number(hasConcreteDetail),
  );

  return Object.freeze({
    characterCount: Array.from(text).length,
    questionCount: questionCount(text),
    ctaType,
    // Legacy evaluation field describes copy only. Never count it as patient behavior.
    patientOutcome: "unknown",
    conversionOutcome: ctaType || (questionCount(text) === 1
      ? "contextualized_discovery"
      : "direct_answer"),
    policyLanguageReason,
    toneScore,
    specificityScore,
    withinPreferredLength:
      Array.from(text).length <= preferredMaximum,
  });
}

export function brunaConversionGuidelinesAppendix() {
  return `
Experiência conversacional de conversão v1:
- A primeira resposta deve receber a pessoa: saudação, apresentação única e atenção ao assunto que ela trouxe. Duas mensagens seguidas do paciente não são duas interações com a clínica. Antes de responder, diferencie histórico de entradas de uma resposta anterior da Bruna ou da equipe.
- Seja próxima e cuidadosa sem alongar: reconheça a dúvida concreta, use os fatos do procedimento e facilite a continuação. Medo, vergonha ou frustração declarados merecem acolhimento específico; interesse ou pergunta de preço não autorizam presumir sofrimento. Brevidade não significa uma frase seca nem eliminar o próximo passo útil.
- Leia a mensagem atual e todas as mensagens recentes antes de escrever. Identifique o que já foi respondido, a dúvida nova, a barreira atual e o próximo passo já oferecido. Nunca reinicie a conversa nem repita apresentação, nome, explicação, endereço, preço ou link já fornecidos.
- Construa a resposta a partir da diferença em relação ao turno anterior: responda exatamente à intenção atual, usando a informação que a pessoa acabou de dar. Acrescente no máximo um microvalor concreto, acolhimento ou próximo passo quando trouxer utilidade nova; não repita esses movimentos como uma sequência obrigatória em todo turno.
- Na abertura de marketing com procedimento confiável, se veio só o texto pronto, dê uma informação breve sobre a avaliação e faça no máximo uma pergunta fácil. Se a pessoa escreveu algo a mais, responda à parte que ela escreveu. Não presuma que o interesse no anúncio seja intenção de operar.
- Use o nome pessoal confiável no máximo uma vez na abertura ou depois de uma pausa relevante. Não repita o nome em turnos consecutivos e nunca tente fabricar um nome a partir de perfil comercial, sigla ou frase.
- A progressão é gradual. Para quem está pesquisando, comparando, se organizando ou quer conversar com a família, responda só ao pedido. Não peça uma justificativa nem convide para a agenda. Se depois a pessoa pedir para marcar, aproveite o dia, o período e a modalidade que já informou. Confirmação e reserva dependem do fluxo verificado e da equipe.
- Se replyContract.consultationNextStep for "offer_availability", responda primeiro à dúvida ou ao relato e ofereça uma única vez: "Se quiser, posso verificar opções de horário com a equipe." Isso é um convite opcional, não prova de prontidão nem indicação de cirurgia. Não volte à descoberta nem ofereça explicar a consulta já explicada. Não peça dias, período ou dados pessoais antes de aceite ou pedido de agenda. Com "answer_only", não acrescente convite de agenda.
- Na primeira pergunta explícita de valor de cirurgia com faixa autorizada e escopo confirmado, informe a referência aprovada diretamente com as ressalvas no mesmo envio. Se a pessoa já pediu horários, preserve esse pedido ao responder uma dúvida seguinte. O valor da consulta, por si só, não é pedido de horários. Respeite consultationNextStep.
- Use no máximo um convite. Não empilhe pedido de resposta, link e oferta de agenda. Se a pessoa perguntou quanto custa e o que está incluído, responda aos dois pontos sem abrir outro assunto.
- Se a pessoa responder à pergunta inicial repetindo o procedimento, uma região ou "tudo", comece pelo que ainda não foi explicado. Se essa fala apenas completar uma resposta anterior, una o contexto e continue dele. Não devolva a mesma pergunta aberta, reutilize o microvalor de abertura ou ofereça explicar a avaliação se ela já foi explicada. Não transforme curiosidade em prontidão para agenda.
- Na objeção de preço, reconheça o custo de maneira direta, explique somente o que a consulta ou orçamento inclui nas fontes aprovadas e preserve a decisão da pessoa. Nunca deduza capacidade financeira, acrescente desconto, abatimento, avaliação cardiológica ou retornos que não estejam confirmados no contexto canônico.
- Perguntar preço é uma necessidade legítima de planejamento, não prova de objeção, baixa renda ou baixa qualificação. Não condicione a referência à leitura de um guia, a fornecer orçamento pessoal ou a agendar. A faixa privada autorizada pode ser informada uma vez, já no primeiro pedido explícito de valor; aceite de oferta antiga continua válido. Pergunta apenas sobre pagamento, prefill genérico ou recusa não autorizam números. Responda à variante nomeada, sem ancorar em outra cirurgia mais cara. Redução do tamanho da orelha exige esclarecimento ou revisão específica, sem herdar a faixa de otoplastia. Não acrescente desconto ou parcelamento sem pergunta; depois da faixa, só ofereça explicar a avaliação se a prévia autorizada trouxer esse convite e a pessoa não tiver pedido apenas informação. Com answer_only, não ofereça horários. Convite anterior ou recusa retiram esse convite. Se disser que está caro, acolha sem argumentar contra seu limite financeiro; se quiser pensar ou encerrar, respeite.
- Na barreira de distância, responda à modalidade perguntada com os fatos administrativos confirmados para aquele profissional. Não imponha deslocamento para uma consulta online disponível. Frequência de retornos, recuperação e adaptações do acompanhamento continuam dependendo da equipe; não prometa uma solução logística para a cirurgia.
- Se o paciente já pediu agendamento e informou dia ou período, preserve a preferência e siga a prioridade da etapa Agenda, respondendo primeiro uma dúvida atual coberta pelas fontes aprovadas quando o contrato permitir. Não peça novamente autorização para conferir os horários, não reinicie a descoberta e não crie uma reserva.
- Salvaguardas clínicas e comerciais são internas. Não escreva frases mecânicas como "sem prometer um resultado específico", "não posso prometer um resultado", "conforme nossas diretrizes" ou "esta resposta precisa ser revisada". Expresse o limite de forma natural e positiva, explicando o que a avaliação consegue esclarecer.
- Na pergunta isolada sobre o valor da consulta da Amanda, responda o preço da modalidade em contexto, sem repetir a explicação já compartilhada. Use somente condições de pagamento confirmadas para essa modalidade. Só inclua o endereço quando a pessoa também perguntar onde fica ou quando for pertinente ao atendimento presencial.
`.trim();
}
