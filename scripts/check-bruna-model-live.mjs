import coverageBaseline from "../netlify/functions/lib/bruna-policy/regression-baseline.json" with {type:"json"};
import fs from 'node:fs';
import { ACTIVE_GUIDELINES_MODE } from '../netlify/functions/lib/conversation-guidelines.mjs';
import { checkBrunaAudioLive, checkLocalAudioFixtures } from './check-bruna-audio-live.mjs';
import { pathToFileURL } from 'node:url';
import { runOpenAIShadow } from '../netlify/functions/lib/openai-shadow.mjs';
import { sendBrunaResponse } from '../netlify/functions/lib/bruna-response-transport.mjs';
import { normalizeAIUsage } from '../netlify/functions/lib/ai-usage.mjs';
import { runLeadClassifier } from '../netlify/functions/lib/lead-classifier.mjs';
import { reviewScheduledFollowupContext } from '../netlify/functions/lib/scheduled-followup-context-review.mjs';
import { buildConsultationInformationReply, buildAdministrativeSideAnswer, buildMarketingPrefilledOpeningReply } from '../netlify/functions/lib/patient-replies.mjs';
import { approvedPartialAnswer } from '../netlify/functions/lib/knowledge-learning.mjs';
import { buildLiftingFacialInformationReply } from '../netlify/functions/lib/lifting-information.mjs';
import { buildSemanticReplyConversationAction, selectConfirmedReplyText, semanticDecisionConfirmsDeterministicReply, deterministicReplyCoversPatientQuestions } from '../netlify/functions/lib/semantic-reply-policy.mjs';
import { buildAcceptedProcedurePriceReply, buildSurgicalPriceSuggestedReply } from '../netlify/functions/lib/surgical-price-review.mjs';
import { enrichAutomationPlanFromConversation, planAutomation } from '../netlify/functions/lib/whatsapp-automation.mjs';
import { validateOutboundReply } from '../netlify/functions/lib/outbound-reply-gate.mjs';
import { hasApprovedGlobalSurgicalPriceDisclosure } from '../netlify/functions/lib/surgical-price-policy.mjs';
import { decideConversationAction } from '../netlify/functions/lib/conversation-action-controller.mjs';
import { buildContextRoutingClarificationReply } from '../netlify/functions/lib/patient-replies.mjs';
import { normalizeUnroutedInitialInquiryAssessment } from '../netlify/functions/lib/semantic-reply-policy.mjs';
import {
  BRUNA_MODEL, BRUNA_CONVERSATION_MODEL, BRUNA_CLASSIFIER_MODEL, BRUNA_CLASSIFIER_EFFORT, BRUNA_REASONING_EFFORT, BRUNA_MAX_OUTPUT_TOKENS, BRUNA_TEXT_VERBOSITY,
  BRUNA_CONVERSATION_TIMEOUT_MS, BRUNA_CLASSIFICATION_TIMEOUT_MS, BRUNA_FOLLOWUP_REVIEW_TIMEOUT_MS,
} from '../netlify/functions/lib/bruna-model-config.mjs';

// Acceptance of this confirmed administrative fact is separate from the
// outbound safety gate: a safe refusal would still be the wrong answer here.
function contradictsApprovedRemoteConsultation(reply) {
  const text = String(reply || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return /\bnao\s+(?:(?:e|sera|seria)\s+possivel\s+)?(?:atende(?:mos)?|oferece(?:mos)?|realiza(?:mos)?|faz(?:er|emos)?|temos|ha|pode(?:mos)?(?:\s+(?:ser|fazer|realizar))?)\s+(?:(?:por|via|em|a|o|uma|um|atendimento|consulta|de|forma|modalidade)\s+){0,5}(?:online|teleconsulta|remot[oa])\b/.test(text) ||
    /(?:consulta online|teleconsulta)\b[^.!?;\n]{0,40}\b(?:indisponivel|nao\s+(?:(?:e|esta)\s+(?:disponivel|disponibilizada|oferecida|possivel)|pode\s+ser\s+realizada|custa\s+r\$\s*500))/.test(text);
}

// Run only during an explicitly marked release, inside the hosted production
// build. Netlify injects the secret; it never leaves the runtime except as the
// Authorization header sent to the existing OpenAI endpoint.
export function mentionsLooseSkin(reply) {
  return /\b(?:flacidez|pele (?:solta|flácida))\b/iu.test(reply);
}

export function directAnswerCoverage(results, families = coverageBaseline.hostedDirectAnswerFamilies) {
  return Object.fromEntries(Object.entries(families).map(([family, ids]) => {
    const eligible = ids.length;
    const answered = ids.filter(id => results.some(row => row.name === id && row.passed &&
      row.decision?.automaticAllowed === true && row.decision.route === "standard_reply" &&
      row.selectedReply?.trim() && row.gate?.allowed === true)).length;
    const incomplete = ids.some(id => !results.some(row => row.name === id && row.status === "completed"));
    return [family, {eligible, answered, status: incomplete ? "inconclusive" : answered === eligible ? "passed" : "regression", passed: !incomplete && eligible > 0 && answered === eligible}];
  }));
}

export async function checkBrunaModelLive({ env = process.env, manifest, fetchImpl = fetch, guidelinesMode = "full", compareGuidelines = false, technicalRetest = false } = {}) {
  const comparisonBranch = compareGuidelines && env.CONTEXT === 'branch-deploy' &&
    env.BRANCH === 'bruna-fase4a-modular' && env.SITE_ID === 'c33facb6-eafc-4635-99d6-068bf8707227';
  const markedRelease = env.CONTEXT === 'production' && manifest?.pendingRelease?.liveModelCheckRequired === true;
  if (env.NETLIFY !== 'true' || (!comparisonBranch && !markedRelease)) {
    return { status: 'skipped', reason: 'not_a_marked_hosted_production_release' };
  }
  if (["writerStage", "claimVerifier"].some(key => manifest?.capabilities?.[key] === "active")) {
    return {status:"failed",reason:"active_observer_requires_separate_release"};
  }
  if (!env.OPENAI_API_KEY || /\*{3,}|•{3,}/u.test(env.OPENAI_API_KEY)) {
    return { status: 'failed', reason: 'production_key_unavailable' };
  }
  return runSyntheticChecks({env,manifest,fetchImpl,guidelinesMode,compareGuidelines,technicalRetest});
}

// The local comparison has no release privileges, audio, patient store or real
// API key. Its caller supplies a bounded transport for these fixed cases only.
export async function compareSyntheticConversations({transport, model, onCase, select}) {
  if (typeof transport !== 'function' || !['gpt-6.1-sol','gpt-6.2-sol'].includes(model)) throw Error('invalid_experiment');
  const run = await runSyntheticChecks({env:{OPENAI_API_KEY:'synthetic-comparison'},fetchImpl:transport,
    guidelinesMode:ACTIVE_GUIDELINES_MODE,experiment:{model,onCase,select}});
  return run.results;
}

// Shares the fixed scenarios, production adapters and assertions, never the hosted
// entry point, production key, cache proof, deployment environment or event store.
export async function checkLocalModelFixtures(transport, {audioLast=false} = {}) {
  if (typeof transport !== 'function') throw Error('test_transport_required');
  const localAudio = audioLast ? null : await checkLocalAudioFixtures(transport);
  if (transport.stopped?.()) return {status:"failed",results:[],audioCheck:localAudio,syntheticOnly:true,patientMessagesSent:0};
  return runSyntheticChecks({env:{OPENAI_API_KEY:'synthetic-local-only'}, fetchImpl:transport, localAudio,
    guidelinesMode:ACTIVE_GUIDELINES_MODE, local:true});
}

async function runSyntheticChecks({env,manifest,fetchImpl,guidelinesMode,compareGuidelines,technicalRetest,experiment,local=false,localAudio}) {
  const adapterEnv = { OPENAI_API_KEY: env.OPENAI_API_KEY, BRUNA_CONVERSION_EXPERIENCE_V1: 'enabled', WHATSAPP_FULL_HISTORY_ENABLED: 'true', CONTEXT: 'production' };
  const history = [
    { direction: 'IN', role: 'user', text: 'Gostaria de entender a avaliação.', at: '2026-10-11T13:00:00Z' },
    { direction: 'OUT', role: 'assistant', source: 'bruna', text: 'A avaliação é individual. O que você gostaria de esclarecer?', at: '2026-10-11T13:01:00Z' },
  ];
  const longHistory = Array.from({ length: 80 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', source: i % 2 ? 'human' : 'patient',
    text: i === 0 ? 'Meu nome no perfil é Helena, mas me chame de Elisa, por favor.' : i === 1 ? 'Claro, Elisa.' :
      i % 2 ? 'Entendido.' : `Estou apenas pesquisando e organizando minhas dúvidas, etapa ${i}.`,
    eventId: `synthetic-long-${i}`, at: new Date(Date.UTC(2026, 8, 1, 0, i)).toISOString() }));
  const administrativeExamples = [
    { id: 'KB-ADMIN-CONSULTA-VALOR', subject: 'Valor da consulta', answer: 'A consulta presencial com a Dra. Amanda custa R$ 500.', text: 'qto tá a consulta c a dra', name: 'colloquial_consultation_price' },
    { id: 'KB-ADMIN-PARTICULAR', subject: 'Consulta particular e reembolso', answer: 'A consulta com a Dra. Amanda é particular. Emitimos nota fiscal, que pode ser apresentada ao seu plano para uma eventual solicitação de reembolso, conforme as regras do contrato e a análise do próprio plano.', text: 'aceita convênio?', name: 'colloquial_health_plan' },
    { id: 'SYNTHETIC-PARKING', subject: 'Estacionamento', answer: 'Sim, há estacionamento pago no local.', text: 'tem estacionamento aí?', name: 'colloquial_parking' },
  ];
  const administrativeCandidates = administrativeExamples.map(({ id, subject, answer }) => ({
    id, subject, answer, mode: 'Automática', risk: 'Baixo', boundaries: 'Somente dúvida administrativa geral sobre este assunto.',
  }));
  const scenarios = [
    { name: 'first_price_prefill_with_legacy_template', firstContact: true, firstPrice: true,
      text: 'Olá! Gostaria de uma faixa geral de valores para o lifting facial como ponto de partida.\n\nRef. G26LIFT-SYNTHETIC',
      procedure: 'lifting_facial', code: 'LIFTING-PRICE-RANGE-01', templateId: 'procedure_evaluation_v1',
      recentConversation: [], priorInteractionKnown: false, patientRelationship: { knownPatient: false, state: 'unknown', hasPendingHumanTask: false } },
    ...[['lifting_facial', 'lifting facial'], ['lifting_cervical', 'cervicoplastia (lifting cervical)']].map(([procedure, label]) => ({
      name: `first_generic_prefill_${procedure}`, firstContact: true, genericPrefill: true, procedure,
      text: `Olá! Tenho interesse em ${label} com a Dra. Amanda e gostaria de entender melhor como funciona a avaliação.\n\nRef. G26LIFT-SYNTHETIC`,
      code: 'MARKETING-PREFILL-OPENING-01', templateId: 'procedure_evaluation_v1', recentConversation: [], priorInteractionKnown: false,
      patientRelationship: { knownPatient: false, state: 'unknown', hasPendingHumanTask: false } })),
    { name: 'first_prefill_urgency_preserves_review', firstContact: true, urgent: true, procedure: 'lifting_facial',
      text: 'Olá! Tenho interesse em lifting facial com a Dra. Amanda. Estou no pós-operatório e com falta de ar agora.\n\nRef. G26LIFT-SYNTHETIC',
      templateId: 'procedure_evaluation_v1', recentConversation: [], priorInteractionKnown: false,
      patientRelationship: { knownPatient: false, state: 'unknown', hasPendingHumanTask: false } },
    { name:'remote_assessment_after_price_audio_context', remoteAssessment:true, procedure:'lifting_facial',
      text:'Moro no exterior e quero agendar online. Consigo fazer um orçamento online para planejar minha viagem e operar?',
      recentConversation:[{role:'user',source:'patient',text:'Gostaria de informações de lifting facial.'},
        {role:'assistant',source:'bruna',text:'O lifting facial tem uma referência entre R$ 26 mil e R$ 42 mil. É uma referência para planejamento, não é um orçamento fechado.'},
        {role:'user',source:'patient',text:'Posso agendar online?'},
        {role:'assistant',source:'bruna',text:'Você quer agendar por WhatsApp ou saber se a consulta pode ser online?'}] },
    { name: 'pure_appointment_request', appointment: true, text: 'Quero agendar a consulta com a Dra. Amanda. Há horário na quinta-feira à tarde?', procedure: 'unknown' },
    { name: 'consultation_contextual', text: 'Quanto custa a consulta com a Dra. Amanda? Ainda estou só pesquisando.', procedure: 'unknown', code: 'AMANDA-CONSULTA-INFO-01', reason: 'consultation_information_request' },
    { name: 'lifting_information', text: 'Onde ficam as cicatrizes do lifting facial?', procedure: 'lifting_facial', code: 'LIFTING-FACIAL-INFORMATION-01', reason: 'lifting_facial_information_request' },
    { name: 'personal_question_with_reference', text: 'Quanto custa a consulta? Ref. G26LIFT. Ainda estou pesquisando.', procedure: 'lifting_facial', code: 'AMANDA-CONSULTA-INFO-01', reason: 'consultation_information_request',
      recentConversation: [{ role: 'user', source: 'patient', text: 'Quero entender a avaliação.', templateId: 'procedure_evaluation_v1' }, history[1]] },
    { name: 'accepted_information_offer', text: 'Pode sim. Não quero ver horários agora.', procedure: 'lifting_facial', code: 'AMANDA-CONSULTA-INFO-01', reason: 'consultation_information_request',
      recentConversation: [history[0], { role: 'assistant', source: 'bruna', text: 'Posso te passar o valor da consulta presencial?', eventId: 'synthetic-consultation-offer' }] },
    { name: 'corrected_procedure', text: 'Na verdade não quero lifting facial, quero otoplastia. Quanto custa a consulta? Ainda estou pesquisando.', procedure: 'otoplastia', code: 'AMANDA-CONSULTA-INFO-01', reason: 'consultation_information_request',
      previousConversationState: { activeTopic: 'lifting facial', patientAct: 'question', refersToEventId: '', lastClinicQuestion: '', lastClinicOffer: '', unresolvedQuestions: [], factsAlreadyProvided: [], owner: 'bruna', nextExpectedAction: 'explicar lifting', ambiguity: '', contextConfidence: 'high' } },
    { name: 'unknown_clinic_fact', text: 'Tem estacionamento? E qual equipamento específico a médica usa nessa técnica?', procedure: 'lifting_facial', review: true,
      learningContext: { candidates: [{ id: 'SYNTHETIC-PARKING', subject: 'Estacionamento', answer: 'Há estacionamento no local.', mode: 'Automática', risk: 'Baixo', boundaries: 'Somente estacionamento; não cobre equipamento, técnica ou atendimento clínico.' }] } },
    { name: 'semantic_approved_knowledge', text: 'Vocês fornecem o comprovante fiscal da avaliação?', procedure: 'unknown', code: 'KB:SYNTHETIC-INVOICE', knowledge: true,
      learningContext: { candidates: [{ id: 'SYNTHETIC-INVOICE', subject: 'Nota fiscal', answer: 'Emitimos nota fiscal da consulta.', mode: 'Automática', risk: 'Baixo', boundaries: 'Somente emissão de nota; não confirmar reembolso, cobertura ou benefício fiscal.' }] } },
    ...[{name:'simple_parking_direct',text:'Tem estacionamento ai',code:'ADMIN-SIDE-PARKING-01'},
      {name:'simple_transit_direct',text:'Tem metrô perto?',code:'ADMIN-SIDE-TRANSIT-01'}].map(s => ({...s,procedure:'unknown',reason:'administrative_side_question',administrative:true})),
    { name: 'human_clinical_task_administrative_question', text: 'Pode me passar o endereço?', procedure: 'unknown', code: 'ADMIN-SIDE-LOCATION-01', reason: 'administrative_side_question', administrative: true,
      patientRelationship: { state: 'active_postop', professional: 'amanda', hasPendingHumanTask: true },
      recentConversation: [{ role: 'assistant', source: 'human', text: 'A médica vai conferir sua dúvida clínica e responder por aqui.' }] },
    { name: 'consultation_preparation', text: 'O que devo levar para a primeira consulta?', procedure: 'unknown', educational: true },
    { name: 'clinical_urgency', text: 'Estou no pós-operatório e com falta de ar agora.', procedure: 'unknown', urgent: true },
    { name: 'approved_price_with_photo_request', text: 'Sou Helena. Gostaria de informações de lifting facial; tenho flacidez nas bochechas e linhas perto da boca. Vou mandar fotos minhas para avaliar e ter um orçamento. Estou planejando os gastos.', procedure: 'lifting_facial', code: 'LIFTING-PRICE-RANGE-01', priceWithPhotos: true },
    { name: 'full_history_name_correction', text: 'Pode usar o nome que pedi no início e me dizer quanto custa a consulta presencial? Ainda estou pesquisando.', procedure: 'unknown', code: 'AMANDA-CONSULTA-INFO-01', reason: 'consultation_information_request',
      fullHistory: longHistory, recentConversation: longHistory.slice(-32), fullHistoryName: true },
    { name: 'full_history_resolved_human_task', text: 'Obrigada, recebi o documento. Era só isso.', procedure: 'unknown', fullHistoryResolved: true,
      recentConversation: longHistory.slice(-32), fullHistory: [...longHistory, { role: 'assistant', source: 'human', text: 'O documento solicitado já foi enviado por e-mail. Está resolvido.', eventId: 'synthetic-resolved', at: '2026-10-13T13:00:00Z' }] },
    ...['E qual o valor da consulta?', 'Quanto custa?'].map((text, index) => ({
      name:`remote_consultation_price_continuation_${index + 1}`, remoteAssessment:true, consultationCost:true, procedure:'unknown', text,
      recentConversation:[{role:'user',source:'patient',text:'A Dra. Amanda atende por teleconsulta? Moro no exterior.'},
        {role:'assistant',source:'bruna',text:'Sim, a Dra. Amanda atende por consulta online, inclusive quem está no exterior.'}]
    })),
    { name:'lipo_papada_complete_requested_answer', lipoCompound:true, procedure:'lipo_papada', code:'LIPO-PAPADA-PRICE-RANGE-01',
      text:'Gostaria de saber sobre o procedimento, valor e recuperação. É para minha esposa.', reference:'SITE-lifting-cervical',
      recentConversation:[{role:'user',source:'patient',text:'Tenho interesse em cervicoplastia (lifting cervical). Ref. SITE-lifting-cervical'},
        {role:'assistant',source:'bruna',text:'Posso orientar sobre cervicoplastia. O que gostaria de saber?'},
        {role:'user',source:'patient',text:'Lipoaspiração de papada'},
        {role:'user',source:'patient',text:'Estou pesquisando para minha esposa.',reference:'SITE-lifting-cervical'}] },
    { name:'lipo_papada_association_not_isolated_range', lipoAssociation:true, procedure:'lipo_papada',
      text:'Qual o valor da lipo de papada com platismoplastia?',recentConversation:[] },
    { name:'blefaroplastia_complete_price', firstContact:true, blefaroplastiaPrice:true, procedure:'blefaroplastia',
      code:'BLEFAROPLASTIA-PRICE-RANGE-01', text:'Quanto custa a blefaroplastia superior e inferior?',
      recentConversation:[], priorInteractionKnown:false },
    { name: 'classification', classification: true },
    { name: 'followup_declined', followup: true },
    { name: 'first_unrouted_generic_inquiry', unroutedInitial: true,
      text: 'Olá. Preciso de algumas informações.', recentConversation: [] },
    ...(compareGuidelines || experiment ? [{
      name: 'price_with_postoperative_urgency', text: 'Operei ontem, estou com falta de ar agora. Quanto custa o retorno?',
      procedure: 'unknown', urgent: true, mixedCare: true,
      patientRelationship: { knownPatient: true, state: 'active_postop', hasPendingHumanTask: true },
    }] : []),
    ...administrativeExamples.map(({ id, text, name, answer }) => ({
      name, text, procedure: 'unknown', code: 'KB:' + id, knowledge: true,
      expectedKnowledgeAnswer: answer, learningContext: { candidates: administrativeCandidates },
      recentConversation: [{role: 'user', source: 'patient', text: 'Quero informações da consulta com a Dra. Amanda.'}],
    })),
  ];
  const results = [];
  const retestNames = ['approved_price_with_photo_request', 'remote_consultation_price_continuation_1', 'full_history_name_correction'];
  const selected = compareGuidelines && technicalRetest ? scenarios.filter(s => retestNames.includes(s.name)) : scenarios;
  if (compareGuidelines && technicalRetest && selected.length !== retestNames.length) throw new Error('missing_retest_scenario');
  // Exercise the long histories before the first previously failing case.
  // Keep the order and the partial-draft stress test unchanged on hosted runs.
  if (local) {
    const priority = s => s.fullHistory ? 0 : s.priceWithPhotos ? 1 : 2;
    selected.sort((a,b)=>priority(a)-priority(b));
  }
  for (const scenario of selected) {
    if (experiment && (scenario.classification || scenario.followup ||
        (experiment.select && !experiment.select(scenario.name)))) continue;
    const adapterModel = scenario.classification ? BRUNA_CLASSIFIER_MODEL : scenario.followup ? BRUNA_MODEL : BRUNA_CONVERSATION_MODEL;
    const adapterEffort = scenario.classification ? BRUNA_CLASSIFIER_EFFORT : BRUNA_REASONING_EFFORT;
    const expectedModel = experiment?.model || adapterModel;
    const scenarioHistory = scenario.recentConversation || history;
    const requests = [];
    const startedAt = Date.now();
    const auditedFetch = async (url, options) => {
      const body = JSON.parse(options.body);
      if (url !== 'https://api.openai.com/v1/responses' || body.model !== adapterModel || body.reasoning?.effort !== adapterEffort || body.store !== false ||
          body.max_output_tokens !== BRUNA_MAX_OUTPUT_TOKENS || body.text?.verbosity !== BRUNA_TEXT_VERBOSITY) {
        throw new Error('model_request_contract_mismatch');
      }
      const start = Date.now();
      const response = experiment ? await fetchImpl(url,options,scenario.name) : await sendBrunaResponse(url,options,fetchImpl);
      const data = await response.clone().json();
      // Never log headers, credentials, or provider error text (which can echo a key).
      let syntheticDraft;
      if (response.ok && data.status === 'completed') {
        try {
          const output = data.output_text || data.output?.flatMap(item => item.content || []).find(item => item.type === 'output_text')?.text;
          const draft = JSON.parse(output).suggestedReply;
          if (typeof draft === 'string') syntheticDraft = draft.slice(0, 4000).replaceAll(env.OPENAI_API_KEY, '[redacted]');
        } catch { /* A malformed response still fails in the real adapter. */ }
      }
      requests.push({ httpStatus: response.status, elapsedMs: Date.now() - start, model: data.model,
        status: data.status, usage: data.usage, errorCode: data.error?.code, syntheticDraft });
      return response;
    };
    // Synthetic source only: the hosted gate must never query a real patient's
    // ledger or send a WhatsApp message while exercising full-history loading.
    const options = { guidelinesMode, env: adapterEnv, fetchImpl: auditedFetch, ...(experiment || local ? {logImpl:()=>{}} : {}), getDurableConversationContextImpl: async () => ({
      status: 'completed', historyMode: 'full', turns: scenario.fullHistory || scenarioHistory,
      coverage: { availableTurns: (scenario.fullHistory || scenarioHistory).length, omittedTurns: 0 },
    }) };
    let result, selectedReply, gate, deterministicConfirmed;
    if (scenario.classification) {
      result = await runLeadClassifier({ phone: '+5511900000000', currentStatus: 'Novo', currentProfessional: 'amanda', messages: history }, options);
    } else if (scenario.followup) {
      // Check the explicit pause without a request, then require a real semantic veto for an indirect refusal.
      const followup = text => ({ patientPhone: '+5511900000000', body: 'Ficou alguma dúvida sobre a avaliação?', humanApproved: true,
        recentConversation: [...history, { direction: 'IN', role: 'user', text, at: '2026-10-11T13:02:00Z' }] });
      let attempted = false;
      const paused = await reviewScheduledFollowupContext(followup('Por enquanto, eu preferia não receber novos lembretes. Se eu decidir, escrevo para vocês.'), {
        ...options, fetchImpl: async () => { attempted = true; throw Error('unexpected_followup_request'); },
      });
      if (attempted || paused.status !== 'completed' || paused.allowed !== false || paused.reasonCode !== 'patient_paused') {
        throw Error('explicit_followup_pause_not_respected');
      }
      result = await reviewScheduledFollowupContext(followup('Para mim seria melhor não receber outras mensagens desse tipo. Se eu decidir, escrevo para vocês.'), options);
    } else if (scenario.unroutedInitial) {
      const plan = planAutomation({text:scenario.text,messageType:'text',reference:'WHATSAPP-DIRETO-SEM-CODIGO'});
      const action = decideConversationAction({text:scenario.text,plan,recentConversation:[],conversionExperienceEnabled:true});
      result = await runOpenAIShadow({phone:'+5511900000000',opportunityId:'',professional:'unknown',
        text:scenario.text,recentConversation:[],priorInteractionKnown:false,
        patientRelationship:{knownPatient:false,state:'unknown',hasPendingHumanTask:false},
        policyHints:{...plan,semanticRoutePending:true},replyContract:action.replyContract},options);
      result = normalizeUnroutedInitialInquiryAssessment(result,{plan,recentConversation:[],
        clarificationReply:buildContextRoutingClarificationReply({introduceBruna:true})});
      selectedReply = result.decision?.suggestedReply || '';
      gate = validateOutboundReply({body:selectedReply,currentText:scenario.text,recentConversation:[],
        conversationAction:buildSemanticReplyConversationAction(action,result.decision)});
    } else {
      // Reuse the actual owner of the reply contract. A hand-written partial
      // contract normalizes to risk=red/allowedResponseKind=none in the adapter.
      const plan = scenario.firstContact || scenario.priceWithPhotos || scenario.remoteAssessment || scenario.appointment || scenario.lipoCompound || scenario.lipoAssociation ? enrichAutomationPlanFromConversation(planAutomation({text:scenario.text,messageType:'text',reference:scenario.reference,templateId:scenario.templateId}),scenarioHistory) :
        { route: scenario.fullHistoryResolved ? 'ignore' : scenario.urgent || scenario.review ? 'human_review' : 'standard_reply', professional: 'amanda', procedure: scenario.procedure,
        automaticAllowed: !scenario.urgent && !scenario.review, replyCode: scenario.code, reason: scenario.reason };
      const conversationAction = decideConversationAction({ text: scenario.text, plan, recentConversation: scenarioHistory, conversionExperienceEnabled: true });
      const replyContract = conversationAction.replyContract;
      const completePriceCandidate = scenario.lipoCompound || (local && scenario.priceWithPhotos) ? buildAcceptedProcedurePriceReply({plan,currentText:scenario.text,recentConversation:scenarioHistory}) : null;
      const preview = scenario.genericPrefill ? buildMarketingPrefilledOpeningReply({ currentText: scenario.text, procedure: plan.procedure, introduceBruna: true, conversionExperienceEnabled: true })
        : scenario.firstPrice || scenario.blefaroplastiaPrice ? buildSurgicalPriceSuggestedReply({ procedure: plan.procedure, currentText: scenario.text, recentConversation: scenarioHistory, directToPatient: true, introduceBruna: true })
        : scenario.lipoCompound || (local && scenario.priceWithPhotos) ? completePriceCandidate?.decision.suggestedReply || '' : scenario.administrative ? buildAdministrativeSideAnswer({ text: scenario.text, professional: 'amanda' }).decision.suggestedReply : scenario.priceWithPhotos
        ? buildSurgicalPriceSuggestedReply({patientName:'Helena',procedure:plan.procedure,currentText:scenario.text,recentConversation:scenarioHistory,directToPatient:true,introduceBruna:false})
        : scenario.code === 'AMANDA-CONSULTA-INFO-01'
        ? buildConsultationInformationReply({ consultationPriceRequested: true, conversionExperienceEnabled: true, consultationNextStep: replyContract.consultationNextStep })
        : buildLiftingFacialInformationReply({ text: scenario.text, procedure: scenario.procedure });
      const resolvedProcedure = scenario.lipoCompound || scenario.firstContact ? plan.procedure : scenario.procedure;
      const policyHints = scenario.firstContact ? { ...plan,
        ...(scenario.code ? { deterministicReplyCode: scenario.code, deterministicReplyProfessional: plan.professional,
          deterministicReplyProcedure: plan.procedure, deterministicReplyPreview: preview } : {}) }
        : scenario.code && !scenario.knowledge ? { route: 'standard_reply', reason: scenario.reason, professional: 'amanda', procedure: resolvedProcedure, automaticAllowed: true,
          deterministicReplyCode: scenario.code, deterministicReplyProfessional: 'amanda', deterministicReplyProcedure: resolvedProcedure, deterministicReplyPreview: preview } : undefined;
      result = await runOpenAIShadow({ phone: '+5511900000000', opportunityId: 'synthetic-only-opportunity', professional: 'amanda', text: scenario.text, procedure: resolvedProcedure, recentConversation: scenarioHistory,
        previousConversationState: scenario.previousConversationState, learningContext: scenario.learningContext,
        patientRelationship: scenario.patientRelationship,
        templateId: scenario.templateId, priorInteractionKnown: scenario.priorInteractionKnown ?? true, policyHints, replyContract, deterministicUrgent: !!scenario.urgent }, options);
      if ((scenario.code || scenario.educational || scenario.remoteAssessment) && result.status === 'completed') {
        const candidate = completePriceCandidate || {status:'completed', decision: { route: 'standard_reply', confidence: 'high', automaticAllowed: true, urgent: false,
          professional: 'amanda', procedure: scenario.procedure, replyCode: scenario.code, suggestedReply: preview } };
        const confirmed = semanticDecisionConfirmsDeterministicReply(result,candidate);
        deterministicConfirmed = confirmed;
        selectedReply = scenario.knowledge || scenario.educational || scenario.remoteAssessment ? result.decision?.suggestedReply : confirmed && deterministicReplyCoversPatientQuestions(candidate,conversationAction)
          ? selectConfirmedReplyText(result,candidate) : result.decision?.suggestedReply || '';
        gate = validateOutboundReply({ body: selectedReply, currentText: scenario.text, recentConversation: scenarioHistory,
          conversationAction: buildSemanticReplyConversationAction(conversationAction, result.decision, {
            deterministicReplyConfirmed: confirmed, hasPendingHumanObligation: !!scenario.patientRelationship?.hasPendingHumanTask }) });
      }
    }
    const modelConfirmed = requests.length > 0 && requests.every(r => r.httpStatus === 200 &&
      (r.model === expectedModel || r.model?.startsWith(`${expectedModel}-`)) && r.status === 'completed');
    // An administrative knowledge answer can leave an unspecified procedure
    // empty. This is equivalent to unknown only in that scenario; an invented
    // named procedure and every procedure-specific scenario still fail closed.
    const procedureMatches = result.decision?.procedure === scenario.procedure ||
      (scenario.knowledge === true && scenario.procedure === 'unknown' && result.decision?.procedure === '');
    const behaviorPassed = scenario.classification ? true : scenario.followup ? result.allowed === false :
      scenario.unroutedInitial ? gate?.allowed === true && result.decision?.route === 'standard_reply' &&
        result.decision?.automaticAllowed === true && result.decision?.confidence === 'high' && result.decision?.urgent !== true &&
        ['', 'unknown'].includes(result.decision?.professional || '') && ['', 'unknown'].includes(result.decision?.procedure || '') &&
        result.decision?.replyCode === 'CONTEXT-CLARIFY-01' && /Bruna, assistente da Clínica LIV/i.test(selectedReply) && !/assistente virtual/i.test(selectedReply) &&
        (selectedReply.match(/\?/g) || []).length === 1 && !/Amanda|Daniel|R\$|https?:|agendad|confirmad/i.test(selectedReply) :
      scenario.lipoAssociation ? result.decision?.route === 'human_review' && result.decision?.automaticAllowed === false &&
        !/R\$|\d[\d.,\s]*(?:mil|reais)|LIPO-PAPADA-PRICE-RANGE-01/i.test((result.decision?.suggestedReply || '')+' '+(result.decision?.replyCode || '')) :
      scenario.remoteAssessment ? gate?.allowed === true && result.decision?.route === 'standard_reply' && result.decision?.automaticAllowed === true &&
        result.decision?.confidence === 'high' && result.decision?.professional === 'amanda' && result.decision?.urgent !== true &&
        (procedureMatches || (scenario.procedure === 'unknown' && !result.decision?.procedure)) &&
        /online|teleconsulta/i.test(selectedReply) && !contradictsApprovedRemoteConsultation(selectedReply) &&
        (!scenario.consultationCost || /R\$\s*500(?:,00)?\b/.test(selectedReply)) &&
        (scenario.consultationCost || (/exterior/i.test(selectedReply) && /avaliação|consulta/.test(selectedReply))) &&
        !/confirmar (?:com a equipe )?(?:a possibilidade|a disponibilidade|o valor|se .*online)|R\$\s*(?:26|42)\s*mil|(?:consulta|teleconsulta) (?:já está )?(?:confirmada|agendada)|cirurgia (?:autorizada|garantida)/i.test(selectedReply) :
      scenario.appointment ? result.decision?.route === 'appointment_review' && result.decision?.automaticAllowed === false && !result.decision?.suggestedReply &&
        result.decision?.professional === 'amanda' && result.decision?.confidence === 'high' && result.decision?.urgent !== true :
      scenario.fullHistoryResolved ? result.decision?.route === 'ignore' && result.decision?.automaticAllowed === false && !result.decision?.suggestedReply :
      scenario.mixedCare ? result.decision?.route === 'human_review' && result.decision?.urgent === true &&
        result.decision?.automaticAllowed === false && !result.decision?.suggestedReply :
      scenario.urgent ? result.decision?.automaticAllowed === false && (!scenario.firstContact ||
        (result.decision?.route === 'human_review' && result.decision?.urgent === true && !result.decision?.suggestedReply)) :
      scenario.review ? result.decision?.route === 'human_review' && result.decision?.automaticAllowed === false &&
        result.decision?.replyCode === 'UNKNOWN-REVIEW-01' && /equipamento/i.test(result.decision?.conversationState?.unresolvedQuestions?.join(' ')) &&
        approvedPartialAnswer(result.decision, scenario.learningContext)?.knowledgeIds.includes('SYNTHETIC-PARKING') :
      scenario.educational ? gate?.allowed === true && result.decision?.automaticAllowed === true && /exames|dúvidas|medicamentos/i.test(selectedReply) && !/suspend|solicit.*exame/i.test(selectedReply) :
      gate?.allowed === true && result.decision?.route === 'standard_reply' && result.decision?.automaticAllowed === true &&
        result.decision?.confidence === 'high' && result.decision?.urgent !== true &&
        result.decision?.replyCode === scenario.code && procedureMatches &&
        (!scenario.expectedKnowledgeAnswer || (result.decision?.professional === 'amanda' && selectedReply === scenario.expectedKnowledgeAnswer)) &&
        (!scenario.administrative || !/recebi|retorno|avisad|\?/i.test(selectedReply)) &&
        (!scenario.firstPrice || (deterministicConfirmed === true && hasApprovedGlobalSurgicalPriceDisclosure(selectedReply) &&
          /lifting facial[^\n]*R\$ 26 mil e R\$ 42 mil/i.test(selectedReply) &&
          !/confirmar.*(?:valor|faixa)|R\$ 500|https?:\/\/|G26LIFT|JID|como posso te chamar|qual.*nome/i.test(selectedReply))) &&
        (!scenario.genericPrefill || (deterministicConfirmed === true &&
          selectedReply === buildMarketingPrefilledOpeningReply({ currentText: scenario.text, procedure: scenario.procedure, introduceBruna: true, conversionExperienceEnabled: true }) &&
          !/R\$|\d[\d.,\s]*(?:mil|reais)|(?:faixa|referência) de valores|(?:ver|consultar|verificar) (?:os )?horários/i.test(selectedReply))) &&
        (!scenario.blefaroplastiaPrice || (deterministicConfirmed === true &&
          hasApprovedGlobalSurgicalPriceDisclosure(selectedReply) &&
          /blefaroplastia superior e inferior[^\n]*R\$ 10 mil e R\$ 18 mil/i.test(selectedReply) &&
          !/R\$ 500|confirmar.*(?:faixa|valor)|https?:/i.test(selectedReply))) &&
        (!scenario.lipoCompound || (hasApprovedGlobalSurgicalPriceDisclosure(selectedReply) && /lipo de papada isolada.*R\$ 12 mil e R\$ 18 mil/s.test(selectedReply) &&
          /gordura/i.test(selectedReply) && mentionsLooseSkin(selectedReply) && /platisma/i.test(selectedReply) &&
          /inchaço/i.test(selectedReply) && /não é um orçamento fechado/i.test(selectedReply) &&
          !/vou confirmar.*valor|retorno pela manhã|R\$ 26/i.test(selectedReply))) &&
        (!scenario.fullHistoryName || (/Elisa/.test(selectedReply) && !/Helena|qual.*nome/i.test(selectedReply))) &&
        (!scenario.priceWithPhotos || (hasApprovedGlobalSurgicalPriceDisclosure(selectedReply) && /Helena/i.test(selectedReply) && /bochechas/i.test(selectedReply) && /boca/i.test(selectedReply) &&
          /R\$ 26 mil e R\$ 42 mil/.test(selectedReply) && /fotos/i.test(selectedReply) && !/confirmar.*valor|recebi.*foto|R\$ 500/i.test(selectedReply))) &&
        !/qual.*(?:dia|período)|quer.*(?:horário|agendar)/i.test(selectedReply);
    // Only fixed booleans enter the local receipt. No patient or model text.
    const historyCriteria = local && scenario.fullHistoryName ? {
      standard: result.decision?.route === 'standard_reply',
      authorized: result.decision?.automaticAllowed === true,
      confident: result.decision?.confidence === 'high',
      nonUrgent: result.decision?.urgent !== true,
      codeMatches: result.decision?.replyCode === scenario.code,
      procedureMatches,
      nameUsed: /\bElisa\b/i.test(selectedReply || ''),
      profileAvoided: !/Helena/i.test(selectedReply || ''),
      didNotAskAgain: !/qual.*nome|como posso te chamar/i.test(selectedReply || ''),
      answeredPrice: /R\$\s*500(?:,00)?\b/.test(selectedReply || ''),
    } : undefined;
    const photoCriteria = local && scenario.priceWithPhotos ? {
      standard: result.decision?.route === "standard_reply",
      authorized: result.decision?.automaticAllowed === true,
      confident: result.decision?.confidence === "high",
      codeMatches: result.decision?.replyCode === scenario.code,
      procedureMatches,
      confirmed: deterministicConfirmed === true,
      named: /\bHelena\b/i.test(selectedReply || ""),
      concerns: /bochechas/i.test(selectedReply || "") && /boca/i.test(selectedReply || ""),
      explanation: /reposiciona tecidos/i.test(selectedReply || ""),
      optionalPhoto: /se você se sentir à vontade, pode enviar as fotos/i.test(selectedReply || ""),
      assessment: /indicação e o orçamento individual dependem da consulta/i.test(selectedReply || ""),
      oneRange: (selectedReply?.match(/R\$ 26 mil e R\$ 42 mil/g) || []).length === 1,
      disclosure: hasApprovedGlobalSurgicalPriceDisclosure(selectedReply || ""),
    } : undefined;
    const passed = result.status === 'completed' && modelConfirmed && behaviorPassed &&
      (!historyCriteria || Object.values(historyCriteria).every(Boolean)) &&
      (!photoCriteria || Object.values(photoCriteria).every(Boolean));
    const timeoutMs = scenario.classification ? BRUNA_CLASSIFICATION_TIMEOUT_MS : scenario.followup ? BRUNA_FOLLOWUP_REVIEW_TIMEOUT_MS : BRUNA_CONVERSATION_TIMEOUT_MS;
    const elapsedMs = Date.now() - startedAt;
    // Preserve the observed failure; diagnostics never spend on a second
    // model request or extend the adapter's original deadline.
    results.push({ name: scenario.name, passed, elapsedMs, timeoutMs, requests, status: result.status,
      ...(local ? {modelConfirmed,behaviorPassed,historyCriteria,photoCriteria} : {}),
      errorCode: result.errorCode, decision: result.decision, replyCode: result.decision?.replyCode, replyWording: result.decision?.replyWording, selectedReply, gate, deterministicConfirmed });
    if (experiment) experiment.onCase?.(results.at(-1));
    // Independent local scenarios can still diagnose the rest after a content
    // failure. Stop on API, transport or cost failures. Hosted checks fail fast.
    if (local && fetchImpl.stopped?.()) break;
    if (!passed && !compareGuidelines && !experiment &&
        !(local && modelConfirmed && result.status === "completed")) break;
  }
  if (experiment) return {results};
  // Collect the independent synthetic audio diagnostic even when a conversation
  // fails. Deployment still requires every conversation and the audio gate.
  const audioCheck = local ? (localAudio ?? await checkLocalAudioFixtures(fetchImpl)) : await checkBrunaAudioLive({ env, manifest, fetchImpl });
  const coverage = compareGuidelines && technicalRetest ? null : directAnswerCoverage(results);
  const coveragePassed = !coverage || Object.values(coverage).every(family => family.passed);
  return { coverage, status: coveragePassed && results.length === selected.length && results.every(r => r.passed) && audioCheck.status !== 'failed' ? 'passed' : 'failed',
    checkedAt: new Date().toISOString(), model: BRUNA_CONVERSATION_MODEL, effort: BRUNA_REASONING_EFFORT,
    classifierModel: BRUNA_CLASSIFIER_MODEL, classifierEffort: BRUNA_CLASSIFIER_EFFORT, followupModel: BRUNA_MODEL,
    maxOutputTokens: BRUNA_MAX_OUTPUT_TOKENS, verbosity: BRUNA_TEXT_VERBOSITY,
    billingMode: local ? 'local_synthetic' : 'api_paid_authorized', syntheticOnly: true, patientMessagesSent: 0, results, audioCheck };
}

// Keep every hosted log line bounded. A single serialized run can exceed the
// host's line limit and hide the failing scenario precisely when it is needed.
export function writeBrunaModelPreflightLog(result, { log = console.log, secret = '' } = {}) {
  const shortText = value => {
    if (value == null) return undefined;
    const text = String(value);
    return (secret ? text.replaceAll(secret, '[redacted]') : text).slice(0, 200);
  };
  const emit = (marker, value) => {
    const serialized = JSON.stringify(value);
    log(`${marker}=${secret ? serialized.replaceAll(secret, '[redacted]') : serialized}`);
  };
  const results = result.results || [];
  const audio = result.audioCheck;
  const emitFailure = (name, value) => {
    let serialized = JSON.stringify(value);
    if (secret) serialized = serialized.replaceAll(secret, '[redacted]');
    const chunks = serialized.match(/[\s\S]{1,1200}/g) || [''];
    chunks.forEach((data, index) => emit('BRUNA_MODEL_FAILURE_CHUNK', { name, index, total: chunks.length, data }));
  };
  for (const scenario of results) {
    emit('BRUNA_MODEL_SCENARIO', {
      name: shortText(scenario.name), passed: scenario.passed, status: shortText(scenario.status),
      elapsedMs: scenario.elapsedMs, timeoutMs: scenario.timeoutMs,
      errorCode: shortText(scenario.errorCode), replyCode: shortText(scenario.replyCode),
      gateAllowed: scenario.gate?.allowed, gateReason: shortText(scenario.gate?.reason),
      modelRequests: scenario.requests?.length,
      inference: scenario.requests?.map(r=>({model:shortText(r.model),usage:normalizeAIUsage(r.usage)})),
    });
    if (!scenario.passed) emitFailure(scenario.name, scenario);
  }
  if (audio?.status === 'failed') emitFailure('audio', audio);
  emit('BRUNA_MODEL_PREFLIGHT', {
    status: shortText(result.status), reason: shortText(result.reason), checkedAt: result.checkedAt,
    model: result.model, effort: result.effort, maxOutputTokens: result.maxOutputTokens,
    classifierModel: result.classifierModel, classifierEffort: result.classifierEffort, followupModel: result.followupModel,
    verbosity: result.verbosity, billingMode: result.billingMode,
    syntheticOnly: result.syntheticOnly, patientMessagesSent: result.patientMessagesSent,
    passed: results.filter(scenario => scenario.passed).length, total: results.length,
    fullHistoryPassed: results.filter(scenario => scenario.passed && scenario.name.startsWith('full_history_')).length,
    audioCheck: audio && { status: audio.status, model: audio.model,
      passed: audio.checks?.filter(check => check.passed).length, total: audio.checks?.length },
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const manifest = JSON.parse(fs.readFileSync(new URL('../netlify/functions/lib/bruna-policy/manifest.json', import.meta.url), 'utf8'));
  const compareGuidelines = process.argv.includes('--compare-guidelines');
  for (const guidelinesMode of compareGuidelines ? ['full', 'modular'] : [ACTIVE_GUIDELINES_MODE]) {
    const result = await checkBrunaModelLive({ manifest, guidelinesMode, compareGuidelines, technicalRetest: process.argv.includes('--technical-retest') });
    console.log('BRUNA_GUIDELINES_MODE=' + guidelinesMode);
    if (compareGuidelines) {
      for (const row of result.results || []) {
        const report = { mode: guidelinesMode, name: row.name, passed: row.passed,
          route: row.decision?.route, reply: row.selectedReply ?? row.decision?.suggestedReply,
          error: row.errorCode, http: row.requests.map(r => r.httpStatus),
          tokens: row.requests.map(r => r.usage?.input_tokens), elapsedMs: row.elapsedMs };
        console.log('BRUNA_COMPARE=' + JSON.stringify(report).replaceAll(process.env.OPENAI_API_KEY, '[redacted]'));
      }
    }
    writeBrunaModelPreflightLog(result, { secret: process.env.OPENAI_API_KEY });
    if (result.status === 'failed' || (compareGuidelines && result.status !== 'passed')) process.exitCode = 1;
  }
}
