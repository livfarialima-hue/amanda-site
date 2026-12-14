// Orçamentos LIV. A área da equipe exige o contexto da planilha, a identidade
// de um dos dois operadores e acesso ao registro privado. O Web App entrega
// exclusivamente a projeção de uma proposta após validar link e final do telefone.
const LIV_ORC_ = Object.freeze({
 fileHash:"1286496a66c591d2c29c9dd640b57a3dd51353eb5d8f494c7896554481ce8204",
 priceHash:"180d10ac2049a6b1ae4da430397243ba9094daf0dd66d14c9715be6b9ade6ab3",
 operators:["a6e3769eef0cac07dfee6e55a62e42f343885177023a422f3c7f206f3d45a1f7","49b78b5594848dc4080eb5767d657e47fa52ad9f1fa9a3bc423dbe29bf5072ba"],
 headers:["Quando","Proposta","Evento","Versão","Equipe Pix (R$)","Equipe no cartão (R$)","Hospital (R$)","Desconto (R$)","Forma escolhida","Valor aceito da equipe (R$)","Preferências de data","Data prevista","Motivo","Rever em","Consulta","Opportunity ID","Registro técnico","Integridade"],
 url:"https://script.google.com/macros/s/AKfycby-ylkJVFEcq5cfABOkazHBIszpissNJh2P8CEqYFMo0Hog5XP-e5KT3bcbSZuBUKX79A/exec?view=orcamento#",
 reasons:{"price":"Valor da equipe","hospital":"Despesas do hospital","payment":"Forma de pagamento","when":"Datas ou organização pessoal","time":"Preciso de mais tempo","opinion":"Quero ouvir outra opinião","recovery":"Preocupação com a recuperação","other":"Outro motivo","skip":"Prefiro não informar"},
 topics:["Cicatrização e tratamentos da cicatriz","Cirurgia e recuperação","Outra dúvida médica","O que está incluído","Pagamento e parcelas","Hospital e custos adicionais","Datas e organização","Cotação da ANADEM"]
});
function livHex_(bytes){return bytes.map(b=>("0"+(b&255).toString(16)).slice(-2)).join("")}
function livDigest_(s){return livHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(s),Utilities.Charset.UTF_8))}
function livSign_(secret,data){return livHex_(Utilities.computeHmacSha256Signature(data,secret,Utilities.Charset.UTF_8))}
function livNorm_(s){return String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim()}
function livTel_(v){
 const n=String(v||"").replace(/\D/g,"").replace(/^55(?=\d{11}$)/,"");
 return /^[1-9]\d9\d{8}$/.test(n)?"55"+n:"";
}
function livFail_(message){throw new Error("LIV|"+message)}
function livDay_(date){return Utilities.formatDate(date||new Date(),"America/Sao_Paulo","yyyy-MM-dd")}
function livInstant_(){return Utilities.formatDate(new Date(),"America/Sao_Paulo","yyyy-MM-dd HH:mm:ss")}
function livOps_(){
 const ss=SpreadsheetApp.getActiveSpreadsheet(),who=Session.getActiveUser().getEmail().toLowerCase();
 if(!ss||ss.getId()!==CONFIG.spreadsheetId||!who||!LIV_ORC_.operators.includes(livDigest_(who))||
  who!==Session.getEffectiveUser().getEmail().toLowerCase())throw Error("restricted");
 return ss;
}
function livBook_(){
 const files=DriveApp.getFilesByName("LIV • Registro privado de orçamentos");
 while(files.hasNext()){
  const file=files.next();
  if(livDigest_(file.getId())!==LIV_ORC_.fileHash)continue;
  const users=[file.getOwner()].concat(file.getEditors(),file.getViewers());
  if(file.isTrashed()||file.getSharingAccess()!==DriveApp.Access.PRIVATE||
    users.some(u=>!u||!LIV_ORC_.operators.includes(livDigest_(u.getEmail().toLowerCase()))))throw Error("restricted");
  return SpreadsheetApp.openById(file.getId());
 }
 throw Error("restricted");
}
function livPriceData_(book){
 const values=book.getSheetByName("Base LIV").getRange("A1:A2").getValues().map(r=>r[0]);
 if(livDigest_(values.join("|"))!==LIV_ORC_.priceHash)livFail_("A tabela mudou. Confira a versão aprovada antes de emitir.");
 const catalog=JSON.parse(values[0]),refs=JSON.parse(values[1]);
 const hospNames={SR:"Hospital Santa Rita",OC:"Hospital Alemão Oswaldo Cruz",SL:"Hospital Sírio-Libanês",M:"Cotação individual",N:"Sem hospital",Q:"A cotar"};
 return {catalog,refs,hospNames};
}
function livLoad_(book,allowInactive){
 const ctrl=book.getSheetByName("Controle"),v=ctrl.getRange("B2:B4").getValues(),active=v[0][0]==="ATIVO";
 if(!active&&!allowInactive)throw Error("inactive");
 const sh=book.getSheetByName("Histórico"),rows=sh.getDataRange().getValues();
 if(!rows.length||JSON.stringify(rows.shift())!==JSON.stringify(LIV_ORC_.headers))throw Error("schema");
 let secret=v[2][0];
 if(!secret&&active&&!rows.length&&!allowInactive){
  secret="s"+Utilities.getUuid()+Utilities.getUuid();
  ctrl.getRange("B4").setValue(secret);SpreadsheetApp.flush();
  if(ctrl.getRange("B4").getValue()!==secret)throw Error("secret");
 }
 if(rows.length&&!secret)throw Error("secret");
 const map=new Map();
 for(const row of rows){
  const raw=row[16];
  if(!raw||livSign_(secret,raw)!==row[17])throw Error("history");
  const r=JSON.parse(raw),prev=map.get(r.id);
  if(r.rev!==(prev?prev.rev+1:1))throw Error("version");
  map.set(r.id,r);
 }
 return {book,active,secret,sh,map,size:rows.length};
}
function livVersions_(db,cid){
 return [...db.map.values()].filter(r=>r.cid===cid).sort((a,b)=>b.v-a.v);
}
function livSent_(db,cid){return livVersions_(db,cid).find(r=>r.sent)}
function livCurrent_(db,r){
 const current=livSent_(db,r.cid);
 return !!current&&current.id===r.id&&!r.decision&&!r.revoked&&r.p.until>=livDay_();
}
function livAppend_(db,r,event){
 if(!db.active||!db.secret||db.sh.getLastRow()!==db.size+1)throw Error("version");
 r.rev++;r.at=livInstant_();r.event=event;
 const a=r.accepted,v=r.review,i=r.interest,d=r.decision,raw=JSON.stringify(r);
 if(raw.length>46000)throw Error("size");
 const safe=x=>/^[\s=+@-]/.test(String(x))?"'"+x:x;
 const row=[r.at,r.p.number,event,r.v,r.p.cash/100,r.p.card/100,r.p.amount/100,(r.p.discount||0)/100,
 ({vista:"À vista",pix:"Pix antecipado",card:"Cartão",decidir:"A combinar"})[v?.method||i?.method]||"",a?a.amount/100:"",
 (i?.dates||[]).join(" · "),v?.date||"",d?LIV_ORC_.reasons[d.reason]:"",r.next||"",safe(r.cid),safe(r.oid),raw,livSign_(db.secret,raw)];
 db.sh.getRange(db.size+2,1,1,row.length).setValues([row]);SpreadsheetApp.flush();
 if(db.sh.getRange(db.size+2,18).getValue()!==row[17])throw Error("uncertain");
 db.size++;db.map.set(r.id,r);return r;
}
function livTxn_(fn,isTeam){
 const lock=LockService.getScriptLock();
 if(!lock.tryLock(7000))return {ok:false,message:"A equipe está atualizando o registro. Aguarde e confira novamente."};
 try{return fn()}catch(e){
  return {ok:false,message:isTeam&&String(e.message).startsWith("LIV|")?e.message.slice(4):isTeam?
   "Operação não confirmada. Atualize os registros antes de tentar de novo. Confira o acesso e a ativação.":
   "Confira o link, o final do WhatsApp e a validade. Se já respondeu, reabra a proposta ou fale com a LIV."};
 }finally{lock.releaseLock()}
}
function livVisits_(ss){
 const read=(sheet,fields)=>linhasAuditoriaAmanda_(ss,sheet,fields.split("|"));
 const visits=read("Consultas","ID da consulta|Telefone (E.164)|Nome do paciente|Profissional|Status|Data realizada|Opportunity ID|Data do orçamento enviado|Data da cirurgia realizada|Resultado comercial|Retomadas encerradas?|Consentimento para contato");
 const crm=read("_CRM_OPORTUNIDADES","Opportunity ID|Telefone (E.164)|Profissional|Estado|Aba visível");
 const leads=read(CONFIG.sheetName,"Opportunity ID|Telefone (E.164)|Profissional responsável|Nome|Nunca retomar|Suspender retomada automática|Nunca responder com robô");
 return livMatches_(visits,crm,leads);
}
function livMatches_(visits,crm,leads){
 const matched=[];
 const id=x=>String(x["Opportunity ID"]||"").trim(),tel=x=>livTel_(x["Telefone (E.164)"]);
 const first=v=>livNorm_(v).split(/\s+/)[0];
 for(const v of visits){
  if(livNorm_(v.Profissional)!=="dra. amanda"||livNorm_(v.Status)!=="realizada"||!v["Data realizada"])continue;
  const cid=String(v["ID da consulta"]||"").trim(),phone=tel(v),name=String(v["Nome do paciente"]||"").trim();
  if(!cid||!phone||!/^[\p{L}][\p{L}'’ .-]{1,95}$/u.test(name)||/^(paciente|sem nome|teste|pendente)\b/i.test(name)||
   visits.filter(x=>String(x["ID da consulta"]||"").trim()===cid).length!==1)continue;
  const hits=crm.filter(x=>tel(x)===phone&&x.Profissional==="amanda"&&x.Estado==="open");
  if(hits.length!==1||hits[0]["Aba visível"]!==CONFIG.sheetName)continue;
  const oid=id(hits[0]),rows=leads.filter(x=>id(x)===oid);
  if(!oid||id(v)&&id(v)!==oid||crm.filter(x=>id(x)===oid).length!==1||rows.length!==1||tel(rows[0])!==phone)continue;
  const lead=rows[0];
  if(!/^(dra\.? )?amanda( schroeder)?$/.test(livNorm_(lead["Profissional responsável"]))||first(name)!==first(lead.Nome))continue;
  const denied=[lead["Nunca retomar"],lead["Suspender retomada automática"],lead["Nunca responder com robô"],v["Retomadas encerradas?"]].some(x=>/^(sim|true|1|verdadeiro|encerrad[ao])$/.test(livNorm_(x)))||/^(nao|negado|recusado)$/.test(livNorm_(v["Consentimento para contato"]));
  const date=v["Data realizada"];
  matched.push({cid,oid,name,person:name.split(/\s+/)[0],phone,line:v.line,manual:!id(v),blocked:denied||!!v["Data da cirurgia realizada"]||/^(fechado|cirurgia fechada|cirurgia realizada)/.test(livNorm_(v["Resultado comercial"])),
   visit:date instanceof Date?livDay_(date):String(date).slice(0,10),stamp:v["Data do orçamento enviado"]});
 }
 return matched;
}
function livProof_(v){return livDigest_(JSON.stringify([v.cid,v.oid,v.name,v.phone,v.visit]))}
function livVisit_(ss,cid,proof){
 const v=livVisits_(ss).find(x=>x.cid===cid);
 if(!v||livProof_(v)!==proof)livFail_("O vínculo da consulta mudou ou está incompleto. Confira os dados na LEADS.");
 return v;
}
function livLink_(db,r){
 return r.id+"."+livSign_(db.secret,"link:"+r.id+":"+r.proof);
}
function livDayPlus_(day,amount){
 const date=new Date(day+"T12:00:00Z");date.setUTCDate(date.getUTCDate()+amount);return date.toISOString().slice(0,10);
}
function livBrief_(db,r){
 const active=livCurrent_(db,r),latest=livVersions_(db,r.cid)[0];
 return {id:r.id,cid:r.cid,rev:r.rev,p:r.p,s:r.s,at:r.at,sent:r.sent||"",event:r.event,interest:r.interest||null,review:r.review||null,accepted:r.accepted||null,decision:r.decision||null,
  latest:latest.id===r.id,active,revoked:!!r.revoked,topics:r.topics,next:r.next||"",who:0,
  replaced:r.sent?livSent_(db,r.cid)?.id!==r.id:latest.id!==r.id};
}
function livSummary_(ss,db){
 const visits=livVisits_(ss).map(v=>({cid:v.cid,display:v.name+" · "+v.visit+" · final "+v.phone.slice(-4),person:v.person,proof:livProof_(v),manual:v.manual,blocked:v.blocked,line:v.line}));
 const records=[...db.map.values()].map(r=>livBrief_(db,r)).sort((a,b)=>b.at.localeCompare(a.at));
 return {ok:true,active:db.active,visits,records,day:livDay_()};
}
function livSchedule_(r,day){
 if(!r.sent||r.accepted||r.revoked||r.review||r.interest||r.topics.length||r.decision)return "";
 const next=livDayPlus_(r.sent.slice(0,10),3);
 return next<=r.p.until?next:"";
}
function livPrepare_(db,v,req,engine){
 if(v.blocked||req.confirmed!==true||!req.s||req.s.who!==0)livFail_("Confirme a consulta e as preferências de contato.");
 const versions=livVersions_(db,v.cid),prev=versions[0],current=livSent_(db,v.cid);
 if((prev?.id||"")!==req.last||(current?.rev||0)!==req.previousRev||current?.accepted||current?.decision?.type==="recusa")livFail_("Confira a decisão e a versão vigente antes de preparar outra.");
 if(prev&&!prev.sent&&!prev.revoked)livFail_("Já existe um link preparado. Confira o registro ou invalide o link antes de substituir.");
 const q=engine.verify(req.s);
 if(q.cash!==req.cash||q.card!==req.card||q.h.value!==req.hospital)livFail_("A tabela ou o cálculo mudou. Reabra a calculadora.");
 const id=Utilities.getUuid().replace(/-/g,""),number=(prev?.p.number.split(" · ")[0]||"LIV "+id.slice(0,8).toUpperCase())+" · v"+(versions.length+1);
 const p=engine.publicQuote(req.s,q,number);
 const r={id,rev:0,v:versions.length+1,p,s:req.s,cid:v.cid,oid:v.oid,proof:livProof_(v),base:current?.id||"",baseRev:current?.rev||0,topics:[]};
 livAppend_(db,r,"Preparado");
 return r;
}
function livStamp_(ss,v,r){
 const sh=ss.getSheetByName("Consultas"),headers=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0];
 const col=headers.indexOf("Data do orçamento enviado")+1;
 if(!col||col!==headers.lastIndexOf("Data do orçamento enviado")+1)throw Error("schema");
 const row=sh.getRange(v.line,1,1,headers.length).getValues()[0],cell=sh.getRange(v.line,col);
 if(String(row[headers.indexOf("ID da consulta")]).trim()!==v.cid||livTel_(row[headers.indexOf("Telefone (E.164)")])!==v.phone||cell.getFormula())throw Error("drift");
 const day=r.sent.slice(0,10),old=cell.getValue();
 if(old&&(old instanceof Date?livDay_(old)>day:true))throw Error("stamp");
 if(!old||livDay_(old)!==day)cell.setValue(new Date(day+"T12:00:00-03:00"));
 SpreadsheetApp.flush();
 if(livDay_(cell.getValue())!==day)throw Error("stamp");
}
function livWhats_(db,r,v,final){
 if(v.blocked||r.revoked||r.decision||r.accepted||r.p.until<livDay_()||r.sent&&!livCurrent_(db,r))livFail_("Confira o status e a autorização de contato.");
 const msg=final?"A equipe da LIV conferiu as condições que combinamos. Veja a proposta final e, se estiver de acordo, confirme pelo mesmo link.":"Aqui está o planejamento que você conversou com a Dra. Amanda. No link, você pode conferir o que está incluído, comparar as formas de pagamento e sugerir datas com calma.";
 const body="Oi, "+v.person+"! "+msg+"\n\n"+LIV_ORC_.url+livLink_(db,r)+"\n\nO link é pessoal. Para abrir, confirme os quatro últimos dígitos deste WhatsApp. Se preferir, pode tirar suas dúvidas por aqui.";
 return {ok:true,id:r.id,rev:r.rev,prepared:!r.sent,body,phone:v.phone,version:r.p.number};
}
function equipeOrcamentoLiv(req){
 return livTxn_(()=>{
  const ss=livOps_(),book=livBook_(),db=livLoad_(book,["listar","recentes"].includes(req.action));
  if(req.action==="listar")return livSummary_(ss,db);
  if(req.action==="recentes")return {ok:true,items:livRecentRequests_(ss)};
  if(!db.active||JSON.stringify(req).length>24000)throw Error("invalid");
  const r=db.map.get(req.id);
  if(req.action!=="preparar"&&(!r||req.rev!==r.rev))livFail_("Versão desatualizada. Atualize o histórico antes de continuar.");
  const v=livVisit_(ss,r?r.cid:req.cid,r?r.proof:req.proof);
  if(req.action==="preparar"){
   const t=livPriceData_(book),calc=livCalculo_(t.catalog,t.refs,t.hospNames,[v.person],livDay_());
   return livWhats_(db,livPrepare_(db,v,req,calc),v,false);
  }
  const current=livSent_(db,r.cid),pending=!r.sent&&!r.revoked&&livVersions_(db,r.cid)[0]?.id===r.id;
  const still=pending&&(current?.id||"")===r.base&&(current?.rev||0)===r.baseRev;
  if(req.action==="link"&&(still||livCurrent_(db,r)))return livWhats_(db,r,v,!!r.review);
  if(req.action==="invalidar"&&!r.revoked&&!r.accepted&&!r.decision&&(pending||current?.id===r.id)){
   r.revoked=true;r.next="";livAppend_(db,r,"Link invalidado");return {ok:true};
  }
  if(req.action==="enviado"&&still&&req.confirmed===true&&!v.blocked&&r.p.until>=livDay_()){
   r.sent=livInstant_();r.next=livSchedule_(r,livDay_());
   livAppend_(db,r,"Envio confirmado pela equipe");
  }else if(req.action==="conferir"&&livCurrent_(db,r)&&r.interest&&!r.review&&req.confirmed===true&&!v.blocked){
   const calc=livCalculo_([],{}, {},[],livDay_()),info=req.info||{};
   const review={version:r.p.number,date:info.date,method:info.method,terms:info.terms,on:livDay_()};
   if(!review.terms||Object.keys(review.terms).length!==4||calc.validateReview(r.p,review))livFail_("Confira as condições, a modalidade e a data.");
   if(!r.s.h.manual&&((r.s.h.type==="OC"&&review.date>"2026-12-31")||(r.s.h.type==="SR"&&review.date>"2027-04-01")))livFail_("A data está fora da tabela hospitalar. Prepare outra versão com cotação atual.");
   r.review=review;r.next="";livAppend_(db,r,"Conferência da LIV");
   return livWhats_(db,r,v,true);
  }else if(req.action!=="sincronizar"||r.id!==current?.id||!r.sent)livFail_("Ação indisponível. Confira o histórico atualizado.");
  try{livStamp_(ss,v,r);return {ok:true}}catch(e){return {ok:true,warning:"Envio registrado. Data pendente em Consultas. Use Sincronizar data, sem reenviar a proposta."}}
 },true);
}
function livRespond_(db,r,req,calc){
 const data=req.info||{},action=req.action;
 if(!livCurrent_(db,r)||r.accepted||req.rev!==r.rev||calc.checkStep===undefined)throw Error("stale");
 if(action==="duvida"&&LIV_ORC_.topics.includes(data.topic)){
  if(!r.topics.includes(data.topic))r.topics.push(data.topic);
  r.next="";livAppend_(db,r,"Pedido de contato");return;
 }
 if(action==="pausa"||action==="recusa"){
  if(!Object.prototype.hasOwnProperty.call(LIV_ORC_.reasons,data.reason)||typeof data.allow!=="boolean")throw Error("reason");
  if(data.allow&&(action!=="pausa"||!calc.validFuture(data.date)||data.date>livDayPlus_(livDay_(),365))||!data.allow&&data.date!=="")throw Error("date");
  r.decision={type:action,reason:data.reason,allow:data.allow,date:data.date};
  r.next=data.allow?data.date:"";livAppend_(db,r,action==="pausa"?"Pediu mais tempo":"Recusado");return;
 }
 if(!["interest","accepted"].includes(action)||calc.checkStep(r.p,r,action,data))throw Error("step");
 if(action==="interest"){
  if(typeof data.method!=="string"||typeof data.protection!=="boolean")throw Error("interest");
  r.interest={version:r.p.number,dates:data.dates,method:data.method,protection:data.protection};
 }else{
  if(data.financial!==true||data.aware!==true)throw Error("accept");
  r.accepted={version:r.p.number,method:r.review.method,amount:data.amount,date:r.review.date,financial:true,aware:true,at:livInstant_()};
 }
 r.next="";livAppend_(db,r,action==="interest"?"Preferências recebidas":"Aceite financeiro");
}
function livProjection_(r){
 if(r.decision)return {ok:true,closed:r.decision.type,date:r.decision.date,rev:r.rev};
 return {ok:true,rev:r.rev,p:r.p,flow:{interest:r.interest||null,review:r.review||null,accepted:r.accepted||null}};
}
function pacienteOrcamentoLiv(req){
 if(!req||typeof req.link!=="string"||!/^\w{32}\.[a-f0-9]{64}$/.test(req.link)||typeof req.digits!=="string"||!/^\d{4}$/.test(req.digits)||JSON.stringify(req).length>2400)return {ok:false};
 return livTxn_(()=>{
  const db=livLoad_(livBook_(),false),r=db.map.get(req.link.slice(0,32));
  if(!r||!r.sent||r.revoked||livLink_(db,r)!==req.link||livSent_(db,r.cid)?.id!==r.id||r.p.until<livDay_())throw Error("unavailable");
  const props=PropertiesService.getScriptProperties(),k="LIV_PAUSA_"+r.id;
  const state=JSON.parse(props.getProperty(k)||"{}"),now=Date.now();
  if(state.until>now&&state.count>=5)throw Error("wait");
  const v=livVisit_(SpreadsheetApp.openById(CONFIG.spreadsheetId),r.cid,r.proof);
  if(v.phone.slice(-4)!==req.digits){
   props.setProperty(k,JSON.stringify({until:now+900000,count:state.until>now?state.count+1:1}));
   throw Error("invalid");
  }
  if(state.count)props.deleteProperty(k);
  if(req.action!=="abrir")livRespond_(db,r,req,livCalculo_([],{}, {},[],livDay_()));
  return livProjection_(r);
 },false);
}
function livPage_(internal){
 const raw=name=>HtmlService.createTemplateFromFile(name).getRawContent();
 const assets=raw("OrcamentoMarca").split("/*MARCA*/");
 const replace=(html,k,v)=>html.split(k).join(v);
 const data=v=>JSON.stringify(v).replace(/</g,"\\u003c").replace(/>/g,"\\u003e").replace(/&/g,"\\u0026");
 let css="",app="",init="inicioPaciente();";
 if(internal){
  livOps_();
  const book=livBook_(),pieces=raw("OrcamentoEquipe").split("/*EQUIPE*/");
  css=pieces[0];app='<div id="app"><header class="apphead" id="bar"></header><main id="main" class="shell"><p class="note">Carregando consultas…</p></main></div><div id="printHint" hidden>Abra a prévia antes de imprimir.</div>';
  init=replace(replace(pieces[1],"__ENGINE__",livCalculo_.toString()),"__PRIVATE_DATA__",data(livPriceData_(book)));
 }
 let html=raw("OrcamentoPaciente");
 for(const [k,v] of [["__FONTS__",assets[0]],["__LIV__",assets[1]],["__AMANDA__",assets[2]],["__MOTIVOS__",data(LIV_ORC_.reasons)],["<!--CSS_EQUIPE-->",css],["<!--APP-->",app],["/*START*/",init]])html=replace(html,k,v);
 html=html.replace("</body>",()=>"<!--"+assets[3].replace(/--/g,"- -")+"--></body>");
 return HtmlService.createHtmlOutput(html).setTitle("LIV Faria Lima · Planejamento cirúrgico").addMetaTag("viewport","width=device-width, initial-scale=1");
}
function abrirOrcamentosLiv(){
 const ui=SpreadsheetApp.getUi();
 try{ui.showModalDialog(livPage_(true).setWidth(1280).setHeight(820),"LIV • Orçamentos e acompanhamento")}
 catch(e){ui.alert("Confira a conta usada, a permissão do registro privado e a versão da tabela. Acesso exclusivo de Daniel e Amanda.")}
}
// Apenas revisões internas. Sem envio, gatilho, reserva ou alteração de fase.
function livPlanos_(sheet){
 const out=new Map();
 try{
  if(!sheet||typeof sheet.getParent!=="function"||sheet.getParent().getId()!==CONFIG.spreadsheetId)return out;
  const book=livBook_(),db=livLoad_(book,true);
  for(const r of db.map.values()){
   if(!r.sent||livSent_(db,r.cid)?.id!==r.id)continue;
   const paused=r.decision?.type==="pausa"&&r.decision.allow===true;
   const stop=!db.active||!!r.revoked||!!r.accepted||!!r.review||!!r.interest||!!r.topics.length||!!r.decision&&!paused||!paused&&r.p.until<livDay_();
   out.set(r.cid,{stop:stop&&!paused||r.revoked||!db.active,when:paused?r.decision.date:"",oid:r.oid,ref:r.sent.slice(0,10)});
  }
 }catch(e){return null}
 return out;
}
function livPlanoConsulta_(map,row,columns){
 const get=k=>valorAgendaCuidados_(row,columns,[k]);
 const date=dataAgendaCuidados_(get("data do orcamento enviado"));
 if(map===null)return date?{stop:true}:null;
 const plan=map.get(String(get("id da consulta")||"").trim());
 if(!plan)return null;
 if(!date||livDay_(date)!==plan.ref||get("opportunity id")&&get("opportunity id")!==plan.oid)return {stop:true};
 return plan;
}
