import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { insertCases, galleryAssets, staticCases } from "./galeria.mjs";
import { navigation } from "./navegacao.mjs";
import { campaignEntry } from "./entradas.mjs";
import { areaRoutes, renderArea } from "./areas.mjs";

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const routes = {
  ...areaRoutes,
  inicio: "/",
  amanda: "/dra-amanda-schroeder/",
  avaliacao: "/avaliacao-facial/",
  blefaroplastia: "/blefaroplastia/",
  "lifting-facial": "/lifting-facial/",
  "preco-blefaroplastia": "/conteudos/quanto-custa-blefaroplastia-sao-paulo/",
  "preco-lifting": "/conteudos/quanto-custa-lifting-facial-sao-paulo/",
};
const sharedScripts = [
  "tracking-config",
  "tracking-loader",
  "conversion-tracking",
];

function headFor(current, stylesheets) {
  const head = current.split("</head>")[0];
  if (!head.includes('rel="canonical"')) throw Error("Página sem URL canônica");
  return (
    head
      .replace(
        /<link\b[^>]*(?:fonts\.googleapis|fonts\.gstatic|stylesheet|preload)[^>]*>/gi,
        "",
      )
      .replace(
        /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g,
        (_, text) => {
          const data = JSON.parse(text);
          // Não atribuir à redação nova perguntas e revisão médica de uma edição anterior.
          data["@graph"] = data["@graph"].filter(
            (item) => item["@type"] !== "FAQPage",
          );
          for (const item of data["@graph"]) {
            delete item.lastReviewed;
            delete item.reviewedBy;
            delete item.dateModified;
          }
          return (
            '<script type="application/ld+json">\n' +
            JSON.stringify(data, null, 2) +
            "\n</script>"
          );
        },
      )
      .trimEnd() +
    stylesheets.map(file => '\n  <link rel="stylesheet" href="/campanhas/face/' + file + '.css">').join('') +
    '\n</head>\n'
  );
}

// Reuse the same qualifications, clinical notes and contact links in both layouts.
function teamSection(source, home) {
  // The area pages also load this partial. Remove the markers everywhere.
  const parts = source.split(/<!-- cardiologia:([^ ]+) -->/);
  const names = parts.filter((_, i) => i % 2 === 1);
  if (names.join(" ") !== "atuação formação fim-formação inclusão condições fim")
    throw new Error("Revisar blocos de cardiologia");
  const markup = parts.filter((_, i) => i % 2 === 0);
  if (!home) return markup.join("");
  const [start, role, training, close, benefit, conditions, end] = markup;
  return start + benefit + role.trimEnd() + close + conditions +
    '\n        <details class="team-training"><summary>Formação do Dr. Daniel</summary>' +
    '<p>' + training + '</p></details>' + end;
}

function consultationSection(source, home) {
  const [guides, visit, extra] = source.split("<!-- primeira consulta -->");
  if (!guides || !visit || extra !== undefined) throw new Error("Revisar seções de consulta e orçamentos");
  return home ? visit + guides : guides + visit;
}

// The same excerpts are used throughout. Only the dedicated section leads with a quote.
function patientReviews(source, featured) {
  const [first, more, extra] = source.split("<!-- mais avaliações -->");
  if (!first || !more || extra !== undefined) throw new Error("Revisar trechos de avaliações");
  const label = featured
    ? "<span>Ler mais avaliações</span><span>Mostrar menos</span>"
    : "Avaliações de pacientes";
  const quotes = featured ? more : '<small>Trechos de avaliações no Google</small>' + first + more;
  const details = `<details class="am-reviews">
    <summary>${label}</summary>
    <div class="am-quotes">${quotes}</div>
  </details>`;
  if (!featured) return details;
  return `<section class="feedback wrap" id="avaliacoes" aria-label="Avaliações públicas">
    <div class="eyebrow">Avaliações no Google</div>
    <h2>Como foi <em>o atendimento?</em></h2>
    ${first}${details}
  </section>`;
}

export function render(name, root = siteRoot) {
  const read = (file) => {
    const source = readFileSync(path.join(root, "scripts/face", file), "utf8");
    if (file === "acompanhamento.inc") return teamSection(source, name === "inicio");
    if (file === "consulta.inc") return consultationSection(source, name === "inicio");
    return source;
  };
  const relative = routes[name].slice(1) + "index.html";
  const current = readFileSync(path.join(root, relative), "utf8");
  const scripts = sharedScripts.map((asset) => {
    const tag = current.match(
      new RegExp(
        '<script[^>]+src="[^"]*/' + asset + '\\.js[^"]*"[^>]*></script>',
      ),
    );
    if (!tag || !tag[0].includes("defer"))
      throw Error("Integração ausente em " + relative + " / " + asset);
    return asset === "conversion-tracking"
      ? tag[0].replace(/\.js\?v=[^"]+/, ".js?v=20261212-face")
      : tag[0];
  });
  const institutional = name === "inicio" || name === "amanda";
  const area = Object.hasOwn(areaRoutes, name);
  const template = area ? renderArea(name, current, read) : read(name + ".inc");
  const body = template
    .replace(/<!-- avaliações( em destaque)? -->/g, (_, featured) => patientReviews(read("avaliacoes.inc"), featured))
    .replace(/<!-- (acompanhamento|consulta|rodape-institucional) -->/g, (_, part) => read(part + ".inc"))
    .replace("<!-- barra-institucional -->", () => read("barra-institucional.inc").trimEnd())
    .replace("<!-- cardiology -->", () => read("cardiologia.inc"))
    .replace("<!-- footer -->", () => read("rodape.inc"))
    .replace(
      "</body>",
      [
        '<script defer src="/campanhas/face/face.js"></script>',
        ...(area ? ['<script defer src="/campanhas/face/areas.js"></script>'] : []),
        ...scripts,
        "</body>",
      ].join("\n"),
    );
  const stylesheets = area ? ["institucional", "areas"] : [institutional ? "institucional" : "face"];
  return galleryAssets(headFor(current, stylesheets) + insertCases(body) + "</html>\n");
}

// Explicit public files only. Templates, source code and local reviews stay private.
const assets = [
  "areas.css",
  "entradas.css",
  "leitura.css",
  "navegacao.css",
  "navegacao.js",
  "areas.js",
  "face.css",
  "institucional.css",
  "face.js",
  "assets/daniel-added-acc.jpg",
  "assets/dm-sans-latin-wght-normal.woff2",
  "assets/dm-sans-OFL.txt",
  "assets/newsreader-latin-standard-italic.woff2",
  "assets/newsreader-latin-standard-normal.woff2",
  "assets/newsreader-OFL.txt",
];

export function planSiteOutput(root, files) {
  const output = new Map(files.map((file) => [file, { source: file }]));
  // Generic technical fixtures can model other sites. Fail closed on this site.
  if (path.resolve(root) !== siteRoot && !existsSync(path.join(root, "scripts/face"))) return output;
  for (const [name, route] of Object.entries(routes)) {
    const file = route.slice(1) + "index.html";
    if (!output.has(file)) throw Error("Rota ausente do pacote: " + route);
    output.set(file, { name });
  }
  for (const asset of assets) {
    const file = "campanhas/face/" + asset;
    const source = "scripts/face/" + asset;
    if (output.has(file) || !lstatSync(path.join(root, source)).isFile())
      throw Error("Recurso de face inválido: " + file);
    output.set(file, { source });
  }
  return output;
}

// The browser can keep campaign CSS for a week. Use the same version for
// relative and absolute links, in both generated and hand-written pages.
export function stylesheetVersioner(root, entries) {
  const versions = new Map();
  for (const [file, entry] of entries) {
    const style = /^campanhas\/(?:conversion-pages|secondary-conversion|content-library|site-enhancements|galeria|face\/(?:face|institucional|entradas|leitura|navegacao))\.css$/;
    const behavior = /^campanhas\/(?:galeria|face\/(?:face|areas|navegacao)|tracking-loader|article-conversion|secondary-conversion|conversion-tracking|site-enhancements|landing-behavior|otoplasty-campaign|procedure-marketing)\.js$/;
    if (!style.test(file) && !behavior.test(file)) continue;
    const content = readFileSync(path.join(root, entry.source), "utf8").replace(/\r\n/g, "\n");
    versions.set(file, createHash("sha256").update(content).digest("hex").slice(0, 12));
  }
  return (html) => html.replace(
    /(<(?:link|script)\b[^>]*?\s(?:href|src)=["'](?:\/|(?:\.\.\/)*)(campanhas\/[^"'?#]+\.(?:css|js)))(?:\?v=[\w.-]+)?(?=["'])/gi,
    (full, href, file) => versions.has(file) ? href + "?v=" + versions.get(file) : full,
  );
}

export function writeSiteOutput(root, output, entries) {
  const versionStyles = stylesheetVersioner(root, entries);
  const hasNavigation = entries.has("campanhas/face/navegacao.js");
  const reading = entries.has("campanhas/face/leitura.css")
    ? '<link rel="stylesheet" media="screen and (max-width: 767px)" href="/campanhas/face/leitura.css">\n'
    : "";
  for (const [file, entry] of entries) {
    const dest = path.join(output, file);
    mkdirSync(path.dirname(dest), { recursive: true });
    if (file.endsWith("index.html")) {
      const html = entry.name ? render(entry.name, root) : staticCases(file, readFileSync(path.join(root, entry.source), "utf8"));
      const page = campaignEntry(file, html)
        // Use the institutional portrait in shared links. Preserve every gallery image.
        .replaceAll("https://draamandaschroeder.com.br/campanhas/assets/resultados/lifting-cervical-caso-05.webp",
          "https://draamandaschroeder.com.br/campanhas/assets/amanda-profissional-hero.webp")
        .replace(/(<template data-case-photo><img\b[^>]*?)\ssrc="[^"]*\/resultados\/antes-depois-mama-abdomen-(frente|perfil|obliqua)\.webp"/g,
          '$1 data-case-view="$2"');
      if (page.includes("antes-depois-mama-abdomen-") ||
          (page.includes("data-combined-case") && (!page.includes("Confirmar idade e ver fotos") ||
            (page.match(/data-case-view=/g) || []).length !== (file === "abdominoplastia/index.html" ? 2 : 3)))) {
        throw new Error("Revisar acesso às fotos em " + file);
      }
      const navigable = hasNavigation ? navigation(file, page) : page;
      writeFileSync(dest, versionStyles(navigable.replace("</head>", reading + "</head>")), "utf8");
    } else copyFileSync(path.join(root, entry.source), dest);
  }
}
