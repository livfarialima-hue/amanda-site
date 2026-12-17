import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { render, routes } from "./render.mjs";
import { staticCases } from "./galeria.mjs";
import { campaignEntry } from "./entradas.mjs";
import { faceConversationText, faceTimesRequest, guideQuestionIntent } from "../../netlify/functions/lib/marketing-prefill.mjs";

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

test("Início parte da dúvida da pessoa e apresenta os casos depois das áreas", () => {
  const home = page("/");
  const header = home.split("</header>")[0];
  const hero = home.split('data-section="hero"')[1].split("</section>")[0];
  assert.match(header, /#face"[\s\S]*?#mamas"[\s\S]*?#corpo"[\s\S]*?#resultados"[\s\S]*?#clinica-liv"/);
  assert.match(hero, /gostaria de mudar e o que faz questão de preservar\?/);
  assert.doesNotMatch(hero, /quem opera|antes e depois/i);
  assert.match(home, /id="medica"[\s\S]*?primeira consulta é com a própria Dra\. Amanda/);
  assert.match(home, /id="face"[\s\S]*?id="mamas"[\s\S]*?id="corpo"[\s\S]*?<details class="cg-fold home-cases" id="resultados">\s*<summary/);
  assert.match(page("/procedimentos/"), /<section class="cg-pick" id="resultados"/);
  assert.doesNotMatch(page("/procedimentos/"), /home-cases/);
});

test("Início oferece escolha antes da primeira foto e preserva o caminho até o WhatsApp", () => {
  const html = page("/");
  const picker = html.match(/<section class="cg-pick"[\s\S]*?<\/section>/)?.[0];
  assert.ok(picker && !picker.includes("<img"));
  assert.ok(html.indexOf(picker) < html.indexOf('class="cg-view"'));
  assert.match(html, /<details class="cg-fold" id="visao-geral-face">/);
  const choices = [...picker.matchAll(/href="(\/[^"]+\/)#([^"]+)"/g)];
  assert.equal(choices.length, 7);
  assert.equal(new Set(choices.map(([, path]) => path)).size, choices.length);
  assert.match(picker, /href="\/mama\/#resultados">Mamas e abdômen<\/a>/);
  assert.doesNotMatch(picker, /com abdômen|com mamas|mesma cirurgia combinada|\/contorno-corporal\/#caso-real/i);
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
  assert.match(html, /class="wrap dive[\s\S]*?<\/nav>\s*<section class="cg"[^>]*id="antes-e-depois"/);
  assert.match(html, /class="line" href="#etapas">Como é a consulta\?/);
  assert.match(html, /href="#resultados"><span>Segunda opinião/);
  visit("/avaliacao-facial/");
});

test("A abertura leva à apresentação e a escolha por área encerra a leitura, após a clínica", () => {
  const home = page("/");
  const hero = home.split('data-section="hero"')[1].split("</section>")[0];
  assert.match(hero, /class="textlink" href="#medica">Sobre a cirurgiã ↓/);
  assert.doesNotMatch(hero, /#areas|Escolher a área/);
  assert.match(home, /id="resultados"[\s\S]*?Escolha um procedimento para ver os casos/);
  const closing = home.split('id="clinica"')[1].split("</main>")[0];
  assert.match(closing, /<\/section>\s*<nav id="areas"[\s\S]*?<\/nav>\s*<div class="nudge">/);
  assert.equal((closing.match(/href="\/procedimentos\/"/g) || []).length, 1);
  assert.match(closing, /mesmo sem saber qual cirurgia procurar[\s\S]*?data-chat="equipe"[\s\S]*?Tirar uma dúvida/);
});

test("A consulta precede os guias de preço no perfil e nas duas áreas de cirurgia", () => {
  for (const path of ["/dra-amanda-schroeder/", "/mama/", "/contorno-corporal/"]) {
    const main = page(path).split("</main>")[0];
    assert.match(main, /id="medica"[\s\S]*?id="consulta"[\s\S]*?class="prices"[\s\S]*?id="clinica"/, path);
  }
  assert.match(page("/dra-amanda-schroeder/"), /id="clinica"[\s\S]*?id="areas"/);
});

test("As aberturas e a informação de quem acompanha a cirurgia continuam independentes da galeria", () => {
  for (const path of ["/", "/dra-amanda-schroeder/"]) {
    const html = page(path);
    assert.match(html, /id="consulta"[\s\S]*?class="visit-care">\s*<h3>Quem vai me operar\?<\/h3>\s*<p>Se houver cirurgia, a Dra\. Amanda realiza o procedimento e acompanha você nos retornos\./);
    assert.doesNotMatch(html, /class="passo"/);
  }
  for (const path of ["/", "/dra-amanda-schroeder/", "/avaliacao-facial/", "/lifting-facial/", "/lifting-cervical/",
    "/blefaroplastia/", "/lipo-de-papada/", "/otoplastia-adulto/", "/otoplastia-infantil/", "/mama/",
    "/contorno-corporal/", "/lipoaspiracao/", "/mastopexia/", "/protese-de-mama/", "/abdominoplastia/"]) {
    const hero = page(path).match(/<section\b[^>]*data-section="hero"[^>]*>[\s\S]*?<\/section>/)?.[0];
    assert.ok(hero, path);
    assert.doesNotMatch(hero, /antes e depois|caso combinado|>Ver resultados|class="cg-book"|class="visit-care"/i, path);
  }
  for (const path of ["/lipo-de-papada/", "/otoplastia-adulto/", "/otoplastia-infantil/"]) {
    const html = page(path);
    assert.match(html, /<\/section>\s*<div class="cg-jump"><a href="#resultados">Ver antes e depois/);
    if (path === "/lipo-de-papada/") assert.match(html, /class="cv-authority"[\s\S]*?<\/section><div class="cg-jump"/);
  }
});

test("As galerias vêm com orientação para observar os casos e mantêm o acesso direto", () => {
  for (const path of ["/lifting-facial/", "/lifting-cervical/", "/blefaroplastia/", "/avaliacao-facial/"]) {
    const html = page(path);
    const id = path === "/avaliacao-facial/" ? "antes-e-depois" : "resultados";
    assert.ok(html.includes('aria-labelledby="cg-heading" id="' + id + '"'));
    assert.match(html, /<h2 id="cg-heading">[^<]+\?<\/h2>[\s\S]*?<h3 class="legenda-galeria">Antes e depois<\/h3>[\s\S]*?<img/);
    if (path === "/lifting-cervical/") {
      assert.ok(html.indexOf('id="resultados"') < html.indexOf('class="cv-quick-answer"'));
      assert.equal(html.split('id="resultados"').length, 2);
    }
  }
});

test("Os guias e vídeos complementares vêm depois das orientações e da consulta", () => {
  const costs = page("/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/");
  assert.equal(costs.split('<details class="am-budget">').length - 1, 6);
  assert.match(costs, /Três partes do orçamento[\s\S]*?Quem participa da cirurgia[\s\S]*?A nota fiscal garante reembolso[\s\S]*?Perguntas para conferir o orçamento[\s\S]*?data-section="final"[\s\S]*?Custos por procedimento/);
  for (const slug of ["lifting-facial", "blefaroplastia", "lifting-cervical"]) {
    assert.equal(costs.split('href="../quanto-custa-' + slug + '-sao-paulo/"').length - 1, 1);
  }
  for (const path of ["/otoplastia-adulto/", "/otoplastia-infantil/"]) {
    assert.match(page(path), /id="seguranca"[\s\S]*?id="faq"[\s\S]*?id="contato"[\s\S]*?id="conteudos-selecionados"/);
  }
});

test("O caso aparece depois da escolha de área ou da explicação de custo", () => {
  for (const path of ["/mama/", "/contorno-corporal/"]) {
    const after = page(path).split('aria-label="Caminhos por interesse"')[1].split("</nav>")[1];
    const combined = after.match(/<details\b[^>]*class="clinical-case"[\s\S]*?<\/details>/)?.[0];
    assert.equal(combined?.match(/<img\b/g)?.length, 3, path);
    assert.match(after, /^\s*<aside class="nudge">[\s\S]*?class="clinical-case"[\s\S]*?Cirurgia combinada de mama e abdômen[\s\S]*?Confirmar idade e ver fotos/);
  }
  for (const name of ["blefaroplastia", "lifting-facial", "lifting-cervical", "cirurgia-plastica-corporal", "cirurgia-plastica-mama"]) {
    const path = "/conteudos/quanto-custa-" + name + "-sao-paulo/";
    const text = page(path).split('<details class="cg-fold"')[0];
    assert.doesNotMatch(text, /href="#antes-e-depois">Ver/);
    assert.ok(page(path).includes('<details class="cg-fold" id="antes-e-depois"'));
    if (name === "blefaroplastia" || name === "lifting-facial") assert.ok(text.includes('class="reason"'));
    assert.match(text, /href="(?:\/lifting-cervical\/)?#consulta"/);
    visit(path);
  }
  assert.match(page("/conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo/"), /class="cv-article-body"[\s\S]*?href="\/#resultados">Ver antes e depois por procedimento/);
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

test("O guia da primeira consulta separa dúvidas de pedidos de horários no início e no fim", () => {
  const html = page("/conteudos/consulta-cirurgia-plastica/");
  for (const [intent, label, location, message] of [
    ["first_times", "Pedir horários", "hero", /horários estão disponíveis/],
    ["first_question", "Tirar uma dúvida", "page", /como funciona a primeira consulta/],
  ]) {
    const links = [...html.matchAll(/<a\b([^>]*data-procedure="consulta"[^>]*)>([^<]*)<\/a>/g)]
      .filter(([, tag]) => tag.includes('data-prefill-intent="' + intent + '"'));
    assert.deepEqual(links.map(([, tag]) => tag.match(/data-cta-location="([^"]+)"/)[1]), [location, "final"]);
    const urls = links.map(([, tag]) => new URL(tag.match(/href="([^"]+)"/)[1]));
    assert.equal(urls[0].href, urls[1].href);
    assert.match(urls[0].searchParams.get("text"), message);
    for (const [, , text] of links) {
      assert.equal(text, label);
    }
  }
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

test("O preço tem rótulo próprio e não se repete em uma ressalva logo abaixo", () => {
  for (const path of ["/otoplastia-adulto/", "/otoplastia-infantil/", "/conteudos/consulta-cirurgia-plastica/",
    ...["lifting-cervical", "cirurgia-plastica-mama", "cirurgia-plastica-corporal"].map(slug => "/conteudos/quanto-custa-" + slug + "-sao-paulo/")]) {
    const html = page(path);
    assert.match(html, /Consulta com a Dra\. Amanda<\/(?:span|b)>\s*<(?:b|strong)>R\$ 500</, path);
    assert.doesNotMatch(html, /am-separate|A consulta é cobrada à parte\. O orçamento cirúrgico/, path);
  }
});

for (const [path, intent, label, question] of [
  [
    "conteudos/lifting-facial-ou-injetaveis",
    "face_comparison",
    "Perguntar sobre as opções",
    "Olá! Qual é a diferença entre lifting facial e tratamentos injetáveis?"
  ],
  [
    "conteudos/lip-lifting-ou-preenchimento-labial",
    "lip_comparison",
    "Perguntar sobre as opções",
    "Olá! Qual é a diferença entre lip lifting e preenchimento labial?"
  ],
  [
    "conteudos/otomodelacao-ou-otoplastia",
    "ear_comparison",
    "Perguntar sobre as opções",
    "Olá! Qual é a diferença entre otomodelação e otoplastia?"
  ],
  [
    "conteudos/quanto-custa-cirurgia-plastica-facial-sao-paulo",
    "facial_cost",
    "Perguntar sobre custos",
    "Olá! Gostaria de entender o que entra no orçamento de uma cirurgia plástica facial."
  ],
  [
    "ninfoplastia",
    "intimate_prep",
    "Entender preparo",
    "Olá! Como funciona o preparo para a ninfoplastia?"
  ],
  [
    "conteudos/mastopexia-com-ou-sem-protese",
    "implant_question",
    "Perguntar sobre a prótese",
    "Olá! Como a Dra. Amanda avalia se a mastopexia pode ser feita com ou sem prótese?"
  ],
  [
    "conteudos/cuidados-cicatrizacao-cirurgia",
    "scar_question",
    "Perguntar sobre cicatrização",
    "Olá! Gostaria de falar com a equipe da Dra. Amanda sobre cuidados com a cicatriz."
  ],
  [
    "conteudos/seguranca-cirurgia-plastica",
    "prep_question",
    "Perguntar sobre o preparo",
    "Olá! Gostaria de saber como funciona o preparo para a cirurgia e o que levar à consulta."
  ]
]) {
  test("1712 · a pergunta chega intacta ao WhatsApp mesmo sem JavaScript · "+intent,()=>{
    const items = [...page("/"+path+"/").matchAll(/<a\b[^>]*href="https:\/\/wa\.me\/[^>]*>[\s\S]*?<\/a>/g)].map(m=>m[0]);
    const entries = items.filter(link=>link.includes('data-prefill-intent="'+intent+'"'));
    assert.ok(entries.length);
    if (/comparison$|^facial_cost/.test(intent)) assert.equal(entries.length,items.length);
    for(const entry of entries){
      const message = new URL(entry.match(/href="([^"]+)"/)[1]).searchParams.get("text");
      assert.equal(message.split("\n")[0],question);
      assert.match(message,/\n\nRef/);
      assert.equal(guideQuestionIntent(faceConversationText(message)), intent);
      assert.equal(guideQuestionIntent(faceConversationText(message+"\nTenho outra dúvida.")), undefined);
      if(!/nav-cta|whatsapp-float|data-cta-location="(header|footer|sticky)"/.test(entry)) assert.ok(entry.includes(label));
      assert.doesNotMatch(message,/já agendei|horário confirmado/i);
    }
  });
}
for(const [slug,topic] of Object.entries({"mastopexia":"mastopexia","mastopexia-com-protese":"mastopexia com prótese","mamoplastia-redutora":"mamoplastia redutora","protese-de-mama":"prótese de mama","lipoaspiracao":"lipoaspiração","abdominoplastia":"abdominoplastia"})){
  test("1712 · horários na consulta sem JavaScript · "+slug,()=>{
    const entry=page("/"+slug+"/").match(/<a [^>]*class="cg-schedule"[^>]*>/)[0];
    const text=new URL(entry.match(/href="([^"]+)"/)[1]).searchParams.get("text");
    assert.equal(text.split("Ref. ")[1],"SITE-"+slug);
    assert.equal(faceTimesRequest(faceConversationText(text))?.addition,"");
    assert.ok(text.startsWith("Olá! Gostaria de saber quais horários estão disponíveis para uma consulta com a Dra. Amanda sobre "+topic+".\n\nRef"));
  });
}
