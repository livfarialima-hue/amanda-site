// Operação administrativa fora do webhook. Fornecer o escopo verificado de
// ConsultasSync, OpportunityStore e LembretesConsultas, sem transporte.
// O conector obtém a fotografia completa e relê o resultado após o lote.
function check(condition, reason) {
  if (!condition) throw new Error(reason);
}

function one(rows, reason) {
  check(rows.length === 1, reason);
  return rows[0];
}

function column(headers, name) {
  const i = headers.indexOf(name);
  check(i >= 0 && headers.lastIndexOf(name) === i, 'schema');
  return i;
}

// Porta de escrita em memória. Recusa alteração de estrutura, fórmulas
// e qualquer escrita fora da linha e dos campos previamente conferidos.
function sheetPort(rows, target, writable) {
  const width = rows[0].length;
  const changes = new Map();
  return {
    changes,
    getLastColumn: () => width, getLastRow: () => rows.length,
    getMaxRows: () => rows.length + 1, setColumnWidth() {},
    getRange(r, c, h = 1, w = 1) {
      const read = () => Array.from({length:h}, (_, i) =>
        Array.from({length:w}, (_, j) => rows[r+i-1]?.[c+j-1] ?? ''));
      const set = (value, j) => {
        const k = c + j - 1;
        check(r === target && h === 1 && writable.includes(k) &&
          !rows[r-1]?.[k] && !changes.has(k), 'unexpected_write');
        changes.set(k, value);
      };
      return {getValues:read, getDisplayValues:read, setValue:v=>set(v,0),
        setValues:values=>values[0].forEach((v,j)=>{ if (v !== '') set(v,j); })};
    },
  };
}

export function planExistingVisit(api, s) {
  const {config, headers:H, leadHeaders:L} = api;
  const {approval:a, visits:v, leads:l, opportunities, pending, calendar, now} = s;
  const professional = 'Dra. Amanda', room = 'Sala 1', location = 'Clínica LIV';
  const calendarId = config.roomCalendars[room];
  check(s.complete === true && s.spreadsheetId === config.spreadsheetId &&
    s.timeZone === config.timezone && s.offGrid === true, 'source_incomplete');
  check(a.identityVerified === true && a.patientAccepted === true &&
    a.teamConfirmed === true && a.latestReviewed === true && a.professional === professional &&
    a.location === location && a.room === room && a.opportunityId && a.eventUid &&
    a.etag && a.confirmedAt && a.consultationType === 'Primeira consulta', 'approval');
  const appointment = api.combine(a.date, a.time);
  const key = a.date + ' ' + a.time;
  check(appointment && api.format(appointment,'yyyy-MM-dd HH:mm') === key &&
    Date.parse(a.confirmedAt) <= now.getTime(), 'time_window');
  const event = one(calendar.events, 'calendar_conflict');
  check(calendar.id === calendarId && !calendar.next_page_token &&
    event.status === 'confirmed' && event.transparency === 'opaque' &&
    !event.recurring_event_id && event.i_cal_uid === a.eventUid && event.etag === a.etag &&
    Date.parse(event.start) === +appointment && Date.parse(event.end) === +appointment + 3600000,
    'calendar_changed');
  const phone = api.phone(a.phone);
  const matches = (p,id) => api.phone(p) === phone && id === a.opportunityId;
  const leadCol = name => column(l[0],name);
  const id = leadCol('Opportunity ID'), tel = leadCol('Telefone (E.164)');
  const lead = one(l.slice(1).filter(r=>r[id] === a.opportunityId || api.phone(r[tel]) === phone),'lead');
  const leadRow = l.indexOf(lead)+1;
  const name = lead[leadCol('Nome')];
  for (const [table, schema] of [[opportunities,['Opportunity ID','Telefone (E.164)','Telefone hash',
    'Profissional','Aba visível','Linha visível','Estado','Fase']],
    [pending,['Event ID','Opportunity ID','Telefone','Profissional','Data escolhida',
      'Horário escolhido','Estado','Criado em','Confirmado em']]]) {
    check(schema.every((label,i)=>column(table[0],label) === i),'schema');
  }
  const crm = one(opportunities.slice(1).filter(r=>r[0] === a.opportunityId || api.phone(r[1]) === phone),'crm');
  check(matches(lead[tel],lead[id]) && matches(crm[1],crm[0]) &&
    crm[3] === 'amanda' && crm[7] === 'Consulta agendada' && crm[4] === 'Google Ads - Conversões' &&
    Number(crm[5]) === leadRow && crm[6] === 'open' &&
    lead[leadCol('Profissional responsável')] === 'amanda' &&
    lead[leadCol('Situação do lead')] === crm[7] && name === a.patientName &&
    api.patient({phone,name}).ok && s.neverBotReply === false, 'identity');
  const selected = pending.slice(1).filter(r=>r[1] === a.opportunityId || api.phone(r[2]) === phone);
  check(selected.length && selected.every(r=>r[0] && matches(r[2],r[1]) &&
    r[3] === 'amanda' && r[4] === a.date && r[5] === a.time), 'selection');
  const col = field => column(v[0],H[field]);
  const existing = v.slice(1).filter(r=>r[col('calendarEventId')] === a.eventUid ||
    r[col('opportunityId')] === a.opportunityId || api.phone(r[col('phone')]) === phone ||
    (+api.combine(r[col('scheduledDate')],r[col('scheduledTime')]) === +appointment &&
      (r[col('room')] === room || r[col('professional')] === professional)));
  const visible = ['appointmentDate','appointmentTime','appointmentProfessional',
    'appointmentRoom','appointmentOutcome'].map(k=>leadCol(L[k]));
  const expected = [api.format(appointment,'dd/MM/yyyy'),a.time,professional,room,'Consulta agendada'];
  if (existing.length) {
    const row = one(existing,'duplicate');
    check(matches(row[col('phone')],row[col('opportunityId')]) &&
      row[col('calendarId')] === calendarId && row[col('calendarEventId')] === a.eventUid &&
      row[col('room')] === room && row[col('professional')] === professional &&
      row[col('name')] === name && row[col('location')] === location &&
      Number(row[col('durationMinutes')]) === 60 && api.status(row[col('status')]) &&
      +api.combine(row[col('scheduledDate')],row[col('scheduledTime')]) === +appointment &&
      visible.every((k,i)=>lead[k] === expected[i]) &&
      selected.every(r=>r[6] === 'confirmed_human' && r[8]),'existing_mismatch');
    return {action:'linked', row:v.indexOf(row)+1, leadRow, requests:[]};
  }
  check(now < api.target(appointment), 'time_window');
  check(selected.every(r=>r[6] === 'selected_pending_human' && !r[8]) &&
    visible.every(k=>!lead[k]) && s.cleanDestinations === true, 'occupied');
  const visits = sheetPort(v, v.length+1, ['id','opportunityId','phone','name','professional',
    'consultationType','location','scheduledDate','scheduledTime','durationMinutes','room',
    'status','preferredChannel','nextAction','calendarId','calendarEventId','calendarSyncStatus'].map(col));
  const input = {phone, name, professional, room, location, scheduledDate:a.date,
    scheduledTime:a.time, durationMinutes:60, consultationType:a.consultationType,
    status:'Consulta agendada', opportunityId:a.opportunityId, preferredChannel:'WhatsApp',
    nextAction:'Aguardar a consulta agendada.', now};
  const result = api.upsert(visits,input);
  check(result.created && result.row === v.length+1,'not_append');
  const columns = api.map(v[0]);
  const bind = (field,value)=>api.set(visits,result.row,columns,H[field],value);
  bind('calendarId',calendarId);
  bind('calendarEventId',event.i_cal_uid);
  bind('calendarSyncStatus','Sincronizado em '+api.format(now,'dd/MM/yyyy HH:mm'));
  const leads = sheetPort(l,leadRow,visible);
  check(api.project({getSheetByName:n=>n === 'Google Ads - Conversões' ? leads:null},
    phone,professional,input,a.opportunityId) && visible.every((k,i)=>leads.changes.get(k)===expected[i]),'projection');
  return {action:'append', row:result.row, leadRow, changes:visits.changes,
    projection:leads.changes, selected:selected.map(r=>pending.indexOf(r)+1)};
}

// Executar somente com os três arquivos locais verificados, em ambiente
// isolado sem SpreadsheetApp de produção. Nunca avaliar dados da planilha.
export const ownerBindings = `({
 config: CONSULTAS_SYNC_CONFIG, headers: CONSULTAS_SYNC_HEADERS, leadHeaders: CONSULTAS_SYNC_LEAD_HEADERS,
 phone: normalizarTelefoneConsultasSync_, patient: validarDadosPacienteLembreteConsulta_,
 combine: combinarDataHorarioLembretesConsultas_, format: formatarDataLembretesConsultas_,
 target: horarioAlvoLembretePrincipalConsulta_, status: statusPermiteLembreteConsulta_,
 upsert: upsertConsulta_, set: definirValorConsulta_, map: mapearCabecalhosConsultas_,
 project: atualizarAgendaVisivelNoLead_, validate: validarVinculoAgendaLembreteConsulta_,
 reminder: definirTipoLembreteConsulta_, hours: estaNoHorarioLembretesConsultas_,
 consent: consentimentoPermiteLembreteConsulta_, reminderCols: mapearColunasLembretesConsultas_,
 professional: validarProfissionalLembreteConsulta_, normalizeKey: normalizarChaveAgendamentoMonitorado_,
 leadSchema: LEAD_ALL_INTEGRATION_HEADERS
})`;

export function auditReminder(api, snapshot, when) {
  const plan = planExistingVisit(api,snapshot);
  check(plan.action === 'linked','not_linked');
  const row = snapshot.visits[plan.row-1];
  const cols = api.reminderCols(snapshot.visits[0]);
  const value = k=>row[cols[k]];
  const appointment = api.combine(value('date'),value('time'));
  const key = api.format(appointment,'yyyy-MM-dd HH:mm');
  const calendar = snapshot.calendar;
  const verification = api.validate({appointment,location:value('location'),
    consultationType:value('consultationType'), calendarId:value('calendarId'),
    calendarEventId:value('calendarEventId'), calendarSyncStatus:value('calendarSyncStatus')},
    {getCalendarById:id=>id !== calendar.id ? null : {getEventById:uid=>{
      const event = calendar.events.find(e=>e.i_cal_uid === uid);
      return event ? {getStartTime:()=>new Date(event.start)} : null;
    }}});
  check(verification.ok && api.professional(value('professional')).ok &&
    api.consent(value('consent')) && !value('suppressionReason') &&
    api.normalizeKey(value('reminderCancelledAppointment')) !== key, 'reminder_blocked');
  return {target:api.target(appointment), due:api.hours(when) && Boolean(api.reminder({
    appointment, now:when, reminder48hSent:value('reminder48h'),
    sameDaySent:value('reminderSameDay'), lastAttempt:value('lastAttempt')}))};
}

// Uma chave por evento na própria planilha. Um segundo lote para o mesmo
// UID é rejeitado atomicamente por metadataId. Colisão pede conferência.
export function buildBatch(api,s,ids) {
  const plan = planExistingVisit(api,s);
  if (plan.action === 'linked') return [];
  const {approval:a,dest} = s;
  const lead = 'Google Ads - Conversões', queue = '_AGENDAMENTOS_PENDENTES';
  const key = Array.from(a.eventUid).reduce((n,c)=>Math.imul(n ^ c.charCodeAt(0),16777619),2166136261) & 0x7fffffff;
  check(key && [ids.Consultas,ids[lead],ids[queue]].every(Number.isInteger),'metadata');
  const requests = [{createDeveloperMetadata:{developerMetadata:{
    metadataId:key, metadataKey:'liv_existing_visit', metadataValue:'linked',
    visibility:'DOCUMENT', location:{sheetId:ids.Consultas}}}}];
  const cell = v=>({userEnteredValue:typeof v === 'number'?{numberValue:v}:{stringValue:v}});
  const values = Array.from({length:s.visits[0].length},()=>({}));
  const checkRule = (rule,v)=>!rule || (rule.condition.type === 'ONE_OF_LIST' &&
    rule.condition.values.some(x=>x.userEnteredValue === v));
  for (const [i,value] of plan.changes) {
    check(checkRule(dest.Consultas[0][i]?.dataValidation,value),'visit_validation');
    const label = s.visits[0][i];
    if (label === api.headers.scheduledDate || label === api.headers.scheduledTime) {
      const isDate = label === api.headers.scheduledDate;
      const n = isDate ? Date.parse(a.date+'T00:00:00Z')/86400000 + 25569 :
        (Number(a.time.slice(0,2))*60 + Number(a.time.slice(3)))/1440;
      values[i] = {...cell(n),userEnteredFormat:{numberFormat:isDate?
        {type:'DATE',pattern:'dd/mm/yyyy'}:{type:'TIME',pattern:'hh:mm'}}};
    } else values[i] = cell(value);
  }
  requests.push({appendCells:{sheetId:ids.Consultas,rows:[{values}],
    fields:'userEnteredValue,userEnteredFormat.numberFormat'}});
  function update(sheet,row,col,v,dateTime=false) {
    const range = {sheetId:ids[sheet], startRowIndex:row-1,endRowIndex:row,
      startColumnIndex:col,endColumnIndex:col+1};
    if (sheet === lead) {
      const rule = dest[lead][0][col - Math.min(...plan.projection.keys())]?.dataValidation;
      if (!checkRule(rule,v)) {
        check(s.leads[0][col] === api.leadHeaders.appointmentOutcome &&
          rule.condition.type === 'ONE_OF_LIST' && rule.condition.values.length === 1 &&
          rule.condition.values[0].userEnteredValue === 'Sala 1','lead_validation');
        requests.push({setDataValidation:{range}});
      }
    }
    const data = cell(v);
    if (dateTime) data.userEnteredFormat={numberFormat:{type:'DATE_TIME',pattern:'dd/mm/yyyy hh:mm:ss'}};
    requests.push({updateCells:{range,rows:[{values:[data]}],
      fields:dateTime?'userEnteredValue,userEnteredFormat.numberFormat':'userEnteredValue'}});
  }
  for (const [i,value] of plan.projection) update(lead,plan.leadRow,i,value);
  for (const row of plan.selected) {
    update(queue,row,6,'confirmed_human');
    update(queue,row,8,(Date.parse(a.confirmedAt)-10800000)/86400000+25569,true);
  }
  return requests;
}

// Apenas o conector autenticado recebe as requisições. Revalidar a
// fotografia imediatamente antes de escrever e nunca repetir um POST.
export async function reconcileExistingVisit(api, ports) {
  const before = await ports.read();
  const requests = buildBatch(api,before,ports.ids);
  let uncertain = false;
  if (requests.length) {
    try {
      const result = await ports.batch({spreadsheet_id:before.spreadsheetId,requests});
      uncertain = result.isError || result.structuredContent?.spreadsheetId !== before.spreadsheetId;
    } catch {
      uncertain = true;
    }
  }
  const after = requests.length ? await ports.read() : before;
  for (const k of ['opportunityId','phone','patientName','eventUid','etag','date','time','confirmedAt']) {
    check(before.approval[k] === after.approval[k], 'changed_after_write');
  }
  const plan = planExistingVisit(api,after);
  check(plan.action === 'linked', uncertain ? 'batch_unconfirmed' : 'link_unconfirmed');
  const reminder = auditReminder(api,after,after.now);
  return {row:plan.row,leadRow:plan.leadRow,submitted:requests.length>0,
    uncertain:!!uncertain,reminder,atTarget:auditReminder(api,after,reminder.target).due};
}
