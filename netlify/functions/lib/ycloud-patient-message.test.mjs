import assert from "node:assert/strict";
import test from "node:test";
import {
  renderYCloudFollowupTemplateText,
  sendYCloudPatientFollowupTemplate,
  sendYCloudPatientText,
} from "./ycloud-patient-message.mjs";

test("sends a free-form text through YCloud with the expected envelope", async () => {
  let request;
  const result = await sendYCloudPatientText(
    {
      from: "+5511961957144",
      to: "+5511999999999",
      eventId: "evt_test_01",
      body: "Olá! Como posso ajudar?",
    },
    {
      env: { YCLOUD_API_KEY: "test-key" },
      fetchImpl: async (url, options) => {
        request = { url, options };
        return Response.json({status:"accepted"});
      },
    },
  );

  const payload = JSON.parse(request.options.body);

  assert.equal(result.status, "completed");
  assert.equal(
    request.url,
    "https://api.ycloud.com/v2/whatsapp/messages",
  );
  assert.equal(
    request.options.headers["X-API-Key"],
    "test-key",
  );
  assert.equal(payload.from, "+5511961957144");
  assert.equal(payload.to, "+5511999999999");
  assert.equal(payload.type, "text");
  assert.equal(payload.text.body, "Olá! Como posso ajudar?");
  assert.equal(payload.text.preview_url, false);
});

test("skips sending when configuration is incomplete", async () => {
  const result = await sendYCloudPatientText(
    {
      from: "+5511961957144",
      to: "+5511999999999",
      eventId: "evt_test_02",
      body: "Olá!",
    },
    {
      env: {},
      fetchImpl: async () => {
        throw new Error("fetch should not run");
      },
    },
  );

  assert.equal(result.status, "skipped");
  assert.equal(result.errorCode, "configuration_missing");
});

test("records provider acceptance as pending delivery without exposing its id", async () => {
  const result = await sendYCloudPatientText(
    {
      from: "+5511961957144",
      to: "+5511999999999",
      eventId: "evt_acceptance_01",
      body: "Olá!",
    },
    {
      env: { YCLOUD_API_KEY: "test-key" },
      fetchImpl: async () =>
        new Response(JSON.stringify({
          id: "provider-message-secret",
          status: "accepted",
          externalId: "liv-reply-evt_acceptance_01",
        }), { status: 200 }),
    },
  );

  assert.equal(result.status, "completed");
  assert.equal(result.deliveryState, "accepted_not_delivered");
  assert.match(result.providerMessageKey, /^sha256:[a-f0-9]{64}$/);
  assert.equal(
    JSON.stringify(result).includes("provider-message-secret"),
    false,
  );
});

test("blocks internal references at the final free-text transport boundary", async () => {
  const result = await sendYCloudPatientText(
    {
      from: "+5511961957144",
      to: "+5511999999999",
      eventId: "evt_internal_reference",
      body: "A referência M26F01W-C06H01 é um código interno do anúncio.",
    },
    {
      env: { YCLOUD_API_KEY: "test-key" },
      fetchImpl: async () => {
        throw new Error("fetch should not run");
      },
    },
  );

  assert.equal(result.status, "failed");
  assert.equal(result.errorCode, "internal_reference_exposure");
});

test("sends an approved follow-up template with the edited message as its body variable", async () => {
  let request;
  const result = await sendYCloudPatientFollowupTemplate(
    {
      from: "+5511961957144",
      to: "+5511999999999",
      eventId: "followup_old_01",
      body: "Oi! Posso continuar de onde paramos?",
    },
    {
      env: {
        YCLOUD_API_KEY: "test-key",
        YCLOUD_FOLLOWUP_TEMPLATE_NAME: "retomada_manual_bruna_v1",
        YCLOUD_FOLLOWUP_TEMPLATE_LANGUAGE: "pt_BR",
      },
      fetchImpl: async (url, options) => {
        request = { url, options };
        return Response.json({status:"accepted"});
      },
    },
  );
  const payload = JSON.parse(request.options.body);

  assert.equal(result.status, "completed");
  assert.equal(payload.type, "template");
  assert.equal(payload.template.name, "retomada_manual_bruna_v1");
  assert.equal(payload.template.language.code, "pt_BR");
  assert.deepEqual(payload.template.components, [
    {
      type: "body",
      parameters: [
        {
          type: "text",
          text: "Oi! Posso continuar de onde paramos?",
        },
      ],
    },
  ]);
  assert.equal(
    renderYCloudFollowupTemplateText(
      "Oi! Posso continuar de onde paramos?",
    ),
    "Retomando nosso contato pela Clínica LIV:\n\n" +
      "Oi! Posso continuar de onde paramos?\n\n" +
      "Se preferir não receber novas mensagens, é só me avisar.",
  );
});

test("blocks internal references in scheduled template parameters", async () => {
  const result = await sendYCloudPatientFollowupTemplate(
    {
      from: "+5511961957144",
      to: "+5511999999999",
      eventId: "followup_internal_reference",
      body: "Seu Opportunity ID já foi registrado.",
    },
    {
      env: {
        YCLOUD_API_KEY: "test-key",
        YCLOUD_FOLLOWUP_TEMPLATE_NAME: "retomada_manual_bruna_v1",
      },
      fetchImpl: async () => {
        throw new Error("fetch should not run");
      },
    },
  );

  assert.equal(result.status, "failed");
  assert.equal(result.errorCode, "internal_reference_exposure");
});

test("recibo 1712 · uma resposta HTTP sem comprovação não conclui o envio", async () => {
  for (const [response, errorCode] of [
    [Response.json({status:"failed"}), "provider_rejected"],
    [Response.json({status:"accepted", error:{code:"BALANCE_INSUFFICIENT"}}), "provider_rejected"],
    [new Response(null,{status:204}), "receipt_unconfirmed"],
    [new Response("{"), "receipt_unconfirmed"],
    [Response.json({}), "receipt_unconfirmed"],
    [Response.json({status:"accepted",externalId:"outra-conta"}), "receipt_unconfirmed"],
  ]) {
    const result = await sendYCloudPatientText({from:"+5511900000001",to:"+5511900000002",eventId:"test_17",body:"Boa tarde"},
      {env:{YCLOUD_API_KEY:"synthetic"},fetchImpl:async()=>response});
    assert.equal(result.status,"failed");
    assert.equal(result.errorCode,errorCode);
  }
});

test("1712 · identifica saldo insuficiente sem gravar o corpo da falha nem o telefone", async t=>{
  const logs=[];
  t.mock.method(console,"log",entry=>logs.push(entry));
  const result=await sendYCloudPatientText({from:"+5511900000001",to:"+5511900000002",eventId:"synthetic",body:"Boa tarde"},{
    env:{YCLOUD_API_KEY:"synthetic"},fetchImpl:async()=>Response.json({error:{code:"BALANCE_INSUFFICIENT",message:"detalhe privado"}},
      {status:403,headers:{"x-request-id":"request-secret"}})});
  assert.equal(result.providerErrorCode,"BALANCE_INSUFFICIENT");
  assert.equal(result.errorCode,"http_error");
  assert.match(JSON.stringify(logs),/BALANCE_INSUFFICIENT/i);
  assert.doesNotMatch(JSON.stringify({logs,result}),/request-secret|551190|privado|Boa tarde/);
});
