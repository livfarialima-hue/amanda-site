import { createHash, randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { normalizePatientRelationship } from "./patient-relationship.mjs";
import { isReactionMessageType } from "./inbound-message-kind.mjs";

const STORE_NAME = "liv-human-resume-v1";
const VERSION = 1;
const DEFAULT_DELAY_MS = 10 * 60 * 1_000;
const CLAIM_TTL_MS = 4 * 60 * 1_000;
const MAX_TEXT_LENGTH = 2_000;
const MAX_HISTORY_TURNS = 20;

function limitedText(value, maximumLength = MAX_TEXT_LENGTH) {
  return Array.from(String(value || "").trim())
    .slice(0, maximumLength)
    .join("");
}

function normalizedPhone(value) {
  const compact = String(value || "").replace(/[\s()-]/g, "");
  return /^\+\d{8,15}$/.test(compact) ? compact : "";
}

function identity(phone) {
  return createHash("sha256")
    .update(`liv-human-resume-v1:${normalizedPhone(phone)}`)
    .digest("hex");
}

function pendingKey(phone, eventId = "") {
  const suffix = eventId ? `/${createHash("sha256").update(eventId).digest("hex")}` : "";
  return `pending/${identity(phone)}${suffix}`;
}

function controlKey(phone) {
  return `control/${identity(phone)}`;
}

function resumeStore(getStoreImpl = getStore) {
  return getStoreImpl({
    name: STORE_NAME,
    consistency: "strong",
  });
}

function normalizedHistory(value) {
  return (Array.isArray(value) ? value : [])
    .slice(-MAX_HISTORY_TURNS)
    .map((turn) => ({
      role: turn?.role === "assistant" ? "assistant" : "patient",
      source: limitedText(turn?.source, 40),
      text: limitedText(turn?.text, 500),
      at: limitedText(turn?.at, 40),
    }))
    .filter((turn) => turn.text);
}

function parsedTime(value, fallback) {
  const parsed = new Date(value || fallback).getTime();
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizedControl(value) {
  if (!value || value.version !== VERSION) return null;
  if (
    !["human_active", "bruna_resumed", "waiting_human"].includes(
      value.status,
    )
  ) {
    return null;
  }

  return {
    version: VERSION,
    status: value.status,
    generation: limitedText(value.generation, 120),
    updatedAt: limitedText(value.updatedAt, 40),
    lastHumanAt: limitedText(value.lastHumanAt || value.updatedAt, 40),
    latestInboundAt: limitedText(value.latestInboundAt, 40),
    latestInboundEventId: limitedText(value.latestInboundEventId, 200),
    handledEventId: limitedText(value.handledEventId, 200),
    receiptAttemptedAt: limitedText(value.receiptAttemptedAt, 40),
    holdingSent: value.holdingSent === true,
    alertDeliveredAt: limitedText(value.alertDeliveredAt, 40),
    alertEventId: limitedText(value.alertEventId, 240),
  };
}

function normalizedPending(value) {
  if (!value || value.version !== VERSION) return null;
  if (!["pending", "processing"].includes(value.status)) return null;

  const phone = normalizedPhone(value.phone);
  const from = normalizedPhone(value.from);
  const eventId = limitedText(value.eventId, 200);
  const generation = limitedText(value.generation, 120);
  const dueAt = parsedTime(value.dueAt, NaN);

  if (!phone || !from || !eventId || !generation || !Number.isFinite(dueAt)) {
    return null;
  }

  return {
    version: VERSION,
    status: value.status,
    phone,
    from,
    eventId,
    generation,
    patientName: limitedText(value.patientName, 120),
    text: limitedText(value.text),
    messageType: limitedText(value.messageType, 40) || "text",
    platform: limitedText(value.platform, 80),
    reference: limitedText(value.reference, 200),
    referenceCategory: limitedText(value.referenceCategory, 80),
    procedure: limitedText(value.procedure, 120),
    templateId: limitedText(value.templateId, 80).toLowerCase(),
    referralContext:
      value.referralContext &&
      typeof value.referralContext === "object" &&
      !Array.isArray(value.referralContext)
        ? value.referralContext
        : null,
    recentConversation: normalizedHistory(value.recentConversation),
    professional: limitedText(value.professional, 80),
    opportunityId: limitedText(value.opportunityId, 160),
    patientRelationship: normalizePatientRelationship(value.patientRelationship),
    preserveHumanOwnership: value.preserveHumanOwnership === true,
    receiptAttemptedAt: limitedText(value.receiptAttemptedAt, 40),
    holdingSent: value.holdingSent === true,
    alertDeliveredAt: limitedText(value.alertDeliveredAt, 40),
    alertEventId: limitedText(value.alertEventId, 240),
    morningResume: value.morningResume === true,
    receivedAt: limitedText(value.receivedAt, 40),
    dueAt,
    claimToken: limitedText(value.claimToken, 120),
    claimUntil: parsedTime(value.claimUntil, 0),
    attempts: Math.max(0, Number(value.attempts || 0)),
    updatedAt: limitedText(value.updatedAt, 40),
  };
}

async function readControl(phone, getStoreImpl = getStore) {
  const store = resumeStore(getStoreImpl);
  return normalizedControl(
    await store.get(controlKey(phone), {
      type: "json",
      consistency: "strong",
    }),
  );
}

export async function markHumanTakeover(
  { phone, eventId, at },
  { getStoreImpl = getStore, now = Date.now() } = {},
) {
  if (!normalizedPhone(phone)) return { status: "skipped" };

  try {
    const store = resumeStore(getStoreImpl);
    const generation =
      limitedText(eventId, 100) || `takeover-${now}`;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const entry = await store.getWithMetadata(controlKey(phone), { type: "json", consistency: "strong" });
      const previous = normalizedControl(entry?.data);
      const humanAt = parsedTime(at, now);
      if (previous?.generation === generation) return { status: "completed", generation };
      if (previous && parsedTime(previous.lastHumanAt, 0) > humanAt) {
        return { status: "superseded", reason: "newer_human_activity" };
      }
      const write = await store.setJSON(controlKey(phone), {
        version: VERSION, status: "human_active", generation,
        lastHumanAt: new Date(humanAt).toISOString(),
        updatedAt: new Date(humanAt).toISOString(),
      }, entry?.etag ? { onlyIfMatch: entry.etag } : { onlyIfNew: true });
      // A generation change invalidates the old job without deleting a newer inbound.
      if (write.modified) return { status: "completed", generation };
    }
    return { status: "superseded", reason: "concurrent_activity" };
  } catch {
    return { status: "failed" };
  }
}

// Only a successful, strongly consistent read of an absent key confirms first contact.
export async function confirmNoHumanControl(phone, { getStoreImpl = getStore } = {}) {
  if (!normalizedPhone(phone)) return false;
  const value = await resumeStore(getStoreImpl).get(controlKey(phone), { type: "json", consistency: "strong" });
  return value === null;
}

export async function getHumanResumeControl(
  phone,
  { getStoreImpl = getStore } = {},
) {
  if (!normalizedPhone(phone)) return null;

  try {
    return await readControl(phone, getStoreImpl);
  } catch {
    return null;
  }
}

export async function scheduleHumanResume(
  input,
  {
    getStoreImpl = getStore,
    now = Date.now(),
    delayMs = DEFAULT_DELAY_MS,
    attempt = 0,
  } = {},
) {
  const phone = normalizedPhone(input?.phone);
  const from = normalizedPhone(input?.from);
  const eventId = limitedText(input?.eventId, 200);
  const messageType =
    limitedText(input?.messageType, 40).toLowerCase() ||
    "text";

  // A reaction must not supersede a real pending request or touch ownership.
  if (isReactionMessageType(messageType)) return { status: "skipped", reason: "reaction_event" };

  if (
    !phone ||
    !from ||
    !eventId ||
    (
      messageType === "text" &&
      !limitedText(input?.text)
    )
  ) {
    return { status: "skipped" };
  }

  try {
    const store = resumeStore(getStoreImpl);
    const controlEntry = await store.getWithMetadata(controlKey(phone), { type: "json", consistency: "strong" });
    let control = normalizedControl(controlEntry?.data);
    const key = pendingKey(phone, eventId);
    const pendingEntry = await store.getWithMetadata(key, { type: "json", consistency: "strong" });
    const pending = normalizedPending(pendingEntry?.data) || (!control?.latestInboundEventId
      ? normalizedPending(await store.get(pendingKey(phone), { type: "json", consistency: "strong" })) : null);
    const receivedAt = parsedTime(input.receivedAt, now);
    const expectedGeneration = limitedText(
      input.expectedHumanGeneration,
      100,
    );

    if (
      expectedGeneration &&
      control?.generation !== expectedGeneration
    ) {
      return {
        status: "superseded",
        reason: "newer_human_activity",
      };
    }

    const controlUpdatedAt = new Date(
      control?.lastHumanAt || 0,
    ).getTime();
    if (
      control &&
      Number.isFinite(controlUpdatedAt) &&
      controlUpdatedAt > receivedAt
    ) {
      return {
        status: "superseded",
        reason: "human_replied_after_patient",
      };
    }

    if (control?.handledEventId === eventId || (pending?.eventId === eventId && pending.generation === control?.generation)) {
      return { status: "duplicate", dueAt: pending ? new Date(pending.dueAt).toISOString() : null };
    }

    if (parsedTime(control?.latestInboundAt, 0) > receivedAt ||
        (pending?.generation === control?.generation && parsedTime(pending?.receivedAt, 0) > receivedAt)) {
      return { status: "superseded", reason: "newer_patient_activity" };
    }
    if (!control || control.status === "bruna_resumed") {
      control = {
        version: VERSION,
        status: "human_active",
        generation: `legacy-${new Date(now).toISOString().slice(0, 10)}`,
        updatedAt: new Date(now).toISOString(),
        lastHumanAt: control?.lastHumanAt || new Date(receivedAt).toISOString(),
      };
    }

    control = { ...control, latestInboundAt: new Date(receivedAt).toISOString(), latestInboundEventId: eventId };
    const reserved = await store.setJSON(controlKey(phone), control,
      controlEntry?.etag ? { onlyIfMatch: controlEntry.etag } : { onlyIfNew: true });
    if (!reserved.modified) return attempt < 2
      ? scheduleHumanResume(input, { getStoreImpl, now, delayMs, attempt: attempt + 1 })
      : { status: "superseded", reason: "concurrent_activity" };

    const dueAt = Math.max(
      now,
      receivedAt + Math.max(1, delayMs),
    );
    const written = await store.setJSON(key, {
      version: VERSION,
      status: "pending",
      phone,
      from,
      eventId,
      generation: control.generation,
      patientName: limitedText(input.patientName, 120),
      text: limitedText(input.text),
      messageType,
      platform: limitedText(input.platform, 80),
      reference: limitedText(input.reference, 200),
      referenceCategory: limitedText(input.referenceCategory, 80),
      procedure: limitedText(input.procedure, 120),
      professional: limitedText(input.professional, 80),
      opportunityId: limitedText(input.opportunityId, 160),
      patientRelationship: normalizePatientRelationship(input.patientRelationship),
      preserveHumanOwnership: control.status === "waiting_human",
      templateId: limitedText(input.templateId, 80).toLowerCase(),
      referralContext: input.referralContext || null,
      recentConversation: normalizedHistory(input.recentConversation),
      morningResume: input.morningResume === true,
      receivedAt: new Date(receivedAt).toISOString(),
      dueAt,
      attempts: 0,
      updatedAt: new Date(now).toISOString(),
    }, pendingEntry?.etag ? { onlyIfMatch: pendingEntry.etag } : { onlyIfNew: true });
    if (!written.modified) return { status: "superseded", reason: "concurrent_activity" };

    return {
      status: "scheduled",
      dueAt: new Date(dueAt).toISOString(),
      generation: control.generation,
    };
  } catch {
    return { status: "failed" };
  }
}

export async function cancelPendingHumanResume(
  phone,
  { getStoreImpl = getStore, receivedAt, eventId, now = Date.now() } = {},
) {
  if (!normalizedPhone(phone)) return { status: "skipped" };

  try {
    const store = resumeStore(getStoreImpl);
    const entry = await store.getWithMetadata(controlKey(phone), { type: "json", consistency: "strong" });
    const control = normalizedControl(entry?.data);
    if (!control) return { status: "completed" };
    if (receivedAt && parsedTime(control.latestInboundAt, 0) > parsedTime(receivedAt, now)) return { status: "superseded" };
    const write = await store.setJSON(controlKey(phone), {
      ...control,
      latestInboundEventId: limitedText(eventId, 200) || `cancelled-${now}`,
      latestInboundAt: new Date(parsedTime(receivedAt, now)).toISOString(),
      handledEventId: limitedText(eventId, 200) || control.latestInboundEventId,
    }, { onlyIfMatch: entry.etag });
    if (!write.modified) return { status: "superseded" };
    return { status: "completed" };
  } catch {
    return { status: "failed" };
  }
}

export async function markBrunaResumed(
  { phone, expectedHumanGeneration = "", at } = {},
  { getStoreImpl = getStore, now = Date.now() } = {},
) {
  if (!normalizedPhone(phone)) return { status: "skipped" };

  try {
    const store = resumeStore(getStoreImpl);
    const entry = await store.getWithMetadata(controlKey(phone), {
      type: "json",
      consistency: "strong",
    });
    const control = normalizedControl(entry?.data);
    const expectedGeneration = limitedText(
      expectedHumanGeneration,
      120,
    );

    if (
      !control ||
      control.status !== "human_active" ||
      (expectedGeneration && control.generation !== expectedGeneration)
    ) {
      return {
        status: "superseded",
        reason: "newer_human_activity",
      };
    }

    const write = await store.setJSON(
      controlKey(phone),
      {
        ...control,
        status: "bruna_resumed",
        generation: control.generation,
        updatedAt: new Date(parsedTime(at, now)).toISOString(),
      },
      { onlyIfMatch: entry.etag },
    );

    if (!write.modified) {
      return {
        status: "superseded",
        reason: "newer_human_activity",
      };
    }

    return { status: "completed" };
  } catch {
    return { status: "failed" };
  }
}

export async function claimDueHumanResumes(
  {
    getStoreImpl = getStore,
    now = Date.now(),
    limit = 5,
  } = {},
) {
  try {
    const store = resumeStore(getStoreImpl);
    const listing = await store.list({ prefix: "pending/" });
    const jobs = [];

    for (const blob of listing.blobs || []) {
      if (jobs.length >= limit) break;

      const entry = await store.getWithMetadata(blob.key, {
        type: "json",
        consistency: "strong",
      });
      const pending = normalizedPending(entry?.data);

      if (
        !pending ||
        pending.dueAt > now ||
        (
          pending.status === "processing" &&
          pending.claimUntil > now
        )
      ) {
        continue;
      }

      const control = await readControl(pending.phone, getStoreImpl);
      if (
        !control ||
        !["human_active", "waiting_human"].includes(control.status) ||
        control.generation !== pending.generation ||
        control.handledEventId === pending.eventId ||
        (control.latestInboundEventId && control.latestInboundEventId !== pending.eventId)
      ) {
        if (blob.key.split("/").length === 3) await store.delete(blob.key);
        else await store.setJSON(blob.key, { version: VERSION, status: "completed" }, { onlyIfMatch: entry.etag });
        continue;
      }

      const claimToken = randomUUID();
      const claimed = {
        ...pending,
        preserveHumanOwnership: pending.preserveHumanOwnership || control.status === "waiting_human",
        receiptAttemptedAt: control.receiptAttemptedAt,
        holdingSent: control.holdingSent,
        alertDeliveredAt: control.alertDeliveredAt,
        alertEventId: control.alertEventId,
        status: "processing",
        claimToken,
        claimUntil: now + CLAIM_TTL_MS,
        attempts: pending.attempts + 1,
        updatedAt: new Date(now).toISOString(),
      };
      const write = await store.setJSON(blob.key, claimed, {
        onlyIfMatch: entry.etag,
      });

      if (write.modified) {
        jobs.push({
          ...claimed,
          queueKey: blob.key,
        });
      }
    }

    return { status: "completed", jobs };
  } catch {
    return { status: "failed", jobs: [] };
  }
}

export async function isHumanResumeClaimCurrent(
  job,
  { getStoreImpl = getStore } = {},
) {
  try {
    const store = resumeStore(getStoreImpl);
    const pending = normalizedPending(
      await store.get(job.queueKey, {
        type: "json",
        consistency: "strong",
      }),
    );
    const control = await readControl(job.phone, getStoreImpl);

    return Boolean(
      pending?.status === "processing" &&
        pending.claimToken === job.claimToken &&
        pending.eventId === job.eventId &&
        ["human_active", "waiting_human"].includes(control?.status) &&
        control.generation === job.generation &&
        control.handledEventId !== job.eventId &&
        (!control.latestInboundEventId || control.latestInboundEventId === job.eventId),
    );
  } catch {
    return false;
  }
}

export async function completeHumanResume(
  job,
  {
    controlStatus = "human_active",
    getStoreImpl = getStore,
    now = Date.now(),
  } = {},
) {
  try {
    if (
      !["human_active", "bruna_resumed", "waiting_human", "preserve"].includes(
        controlStatus,
      )
    ) {
      return { status: "skipped" };
    }

    const store = resumeStore(getStoreImpl);
    const entry = await store.getWithMetadata(controlKey(job.phone), { type: "json", consistency: "strong" });
    const control = normalizedControl(entry?.data);
    const current = await isHumanResumeClaimCurrent(job, {
      getStoreImpl,
    });
    if (!current) return { status: "superseded" };

    const written = await store.setJSON(controlKey(job.phone), {
      ...control,
      // Discarding a legacy non-conversational job must not release a takeover.
      status: controlStatus === "preserve" ? control.status : controlStatus,
      generation: job.generation,
      handledEventId: job.eventId,
      updatedAt: new Date(now).toISOString(),
    }, { onlyIfMatch: entry.etag });
    // Per-event keys cannot contain a newer patient's message. Legacy per-phone
    // keys remain for conditional cleanup by the claimant during migration.
    if (written.modified && job.queueKey.split("/").length === 3) await store.delete(job.queueKey);
    return { status: written.modified ? "completed" : "superseded" };
  } catch {
    return { status: "failed" };
  }
}

export async function rescheduleHumanResume(
  job,
  dueAt,
  { getStoreImpl = getStore, now = Date.now() } = {},
) {
  try {
    const store = resumeStore(getStoreImpl);
    const entry = await store.getWithMetadata(job.queueKey, {
      type: "json",
      consistency: "strong",
    });
    const pending = normalizedPending(entry?.data);

    if (
      !pending ||
      pending.status !== "processing" ||
      pending.claimToken !== job.claimToken
    ) {
      return { status: "superseded" };
    }

    const write = await store.setJSON(
      job.queueKey,
      {
        ...pending,
        status: "pending",
        dueAt: parsedTime(dueAt, now + 5 * 60 * 1_000),
        claimToken: "",
        claimUntil: 0,
        updatedAt: new Date(now).toISOString(),
      },
      { onlyIfMatch: entry.etag },
    );

    return { status: write.modified ? "rescheduled" : "superseded" };
  } catch {
    return { status: "failed" };
  }
}

export const HUMAN_RESUME_DELAY_MS = DEFAULT_DELAY_MS;

// Delivery progress survives a retry; reserving a receipt precedes its send.
export async function updateHumanResumeDeliveryState(job, updates, { getStoreImpl = getStore, now = Date.now() } = {}) {
  try {
    const store = resumeStore(getStoreImpl);
    const entry = await store.getWithMetadata(controlKey(job.phone), { type: "json", consistency: "strong" });
    const control = normalizedControl(entry?.data);
    if (!await isHumanResumeClaimCurrent(job, { getStoreImpl })) return { status: "superseded" };
    const data = { ...control };
    if (updates.receiptAttempted) {
      if (control.receiptAttemptedAt) return { status: "duplicate" };
      data.receiptAttemptedAt = new Date(now).toISOString();
    }
    if (updates.holdingSent) data.holdingSent = true;
    if (updates.alertDelivered) {
      data.alertDeliveredAt = new Date(now).toISOString();
      data.alertEventId = limitedText(updates.alertEventId, 240);
    }
    const write = await store.setJSON(controlKey(job.phone), data, { onlyIfMatch: entry.etag });
    return { status: write.modified ? "completed" : "superseded" };
  } catch { return { status: "failed" }; }
}
