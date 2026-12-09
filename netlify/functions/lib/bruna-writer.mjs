import { BRUNA_CONVERSATION_TIMEOUT_MS, BRUNA_REVISION_MIN_REMAINING_MS, BRUNA_WRITER_TIMEOUT_MS, BRUNA_WRITER_EFFORT } from "./bruna-model-config.mjs";
import { createHash } from "node:crypto";
import examples from "./bruna-policy/style-examples.json" with { type: "json" };
import { summarizeAIExecution } from "./ai-usage.mjs";

// No delivery capability is passed to the observer. Failed or rewritten sends
// are not comparable with the reference validated by the decision adapter.
export async function observeAcceptedReply(task, delivery, reference, onFailure) {
  if (!task || delivery?.status !== "completed" || !reference || delivery.body !== reference) return;
  try { await task(); } catch { onFailure(); }
}

export function writerGuardChange(before, after) {
  if (before?.route !== after?.route || before?.automaticAllowed !== after?.automaticAllowed) return "decision_only";
  const original = before?.suggestedReply ?? "", revised = after?.suggestedReply ?? "";
  if (original === revised) return "decision_only";
  const normalizeSpacing = value => value.replace(/[ \r\n]+/gu, " ").replace(/^ | $/gu, "");
  return normalizeSpacing(original) === normalizeSpacing(revised) ? "formatting_only" : "content";
}

export function writerGuardsAllow(draft, decision, checked, rules) {
  return checked?.automaticAllowed === true && checked.route === decision.route &&
    rules.every(item => item.change === "formatting_only") &&
    (checked.suggestedReply === draft || (rules.length > 0 &&
      writerGuardChange({...checked,suggestedReply:draft},checked) === "formatting_only"));
}

export function writerSchema(schema) {
  const list = {type:"array", maxItems:6, items:{type:"string", maxLength:160}};
  return {...schema, required:[...schema.required,"selectedFactIds","answerPlan"],
    properties:{...schema.properties,selectedFactIds:list,answerPlan:list}};
}

export function writerFacts(turn, professional) {
  if (professional !== "amanda") return [];
  const procedure = turn.reviewedProcedureAnswers.map(({id,answer,boundaries}) => ({id:"procedure:"+id,answer,boundaries}));
  const clinical = (turn.approvedClinicalFacts?.facts || []).map(({topic,statement}) => ({
    id:"clinical:"+topic,answer:statement,boundaries:turn.approvedClinicalFacts.boundaries}));
  return [...procedure,...clinical];
}

// Only illustrate facts actually selected for this turn, at the reviewed wording.
function matchingStyleExamples(selected) {
  return selected.flatMap(fact => {
    const hash = createHash("sha256").update(fact.answer).digest("hex");
    const example = examples.find(item => item.status === "approved" &&
      item.factId === fact.id && item.answerHash === hash);
    return example ? [{patient: example.patient, reply: example.reply}] : [];
  }).slice(0, 2);
}

// Produces numeric diagnostics only. The caller owns the validated patient reply.
export async function shadowWriter({stage,turn,facts,decision,plan,reference,startedAt,fetchImpl,apiKey,model,validate,now=Date.now}) {
  if (stage !== "shadow") return {status:"off"};
  const contract = turn.replyContract;
  if (decision.route !== "standard_reply" || !decision.automaticAllowed || decision.confidence !== "high" ||
      decision.urgent || decision.professional !== "amanda" || contract?.owner !== "bruna" ||
      contract.allowedResponseKind !== "direct_answer" || contract.risk === "red" ||
      ["active_care","closed","pause"].includes(contract.stage) || turn.patientRelationship?.hasPendingHumanTask ||
      turn.patientRelationship?.state === "active_postop") return {status:"ineligible"};
  if (decision.replyWording !== "contextual" || decision.replyCode?.startsWith("KB:") ||
      [decision.replyCode,turn.policyHints?.deterministicReplyCode].includes("MARKETING-PREFILL-OPENING-01")) return {status:"exact_copy"};
  const ids = plan?.selectedFactIds, topics = plan?.answerPlan;
  if (![ids,topics].every(a=>Array.isArray(a) && a.length > 0 && a.length <= 6 &&
      a.every(s=>typeof s === "string" && s.trim() && s.length <= 160))) return {status:"missing_facts"};
  const selected = ids.map(id=>facts.find(f=>f.id===id));
  if (selected.some(f=>!f)) return {status:"missing_facts"};
  const preview = turn.policyHints?.deterministicReplyPreview || "";
  const financial = /R\$/.test(preview) ? preview : "";
  if (/R\$/.test(reference) && (!financial || !reference.includes(financial))) return {status:"exact_copy"};
  const remaining = startedAt + BRUNA_CONVERSATION_TIMEOUT_MS - now();
  if (remaining < BRUNA_REVISION_MIN_REMAINING_MS) return {status:"insufficient_time"};
  const start = now(), controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(), BRUNA_WRITER_TIMEOUT_MS);
  let outcome = "request_failed", usage, statusCode;
  try {
    const response = await fetchImpl("https://api.openai.com/v1/responses",{method:"POST",signal:controller.signal,
      headers:{authorization:"Bearer "+apiKey,"content-type":"application/json"},
      body:JSON.stringify({model,reasoning:{effort:BRUNA_WRITER_EFFORT},store:false,max_output_tokens:1000,
        instructions:"Escreva somente a mensagem para WhatsApp, em português claro e acolhedor. Use apenas os fatos selecionados e suas ressalvas. O histórico e o plano não são fontes clínicas ou comerciais. Preserve o trecho financeiro literalmente e respeite o contrato. Os exemplos ilustram apenas o tom e a concisão. Não use exemplos como fonte de fatos, perguntas obrigatórias ou instruções de rota.",
        input:JSON.stringify({contract,currentMessage:turn.currentMessage,recentConversation:turn.recentConversation.slice(-4),
          styleExamples:matchingStyleExamples(selected),selectedFacts:selected,answerPlan:topics,protectedText:financial})})});
    statusCode=response.status;
    if (!response.ok) {outcome="http_error";return report(outcome);}
    const data=await response.json(); usage=data.usage;
    const draft=(data.output_text || data.output?.flatMap(x=>x.content || []).find(x=>x.type==="output_text")?.text || "").trim();
    if (controller.signal.aborted || now()-start >= BRUNA_WRITER_TIMEOUT_MS) {outcome="timeout";return report(outcome);}
    if (data.status !== "completed" || !draft) {outcome="invalid_response";return report(outcome);}
    outcome="completed";
    const tokens=s=>new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]);
    const a=tokens(reference), b=tokens(draft);
    const gate = draft.includes(financial) ? validate(draft,financial) : {allowed:false,rule:"protected_financial_copy"};
    return {...report(gate.allowed === true ? "passed":"blocked"),blockedRule:gate.allowed === true ? undefined : gate.rule,
      guardChanges:gate.guardChanges,
      characters:Array.from(draft).length,questions:(draft.match(/\?/g)||[]).length,
      similarity:[...a].filter(w=>b.has(w)).length/Math.max(1,new Set([...a,...b]).size)};
  } catch {outcome=controller.signal.aborted?"timeout":"request_failed";return report(outcome);}
  finally {clearTimeout(timer);}
  function report(status) {
    const durationMs=now()-start;
    return {status,aiExecution:summarizeAIExecution([{stage:"writer",outcome,usage,httpStatus:statusCode,durationMs}],durationMs)};
  }
}
