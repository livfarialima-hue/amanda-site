import {test} from 'node:test';
import assert from 'node:assert/strict';
import {manualReview,review,reviewBatch} from './jornada-amanda.mjs';
const base={opportunity:'op1',beneficiary:'b1',professional:'amanda',verified:true};
const slot={booking:'bk1',event:'evt1',slot:'2026-12-21T10:30:00-03:00'};
const journey='J1_exemplo';
const ad='820414650683';
function event(source,stage,i,data={}){
 return {...base,id:'id'+i,source,stage,at:'2026-12-14T10:0'+i+':00-03:00',...data};
}
const flow=[event('site','click',0,{journey,ad}),event('whatsapp','conversation',1,{journey}),
 event('crm','qualified',2),event('whatsapp','selected',3),event('consultas','booked',4,slot),
 event('sala1','booked',5,slot),event('consultas','attended',6,{...slot,at:'2026-12-21T12:30:00-03:00'}),
 event('cirurgias','surgery',7,{booking:slot.booking,at:'2027-01-21T10:30:00-03:00'})];
const liftingGuide='/conteudos/quanto-custa-lifting-facial-sao-paulo/';
const eyelidGuide='/conteudos/quanto-custa-blefaroplastia-sao-paulo/';
const guides = events => reviewBatch({events}).priceGuides;
const guideClick = {...flow[0], page_path:liftingGuide};

test('guias de preço separam o clique, a conversa, a dúvida sobre a consulta e os desfechos conciliados',()=>{
  const question=event('whatsapp','consultation_price_question',2,{journey,id:'fee'});
  const organic=event('site','click',0,{id:'organic',opportunity:'op2',beneficiary:'b2',journey:'journey2',page_path:eyelidGuide});
  const events=[guideClick,...flow.slice(1),question,{...question,id:'again'},organic];
  const result=guides([...events,...events].reverse());
  assert.deepEqual(result.byPage[liftingGuide],{click:1,conversation:1,consultation_price_question:1,booked:1,attended:1});
  assert.deepEqual(result.byPage[eyelidGuide],{click:1,conversation:0,consultation_price_question:0,booked:0,attended:0});
  assert.equal(result.heldForReview,0);
  assert.doesNotMatch(JSON.stringify(result),/op1|evt1|exemplo|organic|820414650683/);
  const first={...organic,id:'first',stage:'conversation',source:'whatsapp',at:flow[1].at};
  assert.equal(guides([first,organic]).byPage[eyelidGuide].conversation,1);
  assert.deepEqual(review([first,organic]).byAd,{});
});

test('um anúncio ou um tema não determina o guia e duas entradas incompatíveis não dividem o crédito',()=>{
  const second={...guideClick,id:'click2',page_path:eyelidGuide};
  for(const e of [second,{...second,id:guideClick.id},{...second,page_path:null},{...second,verified:false}]){
    const result=guides([e,guideClick,...flow.slice(1)]);
    assert.equal(result.heldForReview,1);
    assert.ok(Object.values(result.byPage).every(b=>b.click===0 && b.booked===0));
  }
  assert.equal(guides(flow).byPage[liftingGuide].click,0);
  const later=guides([guideClick,...flow.slice(1),{...second,at:flow[2].at}]);
  assert.equal(later.byPage[liftingGuide].attended,1);
  assert.equal(later.byPage[eyelidGuide].attended,0);
  for(const input of [[guideClick,{...flow[1],journey:'wrong'}],[guideClick,flow[1],{...flow[1],journey:'wrong',id:'other'}]]){
    assert.equal(guides(input).byPage[liftingGuide].conversation,0);
  }
});

test('perguntas genéricas, marcações unilaterais, canceladas ou tardias não promovem o funil dos guias',()=>{
  const starts=[guideClick,...flow.slice(1,5)];
  const questions=['range_requested','evaluation_question','schedule_requested'].map((stage,i)=>
    event('whatsapp',stage,i+2,{id:'q'+i}));
  const question=event('whatsapp','consultation_price_question',2,{id:'q3'});
  for(const tail of [[],[flow[5],flow[6],event('crm','cancelled',7,slot)],
      [flow[5],flow[6],event('sala1','cancelled',7,slot)],
      [{...flow[5],at:'2026-12-21T11:30:00-03:00'},flow[6]]]){
    const result=guides([...starts,...questions,{...question,verified:false},
      {...question,id:'prior',at:guideClick.at},{...question,id:'other',journey:'jt2'},...tail]);
    assert.deepEqual(result.byPage[liftingGuide],{click:1,conversation:1,consultation_price_question:0,booked:0,attended:0});
  }
});
test('seis marcos independentes, sem duplicar entregas nem exportar chaves',()=>{
 const r=review([...flow,...flow].reverse());
 assert.deepEqual(r.totals,{click:1,conversation:1,qualified:1,booked:1,attended:1,surgery:1});
 assert.deepEqual(r.byAd[ad],r.totals);assert.equal(r.duplicates,8);
 assert.doesNotMatch(JSON.stringify(r),/op1|evt1|exemplo/);
});
test('seleção, reserva unilateral e divergência não comprovam agendamento',()=>{
 for(const rows of [flow.slice(0,4),flow.slice(0,5),[...flow.slice(0,5),{...flow[5],slot:'2026-12-21T12:30:00-03:00'}],
 [...flow.slice(0,6),event('consultas','cancelled',7,slot)], [...flow.slice(0,6),event('sala1','rescheduled',7,slot)]]){
  const r=review(rows);assert.equal(r.totals.booked,0);assert.ok(r.cases[0].flags.length);
 }
});
test('divergência no CRM gera revisão sem apagar a reserva conciliada',()=>{
 const r=review([...flow,event('crm','cancelled',8,slot)]);
 assert.equal(r.totals.booked,1);assert.ok(r.cases[0].flags.includes('CRM divergente'));
});
test('sem chave comum, duplicidade conflitante ou duas pessoas não há crédito automático',()=>{
 for(const data of [[flow[0],{...flow[1],journey:'outro'}],[...flow,{...flow[1],beneficiary:'b2',id:'amb'}],
 [...flow,{...flow[0],ad:'816612405034'}],[...flow,{...flow[0],ad:'816612405034',id:'other'}],
 [{...flow[0],at:'2026-12-15T10:00:00Z'},flow[1]]]){
 assert.deepEqual(review(data).byAd,{});
 }
 assert.equal(review([{...flow[1],professional:'daniel'},{...flow[0],beneficiary:null}]).rejected,2);
});
test('clique não promove, consulta realizada não prova cirurgia, etapas anteriores não recebem crédito',()=>{
 assert.deepEqual(review(flow.slice(0,1)).cases[0].stages,['click']);
 assert.equal(review(flow.slice(0,7)).totals.surgery,0);
 const r=review([...flow.slice(0,2),{...flow[2],at:'2026-12-13T10:00:00Z'}]);
 assert.equal(r.byAd[ad].qualified,0);assert.equal(r.totals.qualified,1);
});
const c={professional:'amanda',topic:'face_pescoco',identityChecked:true,clinical:false,recovery:false,minor:false,optOut:false,
 consent:true,declined:false,humanOwner:false,followupExists:false,paused:false,booked:false,newMessage:false,historyChecked:true,due:true,lastDelivered:true,pendingQuestion:false,conflict:false,reason:'schedule'};
test('rascunhos individuais por intenção, só para revisão manual',()=>{
 assert.match(manualReview(c).draft,/rosto e do pescoço.*horários/);
 assert.match(manualReview({...c,reason:'range',topic:'otoplastia_adulto',rangeAnswered:true}).draft,/orelhas.*faixa/);
 assert.match(manualReview({...c,reason:'considering',requestedReturn:true}).draft,/combinamos/);
 for(const reason of ['considering','range','unknown','clinical'])assert.equal(manualReview({...c,reason}).draft,null);
});
test('informação ausente ou salvaguarda negativa bloqueia o rascunho',()=>{
 for(const key of Object.keys(c)){
 assert.equal(manualReview({...c,[key]:undefined}).draft,null,key);
 if(typeof c[key]==='boolean')assert.equal(manualReview({...c,[key]:!c[key]}).draft,null,key);
 }
});

test('um clique posterior à primeira conversa não recebe a origem dessa oportunidade',()=>{
 const prior={...flow[1],id:'antes',journey:'antiga',at:'2026-12-12T09:00:00-03:00'};
 const r=review([...flow,prior]);
 assert.equal(r.totals.booked,1);
 assert.deepEqual(r.byAd,{});
});
test('cancelamento sem validação ou registros simultâneos exigem conferência',()=>{
 const cancel=event('consultas','cancelled',8,slot);
 for(const extra of [{...cancel,verified:false},{...cancel,at:'2026-12-14T13:04:00Z'}]){
   const r=review([...flow,extra]);assert.equal(r.totals.booked,0);
   assert.match(r.cases[0].flags.join(),/pendente/);
 }
});

test('datas inexistentes, hora 24 e origem duvidosa impedem crédito automático',()=>{
 for(const at of ['2026-12-14T24:00:00Z','2026-02-30T00:00:00Z','2026-12-14T10:00:00+14:01']){
   const r=review([...flow,{...flow[1],id:'antiga',at}]);
   assert.equal(r.rejected,1);assert.deepEqual(r.byAd,{});
 }
 for(const extra of [{journey:'outro'},{verified:false}]){
   const data=[...flow,{...flow[1],id:'outra',...extra}];
   assert.deepEqual(review(data).byAd,{});assert.deepEqual(review(data.reverse()).byAd,{});
 }
});
test('horários equivalentes em UTC e São Paulo conciliam, remarcação não cria aquisição',()=>{
 const before={...flow[5],at:'2026-12-12T10:00:00Z',id:'original'};
 const same={...slot,slot:'2026-12-21T13:30:00Z'};
 const data=[...flow.slice(0,5),{...flow[5],...same},event('crm','booked',6,same)];
 assert.deepEqual(review(data).cases[0].flags,[]);
 assert.equal(review(data).byAd[ad].booked,1);
 const r=review([...data,before]);
 assert.equal(r.totals.booked,1);assert.equal(r.byAd[ad].booked,0);
 assert.ok(r.cases[0].flags.includes('marco anterior ao contato vinculado'));
});
const request={...c,opportunity:'op1',beneficiary:'b1',lastMessageId:'id1',reviewedAt:'2026-12-14T15:00:00Z'};
const batch=(events,reviews=[request])=>reviewBatch({events,reviews}).drafts;
test('rascunho interno exige revisão identificada, recente e única, com ou sem anúncio',()=>{
 for(const data of [[flow[1]],flow.slice(0,3),[flow[1],flow[1]]]){
   const r=batch(data);assert.match(r[0].draft,/horários/);
   assert.doesNotMatch(JSON.stringify(r),/op1|id1|exemplo/);
 }
 for(const change of [{beneficiary:'b2'},{professional:'outro'},{lastMessageId:'outra'},{reviewedAt:flow[0].at},{reviewedAt:null}]){
   assert.equal(batch([flow[1]],[{...request,...change}])[0].draft,null);
 }
 assert.deepEqual(batch([flow[1]],[request,request]).map(r=>r.draft),[null,null]);
});
test('nova mensagem, bloqueio ou evento de agenda prevalecem sobre o formulário',()=>{
 for(const rows of [[],[flow[0]],flow, ...[flow[3],flow[4],flow[6],flow[7],event('consultas','cancelled',8,slot),
    event('whatsapp','conversation',3),event('whatsapp','followup',4),{...flow[1],id:'empate'},
    {...flow[2],at:'2026-12-14T20:00:00Z'},{...flow[1],beneficiary:'b2'},
    {...flow[2],verified:false},...['optOut','clinical','paused','followupExists','pendingQuestion'].map(k=>({...flow[2],[k]:true}))]
   .map(e=>[flow[1],e])]){
    assert.equal(batch(rows)[0].draft,null);
 }
});

test('indicadores por oportunidade usam desfecho explícito e mediana de reservas conciliadas',()=>{
 const topic='blefaroplastia';
 const quote=event('crm','quoted',2,{topic,id:'quote'}), pending=event('crm','team_pending',3);
 const lost=event('crm','lost_after_quote',4,{topic});
 const metrics=events=>reviewBatch({events}).metrics;
 const data=[flow[1],quote,pending];
 assert.deepEqual(metrics(data).byTopic[topic],{quoted:1,explicitLoss:0});
 const r=metrics([...data,lost,lost].reverse());
 assert.deepEqual(r.byTopic[topic],{quoted:1,explicitLoss:1});
 assert.equal(r.service.teamPending,1);
 const resolved=event('crm','team_resolved',7);
 assert.equal(metrics([...data,resolved]).service.teamPending,0);
 assert.equal(metrics([...data,resolved]).service.teamResolved,1);
 assert.equal(metrics([...data,event('crm','bruna_resolved',7)]).service.brunaResolved,1);
 assert.deepEqual(metrics(flow).contactToBooking,{count:1,medianMinutes:3});
 assert.equal(metrics([...flow,quote,lost]).heldForReview,1);
 assert.equal(metrics([...data,{...lost,topic:'outro'}]).heldForReview,1);
 assert.equal(metrics([...data,{...lost,verified:false}]).heldForReview,1);
 assert.equal(metrics([...data,{...resolved,at:pending.at}]).heldForReview,1);
 assert.equal(metrics(data).contactToBooking.medianMinutes,null);
});

test('indicadores de mamas e corpo não ampliam as permissões de retomada',()=>{
 const events=['mastopexia','abdominoplastia'].flatMap((topic,i)=>
   [flow[1],event('crm','quoted',2,{topic}),flow[4],flow[5]].map(e=>({...e,id:e.id+i,
     opportunity:'op'+i,beneficiary:'ben'+i,journey:'j'+i,booking:'bk'+i,event:'ev'+i,
     at:e.stage==='booked'&&i?'2026-12-14T10:10:00-03:00':e.at})));
 const r=reviewBatch({events});
 assert.equal(r.metrics.byTopic.mastopexia.quoted,1);
 assert.equal(r.metrics.byTopic.abdominoplastia.quoted,1);
 assert.deepEqual(r.metrics.contactToBooking,{count:2,medianMinutes:6});
 assert.equal(manualReview({...c,topic:'mastopexia'}).draft,null);
});

test('crédito exige comparecimento da reserva correta e tolera repetição do mesmo anúncio',()=>{
 for(const diff of [{event:'outra'},{booking:'outra'},{booking:null},{at:'2026-12-14T14:00:00Z'}]){
  const r=review([...flow.slice(0,6),{...flow[6],...diff},flow[7]]);
  assert.equal(r.totals.attended,1);assert.equal(r.byAd[ad].attended,0);assert.equal(r.byAd[ad].surgery,0);
  assert.ok(r.cases[0].flags.length);
 }
 const extra={...flow[0],id:'retry',journey:'retry'};
 assert.deepEqual(review([extra,...flow]).byAd[ad],review(flow).totals);
 assert.deepEqual(review([{...extra,ad:'1234567890'},...flow]).byAd,{});
});

test('revisão local aponta divergência por posição sem expor identificadores',()=>{
 const r=reviewBatch({events:flow.slice(0,4)});
 assert.deepEqual(r.discrepancies,[{caseNumber:1,flags:['escolha sem reserva ativa']}]);
 assert.deepEqual(reviewBatch({events:flow}).discrepancies,[]);
});

test('separa faixa, dúvidas, pedido espontâneo, oferta e escolha por oportunidade',()=>{
 const rows=['range_requested','range_answered','evaluation_question','schedule_requested','slots_offered','selected']
   .map((stage,i)=>event('whatsapp',stage,i+2));
 const events=[...flow.slice(0,2),...rows,...rows, event('consultas','booked',8,slot),event('sala1','booked',9,slot)];
 const p=reviewBatch({events}).progression;
 assert.deepEqual(p,{range_requested:1,range_answered:1,evaluation_question:1,schedule_requested:1,slots_offered:1,selected:1,
  schedule_after_range:1,evaluation_after_range:1,booked_after_selection:1});
 const q=reviewBatch({events:[...flow.slice(0,2),rows[0],{...rows[1],verified:false},rows[3]]}).progression;
 assert.equal(q.schedule_after_range,0);
 assert.equal(q.booked_after_selection,0);
});

test('desfechos com divergência não orientam atribuição antes da conferência',()=>{
 for(const conflict of [event('crm','cancelled',8,slot),event('crm','booked',8,{...slot,event:'outro'})]){
  const r=reviewBatch({events:[...flow,conflict]});
  assert.equal(r.progression.booked_after_selection,0);
  assert.ok(r.discrepancies[0].flags.includes('CRM divergente'));
  for(const k of ['booked','attended','surgery']){
   assert.equal(r.review.totals[k],1);
   assert.equal(r.review.byAd[ad][k],0);
  }
  assert.equal(r.review.byAd[ad].qualified,1);
 }
 for(const diff of [{event:'outro'},{booking:undefined},{booking:'outra'},{at:'2026-12-15T10:00:00Z'}]){
  const r=reviewBatch({events:[...flow.slice(0,7),{...flow[7],...diff}]});
  assert.equal(r.review.totals.surgery,1);assert.equal(r.review.byAd[ad].surgery,0);
  assert.equal(r.review.byAd[ad].attended,1);assert.ok(r.discrepancies.length);
 }
 const ok=review([...flow.slice(0,7),{...flow[7],event:slot.event,surgeryEvent:'proprio'}]);
 assert.equal(ok.byAd[ad].surgery,1);
});

test('cancelamento do CRM sem chave conciliada fica pendente antes de atribuir desfechos',()=>{
 const r=review([...flow,event('crm','cancelled',8)]);
 assert.equal(r.byAd[ad].booked,0);
 assert.equal(r.byAd[ad].attended,0);
 assert.equal(r.byAd[ad].surgery,0);
 assert.equal(r.totals.booked,1);
 assert.ok(r.cases[0].flags.length);
});

test("uma cirurgia compartilhada por duas oportunidades não duplica o crédito do anúncio",()=>{
 const data=[1,2].flatMap(i=>flow.map(e=>({...e,id:e.id+i,opportunity:"op"+i,beneficiary:"b"+i,
  ...(e.journey?{journey:"j"+i}:{}),...(e.booking?{booking:"bk"+i}:{}),...(e.event?{event:"ev"+i}:{}),
  ...(e.stage==="surgery"?{surgeryEvent:"cirurgiaComum"}:{})})));
 for(const rows of [data,[...data].reverse()]){
  const r=review(rows);
  assert.equal(r.byAd[ad].attended,2);
  assert.equal(r.byAd[ad].surgery,0);
  assert.ok(r.cases.every(c=>c.flags.includes("cirurgia com identificador divergente")));
  assert.ok(!JSON.stringify(r).includes("cirurgiaComum"));
 }
});
test("duas fontes que só registram a reserva após o horário da consulta exigem conferência",()=>{
 const events=flow.map(e=>e.stage==="booked"?{...e,at:"2026-12-21T11:30:00-03:00"}:e);
 const r=review(events);
 assert.equal(r.totals.booked,1);
 assert.equal(r.byAd[ad].booked,0);
 assert.equal(r.byAd[ad].attended,0);
 assert.equal(r.byAd[ad].surgery,0);
 assert.ok(r.cases[0].flags.includes("reserva registrada após o horário"));
});

test("um evento cancelado não antecipa a reserva seguinte da mesma chave",()=>{
 const late=flow.map(e=>e.stage==="booked"?{...e,at:"2026-12-21T11:00:00-03:00"}:e);
 for(const old of [slot,{...slot,event:"other",slot:"2026-12-20T10:30:00-03:00"}]){
   const previous=["consultas","sala1"].flatMap(source=>["booked","cancelled"].map((stage,i)=>
      event(source,stage,4+i,{...old,id:source+stage})));
   for(const rows of [[...previous,...late],[...late,...previous].reverse()]){
     const r=review(rows);
     assert.ok(r.cases[0].flags.includes("reserva registrada após o horário"));
     for(const key of ["booked","attended","surgery"])assert.equal(r.byAd[ad][key],0);
   }
 }
});

test('cancelamento unilateral impede retroagir a data de uma reserva repetida',()=>{
  for(const src of ['sala1','consultas']){
    const earlier=['consultas','sala1'].map(s=>event(s,'booked',4,{...slot,id:'anterior'+s}));
    const cancel=event(src,'cancelled',5,{...slot,id:'fim'});
    const late=flow.map(e=>e.stage==='booked'?{...e,at:'2026-12-21T11:00:00-03:00'}:e);
    const events=[...earlier,cancel,...late];
    for(const seq of [events,[...events].reverse()]){
      const r=reviewBatch({events:seq});
      for(const k of ['booked','attended','surgery'])assert.equal(r.review.byAd[ad][k],0);
      assert.equal(r.progression.booked_after_selection,0);
    }
  }
});

test("a escolha pertence ao evento e ao ciclo da reserva",()=>{
  const next={...slot,event:"evt2",slot:"2026-12-21T11:30:00-03:00"};
  const again=[...flow.slice(0,6),...["consultas","sala1"].flatMap(src=>[
    event(src,"cancelled",6,{...slot,id:src+"6"}),event(src,"booked",8,{...next,id:src+"8"})])];
  const count=events=>reviewBatch({events}).progression.booked_after_selection;
  assert.equal(count(again),0);
  assert.equal(count([...again,event("whatsapp","selected",7,next)]),1);
  assert.equal(count(flow.map(e=>e.stage==="selected"?{...e,...next}:e)),0);
});

test("cancelamento tardio do evento antigo não apaga a nova reserva reconciliada",()=>{
  const revised={...slot,event:"new-slot",slot:"2026-12-21T11:30:00-03:00"};
  const records=[...flow.slice(0,6),...["consultas","sala1"].flatMap(source=>[
    event(source,"booked",7,{...revised,id:source+"-new"}),
    event(source,"cancelled",8,{...slot,id:source+"-cancel"})
  ])];
  for(const rows of [records,[...records].reverse()]){
    const r=review(rows);
    assert.equal(r.totals.booked,1);
    assert.equal(r.byAd[ad].booked,1);
  }
});
test("cancelamento sem código de cirurgia exige conciliação antes do crédito",()=>{
  const r=review([...flow,event("cirurgias","cancelled",8,{booking:slot.booking,at:"2027-01-22T10:00:00-03:00"})]);
  assert.equal(r.byAd[ad].surgery,0);
  assert.equal(r.byAd[ad].attended,1);
});

test("reconfirmação tardia após remarcação conserva a presença",()=>{
 const records=[...flow.slice(0,4),event("consultas","rescheduled",2,{...slot,id:"moved"}),...flow.slice(4),event("consultas","booked",8,{...slot,at:"2027-01-22T10:00:00-03:00"})];
 for(const rows of [records,[...records].reverse()]){
  const result=review(rows);
  assert.equal(result.byAd[ad].attended,1);
  assert.equal(result.byAd[ad].surgery,1);
 }
});

test("cancelar o evento anterior no mesmo instante não desfaz a nova reserva",()=>{
  const old={...slot,event:"previous",slot:"2026-12-20T10:30:00-03:00"};
  const rows=[...flow,...["consultas","sala1"].flatMap((source,i)=>[
    {...event(source,"booked",2,old),id:"old"+i},
    {...event(source,"cancelled",4+i,old),id:"cancel"+i}
  ]),{...flow[6],id:"unlinked",booking:"invalid",at:"2026-01-01T09:00:00Z"},
     {...flow[7],id:"older",booking:"invalid",at:"2026-01-01T10:00:00Z"}];
  for(const order of [rows,[...rows].reverse()]){
    const credit=review(order).byAd[ad];
    assert.deepEqual([credit.booked,credit.attended,credit.surgery],[1,1,1]);
  }
});

test("um marco antigo não encobre o ciclo elegível posterior ao contato",()=>{
 const history=[...flow,...[flow[2],flow[4],flow[5]].map(row=>({...row,id:"prior"+row.id,
   at:"2026-12-01T09:00:00-03:00",booking:"older",event:"oldEvent",slot:"2026-12-03T10:00:00-03:00"}))];
 for(const events of [history,history.slice().reverse()]){
   const result=review(events);
   assert.equal(result.byAd[ad].booked,1);
   assert.equal(result.byAd[ad].qualified,1);
   assert.equal(result.byAd[ad].attended,1);
 }
});

test('os seis guias de custo preservam o vínculo e o comparecimento sem dupla contagem',()=>{
  const paths=['lifting-facial','blefaroplastia','lifting-cervical','cirurgia-plastica-facial',
    'cirurgia-plastica-mama','cirurgia-plastica-corporal'].map(p=>'/conteudos/quanto-custa-'+p+'-sao-paulo/');
  assert.deepEqual(Object.keys(guides([]).byPage).sort(),paths.sort());
  for(const page_path of paths){
    const click={...guideClick,page_path};
    const result=guides([click,click,...flow.slice(1)]);
    assert.deepEqual(result.byPage[page_path],{click:1,conversation:1,consultation_price_question:0,booked:1,attended:1});
    const mixed=guides([click,{...click,id:'other',page_path:paths.find(v=>v!==page_path)},...flow.slice(1)]);
    assert.equal(mixed.heldForReview,1);
    assert.ok(Object.values(mixed.byPage).every(row=>row.attended===0));
  }
});
