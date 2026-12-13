import assert from "node:assert/strict";
import {getDeployStore} from "@netlify/blobs";
import {handleScheduledFollowup as run} from "../netlify/functions/scheduled-followup.mjs";
import {markLatestInboundForReply as mark} from "../netlify/functions/lib/reply-debounce.mjs";
import {markHumanTakeover as team} from "../netlify/functions/lib/human-resume-queue.mjs";
import {randomUUID} from "node:crypto";

const dry=process.argv.includes("--dry");
if(!dry) {
  assert.equal(process.env.BRANCH,"bruna-fase4a-modular");
  assert.equal(process.env.CONTEXT,"branch-deploy");
  assert.ok(process.env.DEPLOY_ID);
}
const secret=randomUUID();
const phone="+5511000000000";
const at=Date.parse("2026-12-12T09:00:00-03:00");
const now=new Date(at+7*3600000);
const env={GOOGLE_SHEETS_WEBHOOK_SECRET:secret,YCLOUD_API_KEY:"fixture",WHATSAPP_SCHEDULED_FOLLOWUPS_ENABLED:"true",WHATSAPP_AUTOMATION_MODE:"active"};
for(const mode of ["accept","timeout","team","inbound","empty"]) {
  const stores=new Map();
  function getStoreImpl({name}){
    if(!stores.has(name)){
      const data=new Map();
      stores.set(name,dry?{
        async get(k){return data.get(k)??null},
        async getWithMetadata(k){return data.has(k)?{data:data.get(k),etag:"a"}:null},
        async setJSON(k,v,o={}){if(o.onlyIfNew&&data.has(k))return {modified:false};data.set(k,v);return {modified:true}},
      }:getDeployStore({name:"lab-"+mode+"-"+stores.size,consistency:"strong"}));
    }
    return stores.get(name);
  }
  if(!dry) {
    const store=getStoreImpl({name:"probe"});
    const write=await store.setJSON("probe",{ready:true},{onlyIfNew:true});
    assert.equal(write.modified,true);
    assert.equal((await store.get("probe",{type:"json"}))?.ready,true);
  }
  const inbound=(eventId,time)=>mark({phone,eventId,eventAt:new Date(time).toISOString()},{getStoreImpl,now:time});
  assert.equal((await inbound("start",at)).status,"completed");
  let reviews=0,sends=0;
  const opts={env,getStoreImpl,clock:()=>now,fetchImpl:async()=>assert.fail("network"),
    getBusinessNumberImpl:async()=>"+5511000000001",appendConversationTurnImpl:async()=>({status:"completed"}),
    reviewScheduledFollowupContextImpl:async()=>{
      reviews++;
      if(mode==="team")await team({phone,eventId:"team",at:now.toISOString()},{getStoreImpl,now:+now});
      if(mode==="inbound")await inbound("new",+now);
      return {status:"completed",allowed:true};
    },
    sendYCloudPatientFollowupTemplateImpl:async()=>assert.fail("template"),
    sendYCloudPatientTextImpl:async()=>{
      sends++;
      if(mode==="timeout")throw Error("timeout");
      return {status:"completed",providerMessageKey:mode==="empty"?"":"synthetic"};
    }};
  const call=(statusOnly=false)=>run(new Request("https://example.test",{method:"POST",headers:{"x-liv-secret":secret},
    body:JSON.stringify({planId:"test",patientPhone:phone,statusOnly,body:"Ficou alguma dúvida sobre a avaliação?",humanApproved:true,followupStage:1,contextAnchorMessageId:"out",recentConversation:[
      {direction:"IN",at:new Date(at).toISOString(),messageId:"in",text:"Quero entender a avaliação."},
      {direction:"OUT",at:new Date(at+60000).toISOString(),messageId:"out",text:"Posso explicar como funciona."}]})}),opts);
  assert.equal((await (await call(true)).json()).status,"absent");
  const responses=await Promise.all(Array.from({length:10},()=>call()));
  assert.equal(responses.filter(r=>r.status===409).length,["team","inbound"].includes(mode)?10:9);
  assert.equal((await call()).status,409);
  const receipt=await (await call(true)).json();
  assert.equal(reviews,1);
  assert.equal(sends,["team","inbound"].includes(mode)?0:1);
  assert.equal(receipt.status,({accept:"accepted",team:"blocked",inbound:"blocked"})[mode]||"uncertain");
  console.log("RECEIPT_CHECK",mode,receipt.status,reviews,sends);
}
console.log("RECEIPT_CHECK_OK",dry?"local":"deploy-store");
