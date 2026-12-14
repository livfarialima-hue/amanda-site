// Nos pedidos privados, primeiro verificar escopo e escutar a queixa.
// A faixa só vira rascunho depois de revisão explícita. Nunca envia WhatsApp.
function livReferencia_(text,context,catalog,refs,day){
 const t=String(text||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
 const problem=why=>({hold:why});
 const intro="Posso ajudar com uma referência para você se planejar. O que mais incomoda você nessa região?";
 if(!/\b(precos?|valores?|valor|faixa|cust[ao]|media|quanto (fica|sai|seria|e|cobram)|estimativa)\b/.test(t))return problem("Aguarde um pedido de valor da cirurgia.");
 if(/\+|\b(revis\w*|secundari\w*|menor|crianca|adolescente|anos|urg\w*|complic\w*|sang\w*|febre|dor|pos\s*-?\s*op\w*|refaz\w*|refiz|retocar|retoque|corrigir|associ\w*|combin\w*|ja operei|operei|ja fiz|outro medico|reparador\w*|gravida|trombose|diabetes|nao quero|nao mande|nao envie|nao me|fornecedor|marketing|proposta comercial|anuncio|parceria|curso|orcam\w*|descont\w*|promoc\w*|convenio|consulta|avaliacao|cartao|parcela\w*|reembolso|laser|retirada|troca|explante|enxerto|gordura no gluteo|cirurgias|bariatr\w*)\b/.test(t))return problem("Confira o contexto com a equipe antes de falar em valores.");
 if(/\b(infant\w*|beb[eê]s?|pediatr\w*|adolescent\w*|filh[oa]s?|menin[oa]s?|net[oa]s?|adulta? e crianca|anos?|meses?|infecc\w*|inflama\w*|inflamad\w*|pus|ferid\w*|abriu|pontos?|coagul\w*|necros\w*|hemorrag\w*|hematoma\w*|edema|inch\w*|reaca\w*|sintom\w*|desma\w*|falta de ar|dificuldade|respira\w*|dren\w*|secre\w*|cicatriz\w*|vomit\w*|doendo|doer|dores|hospitaliz\w*|medica\w*|remedio\w*|exame\w*|contraindic\w*|reoper\w*|remoc\w*|retoc\w*|correc\w*|retorn\w*|ja (fui|fiz|passei|tenho|operei)|operad\w*|operou|depois|apos|segunda (cirurgia|vez)|resultado|deu errado|refeita|reconstr\w*|queimadura|acidente|urgencia|emergencia|cancer|tumor|outra cirurgia|mastectomia|assimetr\w*|gestante|amament\w*|risco|doenca|congenit\w*|sindrome|tabag\w*|diabet\w*|hiperten\w*|lipoenxertia|enxertia|tecnica especial|macrotia|queloide|septoplastia|desvio|trauma|colocar e tirar)\b|\d|[+\/@]|https?:|r\$|\bnao\b/.test(t))return problem("A mensagem pede análise da equipe. Em questão clínica, encaminhe à Dra. Amanda antes de falar em preços.");
 const rules=[
 [/blefaro|palpebra/,"S4 S5","cirurgia das pálpebras"],
 [/abdominoplastia|dermolipectomia abdominal/,"S6","abdominoplastia"],
 [/braquioplastia|lifting de braco/,"S8","braquioplastia"],
 [/cruroplastia|lifting de coxa/,"S9","lifting de coxas"],
 [/ginecomastia/,"S11 S12","ginecomastia"],
 [/protese (?:de mama|mamaria)|mamoplastia de aumento|silicone (?:nas? mamas?|nos? seios?)/,"S13","prótese de mama"],
 [/\blipo(?:aspiracao)?\b/,"S14","lipoaspiração"],
 [/lobuloplastia/,"S16","lobuloplastia"],
 [/mamoplastia redutora|reducao de mama|mastopexia/,"S17","cirurgia das mamas sem prótese"],
 [/ninfoplastia/,"S19","ninfoplastia em hospital"],
 [/otoplastia|orelha(?:s)? de abano/,"S21 S22","otoplastia"],
 [/rinoplastia/,"S23","rinoplastia"],
 [/mini[- ]?lifting/,"S25","minilifting facial isolado"],
 [/cervicoplastia|lifting (?:de pescoco|cervical)/,"S26","cervicoplastia"],
 [/lifting (?:facial|de rosto|cervicofacial)|ritidoplastia|deep plane/,"S27 S28","lifting facial"]
 ];
 if(/\b(inferior|inferiores)\b/.test(t)&&!/\bsuperior(?:es)?\b/.test(t))return problem("Confirme o procedimento individualmente.");
 if(/\b(papada|submentoniana|lipo cervical|tamanho|diminuir (?:a |as )?orelha|nariz torto|transconjuntival|cantopexia|ptose|lip lift|360|hd|rinosepto)\b/.test(t))return problem("A técnica ou a área precisa de confirmação individual.");
 let hits=rules.filter(v=>v[0].test(t));
 if(/mini[- ]?lifting/.test(t))hits=hits.filter(v=>v[1]!=="S27 S28");
 if(/mastopexia com protese/.test(t))hits=[...hits.filter(h=>!/^S1[37]$/.test(h[1])),[null,"S18","mastopexia com prótese"]];
 if(hits.length!==1||/\b(e|com|mais|junto) (?!a dra|a amanda|sem protese|protese|inferior|superior|anestesia (?:local|geral)|tecnologia|menos|qual|quanto|como|onde|cartao|tempo|pagamento)/.test(t))return problem("Confirme qual procedimento está em discussão. Não some faixas nem presuma a técnica.");
 let ids=hits[0][1].split(" "),name=hits[0][2];
 if(ids.includes("S4")&&/superior/.test(t)){ids=/inferior/.test(t)?["S4"]:["S5"];name=ids[0]==="S5"?"blefaroplastia superior":"blefaroplastia superior e inferior"}
 if(ids.includes("S14")&&/tecnologia/.test(t)){ids=["S15"];name="lipoaspiração com tecnologia"}
 if(ids.includes("S21")&&/local|geral/.test(t)){
  if(/local/.test(t)&&/geral/.test(t))return problem("Confirme a modalidade com a equipe.");
  ids=[/local/.test(t)?"S22":"S21"];
 }
 if(!context)return {intro,name};
 const examples=[];
 for(const id of ids){
  const item=catalog.find(a=>a.id===id);
  if(!item?.fees||!Number.isSafeInteger(item.base)||item.base<1)return problem("Verifique a tabela.");
  for(const [key,until] of [["SR","2027-04-01"],["OC","2026-12-31"]]){
   if(day>until)continue;
   for(const [title,value,list] of refs[key]||[]){
    if(!list.split(" ").includes(id)||!Number.isFinite(value)||value<=0||/lipoescultura/i.test(title))continue;
    if(id==="S4"&&/local e sedação/.test(title))continue;
    if(id==="S5"&&/geral/.test(title))continue;
    examples.push({label:item.name+" · "+(key==="SR"?"Santa Rita":"Oswaldo Cruz")+" · "+title,total:item.base+Math.round(value*100)});
   }
  }
 }
 const unique=[...new Set(examples.map(x=>x.total))].sort((a,b)=>a-b);
 if(unique.length<2)return problem("Sem duas estimativas hospitalares vigentes e compatíveis. Confira o pacote individualmente.");
 const low=Math.floor(unique[0]/10000)*100,high=Math.ceil(unique[unique.length-1]/10000)*100;
 const money=n=>"R$ "+n.toLocaleString("pt-BR");
 return {intro,name,examples,low,high,reply:"Para "+name+", uma referência de planejamento fica entre "+money(low)+" e "+money(high)+", somando equipe e estimativa do hospital. O hospital cobra a parte dele diretamente.\n\nA Dra. Amanda vai entender o que mais incomoda você e avaliar quais opções podem ajudar no seu caso. A indicação e o valor individual dependem dessa avaliação. A técnica, a anestesia, os materiais e o hospital podem mudar o total, inclusive para fora dessa faixa.\n\nSe quiser, posso explicar como funciona a consulta com ela."};
}
function livRecentRequests_(ss){
 const sh=ss.getSheetByName("_WHATSAPP_MENSAGENS");if(!sh)return [];
 const table=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0];
 const required=["Opportunity ID","Profissional","Telefone","Direção","Data e hora","Texto"];
 if(required.some(x=>table.indexOf(x)<0||table.lastIndexOf(x)!==table.indexOf(x)))return [];
 const end=sh.getLastRow(),start=Math.max(2,end-499),by=new Map();
 if(end<start)return [];
 const rows=sh.getRange(start,1,end-start+1,table.length).getValues();
 const auth=linhasAuditoriaAmanda_(ss,"_CRM_OPORTUNIDADES",["Opportunity ID","Telefone (E.164)","Profissional","Estado"]);
 const cutoff=Date.now()-24*3600000;
 for(const r of rows){
  const [oid,professional,number,dir,at,body]=required.map(k=>r[table.indexOf(k)]);
  const tel=livTel_(number);
  if(!tel||!oid||professional!=="amanda"||!(at instanceof Date)||+at<cutoff||+at>Date.now())continue;
  const entry=by.get(oid)||{tel,turns:[]};if(tel!==entry.tel)entry.bad=true;
  entry.turns.push({dir,at:+at,text:String(body||"")});by.set(oid,entry);
 }
 const out=[];
 for(const [oid,entry] of by){
  const history=entry.turns.sort((a,b)=>a.at-b.at),last=history[history.length-1];
  if(entry.bad||last.dir!=="IN"||!last.text||history.some(x=>x.dir==="OUT"&&/R\$|\bmil\b/.test(x.text)))continue;
  const found=auth.filter(x=>x.Profissional==="amanda"&&x.Estado==="open"&&livTel_(x["Telefone (E.164)"])===entry.tel);
  if(found.length!==1||found[0]["Opportunity ID"]!==oid)continue;
  const text=history.filter(x=>x.dir==="IN").slice(-4).map(x=>x.text).join(" ");
  const pref=obterPreferenciasContatoLeads_(ss,entry.tel);
  if(!pref.found||pref.neverFollowUp||pref.neverBotReply||pref.suspendAutomaticFollowUp)continue;
  const result=livReferencia_(text,false,[],{},livDay_());
  if(result.name)out.push({end:entry.tel.slice(-4),text:text.slice(0,450),name:result.name});
 }
 return out.slice(-10);
}
