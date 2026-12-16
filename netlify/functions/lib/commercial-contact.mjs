const COMMERCIAL_SOLICITATION_PATTERNS = [
  /\b(?:proposta|contato)\s+(?:comercial|de\s+parceria)\b/i,
  /\b(?:propor|fazer)\s+(?:uma\s+)?parceria\b/i,
  /\b(?:gostaria|queria|venho)\s+(?:de\s+)?(?:apresentar|oferecer)\s+(?:nossos?|meus?)\s+(?:servicos?|produtos?|solucoes?)\b/i,
  /\b(?:somos|falo\s+da)\s+(?:uma\s+)?(?:agencia|empresa|fornecedora?|representante)\b/i,
  /\b(?:gestao\s+de\s+trafego|social\s+media|marketing\s+digital|seo|criacao\s+de\s+sites?)\b/i,
  /\b(?:gestao|otimizacao)\s+(?:e\s+(?:gestao|otimizacao)\s+)?d[oa]\s+(?:perfil\s+da\s+empresa|google\s+meu\s+negocio|google\s+business\s+profile)\b/i,
  /\b(?:perfil\s+da\s+empresa\s+no\s+google|google\s+meu\s+negocio|google\s+business\s+profile)\b/i,
  /\b(?:google|google\s+maps)\b.{0,90}\b(?:visibilidade|posicionamento|captacao|atrair|conquistar)\b.{0,55}\b(?:clientes|pacientes|agendamentos?)\b/i,
  /\b(?:visibilidade|posicionamento|captacao|atrair|conquistar)\b.{0,55}\b(?:clientes|pacientes|agendamentos?)\b.{0,90}\b(?:google|google\s+maps|buscas?)\b/i,
  /\b(?:aumentar|captar)\s+(?:seus?\s+)?(?:seguidores|clientes|pacientes|vendas)\b/i,
  /\b(?:sou|somos)\s+fundador(?:a|es)?\s+d[oa]\b.{0,120}\b(?:temos?\s+paciente\s+buscando|pagina\s+de\s+agendamento|portal)\b/i,
  /\btemos?\s+paciente\s+buscando\b.{0,120}\b(?:enviar|mandar|compartilhar)\s+(?:a\s+)?pagina\s+de\s+agendamento\b/i,
  /\bpresenca\s+digital\b.{0,160}\b(?:novos?\s+pacientes?|pacientes?\s+pelo\s+google)\b/i,
  /\b(?:novos?\s+pacientes?|pacientes?\s+pelo\s+google)\b.{0,160}\b(?:presenca\s+digital|google)\b/i,
  /\bconversa\s+(?:rapida\s+)?de\s+15\s+minutos\b.{0,160}\b(?:clinica|google|pacientes?)\b/i,
  /\b(?:publipost|permuta|patrocinio|parceria\s+(?:paga|comercial|de\s+divulgacao))\b/i,
  /\b(?:maquininha|maquina)\s+de\s+cartao\b/i,
  /\b(?:trabalho|represento|atuo)\s+com\s+(?:seguros?|planos?\s+de\s+saude)\b/i,
  /\b(?:quero|gostaria|posso)\s+(?:de\s+)?(?:vender|oferecer|apresentar)\s+(?:um\s+)?(?:seguro|plano\s+de\s+saude)\b/i,
  /\b(?:procuro|busco|quero|gostaria\s+de)\s+(?:uma?\s+)?(?:emprego|oportunidade\s+de\s+trabalho)\b/i,
  /\b(?:estao|tem|ha)\s+(?:com\s+)?contratando\b/i,
  // "Tem vaga?" alone is ambiguous, not a reason to silence a patient.
  /\bvagas?\b.{0,40}\b(?:curriculo|emprego|estagio|recepcionista|secretaria|auxiliar|assistente|enfermagem|trabalho|contratacao|trabalhar)\b/i,
  /\b(?:posso|gostaria\s+de|quero)\s+(?:enviar|mandar|encaminhar)\s+(?:meu\s+)?curriculo\b/i,
  /\bcurriculo\b.{0,60}\b(?:vaga|emprego|trabalho|contratacao)\b/i,
];

const BUSINESS_SELF_INTRO_PATTERN =
  /\b(?:sou|aqui\s+e|meu\s+nome\s+e|falo\s+(?:da|em\s+nome\s+da)|somos)\b.{0,100}\b(?:clinica|empresa|agencia|laboratorio|hospital|consultorio|centro|marca|fornecedor|representante)\b/i;
const PROMOTIONAL_SIGNAL_PATTERN =
  /\b(?:novidade|inauguracao|condicao\s+especial|promocao|oferta\s+especial|desconto\s+especial|pacote\s+promocional)\b/i;
const SELLER_CALL_TO_ACTION_PATTERN =
  /\b(?:quer\s+que\s+eu|posso\s+(?:te|lhe)|gostaria\s+de)\b.{0,140}\b(?:enviar|envie|mandar|mande|apresentar|explique|explicar|mostrar|mostre)\b.{0,100}\b(?:valores?|precos?|condicoes?|servicos?|produtos?|solucoes?|tratamentos?|pacotes?)\b/i;
const BUSINESS_OFFER_PATTERN =
  /\b(?:agora\s+)?temos\b.{0,160}\b(?:servico|tratamento|equipamento|solucao|produto|camara|pacote|sessoes?)\b/i;
const EXPLICIT_PERSONAL_CARE_INTENT_PATTERN =
  /\b(?:quero|queria|gostaria|preciso|tenho\s+interesse)\b.{0,120}\b(?:marcar|agendar|fazer|realizar|passar\s+por|uma\s+consulta|uma\s+avaliacao|ser\s+avaliad[oa]|me\s+consultar|consultar\s+com|operar)\b/i;
const SELLER_ORGANIZATION_INTRO_PATTERN =
  /\b(?:sou|meu\s+nome\s+e)\s+(?:a\s+|o\s+)?[\p{L}\p{M}'’-]{2,40}(?:\s+[\p{L}\p{M}'’-]{2,40}){0,2}\s*,?\s+d[ao]\s+[\p{L}\p{M}\p{N}][^.!?\n]{1,80}/iu;
const COMMERCIAL_VALUE_PROPOSITION_PATTERN =
  /\b(?:ajudamos?|apoiamos?)\s+(?:clinicas?|consultorios?|medicos?|profissionais?\s+da\s+saude|empresas?|negocios?)\s+(?:a\s+)?(?:vender(?:em)?|captar|atrair|converter|faturar|aumentar)\b/i;
const COMMERCIAL_RESULT_PROOF_PATTERN =
  /\b(?:geramos?|aumentamos?|conseguimos?|entregamos?)\b.{0,100}\b(?:r\$\s*\d|mil\s+reais|vendas?|faturamento|receita|clientes?)\b/i;
const COMMERCIAL_MEETING_CTA_PATTERN =
  /\b(?:voce\s+teria|teria|podemos?|posso|gostaria\s+de)\b.{0,90}\b(?:\d{1,2}\s*minutos?|uma\s+reuniao|reuniao|uma\s+conversa|conversa\s+rapida)\b.{0,160}\b(?:analista|estrategia|acao|proposta|servico|solucao|vendas?|explic)/i;

export const COMMERCIAL_MEDIA_CONTEXT_MAX_AGE_MS = 30 * 60 * 1_000;

function normalizeCommercialText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function isCommercialSolicitation(value) {
  const normalized = normalizeCommercialText(value);
  if (!normalized) return false;

  // A profession or a request for photos alone can belong to a patient.
  const offersMediaProduction = /\b(?:faco|fazemos|produzo|produzimos|ofereco|oferecemos)\s+(?:retratos|ensaios fotograficos|videos? institucionais?|fotos (?:do espaco|da clinica)|reels para (?:a |sua )?clinica)\b/.test(normalized);
  const offersProposal = /\b(?:posso|podemos|gostaria de|faz sentido eu)\s+(?:(?:te|lhe|para voces)\s+)?(?:enviar|mandar|apresentar)\s+(?:uma |nossa |minha )?proposta\b/.test(normalized);
  if (offersMediaProduction && offersProposal) return true;

  // Require a sales pitch as well as a vendor identity. An occupation on its
  // own must not silence a patient asking for care.
  const supplier = /\b(?:sou|somos|atuo como|atuamos como) (?:um |uma )?(?:fornecedor(?:a|es|as)?|representantes?|fabricantes?|distribuidor(?:a|es|as)?)\b/.test(normalized);
  const pitch = /\b(?:enviamos|envio|ofereco|oferecemos|apresento|seguem?|(?:posso|podemos|gostaria de) (?:te |lhe )?(?:enviar|mandar|mostrar|apresentar))\b.{0,42}\b(?:catalogo|tabela de precos|proposta comercial|linha de produtos|(?:meus|nossos) (?:produtos|servicos|precos))\b/.test(normalized);
  if (supplier && pitch) return true;
  const personalBooking = /\b(?:quero|gostaria de|preciso|queria)\b.{0,55}\b(?:consulta|avaliacao)\b.{0,24}\b(?:para mim|pra mim|para minha|para meu)\b/.test(normalized);
  if (personalBooking && !pitch && !offersProposal &&
      /\b(?:trabalho|atuo) com\b/.test(normalized) &&
      !/\b(?:proposta comercial|parceria|reuniao|curriculo|oferecer|vender)\b/.test(normalized)) return false;

  if (
    COMMERCIAL_SOLICITATION_PATTERNS.some((pattern) =>
      pattern.test(normalized),
    )
  ) {
    return true;
  }

  const businessIdentified = BUSINESS_SELF_INTRO_PATTERN.test(normalized);
  const sellerIdentified =
    businessIdentified ||
    SELLER_ORGANIZATION_INTRO_PATTERN.test(normalized);
  const commercialValueProposition =
    COMMERCIAL_VALUE_PROPOSITION_PATTERN.test(normalized);
  const commercialResultProof =
    COMMERCIAL_RESULT_PROOF_PATTERN.test(normalized);
  const commercialMeetingCta =
    COMMERCIAL_MEETING_CTA_PATTERN.test(normalized);
  const promotionalIntent =
    PROMOTIONAL_SIGNAL_PATTERN.test(normalized) ||
    SELLER_CALL_TO_ACTION_PATTERN.test(normalized) ||
    BUSINESS_OFFER_PATTERN.test(normalized) ||
    commercialValueProposition ||
    commercialResultProof ||
    commercialMeetingCta;
  const explicitBusinessOffer =
    BUSINESS_OFFER_PATTERN.test(normalized) &&
    (PROMOTIONAL_SIGNAL_PATTERN.test(normalized) ||
      SELLER_CALL_TO_ACTION_PATTERN.test(normalized));
  const explicitPersonalCareIntent =
    EXPLICIT_PERSONAL_CARE_INTENT_PATTERN.test(normalized);
  const supplyOffer =
    /\b(?:equipe|time|departamento) comercial\b/.test(normalized) &&
    /\bproposta de fornecimento\b/.test(normalized) &&
    /\b(?:revenda|te mando|lhe envio|posso enviar)\b/.test(normalized);
  const unambiguousSalesMeeting = Boolean(
    commercialMeetingCta &&
      (
        commercialValueProposition ||
        /\bnosso\s+analista\b/i.test(normalized)
      ),
  );

  return Boolean(
    (!explicitPersonalCareIntent || unambiguousSalesMeeting) &&
      (
        (sellerIdentified && promotionalIntent) ||
        supplyOffer ||
        explicitBusinessOffer ||
        commercialValueProposition ||
        (commercialResultProof && commercialMeetingCta)
      ),
  );
}

function latestInboundTextTurn(turns) {
  return (Array.isArray(turns) ? turns : [])
    .slice()
    .reverse()
    .find((turn) => {
      const direction = String(turn?.direction || "").toUpperCase();
      const role = String(turn?.role || "").toLowerCase();
      return Boolean(
        String(turn?.text || "").trim() &&
          (
            direction === "IN" ||
            ["user", "patient", "paciente"].includes(role)
          ),
      );
    });
}

export function latestInboundIsCommercialSolicitation(turns) {
  const latestInbound = latestInboundTextTurn(turns);
  return Boolean(
    latestInbound &&
      isCommercialSolicitation(latestInbound.text),
  );
}

export function isCommercialProfileContinuation(text, turns) {
  const value = normalizeCommercialText(text);
  if (EXPLICIT_PERSONAL_CARE_INTENT_PATTERN.test(value) || /\b(?:meu|minha|febre|dor|sangramento)\b|\b(?:valor|preco)\b.{0,40}\b(?:consulta|cirurgia)\b/.test(value)) return false;
  return /\b(?:perfil|pagina|cadastro)\b/.test(value) &&
    /\b(?:link|acess\w*|gerenci\w*|atualiz\w*|reivindic\w*)\b/.test(value) &&
    latestInboundIsCommercialSolicitation(turns);
}

export function hasRecentCommercialSolicitationContext(
  turns,
  {
    at,
    maxAgeMs = COMMERCIAL_MEDIA_CONTEXT_MAX_AGE_MS,
  } = {},
) {
  const referenceAt = new Date(at || Date.now()).getTime();
  if (!Number.isFinite(referenceAt)) return false;

  const latestPatientTurn = latestInboundTextTurn(turns);
  if (!latestPatientTurn) return false;

  const turnAt = new Date(latestPatientTurn.at || "").getTime();
  if (!Number.isFinite(turnAt)) return false;

  const ageMs = referenceAt - turnAt;
  if (ageMs < -2 * 60 * 1_000 || ageMs > maxAgeMs) return false;

  return isCommercialSolicitation(latestPatientTurn.text);
}
