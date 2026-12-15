import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { render, routes } from "./render.mjs";
import { staticCases } from "./galeria.mjs";
import { campaignEntry } from "./entradas.mjs";

const site = new Map();
function page(pathname) {
  if (site.has(pathname)) return site.get(pathname);
  const file = pathname.slice(1) + "index.html";
  const route = Object.keys(routes).find(key => routes[key] === pathname);
  const source = route ? render(route) : staticCases(file, readFileSync(new URL("../../" + file, import.meta.url), "utf8"));
  const result = campaignEntry(file, source);
  site.set(pathname, result);
  return result;
}
function link(html, name, base) {
  const href = html.match(new RegExp('<a class="' + name + '" href="([^"]+)"'))?.[1];
  assert.ok(href, name + " ausente em " + base);
  const url = new URL(href, new URL(base, "https://local.invalid"));
  assert.equal(url.origin, "https://local.invalid");
  const fragment = 'id="' + url.hash.slice(1) + '"';
  const dest = page(url.pathname);
  assert.equal(dest.split(fragment).length, 2, url.href);
  return { html: dest.slice(dest.indexOf(fragment)).split("</section>")[0], path: url.pathname };
}
function visit(path) {
  const doctor = link(page(path), "cg-meet", path);
  assert.match(doctor.html, /Dra\. Amanda/);
  const visit = link(doctor.html, "cg-route", doctor.path);
  if (path === "/avaliacao-facial/") {
    assert.match(visit.html, /id="etapas"/);
    assert.match(link(visit.html, "cg-fast", visit.path).html, /href="https:\/\/wa\.me\/5511961957144\?text=/);
  } else {
    assert.match(visit.html, /href="https:\/\/wa\.me\/5511961957144\?text=/, path);
  }
}

test("Início oferece escolha antes da primeira foto e preserva o caminho até o WhatsApp", () => {
  const html = page("/");
  const picker = html.match(/<section class="cg-pick"[\s\S]*?<\/section>/)?.[0];
  assert.ok(picker && !picker.includes("<img"));
  assert.ok(html.indexOf(picker) < html.indexOf('class="cg-view"'));
  assert.match(html, /<details class="cg-fold" id="visao-geral-face">/);
  const choices = [...picker.matchAll(/href="(\/[^"]+\/)#([^"]+)"/g)];
  assert.equal(new Set(choices.map(([, path]) => path)).size, 8);
  for (const [, path, id] of choices) {
    const target = page(path).split('id="' + id + '"')[1];
    assert.ok(target, path);
    assert.match(target.split(/<\/section>|<\/details>/)[0], /<img\b/, path);
    visit(path);
  }
});

test("As chamadas de avaliação facial usam as mesmas etapas e preservam o atalho de segunda opinião", () => {
  const html = page("/avaliacao-facial/");
  const links = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>\s*(?:<span>)?Como é a consulta\?/g)];
  assert.ok(links.length >= 2);
  assert.ok(links.every(([, href]) => href === "#etapas"));
  assert.ok(html.indexOf('id="antes-e-depois"') < html.indexOf('class="wrap dive'));
  assert.match(html, /href="#resultados"><span>Segunda opinião/);
  visit("/avaliacao-facial/");
});

test("Resultados próximos dos custos, da escolha da área e das aberturas de cirurgia", () => {
  for (const path of ["/lifting-facial/", "/lifting-cervical/", "/blefaroplastia/", "/lipo-de-papada/"]) {
    const html = page(path);
    assert.match(html.split('data-section="hero"')[1].split("</section>")[0], /href="#resultados">Ver antes e depois/);
    if (path === "/lifting-cervical/") {
      assert.ok(html.indexOf('id="resultados"') < html.indexOf('class="cv-quick-answer"'));
      assert.equal(html.split('id="resultados"').length, 2);
    }
  }
  for (const path of ["/mama/", "/contorno-corporal/"]) {
    const after = page(path).split('aria-label="Caminhos por interesse"')[1].split("</nav>")[1];
    assert.match(after, /^\s*<aside class="nudge">[\s\S]*?class="clinical-case"[\s\S]*?cirurgia combinada/);
  }
  for (const name of ["blefaroplastia", "lifting-facial", "lifting-cervical", "cirurgia-plastica-corporal", "cirurgia-plastica-mama"]) {
    const path = "/conteudos/quanto-custa-" + name + "-sao-paulo/";
    const text = page(path).split('<details class="cg-fold"')[0];
    assert.match(text, /href="#antes-e-depois">Ver/);
    assert.match(text, /href="(?:\/lifting-cervical\/)?#consulta"/);
    visit(path);
  }
  assert.match(page("/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/"), /href="\/#resultados">Ver antes e depois por procedimento/);
});

test("As páginas individuais mantêm a cirurgia escolhida ao pedir horários", () => {
  for (const name of ["abdominoplastia", "lipoaspiracao", "mastopexia", "mastopexia-com-protese", "protese-de-mama", "mamoplastia-redutora"]) {
    const path = "/" + name + "/";
    visit(path);
    const action = page(path).match(/<a [^>]*class="cg-schedule"[^>]*>/)?.[0];
    assert.ok(action?.includes('data-procedure="' + name + '"'));
    assert.match(action, /data-prefill-intent="procedure_times"/);
  }
});

test("Otoplastia, primeira consulta e guias preservam a pergunta e a referência sem depender de JavaScript", () => {
  for (const [path, intent, ref] of [
    ["/otoplastia-adulto/", "adult_cost", "OT01"],
    ["/otoplastia-infantil/", "family_review", "OT02"],
    ["/conteudos/consulta-cirurgia-plastica/", "first_times", "consulta"],
    ["/conteudos/consulta-cirurgia-plastica/", "first_question", "consulta"],
    ["/conteudos/seguranca-cirurgia-plastica/", "prep_question", "seguranca"],
    ["/conteudos/papada-contorno-cervical/", "neck_comparison", "conteudos"],
    ["/conteudos/quanto-custa-lifting-cervical-sao-paulo/", "price_range_reference", "lifting-cervical-preco"],
  ]) {
    const html = page(path);
    const tag = html.match(new RegExp('<a [^>]*data-prefill-intent="' + intent + '"[^>]+>'))?.[0];
    const url = new URL(tag.match(/href="([^"]+)"/)[1]);
    assert.equal(url.origin + url.pathname, "https://wa.me/5511961957144");
    assert.ok(url.searchParams.get("text").endsWith("Ref. " + ref));
    assert.match(html, /\/campanhas\/face\/entradas.css/);
    if (ref === "OT02") assert.match(url.searchParams.get("text"), /responsável/);
    visit(path);
  }
  assert.equal(campaignEntry("privacidade/index.html", "<main/>"), "<main/>");
  assert.throws(() => campaignEntry("lifting-cervical/index.html", "<main/>"), /ausente/);
});

test("Os atalhos dos guias vão ao procedimento, à explicação do implante e às preferências", () => {
  for (const path of ["/abdominoplastia/", "/lipoaspiracao/", "/mastopexia/", "/protese-de-mama/",
    "/conteudos/lipoaspiracao-ou-abdominoplastia/", "/conteudos/mastopexia-com-ou-sem-protese/",
    "/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/", "/conteudos/"]) {
    for (const [, route, id] of page(path).matchAll(/href="(\/[^"#]*|)(?:#([\w-]+))?"/g)) {
      if (!id) continue;
      assert.ok(page(route || path).includes('id="' + id + '"'), path + " → " + route + "#" + id);
    }
  }
  const privacy = page("/privacidade/");
  assert.equal(privacy.match(/data-privacy-settings/g)?.length, 1);
  assert.match(privacy, /class="legal-summary">[\s\S]*?<\/div><button [^>]*data-privacy-settings/);
  assert.doesNotMatch(privacy, /data-track="whatsapp"/);
  for (const name of ["mama", "corporal"]) {
    const html = page("/conteudos/quanto-custa-cirurgia-plastica-" + name + "-sao-paulo/");
    assert.equal(html.match(/name="interesse"/g)?.length, 4);
    assert.match(html, /<fieldset class="cg-topic" hidden>/);
    assert.doesNotMatch(html, /name="interesse"[^>]*checked/);
  }
});
