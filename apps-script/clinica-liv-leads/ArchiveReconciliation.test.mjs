import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { createHash } from "node:crypto";
import { archiveRecordFromEnvelope } from "../../netlify/functions/lib/conversation-archive-outbox.mjs";

function setup(mode = "repair") {
  let now = Date.parse("2026-12-17T15:00:00Z");
  class Clock extends Date { static now() { return now; } }
  const state = { locked: false, mode, tasks: [], triggers: [], files: [], alarms: [], rows: {} };
  const props = new Map([["LIV_ARCHIVE_CHECK_MODE", mode]]);
  const properties = { getProperty: k => props.get(k), getProperties: () => Object.fromEntries(props),
    setProperty: (k,v) => props.set(k,v), deleteProperty: k => props.delete(k) };
  function iterator(list) { return { hasNext:()=>!!list.length, next:()=>list.shift(), getContinuationToken:()=>{state.rest=list;return "token";} }; }
  const folder = { isTrashed: () => false, getSharingAccess: () => "PRIVATE",
    searchFiles(query) {
      if (state.driveDown) throw Error("unavailable");
      const [start,end] = [...query.matchAll(/'([^']+)'/g)].map(m=>Date.parse(m[1]));
      const list = state.files.filter(f => f.modified >= start && f.modified < end);
      return iterator(list);
    },
    getFilesByName: name => {
      const list = state.files.filter(f => f.name === name);
      return { hasNext: () => !!list.length, next: () => list.shift() };
    },
    createFile(name, content) {
      const id = "file" + state.files.length;
      const file = { name, content, modified: now, getName: () => name, getId: () => id, getMimeType: () => "text/plain",
        getSharingAccess: () => state.public ? "ANYONE" : "PRIVATE", isTrashed: () => false,
        getSize: () => Buffer.byteLength(file.content), getBlob: () => {
          assert.equal(state.locked, false);
          return { getDataAsString: () => file.content };
        } };
      state.files.push(file);
      return file;
    } };
  function sheet(name) {
    const rows = state.rows[name];
    if (!rows) return null;
    return { getLastRow: () => rows.length, getLastColumn: () => rows[0].length,
      appendRow(row) {
        assert.equal(state.locked, true);
        assert.equal(name, "_WHATSAPP_MENSAGENS");
        rows.push(row);
        if (state.timeout) throw Error("ambiguous");
      },
      getRange(i,j,h=1,w=1) {
        const values = () => rows.slice(i-1,i+h-1).map(row => row.slice(j-1,j+w-1));
        return { getValues: values, getDisplayValues: values, getDisplayValue: () => values()[0][0],
          setNote(v) { state.note = v; return this; }, setBackground(v) { state.color = v; },
          createTextFinder: key => ({ matchEntireCell() { return this; }, findNext() {
            const index = values().findIndex(row => row[0] === key);
            return index < 0 ? null : { getRow: () => i + index };
          } }) };
      } };
  }
  const ctx = vm.createContext({ Date: Clock, console,
    DriveApp: { continueFileIterator:()=>iterator(state.rest), Access: { PRIVATE: "PRIVATE" }, getFolderById: () => folder },
    SpreadsheetApp: { openById: () => ({ getSheetByName: sheet }), flush() {} },
    PropertiesService: { getScriptProperties: () => properties },
    ScriptApp: { getProjectTriggers: () => state.triggers, newTrigger: name => ({
      timeBased() { return this; }, everyMinutes(n) { assert.equal(n,15); return this; },
      create() { state.triggers.push({ getHandlerFunction: () => name }); } }) },
    LockService: { getScriptLock: () => ({
      tryLock: () => { if (state.locked) return false; state.locked = true; return true; },
      releaseLock: () => { state.locked = false; } }) },
    Utilities: { formatDate: d => d.toISOString().slice(0,19), getUuid: () => "token",
      DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
      computeDigest: (_, text) => [...createHash("sha256").update(text).digest()] } });
  for (const name of ["Code","OpportunityStore","LeadClassification","CentralAtendimento","ConversationArchive","ArchiveReconciliation"]) {
    vm.runInContext(readFileSync(new URL("./" + name + ".gs",import.meta.url),"utf8"),ctx);
  }
  const phone = "+5511900000000", name = "Google Ads - Conversões";
  const headers = key => Array.from(vm.runInContext(key,ctx));
  const crm = ["opp-test",phone,"","amanda",name,2,"open","Consulta agendada","surgical_planning","human_team"];
  crm[23] = new Clock(now - 86400000);
  Object.assign(state.rows,{
    "_CRM_OPORTUNIDADES":[headers("OPPORTUNITY_HEADERS"),crm],
    [name]:[["A","B","Telefone (E.164)","Opportunity ID"],["","",phone,"opp-test"]],
    "_WHATSAPP_MENSAGENS":[headers("LEAD_MESSAGE_HEADERS")],
    "_WHATSAPP_EVENTOS":[headers("WHATSAPP_EVENT_HEADERS")],
    "_WHATSAPP_ROTAS_EXTERNAS":[["Event ID","Message ID","Telefone"]],
    "Central de Atendimento":[["Fila"]]
  });
  const entries = Array.from({length:5},(_,i) => {
    const at = new Clock(now - 5000000 + [0,21,3652,3658,3662][i]*1000).toISOString();
    const record = archiveRecordFromEnvelope({type:"whatsapp.inbound_message.received",id:"evt-"+i,
      whatsappInboundMessage:{id:"provider-"+i, wamid:"wamid.synthetic"+i,from:phone,type:"text",
        sendTime:at,text:{body:"Mensagem privada "+i}}});
    return {record,receivedAt:at};
  });
  const archive = (items = entries.slice(0,1)) => ctx.arquivarConversasNoDrive_({
    startAt:"2026-10-01T00:00:00Z",entries:items.map(e=>({...e,
      revision:createHash("sha256").update(JSON.stringify(e.record)).digest("hex")}))});
  return Object.assign(state,{ props, ctx, entries, archive, crm, phone, name,
    messages:state.rows._WHATSAPP_MENSAGENS, run:()=>ctx.conferirHistoricoArquivado(),
    advance:(min=31)=>{now+=min*60000;} });
}

test("default off, no enrollment or trigger, explicit installation is idempotent",()=>{
  const h=setup("");
  h.archive(); h.advance();
  assert.equal(h.run().status,"off");
  assert.throws(()=>h.ctx.instalarConferenciaArquivo_());
  assert.equal(h.triggers.length,0);
  h.props.set("LIV_ARCHIVE_CHECK_MODE","audit");
  h.ctx.instalarConferenciaArquivo_(); h.ctx.instalarConferenciaArquivo_();
  assert.equal(h.triggers.length,1);
  assert.equal(h.run().checked,0);
});

test("five inbound fragments after human takeover, grace, recovery and lost ACK",()=>{
  const h=setup();
  const before=JSON.stringify(h.crm);
  h.archive(h.entries.slice(0,3)); h.archive(h.entries.slice(3));
  assert.equal(h.run().checked,0);
  h.advance();
  assert.equal(h.run().recovered,5);
  assert.equal(h.messages.length,6);
  for (const {record:r} of h.entries) {
    const row=h.messages.find(v=>v[3]===r.messageId);
    assert.equal(row[2].toISOString(),r.at);
    assert.deepEqual(Array.from(row.slice(3,11)),[r.messageId,r.eventId,r.text,2,"opp-test","amanda",h.name,"paciente"]);
  }
  h.archive(); h.advance();
  assert.equal(h.run().pending,0);
  assert.equal(h.messages.length,6);
  assert.equal(JSON.stringify(h.crm),before);
  assert.equal(h.rows._WHATSAPP_EVENTOS.length,1);
  assert.equal(h.rows._WHATSAPP_CLASSIFICACAO,undefined);
});

test("audit groups masked alerts, unresolved tasks survive and clear only after repair",()=>{
  const h=setup("audit");
  h.archive(h.entries.slice(0,3));h.archive(h.entries.slice(3));h.advance();
  assert.equal(h.run().pending,5);
  assert.equal(h.color,"#a32721");
  assert.match(h.note,/Pendências 5/);
  assert.match(h.note,/linha 2/);
  assert.doesNotMatch(h.note,/55119|privada|opp-test|wamid/);
  assert.equal(h.messages.length,1);
  h.props.set("LIV_ARCHIVE_CHECK_MODE","repair");h.advance(61);
  assert.equal(h.run().recovered,5);
  assert.equal(h.color,"#356854");
  assert.equal(h.rows["Central de Atendimento"][0][0],"Fila");
});

for(const [risk,change] of [
  ["ambiguous phone",h=>h.rows._CRM_OPORTUNIDADES.push([...h.crm])],
  ["wrong visible lead",h=>h.rows[h.name][1][3]="other"],
  ["closed",h=>h.crm[6]="closed"],
  ["newer CRM",h=>h.crm[23]=new h.ctx.Date(h.ctx.Date.now())],
  ["different owner",h=>h.crm[3]="daniel"],
  ["external route",h=>h.rows._WHATSAPP_ROTAS_EXTERNAS.push(["evt-0","",h.phone])],
  ["nonlead",h=>h.rows._WHATSAPP_EVENTOS.push(["wamid.synthetic0","evt-0",h.phone,"",2,"nonlead","opp-test","amanda","resolved"])],
  ["provider ID collision",h=>h.messages.push(["+5511999999999","IN","","provider-0","other"])],
  ["event ID collision",h=>h.messages.push([h.phone,"IN","","other","evt-0"])],
  ["tampered backup",h=>h.files[0].content+=" "],
  ["duplicate file",h=>h.files.push(h.files[0])],
  ["public file",h=>h.public=true],
]) test("no write on "+risk,()=>{
  const h=setup(); h.archive(); change(h); h.advance();
  const before=JSON.stringify(h.rows);
  assert.equal(h.run().pending,1);
  assert.equal(JSON.stringify(h.rows),before);
  assert.equal(h.color,"#a32721");
});

test("ambiguous write retries by readback without duplicating",()=>{
  const h=setup(); h.archive(); h.advance(); h.timeout=true;
  assert.throws(h.run,/incomplete/);
  assert.equal(h.messages.length,2);
  h.timeout=false;
  assert.equal(h.run().pending,0);
  assert.equal(h.messages.length,2);
});

test("legacy file never grants authority; invalid schema and lock contention retain tasks",()=>{
  const h=setup(""); h.archive(); h.advance();
  h.props.set("LIV_ARCHIVE_CHECK_MODE","repair");
  assert.equal(h.run().waiting,1);
  h.locked=true;assert.equal(h.run().status,"busy");h.locked=false;
  h.messages[0][0]="unexpected";assert.throws(h.run,/incomplete/);
  h.messages[0][0]="Telefone";assert.equal(h.run().pending,1);
  assert.match(h.note,/sem recibo original/);
  assert.equal(h.messages.length,1);
});

test("unsupported entries stay out of repair and formula-like text is escaped",()=>{
  const h=setup();
  h.entries[0].record.text="=1+1";
  h.entries[1].record.direction="OUT";
  h.entries[2].record.messageType="audio";
  h.archive(h.entries.slice(0,3)); h.advance();
  assert.equal(h.run().checked,1);
  assert.equal(h.messages[1][5],"'=1+1");
});

test("rolling discovery resumes a page and reports legacy gaps without writing",()=>{
  const h=setup("");
  for(let i=0;i<21;i++){
    h.entries[0].record.eventId="evt-"+i;
    h.entries[0].record.messageId="wamid.synthetic"+i;
    h.archive();
  }
  h.advance();
  h.props.set("LIV_ARCHIVE_CHECK_MODE","repair");
  assert.equal(h.run().scanning,true);
  assert.equal(h.run().pending,20);
  assert.equal(h.run().pending,21);
  assert.equal(h.messages.length,1);
  assert.equal(h.run().waiting,0);
});

test("Drive outage is visible, subsequent scheduled scan catches up",()=>{
  const h=setup(""); h.archive();h.advance();
  h.props.set("LIV_ARCHIVE_CHECK_MODE","audit");
  h.driveDown=true;
  assert.equal(h.run().failed,true);
  assert.match(h.note,/incompleta/);
  h.driveDown=false;
  assert.equal(h.run().waiting,1);
  assert.equal(h.run().pending,1);
});

test("stale summary turns red on Central refresh even if trigger stops",()=>{
  const h=setup();h.run();h.advance(46);
  const cell={getDisplayValue:()=>"Fila",setNote(note){h.note=note;return this},setBackground(c){h.color=c}};
  h.ctx.sinalizarConferenciaArquivo_({getRange:()=>cell});
  assert.match(h.note,/atrasada/);
  assert.equal(h.color,"#a32721");
});

test("two archived revisions of the same inbound text require review",()=>{
  const h=setup();
  h.archive();
  h.entries[0].record.text="Revisão incompatível";
  h.archive();h.advance();
  assert.equal(h.run().pending,2);
  assert.equal(h.messages.length,1);
  assert.match(h.note,/conflito/);
  h.advance(61);
  const key=[...h.props.keys()].find(k=>k.startsWith("LIV_ARCHIVE_PENDING_"));
  h.props.delete(key);
  assert.equal(h.run().pending,1);
  assert.equal(h.messages.length,1);
});

test("event persisted before failure is respected without replaying the event",()=>{
  const h=setup();
  h.rows._WHATSAPP_EVENTOS.push(["wamid.synthetic0","evt-0",h.phone,"",2,"phone_identity","opp-test","amanda","resolved"]);
  h.archive();h.advance();
  assert.equal(h.run().recovered,1);
  assert.equal(h.rows._WHATSAPP_EVENTOS.length,2);
});

test("a reply already sent by the team stays last in the Central after recovery",()=>{
  const h=setup();
  vm.runInContext(readFileSync(new URL("./Retomadas.gs",import.meta.url),"utf8"),h.ctx);
  h.messages.push([h.phone,"OUT",new h.ctx.Date(h.ctx.Date.now()),"sent","out","Resposta da equipe",2,"opp-test","amanda",h.name,"equipe_humana"]);
  h.archive();h.advance();
  assert.equal(h.run().recovered,1);
  const sheet=h.ctx.SpreadsheetApp.openById().getSheetByName("_WHATSAPP_MENSAGENS");
  const history=Object.values(h.ctx.carregarConversasRetomadas_(sheet,{includeAuthorship:true}))[0];
  assert.equal(history.length,2);
  assert.equal(history.at(-1).source,"human");
  assert.equal(history[0].messageId,"wamid.synthetic0");
});

test("rollback leaves verified work intact and does not insert while off",()=>{
  const h=setup();h.archive();h.advance();
  h.props.delete("LIV_ARCHIVE_CHECK_MODE");
  assert.equal(h.run().status,"off");
  assert.equal(h.messages.length,1);
  h.props.set("LIV_ARCHIVE_CHECK_MODE","audit");
  assert.equal(h.run().pending,1);
  assert.equal(h.messages.length,1);
});

test("400 verified texts plus overflow, duplicate ACKs and repeat scans",()=>{
  const h=setup();
  for(let i=0;i<401;i++){
    const record={...h.entries[0].record,eventId:"bulk-"+i,messageId:"wamid.bulk"+i,providerMessageId:"provider-"+i};
    const batch=[{record,receivedAt:record.at}];
    assert.equal(h.archive(batch).ok,true);
    if(i%20===0) assert.equal(h.archive(batch).ok,true);
  }
  assert.equal(h.run().checked,0);
  h.advance();
  let recovered=0;
  for(let i=0;i<25;i++) recovered+=h.run().recovered;
  assert.equal(recovered,400);
  assert.equal(h.messages.length,401);
  assert.equal(new Set(h.messages.slice(1).map(r=>r[3])).size,400);
  assert.equal(h.files.length,401);
  assert.equal(h.run().pending,1);
  assert.match(h.note,/sem recibo original/);
});
