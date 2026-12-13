import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { planStaticArtifact } from "../scripts/static-site-artifact.mjs";
import { render, routes } from "../scripts/face/build.mjs";

const siteRoot = dirname(dirname(fileURLToPath(import.meta.url)));

// Usar o mesmo inventário da publicação. Pré-visualizações administrativas em
// auditorias/ nunca devem carregar medição de campanhas.
const files = planStaticArtifact({ root: siteRoot }).files.filter((file) =>
  file.endsWith(".html"),
);
const changed = new Map(
  Object.entries(routes).map(([name, route]) => [
    route.slice(1) + "index.html",
    name,
  ]),
);
for (const review of [false, true])
  test(
    "all website WhatsApp CTAs can receive an attribution code - " +
      (review ? "face" : "default"),
    () => {
      for (const file of changed.keys()) assert.ok(files.includes(file), file);
      let whatsappCtas = 0;
      let pagesWithWhatsApp = 0;

      files.forEach((file) => {
        const html =
          review && changed.has(file)
            ? render(changed.get(file))
            : readFileSync(join(siteRoot, file), "utf8");
        const ctas = [
          ...html.matchAll(
            /<a\b[^>]*href=["'][^"']*(?:wa\.me|whatsapp\.com)[^"']*["'][^>]*>/gi,
          ),
        ];
        if (!ctas.length) return;

        pagesWithWhatsApp += 1;
        assert.match(
          html,
          /conversion-tracking\.js/,
          `${file} precisa carregar o script de atribuição`,
        );

        ctas.forEach(({ 0: tag }) => {
          whatsappCtas += 1;
          assert.match(
            tag,
            /data-track=["']whatsapp["']/i,
            `${file} tem CTA sem data-track`,
          );
          assert.match(
            tag,
            /data-procedure=["'][A-Za-z0-9_-]+["']/i,
            `${file} tem CTA sem código de página`,
          );
        });
      });

      assert.ok(
        pagesWithWhatsApp >= 40,
        "a varredura deve cobrir todas as páginas de contato",
      );
      assert.ok(
        whatsappCtas >= 190,
        "a varredura deve cobrir todos os CTAs do site",
      );
    },
  );
