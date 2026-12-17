import { briefVisit } from "./consulta-breve.mjs";

// All page families pass through this step, including the hand-written guides.
// Links are ordinary site paths. The compact bar never needs browsing history.
const doctor = "/dra-amanda-schroeder/";
const arrow = path => '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
const back = arrow("M21 12H3m7-7-7 7 7 7");
const up = arrow("M12 21V3m-7 7 7-7 7 7");
const menu = arrow("M2 6h20M2 12h20M2 18h20");
const start = '<a class="am-origin" href="/">' + back + 'Página inicial</a>';

function compactBar({ home, profile, bio, visit, gallery, clinic, procedures }) {
  const links = home ? [
    ["#medica", "A cirurgiã"], ["#face", "Face"], ["#mamas", "Mamas"], ["#corpo", "Corpo"],
    ["#resultados", "Antes e depois"], ["#consulta", "Consulta e horários", true],
    ["#clinica-liv", "Como chegar"], ["/procedimentos/", "Todos os procedimentos", true],
  ] : profile ? [
    ["#formacao", "Formação"], ["#planejamento", "O que perguntar"], ["#pesquisa", "Publicações"],
    ["/#resultados", "Antes e depois", true],
    ["#consulta", "Consulta e horários"], ["#clinica", "Clínica"], ["#areas", "Procedimentos"],
  ] : [
    [bio, "A cirurgiã"], [procedures, "Procedimentos"], [gallery, "Antes e depois"],
    [visit, visit === "#etapas" ? "Etapas da consulta" : "Consulta e horários"], [clinic, "Como chegar"],
  ];
  const items = links.map(([href, label, mobile]) =>
    '<a href="' + href + '"' + (mobile ? ' class="am-mobile"' : '') + '>' + label + '</a>').join("");
  const returnLink = home ? '<a class="am-origin" href="#topo">' + up + 'Topo</a>' : start;
  return `<div class="am-bar" hidden>
    <div class="am-inner">
      ${returnLink}
      <span class="am-monogram" aria-hidden="true">A<i>S</i></span>
      <button type="button" aria-expanded="false" aria-controls="am-shortcuts">Menu ${menu}</button>
      <nav id="am-shortcuts" aria-label="Acesso rápido">${items}</nav>
    </div>
  </div>`;
}

function entry(html, profile) {
  if (profile) return html.replace("<!-- retorno à página inicial -->", start);
  // Preserve the hierarchy and the other links of existing breadcrumbs.
  const crumb = /(<nav\b[^>]*(?:class="breadcrumb\b[^"]*"|aria-label="Você está aqui")[^>]*>\s*)<a href="(?:\/|(?:\.\.\/)+)">Início<\/a>/;
  if (crumb.test(html)) return html.replace(crumb, "$1" + start);
  return html.replace("</header>", '</header>\n  <div class="am-entry">' + start + '</div>');
}

// Some older procedure pages have a second introduction after the consultation.
// Keep the individual assessment and the clinic card, even without JavaScript.
function procedureIntro(html) {
  const trust = html.match(/<section class="internal-trust-section">[\s\S]*?<\/section>/)?.[0];
  const visit = /<section\b[^>]*id="consulta"[^>]*>/;
  if (!trust || !visit.test(html)) return html;
  const card = trust.match(/<div class="(?:safety-note|container) internal-trust-card">[\s\S]*?<\/a>\s*<\/div>/)?.[0];
  if (!card) return html;
  const bio = html.match(/<section id="medica" class="cg-bio">[\s\S]*?<\/section>/)?.[0];
  const localLink = '<a class="btn ghost" href="' + doctor + '">Perfil da Dra. Amanda</a>';
  const specific = card.match(/RQE 110472\. ((?:Na avaliação|No planejamento) [^<]+)<\/p>/)?.[1];
  const training = "A Dra. Amanda cursou Medicina e fez residência em Cirurgia Plástica na Unicamp. Tem pós-graduação pelo Einstein.";
  const credentials = '<p>CRM-SP 191605 · RQE 110472</p>';
  const detail = specific ? "<p>" + specific + "</p>" : "";
  if (!bio) {
    const section = trust.replace('<section ', '<section id="medica" ')
      .replace(/<h[23]>Dra\. Amanda Schroeder[^<]*<\/h[23]><p>[^<]+<\/p>/,
        '<h2>Dra. Amanda Schroeder</h2><p>' + training + '</p>' + detail + credentials)
      .replace(/<a class="btn ghost" href="\.\.\/#quem-conduz">[^<]+<\/a>/, localLink);
    return html.replace(trust, "").replace(visit, first => section + first);
  }

  const single = bio.replace("A Dra. Amanda fez residência em Cirurgia Plástica na Unicamp.", training)
    .replace(credentials, detail + credentials);
  const location = trust.includes('class="location-card"') ? trust.replace(card, "") : "";
  return html.replace(trust, location).replace(bio, single);
}

// Close the article with the safety guidance, then consultation and further reading.
function articleOrder(html) {
  const links = html.match(/<section class="article-related">[\s\S]*?<\/section>/)?.[0]
    ?? html.match(/<div class="article-related">[\s\S]*?<\/div>\s*<\/div>/)?.[0];
  if (!links) return html;
  const safety = html.match(/<section class="article-block article-safety">[\s\S]*?<\/section>/)?.[0];
  const next = /<(?:div class="am-prompt"|details class="article-references")/;
  if (safety && html.search(next) > 0 && html.search(next) < html.indexOf(safety)) {
    html = html.replace(safety, "").replace(next, first => safety + first);
  }
  return html.replace(links, "").replace("</main>",
    '<div class="container am-read-next">' + links + '</div></main>');
}

export function navigation(file, html) {
  html = procedureIntro(html);
  const home = file === "index.html";
  const profile = file === "dra-amanda-schroeder/index.html";
  const has = id => html.includes('id="' + id + '"');
  const bioSection = /<section\b[^>]*id="(medica|quem-conduz|dra-amanda)"[^>]*>[\s\S]*?<\/section>/;
  const bioId = html.match(bioSection)?.[1];
  const bio = bioId ? "#" + bioId : "/#medica";
  const visit = has("etapas") ? "#etapas" : has("consulta") ? "#consulta" : "/#consulta";
  const gallery = has("resultados") ? "#resultados" : has("antes-e-depois") ? "#antes-e-depois" : "/#resultados";
  const clinic = has("clinica-liv") ? "#clinica-liv" : has("clinica") ? "#clinica" : "/#clinica-liv";
  // Leave canonical URLs, schema and external destinations intact.
  html = html.replace(/<a href="https:\/\/draamandaschroeder\.com\.br\/(conteudos\/)?"/g, '<a href="/$1"');
  if (!home) html = entry(html, profile);
  if (bioId && !home) {
    // Navigation and portraits lead to the summary. Explicit credentials remain a deep link.
    html = html.replace(/<header\b[^>]*>[\s\S]*?<\/header>/, head =>
      head.replace(/href="\/dra-amanda-schroeder\/"(>\s*(?:Dra\. Amanda|A médica|Conheça a Dra\. Amanda))/, 'href="' + bio + '"$1'));
    html = html.replace(/href="\/dra-amanda-schroeder\/"(\s+class="portrait"\s+)aria-label="[^"]*"/,
      'href="' + bio + '"$1aria-label="Conheça a Dra. Amanda"');
    html = html.replace(bioSection, section => {
      if (section.includes(doctor)) return section;
      return section.replace(/(<a class="cg-route"[^>]*>[\s\S]*?<\/a>)/,
        '$1 <a class="am-profile" href="' + doctor + '">Perfil da Dra. Amanda <span aria-hidden="true">→</span></a>');
    });
  }
  if (!bioId && !profile && file.startsWith("conteudos/")) {
    const options = '<nav class="am-options am-guide" aria-label="Continue a leitura">' +
      '<a href="/#medica">Conheça a cirurgiã <span aria-hidden="true">→</span></a>' +
      '<a href="/procedimentos/">Ver procedimentos <span aria-hidden="true">→</span></a></nav>';
    html = html.replace("</main>", "</main>\n" + options);
  }
  html = briefVisit(file, html);
  if (file.startsWith("conteudos/")) html = articleOrder(html);
  const procedures = file === "procedimentos/index.html" ? "#face" : "/procedimentos/";
  const bar = compactBar({ home, profile, bio, visit, gallery, clinic, procedures });
  return html.replace("</header>", "</header>\n  " + bar)
    .replace("</head>", '<link rel="stylesheet" href="/campanhas/face/navegacao.css">\n<script defer src="/campanhas/face/navegacao.js"></script>\n</head>');
}
