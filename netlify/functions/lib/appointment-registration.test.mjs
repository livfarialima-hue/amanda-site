import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { beginRegistration, continueRegistration, processRegistrationReminders,
  registrationFields, maskRegistrationCpf } from "./appointment-registration.mjs";
import { validateOutboundReply } from "./outbound-reply-gate.mjs";
import { completeSelectedAppointment, handleYCloudWebhook } from "../ycloud-webhook.mjs";
import { ensureReviewAlertSuggestion } from "./ycloud-review-alert.mjs";

const HOUR = 3600000;
const start = Date.parse("2026-12-14T12:00:00Z");
const number = "529" + "982" + "247" + "25"; // synthetic checksum fixture
const input = {
  from: "+5500000000000", phone: "+5500000000001", professional: "amanda", opportunityId: "opp",
  selectionId: "evt", anchor: "in", text: "Opção 1", at: new Date(start).toISOString(),
  scheduledDate: "2026-12-16", scheduledTime: "10:00",
};
const freshReceipt = {
  ok: true, created: true, duplicate: false, state: "selected_pending_human",
  selectionId: input.selectionId, opportunityId: input.opportunityId,
};

function setup() {
  let clock = start, last = { role: "user", eventId: "in" };
  const calls = [], map = new Map();
  const relationship = { registrationPending: true, contactPreferenceChecked: true, neverBotReply: false, neverFollowUp: false, suspendAutomaticFollowUp: false,
    relationshipState: "unknown", found: false };
  const deps = {
    env: { WHATSAPP_AUTOMATION_MODE: "active", APPOINTMENT_REGISTRATION_ENABLED: "true" },
    clock: () => clock,
    store: {
      async list() { return { blobs: [...map.keys()].map(key => ({ key })) }; },
      async getWithMetadata(key) { return structuredClone(map.get(key)); },
      async setJSON(key, data, opts) {
        const existing = map.get(key);
        if (opts.onlyIfNew ? !!existing : opts.onlyIfMatch !== existing?.etag) return { modified: false };
        map.set(key, { data: structuredClone(data), etag: (existing?.etag || 0) + 1 });
        return { modified: true };
      },
      async delete(key) { map.delete(key); },
    },
    memory: async () => ({ status: "completed", turns: [last] }),
    control: async () => null,
    noControl: async () => true,
    lookup: async () => ({ status: "completed", data: { relationship } }),
    reply: async (args, { beforeSendImpl, checkContactPreferenceImpl }) => {
      const validation = validateOutboundReply(args);
      assert.equal(validation.allowed, true, validation.reason);
      if (!await beforeSendImpl()) return { status: "superseded" };
      const preference = await checkContactPreferenceImpl();
      if (!preference.shouldSend) return { status: preference.status || "blocked" };
      if (!await beforeSendImpl()) return { status: "superseded" };
      calls.push(args.body);
      last = { role: "assistant", source: "bruna", eventId: args.eventId + ":bruna" };
      return { status: "completed" };
    },
  };
  return { deps, calls, map, relationship, advance: hours => { clock += hours * HOUR; },
    answer: async (text, overrides) => {
      const previous = last;
      last = { role: "user", eventId: "in-" + calls.length };
      return continueRegistration({ ...input, previous, text, anchor: last.eventId, ...overrides }, deps);
    } };
}

test("selection starts a request once, without using the profile as a full name", async () => {
  const { deps, calls } = setup();
  const alerts = [];
  const result = await completeSelectedAppointment({
    from: input.from, patientPhone: input.phone, professional: "amanda", opportunityId: "opp",
    patientName: "Nome do Perfil", eventId: "evt", at: input.at, text: input.text, anchor: "in",
    selection: { scheduledDate: input.scheduledDate, scheduledTime: input.scheduledTime, professional: "Dra. Amanda" },
  }, {
    deliverSheetsActionImpl: async action => {
      assert.equal(action, "record_checked_pending_appointment_selection");
      return { ok: true, responseData: freshReceipt };
    },
    beginRegistrationImpl: args => beginRegistration(args, deps),
    completeReviewAlertImpl: async alert => alerts.push(alert.messageText),
    sendAppointmentEmailImpl: async () => {},
  });
  assert.equal(result.reserved, false);
  assert.match(calls[0], /nome completo e o CPF/);
  assert.doesNotMatch(alerts[0], /ficou agendada/);
  const alert = ensureReviewAlertSuggestion({ messageText: alerts[0] });
  assert.match(alert, /Bruna já respondeu sobre o cadastro/);
  assert.doesNotMatch(alert, /Quais dias|para copiar|enviar por aqui/i);
  await beginRegistration(input, deps);
  assert.equal(calls.length, 1);
});

async function selectionReview({ text = input.text, silentConfirmation = false,
  pending = freshReceipt, email = { ok: true, responseData: { sent: true } } } = {}) {
  let notice, alert;
  const result = await completeSelectedAppointment({
    from: input.from, patientPhone: input.phone, professional: "amanda", opportunityId: "opp",
    eventId: input.selectionId, text, selection: { professional: "Dra. Amanda",
      scheduledDate: input.scheduledDate, scheduledTime: input.scheduledTime, silentConfirmation },
  }, {
    deliverSheetsActionImpl: async action => {
      assert.equal(action, "record_checked_pending_appointment_selection");
      return { ok: Boolean(pending), responseData: pending };
    },
    beginRegistrationImpl: async () => false,
    sendAppointmentEmailImpl: async data => {
      notice = data;
      if (email instanceof Error) throw email;
      return email;
    },
    completeReviewAlertImpl: async data => { alert = data; },
  });
  assert.equal(result.reserved, false);
  assert.equal(result.confirmationSent, false);
  assert.equal(alert.eventId, notice.eventId);
  assert.equal(ensureReviewAlertSuggestion(alert), notice.messageText);
  assert.doesNotMatch(alert.messageText, /quais dias|ficou agendada|confirmada|Ana Souza|\d{11}/i);
  return alert;
}

test("review after selection gives staff one separate draft for only the missing registration data", async () => {
  for (const [text, expected, banned] of [
    ["Opção 1", /nome completo e o CPF/, /horário/],
    ["Opção 1, Ana Souza", /do CPF/, /nome completo/],
    ["Opção 1, CPF " + number, /nome completo/, /CPF/],
    ["Opção 1, Ana Souza, CPF " + number, /A equipe vai conferir/, /CPF|nome completo|\?/],
  ]) {
    const alert = await selectionReview({ text });
    const [, draft] = alert.messageText.split("Sugestão para copiar após conferir:\n");
    assert.match(draft, expected);
    assert.doesNotMatch(draft, banned);
    assert.equal(alert.sendEmailCopy, false);
  }
});

test("pauses, ambiguous selection, replay or mismatched registration never request data or hours again", async () => {
  for (const options of [{ silentConfirmation: true }, { text: "Vou enviar depois" }, { text: "" },
    { pending: null }, { pending: { ...freshReceipt, created: false, duplicate: true } },
    { pending: { ...freshReceipt, opportunityId: "other" } }]) {
    const alert = await selectionReview(options);
    assert.match(alert.messageText, /SEM SUGESTÃO PRONTA/);
    assert.doesNotMatch(alert.messageText, /para copiar|enviar por aqui/i);
  }
});

test("an existing email receipt avoids a duplicate, an unconfirmed email keeps the backup channel", async () => {
  const duplicate = await selectionReview({ email: { ok: true, responseData: { duplicate: true } } });
  assert.equal(duplicate.sendEmailCopy, false);
  for (const email of [{ ok: false }, { ok: true, responseData: {} }, new Error("timeout")]) {
    assert.equal((await selectionReview({ email })).sendEmailCopy, true);
  }
});

test("registration reply requiring review keeps the document private and never restarts scheduling", async t => {
  const env = {
    YCLOUD_WEBHOOK_SECRET: "synthetic-registration", GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.example.test/webhook",
    GOOGLE_SHEETS_WEBHOOK_SECRET: "synthetic", WHATSAPP_AUTOMATION_MODE: "active",
    WHATSAPP_INBOUND_BACKGROUND_ENABLED: "false", APPOINTMENT_REGISTRATION_ENABLED: "false",
    WHATSAPP_ALERT_NUMBER: "", YCLOUD_API_KEY: "", OPENAI_API_KEY: "",
  };
  const saved = Object.entries(env).map(([key]) => [key, process.env[key]]);
  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  Object.assign(process.env, env);
  t.mock.method(console, "log", () => {});
  const alerts = [], effects = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const { action, alert } = JSON.parse(options.body);
    if (url !== env.GOOGLE_SHEETS_WEBHOOK_URL || /appointment/.test(action)) effects.push(action || "external");
    if (action === "send_review_alert_email") alerts.push(alert);
    return Response.json({ ok: true, sent: true, routed: true, routeStatus: "resolved",
      professional: "amanda", opportunityId: input.opportunityId });
  });
  const body = JSON.stringify({ id: "registration-test", type: "whatsapp.inbound_message.received",
    createTime: input.at, whatsappInboundMessage: { id: "registration-reply", sendTime: input.at,
      from: input.phone, to: input.from, type: "text", text: { body: number } } });
  const time = "1721908800";
  const signature = createHmac("sha256", env.YCLOUD_WEBHOOK_SECRET).update(time + "." + body).digest("hex");
  const previous = { role: "assistant", source: "bruna", text: "Pode me enviar o CPF?",
    eventId: "registration-" + "a".repeat(64) + "-1:bruna", at: input.at };
  const response = await handleYCloudWebhook(new Request("http://localhost/api/ycloud/webhook", {
    method: "POST", body, headers: { "YCloud-Signature": "t=" + time + ",s=" + signature },
  }), {}, {
    appendConversationTurnImpl: async turn => ({ status: "completed", historyBefore: [previous], historyAfter: [previous, turn] }),
  });
  const result = await response.json();
  assert.equal(result.registrationStatus, "review");
  assert.equal(result.appointmentReserved, false);
  assert.deepEqual(effects, []);
  assert.equal(alerts.length, 1);
  assert.match(alerts[0].messageText, /CADASTRO PARA CONSULTA.*SEM SUGESTÃO PRONTA/s);
  assert.doesNotMatch(alerts[0].messageText, /\d{11}|quais dias|para copiar/i);
});

test("name and CPF in either order, no document persisted or echoed, no reminder after completion", async () => {
  for (const nameFirst of [true, false]) {
    const { deps, calls, map, answer, advance } = setup();
    await beginRegistration(input, deps);
    const name = "João da Silva";
    assert.equal((await answer(nameFirst ? name : number)).status, "partial");
    assert.match(calls[1], nameFirst ? /o CPF/ : /nome completo/);
    assert.doesNotMatch(calls[1], nameFirst ? /nome completo/ : /CPF/);
    assert.equal((await answer(nameFirst ? number : name)).status, "received");
    assert.match(calls[2], /equipe vai conferir/);
    assert.ok(!JSON.stringify([...map.values(), calls]).includes(number));
    advance(3);
    await processRegistrationReminders(deps);
    assert.equal(calls.length, 3);
    assert.equal(map.size, 0);
  }
});

test("invalid or missing item stays pending, formatted CPF and full name work together", async () => {
  const formatted = number.replace(/(...)(...)(...)(..)/, "$1.$2.$3-$4");
  assert.equal(maskRegistrationCpf("CPF " + formatted), "CPF [CPF omitido]");
  assert.equal(maskRegistrationCpf(number), "[CPF omitido]");
  assert.equal(registrationFields("11111111111", true).cpf, false);
  assert.equal(registrationFields(number.slice(0,-1) + "8", true).cpf, false);
  for (const reply of ["Ana", "Bom dia", "Vou enviar", "Quero sim", "Meu CPF", "Tudo bem"]) {
    assert.equal(registrationFields(reply, true).name, false);
  }
  const { deps, calls, answer } = setup();
  await beginRegistration(input, deps);
  assert.equal((await answer("Ana Souza\nCPF: " + formatted)).status, "received");
  assert.equal(calls.length, 2);
});

test("one reminder after two hours even under concurrency, only missing item", async () => {
  const { deps, advance, calls, answer } = setup();
  await beginRegistration(input, deps);
  advance(1);
  await answer("Maria Souza");
  advance(1);
  await processRegistrationReminders(deps);
  assert.equal(calls.length, 2);
  advance(1);
  await Promise.all([processRegistrationReminders(deps), processRegistrationReminders(deps)]);
  advance(2);
  await processRegistrationReminders(deps);
  assert.equal(calls.length, 3);
  assert.doesNotMatch(calls[2], /nome/);
  assert.match(calls[2], /CPF/);
  assert.equal((await answer(number)).status, "received");
});

test("no reminder at night, after expiry, with takeover, changed choice, opt-out or another turn", async () => {
  for (const reason of ["night", "expired", "human", "changed", "known", "optout", "suspended", "off", "reply", "ambiguous", "wrongOpportunity"]) {
    const { deps, calls, advance, relationship, answer } = setup();
    await beginRegistration(input, deps);
    advance(reason === "night" ? 10 : reason === "expired" ? 24 : 3);
    if (reason === "human") deps.control = async () => ({ status: "human_active" });
    if (reason === "changed") relationship.registrationPending = false;
    if (reason === "known") relationship.relationshipState = "appointment_scheduled";
    if (reason === "optout") relationship.neverFollowUp = true;
    if (reason === "suspended") relationship.suspendAutomaticFollowUp = true;
    if (reason === "off") deps.env.WHATSAPP_AUTOMATION_MODE = "off";
    if (reason === "reply") await answer("Não quero mais");
    if (reason === "ambiguous") await answer("Posso enviar depois?");
    if (reason === "wrongOpportunity") await answer(number, { opportunityId: "other" });
    await processRegistrationReminders(deps);
    assert.equal(calls.length, 1, reason);
  }
});

test("no automatic effect without opt-in switch, fresh read or future slot", async () => {
  const { deps, calls } = setup();
  await beginRegistration({ ...input, scheduledDate: "2026-11-01" }, deps);
  await beginRegistration(input, { ...deps, env: { WHATSAPP_AUTOMATION_MODE: "active" } });
  await beginRegistration(input, { ...deps, lookup: async () => ({ status: "failed" }) });
  assert.deepEqual(calls, []);
});

test("cadastro e lembrete exigem confirmação explícita e atual da Central", async () => {
  for (const value of [undefined, false, "true", 1]) {
    const first = setup();
    first.relationship.registrationPending = value;
    assert.equal(await beginRegistration(input, first.deps), false);
    assert.equal(first.calls.length, 0);
    const retry = setup();
    assert.equal(await beginRegistration(input, retry.deps), true);
    retry.relationship.registrationPending = value;
    retry.advance(2);
    await processRegistrationReminders(retry.deps);
    assert.equal(retry.calls.length, 1);
  }
});

test("registration requires a verified preference, even when the other flags permit contact", async () => {
  for (const flags of [
    { contactPreferenceChecked: undefined },
    { contactPreferenceChecked: false },
    { neverBotReply: undefined },
    { neverBotReply: "false" },
    { neverBotReply: true },
  ]) {
    const { deps, calls, relationship } = setup();
    Object.assign(relationship, flags);
    assert.equal(await beginRegistration(input, deps), false);
    assert.deepEqual(calls, []);
  }
});

test("registration and its reminder stop if the preference changes or cannot be checked before sending", async () => {
  for (const reminder of [false, true]) {
    for (const failure of ["optout", "unverified", "missing", "exception"]) {
      const { deps, calls, relationship, advance } = setup();
      if (reminder) {
        assert.equal(await beginRegistration(input, deps), true);
        advance(2);
      }
      const lookup = deps.lookup;
      let reads = 0;
      deps.lookup = async () => {
        if (++reads === 1) return lookup();
        if (failure === "optout") relationship.neverBotReply = true;
        if (failure === "unverified") relationship.contactPreferenceChecked = false;
        if (failure === "missing") return null;
        if (failure === "exception") throw new Error("lookup unavailable");
        return lookup();
      };
      if (reminder) await processRegistrationReminders(deps);
      else assert.equal(await beginRegistration(input, deps), false);
      assert.equal(reads, 2);
      assert.equal(calls.length, reminder ? 1 : 0, failure);
    }
  }
});

test("choice with data requests only the missing item and never auto-confirms", async () => {
  for (const [text, missing] of [["Opção 1, Ana Souza", /do CPF/],
      ["Opção 1, CPF " + number, /nome completo/], ["Opção 1, Ana Souza, CPF " + number, /equipe vai conferir/]]) {
    const { deps, calls } = setup();
    await beginRegistration({ ...input, text }, deps);
    assert.match(calls[0], missing);
    assert.doesNotMatch(calls[0], /ficou agendada|está confirmada/);
  }
});

test("an overnight reminder waits for nine in São Paulo", async () => {
  const { deps, calls, advance } = setup();
  advance(9);
  await beginRegistration({ ...input, at: new Date(start + 9 * HOUR).toISOString() }, deps);
  advance(2);
  await processRegistrationReminders(deps);
  assert.equal(calls.length, 1);
  advance(13);
  await processRegistrationReminders(deps);
  assert.equal(calls.length, 2);
});

test("first name and a short document are insufficient, compound surnames are accepted", async () => {
  const { deps, calls, answer } = setup();
  await beginRegistration(input, deps);
  assert.equal((await answer("Ana")).status, "partial");
  assert.match(calls.at(-1), /nome completo e o CPF/);
  assert.equal((await answer("Ana Maria de Souza e Silva")).status, "partial");
  assert.equal((await answer("CPF 12345")).status, "partial");
  assert.match(calls.at(-1), /do CPF/);
  assert.doesNotMatch(calls.at(-1), /nome completo/);
});

test("a new patient message arriving during the last check cancels the reminder", async () => {
  const { deps, advance, calls } = setup();
  await beginRegistration(input, deps);
  advance(2);
  const { lookup, memory } = deps;
  let changed = false;
  deps.memory = async () => changed
    ? { status: "completed", turns: [{ role: "user", eventId: "new" }] } : memory();
  deps.lookup = async () => {
    changed = true;
    return lookup();
  };
  await processRegistrationReminders(deps);
  assert.equal(calls.length, 1);
});

test("no second reminder after partial reply or ambiguous provider outcome", async () => {
  for (const uncertain of [false, true]) {
    const { deps, advance, calls, answer } = setup();
    await beginRegistration(input, deps);
    advance(2);
    if (uncertain) deps.reply = async () => {
      calls.push("attempt");
      return { status: "failed", errorCode: "timeout" };
    };
    await processRegistrationReminders(deps);
    if (!uncertain) await answer("Ana Souza");
    const total = calls.length;
    advance(3);
    await processRegistrationReminders(deps);
    assert.equal(calls.length, total);
  }
});
