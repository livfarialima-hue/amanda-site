import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {planExistingVisit, auditReminder, buildBatch, ownerBindings, reconcileExistingVisit} from '../../scripts/anibal-calendar.mjs';

const api = runInNewContext(['ConsultasSync','OpportunityStore','LembretesConsultas']
  .map(f=>readFileSync(new URL(f+'.gs',import.meta.url),'utf8')).join('\n')+'\n'+ownerBindings,
  {Date,SpreadsheetApp:{flush(){}},Utilities:{formatDate(date,tz,fmt){
    assert.equal(tz,'America/Sao_Paulo');
    const d = new Date(+date-10800000).toISOString();
    return fmt.replace(/yyyy|MM|dd|HH|mm|H/g,k=>({yyyy:d.slice(0,4),MM:d.slice(5,7),
      dd:d.slice(8,10),HH:d.slice(11,13),mm:d.slice(14,16),H:d.slice(11,13)})[k]);
  }}});
const lead='Google Ads - Conversões';
const ids = {Consultas:1,[lead]:2,_AGENDAMENTOS_PENDENTES:3};
const phone='+5511999900000', opp='opp-test', name='Teste Local';
function snapshot(){
  const leadHeaders=[...new Set([...Object.values(api.leadHeaders),...api.leadSchema,'Nome'])];
  const fields={'Opportunity ID':opp,'Telefone (E.164)':phone,'Profissional responsável':'amanda',
    'Situação do lead':'Consulta agendada',Nome:name};
  const visitHeaders=[...new Set([...Object.values(api.headers),'Lembrete 48h enviado','Lembrete no dia enviado',
    'Última tentativa de lembrete','Erro do lembrete','Agendamento monitorado','Lembrete cancelado em',
    'Motivo do cancelamento do lembrete','Agendamento do lembrete cancelado'])];
  return {complete:true,spreadsheetId:api.config.spreadsheetId,timeZone:api.config.timezone,
    cleanDestinations:true,offGrid:true,neverBotReply:false,now:new Date('2027-03-01T15:00Z'),
    dest:{Consultas:[[]],[lead]:[[]]},visits:[visitHeaders],leads:[leadHeaders,leadHeaders.map(h=>fields[h]||'')],
    opportunities:[['Opportunity ID','Telefone (E.164)','Telefone hash','Profissional','Aba visível','Linha visível','Estado','Fase'],
      [opp,phone,'','amanda',lead,2,'open','Consulta agendada']],
    pending:[['Event ID','Opportunity ID','Telefone','Profissional','Data escolhida','Horário escolhido','Estado','Criado em','Confirmado em'],
      ...[1,2].map(n=>[n,opp,phone,'amanda','2027-03-05','11:30','selected_pending_human'])],
    approval:{identityVerified:true,patientAccepted:true,teamConfirmed:true,latestReviewed:true,professional:'Dra. Amanda',
      location:'Clínica LIV',room:'Sala 1',opportunityId:opp,phone,patientName:name,eventUid:'test@google.com',etag:'version',
      confirmedAt:'2027-03-01T11:00:00-03:00',consultationType:'Primeira consulta',date:'2027-03-05',time:'11:30'},
    calendar:{id:api.config.roomCalendars['Sala 1'],events:[{status:'confirmed',transparency:'opaque',i_cal_uid:'test@google.com',
      etag:'version',start:'2027-03-05T06:30:00-08:00',end:'2027-03-05T07:30:00-08:00'}]}};
}
function linked() {
  const s=snapshot(),p=planExistingVisit(api,s);
  s.visits.push(s.visits[0].map((h,i)=>p.changes.get(i)??''));
  // Independent evidence on the synthetic record, never inferred from linking.
  s.visits[1][s.visits[0].indexOf('Consentimento para contato')]='Sim';
  for(const [i,v] of p.projection)s.leads[1][i]=v;
  for(const r of p.selected){s.pending[r-1][6]='confirmed_human';s.pending[r-1][8]='01/03/2027 11:00';}
  return s;
}
test('Uma única consulta para duas seleções e nenhuma escrita ao reler',()=>{
  const s=snapshot(), batch=buildBatch(api,s,ids);
  assert.equal(batch.filter(r=>r.appendCells).length,1);
  assert.equal(batch.filter(r=>r.updateCells?.range.sheetId===3).length,4);
  assert.deepEqual(buildBatch(api,s,ids)[0],batch[0]);
  assert.deepEqual(buildBatch(api,linked(),ids),[]);
  const p=planExistingVisit(api,s);
  for(const h of ['Consentimento para contato','Última tentativa de lembrete','Agendamento monitorado'])
    assert.ok(!p.changes.has(s.visits[0].indexOf(h)));
});
test('Validação de sala deslocada só pode ser retirada do resultado',()=>{
  const s=snapshot(), rule={dataValidation:{condition:{type:'ONE_OF_LIST',values:[{userEnteredValue:'Sala 1'}]}}};
  s.dest[lead][0][4]=rule;
  assert.equal(buildBatch(api,s,ids).filter(x=>x.setDataValidation).length,1);
  s.dest[lead][0][0]=rule;
  assert.throws(()=>buildBatch(api,s,ids),/lead_validation/);
});
for (const [label,edit] of Object.entries({
  conflito:s=>s.calendar.events.push(s.calendar.events[0]), alteracao:s=>s.calendar.events[0].etag='other',
  duracao:s=>s.calendar.events[0].end='2027-03-05T16:30Z', recorrente:s=>s.calendar.events[0].recurring_event_id='id',
  cancelamento:s=>s.calendar.events[0].status='cancelled', sala:s=>s.calendar.id='other',
  equipe:s=>s.approval.teamConfirmed=false, paciente:s=>s.approval.patientAccepted=false,
  identidade:s=>s.approval.identityVerified=false, mensagem:s=>s.approval.latestReviewed=false,
  profissional:s=>s.opportunities[1][3]='daniel', selecao:s=>s.pending[2][5]='13:30',
  preenchido:s=>s.cleanDestinations=false, grade:s=>s.offGrid=false, horario:s=>s.now=new Date('2027-03-04T15:00Z'),
  optout:s=>s.neverBotReply=true, parcial:s=>s.calendar.next_page_token='more',
  duplicata:s=>s.leads.push(s.leads[1]),
})){test('Bloqueia '+label,()=>{const s=snapshot();edit(s);assert.throws(()=>buildBatch(api,s,ids));});}
test('Só é devido em D-1 e o recibo ou tentativa impede repetição',()=>{
  const s=linked(), at=new Date('2027-03-04T14:30Z');
  const missing=linked();
  missing.visits[1][missing.visits[0].indexOf('Consentimento para contato')]='';
  assert.throws(()=>auditReminder(api,missing,at),/reminder_blocked/);
  assert.equal(auditReminder(api,s,new Date(+at-1)).due,false);
  assert.equal(auditReminder(api,s,at).due,true);
  for(const h of ['Última tentativa de lembrete','Lembrete no dia enviado','Lembrete 48h enviado']){
    const copy=linked();copy.visits[1][copy.visits[0].indexOf(h)]='04/03/2027';
    assert.equal(auditReminder(api,copy,at).due,false);
  }
  s.visits[1][s.visits[0].indexOf('Agendamento do lembrete cancelado')]='2027-03-05 11:30';
  assert.throws(()=>auditReminder(api,s,at),/reminder_blocked/);
});
test('Timeout depois do lote relê o vínculo e nunca repete o POST',async()=>{
  let calls=0;
  const ports={ids,read:async()=>calls ? linked():snapshot(),batch:async()=>{calls++;throw Error('timeout');}};
  assert.equal((await reconcileExistingVisit(api,ports)).uncertain,true);
  assert.equal((await reconcileExistingVisit(api,ports)).submitted,false);
  assert.equal(calls,1);
});
test('Uma resposta de sucesso sem vínculo relido exige revisão',async()=>{
  const ports={ids,read:async()=>snapshot(),batch:async()=>({structuredContent:{spreadsheetId:api.config.spreadsheetId}})};
  await assert.rejects(reconcileExistingVisit(api,ports),/link_unconfirmed/);
});
