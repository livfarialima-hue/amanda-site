import assert from "node:assert/strict";
import test from "node:test";
import {
  cancelPendingHumanResume,
  claimDueHumanResumes,
  completeHumanResume,
  getHumanResumeControl,
  markBrunaResumed,
  markHumanTakeover,
  scheduleHumanResume,
  updateHumanResumeDeliveryState,
} from "./human-resume-queue.mjs";
import { processHumanResumeJob } from "../human-resume.mjs";
import { sendControlledPatientReply } from "./outbound-reply-gate.mjs";

function memoryStore() {
  const values = new Map();
  let revision = 0;

  return {
    async get(key) {
      return values.has(key)
        ? structuredClone(values.get(key).data)
        : null;
    },
    async getWithMetadata(key) {
      const value = values.get(key);
      return value
        ? {
            data: structuredClone(value.data),
            etag: value.etag,
            metadata: {},
          }
        : null;
    },
    async setJSON(key, data, options = {}) {
      const current = values.get(key);
      if (options.onlyIfNew && current) return { modified: false };
      if (
        options.onlyIfMatch &&
        current?.etag !== options.onlyIfMatch
      ) {
        return { modified: false };
      }
      revision += 1;
      const etag = `etag-${revision}`;
      values.set(key, {
        data: structuredClone(data),
        etag,
      });
      return { modified: true, etag };
    },
    async delete(key) {
      values.delete(key);
    },
    async list({ prefix = "" } = {}) {
      return {
        blobs: [...values.entries()]
          .filter(([key]) => key.startsWith(prefix))
          .map(([key, value]) => ({
            key,
            etag: value.etag,
          })),
        directories: [],
      };
    },
  };
}

test("a reaction after a real question cannot supersede it or create another pending job", async () => {
  const store = memoryStore();
  const now = Date.parse("2026-10-04T15:00:00Z"), options = { getStoreImpl: () => store, now, delayMs: 1 };
  const input = sampleInput({ receivedAt: new Date(now).toISOString(), eventId: "real-question" });
  await scheduleHumanResume(input, options);
  const before = await getHumanResumeControl(input.phone, options);
  const reaction = await scheduleHumanResume({ ...input, eventId: "newer-reaction", text: "", messageType: "reaction",
    receivedAt: new Date(now + 1000).toISOString() }, { ...options, now: now + 1000 });
  assert.deepEqual(reaction, { status: "skipped", reason: "reaction_event" });
  assert.deepEqual(await getHumanResumeControl(input.phone, options), before);
  const claim = await claimDueHumanResumes({ ...options, now: now + 1001 });
  assert.deepEqual(claim.jobs.map(j => j.eventId), ["real-question"]);
});

for (const status of ["human_active", "waiting_human"]) {
  test(`legacy reaction job is removed without changing ${status} ownership or receipts`, async () => {
    const store = memoryStore(), now = Date.parse("2026-10-04T15:00:00Z");
    const options = { getStoreImpl: () => store, now, delayMs: 1 };
    const input = sampleInput({ receivedAt: new Date(now).toISOString(), eventId: "legacy-reaction" });
    await scheduleHumanResume(input, options);
    // Seed the shape written before the fix; the new scheduler refuses reactions.
    const [{ key: pendingKey }] = (await store.list({ prefix: "pending/" })).blobs;
    await store.setJSON(pendingKey, { ...await store.get(pendingKey), messageType: "reaction", text: "" });
    const [{ key: controlKey }] = (await store.list({ prefix: "control/" })).blobs;
    await store.setJSON(controlKey, { ...await store.get(controlKey), status, holdingSent: true, alertEventId: "older-review" });
    const before = await getHumanResumeControl(input.phone, options);
    const { jobs: [job] } = await claimDueHumanResumes({ ...options, now: now + 1 });
    const result = await processHumanResumeJob(job, {
      env: { WHATSAPP_AUTOMATION_MODE: "active" }, now: now + 1,
      completeHumanResumeImpl: (j, opts) => completeHumanResume(j, { ...options, ...opts, now: now + 1 }),
      sendYCloudPatientTextImpl: async () => assert.fail("no receipt for a reaction"),
      sendYCloudReviewAlertImpl: async () => assert.fail("no alert for a reaction"),
    });
    assert.equal(result.status, "no_action");
    const after = await getHumanResumeControl(input.phone, options);
    for (const key of ["status", "generation", "lastHumanAt", "holdingSent", "alertEventId", "alertDeliveredAt", "receiptAttemptedAt"]) {
      assert.equal(after[key], before[key], key);
    }
    assert.equal((await store.list({ prefix: "pending/" })).blobs.length, 0);
    assert.equal(after.handledEventId, "legacy-reaction");
    const next = await scheduleHumanResume({ ...input, eventId: "next-real-question", text: "Como funciona a consulta?",
      receivedAt: new Date(now + 2000).toISOString() }, { ...options, now: now + 2000 });
    assert.equal(next.status, "scheduled");
    const nextClaim = await claimDueHumanResumes({ ...options, now: now + 2001 });
    assert.equal(nextClaim.jobs[0].eventId, "next-real-question");
    assert.equal(nextClaim.jobs[0].preserveHumanOwnership, status === "waiting_human");
  });
}

test("silent completion cannot overwrite a concurrent human intervention", async () => {
  const store = memoryStore(), now = Date.parse("2026-10-04T15:00:00Z");
  const options = { getStoreImpl: () => store, now, delayMs: 1 };
  await scheduleHumanResume(sampleInput({ receivedAt: new Date(now).toISOString() }), options);
  const { jobs: [job] } = await claimDueHumanResumes({ ...options, now: now + 1 });
  const originalSet = store.setJSON.bind(store);
  let raced = false;
  store.setJSON = async (key, data, opts) => {
    if (!raced && key.startsWith("control/") && data.handledEventId === job.eventId) {
      raced = true;
      await markHumanTakeover({ phone: job.phone, eventId: "new-human" }, { ...options, now: now + 2 });
    }
    return originalSet(key, data, opts);
  };
  const result = await completeHumanResume(job, { ...options, controlStatus: "preserve" });
  assert.equal(result.status, "superseded");
  assert.equal((await getHumanResumeControl(job.phone, options)).generation, "new-human");
});

test("out-of-order inbound cannot replace a newer patient's question", async () => {
  const store = memoryStore();
  const options = { getStoreImpl: () => store, now: Date.parse("2026-07-28T15:05:00Z"), delayMs: 1 };
  await markHumanTakeover({ phone: sampleInput().phone, eventId: "earlier-human", at: "2026-07-28T14:55:00Z" }, options);
  await scheduleHumanResume(sampleInput({ eventId: "new", receivedAt: "2026-07-28T15:05:00Z" }), options);
  const older = await scheduleHumanResume(sampleInput({ eventId: "old" }), options);
  assert.equal(older.status, "superseded");
  const claim = await claimDueHumanResumes({ ...options, now: options.now + 2 });
  assert.equal(claim.jobs[0].eventId, "new");
});

test("queue, processor and outbound gate send one receipt and keep the human task pending", async () => {
  const store = memoryStore();
  const getStoreImpl = () => store;
  const start = Date.parse("2026-07-28T15:00:00Z");
  const sent = [];
  const alerts = [];
  let now = start + 600000;
  const dependencies = {
    env: { WHATSAPP_AUTOMATION_MODE: "active" },
    readConversationTurnsImpl: async () => ({ status: "completed", turns: [] }),
    getDurableConversationContextImpl: async () => ({ status: "completed", turns: [], pendingCommitments: [] }),
    callClassificationSheetsImpl: async () => ({ status: "completed", data: { relationship: { state: "new_lead", contactPreferenceChecked: true, neverBotReply: false } } }),
    isHumanResumeClaimCurrentImpl: async job => (await import("./human-resume-queue.mjs")).isHumanResumeClaimCurrent(job, { getStoreImpl }),
    updateHumanResumeDeliveryStateImpl: (job, updates) => updateHumanResumeDeliveryState(job, updates, { getStoreImpl, now }),
    completeHumanResumeImpl: (job, options) => completeHumanResume(job, { ...options, getStoreImpl, now }),
    sendYCloudReviewAlertImpl: async input => { alerts.push(input); return { status: "skipped", emailStatus: "completed" }; },
    sendControlledPatientReplyImpl: (input, options) => sendControlledPatientReply(input, { ...options, getStoreImpl, now, recordDurableConversationTurnImpl: async () => ({ status: "completed" }) }),
    sendYCloudPatientTextImpl: async input => { sent.push(input); return { status: "completed" }; },
    appendConversationTurnImpl: async () => ({ status: "completed" }),
  };
  await scheduleHumanResume(sampleInput({ text: "Quero agendar a consulta" }), { getStoreImpl, now: start });
  const first = (await claimDueHumanResumes({ getStoreImpl, now })).jobs[0];
  const result = await processHumanResumeJob(first, { ...dependencies, now });
  assert.equal(result.holdingSent, true);
  const control = await getHumanResumeControl(sampleInput().phone, { getStoreImpl });
  assert.equal(control.status, "waiting_human");
  assert.equal(control.holdingSent, true);
  assert.ok(control.receiptAttemptedAt);
  assert.equal((await store.list({ prefix: "pending/" })).blobs.length, 0);
  now = start + 40 * 60000;
  await scheduleHumanResume(sampleInput({ text: "E quais horários vocês têm?", eventId: "second-question", receivedAt: new Date(now).toISOString() }), { getStoreImpl, now });
  now += 600000;
  const second = (await claimDueHumanResumes({ getStoreImpl, now })).jobs[0];
  await processHumanResumeJob(second, { ...dependencies, now });
  assert.equal(sent.length, 1);
  assert.equal(alerts.length, 2);
  assert.equal((await getHumanResumeControl(sampleInput().phone, { getStoreImpl })).status, "waiting_human");
});

test("replayed inbound does not reset an existing job or its delivery state", async () => {
  const store = memoryStore();
  const options = { getStoreImpl: () => store, now: Date.parse("2026-07-28T15:00:00Z") };
  const first = await scheduleHumanResume(sampleInput(), options);
  const duplicate = await scheduleHumanResume(sampleInput(), { ...options, now: options.now + 11 * 60000 });
  assert.equal(duplicate.status, "duplicate");
  assert.equal(duplicate.dueAt, first.dueAt);
});

test("a waiting-human conversation can evaluate a new question without losing the earlier handoff", async () => {
  const store = memoryStore();
  const options = { getStoreImpl: () => store, now: Date.parse("2026-07-28T15:00:00Z"), delayMs: 1 };
  await scheduleHumanResume(sampleInput(), options);
  const claim = await claimDueHumanResumes({ ...options, now: options.now + 1 });
  await completeHumanResume(claim.jobs[0], { ...options, controlStatus: "waiting_human" });
  const scheduled = await scheduleHumanResume(sampleInput({ eventId: "new-question", receivedAt: "2026-07-28T15:10:00Z" }), { ...options, now: options.now + 600000 });
  assert.equal(scheduled.status, "scheduled");
  const next = await claimDueHumanResumes({ ...options, now: options.now + 600001 });
  assert.equal(next.jobs[0].preserveHumanOwnership, true);
});

test("completion cannot overwrite a human message arriving between read and write", async () => {
  const store = memoryStore();
  const options = { getStoreImpl: () => store, now: Date.parse("2026-07-28T15:00:00Z"), delayMs: 1 };
  await scheduleHumanResume(sampleInput(), options);
  const claim = await claimDueHumanResumes({ ...options, now: options.now + 1 });
  const originalSet = store.setJSON.bind(store);
  let raced = false;
  store.setJSON = async (key, data, opts) => {
    if (!raced && key.startsWith("control/") && data.status === "bruna_resumed") {
      raced = true;
      await markHumanTakeover({ phone: sampleInput().phone, eventId: "human-new" }, { ...options, now: options.now + 3 });
    }
    return originalSet(key, data, opts);
  };
  const completion = await completeHumanResume(claim.jobs[0], { ...options, controlStatus: "bruna_resumed" });
  assert.equal(completion.status, "superseded");
  assert.equal((await getHumanResumeControl(sampleInput().phone, options)).generation, "human-new");
});

function sampleInput(overrides = {}) {
  return {
    phone: "+5511900000000",
    from: "+5511961957144",
    eventId: "patient-event-1",
    patientName: "Maria",
    text: "Como funciona a consulta?",
    messageType: "text",
    platform: "Meta",
    reference: "M26F01W-C06H01",
    procedure: "lifting_facial",
    recentConversation: [
      {
        role: "assistant",
        source: "equipe_humana",
        text: "Olá, Maria. Como posso ajudar?",
      },
      {
        role: "patient",
        source: "paciente",
        text: "Como funciona a consulta?",
      },
    ],
    receivedAt: "2026-07-28T15:00:00.000Z",
    ...overrides,
  };
}

test("queues the latest patient message for at least ten minutes", async () => {
  const store = memoryStore();
  const getStoreImpl = () => store;
  const now = Date.parse("2026-07-28T15:00:00.000Z");

  await markHumanTakeover(
    {
      phone: "+5511900000000",
      eventId: "human-event-1",
      at: new Date(now).toISOString(),
    },
    { getStoreImpl, now },
  );
  const scheduled = await scheduleHumanResume(sampleInput(), {
    getStoreImpl,
    now,
  });

  assert.equal(scheduled.status, "scheduled");
  assert.equal(
    scheduled.dueAt,
    "2026-07-28T15:10:00.000Z",
  );
  assert.equal(
    (
      await claimDueHumanResumes({
        getStoreImpl,
        now: now + 9 * 60 * 1_000,
      })
    ).jobs.length,
    0,
  );

  const claim = await claimDueHumanResumes({
    getStoreImpl,
    now: now + 10 * 60 * 1_000,
  });
  assert.equal(claim.jobs.length, 1);
  assert.equal(claim.jobs[0].eventId, "patient-event-1");
});

test("a delayed human resume keeps the latest twenty bilateral turns", async () => {
  const store = memoryStore();
  const getStoreImpl = () => store;
  const now = Date.parse("2026-08-13T15:00:00.000Z");
  const recentConversation = Array.from(
    { length: 20 },
    (_value, index) => ({
      role: index % 2 === 0 ? "assistant" : "patient",
      source: index % 2 === 0 ? "equipe_humana" : "paciente",
      text: `Mensagem ${index + 1}`,
    }),
  );

  await markHumanTakeover(
    {
      phone: "+5511900000000",
      eventId: "human-event-context",
    },
    { getStoreImpl, now },
  );
  await scheduleHumanResume(
    sampleInput({
      recentConversation,
      receivedAt: "2026-08-13T15:00:00.000Z",
    }),
    { getStoreImpl, now, delayMs: 1 },
  );

  const claim = await claimDueHumanResumes({
    getStoreImpl,
    now: now + 2,
  });

  assert.equal(claim.jobs[0].recentConversation.length, 20);
  assert.equal(
    claim.jobs[0].recentConversation[0].text,
    "Mensagem 1",
  );
  assert.equal(
    claim.jobs[0].recentConversation[19].text,
    "Mensagem 20",
  );
});

test("a newer patient message restarts the ten-minute preference window", async () => {
  const store = memoryStore();
  const getStoreImpl = () => store;
  const now = Date.parse("2026-08-26T22:00:00.000Z");

  await markHumanTakeover(
    {
      phone: "+5511900000000",
      eventId: "human-event-window",
      at: new Date(now - 5 * 60 * 1_000).toISOString(),
    },
    { getStoreImpl, now },
  );
  await scheduleHumanResume(
    sampleInput({
      eventId: "patient-event-first",
      text: "Qual é o valor?",
      receivedAt: new Date(now).toISOString(),
    }),
    { getStoreImpl, now },
  );
  const secondPatientAt = now + 8 * 60 * 1_000;
  const scheduled = await scheduleHumanResume(
    sampleInput({
      eventId: "patient-event-second",
      text: "Seria o valor aproximado da cervicoplastia.",
      receivedAt: new Date(secondPatientAt).toISOString(),
    }),
    { getStoreImpl, now: secondPatientAt },
  );

  assert.equal(
    scheduled.dueAt,
    "2026-08-26T22:18:00.000Z",
  );
  assert.equal(
    (
      await claimDueHumanResumes({
        getStoreImpl,
        now: secondPatientAt + 9 * 60 * 1_000,
      })
    ).jobs.length,
    0,
  );
  const claim = await claimDueHumanResumes({
    getStoreImpl,
    now: secondPatientAt + 10 * 60 * 1_000,
  });
  assert.equal(claim.jobs.length, 1);
  assert.equal(claim.jobs[0].eventId, "patient-event-second");
});

test("a new human message cancels a queued resume", async () => {
  const store = memoryStore();
  const getStoreImpl = () => store;
  const now = Date.parse("2026-07-28T15:00:00.000Z");

  await markHumanTakeover(
    {
      phone: "+5511900000000",
      eventId: "human-event-1",
    },
    { getStoreImpl, now },
  );
  await scheduleHumanResume(sampleInput(), {
    getStoreImpl,
    now,
    delayMs: 1,
  });
  await markHumanTakeover(
    {
      phone: "+5511900000000",
      eventId: "human-event-2",
    },
    { getStoreImpl, now: now + 1 },
  );

  const claim = await claimDueHumanResumes({
    getStoreImpl,
    now: now + 2,
  });
  const control = await getHumanResumeControl(
    "+5511900000000",
    { getStoreImpl },
  );

  assert.equal(claim.jobs.length, 0);
  assert.equal(control.status, "human_active");
  assert.equal(control.generation, "human-event-2");
});

test("an older inbound cannot recreate a resume after a newer human reply", async () => {
  const store = memoryStore();
  const getStoreImpl = () => store;
  const patientAt = Date.parse("2026-07-28T15:00:00.000Z");

  await markHumanTakeover(
    {
      phone: "+5511900000000",
      eventId: "human-before-patient",
      at: "2026-07-28T14:50:00.000Z",
    },
    { getStoreImpl, now: patientAt - 10 * 60 * 1_000 },
  );
  const baseline = await getHumanResumeControl(
    "+5511900000000",
    { getStoreImpl },
  );
  await markHumanTakeover(
    {
      phone: "+5511900000000",
      eventId: "human-after-patient",
      at: "2026-07-28T15:01:00.000Z",
    },
    { getStoreImpl, now: patientAt + 60 * 1_000 },
  );

  const scheduled = await scheduleHumanResume(
    sampleInput({
      expectedHumanGeneration: baseline.generation,
    }),
    {
      getStoreImpl,
      now: patientAt + 2 * 60 * 1_000,
      delayMs: 1,
    },
  );
  const claim = await claimDueHumanResumes({
    getStoreImpl,
    now: patientAt + 3 * 60 * 1_000,
  });

  assert.equal(scheduled.status, "superseded");
  assert.equal(scheduled.reason, "newer_human_activity");
  assert.equal(claim.jobs.length, 0);
});

test("a newer patient closing cancels the older queued resume", async () => {
  const store = memoryStore();
  const getStoreImpl = () => store;
  const now = Date.parse("2026-07-28T15:00:00.000Z");

  await markHumanTakeover(
    {
      phone: "+5511900000000",
      eventId: "human-event-1",
    },
    { getStoreImpl, now },
  );
  await scheduleHumanResume(sampleInput(), {
    getStoreImpl,
    now,
    delayMs: 1,
  });
  const cancellation = await cancelPendingHumanResume(
    "+5511900000000",
    { getStoreImpl },
  );
  const claim = await claimDueHumanResumes({
    getStoreImpl,
    now: now + 2,
  });
  const control = await getHumanResumeControl(
    "+5511900000000",
    { getStoreImpl },
  );

  assert.equal(cancellation.status, "completed");
  assert.equal(claim.jobs.length, 0);
  assert.equal(control.status, "human_active");
});

test("successful automatic continuation releases the human block", async () => {
  const store = memoryStore();
  const getStoreImpl = () => store;
  const now = Date.parse("2026-07-28T15:00:00.000Z");

  await markHumanTakeover(
    {
      phone: "+5511900000000",
      eventId: "human-event-1",
    },
    { getStoreImpl, now },
  );
  await scheduleHumanResume(sampleInput(), {
    getStoreImpl,
    now,
    delayMs: 1,
  });
  const claim = await claimDueHumanResumes({
    getStoreImpl,
    now: now + 1,
  });
  const completion = await completeHumanResume(
    claim.jobs[0],
    {
      getStoreImpl,
      now: now + 2,
      controlStatus: "bruna_resumed",
    },
  );
  const control = await getHumanResumeControl(
    "+5511900000000",
    { getStoreImpl },
  );

  assert.equal(completion.status, "completed");
  assert.equal(control.status, "bruna_resumed");
});

test("an immediate semantic continuation releases only the matching human generation", async () => {
  const store = memoryStore();
  const getStoreImpl = () => store;
  const now = Date.parse("2026-08-18T19:18:00.000Z");

  const takeover = await markHumanTakeover(
    {
      phone: "+5511900000000",
      eventId: "human-question-1",
    },
    { getStoreImpl, now },
  );
  await scheduleHumanResume(sampleInput(), {
    getStoreImpl,
    now,
    delayMs: 20 * 60 * 1_000,
  });

  const resumed = await markBrunaResumed(
    {
      phone: "+5511900000000",
      expectedHumanGeneration: takeover.generation,
    },
    { getStoreImpl, now: now + 1 },
  );
  const control = await getHumanResumeControl(
    "+5511900000000",
    { getStoreImpl },
  );
  const claim = await claimDueHumanResumes({
    getStoreImpl,
    now: now + 30 * 60 * 1_000,
  });

  assert.equal(resumed.status, "completed");
  assert.equal(control.status, "bruna_resumed");
  assert.equal(claim.jobs.length, 0);
});

test("an immediate semantic continuation cannot overwrite newer human activity", async () => {
  const store = memoryStore();
  const getStoreImpl = () => store;
  const now = Date.parse("2026-08-18T19:18:00.000Z");

  await markHumanTakeover(
    {
      phone: "+5511900000000",
      eventId: "human-question-1",
    },
    { getStoreImpl, now },
  );
  await markHumanTakeover(
    {
      phone: "+5511900000000",
      eventId: "human-reply-2",
    },
    { getStoreImpl, now: now + 1 },
  );

  const resumed = await markBrunaResumed(
    {
      phone: "+5511900000000",
      expectedHumanGeneration: "human-question-1",
    },
    { getStoreImpl, now: now + 2 },
  );
  const control = await getHumanResumeControl(
    "+5511900000000",
    { getStoreImpl },
  );

  assert.equal(resumed.status, "superseded");
  assert.equal(control.status, "human_active");
  assert.equal(control.generation, "human-reply-2");
});

test("queues a non-text message so it can alert the human later", async () => {
  const store = memoryStore();
  const getStoreImpl = () => store;
  const now = Date.parse("2026-07-28T15:00:00.000Z");

  await markHumanTakeover(
    {
      phone: "+5511900000000",
      eventId: "human-event-1",
    },
    { getStoreImpl, now },
  );
  const scheduled = await scheduleHumanResume(
    sampleInput({
      text: "",
      messageType: "image",
      eventId: "patient-image-1",
    }),
    {
      getStoreImpl,
      now,
      delayMs: 1,
    },
  );
  const claim = await claimDueHumanResumes({
    getStoreImpl,
    now: now + 1,
  });

  assert.equal(scheduled.status, "scheduled");
  assert.equal(claim.jobs.length, 1);
  assert.equal(claim.jobs[0].messageType, "image");
});

test("preserves a scheduled morning-resume marker", async () => {
  const store = memoryStore();
  const getStoreImpl = () => store;
  const now = Date.parse("2026-08-18T04:10:00.000Z");
  const delayMs = 7 * 60 * 60 * 1_000;

  const scheduled = await scheduleHumanResume(
    sampleInput({
      eventId: "night-patient-1",
      text: "Papada, valor?",
      morningResume: true,
      receivedAt: new Date(now).toISOString(),
    }),
    { getStoreImpl, now, delayMs },
  );
  const claim = await claimDueHumanResumes({
    getStoreImpl,
    now: now + delayMs,
  });

  assert.equal(scheduled.status, "scheduled");
  assert.equal(claim.jobs.length, 1);
  assert.equal(claim.jobs[0].morningResume, true);
  assert.equal(claim.jobs[0].text, "Papada, valor?");
});
