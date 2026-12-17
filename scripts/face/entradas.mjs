// Only these legacy routes receive a new opening. Leave the clinical sections,
// gallery builder, campaign parameters and the original sources intact.
const neck = "lifting-cervical";
const chin = "lipo-de-papada";
const budget = "conteudos/quanto-custa-lifting-cervical-sao-paulo";
const consult = "conteudos/consulta-cirurgia-plastica";
const compare = "conteudos/papada-contorno-cervical";
const prep = "conteudos/seguranca-cirurgia-plastica";
const adult = "otoplastia-adulto";
const child = "otoplastia-infantil";
const faceBudget = "conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo";
const implant = "conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo";
const tummy = "conteudos/lipoaspiracao-ou-abdominoplastia";
const breast = "conteudos/mastopexia-com-ou-sem-protese";
const scar = "conteudos/cuidados-cicatrizacao-cirurgia";
const supporting = new Set(["abdominoplastia", "lipoaspiracao", "mamoplastia-redutora", "mastopexia",
  "protese-de-mama", "mastopexia-com-protese", "conteudos", tummy, breast, scar]);
const pages = new Set([...supporting, faceBudget, neck, chin, budget, consult, compare, prep, adult, child]);

function replaceOnce(html, pattern, next) {
  const match = html.match(pattern);
  if (!match || html.indexOf(match[0]) !== html.lastIndexOf(match[0])) {
    throw Error("Abertura ausente ou ambígua no pacote da Amanda: " + pattern);
  }
  return html.replace(pattern, next);
}

// Use the clinic's verified destination and the same fallback instruction as
// the corresponding fixed intent in conversion-tracking.js. Never copy query data.
function contact(procedure, intent, label, message, where = "page", classes = "am-primary") {
  const reference = procedure === adult ? "OT01" : procedure === child ? "OT02" : procedure;
  const text = encodeURIComponent(message + "\n\nRef. " + reference);
  return `<a class="${classes}" data-track="whatsapp" data-procedure="${procedure}" data-prefill-intent="${intent}" data-cta-location="${where}" href="https://wa.me/5511961957144?text=${text}" rel="noopener" target="_blank">${label}</a>`;
}
const price = '<p class="am-fee"><span>Consulta com a Dra. Amanda</span><b>R$ 500</b></p>';
const portrait = `<figure class="am-portrait">
  <img src="/campanhas/assets/amanda-profissional-hero.webp" width="1200" height="1020" alt="Dra. Amanda Schroeder" fetchpriority="high" decoding="async">
  <figcaption><strong>Dra. Amanda Schroeder</strong><span><b>Unicamp</b> · Residência em Cirurgia Plástica</span><span>Médica · CRM-SP 191605<br>Cirurgia Plástica · RQE 110472</span></figcaption>
</figure>`;

function procedure(page, html) {
  const cervical = page === neck;
  const name = cervical ? "Lifting cervical" : "Lipo de papada";
  const topic = cervical ? "cervicoplastia (lifting cervical)" : "lipo de papada";
  const title = cervical ? "O que muda no pescoço?" : "Lipo ou lifting?";
  const intro = cervical
    ? "Quando a pele do pescoço fica mais solta, uma dúvida comum é se dá para operar só essa região. A Dra. Amanda examina o pescoço e a linha da mandíbula e explica quando indicaria a cervicoplastia."
    : "A lipo retira gordura abaixo do queixo. Se também houver pele solta, vale perguntar na consulta como ficaria o contorno do pescoço só com a lipo.";
  const ask = contact(page, "procedure_question", "Tirar uma dúvida", `Olá! Gostaria de tirar uma dúvida com a equipe da Dra. Amanda sobre ${topic}.`);
  const times = contact(page, "procedure_times", "Pedir horários", `Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda sobre ${topic}.`, "hero");
  return replaceOnce(html, /<section class="cv-hero" data-section="hero">[\s\S]*?<\/section>/, `<section class="cv-hero am-open" data-section="hero">
  <div class="cv-shell am-layout">
    <div class="am-title"><span class="am-place">Cirurgia da face · Pinheiros, SP</span>
      <h1>${name} <em>${title}</em></h1><p>${intro}</p>
    </div>
    ${portrait}
    <div class="cv-hero-copy am-actions">
      ${price}
      <div class="am-buttons">${times}${ask}</div>
      <div class="am-links">${cervical ? '<a href="/'+budget+'/">Custos da cirurgia</a>' : ""}<a href="/${compare}/">Comparar lipo e lifting</a></div>
    </div>
  </div>
</section>`);
}

function firstConsultationActions(section) {
  const final = section === "final";
  const classes = final ? "cv-btn cv-btn--light" : "am-primary";
  const times = contact("consulta", "first_times", "Pedir horários",
    "Olá! Gostaria de saber quais horários estão disponíveis para uma primeira consulta com a Dra. Amanda.", section, classes);
  const question = contact("consulta", "first_question", "Tirar uma dúvida",
    "Olá! Gostaria de saber como funciona a primeira consulta com a Dra. Amanda.", final ? "final" : "page", classes);
  return `<div class="${final ? "cv-actions" : "am-buttons"}">${times}${question}</div>`;
}

function guide(page, html) {
  const isPrice = page === budget;
  const label = "Perguntar sobre valores";
  const question = "Olá! Gostaria de uma faixa geral de valores para a cervicoplastia (lifting cervical) como ponto de partida.";
  const ask = contact("lifting-cervical-preco", "price_range_reference", label, question, "price_range_reference");
  const title = isPrice ? "Quanto custa um <em>lifting cervical?</em>" : "Primeira consulta <em>Como funciona a avaliação?</em>";
  const copy = isPrice
    ? "O orçamento muda se a cirurgia incluir o rosto. Na consulta, a Dra. Amanda avalia se é possível tratar só o pescoço. Depois, a equipe detalha os custos."
    : "Você pode vir com uma dúvida ou com uma proposta de cirurgia que queira discutir. A Dra. Amanda examina a região, explica as opções e diz em que situações recomendaria esperar.";
  const detail = isPrice
    ? "<b>O que está incluído?</b>Confira os honorários da equipe, a anestesia, o hospital, os materiais e os retornos."
    : "<b>O que levar</b>Suas dúvidas, a lista de medicamentos e os exames que já tiver.";
  const links = isPrice
    ? `${ask}<div class="am-links"><a href="/${neck}/#consulta">Avaliação do pescoço</a></div>`
    : `${firstConsultationActions("hero")}
       <div class="am-links"><a href="#video-lifting">Quando vale a pena esperar? Veja o vídeo</a></div>`;
  html = replaceOnce(html, /<header class="cv-article-hero">[\s\S]*?<\/header>/, `<header class="cv-article-hero am-open">
  <div class="cv-shell am-layout">
    <div class="am-title"><span class="am-place">Consulta particular · Pinheiros, SP</span>
      <h1>${title}</h1><p>${copy}</p>
    </div>
    ${portrait}
    <div class="cv-hero-copy am-actions">
      <div class="am-detail">${detail}</div>
      ${price}
      ${links}
      ${isPrice ? "" : '<p class="am-pay">Pix, débito ou parcelamento · Nota fiscal emitida</p>'}
    </div>
  </div>
</header>`);
  if (isPrice) {
    html = replaceOnce(html, /<a class="cv-btn" [^>]*data-cta-location="header"[^>]*>[^<]*<\/a>/,
      contact("lifting-cervical-preco", "price_range_reference", "Perguntar valores", question, "header", "cv-btn"));
    return html.replace(/Conversar sobre (?:uma )?faixa geral<\/a>/g, label + "</a>");
  }
  return replaceOnce(html, /<a class="cv-btn cv-btn--light" [^>]*data-cta-location="final"[^>]*>[^<]*<\/a>/,
    firstConsultationActions("final"));
}

function ears(page, html) {
  const videos = /<section [^>]*id="conteudos-selecionados"[^>]*>[\s\S]*?<\/section>/;
  const more = html.match(videos)?.[0];
  if (more) html = replaceOnce(html, videos, "").replace("</main>", more + "</main>");
  const family = page === child;
  const code = family ? "oti2" : "ota2";
  const text = family
    ? "Olá! Sou responsável por uma criança e gostaria de conversar com a equipe sobre a avaliação e os custos da otoplastia infantil."
    : "Olá! Gostaria de entender os custos da otoplastia em adultos e o que está incluído.";
  const label = family ? "Perguntar à equipe" : "Perguntar sobre valores";
  const help = family
    ? "Se houver indicação de cirurgia, a família recebe o orçamento após a consulta com a criança."
    : "O valor depende, entre outros fatores, de operar uma ou as duas orelhas. Você recebe o orçamento depois da avaliação.";
  const intro = family
    ? "A Dra. Amanda ouve a criança e conversa com a família sobre a cirurgia, a recuperação e a possibilidade de esperar."
    : "Às vezes, uma orelha fica mais afastada da cabeça que a outra. A Dra. Amanda avalia cada lado e explica o que a cirurgia pode mudar.";
  html = replaceOnce(html, /(<h1>[^<]*<\/h1>\s*<p class="lead">)[^<]*(<\/p>)/, "$1" + intro + "$2");
  html = replaceOnce(html, /(<div class="ot[ia]2-hero-actions">[\s\S]*?<\/div>)/,
    '$1<nav class="am-links" aria-label="Sobre a otoplastia"><a href="#valor-da-otoplastia">Custos da cirurgia</a></nav>');
  if (family) {
    html = replaceOnce(html, /<h3>“Meu filho evita prender o cabelo”<\/h3><p>[^<]*<\/p>/,
      "<h3>Como ouvir a criança?</h3><p>Deixe que ela conte com as próprias palavras como se sente, sem sugerir que exista algo a corrigir.</p>");
    html = replaceOnce(html, /<h3>“Ele só quer usar boné ou faixa”<\/h3><p>[^<]*<\/p>/,
      "<h3>E se ela não quiser operar?</h3><p>A família pode tirar dúvidas e esperar até que a própria criança queira conversar sobre a cirurgia.</p>");
  }
  return replaceOnce(html, /<section [^>]*id="valor-da-otoplastia">[\s\S]*?<\/section>/, section => {
    const action = contact(page, family ? "family_review" : "adult_cost", label, text);
    const content = replaceOnce(section, /(<h2>[^<]*<\/h2>)<p>[^<]*<\/p>/,
      `$1<p>${help}</p><div class="am-ear">${price}${action}</div>`);
    return replaceOnce(content, new RegExp('<p class="' + code + '-fit-note">O valor exato[^<]*</p>\\s*<p class="' + code + '-fit-note">Para [^<]*</p>'), "");
  });
}

function supportingPages(page, html) {
  if (page === "conteudos") {
    return replaceOnce(html, /<h1>[^<]+<\/h1><p>[^<]+<\/p>/,
      '<div class="cv-hero-copy"><h1>Qual é a sua dúvida?</h1><nav class="am-links" aria-label="Encontrar uma leitura"><a href="#content-search">Buscar</a><a href="#face">Face</a><a href="#mama">Mamas</a><a href="#corpo">Corpo</a><a href="#decisao">Consulta</a></nav></div>');
  }
  if (page === scar) {
    const ask = contact("conteudos", "scar_question", "Perguntar sobre cicatrização",
      "Olá! Gostaria de falar com a equipe da Dra. Amanda sobre cuidados com a cicatriz.", "page", "btn");
    return replaceOnce(html, /<p>Converse com a Dra\. Amanda sobre onde ela fica[^<]+<\/p><a class="btn"[^>]+>[^<]*<\/a>/,
      '<p>Se já operou, fale com a equipe que acompanha sua recuperação. Se está planejando a cirurgia, pergunte onde ficaria a cicatriz.</p>' + ask);
  }
  if (page === breast) {
    const ask = contact("mama", "implant_question", "Perguntar sobre a prótese",
      "Olá! Como a Dra. Amanda avalia se a mastopexia pode ser feita com ou sem prótese?", "page", "btn");
    html = replaceOnce(html, /<aside class="article-aside">[\s\S]*?<\/aside>/, block =>
      block.replace(/<a class="btn"[^>]*>[^<]*<\/a>/, ask)
        .replace('href="../../mama/">Ver página de cirurgia de mama', 'href="/mastopexia/">Voltar à mastopexia'));
    return replaceOnce(html, /<section class="cta">[\s\S]*?<\/section>/, "");
  }
  if (page === tummy) {
    return replaceOnce(html, /<h1>[^<]+<\/h1><p class="lead">[^<]+<\/p>/,
      '<h1>Lipoaspiração ou abdominoplastia?</h1><p class="lead">O que fazer quando há gordura localizada e sobra de pele na barriga? Veja o que cada cirurgia pode tratar e quando elas podem ser combinadas.</p>' +
      '<nav class="am-links" aria-label="Conhecer as cirurgias"><a href="/lipoaspiracao/">Lipoaspiração</a><a href="/abdominoplastia/">Abdominoplastia</a></nav>');
  }
  const openings = {
    "abdominoplastia": ["Abdominoplastia", "O que muda no abdômen?",
      "Onde ficaria a cicatriz? E o que mudaria no umbigo? Para responder, a Dra. Amanda examina a pele e a parede abdominal e mostra como planeja a cirurgia."],
    "lipoaspiracao": ["Lipoaspiração", "E se houver pele solta?",
      "A lipo retira gordura localizada. Na consulta, a Dra. Amanda examina a elasticidade da pele e explica em que áreas pode persistir a flacidez."],
    "mamoplastia-redutora": ["Mamoplastia redutora", "O peso das mamas incomoda?",
      "Conte se o peso das mamas dificulta a escolha das roupas ou a prática de exercícios. A Dra. Amanda explica quanto é possível reduzir, onde ficam as cicatrizes e o que pode mudar na sensibilidade e na amamentação."],
    "protese-de-mama": ["Prótese de mama", "Como escolher o tamanho?",
      "Duas pessoas podem usar o mesmo volume de silicone e ter resultados diferentes. Para orientar a escolha, a Dra. Amanda mede o tórax e a base das mamas e examina a pele."],
  };
  if (openings[page]) {
    const [name, title, intro] = openings[page];
    html = replaceOnce(html, /<h1>[^<]+<\/h1><p class="lead">[^<]+<\/p>/,
      "<h1>" + name + " <em>" + title + '</em></h1><p class="lead">' + intro + "</p>");
  }
  if (page === "mamoplastia-redutora") {
    const locations = ["hero", "final_cta"];
    html = html.replace(/<a class="btn" data-procedure="mamoplastia-redutora" [^>]*>Conversar sobre a consulta<\/a>/g,
      () => contact(page, "procedure_times", "Pedir horários",
        "Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda sobre mamoplastia redutora.",
        locations.shift(), "btn"));
    if (locations.length) throw Error("Revisar botões de redução de mamas");
  }
  const comparison = '<a href="/' + tummy + '/">Comparar lipo e abdominoplastia</a>';
  const links = {
    "mastopexia-com-protese": '<a href="/' + breast + '/">Quando usar a prótese?</a>',
    "mastopexia": '<a href="/' + breast + '/">Com ou sem prótese?</a>',
    "protese-de-mama": '<a href="/' + implant + '/#implante">A prótese entra no orçamento?</a>',
    "mamoplastia-redutora": '<a href="/' + implant + '/">Custos da redução</a>',
    "lipoaspiracao": comparison,
    "abdominoplastia": comparison + '<a href="#cicatriz">Cicatriz</a><a href="#rotina">Recuperação</a>',
  };
  if (page === "abdominoplastia") {
    html = replaceOnce(html, "<h3>Onde fica a cicatriz", '<h3 id="cicatriz">Onde fica a cicatriz');
    html = replaceOnce(html, "<h3>Sua rotina na recuperação", '<h3 id="rotina">Sua rotina na recuperação');
  }
  // Os casos ficam depois da introdução, junto da explicação do procedimento.
  if (page !== "lipoaspiracao") {
    html = replaceOnce(html, '<a class="btn ghost" href="#resultados">Ver resultados</a>', "");
  }
  return replaceOnce(html, /(<div class="hero-actions">[\s\S]*?<\/div>)/,
    '$1<nav class="am-links" aria-label="Entender a cirurgia">' + links[page] + "</nav>");
}

// The general guide used to offer the same three reading lists.
// Keep the quick links in the opening and all the useful questions in one comparison.
function budgetReading(html) {
  const groups = /<section class="cv-article-block"><span class="cv-eyebrow">Guias por procedimento<\/span>[\s\S]*?<\/section>\s*<section class="cv-article-block"><span class="cv-eyebrow">Comparação de propostas<\/span>[\s\S]*?(<div class="cv-grid cv-grid--2">[\s\S]*?)<\/section>/;
  const grid = html.match(groups)?.[1];
  if (!grid) throw Error("Revisar os guias de custo por cirurgia");
  const choices = grid
    .replace("Além do lifting, alguma proposta inclui enxerto de gordura no rosto?", "É um minilifting ou um lifting completo? O orçamento inclui o pescoço ou enxerto de gordura no rosto?")
    .replace("Quais pálpebras serão operadas? Onde será a cirurgia e qual a anestesia prevista?", "Quanto muda se eu operar só as pálpebras superiores? Onde será a cirurgia e qual a anestesia prevista?")
    .replace("A proposta inclui retirar gordura abaixo do queixo ou tratar o músculo do pescoço?", "A proposta inclui o rosto ou só o pescoço? E a retirada de gordura abaixo do queixo ou o tratamento do músculo?");
  html = replaceOnce(html, groups, "");
  const closing = /<section class="cv-section"><div class="cv-shell"><div class="cv-heading"><span class="cv-eyebrow">Leia também<\/span><h2>Custos por procedimento<\/h2>[\s\S]*?<\/section>/;
  html = replaceOnce(html, closing, '<section class="cv-section"><div class="cv-shell"><div class="cv-heading">' +
    '<span class="cv-eyebrow">Custos por procedimento</span><h2>O que perguntar antes de comparar preços?</h2>' +
    '<p>Confira se as propostas incluem as mesmas áreas e os mesmos cuidados.</p></div>' + choices +
    '<p class="am-budget-note">Para saber mais sobre cicatrizes, recuperação ou resultados possíveis, consulte a página da cirurgia.</p></div></section>');

  // Leave the overview, coverage, safety, checklist and sources in the normal reading flow.
  return html.replace(/<section class="cv-article-block"><span class="cv-eyebrow">(?:Anestesia e segurança|Cirurgião auxiliar|Gastos com hospital|Reembolso|Antes de falar com o plano|Planejamento em casa)<\/span><h2>([^<]+)<\/h2>([\s\S]*?)<\/section>/g,
    '<details class="am-budget"><summary>$1</summary><div class="cv-article-block">$2</div></details>');
}

function articles(page, html) {
  if (page === faceBudget) {
    html = budgetReading(html);
    html = replaceOnce(html, /<h1>[^<]+<\/h1><p class="cv-lead">[^<]+<\/p>/,
      '<div class="cv-hero-copy"><h1>Quanto custa uma cirurgia plástica facial em São Paulo?</h1>' +
      '<nav class="am-links" aria-label="Custos por região"><a href="/conteudos/quanto-custa-blefaroplastia-sao-paulo/">Pálpebras</a><a href="/conteudos/quanto-custa-lifting-facial-sao-paulo/">Rosto</a><a href="/conteudos/quanto-custa-lifting-cervical-sao-paulo/">Pescoço</a></nav>' +
      '<p class="cv-lead">Escolha a região para ver o que entra no orçamento de cada cirurgia.</p>' +
      '<div class="am-links"><a href="/avaliacao-facial/#etapas">Como é a consulta?</a></div></div>');
    return replaceOnce(html, /(<div class="cv-article-body">\s*<section class="cv-article-block">[\s\S]*?)(<\/section>)/,
      '$1<div class="am-links"><a href="/#resultados">Ver antes e depois por procedimento</a></div>$2');
  }
  if (page === prep) {
    html = replaceOnce(html, /<h1>[^<]+<\/h1><p class="lead">[^<]+<\/p>/,
      '<h1>Como é o preparo para a cirurgia?</h1><p class="lead">Veja como a equipe escolhe o hospital e qual é o papel do anestesiologista e do cardiologista antes da cirurgia.</p>');
    return html.replaceAll("<span>Cardiologia integrada</span>", "<span>Cardiologia quando indicada</span>")
      .replace(/<a class="btn" data-procedure="seguranca" [^>]*>Conversar sobre a consulta<\/a>/g,
        contact("seguranca", "prep_question", "Perguntar sobre o preparo", "Olá! Gostaria de saber como funciona o preparo para a cirurgia e o que levar à consulta.", "page", "btn"));
  }
  return replaceOnce(html, /<h1>[^<]*<\/h1><p class="lead">[^<]*<\/p>/,
    `<h1>Lipo de papada ou lifting cervical?</h1>
    <p class="lead">A lipo retira gordura abaixo do queixo. E se também houver pele solta? Veja o que a Dra. Amanda examina para saber se a lipo seria suficiente.</p>
    <nav class="am-links" aria-label="Comparar procedimentos"><a href="/lipo-de-papada/">Lipo de papada</a><a href="/lifting-cervical/">Lifting cervical</a></nav>
    ${contact("conteudos", "neck_comparison", "Perguntar sobre a diferença", "Olá! Tenho uma dúvida sobre a diferença entre lipo de papada e lifting cervical. Como isso é avaliado?")}`);
}

// Use the same procedure reference as conversion-tracking.js without JavaScript.
const guideQuestions = {
  "conteudos/lifting-facial-ou-injetaveis": [
    "face_comparison",
    "Perguntar sobre as opções",
    "Olá! Qual é a diferença entre lifting facial e tratamentos injetáveis?"
  ],
  "conteudos/lip-lifting-ou-preenchimento-labial": [
    "lip_comparison",
    "Perguntar sobre as opções",
    "Olá! Qual é a diferença entre lip lifting e preenchimento labial?"
  ],
  "conteudos/otomodelacao-ou-otoplastia": [
    "ear_comparison",
    "Perguntar sobre as opções",
    "Olá! Qual é a diferença entre otomodelação e otoplastia?"
  ],
  "conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo": [
    "facial_cost",
    "Perguntar sobre custos",
    "Olá! Gostaria de entender o que entra no orçamento de uma cirurgia plástica facial."
  ],
  "ninfoplastia": [
    "intimate_prep",
    "Entender preparo",
    "Olá! Como funciona o preparo para a ninfoplastia?"
  ]
};
function guideContact(page, html) {
  const [intent,label,text] = guideQuestions[page];
  return html.replace(/<a\b[^>]*href="https:\/\/wa\.me\/[^>]*>[\s\S]*?<\/a>/g, link => {
    if (intent === "intimate_prep" && !link.includes(">Entender preparo<")) return link;
    const reference = link.match(/data-procedure="([a-z-]+)"/)?.[1];
    if (!reference) throw Error("Referência ausente no guia " + page);
    const result = link.replace("<a ", '<a data-prefill-intent="' + intent + '" ')
      .replace(/(\?text=)[^"]*/i, "$1"+encodeURIComponent(text+"\n\nRef. SITE-"+reference));
    const short = /nav-cta|whatsapp-float|data-cta-location="(header|footer|sticky)"/.test(link);
    return short ? result.replace(/>[^<]*<\/a>$/,">Falar com a equipe</a>") :
      result.replace(/>[^<]*<\/a>$/,">"+label+"</a>");
  });
}

export function campaignEntry(file, html) {
  const page = file.replace(/\/index\.html$/, "");
  if (page === "privacidade" && html.includes("data-privacy-settings")) {
    const button = html.match(/<button [^>]*data-privacy-settings[^>]*>[^<]+<\/button>/)?.[0];
    if (!button) throw Error("Controle de privacidade ausente");
    return replaceOnce(html.replace(button, ""), /(<div class="legal-summary">[\s\S]*?<\/div>)/,
      "$1" + button.replace("Reabrir preferências de cookies", "Rever preferências de cookies"));
  }
  if (Object.hasOwn(guideQuestions,page)) html = guideContact(page,html);
  if (!pages.has(page)) return html;
  const render = supporting.has(page) ? supportingPages : [neck, chin].includes(page) ? procedure : [budget, consult].includes(page) ? guide :
    [adult, child].includes(page) ? ears : articles;
  return render(page, html)
    .replace("</head>", '<link rel="stylesheet" href="/campanhas/face/entradas.css">\n</head>')
    .replace("<body", '<body data-campaign-entry="' + page.split("/").at(-1) + '"');
}
