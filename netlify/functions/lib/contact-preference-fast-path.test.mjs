import assert from "node:assert/strict";
import test from "node:test";

import {
  guardAutomaticContactPreference,
  shouldLoadBotKnowledgeContext,
} from "../ycloud-webhook.mjs";

test("a refusal after append_lead overrides the previous permission", async () => {
  let lookupCalls = 0;
  const result = await guardAutomaticContactPreference(
    {
      phone: "+5511900000000",
      fallbackRelationship: {
        lookupStatus: "completed",
        relationshipState: "new_lead",
        contactPreferenceChecked: true,
        neverBotReply: false,
      },
    },
    {
      lookupPatientRelationshipImpl: async () => {
        lookupCalls += 1;
        return { ok: true, relationship: { contactPreferenceChecked: true, neverBotReply: true } };
      },
    },
  );

  assert.equal(lookupCalls, 1);
  assert.equal(result.shouldSend, false);
  assert.equal(result.errorCode, "contact_preference_no_bot");
  assert.equal(result.lookupStatus, "completed");
  assert.equal(result.status, "blocked_contact_preference");
});

const allowedRelationship = { contactPreferenceChecked: true, neverBotReply: false };
for (const [scenario, lookup] of [
  ["timeout", async () => ({ ok: false, errorCode: "timeout", relationship: allowedRelationship })],
  ["exception", async () => { throw Error("synthetic unavailable"); }],
  ["empty response", async () => undefined],
  ["no relationship", async () => ({ ok: true, relationship: null })],
  ["unknown check", async () => ({ ok: true, relationship: { neverBotReply: false } })],
  ["failed check", async () => ({ ok: true, relationship: { ...allowedRelationship, contactPreferenceChecked: false } })],
  ["missing preference", async () => ({ ok: true, relationship: { contactPreferenceChecked: true } })],
  ["ambiguous preference", async () => ({ ok: true, relationship: { ...allowedRelationship, neverBotReply: "false" } })],
]) {
  test("permission cannot be inferred on " + scenario, async () => {
    for (const fallbackRelationship of [null, { ...allowedRelationship, lookupStatus: "completed" }]) {
      const result = await guardAutomaticContactPreference(
        { phone: "+5511900000000", fallbackRelationship },
        { lookupPatientRelationshipImpl: lookup },
      );
      assert.equal(result.shouldSend, false);
      assert.equal(result.errorCode, "contact_preference_unavailable");
    }
  });
}

test("a current explicit permission allows a reply even when follow-ups are disabled", async () => {
  const result = await guardAutomaticContactPreference(
    { phone: "+5511900000000" },
    { lookupPatientRelationshipImpl: async () => ({
      ok: true, relationship: { ...allowedRelationship, neverFollowUp: true, contactPreferencesFound: false },
    }) },
  );
  assert.equal(result.shouldSend, true);
  assert.equal(result.lookupStatus, "completed");
});

test("the fast path keeps the no-bot contact preference fail closed", async () => {
  const result = await guardAutomaticContactPreference(
    {
      phone: "+5511900000000",
      fallbackRelationship: {
        lookupStatus: "completed",
        relationshipState: "known_patient",
        neverBotReply: true,
      },
    },
    {
      lookupPatientRelationshipImpl: async () => {
        throw new Error("the verified relationship should be reused");
      },
    },
  );

  assert.equal(result.shouldSend, false);
  assert.equal(result.status, "blocked_contact_preference");
  assert.equal(result.lookupStatus, "reused_append_lead");
});

test("an unverified fallback still requires the authoritative lookup", async () => {
  let lookupCalls = 0;
  const result = await guardAutomaticContactPreference(
    {
      phone: "+5511900000000",
      fallbackRelationship: {
        lookupStatus: "not_returned",
        relationshipState: "unknown",
      },
    },
    {
      lookupPatientRelationshipImpl: async () => {
        lookupCalls += 1;
        return {
          ok: true,
          relationship: {
            relationshipState: "known_patient",
            neverBotReply: true,
          },
        };
      },
    },
  );

  assert.equal(lookupCalls, 1);
  assert.equal(result.shouldSend, false);
  assert.equal(result.lookupStatus, "completed");
  assert.equal(result.errorCode, "contact_preference_no_bot");
  assert.equal(result.status, "blocked_contact_preference");
});

test("a deterministic Meta opening skips the knowledge lookup", () => {
  const base = {
    patientAutomationReady: true,
    humanTakeoverActive: false,
    automationMode: "active",
    messageType: "text",
    automationPlan: { route: "standard_reply" },
    appointmentReviewCandidate: false,
    appointmentNeedsPreference: false,
    professionalFactReview: null,
    approvedPriceReplyCandidate: false,
  };

  assert.equal(
    shouldLoadBotKnowledgeContext({
      ...base,
      deterministicMarketingOpeningCandidate: true,
    }),
    false,
  );
  assert.equal(
    shouldLoadBotKnowledgeContext({
      ...base,
      deterministicMarketingOpeningCandidate: false,
    }),
    true,
  );
});
