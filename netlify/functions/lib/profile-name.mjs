const MAX_PROFILE_NAME_LENGTH = 80;
const MAX_FIRST_NAME_LENGTH = 18;
const MAX_KNOWN_PATIENT_NAME_LENGTH = 120;
const PERSONAL_NAME_CHARACTER_PATTERN = /^[\p{L}\p{M}'’.\-\s]+$/u;
const NONPERSONAL_NAME_PATTERN = /\b(?:solu[cç][oõ]es|servi[cç]os|digital|digitais|tecnologia|empreendimentos|sou|estou|estamos|somos|feliz|felizes|deus|fiel|aposentad[oa]|casad[oa]|solteir[oa]|interessad[oa])\b/i;
// Profile labels are not verified identities. Omit commercial descriptions
// instead of extracting a plausible first word from a business display name.
const BUSINESS_DESCRIPTION_PATTERN = /\b(?:imove(?:l|is)|corretor(?:a|es|as)?|corretagem|consultoria|seguros?|engenharia|construc(?:ao|oes)|transportes?|turismo|viagens|confeitaria|padaria|farmacia|cosmeticos|perfumaria|atacado|varejo)\b/;

function startsWithConversationalReply(name) {
  const firstToken = name.split(/\s+/)[0]
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/\p{M}|\./gu, "");
  return ["nao", "sim", "ok"].includes(firstToken);
}

export function usableKnownPatientName(value) {
  const name = Array.from(String(value || "").trim())
    .slice(0, MAX_KNOWN_PATIENT_NAME_LENGTH + 1)
    .join("")
    .replace(/^'+/, "")
    .replace(/\s+/g, " ")
    .trim();
  const normalized = name
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");

  if (
    !name ||
    name.length > MAX_KNOWN_PATIENT_NAME_LENGTH ||
    startsWithConversationalReply(name) ||
    !/^[\p{L}\p{M}][\p{L}\p{M}'’.-]*(?:\s+[\p{L}\p{M}][\p{L}\p{M}'’.-]*)*$/u.test(
      name,
    ) ||
    [
      "nao informado",
      "nao informada",
      "desconhecido",
      "desconhecida",
      "paciente",
      "cliente",
      "contato",
      "sem nome",
    ].includes(normalized)
  ) {
    return "";
  }

  return name;
}

function stripBoundaryDecorations(value) {
  const tokens = String(value || "").split(/\s+/).filter(Boolean);
  while (tokens.length && !/[\p{L}\p{M}\p{N}]/u.test(tokens[0])) tokens.shift();
  while (tokens.length && !/[\p{L}\p{M}\p{N}]/u.test(tokens.at(-1))) tokens.pop();

  return tokens
    .join(" ")
    .replace(/^[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D]+/gu, "")
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D]+$/gu, "")
    .trim();
}

export function usableProfileName(value) {
  const boundedProfileName = Array.from(String(value || "").trim())
    .slice(0, MAX_PROFILE_NAME_LENGTH + 1)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  const profileName = stripBoundaryDecorations(boundedProfileName);
  const normalizedProfileName = profileName.toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  const suspiciousProfilePattern =
    /\b(?:cl[ií]nica|consult[oó]rio|hospital|empresa|loja|store|shop|studio|est[uú]dio|est[eé]tica|sal[aã]o|oficial|atendimento|recep[cç][aã]o|comercial|vendas|marketing|equipe|grupo|cirurgia|pl[aá]stica|odontologia|ltda|semijoias?|joias?|joalheria|acess[oó]rios|boutique|moda|beauty|imobili[aá]ria|advocacia|arquitetura|fotografia|doces|restaurante|fam[ií]lia|mam[aã]e?|papai|amor|vida|trabalho|n[uú]mero\s+novo|sem\s+nome)\b/i;

  if (
    !profileName ||
    boundedProfileName.length > MAX_PROFILE_NAME_LENGTH ||
    !PERSONAL_NAME_CHARACTER_PATTERN.test(profileName) ||
    startsWithConversationalReply(profileName) ||
    NONPERSONAL_NAME_PATTERN.test(profileName) ||
    BUSINESS_DESCRIPTION_PATTERN.test(normalizedProfileName) ||
    suspiciousProfilePattern.test(profileName)
  ) {
    return "";
  }

  const words = profileName.split(/\s+/).filter(Boolean);
  if (words.length > 4) return "";

  const firstName = words[0].replace(/[^\p{L}\p{M}'’-]/gu, "");
  const normalized = firstName.toLocaleLowerCase("pt-BR");
  const foldedFirstName = firstName
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z]/gi, "");
  const looksLikeConsonantInitialism =
    words.length === 1 &&
    foldedFirstName.length >= 2 &&
    foldedFirstName.length <= 5 &&
    !/[aeiou]/i.test(foldedFirstName);

  if (
    firstName.length < 2 ||
    firstName.length > MAX_FIRST_NAME_LENGTH ||
    looksLikeConsonantInitialism ||
    [
      "unknown",
      "desconhecido",
      "cliente",
      "paciente",
      "contato",
      "dra",
      "dr",
      "doutora",
      "doutor",
      "admin",
      "adm",
      "super",
      "gratidão",
      "abençoada",
      "abençoado",
      "interessada",
      "interessado",
      "de",
      "mãe",
      "pai",
      "filha",
      "filho",
      "esposa",
      "esposo",
    ].includes(normalized) ||
    normalizedProfileName.startsWith("@")
  ) {
    return "";
  }

  return profileName;
}

export function usableProfileFirstName(value) {
  const profileName = usableProfileName(value);
  return profileName ? profileName.split(/\s+/)[0] : "";
}

const SELF_IDENTIFICATION_PATTERN =
  /\b(?:(?:eu\s+)?sou\s+(?:(?:a|o)\s+)?|me\s+chamo\s+|meu\s+nome\s+[eé]\s+|pode\s+me\s+chamar\s+de\s+)([\p{L}\p{M}][\p{L}\p{M}'’–-]{1,17})(?=\s|[.,!?:;]|$)/iu;

export function resolveContactIdentity({ profileName, currentText = "", recentConversation = [] } = {}) {
  const patientTexts = (Array.isArray(recentConversation) ? recentConversation : [])
    .filter(turn => turn?.role === "user" || turn?.source === "patient")
    .map(turn => String(turn?.text || "").trim());
  patientTexts.push(String(currentText || "").trim());
  const contactOnly = patientTexts.some(value => /\b(?:minha|meu)\s+(?:m[aã]e|pai|filh[oa]|espos[oa]|marido|mulher|irm[aã]o?|av[oóô])\b|\bpara\s+(?:outra pessoa|n[oó]s duas|n[oó]s dois)\b/i.test(value));
  for (const value of patientTexts.reverse()) {
    const name = usableProfileName(value.match(SELF_IDENTIFICATION_PATTERN)?.[1] || "");
    if (name && !/^(?:obrigad[oa]|paciente|operad[oa]|candidat[oa]|menor|maior|gestante|casad[oa]|de|do|da|eu|um|uma|m[aã]e|pai|respons[aá]vel|al[eé]rgic[oa])$/i.test(name)) return { name, nameSource: "self_declared", nameSubject: contactOnly ? "contact_only" : "self" };
  }
  const name = usableProfileName(profileName);
  return { name, nameSource: name ? "profile" : "unknown", nameSubject: contactOnly ? "contact_only" : "unknown" };
}

export function resolvePatientDisplayName({
  profileName,
  currentText = "",
  recentConversation = [],
} = {}) {
  return resolveContactIdentity({ profileName, currentText, recentConversation }).name;
}

// A conversational preference is not a verified patient name or a CRM update.
// Read only an explicit first-person request, never a profile or a staff reply.
const ADDRESS_REQUEST = /^(?:por favor[, ]+)?(?:agora )?(?:(?:meu nome(?: no perfil)? [eé]|(?:eu )?sou(?: a| o)?)\s+[\p{L}’'-]+[,.! ]+(?:mas )?)?(?:(?:voc[eê] )?pode me chamar de|me chame de|prefiro (?:ser chamad[ao] de|que me chame de))\s+([\p{L}][\p{L}'’-]{1,17})(?:,? por favor)?[.!? ]*$/iu;
const RECALL_ADDRESS = /^(?:(?:oi|ol[aá]|bom dia|boa tarde|boa noite|por favor)[!,. ]+)*(?:(?:voc[eê] )?(?:pode|poderia) |quero que (?:voc[eê] )?)?(?:usar|use|me chamar pelo|me chame pelo) (?:o )?nome que (?:eu )?(?:pedi|escolhi|informei|te passei|passei)\b/iu;

export function requestedConversationName(currentText, history) {
  const current = String(currentText || "").trim();
  if (/\bn[aã]o (?:me cham\w*|use|utilize|quero que use)|\bsem (?:usar|mencionar) (?:o |meu )?nome/iu.test(current)) return "";
  const direct = ADDRESS_REQUEST.test(current);
  if (!direct && !RECALL_ADDRESS.test(current)) return "";
  const {turns = [],coverage} = history || {};
  if (!direct && (coverage?.status !== "all_available" || coverage.availableTurns !== turns.length ||
      coverage.excludedUnlinkedHumanTurns || coverage.excludedUnlinkedLedgerTurns)) return "";
  const texts = [];
  for (const turn of turns) {
    if (turn.role !== "patient" || turn.source !== "paciente") continue;
    if (turn.textTruncated || /^\[(?:Áudio de conteúdo não confirmado|Transcrição incerta|Conteúdo indisponível)/iu.test(turn.text)) {
      if (!direct) return "";
      continue;
    }
    texts.push(turn.text);
  }
  texts.push(current);
  if (texts.some(t=>/\b(?:minha|meu)\s+(?:m[aã]e|pai|filh[oa]|espos[oa]|marido|mulher|irm[aã]o?|av[oóô])\b|\b(?:outra pessoa|n[oó]s (?:duas|dois)|n[uú]mero compartilhado)\b/i.test(t))) return "";
  for (const text of texts.reverse()) {
    const match = ADDRESS_REQUEST.exec(text);
    if (match) {
      const candidate = usableProfileFirstName(match[1]);
      return /^(?:n[aã]o|agora|novo|hoje|depois|amanh[aã]|prefer[eê]ncia|obrigad[oa]|voc[eê]|aqui|volta|manh[aã]|tarde|noite|senhora?|telefone|verdade|forma|outro|outros|qualquer|jeito)$/iu.test(candidate) ? "" : candidate;
    }
    // Do not reach past a newer correction, withdrawal or ambiguous identity.
    if (/\b(?:me cham(?:e|a|ar)|meu nome (?:[eé]\s+[\p{L}]+|agora)|me apresento|prefiro ser chamad[ao]|n[aã]o (?:use|utilize|quero que use)|(?:na verdade )?(?:eu )?sou (?:a |o )?[\p{L}]+|mudei (?:de |meu )?nome|outra pessoa)\b/iu.test(text) && !RECALL_ADDRESS.test(text)) return "";
  }
  return "";
}

export function addressConsultationPreview(body, name) {
  if (!name || !body || usableProfileFirstName(name) !== name) return body;
  return body.replace(/^Claro\.(?=\s)/u, "Claro, " + name + ".")
    .replace(/^A consulta (?=presencial|com a Dra\.|online)/u, name + ", a consulta ");
}
