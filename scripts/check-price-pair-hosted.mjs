import fs from 'node:fs';
import {checkBrunaAudioLive} from './check-bruna-audio-live.mjs';
if(process.env.CONTEXT!=='branch-deploy'||process.env.BRANCH!=='bruna-fase4a-modular')throw Error('wrong branch');
const manifest=JSON.parse(fs.readFileSync(new URL('../netlify/functions/lib/bruna-policy/manifest.json',import.meta.url)));
const audio=await checkBrunaAudioLive({manifest,env:{...process.env,CONTEXT:'production'},fetchImpl:async(u,o)=>{const r=await fetch(u,o);console.log('AUDIO_HTTP='+r.status);return r;}});
console.log('BRANCH_AUDIO='+JSON.stringify({status:audio.status,cases:audio.checks.map(x=>({name:x.name,passed:x.passed,status:x.transcriptStatus,reason:x.reason}))}));
