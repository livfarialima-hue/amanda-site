import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const origin = "https://draamandaschroeder.com.br";
const sha256 = text => createHash("sha256").update(text).digest("hex");
const entities = { amp: "&", quot: '"', apos: "'", nbsp: " ", lt: "<", gt: ">" };

function visibleText(html) {
  return html.replace(/<[^>]+>/g, "").replace(/&(#x[\da-f]+|#\d+|amp|quot|apos|nbsp|lt|gt);/gi, (_, key) => {
    if (key[0] !== "#") return entities[key.toLowerCase()];
    return String.fromCodePoint(key[1] === "x" ? parseInt(key.slice(2), 16) : Number(key.slice(1)));
  }).replace(/\s+/g, " ").trim();
}

function passages(html) {
  const body = html.replace(/<(script|style|header|footer|nav)\b[^>]*>[\s\S]*?<\/\1>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
  const pattern = /<section\b([^>]*)>|<\/section>|<(p|li|h1|h2|h3|summary)\b[^>]*>([\s\S]*?)<\/\2>|<div\b[^>]*class="cv-faq-answer"[^>]*>([\s\S]*?)<\/div>/gi;
  const result = [];
  let anchor = "", heading = "";
  for (const match of body.matchAll(pattern)) {
    if (match[1] !== undefined) { anchor = match[1].match(/\bid="([^"]+)"/)?.[1] || ""; heading = ""; continue; }
    if (match[0] === "</section>") { anchor = ""; heading = ""; continue; }
    const text = visibleText(match[3] || match[4] || "");
    if (/^(h[1-3]|summary)$/.test(match[2])) { heading = text; continue; }
    if (text.length >= 32 && text.length <= 650) result.push({anchor, heading, text});
  }
  return result;
}

// The source section and its heading may carry context absent from the paragraph.
function candidateTopics(passage) {
  const text = passage.heading + " " + passage.text;
  const topics = [];
  if (/recuperação|inchaço|edema|retorno às atividades/i.test(text)) topics.push("recovery");
  if (/hospital|anestesi/i.test(text)) topics.push("surgical_setting");
  if (/cicatriz|incisões/i.test(text)) topics.push("scars");
  if (/consulta|levar|exames que já/i.test(text)) topics.push("consultation_preparation");
  return topics.length ? topics : ["procedure_explanation"];
}

const sitemap = await readFile(path.join(root, "sitemap.xml"), "utf8");
const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1])).filter(u =>
  u.origin === origin && /^\/[a-z-]+\/$/.test(u.pathname) && !["conteudos","procedimentos","privacidade","dra-amanda-schroeder"].includes(u.pathname.split("/")[1]));
const result = [];
for (const url of pages) {
  const slug = url.pathname.split("/")[1];
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok || response.url !== url.href) throw Error("Página indisponível ou redirecionada: " + slug);
  const html = await response.text();
  const published = passages(html);
  const local = passages(await readFile(path.join(root, slug, "index.html"), "utf8"));
  const localTexts = new Set(local.map(p => p.text));
  result.push({slug, url: url.href, passages: published.filter(p => localTexts.has(p.text)).map(p => ({
    ...p, topics: candidateTopics(p), source: url.href + (p.anchor ? "#" + p.anchor : ""), sourceHash: sha256(p.text), status: "pending_approval", automatic: false
  }))});
}
const destination = process.argv[2];
if (!destination || path.relative(root, path.resolve(destination)).split(path.sep)[0] !== "..") throw Error("Indique um arquivo fora do repositório.");
await writeFile(destination, JSON.stringify(result, null, 2), {flag:"wx"});
