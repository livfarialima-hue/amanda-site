import test from "node:test";
import assert from "node:assert/strict";
import { beginRegistration, continueRegistration, processRegistrationReminders,
  registrationFields, maskRegistrationCpf } from "./appointment-registration.mjs";
import { validateOutboundReply } from "./outbound-reply-gate.mjs";
import { completeSelectedAppointment } from "../ycloud-webhook.mjs";

const HOUR = 3600000;
const start = Date.parse("2026-12-14T12:00:00Z");
const number = "529" + "982" + "247" + "25"; // synthetic checksum fixture
const input = {
  from: "+5500000000000", phone: "+5500000000001", professional: "amanda", opportunityId: "opp",
  selectionId: "evt", anchor: "in", text: "Opção 1", at: new Date(start).toISOString(),
  scheduledDate: "2026-12-16", scheduledTime: "10:00",
};

function setup() {
  let clock = start, last = { role: "user", eventId: "in" };
  const calls = [], map = new Map();
  const relationship = { registrationPending: true, neverBotReply: false, neverFollowUp: false, suspendAutomaticFollowUp: false,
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
    reply: async (args, { beforeSendImpl }) => {
      const validation = validateOutboundReply(args);
      assert.equal(validation.allowed, true, validation.reason);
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
      assert.equal(action, "record_pending_appointment_selection");
      return { ok: true, responseData: { created: true, opportunityId: "opp" } };
    },
    beginRegistrationImpl: args => beginRegistration(args, deps),
    completeReviewAlertImpl: async alert => alerts.push(alert.messageText),
    sendAppointmentEmailImpl: async () => {},
  });
  assert.equal(result.reserved, false);
  assert.match(calls[0], /nome completo e o CPF/);
  assert.doesNotMatch(alerts[0], /ficou agendada/);
  await beginRegistration(input, deps);
  assert.equal(calls.length, 1);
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
