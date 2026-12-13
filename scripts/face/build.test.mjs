import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planSiteOutput } from "./render.mjs";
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
test("O pacote padrão e a prévia geram as mesmas sete páginas sem incluir material de revisão", () => {
  assert.equal(Object.keys(pages).length, 7);
  assert.equal(output, path.join(root, "tmp", "face-jornadas"));
  const { files } = planStaticArtifact({ root });
  const entries = planSiteOutput(root, files);
  assert.equal(entries.size, files.length + 9);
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
const ids = (html) => [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
for (const [route, html] of Object.entries(pages))
  test("Navegação, mídia, privacidade e contatos em " + route, () => {
    const baseline = read(route.slice(1) + "index.html");
    assert.ok(
      html.includes(
        'rel="canonical" href="https://draamandaschroeder.com.br' + route + '"',
      ),
    );
    assert.equal(html.match(/<h1\b/g)?.length, 1);
    assert.equal(html.match(/<main\b/g)?.length, 1);
    assert.equal(html.match(/<footer\b/g)?.length, 1);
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
        assert.match(decodeURIComponent(text), /valor/);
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
    assert.match(html, /id="daniel-added"/);
    assert.match(html, /sem custo adicional/);
    assert.match(html, /InCor/);
    assert.match(html, /Einstein/);
    assert.match(html, /R\$\s*500/);
    assert.doesNotMatch(
      html,
      /foto2|vista-interna|prévia de navegação|simulação local|Face%20|\.html#|resultado-\d+\.webp|propostas\.js|FAQPage|lastReviewed/i,
    );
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

test("the seven openings use the reviewed copy and keep review-only tools private", () => {
  for (const [name, route] of Object.entries(routes)) {
    const html = pages[route];
    const opening = html.split('<section class="hero"')[1].split("</section>")[0];
    assert.match(opening, /Pedir horários/);
    assert.match(opening, /Unicamp/);
    assert.match(opening, /Einstein/);
    assert.match(opening, /R\$\s*500/);
    assert.match(html, /Tirar uma dúvida/);
    assert.doesNotMatch(html, /(?:v-consent|conversa\.js|conversa\.css|pc-data|id="show"|liv-return|\.html\?visita=|simulador|R\$\s*\d+\s*mil|J1_)/i);
    if (name.startsWith("preco-")) {
      assert.match(opening, /Pedir valores/);
      assert.match(opening, /<small>\(opcional\)<\/small>/);
      assert.match(opening, /Como é a consulta\?/);
      assert.match(opening, /role="status".*class="v-note"/);
      assert.match(opening, /A referência geral/);
    }
  }
  assert.match(pages[routes["lifting-facial"]], /E a minha expressão\?/);
  assert.match(pages[routes.blefaroplastia], /O que muda no olhar\?/);
  assert.match(pages[routes.amanda], /É ela quem faz a avaliação/);
  assert.match(pages[routes.inicio], /Escolha por interesse/);
  assert.match(pages[routes.avaliacao], /inclusive a de esperar/);
});

test("Início e perfil oferecem caminhos por região e preservam o motivo do contato", () => {
  for (const [name, route] of Object.entries(routes)) {
    const html = pages[route];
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
      assert.ok(html.indexOf(areas) < html.indexOf('id="medica"'));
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
