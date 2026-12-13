import { foldMarketingText, isLikelyMarketingPrefilledMessage } from "./marketing-prefill.mjs";

// Pure linguistic signals. Acceptance needs an explicit offer in the caller;
// it never authorizes a procedure, payment, booking or clinical recommendation.
export const UNAVAILABLE_PATIENT_TEXT = "[Mensagem de texto indisponível na integração.]";
export const PENDING_AUDIO_TEXT = "[Áudio recebido; transcrição em andamento.]";

// A campaign reference, inferred procedure or the clinic's own words are not patient intent.
function topicText(value) {
  return foldMarketingText(value)
    .replace(/(?:https?:\/\/|www\.)\S+|\b(?:ref\.\s*:?|ref\s*:|jid\s*:)\s*\S+|\b(?:g26|m26|site-)[a-z0-9_-]+\b/g, " ")
    .replace(/\b(?:vi|vim|cheguei|encontrei|conheci)\b[^.!?,;]{0,40}\b(?:anuncio|post|pagina|video)\b[^.!?,;]*?(?=[.!?,;]|$|\b(?:mas|quero|queria|gostaria|procuro|tenho interesse)\b)/g, " ")
    .replace(/\b(?:no|pelo|do) face\b|\bface (?:interna|externa|anterior|posterior)\b/g, " ")
    .trim();
}
const facialTopic = /\b(?:rosto|face|facial|faciais|palpebras?|sobrancelhas?|blefaroplastia|papada|queixo|nariz|bochechas?|mandibula|testa|cervicoplastia|lifting cervical|deep plane|ritidoplastia|otoplastia|orelhas?|rinoplastia|lip lifting|labios?)\b/;
const conflictingTopic = /\b(?:mamas?|mamaria|seios?|peito|silicone|mastopexia|mamoplastia|abdome|abdomen|abdominal|abdominoplastia|barriga|bracos?|coxas?|gluteos?|corporal|pernas?|intima|ninfoplastia|vulva|(?:pequenos|grandes) labios|cardiologia|cardiologista)\b/;
function excludesFacialTopic(text) {
  return conflictingTopic.test(text) ||
    /\b(?:desisti|esquece|deixa (?:pra la|para la)|mudei de (?:ideia|assunto)|outro assunto|outra (?:coisa|regiao|parte do corpo))\b/.test(text) ||
    /\b(?:nao (?:quero|procuro|e|tenho interesse|estou (?:buscando|procurando))|sem interesse)\b(?!\s+(?:ficar|perder|mudar (?:a |minha )?expressao)\b)/.test(text);
}

export function hasClearFacialInterest(currentText, recentConversation = [], marketingPrefill = false) {
  if (marketingPrefill) return false;
  const current = topicText(currentText);
  if (!current || excludesFacialTopic(current)) return false;
  if (facialTopic.test(current)) return true;
  if (!Array.isArray(recentConversation) ||
      !/\b(?:expressao|naturalidade|ficar artificial|(?:n?esse|deste|desse) procedimento|(?:n?essa|desta|dessa) cirurgia|nao sei que procedimento procurar)\b/.test(current)) return false;
  for (const turn of recentConversation.slice(-4).reverse()) {
    const prior = topicText(turn?.text);
    if (excludesFacialTopic(prior)) return false;
    if (turn?.role === "patient" || turn?.role === "user" || turn?.source === "paciente" || turn?.direction === "IN") {
      if (turn.marketingPrefill || isLikelyMarketingPrefilledMessage(turn)) return false;
      if (prior === current) continue;
      return facialTopic.test(prior);
    }
  }
  return false;
}

export function mentionsFacialFocus(body) {
  const text = foldMarketingText(body).replace(/[*_~]/g, "");
  return /\b(?:foco(?: (?:principal|profissional))?(?: (?:dela|da (?:dra\.? )?amanda))?(?: e| esta)?|focad[ao]|especialista|especializada|voltada|dedicada|dedica(?:-se)?|atua(?:cao)? (?:principalmente|especialmente)|se concentra)\s+(?:(?:em|n[ao]s?|aos?|as?|para|com|o|de|da)\s+){0,3}(?:(?:cirurgias?|procedimentos?|plastica|regiao)\s+(?:(?:da|do|de|na)\s+)?)?(?:face(?! (?:interna|externa|anterior|posterior))|rosto|facial|faciais)\b/.test(text);
}

// Remove only a locally negated scheduling phrase. Keep other clauses (including
// a positive request after "mas") so a refusal is neither consent nor a global veto.
export function withoutNegatedSchedulingMentions(value) {
  return String(value || "").replace(/\b(?:n[aã]o\s+(?:quero|quer|queremos|pretendo|pretende|vou|vamos|posso|podemos|preciso|precisa|precisamos)|prefiro\s+n[aã]o|sem(?:\s+(?:precisar|necessidade|inten[cç][aã]o)\s+de)?)\s+(?:(?:ver|verificar|consultar|conferir|escolher)\s+(?:(?:as?|os?)\s+)?(?:op[cç][oõ]es\s+de\s+)?(?:hor[aá]rios?|disponibilidade)|(?:reagendar|remarcar|agendar|marcar)(?:\s+(?:a|uma|minha)\s+(?:consulta|avalia[cç][aã]o))?|hor[aá]rios?|agendamento)(?:\s+(?:agora|ainda|por\s+enquanto|no\s+momento))?/gi,
    (match, offset, original) => {
      // "Não quer ver horários?" is still an offer, not a refusal. A comma or
      // adversative clause ends this local question scope.
      const remaining = original.slice(offset + match.length);
      if (/^\s*,\s*(?:quer|ent[aã]o|certo|n[eé]|n[aã]o|pode\s+ser|tudo\s+bem)\s*\?/.test(remaining)) return match;
      const tail = remaining.split(/[.,;!\n]|\b(?:mas|por[eé]m|s[oó]\s+que)\b/i)[0];
      return /^[^?]{0,50}\?/.test(tail) ? match : "";
    });
}

// Same linguistic signal for planning and the outbound contract. It identifies a
// question about cost, not consent to a range, a booking, or a price objection.
const PRICE_AMOUNT_PATTERN = /\b(?:precos?|custos?(?![\s-]*beneficio)|valor(?:es)?|investimento|media|orcamento|faixa|quanto\s+(?:custa|fica|sai|e)(?!\s+(?:(?:o|a|um|uma)\s+)?(?:tempo|prazo|periodo|risco|tamanho|inchaco|inchad[oa]|vermelh[oa]|dolorid[oa]|sensivel|afastad[oa]|internad[oa])\b))\b/i;
const CONSULTATION_COST_PATTERN = new RegExp(
  `(?:${PRICE_AMOUNT_PATTERN.source}|\\b(?:tem\\s+custo|cobr(?:a|am|ado|ada|ados|adas|ar))\\b).{0,45}\\b(?:consulta|teleconsulta|avalia[cç][aã]o)\\b|` +
  `\\b(?:consulta|teleconsulta|avalia[cç][aã]o)\\b.{0,45}(?:${PRICE_AMOUNT_PATTERN.source}|\\b(?:tem\\s+custo|cobr(?:a|am|ado|ada|ados|adas|ar))\\b)`, "i");

export const PRICE_SUBJECT_QUESTION = "Você quer saber o valor da consulta, da cirurgia ou dos dois?";

export function priceChoiceRequest(text, history = []) {
  const fold = value => String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  const request = fold(text);
  const barePrice = /^(?:e\s+)?(?:(?:qual\s+(?:(?:e|seria)\s+)?)?(?:(?:o|os|esse|esses)\s+)?(?:valor(?:es)?|precos?|custo|orcamento)|quanto\s+(?:custa|fica|sai|e))(?:[, ]+por favor)?[?!. ]*$/.test(request);
  const turns = history.filter(turn => turn?.text?.trim());
  let last = turns.at(-1);
  const clinic = turn => turn?.role === "assistant" || ["bruna", "human", "equipe_humana", "human_team"].includes(turn?.source);
  if (!clinic(last) && fold(last?.text) === request) last = turns.at(-2);
  if (!clinic(last)) return "";
  if (fold(last.text) === fold(PRICE_SUBJECT_QUESTION)) {
    const picked = request.replace(/[.!?,]+$/g, "").trim();
    if (/^(?:a |da |so (?:a |da )?)?(?:consulta|avaliacao)$/.test(picked)) return "Qual o valor da consulta?";
    if (/^(?:a |da |so (?:a |da )?)?(?:cirurgia|operacao)$/.test(picked)) return "Qual o valor da cirurgia?";
    if (/^(?:os dois|ambos|as duas|ambas)$/.test(picked)) return "Qual o valor da consulta e da cirurgia?";
  }
  if (!barePrice) return "";
  // A generic invitation about otoplasty leaves the price subject unresolved.
  const previous = fold(last.text);
  if (/\botoplastia\b/.test(previous) &&
      /(?:o que (?:voce )?(?:gostaria de|quer) (?:entender|saber)) primeiro(?: sobre (?:a )?otoplastia)?[?!. ]*$/.test(previous) &&
      !/\b(?:consulta|avaliacao|pagamento|valor|preco|cirurgia|daniel|retorno|revisao|lobulo|crianca)\b|r\$/.test(previous)) {
    return PRICE_SUBJECT_QUESTION;
  }
  // A previous explanation of surgery at the consultation is not a choice.
  const clauses = fold(last.text).replace(/\b(dra?)\./g, "$1").split(/[.!?;\n]+/).filter(part => part.trim());
  const offer = clauses.at(-1) || "";
  const options = offer.split(/,|\b(?:ou|e)\b/);
  // Require a choice or a parallel offer, not a settled price and a new topic.
  if (/^(?:(?:a |sua )?(?:consulta|teleconsulta|avaliacao)\b|(?:posso|podemos) (?:explicar|falar|informar) (?:sobre |o valor d)?a (?:consulta|avaliacao)\b)/.test(offer.trim()) && !/\b(?:cirurgia|cirurgico|procedimento|lifting|otoplastia|blefaroplastia|lipo|mastopexia)\b/.test(offer) && !/\b(?:nao|operar|recuperacao|remedio|exame|retorno)\b/.test(offer)) {
    return /\b(?:online|teleconsulta|videochamada)\b/.test(offer) ? "Qual o valor da consulta online?" : "Qual o valor da consulta?";
  }
  if (!/\bou\b/.test(offer) && !/\b(?:podemos falar|posso (?:explicar|falar|informar)|quer saber)\b/.test(offer)) return "";
  const consultation = part => /\b(?:consulta|avaliacao|teleconsulta)\b/.test(part);
  const surgery = part => /\b(?:cirurgia|procedimento|lifting|otoplastia|blefaroplastia|lipo|mastopexia|abdominoplastia)\b/.test(part);
  return options.some(part => consultation(part) && !surgery(part)) &&
    options.some(part => surgery(part) && !consultation(part)) ? PRICE_SUBJECT_QUESTION : "";
}

export function isPriceAmountInquiry(text) {
  return PRICE_AMOUNT_PATTERN.test(String(text || "").normalize("NFD").replace(/\p{M}/gu, "").replace(/\ba todo custo\b/gi, ""));
}

// Text about personal photos is not proof that an image was received/reviewed.
// Independent intent only: never authorizes diagnosis, a quote, or a handoff.
export function isPatientPhotoAssessmentRequest(text) {
  const value = String(text || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return value.split(/[.!?;\n]+/).some(clause => {
    if (!/\b(?:fotos?|imagens?)\b/.test(clause) ||
        /\b(?:nao (?:quero|vou|posso|pretendo)|prefiro nao)\b[^.!?]{0,50}\b(?:enviar|mandar|compartilhar)\b/.test(clause)) return false;
    if (/\b(?:antes e depois|portfolio|catalogo|fotos? profissionais|fotografo)\b/.test(clause)) return false;
    return /\b(?:minhas?|minhas? proprias?)\s+(?:fotos?|imagens?)\b|\b(?:fotos?|imagens?)\s+(?:minhas?|de mim|do meu|da minha)\b/.test(clause) ||
      /\b(?:vou|posso|quero|pretendo|gostaria de)\s+(?:te |lhe |lhes )?(?:enviar|mandar|compartilhar)\b[^.!?]{0,50}\b(?:fotos?|imagens?)\b/.test(clause) ||
      /\b(?:avaliar|avaliacao|orcamento|indicacao)\b[^.!?]{0,50}\b(?:por|pela|pelas|com)\s+(?:(?:uma|a|as|minha|minhas)\s+)?(?:fotos?|imagens?)\b/.test(clause);
  });
}

// Asking how a procedure works remains a separate question even beside price.
// This identifies intent only; callers still require procedure-specific facts.
export function isProcedureExplanationInquiry(text) {
  const value = String(text || "").normalize("NFD").replace(/\p{M}/gu, "");
  if (/\b(?:saber|entender|informacoes?\s+sobre|explica(?:r)?|explique)\s+(?:(?:mais\s+)?sobre\s+)?(?:(?:o|esse|este)\s+)?procedimento\b/i.test(value) &&
      !/\bnao\s+(?:quero|preciso|desejo)\s+(?:saber|entender|informacoes?)\b/i.test(value)) return true;
  if (/\bcomo\s+(?:e|eh|seria)\s+(?:(?:o|esse|este)\s+)?procedimento\b/i.test(value)) return true;
  const questions = value.matchAll(/\bcomo\s+(?:(?:e|eh|sao|seria|sera)\s+)?(?:feit[oa]s?|realizad[oa]s?|funcionam?|se\s+faz)\b/gi);
  return [...questions].some(question => !/^\s+(?:(?:o|a|os|as|essa|esse|minha|meu)\s+)?(?:consulta|avaliacao|pagamento|parcelamento|agendamento|reembolso|contato|reserva)\b/i.test(value.slice(question.index + question[0].length)));
}

export function isConsultationCostInquiry(text) {
  const value = String(text || "").normalize("NFD").replace(/\p{M}/gu, "").replace(/\ba todo custo\b/gi, "")
    // Asking to obtain an estimate through a consultation does not ask its fee.
    .replace(/\borcamento\s+(?:por|via|com|durante)\s+(?:(?:a|uma)\s+)?(?:teleconsulta|consulta|avaliacao)\b/gi, "");
  // A visit can be the timing of an estimate, rather than the item being priced.
  // Keep an independent explicit fee question in the same message.
  if (/\b(?:valor|preco|custo|orcamento)\s+(?:da|de uma|de|do)\s+(?:consulta|avaliacao|teleconsulta)\b|\bquanto custa (?:a |uma )?(?:consulta|avaliacao|teleconsulta)\b/i.test(value)) return true;
  const subject = value
    .replace(/\b(?:orcamento|valor|preco)(?: final| definitivo| exato)? depende (?:da|de uma) (?:consulta|avaliacao)\b/gi, "")
    .replace(/\b(?:antes de |depois de )(?:agendar|marcar|passar|ir|fazer)\s+(?:pela |na |a |uma )?(?:consulta|avaliacao)\b/gi, "")
    .replace(/\b(?:passar|passando|ir)\s+(?:pela |na )(?:consulta|avaliacao)\s+(?=(?:para|pra)\s+(?:saber|ter|conhecer|descobrir))/gi, "")
    .replace(/\b(?:na|apos a|durante a|depois da|antes da|com a)\s+(?:consulta|avaliacao)\s+(?=(?:para |pra |que |eu |consigo |vou |posso |da |saber|ter |descobrir|conhecer))/gi, "");
  return CONSULTATION_COST_PATTERN.test(subject);
}

const CONSULTATION_MODALITY_MENTION = /\b(?:online|on-line|teleconsulta|videochamada|videoconsulta|presencial|remot[oa]|a distancia|por video)\b/;

// A narrow continuation signal, not permission to answer/book. Negated or
// ambiguous wording stays with the semantic reader, including online payment
// or scheduling. A substantive intervening topic stops inheritance.
export function latestConsultationModality(text, recentConversation = []) {
  const fold = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  const modality = value => {
    // An explicit transcription correction supersedes only the reported mistake.
    value = value.replace(/^(?:no (?:audio|ditado)|na transcricao)\s+(?:saiu|ficou|apareceu)\s+["']?(?:presencial|online|on-line|teleconsulta)["']?[, ]+mas\s+(?=(?:eu\s+)?(?:quero|prefiro)\b)/, "");
    const modes = new Set();
    const consultationSubject = /\b(?:consulta|avaliacao|atendimento|atende(?:m)?|atender)\b/.test(value);
    for (const clause of value.split(/[.!?;,\n]|\b(?:mas|porem)\b/)) {
      const mention = clause.match(CONSULTATION_MODALITY_MENTION);
      if (!mention) continue;
      const before = clause.slice(0, mention.index);
      const after = clause.slice(mention.index + mention[0].length);
      if (/\b(?:nao|nem|nunca|sem)\b/.test(before) || /^\s+(?:nao|nem|nunca)\b/.test(after)) continue;
      if (/\b(?:pagamento|pagar|pago|pix|cartao|boleto|agend\w*|marc\w*|reserv\w*)\b/.test(clause)) continue;
      if (/\bpresencial\b/.test(clause) && (consultationSubject || /\b(?:prefiro|quero)\b/.test(clause))) modes.add('presencial');
      if (/\b(?:teleconsulta|videoconsulta)\b/.test(clause) ||
          (consultationSubject && /\b(?:online|on-line|videochamada|remot[oa]|a distancia|por video)\b/.test(clause))) modes.add('remote');
    }
    return modes.size === 1 ? [...modes][0] : '';
  };
  const current = fold(text);
  if (CONSULTATION_MODALITY_MENTION.test(current)) return modality(current);
  if (!isConsultationCostInquiry(current) && !/^(?:e\s+)?(?:quanto custa|qual (?:e )?o (?:valor|preco)|e o (?:valor|preco))(?:\s+entao)?[.!?\s]*$/.test(current)) return '';
  for (const turn of [...recentConversation].reverse()) {
    const value = fold(turn?.text);
    if (!value || /^(?:sim|claro|ok|entendi|obrigad[oa])[.!\s]*$/.test(value)) continue;
    return modality(value);
  }
  return '';
}

// Independent questions in one unanswered block; this supplies topics, never
// medical facts or numeric permission. A consultation *for* a procedure does
// not also ask for that surgery's price.
export function consultationQuestionTopics(text) {
  const value = String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const clauses = value.split(/[\n.!?;]+/).filter(Boolean);
  const active = clauses.filter(c => !/\b(?:nao quero|nao preciso|sem interesse em)\b.{0,30}\b(?:precos?|custos?|valor(?:es)?|faixa|orcamento)\b/.test(c));
  const consultationPrice = active.some(isConsultationCostInquiry);
  const surgeryWord = /\b(?:cirurgia|lifting|cervicoplastia|otoplastia|blefaroplastia|rinoplastia|mastopexia|abdominoplastia|lipo(?:aspiracao)?\s+(?:de\s+)?papada|lipoaspiracao|ninfoplastia|mamoplastia|minilifting|procedimento)\b/;
  const surgeryPrice = active.some(c => {
    if (!surgeryWord.test(c)) return false;
    if (!isPriceAmountInquiry(c)) return consultationPrice && /^\s*e\s+(?:[oa]|d[oa])\s+(?:lifting|cervicoplastia|otoplastia|cirurgia)\b/.test(c);
    if (!isConsultationCostInquiry(c)) return true;
    // A shared price question: "preço da consulta e do lifting", in either order.
    return /\b(?:consulta|teleconsulta|avaliacao)\s*(?:(?:presencial|online)\s*)?(?:,|e|ou)\s*(?:(?:tambem|d[oa]|[oa])\s+)*(?:cirurgia|lifting|cervicoplastia|otoplastia|blefaroplastia|rinoplastia|minilifting|lipo(?:aspiracao)?\s+(?:de\s+)?papada)\b/.test(c) ||
      /\b(?:cirurgia|lifting(?: facial| cervical)?|cervicoplastia|otoplastia|blefaroplastia|rinoplastia|minilifting|lipo(?:aspiracao)?\s+(?:de\s+)?papada)\s*(?:,|e|ou)\s*(?:d[ae]|a|da minha)?\s*(?:consulta|avaliacao)\b/.test(c) ||
      /\b(?:e|tambem)\s+(?:qual\s+(?:e\s+)?(?:o\s+)?|quanto\s+|[oa]\s+)?(?:preco|valor|faixa|media|custa|fica)\b.{0,45}\b(?:cirurgia|lifting|cervicoplastia|otoplastia|blefaroplastia|rinoplastia|minilifting|lipo(?:aspiracao)?\s+(?:de\s+)?papada)\b/.test(c);
  });
  return [
    consultationPrice && 'price_consultation',
    surgeryPrice && 'price_surgery',
    /\b(?:convenio|plano de saude|bradesco|unimed|sulamerica|amil)\b/.test(value) && 'insurance',
    latestConsultationModality(value) === 'remote' && 'remote_consultation',
    /\b(?:relatorio|laudo|documentacao|documentos?)\b[\s\S]{0,120}\breembolso\b|\breembolso\b[\s\S]{0,120}\b(?:relatorio|laudo|documentacao|documentos?)\b/.test(value) && 'reimbursement_document',
  ].filter(Boolean);
}

// A conversational signal, never a diagnosis or evidence of surgical intent.
export function isPersonalAppearanceConcern(text) {
  const value = String(text || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const appearance = "(?:papada|pescoco|rosto|face|pele|flacidez|flacid[oa]|gordura|peso|aparencia|olhar|bolsas|palpebras?|orelhas?|abdome|barriga|mamas?|seios|contorno|rugas?)";
  const possessive = new RegExp("\\b(?:minha|minhas|meu|meus)\\s+" + appearance + "\\b");
  const selfDescription = new RegExp("\\btenho\\s+(?:(?:o|a|um|uma|muita|muito)\\s+)?" + appearance + "\\b");
  const personal = /\b(?:me incomoda|me incomodam|quero melhorar|queria melhorar|estou (?:acima|abaixo|com))\b/.test(value);
  return possessive.test(value) || selfDescription.test(value) || /\b(?:emagreci|engordei)\b/.test(value) ||
    (personal && new RegExp("\\b" + appearance + "\\b").test(value));
}

export function hasUnansweredUnavailablePatientText(recentConversation = []) {
  // Only the current unanswered block counts; an old failure must not explain
  // a new conversation. The marker is supplied by the inbound/ledger adapters.
  for (const turn of [...recentConversation].reverse()) {
    if (turn?.role === "assistant" || ["bruna", "human", "human_team", "equipe_humana", "clinica_autoria_desconhecida"].includes(turn?.source)) return false;
    if (["user", "patient"].includes(turn?.role) && turn?.text === UNAVAILABLE_PATIENT_TEXT) return true;
  }
  return false;
}

export function isClearInformationAcceptance(text) {
  const value = String(text || "").trim()
    .replace(/^(?:oi|ol[áa]|bom dia|boa tarde|boa noite)[,!\s]+/i, "")
    .replace(/[,!\s]+(?:por favor|por gentileza|obrigad[ao])[.!\s]*$/i, "")
    .replace(/,\s*/g, " ")
    .trim();
  // A standalone polite request accepts the concrete offer in the caller's
  // context. It does not establish what was offered or authorize any new step.
  if (/^(?:por\s*favor|por\s+gentileza|pfvr?|(?:manda|mande|envia|envie)(?:\s+sim)?)[.!?\s]*$/i.test(value)) return true;
  return /^(?:sim|claro|pode(?:\s+(?:sim|ser|(?:me\s+)?(?:mandar|enviar)))?|sim\s+pode|(?:quero|gostaria)(?:\s+sim)?|(?:sim\s+)?(?:eu\s+)?(?:quero|gostaria de)\s+(?:saber|entender)(?:\s+mais)?|(?:pode\s+)?(?:me\s+)?explica(?:r)?(?:\s+sim)?|(?:pode\s+)?(?:me\s+)?passa(?:r)?(?:\s+(?:a\s+faixa|os\s+valores|essa\s+refer[eê]ncia))?)[.!\s]*$/i.test(value);
}

export function isAutomatedBusinessReply(text) {
  const value = String(text || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  // A personal request, clinical symptom or correction overrides an away notice.
  if (/\?|\b(?:quero|gostaria|preciso|minha|meu|cirurgia|consulta|febre|dor|sangramento|remedio|medicamento)\b/.test(value)) return false;
  const acknowledgement = /\b(?:agradecemos|obrigad[oa])\b.{0,45}\bcontato\b/.test(value);
  const unavailable = /\b(?:estamos|encontramos|estaremos)\b.{0,40}\b(?:indisponiveis|ausentes|fora)\b|fora do (?:nosso )?horario/.test(value);
  const businessResponse = /\b(?:nosso horario|horario de atendimento|retornaremos|responderemos|retornamos|assim que possivel)\b/.test(value);
  return acknowledgement && (unavailable || businessResponse);
}

// A plural answer selects topics, never procedures or administrative actions.
// Keep it separate from isClearInformationAcceptance, also used by scheduling.
export function resolveOfferedInformationChoice({ text, recentConversation = [] } = {}) {
  const answer = String(text || '').normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/\p{Extended_Pictographic}|\uFE0F/gu, '').trim();
  if (!/^(?:(?:quero|gostaria de saber|pode (?:me )?explicar)\s+)?(?:os\s+(?:dois|2)|as\s+(?:duas|2)|ambos|ambas)(?:[,\s]+(?:por favor|por gentileza))?[.!?\s]*$/i.test(answer)) return null;
  const lastClinic = [...recentConversation].reverse().find(turn =>
    turn?.role === 'assistant' || ['bruna','human','human_team','equipe_humana','clinica_autoria_desconhecida'].includes(turn?.source));
  const offer = String(lastClinic?.text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  // Only this concrete two-topic offer is covered. A third topic, another
  // question, a different latest offer or an operational choice stays semantic.
  if (!/\b(?:prefere|quer|gostaria|posso)\b/.test(offer) || (offer.match(/\?/g) || []).length !== 1 ||
      /\b(?:consulta|avaliacao|agendar|agendamento|horarios?|pagamento|parcelamento|recuperacao|cicatrizes?|anestesia|hospital)\b/.test(offer)) return null;
  const alternatives = offer.split(/\bou\b/);
  if (alternatives.length !== 2) return null;
  const topics = alternatives.map(part => {
    const explanation = /\bcomo\s+funciona\s+(?:o\s+)?procedimento\b/.test(part);
    const price = isPriceAmountInquiry(part);
    return explanation !== price ? (explanation ? 'procedure_information' : 'price_surgery') : '';
  });
  if (!topics.includes('procedure_information') || !topics.includes('price_surgery')) return null;
  return {topics:['procedure_information','price_surgery'],requestText:'Como funciona o procedimento? Como são definidos os valores?'};
}

export function informationRequestText({ text, recentConversation = [] }) {
  const choice = resolveOfferedInformationChoice({text, recentConversation});
  if (choice) return choice.requestText;
  if (!isClearInformationAcceptance(text)) return String(text || "");
  const lastClinic = [...recentConversation].reverse().find(turn => turn.role === "assistant");
  const offer = String(lastClinic?.text || "");
  return /\b(?:posso|quer|gostaria)\b.{0,90}\b(?:explic|cont|ajud|informa)|quer que eu te explique/i.test(offer)
    ? offer : String(text || "");
}
