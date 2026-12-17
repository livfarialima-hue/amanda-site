// The authenticated archive path supplies the receipts. Drive files by
// themselves never authorize writing to a patient's history.
const ARCHIVE_CHECK = Object.freeze({
  mode: "LIV_ARCHIVE_CHECK_MODE", prefix: "LIV_ARCHIVE_PENDING_",
  cursor: "LIV_ARCHIVE_SCAN_CURSOR", limit: 400,
  summary: "LIV_ARCHIVE_CHECK_SUMMARY", batch: 20, grace: 30 * 60000,
  retry: 60 * 60000, handler: "conferirHistoricoArquivado",
});

function modoConferenciaArquivo_(props) {
  const mode = props.getProperty(ARCHIVE_CHECK.mode);
  return ["audit", "repair"].includes(mode) ? mode : "";
}

// No message, contact or patient name in properties. Same revision on a
// lost ACK keeps its original due date. The archive lease serializes writers.
function registrarReciboConferencia_(props, record, receipt) {
  if (!modoConferenciaArquivo_(props) || record.direction !== "IN" ||
      record.author !== "patient" || record.source !== "whatsapp.inbound_message.received" ||
      record.messageType !== "text") return;
  const key = ARCHIVE_CHECK.prefix + receipt.revision;
  const existing = JSON.parse(props.getProperty(key) || "null");
  if ((!existing || existing.legacy) && filaConferenciaArquivo_(props).length < ARCHIVE_CHECK.limit) {
    props.setProperty(key, JSON.stringify({ id: receipt.fileId, sha: receipt.sha256,
      due: Date.now() + ARCHIVE_CHECK.grace }));
  }
}

function lerEntradaConferencia_(folder, task) {
  const files = folder.getFilesByName("conversa_" + task.revision + ".jsonl");
  let content = null, count = 0;
  while (files.hasNext()) {
    const file = files.next();
    if (++count > 10 || file.isTrashed() || file.getSharingAccess() !== DriveApp.Access.PRIVATE ||
        file.getMimeType() !== "text/plain" || file.getSize() > 300000) throw Error("arquivo");
    if (!file.getSize()) continue;
    if (content !== null || file.getId() !== task.id) throw Error("arquivo");
    content = file.getBlob().getDataAsString("UTF-8");
  }
  if (!content || (task.sha && hashArquivoConversas_(content) !== task.sha) || (!task.sha && !task.legacy)) throw Error("arquivo");
  const lines = content.split("\n");
  const meta = JSON.parse(lines[0]), record = JSON.parse(lines[1]);
  if (lines.length !== 3 || lines[2] || meta.kind !== "backup_metadata" ||
      meta.revision !== task.revision || hashArquivoConversas_(lines[1]) !== task.revision ||
      record.schemaVersion !== 2 || record.direction !== "IN" || record.author !== "patient" ||
      record.source !== "whatsapp.inbound_message.received" || record.messageType !== "text" ||
      !/^\+?\d{8,15}$/.test(record.phone) || !Number.isFinite(Date.parse(record.at)) ||
      Date.parse(record.at) > Date.now() || !record.messageId || !record.eventId ||
      typeof record.text !== "string") throw Error("arquivo");
  return record;
}

function tabelaConferencia_(book, name, expected) {
  const sheet = book.getSheetByName(name);
  if (!sheet || !sheet.getLastRow()) throw Error("estrutura");
  const headers = sheet.getRange(1, 1, 1, expected.length).getDisplayValues()[0];
  if (expected.some((h, i) => h !== headers[i])) throw Error("estrutura");
  return sheet;
}

function dadosConferencia_(sheet, col, width) {
  const rows = sheet.getLastRow() - 1;
  return rows > 0 ? sheet.getRange(2, col, rows, width).getValues() : [];
}

function vinculoEntradaArquivo_(book, r) {
  const phone = normalizePhone_(r.phone);
  const crm = tabelaConferencia_(book, OPPORTUNITY_STORE_CONFIG.sheetName, OPPORTUNITY_HEADERS);
  const rows = dadosConferencia_(crm, 1, OPPORTUNITY_HEADERS.length);
  const matches = rows.filter(row => normalizePhone_(row[1]) === phone);
  if (matches.length !== 1) return null;
  const row = matches[0], id = String(row[0] || ""), professional = row[3];
  const name = professional === "amanda" ? CONFIG.sheetName :
    professional === "daniel" ? CONFIG.danielSheetName : "";
  const leadRow = Number(row[5]);
  if (!id || !name || row[4] !== name || row[6] !== "open" || row[25] ||
      !Number.isInteger(leadRow) || leadRow < 2 || !(row[23] instanceof Date) ||
      !(row[23].getTime() <= Date.parse(r.at)) || rows.filter(v => v[0] === id).length !== 1) return null;
  const visible = book.getSheetByName(name);
  if (!visible || visible.getLastRow() < leadRow) return null;
  const headers = visible.getRange(1, 1, 1, visible.getLastColumn()).getDisplayValues()[0];
  const col = headers.indexOf("Opportunity ID");
  if (col < 0 || col !== headers.lastIndexOf("Opportunity ID") || headers[2] !== "Telefone (E.164)") return null;
  const ids = dadosConferencia_(visible, col + 1, 1);
  const phones = dadosConferencia_(visible, 3, 1);
  if (ids[leadRow - 2][0] !== id || ids.filter(v => v[0] === id).length !== 1 ||
      normalizePhone_(phones[leadRow - 2][0]) !== phone ||
      phones.filter(v => normalizePhone_(v[0]) === phone).length !== 1) return null;
  return { opportunityId: id, professional, leadSheetName: name, leadRow };
}

function confereLinhaArquivo_(row, r, link) {
  return normalizePhone_(row[0]) === normalizePhone_(r.phone) && row[1] === "IN" &&
    row[2] instanceof Date && Math.abs(row[2].getTime() - Date.parse(r.at)) < 1000 &&
    row[3] === r.messageId && row[4] === r.eventId &&
    [r.text.trim(), safeText_(r.text, 32768)].includes(String(row[5])) &&
    (!link || (Number(row[6]) === link.leadRow && row[7] === link.opportunityId &&
      row[8] === link.professional && row[9] === link.leadSheetName));
}

// Called under the same script lock as append_lead. Do not replay doPost,
// enqueue classification, move the CRM or change human takeover controls.
function conferirEntradaArquivo_(book, sheet, ids, task, repair) {
  const r = task.record;
  const keys = [r.messageId, r.eventId, r.providerMessageId].filter(Boolean).map(k => String(k).toLowerCase());
  const hits = pairs => pairs.reduce((out, row, i) => {
    if (keys.includes(String(row[0]).toLowerCase()) || keys.includes(String(row[1]).toLowerCase())) out.push(i + 2);
    return out;
  }, []);
  const found = hits(ids);
  if (found.length) {
    return found.length === 1 && confereLinhaArquivo_(sheet.getRange(found[0], 1, 1, 14).getValues()[0], r)
      ? "presente" : "conflito";
  }
  if (task.conflict) return "conflito";
  if (!r.text.trim() || r.textTruncated !== false || r.text.length > 32768 ||
      !/^wamid\.[a-zA-Z0-9+/=_-]{1,480}$/.test(r.messageId) ||
      !/^[a-zA-Z0-9_.:-]{1,200}$/.test(r.eventId)) return "conteúdo";
  const external = tabelaConferencia_(book, "_WHATSAPP_ROTAS_EXTERNAS", ["Event ID","Message ID","Telefone"]);
  const routes = dadosConferencia_(external, 1, 3);
  if (hits(routes).length || routes.some(row => normalizePhone_(row[2]) === normalizePhone_(r.phone))) return "rota externa";
  const link = vinculoEntradaArquivo_(book, r);
  if (!link) return "vínculo";
  task.line = link.leadRow;
  const events = dadosConferencia_(tabelaConferencia_(book, CONFIG.eventSheetName,
    WHATSAPP_EVENT_HEADERS.slice(0, 9)), 1, 9);
  const prior = hits(events);
  if (prior.length) {
    const event = events[prior[0] - 2];
    if (prior.length !== 1 || event[0] !== r.messageId || event[1] !== r.eventId ||
        normalizePhone_(event[2]) !== normalizePhone_(r.phone) || event[6] !== link.opportunityId ||
        event[7] !== link.professional || event[8] !== "resolved" ||
        !["phone_identity", "inserted"].includes(event[5])) return "evento";
  }
  if (!repair || task.legacy) return task.legacy ? "sem recibo original" : "ausente";
  if (sheet.getLastRow() !== ids.length + 1 ||
      modoConferenciaArquivo_(PropertiesService.getScriptProperties()) !== "repair") return "revalidar";
  const written = recordLeadMessageOnly_(book, link.leadRow, {
    ...link, phone: r.phone, contactAt: new Date(r.at), messageId: r.messageId, eventId: r.eventId,
    text: r.text, messageType: "text", relatedMessageId: r.relatedMessageId,
  }, "IN");
  SpreadsheetApp.flush();
  const last = sheet.getLastRow();
  if (!written || !written.created || last !== ids.length + 2 ||
      !confereLinhaArquivo_(sheet.getRange(last, 1, 1, 14).getValues()[0], r, link)) throw Error("releitura");
  ids.push([r.messageId, r.eventId]);
  return "recuperada";
}

// Catch up on pre-activation files and missed receipts. The cursor only moves
// after the page is accounted for. File names and even self-consistent hashes
// on Drive are not credentials for automatic insertion.
function paginaConferenciaArquivo_(props, folder) {
  const raw = props.getProperty(ARCHIVE_CHECK.cursor);
  const cursor = JSON.parse(raw || "{}");
  const end = cursor.end || Date.now() - ARCHIVE_CHECK.grace;
  const start = cursor.start || end - 7 * 86400000;
  let files;
  if (cursor.token) {
    try { files = DriveApp.continueFileIterator(cursor.token); }
    catch (_) { /* Retry the same bounded window if the token expired. */ }
  }
  if (!files) {
    files = folder.searchFiles("trashed = false and modifiedDate >= '" +
      new Date(start).toISOString() + "' and modifiedDate < '" + new Date(end).toISOString() + "'");
  }
  const tasks = [];
  let count = 0;
  while (count++ < ARCHIVE_CHECK.batch && files.hasNext()) {
    const file = files.next();
    const match = /^conversa_([a-f0-9]{64})\.jsonl$/.exec(file.getName());
    if (!match || !file.getSize()) continue;
    const revision = match[1], key = ARCHIVE_CHECK.prefix + revision;
    if (props.getProperty(key)) continue;
    const task = { id: file.getId(), key, revision, legacy: true, due: Date.now() };
    try {
      if (file.isTrashed() || file.getSharingAccess() !== DriveApp.Access.PRIVATE ||
          file.getSize() > 300000 || file.getMimeType() !== "text/plain") throw Error("arquivo");
      const content = file.getBlob().getDataAsString("UTF-8");
      task.sha = hashArquivoConversas_(content);
      const record = JSON.parse(content.split("\n")[1]);
      if (record.direction !== "IN" || record.author !== "patient" ||
          record.messageType !== "text" || record.source !== "whatsapp.inbound_message.received") continue;
      if (hashArquivoConversas_(content.split("\n")[1]) !== revision) throw Error("arquivo");
    } catch (_) { task.sha = ""; }
    tasks.push(task);
  }
  const next = files.hasNext() ? { start, end, token: files.getContinuationToken() } : { start: end };
  return { raw, tasks, next };
}

function filaConferenciaArquivo_(props) {
  const all = props.getProperties();
  return Object.keys(all).filter(k => k.startsWith(ARCHIVE_CHECK.prefix))
    .map(key => ({ ...JSON.parse(all[key]), key, revision: key.slice(ARCHIVE_CHECK.prefix.length) }))
    .sort((a, b) => a.due - b.due || a.key.localeCompare(b.key));
}

function resumirConferenciaArquivo_(props, result) {
  const queue = filaConferenciaArquivo_(props);
  const pending = queue.filter(t => t.reason);
  const summary = { at: Date.now(), ...result, pending: pending.length,
    waiting: queue.filter(t => !t.reason && t.due <= Date.now()).length,
    details: pending.slice(0, 30).map(t => t.revision.slice(0, 12) + " · " + t.reason +
      (t.line ? " · linha " + t.line : "") + (t.at ? " · " + t.at : "")) };
  props.setProperty(ARCHIVE_CHECK.summary, JSON.stringify(summary));
  return summary;
}

// Drive readback happens outside the patient lock. A failed or ambiguous
// write stops this batch. The next run starts with fresh IDs, not a replay.
function conferirHistoricoArquivado() {
  const props = PropertiesService.getScriptProperties();
  const mode = modoConferenciaArquivo_(props);
  if (!mode) return { status: "off" };
  let central;
  const result = { checked: 0, recovered: 0, failed: false };
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    const book = SpreadsheetApp.openById(CONFIG.spreadsheetId);
    central = book.getSheetByName(CENTRAL_ATENDIMENTO_CONFIG.sheetName);
    const folder = pastaPrivadaArquivoConversas_();
    const batch = filaConferenciaArquivo_(props).filter(t => t.due <= Date.now())
      .sort((a,b) => Number(!!a.reason) - Number(!!b.reason)).slice(0, ARCHIVE_CHECK.batch);
    let page;
    try { page = paginaConferenciaArquivo_(props, folder); }
    catch (_) { result.failed = true; }
    for (const t of batch) {
      try { t.record = lerEntradaConferencia_(folder, t); }
      catch (_) { t.record = null; }
    }
    if (!lock.tryLock(1000)) return { status: "busy" };
    locked = true;
    if (modoConferenciaArquivo_(props) !== mode) return { status: "mode_changed" };
    const start = Date.now();
    if (batch.length) {
      const sheet = tabelaConferencia_(book, CONFIG.messageSheetName, LEAD_MESSAGE_HEADERS);
      const ids = dadosConferencia_(sheet, 4, 2);
      for (const t of batch) {
        // Yield before the normal inbound handler's five-second lock timeout.
        if (result.checked && Date.now() - start > 1500) break;
        const current = JSON.parse(props.getProperty(t.key) || "null");
        if (!current || current.due !== t.due || current.id !== t.id || current.sha !== t.sha ||
            current.legacy !== t.legacy) continue;
        delete t.line;
        t.conflict = current.conflict || (t.record && batch.some(other => other !== t && other.record &&
          (other.record.messageId === t.record.messageId || other.record.eventId === t.record.eventId)));
        const reason = !t.record ? "arquivo" :
          conferirEntradaArquivo_(book, sheet, ids, t, mode === "repair");
        if (reason === "presente" || reason === "recuperada") {
          props.deleteProperty(t.key);
          if (reason === "recuperada") result.recovered++;
        } else {
          props.setProperty(t.key, JSON.stringify({ id: t.id, sha: t.sha, legacy: t.legacy, conflict: t.conflict,
            due: Date.now() + (current.reason === reason ? 24 : 1) * ARCHIVE_CHECK.retry, reason, line: t.line,
            at: t.record ? Utilities.formatDate(new Date(t.record.at), CONFIG.timezone, "dd/MM HH:mm:ss") : "" }));
        }
        result.checked++;
      }
    }
    if (page && page.raw === props.getProperty(ARCHIVE_CHECK.cursor)) {
      let count = filaConferenciaArquivo_(props).length;
      for (const t of page.tasks) {
        if (props.getProperty(t.key)) continue;
        if (count >= ARCHIVE_CHECK.limit) {
          result.full = true;
          break;
        }
        props.setProperty(t.key, JSON.stringify({ id: t.id, sha: t.sha, legacy: true, due: t.due }));
        count++;
      }
      if (!result.full) props.setProperty(ARCHIVE_CHECK.cursor, JSON.stringify(page.next));
      result.scanning = !!page.next.token;
    }
    const summary = resumirConferenciaArquivo_(props, result);
    if (central) sinalizarConferenciaArquivo_(central);
    return summary;
  } catch (_) {
    result.failed = true;
    // Preserve all unconfirmed tasks. No raw errors or message content in logs.
    resumirConferenciaArquivo_(props, result);
    if (central) {
      try { sinalizarConferenciaArquivo_(central); }
      catch (_) { console.warn("archive_check_display_unavailable"); }
    }
    throw Error("archive_reconciliation_incomplete");
  } finally {
    if (locked) lock.releaseLock();
  }
}

// Only installed explicitly in the editor, never by publishing or opening the sheet.
function instalarConferenciaArquivo_() {
  const props = PropertiesService.getScriptProperties();
  if (!modoConferenciaArquivo_(props)) throw Error("archive_check_disabled");
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === ARCHIVE_CHECK.handler)) {
    ScriptApp.newTrigger(ARCHIVE_CHECK.handler).timeBased().everyMinutes(15).create();
  }
}

function sinalizarConferenciaArquivo_(sheet) {
  const props = PropertiesService.getScriptProperties();
  const mode = modoConferenciaArquivo_(props);
  const raw = props.getProperty(ARCHIVE_CHECK.summary);
  if (!mode && !raw) return;
  const cell = sheet.getRange(1, 1);
  if (cell.getDisplayValue() !== "Fila") return;
  const help = "As filas ativas ficam no topo. Retomadas enviadas ou canceladas descem para o histórico recente e desaparecem após 24 horas.";
  const info = JSON.parse(raw || "null");
  const stale = !info || info.failed || Date.now() - info.at > 45 * 60000;
  const alert = mode && (stale || info.pending || info.waiting || info.full || info.scanning);
  const lines = mode ? [
    "WhatsApp e LEADS · " + (mode === "audit" ? "conferência" : "recuperação"),
    stale ? "Conferência incompleta ou atrasada. Verificar o acionador." : "",
    info ? Utilities.formatDate(new Date(info.at), CONFIG.timezone, "dd/MM HH:mm") +
      " · Pendências " + info.pending + " · Na fila " + info.waiting + " · Recuperadas no ciclo " + info.recovered : "",
    info && info.full ? "Fila cheia. Conferência do Drive pausada até liberar espaço." : "",
    info && info.scanning ? "Conferência do Drive em andamento." : "",
    ...(info ? info.details : []),
    info && info.pending > info.details.length ? "Mais " + (info.pending - info.details.length) + " pendências." : "",
    alert ? "Conferir pelo prefixo do arquivo conversa_ no Drive. Não reenviar mensagens." : ""
  ] : [];
  cell.setNote(lines.concat(help).filter(Boolean).join("\n")).setBackground(alert ? "#a32721" : "#356854");
}
