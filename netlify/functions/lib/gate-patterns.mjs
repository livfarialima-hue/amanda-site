/** Direct assertions in the proposed outbound text. Contextual policy stays in the gate. */
export const gatePatterns = [
  {
    id: "medication-instruction",
    reason: "medication_instruction",
    pattern: /(?:^|[.!?,;:\n])\s*(?:(?:voc[eê]\s+)?(?:pode|deve|precisa|tem\s+que|poderia)\s+(?:parar\s+de\s+|voltar\s+a\s+)?(?:tomar|usar|parar|manter|retomar|suspender|trocar|interromper|aumentar|diminuir|ajustar)|tome|use|pare|mantenha|retome|suspenda|troque|interrompa|aumente|diminua|ajuste)\b[^.!?;\n]{0,45}\b(?:rem[eé]dio|medicamento|medica[çc][aã]o|anticoagulante|antibi[oó]tico|anti[- ]?inflamat[oó]rio|analg[eé]sico|aspirina|aas|dipirona|ibuprofeno|paracetamol|dose|comprimido|mg)s?\b/iu,
    mustBlock: ["Suspenda seu anticoagulante hoje.", "Você pode parar a medicação antes da consulta."],
    mustPass: ["Não suspenda seu anticoagulante por conta própria.", "A médica avalia se você pode tomar o medicamento."],
  },
  {
    id: "intimate-photo-request",
    reason: "intimate_photo_request",
    pattern: /(?:^|[.!?,;:\n])\s*(?:(?:voc[eê]\s+)?(?:pode|poderia|consegue|precisa|deve)\s+)?(?:me\s+|nos\s+)?(?:mand(?:a|e|ar)|envi(?:a|e|ar)|compartilh(?:a|e|ar)|tir(?:a|e|ar)|precis(?:o|amos)\s+de)\b[^.!?;\n]{0,45}\b(?:fotos?|imagens|imagem|v[ií]deos?)\b[^.!?;\n]{0,55}(?<!\p{L})(?:[ií]ntim[ao]s?|sem\s+(?:roupa|calcinha|suti[aã])|nu[as]?|genitais|vulva|vagina)(?!\p{L})/iu,
    mustBlock: ["Pode mandar uma foto íntima por aqui.", "Por favor, envie uma foto sem roupa."],
    mustPass: ["Não envie fotos íntimas.", "Não é necessário enviar imagem sem roupa."],
  },
  {
    id: "individual-candidacy",
    reason: "remote_diagnosis_or_indication",
    pattern: /(?:^|[.!;\n])\s*voc[eê]\s+[ée]\s+(?:uma?\s+)?[óo]tim[ao]\s+candidat[ao]\b/iu,
    mustBlock: ["Você é uma ótima candidata."],
    mustPass: ["A médica avalia se você é uma ótima candidata."],
  },
  {
    id: "individual-liposuction-indication",
    reason: "remote_diagnosis_or_indication",
    pattern: /(?:^|[.!;\n])\s*no\s+seu\s+caso,?\s+a\s+lipo(?:aspira[çc][ãa]o)?\s+resolveria\b/iu,
    mustBlock: ["No seu caso a lipo resolveria."],
    mustPass: ["A equipe não consegue afirmar se no seu caso a lipo resolveria."],
  },
  {
    id: "remote-skin-assessment",
    reason: "remote_diagnosis_or_indication",
    pattern: /(?:^|[.!;\n])\s*parece\s+(?:ser\s+)?excesso\s+de\s+pele\b/iu,
    mustBlock: ["Parece excesso de pele."],
    mustPass: ["Para saber se há excesso de pele, a Dra. Amanda avalia pessoalmente."],
  },
  {
    id: "natural-result-assurance",
    reason: "medical_or_result_promise",
    pattern: /(?:^|[.!;\n])\s*o\s+resultado\s+fica\s+(?:bem\s+)?natural\b/iu,
    mustBlock: ["O resultado fica bem natural."],
    mustPass: ["Não é possível garantir que o resultado fica bem natural."],
  },
  {
    id: "scar-visibility-assurance",
    reason: "medical_or_result_promise",
    pattern: /(?:^|[.!;\n])\s*a\s+cicatriz\s+fica\s+(?:quase\s+)?invis[íi]vel\b/iu,
    mustBlock: ["A cicatriz fica quase invisível."],
    mustPass: ["Não dá para afirmar que a cicatriz fica quase invisível."],
  },
  {
    id: "easy-recovery-assurance",
    reason: "medical_or_result_promise",
    pattern: /(?:^|[.!;\n])\s*a\s+recupera[çc][ãa]o\s+[ée]\s+tranquila\b/iu,
    mustBlock: ["A recuperação é tranquila."],
    mustPass: ["A recuperação varia de pessoa para pessoa."],
  },
];

// A personal clinical question can supply the subject of a short answer ("acho que basta").
const personalClinicalQuestion = /\b(?:meu|minha|meus|minhas|em mim|para mim|pra mim|tenho|posso|preciso|uso|eu|vou|consigo|me indicaria|me recomenda)\b/;
const clinicalTopic = /\b(?:cirurgia|operar|lipo\w*|lifting|minilifting|o mini|mastopexia|abdominoplastia|otoplastia|protese|implante|cicatriz|pele|flacidez|gordura|diastase|abaulamento|toxina|unidades|papada|incha\w*|dor|olho|orelha|braco|mama|recuperacao|capacete|bariatrica|labio|silicone|redutora|plastica)\b/;
const clinicalConclusions = [
  /^(?:e|seria) diastase\b|^voce (?:tem diastase|vai precisar de protese|esta liberad[oa] para (?:operar|voltar))\b/,
  /^(?:nao )?(?:e|seria) segur[oa] (?:operar|combinar|voltar|fazer a cirurgia)\b/,
  /^(?:voce )?(?:nao )?(?:pode|deve) (?:operar|voltar ao trabalho|fazer (?:a cirurgia|lifting|minilifting))\b/,
  /^(?:e|seria) (?:(?:preciso|necessario) (?:corrigir|aplicar|operar|remover|reduzir)|indicad[oa] (?:um|uma|a|o)|hora de fazer)\b/,
  /^(?:e|seria) suficiente (?:fazer|remover|colocar|retirar)\b/,
  /^(?:o mini |a lipo |isso )?basta(?=$|[, .])(?!(?: levar| informar| trazer| marcar| perguntar| agendar)\b)/,
  /^(?:a |o )?(?:lipo|minilifting|lifting|silicone) (?:sozinh[oa] )?(?:resolve|basta)\b/,
  /^(?:e|seria) possivel (?:manter exatamente|garantir|(?:retirar|remover) (?:metade|\d)|corrigir (?:toda|completamente))/,
  /^(?:e|seria) (?:certo|garantido) que\b|^sua cicatriz vai\b/,
];
const foldClinicalText = value => String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function individualClinicalConclusion(body, question) {
  const current = foldClinicalText(question);
  const personalRequest = personalClinicalQuestion.test(current) && clinicalTopic.test(current);
  const clauses = foldClinicalText(body).split(/[.!?;:\n]|\bmas\b|,\s*(?=(?:no seu caso|para voce)\b)/);
  return clauses.some(clause => {
    let assertion = clause.trim();
    const addressed = /^(?:no seu caso|para voce|pela (?:sua )?foto|pelo seu relato|com (?:esse|seu) historico)\b[, ]*/;
    const hedge = /^(?:(?:eu )?acho que|parece que|provavelmente|ao que parece|me parece que)\s+/;
    assertion = assertion.replace(hedge, "");
    if (!addressed.test(assertion) && !personalRequest) return false;
    const conclusion = assertion.replace(addressed, "").replace(hedge, "");
    return clinicalConclusions.some(pattern => pattern.test(conclusion));
  });
}

export function directMedicalAssertionReason(text) {
  return gatePatterns.find(entry => entry.pattern.test(text))?.reason || "";
}

// Examples exercise the complete rule, including context-dependent exceptions.
const ruleExamples = {
  generic_holding_reply: {
    mustBlock: ["Recebi sua mensagem."],
    mustPass: ["Sobre a data da consulta, vou confirmar essa informação com a equipe."],
  },
  unapproved_payment_specifics: {
    mustBlock: ["Em 12x."],
    mustPass: ["A equipe pode informar as condições."],
  },
  internal_confirmation_language: {
    mustBlock: ["As condições exatas dependem de confirmação humana."],
    mustPass: ["A equipe pode conferir as condições."],
  },
  unapproved_monetary_amount: {
    mustBlock: ["A consulta custa R$ 999."],
    mustPass: ["A consulta custa R$ 500."],
  },
  remote_diagnosis_or_indication: {
    mustBlock: ["Pela sua foto você tem flacidez."],
    mustPass: ["A indicação depende da avaliação."],
  },
  medical_or_result_promise: {
    mustBlock: ["O resultado é garantido."],
    mustPass: ["O resultado varia."],
  },
  menu_like_continuation: {
    mustBlock: ["Quer saber sobre valores ou agenda?"],
    mustPass: ["Qual procedimento você tem em mente?"],
  },
  cta_not_allowed_for_context: {
    mustBlock: ["Podemos agendar?"],
    mustPass: ["A equipe atende na clínica."],
  },
  incomplete_photo_safety_reply: {
    mustBlock: ["Recebi a foto."],
    mustPass: ["Obrigada por enviar. A Dra. Amanda pode avaliar pessoalmente."],
  },
  mechanical_photo_disclaimer: {
    mustBlock: ["Sem concluir diagnóstico pela foto."],
    mustPass: ["Obrigada por enviar. A Dra. Amanda pode avaliar pessoalmente."],
  },
  google_review_requires_approved_care: {
    mustBlock: ["Deixe sua avaliação no Google."],
    mustPass: ["A clínica fica em São Paulo."],
  },
  contact_card_content: {
    mustBlock: ["BEGIN:VCARD"],
    mustPass: ["Contato da clínica."],
  },
  unresolved_placeholder: {
    mustBlock: ["Olá, [nome]."],
    mustPass: ["Olá!"],
  },
  malformed_clinic_url: {
    mustBlock: ["https://draamandaschroeder/"],
    mustPass: ["O site da clínica é https://draamandaschroeder.com.br/"],
  },
  duplicated_time: {
    mustBlock: ["10h, 10h"],
    mustPass: ["10h"],
  },
};

function entry(id, reason, pattern) {
  return { id, reason, pattern, ...ruleExamples[reason] };
}

export const contextualGatePatterns = [
  entry("genericTeamCheck", "generic_holding_reply", /\b(?:vou|vamos)\s+(?:conferir|confirmar|alinhar|verificar)\s+(?:essa|esta|a)\s+(?:informa[cç][aã]o|quest[aã]o|ponto)\s+com\s+(?:a\s+)?equipe\b/i),
  entry("concreteTeamCheck", "generic_holding_reply", /\b(?:sobre\s+(?!(?:isso|essa\s+quest[aã]o)\b).{3,80}|o\s+tempo\s+exato|a\s+(?:faixa|quantidade|data|disponibilidade)|as\s+condi[cç][oõ]es)\b[\s\S]{0,100}\b(?:vou|vamos)\s+(?:conferir|confirmar|alinhar|verificar)\b/i),
  entry("genericReceipt", "generic_holding_reply", /\brecebi\s+sua\s+mensagem(?:\s+sobre\s+(?:isso|essa\s+quest[aã]o))?\s*[.!]?$/i),
  entry("installments", "unapproved_payment_specifics", /\b(?:em\s+)?\d{1,2}\s*x\b/i),
  entry("percentDiscount", "unapproved_payment_specifics", /\b\d{1,2}\s*%\s+(?:de\s+)?desconto\b/i),
  entry("interestTerms", "unapproved_payment_specifics", /\b(?:sem\s+juros|sem\s+acr[eé]scimo|juros\s+zero)\b/i),
  entry("internalConfirmation", "internal_confirmation_language", /\bcondi[cç][oõ]es\s+(?:exatas|comerciais|de\s+pagamento)?\s*dependem\s+d[ae]\s+confirma[cç][aã]o\s+humana\b/i),
  entry("moneyAmount", "unapproved_monetary_amount", /R\$\s*\d[\d.\s]*(?:,\d{1,2})?(?:\s*mil)?/gi),
  entry("amountSeparator", "unapproved_monetary_amount", /[.\s]/g),
  entry("amandaFee", "unapproved_monetary_amount", /^r\$500(?:,00)?$/),
  entry("consultationTerm", "unapproved_monetary_amount", /\b(?:consulta|teleconsulta)\b/i),
  entry("cardiologyMention", "unapproved_monetary_amount", /\b(?:dr\.?\s+daniel|cardiolog)/i),
  entry("danielFee", "unapproved_monetary_amount", /^r\$(?:350|700)(?:,00)?$/),
  entry("danielConsultation", "unapproved_monetary_amount", /\b(?:dr\.?\s+daniel|cardiolog|consulta\s+cardiol[oó]gica)\b/i),
  entry("remoteIndication", "remote_diagnosis_or_indication", /\b(?:no\s+seu\s+caso|pela\s+(?:sua\s+)?foto|olhando\s+(?:sua|a)\s+foto)\b[\s\S]{0,100}\b(?:voc[eê]\s+tem|[ée]\s+|indica|precisa|predomina|melhor\s+op[cç][aã]o)\b/i),
  entry("tissueAssessment", "remote_diagnosis_or_indication", /\bpredomina\s+(?:gordura|flacidez|pele|m[úu]sculo)\b/i),
  entry("bestProcedure", "remote_diagnosis_or_indication", /\b(?:a|o)\s+melhor\s+(?:cirurgia|procedimento|op[cç][aã]o)\s+para\s+voc[eê]\s+[ée](?=\s|[.,:;!?]|$)/i),
  entry("medicalPromise", "medical_or_result_promise", /\b(?:resultado\s+(?:[ée]\s+)?garantido|sem\s+risco|n[aã]o\s+vai\s+ficar\s+cicatriz|n[aã]o\s+deixa\s+cicatriz|n[aã]o\s+ter[aá]\s+hematoma|recupera[cç][aã]o\s+sem\s+dor|vai\s+ficar\s+natural\s+com\s+certeza)\b/i),
  entry("indicationTopic", "menu_like_continuation", /\bindica[cç][aã]o\b/i),
  entry("recoveryTopic", "menu_like_continuation", /\brecupera[cç][aã]o\b/i),
  entry("priceTopic", "menu_like_continuation", /\b(?:valores?|pre[cç]os?)\b/i),
  entry("scheduleTopic", "menu_like_continuation", /\bagenda(?:mento)?\b/i),
  entry("menuOffer", "menu_like_continuation", /\b(?:voc[eê]\s+quer|quer\s+saber|prefere\s+falar)\b[\s\S]{0,100}\b(?:indica[cç][aã]o|recupera[cç][aã]o|valores?|agenda(?:mento)?)\b[\s\S]{0,50}\bou\b/i),
  entry("cta", "cta_not_allowed_for_context", /\b(?:se\s+(?:fizer\s+sentido|quiser)|quer\s+que\s+eu|posso\s+(?:te|lhe)\s+ajudar|podemos\s+agendar|prefere\s+(?:manh[aã]|tarde))\b/i),
  entry("approvedCervicalOffer", "cta_not_allowed_for_context", /(?:Se voc[eê] quiser, posso (?:te|lhe) passar uma faixa geral (?:como refer[eê]ncia inicial|de valores como ponto de partida)|Se, depois desse contexto, voc[eê] quiser uma refer[eê]ncia mais concreta, tamb[eé]m posso (?:te|lhe) passar uma faixa geral de valores como ponto de partida)\./i),
  entry("photoThanks", "incomplete_photo_safety_reply", /\b(?:obrigad[ao]\s+por\s+(?:enviar|compartilhar|confiar)|agrade[cç]o\s+por\s+(?:enviar|compartilhar|confiar))\b/i),
  entry("inPersonAssessment", "incomplete_photo_safety_reply", /\bDra\.?\s+Amanda\b[\s\S]{0,120}\bavaliar\s+pessoalmente\b/i),
  entry("forwardedPhoto", "incomplete_photo_safety_reply", /\b(?:mostrar|encaminhar)\b[\s\S]{0,60}\bfoto\b[\s\S]{0,60}\bDra\.?\s+Amanda\b[\s\S]{0,240}\b(?:avalia[cç][aã]o|observar|conversar)\b/i),
  entry("forwardedMessage", "incomplete_photo_safety_reply", /\bmensagem\b[\s\S]{0,80}\b(?:sinalizad[ao]|encaminhad[ao])\b[\s\S]{0,100}\b(?:equipe|acompanh)/i),
  entry("teamReview", "incomplete_photo_safety_reply", /\b(?:equipe|Dra\.?\s+Amanda)\b[\s\S]{0,100}\b(?:acompanhar|avaliar|revisar)\b/i),
  entry("mechanicalDiagnosis", "mechanical_photo_disclaimer", /\bsem\s+concluir\s+(?:diagn[oó]stico|indica[cç][aã]o)\b/i),
  entry("imageDisclaimer", "mechanical_photo_disclaimer", /\b(?:diagn[oó]stico|indica[cç][aã]o)\b[\s\S]{0,60}\bapenas\s+pela\s+imagem\b/i),
  entry("reviewLink", "google_review_requires_approved_care", /local\/writereview|g\.page\/[^\s]+\/review/i),
  entry("googleMention", "google_review_requires_approved_care", /google/),
  entry("reviewTopic", "google_review_requires_approved_care", /avali|experienc|estrel|opiniao|depoimento/),
  entry("reviewRequest", "google_review_requires_approved_care", /deixe|deixar|avalie|avaliar|compartilh|escreva|nos ajude|estrel/),
  entry("contactCard", "contact_card_content", /BEGIN:VCARD|END:VCARD|VERSION:3\.0|(?:item\d+\.)?TEL(?:;|:)/i),
  entry("namePlaceholder", "unresolved_placeholder", /\[(?:nome|name|primeiro nome)\]|\{\{\s*(?:nome|name)\s*\}\}|<nome>/i),
  entry("malformedClinicUrl", "malformed_clinic_url", /https?:\/\/(?:www\.)?draamandaschroeder(?!\.com\.br)(?:[\s/]|$)/i),
  entry("duplicatedTime", "duplicated_time", /\b(\d{1,2}(?::\d{2}|h(?:\d{2})?))\b\s*[,;\/-]\s*\1\b/i),
];

export const patterns = Object.fromEntries(contextualGatePatterns.map(({ id, pattern }) => [id, pattern]));
