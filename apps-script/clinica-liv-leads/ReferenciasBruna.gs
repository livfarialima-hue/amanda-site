// Referências privadas para revisão. Não há envio nem definição de conduta.
function livIntencao_(text){
 const normalize=x=>String(x||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim();
 const lines=normalize(text).split(/\n+/).map(x=>x.trim()).filter(Boolean);
 const price=/\b(precos?|valores?|valor|faixa|cust[ao]|custaria|custos?|media|quanto (?:fica|custa|sai|e|seria|cobram|cobra|pago|gasto|gastaria|pagaria|do hospital|da internacao)|(?:fica|sai|custa|pago) quanto|estimativa|nocao de valor|investimento)\b/;
 // A menção ao local ou a dúvida sobre inclusão não pedem uma estimativa.
 function intent(line){
  const clean=line.replace(/\b(?:hospital(?:ar|ares)?|hospitais|internacao|centro cirurgico|santa rita|sirio(?:[- ]libanes)?)\b/g,"hospital")
   .replace(/\b(?:parte|despesas?|custos?|taxas?|valores?|valor|precos?) (?:d[oa]s? )?hospital\b/g,"custo hospital")
   .replace(/\s+/g," ");
  const asked=price.test(line)&&!/\b(?:tempo|duracao|demora|recuperacao)\b/.test(line)||/\b(?:precos?|valor(?:es)?|custos?|custa|faixa)\b/.test(line)||/\b(?:taxa|despesa)s? (?:d[oa] )?hospita/.test(line);
  const basic={asked,team:true,hosp:false};
  if(!/\bhospital\b/.test(clean)||/\b(?:sem|fora|excluindo|tirando|exceto|descontando|nao inclui(?:ndo)?|nao quero) (?:[oa]s? )?(?:custo )?hospital|\bso (?:a |da )?(?:equipe|parte medica)|\bnao (?:sei|escolhi|decidi|defini) (?:ainda )?(?:(?:o|qual) )?hospital\b/.test(clean))return basic;
  if(/\b(inclui|inclus[oa]s?|incluid[oa]s?|separad[oa]|qual (?:e )?o hospital|onde|aceita|atende|opera|escolhi|escolher|prefiro|decidi|vou fazer)\b/.test(clean)&&!/\bcusto hospital\b/.test(clean))return basic;
  const extra=/^(?:e |e quanto (?:a|ao) )?(?:[nd]?[oa]s? )?(?:custo )?hospital(?: e (?:[nd]?[oa] )?hospital)?\s*[?.!]*$/.test(clean)&&(/^(?:e |[nd][oa] |custo )/.test(clean)||/\?/.test(clean));
  const together=/\b(?:com|incluindo|somando|mais) (?:[oa]s? )?(?:custo )?hospital\b/.test(clean)||
   /\b(?:e|e tambem) (?:d?[oa]s? )?(?:custo )?hospital\b/.test(clean)&&!/(^e |\b(?:qual|quanto|como|que) e )/.test(clean);
  const direct=/\bcusto hospital\b|\b(?:faixa|estimativa|quanto(?: (?:fica|custa|sai|seria|e|cobr\w*|gasto|pago|gastaria|pagaria))?) (?:so )?(?:com )?(?:[nd]?[ao]s? |de )?(?:custo )?hospital\b|\bhospital\b.{0,18}\b(?:quanto|valores?|valor|custa|fica|cobra|preco|sai|estimativa)\b/.test(clean);
  if(!(extra||asked&&(together||direct||/\bno (?:santa rita|sirio(?:[- ]libanes)?)\s*[?.!]*$/.test(line))))return basic;
  const team=asked&&(together||/\b(equipe|honorarios|medicos|ambos|os dois)\b/.test(line))&&!/\b(?:so|apenas) (?:d?[oa] )?(?:custo )?hospital\b/.test(clean);
  return {asked:true,hosp:true,team};
 }
 const focus=lines.slice().reverse().map(intent).find(x=>x.asked);
 return {t:lines.join(" "),requested:!!focus,hosp:!!focus?.hosp,team:!!focus?.team};
}
function livReferencia_(text,context,catalog,refs,day){
 const {t,requested,hosp,team}=livIntencao_(text);
 const problem=why=>({hold:why});
 if(!requested)return problem("Aguarde um pedido de valor da cirurgia.");
 const safeText=t.replace(/\bnao (?:sei|escolhi|decidi|defini) (?:ainda )?(?:(?:o|qual) )?hospital\b/g,"").replace(/\bnao (?:precisa |quero )?(?:incluir |inclui )?(?:o )?hospital\b/g,"");
 if(/\+|\b(revis\w*|secundari\w*|menor|crianca|adolescente|anos|urg\w*|complic\w*|sang\w*|febre|dor|pos\s*-?\s*op\w*|refaz\w*|refiz|retocar|retoque|corrigir|associ\w*|combin\w*|ja operei|operei|ja fiz|outro medico|reparador\w*|gravida|trombose|diabetes|nao quero|nao mande|nao envie|nao me|fornecedor|marketing|proposta comercial|anuncio|parceria|curso|orcam\w*|descont\w*|promoc\w*|convenio|consulta|avaliacao|cartao|parcela\w*|reembolso|laser|retirada|troca|explante|enxerto|gordura no gluteo|cirurgias|bariatr\w*)\b/.test(safeText))return problem("Confira o contexto com a equipe antes de falar em valores.");
 if(/\b(infant\w*|beb[eê]s?|pediatr\w*|adolescent\w*|filh[oa]s?|menin[oa]s?|net[oa]s?|adulta? e crianca|anos?|meses?|infecc\w*|inflama\w*|inflamad\w*|pus|ferid\w*|abriu|pontos?|coagul\w*|necros\w*|hemorrag\w*|hematoma\w*|edema|inch\w*|reaca\w*|sintom\w*|desma\w*|falta de ar|dificuldade|respira\w*|dren\w*|secre\w*|cicatriz\w*|vomit\w*|doendo|doer|dores|hospitaliz\w*|medica\w*|remedio\w*|exame\w*|contraindic\w*|reoper\w*|remoc\w*|retoc\w*|correc\w*|retorn\w*|ja (fui|fiz|passei|tenho|operei)|operad\w*|operou|depois|apos|segunda (cirurgia|vez)|resultado|deu errado|refeita|reconstr\w*|queimadura|acidente|urgencia|emergencia|cancer|tumor|outra cirurgia|mastectomia|assimetr\w*|gestante|amament\w*|risco|doenca|congenit\w*|sindrome|tabag\w*|diabet\w*|hiperten\w*|lipoenxertia|enxertia|tecnica especial|macrotia|queloide|septoplastia|desvio|trauma|colocar e tirar)\b|\d|[+\/@]|https?:|r\$|\bnao\b/.test(safeText))return problem("A mensagem pede análise da equipe. Em questão clínica, encaminhe à Dra. Amanda antes de falar em preços.");
 const rules=[
 [/blefaro|palpebra/,"S4 S5","cirurgia das pálpebras","O que mais incomoda você, a parte de cima das pálpebras, a de baixo ou as duas?"],
 [/abdominoplastia|dermolipectomia (?:abdominal|de abdome)/,"S6 S7","abdominoplastia","O que mais incomoda você na região do abdome?"],
 [/braquioplastia|lifting (?:de|dos) braco|dermolipectomia de braco/,"S8","lifting de braços"],
 [/cruroplastia|lifting (?:de|das) coxa|dermolipectomia de coxa/,"S9","lifting de coxas"],
 [/\b(?:exerese|remover|tirar) (?:de |uma |a )?(?:pinta|nevo)\b/,"S10","retirada de uma pinta com anestesia local"],
 [/ginecomastia/,"S11 S12","ginecomastia"],
 [/protese (?:de mama|nas? mamas?|nos? seios?|mamaria)|mamoplastia de aumento|(?:colocar|por) (?:uma )?(?:protese|silicone)|silicone (?:nas? mamas?|nos? seios?)/,"S13","aumento das mamas com prótese"],
 [/\blipo(?:aspiracao)?\b/,"S14 S15","lipoaspiração","Que região você gostaria de tratar?"],
 [/lobuloplastia/,"S16","lobuloplastia"],
 [/mamoplastia (?:redutora|de reducao|com protese|sem protese)|reducao (?:de|das) mama|mastopexia/,"S17 S18","mastopexia","Você quer levantar as mamas, mudar o volume ou as duas coisas?"],
 [/ninfoplastia/,"S19 S20","ninfoplastia"],
 [/otoplastia|(?:plastica|cirurgia plastica) (?:nas?|das?) orelhas?|orelha(?:s)? de abano/,"S21 S22","otoplastia","O que mais incomoda você nas orelhas?"],
 [/\brino(?:plastia)?\b|(?:plastica|cirurgia plastica) (?:no|do|de) nariz/,"S23","rinoplastia","O que você gostaria de mudar no nariz?"],
 [/mini[- ]?lifting/,"S24 S25","minilifting facial"],
 [/cervicoplastia|lifting (?:de pescoco|do pescoco|cervical)/,"S26","cervicoplastia"],
 [/lifting (?:facial|de rosto|do rosto|cervicofacial)|ritidoplastia|deep plane/,"S27 S28 S29","lifting facial","Qual região do rosto mais incomoda você?"]
 ];
 if(/\b(bichectomia|mentoplastia|frontoplastia|gluteoplastia|lipofilling|lipedema|otofacial|otoplastia fechada|preenchimento|botox|hernia|diastase|papada|submentoniana|lipo cervical|tamanho|diminuir (?:a |as )?orelha|nariz torto|transconjuntival|cantopexia|ptose|lip lift|360|hd|rinosepto|unilateral|uma orelha|lipoescultura|rinomodelacao|enxert\w*|deep neck sem|endoscop\w*)\b/.test(t))return problem("A técnica ou a área precisa de confirmação individual.");
 let hits=rules.filter(v=>v[0].test(t));
 if(/mini[- ]?lifting/.test(t))hits=hits.filter(v=>!v[1].startsWith("S27"));
 if(/(?:mastopexia|mamoplastia) com (?:protese|silicone)/.test(t))hits=hits.filter(v=>v[1]!=="S13");
 if(!hits.length){
  let intro="Para eu te passar uma referência que faça sentido, qual cirurgia ou região você tem em mente?";
  if(/mamas?|seios?|peito|mamoplastia|silicone/.test(t))intro="Você pensa em aumentar, reduzir ou levantar as mamas? Se ainda não souber, me conta o que mais incomoda você.";
  else if(/barriga|abdome|abdominal/.test(t))intro="O que mais incomoda você na barriga? Se já tiver alguma cirurgia em mente, me conta qual.";
  else if(/olhos|olheiras/.test(t))intro="O que mais incomoda você na região dos olhos?";
  else if(/rosto|face|facial/.test(t))intro="Que parte do rosto você gostaria de tratar e o que mais incomoda você?";
  else if(/nariz|orelhas?|bracos?|coxas?/.test(t))intro="O que você gostaria de mudar nessa região? Já tem alguma cirurgia em mente?";
  return {ask:true,intro,name:"Procedimento a confirmar"};
 }
 const combinations=t.replace(/\b(?:quanto|como|qual|meu interesse|minha duvida|meu caso|o que me incomoda|o que eu quero) e /g," ");
 const mixed=/\b(?:e|com|mais|alem d[aeo]) (?:uma? |a |[oa]s? )?(?:\w+(?:plastia|ectomia|pexia|lifting)|enxert\w*|implante|reconstrucao|remover|arrumar|tirar|operar|corrigir|outr[ao]|tratamento|procedimento|cirurgia)\b/.test(combinations);
 if(hits.length!==1||mixed||/\b(junto|tambem quero|aproveitar para|e outra|duas regioes|com outra|mais uma|mais um|e (?:uma |um )?(?:botox|preenchimento|flanco|abdome|mama|protese|umbigo|nariz|orelhas?|palpebras?|lifting|reducao|abdominoplastia|laser))\b/.test(combinations))return problem("Confirme qual procedimento está em discussão. Não some faixas nem presuma a técnica.");
 let ids=hits[0][1].split(" "),name=hits[0][2],question=hits[0][3]||"O que mais incomoda você nessa região?";
 if(ids.includes("S4")){
  const up=/\b(superior(?:es)?|(?:de |em )?cima)\b/.test(t),down=/\b(inferior(?:es)?|(?:de |em )?baixo)\b/.test(t);
  if(down&&!up||/\b(s[o] (?:a |as )?inferior|apenas (?:a |as )?inferior)\b/.test(t))return problem("Confira com a equipe a pálpebra inferior isolada. A tabela não traz honorários completos para essa opção.");
  if(up||/\bas duas (?:partes|regioes)\b/.test(t)){ids=[up&&!down?"S5":"S4"];name=ids[0]==="S5"?"blefaroplastia superior":"blefaroplastia superior e inferior";question="O que mais incomoda você nas pálpebras?"}
 }
 if(ids.includes("S6")&&/\b(simples|complexa)\b/.test(t))ids=[/\bcomplexa\b/.test(t)?"S7":"S6"];
 if(ids.includes("S11")&&/\b(simples|complexa)\b/.test(t))ids=[/\bcomplexa\b/.test(t)?"S12":"S11"];
 if(ids.includes("S14")&&/\btecnologia\b/.test(t)){
  if(!/\b(com|sem) tecnologia\b/.test(t))return problem("Confira se a técnica foi especificada.");
  ids=[/\bsem tecnologia\b/.test(t)?"S14":"S15"];name+=ids[0]==="S15"?" com tecnologia":" sem tecnologia";
 }
 if(ids.includes("S17")){
  const reduction=/reducao|redutora/.test(t),yes=/\bcom (?:protese|silicone)/.test(t),no=/\bsem (?:protese|silicone)/.test(t);
  if(yes&&no||reduction&&yes)return problem("Confirme a cirurgia das mamas com a equipe.");
  if(/mamoplastia/.test(t))name="mamoplastia";
  if(reduction){ids=["S17"];name="mamoplastia redutora sem prótese";question="O que mais incomoda você hoje em relação ao volume das mamas?"}
  else if(yes||no){ids=[yes?"S18":"S17"];name+=yes?" com prótese":" sem prótese"}
 }
 // Preferência por anestesia ou ambiente não seleciona uma linha de honorários.
 // A indicação da Dra. Amanda é registrada somente na calculadora após a avaliação.
 const medicalChoice=ids.includes("S21")||ids.includes("S19");
 const askAnesthesia=medicalChoice||/\banestes\w*|\bsedacao\b/.test(t);
 if(ids.includes("S24")&&/isolado/.test(t))ids=["S25"];
 if(ids.includes("S27")&&/deep plane|deep neck|extenso|cervicofacial/.test(t)){
  ids=/deep neck/.test(t)?["S29"]:/deep plane/.test(t)?["S28","S29"]:/extenso/.test(t)?["S28"]:["S27"];
  name=/deep neck/.test(t)?"lifting deep plane com deep neck":/deep plane/.test(t)?"lifting deep plane":/extenso/.test(t)?"lifting extenso":"lifting cervicofacial";
 }
 const guidance=medicalChoice?"Mantenha a faixa completa. A Dra. Amanda define o plano de anestesia após a avaliação. Não peça que a pessoa escolha.":"";
 const scope=hosp?(team?"Equipe e hospital em separado":"Só hospital"):"Só equipe";
 const intro=hosp?"Posso conferir a estimativa do hospital para "+name+". O pagamento é feito diretamente à instituição.":"Posso te passar uma referência para "+name+". "+question;
 if(!context)return {intro,name,scope,ids,warning:guidance};
 const money=n=>"R$ "+n.toLocaleString("pt-BR");
 function band(samples){
  const values=samples.map(e=>e.total);
  const a=Math.min(...values),b=Math.max(...values);
  const low=(a===b?Math.round(a/10000):Math.floor(a/10000))*100;
  const high=(a===b?low:Math.ceil(b/10000)*100);
  return {low,high,words:low===high?"em torno de "+money(low):"entre "+money(low)+" e "+money(high)};
 }
 const examples=[],parts=[];
 let bandTeam=null,warning="";
 if(team){
  for(const id of ids){
   const item=catalog.find(a=>a.id===id);
   if(!item?.fees||!Number.isSafeInteger(item.base)||item.base<1)return problem("Verifique os honorários completos da equipe na tabela.");
   examples.push({label:item.name,total:item.base});
  }
  bandTeam=band(examples);
  parts.push("Para "+name+", os honorários da equipe ficam "+bandTeam.words+". O hospital é pago à parte, diretamente à instituição.");
 }
 if(hosp){
  const hospitals=[];
  for(const [key,label] of [["SR","Santa Rita"],["SL","Sírio-Libanês"]]){
   if(!day||day<"2026-12-14"||key==="SR"&&day>"2027-04-01")continue;
   const rows=[];
   for(const [title,value,list] of refs?.[key]||[]){
    if(!Number.isFinite(value)||value<=0||/lipoescultura/i.test(title))continue;
    const ok=ids.some(id=>String(list).split(" ").includes(id)&&
     !(key==="SL"&&id==="S4"&&/\blocal\b/i.test(title))&&!(key==="SL"&&id==="S5"&&/\bgeral\b/i.test(title)));
    if(!ok)continue;
    rows.push({label:label+" · "+title,total:Math.round(value*100)});
   }
   if(rows.length){hospitals.push({label,...band(rows)});examples.push(...rows)}
  }
  const missing=["Santa Rita","Sírio-Libanês"].filter(label=>!hospitals.some(x=>x.label===label));
  if(missing.length)warning="Sem pacote confirmado para esta opção no "+missing.join(" ou no ")+". Solicite cotação antes de informar esse valor.";
  if(!hospitals.length&&!team)return problem(warning);
  if(hospitals.length){
   const amounts=hospitals.map(h=>h.words+" no "+h.label).join(" e ");
   const inHospital=ids.includes("S19");
   parts.push((team?(inHospital?"Se houver indicação de cirurgia em hospital, a parte hospitalar fica ":"A parte hospitalar fica "):"Para "+(inHospital?"ninfoplastia em ambiente hospitalar":name)+", a estimativa só do hospital fica ")+amounts+". "+(team?"":"Esse valor é pago diretamente ao hospital e não inclui os honorários da equipe. ")+"A cotação final depende do tempo de sala, da internação e dos materiais."+(missing.length?" Para o "+missing[0]+", precisamos consultar o hospital.":""));
  }else parts.push("Para estimar a parte hospitalar nesse caso, precisamos consultar o hospital.");
 }
 if(team){
  const next=askAnesthesia?"Na consulta, a Dra. Amanda vai ouvir o que mais incomoda você e avaliar as opções para o seu caso. É ela quem define o plano de anestesia. Só depois dessa avaliação a equipe prepara o orçamento.":"A indicação depende do que mais incomoda você e da avaliação da Dra. Amanda. Na consulta, vocês conversam sobre as opções e a equipe prepara seu orçamento.";
  parts.push(next+"\n\nQuer que eu te explique como funciona a consulta?");
 }else if(askAnesthesia)parts.push("A Dra. Amanda define o plano de anestesia após a avaliação.");
 warning=[guidance,warning].filter(Boolean).join(" ");
 return {intro,name,scope,ids,examples,warning,low:bandTeam?.low,high:bandTeam?.high,reply:parts.join("\n\n")};
}function livRecentRequests_(ss){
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
  if(entry.bad||last.dir!=="IN"||!last.text)continue;
  const priced=history.filter(x=>x.dir==="OUT"&&/R\$|\bmil\b/i.test(x.text));
  const prior=priced[priced.length-1];
  if(prior){
   // Só retoma após uma faixa identificável da equipe e um novo pedido hospitalar.
   const teamOnly=priced.length===1&&/\bhonor[aá]rios da equipe\b/i.test(prior.text)&&/hospital [ée]+ pago [àa] parte/i.test(prior.text)&&!/(?:hospital|santa rita|s[ií]rio).{0,40}(?:R\$|\bmil\b)/i.test(prior.text);
   const follow=livIntencao_(last.text);
   if(!teamOnly||!follow.hosp||follow.team)continue;
  }
  const found=auth.filter(x=>x.Profissional==="amanda"&&x.Estado==="open"&&livTel_(x["Telefone (E.164)"])===entry.tel);
  if(found.length!==1||found[0]["Opportunity ID"]!==oid)continue;
  const text=history.filter(x=>x.dir==="IN").slice(-6).map(x=>x.text).join("\n");
  if(text.length>600)continue;
  const pref=obterPreferenciasContatoLeads_(ss,entry.tel);
  if(!pref.found||pref.neverFollowUp||pref.neverBotReply||pref.suspendAutomaticFollowUp)continue;
  const result=livReferencia_(text,false,[],{},livDay_());
  if(result.name&&!result.ask&&(!prior||result.scope==="Só hospital"))out.push({end:entry.tel.slice(-4),text,name:result.name+" · "+result.scope});
 }
 return out.slice(-10);
}
