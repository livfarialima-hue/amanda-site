import assert from "node:assert/strict";
import test from "node:test";
import {
  config,
  processInboundRecoveryJob,
} from "../ycloud-recovery.mjs";

test("recovery checks the fallback queue every five minutes", () => {
  assert.equal(config.schedule, "*/5 * * * *");
});

for (const [scenario, attempts, email, whatsapp, expected] of [
  ["both rejected", 3, "failed", "failed", "alert_failed_rescheduled"],
  ["email only", 3, "completed", "failed", "alerted"],
  ["WhatsApp only", 3, "failed", "completed", "alerted"],
  ["lead missing", 3, "failed", "completed", "alert_failed_rescheduled"],
  ["retry limit", 4, "failed", "failed", "alert_failed_rescheduled"],
]) {
  test("urgent recovery keeps priority and omits the commercial draft: " + scenario, async () => {
    const alerts = [];
    let completed = false, rescheduled = false, replays = 0;
    const result = await processInboundRecoveryJob({
      eventId: "synthetic-urgent", phone: "+5511900000000", attempts,
      createdAt: new Date().toISOString(), origin: "https://example.test",
      rawBody: JSON.stringify({ whatsappInboundMessage: { text: { body: "Não consigo respirar." } } }),
      ...(attempts > 3 ? { careAlert: { urgent: true, status: "unconfirmed" } } : {}),
    }, {
      getLatestInboundReplyMarkerImpl: async () => ({ status: "completed", found: true,
        eventId: attempts > 3 ? "newer" : "synthetic-urgent" }),
      processImpl: async () => {
        replays++;
        return Response.json({ leadRecorded: scenario !== "lead missing", leadRouted: true,
          automaticWorkFinished: false, urgentAlertPending: true });
      },
      sendReviewAlertEmailCopyImpl: async input => { alerts.push(input); return { status: email }; },
      sendYCloudReviewAlertImpl: async input => { alerts.push(input); return { status: whatsapp }; },
      completeInboundRecoveryImpl: async () => { completed = true; return { status: "completed" }; },
      rescheduleInboundRecoveryImpl: async () => { rescheduled = true; return { status: "completed" }; },
    });
    assert.equal(result.status, expected);
    assert.equal(completed, expected === "alerted");
    assert.equal(rescheduled, !completed);
    assert.equal(replays, attempts > 3 ? 0 : 1);
    assert.equal(alerts.length, 2);
    for (const alert of alerts) {
      assert.equal(alert.urgent, true);
      assert.match(alert.messageText, /URGENTE.*imediatamente/);
      assert.match(alert.messageText, /SEM SUGESTÃO PRONTA/);
      assert.doesNotMatch(alert.messageText, /Sugestão para copiar|desculpe a demora/i);
    }
  });
}

for (const attempts of [1, 3]) {
  for (const writeStatus of ["failed", "superseded", "skipped"]) {
    test(`recovery reports ${writeStatus} instead of claiming reschedule at attempt ${attempts}`, async () => {
      const result = await processInboundRecoveryJob({
        eventId: "synthetic-lost-claim", phone: "+5511900000000", attempts, createdAt: new Date().toISOString(),
        rawBody: "{}", signature: "synthetic-signature", origin: "https://example.test",
        queueKey: "pending/synthetic-lost-claim", claimToken: "old-claim",
      }, {
        getLatestInboundReplyMarkerImpl: async () => ({ status: "completed", found: false }),
        processImpl: async () => Response.json({ leadRecorded: true, automaticWorkFinished: false,
          aiActiveStatus: "failed" }),
        rescheduleInboundRecoveryImpl: async () => ({ status: writeStatus }),
        completeInboundRecoveryImpl: async () => assert.fail("Unfinished work must not complete"),
        sendReviewAlertEmailCopyImpl: async () => ({ status: "failed" }),
        sendYCloudReviewAlertImpl: async () => ({ status: "failed" }),
      });
      assert.equal(result.status, `${attempts === 3 ? "alert_failed_" : ""}reschedule_${writeStatus}`);
    });
  }
}

test("recovery remains pending until the lead reaches Sheets", async () => {
  let completed = false;
  let rescheduled = false;

  const result = await processInboundRecoveryJob(
    {
      eventId: "fallback-event",
      phone: "+5511976360209",
      attempts: 1,
      createdAt: new Date().toISOString(),
      rawBody: "{}",
      signature: "signature",
      contentType: "application/json",
      origin: "https://example.test",
      queueKey: "pending/fallback-event",
      claimToken: "claim-token",
    },
    {
      getLatestInboundReplyMarkerImpl: async () => ({
        status: "completed",
        found: true,
        eventId: "fallback-event",
      }),
      processImpl: async () =>
        new Response(
          JSON.stringify({
            received: true,
            leadRecorded: false,
            degradedMode: "sheets_delivery_fallback",
            aiActiveStatus: "completed",
          }),
          { status: 200 },
        ),
      completeInboundRecoveryImpl: async () => {
        completed = true;
        return { status: "completed" };
      },
      rescheduleInboundRecoveryImpl: async () => {
        rescheduled = true;
        return { status: "completed" };
      },
      sendYCloudReviewAlertImpl: async () => ({
        status: "completed",
      }),
      sendReviewAlertEmailCopyImpl: async () => ({
        status: "completed",
      }),
    },
  );

  assert.equal(result.status, "rescheduled");
  assert.equal(completed, false);
  assert.equal(rescheduled, true);
});

test("route_pending is never completed as a harmless duplicate", async () => {
  let completed = false;
  let rescheduled = false;

  const result = await processInboundRecoveryJob(
    {
      eventId: "pending-route-event",
      phone: "+5511900005416",
      attempts: 1,
      createdAt: new Date().toISOString(),
      rawBody: "{}",
      signature: "signature",
      contentType: "application/json",
      origin: "https://example.test",
      queueKey: "pending/pending-route-event",
      claimToken: "claim-token",
    },
    {
      getLatestInboundReplyMarkerImpl: async () => ({
        status: "completed",
        found: true,
        eventId: "pending-route-event",
      }),
      processImpl: async () =>
        new Response(
          JSON.stringify({
            received: true,
            leadRecorded: true,
            leadRouted: false,
            leadRouteStatus: "pending",
            automaticWorkFinished: false,
            aiActiveStatus: "completed_no_reply",
          }),
          { status: 200 },
        ),
      completeInboundRecoveryImpl: async () => {
        completed = true;
        return { status: "completed" };
      },
      rescheduleInboundRecoveryImpl: async () => {
        rescheduled = true;
        return { status: "completed" };
      },
    },
  );

  assert.equal(result.status, "rescheduled");
  assert.equal(result.leadRouted, false);
  assert.equal(result.leadRouteStatus, "pending");
  assert.equal(result.automaticWorkFinished, false);
  assert.equal(completed, false);
  assert.equal(rescheduled, true);
});

test("recovery completes only after routing and automatic work finish", async () => {
  let completedOutcome = "";

  const result = await processInboundRecoveryJob(
    {
      eventId: "fully-processed-event",
      phone: "+5511900005416",
      attempts: 1,
      createdAt: new Date().toISOString(),
      rawBody: "{}",
      signature: "signature",
      contentType: "application/json",
      origin: "https://example.test",
      queueKey: "pending/fully-processed-event",
      claimToken: "claim-token",
    },
    {
      getLatestInboundReplyMarkerImpl: async () => ({
        status: "completed",
        found: true,
        eventId: "fully-processed-event",
      }),
      processImpl: async () =>
        new Response(
          JSON.stringify({
            received: true,
            leadRecorded: true,
            leadRouted: true,
            leadRouteStatus: "resolved_by_open_opportunity",
            automaticWorkFinished: true,
            aiActiveStatus: "completed",
          }),
          { status: 200 },
        ),
      completeInboundRecoveryImpl: async (_job, { outcome }) => {
        completedOutcome = outcome;
        return { status: "completed" };
      },
      rescheduleInboundRecoveryImpl: async () => {
        throw new Error("should not reschedule");
      },
    },
  );

  assert.equal(result.status, "completed");
  assert.equal(completedOutcome, "processed");
});

test("final lead failure is completed only after the email is confirmed", async () => {
  let completedOutcome = "";
  let rescheduled = false;
  let capturedEmail = null;

  const result = await processInboundRecoveryJob(
    {
      eventId: "final-fallback-event",
      phone: "+5511976360209",
      attempts: 3,
      createdAt: new Date().toISOString(),
      rawBody: JSON.stringify({
        whatsappInboundMessage: {
          from: "+5511976360209",
          to: "+5511961957144",
          customerProfile: { name: "Marisa" },
          text: { body: "Quero referências" },
        },
      }),
      signature: "signature",
      contentType: "application/json",
      origin: "https://example.test",
      queueKey: "pending/final-fallback-event",
      claimToken: "claim-token",
    },
    {
      getLatestInboundReplyMarkerImpl: async () => ({
        status: "completed",
        found: true,
        eventId: "final-fallback-event",
      }),
      processImpl: async () =>
        new Response(
          JSON.stringify({
            received: true,
            leadRecorded: false,
            aiActiveStatus: "completed",
          }),
          { status: 200 },
        ),
      completeInboundRecoveryImpl: async (_job, { outcome }) => {
        completedOutcome = outcome;
        return { status: "completed" };
      },
      rescheduleInboundRecoveryImpl: async () => {
        rescheduled = true;
        return { status: "completed" };
      },
      sendReviewAlertEmailCopyImpl: async (input) => {
        capturedEmail = input;
        return { status: "completed" };
      },
      sendYCloudReviewAlertImpl: async () => ({
        status: "completed",
      }),
    },
  );

  assert.equal(result.status, "alerted");
  assert.equal(result.emailStatus, "completed");
  assert.equal(rescheduled, false);
  assert.equal(
    completedOutcome,
    "human_alerted_by_email_after_lead_failure",
  );
  assert.equal(capturedEmail.patientName, "Marisa");
  assert.equal(capturedEmail.patientPhone, "+5511976360209");
  assert.match(capturedEmail.messageText, /planilha LEADS/i);
  assert.match(capturedEmail.messageText, /cadastrar o contato manualmente/i);
});

test("failed email keeps the missing lead in the retry queue", async () => {
  let completed = false;
  let rescheduled = false;

  const result = await processInboundRecoveryJob(
    {
      eventId: "email-failed-event",
      phone: "+5511976360209",
      attempts: 3,
      createdAt: new Date().toISOString(),
      rawBody: "{}",
      signature: "signature",
      contentType: "application/json",
      origin: "https://example.test",
      queueKey: "pending/email-failed-event",
      claimToken: "claim-token",
    },
    {
      getLatestInboundReplyMarkerImpl: async () => ({
        status: "completed",
        found: true,
        eventId: "email-failed-event",
      }),
      processImpl: async () =>
        new Response(
          JSON.stringify({
            received: true,
            leadRecorded: false,
            aiActiveStatus: "completed",
          }),
          { status: 200 },
        ),
      completeInboundRecoveryImpl: async () => {
        completed = true;
        return { status: "completed" };
      },
      rescheduleInboundRecoveryImpl: async () => {
        rescheduled = true;
        return { status: "completed" };
      },
      sendReviewAlertEmailCopyImpl: async () => ({
        status: "failed",
        errorCode: "email_timeout",
      }),
      sendYCloudReviewAlertImpl: async () => ({
        status: "completed",
      }),
    },
  );

  assert.equal(result.status, "alert_failed_rescheduled");
  assert.equal(result.emailStatus, "failed");
  assert.equal(completed, false);
  assert.equal(rescheduled, true);
});

test("a timed out Instagram turn directs the team to the earlier request without restarting the chat", async () => {
  const alerts = [];
  let outcome;
  const result = await processInboundRecoveryJob({
    eventId: "synthetic-profile", phone: "+5511900000000", attempts: 3,
    createdAt: new Date().toISOString(), origin: "https://example.test",
    rawBody: JSON.stringify({whatsappInboundMessage: {text: {body: "Prefiro algo discreto."}}}),
  }, {
    getLatestInboundReplyMarkerImpl: async () => ({status: "completed", found: true, eventId: "synthetic-profile"}),
    processImpl: async () => Response.json({leadRecorded: true, leadRouted: true, aiActiveStatus: "failed",
      automaticWorkFinished: false, aiActiveReplySent: false, aiReviewTopic: "instagram_timeout"}),
    sendReviewAlertEmailCopyImpl: async input => { alerts.push(input); return {status: "completed"}; },
    sendYCloudReviewAlertImpl: async input => { alerts.push(input); return {status: "completed"}; },
    completeInboundRecoveryImpl: async (_, data) => { outcome = data.outcome; return {status: "completed"}; },
  });
  assert.equal(result.status, "alerted");
  assert.equal(outcome, "human_alerted_after_reply_timeout");
  assert.equal(alerts.length, 2);
  for (const alert of alerts) {
    assert.match(alert.messageText, /mensagem anterior/);
    assert.match(alert.messageText, /instagram\.com\/dra\.amanda_plastica\//);
    assert.doesNotMatch(alert.messageText, /cadastrar|sou a Bruna|discreto/);
  }
});

for (const issue of ["rejected_403","uncertain","provider_rejected"]) {
  test("delivery review retries only the email after " + issue, async () => {
    const job = {eventId:"synthetic-refusal", phone:"+5511900000000", attempts:1,
      createdAt:new Date().toISOString(), origin:"https://example.test", rawBody:"{}"};
    let attempts = 0, outcome, review;
    const deps = {
      getLatestInboundReplyMarkerImpl:async()=>({status:"completed",found:false}),
      processImpl:async()=>{
        attempts++;
        return Response.json({leadRecorded:true,leadRouted:true,patientDeliveryIssue:issue,deliveryReviewEventId:"original-receipt",
          automaticWorkFinished:false,aiActiveStatus:"failed",deliveryEmailStatus:"failed"});
      },
      completeInboundRecoveryImpl:async(_,opts)=>{outcome=opts.outcome;return {status:"completed"};},
      rescheduleInboundRecoveryImpl:async(_,opts)=>{review=opts.deliveryReview;return {status:"completed"};},
      sendYCloudReviewAlertImpl:async()=>assert.fail("do not rely on rejected channel"),
      sendReviewAlertEmailCopyImpl:async input=>{
        assert.equal(input.eventId,"delivery-original-receipt");
        assert.equal(input.requireReceipt,true);
        assert.equal(input.patientPhone,job.phone);
        assert.match(input.messageText,issue==="uncertain"?/sem confirmação/:issue==="provider_rejected"?/falha/:/403/);
        return {status:"completed",duplicate:true};
      }
    };
    assert.equal((await processInboundRecoveryJob(job,deps)).status,"alert_failed_rescheduled");
    assert.equal(outcome,undefined);
    assert.equal(review.issue,issue);
    assert.equal((await processInboundRecoveryJob({...job,attempts:4,deliveryReview:review},deps)).status,"alerted");
    assert.equal(outcome,"human_alerted_"+issue);
    assert.equal(attempts,1);
  });
}

for (const scenario of ["night","day","human"]) {
  test("only a confirmed team receipt or takeover closes the delivery review: "+scenario,async()=>{
    let outcome;
    const result=await processInboundRecoveryJob({
      eventId:"synthetic-delivery", phone:"+5511900000000", attempts:1,
      createdAt:new Date().toISOString(), origin:"https://example.test", rawBody:"{}"
    },{
      getLatestInboundReplyMarkerImpl:async()=>({status:"completed",found:false}),
      processImpl:async()=>Response.json({leadRecorded:true,leadRouted:true,
        patientDeliveryIssue:"rejected_403",deliveryEmailStatus:scenario==="human"?"not_queued":"completed",
        deliveryNight:scenario==="night",automaticWorkFinished:scenario==="human",humanTakeoverToday:scenario==="human"}),
      completeInboundRecoveryImpl:async(_,opts)=>{outcome=opts.outcome;return {status:"completed"};},
      sendReviewAlertEmailCopyImpl:async()=>assert.fail("duplicate email"),
      sendYCloudReviewAlertImpl:async()=>assert.fail("duplicate alert"),
    });
    assert.equal(result.status,scenario==="human"?"completed":"alerted");
    assert.equal(outcome,scenario==="human"?"human_takeover":"human_alerted_rejected_403");
  });
}
