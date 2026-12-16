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
    ["#resultados", "Antes e depois"], ["#clinica-liv", "Como chegar"],
    ["/procedimentos/", "Todos os procedimentos", true], ["#consulta", "Consulta e horários", true],
  ] : profile ? [
    ["#formacao", "Formação"], ["#planejamento", "O que perguntar"], ["#pesquisa", "Publicações"],
    ["#areas", "Procedimentos"], ["#consulta", "Consulta e horários"], ["#clinica", "Clínica"],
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

export function navigation(file, html) {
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
        '$1 <a class="am-profile" href="' + doctor + '">Ver perfil completo <span aria-hidden="true">→</span></a>');
    });
  }
  if (!bioId && !profile && file.startsWith("conteudos/")) {
    const options = '<nav class="am-options am-guide" aria-label="Continue a leitura">' +
      '<a href="/#medica">Conheça a cirurgiã <span aria-hidden="true">→</span></a>' +
      '<a href="/procedimentos/">Ver procedimentos <span aria-hidden="true">→</span></a></nav>';
    html = html.replace("</main>", "</main>\n" + options);
  }
  html = briefVisit(file, html);
  const procedures = file === "procedimentos/index.html" ? "#face" : "/procedimentos/";
  const bar = compactBar({ home, profile, bio, visit, gallery, clinic, procedures });
  return html.replace("</header>", "</header>\n  " + bar)
    .replace("</head>", '<link rel="stylesheet" href="/campanhas/face/navegacao.css">\n<script defer src="/campanhas/face/navegacao.js"></script>\n</head>');
}
