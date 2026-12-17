import { faceQuestionTopic, foldMarketingText, isLikelyMarketingPrefilledMessage, siteQuestionAddition } from "./marketing-prefill.mjs";
import { detectNamedProcedure, hasUnresolvedNamedProcedure, isOnlyNamedProcedure } from "./procedure-context.mjs";

// Pure linguistic signals. Acceptance needs an explicit offer in the caller;
// it never authorizes a procedure, payment, booking or clinical recommendation.
export const UNAVAILABLE_PATIENT_TEXT = "[Mensagem de texto indisponível na integração.]";
export const PENDING_AUDIO_TEXT = "[Áudio recebido; transcrição em andamento.]";

// Only a bare opening can be answered by asking what the person wants.
// This tests the whole message, not its origin. Never strip a suffix written
// by the patient or use this signal for qualification, price or scheduling.
export function isGenericPatientOpening(text, procedure = "") {
  const spoken = String(text || "").trim()
    .replace(/(?:\s+(?:ref\.?\s*:?\s*(?:g26|m26|site-)[\w-]+|jid\s*:\s*[\w-]+))+$/i, "").trim();
  if (!spoken) return false;
  if (faceQuestionTopic(spoken)) return true;
  const value = foldMarketingText(spoken)
    .replace(/^(?:(?:oi+|ola|bom dia|boa tarde|boa noite|tudo bem)(?:[!,.?\s]+|$))+/, "")
    .replace(/^eu /, "")
    .replace(/[.!?]+$/, "").trim();
  if (!value || /^(?:(?:queria saber )?como funciona isso|tenho (?:uma )?(?:duvida|pergunta)|posso (?:te )?(?:tirar uma duvida|fazer uma pergunta)(?: com voces)?|(?:quero|queria|gostaria de|preciso de) (?:saber mais|(?:algumas |mais )?informacoes|tirar uma duvida)|informacoes)(?: sobre (?:a clinica|o atendimento))?$/.test(value)) return true;
  if (!procedure) return false;
  const topic = value
    .replace(/^(?:tenho interesse (?:em|no|na)|(?:quero|queria|gostaria de) (?:saber (?:mais )?sobre|informacoes sobre)|li sobre (?:os )?(?:valores|precos) (?:de|do|da)) /, "")
    .replace(/ e gostaria de (?:entender (?:melhor )?(?:como funciona )?a avaliacao|(?:consultar|ver) (?:os )?horarios para uma avaliacao com a dra\.? amanda)$/, "")
    .replace(/ com a dra\.? amanda$/, "")
    .replace(/^cervicoplastia \(lifting cervical\)$/, "cervicoplastia");
  return isOnlyNamedProcedure(topic, procedure);
}

// A writing cue only. A question can be implicit and need not match any FAQ.
export function hasSpecificPatientRequest(text, { procedure, marketingPrefill = false, conversationState } = {}) {
  if (!text || isGenericPatientOpening(text, procedure)) return false;
  // The reader can recognize an indirect request with no usual question words.
  // It may prevent a reset, never authorize a reply or choose a professional.
  if (["question", "request"].includes(conversationState?.patientAct) &&
      conversationState.contextConfidence === "high" &&
      conversationState.unresolvedQuestions?.some(question => String(question).trim())) return true;
  const value = foldMarketingText(text).replace(/^(?:oi|ola|bom dia|boa tarde|boa noite)[!,.?\s]+(?:tudo bem[!,.?\s]+)?/, "");
  return marketingPrefill || /[?？]|\b(?:como|onde|qual|quais|quanto|quantos|quando|por que|da pra|da para|posso|poderia|gostaria de saber|queria saber|preciso saber|minha duvida|voces|tenho medo|tenho receio|me preocupa)\b/.test(value);
}

// These are reasons to stop automated advice and notify the team, not a
// diagnosis. Check the whole message, including additions to a price request.
const urgentSignals = [
  /\b(?:dor|aperto|pressao|peso) (?:(?:muito )?(?:forte|intens[oa]) )?(?:no peito|no torax|toracica)\b/,
  /\b(?:falta de ar|dificuldade (?:para|pra|de|em) respirar|nao (?:estou conseguindo|consigo|consegue) respirar|sem conseguir respirar|estou sem ar)\b/,
  /\b(?:desmai(?:ei|ou|ando|ar|o)?|perda de consciencia|perd(?:i|eu) a consciencia|convulsao|convulsoes|crise convulsiva)\b/,
  /\b(?:hemorragia|sangramento (?:forte|intenso|que nao para)|nao par[oa] de sangrar|sangrando (?:muito|sem parar))\b/,
  /\b(?:confusao mental|fala enrolada|fraqueza de um lado|boca (?:entortou|torta)|nao consigo falar direito|suspeita de (?:avc|infarto))\b/,
  /\b(?:perdi|perdeu|perda) (?:a |de )?forca (?:d[eo]|n[oa]|em) (?:um lado|lado (?:direito|esquerdo)|braco|perna)\b/,
  /\b(?:(?:estou|to|esta|ta) tendo (?:um )?(?:avc|infarto)|(?:tive|teve) (?:um )?(?:avc|infarto) agora)\b/,
  /\b(?:reacao alergica|inchaco (?:no )?(?:rosto|labios|garganta)|minha garganta (?:esta )?fechando)\b/,
  /\b(?:urgencia|emergencia|samu|pronto[- ]socorro)\b/,
  /\b(?:piora rapida|sintomas? (?:muito )?intensos?)\b/,
  /\b(?:tentativa de suicidio|(?:tentei|quero|pensando em|vou) me (?:matar|suicidar))\b/,
  /\b(?:parei de enxergar|nao consigo (?:mais )?enxergar|fiquei sem enxergar|perdi a visao|minha visao (?:sumiu|escureceu)|perda subita (?:da|de) visao)\b/,
  /\bpiorando\b.{0,50}\b(?:operacao|cirurgia|pos[- ]operatorio)\b/,
];
const postoperativeContext = /\b(?:cirurgia|pos[- ]operatorio|protese|operei|fui operad[oa]|fiz (?:uma |a )?(?:blefaroplastia|otoplastia|lipoaspiracao|lipo|lifting))\b/;
const postoperativeSymptom = /\b(?:febre|secrecao|dor|sangramento|assimetria subita)\b/;

export function hasPossibleUrgentSymptoms(text) {
  const value = foldMarketingText(text);
  return urgentSignals.some(pattern => pattern.test(value)) ||
    (postoperativeContext.test(value) && postoperativeSymptom.test(value));
}

// Personal decisions require clinical review. A general question about
// recovery, preparation, fees or the role of a photo is not a decision.
export function needsIndividualClinicalReview(text) {
  const value = foldMarketingText(text);
  if (/\b(?:posso|devo|preciso|poderia|tenho que|quando|como|se posso) (?:continuar a |voltar a |parar de )?(?:tomar|usar|parar|manter|retomar|suspender|trocar|interromper|aumentar|diminuir|ajustar)\b[^.!?]{0,45}\b(?:remedio|medicamento|medicacao|anticoagulante|antibiotico|anti[- ]?inflamatorio|analgesico|aspirina|aas|dipirona|ibuprofeno|paracetamol|dose)s?\b/.test(value) ||
      /\b(?:qual|que) (?:remedio|medicamento|dose|dosagem) (?:eu )?(?:posso|devo|preciso|tomo|usar|tomar)\b/.test(value)) return true;
  if (/\b(?:exames? (?:deu|deram|veio|vieram|esta|estao) alterad[oa]s?|minha pressao (?:esta |ta )?(?:alta|baixa)|(?:estou|to|sou) (?:gravida|gestante)|(?:tenho|sou portadora? de) (?:lupus|diabetes|hemofilia|trombose|cardiopatia|hipertensao)|(?:uso|tomo|tomando|usando) (?:um )?anticoagulantes?)\b/.test(value)) return true;
  if (!/\b(?:fotos?|imagens|imagem|videos?)\b/.test(value)) return false;
  return /\b(?:intim[ao]s?|sem roupa|sem calcinha|sem sutia|nua?s?|genitais|vulva|vagina)\b/.test(value) ||
    /\b(?:qual (?:a )?(?:tecnica|cirurgia|procedimento) (?:eu )?(?:devo|preciso|posso)|(?:identificar|diagnosticar) (?:o )?(?:meu|minha)|(?:dar|fazer) (?:um |o )?diagnostico|tenho indicacao|devo operar)\b/.test(value);
}

// An age can refer to the patient or a relative. Require a declaration, not
// just a number from a campaign, an amount or time since surgery.
const teenAge = "(?:1[0-7]|dez|onze|doze|treze|catorze|quatorze|quinze|dezesseis|dezessete)";
const minorAge = "(?:0?[0-9]|um|dois|tres|quatro|cinco|seis|sete|oito|nove|" + teenAge + ")";
const ageSubject = "(?:filh[oa]|net[oa]|sobrinh[oa]|irmao?|menin[oa]|paciente|el[ae])";
const ageQualifier = "(?:so |apenas |somente |quase )?";
const ageStatement = "(?:tenho|(?:estou|esta|to|ta) com|idade(?: de| e)?:?|" + ageSubject + " tem) " + ageQualifier;
const ageWithUnit = new RegExp("\\b(?:" + ageStatement + "|tem " + ageQualifier +
  "|(?:completei|completou|fiz|fez|(?:vou|vai) (?:fazer|completar)) |" + ageSubject + ",? (?:de|com) )" +
  minorAge + "\\s*(?:anos?|aninhos?)\\b", "g");
// Without "anos", require a personal declaration and a clause boundary.
// "Tem 15?", "tenho 15 mil", "tenho 15.000" and "tenho 15/01" are not ages.
const shortTeenAge = new RegExp("\\b" + ageStatement + teenAge +
  "(?=$|[.!?,;](?!\\d)| e (?:quero|queria|gostaria|preciso|posso)\\b)");
const abbreviatedAge = new RegExp("\\b(?:" + ageStatement + "|" + ageSubject + ",? (?:de )?)" +
  minorAge + "(?:a(?=$|[.!?,;]| e )| anos? de idade\\b)");
const childAge = new RegExp("\\b" + ageSubject + " de " + minorAge + "(?=$|[.!?,;](?!\\d)| e )");
const infantAge = new RegExp("\\b" + ageSubject + ",? (?:tem |de |com |esta com )?(?:\\d{1,2}|um|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze) mes(?:es)?\\b(?! (?:de (?!idade)|desde |que |para |pra ))");
const durationAfterYears = /^ (?:de (?:experiencia|carreira|formad[oa]|trabalho|profissao|casamento|casad[oa]|pos[- ]?operatorio|operad[oa]|cirurgia|plastica|tratamento|protese|silicone)|que (?:eu )?(?:operei|me operei|fiz)|desde|com (?:a |essa |esta )?(?:protese|silicone))\b/;

function statesMinorAge(text) {
  const value = foldMarketingText(text).replace(/\bnao (?:sou|e) (?:mais )?(?:de )?menor(?: de idade)?\b/g, " ");
  if (/\b(?:sou (?:de )?menor|el[ae] e (?:de )?menor|menor de idade|menor de 18 anos|crianca|adolescente|infantil|pediatric[ao])\b/.test(value) ||
      /\b(?:tenho|tem|estou com|esta com) (?:quase|menos de) 18 anos\b/.test(value) ||
      /\b(?:nao (?:sou|e) maior de idade|(?:faco|faz|fara|farei|vou fazer|vai fazer|vou completar|vai completar|completo|completa) (?:18|dezoito)(?: anos)? (?:daqui a|em|no proximo))\b/.test(value) ||
      /\bbeb[êé]s?(?!\p{L})/iu.test(text) ||
      /\b(?:nenem|bebe de \w+ mes(?:es)?|(?:um|minha|meu|para o|para a|pro|pra) bebe)\b/.test(value) ||
      shortTeenAge.test(value) || abbreviatedAge.test(value) || infantAge.test(value) || childAge.test(value) ||
      /(?:^|[.!?,;]\s*|\bm26\w+-\w+\s+)(?:[0-9]|1[0-7])\s*anos?\s*(?:[.!?,;]|$)/.test(value)) return true;
  for (const match of value.matchAll(ageWithUnit)) {
    if (match[0].startsWith("tem ") && /\b(?:cirurgia|protese|implante|silicone|operei) $/.test(value.slice(0, match.index))) continue;
    if (!durationAfterYears.test(value.slice(match.index + match[0].length))) return true;
  }
  return false;
}

export function needsMinorReview(text, history = []) {
  if (statesMinorAge(text)) return true;
  return Array.isArray(history) && history.some(turn =>
    (["user", "patient"].includes(turn?.role) || ["patient", "paciente"].includes(turn?.source)) &&
    !["assistant", "system"].includes(turn?.role) &&
    !["bruna", "human", "equipe_humana", "human_team"].includes(turn?.source) &&
    !/^\[Transcrição incerta de áudio\]/i.test(turn?.text || "") && statesMinorAge(turn?.text));
}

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

// Stated worries limit proactive invitations, never authorize an answer or
// establish a diagnosis. Do not infer fear from a price or a body part.
export function expressedConcern(value) {
  const text = foldMarketingText(value);
  if (/\b(?:minha preocupacao e ficar (?:muito )?artificial|nao quero (?:ficar (?:muito )?artificial|perder (?:a |minha )?expressao)|(?:medo|receio) de (?:ficar (?:muito )?artificial|(?:mudar|perder) (?:a |minha )?expressao|parecer outra pessoa))\b/.test(text)) return "expression";
  if (/\b(?:medo|receio|preocupad[ao]|me preocupa)\b[^.!?]{0,40}\bcicatriz(?:es)?\b/.test(text)) return "scar";
  if (/\b(?:medo|receio|insegur[ao]|preocupad[ao]|me preocupa)\b/.test(text)) return "concern";
  return "";
}

const priceBeforeBooking = /\b(?:(?:antes|primeiro),? (?:eu )?(?:(?:preciso|quero|queria|gostaria de) )?(?:saber|ver|entender)|(?:preciso|quero|queria|gostaria de) (?:saber|ver|entender) (?:antes|primeiro)|antes de (?:eu )?(?:marcar|agendar))\b[^.!?]{0,80}\b(?:quanto (?:custa|fica|sai)|precos?|valor(?:es)?|custo|orcamento)\b/;

// This only suppresses unsolicited invitations. A price question still gets
// its answer and an explicit request to book follows the appointment owner.
function researching(value) {
  const text = foldMarketingText(value);
  return /\b(?:estou|to) (?:(?:so|apenas|somente|ainda) )?(?:pesquisando|comparando|me planejando|me programando)\b/.test(text) ||
    /(?<!\bnao )\b(?:estou|to) (?:(?:so|apenas|somente) olhando|vendo com calma|cotando)(?=$|[,.!?;])/.test(text) ||
    /(?<!\bnao )\b(?:estou|to) (?:ainda )?(?:juntando dinheiro|fazendo uma pesquisa de precos?)\b/.test(text) ||
    /\bnao sei se (?:quero|vou) (?:operar|fazer (?:a|uma) cirurgia)\b/.test(text) ||
    priceBeforeBooking.test(text) ||
    /\b(?:so|apenas|somente) (?:(?:quero|queria|preciso|gostaria de) )?(?:pesquisando|comparando|saber|entender|informacoes|(?:os? )?(?:valor(?:es)?|precos?)|(?:(?:pra|para) (?:eu )?)?(?:ter uma (?:ideia|nocao)|me programar|me planejar|me organizar))\b/.test(text) ||
    /(?<!\bnao (?:quero |queria )?)\b(?:(?:so|apenas|somente) (?:(?:quero|queria) )?|(?:quero|queria) (?:so|apenas|somente) )uma (?:estimativa|ideia|nocao)(?=$|[,.!?;]| (?:de|do) (?:valor(?:es)?|precos?|custos?)\b)/.test(text) ||
    /\b(?:quero|queria|preciso) (?:so|apenas|somente) (?:saber|entender|uma informacao|informacoes)\b/.test(text) ||
    /(?<!\bnao )\b(?:vou|preciso|quero|tenho que) (?:antes |primeiro )?(?:conversar|falar|decidir|ver) com (?:o |a )?(?:meu (?:marido|esposo|companheiro|pai|filho)|minha (?:esposa|companheira|familia|mae|filha))\b/.test(text);
}

export function wantsInformationOnly(currentText, recentConversation = []) {
  if (researching(currentText)) return true;
  if (!Array.isArray(recentConversation)) return false;
  return recentConversation.slice(-16).some(turn => {
    if (turn?.role === "assistant" || turn?.direction === "OUT" ||
        ["bruna", "human", "human_team", "equipe_humana", "clinica_autoria_desconhecida"].includes(turn?.source)) return false;
    return researching(turn?.text);
  });
}

// Remove only a locally negated or conditional scheduling phrase. Keep other clauses (including
// a positive request after "mas") so a refusal is neither consent nor a global veto.
export function withoutNegatedSchedulingMentions(value) {
  const unconditioned = String(value || "").replace(
    /\b(?:quero|queria|gostaria de) (?:agendar|marcar) (?:uma |a )?(?:consulta|avalia[cç][aã]o)\b/gi,
    (match, offset, original) => {
      const tail = foldMarketingText(original.slice(offset + match.length))
        .replace(/^[,.!; ]*(?:(?:mas|so que|porem)[, ]+)?(?:eu )?/, "");
      return tail.search(priceBeforeBooking) === 0 ? "" : match;
    });
  const withoutSearchRefusal = unconditioned.replace(
    /\bn[aã]o\s+(?:(?:me|nos)\s+)?(?:procure|busque|consulte|pesquise|confira|verifique|mande|envie|ofere[cç]a)\s+(?:(?:os?|as?)\s+)?(?:op[cç][oõ]es\s+de\s+)?(?:hor[aá]rios?|datas?|disponibilidade)\b/gi, "");
  return withoutSearchRefusal.replace(/\b(?:n[aã]o\s+(?:desejo|desejamos|quero|quer|queremos|pretendo|pretende|vou|vamos|posso|podemos|preciso|precisa|precisamos|penso\s+em|(?:estou|t[oô])\s+(?:querendo|pensando\s+em))|prefiro\s+n[aã]o|sem(?:\s+(?:precisar|necessidade|inten[cç][aã]o)\s+de)?)\s+(?:(?:ver|verificar|consultar|conferir|escolher)\s+(?:(?:as?|os?)\s+)?(?:op[cç][oõ]es\s+de\s+)?(?:hor[aá]rios?|disponibilidade)|(?:reagendar|remarcar|agendar|marcar)(?:\s+(?:a|uma|minha)\s+(?:consulta|avalia[cç][aã]o))?|hor[aá]rios?|agendamento)(?:\s+(?:agora|ainda|por\s+enquanto|no\s+momento))?/gi,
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

// Scope the refusal to the amount and its object. Removing the whole sentence
// would lose "não me mandem o preço da cirurgia, quanto custa a consulta?".
const priceRefusal = /(?:nao\s+(?:(?:quero|preciso|desejo|gostaria(?:\s+de)?)(?:\s+(?:saber|receber|ver|conhecer|entender))?|(?:me\s+)?(?:manda|mandem?|envia|enviem?|passa|passem?|informa|informem?)|pedi|(?=o\s+|os\s+))|prefiro\s+nao\s+(?:saber|receber|ver)|sem(?:\s+interesse\s+em)?(?!\s+custos?\b))/;
const declinedAmount = /(?:(?:o|os|a|as|um|uma|sobre|de|dos|das)\s+){0,2}(?:(?:saber\s+)?a\s+partir\s+de\s+quanto(?=\s*(?:[?!.]|$))|faixas?(?:\s+de\s+(?:precos?|valor(?:es)?))?|precos?|custos?|valor(?:es)?|orcamentos?|quanto\s+(?:custa|fica|sai|e))/;
const declinedObject = /(?:\s+(?:da|do|de|a|o|uma|um)\s+(?:cirurgia|procedimento|consulta|teleconsulta|avaliacao|otoplastia|blefaroplastia|rinoplastia|mastopexia|abdominoplastia|mamoplastia|cervicoplastia|(?:mini)?lifting(?:\s+(?:cervical|facial))?|lipo(?:aspiracao)?(?:\s+de\s+papada)?))?/;
const declinedPrice = new RegExp("\\b" + priceRefusal.source + "\\s*" + declinedAmount.source + declinedObject.source + "\\b","gi");

function priceRequestText(text) {
  const value = String(text || "").normalize("NFD").replace(/\p{M}/gu, "").replace(/\ba todo custo\b/gi, "");
  // A refusal separates clauses. A leftover procedure must not become
  // the second subject of an earlier consultation price question.
  const active = value.replace(declinedPrice, "\n");
  // "Não quero o valor da cirurgia, só o da consulta" still asks the fee.
  if (active === value) return active;
  return active.replace(/\b(?:so|apenas|somente|e sim) (?:o )?da (consulta|avaliacao|teleconsulta)\b/gi, "valor da $1");
}

export function declinesPriceWithoutNewRequest(text) {
  const value = foldMarketingText(text);
  if (!value.match(declinedPrice)) return false;
  return !priceRequestText(value)
    .replace(/^(?:a )?lipo de papada(?: isolada)?[\s,.:!?]*$/, "")
    .replace(/\b(?:eu|por favor|por gentileza|obrigad[oa]|agora|por enquanto|no momento|oi|ola|bom dia|boa tarde|boa noite)\b/g, "")
    .replace(/[\s.,!?]+/g, "");
}

export function hasDeclinedPrice(text) {
  return Boolean(foldMarketingText(text).match(declinedPrice));
}
const CONSULTATION_COST_PATTERN = new RegExp(
  `(?:${PRICE_AMOUNT_PATTERN.source}|\\b(?:tem\\s+custo|cobr(?:a|am|ado|ada|ados|adas|ar))\\b).{0,45}\\b(?:consulta|teleconsulta|avalia[cç][aã]o)\\b|` +
  `\\b(?:consulta|teleconsulta|avalia[cç][aã]o)\\b.{0,45}(?:${PRICE_AMOUNT_PATTERN.source}|\\b(?:tem\\s+custo|cobr(?:a|am|ado|ada|ados|adas|ar))\\b)`, "i");

export const PRICE_SUBJECT_QUESTION = "Você quer saber o valor da consulta, da cirurgia ou dos dois?";
const BOOKING_COST_QUESTION = "Você quer saber o valor da consulta ou se é preciso pagar algo para reservar o horário?";
export const BOOKING_PAYMENT_REQUEST = "É preciso pagar algo para reservar um horário?";

const bookingVerb = "(?:pra|para) (?:agendar|marcar|reservar)(?: (?:a |uma |um |o )?(?:consulta|avaliacao|horario))?";
const bookingFee = "(?:quanto (?:e|custa|fica|sai)|(?:qual (?:e )?)?(?:o )?(?:valor|preco|custo))";
const bookingCost = new RegExp("\\b(?:" + bookingFee + " " + bookingVerb + "|" + bookingVerb + "[, ]+" + bookingFee + ")\\b");

// Asking what it costs to book need not mean either a consultation fee or a
// deposit. Only a standalone question qualifies. Keep independent requests.
export function asksCostToBook(text) {
  const question = foldMarketingText(text)
    .replace(/^(?:oi|ola|bom dia|boa tarde|boa noite)[,! .]+/, "")
    .replace(/^(?:e |(?:eu )?(?:quero|queria|gostaria de) saber )/, "")
    .replace(/[?!., ]+$/, "").replace(/[, ]+(?:por favor|por gentileza|pfvr)$/, "");
  return question.match(bookingCost)?.[0] === question;
}

// A second question, specific deposit or different service cannot be settled
// by the single clarification or by a range inherited from an earlier turn.
export function needsBookingPaymentReview(text) {
  const value = foldMarketingText(text);
  if (asksCostToBook(value)) return false;
  const reserve = /\b(?:taxa (?:de|para) (?:reserva|agendamento)|(?:agendamento|reserva) (?:e |sera )?(?:pag[oa]|cobrad[oa])|(?:esse|este|o) valor (?:e |seria )?(?:pra|para) (?:marcar|agendar|reservar))\b/;
  const advance = /\b(?:pagar|dar|deixar|depositar|cobram?|pedem|precisa de) (?:algum |um |o |uma |a )?(?:sinal|adiantamento|deposito|entrada|taxa de reserva)\b|\b(?:adiantar|antecipar) (?:algum |um |o )?(?:valor|pagamento)\b/;
  const beforeBooking = /\b(?:pagar|adiantar|depositar|antecipar) (?:algo |alguma coisa |quanto |antes |adiantado |um valor )?(?:para|pra|de) (?:reservar|agendar|marcar|garantir o horario)\b/;
  const depositAmount = /\b(?:valor|preco|custo|quanto (?:custa|fica|e|sai)) (?:da |de |do |a |o )?(?:sinal|entrada|deposito|adiantamento|reserva|agendamento)\b|\b(?:sinal|entrada|deposito|adiantamento|taxa de reserva)\b.{0,26}\b(?:quanto|valor|preco|custo)\b/;
  return bookingCost.test(value) || reserve.test(value) || advance.test(value) ||
    beforeBooking.test(value) || depositAmount.test(value) || /\bse precisar pagar[, ]+qual (?:o )?valor\b/.test(value);
}

export function priceSubjectQuestion(text) {
  return asksCostToBook(text) ? BOOKING_COST_QUESTION : PRICE_SUBJECT_QUESTION;
}

// A payment being reported or reconciled is an administrative matter. This
// recognizes the person's account, never a receipt, settlement or permission.
export function reportsPersonalPayment(text) {
  const value = foldMarketingText(text)
    .replace(/\b(?:nunca|jamais) (?:tinha )?(?:paguei|fiz|efetuei|realizei|transferi)\b/g, "");
  if (/\b(?:link (?:de|do|para) (?:o )?(?:pagamento|pagar|pix)|(?:pix|pagamento|deposito|transferencia) (?:ja )?(?:foi |esta )?confirmad[oa]|(?:estou |to )?(?:enviando|mandando|encaminhando) (?:o |meu )?comprovante|comprovante (?:em anexo|anexado|d[oe] (?:pagamento|pix|deposito|transferencia)))\b/.test(value) ||
      /\b(?:paguei|pagamos|depositei|transferi)(?=$|[,!?.])/.test(value) ||
      /^(?:(?:oi|ola|bom dia|boa tarde|boa noite)[!,. ]+)?(?:meu |o )?comprovante[.! ]*$/.test(value) ||
      /\b(?:vou|vamos|consegui|tentei|tentamos|nao consegui|nao consigo) (?:tentar )?(?:fazer |efetuar |realizar )?(?:o pagamento (?:no valor|do restante|integral|combinado)|pagar (?:o restante|o valor|a parcela|o total))\b/.test(value)) return true;
  return /\b(?:pix|pagamento|transferencia|deposito|valor|consulta|sinal) (?:ja )?(?:foi |esta )?(?:feit[oa]|efetuad[oa]|realizad[oa]|pag[oa]|transferid[oa])\b/.test(value) ||
    /\b(?:ja (?:tinha |havia |foi )?pag[oa]|(?:pagou|pagaram|recebeu|receberam|foi pago) (?:esse |este |o |a |um )?(?:valor|sinal|consulta|pix|deposito|entrada))\b/.test(value) ||
    /\b(?:fiz|fizemos|efetuei|realizei|enviei|mandei|receberam|recebeu|caiu|consta) (?:o |um |meu |esse )?(?:pix|pagamento|deposito|comprovante)\b/.test(value) ||
    /\b(?:paguei|pagamos|transferi|depositei) (?:hoje|ontem|agora|(?:a |o |esse |essa |um |uma |pelo |por |via |no )?(?:valor|consulta|avaliacao|cirurgia|pix|sinal|entrada|parcela|restante|total|boleto|cartao|(?:r\$\s*)?\d+))\b/.test(value) ||
    /\b(?:ja paguei|valor que (?:eu )?(?:ja )?paguei|(?:segue|anexei|mandei|enviei) (?:aqui )?(?:o |meu )?comprovante|(?:vou|vamos) (?:fazer |efetuar |realizar )?o pagamento (?:no valor|integral|combinado|do restante))\b/.test(value);
}

// A short update about an attempted payment is for the team. It is never
// proof of settlement. Do not carry the context across intervening turns.
export function followsPaymentAttempt(text, history = []) {
  const current = foldMarketingText(text);
  if (!/^(?:(?:agora|ja) )?(?:consegui|deu certo|nao consegui|nao deu certo)(?:[,! .]+(?:rs+|rsrs|kk+|obrigad[oa]))?[.! ]*$/.test(current)) return false;
  const fromPatient = turn => ["user","patient","paciente"].includes(turn?.role) ||
    ["patient","paciente"].includes(turn?.source) || turn?.direction === "IN";
  const tail = history.at(-1);
  const previous = fromPatient(tail) && foldMarketingText(tail.text) === current ? history.at(-2) : tail;
  return fromPatient(previous) && reportsPersonalPayment(previous.text);
}

// Identifying the subject of a question never selects a slot. Strip only
// conversational framing, leaving negation, additional questions and changes
// of beneficiary intact so that an incomplete match cannot authorize a price.
function selectedPriceSubject(text) {
  const picked = foldMarketingText(text)
    .replace(/[.!?, ]+$/, "")
    .replace(/[, ]+(?:por favor|por gentileza|obrigad[ao]|pfvr?)$/, "")
    .replace(/^(?:eu )?(?:quero saber|queria saber|gostaria de saber|quero) /, "")
    .replace(/^(?:primeiro|por enquanto)[, ]+|[, ]+(?:primeiro|por enquanto)$/g, "")
    .replace(/^(?:so|apenas|somente) /, "")
    .replace(/^(?:o )?(?:valor |preco )?d?a /, "");
  if (/^(?:consulta|avaliacao)$/.test(picked)) return "consultation";
  if (/^(?:cirurgia|operacao)$/.test(picked)) return "surgery";
  if (/^(?:reserva(?: do horario)?|(?:o |do )?(?:agendamento|sinal|adiantamento|deposito|pagamento antecipado))$/.test(picked)) return "deposit";
  if (/^(?:consulta e (?:o )?(?:sinal|deposito)|(?:o )?(?:sinal|deposito) e (?:a )?consulta)$/.test(picked)) return "consultation_and_deposit";
  if (/^(?:os (?:dois|2)|ambos|as (?:duas|2)|ambas)$/.test(picked)) return "both";
  if (/^(?:consulta e (?:o )?(?:d?a )?cirurgia|cirurgia e (?:o )?(?:d?a )?consulta)$/.test(picked)) return "consultation_and_surgery";
  return "";
}

export function isEvaluationSelection(text) {
  const value = foldMarketingText(text);
  return /\bavaliacao\b/.test(value) && !/\bquero (?!saber\b)/.test(value) &&
    selectedPriceSubject(value) === "consultation";
}

export function priceChoiceRequest(text, history = []) {
  const fold = value => String(value || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  const request = fold(text);
  const barePrice = /^(?:pode (?:me )?(?:dizer|informar|passar) (?:o )?(?:preco|valor)|qual (?:a )?faixa de (?:preco|valor)(?:es)?)[?!. ]*$/.test(request) || /^(?:e\s+)?(?:(?:qual\s+(?:(?:e|seria)\s+)?)?(?:(?:o|os|esse|esses)\s+)?(?:valor(?:es)?|precos?|custo|orcamento)|quanto\s+(?:custa|fica|sai|e))(?:[, ]+por favor)?[?!. ]*$/.test(request);
  // A missing turn (including untranscribed media) interrupts the choice.
  // The ledger can already include the current patient's message.
  const patient = turn => ["user","patient"].includes(turn?.role) || ["paciente","patient"].includes(turn?.source) || turn?.direction === "IN";
  const tail = history.at(-1);
  const index = patient(tail) && request && fold(tail?.text) === request ? -2 : -1;
  const last = history.at(index);
  if (!last?.text || patient(last) || last.professional === "daniel" ||
      !(last.role === "assistant" || ["bruna", "human", "equipe_humana", "human_team"].includes(last.source))) return "";
  const prior = fold(last.text);
  const booking = prior === fold(BOOKING_COST_QUESTION);
  if (booking || prior === fold(PRICE_SUBJECT_QUESTION) || prior === "voce quer saber o valor da consulta ou da cirurgia?") {
    const picked = selectedPriceSubject(request);
    const beforeQuestion = history.slice(0, index);
    if (asksCostToBook(beforeQuestion.at(-1)?.text)) beforeQuestion.pop();
    const modality = latestConsultationModality("Qual o valor da consulta?", beforeQuestion);
    const fee = modality === "remote" ? "Qual o valor da consulta online?" : "Qual o valor da consulta?";
    if (picked === "consultation") return fee;
    if (booking && picked === "deposit") return BOOKING_PAYMENT_REQUEST;
    if (booking && ["both","consultation_and_deposit"].includes(picked)) return fee + " " + BOOKING_PAYMENT_REQUEST;
    if (!booking && picked === "surgery") return "Qual o valor da cirurgia?";
    if (!booking && ["both","consultation_and_surgery"].includes(picked)) return fee + " Qual o valor da cirurgia?";
    return "";
  }
  // After a consultation quote or slot menu, a generic request for a
  // price does not identify the service even if surgery was mentioned earlier.
  const wantsPriceOnly = /^(?:eu )?(?:queria|quero|gostaria de) (?:so )?saber (?:o )?(?:valor|preco)[?!. ]*$/.test(request);
  if ((barePrice || wantsPriceOnly) &&
      /(?:horarios para a consulta|consulta (?:custa|fica em|e de) r\$\s*500\b)/.test(prior) &&
      !/\b(?:cirurgia|orcamento|mil|retorno|daniel)\b/.test(prior)) return PRICE_SUBJECT_QUESTION;
  if (!barePrice && !wantsPriceOnly) return "";
  // A generic invitation about otoplasty leaves the price subject unresolved.
  const previous = fold(last.text);
  if (/na avaliacao.*a dra\. amanda ouve.*o que gostaria de esclarecer\?$/.test(previous)) return PRICE_SUBJECT_QUESTION;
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
    return latestConsultationModality(offer) === "remote" ? "Qual o valor da consulta online?" : "Qual o valor da consulta?";
  }
  if (!/\bou\b/.test(offer) && !/\b(?:podemos falar|posso (?:explicar|falar|informar)|quer saber)\b/.test(offer)) return "";
  const consultation = part => /\b(?:consulta|avaliacao|teleconsulta)\b/.test(part);
  const surgery = part => /\b(?:cirurgia|procedimento|lifting|otoplastia|blefaroplastia|lipo|mastopexia|abdominoplastia)\b/.test(part);
  return options.some(part => consultation(part) && !surgery(part)) &&
    options.some(part => surgery(part) && !consultation(part)) ? PRICE_SUBJECT_QUESTION : "";
}

// A starting-price question is new evidence only for a standalone request.
// Do not promote a time question, a refusal or a combined procedure to a quote.
export function asksPapadaStartingPrice(text) {
  const question = foldMarketingText(text).replace(/^(?:ola|oi|bom dia|boa tarde|boa noite)[!,.\s]+/, "");
  return /^(?:as? )?lipo de papada(?: isolada)?,? (?:(?:e|sao|voces fazem) )?a partir de quanto[.!?]*$/.test(question);
}

// Inspect the whole unanswered block, not an arbitrary old campaign in CRM.
// Only the person's addition can describe the concern or change the scope.
// These signals cannot authorize a price, diagnosis, booking or contact.
function liftingOrigin(value) {
  const folded = foldMarketingText(value);
  const ad = /^(?:ola[!,.\s]+)?quero saber sobre lifting (facial|cervical) com a dra\.? amanda(?:[.!\s]+|$)/.exec(folded);
  const site = !ad && /^ola[!,.\s]+tenho interesse em lifting (facial|cervical) com a dra\.? amanda e gostaria de entender melhor como funciona a avaliacao(?:[.!\s]+|$)/.exec(folded);
  const prefix = ad || site;
  if (!prefix) return null;
  const addition = folded.slice(prefix[0].length)
    .replace(/^(?:ref\.?\s*:?\s*(?:m26|g26|site-)[\w-]+[.!\s]*)?(?:jid:\s*j1_[\w-]+[.!\s]*)?/, "");
  return {procedure:"lifting_" + prefix[1], ad:Boolean(ad), addition};
}

export function liftingOpeningDetails(text, recentConversation = []) {
  let origin = liftingOrigin(text);
  if (!origin) {
    // Allow one intervening Bruna greeting. Never search older campaigns or
    // treat a team message, another topic or an old symptom as the request.
    const last = recentConversation?.at(-1);
    const prior = recentConversation?.at(-2);
    if (last?.role !== "assistant" || last.source !== "bruna" || !["user", "patient"].includes(prior?.role)) return null;
    origin = liftingOrigin(prior.text);
    if (!origin || origin.addition || detectNamedProcedure(last.text)?.key !== origin.procedure) return null;
    origin.addition = foldMarketingText(text);
  }
  const {procedure, ad} = origin;
  const own = origin.addition.replace(/[,!?.\s]+/g, " ").trim();
  const named = detectNamedProcedure(own);
  const chin = /\b(?:papada|(?:abaixo|embaixo|debaixo) do queixo|queixo duplo)\b/.test(own);
  const neck = /\bpescoco\b/.test(own);
  const face = /\b(?:rosto|face)\b/.test(own);
  const otherRegion = /\b(?:olhos?|palpebras?|nariz|orelhas?|mamas?|seios?|barriga|abdomen)\b/.test(own);
  const declined = /\b(?:nao (?:e|quero|pretendo|tenho interesse (?:em|no))|sem) (?:fazer )?(?:o |uma )?(?:lifting|cirurgia|(?:me )?operar)\b/.test(own) ||
    /\b(?:nao (?:quero|desejo) (?:nada|algo|(?:um )?procedimento) invasivo|(?:prefiro|quero|busco) (?:algo|(?:um )?procedimento) nao (?:invasivo|cirurgico))\b/.test(own);
  const corrected = /\bnao (?:e|tenho|quero|me incomoda) (?:flacidez |tratar )?(?:n?[ao] |minha |meu )?(?:papada|pescoco|queixo|rosto)\b/.test(own);
  const narrowed = /\b(?:so|apenas|somente|exclusivamente|na verdade|em vez disso|(?:valor|preco) (?:da|do|para)|(?:e |seria )?(?:pra|para)) (?:quero |me interessa |me incomoda )?(?:(?:a|o|na|no|da|do|minha|meu|regiao|de) )*(?:papada|pescoco|(?:abaixo|embaixo|debaixo) do queixo|queixo duplo)\b/.test(own) ||
    /\b(?:papada|pescoco) (?:apenas|somente|isolad[oa])\b/.test(own);
  const conflict = Boolean(declined || corrected || narrowed || otherRegion || (face && (neck || chin || procedure === "lifting_cervical")) ||
    (named && named.key !== procedure) || hasUnresolvedNamedProcedure(own) || /\bmini ?lifting\b/.test(own));
  const looseSkin = /\b(?:flacidez|flacid[ao]s?|pele (?:solta|caida|sobrando)|sobra de pele)\b/.test(own);
  const region = chin ? (own.includes("papada") ? "na papada" : "abaixo do queixo") : neck ? "no pescoço" : "";
  return {procedure, ad, conflict, region, looseSkin, expression:expressedConcern(own)==="expression"};
}

export function needsPapadaStartingPriceReview(text) {
  const value = foldMarketingText(text);
  if (!/\blipo(?:aspiracao)? (?:de )?papada\b/.test(value) ||
      !/\ba partir de quanto(?=\s*(?:[?!.]|$))/.test(value)) return false;
  // The outbound gate may see the website button and the next message together.
  // Ignore only that exact same-topic button, keeping the patient's entire text.
  const raw = String(text || "").trim();
  const addition = siteQuestionAddition(raw);
  const sameTopic = addition && faceQuestionTopic(raw.slice(0, -addition.length)) === "lipo de papada";
  return !asksPapadaStartingPrice(sameTopic ? addition : raw);
}

export function isPriceAmountInquiry(text) {
  const value = priceRequestText(text);
  return PRICE_AMOUNT_PATTERN.test(value) || asksPapadaStartingPrice(text) ||
    /\b(?:(?:a\s*partir\s+de|sai por|custa|gira em torno de|comeca em)\s+(?:quanto|qto|qnt)|quanto ta|(?:qto|qnt)\s+(?:custa|fica|sai))\b(?!\s+(?:tempo|dias?|meses?|anos?|horas?|semanas?|prazo|internad|afastad))/i.test(value);
}

// A conditional offer of a photo is not a request for an individual quote.
export function offersOptionalPhoto(text) {
  const lines = String(text || "").trim().split(/\n/);
  // The last line can be a separate gallery request. Preserve an adjacent
  // voluntary offer without treating a request for diagnosis as permission.
  const last = foldMarketingText(lines.at(-1));
  const gallery = /^(?:e )?(?:tem|voces tem|posso ver|queria ver|quero ver) (?:fotos? de )?antes e depois[?!. ]*$/.test(last);
  const line = foldMarketingText(lines.at(gallery ? -2 : -1))
    .replace(/[.,!?]+/g, " ").replace(/\s+/g, " ").trim();
  const offer = /^(?:caso|se) (?:precise|precisar|for necessario) (?:de )?(.+)$/.exec(line)?.[1];
  if (!offer) return false;
  return /^(?:uma |a |minha )?fotos? (?:eu )?(?:disponibilizo|posso disponibilizar|posso enviar|posso mandar|envio|mando)$/.test(offer) ||
    /^(?:eu )?(?:posso enviar|posso mandar|posso disponibilizar|envio|mando) (?:uma |a |minha )?fotos?$/.test(offer);
}

// Ignore only the standalone ad line and standalone greetings when checking
// for additional questions. Keep the original block for routing and safety.
export function cervicalPhotoPriceQuestions(text) {
  const lines = String(text).split(/\n+/);
  const origin = liftingOrigin(lines[0]);
  if (origin?.ad && origin.procedure === "lifting_cervical" && !origin.addition &&
      lines.slice(1).some(isPriceAmountInquiry)) lines.shift();
  return lines.filter(line => !/^(?:(?:oi|ola|bom dia|boa tarde|boa noite)[!,?.\s]*)+$/.test(foldMarketingText(line))).join("\n");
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

const surgeryWord = /\b(?:cirurgia|lifting|cervicoplastia|otoplastia|blefaroplastia|rinoplastia|mastopexia|abdominoplastia|lipo(?:aspiracao)?\s+(?:de\s+)?papada|lipoaspiracao|ninfoplastia|mamoplastia|minilifting|procedimento)\b/;
// A visit mentioned elsewhere does not change the subject of an explicit
// surgical price question. Keep two prices separate if both were requested.
const namedSurgicalPrice = new RegExp(
  String.raw`\b(?:quanto (?:custa|fica|sai|e) (?:[oa] |um[a]? )?|(?:valor(?:es)?|precos?|custo|orcamento|estimativa) (?:d[ao] |de (?:um[a]? )?))` +
  surgeryWord.source, "i",
);
const sharedConsultationFee = /\b(?:e|ou) (?:tambem )?(?:o |a )?(?:da |de )?(?:consulta|avaliacao|teleconsulta)\b|\b(?:consulta|avaliacao|teleconsulta)(?: presencial| online)? (?:custa|tem custo|e cobr[a-z]+|e paga|quanto (?:custa|fica|sai))\b/i;

// A CTA about the first consultation supplies the subject only for a bare fee question.
function asksFirstVisitFee(text) {
  const value = foldMarketingText(text).replace(/\b(?:ref\.?\s*:?\s*site-[\w-]+|jid\s*:\s*[\w-]+)/g,"").trim();
  return /^ola[!. ]+gostaria de tirar uma duvida com a equipe sobre a primeira consulta com a dra\.? amanda[.! ]+(?:e )?(?:quanto custa|quanto fica|qual (?:e )?o (?:preco|valor))[?!. ]*$/.test(value);
}

export function careOrImageConsentQuestion(text) {
  const value = foldMarketingText(text);
  if (/\b(?:consulta (?:de |do |para )?(?:retorno|pos[ -]?operatori[oa])|(?:valor|preco|custa|pagar|cobram?)[^?!.]{0,30}\b(?:o |do |pelo )?retorno\b|(?:ja fiz a cirurgia|ja operei|fui operad[oa])[^?!.]{0,60}\bcom a dra\.? amanda\b)/.test(value)) return true;
  const photos = /\b(?:fotos?|imagens?|antes\s*(?:e|\/|x|&|-)\s*(?:(?:o|do|de)\s+)?depois)\b/.test(value);
  if (photos && /\b(?:obrigad[oa] a|tenho (?:que|de) (?:tirar|mostrar|publicar|postar)|autoriz(?:o|ar|acao)|publicam|postam|expor|divulga(?:r|m)|direito de imagem)\b/.test(value)) return true;
  return /\bantes\s*(?:e|\/|x|&|-)\s*depois\b/.test(value) &&
    /\b(?:tenho (?:a )?cirurgia marcada|operei|operad[oa]|ontem|ja fiz|fiz (?:a |uma )?(?:cirurgia|mastopexia|lifting)|pos[ -]?operatorio|devo (?:parar|suspender)|minha cirurgia)\b/.test(value);
}

export function isConsultationCostInquiry(text) {
  if (asksFirstVisitFee(text)) return true;
  const value = priceRequestText(text)
    .replace(/\be r\$\s*\d+(?:[.,]\d+)? (?:a |uma )?(consulta|avaliacao)\b/gi, "valor da $1")
    .replace(/\b(consulta|avaliacao|teleconsulta)\s+(?:e|fica|custa|sai)\s+(?:r\$\s*)?\d+(?:[.,]\d+)?\s*(?:reais)?\s*[,?]?\s*(?:certo|ne|confere|\?)/gi, "valor da $1")
    // Asking to obtain an estimate through a consultation does not ask its fee.
    .replace(/\borcamento\s+(?:por|via|com|durante)\s+(?:(?:a|uma)\s+)?(?:teleconsulta|consulta|avaliacao)\b/gi, "");
  // A visit can be the timing of an estimate, rather than the item being priced.
  // Keep an independent explicit fee question in the same message.
  if (/\b(?:valor|preco|custo|orcamento)\s+(?:da|de uma|de|do)\s+(?:consulta|avaliacao|teleconsulta)\b|\bquanto custa (?:a |uma )?(?:consulta|avaliacao|teleconsulta)\b/i.test(value)) return true;
  if (namedSurgicalPrice.test(value) && !sharedConsultationFee.test(value)) return false;
  const subject = value
    .replace(/\b(?:orcamento|valor|preco)(?: final| definitivo| exato)? depende (?:da|de uma) (?:consulta|avaliacao)\b/gi, "")
    .replace(/\b(?:antes de |depois de )(?:agendar|marcar|passar|ir|fazer)\s+(?:pela |na |a |uma )?(?:consulta|avaliacao)\b/gi, "")
    .replace(/\b(?:passar|passando|ir)\s+(?:pela |na )(?:consulta|avaliacao)\s+(?=(?:para|pra)\s+(?:saber|ter|conhecer|descobrir))/gi, "")
    .replace(/\b(?:na|apos a|durante a|depois da|antes da|com a)\s+(?:consulta|avaliacao)\s+(?=(?:para |pra |que |eu |consigo |vou |posso |da |saber|ter |descobrir|conhecer))/gi, "");
  return CONSULTATION_COST_PATTERN.test(subject);
}

const CONSULTATION_MODALITY_MENTION = /\b(?:online|on-line|teleconsulta|videochamada|videoconsulta|presencial|remot[oa]|a distancia|por video|chamada de video|videoconferencia|virtual)\b/;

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
      if (/\b(?:pagamento|pagar|pago|pix|cartao|boleto)\b/.test(clause)) continue;
      // “Agendar online” identifies a channel. “Agendar uma consulta
      // online” identifies the visit itself.
      if (/\b(?:agend\w*|marc\w*|reserv\w*)\b/.test(clause) &&
          !/\b(?:teleconsulta|videoconsulta)\b/.test(mention[0]) &&
          !/\b(?:consulta|avaliacao|atendimento)\s*$/.test(before)) continue;
      if (/\bpresencial\b/.test(clause) && (consultationSubject || /\b(?:prefiro|quero)\b/.test(clause))) modes.add('presencial');
      if (/\b(?:teleconsulta|videoconsulta)\b/.test(clause) ||
          (consultationSubject && /\b(?:online|on-line|videochamada|remot[oa]|a distancia|por video|chamada de video|videoconferencia|virtual)\b/.test(clause))) modes.add('remote');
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
export function asksPostoperativeStay(text) {
  const value = foldMarketingText(text);
  return /\b(?:quantos dias|quanto tempo|permanencia)\b/.test(value) && /\b(?:ficar|permanencia|permanecer)\b/.test(value) && /\b(?:sao paulo|sp)\b/.test(value) && /cirurgia/.test(value);
}

export function consultationQuestionTopics(text) {
  const value = String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const active = priceRequestText(value).split(/[\n.!?;]+/).map(part => part.trim()).filter(Boolean);
  const both = /\bonline\b/.test(value) && /\bpresencial\b/.test(value) && /\b(?:valor|preco) das duas\b/.test(value);
  // Only a bare second subject inherits the preceding price question.
  // "E a lipo de papada é segura?" asks something else.
  const continuesPrice = (i) => i > 0 && isPriceAmountInquiry(active[i - 1]) && !hasDeclinedPrice(value);
  const consultationPrice = active.some(isConsultationCostInquiry) || asksFirstVisitFee(text) || both ||
    active.some((c, i) => /^e\s+(?:(?:a|da|o da|o valor da)\s+)?(?:consulta|avaliacao)(?:\s+(?:online|presencial))?$/.test(c) &&
      continuesPrice(i) && surgeryWord.test(active[i - 1])) ||
    /\bquanto custa (?:a consulta )?online\b/.test(value);
  const surgeryPrice = active.some((c, i) => {
    if (!surgeryWord.test(c)) return false;
    if (!isPriceAmountInquiry(c)) return consultationPrice && continuesPrice(i) && isConsultationCostInquiry(active[i - 1]) &&
      /^e\s+(?:[oa]|(?:o\s+)?d[oa])\s+(?:lifting(?: facial| cervical)?|cervicoplastia|otoplastia|cirurgia|blefaroplastia|lipo(?:aspiracao)?\s+(?:de\s+)?papada(?: isolada)?)$/.test(c);
    if (!isConsultationCostInquiry(c)) return true;
    // A shared price question: "preço da consulta e do lifting", in either order.
    return /\b(?:consulta|teleconsulta|avaliacao)\s*(?:(?:presencial|online)\s*)?(?:,|e|ou)\s*(?:(?:tambem|d[oa]|[oa])\s+)*(?:cirurgia|lifting|cervicoplastia|otoplastia|blefaroplastia|rinoplastia|minilifting|lipo(?:aspiracao)?\s+(?:de\s+)?papada)\b/.test(c) ||
      /\b(?:cirurgia|lifting(?: facial| cervical)?|cervicoplastia|otoplastia|blefaroplastia|rinoplastia|minilifting|lipo(?:aspiracao)?\s+(?:de\s+)?papada)\s*(?:,|e|ou)\s*(?:d[ae]|a|da minha)?\s*(?:consulta|avaliacao)\b/.test(c) ||
      /\b(?:e|tambem)\s+(?:qual\s+(?:e\s+)?(?:o\s+)?|quanto\s+|[oa]\s+)?(?:preco|valor|faixa|media|custa|fica)\b.{0,45}\b(?:cirurgia|lifting|cervicoplastia|otoplastia|blefaroplastia|rinoplastia|minilifting|lipo(?:aspiracao)?\s+(?:de\s+)?papada)\b/.test(c);
  });
  // A concrete request alongside a surgical price belongs to the same reply.
  // A date, a consultation mentioned in passing, or "before booking" is not it.
  const wantsVisit = surgeryPrice && namedSurgicalPrice.test(value) &&
    /(?:^|[.!?;,\n]\s*| e )(?:(?:eu )?(?:quero|queria|gostaria de) (?:agendar|marcar) (?:uma |a )?(?:consulta|avaliacao)|como (?:eu )?faco (?:para|pra) (?:agendar|marcar) (?:uma |a )?(?:consulta|avaliacao))\b/.test(value) &&
    !/\b(?:nao|sem|antes de|se|depois de|talvez|depende|ainda estou|remarcar|cancelar|retorno)\b/.test(value) &&
    !wantsInformationOnly(value);
  return [
    consultationPrice && 'price_consultation',
    surgeryPrice && 'price_surgery',
    wantsVisit && 'scheduling',
    value.endsWith(foldMarketingText(BOOKING_PAYMENT_REQUEST)) && 'payment_terms',
    (/\b(?:convenio|plano de saude|aceita(?:m)? (?:o |meu )?plano|bradesco|unimed|sulamerica|amil)\b/.test(value) ||
      (/\bnota fiscal\b/.test(value) && /\breembolso\b/.test(value))) && 'insurance',
    (both || /\b(?:quanto custa online|pode ser por video|quero online)\b/.test(value) || latestConsultationModality(value) === 'remote' || /\bconsultar de fora do brasil\b/.test(value)) && 'remote_consultation',
    both && 'both_modalities',
    /\b(?:onde fica\??$|onde fica\?|(?:queria |qual (?:e )?|e qual )?o endereco\b)/.test(value) && 'clinic_address',
    /\b(?:tem|ha|possui) estacionamento\b/.test(value) && 'parking',
    /\bmetro mais perto\b/.test(value) && 'transit',
    /\bformas de pagar a consulta\b/.test(value) && 'consultation_payment',
    /\b(?:tem nota|(?:emitem|fornecem|dao|inclui) nota fiscal)\b/.test(value) && !/\b(?:anterior|corrigir|segunda via|reenviar|cirurgia|hospital)\b/.test(value) && 'invoice',
    /\b(?:rosto|face) (?:e|\+) pescoco\b/.test(value) && /\b(?:combo|juntos|faixa|media|estimativa)\b/.test(value) && 'combined_face',
    /\btempo na cidade\b/.test(value) && 'stay',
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
