import assert from "node:assert/strict";
import {checkBrunaModelLive} from "./check-bruna-model-live.mjs";
import manifest from "../netlify/functions/lib/bruna-policy/manifest.json" with {type:"json"};
assert.equal(process.env.BRANCH,"bruna-fase4a-modular");
assert.equal(process.env.CONTEXT,"branch-deploy");
assert.equal(process.env.SITE_ID,"c33facb6-eafc-4635-99d6-068bf8707227");
const run=await checkBrunaModelLive({manifest,compareGuidelines:true,guidelinesMode:"modular"});
console.log("CAP6_REPORT "+JSON.stringify({status:run.status,coverage:run.coverage,passed:run.results?.filter(x=>x.passed).length,total:run.results?.length,failures:run.results?.filter(x=>!x.passed).map(x=>({name:x.name,error:x.errorCode,route:x.decision?.route,status:x.status})),audio:run.audioCheck?.status}));
process.exitCode=1;