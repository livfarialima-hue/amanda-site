import { readFile } from "node:fs/promises";

const views = new Map([
  ["frente", "antes-depois-mama-abdomen-frente.webp"],
  ["obliqua", "antes-depois-mama-abdomen-obliqua.webp"],
  ["perfil", "antes-depois-mama-abdomen-perfil.webp"],
]);

export default async function casePhoto(request) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, noimageindex",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { ...headers, Allow: "POST" } });
  const h = request.headers;
  if (h.get("origin") !== new URL(request.url).origin ||
      (h.has("sec-fetch-site") && h.get("sec-fetch-site") !== "same-origin") ||
      h.get("x-case-access") !== "over-18") return new Response(null, { status: 403, headers });
  const file = views.get(h.get("x-case-view"));
  if (!file) return new Response(null, { status: 400, headers });
  try {
    const photo = await readFile("campanhas/assets/resultados/" + file);
    return new Response(photo, { headers: { ...headers, "Content-Type": "image/webp" } });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
