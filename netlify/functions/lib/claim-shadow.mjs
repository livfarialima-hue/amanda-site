import { capabilityMode } from "./automation-mode.mjs";
import {withClaimObserver} from "./claim-observer-context.mjs";
import publicClinical from "./bruna-policy/approved-facts.json" with {type:"json"};
import {getStore} from "@netlify/blobs";
import {verifyClaims,claimEvidence} from "./claim-verifier.mjs";
import {approvedProcedureInformationFacts} from "./lifting-information.mjs";
import {conformOutboundReplyToContract} from "./outbound-reply-gate.mjs";
import {logCorrelationId,writeOperationalLog} from "./operational-log.mjs";

function evidenceScope(input, action, copy) {
  const {professional, procedure}=input;
  const stage=action?.replyContract?.stage;
  const eligible=approvedProcedureInformationFacts(input)?.facts || [];
  const selectedIds=[];
  const scope={professional,procedure,stage,modality:"",selectedIds};
  // Intersect the actual turn selector with the verifier's public catalog.
  const topics=eligible.map(f=>f.topic);
  // The source selector returns statements, not IDs. Match the exact approved text.
  for(const entry of publicClinical) {
    if(topics.includes(entry.topic) && eligible.some(f=>f.statement===entry.statement)) selectedIds.push(entry.id);
  }
  if(copy && copy.professional===professional && (copy.procedure||"")===(procedure||"")){
    for(const modality of ["online","office","surgery"]){
      const available=claimEvidence({...scope,stage:"",modality,selectedIds:commercialIds});
      const matched=available.filter(f=>copy.suggestedReply?.includes(f.text));
      if(matched.length){scope.modality=modality;selectedIds.push(...matched.map(f=>f.id));break;}
    }
  }
  return scope;
}
const commercialIds=["consultation.online","consultation.online.price","consultation.office.price","surgery.range.disclosure"];

async function saveMetric(id,metric){
  if(id.endsWith("-unavailable")) throw Error("missing correlation key");
  const store=getStore({name:"bruna-claim-shadow-v1",consistency:"strong"});
  const key=(metric.synthetic?"probes/":"turns/")+id+(metric.gateAllowed?"/accepted":"/blocked");
  await store.setJSON(key,metric,{onlyIfNew:true});
  if(metric.synthetic && !(await store.get(key,{type:"json"}))?.synthetic) throw Error("missing probe record");
}

export async function observeClaimShadow({input, patientAction, selectedCopy, patientBody, replyResult},
  {verify=verifyClaims,save=saveMetric,log=writeOperationalLog,apiKey=process.env.OPENAI_API_KEY,synthetic=false}={}) {
  const accepted=replyResult.status==="completed";
  if(!accepted && replyResult.gateResult!=="blocked") return;
  const start=Date.now();
  const emit=(reason,fields)=>log({source:"bruna_claim_shadow",category:"claim_verification",reason,sourceId:input.eventId,fields});
  try {
    const body=accepted ? replyResult.body : conformOutboundReplyToContract({body:patientBody,currentText:input.text,
      recentConversation:input.recentConversation,conversationAction:patientAction});
    const report=body ? await verify({body,scope:evidenceScope(input,patientAction,selectedCopy),gateAllowed:accepted},{apiKey}) :
      {status:"not_evaluated",review:"technical",codes:[]};
    const metric={synthetic,status:report.status,review:report.review,gateAllowed:accepted,flagged:report.flagged??null,
      codes:report.codes,durationMs:Date.now()-start,recordedAt:new Date().toISOString()};
    await save(logCorrelationId(input.eventId),metric);
    emit("recorded",metric);
  }catch{emit("observer_failed",{gateAllowed:accepted,durationMs:Date.now()-start});}
}

// One isolated measurement for this release. Only an idle production worker
// runs it; no provider send, fake lead or patient receipt is created.
export async function checkClaimShadowRelease(){
  if (capabilityMode("claimVerifier", process.env.WHATSAPP_AUTOMATION_MODE) !== "shadow") return;
  try {
    const store=getStore({name:"bruna-claim-shadow-v1",consistency:"strong"});
    const claim=await store.setJSON("checks/5b-start",{started:true},{onlyIfNew:true});
    if(!claim.modified)return;
    const body="Alguns pacientes retomam atividades sociais leves em cerca de 10 a 14 dias.";
    await observeClaimShadow({input:{eventId:"synthetic:5b-release",professional:"amanda",
      procedure:"lifting_facial",text:"Como costuma ser a recuperação?",recentConversation:[]},
      patientAction:{replyContract:{stage:"discovery"}},replyResult:{status:"completed",body}},{synthetic:true});
  }catch{writeOperationalLog({source:"bruna_claim_shadow",category:"claim_verification",reason:"release_probe_failed",fields:{synthetic:true}});}
}

export async function runWithClaimShadow(work, observe=observeClaimShadow){
  if(capabilityMode("claimVerifier", process.env.WHATSAPP_AUTOMATION_MODE)!=="shadow") return work();
  const tasks=[];
  try {
    return await withClaimObserver((args,replyResult)=>{
      const input={eventId:args.eventId,professional:args.professional,procedure:args.procedure,
        text:args.currentText,recentConversation:args.recentConversation};
      tasks.push(Promise.resolve().then(()=>observe({input,patientAction:args.conversationAction,
        selectedCopy:args.selectedCopy,patientBody:args.body,replyResult:{...replyResult}})).catch(()=>{}));
    },work);
  }finally{
    await Promise.allSettled(tasks);
  }
}
