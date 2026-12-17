import assert from "node:assert/strict";
import test from "node:test";
import { createHmac } from "node:crypto";
import { handleYCloudWebhook, humanControlActiveToday } from "../ycloud-webhook.mjs";
import { markHumanTakeover, getHumanResumeControl } from "./human-resume-queue.mjs";
import { appendConversationTurn } from "./conversation-memory.mjs";
import { ensureReviewAlertSuggestion } from "./ycloud-review-alert.mjs";
import { getStore } from "@netlify/blobs";
import {
  registerInboundRecovery,
  checkpointEchoAppointment,
  claimDueInboundRecoveries,
  rescheduleInboundRecovery,
  completeInboundRecovery,
  ensureCareAlert,
} from "./inbound-recovery.mjs";
import { processInboundRecoveryJob } from "../ycloud-recovery.mjs";

// Exercise the installed SDK down to HTTP, rather than mocking setJSON's
// promised semantics. No network, credentials or patient data are used.
function transportStore() {
  const blobs = new Map();
  const requests = [];
  let revision = 0;
  const fetchImpl = async (input, options = {}) => {
    const url = new URL(input);
    assert.equal(url.hostname, "blobs.test");
    const key = decodeURIComponent(url.pathname.split("/").slice(3).join("/"));
    const method = String(options.method || "GET").toUpperCase();
    const headers = new Headers(options.headers);
    requests.push({ key, method, headers });
    const current = blobs.get(key);
    if (method === "GET" && !key) {
      const prefix = url.searchParams.get("prefix") || "";
      return Response.json({ blobs: [...blobs].filter(([k]) => k.startsWith(prefix))
        .map(([k, value]) => ({ key: k, etag: value.etag })) });
    }
    if (method === "GET") {
      return current
        ? new Response(current.body, { headers: { etag: current.etag } })
        : new Response(null, { status: 404 });
    }
    if (method === "PUT") {
      if ((headers.get("if-none-match") === "*" && current) ||
          (headers.has("if-match") && headers.get("if-match") !== current?.etag)) {
        return new Response(null, { status: 412 });
      }
      const etag = `"revision-${++revision}"`;
      blobs.set(key, { body: String(options.body), etag });
      return new Response(null, { headers: { etag } });
    }
    if (method === "DELETE") {
      blobs.delete(key);
      return new Response(null, { status: 204 });
    }
    assert.fail(`Unexpected HTTP method ${method}`);
  };
  const getStoreImpl = ({ name = "test", ...options } = {}) => getStore({
    ...options, name, siteID: "test-site", token: "test-token",
    edgeURL: "https://blobs.test", uncachedEdgeURL: "https://blobs.test",
    consistency: "strong", fetch: fetchImpl,
  });
  return { getStoreImpl, requests };
}

test("installed Blobs SDK preserves onlyIfNew over HTTP", async () => {
  const { getStoreImpl, requests } = transportStore();
  const store = getStoreImpl();
  const first = await store.setJSON("claim", { owner: "first" }, { onlyIfNew: true });
  const duplicate = await store.setJSON("claim", { owner: "duplicate" }, { onlyIfNew: true });
  assert.equal(requests[0].headers.get("if-none-match"), "*");
  assert.equal(first.modified, true);
  assert.equal(duplicate.modified, false);
  assert.deepEqual(await store.get("claim", { type: "json" }), { owner: "first" });
});

test("installed Blobs SDK admits only one concurrent owner of an etag", async () => {
  const { getStoreImpl, requests } = transportStore();
  const store = getStoreImpl();
  const initial = await store.setJSON("claim", { owner: "initial" }, { onlyIfNew: true });
  const results = await Promise.all(["worker-a", "worker-b"].map((owner) =>
    store.setJSON("claim", { owner }, { onlyIfMatch: initial.etag })));
  assert.equal(requests[1].headers.get("if-match"), initial.etag);
  assert.equal(results.filter((result) => result.modified).length, 1);
});

const incoming = {
  eventId: "synthetic-inbound-timeout", phone: "+5511900000000",
  rawBody: "{}", signature: "synthetic-signature", origin: "https://example.test",
};

function recoverableMessage(type, overrides = {}) {
  return JSON.stringify({ id: incoming.eventId, type: "whatsapp.inbound_message.received",
    whatsappInboundMessage: { from: incoming.phone, to: "+5511900000001", wamid: "synthetic-original",
      sendTime: "2026-09-25T20:00:00Z", type,
      ...(type === "text" ? { text: { body: "Quero saber sobre lifting cervical." } } : { errors: [{ code: "131060" }] }),
      ...overrides } });
}

function echoFixture(t, text = "Vou confirmar com a equipe e retorno por aqui.") {
  const { getStoreImpl } = transportStore();
  const now = Date.parse("2026-10-14T19:00:01Z");
  const settings = {
    WHATSAPP_INBOUND_BACKGROUND_ENABLED: "true", WHATSAPP_AUTOMATION_MODE: "active",
    YCLOUD_WEBHOOK_SECRET: "synthetic", GOOGLE_SHEETS_WEBHOOK_SECRET: "synthetic",
    GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.test/",
  };
  for (const [key, value] of Object.entries(settings)) {
    const old = process.env[key];
    process.env[key] = value;
    t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
  }
  const at = new Date(now - 1000).toISOString();
  const payload = { type: "whatsapp.smb.message.echoes", id: "synthetic-echo", createTime: at,
    whatsappMessage: { type: "text", text: { body: text }, from: "+5511900000001", to: incoming.phone,
      wamid: "wamid.synthetic-echo", sendTime: at } };
  const request = () => {
    const body = JSON.stringify(payload);
    const sig = createHmac("sha256", settings.YCLOUD_WEBHOOK_SECRET).update("1." + body).digest("hex");
    return new Request("https://example.test/api/ycloud/webhook", { method: "POST", body,
      headers: { "YCloud-Signature": "t=1,s=" + sig, "X-LIV-Durable-Retry": "1" } });
  };
  const calls = [], other = [], history = [];
  const state = { dispatches: 0, pauses: 0, failures: 0 };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (String(url) !== settings.GOOGLE_SHEETS_WEBHOOK_URL) {
      other.push(String(url)); throw new Error("unexpected network");
    }
    const body = JSON.parse(options.body);
    calls.push(body);
    if (body.action === "mark_human_takeover" && state.failures-- > 0) {
      throw new DOMException("timeout", "AbortError");
    }
    return Response.json({ ok: true, marked: true, created: false, reserved: true,
      appointmentId: body.appointment?.appointmentId, calendarSynced: true });
  });
  const deps = {
    getHumanResumeControlImpl: phone => getHumanResumeControl(phone, { getStoreImpl }),
    markHumanTakeoverImpl: input => { state.pauses++; return markHumanTakeover(input, { getStoreImpl, now }); },
    appendConversationTurnImpl: async input => {
      const result = await appendConversationTurn(input, { getStoreImpl, now });
      history.push(result);
      return result;
    },
    queueConversationArchiveImpl: async () => ({ status: "queued" }),
    registerInboundRecoveryImpl: (input, opts) => registerInboundRecovery(input, { getStoreImpl, now, ...opts }),
    dispatchInboundRecoveryImpl: async () => { state.dispatches++; return { status: "dispatch_failed" }; },
  };
  const intake = (overrides = {}, context = {}) => handleYCloudWebhook(request(), context, { ...deps, ...overrides });
  const claim = async (offset = 0) => (await claimDueInboundRecoveries({ getStoreImpl, now: now + offset })).jobs;
  const processJob = (job, overrides) => processInboundRecoveryJob(job, {
    now, processImpl: (req, ctx) => handleYCloudWebhook(req, ctx, deps),
    getLatestInboundReplyMarkerImpl: () => assert.fail("echo is not a patient message"),
    completeInboundRecoveryImpl: (j, opts) => completeInboundRecovery(j, { getStoreImpl, now, ...opts }),
    rescheduleInboundRecoveryImpl: (j, opts) => rescheduleInboundRecovery(j, { getStoreImpl, now, ...opts }),
    checkpointEchoAppointmentImpl: (j, r) => checkpointEchoAppointment(j, r, { getStoreImpl }),
    ...overrides,
  });
  return { intake, claim, processJob, calls, other, state, history, getStoreImpl, now, payload };
}

test("concurrent signed echoes pause the bot, record one turn and survive a failed dispatch without sending", async t => {
  const f = echoFixture(t);
  const responses = await Promise.all([f.intake(), f.intake()]);
  assert.deepEqual(responses.map(r => r.status), [202, 202]);
  assert.equal(f.state.dispatches, 1);
  assert.deepEqual(f.calls, []);
  assert.equal(f.history.at(-1).historyAfter.length, 1);
  const control = await getHumanResumeControl(incoming.phone, { getStoreImpl: f.getStoreImpl });
  assert.equal(humanControlActiveToday(control, f.now), true);
  assert.equal(humanControlActiveToday(control, Date.parse("2026-10-15T02:59Z")), true);
  assert.equal(humanControlActiveToday(control, Date.parse("2026-10-15T03:00Z")), false);
  assert.equal(humanControlActiveToday({ ...control, status: "bruna_resumed" }, f.now), false);
  const jobs = (await Promise.all([f.claim(), f.claim()])).flat();
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].humanEcho.appointment, null);
  assert.equal((await f.processJob(jobs[0])).status, "completed");
  assert.equal(f.state.pauses, 2);
  assert.equal(f.history.length, 2);
  assert.equal((await f.intake()).status, 200);
  assert.equal(f.calls.filter(c => c.action === "mark_human_takeover").length, 1);
  assert.equal(f.calls.filter(c => ["append_lead", "reserve_appointment_slot"].includes(c.action)).length, 0);
  assert.deepEqual(await f.claim(), []);
  assert.deepEqual(f.other, []);
});

test("no positive acknowledgement without pause, memory, archive and conditional storage", async t => {
  const f = echoFixture(t);
  for (const key of ["markHumanTakeoverImpl", "appendConversationTurnImpl",
    "queueConversationArchiveImpl", "registerInboundRecoveryImpl"]) {
    const response = await f.intake({ [key]: async () => ({ status: "failed" }) });
    assert.equal(response.status, 503, key);
  }
  assert.equal(f.state.dispatches, 0);
  assert.deepEqual(await f.claim(), []);
  assert.deepEqual(f.calls, []);
});

const receiptText = "Comprovante de Agendamento:\nNome: Paciente Sintetica\nData: 21/10/2026\nHorário: 10:00\nMédico: Dra. Amanda\nEndereço: Rua Pais Leme, 215";
test("receipt is reserved once before takeover and checkpointed across a Sheets timeout", async t => {
  const f = echoFixture(t, receiptText);
  f.state.failures = 1;
  assert.equal((await f.intake()).status, 202);
  assert.deepEqual(f.calls, []);
  const [first] = await f.claim();
  assert.equal(first.humanEcho.structured, true);
  assert.equal((await f.processJob(first)).status, "rescheduled");
  assert.deepEqual(f.calls.map(c => c.action), ["reserve_appointment_slot", "mark_human_takeover"]);
  assert.equal(f.calls[0].appointment.appointmentId, "manual-wamid.synthetic-echo");
  assert.equal((await f.intake()).status, 202);
  assert.deepEqual(await f.claim(59999), []);
  const [second] = await f.claim(60000);
  assert.equal(second.humanEcho.result.status, "completed");
  assert.equal(await checkpointEchoAppointment(first, { status: "stale" }, { getStoreImpl: f.getStoreImpl }), false);
  assert.equal((await f.processJob(second)).status, "completed");
  assert.equal(f.calls.filter(c => c.action === "reserve_appointment_slot").length, 1);
  assert.equal(f.calls.filter(c => c.action === "mark_human_takeover").length, 2);
  assert.deepEqual(f.other, []);
});

test("remote context survives the queue and cannot become an in-person reservation", async t => {
  const f = echoFixture(t, receiptText);
  await f.intake({ appendConversationTurnImpl: async turn => ({ status: "completed",
    historyAfter: [{ role: "user", text: "Preciso de teleconsulta." }, turn] }) });
  const [job] = await f.claim();
  assert.equal((await f.processJob(job)).status, "completed");
  assert.equal(f.calls.some(c => c.action === "reserve_appointment_slot"), false);
  assert.deepEqual(f.other, []);
});

test("an older echo still reaches history but cannot roll back a more recent human interaction", async t => {
  const f = echoFixture(t);
  await f.intake();
  const [job] = await f.claim();
  await markHumanTakeover({ phone: incoming.phone, eventId: "later-human", at: new Date(f.now).toISOString() },
    { getStoreImpl: f.getStoreImpl, now: f.now });
  assert.equal((await f.processJob(job)).status, "completed");
  assert.equal(f.calls.filter(c => c.action === "mark_human_takeover").length, 1);
  assert.equal(f.calls.some(c => c.action === "touch_appointment"), false);
  const control = await getHumanResumeControl(incoming.phone, { getStoreImpl: f.getStoreImpl });
  assert.equal(control.generation, "later-human");
  assert.deepEqual(f.other, []);
});

test("failed or expired team echoes trigger internal review only, with no patient reply suggestion", async t => {
  const f = echoFixture(t);
  await f.intake();
  const [job] = await f.claim();
  const alerts = [];
  const capture = async input => { alerts.push(input); return { status: "completed" }; };
  const result = await f.processJob(job, { now: f.now + 86400000,
    sendReviewAlertEmailCopyImpl: capture, sendYCloudReviewAlertImpl: capture });
  assert.equal(result.status, "alerted");
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].patientPhone, incoming.phone);
  assert.equal(alerts[0].from, f.payload.whatsappMessage.from);
  assert.match(alerts[0].messageText, /Não reenviar/);
  assert.equal(ensureReviewAlertSuggestion(alerts[1]), alerts[0].messageText);
  assert.doesNotMatch(alerts[0].messageText, /Olá|Sugestão/);
  assert.deepEqual(f.calls, []);
});

for (const [envelope, overrides] of [
  ["canonical", {}],
  ["content.text.body", { text: {}, content: { text: { body: "Quero saber sobre lifting cervical." } } }],
  ["content.text", { text: {}, content: { text: "Quero saber sobre lifting cervical." } }],
  ["message.text.body", { text: {}, message: { text: { body: "Quero saber sobre lifting cervical." } } }],
]) for (const terminal of [false, true]) {
  test(`a recovered signed ${envelope} survives an unavailable event (${terminal ? "completed" : "pending"})`, async () => {
    const { getStoreImpl } = transportStore();
    const now = Date.parse("2026-09-25T20:00:01Z");
    await registerInboundRecovery({ ...incoming, rawBody: recoverableMessage("unsupported") }, { getStoreImpl, now, recoveryDelayMs: 0 });
    const [oldJob] = (await claimDueInboundRecoveries({ getStoreImpl, now })).jobs;
    if (terminal) await completeInboundRecovery(oldJob, { getStoreImpl, now });
    const rawBody = recoverableMessage("text", overrides);
    const upgrade = await registerInboundRecovery({ ...incoming, rawBody, signature: "recovered-signature" }, { getStoreImpl, now, recoveryDelayMs: 0 });
    assert.equal(upgrade.status, "completed");
    // The older worker must not delete the recovered version when it finishes.
    await completeInboundRecovery(oldJob, { getStoreImpl, now });
    const [recovered] = (await claimDueInboundRecoveries({ getStoreImpl, now })).jobs;
    assert.equal(recovered.rawBody, rawBody);
    assert.equal(recovered.signature, "recovered-signature");
    await completeInboundRecovery(recovered, { getStoreImpl, now });
    assert.equal((await claimDueInboundRecoveries({ getStoreImpl, now })).jobs.length, 0);
    for (const type of ["text", "unsupported"]) {
      assert.equal((await registerInboundRecovery({ ...incoming, rawBody: recoverableMessage(type) }, { getStoreImpl, now })).reason, "already_completed");
    }
  });
}

test("recovery cannot change the original message identity or replace known text", async () => {
  for (const initial of ["unsupported", "text"]) for (const identity of [
    { wamid: "different-message" }, { from: "+5511900000088" },
    { to: "+5511900000088" }, { sendTime: "2026-09-25T20:00:05Z" },
    ...(initial === "text" ? [{}] : []),
  ]) {
    const { getStoreImpl } = transportStore();
    const now = Date.parse("2026-09-25T20:00:01Z");
    await registerInboundRecovery({ ...incoming, rawBody: recoverableMessage(initial) }, { getStoreImpl, now, recoveryDelayMs: 0 });
    const [job] = (await claimDueInboundRecoveries({ getStoreImpl, now })).jobs;
    await completeInboundRecovery(job, { getStoreImpl, now });
    const rawBody = recoverableMessage("text", { ...identity, text: {}, content: { text: { body: "Texto diferente" } } });
    assert.equal((await registerInboundRecovery({ ...incoming, rawBody }, { getStoreImpl, now })).reason, "already_completed");
  }
});

test("media, provider errors and referral copy cannot upgrade a completed unavailable event to text", async () => {
  for (const message of [
    { type: "image", image: { caption: "Legenda da foto" } },
    { type: "unsupported", errors: [{ message: "Quero lifting" }] },
    { type: "unsupported", referral: { headline: "Lifting cervical" } },
    { type: "reaction", reaction: { message_id: "old-message", emoji: "👍" } },
  ]) {
    const { getStoreImpl } = transportStore(), now = Date.parse("2026-09-25T20:00:01Z");
    await registerInboundRecovery({ ...incoming, rawBody: recoverableMessage("unsupported") }, { getStoreImpl, now, recoveryDelayMs: 0 });
    const [job] = (await claimDueInboundRecoveries({ getStoreImpl, now })).jobs;
    await completeInboundRecovery(job, { getStoreImpl, now });
    const result = await registerInboundRecovery({ ...incoming, rawBody: recoverableMessage(message.type, message) }, { getStoreImpl, now });
    assert.equal(result.reason, "already_completed");
    assert.equal((await claimDueInboundRecoveries({ getStoreImpl, now })).jobs.length, 0);
  }
});

test("recovered text waits for the old worker and a late completion cannot erase it", async () => {
  const { getStoreImpl } = transportStore();
  const now = Date.parse("2026-09-25T20:00:01Z");
  await registerInboundRecovery({ ...incoming, rawBody: recoverableMessage("unsupported") }, { getStoreImpl, now, recoveryDelayMs: 0 });
  const [old] = (await claimDueInboundRecoveries({ getStoreImpl, now })).jobs;
  await registerInboundRecovery({ ...incoming, rawBody: recoverableMessage("text") }, { getStoreImpl, now, recoveryDelayMs: 0 });
  assert.equal((await claimDueInboundRecoveries({ getStoreImpl, now })).jobs.length, 0);
  await completeInboundRecovery(old, { getStoreImpl, now });
  const [recovered] = (await claimDueInboundRecoveries({ getStoreImpl, now })).jobs;
  assert.equal(JSON.parse(recovered.rawBody).whatsappInboundMessage.type, "text");
  await completeInboundRecovery(recovered, { getStoreImpl, now });
  await completeInboundRecovery(old, { getStoreImpl, now });
  assert.equal((await registerInboundRecovery({ ...incoming, rawBody: recoverableMessage("text") }, { getStoreImpl, now })).reason, "already_completed");
});

test("durable intake preserves every signed byte and makes a new job immediately claimable", async () => {
  const { getStoreImpl } = transportStore();
  const rawBody = '  {"text":"Mensagem sintética"}\r\n';
  const now = Date.parse("2026-09-24T23:00:00Z");
  const result = await registerInboundRecovery({ ...incoming, rawBody, primaryIntake: true },
    { getStoreImpl, now, recoveryDelayMs: 0 });
  assert.equal(result.status, "completed");
  const [job] = (await claimDueInboundRecoveries({ getStoreImpl, now })).jobs;
  assert.equal(job.rawBody, rawBody);
  assert.equal(job.primaryIntake, true);
  assert.equal(job.dueAt, now);
});

for (const [field, length] of [["rawBody", 40_001], ["eventId", 301], ["signature", 2_001], ["origin", 1_001]]) {
  test(`durable intake rejects oversized ${field} without silently truncating it`, async () => {
    const { getStoreImpl, requests } = transportStore();
    const result = await registerInboundRecovery({ ...incoming, [field]: "x".repeat(length) }, { getStoreImpl });
    assert.equal(result.status, "skipped");
    assert.equal(result.reason, "invalid_event");
    assert.equal(requests.length, 0);
  });
}

for (const entryPoint of ["claim", "complete"]) {
  test(`a completed event cannot remain in the pending queue after a legacy race (${entryPoint})`, async () => {
    const { getStoreImpl } = transportStore();
    const now = Date.parse("2026-09-14T12:00:00Z");
    await registerInboundRecovery(incoming, { getStoreImpl, now, recoveryDelayMs: 0 });
    const [job] = (await claimDueInboundRecoveries({ getStoreImpl, now })).jobs;
    await completeInboundRecovery(job, { getStoreImpl, now, outcome: "human_takeover" });
    const store = getStoreImpl({ name: "liv-whatsapp-inbound-recovery-v1" });
    // Reproduce an unconditional write racing with the completion tombstone
    // in SDK 10.7.10, without changing the original terminal receipt.
    await store.setJSON(job.queueKey, { ...job, status: "pending", claimToken: "", claimUntil: 0 });
    if (entryPoint === "claim") {
      assert.equal((await claimDueInboundRecoveries({ getStoreImpl, now: now + 20 * 60_000 })).jobs.length, 0);
    } else {
      assert.equal((await completeInboundRecovery(job, { getStoreImpl, now })).duplicate, true);
    }
    assert.equal(await store.get(job.queueKey, { type: "json" }), null);
    assert.deepEqual(await registerInboundRecovery(incoming, { getStoreImpl, now }), {
      status: "duplicate", reason: "already_completed",
    });
  });
}

test("provider retry and recovery self-registration preserve the claimed job after timeout", async () => {
  const { getStoreImpl } = transportStore();
  const now = Date.parse("2026-09-14T12:00:00Z");
  const options = { getStoreImpl, now, recoveryDelayMs: 0 };
  assert.equal((await registerInboundRecovery(incoming, options)).status, "completed");
  const claims = await Promise.all([
    claimDueInboundRecoveries({ getStoreImpl, now }),
    claimDueInboundRecoveries({ getStoreImpl, now }),
  ]);
  const jobs = claims.flatMap((claim) => claim.jobs);
  assert.equal(jobs.length, 1);
  const job = jobs[0];
  assert.ok(job.claimUntil > now + 15 * 60_000,
    "An overlapping schedule cannot steal a lease from a still-running background invocation");
  const duplicate = await registerInboundRecovery(incoming, { ...options, now: now + 1_000 });
  assert.deepEqual(duplicate, { status: "duplicate", reason: "already_pending" });
  const result = await processInboundRecoveryJob(job, {
    now,
    getLatestInboundReplyMarkerImpl: async () => ({ status: "completed", found: false }),
    processImpl: async () => {
      assert.equal((await registerInboundRecovery(incoming, options)).reason, "already_pending");
      return Response.json({ leadRecorded: true, automaticWorkFinished: false, aiActiveStatus: "failed" });
    },
    rescheduleInboundRecoveryImpl: (claimed, retry) => rescheduleInboundRecovery(claimed, {
      ...retry, getStoreImpl, now: now + 2_000,
    }),
    completeInboundRecoveryImpl: async () => assert.fail("Timeout is not completion"),
  });
  assert.equal(result.status, "rescheduled");
  const [next] = (await claimDueInboundRecoveries({ getStoreImpl, now: now + 62_000 })).jobs;
  assert.ok(next, "Timed out work remains eligible for the next cycle");
  assert.equal(next.attempts, 2);
  assert.equal(next.createdAt, job.createdAt);
  assert.notEqual(next.claimToken, job.claimToken);
  assert.equal((await rescheduleInboundRecovery(job, { getStoreImpl, now })).status, "superseded");
  assert.equal((await completeInboundRecovery(next, { getStoreImpl, now: now + 63_000,
    outcome: "human_takeover" })).status, "completed");
  assert.deepEqual(await registerInboundRecovery(incoming, options), {
    status: "duplicate", reason: "already_completed",
  });
  assert.equal((await claimDueInboundRecoveries({ getStoreImpl, now: now + 600_000 })).jobs.length, 0);
});

test("two workers cannot send the same financial alert or use a different envelope", async () => {
  const { getStoreImpl } = transportStore();
  const event = { ...incoming, rawBody: recoverableMessage("text") };
  let attempts = 0;
  const notify = async () => {
    attempts += 1;
    return { status: "completed" };
  };
  await registerInboundRecovery(event, { getStoreImpl, recoveryDelayMs: 0 });
  const different = await ensureCareAlert({ ...event, rawBody: event.rawBody + " " }, notify, { getStoreImpl });
  assert.equal(different.status, "missing_intake");
  assert.equal(attempts, 0);
  await Promise.all([1, 2].map(() => ensureCareAlert(event, notify, { getStoreImpl })));
  const known = await ensureCareAlert(event, notify, { getStoreImpl });
  assert.equal(known.status, "completed");
  assert.equal(attempts, 1);
});

test("care alert survives a fresh worker claim and retries only confirmed rejections",async()=>{
  const cooldown = {status:"skipped",errorCode:"same_patient_cooldown"};
  for (const [first, expected] of [
    [{status:"completed",emailStatus:"completed"},1],
    [{status:"failed",emailStatus:"completed"},1],
    [{status:"completed",emailStatus:"failed",emailHttpStatus:403},1],
    [{status:"failed",emailStatus:"failed",httpStatus:403,emailHttpStatus:403},2],
    [{status:"failed",emailStatus:"failed"},1],
    [{...cooldown,emailStatus:"failed",emailHttpStatus:403},2],
    [{...cooldown,errorCode:"same_patient_alert_in_progress",emailStatus:"failed",emailHttpStatus:429},2],
    [{...cooldown,emailStatus:"completed"},1],
    [{...cooldown,emailStatus:"failed"},1],
    [{...cooldown,emailStatus:"failed",emailHttpStatus:500},1],
    [{...cooldown,errorCode:"human_takeover_active",emailStatus:"failed",emailHttpStatus:403},1],
    [{status:"failed",errorCode:"request_failed",emailStatus:"failed",emailHttpStatus:403},1]
  ]) {
    const {getStoreImpl}=transportStore();
    const now=Date.now();
    const job={...incoming,rawBody:recoverableMessage("text")};
    await registerInboundRecovery(job,{getStoreImpl,now,recoveryDelayMs:0});
    const claim=async at=>(await claimDueInboundRecoveries({getStoreImpl,now:at})).jobs[0];
    const a=await claim(now+1000);
    let requests=0;
    const notify=async()=>++requests===1?first:{status:"completed"};
    await ensureCareAlert(job,notify,{getStoreImpl});
    await rescheduleInboundRecovery(a,{getStoreImpl,now:now+1000,delayMs:1000});
    const b=await claim(now+600000);
    assert.ok(b && a.claimToken!==b.claimToken);
    await ensureCareAlert(job,notify,{getStoreImpl});
    assert.equal(requests,expected,JSON.stringify(first));
  }
});

for (const [mode, firstStatus] of [
  ["durable", 200], ["durable", 403], ["durable", 500], ["caption", 403], ["store down", 403],
]) {
  test(`urgent intake, receipt and replay: ${mode}, initial HTTP ${firstStatus}`, async t => {
    const { getStoreImpl } = transportStore();
    let now = Date.parse("2026-12-13T05:00:01Z");
    const env = {
      WHATSAPP_INBOUND_BACKGROUND_ENABLED: String(mode !== "store down"), WHATSAPP_AUTOMATION_MODE: "active",
      YCLOUD_WEBHOOK_SECRET: "synthetic", YCLOUD_API_KEY: "synthetic", OPENAI_API_KEY: "",
      GOOGLE_SHEETS_WEBHOOK_SECRET: "synthetic", GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.test/",
      WHATSAPP_ALERT_NUMBER: "+5511900099999", YCLOUD_ALERT_TEMPLATE_NAME: "synthetic",
      YCLOUD_ALERT_TEMPLATE_LANGUAGE: "pt_BR",
    };
    for (const [key, value] of Object.entries(env)) {
      const old = process.env[key];
      process.env[key] = value;
      t.after(() => { if (old === undefined) delete process.env[key]; else process.env[key] = old; });
    }
    const text = "Estou com falta de ar. Quanto custa a consulta?";
    const body = recoverableMessage(mode === "caption" ? "image" : "text", {
      sendTime: "2026-12-13T05:00:00Z",
      ...(mode === "caption" ? { errors: [], image: { caption: text } } : { text: { body: text } }),
    });
    const sig = createHmac("sha256", env.YCLOUD_WEBHOOK_SECRET).update("1." + body).digest("hex");
    const request = () => new Request("https://example.test/api/ycloud/webhook", {
      method: "POST", body, headers: { "YCloud-Signature": "t=1,s=" + sig },
    });
    const channels = [], unexpected = [], leads = [], commitments = [], emailIds = [], whatsappIds = [];
    let attempts = 0;
    t.mock.method(console, "log", () => {});
    t.mock.method(globalThis, "fetch", async (url, options) => {
      const data = JSON.parse(options.body);
      if (url === env.GOOGLE_SHEETS_WEBHOOK_URL) {
        if (data.action === "append_lead") leads.push(data.lead.eventId);
        if (data.action === "record_patient_commitment") commitments.push(data.commitment.requestId);
        if (data.action !== "send_review_alert_email") return Response.json({
          ok: true, inserted: attempts === 1, duplicate: attempts > 1, duplicateReason: "event_id",
          routeStatus: "resolved", routed: true, professional: "amanda", opportunityId: "synthetic",
          patientRelationship: { found: false }, turns: [],
        });
        channels.push("email");
        emailIds.push(data.alert.eventId);
      } else if (url === "https://api.ycloud.com/v2/whatsapp/messages" && data.to === env.WHATSAPP_ALERT_NUMBER) {
        channels.push("whatsapp");
        whatsappIds.push(data.externalId);
      } else {
        unexpected.push(url);
        throw Error("offline");
      }
      if (attempts === 1) return Response.json({ ok: true, status: "failed" }, { status: firstStatus });
      return url === env.GOOGLE_SHEETS_WEBHOOK_URL
        ? Response.json({ ok: true, sent: true, duplicate: false }) : Response.json({ status: "accepted" });
    });
    const deps = {
      queueConversationArchiveImpl: async () => ({ status: "queued" }),
      registerInboundRecoveryImpl: (input, opts) => mode === "store down" ? { status: "failed" }
        : registerInboundRecovery(input, { getStoreImpl, now, ...opts }),
      ensureCareAlertImpl: (input, notify) => ensureCareAlert(input, notify, { getStoreImpl }),
      appendConversationTurnImpl: input => appendConversationTurn(input, { getStoreImpl, now }),
      markLatestInboundForReplyImpl: async () => ({ status: "completed" }),
      dispatchInboundRecoveryImpl: async () => ({ status: "dispatched" }),
    };
    const intake = () => handleYCloudWebhook(request(), {}, deps);
    const claim = async () => (await claimDueInboundRecoveries({ getStoreImpl, now })).jobs;
    const processJob = job => processInboundRecoveryJob(job, {
      now, processImpl: (req, ctx) => handleYCloudWebhook(req, ctx, deps),
      getLatestInboundReplyMarkerImpl: async () => ({ status: "completed", found: false }),
      completeInboundRecoveryImpl: (j, opts) => completeInboundRecovery(j, { getStoreImpl, now, ...opts }),
      rescheduleInboundRecoveryImpl: (j, opts) => rescheduleInboundRecovery(j, { getStoreImpl, now, ...opts }),
    });
    if (mode !== "durable") {
      attempts++;
      const failure = await intake();
      assert.equal(failure.status, 503);
      const pending = await failure.json();
      assert.equal(pending.automaticWorkFinished, false);
      assert.equal(pending.recoveryStatus, mode === "caption" ? "skipped" : "failed");
      assert.deepEqual(await claim(), []);
      attempts++;
      const accepted = await intake();
      assert.equal(accepted.status, 200);
      const result = await accepted.json();
      assert.equal(result.automaticWorkFinished, true);
      assert.equal(result.duplicate, true);
      assert.equal(result.automation.reason, "possible_urgent_symptoms");
      assert.equal(result.imageAcknowledgementQueued, false);
      assert.deepEqual(leads, [incoming.eventId, incoming.eventId]);
      assert.deepEqual(commitments, [incoming.eventId, incoming.eventId]);
      assert.deepEqual(emailIds, [incoming.eventId, incoming.eventId]);
      assert.deepEqual(whatsappIds, Array(2).fill("liv-review-" + incoming.eventId));
      assert.deepEqual(unexpected, []);
      return;
    }
    assert.equal((await intake()).status, 202);
    const [first] = await claim();
    attempts++;
    assert.equal((await processJob(first)).status, "rescheduled");
    assert.deepEqual(channels, ["email", "whatsapp"]);
    now += 61_000;
    const [second] = await claim();
    assert.equal(second.careAlert.urgent, true);
    assert.equal(second.careAlert.rejected, firstStatus === 403);
    attempts++;
    const retry = await processJob(second);
    if (firstStatus === 403) {
      assert.equal(retry.status, "completed");
    } else {
      assert.equal(retry.status, "rescheduled");
      assert.deepEqual(channels, ["email", "whatsapp"]);
      now += 121_000;
      const [third] = await claim();
      assert.equal((await processJob(third)).status, "alerted");
    }
    assert.deepEqual(channels, ["email", "whatsapp", "email", "whatsapp"]);
    assert.equal((await (await intake()).json()).recoveryStatus, "already_completed");
    assert.deepEqual(await claim(), []);
    assert.deepEqual(unexpected, []);
  });
}

test("the alert-only retry survives a new worker claim without another patient attempt",async()=>{
  const {getStoreImpl}=transportStore(), now=Date.parse("2026-09-25T20:00:01Z");
  await registerInboundRecovery({...incoming,rawBody:recoverableMessage("text")},{getStoreImpl,now,recoveryDelayMs:0});
  const [first]=(await claimDueInboundRecoveries({getStoreImpl,now})).jobs;
  const deliveryReview={issue:"rejected_403",eventId:first.eventId,night:false};
  const result=await rescheduleInboundRecovery(first,{deliveryReview,delayMs:1000,getStoreImpl,now});
  assert.equal(result.status,"completed");
  const [next]=(await claimDueInboundRecoveries({getStoreImpl,now:now+1001})).jobs;
  assert.deepEqual(next.deliveryReview,deliveryReview);
  assert.equal(next.attempts,2);
});
