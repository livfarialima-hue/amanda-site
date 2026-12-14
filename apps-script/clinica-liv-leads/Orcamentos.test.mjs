import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import crypto from "node:crypto";
import vm from "node:vm";
const read=name=>readFileSync(new URL(name,import.meta.url),"utf8");
const engine=["OrcamentoCalculo.gs","Orcamentos.gs","ReferenciasBruna.gs"].map(read).join("\n");
function fixture(){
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
 ctx.livOps_=()=>({});ctx.livBook_=()=>({});ctx.livPriceData_=()=>data;ctx.livLoad_=()=>db;ctx.livVisits_=()=>[v];ctx.livStamp_=()=>{};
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
test("Bruna pede contexto, gera rascunho sobre o total e retém exceções",()=>{
 const {ctx,catalog,refs}=fixture();const q=(text,ok=true,d="2026-12-14")=>ctx.livReferencia_(text,ok,catalog,refs,d);
 const ask="Quanto custa a otoplastia geral?";
 assert.ok(q(ask,false).intro&&!q(ask,false).reply);
 assert.equal(q(ask).low,14600);assert.equal(q(ask).high,16600);
 for(const text of ["quanto custa uma otoplastia infantil?","infecção depois da otoplastia, qual o valor?","quanto custa a otoplastia para meu filho?","preciso fazer outra cirurgia, preço otoplastia","otoplastia com secreção, preço?","preço de rinoplastia e otoplastia","preço da otoplastia revisional","otoplastia infantil, 9 anos, qual valor","preço consulta de otoplastia","otoplastia, estou com dor. valor?","valor otoplastia e laser","quero otoplastia","quanto custa diminuir a orelha?"])assert.ok(!q(text).reply);
 assert.ok(!q(ask,true,"2028-01-01").reply);
 assert.equal(q("quanto custa uma otoplastia com anestesia geral?").low,14600);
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
