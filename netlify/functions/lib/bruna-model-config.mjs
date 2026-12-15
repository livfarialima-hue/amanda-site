// Versioned per task. Only a reviewed code change may promote an experiment.
// Environment variables must not silently change model, effort or cache.
// Follow-ups, knowledge proposals and the independent verifier keep the baseline.
export const BRUNA_MODEL = "gpt-6.1-sol";
export const BRUNA_REASONING_EFFORT = "medium";
export const BRUNA_CONVERSATION_MODEL = "gpt-6.2-sol";
export const BRUNA_CLASSIFIER_MODEL = "gpt-6.1-terra";
export const BRUNA_CLASSIFIER_EFFORT = "low";
export const BRUNA_WRITER_MODEL = "gpt-6.1-terra";
export const BRUNA_CACHE_MODE = "instructions";
// Includes reasoning and structured output; patient-facing text keeps its own limit.
export const BRUNA_MAX_OUTPUT_TOKENS = 4096;
export const BRUNA_TEXT_VERBOSITY = "low";

// Only first turns with an approved, complete answer qualify for Terra.
const routineModel = {model:"gpt-6.1-terra", effort:"low"};
const routineCodes = new Set(["AMANDA-CONSULTA-INFO-01", "AMANDA-CONSULTA-BUNDLE-01",
  "AMANDA-AGENDA-PREFERENCE-01", "LIPO-PAPADA-PRICE-RANGE-01", "LIFTING-PRICE-RANGE-01"]);
export function conversationModelFor({ contract, hints, complex }) {
  if (!complex && contract?.owner === "bruna" && contract.allowedResponseKind === "direct_answer" &&
      ["green", "yellow"].includes(contract.risk) && !contract.silenceReason &&
      !["pause","closed","active_care"].includes(contract.stage) &&
      routineCodes.has(hints?.deterministicReplyCode) && hints.deterministicReplyPreview?.trim() &&
      !/com a equipe|confirmar|cirurgias combinadas|individualmente|foto|pós-operatório/i.test(hints.deterministicReplyPreview.replace(/Se quiser, posso verificar opções de horário com a equipe\.$/u,""))) {
    return {...routineModel};
  }
  return {model:BRUNA_CONVERSATION_MODEL, effort:BRUNA_REASONING_EFFORT};
}

// Ceilings, not delays: fast responses return immediately. Keep classification
// below its existing 20-second batch deadline and reserve time for delivery.
export const BRUNA_CONVERSATION_TIMEOUT_MS = 20_000;
// Verified background replies can spend up to 20 s preparing full history,
// then up to 35 s on the decision. The public webhook keeps its total ceiling.
export const BRUNA_BACKGROUND_DECISION_TIMEOUT_MS = 35_000;
export const BRUNA_CLASSIFICATION_TIMEOUT_MS = 15_000;
export const BRUNA_FOLLOWUP_REVIEW_TIMEOUT_MS = 12_000;
// A continuity rewrite shares the conversation deadline; avoid starting a
// second paid request with less time than the previous live slow case needed.
export const BRUNA_REVISION_MIN_REMAINING_MS = 8_000;
export const BRUNA_WRITER_TIMEOUT_MS = 6_000;
export const BRUNA_WRITER_EFFORT = "low";
