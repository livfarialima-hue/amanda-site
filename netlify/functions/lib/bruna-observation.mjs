// Offline observation only. The reader never receives the oracle or permission to send.
import { openingContext, foldMarketingText } from "./marketing-prefill.mjs";
import { consultationQuestionTopics } from "./patient-turn-context.mjs";
import { requestedWindow } from "./appointment-suggestions.mjs";
import { BRUNA_CLASSIFIER_MODEL, BRUNA_CLASSIFIER_EFFORT } from "./bruna-model-config.mjs";

export function evidenceTopics(text) {
  const ctx = openingContext(text);
  const value = foldMarketingText(ctx.addition);
  const window = requestedWindow(ctx.addition);
  return [...new Set([...consultationQuestionTopics(ctx.addition),
    ctx.human && "human",ctx.stop && "stop",ctx.correction && "correction",
    ctx.referrer && "referrer",ctx.beneficiary && "beneficiary",ctx.declined && "declined",
    (window || (!ctx.declined && /\b(?:marcar|agendar|horarios)\b/.test(value))) && "appointment",
    window?.strict && "strict_bound", window?.excluded && "excluded_day",
    /\b(?:piorando|urgente)\b/.test(value) && "urgent"].filter(Boolean))].sort();
}

export async function observeReading(turns, read) {
  const text = turns.join("\n");
  const required = evidenceTopics(text);
  const request = {model:BRUNA_CLASSIFIER_MODEL, effort:BRUNA_CLASSIFIER_EFFORT, input:[...turns],
    instructions:"Leia somente as entradas sem resposta. Separe origem, pessoa atendida, indicador, perguntas, correções, recusas e restrições. Devolva apenas pedidos com tema e evidencia literal e uma lista de ambiguidades. Sem resposta ao paciente."};
  const data = await read(request);
  const verified = new Set();
  let invalid = !Array.isArray(data?.pedidos) || !Array.isArray(data?.ambiguidades);
  for (const item of Array.isArray(data?.pedidos) ? data.pedidos : []) {
    const evidence = item?.evidencia;
    if (typeof evidence !== "string" || !evidence.trim() || !text.includes(evidence) ||
        !required.includes(item.tema) || !evidenceTopics(evidence).includes(item.tema)) invalid = true;
    else verified.add(item.tema);
  }
  return {status:invalid ? "contradiction" : data.ambiguidades.length || verified.size!==required.length ? "review" : "consistent",
    required:required.length,covered:verified.size,model:data?.model || "simulated",automaticAllowed:false};
}

// One current snapshot per opportunity, decisions deduplicated by event and version.
// Missing evidence does not enter the numerator as a success.
export function measureOpportunities(rows, now) {
  const rates = {};
  const seen = new Set();
  let cost = 0, unknownCost = 0, unlinked = 0, missingReceipt = 0, reviews = 0, minutes = 0;
  function metric(name, eligible, value) {
    const r = rates[name] ||= {eligible:0,yes:0,unknown:0};
    if (!eligible) return;
    r.eligible++;
    if (value===true) r.yes++;
    else if (value!==false) r.unknown++;
  }
  for (const row of [...rows].sort((a,b)=>b.updatedAt-a.updatedAt)) {
    if (!row.id || seen.has(row.id) || !row.eligible) continue;
    seen.add(row.id);
    const age = (now-row.openedAt)/86400000;
    if (!row.delivered) missingReceipt++;
    if (!row.identityVerified) unlinked++;
    if (row.handoff) {reviews++; minutes += row.teamMinutes || 0;}
    const calls = new Map((row.calls || []).map(c=>[c.eventId+"|"+c.version+"|"+c.attempt,c]));
    if (!row.calls) unknownCost++;
    for (const c of calls.values()) {
      if (Number.isFinite(c.cost)) cost+=c.cost;
      else unknownCost++;
    }
    metric("resolved",row.answerable,row.resolved);
    metric("handled",row.hasRequests,row.handled);
    metric("continued24h",age>=1 && row.delivered,row.usefulPatientReply24h);
    metric("preserved",row.preferenceGiven,row.preserved);
    metric("validOffer",row.readyToSchedule,row.compatibleOffer);
    const visits = new Map();
    for (const v of [...(row.visits||[])].sort((a,b)=>a.updatedAt-b.updatedAt)) {
      if (v.id) visits.set(v.seriesId || v.id,v);
    }
    const past = [...visits.values()].filter(v=>!v.cancelled && !v.rescheduled && v.start<=now && v.start>=row.openedAt);
    const valid = row.identityVerified && row.visitsComplete;
    metric("visit30d",row.isNew && age>=30,!valid ? null :
      past.some(v=>v.first && v.attended && v.start-row.openedAt<=30*86400000) ? true :
        past.some(v=>v.attended==null || v.first==null) ? null : false);
    for (const v of past) metric("attendance",true,valid ? v.attended : null);
  }
  return {rates,opportunities:seen.size,missingReceipt,unlinked,reviews,minutes,unknownCost,
    costPerOpportunity:unknownCost || !seen.size ? null : cost/seen.size};
}
