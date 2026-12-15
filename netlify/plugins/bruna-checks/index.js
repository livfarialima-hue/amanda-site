// Restore only the signed proof, never model responses, keys or patient data.
// A cache outage costs one full run. It never authorizes a skip.
import { existsSync, rmSync } from "node:fs";
export const proofFile = "tmp/bruna-checks/validation-v1.json";

export async function onPreBuild({ utils }) {
  rmSync(proofFile, { force: true });
  try {
    await utils.cache.restore(proofFile);
  } catch {
    rmSync(proofFile, { force: true });
    console.warn("Bruna sem comprovante de cache. Validação integral.");
  }
}

export async function onPostBuild({ utils }) {
  if (!existsSync(proofFile)) return;
  try {
    await utils.cache.save(proofFile);
  } catch {
    console.warn("Sem cache para a próxima validação da Bruna.");
  }
}
