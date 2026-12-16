import assert from "node:assert/strict";

// Injected adapters expose the pre-transport JSON. Integration fixtures
// intercept the final Responses API envelope instead.
export function readBrunaUserInput(input) {
  if (typeof input === "string") return JSON.parse(input);
  assert.deepEqual(input.map(m=>m.role), ["developer","user"]);
  assert.equal(input[0].content[0].prompt_cache_breakpoint.mode,"explicit");
  assert.equal(input[1].content.length,1);
  assert.equal(input[1].content[0].type,"input_text");
  assert.equal(input[1].content[0].prompt_cache_breakpoint,undefined);
  return JSON.parse(input[1].content[0].text);
}
