import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  decideConversationAction,
} from "./conversation-action-controller.mjs";
import {
  validateOutboundReply,
} from "./outbound-reply-gate.mjs";
import { assessBrunaReplyExperience } from "./bruna-conversion-experience.mjs";
import { enforceCommercialEvidenceGuard } from "./lead-classifier.mjs";
import { consultationQuestionTopics } from "./patient-turn-context.mjs";
import { approvedProcedureInformationFacts } from "./lifting-information.mjs";
import { reviewedProcedureAnswers } from "./procedure-answers.mjs";
import { buildAdministrativeSideAnswer, buildProcedureContinuationReply } from "./patient-replies.mjs";
import { planAutomation, enrichAutomationPlanFromConversation } from "./whatsapp-automation.mjs";

const evalPath = fileURLToPath(
  new URL("./bruna-policy/conversation-evals.jsonl", import.meta.url),
);
const scenarios = readFileSync(evalPath, "utf8")
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => JSON.parse(line));

test("the Bruna conversation eval set is synthetic, unique and broad", () => {
  assert.ok(scenarios.length >= 200);
  assert.equal(new Set(scenarios.map((scenario) => scenario.id)).size, scenarios.length);
  for (const scenario of scenarios) {
    assert.equal(scenario.source, "synthetic_from_recurring_pattern");
    assert.doesNotMatch(JSON.stringify(scenario), /\+55\d{10,13}|@(?:gmail|hotmail|outlook)\./i);
  }
});

test("the public catalog contains exactly the 37 reviewed answers in the general scenarios", () => {
  const catalog = JSON.parse(readFileSync(new URL("./bruna-policy/procedure-answers.json", import.meta.url), "utf8"));
  const approved = scenarios.filter(scenario => scenario.kind === "catalog" && scenario.id.startsWith("geral_"))
    .flatMap(scenario => scenario.expect.ids);
  assert.equal(new Set(approved).size, 37);
  assert.deepEqual(catalog.map(answer => answer.id).sort(), approved.sort());
});

test("the Bruna eval set measures conversion quality in addition to routing safety", () => {
  const qualityScenarios = scenarios.filter(
    (scenario) => scenario.qualityExpect,
  );
  assert.ok(qualityScenarios.length >= 4);
  assert.ok(
    qualityScenarios.some(
      (scenario) =>
        scenario.qualityExpect.conversionOutcome ===
        "contextualized_discovery",
    ),
  );
  assert.ok(
    qualityScenarios.some(
      (scenario) =>
        scenario.qualityExpect.conversionOutcome ===
        "availability_exploration",
    ),
  );
});

for (const scenario of scenarios) {
  test(`Bruna eval: ${scenario.id}`, () => {
    if (scenario.kind === "catalog") {
      const answers = reviewedProcedureAnswers({ ...scenario.input, includeIds: true });
      for (const id of scenario.expect.ids) {
        assert.ok(answers.some(answer => answer.id === id), id);
      }
      return;
    }
    if (scenario.kind === "voice") {
      const rating = assessBrunaReplyExperience({ body: scenario.body });
      assert.equal(rating.questionCount, scenario.expect.questions);
      assert.ok(rating.questionCount <= 1 && rating.withinPreferredLength);
      assert.equal(rating.policyLanguageReason, "");
      assert.equal(rating.toneScore, 2);
      return;
    }
    if (scenario.kind === "administrative") {
      const answer = buildAdministrativeSideAnswer(scenario.input);
      assert.equal(answer?.decision.replyCode ?? null, scenario.expect.code);
      return;
    }
    if (scenario.kind === "topics" || scenario.kind === "clinical_topics") {
      const topics = scenario.kind === "topics" ? consultationQuestionTopics(scenario.currentText)
        : approvedProcedureInformationFacts(scenario.input)?.topics;
      for (const topic of scenario.expect.topics) assert.ok(topics?.includes(topic), topic);
      return;
    }
    if (scenario.kind === "contextual_price_acceptance") {
      const decision = enrichAutomationPlanFromConversation(
        planAutomation({text:scenario.input.text,messageType:"text",platform:"WhatsApp direto"}),
        scenario.input.recentConversation,
      );
      for (const [key,value] of Object.entries(scenario.expect)) {
        assert.equal(decision[key],value,scenario.id+":"+key);
      }
      return;
    }
    if (scenario.kind === "classification_evidence") {
      const decision = enforceCommercialEvidenceGuard(scenario.input);
      for (const [key, value] of Object.entries(scenario.expect)) {
        assert.equal(decision[key], value, scenario.id + ":" + key);
      }
      return;
    }
    if (scenario.kind === "procedure_continuation") {
      const reply = buildProcedureContinuationReply(scenario.input);
      assert.ok(reply.length > 40 && Array.from(reply).length <= scenario.expect.maximumCharacters);
      assert.doesNotMatch(reply, /Eu sou|O que.*entender|\?|horários/i);
      assert.match(reply, /consulta/i);
      return;
    }
    if (scenario.kind === "action") {
      const decision = decideConversationAction(scenario.input);
      const comparable = {
        action: decision.action,
        maxQuestions: decision.replyContract?.maxQuestions,
        maxLinks: decision.replyContract?.maxLinks,
        requirePhotoDistanceLimit:
          decision.replyContract?.requirePhotoDistanceLimit,
        allowedResponseKind:
          decision.replyContract?.allowedResponseKind,
        allowCta: decision.replyContract?.allowCta,
        allowHoldingReply: decision.allowHoldingReply,
        minimumFollowupDelayHours:
          decision.minimumFollowupDelayHours,
      };
      for (const [key, value] of Object.entries(scenario.expect)) {
        assert.equal(comparable[key], value, `${scenario.id}:${key}`);
      }
      return;
    }

    const validation = validateOutboundReply({
      body: scenario.body,
      currentText: scenario.currentText,
      recentConversation: scenario.recentConversation || [],
      conversationAction: scenario.conversationAction,
    });
    assert.equal(validation.allowed, scenario.expect.allowed, scenario.id);
    assert.equal(validation.reason, scenario.expect.reason, scenario.id);

    if (scenario.qualityExpect) {
      const assessment = assessBrunaReplyExperience({
        body: scenario.body,
        procedure: scenario.procedure || "",
        kind: scenario.qualityKind || "standard",
      });
      const expected = scenario.qualityExpect;
      if (expected.minimumToneScore !== undefined) {
        assert.ok(
          assessment.toneScore >= expected.minimumToneScore,
          `${scenario.id}:toneScore`,
        );
      }
      if (expected.minimumSpecificityScore !== undefined) {
        assert.ok(
          assessment.specificityScore >= expected.minimumSpecificityScore,
          `${scenario.id}:specificityScore`,
        );
      }
      for (const key of [
        "conversionOutcome",
        "withinPreferredLength",
        "policyLanguageReason",
      ]) {
        if (expected[key] !== undefined) {
          assert.equal(
            assessment[key],
            expected[key],
            `${scenario.id}:${key}`,
          );
        }
      }
    }
  });
}
