import test from "node:test";
import assert from "node:assert/strict";

import {
  capabilityMode,
  catalogForDecision,
  allowsPatientSideEffects,
  allowsShadowAssessment,
  AUTOMATION_MODES,
  normalizeAutomationMode,
} from "./automation-mode.mjs";
import { normalizeAutomationMode as legacyNormalizeAutomationMode } from "./whatsapp-automation.mjs";

test("automation mode preserves the historical fail-safe normalization", () => {
  assert.equal(normalizeAutomationMode(), AUTOMATION_MODES.SHADOW);
  assert.equal(normalizeAutomationMode(" ACTIVE "), AUTOMATION_MODES.ACTIVE);
  assert.equal(normalizeAutomationMode("off"), AUTOMATION_MODES.OFF);
  assert.equal(normalizeAutomationMode("unexpected"), AUTOMATION_MODES.SHADOW);
});

test("patient side effects are allowed only in active mode", () => {
  assert.equal(allowsPatientSideEffects("active"), true);
  assert.equal(allowsPatientSideEffects("shadow"), false);
  assert.equal(allowsPatientSideEffects("off"), false);
  assert.equal(allowsPatientSideEffects("unexpected"), false);
});

test("shadow assessment remains disabled only when automation is off", () => {
  assert.equal(allowsShadowAssessment("active"), true);
  assert.equal(allowsShadowAssessment("shadow"), true);
  assert.equal(allowsShadowAssessment("off"), false);
});

test("the legacy planner export remains compatible", () => {
  for (const value of [undefined, "active", "shadow", "off", "invalid"]) {
    assert.equal(
      legacyNormalizeAutomationMode(value),
      normalizeAutomationMode(value),
    );
  }
});

test("global mode bounds each of the 81 capability configurations", () => {
  const modes = ["off", "shadow", "active"];
  for (const global of modes) for (const factCatalog of modes)
    for (const writerStage of modes) for (const claimVerifier of modes) {
      const settings = {factCatalog, writerStage, claimVerifier};
      for (const [key, requested] of Object.entries(settings)) {
        assert.equal(capabilityMode(key, global, settings), modes[Math.min(modes.indexOf(global), modes.indexOf(requested))]);
      }
      assert.equal(catalogForDecision(global, settings), global !== "off" && factCatalog === "active");
      assert.equal(allowsPatientSideEffects(global), global === "active");
    }
});
