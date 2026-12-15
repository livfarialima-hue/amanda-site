import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(
  new URL("./ConsultasSync.gs", import.meta.url),
  "utf8",
);

const CONSULTATION_HEADERS = [
  "ID da consulta",
  "Telefone (E.164)",
  "Nome do paciente",
  "Profissional",
  "Tipo de consulta",
  "Tema / procedimento",
  "Local / modalidade",
  "Data agendada",
  "Horário agendado",
  "Status",
  "Sala",
  "Duração (min)",
  "Opportunity ID",
  "ID do evento Google", "Sincronização Google Agenda", "Erro Google Agenda", "ID da agenda Google",
  "Próxima ação", "Motivo de supressão", "Canal preferido", "Consentimento para contato",
  "Confirmação da paciente", "Última interação humana", "Pós-consulta elegível em",
];

function loadReservation({
  missingHeader = "",
  exclusive = true,
  leadVisible = true,
  status = "Disponível",
  professional = "Dra. Amanda",
  room = "Sala 1",
  roomConflict = false,
  existingAppointment = false,
  linked = false,
  existingStatus = "Consulta agendada",
} = {}) {
  const writes = [];
  const upserts = [];
  const scheduleRows = [
    [
      "Data",
      "Dia",
      "Horário",
      "Status",
      "Profissional",
      "Observação",
      "Semana",
    ],
    [
      "04/08/2026",
      "Terça-feira",
      "10:00",
      status,
      professional,
      "",
      "03/08–08/08",
    ],
  ];
  const consultationRow = [
    "whatsapp-existing-1",
    "+5511900000000",
    "Maria Silva",
    professional,
    "Primeira consulta",
    "",
    "Clínica LIV Faria Lima",
    "04/08/2026",
    "10:00",
    existingStatus,
    room,
    60,
    "opp-amanda-existing",
    linked ? "event-old" : "", linked ? "Sincronizado em 13/12/2026 10:30" : "", "", linked ? "calendar-1" : "",
  ];
  const scheduleSheet = {
    getLastRow: () => 7,
    getRange(row, column, rowCount, columnCount) {
      if (row === 6 && column === 1 && rowCount === 2) {
        return {
          getDisplayValues: () => scheduleRows,
        };
      }

      return {
        setValue(value) {
          scheduleRows[row-6][column-1]=value;
          writes.push({ row, column, value });
        },
      };
    },
  };
  const consultationSheet = {
    getLastRow: () => existingAppointment ? 2 : 1,
    getLastColumn: () => CONSULTATION_HEADERS.length,
    getRange(row) {
      return {
        getDisplayValues: () => [
          row === 1 ? CONSULTATION_HEADERS.map(h=>h===missingHeader ? "Não reconhecida" : h) : consultationRow,
        ],
        getValues: () => [
          row === 1 ? CONSULTATION_HEADERS : consultationRow,
        ],
      };
    },
    setColumnWidth() {},
  };
  const spreadsheet = {
    getSheetByName(name) {
      if (name === "Datas Consulta") return scheduleSheet;
      if (name === "Consultas") return consultationSheet;
      return null;
    },
  };
  const receiptStore=new Map();
  const sandbox = {
    PropertiesService: {getScriptProperties:()=>({setProperty:(k,v)=>receiptStore.set(k,v),getProperty:key=>key==="LIV_AGENDA_EXCLUSIVE_UNTIL_MS"?(exclusive?String(sandbox.Date.now()+300000):null):receiptStore.get(key)??({
      "LIV_OFF_GRID_manual-review-001": JSON.stringify(["manual-outside-grid","opp-amanda-outside-grid","amanda","2026-08-04","15:00",90,"maria silva","+5511900000000"]),
      "LIV_OFF_GRID_manual-review-002": JSON.stringify(["manual-room-conflict","opp-amanda-room-conflict","amanda","2026-08-04","15:00",90,"maria silva","+5511900000000"]),
    })[key]})},
    console,
    Date: class extends Date { static now(){ return Date.parse("2026-07-29T12:00:00-03:00"); } },
    JSON,
    Math,
    Number,
    Object,
    Set,
    String,
    CONFIG: {
      appointmentSlotsSheetName: "Datas Consulta",
      appointmentSlotsHeaderRow: 6,
      appointmentSlotsColumns: 7,
    },
    findScheduleColumn_(headers, expected) {
      return headers.indexOf(expected);
    },
    SpreadsheetApp: {
      openById: () => spreadsheet,
      flush() {},
    },
    Utilities: {
      formatDate(date, _timezone, pattern) {
        if (pattern === "yyyy-MM-dd") {
          return date.toISOString().slice(0, 10);
        }
        return "29/07/2026 21:00";
      },
    },
  };

  vm.runInNewContext(source, sandbox);
  sandbox.resolverOportunidadeCanonica_ = (_spreadsheet, input) => ({
    ok: true,
    found: { values: [input.opportunityId] },
    matchedBy: "opportunity_id",
  });
  sandbox.garantirEstruturaSincronizacaoConsultas_ = () => {};
  sandbox.localizarConsultaExistente_ = () =>
    existingAppointment ? 2 : null;
  sandbox.escolherSalaDisponivelConsulta_ = () =>
    roomConflict
      ? { ok: false, error: "room_not_available" }
      : {
          ok: true,
          room,
          durationMinutes: 60,
          roomConflict: false,
          conflictCount: 0,
        };
  const calendarId = vm.runInNewContext("CONSULTAS_SYNC_CONFIG.roomCalendars",sandbox)[room];
  const calendarEventId = "synthetic-event";
  sandbox.sincronizarConsultaComAgendaNaLinha_ = () => {
    const input = upserts.at(-1);
    const interval = sandbox.intervaloConsultaAgenda_(input.scheduledDate,input.scheduledTime,input.durationMinutes);
    consultationRow[13] = calendarEventId;
    consultationRow[14] = "Sincronizado";
    consultationRow[16] = calendarId;
    sandbox.CalendarApp = {getCalendarById:()=>({getEvents:()=>[],getEventById:()=>({
      getId:()=>calendarEventId,getStartTime:()=>interval.start,getEndTime:()=>interval.end,
      getTitle:()=>sandbox.rotuloAgendaTipoConsulta_(input.consultationType)+" — "+input.professional,
      getLocation:()=>"Clínica LIV Faria Lima — "+room,
    })})};
    return {ok:true, room, calendarId, calendarEventId, roomConflict, conflictCount:roomConflict ? 1 : 0};
  };
  sandbox.upsertConsulta_ = (_sheet, input) => {
    upserts.push(input);
    consultationRow.splice(0,consultationRow.length,input.appointmentId,input.phone,input.name,
      input.professional,input.consultationType,"",input.location,input.scheduledDate,
      input.scheduledTime,input.status,room,input.durationMinutes,input.opportunityId,"","","","","","",input.preferredChannel,input.consent,"","","");
    return {ok:true,row:2,appointmentId:input.appointmentId,expected:consultationRow.slice()};
  };
  sandbox.atualizarAgendaVisivelNoLead_ = () => leadVisible;
  sandbox.atualizarStatusLeadDaConsulta_ = (
    _spreadsheet,
    _phone,
    _professional,
    leadStatus,
  ) => {
    writes.push({ leadStatus });
    return {ok:true};
  };

  return {
    reserve: sandbox.reservarHorarioEAgendarConsultaV2_,
    writes,
    upserts,
  };
}

test("atomically blocks the selected slot and schedules the consultation", () => {
  const { reserve, writes } = loadReservation();
  const result = reserve({
    appointmentId: "whatsapp-selection-1",
    opportunityId: "opp-amanda-1",
    phone: "+5511900000000",
    name: "Maria Silva",
    professional: "Dra. Amanda",
    scheduledDate: "2026-08-04",
    scheduledTime: "10:00",
  });

  assert.equal(result.ok, true);
  assert.equal(result.reserved, true);
  assert.equal(result.scheduledDate, "2026-08-04");
  assert.equal(result.scheduledTime, "10:00");
  assert.equal(result.room, "Sala 1");
  assert.deepEqual(
    writes.find((write) => write.column === 4),
    { row: 7, column: 4, value: "Bloqueado" },
  );
  assert.equal(
    writes.some(
      (write) => write.leadStatus === "Consulta agendada",
    ),
    true,
  );
});

test("refuses a slot that is no longer available", () => {
  const { reserve, writes } = loadReservation({
    status: "Bloqueado",
  });
  const result = reserve({
    appointmentId: "whatsapp-selection-2",
    opportunityId: "opp-amanda-2",
    phone: "+5511900000000",
    professional: "Dra. Amanda",
    scheduledDate: "2026-08-04",
    scheduledTime: "10:00",
  });

  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    ok: false,
    error: "slot_not_available",
  });
  assert.equal(writes.length, 0);
});

test("a human-confirmed appointment outside the grid is recorded without changing Datas Consulta", () => {
  const { reserve, writes, upserts } = loadReservation({
    status: "Bloqueado",
  });
  const result = reserve({
    appointmentId: "manual-outside-grid", authorizedOffGrid:true, offGridApprovalId:"manual-review-001",
    opportunityId: "opp-amanda-outside-grid",
    phone: "+5511900000000",
    professional: "Dra. Amanda",
    scheduledDate: "2026-08-04",
    scheduledTime: "15:00", name:"Maria Silva",
    humanConfirmed: true,
  });

  assert.equal(result.ok, true);
  assert.equal(result.reserved, true);
  assert.equal(result.offGrid, true);
  assert.equal(result.scheduleRow, null);
  assert.equal(
    writes.some((write) => write.column === 4),
    false,
  );
  assert.equal(
    writes.some((write) => write.leadStatus === "Consulta agendada"),
    true,
  );
  assert.equal(upserts[0].preferredChannel, "WhatsApp");
  assert.equal(upserts[0].consent, "Sem consentimento");
  assert.equal(upserts[0].patientConfirmedAt, "");
  assert.equal(upserts[0].lastHumanInteractionAt instanceof Date, true);
  assert.equal(upserts[0].nextAction, "Aguardar a consulta agendada.");
});

test("a human-confirmed Amanda appointment fails closed when Sala 1 is occupied", () => {
  const { reserve, writes, upserts } = loadReservation({
    status: "Bloqueado",
    roomConflict: true,
  });
  const result = reserve({
    appointmentId: "manual-room-conflict",
    authorizedOffGrid: true, offGridApprovalId:"manual-review-002",
    opportunityId: "opp-amanda-room-conflict",
    phone: "+5511900000000",
    professional: "Dra. Amanda",
    scheduledDate: "2026-08-04",
    scheduledTime: "15:00", name:"Maria Silva",
    humanConfirmed: true,
  });

  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    ok: false,
    error: "room_not_available",
  });
  assert.equal(writes.length, 0);
  assert.equal(upserts.length, 0);
});

test("a repeated structured receipt preserves the row, calendar, contact preference and grid", () => {
  for (const humanConfirmed of [true, false]) {
    for (const appointmentId of ["whatsapp-existing-1","new-receipt-id"]) {
      const {reserve,writes,upserts} = loadReservation({existingAppointment:true});
      const input = {appointmentId,opportunityId:"opp-amanda-existing",phone:"+5511900000000",
        professional:"Dra. Amanda",scheduledDate:"2026-08-04",scheduledTime:"10:00",
        humanConfirmed, durationMinutes:90, consent:"Sim"};
      const result = reserve(input);
      assert.equal(result.preservedExisting,true);
      assert.equal(result.appointmentId,"whatsapp-existing-1");
      assert.equal(result.reserved,false);
      assert.equal(result.needsReview,true);
      for (const changes of [{phone:"+5511900000088"},{opportunityId:"other"},{professional:"Dr. Daniel"},{scheduledTime:"10:30"}]) {
        assert.equal(reserve({...input,...changes}).ok,false);
      }
      assert.deepEqual(writes,[]);
      assert.deepEqual(upserts,[]);
    }
  }
});

test("mesmo evento sincronizado requer revisão se o novo recibo divergir em tipo ou duração", () => {
  const {reserve,writes,upserts} = loadReservation({existingAppointment:true,linked:true});
  const input = {appointmentId:"new",opportunityId:"opp-amanda-existing",phone:"+5511900000000",
    professional:"Dra. Amanda",scheduledDate:"2026-08-04",scheduledTime:"10:00",
    humanConfirmed:true, consultationType:"Primeira consulta", durationMinutes:60};
  assert.equal(reserve(input).needsReview,false);
  for (const changes of [{durationMinutes:90},{consultationType:"Retorno"}]) {
    const result=reserve({...input,...changes});
    assert.equal(result.preservedExisting,true);
    assert.equal(result.needsReview,true);
  }
  assert.equal(writes.length+upserts.length,0);
});

test("a repeated receipt never reopens a closed consultation", () => {
  const { reserve, writes, upserts } = loadReservation({
    existingAppointment: true,
    existingStatus: "Realizada",
  });
  const result = reserve({
    appointmentId: "whatsapp-existing-1",
    opportunityId: "opp-amanda-existing",
    phone: "+5511900000000",
    professional: "Dra. Amanda",
    scheduledDate: "2026-08-04",
    scheduledTime: "10:00",
    humanConfirmed: true,
  });

  assert.equal(result.ok, true);
  assert.equal(result.duplicate, true);
  assert.equal(result.preservedClosed, true);
  assert.equal(upserts.length, 0);
  assert.equal(writes.length, 0);
});

test("blocks a Daniel slot and assigns Sala 2", () => {
  const { reserve, writes } = loadReservation({
    professional: "Dr. Daniel",
    room: "Sala 2",
  });
  const result = reserve({
    appointmentId: "whatsapp-daniel-1",
    opportunityId: "opp-daniel-1",
    phone: "+5511900000001",
    name: "Paciente Daniel",
    professional: "Dr. Daniel",
    scheduledDate: "2026-08-04",
    scheduledTime: "10:00",
  });

  assert.equal(result.ok, true);
  assert.equal(result.reserved, true);
  assert.equal(result.room, "Sala 2");
  assert.equal(
    writes.some(
      (write) => write.leadStatus === "Consulta agendada",
    ),
    true,
  );
});

test("refuses WhatsApp appointment automation for other professionals", () => {
  const { reserve, writes } = loadReservation();
  const result = reserve({
    appointmentId: "whatsapp-external-1",
    phone: "+5511900000002",
    professional: "Dra. Marina",
    scheduledDate: "2026-08-04",
    scheduledTime: "10:00",
  });

  assert.deepEqual(JSON.parse(JSON.stringify(result)), {
    ok: false,
    error: "unsupported_professional",
  });
  assert.equal(writes.length, 0);
});

test("recibos repetidos de consultas encerradas não comprovam reserva ativa",()=>{
  for (const existingStatus of ["Cancelada","Realizada","Não compareceu"]){
    const {reserve,writes,upserts}=loadReservation({existingAppointment:true,existingStatus});
    const result=reserve({appointmentId:"whatsapp-existing-1",opportunityId:"opp-amanda-existing",
      phone:"+5511900000000",professional:"Dra. Amanda",scheduledDate:"2026-08-04",scheduledTime:"10:00",humanConfirmed:true});
    assert.ok(result.preservedClosed);
    assert.equal(result.reserved,false);assert.equal(result.calendarSynced,false);
    assert.equal(writes.length+upserts.length,0);
  }
});

test("duas tentativas simultâneas na mesma vaga e nova tentativa após liberação",()=>{
  const code=readFileSync(new URL("./Code.gs",import.meta.url),"utf8");
  let busy=false,attempts=0,second,occupied=false;
  const receipts=new Map();
  const ctx=vm.createContext({console,PropertiesService:{getScriptProperties:()=>({
    getProperty:key=>key==="LIV_AGENDA_V2"?"ATIVO":key.startsWith("LIV_RESERVATION_")?receipts.get(key):"fake"
  })},
    LockService:{getScriptLock:()=>{
      let held=false;
      return {tryLock(){if(busy)return false;return held=busy=true},hasLock:()=>held,releaseLock(){held=busy=false}};
    }}});
  vm.runInContext(code,ctx);
  ctx.json_=x=>x;
  const submit=id=>ctx.doPost({postData:{contents:JSON.stringify({secret:"fake",action:"reserve_appointment_slot_v2",
    appointment:{appointmentId:id,professional:"Dra. Amanda",scheduledDate:"2026-08-04",scheduledTime:"10:00",phone:id==="first"?"+5511900000000":"+5511900000001"}})}});
  ctx.reservarHorarioEAgendarConsultaV2_=input=>{
    attempts++;
    if(input.appointmentId==="first")second=submit("second");
    const result=loadReservation({status:occupied?"Bloqueado":"Disponível"}).reserve(input);
    if(result.reserved)occupied=true;
    return result;
  };
  for (const action of ["reserve_appointment_slot","update_appointment_status"]) {
    assert.equal(ctx.doPost({postData:{contents:JSON.stringify({secret:"fake",action})}}).error,"appointment_protocol_inactive");
  }
  assert.equal(attempts,0);
  assert.equal(submit("first").reserved,true);
  assert.equal(second.error,"busy_retry");assert.equal(attempts,1);assert.equal(busy,false);
  assert.equal(submit("second").error,"slot_not_available");
  assert.equal(attempts,2);assert.equal(busy,false);
  assert.equal(second.noWrite,true);
  receipts.set("LIV_RESERVATION_second","existing");
  const pending=submit("second");
  assert.equal(pending.error,"reservation_verification_pending");
  assert.equal(pending.needsReview,true);
  assert.equal(pending.noWrite,undefined);
});

test("sem exclusão dos demais escritores a reserva não modifica a grade",()=>{
  const {reserve,writes}=loadReservation({exclusive:false});
  const result=reserve({appointmentId:"whatsapp-selection-1",opportunityId:"opp-amanda-1",
    phone:"+5511900000000",name:"Maria Silva",professional:"Dra. Amanda",
    scheduledDate:"2026-08-04",scheduledTime:"10:00"});
  assert.equal(result.ok,false);
  assert.equal(result.needsReview,true);
  assert.equal(writes.length,0);
});

test("falha ao atualizar a agenda do lead exige conciliação sem repetir a reserva", () => {
  const {reserve,writes}=loadReservation({leadVisible:false});
  const input={appointmentId:"whatsapp-selection-1",opportunityId:"opp-amanda-1",
    phone:"+5511900000000",name:"Maria Silva",professional:"Dra. Amanda",
    scheduledDate:"2026-08-04",scheduledTime:"10:00"};
  const result=reserve(input);
  assert.equal(result.ok,false);
  assert.equal(result.needsReview,true);
  assert.equal(reserve(input).ok,false);
  assert.equal(writes.filter(x=>x.value==="Bloqueado").length,1);
});

test("recusa estrutura incompleta antes de reservar ou criar evento", () => {
  for(const missingHeader of CONSULTATION_HEADERS.filter(h=>h!=="Tema / procedimento")){
    const {reserve, writes, upserts}=loadReservation({missingHeader});
    const result=reserve({appointmentId:"test-incomplete",opportunityId:"opp-amanda-1",
      phone:"+5511900000000",professional:"Dra. Amanda",scheduledDate:"2026-08-04",scheduledTime:"10:00"});
    assert.equal(result.noWrite,true,missingHeader);
    assert.equal(writes.length+upserts.length,0,missingHeader);
  }
});

test("o webhook preserva as operações da Bruna atual e isola a ativação da v2",()=>{
  const calls=[];
  const props=new Map([["LEADS_INGEST_SECRET","synthetic"]]);
  const ctx=vm.createContext({console,PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k)})},
    LockService:{getScriptLock:()=>{let held=false;return {
      hasLock:()=>held,tryLock(){calls.push("lock");return held=true},releaseLock(){held=false}
    }}}});
  vm.runInContext(readFileSync(new URL("./Code.gs",import.meta.url),"utf8"),ctx);
  ctx.json_=x=>x;
  for(const [action,handler] of Object.entries({
    reserve_appointment_slot:"reservarHorarioEAgendarConsulta_",
    reserve_appointment_slot_v2:"reservarHorarioEAgendarConsultaV2_",
    update_appointment_status:"registrarRespostaPacienteDaConsulta_",
    update_appointment_status_v2:"registrarRespostaPacienteDaConsultaV2_",
    upsert_appointment:"upsertConsultaRecebida_",touch_appointment:"registrarInteracaoHumanaDaConsulta_"
  }))ctx[handler]=()=>{calls.push(action);return {ok:true}};
  const post=(action,secret="synthetic")=>ctx.doPost({postData:{contents:JSON.stringify({
    secret,action,appointment:{appointmentId:"demo-1"}})}});
  ctx.verificarDisparoConsulta_=()=>({ok:true,allowed:false});
  assert.equal(post("verify_consultation_dispatch","wrong").error,"unauthorized");
  assert.equal(post("verify_consultation_dispatch").allowed,false);
  assert.deepEqual(calls,[]);
  for(const version of ["","ATIVO"]){
    props.set("LIV_AGENDA_V2",version);
    for(const action of ["reserve_appointment_slot","reserve_appointment_slot_v2","update_appointment_status",
      "update_appointment_status_v2","upsert_appointment","touch_appointment"]){
      calls.length=0;
      const active=action==="touch_appointment" || action.endsWith("_v2")===(version==="ATIVO");
      assert.equal(post(action).ok,active,action);
      assert.deepEqual(calls,active?["lock",action]:[]);
      calls.length=0;
      props.set("LIV_PAUSE_APPOINTMENTS","true");
      assert.equal(post(action).error,"appointment_paused");
      assert.deepEqual(calls,[]);props.delete("LIV_PAUSE_APPOINTMENTS");
    }
  }
  props.delete("LIV_AGENDA_V2");props.set("LIV_RESERVATION_demo-1","pending");
  assert.equal(post("reserve_appointment_slot").error,"reservation_verification_pending");
  assert.deepEqual(calls,[]);
});

// A planilha simulada expõe a mesma diferença entre as projeções de Amanda e Daniel.
// Não há leituras externas nem chamadas reais ao Calendar ou ao WhatsApp.
function consultationCase(professional) {
  const ctx=vm.createContext({Date,console});
  const read=f=>readFileSync(new URL(f,import.meta.url),"utf8");
  vm.runInContext([read("./Code.gs"),read("./OpportunityStore.gs"),source].join("\n"),ctx);
  const headers=vm.runInContext("CONSULTAS_SYNC_HEADERS",ctx);
  const names=Object.values(headers);
  const values={id:"demo",phone:"+5511900000001",name:"Pessoa Fictícia",professional,
    calendarEventId:"synthetic@google.com",opportunityId:"op1",scheduledDate:"2027-04-12",
    scheduledTime:"10:00",status:"Agendada",nextAction:"Aguardar a consulta agendada."};
  const visits=[names,names.map(h=>values[Object.keys(headers).find(k=>headers[k]===h)]??"")];
  const tab=ctx.nomeAbaLeadOportunidade_(professional);
  const crmHeaders=vm.runInContext("OPPORTUNITY_HEADERS.slice()",ctx);
  const crm=[crmHeaders,["op1",values.phone,"",professional,tab,"2","open","Consulta agendada"]];
  const visible=[["Opportunity ID","Telefone (E.164)","Profissional responsável","Status operacional",
      ...(professional==="daniel"?["SituaÃ§Ã£o","Data da situaÃ§Ã£o"]:["Situação do lead","Data da situação"])],
    ["op1",values.phone,professional,"open","Consulta agendada",""]];
  const writes=[];
  function sheet(rows){return {
    getLastColumn:()=>rows[0].length,getLastRow:()=>rows.length,
    getRange(r,c,n=1,w=1){
      const read=()=>rows.slice(r-1,r-1+n).map(row=>row.slice(c-1,c-1+w));
      return {getValues:read,getDisplayValues:read,getDisplayValue:()=>read()[0][0],
        setValue(v){assert.equal(rows,visits);writes.push(names[c-1]);rows[r-1][c-1]=v}};
    }
  }}
  const all={Consultas:sheet(visits),_CRM_OPORTUNIDADES:sheet(crm),[tab]:sheet(visible)};
  ctx.SpreadsheetApp={openById:()=>({getSheetByName:name=>all[name]})};
  ctx.atualizarStatusLeadDaConsulta_=(_book,phone,pro,status,id)=>{
    assert.equal(phone,values.phone);assert.equal(pro,professional);assert.equal(id,"op1");
    writes.push(status);return {ok:true};
  };
  const request={state:"confirmed",phone:values.phone,at:new Date("2027-04-10T11:00:00Z")};
  return {ctx,visits,writes,crm,visible,values,request,col:key=>names.indexOf(headers[key])};
}
for (const pro of ["daniel","amanda"]) {
  test(pro+" · v1 só aceita o vínculo ativo único e grava a confirmação no profissional certo",()=>{
    const f=consultationCase(pro);
    const r=f.ctx.registrarRespostaPacienteDaConsulta_(f.request);
    assert.equal(r.updated,true,JSON.stringify(r));
    assert.equal(f.visits[1][f.col("status")],"Confirmada");
    assert.ok(f.writes.includes("Consulta confirmada"));
  });
  test(pro+" · pedido de reagendamento suspende lembretes, mas preserva a reserva para revisão",()=>{
    const f=consultationCase(pro);
    const r=f.ctx.registrarRespostaPacienteDaConsulta_({...f.request,state:"reschedule_requested"});
    assert.equal(r.updated,true,JSON.stringify(r));
    assert.match(f.visits[1][f.col("suppressionReason")],/reagendamento/);
    assert.equal(f.visits[1][f.col("status")],"Agendada");
    assert.equal(f.visits[1][f.col("calendarEventId")],f.values.calendarEventId);
    assert.equal(f.ctx.registrarRespostaPacienteDaConsulta_(f.request).updated,false);
  });
}
test("telefone ambíguo, identidade divergente, data vencida ou desligamento bloqueiam a resposta",()=>{
  for(const mutate of [
    f=>f.visits.push(f.visits[1].slice()),
    f=>f.crm[1][1]="+5511900000002",
    f=>f.crm[1][6]="closed",
    f=>f.visible[1][2]="daniel",
    f=>f.visible[1][3]="closed",
    f=>f.request.at=new Date("2027-04-13T00:00:00Z"),
    f=>f.request.phone="+5511900000009",
    f=>f.request.appointmentId="outro",
    f=>f.visits[1][f.col("suppressionReason")]="Pausa",
    f=>f.ctx.PropertiesService={getScriptProperties:()=>({getProperty:()=>"true"})}
  ]){
    const f=consultationCase("amanda");mutate(f);
    assert.equal(f.ctx.registrarRespostaPacienteDaConsulta_(f.request).updated,false,String(mutate));
    assert.equal(f.writes.length,0);
  }
});
test("a mesma resposta v2 exige identidade e horário explícitos",()=>{
  const f=consultationCase("amanda");
  assert.equal(f.ctx.registrarRespostaPacienteDaConsultaV2_(f.request).updated,false);
  assert.equal(f.writes.length,0);
  assert.equal(f.ctx.registrarRespostaPacienteDaConsultaV2_({...f.request,professional:"amanda",
    scheduledDate:f.values.scheduledDate,scheduledTime:f.values.scheduledTime,opportunityId:"op1",appointmentId:"demo"}).updated,true);
});

for(const mode of ['ok','timeout','veto','change','duplicate','noConsent','laterContact','shift']) test("pós-consulta · conferência local e segunda passagem · "+mode,()=>{
  const now=new Date("2026-12-14T17:10:00Z");
  const props={getProperty:()=>null,getProperties:()=>({})};
  const ctx=vm.createContext({Date,console,PropertiesService:{getScriptProperties:()=>props},
    Utilities:{DigestAlgorithm:{SHA_256:"sha256"},Charset:{UTF_8:"utf8"},
      computeDigest:(algo,input)=>Array.from(createHash(algo).update(input).digest())}});
  for(const f of ["Code","ConsultasSync","ContactPreferences"])
    vm.runInContext(readFileSync(new URL(f+".gs",import.meta.url),"utf8"),ctx);
  const H=vm.runInContext("CONSULTAS_SYNC_HEADERS",ctx);
  const headers=Object.values(H);
  const fields={id:"test",professional:"Dra. Amanda",phone:"+5511900000000",name:"Paciente Fictícia",
    status:"Realizada",completedDate:new Date(+now-4*3600e3),postEligibleAt:new Date(+now-30000),
    calendarEventId:"fiction",preferredChannel:"WhatsApp",consent:mode==="noConsent"?"":"Sim",
    lastHumanInteractionAt:mode==="laterContact"?new Date(+now-10000):""};
  const row=Object.keys(H).map(k=>fields[k]??"");
  const rows=[headers,row];if(mode==="duplicate")rows.push(row.slice());
  const sheet={getLastRow:()=>rows.length,getDataRange:()=>({getValues:()=>rows.map(r=>r.slice())}),
    getRange:(r,c)=>({setValue:v=>rows[r-1][c-1]=v,clearContent:()=>rows[r-1][c-1]=""})};
  const leads=[["Telefone (E.164)","Nunca responder com robô","Nunca retomar","Suspender retomada automática"],
    [fields.phone,false,false,false]];
  const tab={getLastRow:()=>2,getLastColumn:()=>4,getRange:()=>({getDisplayValues:()=>[leads[0]],getValues:()=>[leads[1]]})};
  const book={getSheetByName:name=>name==="Consultas"?sheet:name.startsWith("_")?null:tab};
  ctx.garantirEstruturaSincronizacaoConsultas_=()=>{};
  ctx.SpreadsheetApp={openById:()=>book,flush(){
    if(mode==="change")row[headers.indexOf(H.phone)]="+5511900000002";
    if(mode==="veto")leads[1][1]=true;
  }};
  let calls=0,checked=false;
  ctx.UrlFetchApp={fetch(url,args){
    calls++;const data=JSON.parse(args.payload);
    checked=ctx.verificarDisparoConsulta_("post",data,now).allowed;
    if(mode==="timeout")throw Error("timeout");
    if(mode==="shift")rows.splice(1,0,headers.map(()=>""));
    return {getResponseCode:()=>200,getContentText:()=>'{"ok":true,"sent":true}'}
  }};
  const result=ctx.processarPosConsultaInterno_(now,"synthetic",props);
  const allowed=['ok','timeout','shift'].includes(mode);
  assert.equal(calls,Number(allowed),mode+" "+JSON.stringify(result));
  if(allowed)assert.equal(checked,true,mode);
  assert.equal(result.sent,mode==='ok'?1:0,mode);
  if(mode==="shift")assert.equal(rows[1].every(v=>v===""),true);
  ctx.processarPosConsultaInterno_(new Date(+now+7200000),"synthetic",props);
  assert.equal(calls,Number(allowed),mode+" repeat");
});
