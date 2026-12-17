// Comparações que apareciam no HTML publicado em 35dcfb9b e os dois casos
// autorizados em 15/12. Cada item é UM caso, mesmo quando tem várias vistas.
const photo = (file, width, height, view) => ({ file, width, height, view });
const combined = "Lifting facial e cervical";
const frontal = "De frente";
const profile = "Perfil";
const angled = "Vista oblíqua";
const [combined06, combined07] = [
  { label: combined, views: [
    photo("face-pescoco-06-perfil.webp", 1440, 925, profile),
    photo("face-pescoco-06-obliqua.webp", 1440, 841, angled),
  ] },
  { label: combined, views: [
    photo("face-pescoco-07-perfil.webp", 1440, 871, profile),
    photo("face-pescoco-07-obliqua.webp", 1440, 836, angled),
  ] },
];
const facial = [
  combined06,
  { label: "Lifting facial", views: [photo("lifting-facial-resultado-02.webp", 1600, 777, frontal)] },
  combined07,
  { label: "Lifting facial", views: [photo("lifting-facial-caso-04.png", 1653, 1080, profile)] },
  { label: combined, views: [photo("lifting-facial-resultado-01.webp", 2429, 1121, profile)] },
];
// A versão antiga usava outro enquadramento da mesma comparação no lifting.
const lifting = [...facial.slice(0, -1),
  { label: "Lifting facial", views: [photo("lifting-facial-caso-05.jpg", 1920, 1080, profile)] },
];
const eyelids = [
  { label: "Blefaroplastia", views: [photo("blefaroplastia-caso-03.png", 725, 228, frontal)] },
  { label: "Blefaroplastia", views: [photo("blefaroplastia-caso-02.png", 816, 192, frontal)] },
  { label: "Blefaroplastia superior", views: [photo("blefaro-antes-depois.webp", 539, 613, "Olhos fechados")] },
];
const neck = [
  combined06,
  { label: "Lifting cervical", views: [photo("lifting-cervical-caso-05.webp", 651, 410, frontal)] },
  combined07,
  facial.at(-1),
];
const body = [{ label: "Cirurgia combinada de mama e abdômen", views: [
  photo("antes-depois-mama-abdomen-frente.webp", 1920, 738, frontal),
  photo("antes-depois-mama-abdomen-obliqua.webp", 1926, 677, angled),
  photo("antes-depois-mama-abdomen-perfil.webp", 1920, 831, profile),
] }];
const faceInfo = {
  title: "Face e pescoço", cases: facial,
  intro: "Compare o contorno da mandíbula e do pescoço. A legenda indica quando as duas regiões foram operadas.",
  limits: "A anatomia e a cicatrização variam. Pode restar flacidez ou haver assimetria, hematoma e cicatrizes visíveis.",
};
const groups = {
  inicio: { ...faceInfo, other: true },
  avaliacao: { ...faceInfo, other: true },
  lifting: { ...faceInfo, title: "Lifting facial", cases: lifting },
  cervical: { ...faceInfo, title: "Lifting cervical", cases: neck,
    intro: "Nas fotos de perfil, observe a linha entre o queixo e o pescoço. Em alguns casos, o lifting também incluiu o rosto." },
  palpebras: { title: "Blefaroplastia", cases: eyelids,
    intro: "Observe a dobra da pálpebra e as bolsas sob os olhos. A Dra. Amanda avalia também a posição das sobrancelhas antes de indicar a cirurgia.",
    limits: "Mesmo após a cicatrização, podem permanecer rugas e diferenças entre os lados. Há risco de olhos secos e hematoma." },
  corpo: { title: "Mama e abdômen", cases: body,
    intro: "Estas são três vistas da mesma cirurgia de mama e abdômen.",
    limits: "As fotos não mostram o efeito de uma técnica isolada. Anatomia e cicatrização variam. Podem persistir assimetrias ou ocorrer complicações e necessidade de revisão." },
};
const consultation = "Na consulta, a Dra. Amanda pode mostrar outros resultados e explicar as diferenças entre os casos.";
const more = '<p class="cg-more">' + consultation + '</p>';
const regions = `<nav class="cg-regions" aria-label="Antes e depois por procedimento">
  <a href="/lifting-facial/#resultados">Lifting facial</a>
  <a href="/lifting-cervical/#resultados">Lifting cervical</a>
  <a href="/blefaroplastia/#resultados">Blefaroplastia</a>
  <a href="/lipo-de-papada/#resultados">Lipo de papada</a>
  <a href="/otoplastia/#resultados">Otoplastia</a>
  <a href="/injetaveis/#resultados">Injetáveis</a>
  <a class="cg-combined" href="/mama/#resultados">Mamas e abdômen</a>
</nav>`;

const choices = `<p>Escolha um procedimento para ver os casos.</p>
    ${regions}
    <p class="cg-foot">Os resultados variam de pessoa para pessoa.</p>`;
const chooser = `<section class="cg-pick" id="resultados" aria-labelledby="cg-pick-title">
  <div class="wrap">
    <h2 id="cg-pick-title">Antes e <em>depois</em></h2>
    ${choices}
  </div>
</section>`;

function comparison({ label, views }, i) {
  const images = views.map(({file, width, height, view}) => {
    const alt = "Antes e depois de " + label.toLowerCase() + ", " + view.toLowerCase();
    return `<figure class="cg-view" data-format="${height > width ? "vertical" : width > 2.4 * height ? "wide" : "pair"}">
      <img src="/campanhas/assets/resultados/${file}" alt="${alt}" width="${width}" height="${height}" loading="lazy" decoding="async">
      ${width > height && !file.startsWith("antes-depois-mama") ? '<div class="cg-labels" aria-hidden="true"><span>Antes</span><span>Depois</span></div>' : ""}
      <figcaption>${label} · ${view}</figcaption>
    </figure>`;
  });
  const choices = views.map(({view}, j) =>
    `<button type="button" data-angle="${j}" aria-pressed="${j === 0}">${view}</button>`).join("");
  return `<div class="cg-case" data-label="${label}">
    ${images.join("")}
    <div class="cg-tools" hidden>
      ${views.length > 1 ? `<div class="cg-angles" role="group" aria-label="Ângulo do mesmo caso">${choices}</div>` : `<span>${views[0].view}</span>`}
      <button type="button" class="cg-zoom" aria-label="Ampliar comparação ${i + 1}"><svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6"/></svg>Ampliar</button>
    </div>
  </div>`;
}

const questions = {
  lifting: "O que muda no contorno do rosto?",
  cervical: "O que muda no perfil?",
  palpebras: "O que observar no olhar?",
  avaliacao: "Que mudanças você percebe?",
};

const caseAccess = "<!-- acesso caso combinado -->";

function combinedFold(content, id) {
  const anchor = id ? ' id="' + id + '"' : "";
  return `<details class="cg-fold"${anchor} data-combined-case>${caseAccess}${content}</details>`;
}

// O summary é o único controle. Uma âncora aponta para ele, nunca para a foto.
function combinedSummary(heading, description) {
  return `<summary${heading} class="cg-access">
    <span class="cg-description"><strong>Antes e depois</strong><span>${description}</span></span>
    <span class="cg-confirm">
      <small class="cg-age">Acesso exclusivo a maiores de 18 anos.</small>
      <span class="cg-action">
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">
          <rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="9.5" r="1.6"/><path d="m4 18 5-5 3 3 4-5 5 6"/>
        </svg>
        <span>Confirmar idade e ver fotos</span>
      </span>
      <span class="cg-action cg-close">Fechar fotos <span aria-hidden="true">×</span></span>
    </span>
  </summary>`;
}

function gallery(key, { id = "antes-e-depois", target = "#consulta", compact = false, showRegions = true } = {}) {
  const group = groups[key];
  const question = !compact && questions[key];
  const list = group.cases;
  const counter = list.length === 1 ? "Caso combinado" : "Caso 1 de " + list.length;
  const buttons = list.length === 1 ? "" : `<div class="cg-step" hidden>
    <button type="button" data-dir="-1" aria-label="Caso anterior">←</button>
    <button type="button" data-dir="1" aria-label="Próximo caso">→</button>
  </div>`;
  const label = key === "corpo" ? 'aria-label="Antes e depois de cirurgia combinada de mama e abdômen"' : 'aria-labelledby="cg-heading"';
  const content = `<section class="cg" data-group="${key}" ${label}${compact ? "" : ' id="' + id + '"'}>
    <div class="cg-grid">
      <div class="cg-lead">
        <p class="cg-tag">${group.title}</p>
        <h2${key === "corpo" ? "" : ' id="cg-heading"'}>${question || "Antes e <em>depois</em>"}</h2>
        <p>${group.intro}</p>
      </div>
      <div class="cg-book">
        ${question ? '<h3 class="legenda-galeria">Antes e depois</h3>' : ""}
        <div class="cg-bar">
          <div aria-live="polite" aria-atomic="true"><span class="cg-count">${counter}</span>
            <strong class="cg-title">${list[0].label}</strong></div>
          ${buttons}
        </div>
        <div class="cg-frames">${list.map(comparison).join("")}</div>
      </div>
      <div class="cg-info">
        <p>${group.limits} As fotos não permitem prever seu resultado.</p>
        ${more}
        <a class="cg-next" href="${target}">Como é a consulta? <span aria-hidden="true">→</span></a>
      </div>
      ${group.other && showRegions ? regions : ""}
    </div>
  </section>`;
  if (key === "corpo") return combinedFold(content, id);
  return compact ? `<details class="cg-fold" id="${id}"><summary>${id === "visao-geral-face" ? "Ver seleção de casos" : "Ver antes e depois"} <span>${group.title}</span></summary>${content}</details>` : content;
}

function homeCases(compact) {
  const face = gallery("inicio", { id: "visao-geral-face", compact: true, showRegions: false });
  if (compact) return chooser + face; // Índice de procedimentos
  return `<details class="cg-fold home-cases" id="resultados">
    <summary class="wrap" id="cg-pick-title">Antes e depois<span>Ver por procedimento</span></summary>
    <section class="cg-pick" aria-labelledby="cg-pick-title">
      <div class="wrap">${choices}</div>
    </section>
    ${face}
  </details>`;
}

export function insertCases(template) {
  return template.replace(/<!-- fotos (\w+)( compacto)? -->/g, (_, key, compact) =>
    key === "inicio" ? homeCases(compact) :
    gallery(key, { target: key === "avaliacao" ? "#etapas" : "#consulta", compact: Boolean(compact), id: compact || key === "avaliacao" ? "antes-e-depois" : "resultados" }))
    .replace("<!-- outros resultados -->", more);
}

// Keep the procedure in context. Editorial guides without a local consultation
// lead to the closest clinical page. Patient choices stay in the URL fragment.
function nextSteps(html) {
  if (!html.includes(more)) return html;
  const bio = /<section\b[^>]*id="(medica|quem-conduz|dra-amanda)"[^>]*>[\s\S]*?<\/section>/;
  const id = html.match(bio)?.[1];
  const visit = html.includes('id="etapas"') ? "#etapas" : "#consulta";
  const route = '<a class="cg-route" href="' + visit + '">Como é a consulta? <span aria-hidden="true">→</span></a>';
  let destination;
  if (id) {
    destination = "#" + id;
    html = html.replace(bio, section => {
      if (section.includes('class="space wrap duo bio"') && section.includes('href="/dra-amanda-schroeder/"')) {
        const nextArea = section.includes("<!-- próximas áreas -->");
        const next = nextArea
          ? '<div class="am-bio-areas" role="group" aria-label="Cirurgias por área">' +
            ["Face", "Mamas", "Corpo"].map(label =>
              '<a href="#' + label.toLowerCase() + '">' + label + ' <span aria-hidden="true">↓</span></a>'
            ).join("") + '</div>'
          : '<a href="/procedimentos/">Ver procedimentos <span aria-hidden="true">→</span></a>';
        const choices = '<div class="am-options am-bio-links">' + route + next + '</div>';
        return nextArea
          ? section.replace("<!-- próximas áreas -->", choices)
          : section.replace('<div class="buttons">', choices + '<div class="buttons">');
      }
      if (section.includes('class="wrap duo planning space"')) {
        // The procedure directory already has a portrait, credentials and a full visit just below.
        return section.replace(/<\/button>\s*<\/div>/, block => block + route);
      }
      return section.replace("</p>", "</p>" + route);
    });
  } else if (html.includes('id="consulta"')) {
    // Individual breast and body pages already have a detailed visit, but
    // the booking button used to be several sections away.
    destination = "#medica";
    const intro = '<section id="medica" class="cg-bio"><h2>Dra. Amanda Schroeder</h2>' +
      '<p>A Dra. Amanda fez residência em Cirurgia Plástica na Unicamp. É ela quem faz a avaliação, opera e acompanha os retornos.</p>' +
      '<p>CRM-SP 191605 · RQE 110472</p>' + route + '</section>';
    const hero = html.match(/<section\b[^>]*data-section="hero"[^>]*>[\s\S]*?<\/section>/)?.[0];
    const action = hero?.match(/<a\b[^>]*href="https:\/\/wa\.me\/[^>]*>[\s\S]*?<\/a>/)?.[0];
    if (!action) throw Error("Faltou o destino de contato do procedimento");
    html = html.replace(/<section\b[^>]*id="consulta"[^>]*>[\s\S]*?<\/section>/, section => {
      if (section.includes("wa.me/")) return intro + section;
      const reference = action.match(/data-procedure="([a-z-]+)"/)?.[1];
      const topic = decodeURIComponent(action.match(/\?text=([^"]+)/)[1])
        .match(/^Olá! Tenho interesse em (.+?) com a Dra\. Amanda /)?.[1];
      if (!topic || !reference) throw Error("Assunto ausente na consulta de mama ou corpo");
      const request = "Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda sobre " + topic + ".";
      const booking = action.replace(/class="[^"]*"/, 'class="cg-schedule"')
        .replace(/(\?text=)[^"]*/i, "$1"+encodeURIComponent(request+"\n\nRef. SITE-"+reference))
        .replace("<a ", '<a data-cta-location="consultation" data-prefill-intent="procedure_times" ')
        .replace(/>[\s\S]*$/, '>Pedir horários pelo WhatsApp</a>');
      return intro + section.replace("</p>", "</p>" + booking);
    });
  } else {
    const next = html.match(/class="cg-next" href="([^"]+)"/)?.[1];
    if (!next?.startsWith("/")) throw Error("Guia sem caminho para a consulta");
    destination = next.replace("#consulta", next.startsWith("/lifting-cervical/") ? "#quem-conduz" : "#medica");
  }
  const link = '<a class="cg-meet" href="' + destination + '">Conhecer a Dra. Amanda <span aria-hidden="true">→</span></a>';
  return html.replace(more, more + link);
}

// Um aviso no próprio controle de abertura. A foto fica inerte até a confirmação,
// inclusive se o navegador chegar por uma âncora ou o JavaScript não carregar.
function protectCombinedCase(html) {
  if (!html.includes("/resultados/antes-depois-mama-abdomen-")) return html;
  const block = /<details\b[^>]*(?:data-combined-case|class="clinical-case")[^>]*>[\s\S]*?<\/details>/g;
  const images = /<img\b[^>]*src="[^"]*\/resultados\/antes-depois-mama-abdomen-[^"]+"[^>]*>/g;
  const cases = html.match(block) || [];
  const count = html.match(images)?.length;
  if (!count || cases.length !== 1 || cases[0].split(caseAccess).length !== 2 ||
      cases[0].match(images)?.length !== count)
    throw Error("Caso combinado sem proteção integral das fotos");
  const heading = /^<details class="cg-fold" id=/.test(cases[0]) ? ' id="cg-heading"' : "";
  const description = cases[0].includes('class="cg-association"')
    ? "Abdominoplastia com cirurgia das mamas" : body[0].label;
  const panel = cases[0]
    .replace('class="clinical-case">', 'class="clinical-case" data-combined-case>')
    .replace(caseAccess, combinedSummary(heading, description))
    .replace("</summary>", "</summary><noscript>Ative o JavaScript para confirmar sua idade e ver as fotos.</noscript>")
    .replace(images, '<template data-case-photo>$&</template>');
  return html.replace(cases[0], () => panel);
}

export function galleryAssets(html) {
  if (!html.includes('class="cg') && !html.includes('class="clinical-case"')) return html;
  html = protectCombinedCase(nextSteps(html));
  const style = '<link rel="stylesheet" href="/campanhas/galeria.css">';
  const script = '<script defer src="/campanhas/galeria.js"></script>';
  return html.replace("</head>", style + script + "\n</head>");
}

// Somente os destinos estáticos abaixo. Os demais mantêm o HTML de origem.
const breast = new Set(["mastopexia", "mamoplastia-redutora", "mastopexia-com-protese", "protese-de-mama"]);
const legacy = new Set(["otoplastia", "otoplastia-adulto", "otoplastia-infantil",
  "lipo-de-papada", "injetaveis", ...breast, "abdominoplastia"]);
const guides = new Map([
  ["consulta-cirurgia-plastica", "inicio"], ["seguranca-cirurgia-plastica", "inicio"],
  ["quanto-custa-lifting-cervical-sao-paulo", "cervical"], ["papada-contorno-cervical", "cervical"],
  ["lipoaspiracao-ou-abdominoplastia", "corpo"], ["mastopexia-com-ou-sem-protese", "corpo"],
]);
export function staticCases(file, html) {
  const page = file.replace(/\/index\.html$/, "");
  const guide = page === "lipoaspiracao" ? "corpo" : page.startsWith("conteudos/") && guides.get(page.slice("conteudos/".length));
  if (!guide && !legacy.has(page) && page !== "lifting-cervical") return html;
  const hero = /<section\b[^>]*data-section="hero"[^>]*>[\s\S]*?<\/section>|<header\b[^>]*class="[^"]*article-hero[^"]*"[^>]*>[\s\S]*?<\/header>/;
  const existing = /<section\b[^>]*id="resultados"[^>]*>[\s\S]*?<\/section>/;
  if (!hero.test(html) || (!guide && !existing.test(html)))
    throw Error("Não foi possível posicionar os resultados de " + file);
  if (breast.has(page)) {
    const block = gallery("corpo", { id: "resultados", compact: true });
    return galleryAssets(html.replace(existing, "").replace(hero, match => match + block)
      .replace("site-enhancements.js?v=20261014-site-continuity", "site-enhancements.js?v=20261215-casos"));
  }
  if (guide) {
    const target = page === "lipoaspiracao" ? "#consulta" :
      page.includes("mastopexia") ? "/mama/#consulta" :
      guide === "corpo" ? "/contorno-corporal/#consulta" :
      guide === "inicio" ? "/#consulta" : "/lifting-cervical/#consulta";
    const block = gallery(guide, { compact: true, target });
    return galleryAssets(html.replace(hero, match => match + block));
  }
  const shortcut = '<div class="cg-jump"><a href="#resultados">Ver antes e depois <span aria-hidden="true">↓</span></a></div>';
  if (page === "lifting-cervical") {
    // Preservar as alternativas originais, claramente separadas dos liftings.
    const alternatives = html.match(existing)[0].replace('id="resultados"', 'id="alternativas"')
      .replace("Resultados e estratégias", "Outras possibilidades")
      .replace("Contorno, transição e naturalidade vistos em conjunto.", "Como comparar as opções para o pescoço?")
      .replace(/<figure\b[^>]*>[\s\S]*?<\/figure>/g, fig =>
        /face-pescoco-07-perfil|lifting-cervical-caso-05/.test(fig) ? "" : fig)
      .replace("cv-results--neck", "cv-results--two")
      .replace("Perfil cervical", "Lipo de papada")
      .replace("Deslize para ver mais resultados →", "Compare as duas opções →")
      .replace("Os casos mostram anatomias e tratamentos diferentes, incluindo uma alternativa não cirúrgica para indicação selecionada.", "A lipo de papada e a toxina botulínica têm indicações diferentes das do lifting.");
    html = html.replace(existing, () => alternatives)
      .replace(hero, part => part + gallery("cervical", { id: "resultados" }))
      .replace('href="#resultados">Resultados', 'href="#resultados">Antes e depois');
    return galleryAssets(html);
  } else {
    html = html.replace(existing, section => {
      if (page === "abdominoplastia") {
        return section.replace(/<p class="cg-association">[\s\S]*?<p class="disclaimer">[^<]+<\/p>/,
          content => combinedFold(content + more));
      }
      return section.replace("</section>", more + "</section>");
    });
  }
  const beforeCases = page === "lipo-de-papada" ? /<section class="cv-authority">[\s\S]*?<\/section>/ : hero;
  if (!beforeCases.test(html)) throw Error("Introdução dos casos ausente em " + file);
  return galleryAssets(html.replace(beforeCases, match => match + shortcut));
}
