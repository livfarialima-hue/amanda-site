import test from "node:test";
import assert from "node:assert/strict";
import {observeClaimShadow,runWithClaimShadow} from "./claim-shadow.mjs";
import {observeGateOutcome} from "./claim-observer-context.mjs";
import {runInboundRecoveryBatch} from "../ycloud-recovery.mjs";
const input={eventId:"synthetic",professional:"amanda",procedure:"lifting_facial",text:"Como costuma ser a recuperação?",recentConversation:[]};
const packet={input,patientAction:{replyContract:{stage:"discovery"}},patientBody:"private draft",replyResult:{status:"completed",body:"final accepted text"}};
test("observer measures accepted copy and persists only codes",async()=>{
  let saved,record;
  await observeClaimShadow(packet,{verify:async turn=>{
    assert.equal(turn.body,packet.replyResult.body);
    assert.ok(turn.scope.selectedIds.includes("lifting_facial.recovery"));
    return {status:"evaluated",flagged:false,review:"sample",codes:[{category:"clinical",sources:["lifting_facial.recovery"],findings:[]}]};
  },save:async(_,m)=>{saved=m},log:r=>{record=r}});
  assert.equal(saved.gateAllowed,true);assert.equal(record.reason,"recorded");
  assert.equal(JSON.stringify(saved).includes("final accepted text"),false);
  assert.equal(packet.replyResult.body,"final accepted text");
});
test("slow or failed observation never holds the next patient job",async()=>{
  let jobs=0,release,seen=false;
  const pause=new Promise(resolve=>{release=resolve});
  const result=await runWithClaimShadow(()=>runInboundRecoveryBatch({claimImpl:async()=>({status:"completed",jobs:jobs<2?[{eventId:"test"+jobs}]:[]}),
    logImpl:()=>{},processImpl:async()=>{
      if(jobs++===0)observeGateOutcome({eventId:"synthetic"},packet.replyResult);
      else {assert.equal(seen,false);release()}
      return {status:"completed"};
    }}),async()=>{await pause;seen=true;throw Error("observer failed")});
  assert.equal(result.jobs,2);assert.equal(seen,true);
});
test("uncertain delivery never triggers assessment",async()=>{
  let called=false;
  await observeClaimShadow({...packet,replyResult:{status:"failed"}},{verify:()=>{called=true}});
  assert.equal(called,false);
});