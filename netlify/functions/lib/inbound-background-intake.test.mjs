import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { handleYCloudWebhook } from "../ycloud-webhook.mjs";
import { processInboundRecoveryJob } from "../ycloud-recovery.mjs";
import { PENDING_AUDIO_TEXT } from "./patient-turn-context.mjs";

const secret = "synthetic-intake-secret";
const payload = {
  id: "synthetic-new-inbound",
  type: "whatsapp.inbound_message.received",
  createTime: "2026-09-24T23:00:00Z",
  whatsappInboundMessage: {
    id: "synthetic-message", from: "+5511900000000", to: "+5511900000001",
    type: "text", sendTime: "2026-09-24T23:00:00Z",
    text: { body: "Quero saber sobre lifting cervical com a Dra. Amanda." },
  },
};

function request(value = payload, headers = {}) {
  const body = JSON.stringify(value);
  const timestamp = "1790290800";
  const signature = createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
  return new Request("https://example.test/api/ycloud/webhook", {
    method: "POST", body,
    headers: { "content-type": "application/json", "YCloud-Signature": `t=${timestamp},s=${signature}`, ...headers },
  });
}

function setup(t, overrides = {}) {
  const values = {
    YCLOUD_WEBHOOK_SECRET: secret, WHATSAPP_AUTOMATION_MODE: "active",
    WHATSAPP_INBOUND_BACKGROUND_ENABLED: "true",
    GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.test/webhook", GOOGLE_SHEETS_WEBHOOK_SECRET: "synthetic-sheets",
    GOOGLE_SHEETS_APPEND_RETRY_DELAY_MS: "0", OPENAI_API_KEY: "", YCLOUD_API_KEY: "",
    WHATSAPP_INTERNAL_NUMBERS: "", WHATSAPP_INTERNAL_NUMBERS_EXTRA: "",
    ...overrides,
  };
  const previous = Object.fromEntries(Object.keys(values).map((key) => [key, process.env[key]]));
  Object.assign(process.env, values);
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  t.mock.method(console, "log", () => {});
  let remoteCalls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    remoteCalls++;
    throw new Error("Intake must not contact Sheets, the model or the message provider");
  });
  return () => remoteCalls;
}

function dependencies(overrides = {}) {
  return {
    appendConversationTurnImpl: async turn => ({ status: "completed", historyBefore: [], historyAfter: [turn] }),
    registerInboundRecoveryImpl: async () => ({ status: "completed", queueKey: "synthetic-key" }),
    markLatestInboundForReplyImpl: async () => ({ status: "completed" }),
    dispatchInboundRecoveryImpl: async () => ({ status: "dispatched", httpStatus: 202 }),
    ...overrides,
  };
}

for (const recovered of [true, false]) {
 for (const suffix of ["", "-missing-text-clarification"]) {
  test(`recovered delivery retains the canonical event and cannot resend an answered original (recovered=${recovered}, suffix=${suffix})`, async t => {
    setup(t, { YCLOUD_API_KEY: "synthetic", WHATSAPP_HUMAN_REPLY_GUARD_MS: "0", WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS: "0" });
    let memorized = null;
    const reads = [];
    t.mock.method(globalThis, "fetch", async (url, options) => {
      assert.equal(String(url), "https://sheets.test/webhook", "No patient send or model call");
      return Response.json({ ok: true, duplicate: true, duplicateReason: "message_id", routed: true,
        contentRecovered: recovered, messageEventId: "synthetic-original", professional: "amanda",
        routeStatus: "resolved", opportunityId: "synthetic-opp", humanTakeoverToday: false });
    });
    const result = await handleYCloudWebhook(request(), { livInboundBackground: true }, dependencies({
      readOutboundReplyStatusImpl: async ({ eventId }) => { reads.push(eventId); return eventId === `synthetic-original${suffix}` ? "sent" : "missing"; },
      appendConversationTurnImpl: async turn => { memorized = turn; return {status: "completed", historyBefore: [], historyAfter: [turn]}; },
    }));
    const body = await result.json();
    assert.equal(result.status, 200);
    assert.ok(reads.includes("synthetic-original"));
    assert.equal(body.aiActiveQueued, false);
    if (recovered) {
      assert.equal(memorized.eventId, "synthetic-original");
      assert.equal(memorized.text, payload.whatsappInboundMessage.text.body);
      assert.equal(memorized.at, payload.whatsappInboundMessage.sendTime);
    } else assert.equal(memorized, null);
  });
 }
}

test("signed inbound is persisted and acknowledged before slow downstream work starts", async (t) => {
  const remoteCalls = setup(t);
  const order = [];
  let stored;
  const response = await handleYCloudWebhook(request(), {}, dependencies({
    registerInboundRecoveryImpl: async (input, options) => {
      order.push("persist"); stored = input;
      assert.equal(options.recoveryDelayMs, 0);
      return { status: "completed", queueKey: "synthetic-key" };
    },
    markLatestInboundForReplyImpl: async () => { order.push("marker"); return { status: "completed" }; },
    dispatchInboundRecoveryImpl: async () => { order.push("dispatch"); return { status: "dispatched" }; },
  }));
  assert.equal(response.status, 202);
  const body = await response.json();
  assert.equal(body.automaticWorkFinished, false);
  assert.equal(body.aiActiveStatus, "deferred");
  assert.equal(body.leadRecorded, false);
  assert.equal(remoteCalls(), 0);
  assert.deepEqual(order, ["persist", "marker", "dispatch"]);
  assert.equal(stored.rawBody, JSON.stringify(payload));
  assert.equal(stored.eventId, payload.id);
  assert.equal(stored.primaryIntake, true);
});

for (const type of ["unsupported", "text"]) {
  test(`unavailable ${type} enters durable intake before slow downstream work`, async (t) => {
    const remoteCalls = setup(t);
    let stored;
    const value = { ...payload, whatsappInboundMessage: { ...payload.whatsappInboundMessage,
      type, text: {}, ...(type === "unsupported" ? {unsupported: {type: "unknown"}, errors: [{code: "131060"}]} : {}),
    }};
    const response = await handleYCloudWebhook(request(value), {}, dependencies({
      registerInboundRecoveryImpl: async (input) => {stored=input; return {status:"completed"};},
    }));
    assert.equal(response.status, 202);
    assert.equal((await response.json()).automaticWorkFinished, false);
    assert.equal(stored.rawBody, JSON.stringify(value));
    assert.equal(stored.primaryIntake, true);
    assert.equal(remoteCalls(), 0);
  });
}

for (const registration of [
  { status: "failed", reason: "storage_failed" },
  { status: "skipped", reason: "invalid_event" },
]) {
  test(`intake fails closed without durable persistence (${registration.status})`, async (t) => {
    const remoteCalls = setup(t);
    let dispatched = false;
    const response = await handleYCloudWebhook(request(), {}, dependencies({
      registerInboundRecoveryImpl: async () => registration,
      dispatchInboundRecoveryImpl: async () => { dispatched = true; },
    }));
    assert.equal(response.status, 503);
    assert.equal((await response.json()).received, false);
    assert.equal(dispatched, false);
    assert.equal(remoteCalls(), 0);
  });
}

test("dispatch failure remains retryable and never claims completion", async (t) => {
  setup(t);
  const response = await handleYCloudWebhook(request(), {}, dependencies({
    dispatchInboundRecoveryImpl: async () => ({ status: "dispatch_failed" }),
  }));
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.automaticWorkFinished, false);
  assert.equal(body.recoveryStatus, "pending");
});

test("a completed event is acknowledged without changing its marker or dispatching again", async (t) => {
  setup(t);
  let touched = false;
  const response = await handleYCloudWebhook(request(), {}, dependencies({
    registerInboundRecoveryImpl: async () => ({ status: "duplicate", reason: "already_completed" }),
    markLatestInboundForReplyImpl: async () => { touched = true; },
    dispatchInboundRecoveryImpl: async () => { touched = true; },
  }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ignoreReason, "already_completed");
  assert.equal(touched, false);
});

test("pending provider retry wakes the existing queue without claiming a patient reply", async (t) => {
  setup(t);
  const response = await handleYCloudWebhook(request(), {}, dependencies({
    registerInboundRecoveryImpl: async () => ({ status: "duplicate", reason: "already_pending" }),
  }));
  assert.equal(response.status, 202);
  assert.equal((await response.json()).automaticWorkFinished, false);
});

test("untrusted retry headers do not opt into the background execution budget", async (t) => {
  setup(t);
  const response = await handleYCloudWebhook(request(payload, {
    "X-LIV-Durable-Retry": "1", "X-LIV-Recovery": "1",
  }), {}, dependencies());
  assert.equal(response.status, 202);
});

test("bad signature, internal phone and missing event never enter the background queue", async (t) => {
  setup(t, { WHATSAPP_INTERNAL_NUMBERS: "+5511900000002" });
  let registered = false;
  const deps = dependencies({ registerInboundRecoveryImpl: async () => { registered = true; } });
  const invalid = await handleYCloudWebhook(request(payload, { "YCloud-Signature": "invalid" }), {}, deps);
  assert.equal(invalid.status, 401);
  const internal = await handleYCloudWebhook(request({ ...payload,
    whatsappInboundMessage: { ...payload.whatsappInboundMessage, from: "+5511900000002" },
  }), {}, deps);
  assert.equal((await internal.json()).ignoreReason, "internal_team_phone");
  const missing = await handleYCloudWebhook(request({ ...payload, id: "",
    whatsappInboundMessage: { ...payload.whatsappInboundMessage, id: "" },
  }), {}, deps);
  assert.equal(missing.status, 400);
  assert.equal(registered, false);
});

for (const [mode, flag] of [["active", ""], ["active", "false"], ["off", "true"], ["shadow", "true"]]) {
  test(`health reports direct processing for mode=${mode}, flag=${flag || "unset"}`, async (t) => {
    setup(t, { WHATSAPP_AUTOMATION_MODE: mode, WHATSAPP_INBOUND_BACKGROUND_ENABLED: flag });
    const response = await handleYCloudWebhook(new Request("https://example.test"), {});
    assert.equal((await response.json()).processingMode, "direct_with_background_completion");
  });
  test(`inbound keeps direct execution for mode=${mode}, flag=${flag || "unset"}`, async (t) => {
    setup(t, { WHATSAPP_AUTOMATION_MODE: mode, WHATSAPP_INBOUND_BACKGROUND_ENABLED: flag });
    let registered = false;
    const response = await handleYCloudWebhook(request(), {}, dependencies({
      registerInboundRecoveryImpl: async (input, options) => {
        registered = true;
        assert.equal(input.primaryIntake, false);
        assert.equal(options, undefined);
        return { status: "failed", reason: "storage_failed" };
      },
      dispatchInboundRecoveryImpl: async () => assert.fail("Default-off intake must not dispatch"),
    }));
    assert.equal(registered, true);
    assert.notEqual(response.status, 202);
  });
}

test("media keeps its existing guarded path", async (t) => {
  setup(t);
  for (const type of ["image", "audio", "video", "document", "reaction"]) {
    const response = await handleYCloudWebhook(request({ ...payload,
      whatsappInboundMessage: { ...payload.whatsappInboundMessage, type, text: { body: "" } },
    }), {}, dependencies({
      registerInboundRecoveryImpl: async () => assert.fail("No text job to persist"),
      dispatchInboundRecoveryImpl: async () => assert.fail("No background dispatch"),
    }));
    assert.notEqual(response.status, 202);
  }
});

for (const messageType of ["text", "unsupported"]) {
test(`worker crosses the real ${messageType} controller, awaits slow canonical confirmation and preserves human takeover`, async (t) => {
  setup(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const signed = request(messageType === "text" ? payload : {
    ...payload, whatsappInboundMessage: {...payload.whatsappInboundMessage, type: "unsupported", text: {}, unsupported: {}},
  });
  const job = { eventId: payload.id, phone: payload.whatsappInboundMessage.from, primaryIntake: true,
    rawBody: await signed.text(), signature: signed.headers.get("YCloud-Signature"),
    origin: "https://example.test", attempts: 1, createdAt: payload.createTime };
  let appendEntered;
  const entered = new Promise((resolve) => { appendEntered = resolve; });
  const actions = [];
  let aborted = false, completed = false, handlerResult;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(String(url), "https://sheets.test/webhook", "No model or patient send after takeover");
    const body = JSON.parse(options.body);
    actions.push(body.action);
    const confirmation = () => Response.json({ ok: true, inserted: true, routed: true,
      professional: "amanda", routeStatus: "resolved", opportunityId: "synthetic-opportunity",
      humanTakeoverToday: true, patientRelationship: { found: false } });
    if (body.action !== "append_lead") return confirmation();
    return new Promise((resolve, reject) => {
      options.signal.addEventListener("abort", () => {
        aborted = true; reject(new DOMException("timeout", "AbortError"));
      }, { once: true });
      setTimeout(() => resolve(confirmation()), 27_650);
      appendEntered();
    });
  });
  const pending = processInboundRecoveryJob(job, {
    now: Date.parse(payload.createTime),
    getLatestInboundReplyMarkerImpl: async () => ({ status: "completed", found: false }),
    processImpl: async (request, context) => {
      const response = await handleYCloudWebhook(request, context, dependencies({
        registerInboundRecoveryImpl: async () => ({ status: "duplicate", reason: "already_pending" }),
        dispatchInboundRecoveryImpl: async () => assert.fail("Worker must not re-enqueue itself"),
      }));
      handlerResult = await response.clone().json();
      return response;
    },
    completeInboundRecoveryImpl: async (_job, options) => {
      assert.equal(options.outcome, "human_takeover"); completed = true; return { status: "completed" };
    },
    rescheduleInboundRecoveryImpl: async () => assert.fail("Confirmed takeover needs no retry"),
  });
  await entered;
  t.mock.timers.tick(20_001);
  await Promise.resolve();
  assert.equal(aborted, false);
  assert.equal(completed, false);
  t.mock.timers.tick(7_650);
  const result = await pending;
  assert.equal(result.status, "completed");
  assert.equal(handlerResult.humanTakeoverToday, true);
  assert.equal(handlerResult.aiActiveQueued, false);
  assert.equal(actions.filter((action) => action === "append_lead").length, 1);
});
}


test('each accepted fragment is visible before background workers can dispatch', async t => {
  setup(t); const order=[];
  const response=await handleYCloudWebhook(request(),{},dependencies({
    appendConversationTurnImpl:async turn=>{order.push('memory');assert.equal(turn.text,payload.whatsappInboundMessage.text.body);assert.equal(turn.eventId,payload.id);return {status:'completed'};},
    dispatchInboundRecoveryImpl:async()=>{order.push('dispatch');return {status:'dispatched'};},
  }));
  assert.equal(response.status,202);assert.deepEqual(order,['memory','dispatch']);
});

test('intake memory failure is retriable instead of acknowledging incomplete context', async t => {
  setup(t); let dispatched=false;
  const response=await handleYCloudWebhook(request(),{},dependencies({
    appendConversationTurnImpl:async()=>({status:'failed'}),
    dispatchInboundRecoveryImpl:async()=>{dispatched=true;return {status:'dispatched'};},
  }));
  assert.equal(response.status,503);assert.equal(dispatched,false);
});


test('a worker with exhausted marker conflicts retries without replying or starting slow work',async t=>{
  const calls=setup(t);
  const response=await handleYCloudWebhook(request(),{livInboundBackground:true},dependencies({
    markLatestInboundForReplyImpl:async()=>({status:'failed',reason:'concurrent_update'}),
  }));
  assert.equal(response.status,503);assert.equal((await response.json()).error,'inbound_marker_conflict');assert.equal(calls(),0);
});

test('audio intake stores its signed event and a pending context before attempting transcription', async t => {
  setup(t, { WHATSAPP_AUDIO_TRANSCRIPTION_ENABLED: 'true' }); const order = [];
  const audio = { ...payload, whatsappInboundMessage: { ...payload.whatsappInboundMessage, type: 'audio', text: {} } };
  const response = await handleYCloudWebhook(request(audio), {}, dependencies({
    registerInboundRecoveryImpl: async input => { assert.equal(JSON.parse(input.rawBody).whatsappInboundMessage.type, 'audio'); order.push('durable'); return {status:'completed'}; },
    appendConversationTurnImpl: async turn => { assert.equal(turn.text,PENDING_AUDIO_TEXT); order.push('memory'); return {status:'completed'}; },
    transcribeYCloudAudioImpl: async () => assert.fail('Intake must not download or transcribe'),
    dispatchInboundRecoveryImpl: async () => { order.push('dispatch'); return {status:'dispatched'}; },
  }));
  assert.equal(response.status,202); assert.deepEqual(order,['durable','memory','dispatch']);
});

test('a retryable audio failure neither invents text nor sends a response', async t => {
  const calls = setup(t, { WHATSAPP_AUDIO_TRANSCRIPTION_ENABLED: 'true' });
  const audio = {...payload,whatsappInboundMessage:{...payload.whatsappInboundMessage,type:'audio',text:{}}};
  const response = await handleYCloudWebhook(request(audio), {livInboundBackground:true}, dependencies({
    transcribeYCloudAudioImpl: async()=>({status:'retry',text:''}),
    appendConversationTurnImpl: async()=>assert.fail('No fabricated transcript'),
  }));
  assert.equal(response.status,503); assert.equal((await response.json()).recoveryStatus,'pending'); assert.equal(calls(),0);
});

test('an unsigned audio event cannot trigger transcription or storage', async t => {
  const calls = setup(t, {WHATSAPP_AUDIO_TRANSCRIPTION_ENABLED:'true'});
  const audio={...payload,whatsappInboundMessage:{...payload.whatsappInboundMessage,type:'audio',text:{}}};
  const response=await handleYCloudWebhook(request(audio,{'YCloud-Signature':'invalid'}),{livInboundBackground:true},dependencies({
    transcribeYCloudAudioImpl:async()=>assert.fail('Unauthenticated transcription'),
    registerInboundRecoveryImpl:async()=>assert.fail('Unauthenticated storage'),
  }));
  assert.equal(response.status,401);assert.equal(calls(),0);
});

for (const uncertain of [false,true]) test(`human audio takes priority before transcription without confirming appointments or learning policy (uncertain=${uncertain})`,async t=>{
  setup(t,{WHATSAPP_AUDIO_TRANSCRIPTION_ENABLED:'true'});const actions=[],order=[];let memory;
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(String(url),'https://sheets.test/webhook');const input=JSON.parse(options.body);actions.push(input);
    return Response.json({ok:true,created:true});
  });
  const echo={id:'synthetic-human-audio',type:'whatsapp.smb.message.echoes',createTime:payload.createTime,
    whatsappMessage:{id:'synthetic-voice',type:'audio',from:'+5511900000001',to:'+5511900000000',sendTime:payload.createTime,audio:{}}};
  const response=await handleYCloudWebhook(request(echo),{},dependencies({
    markHumanTakeoverImpl:async()=>{order.push('pause');return {status:'completed'};},
    transcribeYCloudAudioImpl:async()=>{order.push('transcribe');return {status:uncertain?'uncertain':'transcribed',autoReplyEligible:!uncertain,text:'Consulta confirmada amanhã às 14h com a Dra. Amanda. O valor é R$ 500.'};},
    appendConversationTurnImpl:async turn=>{memory=turn;return {status:'completed',historyAfter:[turn]};},
  }));
  assert.equal(response.status,200);assert.deepEqual(order,['pause','transcribe']);
  const body=await response.json();assert.equal(body.appointmentSyncStatus,'not_detected');assert.equal(body.humanLearningStatus,'nothing_pending');
  assert.ok(actions.some(x=>x.action==='mark_human_takeover'));
  assert.equal(actions.some(x=>/reserve|confirm_appointment|learn|external_professional/.test(x.action)),false);
  assert.equal(memory.source,'human');
  if(uncertain)assert.doesNotMatch(memory.text,/confirmada|500/);else assert.match(memory.text,/Transcrição automática/);
});

test('a transcribed inbound keeps audio provenance in the ledger and yields to human ownership', async t => {
  setup(t, {WHATSAPP_AUDIO_TRANSCRIPTION_ENABLED:'true'}); const writes=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(String(url),'https://sheets.test/webhook');
    writes.push(JSON.parse(options.body));
    return Response.json({ok:true,inserted:true,routed:true,professional:'amanda',routeStatus:'resolved',
      opportunityId:'synthetic',humanTakeoverToday:true,patientRelationship:{found:false}});
  });
  const audio={...payload,whatsappInboundMessage:{...payload.whatsappInboundMessage,type:'audio',text:{}}};
  const response=await handleYCloudWebhook(request(audio),{livInboundBackground:true},dependencies({
    readOutboundReplyStatusImpl:async()=> 'missing',
    transcribeYCloudAudioImpl:async()=>({status:'transcribed',autoReplyEligible:true,text:'Qual o endereço da Clínica LIV?'}),
  }));
  const body=await response.json();assert.equal(body.humanTakeoverToday,true);assert.equal(body.aiActiveQueued,false);
  const append=writes.find(w=>w.action==='append_lead');
  assert.ok(append,JSON.stringify(body));assert.equal(append.lead.messageType,'audio');assert.match(append.lead.text,/^\[Transcrição automática de áudio\].*endereço/);
});

test('an ignored transcribed voice retains audio provenance for subsequent turns', async t => {
  setup(t, {WHATSAPP_AUDIO_TRANSCRIPTION_ENABLED:'true'}); let memory;
  const audio={...payload,whatsappInboundMessage:{...payload.whatsappInboundMessage,type:'audio',text:{}}};
  const response=await handleYCloudWebhook(request(audio),{livInboundBackground:true},dependencies({
    transcribeYCloudAudioImpl:async()=>({status:'transcribed',autoReplyEligible:true,text:'Vamos jantar amanhã às 14h?'}),
    appendConversationTurnImpl:async turn=>{memory=turn;return {status:'completed',historyAfter:[turn]};},
  }));
  const body=await response.json();assert.equal(body.ignored,true);assert.equal(memory.messageType,'audio');
  assert.equal(memory.source,'patient');assert.equal(body.appointmentReplySyncStatus,'not_detected');
});

test('direct mode retains human context before a failed secondary Sheets write', async t => {
  setup(t, { WHATSAPP_INBOUND_BACKGROUND_ENABLED: "false" });const order=[];
  t.mock.method(globalThis,'fetch',async()=>{order.push('sheets');return Response.json({ok:false,error:'synthetic_unavailable'},{status:503});});
  const echo={id:'synthetic-human-context',type:'whatsapp.smb.message.echoes',createTime:payload.createTime,
    whatsappMessage:{id:'synthetic-human-message',type:'text',from:'+5511900000001',to:'+5511900000000',sendTime:payload.createTime,text:{body:'Pode deixar, já enviei o endereço.'}}};
  const response=await handleYCloudWebhook(request(echo),{},dependencies({
    markHumanTakeoverImpl:async()=>{order.push('pause');return {status:'completed'};},
    appendConversationTurnImpl:async turn=>{order.push('memory');assert.equal(turn.source,'human');assert.equal(turn.text,echo.whatsappMessage.text.body);return {status:'completed',historyAfter:[turn]};},
  }));
  assert.equal(response.status,502);assert.deepEqual(order.slice(0,3),['pause','memory','sheets']);
});

test("patient arriving before the echo reaches Sheets stays with the team", async t => {
  setup(t);
  const destinations = [];
  t.mock.method(globalThis, "fetch", async url => {
    destinations.push(String(url));
    return Response.json({ ok: true, inserted: true, routed: true, professional: "amanda",
      routeStatus: "resolved", opportunityId: "synthetic", humanTakeoverToday: false,
      patientRelationship: { found: false } });
  });
  const response = await handleYCloudWebhook(request(), { livInboundBackground: true }, dependencies({
    getHumanResumeControlImpl: async () => ({ status: "human_active", generation: "team-1",
      lastHumanAt: new Date().toISOString() }),
  }));
  const result = await response.json();
  assert.equal(result.humanTakeoverToday, true);
  assert.equal(result.aiActiveQueued, false);
  assert.equal(result.automation.route, "human_takeover_active");
  assert.ok(destinations.every(url => url === "https://sheets.test/webhook"));
});

test("echo acknowledges before dispatch and survives a 28 second Sheets write in the worker", async t => {
  setup(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let job, dispatch, started;
  const startedPromise = new Promise(resolve => { started = resolve; });
  const order = [];
  const echo = { id: "synthetic-human", type: "whatsapp.smb.message.echoes", createTime: payload.createTime,
    whatsappMessage: { id: "synthetic-message", type: "text", from: "+5511900000001", to: "+5511900000000",
      sendTime: payload.createTime, text: { body: "Já enviei o endereço." } } };
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(String(url), "https://sheets.test/webhook");
    if (JSON.parse(options.body).action === "mark_human_takeover") {
      order.push("sheets");
      started();
      await new Promise((resolve, reject) => {
        options.signal.addEventListener("abort", () => reject(new DOMException("timeout", "AbortError")));
        setTimeout(resolve, 28000);
      });
    }
    return Response.json({ ok: true, marked: true });
  });
  const intake = await handleYCloudWebhook(request(echo), { waitUntil: p => { dispatch = p; } }, dependencies({
    markHumanTakeoverImpl: async () => { order.push("pause"); return { status: "completed" }; },
    appendConversationTurnImpl: async turn => { order.push("memory"); return { status: "completed", historyAfter: [turn] }; },
    registerInboundRecoveryImpl: async input => { order.push("store"); job = input; return { status: "completed" }; },
    dispatchInboundRecoveryImpl: () => new Promise(resolve => setTimeout(resolve, 100)),
  }));
  assert.equal(intake.status, 202);
  assert.deepEqual(order, ["pause", "memory", "store"]);
  t.mock.timers.tick(100);
  await dispatch;
  const pending = processInboundRecoveryJob({ ...job, attempts: 1 }, {
    now: Date.parse(payload.createTime),
    completeInboundRecoveryImpl: async () => ({ status: "completed" }),
    rescheduleInboundRecoveryImpl: async () => assert.fail("28 seconds fits the worker budget"),
  });
  await startedPromise;
  t.mock.timers.tick(28000);
  assert.equal((await pending).status, "completed");
  assert.deepEqual(order, ["pause", "memory", "store", "sheets"]);
});

test('failed human memory remains retryable before secondary writes', async t => {
  const remoteCalls=setup(t);
  const echo={id:'synthetic-human-memory-failure',type:'whatsapp.smb.message.echoes',createTime:payload.createTime,
    whatsappMessage:{id:'synthetic-human-message',type:'text',from:'+5511900000001',to:'+5511900000000',sendTime:payload.createTime,text:{body:'Vou conferir para você.'}}};
  const response=await handleYCloudWebhook(request(echo),{},dependencies({
    markHumanTakeoverImpl:async()=>({status:'completed'}),
    appendConversationTurnImpl:async()=>({status:'failed',historyAfter:[]}),
  }));
  assert.equal(response.status,503);assert.equal((await response.json()).error,'human_memory_pending');assert.equal(remoteCalls(),0);
});

test("EXT-1612 · a promessa da equipe e a assinatura são preservadas separadamente", async t => {
  const calls = setup(t);
  const memory = [], queue = [], pauses = [];
  const texts = ["A Dra está em cirurgia. Vamos conferir a agenda de 12/02.", "Equipe da clínica"];
  for (const [i, body] of texts.entries()) {
    const id = "synthetic-echo-" + i;
    const echo = { id, type:"whatsapp.smb.message.echoes", createTime:payload.createTime,
      whatsappMessage:{ id, type:"text", from:payload.whatsappInboundMessage.to,
        to:payload.whatsappInboundMessage.from, sendTime:payload.createTime, text:{body} } };
    const result = await handleYCloudWebhook(request(echo), {}, dependencies({
      markHumanTakeoverImpl:async input => { pauses.push(input.eventId); return {status:"completed"}; },
      appendConversationTurnImpl:async turn => { memory.push(turn); return {status:"completed", historyAfter:memory}; },
      registerInboundRecoveryImpl:async job => { queue.push(job); return {status:"completed"}; },
    }));
    assert.equal(result.status, 202);
    assert.equal((await result.json()).processingMode, "durable_human_echo");
  }
  assert.deepEqual(memory.map(turn=>turn.text), texts);
  assert.ok(memory.every(turn=>turn.source==="human"));
  assert.equal(new Set(pauses).size, 2);
  assert.equal(new Set(queue.map(job=>job.eventId)).size, 2);
  assert.ok(queue.every(job=>!job.humanEcho.appointment));
  assert.equal(calls(), 0);
});

const routingTurn = (source, text, secondsAgo) => ({
  role: source === "patient" ? "user" : "assistant", source, text,
  eventId: "synthetic-turn-" + secondsAgo,
  at: new Date(Date.parse(payload.createTime) - secondsAgo * 1000).toISOString(),
});
const priorExternal = routingTurn("patient", "Quero marcar com o Dr. Laerte na quinta.", 600);
const clinicTurn = routingTurn("human", "Vou conferir o retorno com a Dra. Amanda.", 300);
const clinicPromise = routingTurn("human", "A Dra está em cirurgia. Vou ver a agenda de 12/02.", 120);
const signature = routingTurn("human", "Equipe da clínica", 100);

for (const [label, history, texts] of [
  ["troca de volta para a clínica", [priorExternal, clinicTurn, clinicPromise, signature], ["Certo", "Muito obrigada"]],
  ["fala da equipe sem nome", [clinicPromise, signature], ["Olá", "Pode ser à tarde?", "Obrigada pelo aviso"]],
  ["menção antiga fora da janela", [{...priorExternal, at:"2026-07-01T12:00:00Z"}], ["Tudo bem"]],
  ["evento posterior à entrada", [{...priorExternal, at:"2026-09-25T01:00:00Z"}], ["Bom dia"]],
  ["retorno explícito da paciente", [priorExternal], ["Quero uma consulta com a Dra. Amanda amanhã"]],
]) test("EXT-1612 · " + label + " preserva a conversa sem envio automático", async t => {
  setup(t);
  const actions = [], destinations = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    destinations.push(String(url));
    const action = JSON.parse(options.body);
    actions.push(action);
    return Response.json({ok:true, inserted:true, routed:true, professional:"amanda",
      routeStatus:"resolved", opportunityId:"synthetic", humanTakeoverToday:true,
      patientRelationship:{found:true,professional:"amanda"}});
  });
  for (const [i, body] of texts.entries()) {
    const id = "synthetic-reply-" + i;
    const event = {...payload, id, whatsappInboundMessage:{...payload.whatsappInboundMessage,id,text:{body}}};
    const response = await handleYCloudWebhook(request(event), {livInboundBackground:true}, dependencies({
      readConversationTurnsImpl:async () => ({status:"completed",turns:history}),
      getHumanResumeControlImpl:async () => ({status:"human_active", generation:"g1", lastHumanAt:signature.at}),
    }));
    const result = await response.json();
    assert.equal(result.automation?.route, "human_takeover_active");
    assert.equal(result.aiActiveQueued, false);
  }
  assert.deepEqual(actions.filter(x=>x.action==="append_lead").map(x=>x.lead.eventId),
    texts.map((_,i)=>"synthetic-reply-"+i));
  assert.ok(!actions.some(x=>/external_professional|reserve|confirm_appointment/.test(x.action)));
  assert.ok(destinations.every(url=>url==="https://sheets.test/webhook"));
});

for (const [label, history, body, stored] of [
  ["pedido atual", [clinicTurn], "Quero consulta com a Dra. Marina Silva na quinta."],
  ["histórico externo mais recente", [clinicTurn, routingTurn("patient",priorExternal.text,120)], "Obrigada"],
  ["assinatura não muda o profissional", [priorExternal,signature], "Obrigada"],
  ["contexto legítimo salvo", [], "Pode ser de manhã?", {professional:"dr_laerte",displayName:"Dr. Laerte"}],
]) test("EXT-1612 · mantém o encaminhamento externo em caso de " + label, async t => {
  setup(t);
  const actions = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    actions.push(JSON.parse(options.body).action);
    return Response.json({ok:true});
  });
  const event = {...payload, whatsappInboundMessage:{...payload.whatsappInboundMessage,text:{body}}};
  const response = await handleYCloudWebhook(request(event), {livInboundBackground:true}, dependencies({
    readConversationTurnsImpl:async () => ({status:"completed",turns:history}),
    getExternalProfessionalContextImpl:async () => stored || null,
  }));
  const result = await response.json();
  assert.equal(result.ignoreReason, "external_professional_conversation");
  assert.equal(result.aiActiveQueued,false);
  assert.ok(!actions.includes("append_lead"));
});
