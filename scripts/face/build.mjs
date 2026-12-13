// A revisão usa as mesmas entradas e o mesmo gerador do pacote padrão.
import { existsSync, lstatSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planStaticArtifact } from "../static-site-artifact.mjs";
import { auditSite } from "../check-site-technical.mjs";
import { routes, planSiteOutput, writeSiteOutput } from "./render.mjs";

export { render, routes } from "./render.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const output = path.join(root, "tmp", "face-jornadas");

export function buildReview() {
  const entries = planSiteOutput(root, planStaticArtifact({ root }).files);
  // O diretório de revisão é exclusivo. Não seguir atalhos e não apagar arquivos externos.
  if (existsSync(output) && lstatSync(output).isSymbolicLink())
    throw Error("Diretório de revisão inválido");
  if (existsSync(output)) {
    for (const file of readdirSync(output, { recursive: true })) {
      const stat = lstatSync(path.join(output, file));
      if (
        stat.isSymbolicLink() ||
        (stat.isFile() && !entries.has(file.replaceAll("\\", "/")))
      )
        throw Error("Arquivo alheio ao build de revisão: " + file);
    }
  }
  writeSiteOutput(root, output, entries);
  const result = auditSite({ root: output, artifact: true });
  if (!result.ok) throw Error(JSON.stringify(result.errors, null, 2));
  return {
    directory: output,
    routes: Object.keys(routes).length,
    sitemap: result.summary.sitemapUrls,
    errors: result.errors,
  };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  console.log(buildReview());
