import casePhoto from "../../netlify/functions/case-photo.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { staticCases } from "./galeria.mjs";
import { campaignEntry } from "./entradas.mjs";
import { areaRoutes } from "./areas.mjs";
import { planSiteOutput, stylesheetVersioner, writeSiteOutput } from "./render.mjs";
import { render, routes, output } from "./build.mjs";
import { planStaticArtifact } from "../static-site-artifact.mjs";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const read = (name) => readFileSync(path.join(root, name), "utf8");
const pages = Object.fromEntries(
  Object.entries(routes).map(([key, route]) => [route, render(key)]),
);
test("O pacote padrão e a prévia geram as mesmas doze páginas sem incluir material de revisão", () => {
  assert.equal(Object.keys(pages).length, 12);
  assert.equal(output, path.join(root, "tmp", "face-jornadas"));
  const { files } = planStaticArtifact({ root });
  const entries = planSiteOutput(root, files);
  assert.equal(entries.size, files.length + 15);
  for (const file of entries.keys())
    assert.doesNotMatch(file, /^(?:scripts|tmp|ops)\/|\.inc$|\.test\.mjs$/);
  for (const [route, html] of Object.entries(pages)) {
    const file = route.slice(1) + "index.html";
    assert.equal(render(entries.get(file).name), html);
    assert.match(html, /campanhas\/face\/face\.js/);
    for (const [, asset] of html.matchAll(/(?:href|src)="\/(campanhas\/face\/[^"]+)"/g))
      assert.ok(entries.has(asset), asset);
  }
  assert.throws(() => planSiteOutput(root, files.filter(f => f !== "index.html")), /Rota ausente/);
});
test("O CSS público muda de versão com o conteúdo em páginas estáticas e geradas", () => {
  const entries = planSiteOutput(root, planStaticArtifact({ root }).files);
  const version = stylesheetVersioner(root, entries);
  for (const [route, css] of [
    ["/", "face/institucional"],
    ["/blefaroplastia/", "face/face"],
    ["/mastopexia/", "secondary-conversion"],
    ["/mastopexia/", "site-enhancements"],
    ["/conteudos/", "content-library"],
    ["/lifting-cervical/", "conversion-pages"],
  ]) {
    const html = pages[route] || read(route.slice(1) + "index.html");
    const updated = version(html);
    const file = "campanhas/" + css + ".css";
    const suffix = updated.split(file + "?v=")[1]?.split('"')[0];
    assert.match(suffix || "", /^[a-f0-9]{12}$/, route);
    assert.equal(version(updated), updated);
    const other = new Map(entries);
    other.set(file, entries.get("campanhas/face/areas.css"));
    assert.notEqual(stylesheetVersioner(root, other)(html), updated);
  }
  const external = '<link rel="stylesheet" href="https://example.org/campanhas/conversion-pages.css">';
  assert.equal(version(external), external);
});
test("A versão dos textos dinâmicos acompanha o arquivo publicado, inclusive em páginas antigas", () => {
  const entries = planSiteOutput(root, planStaticArtifact({ root }).files);
  const version = stylesheetVersioner(root, entries);
  for (const asset of ["tracking-loader", "article-conversion", "secondary-conversion", "site-enhancements", "landing-behavior", "galeria", "face/areas", "face/face"]) {
    const file = "campanhas/" + asset + ".js";
    const hash = createHash("sha256").update(read(entries.get(file).source).replace(/\r\n/g, "\n")).digest("hex").slice(0, 12);
    for (const prefix of ["/", "../", "../../"]) {
      const src = prefix + file;
      assert.equal(version('<script defer src="' + src + '?v=old"></script>'), '<script defer src="' + src + '?v=' + hash + '"></script>');
    }
  }
});

const ids = (html) => [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
for (const [route, html] of Object.entries(pages))
  test("Navegação, mídia, privacidade e contatos em " + route, () => {
    const baseline = read(route.slice(1) + "index.html");
    assert.ok(
      html.replace(/href="([^"]+)" rel="canonical"/, 'rel="canonical" href="$1"').includes(
        'rel="canonical" href="https://draamandaschroeder.com.br' + route + '"',
      ),
    );
    assert.equal(html.match(/<h1\b/g)?.length, 1);
    assert.equal(html.match(/<main\b/g)?.length, 1);
    const footers = html.match(/<footer\b[\s\S]*?<\/footer>/g) || [];
    assert.equal(footers.length, 1);
    assert.equal(footers[0].match(/<a href="\/lifting-cervical\/">Lifting cervical<\/a>/g)?.length, 1);
    assert.equal(ids(html).length, new Set(ids(html)).size);
    for (const id of ids(baseline))
      assert.ok(ids(html).includes(id), route + "#" + id);
    for (const [, href] of html.matchAll(/<a\s[^>]*?href="([^"]+)"/g)) {
      const { origin, pathname, hash } = new URL(
        href,
        "https://example.org" + route,
      );
      if (origin === "https://example.org" && hash && pages[pathname])
        assert.ok(
          ids(pages[pathname]).includes(hash.slice(1)),
          route + " -> " + href,
        );
    }
    const procedure = baseline.match(/<html[^>]*data-procedure="([^"]+)"/)[1];
    const links = [
      ...html.matchAll(
        /<a\s[^>]*?href="https:\/\/wa\.me\/(\d+)\?text=([^"]+)"[^>]*>/g,
      ),
    ];
    assert.ok(links.length >= 6);
    assert.equal(links.length, html.match(/data-chat=/g).length);
    for (const [a, number, text] of links) {
      assert.equal(number, "5511961957144");
      assert.match(a, /data-track="whatsapp"/);
      assert.ok(a.includes('data-procedure="' + procedure + '"'));
      assert.match(a, /data-cta-location="\w+"/);
      if (a.includes('data-chat="agenda"'))
        assert.match(decodeURIComponent(text), /horários/);
      if (a.includes('data-chat="preco"'))
        assert.match(decodeURIComponent(text), Object.values(areaRoutes).includes(route) ? /orçamento/ : /valor/);
    }
    for (const asset of [
      "tracking-config",
      "tracking-loader",
      "conversion-tracking",
    ]) {
      const tag = baseline.match(
        new RegExp(
          '<script[^>]+src="[^"]*/' + asset + '\\.js[^"]*"[^>]*></script>',
        ),
      )[0];
      const expected = asset === "conversion-tracking"
        ? tag.replace(/\.js\?v=[^"]+/, ".js?v=20261212-face") : tag;
      assert.equal(html.split(expected).length, 2);
    }
    assert.match(html, /data-privacy-settings/);
    if (!Object.values(areaRoutes).includes(route) || [routes.mama, routes["contorno-corporal"]].includes(route)) {
      assert.match(html, /id="daniel-added"/);
      assert.match(html, /sem custo adicional/);
      assert.match(html, /InCor/);
      assert.match(html, /Einstein/);
    }
    assert.match(html, /R\$\s*500/);
    assert.doesNotMatch(
      html,
      /foto2|vista-interna|prévia de navegação|simulação local|Face%20|\.html#|propostas\.js|FAQPage|lastReviewed/i,
    );
    assert.doesNotMatch(html.replace(/<section class="cg"[\s\S]*?<\/section>/g, ""), /resultado-\d+\.webp/);
    for (const [tag] of html.matchAll(/<(?:img|video)\b[^>]*>/g)) {
      assert.match(tag, /width="[1-9]\d*"/);
      assert.match(tag, /height="[1-9]\d*"/);
      if (tag.startsWith("<video")) assert.match(tag, /poster="/);
    }
  });
test("Atalhos específicos e segunda opinião", () => {
  assert.match(pages[routes.blefaroplastia], /href="#bolsas"/);
  assert.match(pages[routes["lifting-facial"]], /href="#recuperacao"/);
  assert.match(pages[routes.avaliacao], /data-chat="opiniao"/);
  for (const route of [
    routes["preco-lifting"],
    routes["preco-blefaroplastia"],
  ]) {
    for (const id of ["pending", "comparar", "pagamento"])
      assert.ok(ids(pages[route]).includes(id));
    assert.match(pages[route], /href="\/avaliacao-facial\/#resultados"/);
  }
});

test("Os guias identificam o preço da consulta uma vez e mantêm as escolhas sem expor processos internos", () => {
  for (const [name, intent] of [
    ["preco-lifting", "price_range_reference"],
    ["preco-blefaroplastia", "price_planning"],
  ]) {
    const opening = pages[routes[name]].split('<section class="hero"')[1].split("</section>")[0];
    const amount = opening.indexOf('Consulta com a Dra. Amanda <b>R$ 500</b>');
    assert.ok(amount > 0 && amount < opening.indexOf("Como é a consulta?"), name);
    assert.match(opening, /orçamento da cirurgia vem depois da avaliação/);
    assert.doesNotMatch(opening, /consulta-escopo|scope-note|v-explain|Esse valor é da consulta/);
    assert.deepEqual([...opening.matchAll(/name="scope" value="(\d)"/g)].map(m => m[1]).sort(), ["0","1","2","3"]);
    const intents = [...opening.slice(0, amount).matchAll(/data-prefill-intent="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(intents, [intent, "consultation"]);
    assert.equal(opening.match(/R\$/g)?.length, 1);
    const guide = pages[routes[name]];
    assert.equal(guide.match(/Quando recebo o orçamento\?/g)?.length, 1, name);
    assert.match(guide, /Quando recebo o orçamento\?[\s\S]*?Depois da consulta, se houver indicação de cirurgia\./);
  }
  assert.doesNotMatch(read("scripts/face/face.js"), /confere o pedido|Consultar a equipe|scope-note/);
});

test("Os textos de todas as páginas apresentam a médica como Dra. Amanda", () => {
  const entries = planSiteOutput(root, planStaticArtifact({ root }).files);
  for (const [file, entry] of entries) {
    if (!file.endsWith("index.html")) continue;
    const html = entry.name ? render(entry.name) : staticCases(file, read(entry.source));
    const copy = html.replace(/<[^>]+>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/\s+/g, " ");
    assert.doesNotMatch(copy, /(?<!Dra\. )\bAmanda\b|Dra\. Dra\. Amanda/, file);
  }
  assert.match(pages["/"], /A primeira consulta com a Dra\. Amanda é cobrada à parte/);
});

test("O site identifica a médica que avalia, opera e acompanha os retornos", () => {
  for (const route of [routes.inicio, routes.amanda, routes["contorno-corporal"], "/conteudos/consulta-cirurgia-plastica/"]) {
    const html = pages[route] || read(route.slice(1) + "index.html");
    const copy = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    assert.match(copy, /Dra\. Amanda .{0,180}(?:opera\b|realiza (?:a cirurgia|o procedimento)) e acompanha.{0,40}retornos/, route);
  }
});

test("A página de consulta mantém o vídeo de naturalidade e oferece o lifting completo também no celular", () => {
  const article = read("conteudos/consulta-cirurgia-plastica/index.html");
  assert.match(article, /Como a Dra\. Amanda pensa sobre naturalidade[\s\S]+medo-de-resultados-exagerados\.mp4/);
  const video = article.match(/<article [^>]*aria-labelledby="video-lifting"[^>]*>[\s\S]*?<\/article>/)?.[0];
  assert.ok(video);
  const asset = "campanhas/assets/conteudos/videos/lifting-facial-indicacao.mp4";
  assert.ok(video.includes('href="../../' + asset + '"'));
  assert.ok(video.includes('<source src="../../' + asset + '" type="video/mp4">'));
  assert.match(video, /<video [^>]*controls playsinline preload="none"[^>]*lifting-facial-indicacao-poster\.webp/);
  assert.ok(!video.includes("autoplay"));
  // Cópia revisada de 64 s. A versão antiga truncada em 50 s tem o mesmo nome.
  assert.equal(createHash("sha256").update(readFileSync(path.join(root, asset))).digest("hex"),
    "0975b02fcd7405c5ab9fb92b83a89bc96e9161cfa9de1c527664642b6a0f3ca2");
});

test("the seven openings use the reviewed copy and keep review-only tools private", () => {
  for (const [name, route] of Object.entries(routes)) {
    const html = pages[route];
    if (Object.hasOwn(areaRoutes, name)) continue;
    const opening = html.split('<section class="hero"')[1].split("</section>")[0];
    assert.match(opening, /Pedir horários/);
    assert.match(opening, /Unicamp/);
    assert.match(opening, /Einstein/);
    assert.match(opening, /R\$\s*500/);
    assert.match(html, /Tirar uma dúvida/);
    assert.doesNotMatch(html, /(?:v-consent|conversa\.js|conversa\.css|pc-data|id="show"|liv-return|\.html\?visita=|simulador|R\$\s*\d+\s*mil|J1_)/i);
    if (name.startsWith("preco-")) {
      assert.match(opening, /Perguntar sobre valores/);
      assert.match(opening, /<small>\(opcional\)<\/small>/);
      assert.match(opening, /Como é a consulta\?/);
      assert.match(opening, /<fieldset class="choice">[\s\S]*Ainda não sei/);
      assert.doesNotMatch(opening, /A referência geral|class="v-note"/);
    }
  }
  assert.match(pages[routes["lifting-facial"]], /E a minha expressão\?/);
  assert.match(pages[routes.blefaroplastia], /O que muda no olhar\?/);
  assert.match(pages[routes.amanda], /A Dra\. Amanda faz o exame/);
  assert.match(pages[routes.inicio], /Escolha por interesse/);
  assert.match(pages[routes.inicio], /mesmo sem saber qual cirurgia procurar/);
  assert.match(pages[routes.amanda], /href="#consulta"\s*>Como é a consulta\?/);
  assert.match(pages[routes.avaliacao], /inclusive a de esperar/);
});

test("Somente o início antecipa o acompanhamento, destaca a inclusão da cardiologia e deixa os guias após a consulta", () => {
  const home = pages["/"];
  const bio = home.split('id="medica"')[1].split("</section>")[0].replace(/\s+/g, " ");
  assert.match(bio, /o que é possível mudar e quais são os limites.*quem opera e acompanha sua recuperação/);
  assert.match(bio, /Unicamp.*Sociedade Brasileira de Cirurgia Plástica/);
  const team = home.split('id="daniel-added"')[1].split("</section>")[0].replace(/\s+/g, " ");
  const [visible, training] = team.split('<details class="team-training">');
  assert.match(visible, /CRM-SP 199104.*RQE 145565/);
  assert.match(visible, /Quando indicada.*incluída no valor da cirurgia, sem custo adicional.*avalia a saúde do coração/);
  assert.match(visible, /cobrada à parte.*não substitui a avaliação anestésica.*exames, confira no orçamento/);
  assert.doesNotMatch(visible, /HC-FMUSP/);
  assert.match(training, /Formação do Dr\. Daniel.*Medicina na USP.*HC-FMUSP.*Cardiologia no InCor/);
  const visit = home.split('id="consulta"')[1].split('class="prices"')[0];
  assert.match(visit, /vale a pena esperar[\s\S]*?riscos[\s\S]*?recuperação e os custos/);
  assert.match(visit, /Consulta particular[\s\S]*?R\$ 500[\s\S]*?Como saber o valor da cirurgia/);
  assert.equal((home.split('class="prices"')[1].split('id="clinica-liv"')[0].match(/href="\/conteudos\/quanto-custa-/g) || []).length, 4);
  for (const [route, html] of Object.entries(pages)) {
    assert.doesNotMatch(html, /<!-- (?:cardiologia:|primeira consulta -->)/, route);
    assert.equal(html.includes('class="team-training"'), route === "/", route);
  }
  const profile = pages[routes.amanda];
  assert.match(profile, /HC-FMUSP[\s\S]*?incluída no valor da[\s\S]*?id="consulta"[\s\S]*?class="prices"[\s\S]*?id="clinica"[\s\S]*?id="areas"/);
});

test("Início e perfil oferecem caminhos por região e preservam o motivo do contato", () => {
  for (const [name, route] of Object.entries(routes)) {
    const html = pages[route];
    if (Object.hasOwn(areaRoutes, name)) continue;
    const institutional = name === "inicio" || name === "amanda";
    assert.equal(html.includes('/campanhas/face/institucional.css'), institutional);
    assert.equal(html.includes('/campanhas/face/face.css'), !institutional);
    if (!institutional) continue;

    const areas = html.match(/<nav id="areas"[^>]*>[\s\S]*?<\/nav>/)?.[0];
    assert.ok(areas);
    for (const path of ["/avaliacao-facial/", "/mama/", "/contorno-corporal/", "/procedimentos/"])
      assert.ok(areas.includes('href="' + path + '"'), route + " → " + path);
    if (name === "inicio") {
      assert.match(html, /<h1>Cirurgia plástica\s*<em>Face, mamas e corpo<\/em>/);
      assert.ok(html.indexOf(areas) > html.indexOf('id="clinica"'));
      assert.equal((html.match(/id="areas"/g) || []).length, 1);
      assert.equal((areas.match(/class="row"/g) || []).length, 4);
      assert.ok(html.includes('href="/dra-amanda-schroeder/"'));
    } else {
      assert.match(html, /<h1>Dra. Amanda\s*<em>Schroeder<\/em>/);
      assert.match(html, /face,\s+das mamas e do contorno corporal/);
      for (const id of ["formacao", "planejamento", "pesquisa"]) assert.ok(ids(html).includes(id));
    }
    for (const film of ["amanda", "clinica"])
      assert.equal(html.split('data-film="' + film + '"').length, 2);
    assert.match(html, /id="menubtn"\s+class="menutog"/);
    assert.match(html, /id="contactbar" class="dock" hidden/);
    assert.doesNotMatch(html, /@@|data-choice=|data-chat="(?:custos|duvida)"|data:image|id="modal"/);
    const contacts = [...html.matchAll(/<a\s[^>]*data-chat="([^"]+)"[^>]*data-cta-location="([^"]+)"[^>]*href="([^"]+)"[^>]*>/g)];
    assert.equal(contacts.length, html.match(/data-chat=/g).length);
    const locations = contacts.map(([, , location]) => location);
    for (const location of ["header", "hero", "final", "consultation", "price_explanation", "final_cta", "sticky", "sticky_question"])
      assert.ok(locations.includes(location), location);
    for (const [, chat, location, url] of contacts) {
      const message = new URL(url).searchParams.get("text");
      const agenda = ["hero", "final", "final_cta", "sticky"].includes(location);
      assert.equal(chat, agenda ? "agenda" : "equipe");
      assert.match(message, /Dra\. Amanda/);
      assert.match(message, agenda ? /horários/ : location === "price_explanation" ? /orçamento/ : /dúvida/);
      assert.doesNotMatch(message, /lifting|blefaroplastia|facial|GCLID|Ref\./i);
    }
  }
});

for (const [name, route] of Object.entries(areaRoutes)) {
  test("Conteúdo, custos e motivos de contato em " + route, () => {
    const html = pages[route];
    assert.match(html, /institucional\.css/);
    assert.match(html, /areas\.css/);
    assert.match(html, /areas\.js/);
    assert.doesNotMatch(html, /<!-- (icone|caso|contato|guia-|rodape|barra)|@@|data-local=|data:image|data-choice=|id="modal"|wa\.me\/[^?]+\?text=.*J1_/);
    const hero = html.split('data-section="hero"')[1].split("</section>")[0];
    assert.match(hero, /Pedir horários/);
    assert.match(hero, /R\$\s*500/);
    const subject = name.includes("mama") ? "cirurgia de mama" : "cirurgia de contorno corporal";
    for (const [,kind,href] of html.matchAll(/data-chat="(\w+)"[^>]*href="([^"]+)"/g)) {
      const message = new URL(href).searchParams.get("text");
      assert.match(message, /Dra\. Amanda/);
      if (name !== "procedimentos") assert.ok(message.includes(subject), message);
      assert.doesNotMatch(message, /lifting|blefaroplastia|Ref\.|JID|GCLID|íntima/i);
      if (kind === "equipe") assert.match(message, /dúvida/);
    }
    if (name.startsWith("custos-")) {
      assert.match(hero, /Perguntar sobre custos/);
      assert.equal(html.match(/type="checkbox"/g).length, 8);
      for (const id of ["total", "pending", "reset", "selected", "comparar", "pagamento", "feedback"])
        assert.ok(ids(html).includes(id), id);
      assert.match(html, /Pix ou débito/);
      assert.match(html.replace(/\s+/g, " "), /até a data da cirurgia/);
      assert.ok(html.includes('data-track-id="' + (name === "custos-mama" ? "breast" : "body") + '_procedure_overview"'));
    } else if (name === "procedimentos") {
      for (const id of ["face", "mamas", "corpo", "nao-cirurgicos", "intima"])
        assert.ok(hero.includes('href="#' + id + '"'));
      assert.ok(html.includes('href="/ninfoplastia/"'));
    } else {
      assert.equal(html.match(/data-tab="/g).length, 4);
      for (const [,id] of html.matchAll(/aria-controls="([^"]+)"/g)) assert.ok(ids(html).includes(id), id);
      assert.match(html, /Caso real autorizado/);
      assert.match(html, /Resultados insatisfatórios/);
      assert.equal(html.match(/src="\/campanhas\/assets\/resultados\//g).length, 3);
      assert.ok(hero.includes('href="' + (name === "mama" ? routes["custos-mama"] : routes["custos-corpo"]) + '"'));
    }
  });
}

// Caminhos observados em 12/09–15/12 e na configuração das campanhas.
// A mesma página atende tráfego direto, pesquisa e anúncios, sem inspecionar UTMs.
const adPaths = [
  "/",
  "/abdominoplastia/",
  "/avaliacao-facial/",
  "/blefaroplastia/",
  "/conteudos/consulta-cirurgia-plastica/",
  "/conteudos/lipoaspiracao-ou-abdominoplastia/",
  "/conteudos/mastopexia-com-ou-sem-protese/",
  "/conteudos/papada-contorno-cervical/",
  "/conteudos/quanto-custa-blefaroplastia-sao-paulo/",
  "/conteudos/quanto-custa-cirurgia-plastica-corporal-sao-paulo/",
  "/conteudos/quanto-custa-cirurgia-plastica-mama-sao-paulo/",
  "/conteudos/quanto-custa-lifting-cervical-sao-paulo/",
  "/conteudos/quanto-custa-lifting-facial-sao-paulo/",
  "/conteudos/seguranca-cirurgia-plastica/",
  "/lifting-cervical/",
  "/lifting-facial/",
  "/lipo-de-papada/",
  "/lipoaspiracao/",
  "/mama/",
  "/mamoplastia-redutora/",
  "/mastopexia/",
  "/otoplastia-adulto/",
  "/otoplastia-infantil/",
  "/otoplastia/",
  "/protese-de-mama/"
];
const builtPage = route => {
  const file = route.slice(1) + "index.html";
  return pages[route] || staticCases(file, read(file));
};
const photos = html => Array.from(html.matchAll(/<img[^>]*?src="[^"]*?assets\/resultados\/([^"]+)"/g), m => m[1]);

test("As fotos clínicas fora das galerias ficam no acervo local e sem links no pacote público", () => {
  const originals = [
    "antes-depois-mama-abdomen-frente.jpg",
    "antes-depois-mama-abdomen-obliqua.jpg",
    "antes-depois-mama-abdomen-perfil.jpg",
    "blefaro-antes-depois.jpg",
    "cicatriz-blefaroplastia-01-site.webp",
    "cicatriz-blefaroplastia-02-site.webp",
    "lipomamaeabdomen-02-site.webp",
    "resultados/lifting-facial-resultado-01.png",
    "resultados/otoplastia-antes.webp",
    "resultados/otoplastia-caso-02-antes.webp",
    "resultados/otoplastia-caso-02-depois.webp",
    "resultados/otoplastia-depois.webp",
  ];
  const entries = planSiteOutput(root, planStaticArtifact({ root }).files);
  const manifest = new Set(JSON.parse(read("ops/static-public-paths.json")));
  for (const name of originals) {
    const file = "campanhas/assets/" + name;
    assert.ok(existsSync(path.join(root, file)), file);
    assert.ok(!entries.has(file), file);
    assert.ok(!manifest.has(file), file);
  }
  const names = originals.map(name => path.basename(name));
  for (const [file, entry] of entries) {
    if (!/\.(?:html|js|css|xml|json|txt|svg)$/.test(file) && file !== "_redirects") continue;
    const text = file.endsWith("index.html")
      ? campaignEntry(file, builtPage("/" + file.replace(/index\.html$/, "")))
      : read(entry.source);
    for (const name of names) assert.ok(!text.includes(name), file + " → " + name);
  }
});

test("O cache e a indexação das fotos clínicas públicas não afetam as páginas", () => {
  const rules = read("_headers").replace(/^#.*$/gm, "").trim().split(/\r?\n\s*\r?\n/).map(block => {
    const [pattern, ...headers] = block.trim().split(/\r?\n/);
    return { path: new RegExp("^" + pattern.replaceAll(".", "\\.").replaceAll("*", ".*") + "$"), headers };
  });
  const headers = url => rules.filter(rule => rule.path.test(url)).flatMap(rule => rule.headers).join("\n");
  const files = planStaticArtifact({ root }).files;
  const images = files.filter(file =>
    /^campanhas\/assets\/(?:resultados\/|preenchimento-|botox-pescoco-|rejuvenescimento-orelha-)/.test(file));
  assert.equal(images.length, 22);
  assert.ok(!files.some(file => file.includes("antes-depois-mama-abdomen-")));
  for (const file of images) {
    const policy = headers("/" + file);
    assert.match(policy, /Cache-Control: private, no-store/, file);
    assert.match(policy, /X-Robots-Tag: noindex/, file);
    assert.doesNotMatch(policy, /immutable|public|max-age/, file);
  }
  for (const file of files.filter(name => name.endsWith("index.html"))) {
    for (const url of ["/" + file, "/" + file.replace(/index\.html$/, "")])
      assert.doesNotMatch(headers(url), /noindex|no-store/, url);
  }
});

test("Apenas o caso combinado exige confirmação antes de carregar as fotos nas 12 páginas", () => {
  let count = 0;
  for (const file of planStaticArtifact({ root }).files.filter(name => name.endsWith("index.html"))) {
    const html = campaignEntry(file, builtPage("/" + file.replace(/index\.html$/, "")));
    const files = photos(html).filter(name => name.startsWith("antes-depois-mama-abdomen-"));
    if (!files.length) {
      assert.doesNotMatch(html, /data-combined-case|data-case-photo|class="cg-age"/, file);
      continue;
    }
    count++;
    const panel = html.match(/<details\b[^>]*data-combined-case[^>]*>[\s\S]*?<\/details>/)?.[0] || "";
    const [summary, content] = panel.split("</summary>");
    assert.match(summary, /<summary[^>]*class="cg-access">[\s\S]*?<strong>Antes e depois<\/strong>/, file);
    assert.match(summary, /Acesso exclusivo a maiores de 18 anos\.[\s\S]*?Confirmar idade e ver fotos/, file);
    assert.equal(html.split("Acesso exclusivo a maiores de 18 anos.").length, 2, file);
    assert.match(summary, /Fechar fotos/, file);
    assert.doesNotMatch(summary, /<a |<button/, file);
    assert.doesNotMatch(summary, /<details[^>]*\bopen\b|<img/, file);
    assert.doesNotMatch(content, /\sid="cg-heading"/, file);
    const views = file === "abdominoplastia/index.html" ? ["frente", "perfil"] : ["frente", "obliqua", "perfil"];
    assert.deepEqual(files, views.map(view => "antes-depois-mama-abdomen-" + view + ".webp"), file);
    const inert = content.match(/<template data-case-photo><img[^>]+><\/template>/g) || [];
    assert.deepEqual(photos(inert.join("")), files, file);
    assert.doesNotMatch(html.replace(/<template data-case-photo>[\s\S]*?<\/template>/g, ""), /antes-depois-mama-abdomen-/, file);
  }
  assert.equal(count, 12);
});

test("Fotos do caso combinado exigem declaração na mesma origem e uma vista válida", async () => {
  const origin = "https://example.test";
  const headers = { origin, "X-Case-Access": "over-18", "X-Case-View": "frente" };
  const call = (method, changes = {}) => casePhoto(new Request(origin + "/.netlify/functions/case-photo",
    { method, headers: { ...headers, ...changes } }));
  for (const method of ["GET", "HEAD", "OPTIONS"]) assert.equal((await call(method)).status, 405);
  for (const change of [{ origin: "null" }, { "Sec-Fetch-Site": "cross-site" }, { "X-Case-Access": "" }])
    assert.equal((await call("POST", change)).status, 403);
  assert.equal((await call("POST", { "X-Case-View": "../" })).status, 400);
  for (const view of ["frente", "obliqua", "perfil"]) {
    const res = await call("POST", { "X-Case-View": view });
    assert.equal(res.headers.get("Content-Type"), "image/webp");
    assert.match(res.headers.get("Cache-Control"), /no-store/);
    assert.match(res.headers.get("X-Robots-Tag"), /noindex/);
    const file = "campanhas/assets/resultados/antes-depois-mama-abdomen-" + view + ".webp";
    assert.ok(read("netlify.toml").includes(file));
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), readFileSync(path.join(root, file)));
  }
});

test("Uma âncora não confirma a idade e a volta pelo histórico não mantém as fotos abertas", async () => {
  const handlers = {};
  const image = { dataset: { caseView: "frente" }, removeAttribute() { delete this.src; } };
  let calls = 0;
  const status = { setAttribute() {} };
  const source = {
    content: { querySelector: () => image, append: () => { image.visible = false; } },
    after: () => { image.visible = true; },
  };
  const fold = {
    id: "resultados", open: false, setAttribute() {}, removeAttribute() {},
    hasAttribute: name => name === "data-combined-case",
    querySelectorAll: () => [source],
    querySelector: () => ({ querySelector: () => ({ append() {} }), addEventListener: (event, fn) => { handlers[event] = fn; } }),
  };
  runInNewContext(read("campanhas/galeria.js"), {
    AbortController, URL,
    fetch: async () => ++calls === 1 ? new Response("test", { headers: { "Content-Type": "image/webp" } }) : new Response(null, { status: 503 }),
    document: { createElement: () => status, querySelectorAll: selector => selector.includes("details") ? [fold] : [] },
    window: { addEventListener: (event, fn) => { handlers[event] = fn; } },
    location: { hash: "#resultados" },
  });
  assert.ok(!fold.open && !image.visible);
  assert.equal(calls, 0);
  await handlers.click({ preventDefault() {} });
  assert.ok(fold.open && image.visible && image.src.startsWith("blob:"));
  handlers.pagehide();
  assert.ok(!fold.open && !image.visible && !image.src);
  await handlers.click({ preventDefault() {} });
  assert.ok(!fold.open && !image.visible && !image.src);
  assert.match(status.textContent, /tentar novamente/);
});

test("O JavaScript da abdominoplastia preserva a nota de riscos e a possibilidade de revisão", () => {
  const html = builtPage("/abdominoplastia/");
  const text = html.match(/<p class="disclaimer">([^<]*Resultados insatisfatórios[^<]*)<\/p>/)[1];
  assert.match(text, /intercorrências e complicações.*necessidade de revisão/);
  assert.match(html, /data-combined-case>[\s\S]*?Abdominoplastia com cirurgia das mamas[\s\S]*?a mesma paciente de frente e de perfil[\s\S]*?class="disclaimer">[^<]+<\/p>[\s\S]*?<\/details>/);
  assert.doesNotMatch(html, /Este caso mostra mama e abdome operados juntos/);
  const note = { textContent: text };
  const results = { querySelector: selector => selector === ".disclaimer" ? note : null };
  const refine = read("campanhas/site-enhancements.js").match(/function refineResults\([\s\S]*?\n  \}/)[0];
  runInNewContext("(" + refine + ")(main, {})", {
    document: { documentElement: { dataset: { procedure: "abdominoplastia" } }, querySelector: () => null },
    main: { querySelector: () => results },
  });
  assert.equal(note.textContent, text);
});

test("Todos os destinos com tráfego ou cadastrados exibem fotos, contexto e acesso à consulta", () => {
  const before = new Set();
  const after = new Set();
  for (const route of [...adPaths, "/procedimentos/", "/contorno-corporal/", "/mastopexia-com-protese/"]) {
    const file = route.slice(1) + "index.html";
    const html = builtPage(route);
    assert.match(html, /Na consulta, a Dra\. Amanda pode mostrar outros resultados/, route);
    assert.match(html, /antes e (?:<em>)?depois/i, route);
    assert.match(html, /href="\/campanhas\/galeria\.css"/, route);
    assert.ok(photos(html).length > 0, route);
    assert.doesNotMatch(html, /lifting-facial-caso-03-/, route);
    assert.equal(new Set(ids(html)).size, ids(html).length, route);
    assert.equal(new Set(photos(html)).size, photos(html).length, route);
    assert.doesNotMatch(html, /drive\.google\.com|Documento de Daniel|<!-- fotos /);
    assert.doesNotMatch(read(file), /lifting-facial-caso-03-/, file);
    for (const photo of photos(read(file))) before.add(photo);
    for (const photo of photos(html)) after.add(photo);
    for (const [, href] of html.matchAll(/<a[^>]*\bhref="(\/[^"#]*#[^"]+|#[^"]+)"/g)) {
      const url = new URL(href, "https://example.org" + route);
      if (url.hash && ["#antes-e-depois","#resultados","#caso-real","#consulta"].includes(url.hash))
        assert.ok(ids(builtPage(url.pathname)).includes(url.hash.slice(1)), route + " → " + href);
    }
  }
  assert.deepEqual([...before].filter(f => !after.has(f)), []);
  assert.deepEqual([...after].filter(f => !before.has(f)).sort(), [
    "face-pescoco-06-obliqua.webp", "face-pescoco-06-perfil.webp",
    "face-pescoco-07-obliqua.webp",
  ]);
});

test("As duas vistas de cada lifting ficam juntas e o assunto de cada anúncio é respeitado", () => {
  for (const route of ["/", "/lifting-facial/", "/lifting-cervical/", "/avaliacao-facial/",
    routes["preco-lifting"], "/conteudos/quanto-custa-lifting-cervical-sao-paulo/"]) {
    const html = builtPage(route);
    const items = html.split('<div class="cg-case"').slice(1);
    const cervical = route.includes("lifting-cervical");
    assert.equal(items.length, cervical ? 4 : 5, route);
    assert.deepEqual(photos(items[1]), [cervical ? "lifting-cervical-caso-05.webp" : "lifting-facial-resultado-02.webp"], route);
    for (const [i, id] of [[0, "06"], [2, "07"]]) {
      assert.deepEqual(photos(items[i]), ["perfil","obliqua"].map(v => "face-pescoco-" + id + "-" + v + ".webp"));
      assert.ok(items[i].includes('data-label="Lifting facial e cervical"'));
      assert.equal(items[i].match(/data-angle=/g).length, 2);
    }
    assert.match(html, /<script defer src="\/campanhas\/galeria.js"/);
    assert.match(html, /hematoma/);
    assert.ok(!photos(html).includes("lifting-facial-resultado-01.webp") || !photos(html).includes("lifting-facial-caso-05.jpg"));
  }
  for (const route of [routes.blefaroplastia, routes["preco-blefaroplastia"]]) {
    assert.equal(photos(pages[route]).length, 3);
    assert.ok(photos(pages[route]).every(f => f.startsWith("blefaro")));
  }
  for (const route of [routes["custos-mama"], routes["custos-corpo"], "/lipoaspiracao/"]) {
    const html = builtPage(route);
    assert.match(html, /<details class="cg-fold"/);
    assert.match(html, /cirurgia combinada de mama e abdômen/i);
    assert.match(html, /não mostram o efeito de uma técnica isolada/);
    assert.equal(html.match(/class="cg-case"/g).length, 1);
  }
  assert.match(pages["/"], /id="medica"[\s\S]*?id="corpo"[\s\S]*?id="resultados"[\s\S]*?id="consulta"/);
  assert.match(pages["/avaliacao-facial/"], /id="resultados"[^>]*>[\s\S]*?segunda opinião/i);
  const injectable = builtPage("/injetaveis/");
  assert.match(injectable, /pode mostrar outros resultados/);
  assert.equal(injectable.match(/alt="Antes e depois de preenchimento/g).length, 3);
  assert.ok(!injectable.includes("face-pescoco-0"));
  for (const route of [routes["preco-lifting"], routes["preco-blefaroplastia"]]) {
    assert.match(pages[route], /href="#antes-e-depois">Antes e depois/);
    assert.match(pages[route], /<details class="cg-fold" id="antes-e-depois"/);
  }
  assert.throws(() => staticCases("lifting-cervical/index.html", "<main></main>"), /posicionar/);
  assert.equal(staticCases("privacidade/index.html", "<main></main>"), "<main></main>");
});


test("Páginas de mama só apresentam o caso combinado identificado, por ação da pessoa", () => {
  for (const page of ["mastopexia", "mastopexia-com-protese", "mamoplastia-redutora", "protese-de-mama"]) {
    const html = builtPage("/" + page + "/");
    assert.match(html, /<details class="cg-fold" id="resultados" data-combined-case><summary id="cg-heading" class="cg-access">[\s\S]*?Cirurgia combinada de mama e abdômen/);
    assert.equal(photos(html).length, 3);
    assert.match(html, /site-enhancements\.js\?v=20261215-casos/);
    assert.ok(!html.includes('data-section="results" id="resultados"'));
  }
});

test("Os endereços com âncora dos anúncios preservam a seção de destino", () => {
  for (const address of [
    "/#clinica-liv",
    "/#quem-conduz",
    "/#rejuvenescimento-facial",
    "/#resultados",
    "/#sobre",
    "/avaliacao-facial/#consulta",
    "/lifting-cervical/#consulta",
    "/otoplastia-adulto/#anatomia",
    "/otoplastia-adulto/#consulta",
    "/otoplastia-adulto/#recuperacao",
    "/otoplastia-adulto/#resultados",
    "/otoplastia-adulto/#valor-da-otoplastia",
    "/otoplastia-infantil/#consulta",
    "/otoplastia-infantil/#decisao",
    "/otoplastia-infantil/#recuperacao",
    "/otoplastia-infantil/#valor-da-otoplastia",
    "/otoplastia/#naturalidade"
  ]) {
    const [route, id] = address.split("#");
    assert.ok(ids(builtPage(route)).includes(id), address);
  }
  assert.match(pages["/"], /id="rejuvenescimento-facial"><\/span>\s*<details class="cg-fold home-cases" id="resultados">/);
});

test("Avaliações permanecem na página e reproduzem os trechos existentes sem abrir abas", () => {
  const quotes = html => (html.match(/<blockquote>[^<]+<\/blockquote>/g) || []).sort();
  const originals = quotes(read("index.html"));
  assert.equal(new Set(originals).size, 3);
  const featured = [routes.inicio, routes.mama, routes["contorno-corporal"]];
  const compact = [routes.amanda, routes.avaliacao, routes.blefaroplastia, routes["lifting-facial"],
    routes["preco-blefaroplastia"], routes["preco-lifting"]];
  for (const route of [...featured, ...compact]) {
    const html = pages[route];
    const panels = html.match(/<details class="am-reviews">[\s\S]*?<\/details>/g) || [];
    assert.equal(panels.length, 1, route);
    assert.deepEqual(quotes(html), originals, route);
    const panel = panels[0];
    assert.doesNotMatch(panel, /<a\b|<cite\b|<iframe\b|<script\b|data-track|onclick=/, route);
    if (featured.includes(route)) {
      const section = html.match(/<section\b[^>]*id="avaliacoes"[^>]*>[\s\S]*?<\/section>/)[0];
      assert.match(section, /Avaliações no Google[\s\S]*?<blockquote>[\s\S]*?<\/blockquote>\s*<details/, route);
      assert.match(panel, /Ler mais avaliações/, route);
      assert.equal(quotes(panel).length, 2, route);
    } else {
      assert.match(panel, /<summary>Avaliações de pacientes<\/summary>[\s\S]*?no Google/, route);
      assert.equal(quotes(panel).length, 3, route);
    }
  }
  assert.match(pages[routes.amanda], /id="pesquisa"[\s\S]*?<\/details>\s*<details class="am-reviews">/);
  for (const slug of ["injetaveis", "lifting-cervical", "lipo-de-papada", "otoplastia",
    "otoplastia-adulto", "otoplastia-infantil"]) {
    assert.equal(quotes(read(slug + "/index.html")).length, 3, slug);
  }
  assert.doesNotMatch(read("campanhas/site-enhancements.js"), /data-google-review-tabs|clinicReviewUrl/);
});

test("As 54 rotas mantêm zoom, retorno, atalhos e estilos, com perguntas locais e sem duplicar a apresentação", t => {
  const entries = planSiteOutput(root, planStaticArtifact({ root }).files);
  const css = "campanhas/face/leitura.css";
  const output = mkdtempSync(path.join(tmpdir(), "amanda-reading-"));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  const pages = [...entries].filter(([file]) => file.endsWith("index.html"));
  const navigationFiles = [...entries].filter(([file]) => file.startsWith("campanhas/face/navegacao."));
  const subset = new Map([...pages, [css, entries.get(css)], ...navigationFiles]);
  writeSiteOutput(root, output, subset);
  const styles = readFileSync(path.join(output, css), "utf8").replace(/\r\n/g, "\n");
  const digest = createHash("sha256").update(styles).digest("hex").slice(0, 12);
  assert.doesNotMatch(styles, /text-size-adjust:\s*none|overflow-x:\s*hidden/);
  assert.ok(pages.length >= 54);
  for (const [file] of pages) {
    const html = readFileSync(path.join(output, file), "utf8");
    const link = '<link rel="stylesheet" media="screen and (max-width: 767px)" href="/' + css + '?v=' + digest + '">';
    assert.equal(html.split(link).length, 2, file);
    assert.ok(html.includes(link + "\n</head>"), file);
    assert.match(html, /navegacao\.css\?v=[0-9a-f]{12}/, file);
    assert.match(html, /navegacao\.js\?v=[0-9a-f]{12}/, file);
    assert.equal(html.split('id="am-shortcuts"').length, 2, file);
    assert.doesNotMatch(html, /share\.google\/GGGUczihC6EOlCO4E|data-google-review-tabs|data-clinic-review-url/, file);
    const panels = [...html.matchAll(/<details class="am-answer[^"]*"><summary>([^<]+)<\/summary><div class="am-reply"><p>([^<]+)<\/p><a href="([^"]+)"[\s\S]*?<\/a><\/div><\/details>/g)];
    assert.equal(panels.length, html.split('<details class="am-answer').length - 1, file);
    assert.equal(panels.length > 0, file !== "privacidade/index.html", file);
    assert.equal(new Set(panels.map(([, title]) => title)).size, panels.length, file);
    for (const [, , , href] of panels) {
      const dest = new URL(href, "https://example.org/" + file.replace(/index\.html$/, ""));
      const target = dest.pathname.slice(1) + "index.html";
      assert.ok(subset.has(target), file + " → " + href);
      assert.ok(ids(readFileSync(path.join(output, target), "utf8")).includes(dest.hash.slice(1)), file + " → " + href);
    }
    const visit = html.match(/<section\b[^>]*id="consulta"[^>]*>[\s\S]*?<\/section>/)?.[0];
    if (visit && file !== "injetaveis/index.html") {
      const who = visit.search(/class="(?:visit-care|am-care(?: am-direct)?)"/);
      const action = visit.search(/class="fee"|https:\/\/wa\.me\//);
      assert.ok(who >= 0 && (action === -1 || who < action), file);
    }
    if (html.includes('class="article-related"')) {
      if (file === "conteudos/seguranca-cirurgia-plastica/index.html") {
        assert.match(html, /<section class="hero consultation-hero"[\s\S]*?data-track="whatsapp"[\s\S]*?Perguntar sobre o preparo/, file);
        assert.ok(!html.includes('href="#contato-artigo"'),file);
      } else {
        assert.equal(html.split('href="#contato-artigo"').length - 1, 1, file);
        assert.equal(html.split('id="contato-artigo"').length - 1, 1, file);
        assert.match(html, /<header class="article-hero container">[\s\S]*?href="#contato-artigo"[\s\S]*?<\/header>/, file);
        assert.match(html, /<aside class="article-aside" id="contato-artigo" tabindex="-1">[\s\S]*?data-track="whatsapp"/,file);
      }
      const related = html.indexOf('class="article-related"');
      assert.ok(related > html.indexOf('class="cta"') && related > html.indexOf('class="article-aside-card"'), file);
      assert.equal(html.split('class="container am-read-next"').length - 1, 1, file);
      const safety = html.indexOf('class="article-block article-safety"');
      if (safety >= 0) {
        for (const marker of ['class="am-prompt"', 'class="article-references"']) {
          assert.ok(!html.includes(marker) || safety < html.indexOf(marker), file);
        }
      }
    }
    if (html.includes('class="cg-bio"') || html.includes('id="medica" class="internal-trust-section"')) {
      assert.equal(html.split('id="medica"').length, 2, file);
      assert.ok(html.indexOf('id="medica"') < html.indexOf('id="consulta"'), file);
      assert.match(html, /id="medica"[\s\S]*?href="\/dra-amanda-schroeder\/">Perfil da Dra\. Amanda/, file);
      assert.doesNotMatch(html, /class="cg-bio"[\s\S]*?internal-trust-card/, file);
      if (file === "abdominoplastia/index.html") assert.match(html, /examina pele, parede abdominal, cicatrizes e gordura/);
      if (file === "lipoaspiracao/index.html") assert.match(html, /examina a distribuição da gordura, a pele e as proporções/);
    }
    if (file === "procedimentos/index.html") {
      assert.equal(html.split('id="medica"').length, 2);
      assert.doesNotMatch(html, /class="cg-bio"/);
      const bio = html.split('id="medica"')[1].split("</section>")[0];
      assert.match(bio, /Cirurgia Geral e Cirurgia Plástica na\s+Unicamp/);
      assert.match(bio, /primeira consulta, opera e acompanha você nos retornos/);
      assert.match(bio, /CRM-SP 191605 · RQE 110472/);
      assert.match(bio, /href="\/dra-amanda-schroeder\/"[\s\S]*?data-film="amanda"[\s\S]*?href="#consulta"/);
      assert.match(visit, /class="am-care am-direct"/);
    }
    assert.doesNotMatch(html, /<a href="https:\/\/draamandaschroeder\.com\.br\//, file);
    const menu = html.match(/<nav id="am-shortcuts"[\s\S]*?<\/nav>/)[0];
    for (const [, anchor] of menu.matchAll(/href="#([^"]+)"/g)) assert.ok(ids(html).includes(anchor), file + "#" + anchor);
    if (file === "index.html" || file === "dra-amanda-schroeder/index.html") {
      const gallery = file === "index.html" ? "#resultados" : "/#resultados";
      const header = html.match(/<nav id="menu"[\s\S]*?<\/nav>/)[0];
      for (const nav of [header, menu]) {
        const links = [...nav.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)];
        for (const [href, label] of [[gallery, "Antes e depois"], ["#consulta", "Consulta e horários"]]) {
          assert.deepEqual(links.filter(link => link[1] === href).map(link => link[2]), [label], file + href);
        }
        assert.ok(nav.indexOf(gallery) < nav.indexOf("#consulta"), file);
      }
    }
    if (file === "index.html") {
      const order = [
        'href="#medica">Sobre a cirurgiã', 'class="am-bio-areas"', 'href="#face">Face <span',
        'href="#mamas">Mamas <span', 'href="#corpo">Corpo <span', 'id="medica"', "é ela quem opera",
        ">Perfil da Dra. Amanda<", 'data-film="amanda"', 'class="am-options am-bio-links"',
        "<summary>Como é a consulta?",
        'id="face"', 'id="mamas"', 'id="corpo"', 'id="resultados"', 'id="equipe"',
        'id="daniel-added"', 'class="team-training"',
        'aria-label="Avaliações públicas"', 'id="consulta"', 'class="visit-care"', 'class="fee"',
        'class="faqs"', 'class="prices"', 'id="clinica-liv"', 'id="clinica"',
        'id="areas"', 'class="nudge"', 'data-cta-location="content"', '</main>',
      ];
      let previous = -1;
      for (const marker of order) {
        const position = html.indexOf(marker);
        assert.ok(position > previous, marker);
        previous = position;
      }
      assert.match(html, /class="am-origin" href="#topo"[^>]*>.*?Topo<\/a>/);
      assert.match(html, /href="#medica">A cirurgiã/);
      assert.match(html, /href="#medica" class="portrait"/);
      assert.match(html, /id="medica"[\s\S]*?href="\/dra-amanda-schroeder\/"\s*>Perfil da Dra\. Amanda/);
    } else {
      assert.equal(html.split('class="am-origin" href="/"').length, 3, file);
      assert.match(menu, /href="(?:#areas|#face|\/procedimentos\/)"/, file);
      assert.match(menu, /href="(?:\/?#consulta|#etapas)"/, file);
    }
    if (file === "dra-amanda-schroeder/index.html") {
      for (const section of ["formacao", "pesquisa"]) {
        assert.ok(html.includes('<details class="am-academic" id="' + section + '">'));
      }
      assert.match(html, /id="formacao"[\s\S]*?titulo-especialista-amanda.webp[\s\S]*?<\/details>/);
      assert.match(html, /id="pesquisa"[\s\S]*?Enxerto de gordura[\s\S]*?Contorno corporal[\s\S]*?<\/details>/);
      assert.match(html, /href="#topo"\s*>Voltar ao topo/);
    }
    assert.doesNotMatch(html, /<meta[^>]*name="viewport"[^>]*(?:user-scalable\s*=\s*no|maximum-scale\s*=\s*1\b)/i, file);
  }
});

test("O rodapé dos artigos mantém o acesso à política e as 54 páginas oferecem preferências de cookies", () => {
  const entries = planSiteOutput(root, planStaticArtifact({ root }).files);
  for (const [file, entry] of entries) {
    if (!file.endsWith("index.html")) continue;
    const html = entry.name ? render(entry.name) : read(entry.source);
    assert.equal(html.match(/<button\b[^>]*data-privacy-settings\b/g)?.length, 1, file);
    assert.match(html, /<a [^>]*href="[^"]*\/privacidade\/"/, file);
  }
  assert.doesNotMatch(read("campanhas/site-enhancements.css"), /footer a\[href="\.\.\/privacidade\/"\]\s*{\s*display:\s*none/);
  for (const file of ["campanhas/content-library.css", "otoplastia-adulto/index.html", "otoplastia-infantil/index.html"]) {
    assert.doesNotMatch(read(file), /(?:cl|ot[ia]2)-footer-links\s*{\s*display:\s*none/, file);
  }
  const footer = read("campanhas/site-enhancements.js");
  assert.match(footer, /privacyLink = navigation\.querySelector[\s\S]+navigation\.innerHTML[\s\S]+exploreGroup\.appendChild\(privacyLink\)/);
});

test("O paciente pode conferir a especialidade e saber quem acompanha a recuperação", () => {
  const path = "conteudos/como-escolher-cirurgiao-plastico/";
  const guide = read(path + "index.html");
  for (const html of [pages["/"], pages["/dra-amanda-schroeder/"]])
    assert.ok(html.includes('href="/' + path + '"'));
  for (const html of [pages["/dra-amanda-schroeder/"], guide]) {
    assert.match(html, /Registro de Qualificação de Especialista/);
    assert.match(html, /href="https:\/\/portal\.cfm\.org\.br\/busca-medicos\/"/);
    assert.match(html, /Cirurgia Plástica[^<]{0,60}110472/);
  }
  assert.match(guide, /quem vai me acompanhar[\s\S]*?complicação/i);
  assert.match(read("injetaveis/index.html"), /recomenda não aplicar/);
  assert.match(pages["/avaliacao-facial/"], /class="option"[^>]*>\s*Se algo me preocupar depois da alta/);
});

test("Listas de orçamento incluem formação e retornos, com totais válidos antes de carregar o JavaScript", () => {
  for (const name of ["preco-lifting", "preco-blefaroplastia", "custos-mama", "custos-corpo"]) {
    const checklist = pages[routes[name]].split('id="comparar"')[1].split("</section>")[0];
    const items = [...checklist.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label\s*>/g)].map(match => match[1]);
    assert.ok(items.some(item => /especialidade registrada no CRM/.test(item)), name);
    assert.ok(items.some(item => /acompanha depois da alta/.test(item)), name);
    assert.equal(items.length, checklist.match(/type="checkbox"/g)?.length, name);
    assert.ok(checklist.includes("0 de " + items.length + " "), name);
    if (name.startsWith("custos-"))
      assert.ok(checklist.includes('<progress max="' + items.length + '"'), name);
  }
});
