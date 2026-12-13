export async function onPreBuild() {
  if (process.env.BRANCH !== "bruna-fase4a-modular") throw Error("wrong branch");
  await import("../../../scripts/recibo-retomada-check.mjs");
}
