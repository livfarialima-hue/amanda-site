import {checkBrunaModelLive} from "../sample-review-bench.mjs";
import manifest from "../../netlify/functions/lib/bruna-policy/manifest.json" with {type:"json"};
export async function onBuild({utils}) {
if(process.env.BRANCH!=="bruna-fase4a-modular"||process.env.CONTEXT!=="branch-deploy") return utils.build.failBuild("Wrong context");
const r=await checkBrunaModelLive({manifest,compareGuidelines:true,guidelinesMode:"modular"});
const summary=(r.results||[]).map(x=>x.name+"="+(x.passed?"pass":x.errorCode||x.gate?.reason||x.status)+":"+x.elapsedMs).join(",");
utils.build.failBuild("SAMPLE_CHECK "+(summary||r.reason||r.status)); }