// Local, read-only analysis of a de-identified export, never a sender.
// Use opaque per-opportunity and beneficiary identifiers. No phone joins.
// Run: node scripts/jornada-amanda.mjs <snapshot.json> with {events:[...]}.
// priceGuides.byPage counts distinct opportunity/beneficiary pairs per stage,
// not raw clicks. Set page_path on each site click, journey on that click and
// its linked first WhatsApp conversation, and use consultation_price_question
// only for a verified WhatsApp question about the appointment fee. A missing
// stage means no verified evidence in this export, not a loss. Do not sum this
// view with byAd. heldForReview counts uncertain cases, not extra contacts.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const stages = ['click','conversation','qualified','booked','attended','surgery'];
const choices = {
  blefaroplastia:'a avaliação das pálpebras',
  otoplastia_adulto:'a avaliação das orelhas',
  lifting_facial:'a avaliação do rosto',
  face_pescoco:'a avaliação do rosto e do pescoço'
};
const sourceFor = {click:'site',conversation:'whatsapp',qualified:'crm',attended:'consultas',surgery:'cirurgias'};
const identity = row => JSON.stringify([row.opportunity,row.beneficiary]);
const validKey = k=>typeof k==='string' && /^[a-z][a-z0-9_-]{1,80}$/i.test(k);
const validTime = t=>typeof t==='string' && /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/.test(t) &&
 Number.isFinite(Date.parse(t)) && Number.isFinite(Date.parse(t.slice(0,10))) && new Date(t.slice(0,10)).toISOString().startsWith(t.slice(0,10));
const sameSlot=(a,b)=>validTime(a)&&validTime(b)&&Date.parse(a)===Date.parse(b);
export function review(events){
  return analyze(events).report;
}
function analyze(events){
  const incomplete=new Set(), evidence=new Map(), metrics=conversionMetrics();
  const priceGuides = {byPage: Object.fromEntries(priceGuidePaths.map(path => [path,
    {click:0, conversation:0, consultation_price_question:0, booked:0, attended:0}])), heldForReview:0};
  const groups = new Map(), unique = new Map(), conflicts = new Set();
  let rejected=0,duplicates=0;
  for(const e of events){
    if(e?.professional!=='amanda'||![e.id,e.opportunity,e.beneficiary].every(validKey)||
       !validTime(e.at)||!['site','whatsapp','consultas','sala1','crm','cirurgias'].includes(e.source)){
      if(validKey(e?.opportunity)&&validKey(e?.beneficiary))incomplete.add(identity(e));
      rejected++;continue;
    }
    const id=e.source+'/'+e.id;
    if(unique.has(id)){
      const previous=unique.get(id);
      const canonical=x=>JSON.stringify(Object.keys(x).sort().map(k=>[k,x[k]]));
      if(canonical(previous)===canonical(e))duplicates++;
      else {conflicts.add(identity(previous));conflicts.add(identity(e));}
    } else unique.set(id,e);
    if(!groups.has(identity(e)))groups.set(identity(e),[]);
    groups.get(identity(e)).push(e);
  }
  // A surgery can be exported twice with distinct source rows. Do not
  // discard an otherwise reconciled consultation because its outcome conflicts.
  const surgeryOwners=new Map(), disputedSurgeries=new Set();
  const owners=new Map();
  for(const [key,rows] of groups)for(const row of rows){
    if(row.source==='cirurgias' && ['cancelled','voided'].includes(row.stage) && validKey(row.surgeryEvent))
      disputedSurgeries.add(row.surgeryEvent);
    if(row.source==='cirurgias' && row.stage==='surgery'  && row.surgeryEvent!=null){
      const id=row.surgeryEvent;
      const owner=JSON.stringify([key,row.booking]);
      if(!validKey(id)||(surgeryOwners.has(id)&&surgeryOwners.get(id)!==owner)) disputedSurgeries.add(id);
      else surgeryOwners.set(id,owner);
    }
    for(const field of ['journey','booking','event']){
      if(!validKey(row[field]))continue;
      const token=field+'/'+row[field];
      if(owners.has(token)&&owners.get(token)!==key){
        conflicts.add(key);conflicts.add(owners.get(token));
      }else owners.set(token,key);
    }
  }
  const totals=Object.fromEntries(stages.map(s=>[s,0])),byAd={},cases=[];
  for(const [key,rows] of groups){
    if(conflicts.has(key)){
      if (rows.some(isGuideClick)) priceGuides.heldForReview++;
      metrics.hold();cases.push({flags:['evento divergente'],stages:[]});continue;
    }
    const ordered=[...new Map(rows.map(e=>[e.source+'/'+e.id,e])).values()].sort((a,b)=>
      Date.parse(a.at)-Date.parse(b.at) ||
      // Evaluate simultaneous confirmations before a cancellation. Only
      // a proven previous event may be ignored by the rule below.
      Number(a.stage!=="booked")-Number(b.stage!=="booked"));
    const flags=[], found=new Set();
    if(incomplete.has(key))flags.push('registro incompleto ou divergente');
    for(const e of ordered)if(sourceFor[e.stage]===e.source&&e.verified===true)found.add(e.stage);
    const clicks=ordered.filter(e=>e.stage==='click'&&e.source==='site'&&e.verified===true);
    const messages=ordered.filter(e=>e.stage==='conversation'&&e.source==='whatsapp'&&e.verified===true);
    const linked=clicks.filter(c=>/^\d{8,15}$/.test(c.ad)&&validKey(c.journey)&&messages.some(m=>m.journey===c.journey&&Date.parse(m.at)>=Date.parse(c.at)));
    const ads=new Set(linked.map(c=>String(c.ad)));
    const firstAt=Date.parse(messages[0]?.at);
    const origin=messages[0]?.journey;
    const firstContactLinked=messages.length>0&&messages.every(m=>Date.parse(m.at)!==firstAt||m.journey===origin)
      &&linked.some(c=>c.journey===origin&&Date.parse(c.at)<=firstAt);
    const uncertain=ordered.some(e=>['click','conversation'].includes(e.stage)&&
      (e.verified!==true||sourceFor[e.stage]!==e.source));
    const repeatedAttempt=linked.length>0 && clicks.every(c=>validKey(c.journey)&&
      String(c.ad)===String(linked[0].ad)&&Date.parse(c.at)<=firstAt);
    const ad=!incomplete.has(key)&&!uncertain&&ads.size===1&&(linked.length===clicks.length||repeatedAttempt)&&firstContactLinked?[...ads][0]:null;
    if(!ad && messages.length)flags.push(ads.size?'atribuição ambígua':'origem sem vínculo');
    const meetings=new Map();
    for(const e of ordered.filter(e=>['sala1','consultas','crm'].includes(e.source)&&['booked','cancelled','rescheduled'].includes(e.stage))){
      if(!validKey(e.booking)){flags.push('reserva sem evidência');continue;}
      if(!meetings.has(e.booking))meetings.set(e.booking,{});
      const pair=meetings.get(e.booking);
      if(e.verified!==true){pair.ambiguous=true;continue;}
      // Ignore a late cancellation only if it identifies a previous event of this source.
      const current=pair[e.source];
      if(e.stage==='cancelled' && current?.stage==='booked' && validKey(e.event) &&
          validKey(current.event) && e.event!==current.event &&
          ordered.some(old=>old.booking===e.booking && old.source===e.source && old.verified===true &&
            old.stage==='booked' && old.event===e.event && sameSlot(old.slot,e.slot) &&
            Date.parse(old.at)<Date.parse(current.at)))continue;
      // Each source must confirm the current event and slot. Reusing a
      // booking key after cancellation cannot backdate a new appointment.
      // Preserve independently reconciled totals during an open CRM dispute.
      if(e.source==='crm' && e.stage!=='booked'){pair.crmBoundary=Date.parse(e.at);pair.starts={};}
      if(e.source!=='crm' && e.stage!=='booked'){
        pair.boundary=Date.parse(e.at);
        pair.starts={};
      }
      if(e.source!=='crm'){
        const prior=pair[e.source];
        const sameCycle=prior?.stage==='booked' && e.stage==='booked' &&
          prior.event===e.event && sameSlot(prior.slot,e.slot);
        pair.starts??={};
        if(!sameCycle || !pair.starts[e.source])pair.starts[e.source]=Date.parse(e.at);
      }
      // Two imports may describe the very same reconfirmation after a boundary.
      if(current?.stage==='booked' && e.stage==='booked' && current.event===e.event &&
          sameSlot(current.slot,e.slot) && (Date.parse(current.at)===Date.parse(e.at) ||
            (!pair.boundary && !pair.crmBoundary)))continue;
      if(Date.parse(pair[e.source]?.at)===Date.parse(e.at))pair.ambiguous=true;
      pair[e.source]=e;
    }
    let bookedAt;
    const reconciled=new Map();
    for(const pair of meetings.values()){
      const {consultas:a,sala1:b,crm}=pair;
      if(pair.ambiguous||!a||!b){flags.push('vínculo ou ordem da reserva pendente');continue;}
      if(crm && (crm.stage!==a.stage || (a.stage==='booked' &&
        (!sameSlot(crm.slot,a.slot) || (crm.event!=null && crm.event!==a.event))))) flags.push('CRM divergente');
      if(a.stage==='cancelled'&&b.stage==='cancelled')continue;
      if(a.stage!=='booked'||b.stage!=='booked'||!sameSlot(a.slot,b.slot)||!validKey(a.event)||a.event!==b.event){
        flags.push('conferir Consultas e Sala 1');continue;
      }
      const boundary=Math.max(pair.boundary??0,crm?.stage==='booked' ? pair.crmBoundary??0 : 0);
      if(boundary && !(pair.starts.consultas>boundary && pair.starts.sala1>boundary)){
        flags.push('reserva sem reconfirmação nas duas fontes');continue;
      }
      pair.firstAt=Math.min(pair.starts.consultas,pair.starts.sala1);
      if(pair.firstAt>Date.parse(a.slot))flags.push('reserva registrada após o horário');
      reconciled.set(a.booking,{event:a.event,slot:a.slot,at:Math.max(pair.starts.consultas,pair.starts.sala1),origin:pair.firstAt});
      found.add('booked');bookedAt=Math.min(bookedAt??Infinity,pair.firstAt);
    }
    const attendance=ordered.filter(e=>e.stage==='attended'&&e.source==='consultas'&&e.verified===true);
    const validAttendance=attendance.filter(e=>{
      const record=reconciled.get(e.booking);
      return record&&record.event===e.event&&(!e.slot||sameSlot(e.slot,record.slot))&&
        Date.parse(e.at)>=Math.max(record.at,Date.parse(record.slot))&&record.origin>=firstAt;
    });
    if(attendance.length!==validAttendance.length)flags.push('comparecimento sem vínculo ou cronologia válida');
    // 'event' links the consultation. Store a separate surgery ID in surgeryEvent.
    const surgeries=ordered.filter(e=>e.source==='cirurgias'&&e.stage==='surgery'&&e.verified===true);
    const cancellations=ordered.filter(row=>row.source==='cirurgias' && ['cancelled','voided'].includes(row.stage));
    const disputed=e=>disputedSurgeries.has(e.surgeryEvent) || cancellations.some(row=>
      (!validKey(row.surgeryEvent)||!validKey(e.surgeryEvent)) &&
      (!validKey(row.booking)||row.booking===e.booking));
    if(surgeries.some(disputed))flags.push('cirurgia com identificador divergente');
    const linkedSurgeries=surgeries.filter(e=>!disputed(e)&&validKey(e.booking)&&validAttendance.some(v=>
      e.booking===v.booking && (e.event==null || e.event===v.event) && Date.parse(v.at)<=Date.parse(e.at)));
    if(surgeries.length!==linkedSurgeries.length)flags.push('cirurgia sem vínculo inequívoco com comparecimento');
    const bookingOnHold=flags.includes('reserva sem reconfirmação nas duas fontes') || flags.includes('reserva registrada após o horário') || flags.includes('CRM divergente') || ordered.some(e=>
      ['crm','consultas','sala1'].includes(e.source) && ['cancelled','rescheduled'].includes(e.stage) &&
      (!validKey(e.booking) || !meetings.get(e.booking)?.consultas || !meetings.get(e.booking)?.sala1));
    if(found.has('attended')&&!found.has('booked'))flags.push('comparecimento sem reserva conciliada');
    if(found.has('surgery')&&!found.has('attended'))flags.push('cirurgia sem consulta conciliada');
    if(ordered.some(e=>e.source==='whatsapp'&&e.stage==='selected')&&!found.has('booked'))flags.push('escolha sem reserva ativa');
    for(const s of found)totals[s]++;
    if(ad){
      const first=Math.min(...linked.map(e=>Date.parse(e.at)));
      const firstMessage=firstAt;
      const eligibleTime = times => {
        if (times.some(t=>t<firstMessage)) flags.push('marco anterior ao contato vinculado');
        return times.filter(t=>t>=firstMessage).sort((a,b)=>a-b)[0];
      };
      const bucket=byAd[ad]??=Object.fromEntries(stages.map(s=>[s,0]));
      for(const s of found){
        if(bookingOnHold && ['booked','attended','surgery'].includes(s))continue;
        if(s==='attended'&&!validAttendance.length)continue;
        if(s==='surgery'&&!linkedSurgeries.length)continue;
        const t=s==='click'?first:s==='booked'?eligibleTime([...reconciled.values()].map(v=>v.origin)):s==='conversation'?firstMessage:
          s==='attended'?Math.min(...validAttendance.map(e=>Date.parse(e.at))):
          s==='surgery'?Math.min(...linkedSurgeries.map(e=>Date.parse(e.at))):
          eligibleTime(ordered.filter(e=>e.source===sourceFor[s]&&e.stage===s&&e.verified===true).map(e=>Date.parse(e.at)));
        if(s==='click'||t>=firstMessage)bucket[s]++;

      }
    }
    countPriceGuide(priceGuides, {
      ordered, clicks, messages, firstAt, origin, uncertain, incomplete:incomplete.has(key),
      reconciled, bookingOnHold, validAttendance
    });
    evidence.set(key,{ordered,flags,meetings,reconciled,bookedAt:bookingOnHold?undefined:bookedAt});
    metrics.add(ordered,firstAt,bookingOnHold?undefined:bookedAt,flags);
    cases.push({ad,stages:stages.filter(s=>found.has(s)),flags:[...new Set(flags)]});
  }
  return {report:{totals,byAd,cases,rejected,duplicates},evidence,metrics:metrics.summary(),priceGuides};
}

const priceGuidePaths = [
  '/conteudos/quanto-custa-lifting-facial-sao-paulo/',
  '/conteudos/quanto-custa-blefaroplastia-sao-paulo/',
  '/conteudos/quanto-custa-lifting-cervical-sao-paulo/',
  '/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/',
  '/conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo/',
  '/conteudos/quanto-custa-cirurgia-plastica-corporal-sao-paulo/'
];
const isGuideClick = e => e.source === 'site' && e.stage === 'click' && priceGuidePaths.includes(e.page_path);

// The guide may be organic. Never infer a page from an ad, topic or phone.
// Ignore return visits after the first contact. Conflicting entry pages must
// not split a single conversion across multiple guides.
function countPriceGuide(report, {
  ordered, clicks, messages, firstAt, origin, uncertain, incomplete,
  reconciled, bookingOnHold, validAttendance
}) {
  if (!ordered.some(isGuideClick)) return;
  const hold = () => { report.heldForReview++; };
  const before = clicks.filter(c => !messages.length || Date.parse(c.at) <= firstAt);
  const pages = new Set(before.map(c => c.page_path));
  const guide = before.find(isGuideClick);
  if (incomplete || uncertain || !guide || pages.size !== 1) return hold();
  const bucket = report.byPage[guide.page_path];
  bucket.click++;
  if (!messages.length) return;
  if (!validKey(origin) || !before.some(c => c.journey === origin) ||
      messages.some(m => Date.parse(m.at) === firstAt && m.journey !== origin)) return hold();
  bucket.conversation++;
  if (ordered.some(e => e.source === 'whatsapp' && e.verified === true &&
      e.stage === 'consultation_price_question' && Date.parse(e.at) >= firstAt &&
      (e.journey == null || e.journey === origin))) bucket.consultation_price_question++;
  if (bookingOnHold) return hold();
  if ([...reconciled.values()].some(r => r.origin >= firstAt && r.at <= Date.parse(r.slot))) bucket.booked++;
  if (validAttendance.some(e => {
    const r = reconciled.get(e.booking);
    return r.at <= Date.parse(r.slot);
  })) bucket.attended++;
}

// Distinct opportunities, never individual messages. Only explicit outcomes.
// A missing outcome at the snapshot is not a loss.
// Reporting categories are broader than the topics approved for internal drafts.
const reportingTopics=new Set([...Object.keys(choices),'mama','mastopexia','mastopexia_com_protese',
  'mamoplastia_redutora','protese_de_mama','contorno_corporal','lipoaspiracao','abdominoplastia',
  'braquioplastia','pos_bariatrica','ninfoplastia','lip_lifting','lifting_cervical','lipo_de_papada',
  'injetaveis','otoplastia_infantil']);
function conversionMetrics(){
  const minutes=[],quotes=new Map();
  const service={teamPending:0,teamResolved:0,brunaResolved:0};
  let held=0;
  const serviceStages={team_pending:'teamPending',team_resolved:'teamResolved',bruna_resolved:'brunaResolved'};
  return {
    hold(){held++;},
    add(rows,first,booking,flags){
      if(!Number.isFinite(first)||flags.some(f=>!['origem sem vínculo','atribuição ambígua'].includes(f))||
          rows.some(r=>r.verified!==true)){held++;return;}
      const crm=rows.filter(r=>r.source==='crm'&&Date.parse(r.at)>=first);
      const serviceRows=crm.filter(r=>Object.hasOwn(serviceStages,r.stage));
      const last=serviceRows.at(-1);
      const quoted=crm.filter(r=>r.stage==='quoted');
      const topics=new Set(quoted.map(r=>r.topic));
      const topic=quoted[0]?.topic;
      const loss=crm.filter(r=>r.stage==='lost_after_quote');
      if((last&&Date.parse(serviceRows.at(-2)?.at)===Date.parse(last.at))||
         (quoted.length&&(topics.size!==1||!reportingTopics.has(topic)))||
         (loss.length&&(!quoted.length||booking!=null||rows.some(r=>['attended','surgery'].includes(r.stage))||
           loss.some(r=>r.topic!==topic||Date.parse(r.at)<=Date.parse(quoted.at(-1).at))))){
        held++;return;
      }
      if(last)service[serviceStages[last.stage]]++;
      if(booking>=first)minutes.push((booking-first)/60000);
      if(quoted.length){
        if(!quotes.has(topic))quotes.set(topic,{quoted:0,explicitLoss:0});
        const row=quotes.get(topic);row.quoted++;
        if(loss.length)row.explicitLoss++;
      }
    },
    summary(){
      minutes.sort((a,b)=>a-b);
      const n=minutes.length,mid=Math.floor(n/2);
      return {service,byTopic:Object.fromEntries(quotes),
        contactToBooking:{count:n,medianMinutes:n?(minutes[mid]+minutes[n-1-mid])/2:null},
        heldForReview:held};
    }
  };
}

// Only an internal draft. All permissions and absence of blocks must be explicit.
export function manualReview(c){
  const stop=reason=>({reason,draft:null});
  if(!c||c.professional!=='amanda'||!Object.hasOwn(choices,c.topic)||c.identityChecked!==true)return stop('conferir contexto');
  if(c.clinical!==false||c.recovery!==false||c.minor!==false)return stop('equipe assistencial');
  if(c.optOut!==false||c.consent!==true||c.declined!==false)return stop('sem permissão');
  if(c.humanOwner!==false||c.followupExists!==false||c.paused!==false||c.booked!==false||
     c.newMessage!==false||c.historyChecked!==true||c.due!==true||c.lastDelivered!==true||
     c.pendingQuestion!==false||c.conflict!==false)return stop('revisão da equipe');
  const topic=choices[c.topic];
  if(c.reason==='schedule')return {reason:'conferir agenda',draft:'Olá! Sobre '+topic+' com a Dra. Amanda, quer que eu confira os horários atuais em Pinheiros?'};
  if(c.reason==='range'&&c.rangeAnswered===true)return {reason:'esclarecer valores',draft:'Olá! Sobre '+topic+', ficou alguma dúvida sobre o que está incluído na faixa de valores que enviamos?'};
  if(c.reason==='considering'&&c.requestedReturn===true)return {reason:'retorno solicitado',draft:'Olá! Como combinamos, estou retomando nossa conversa sobre '+topic+'. Ainda faz sentido conversar agora?'};
  return stop('sem retomada sugerida');
}
// The batch can only narrow the set permitted by the manual checklist.
// Refer to a specific, verified WhatsApp message in the same snapshot.
export function reviewBatch({events,reviews=[]}){
  const {report,evidence,metrics,priceGuides}=analyze(events);
  const requested=new Set(),repeated=new Set();
  for(const c of reviews){
    if(!c)continue;
    const key=identity(c);
    if(requested.has(key))repeated.add(key);
    requested.add(key);
  }
  const drafts=reviews.map(c=>{
    const candidate=manualReview(c);
    if(!candidate.draft)return candidate;
    const key=identity(c), record=evidence.get(key);
    const hold={reason:'reconferir histórico e vínculo',draft:null};
    if(!record||repeated.has(key)||!validKey(c.lastMessageId)||!validTime(c.reviewedAt)||
       record.flags.some(flag=>flag!=='origem sem vínculo'))return hold;
    const {ordered}=record;
    const last=ordered.findLast(e=>e.source==='whatsapp'&&e.stage==='conversation');
    if(!last||last.id!==c.lastMessageId||Date.parse(last.at)>Date.parse(c.reviewedAt))return hold;
    for(const e of ordered){
      if(e.verified!==true || !['click','conversation','qualified'].includes(e.stage) ||
         sourceFor[e.stage]!==e.source || Date.parse(e.at)>Date.parse(c.reviewedAt) ||
         (e!==last && e.source==='whatsapp' && Date.parse(e.at)===Date.parse(last.at)) ||
         e.booking || e.event || e.consent===false ||
         ['optOut','clinical','recovery','minor','declined','humanOwner','pendingQuestion','followupExists','paused','conflict','booked','newMessage']
           .some(field=>e[field]!==undefined&&e[field]!==false))return hold;
    }
    return candidate;
  });
  const discrepancies=report.cases.flatMap(({flags},i)=>flags.length?[{caseNumber:i+1,flags}]:[]);
  // Explicit, verified annotations only. A button click never substitutes for an inbound request.
  const milestones=['range_requested','range_answered','evaluation_question','schedule_requested','slots_offered','selected'];
  const progression=Object.fromEntries([...milestones,'schedule_after_range','evaluation_after_range','booked_after_selection'].map(k=>[k,0]));
  for(const {ordered,flags,bookedAt,meetings,reconciled} of evidence.values()){
    if(flags.includes('registro incompleto ou divergente'))continue;
    const messages=ordered.filter(e=>e.source==='whatsapp'&&e.verified===true);
    const first=messages.find(e=>e.stage==='conversation');
    if(!first)continue;
    const times=stage=>messages.filter(e=>e.stage===stage&&Date.parse(e.at)>=Date.parse(first.at)).map(e=>Date.parse(e.at));
    for(const stage of milestones)if(times(stage).length)progression[stage]++;
    const answer=times('range_answered').find(t=>t>times('range_requested')[0]);
    if(times('schedule_requested').some(t=>t>answer))progression.schedule_after_range++;
    if(times('evaluation_question').some(t=>t>answer))progression.evaluation_after_range++;
    if (bookedAt && [...reconciled].some(([booking,reservation])=>{
      const pair=meetings.get(booking);
      const oldBookings = ordered.filter(e=>e.stage==='booked' && ['sala1','consultas','crm'].includes(e.source) &&
        Date.parse(e.at)<=reservation.origin && (e.booking!==booking ||
          (e.event && e.event!==reservation.event) || (e.slot && !sameSlot(e.slot,reservation.slot))));
      const cutoff=Math.max(pair.boundary||0,pair.crmBoundary||0,...oldBookings.map(e=>Date.parse(e.at)),...ordered
        .filter(e=>['sala1','consultas','crm'].includes(e.source) && ['cancelled','rescheduled'].includes(e.stage) &&
          Date.parse(e.at)<=reservation.origin)
        .map(e=>Date.parse(e.at)));
      const selection=messages.findLast(e=>e.stage==='selected' && Date.parse(e.at)>=Date.parse(first.at) &&
        Date.parse(e.at)>cutoff && Date.parse(e.at)<reservation.origin);
      if (selection && messages.some(e=>e.stage==='selected' && Date.parse(e.at)===Date.parse(selection.at) &&
          (e.booking!==selection.booking || e.event!==selection.event || !!e.slot!==!!selection.slot ||
           (e.slot && !sameSlot(e.slot,selection.slot))))) return false;
      return selection && (!selection.booking || selection.booking===booking) &&
        (!selection.event || selection.event===reservation.event) &&
        (!selection.slot || sameSlot(selection.slot,reservation.slot));
    })) progression.booked_after_selection++;
  }
  return {review:report,drafts,metrics,discrepancies,progression,priceGuides};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 const input=JSON.parse(readFileSync(process.argv[2],'utf8'));
 console.log(JSON.stringify(reviewBatch(input),null,2));
}
