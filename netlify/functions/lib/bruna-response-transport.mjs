import { BRUNA_CACHE_MODE } from "./bruna-model-config.mjs";

const schemas = new Set(["liv_whatsapp_shadow_decision", "liv_lead_classification"]);

// Run only at the network boundary, after all composition (even revisions).
// Never put the JSON with the current conversation in the developer role.
// Static instructions keep their exact bytes and the normal 30-minute TTL.
export function prepareBrunaRequest(body, mode = BRUNA_CACHE_MODE) {
  if (mode === "default" || !schemas.has(body.text?.format?.name)) return body;
  if (mode !== "instructions" || body.store !== false || typeof body.instructions !== "string" ||
      !body.instructions.trim() || typeof body.input !== "string") throw Error("invalid_bruna_request");
  const {instructions, input, ...rest} = body;
  return {
    ...rest, prompt_cache_options:{mode:"explicit"},
    input:[
      {role:"developer",content:[{type:"input_text",text:instructions,prompt_cache_breakpoint:{mode:"explicit"}}]},
      {role:"user",content:[{type:"input_text",text:input}]},
    ],
  };
}

export function sendBrunaResponse(url, options, transport = fetch) {
  if (url !== "https://api.openai.com/v1/responses" || options.method !== "POST") throw Error("unexpected_bruna_destination");
  return transport(url,{...options, redirect:"error",body:JSON.stringify(prepareBrunaRequest(JSON.parse(options.body)))});
}
