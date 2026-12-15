import { readBrunaUserInput } from "../../../scripts/bruna-test-input.mjs";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { handleYCloudWebhook } from "../ycloud-webhook.mjs";
import { extractInboundText } from "./extract-inbound-text.mjs";
import { planAutomation } from "./whatsapp-automation.mjs";
import { metaLiftingEntry } from "./patient-replies.mjs";

// Signed synthetic inbound -> real webhook/policy/send boundary; no network or patient data.
async function exercise(t, { mode = "active", delivery = {}, message = {}, confirmCandidate = false } = {}) {
  const env = {
    YCLOUD_WEBHOOK_SECRET: "synthetic-welcome-secret", YCLOUD_API_KEY: "synthetic-key",
    GOOGLE_SHEETS_WEBHOOK_URL: "https://sheets.example.test/webhook", GOOGLE_SHEETS_WEBHOOK_SECRET: "synthetic-secret",
    WHATSAPP_AUTOMATION_MODE: mode, WHATSAPP_HUMAN_REPLY_GUARD_MS: "0",
    WHATSAPP_REPLY_DEBOUNCE_DETERMINISTIC_MS: "0", WHATSAPP_INBOUND_BACKGROUND_ENABLED: "false",
    WHATSAPP_ALERT_NUMBER: undefined, OPENAI_API_KEY: confirmCandidate ? "synthetic" : undefined,
  };
  const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  }
  t.after(() => { for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key]; else process.env[key] = value;
  } });
  t.mock.method(console, "log", () => {});
  const patientMessages = [], leads = [], previews = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const body = JSON.parse(options.body);
    if (url === env.GOOGLE_SHEETS_WEBHOOK_URL) {
      if (body.action === "append_lead") {
        leads.push(body);
        return Response.json({ ok: true, inserted: false, updated: false, routed: false, routeStatus: "pending",
          professional: "unknown", patientRelationship: { found: false, relationshipState: "unknown" }, ...delivery });
      }
      return Response.json({ ok: true });
    }
    if (url === "https://api.openai.com/v1/responses") {
      const input = readBrunaUserInput(body.input);
      const h = input.policyHints;
      previews.push(h);
      if (!h?.deterministicReplyPreview) return Response.json({}, { status: 503 });
      const decision = {
        route: "standard_reply", confidence: "high", automaticAllowed: true, urgent: false,
        professional: "amanda", procedure: h.deterministicReplyProcedure || "",
        replyCode: h.deterministicReplyCode,
        suggestedReply: h.deterministicReplyPreview,
        reviewReason: "",
        conversationState: { activeTopic: "avaliação", patientAct: "statement", refersToEventId: "",
          lastClinicQuestion: "", lastClinicOffer: "", unresolvedQuestions: [], factsAlreadyProvided: [],
          owner: "bruna", nextExpectedAction: "aguardar", ambiguity: "", contextConfidence: "high" },
      };
      return Response.json({ model: "synthetic", output: [{ type: "message", content: [
        { type: "output_text", text: JSON.stringify(decision) },
      ] }] });
    }
    assert.equal(url, "https://api.ycloud.com/v2/whatsapp/messages");
    assert.equal(body.to, "+5511900000097");
    patientMessages.push(body.text.body);
    return Response.json({ status: "accepted" });
  });
  const rawBody = JSON.stringify({ id: "synthetic-welcome", type: "whatsapp.inbound_message.received",
    createTime: "2026-10-04T16:05:00Z", whatsappInboundMessage: {
      id: "synthetic-welcome-message", wamid: "synthetic-welcome-wamid", from: "+5511900000097", to: "+5511900000001",
      sendTime: "2026-10-04T16:05:00Z", type: "unsupported", customerProfile: { name: "Rosana" },
      errors: [{ code: 131060, message: "Synthetic provider detail" }], ...message,
    } });
  const timestamp = "1721908800";
  const signature = createHmac("sha256", env.YCLOUD_WEBHOOK_SECRET).update(`${timestamp}.${rawBody}`).digest("hex");
  const response = await handleYCloudWebhook(new Request("http://localhost/api/ycloud/webhook", {
    method: "POST", body: rawBody, headers: { "YCloud-Signature": `t=${timestamp},s=${signature}` },
  }));
  assert.equal(response.status, 200);
  return { result: await response.json(), patientMessages, leads, previews };
}

test("unavailable first contact welcomes once without inventing interest or routing", async t => {
  const { result, patientMessages, leads } = await exercise(t);
  assert.equal(patientMessages.length, 1);
  assert.match(patientMessages[0], /^Olá, Rosana! Eu sou a Bruna/);
  assert.match(patientMessages[0], /A Dra\. Amanda Schroeder é cirurgiã plástica/);
  assert.match(patientMessages[0], /o que você gostaria de avaliar ou melhorar\?/);
  assert.equal((patientMessages[0].match(/\?/g) || []).length, 1);
  assert.doesNotMatch(patientMessages[0], /incomplet|reenvi|falha|131060|lifting|material|equipe foi avisada|garant/i);
  assert.equal(result.leadRouted, false);
  assert.equal(leads[0].lead.professional, null);
});

test("unavailable first contact never uses a commercial profile as a personal name", async t => {
  const { patientMessages } = await exercise(t, { message: { customerProfile: { name: "Imoveis" } } });
  assert.match(patientMessages[0], /^Olá! Eu sou a Bruna/);
  assert.doesNotMatch(patientMessages[0], /Imoveis/i);
});

for (const [label, delivery] of [
  ["prior clinic interaction", { updated: true }],
  ["known former patient", { patientRelationship: { found: true, relationshipState: "former_patient" } }],
]) test(`unavailable content preserves ${label} instead of restarting acquisition`, async t => {
  const { patientMessages } = await exercise(t, { delivery });
  assert.deepEqual(patientMessages, ["Como posso ajudar você agora?"]);
});

test("a known Daniel contact is not presented as an Amanda acquisition", async t => {
  const { patientMessages } = await exercise(t, { delivery: { professional: "daniel", routed: true } });
  assert.equal(patientMessages.length, 1);
  assert.doesNotMatch(patientMessages[0], /Amanda|cirurgiã/);
});

for (const [label, options] of [
  ["off", { mode: "off" }],
  ["shadow", { mode: "shadow" }],
  ["human takeover", { delivery: { humanTakeoverToday: true } }],
  ["opt out", { delivery: { patientRelationship: { neverBotReply: true } } }],
  ["active care", { delivery: { patientRelationship: { found: true, relationshipState: "active_postop" } } }],
]) test(`missing-content welcome respects ${label}`, async t => {
  const { patientMessages } = await exercise(t, options);
  assert.deepEqual(patientMessages, []);
});

test("available nested text follows its actual cervical interest, never the missing-content welcome", async t => {
  const body = "Olá! Quero saber sobre lifting cervical com a Dra. Amanda. Ref. M26C01W-C07H01";
  const message = { type: "text", text: {}, content: { text: { body } } };
  assert.equal(extractInboundText(message), body);
  assert.equal(planAutomation({ messageType: "text", text: extractInboundText(message) }).procedure, "lifting_cervical");
  const { result, patientMessages, leads } = await exercise(t, { message, delivery: { professional: "amanda", routed: true } });
  assert.equal(result.missingInboundText, false);
  assert.equal(result.missingTextClarificationQueued, false);
  assert.equal(leads[0].lead.text, body);
  assert.notEqual(result.automation.reason, "unsupported_or_empty_message");
  assert.doesNotMatch(patientMessages.join(" "), /incomplet|reenvi|o que você gostaria de avaliar ou melhorar/i);
});

test("provider errors, referral copy and quoted context cannot become patient text", () => {
  assert.equal(extractInboundText({ type: "unsupported", errors: [{ message: "Quero lifting" }],
    referral: { headline: "Lifting facial", body: "Quero saber valores" }, context: { text: { body: "Preço" } } }), "");
  assert.equal(extractInboundText({ text: { body: "Pergunta atual" }, content: { text: { body: "Outro conteúdo" } } }), "Pergunta atual");
});

const facial = "Olá! Quero saber sobre lifting facial com a Dra. Amanda. Ref. M26F01W-C06H01";
const cervical = "Olá! Quero saber sobre lifting cervical com a Dra. Amanda. Ref. M26C01W-C07H01";
const h02 = body => body.replace(/H01$/, "H02");

async function fromAd(t, body, options = {}) {
  const { delivery, message, ...other } = options;
  return exercise(t, { confirmCandidate: true, ...other,
    message: { type: "text", text: { body }, ...message },
    delivery: { professional: "amanda", routeStatus: "resolved", routed: true, ...delivery } });
}

for (const [body, source, detail] of [
  [facial, "120251254720680627", /traços quer preservar/],
  [cervical, "120251248762170627", /contorno do pescoço e da mandíbula/],
]) {
  const [plain, reference] = body.split(" Ref. ");
  const message = { referral: { source_type: "ad", source_id: source, body: "Preço e agendamento" } };
  test("Meta keeps the opening when only the suffix is deleted: " + reference, async t => {
    const { result, patientMessages, leads, previews } = await fromAd(t, plain, { message });
    assert.equal(leads.length, 1);
    assert.equal(leads[0].lead.text, plain);
    assert.equal(leads[0].lead.reference, reference);
    assert.equal(leads[0].lead.platform, "Meta");
    assert.equal(leads[0].lead.referenceCategory, "meta_coded");
    assert.equal(result.automation.marketingPrefill, true);
    assert.equal(result.conversationAction.followupPolicy, "none");
    assert.equal(result.appointmentReviewQueued, false);
    assert.equal(result.appointmentNeedsPreference, false);
    assert.equal(previews[0].deterministicReplyCode, "MARKETING-PREFILL-OPENING-01");
    assert.equal(patientMessages.length, 1);
    assert.match(patientMessages[0], detail);
    assert.doesNotMatch(patientMessages[0], /R\$|horários?|agendar|Ref\.|M26|preço/i);
  });
  for (const [question, expected] of [
    ["Quais são os horários?", /Quais dias da semana e qual período/],
    ["Onde fica a clínica?", /Pais Leme, 215.*Pinheiros/],
  ]) test("Meta with mapped ID and deleted suffix answers only the appended FAQ: " + reference + " " + question, async t => {
    const { result, leads, patientMessages } = await fromAd(t, plain + "\n" + question, { message });
    assert.equal(leads[0].lead.reference, reference);
    assert.equal(patientMessages.length, 1);
    assert.match(patientMessages[0], expected);
    assert.doesNotMatch(patientMessages[0], /agendad[ao]|confirmad[ao]|R\$|Ref\.|M26|vagas/i);
    assert.equal(result.appointmentReviewQueued, false);
  });
  for (const opening of [plain, body]) {
    const label = reference + (opening === plain ? " by ad ID" : " with suffix");
    test("Meta price request from a minor is withheld for the team: " + label, async t => {
      const { result, patientMessages, leads, previews } = await fromAd(t,
        opening + "\nTenho 15 anos. Quanto custa a cirurgia?", { message });
      assert.equal(leads[0].lead.reference, reference);
      assert.equal(result.automation.reason, "pediatric_review");
      assert.equal(result.appointmentReviewQueued, false);
      assert.equal(result.appointmentNeedsPreference, false);
      assert.equal(result.conversationAction.followupPolicy, "none");
      assert.ok(!previews.some(p => /PRICE-RANGE/.test(p.deterministicReplyCode || "")));
      assert.deepEqual(patientMessages, []);
    });
    test("Meta answers both requested amounts for an adult: " + label, async t => {
      const { result, patientMessages } = await fromAd(t,
        opening + "\nTem como me passar o valor da consulta e da cirurgia?", { message });
      assert.equal(result.automation.reason, "consultation_question_bundle");
      assert.equal(patientMessages.length, 1);
      assert.match(patientMessages[0], /R\$ 500/);
      assert.match(patientMessages[0], body === facial ? /R\$ 42 mil/ : /R\$ 26 mil/);
      assert.equal(result.appointmentReviewQueued, false);
    });
  }
  test("A complete written variant wins over the original mapped ID: " + reference, async t => {
    const { leads } = await fromAd(t, h02(body), { message });
    assert.equal(leads[0].lead.reference, h02(reference));
  });
}

for (const [source, platform, category, reference] of [
  ["120000000000000013", "Meta", "meta_ad_id", "META-AD-120000000000000013"],
  ["", "WhatsApp direto", "whatsapp_uncoded", "WHATSAPP-DIRETO-SEM-CODIGO"],
]) test("A phrase alone never creates campaign credit: " + category, async t => {
  const { leads, result, previews } = await fromAd(t, facial.split(" Ref. ")[0], {
    message: source ? { referral: { source_type: "ad", source_id: source } } : {},
  });
  assert.equal(leads[0].lead.referenceCategory, category);
  assert.equal(leads[0].lead.reference, reference);
  assert.equal(leads[0].lead.platform, platform);
  assert.equal(result.automation.marketingPrefill, false);
  assert.notEqual(previews[0]?.deterministicReplyCode, "MARKETING-PREFILL-OPENING-01");
});

// The test model confirms the actual server preview. It cannot manufacture
// a passing message if the candidate is absent or vetoed at the send gate.
for (const [body, detail, source] of [
  [facial, /traços quer preservar/, "120251254720680627"],
  [cervical, /contorno do pescoço e da mandíbula/, "120251248762170627"],
  [h02(facial), /traços quer preservar/],
  [h02(cervical), /contorno do pescoço e da mandíbula/],
]) test("Meta first contact recognizes only the approved " + body.split("Ref. ")[1], async t => {
  const { result, patientMessages, leads, previews } = await fromAd(t, body, { message: source
    ? { referral: { source_type: "ad", source_id: source, body: "Preço e agendamento" } }
    : { customerProfile: { name: "Imoveis" } } });
  assert.equal(result.automation.marketingPrefill, true);
  assert.equal(result.appointmentReviewQueued, false);
  assert.equal(result.appointmentNeedsPreference, false);
  assert.equal(result.conversationAction.followupPolicy, "none");
  assert.equal(leads[0].lead.text, body);
  assert.equal(leads[0].lead.reference, body.split("Ref. ")[1]);
  assert.equal(previews[0].deterministicReplyCode, "MARKETING-PREFILL-OPENING-01");
  assert.equal(patientMessages.length, 1);
  assert.match(patientMessages[0], detail);
  assert.match(patientMessages[0], source ? /^Olá, Rosana! Eu sou a Bruna/ : /^Olá! Eu sou a Bruna/);
  assert.equal(patientMessages[0].match(/\?/g)?.length, 1);
  assert.doesNotMatch(patientMessages[0], /como posso te chamar|R\$|agendar|ref\.|M26|Imoveis|vagas|preço|promoção/i);
});

for (const [body, addition, expected, excluded] of [
  [facial, "Onde fica a clínica?", /Pais Leme, 215.*Pinheiros/, /horário|R\$/],
  [h02(cervical), "Qual o endereço?", /Pais Leme, 215.*Pinheiros/, /horário|R\$/],
  [h02(facial), "Faz consulta online?", /consulta online/i, /R\$|presencial/i],
  [cervical, "Tem estacionamento?", /estacionamento pago/, /gratuito/],
  [facial, "Quais os horários?", /Quais dias da semana e qual período/, /agendad[oa]|reserva|confirmado/i],
  [h02(cervical), "Quero agendar uma consulta", /Quais dias da semana e qual período/, /agendad[oa]|reserva|confirmado/i],
  [cervical, "Preciso me planejar financeiramente.", /valor da consulta ou sobre uma faixa/, /R\$|horário/],
  [h02(facial), "Quanto custa a consulta?", /consulta presencial.*R\$/, /mil|faixa/],
  [facial, "Quanto custa a cirurgia?", /lifting facial.*R\$/, /cervicoplastia/],
  [h02(cervical), "Quanto custa a cirurgia?", /cervicoplastia.*R\$/, /lifting facial/],
  [facial, "Aceita convênio?", /particular/i, /garantido/],
]) test("Meta uses the actual addition for " + body.slice(-13) + " " + addition, async t => {
  const full = body + "\n" + addition;
  const { result, patientMessages, leads, previews } = await fromAd(t, full);
  assert.equal(leads[0].lead.text, full);
  assert.equal(leads[0].lead.reference, body.split("Ref. ")[1]);
  assert.equal(result.appointmentReviewQueued, false);
  assert.notEqual(previews[0].deterministicReplyCode, "MARKETING-PREFILL-OPENING-01");
  assert.equal(patientMessages.length, 1);
  assert.match(patientMessages[0], expected);
  assert.doesNotMatch(patientMessages[0], excluded);
  assert.doesNotMatch(patientMessages[0], /M26|traços quer preservar|entender melhor sobre essa região/);
});

for (const addition of ["Onde fica? E qual o tempo de recuperação?", "Quero agendar na terça à tarde", "Não quero agendar."]) {
  test("Meta never substitutes a generic reply or new preference for " + addition, async t => {
    const { previews, patientMessages, result } = await fromAd(t, facial + " " + addition);
    assert.ok(previews.length);
    assert.notEqual(previews[0].deterministicReplyCode, "MARKETING-PREFILL-OPENING-01");
    assert.notEqual(previews[0].deterministicReplyCode, "AMANDA-AGENDA-PREFERENCE-01");
    assert.equal(result.appointmentReviewQueued, false);
    assert.deepEqual(patientMessages, []);
  });
}

for (const [condition, options] of [
  ["human", { delivery: { humanTakeoverToday: true } }],
  ["opt out", { delivery: { patientRelationship: { neverBotReply: true } } }],
  ["off", { mode: "off" }], ["shadow", { mode: "shadow" }],
  ["unavailable semantic review", { confirmCandidate: false }],
]) test("Meta first contact respects " + condition, async t => {
  const { patientMessages } = await fromAd(t, h02(cervical), options);
  assert.deepEqual(patientMessages, []);
});

test("known relationship does not receive the new acquisition message", async t => {
  const { patientMessages } = await fromAd(t, facial, {
    delivery: { patientRelationship: { found: true, relationshipState: "former_patient" } },
  });
  assert.doesNotMatch(patientMessages.join(" "), /traços quer preservar/);
});

test("Meta code, procedure, template and literal introduction must agree", () => {
  const input = { text: facial, procedure: "lifting_facial", reference: "M26F01W-C06H01" };
  for (const patch of [{ procedure: "lifting_cervical" }, { reference: "M26F01W-C01H01" },
    { reference: "M26F02S-C06H01" }, { reference: "M26F01W-C06H03" }, { reference: "G26LIFT" }]) {
    assert.equal(metaLiftingEntry({ ...input, ...patch }), null);
  }
  const plain = facial.split(" Ref. ")[0];
  assert.deepEqual(metaLiftingEntry({ ...input, text: plain, reference: h02(input.reference) }), {});
  for (const text of [plain + " Não quero agendar.", plain + " Estou com dor.", plain + " Onde fica a clínica? Não quero agendar.",
    plain + " Ref. M26F01W-C06H01X Onde fica a clínica?", cervical.split(" Ref. ")[0],
    facial + "X", "Ref. M26F01W-C06H01", facial.replace("saber", "perguntar"),
    facial + " Não quero agendar.", facial + " Quais os horários? Tenho 14 anos.", facial + " Onde fica? Estou com dor."]) {
    assert.deepEqual(metaLiftingEntry({ ...input, text }), {});
  }
});
