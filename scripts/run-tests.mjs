import { readdirSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const roots = [
  "apps-script/clinica-liv-leads",
  "google-ads-scripts",
  "netlify/functions",
];

const standaloneTests = [
  "scripts/check-bruna-release.test.mjs",
  "scripts/check-bruna-local.test.mjs",
  "scripts/check-bruna-audio-live.test.mjs",
  "scripts/compare-bruna-models.test.mjs",
  "scripts/check-bruna-model-live.test.mjs",
  "scripts/jornada-amanda.test.mjs",
  "campanhas/otoplasty-pages.test.mjs",
  "scripts/face/build.test.mjs",
  "scripts/face/entradas.test.mjs",
  "campanhas/site-whatsapp-attribution.test.mjs",
  "campanhas/conversion-tracking.test.mjs",
  "campanhas/site-communication.test.mjs",
  "campanhas/cost-guides.test.mjs",
  "campanhas/google-ads-communication.test.mjs",
  "campanhas/footer-consistency.test.mjs",
  "campanhas/lifting-price-page.test.mjs",
  "campanhas/site-technical-regression.test.mjs",
  "campanhas/seo-discovery.test.mjs",
  "scripts/check-change-safety.test.mjs",
  "scripts/check-operational-consistency.test.mjs",
];

function collectTests(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return collectTests(path);
    return entry.isFile() && entry.name.endsWith(".test.mjs") ? [path] : [];
  });
}

const tests = [
  ...roots.flatMap(collectTests),
  ...standaloneTests,
].sort();
const result = spawnSync(process.execPath, [
  "--test",
  ...tests,
], {
  cwd: process.cwd(),
  stdio: "inherit",
});

process.exit(result.status ?? 1);
