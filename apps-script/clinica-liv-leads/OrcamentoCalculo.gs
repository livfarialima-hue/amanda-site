// Regra única. A equipe recebe a mesma função usada no servidor.
// Tabelas e repasses ficam em recurso privado com integridade verificada.
function livCalculo_(catalog,refs,hospNames,people,day){
const itemById=Object.fromEntries(catalog.map(i=>[i.id,i]));
const catNames={S:"Cirurgias",C:"Combinadas",F:"Adicionais de face",P:"Pequenas e adicionais"};
const roles=["Cirurgiã principal","Auxiliar","Segundo auxiliar","Instrumentação","Médico anestesista","Fisioterapia","Prótese"];
const combinations=[["S6","S14","C4"],["S6","S15","C5"],["S7","S14","C6"],["S6","S17","C7"],["S6","S18","C8"],["S13","S14","C14"],["S13","S15","C15"]];
const exclusive=["S21 S22","S4 S5 F35 F37 C9","S4 F36","F36 F37 C9","S6 S7 C4 C5 C6 C7 C8","S11 S12","S14 S15 C4 C5 C6 C10 C11 C12 C13 C14 C15","S13 S17 S18 C7 C8 C10 C11 C12 C13 C14 C15","S19 S20","S24 S25 S27 S28 S29 C9","S29 F43","F32 F33 F46","F38 F39","F45 F46","F47 F48 P21","S16 P20","P14 P15","S10 P13"];
const initialLine=id=>({id,delta:{},qty:1});
const hospitalState=(type="Q",packs=[])=>({type,packs,special:false,manual:"",institution:"",agree:false});
const sample=(demo=false)=>({who:0,discount:0,note:"",lines:demo?[initialLine("S21")]:[],holder:demo?"S21":"",rev:0,days:90,n:12,depositMode:"pix",checked:false,h:demo?hospitalState("SR",[17]):hospitalState(),care:true,cardio:true,follow:true,visit:true,scar:true,routine:true,urgent:true});
const sum=a=>a.reduce((t,n)=>t+n,0);
const halfUp=(n,d)=>Math.floor((n+Math.floor(d/2))/d);
const cents=n=>Math.round(n*100);
const real=n=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(n/100);
const pct=t=>(t/100).toLocaleString('pt-BR')+'%';
const asInput=n=>(n/100).toFixed(2).replace(".",",");
const readMoney=s=>{
 const v=String(s).trim().replace(/^R\$\s*/,'');
 if(!/^(?:\d{1,7}|\d{1,3}(?:\.\d{3}){1,2})(?:,\d{1,2})?$/.test(v)&&!/^\d{1,7}\.\d{1,2}$/.test(v))return null;
 const number=Number(v.includes(',')||/\.\d{3}$/.test(v)?v.replace(/\./g,'').replace(',','.'):v);
 return number<=9999999.99?cents(number):null;
};
function split(n,k){
 const a=Math.floor(n/k),r=n%k;
 return (k===1?real(n):r?`${k-r} × ${real(a)} + ${r} × ${real(a+1)}`:`${k} × ${real(a)}`);
}
function hospital(h,lines){
 const type=h.type,m=readMoney(h.manual),name=type==='M'?h.institution.trim():hospNames[type];
 const out={type,name,value:null,items:[],conditional:false,desc:"",warn:""};
 if(type==='N')return {...out,value:0};
 if(type==='Q')return {...out,warn:"Escolha o hospital ou indique que não haverá custo hospitalar."};
 if(h.manual.trim()!==''||type==='M'){
  if(!name||!m)return {...out,warn:"Informe o nome do hospital e um valor positivo para a cotação."};
  return {...out,value:m,desc:"Cotação individual",conditional:true};
 }
 const arr=refs[type]||[];
 if(!h.packs.length||h.packs.some(i=>!arr[i]))return {...out,warn:"Escolha o pacote hospitalar ou informe uma cotação."};
 if(new Set(h.packs).size!==h.packs.length||type==="SR"&&h.packs.length>3||type==="SL"&&h.packs.length>1)return {...out,warn:"Confira os pacotes ou informe a cotação do hospital."};
 const special=h.special&&type==="OC";
 const items=h.packs.map(i=>({i,label:arr[i][0],value:cents(arr[i][special?3:1]),matches:lines.some(l=>arr[i][2].split(" ").includes(l.id))}));
 if(type==="OC")items.sort((a,b)=>b.value-a.value);
 items.forEach((it,i)=>{it.perc=type==="SR"?[100,50,40][i]:i?50:100;it.cost=halfUp(it.value*it.perc,100)});
 return {...out,items,value:sum(items.map(it=>it.cost)),desc:items.map(it=>it.label).join(" + ")+(special?" · tarifa especial a confirmar":""),conditional:items.length>1||items.some(it=>!it.matches)||special||type==='SL'||lines.length>1||lines.some(l=>l.id.startsWith('C'))};
}
function quote(s){
 const errors=[],ids=s.lines.map(l=>l.id),occ=xs=>xs.filter(id=>ids.includes(id));
 if(!ids.length)errors.push("Inclua pelo menos um procedimento.");
 if(new Set(ids).size!==ids.length||exclusive.some(x=>occ(x.split(" ")).length>1))errors.push("Há procedimentos sobrepostos. Retire a opção repetida ou escolha o pacote correto.");
 const match=combinations.find(([a,b])=>ids.includes(a)&&ids.includes(b));
 if(match)errors.push("Existe uma combinação cadastrada para estes procedimentos. Confira o pacote antes de prosseguir.");
 const needReview=s.lines.filter(l=>itemById[l.id].fees).length>1;
 if(needReview&&!s.checked)errors.push("Revise os honorários compartilhados antes de somar cirurgias avulsas.");
 if(![0,500000,1500000].includes(s.rev)||s.rev&&!s.lines.some(l=>l.id===s.holder&&itemById[l.id].fees))errors.push("Selecione uma cirurgia com cirurgiã principal para o adicional revisional.");
 if(!(s.n>=1&&s.n<=12&&Number.isInteger(s.n)))errors.push("Informe de 1 a 12 parcelas.");
 if(!Number.isInteger(s.days)||s.days<1||s.days>365)errors.push("A validade dos honorários deve ser de 1 a 365 dias.");
 const rows=s.lines.map(l=>{
  const r=itemById[l.id],rev=l.id===s.holder?s.rev:0;
  if(!r.fees)return {...r,value:r.base*l.qty,qty:l.qty};
  const fees=r.fees.slice();fees[0]+=rev;
  for(let i of [1,2,4]){
   if(l.delta[i]!=null&&l.delta[i]!==""){
    const x=readMoney(l.delta[i]);
    if(x===null)errors.push(roles[i]+" com valor inválido. Use um valor positivo ou zero, com até dois decimais.");
    else fees[i]=x;
   }
  }
  const labor=sum(fees.slice(0,6));
  // Um único arredondamento da linha, depois da fórmula da coluna C.
  const raw= labor*(10000+r.tax)+fees[6]*10000;
  const value=halfUp(raw*105,1000000);
  return {...r,rev,original:r.fees,fees,value,labor,levy:halfUp(labor*r.tax,10000),extra:value-halfUp(raw,10000)};
 });
 // Só a diferença entre as colunas C e D das linhas cirúrgicas está disponível.
 // O valor da equipe antes da negociação continua sendo a base do cartão.
 const regular=sum(rows.map(r=>r.value)),h=hospital(s.h,s.lines);
 const limit=sum(rows.map(r=>r.fees?r.extra:0));
 const wanted=s.discount??0;
 const valid=Number.isSafeInteger(wanted)&&wanted>=0&&wanted<=limit;
 if(!valid)errors.push("Desconto fora do limite. Confira a negociação antes de continuar.");
 const discount=valid?wanted:0,cash=regular-discount;
 const deposit=s.depositMode==="none"?0:200000;
 if(cash&&deposit&&(cash<deposit||cash===deposit&&s.depositMode==="pix"))errors.push("O valor da equipe é igual ou inferior ao sinal. Confira a opção “Sinal e pagamento com cartão” antes de prosseguir.");
 const upfront=s.depositMode==="pix"&&regular>deposit?deposit:0;
 // O sinal por Pix já integra o preço à vista. Só a parte no cartão recebe o fator.
 const balance=regular-upfront,cardBalance=halfUp(balance*1166,1000),card=upfront+cardBalance;
 if(h.warn)errors.push(h.warn);
 if(h.conditional&&!s.h.agree)errors.push("Confirme se a estimativa do hospital corresponde ao conjunto escolhido.");
 return {cash,regular,discount,limit,card,deposit,upfront,cardBalance,rows,h,errors,needReview,match,total:h.value===null?null:cash+h.value,totalCard:h.value===null?null:card+h.value};
}
const today=()=>day;
const plusDays=(date,n)=>{const d=new Date(date+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const br=d=>d?d.split("-").reverse().join("/"):"";

const titleOf=r=>r.name+(r.qty>1?' (×'+r.qty+')':'');
// Decomposição linear da fórmula já usada em quote. Valores públicos à vista, por item.
// Cada linha conserva os centavos calculados para o conjunto. A prótese não entra na base tributada.
function patientItems(q){
 const labels=["Dra. Amanda Schroeder","Cirurgião auxiliar","Segundo auxiliar","Instrumentação cirúrgica","Médico anestesista","Fisioterapia","Prótese"];
 const out=new Map();
 const add=(title,value)=>{if(value>0)out.set(title,(out.get(title)||0)+value)};
 for(const row of q.rows){
  if(!row.fees){add(titleOf(row),row.value);continue}
  const parts=row.fees.map((fee,i)=>halfUp(fee*(i===6?10000:10000+row.tax)*105,1000000));
  // Preserva os demais preços quando só a revisão muda. Compensa apenas centavos de arredondamento.
  const remaining=row.value-sum(parts);
  if(Math.abs(remaining)>3||parts[0]+remaining<0)throw Error("Confira os honorários desta linha.");
  parts[0]+=remaining;
  parts.forEach((v,i)=>add(labels[i],v));
 }
 const parts=Array.from(out.entries());
 if(sum(parts.map(r=>r[1]))-q.discount!==q.cash)throw Error("A composição difere do preço calculado.");
 return parts;
}
function applicableTerms(q){
 const signal=q.deposit?real(q.deposit)+" já incluídos no total da equipe. "+(q.upfront?"Se optar pelo cartão, pague o sinal por Pix e parcele o saldo.":"Na opção de cartão integral, o sinal faz parte das parcelas."):"Sem sinal separado nesta proposta.";
 return {signal,change:"Peça uma nova data à LIV. A equipe verificará a disponibilidade"+(q.h.type==="N"?".":" com o hospital."),cancel:"Para cancelar, entre em contato com a equipe da LIV.",refund:(q.deposit?"O sinal poderá ser devolvido se o cancelamento ocorrer por motivo justificável, como doença. ":"")+"Os direitos previstos em lei permanecem assegurados."};
}
function publicQuote(s,q,number,emission=today()){
 return {number,emission,...(q.discount?{discount:q.discount}:{}),deposit:q.deposit,upfront:q.upfront,cardBalance:q.cardBalance,terms:applicableTerms(q),items:patientItems(q),note:(s.note||"").trim().slice(0,165),revision:!!s.rev,until:plusDays(emission,s.days),days:s.days,person:people[s.who],titles:q.rows.map(titleOf),cash:q.cash,card:q.card,total:q.total,totalCard:q.totalCard,n:s.n,care:s.care,cardio:s.cardio,follow:s.follow,visit:!!s.visit&&q.h.type!=="N",scar:!!s.scar,routine:!!s.routine,urgent:!!s.urgent,implant:q.rows.some(r=>r.fees&&r.fees[6]>0),anest:q.rows.some(r=>r.fees&&r.fees[4]>0),hospital:q.h.name,detail:q.h.desc,amount:q.h.value,none:q.h.type==="N"};
}


const methods={pix:"Pix antecipado sem juros",vista:"À vista",card:"Cartão em 12 vezes",decidir:"A combinar"};
const ruleLabels={signal:"Sinal",change:"Remarcação",cancel:"Cancelamento",refund:"Devolução"};

function validFuture(d,now=today()){
 return typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>now&&d.slice(0,4)<"9999"&&Number.isFinite(Date.parse(d))&&plusDays(d,0)===d;
}
function validateResponse(data,now=today()){
 if(!Object.prototype.hasOwnProperty.call(methods,data.method))return "Escolha como prefere pagar a equipe.";
 if(!Array.isArray(data.dates)||data.dates.some(d=>!validFuture(d,now)))return "Escolha datas futuras válidas.";
 if(data.dates.length>3||new Set(data.dates).size!==data.dates.length)return "Use até três datas diferentes.";
 return "";
}
function validateReview(p,v,now=today()){
 if(!v||v.version!==p.number||p.until<now)return "Solicite uma nova versão à LIV.";
 if(!validFuture(v.date,now))return "Confira a data prevista com a LIV. É preciso indicar uma data futura.";
 if(!["vista","pix","card"].includes(v.method))return "Defina a forma de pagamento.";
 if(v.terms?.signal!==p.terms.signal)return "O sinal deve corresponder à modalidade escolhida.";
 for(const [k,t] of Object.entries(ruleLabels)){
  const val=v.terms?.[k];
  if(typeof val!=="string"||!val.trim()||val.length>220)return "Confira o campo “"+t+"”.";
 }
 return "";
}
function unavailable(p,flow){
 if(flow.accepted)return "";
 if(p.until<today())return "Esta proposta venceu. Peça à LIV uma versão atualizada.";
 if(flow.review)return !flow.interest?"Solicite uma nova versão à equipe.":validateReview(p,flow.review);
 return "";
}
function checkStep(p,flow,step,data){
 const error=unavailable(p,flow);
 if(error)return error;
 if(flow.accepted||data.version!==p.number)return "Esta versão está encerrada.";
 if(step==="interest")return flow.interest?"Preferências já registradas.":validateResponse(data);
 if(step!=="accepted"||!flow.interest||!flow.review)return "Aguarde a conferência da LIV antes de confirmar.";
 if(!data.financial||!data.aware)return "Confirme os dois itens para continuar.";
 if(data.date!==flow.review.date||data.method!==flow.review.method||data.amount!==(data.method==="card"?p.card:p.cash))return "Confira a versão da proposta antes de confirmar.";
 return "";
}

function verify(s){
 const fail=()=>{throw Error("Confira os campos da calculadora.")};
 if(!s||!Array.isArray(s.lines)||!s.lines.length||s.lines.length>20||s.who!==0||typeof s.note!=="string"||s.note.length>165)fail();
 if(!["none","pix","full"].includes(s.depositMode)||typeof s.holder!=="string")fail();
 for(const k of ["checked","care","cardio","visit","follow","scar","routine","urgent"])if(typeof s[k]!=="boolean")fail();
 const h=s.h;
 if(!h||!Object.prototype.hasOwnProperty.call(hospNames,h.type)||!Array.isArray(h.packs)||h.packs.length>10||h.packs.some(i=>!Number.isInteger(i)||i<0))fail();
 if(typeof h.manual!=="string"||typeof h.institution!=="string"||h.institution.length>100||typeof h.agree!=="boolean"||typeof h.special!=="boolean")fail();
 if(!h.manual&&((h.type==="OC"&&day>"2026-12-31")||(h.type==="SR"&&day>"2027-04-01")))throw Error("Tabela hospitalar vencida. Informe uma cotação atual.");
 for(const l of s.lines){
  if(!l||!Object.prototype.hasOwnProperty.call(itemById,l.id)||typeof l.id!=="string"||!Number.isSafeInteger(l.qty)||l.qty<1||l.qty>(itemById[l.id].unit?20:1))fail();
  if(!l.delta||typeof l.delta!=="object"||Array.isArray(l.delta))fail();
  for(const k of Object.keys(l.delta))if(!["1","2","4"].includes(k)||!itemById[l.id].fees||k==="2"&&l.id[0]!=="C"||typeof l.delta[k]!=="string"||l.delta[k].length>13)fail();
 }
 const result=quote(s);
 if(result.errors.length)throw Error(result.errors[0]);
 if(!Number.isSafeInteger(result.cash)||result.cash<=0||!Number.isSafeInteger(result.total))fail();
 return result;
}
return {itemById,catNames,roles,combinations,exclusive,initialLine,hospitalState,sample,sum,halfUp,cents,real,pct,asInput,readMoney,split,hospital,quote,today,plusDays,br,titleOf,patientItems,applicableTerms,publicQuote,verify,validateResponse,validFuture,validateReview,checkStep};
}
