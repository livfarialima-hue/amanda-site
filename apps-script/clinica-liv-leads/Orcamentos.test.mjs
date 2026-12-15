import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import crypto from "node:crypto";
import vm from "node:vm";
const read=name=>readFileSync(new URL(name,import.meta.url),"utf8");
const engine=["OrcamentoCalculo.gs","Orcamentos.gs","ReferenciasBruna.gs"].map(read).join("\n");
function fixture({keepStamp=false}={}){
 const sha=x=>crypto.createHash("sha256").update(x).digest();
 const ctx=vm.createContext({CONFIG:{sheetName:"Google Ads - Conversões",spreadsheetId:"sheet"},Utilities:{
 computeDigest:(_,s)=>Array.from(sha(s)),DigestAlgorithm:{},Charset:{},computeHmacSha256Signature:(s,k)=>Array.from(crypto.createHmac("sha256",k).update(s).digest()),
 formatDate:(d,z,fmt)=>fmt==="yyyy-MM-dd"?"2026-12-14":"2026-12-14 12:00:00",getUuid:()=>crypto.randomUUID()},
 SpreadsheetApp:{flush(){},openById(){return {}}},HtmlService:{createTemplateFromFile:n=>({getRawContent:()=>read(n+".html")}),createHtmlOutput:html=>({setTitle:()=>({addMetaTag:()=>html})})},
 LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})}});
 vm.runInContext(engine,ctx);
 const record=new Map(),props=new Map();
 const sh={getLastRow:()=>record.size+1,getRange:(i,j)=>({setValues:([r])=>record.set(i,r),getValue:()=>record.get(i)[j-1]})};
 const db={active:true,map:new Map(),size:0,secret:"mock",sh};
 const v={cid:"fixture",oid:"opp",name:"Lia Teste",person:"Lia",visit:"2026-12-01",phone:"5511999990101"};
 const catalog=[{id:"S21",base:1050000,fees:[800000,100000,0,0,100000,0,0],name:"Otoplastia",tax:0}];
 const refs={SR:[["Pacote",4100,"S21"]],OC:[["Pacote",6100,"S21"]]};
 const data={catalog,refs,hospNames:{SR:"Hospital",OC:"Hospital B",Q:"A cotar",N:"Sem hospital"}};
 const calc=ctx.livCalculo_(catalog,refs,data.hospNames,[v.person],"2026-12-14"),s=calc.sample(true);s.h.packs=[0];s.discount=50000;
 const q=calc.quote(s);
 const req={s,confirmed:true,last:"",previousRev:0,cash:q.cash,card:q.card,hospital:q.h.value};
 ctx.PropertiesService={getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,x)=>props.set(k,x),deleteProperty:k=>props.delete(k)})};
 ctx.livOps_=()=>({});ctx.livBook_=()=>({});ctx.livPriceData_=()=>data;ctx.livLoad_=()=>db;ctx.livVisits_=()=>[v];
 if(!keepStamp)ctx.livStamp_=()=>{};
 const prepare=(x={})=>ctx.livPrepare_(db,v,{...req,...x},calc);
 const rpc=(r,action,info={},rev=r.rev,digits="0101")=>ctx.pacienteOrcamentoLiv({link:ctx.livLink_(db,r),digits,action,info,rev});
 const send=r=>ctx.equipeOrcamentoLiv({id:r.id,rev:r.rev,action:"enviado",confirmed:true});
 return {ctx,db,v,record,calc,s,q,req,prepare,send,rpc,refs,catalog};
}
test("isolamento do link, sem exposição da base, acesso pelo contexto da planilha",()=>{
 const {ctx,db,v,rpc,prepare,send}=fixture(),r=prepare();
 assert.equal(rpc(r,"abrir").ok,false);assert.equal(send(r).ok,true);
 assert.equal(send(r).ok,false);assert.equal(db.size,2);
 const p=rpc(r,"abrir");assert.ok(p.ok);
 for(const field of ["fees","delta","limit","proof","oid","cid","phone","holder","secret"])assert.ok(!JSON.stringify(p).includes('"'+field+'"'));
 assert.equal(rpc(r,"abrir",{},2,"0192").ok,false);
 assert.equal(ctx.pacienteOrcamentoLiv({link:"x",digits:"0101"}).ok,false);
 assert.equal(rpc(r,"abrir").ok,true);v.phone="5511999970101";assert.equal(rpc(r,"abrir").ok,false);
 v.phone="5511999990101";for(let k=0;k<5;k++)assert.equal(rpc(r,"abrir",{},2,"0000").ok,false);
 assert.equal(rpc(r,"abrir").ok,false);
});
test("valor recalculado, duas etapas, conferência humana, rejeição de replay e adulteração",()=>{
 const {ctx,q,calc,s,prepare,send,rpc,db}=fixture();
 assert.equal(q.regular,1050000);assert.equal(q.cash,1000000);assert.equal(q.card,1191100);assert.equal(q.total,1410000);
 assert.throws(()=>prepare({cash:1}));assert.throws(()=>calc.verify({...s,discount:50001}));assert.throws(()=>calc.verify({...s,lines:[{...s.lines[0],qty:-1}]}));
 const r=prepare();send(r);const version=r.p.number,date="2027-01-08",method="pix",ac={version,method,date,amount:q.cash,financial:true,aware:true};
 assert.equal(rpc(r,"accepted",ac).ok,false);
 const info={version,method,dates:[date],protection:true};
 assert.ok(rpc(r,"interest",info).ok);assert.equal(rpc(r,"interest",info).ok,false);
 assert.equal(rpc(r,"accepted",ac).ok,false);
 const rev=r.rev;const result=ctx.equipeOrcamentoLiv({id:r.id,action:"conferir",rev,confirmed:true,info:{date,method,terms:r.p.terms}});
 assert.ok(result.ok);assert.equal(rpc(r,"accepted",ac,rev).ok,false);
 for(const delta of [{financial:1},{aware:false},{date:"2027-01-07"},{amount:100},{method:"card"},{version:"v0"}])assert.equal(rpc(r,"accepted",{...ac,...delta}).ok,false);
 assert.ok(rpc(r,"accepted",ac).ok);assert.equal(rpc(r,"accepted",ac).ok,false);assert.equal(db.size,5);
 assert.throws(()=>prepare({last:r.id,previousRev:r.rev}));
});
test("uma correção mantém o vínculo e não duplica envio, aceite nem sincronização de data",()=>{
 const {ctx,v,s,calc,q,prepare,send,rpc,db,record}=fixture({keepStamp:true});
 const headers=["ID da consulta","Telefone (E.164)","Data do orçamento enviado"], dates=[];
 v.line=2;
 const sheet={getLastColumn:()=>headers.length,getRange:(line,col)=>{
   if(line===v.line&&col===3)return {getFormula:()=>"",getValue:()=>dates.at(-1),setValue:d=>dates.push(d)};
   return {getValues:()=>[line===1?headers:[v.cid,v.phone,dates.at(-1)]]};
 }};
 ctx.livOps_=()=>({getSheetByName:name=>name==="Consultas"?sheet:null});
 const original=prepare();
 const first=send(original);
 assert.ok(first.ok&&!first.warning);
 assert.equal(dates.length,1);
 assert.equal(dates[0].toISOString().slice(0,10),original.sent.slice(0,10));
 const changed={...s,discount:40000}, revisedQuote=calc.verify(changed);
 assert.notEqual(q.cash,revisedQuote.cash);
 const next=prepare({s:changed,cash:revisedQuote.cash,card:revisedQuote.card,
   last:original.id,previousRev:original.rev});
 assert.equal(next.base,original.id);
 assert.equal(next.baseRev,original.rev);
 assert.equal(next.cid,v.cid);
 assert.equal(next.oid,v.oid);
 const second=send(next);
 assert.ok(second.ok&&!second.warning);
 assert.equal(send(next).ok,false);
 assert.equal(rpc(original,"abrir").ok,false);
 const version=next.p.number, method="pix", date="2027-01-08";
 assert.ok(rpc(next,"interest",{version,method,dates:[date],protection:true}).ok);
 assert.ok(ctx.equipeOrcamentoLiv({id:next.id,rev:next.rev,action:"conferir",confirmed:true,
   info:{date,method,terms:next.p.terms}}).ok);
 const consent={version,method,date,amount:revisedQuote.cash,financial:true,aware:true};
 const prior=next.rev;
 for(const amount of [q.cash, String(revisedQuote.cash), calc.real(revisedQuote.cash),revisedQuote.cash+0.5]) {
   assert.equal(rpc(next,"accepted",{...consent,amount}).ok,false);
 }
 assert.equal(next.rev,prior);
 assert.ok(rpc(next,"accepted",consent).ok);
 for(const rev of [prior,next.rev]) assert.equal(rpc(next,"accepted",consent,rev).ok,false);
 const size=db.size;
 const sync=ctx.equipeOrcamentoLiv({id:next.id,rev:next.rev,action:"sincronizar"});
 assert.ok(sync.ok&&!sync.warning);
 assert.equal(dates.length,1);
 assert.equal(db.size,size);
 const rows=[...record.values()];
 assert.deepEqual(rows.filter(row=>row[2]==="Envio confirmado pela equipe").map(row=>row[1]),[original.p.number,version]);
 const approvals=rows.filter(row=>row[2]==="Aceite financeiro");
 assert.equal(approvals.length,1);
 assert.equal(approvals[0][9],revisedQuote.cash/100);
 assert.equal(JSON.parse(approvals[0][16]).base,original.id);
 assert.equal(ctx.livSent_(db,v.cid).id,next.id);
});
test("valores em BRL mantêm centavos e rejeitam entradas ambíguas ou malformadas",()=>{
 const {calc}=fixture();
 for(const cents of [1,10,999,100100,1234567,999999999]) {
   assert.equal(calc.readMoney(calc.real(cents)),cents);
 }
 assert.equal(calc.readMoney("R$ 12.345,67"),1234567);
 for(const text of ["R$ 1,0,0","1.000,009","1.00.000","1,234.56","1e4","-1,00","R$ 10.000.000,00",""]) {
   assert.equal(calc.readMoney(text),null,text);
 }
});
test("pendência não substitui a versão vigente e decisão impede reutilização",()=>{
 for(const action of ["pausa","recusa"]){
  const {prepare,send,rpc}=fixture(),a=prepare();send(a);const b=prepare({last:a.id,previousRev:a.rev});
  assert.ok(rpc(a,"abrir").ok);assert.ok(send(b).ok);assert.equal(rpc(a,"abrir").ok,false);
  const pause=action==="pausa";
  assert.equal(rpc(b,action,{allow:true,date:"2025-01-01",reason:"time"}).ok,false);
  assert.ok(rpc(b,action,{allow:pause,date:pause?"2027-01-20":"",reason:"time"}).ok);
  assert.equal(b.next,pause?"2027-01-20":"");assert.equal(rpc(b,"abrir").closed,action);
  assert.equal(rpc(b,"interest",{version:b.p.number,method:"pix",dates:[],protection:false}).ok,false);
 }
});
test("mudança na conversa invalida preparação pendente, configuração de retomada e acesso inativo",()=>{
 const {ctx,prepare,send,rpc,db}=fixture(),a=prepare();send(a);const b=prepare({last:a.id,previousRev:a.rev});
 assert.equal(a.next,"2026-12-17");assert.ok(rpc(a,"duvida",{topic:"Pagamento e parcelas"}).ok);
 assert.equal(a.next,"");assert.equal(send(b).ok,false);
 db.active=false;assert.throws(()=>ctx.livAppend_(db,a,"x"));assert.equal(ctx.equipeOrcamentoLiv({action:"link",id:b.id,rev:b.rev}).ok,false);
});
test("vínculo único, recusa de outros profissionais e bloqueios",()=>{
 const {ctx,v}=fixture(),shared={"Telefone (E.164)":v.phone,"Opportunity ID":"a"};
 const a={...shared,"ID da consulta":"c","Nome do paciente":v.name,Profissional:"Dra. Amanda",Status:"Realizada","Data realizada":"2026-12-01"};
 const b={...shared,Profissional:"amanda",Estado:"open","Aba visível":"Google Ads - Conversões"},lead={...shared,Nome:"Lia","Profissional responsável":"amanda"};
 const m=(visit,crm,leads)=>ctx.livMatches_([visit],crm,leads);
 assert.equal(m(a,[b],[lead]).length,1);
 assert.equal(m({...a,Profissional:"Dr. Daniel"},[b],[lead]).length,0);
 assert.equal(m(a,[b,b],[lead]).length,0);
 assert.equal(m(a,[b],[{...lead,Nome:"Outra"}]).length,0);
 assert.ok(m(a,[b],[{...lead,"Nunca retomar":"Sim"}])[0].blocked);
 assert.ok(m({...a,"Opportunity ID":""},[b],[lead])[0].manual);
});
test("Bruna pede contexto e retém exceções na referência da equipe",()=>{
 const {ctx,catalog,refs}=fixture();const q=(text,ok=true,d="2026-12-14")=>ctx.livReferencia_(text,ok,catalog,refs,d);
 catalog.push({...catalog[0],id:"S23",name:"Rinoplastia"});
 const ask="Quanto custa a rinoplastia?";
 assert.ok(q(ask,false).intro&&!q(ask,false).reply);
 assert.equal(q(ask).low,10500);assert.equal(q(ask).high,10500);assert.match(q(ask).reply,/em torno de R\$ 10\.500/);
 for(const text of ["quanto custa uma otoplastia infantil?","infecção depois da otoplastia, qual o valor?","quanto custa a otoplastia para meu filho?","preciso fazer outra cirurgia, preço otoplastia","otoplastia com secreção, preço?","preço de rinoplastia e otoplastia","preço otoplastia e bichectomia","valor da otoplastia com outra cirurgia","preço da otoplastia revisional","otoplastia infantil, 9 anos, qual valor","preço consulta de otoplastia","otoplastia, estou com dor. valor?","valor otoplastia e laser","quero otoplastia","quanto custa diminuir a orelha?"])assert.ok(!q(text).reply);
 assert.equal(q(ask,true,"2028-01-01").low,10500);
 assert.ok(q("quanto custa uma otoplastia com anestesia geral?").hold);
 assert.ok(read("OrcamentoEquipe.html").includes(read("ReferenciasBruna.gs").split("function livRecentRequests_")[0].trim()));
});
test("HTMLs prontos, sem variáveis privadas, custos e simulações no paciente",()=>{
 const {ctx}=fixture();
 for(const inside of [false,true]){
  const html=ctx.livPage_(inside);
  const source=html.split('<script>')[1].split('</script>')[0];
  new vm.Script(source);
  assert.doesNotMatch(html,/__MOTIVOS__|__PRIVATE_DATA__|__ENGINE__|__AMANDA__|__LIV__|__FONTS__/);
  if(!inside)assert.doesNotMatch(html,/\b(?:catalog|fees|repasse|simulado|simulação|negotiateOffer|equipeOrcamentoLiv|itemById)\b/i);
 }
});
test("Bruna usa as modalidades da equipe e só apresenta hospitais quando solicitados",()=>{
 const {ctx,catalog,refs}=fixture();
 catalog.push({...catalog[0],id:"S22",base:820999,name:"Otoplastia local"});
 refs.SR.push(["Local",3900,"S22"]);refs.SL=[["Geral",9595.50,"S21"],["Local",6000,"S22"]];
 const q=(text,ok=true,d="2026-12-14",base=refs)=>ctx.livReferencia_(text,ok,catalog,base,d);
 const ask="Quanto custa uma otoplastia?";
 for(const question of [ask,"Quanto é uma otoplastia?",ask+"\nAinda não escolhi o hospital",ask+"\nVou fazer no Sírio",ask+"\nSem hospital",ask+"\nO hospital está incluído?",ask+"\nQual o hospital?",ask+"\nO que me incomoda é a orelha de abano"]){
  const r=q(question);
  assert.equal(r.scope,"Só equipe",question);assert.equal(r.low,8200);assert.equal(r.high,10500);
  assert.match(r.reply,/hospital é pago à parte/);assert.doesNotMatch(r.reply,/Santa Rita|Sírio|Oswaldo|6\.100|4\.100/);
  assert.equal(r.examples.length,2);
 }
 assert.equal(q(ask,true,"2028-01-01",{}).low,8200);
 for(const option of ["com anestesia local","com anestesia geral","sem anestesia","com ou sem anestesia","com médico anestesista"]){
  const r=q(ask+"\nSeria "+option);
  assert.equal(r.low,8200);assert.equal(r.high,10500);
  assert.match(r.reply,/Dra\. Amanda.*define o plano de anestesia/);
  assert.doesNotMatch(r.reply,/anestesia (?:geral|local)|sem anestesia|prefere|escolha/);
  assert.doesNotMatch(q(ask+"\nSeria "+option,false).intro,/qual anestesia|prefere/i);
 }
 catalog.push({...catalog[0],id:"S19",name:"Ninfoplastia hospitalar"},{...catalog[1],id:"S20",name:"Ninfoplastia em consultório"});
 const plan=q("Qual o valor da ninfoplastia em consultório sem anestesia?");
 assert.equal(plan.low,8200);assert.equal(plan.high,10500);assert.match(plan.reply,/define o plano de anestesia/);
 for(const suffix of ["E o hospital?","Quanto sai a internação?","E a parte hospitalar?","Quanto fica o hospital?","E no Sírio?","Qual a estimativa dos valores hospitalares?","Quanto é o hospital?"]){
  const r=q(ask+"\n"+suffix);
  assert.equal(r.scope,"Só hospital",suffix);assert.match(r.reply,/3\.900.*4\.100.*Santa Rita.*6\.000.*9\.600.*Sírio-Libanês/);
  assert.doesNotMatch(r.reply,/Oswaldo|6\.100|10\.500|8\.200/);assert.ok(!r.low&&!r.high);
  assert.ok(!q(ask+"\n"+suffix,false).reply);
 }
 const specific=q(ask+"\nCom anestesia local\nQuanto fica o hospital?");
 assert.match(specific.reply,/3\.900.*4\.100.*Santa Rita.*6\.000.*9\.600.*Sírio-Libanês/);assert.match(specific.reply,/Dra\. Amanda define o plano de anestesia/);
 for(const question of ["Qual o valor da equipe e do hospital para otoplastia?","Quanto custa a otoplastia com hospital?"]){
  const r=q(question);assert.equal(r.scope,"Equipe e hospital em separado");assert.match(r.reply,/10\.500[\s\S]+Santa Rita/);
 }
 assert.match(q(ask+"\nE o hospital?",true,"2028-01-01").warning,/Santa Rita/);
 assert.ok(q(ask+"\nE o hospital?",true,"2026-12-14",{}).hold);
 assert.equal(q("quanto custa?").ask,true);assert.ok(q("Quanto tempo demora a otoplastia?").hold);
});
test("Bruna recupera o pedido de hospital após a equipe, sem duplicar uma resposta ou ignorar bloqueio",()=>{
 const {ctx,catalog,refs,v}=fixture(),ask="Qual o valor da otoplastia geral?";
 catalog.push({...catalog[0],id:"S22",base:820999,name:"Otoplastia local"});
 const team=ctx.livReferencia_(ask,true,catalog,refs,"2026-12-14").reply;
 const header=["Opportunity ID","Profissional","Telefone","Direção","Data e hora","Texto"];
 const rows=[],ss={getSheetByName:()=>({getLastRow:()=>1+rows.length,getLastColumn:()=>header.length,getRange:i=>({getValues:()=>i===1?[header]:rows})})};
 ctx.linhasAuditoriaAmanda_=()=>[{"Profissional":"amanda","Estado":"open","Telefone (E.164)":v.phone,"Opportunity ID":v.oid}];
 ctx.obterPreferenciasContatoLeads_=()=>({found:true});
 const push=(dir,body)=>rows.push([v.oid,"amanda",v.phone,dir,vm.runInContext("new Date(Date.now()-"+(30-rows.length)+"*1000)",ctx),body]);
 const recent=()=>ctx.livRecentRequests_(ss);
 push("IN",ask);assert.equal(recent().length,1);
 push("OUT",team);push("IN","Qual valor mesmo?");assert.equal(recent().length,0);
 push("IN","E o hospital?");assert.equal(recent().length,1);
 assert.match(recent()[0].name,/Só hospital/);assert.match(recent()[0].text,/geral\?\n/);
 ctx.obterPreferenciasContatoLeads_=()=>({found:true,neverBotReply:true});assert.equal(recent().length,0);
 ctx.obterPreferenciasContatoLeads_=()=>({found:true});push("OUT","Santa Rita, R$ 4.100.");push("IN","E o hospital?");assert.equal(recent().length,0);
});
test("total com hospital diferencia as formas de pagamento sem repetir o rótulo dos honorários",()=>{
 const block=read("OrcamentoPaciente.html").split('class="allCosts"')[1].split("</section>")[0];
 assert.match(block,/Total estimado com o hospital/);
 assert.match(block,/À vista ou Pix antecipado/);assert.match(block,/Sinal por Pix \+ cartão/);
 assert.match(block,/real\(p\.total\)/);assert.match(block,/real\(p\.totalCard\)/);
 assert.doesNotMatch(block,/Equipe à vista|Equipe com sinal|Equipe no cartão/);
});
test("a montagem do painel preserva a URL de envio ao processar comentários de linha",()=>{
 const {ctx,v,refs,catalog}=fixture();
 const ui=read("OrcamentoEquipe.html").split("/*EQUIPE*/")[1];
 const source=ui.replace("__PRIVATE_DATA__",()=>JSON.stringify({catalog,refs,hospNames:{}}))
  .replace("__ENGINE__",()=>ctx.livCalculo_.toString());
 const rendered=source.replace(/\/\/[^\r\n]*/g,"");
 assert.doesNotThrow(()=>new vm.Script(rendered));
 const exp=rendered.match(/const url=(.*?);/)[1];
 const o={phone:v.phone,body:"LIV · proposta\nhttps://example.org/?view=orcamento#id.teste"};
 const target=new URL(vm.runInNewContext(exp,{o}));
 assert.equal(target.origin,"https://wa.me");assert.equal(target.pathname,"/"+v.phone);
 assert.equal(target.searchParams.get("text"),o.body);assert.equal(target.hash,"");
});
