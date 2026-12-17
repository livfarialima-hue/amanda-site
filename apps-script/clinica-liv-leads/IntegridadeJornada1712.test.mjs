import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import vm from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";

const read = file => readFileSync(new URL(file, import.meta.url), "utf8").replaceAll("\r\n","\n");
const phone = "+5511000000000";
const date = (hm, day=17) => new Date("2026-12-" + day + "T" + hm + ":00-03:00");
const now = date("09:40");
const decision = {phone, opportunityId:"one", professional:"amanda", relationship:"new_lead",
  state:"open", owner:"bruna", expectedParty:"patient", updatedAt:now, stage:"Novo", version:7};
const msg = (direction, text, at, extra={}) => ({opportunityId:"one",professional:"amanda",
  direcao:direction, texto:text, dataHora:at, messageId:String(+at), ...extra});
const tab = values => ({
  getLastRow:()=>values.length, getDataRange:()=>({getValues:()=>values.map(r=>r.slice())}),
  getRange:(i,j,n=1,m=1)=>({getValues:()=>values.slice(i-1,i-1+n).map(r=>r.slice(j-1,j-1+m))}),
});
const book = sheets => ({getSheetByName:key=>sheets[key]});
const populated = (fields,size=26)=>Object.assign(Array(size).fill(""),fields);

function load(...files) {
  const ctx = vm.createContext({ Date, CONFIG:{}, console, Utilities:{
    DigestAlgorithm:{SHA_256:"sha256"}, Charset:{UTF_8:"utf8"},
    computeDigest:(alg,s)=>Array.from(createHash(alg).update(s).digest()),
    formatDate:(at,tz,fmt)=>{
      const s = new Date(+at-10800000).toISOString();
      const parts={yyyy:s.slice(0,4),MM:s.slice(5,7),dd:s.slice(8,10),HH:s.slice(11,13),mm:s.slice(14,16)};
      return fmt.replace(/yyyy|MM|dd|HH|mm/g,k=>parts[k]);
    },
  }});
  for (const f of files) vm.runInContext(read(f+".gs"),ctx,{filename:f+".gs"});
  return ctx;
}

test("a lead answered last night is neither planned nor sent today, even without a takeover log",()=>{
  const c = load("Retomadas","CentralAtendimento");
  for (const [a,b,time] of [["21:03","21:07","10:30"],["21:50","22:02","10:45"]]) {
    const lead = {status:"Novo",profissional:"amanda"};
    const messages = [msg("IN","Quero saber sobre lifting facial",date(a,16)),
      msg("OUT","Prefere entender o procedimento ou os valores?",date(b,16),{source:"human"})];
    assert.equal(c.criarCandidatoRetomada_(phone,lead,messages,now,"2026-12-17",{active:false}),null);
    const p = {telefone:phone,etapa:1,messageIdBase:messages[1].messageId,sugestao:"Outro texto",
      atrasoMinutos:0,modoAutomatico:true,decisao:decision,templateAutomaticoAutorizado:false};
    assert.equal(c.validarRetomadaAutomatica_(p,lead,messages,date(time)).reason,"human_takeover_active");
    messages[1].source="bruna";
    assert.equal(c.validarRetomadaAutomatica_(p,lead,messages,date(time)).reason,"waiting_for_patient");
    assert.equal(c.bloqueioRetomadaComercial_(messages,null,null,"Prefere entender o procedimento ou os valores!"),"repeat_outbound");
  }
  assert.equal(c.impedimentoAutomacaoRetomada_({...decision,expectedParty:"clinic"},false),"automatic_template_not_eligible");
  assert.equal(c.impedimentoAutomacaoRetomada_({...decision,owner:"human_team"},true),"human_takeover_active");
  assert.equal(c.impedimentoAutomacaoRetomada_({},true),"unverified_opportunity");
});

test("old manual drafts disappear and cannot be regenerated from the same turn",()=>{
  const c = load("Retomadas","CentralAtendimento");
  const rows = [15,16].map(d=>populated({0:"2026-12-"+d+"|manual",1:date("08:00",d),2:phone,3:"anchor",
    4:2,5:"16:30",6:"Qualificado",8:"Uma mensagem sugerida",9:"Manual",10:"Ação manual"}));
  const db=book({_WHATSAPP_RETOMADAS:tab([[],...rows])});
  const messages = {[phone]:[msg("OUT","Entendi.",date("10:20",15),{messageId:"anchor"})]};
  assert.equal(c.carregarRetomadasRegistradasCentral_(db,{},now,messages).length,0);
  c.criarCandidatoRetomada_=()=>({telefone:phone,ultimaMensagem:{messageId:"anchor"},etapa:{numero:2}});
  c.atribuirHorariosRetomadas_=()=>{};
  assert.equal(c.carregarRetomadasCentral_(db,messages,{[phone]:{status:"Novo"}},{},now).length,0);
});

test("a blocked price answer belongs to the team only until a later response or new turn",()=>{
  const c = load("CentralAtendimento");
  const headers = ["Opportunity ID","Telefone (E.164)","Profissional","Estado","Fase","Relacionamento",
    "Responsável atual","Aguardando ação de","Próxima ação automática","Atualizado em"];
  const row = ["one",phone,"amanda","open","Novo","new_lead","bruna","patient","Aguardar",now];
  const event = populated({1:"in",2:"one",3:"outbound_reply_blocked",5:date("09:37"),9:"amanda",17:"unapproved_entity:money"});
  const db=book({_CRM_OPORTUNIDADES:tab([headers,row]),_WHATSAPP_OPERACAO_EVENTOS:tab([
    populated({2:"Opportunity ID",3:"Tipo",5:"Data e hora",9:"Profissional",17:"Motivo do gate"}),event])});
  const messages = [msg("IN","Qual o valor?",date("09:36"),{eventId:"in"})];
  const get=(at=now)=>Object.values(c.carregarDecisoesCanonicasCentral_(db,{[phone]:messages},at))[0];
  assert.equal(get().owner,"human_team");
  assert.equal(get().expectedParty,"clinic");
  assert.match(get().nextAction,/bloqueada/);
  assert.equal(get(new Date(+now+15*86400000)).owner,"bruna");
  for (const [i,invalid] of [[9,"daniel"],[2,"other"],[17,"opt_out"]]) {
    const v=event[i]; event[i]=invalid; assert.equal(get().expectedParty,"patient"); event[i]=v;
  }
  messages.push(msg("OUT","A equipe já respondeu.",date("09:46"),{source:"human"}));
  assert.equal(get().expectedParty,"patient");
  messages.push(msg("IN","Obrigada",date("09:50")));
  assert.equal(get().owner,"bruna");
});

test("agreement and CRM point to one task without losing its deadline or a separate obligation",()=>{
  const c=load("CentralAtendimento");
  const d={...decision,owner:"human_team",expectedParty:"clinic",nextAction:"Conferir o pagamento"};
  const project=(items,dec=d)=>c.projetarDecisoesCanonicasCentral_(items,{[phone]:dec},{[phone]:[msg("IN","Pix",now)]},{},{},now);
  for (const id of ["one","other"]) {
    const dueAt=date("09:00");
    const obligation=c.criarItemCentral_({phone,sourceKey:"commitment:a",opportunityId:id,
      nextAction:"Conferir a data",queue:"Pendência vencida",dueAt});
    const items={[phone]:obligation};
    project(items);
    assert.equal(Object.keys(items).length,id==="one"?1:2);
    assert.equal(+items[phone].dueAt,+dueAt);
    assert.equal(items[phone].sourceKey,"commitment:a");
    if (id==="one") assert.match(items[phone].context,/pagamento/);
  }
  const items={[phone]:{source:"Retomada de marketing",mode:"Automático"}};
  project(items,decision);
  assert.equal(items[phone].mode,"Silêncio");
});

test("split Pix and preoperative documents require internal review, preserving opt-outs and resolved cases",()=>{
  const c=load("CentralAtendimento");
  const d={...decision,relationship:"surgical_planning"};
  const first=msg("IN","Consigo o desconto à vista com dois Pix, um agora e outro em janeiro?",date("09:00"));
  const answer=text=>msg("OUT",text,date("09:05"),{source:"human"});
  const pending=(list,override)=>c.pendenciaInternaCentral_(list,{...d,...override},null);
  assert.match(pending([first,answer("Trabalhamos com Pix programado.")]).action,/financeiro/);
  assert.equal(pending([first,answer("O desconto à vista não se aplica aos dois Pix.")]),null);
  assert.equal(pending([first],{state:"closed"}),null);
  assert.equal(pending([first],{opportunityId:"different"}),null);
  const docs=[1,2,3].map(i=>msg("IN","",date("09:0"+i),{messageType:"document"}));
  assert.match(pending(docs).action,/médica/);
  assert.equal(pending([...docs,answer("A médica já conferiu os documentos.")]),null);
  assert.equal(pending([...docs,msg("IN","Não me chame mais",now)]),null);
});

test("the worker and Apps Script require the same explicit evidence, current anchor and authorship",()=>{
  const c=load("LeadClassification");
  const expression=/function commercialMessageProvesMilestone\([\s\S]*?\n\}/;
  assert.equal(read("LeadClassification.gs").match(expression)[0],read("../../netlify/functions/lib/lead-classifier.mjs").match(expression)[0]);
  const valid={direction:"IN",source:"patient",messageId:"new",text:"Confirmo a cirurgia."};
  const mark = (messages,kind="accepted",id="new")=>c.validarMarcoClassificado_(
    {procedureMilestone:kind,recommendedStatus:"Paciente convertido"},messages,id,"Consulta realizada");
  assert.equal(mark([valid]).procedureMilestone,"accepted");
  assert.equal(mark([valid],"accepted","old").procedureMilestone,"none");
  for (const update of [{messageType:"document"},{direction:"OUT"},{text:"Quero realizar a cirurgia."},
      {text:"Confirmo a cirurgia?"},{text:"Exames em anexo"}]) {
    const r=mark([{...valid,...update}]);
    assert.equal(r.procedureMilestone,"none");
    assert.equal(r.recommendedStatus,"Consulta realizada");
  }
  const quote={...valid,direction:"OUT",source:"human",text:"Enviei o orçamento da cirurgia."};
  assert.equal(mark([quote],"quote_sent").procedureMilestone,"quote_sent");
  for (const update of [{source:"bruna"},{source:"unknown"},{text:"Segue o guia de valores."}])
    assert.equal(mark([{...quote,...update}],"quote_sent").procedureMilestone,"none");
});

test("classification retries cannot count a new sale, historical review leaves the log intact",()=>{
  const c=load("LeadClassification","BusinessMilestones");
  const rows=[vm.runInContext("BUSINESS_MILESTONE_HEADERS",c)];
  const sheet=tab(rows);
  const get=sheet.getRange;
  sheet.getRange=(...args)=>({...get(...args),createTextFinder:id=>({
    matchEntireCell:()=>({findNext:()=>rows.find(r=>r[0]===id)})})});
  sheet.appendRow=row=>rows.push(row);
  c.boundedText_=s=>String(s);
  c.resolverOportunidadeCanonica_=()=>({ok:true});
  c.getOrCreateLeadAuxiliarySheet_=()=>sheet;
  const write=(eventId,milestone,opportunityId="opp-private")=>c.registrarMarcoOportunidade_({},{
    eventId,opportunityId,milestone,at:now,source:"whatsapp_classifier",confidence:"high"});
  assert.equal(write("a","accepted").created,true);
  assert.equal(write("a","accepted").duplicate,true);
  assert.equal(write("b","accepted").duplicate,true);
  assert.equal(write("c","quote_sent").created,true);
  assert.equal(write("d","quote_sent").created,false);
  assert.equal(write("e","accepted","other").created,true);
  rows.push(["history",...rows[1].slice(1)]);
  const before=JSON.stringify(rows);
  const report=c.revisarMarcosComerciaisRepetidos_(book({_OPORTUNIDADE_MARCOS:sheet}),date("00:00"),date("00:00",18));
  assert.equal(report.accepted.opportunities,2);
  assert.equal(report.accepted.events,3);
  assert.equal(report.review.length,1);
  assert.doesNotMatch(JSON.stringify(report),/opp-private|history/);
  assert.equal(JSON.stringify(rows),before);
});

test("48-hour review flags a missing choice or a procedure without documented confirmation, without writes",()=>{
  const c=load("LembretesConsultas");
  const h=[...Object.values(vm.runInContext("LEMBRETES_CONSULTAS_HEADERS",c)),"Canal preferido"];
  const k=c.mapearColunasLembretesConsultas_(h);
  const r=populated({[k.id]:"a",[k.date]:"18/12/2026",[k.time]:"16:00",[k.status]:"Agendada"},h.length);
  const event={getId:()=>"e",getStartTime:()=>date("16:00"),getTitle:()=>"Procedimento",isAllDayEvent:()=>false};
  c.CONSULTAS_SYNC_CONFIG={roomCalendars:{"Sala 1":"cal"}};
  c.CalendarApp={getCalendarById:()=>({getEvents:()=>[event]})};
  c.normalizarIdEventoConsulta_=v=>v||"";
  const notices=(...rows)=>c.avisosAgendaProxima_(tab([h,...rows]),now);
  const before=JSON.stringify(r);
  const alerts=notices(r);
  assert.equal(alerts.length,2);
  assert.match(alerts[0],/18\/12 16:00.*canal preferido e consentimento/);
  assert.match(alerts[1],/17\/12 16:00.*aceite/);
  assert.equal(JSON.stringify(r),before);
  const confirmed=Object.assign([...r],{[k.date]:"17/12/2026",[k.calendarId]:"cal",
    [k.calendarEventId]:"e",[k.patientConfirmedAt]:now});
  for (const changes of [{[k.consent]:"Sim",[h.length-1]:"WhatsApp"},{[k.consent]:"Não"},
    {[k.reminderCancelledAt]:now},{[k.date]:"22/12/2026"},{[k.status]:"Cancelada"},{[h.length-1]:"Telefone"}])
    assert.equal(notices(confirmed,Object.assign([...r],changes)).length,0);
});

test("padding of day and month in B/I never triggers a rewrite, other changes still do",()=>{
  const c=load("FunnelDashboards","FunnelReconciliation","LeadClassification");
  const row=["opp-secret","amanda","open","Novo","7/12/2026 10:22:00","8/1/2026","Meta","campaign"];
  const projection=c.linhaAutomaticaFunilComercialEsperada_(row);
  projection[1]="07/12/2026 10:22:00"; projection[8]="08/01/2026";
  const audit=()=>c.auditarProjecoesFunilComDados_([row],[row],[projection]);
  assert.equal(audit().ok,true);
  projection[8]="08/02/2026";
  assert.ok(audit().fieldsById[row[0]].includes("col_I"));
  assert.doesNotMatch(JSON.stringify(c.formulasPainelEconomicoCanonico_()),/\$500/);
  c.auditarProjecoesFunil_=audit;
  c.atualizarLinhaFunilCanonicoPorOportunidade_=()=>({ok:true});
  const failed=c.executarReconciliacaoProjecoesFunil_({},{apply:true});
  assert.equal(failed.repaired,0);
  assert.equal(failed.failedRepairs,1);
  assert.doesNotMatch(JSON.stringify(failed.repairReceipts),/opp-secret/);
  c.atualizarLinhaFunilCanonicoPorOportunidade_=()=>{projection[8]=row[5];return {ok:true};};
  assert.equal(c.executarReconciliacaoProjecoesFunil_({},{apply:true}).repaired,1);
});

test("only a unique cardiology projection without manual cells or unknown formulas is removable",()=>{
  const c=load("FunnelDashboards","FunnelReconciliation");
  const row=["id","daniel","open","Novo","17/12/2026"];
  const p=populated({0:"id"},20), formulas=populated({},20), writes=[];
  const audit=()=>c.auditarProjecoesFunilComDados_([row],[row],[p]);
  assert.equal(audit().repairable,1);
  p[9]="nota";
  assert.equal(audit().blocked,1);
  p[9]="";
  const sheet={getLastRow:()=>2,getRange:(i,j,n,m)=>({getValues:()=>[p],getFormulas:()=>[formulas],
    createTextFinder:()=>({matchEntireCell:()=>({findAll:()=>[{getRow:()=>2}]})}),
    getValue:()=>p[0],clearContent:()=>writes.push([j,m])})};
  const clear=()=>c.retirarProjecaoComercialExclusiva_(sheet,2,"id");
  formulas[11]='=IF(TRUE;"";"")';
  assert.equal(clear(),false);
  formulas[11]=""; p[14]=0;
  assert.equal(clear(),false);
  p[14]=""; formulas[15]="=CUSTOM()";
  assert.equal(clear(),false);
  assert.deepEqual(writes,[]);
  formulas[15]=c.linhaFunilComercialCanonica_([],[],2)[15];
  assert.equal(clear(),true);
  assert.deepEqual(writes,[[16,undefined],[1,9]]);
});

test("a dated approval link cannot revive yesterday's draft and a duplicate cannot be retried",()=>{
  const c=load("CentralAtendimento","Retomadas");
  c.PropertiesService={getScriptProperties:()=>({getProperty:()=>"true"})};
  const row=populated({0:"2026-12-16|manual",1:date("08:00",16),2:phone,3:"anchor",9:"Manual",10:"Ação manual"});
  c.localizarPlanoRetomadaPorAprovacao_=()=>({valores:row,numeroLinha:2});
  const r=c.aprovarPlanoRetomadaParaBot_(book({}),"token",now);
  assert.equal(r.reason,"daily_suggestion_expired");
  const duplicate="semantic_context_review_required:repeat_outbound";
  assert.ok(c.falhaRetomadaTerminal_(duplicate));
  assert.ok(c.falhaSemanticaTerminalCentral_(duplicate));
  assert.equal(c.falhaSemanticaReaprovavelCentral_(duplicate),false);
});

test("historical verification resolves an exact message and fails closed on duplicates or mixed identities",()=>{
  const c=load("LeadClassification","BusinessMilestones");
  c.CONFIG.messageSheetName="messages";
  c.OPPORTUNITY_STORE_CONFIG={sheetName:"crm"};
  c.OPPORTUNITY_HEADERS=["Opportunity ID","Telefone (E.164)","Telefone hash","Profissional"];
  c.normalizePhone_=s=>String(s||"").replace(/\D/g,"");
  const source="unique-message";
  const event="milestone_"+c.stableLeadHash_(["one",source,"accepted"].join("|"));
  const mark=[event,"one","accepted",now,"whatsapp_classifier","high","recorded"];
  const m=populated({0:phone,1:"IN",2:date("09:30"),3:source,5:"Confirmo a cirurgia.",7:"one",8:"amanda",10:"paciente",12:"text"});
  const crm=["one",phone,"","amanda"];
  const check=(turns,owners=[crm],events=[mark])=>{
    const db=book({_OPORTUNIDADE_MARCOS:tab([vm.runInContext("BUSINESS_MILESTONE_HEADERS",c),...events]),
      messages:tab([vm.runInContext("LEAD_MESSAGE_HEADERS",c),...turns]),crm:tab([c.OPPORTUNITY_HEADERS,...owners])});
    const result=c.revisarEvidenciaMarcosComerciais_(db,date("00:00"),date("00:00",18));
    assert.doesNotMatch(JSON.stringify(result),/unique-message|Confirmo|5511000000000|milestone_|amanda/);
    return result[0]?.reason;
  };
  const withFields=fields=>Object.assign(m.slice(),fields);
  assert.equal(check([m,withFields({3:"later",5:"Obrigada"})]),"explicit_text");
  assert.equal(check([withFields({1:"OUT"})]),"wrong_direction");
  assert.equal(check([withFields({10:"unknown"})]),"review_context");
  assert.equal(check([withFields({12:"document"})]),"review_context");
  assert.equal(check([withFields({8:"daniel"})]),"unverified_link");
  assert.equal(check([withFields({0:"other"})]),"unverified_link");
  assert.equal(check([withFields({3:"later"})]),"unverified_link");
  assert.equal(check([m,m]),"unverified_link");
  assert.equal(check([m],[crm,crm]),"unverified_link");
  assert.equal(check([m],[crm],[mark,mark]),"unverified_link");
  assert.equal(check([m],[crm],[[...mark.slice(0,6),"voided"]]),undefined);
});

test("final1712 · a fila e o WhatsApp distinguem recusa de contato, pausa e preferência",()=>{
  const c=load("Retomadas");
  const rules=/function interesseEncerradoPelaPessoa_\([\s\S]*?function contatoRecusadoPelaPessoa_\([\s\S]*?\n\}/;
  const node=read("../../netlify/functions/lib/marketing-prefill.mjs").match(rules)[0];
  assert.equal(read("Retomadas.gs").match(rules)[0],node);
  const reason=(s,dir="IN")=>c.bloqueioRetomadaComercial_([msg(dir,s,now)],null,null,"");
  for(const s of ["Não me mande mais nada","Não quero que me chamem mais","Não me envie mais msgs",
    "Não quero receber mais nenhuma mensagem","Não entrem mais em contato comigo"]){
    assert.equal(reason(s),"contact_refused",s);
    assert.notEqual(reason(s,"OUT"),"contact_refused",s);
    assert.equal(c.retomadaComercialPermitida_(s),false,s);
  }
  for(const s of ["Não quero agendar","Prefiro não receber links","Não me mande links",
      "Não quero receber mensagens com links","Não quero nada invasivo","Não tenho mais interesse"]){
    assert.notEqual(reason(s),"contact_refused",s);
  }
  for(const s of ["Não quero mais","Sem interesse","Desisti","Não tenho mais interesse, obrigada."]){
    assert.equal(c.mensagemIndicaRetornoFuturo_(s),true,s);
    const history=[msg("IN",s,now),msg("IN","Obrigada!",now)];
    assert.equal(c.bloqueioRetomadaComercial_(history,null,null,""),"patient_decision_pause");
    history.push(msg("IN","Qual o valor da consulta?",now));
    assert.equal(c.bloqueioRetomadaComercial_(history,null,null,""),"");
  }
});
