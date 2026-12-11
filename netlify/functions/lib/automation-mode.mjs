import manifest from "./bruna-policy/manifest.json" with {type:"json"};

export const AUTOMATION_MODES = Object.freeze({
  OFF: "off",
  SHADOW: "shadow",
  ACTIVE: "active",
});

export function normalizeAutomationMode(value) {
  const mode = String(value || AUTOMATION_MODES.SHADOW).trim().toLowerCase();
  return Object.values(AUTOMATION_MODES).includes(mode)
    ? mode
    : AUTOMATION_MODES.SHADOW;
}

export function allowsPatientSideEffects(value) {
  return normalizeAutomationMode(value) === AUTOMATION_MODES.ACTIVE;
}

export function allowsShadowAssessment(value) {
  return normalizeAutomationMode(value) !== AUTOMATION_MODES.OFF;
}

export function capabilityMode(name, globalMode, settings = manifest.capabilities) {
  const global = normalizeAutomationMode(globalMode);
  const requested = settings?.[name];
  if (global === "off" || !["active", "shadow"].includes(requested)) return "off";
  return global === "shadow" ? "shadow" : requested;
}

// In global shadow the ordinary decision is simulated; patient sends are globally disabled.
export function catalogForDecision(globalMode, settings = manifest.capabilities) {
  return normalizeAutomationMode(globalMode) !== "off" && settings?.factCatalog === "active";
}
