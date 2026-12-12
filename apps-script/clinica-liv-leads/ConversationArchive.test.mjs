import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { createHash } from "node:crypto";
import { archiveFileDigest, archiveRecord, exportConversationArchive, queueConversationArchive } from "../../netlify/functions/lib/conversation-archive-outbox.mjs";
const startAt = "2026-10-13T23:25:00.000Z";
function entry(id, text = "", extra = {}) {
  const record = archiveRecord({ phone: "+5511900000000", eventId: id, messageId: id, direction: "IN", author: "patient", at: "2026-10-13T23:26:00Z", messageType: "audio", text, ...extra });
  return { record, revision: createHash("sha256").update(JSON.stringify(record)).digest("hex"), receivedAt: "2026-10-13T23:26:01Z" };
}
function harness() {
  const properties = new Map(), files = new Map(); let serial = 0;
  const state = { folderAccess: "PRIVATE", corruptReadback: false, failState: false, locked: false, files, properties };
  const folder = { getId: () => "synthetic-private-folder", isTrashed: () => false, getSharingAccess: () => state.folderAccess,
    getFilesByName: name => { const found = files.has(name) ? [files.get(name)].flat() : []; let index = 0; return { hasNext: () => index < found.length, next: () => found[index++] }; },
    createFile: (name, content, mime) => {
      assert.equal(state.locked, false, "Drive I/O must not block patient writes"); assert.equal(mime, "text/plain");
      const id = "file-" + ++serial;
      const file = { getId: () => id, isTrashed: () => false, getSharingAccess: () => "PRIVATE",
        getSize: () => Buffer.byteLength(content), getMimeType: () => mime,
        getBlob: () => ({ getDataAsString: () => state.corruptReadback ? "corrupt" : content }), content };
      files.set(name, files.has(name) ? [files.get(name), file].flat() : file); return file;
    } };
  const context = vm.createContext({ Date, console,
    DriveApp: { Access: { PRIVATE: "PRIVATE" }, getFolderById: () => folder },
    LockService: { getScriptLock: () => ({ tryLock: () => { state.locked = true; return true; }, releaseLock: () => { state.locked = false; } }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: key => properties.get(key), deleteProperty: key => properties.delete(key), setProperty: (key, value) => { if (state.failState && !key.endsWith("_LEASE")) throw new Error("state unavailable"); properties.set(key, value); } }) },
    Utilities: { getUuid: () => "lease-" + ++serial, DigestAlgorithm: { SHA_256: "SHA_256" }, Charset: { UTF_8: "UTF_8" }, computeDigest: (_, text) => [...createHash("sha256").update(text).digest()] } });
  vm.runInContext(fs.readFileSync(new URL("./ConversationArchive.gs", import.meta.url), "utf8"), context);
  return { ...state, state, run: entries => context.arquivarConversasNoDrive_({ startAt, entries }), context };
}

test("archive preserves authorship and exact text without accessing CRM or copying media", () => {
  const h = harness(), entries = [entry("voice", "Qual o endereço?", { transcription: "automatic" }), entry("human", "Resposta da equipe", { author: "human", direction: "OUT", messageType: "text" })];
  const result = h.run(entries); assert.equal(result.ok, true); assert.equal(result.rows, 2);
  const content = [...h.files.values()][0].content, lines = content.trim().split("\n").map(JSON.parse);
  assert.equal(lines[0].mediaFilesIncluded, false); assert.equal(lines[1].author, "patient"); assert.equal(lines[1].transcription, "automatic");
  assert.equal(result.receipts[0].sha256, createHash("sha256").update(content).digest("hex"));
  assert.equal(h.run(entries).rows, 2); assert.equal(h.files.size, 2);
});

test("lost acknowledgement plus a new arrival reuses immutable files without overlapping batches", () => {
  const h = harness(), original = [entry("a", "Primeira"), entry("b", "Segunda")];
  h.state.failState = true; assert.throws(() => h.run(original), /state unavailable/); assert.equal(h.files.size, 2);
  h.state.failState = false; assert.equal(h.run([...original, entry("c", "Terceira")]).ok, true); assert.equal(h.files.size, 3);
  assert.equal([...h.files.values()].filter(file => file.content.includes("Primeira")).length, 1);
});

test("late transcript is a new revision of the same message after the original was archived", () => {
  const h = harness(); h.run([entry("voice")]); h.run([entry("voice", "Texto recuperado", { transcription: "automatic" })]);
  assert.equal(h.files.size, 2);
  const records = [...h.files.values()].map(file => JSON.parse(file.content.trim().split("\n")[1]));
  assert.equal(new Set(records.map(record => record.messageId)).size, 1);
  assert.deepEqual(records.map(record => record.text), ["", "Texto recuperado"]);
});

test("bad readback never acknowledges an entry and retry reuses exact file", () => {
  const h = harness(), entries = [entry("one", "Text")]; h.state.corruptReadback = true;
  assert.equal(h.run(entries).error, "archive_readback_failed"); assert.equal(h.properties.size, 0);
  h.state.corruptReadback = false; assert.equal(h.run(entries).ok, true); assert.equal(h.files.size, 1);
});

test("public folder, altered revision, extra provider fields and changed activation fail closed", () => {
  const h = harness(), entries = [entry("one", "Text")]; h.state.folderAccess = "ANYONE_WITH_LINK";
  assert.throws(() => h.run(entries), /archive_folder_not_private/); assert.equal(h.files.size, 0);
  h.state.folderAccess = "PRIVATE"; h.run(entries);
  assert.equal(h.run([{ ...entries[0], record: { ...entries[0].record, text: "changed" } }]).error, "invalid_archive_entry");
  assert.equal(h.run([{ ...entries[0], record: { ...entries[0].record, audio: { link: "https://private.invalid" } } }]).error, "invalid_archive_entry");
  assert.equal(h.context.arquivarConversasNoDrive_({ startAt: "2026-10-12T00:00:00Z", entries: [] }).error, "archive_start_changed");
  assert.equal(h.files.size, 1);
});

test("diagnostics return metadata only and empty initialization is not a backup receipt", () => {
  const h = harness(); assert.equal(h.context.diagnosticarArquivoConversas_().initialized, false);
  assert.equal(h.properties.size, 0); assert.equal(h.files.size, 0);
  assert.equal(h.run([]).status, "caught_up"); assert.equal(h.files.size, 0);
  assert.equal(h.context.diagnosticarArquivoConversas_().lastReceipt, undefined);
});

function emptyArtifact(overrides = {}) {
  return { getId: () => "empty-file", isTrashed: () => false, getSharingAccess: () => "PRIVATE",
    getSize: () => 0, getMimeType: () => "text/plain", getBlob: () => ({ getDataAsString: () => "" }), ...overrides };
}

for (const mode of ['empty_and_valid','two_valid','only_empty','corrupt_and_valid']) {
  test(`archive duplicate reconciliation: ${mode}`, () => {
    const h = harness(), entries = [entry('synthetic-duplicate','Texto sintético')];
    h.run(entries);
    const [name, valid] = [...h.files.entries()][0];
    const empty = emptyArtifact();
    const corrupt = { ...empty, getBlob: () => ({getDataAsString: () => 'corrupt'}) };
    h.files.set(name, mode === 'empty_and_valid' ? [empty,valid] : mode === 'two_valid' ? [valid,valid] : mode === 'only_empty' ? [empty] : [corrupt,valid]);
    const result = h.run(entries);
    assert.equal(result.ok, mode === 'empty_and_valid' || mode === 'only_empty');
    if (mode === 'empty_and_valid') assert.equal(result.receipts[0].fileId, valid.getId());
    if (mode === 'only_empty') {
      const [original, recovered] = h.files.get(name);
      assert.equal(original, empty);
      assert.equal(recovered.content, valid.content);
      assert.equal(result.receipts[0].fileId, recovered.getId());
      assert.equal(result.receipts[0].sha256, archiveFileDigest(entries[0]));
      assert.equal(h.run(entries).receipts[0].fileId, recovered.getId());
    }
    assert.equal(h.files.get(name).length, 2, 'preserve evidence and never add a second valid file');
    assert.equal(h.files.size, 1);
  });
}

test("never rebuild an uncertain, shared, changed or excessive artifact or an altered source", () => {
  const item = entry("synthetic", "Texto original"), name = "conversa_" + item.revision + ".jsonl";
  let reads = 0;
  for (const [original, error] of [
    [emptyArtifact({ getSize: () => 11 }), "archive_empty_file_requires_review"],
    [emptyArtifact({ getMimeType: () => "application/octet-stream" }), "archive_empty_file_requires_review"],
    [emptyArtifact({ getBlob: () => ({ getDataAsString: () => ++reads === 1 ? "" : "changed" }) }), "archive_empty_file_requires_review"],
    [emptyArtifact({ getSharingAccess: () => "ANYONE" }), "archive_readback_failed"],
    [emptyArtifact({ isTrashed: () => true }), "archive_readback_failed"],
    [Array.from({ length: 10 }, () => emptyArtifact()), "ambiguous_archive_file"],
    [emptyArtifact(), "invalid_archive_entry"],
  ]) {
    const h = harness();
    h.files.set(name, original);
    const input = error === "invalid_archive_entry" ? { ...item, record: { ...item.record, text: "changed" } } : item;
    assert.equal(h.run([input]).error, error);
    assert.equal(h.files.get(name), original);
    assert.equal(h.properties.size, 0);
  }
});

test("a bad recovery readback cannot advance the receipt, and retry reuses the verified file", () => {
  const h = harness(), item = entry("synthetic"), name = "conversa_" + item.revision + ".jsonl";
  h.files.set(name, emptyArtifact());
  h.state.corruptReadback = true;
  assert.equal(h.run([item]).error, "archive_readback_failed");
  assert.equal(h.properties.size, 0);
  h.state.corruptReadback = false;
  assert.equal(h.run([item]).receipts[0].fileId, h.files.get(name)[1].getId());
  assert.equal(h.files.get(name).length, 2);
});

test("brief contention during cleanup releases only our lease without blocking a second batch", () => {
  const h = harness(), waits = [];
  h.context.LockService.getScriptLock = () => ({
    tryLock(ms) {
      waits.push(ms);
      h.state.locked = waits.length !== 2 || ms >= 2500;
      return h.state.locked;
    },
    releaseLock() { h.state.locked = false; },
  });
  assert.equal(h.run([entry("first")]).rows, 1);
  assert.deepEqual(waits, [1000, 5000]);
  assert.equal(h.run([entry("second")]).rows, 1);
  assert.equal(h.state.locked, false);
});

test("failed cleanup leaves a valid receipt, respects the lease and never clears a newer token", () => {
  const h = harness(), warnings = [];
  h.context.console = { warn: value => warnings.push(value) };
  let attempts = 0;
  h.context.LockService.getScriptLock = () => ({
    tryLock() { return ++attempts !== 2; }, releaseLock() {},
  });
  const item = entry("first");
  assert.equal(h.run([item]).receipts[0].sha256, archiveFileDigest(item));
  assert.deepEqual(warnings, ["archive_lease_release_deferred"]);
  const key = [...h.properties.keys()].find(k => k.endsWith("_LEASE"));
  assert.equal(h.run([entry("second")]).error, "archive_busy_retry");
  assert.equal(h.files.size, 1);
  h.properties.set(key, JSON.stringify({ token: "expired", until: 1 }));
  const newer = JSON.stringify({ token: "new owner", until: Date.now() + 60000 });
  h.context.LockService.getScriptLock = () => ({
    tryLock() {
      if (++attempts === 5) h.properties.set(key, newer);
      return true;
    },
    releaseLock() {},
  });
  assert.equal(h.run([item]).rows, 1);
  assert.equal(h.properties.get(key), newer);
  assert.equal(h.files.size, 1);
});

test("the real outbox clears three verified entries after an empty file and a lost response", async () => {
  const h = harness(), storage = new Map();
  const getStoreImpl = () => ({
    get: key => storage.get(key),
    setJSON: (key, value) => {
      if (storage.has(key)) return { modified: false };
      storage.set(key, value);
      return { modified: true };
    },
    delete: key => storage.delete(key),
    async *list({ prefix }) { yield { blobs: [...storage.keys()].filter(key => key.startsWith(prefix)).map(key => ({ key })) }; },
  });
  const env = { WHATSAPP_CONVERSATION_ARCHIVE_ENABLED: "true", WHATSAPP_CONVERSATION_ARCHIVE_START_AT: startAt };
  for (const id of ["first", "second", "third"]) {
    assert.equal((await queueConversationArchive(entry(id, "Teste").record, { env, getStoreImpl })).status, "queued");
  }
  const name = "conversa_" + [...storage.values()][0].revision + ".jsonl";
  const original = emptyArtifact();
  h.files.set(name, original);
  let loseResponse = true;
  const callSheetsImpl = async (action, { archive }) => {
    assert.equal(action, "archive_conversations");
    const data = h.context.arquivarConversasNoDrive_(archive);
    if (loseResponse) throw new Error("simulated timeout");
    return { status: "completed", data };
  };
  const run = () => exportConversationArchive({ env, getStoreImpl, callSheetsImpl });
  assert.equal((await run()).status, "failed");
  assert.equal(h.files.size, 3);
  assert.equal([...storage.keys()].filter(k => k.startsWith("pending/")).length, 3);
  loseResponse = false;
  const result = await run();
  assert.equal(result.status, "archived");
  assert.equal(result.rows, 3);
  assert.equal([...storage.keys()].filter(k => k.startsWith("done/")).length, 3);
  assert.equal((await run()).status, "caught_up");
  assert.equal(h.files.get(name)[0], original);
  assert.equal([...h.files.values()].flat().length, 4);
});
