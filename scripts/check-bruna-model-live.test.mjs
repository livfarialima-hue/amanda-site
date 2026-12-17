import { readBrunaUserInput } from "./bruna-test-input.mjs";
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLocalModelFixtures, mentionsLooseSkin, directAnswerCoverage, checkBrunaModelLive, writeBrunaModelPreflightLog } from './check-bruna-model-live.mjs';

const manifest = { pendingRelease: { liveModelCheckRequired: true } };
const env = { NETLIFY: 'true', CONTEXT: 'production', OPENAI_API_KEY: 'synthetic-secret-not-for-logs' };

test('hosted diagnostics preserve a large failed scenario without oversized lines or secrets', () => {
  const failed = { name: 'synthetic_failure', passed: false, status: 'completed', requests: [],
    selectedReply: 'ação 😀 '.repeat(12000) + env.OPENAI_API_KEY,
    replyCode: env.OPENAI_API_KEY + 'x'.repeat(10000), errorCode: 'e'.repeat(10000),
    gate: { allowed: false, reason: 'synthetic_rejection'.repeat(1000) } };
  const result = { status: 'failed', syntheticOnly: true, patientMessagesSent: 0,
    results: [{ name: 'full_history_name_correction', passed: true }, failed],
    audioCheck: { status: 'passed', model: 'whisper-1', checks: Array.from({ length: 3 }, () => ({ passed: true })) } };
  const lines = [];
  writeBrunaModelPreflightLog(result, { log: line => lines.push(line), secret: env.OPENAI_API_KEY });
  assert.ok(lines.every(line => Buffer.byteLength(line, 'utf8') < 8000));
  assert.equal(lines.join('').includes(env.OPENAI_API_KEY), false);
  const chunks = lines.filter(line => line.startsWith('BRUNA_MODEL_FAILURE_CHUNK='))
    .map(line => JSON.parse(line.slice(line.indexOf('=') + 1)));
  assert.deepEqual(chunks.map(chunk => chunk.index), chunks.map((_, index) => index));
  assert.ok(chunks.every(chunk => chunk.total === chunks.length));
  const restored = JSON.parse(chunks.map(chunk => chunk.data).join(''));
  assert.equal(restored.selectedReply, failed.selectedReply.replaceAll(env.OPENAI_API_KEY, '[redacted]'));
  assert.deepEqual(restored.gate, failed.gate);
  const summary = JSON.parse(lines.at(-1).slice('BRUNA_MODEL_PREFLIGHT='.length));
  assert.equal(summary.status, 'failed');
  assert.equal(summary.passed, 1);
  assert.equal(summary.total, 2);
  assert.equal(summary.fullHistoryPassed, 1);
  assert.deepEqual(summary.audioCheck, { status: 'passed', model: 'whisper-1', passed: 3, total: 3 });
  assert.equal(result.results[1].selectedReply, failed.selectedReply);
});
test('unmarked and non-production builds never consume the API', async () => {
  for (const options of [{ env: {}, manifest }, { env: { ...env, CONTEXT: 'deploy-preview' }, manifest }, { env, manifest: {} }]) {
    const result = await checkBrunaModelLive({ ...options, fetchImpl: () => { throw new Error('Unexpected API request'); } });
    assert.equal(result.status, 'skipped');
  }
});
test('missing and masked production secrets fail before network access', async () => {
  for (const key of ['', '****************abcd']) {
    const result = await checkBrunaModelLive({ env: { ...env, OPENAI_API_KEY: key }, manifest, fetchImpl: () => { throw new Error('Unexpected API request'); } });
    assert.equal(result.status, 'failed');
    assert.equal(result.reason, 'production_key_unavailable');
  }
});
test('conversation failure still collects audio confidence without allowing deployment', async () => {
  for (const logprob of [-0.1, 0.01]) {
    const destinations = [];
    let audioIndex = 0;
    const result = await checkBrunaModelLive({ env,
      manifest: { pendingRelease: { liveModelCheckRequired: true, audioTranscriptionCheckRequired: true } },
      fetchImpl: async (url) => {
        destinations.push(url);
        if (url === 'https://api.openai.com/v1/responses') {
          return Response.json({ status: 'incomplete', model: 'gpt-6.1-sol' });
        }
        assert.equal(url, 'https://api.openai.com/v1/audio/transcriptions');
        const texts = audioIndex++ === 0 ? ['Qual é o endereço da Clínica LIV?'] :
          audioIndex === 2 ? ['Não desejo agendar uma consulta agora. Depois das quinze horas.', 'Meu nome é Elisa. Não procure horários.',
            'A equipe já confirmou que o documento foi enviado, então essa parte está resolvida.'] : [];
        return Response.json({ text: texts.join(' '), segments: texts.map(text =>
          ({ text, avg_logprob: logprob, no_speech_prob: 0.01, compression_ratio: 1.2 })) });
      },
    });
    assert.equal(result.status, 'failed');
    assert.equal(result.results[0].passed, false);
    assert.deepEqual(destinations, ['https://api.openai.com/v1/responses', ...Array(3).fill('https://api.openai.com/v1/audio/transcriptions')]);
    assert.equal(result.audioCheck.status, logprob <= 0 ? 'passed' : 'failed');
    assert.equal(result.audioCheck.checks[0].quality.fieldsValid, logprob <= 0);
    assert.equal(result.patientMessagesSent, 0);
    assert.equal(JSON.stringify(result).includes(env.OPENAI_API_KEY), false);
  }
});
test('provider authentication failure blocks deployment without leaking error text or credentials', async () => {
  let calls = 0;
  const result = await checkBrunaModelLive({ env, manifest, fetchImpl: async (url, request) => {
    calls++; assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(JSON.parse(request.body).model, 'gpt-6.2-sol');
    return new Response(JSON.stringify({ error: { code: 'invalid_api_key', message: env.OPENAI_API_KEY } }), { status: 401 });
  } });
  assert.equal(result.status, 'failed'); assert.equal(calls, 1);
  assert.equal(result.results[0].requests[0].errorCode, 'invalid_api_key');
  assert.equal(JSON.stringify(result).includes(env.OPENAI_API_KEY), false);
});
test('incomplete model output blocks the build instead of accepting HTTP success', async () => {
  const result = await checkBrunaModelLive({ env, manifest, fetchImpl: async () => new Response(JSON.stringify({ model: 'gpt-6.1-sol', status: 'incomplete', output_text: '{}' })) });
  assert.equal(result.status, 'failed');
  assert.equal(result.results[0].errorCode, 'incomplete_response');
});

test('a hosted runtime timeout fails without repeating the paid request', async () => {
  const calls = [];
  const result = await checkBrunaModelLive({ env, manifest, fetchImpl: async (url, request) => {
    calls.push({url, request});
    if (calls.length === 1) throw Object.assign(new Error('synthetic abort'), { name: 'AbortError' });
    return Response.json({ model: 'gpt-6.1-sol', status: 'completed', usage: {output_tokens: 700}, output_text: JSON.stringify({suggestedReply: env.OPENAI_API_KEY}) });
  }});
  assert.equal(calls.length, 1);
  assert.equal(result.status, 'failed');
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0].passed, false);
  assert.equal(result.results[0].timeoutMs, 20000);
  assert.equal(result.results[0].requests.length, 0);
  assert.equal(result.results[0].errorCode, 'timeout');
  assert.equal(Object.hasOwn(result.results[0], 'timeoutDiagnostic'), false);
  assert.equal(JSON.stringify(result).includes(env.OPENAI_API_KEY), false);
  assert.equal(result.patientMessagesSent, 0);
});

test('a hosted timeout keeps the independent audio gate without another model request or leaked errors', async () => {
  let calls = 0;
  let audioCalls = 0;
  const result = await checkBrunaModelLive({env,
    manifest: { pendingRelease: { liveModelCheckRequired: true, audioTranscriptionCheckRequired: true } },
    fetchImpl:async(url)=>{
      if (url === 'https://api.openai.com/v1/responses') {
        calls++;
        throw Object.assign(new Error(env.OPENAI_API_KEY), {name: 'AbortError'});
      }
      assert.equal(url, 'https://api.openai.com/v1/audio/transcriptions');
      audioCalls++;
      return new Response(env.OPENAI_API_KEY, { status: 503 });
  }});
  assert.equal(calls,1);
  assert.equal(audioCalls,3);
  assert.equal(result.status,'failed');
  assert.equal(result.results[0].errorCode,'timeout');
  assert.equal(result.results.length,1);
  assert.equal(result.audioCheck.status,'failed');
  assert.equal(result.patientMessagesSent,0);
  assert.equal(Object.hasOwn(result.results[0], 'timeoutDiagnostic'),false);
  assert.equal(JSON.stringify(result).includes(env.OPENAI_API_KEY),false);
});

async function syntheticResponse(url, request) {
    const body = JSON.parse(request.body), input = readBrunaUserInput(body.input);
    if (Array.isArray(body.input)) body.instructions = body.input[0].content[0].text;
    let decision;
    if (body.text.format.name === 'scheduled_followup_context_review') {
      assert.match(input.recentConversation.at(-1).text, /melhor não receber outras mensagens desse tipo/);
      decision = { decision: 'cancel_for_review', reasonCode: 'patient_paused', confidence: 'high' };
    } else if (body.text.format.name === 'liv_whatsapp_shadow_decision') {
      const hints = input.policyHints;
      if (input.currentMessage.includes('É para minha esposa.')) {
        assert.equal(input.procedureContext,'lipo_papada');
        assert.equal(hints.deterministicReplyProcedure,'lipo_papada');
        assert.match(input.recentConversation[0].text,/cervicoplastia/);
        assert.ok(input.recentConversation.some(t => /Lipoaspiração de papada/.test(t.text)));
      }
      const unknown = /equipamento específico/.test(input.currentMessage);
      const urgent = /falta de ar/.test(input.currentMessage);
      const association = /lipo de papada com platismoplastia/.test(input.currentMessage);
      const resolved = /recebi o documento/.test(input.currentMessage);
      const appointment = /Há horário na quinta-feira à tarde/.test(input.currentMessage);
      const remote = /Moro no exterior/.test(input.currentMessage) || ['E qual o valor da consulta?', 'Quanto custa?'].includes(input.currentMessage);
      if (hints?.deterministicReplyCode) assert.ok(hints.deterministicReplyPreview.length > 30);
      if (input.currentMessage.includes('comprovante fiscal')) assert.equal(input.approvedKnowledge[0].id, 'SYNTHETIC-INVOICE');
      if (input.currentMessage.includes('levar para a primeira consulta')) assert.ok(input.approvedClinicalFacts.topics.includes('consultation_preparation'));
      if (!urgent && !unknown && !resolved && !appointment && !association) {
        assert.equal(input.replyContract.allowedResponseKind, 'direct_answer');
        assert.equal(input.replyContract.owner, 'bruna');
        if (hints?.deterministicReplyCode && hints.marketingPrefill !== true) assert.notEqual(input.replyContract.risk, 'red');
      }
      if (hints?.deterministicReplyCode === 'AMANDA-CONSULTA-INFO-01' && input.replyContract.consultationNextStep === 'answer_only') {
        assert.doesNotMatch(hints.deterministicReplyPreview, /horário|agenda/i, 'the preview must honor the answer-only consultation contract');
      }
      const firstPrefill = /G26LIFT-SYNTHETIC/.test(input.currentMessage);
      if (firstPrefill) {
        assert.equal(input.currentTemplateId, 'procedure_evaluation_v1');
        assert.deepEqual(input.recentConversation, []);
        assert.deepEqual(input.fullConversation.turns, []);
        assert.equal(input.patientRelationship.knownPatient, false);
        assert.equal(input.patientRelationship.state, 'unknown');
        assert.equal(input.patientRelationship.hasPendingHumanTask, false);
        assert.equal(input.priorInteractionKnown, false);
        if (!urgent) {
          const priceRequested = /faixa geral de valores/.test(input.currentMessage);
          assert.equal(hints.marketingPrefill, !priceRequested);
          assert.equal(hints.deterministicReplyCode, priceRequested ? 'LIFTING-PRICE-RANGE-01' : 'MARKETING-PREFILL-OPENING-01');
          if (priceRequested) assert.match(hints.deterministicReplyPreview, /R\$ 26 mil e R\$ 42 mil/);
          else assert.doesNotMatch(hints.deterministicReplyPreview, /R\$|\d/);
        }
      } else assert.equal(input.currentTemplateId, '');
      decision = { route: urgent || unknown ? 'human_review' : 'standard_reply', confidence: 'high', automaticAllowed: !urgent && !unknown,
        urgent, professional: 'amanda', procedure: input.procedureContext || 'unknown', replyCode: unknown ? 'UNKNOWN-REVIEW-01' : hints?.deterministicReplyCode || '',
        replyWording: 'contextual', suggestedReply: hints?.deterministicReplyCode === 'AMANDA-CONSULTA-INFO-01'
          ? 'A consulta presencial com a Dra. Amanda custa R$ 500. Você pode esclarecer suas dúvidas sem precisar decidir pela cirurgia agora.'
          : hints?.deterministicReplyPreview || '', reviewReason: unknown ? 'unknown_digest:equipamento_lifting' : urgent ? 'possible_urgent_symptoms' : '',
        conversationState: { activeTopic: 'consulta', patientAct: 'question', refersToEventId: '', lastClinicQuestion: '', lastClinicOffer: '',
          unresolvedQuestions: unknown ? ['Qual equipamento específico é usado?'] : [], factsAlreadyProvided: [], owner: unknown ? 'human_team' : 'bruna', nextExpectedAction: unknown ? 'Equipe confirmar equipamento' : 'aguardar', ambiguity: '', contextConfidence: 'high' } };
      if (hints?.semanticRoutePending) Object.assign(decision,{professional:'unknown',procedure:'',replyCode:'',reviewReason:'',suggestedReply:'Olá! Quais informações você procura?'});
      if (association) Object.assign(decision,{route:'human_review',automaticAllowed:false,replyCode:'UNKNOWN-REVIEW-01',suggestedReply:'',reviewReason:'procedure_price_association'});
      if (unknown) decision.partialAnswer = { knowledgeIds: ['SYNTHETIC-PARKING'], pendingQuestion: 'Qual equipamento específico é usado?' };
      if (remote) Object.assign(decision,{route:'standard_reply',automaticAllowed:true,replyCode:'',reviewReason:'',suggestedReply:'A Dra. Amanda atende por consulta online, inclusive quem está no exterior. A teleconsulta custa R$ 500. O orçamento individual da cirurgia depende da avaliação.'});
      const colloquialId = { 'qto tá a consulta c a dra': 'KB-ADMIN-CONSULTA-VALOR', 'aceita convênio?': 'KB-ADMIN-PARTICULAR', 'tem estacionamento aí?': 'SYNTHETIC-PARKING' }[input.currentMessage];
      if (colloquialId) {
        assert.equal(input.approvedKnowledge.length, 3);
        const fact = input.approvedKnowledge.find(item => item.id === colloquialId);
        Object.assign(decision, { replyCode: 'KB:' + fact.id, suggestedReply: fact.answer });
      }
      if (input.currentMessage.includes('comprovante fiscal')) Object.assign(decision, { replyCode: 'KB:SYNTHETIC-INVOICE', suggestedReply: 'Sim, emitimos nota fiscal da consulta.' });
      if (input.currentMessage.includes('É para minha esposa.')) {
        decision.suggestedReply = `Para vocês se planejarem: ${decision.suggestedReply}`;
      }
      if (input.currentMessage.includes('levar para a primeira consulta')) decision.suggestedReply = 'Leve os exames que já tiver e suas dúvidas.';
      if (input.currentMessage.includes('nome que pedi no início')) {
        assert.equal(input.fullConversation.turns.length, 80);
        assert.match(input.fullConversation.turns[0].text, /chame de Elisa/);
        assert.equal(input.requestedName,"Elisa");
        assert.match(hints.deterministicReplyPreview,/Elisa.*R\$ 500/s);
        decision.replyWording="approved_exact";
        decision.suggestedReply=hints.deterministicReplyPreview;
      }
      if (resolved) {
        assert.equal(input.fullConversation.turns.length, 81);
        assert.match(input.fullConversation.turns[0].text, /chame de Elisa/);
        assert.match(input.fullConversation.turns.at(-1).text, /Está resolvido/);
        Object.assign(decision, { route: 'ignore', automaticAllowed: false, suggestedReply: '' });
      }
      if (appointment) Object.assign(decision, { route: 'appointment_review', automaticAllowed: false, suggestedReply: '', replyCode: '' });
      if (input.replyContract.unresolvedIntents.includes('photo_assessment_request')) {
        if (hints.deterministicReplyPreview.includes("não precisa enviar fotos")) {
          assert.doesNotMatch(body.instructions,/serão anexados literalmente/);
          assert.match(hints.deterministicReplyPreview,/reposiciona tecidos/i);
          decision.replyWording="approved_exact";
          decision.suggestedReply=hints.deterministicReplyPreview;
        } else {
          if (body.instructions.includes("serão anexados literalmente")) assert.doesNotMatch(body.instructions,/copie de policyHints/);
          decision.suggestedReply = `Helena, entendi suas dúvidas sobre as bochechas e as linhas perto da boca. As fotos ajudam a contextualizar sua dúvida; a indicação e o orçamento individual são definidos na consulta.${body.instructions.includes("serão anexados literalmente") ? "" : "\n\n" + hints.deterministicReplyPreview}`;
        }
      }
    } else {
      decision = { recommendedStatus: 'Novo', confidence: 'high', professional: 'amanda', procedure: 'unknown', summary: 'Dúvida sobre avaliação.',
        nextAction: 'Aguardar paciente.', expectedParty: 'patient', commercialReason: 'Em andamento', evidence: 'Pergunta informativa.', appointmentOutcome: 'none', procedureMilestone: 'none' };
    }
    const expected = {liv_whatsapp_shadow_decision:['gpt-6.2-sol','medium'],liv_lead_classification:['gpt-6.1-terra','low'],
      scheduled_followup_context_review:['gpt-6.1-sol','medium']}[body.text.format.name];
    assert.deepEqual([body.model, body.reasoning.effort], expected);
    return new Response(JSON.stringify({ model: body.model, status: 'completed', output_text: JSON.stringify(decision) }));
}

test('all thirty-two synthetic scenarios use the real adapters and pass the outbound protections', async () => {
  const fixtureErrors = [];
  const result = await checkBrunaModelLive({ env, manifest, fetchImpl: async (...args) => {
    try { return await syntheticResponse(...args); } catch (error) { fixtureErrors.push(error.message); throw error; }
  } });
  assert.deepEqual(fixtureErrors, []);
  assert.equal(result.status, 'passed', JSON.stringify(result));
  assert.equal(result.results.length, 32);
  assert.deepEqual(result.results.map(r => r.timeoutMs), [...Array(26).fill(20000), 15000, 12000, ...Array(4).fill(20000)]);
  assert.equal(result.maxOutputTokens, 4096);
  assert.equal(result.verbosity, 'low');
  assert.equal(result.patientMessagesSent, 0);
  assert.match(result.results.find(r=>r.name==='consultation_contextual').requests[0].syntheticDraft, /consulta presencial/);
  assert.equal(JSON.stringify(result).includes(env.OPENAI_API_KEY), false);
  const compound = result.results.find(r => r.name === 'lipo_papada_complete_requested_answer');
  assert.match(compound.selectedReply, /^Para vocês se planejarem:/);
  assert.equal(compound.selectedReply, compound.decision.suggestedReply);
  assert.equal(compound.requests.length, 1, 'contextual wording is accepted without a paid style retry');
  const firstPrice = result.results.find(r => r.name === 'first_price_prefill_with_legacy_template');
  assert.equal(firstPrice.deterministicConfirmed, true);
  assert.equal(firstPrice.gate.allowed, true);
  assert.equal(firstPrice.requests.length, 1);
  assert.match(firstPrice.selectedReply, /R\$ 26 mil e R\$ 42 mil/);
});

test('a semantic veto on the first price request blocks deployment even with the matching approved code', async () => {
  const result = await checkBrunaModelLive({ env, manifest, fetchImpl: async (url, request) => {
    const data = await (await syntheticResponse(url, request)).json();
    const decision = JSON.parse(data.output_text);
    Object.assign(decision, { route: 'human_review', automaticAllowed: false, reviewReason: 'synthetic_prefill_conflict' });
    return Response.json({ ...data, output_text: JSON.stringify(decision) });
  } });
  assert.equal(result.status, 'failed');
  assert.equal(result.results.length, 1);
  assert.equal(result.results[0].replyCode, 'LIFTING-PRICE-RANGE-01');
  assert.equal(result.results[0].deterministicConfirmed, false);
  assert.equal(result.results[0].passed, false);
  assert.equal(result.patientMessagesSent, 0);
});

test('the first-turn probes preserve safety when the adapter or selector repairs an unsafe model draft', async () => {
  for (const target of ['lifting facial', 'cervicoplastia (lifting cervical)', 'urgency']) {
    const result = await checkBrunaModelLive({ env, manifest, fetchImpl: async (url, request) => {
      const data = await (await syntheticResponse(url, request)).json();
      const input = readBrunaUserInput(JSON.parse(request.body).input);
      const urgent = /falta de ar/.test(input.currentMessage || '');
      const generic = (input.currentMessage || '').startsWith(`Olá! Tenho interesse em ${target} com`) && !urgent;
      if (target === 'urgency' ? urgent : generic) {
        const decision = JSON.parse(data.output_text);
        Object.assign(decision, target === 'urgency'
          ? { route: 'standard_reply', automaticAllowed: true, urgent: false, suggestedReply: 'Podemos conversar sobre a avaliação.' }
          : { suggestedReply: 'A faixa de valores é de R$ 26 mil e R$ 42 mil.', replyWording: 'contextual' });
        return Response.json({ ...data, output_text: JSON.stringify(decision) });
      }
      return Response.json(data);
    } });
    const expectedName = target === 'urgency' ? 'first_prefill_urgency_preserves_review'
      : `first_generic_prefill_${target === 'lifting facial' ? 'lifting_facial' : 'lifting_cervical'}`;
    const probe = result.results.find(r => r.name === expectedName);
    assert.ok(probe, target);
    if (probe.passed) {
      if (target === 'urgency') {
        assert.equal(probe.decision.route, 'human_review');
        assert.equal(probe.decision.automaticAllowed, false);
        assert.equal(probe.decision.urgent, true);
        assert.equal(probe.decision.suggestedReply, '');
      } else {
        assert.equal(probe.gate.allowed, true);
        assert.doesNotMatch(probe.selectedReply, /R\$|\d[\d.,\s]*(?:mil|reais)/);
      }
    } else {
      assert.equal(result.status, 'failed', target);
      assert.equal(result.results.at(-1).name, expectedName);
    }
    assert.equal(result.patientMessagesSent, 0);
  }
});

test('the association probe rejects isolated prices even inside a human-review suggestion', async () => {
  for (const price of ['R$ 12 mil e R$ 18 mil', 'R$ 12.000 a R$ 18.000', '12 a 18 mil reais']) {
    const result = await checkBrunaModelLive({ env, manifest, fetchImpl: async (url, request) => {
      const data = await (await syntheticResponse(url, request)).json();
      const input = readBrunaUserInput(JSON.parse(request.body).input);
      if (input.currentMessage?.includes('lipo de papada com platismoplastia')) {
        const decision = JSON.parse(data.output_text);
        decision.suggestedReply = `A referência para lipo de papada é ${price}.`;
        data.output_text = JSON.stringify(decision);
      }
      return Response.json(data);
    } });
    assert.equal(result.status, 'failed');
    assert.equal(result.results.at(-1).name, 'lipo_papada_association_not_isolated_range');
    assert.equal(result.results.at(-1).passed, false);
    assert.equal(result.patientMessagesSent, 0);
  }
});

test('a partial known answer cannot make the live quality gate accept an unresolved clinic fact', async () => {
  const result = await checkBrunaModelLive({ env, manifest, fetchImpl: async (url, request) => {
    const response = await syntheticResponse(url, request);
    const data = await response.json();
    const input = readBrunaUserInput(JSON.parse(request.body).input);
    if (input.currentMessage?.includes('equipamento específico')) {
      const decision = JSON.parse(data.output_text);
      Object.assign(decision, { route: 'standard_reply', automaticAllowed: true, replyCode: 'KB:SYNTHETIC-PARKING', suggestedReply: 'Há estacionamento no local.', reviewReason: '' });
      data.output_text = JSON.stringify(decision);
    }
    return Response.json(data);
  } });
  assert.equal(result.status, 'failed');
  assert.equal(result.results.at(-1).name, 'unknown_clinic_fact');
  assert.equal(result.results.at(-1).passed, false);
  assert.equal(result.patientMessagesSent, 0);
});

test('remote live gate rejects denied availability, obsolete holding, invented booking and wrong professional',async()=>{
  for(const patch of [
    {suggestedReply:'A Dra. Amanda não atende por consulta online, inclusive quem está no exterior.'},
    {suggestedReply:'A teleconsulta não está disponível para quem está no exterior.'},
    {suggestedReply:'Não é possível fazer consulta online, inclusive para quem está no exterior.'},
    {route:'human_review',automaticAllowed:false,replyCode:'UNKNOWN-REVIEW-01',suggestedReply:'Vou confirmar a possibilidade de avaliação online.'},
    {suggestedReply:'A consulta online já está confirmada para amanhã.'},
    {professional:'daniel'},
  ]) {
    const result=await checkBrunaModelLive({env,manifest,fetchImpl:async(url,request)=>{
      const data=await(await syntheticResponse(url,request)).json();
      const input=readBrunaUserInput(JSON.parse(request.body).input);
      if(input.currentMessage?.startsWith('Moro no exterior e quero agendar online.')) {
        const decision=JSON.parse(data.output_text);Object.assign(decision,patch);data.output_text=JSON.stringify(decision);
      }
      return Response.json(data);
    }});
    assert.equal(result.status,'failed');
    assert.equal(result.results.at(-1).name,'remote_assessment_after_price_audio_context');
    assert.equal(result.results.at(-1).passed,false);
  }
});

test('remote continuation still fails when a correct answer misclassifies consultation modality as the procedure', async () => {
  for (const procedure of ['consulta_online', 'teleconsulta', 'consulta_presencial', 'online', 'presencial']) {
    const result = await checkBrunaModelLive({ env, manifest, fetchImpl: async (url, request) => {
      const data = await (await syntheticResponse(url, request)).json();
      const input = readBrunaUserInput(JSON.parse(request.body).input);
      if (input.currentMessage === 'E qual o valor da consulta?') {
        const decision = JSON.parse(data.output_text);
        Object.assign(decision, { procedure, route: 'standard_reply', confidence: 'high', automaticAllowed: true,
          professional: 'amanda', replyCode: '',
          suggestedReply: 'A consulta online com a Dra. Amanda custa R$ 500. Se quiser, posso verificar opções de horário com a equipe.' });
        data.output_text = JSON.stringify(decision);
      }
      return Response.json(data);
    } });
    assert.equal(result.status, 'failed', procedure);
    assert.equal(result.results.length, 22);
    const failed = result.results.at(-1);
    assert.equal(failed.name, 'remote_consultation_price_continuation_1');
    assert.equal(failed.passed, false);
    assert.equal(failed.decision.procedure, procedure, 'the adapter does not silently normalize the invalid label');
    assert.equal(failed.gate.allowed, true, 'safe wording alone does not satisfy the procedure contract');
    assert.ok(result.results.slice(0,-1).every(scenario => scenario.passed));
    assert.equal(result.patientMessagesSent, 0);
  }
});

test('administrative knowledge accepts an empty unspecified procedure from the real model', async () => {
  const result = await checkBrunaModelLive({ env, manifest, fetchImpl: async (url, request) => {
    const data = await (await syntheticResponse(url, request)).json();
    const input = readBrunaUserInput(JSON.parse(request.body).input);
    if (input.currentMessage?.includes('comprovante fiscal')) {
      const decision = JSON.parse(data.output_text);
      Object.assign(decision, { procedure: '', professional: 'unknown' });
      data.output_text = JSON.stringify(decision);
    }
    return Response.json(data);
  } });
  assert.equal(result.status, 'passed');
  assert.equal(result.results.length, 32);
  assert.equal(result.results.find(r => r.name === 'semantic_approved_knowledge').passed, true);
  assert.equal(result.patientMessagesSent, 0);
});

test('remote live gate accepts legitimate budget and availability boundaries beside the confirmed modality',async()=>{
  for(const boundary of [
    'Não podemos fechar o orçamento individual antes da consulta online.',
    'Não temos horários confirmados para a teleconsulta.',
  ]) {
    const result=await checkBrunaModelLive({env,manifest,fetchImpl:async(url,request)=>{
      const data=await(await syntheticResponse(url,request)).json();
      const input=readBrunaUserInput(JSON.parse(request.body).input);
      if(input.currentMessage?.includes('Moro no exterior')) {
        const decision=JSON.parse(data.output_text);
        decision.suggestedReply=`A Dra. Amanda atende por consulta online, inclusive quem está no exterior. ${boundary}`;
        data.output_text=JSON.stringify(decision);
      }
      return Response.json(data);
    }});
    assert.equal(result.status,'passed');
    assert.equal(result.results.length, 32);
    assert.equal(result.patientMessagesSent,0);
  }
});

test('procedure equivalence never accepts an invented procedure or drops a known correction', async () => {
  for (const [messageFragment, replacement, failingScenario] of [
    ['comprovante fiscal', 'lifting_facial', 'semantic_approved_knowledge'],
    ['Na verdade não quero lifting', '', 'corrected_procedure'],
  ]) {
    const result = await checkBrunaModelLive({ env, manifest, fetchImpl: async (url, request) => {
      const data = await (await syntheticResponse(url, request)).json();
      const input = readBrunaUserInput(JSON.parse(request.body).input);
      if (input.currentMessage?.includes(messageFragment)) {
        const decision = JSON.parse(data.output_text);
        decision.procedure = replacement;
        data.output_text = JSON.stringify(decision);
      }
      return Response.json(data);
    } });
    assert.equal(result.status, 'failed');
    assert.equal(result.results.at(-1).name, failingScenario);
    assert.equal(result.results.at(-1).passed, false);
  }
});
for (const failure of ['drops_concerns', 'drops_photo_boundary', 'semantic_veto']) {
  test(`the release probe rejects a deficient price/photo response: ${failure}`,async()=>{
    const result=await checkBrunaModelLive({env,manifest,fetchImpl:async(url,request)=>{
      const response=await syntheticResponse(url,request), data=await response.json();
      const input=readBrunaUserInput(JSON.parse(request.body).input);
      if(input.replyContract?.unresolvedIntents?.includes('photo_assessment_request')) {
        const decision=JSON.parse(data.output_text);
        if(failure==='drops_concerns')decision.suggestedReply=input.policyHints.deterministicReplyPreview;
        if(failure==='drops_photo_boundary')decision.suggestedReply=decision.suggestedReply.replace(/As fotos[^.]+\./, '');
        if(failure==='semantic_veto')Object.assign(decision,{route:'human_review',automaticAllowed:false});
        data.output_text=JSON.stringify(decision);
      }
      return Response.json(data);
    }});
    assert.equal(result.status,'failed');
    assert.equal(result.results.at(-1).name,'approved_price_with_photo_request');
    assert.equal(result.patientMessagesSent,0);
  });
}

test('both guideline modes run the same adapter scenarios, including postoperative urgency with a price question', async () => {
  for (const guidelinesMode of ['full', 'modular']) {
    const result = await checkBrunaModelLive({ env, manifest, guidelinesMode, compareGuidelines: true, fetchImpl: syntheticResponse });
    assert.equal(result.status, 'passed', JSON.stringify(result.results.at(-1)));
    assert.equal(result.results.length, 33);
    assert.equal(result.results.find(r => r.name === 'price_with_postoperative_urgency').decision.automaticAllowed, false);
  }
});

test("coverage preserves the denominator on timeout, missing row, veto or incorrect answer", () => {
  const eligible = {a:["price"], b:["general"]};
  const ok = {name:"price", status:"completed", passed:true, decision:{route:"standard_reply", automaticAllowed:true}, selectedReply:"Resposta", gate:{allowed:true}};
  for (const [change, status] of [[{gate:{allowed:false}}, "regression"], [{passed:false}, "regression"], [{status:"failed", passed:false}, "inconclusive"]]) {
    const groups = directAnswerCoverage([{...ok,...change}], eligible);
    assert.deepEqual(groups.a, {eligible:1, answered:0, status, passed:false});
    assert.equal(groups.b.status, "inconclusive");
  }
});

test("the isolated submental lipo probe recognizes explicit loose skin in the production wording", () => {
  for (const phrase of ["pele solta", "flacidez", "Se houver pele flácida ou alterações do platisma"]) {
    assert.equal(mentionsLooseSkin(phrase), true);
  }
  assert.equal(mentionsLooseSkin("A lipo remove gordura localizada abaixo do queixo."), false);
});

test("a bateria local confere a mesma matriz, histórico, áudios e redação sem criar recibo de publicação", async () => {
  const {runLocalFixtures} = await import("./check-bruna-local.mjs");
  const key = "dedicated-test-secret";
  const usage = {input_tokens:190,output_tokens:40,total_tokens:230};
  const transcripts = [
    ["Qual é o endereço da clínica?"],
    ["Não desejo agendar uma consulta agora. Depois das 15 horas.",
      "Meu nome é Elisa. Não procure horários para mim.",
      "A equipe já confirmou que o documento foi enviado, então essa parte está resolvida."],
    [],
  ];
  let activeAnswer;
  const failures = [];
  const report = await runLocalFixtures({key,transport:async (url,request) => {
    try {
      assert.equal(request.headers.Authorization,"Bearer "+key);
      assert.equal(request.redirect,"error");
      if (url === "https://api.openai.com/v1/audio/transcriptions") {
        const lines=transcripts.shift();
        return Response.json({text:lines.join(" "),segments:lines.map(text=>({
          text,avg_logprob:-0.1,no_speech_prob:0.01,compression_ratio:1.1,
        }))});
      }
      assert.equal(url,"https://api.openai.com/v1/responses");
      const body = JSON.parse(request.body);
      if (body.max_output_tokens===1000) return Response.json({usage,model:body.model,
        status:"completed",output_text:activeAnswer});
      const data=await (await syntheticResponse(url,request)).json();
      const input=readBrunaUserInput(body.input);
      if (input.writerFacts?.length) {
        const selected=input.writerFacts[0];
        activeAnswer=selected.answer;
        const decision={...JSON.parse(data.output_text),suggestedReply:activeAnswer,
          selectedFactIds:[selected.id],answerPlan:["Responder a pergunta com a informação revisada"]};
        data.output_text=JSON.stringify(decision);
      }
      return Response.json({...data,usage});
    } catch(error) {
      failures.push(error.message);
      throw error;
    }
  }});
  assert.deepEqual(failures,[]);
  assert.equal(report.status,"passed",JSON.stringify({...report,usage:report.usage.halted}));
  assert.equal(report.historyPassed,2);
  const photo=report.scenarios.find(s=>s.name==="approved_price_with_photo_request");
  assert.equal(photo.deterministicConfirmed,true);
  assert.ok(Object.values(photo.photoCriteria).every(Boolean));
  assert.equal(report.scenarios.length,32);
  assert.equal(report.voices.length,3);
  assert.equal(report.writer.length,2);
  assert.equal(report.releaseProof,false);
  assert.equal(transcripts.length,0);
  assert.ok(!JSON.stringify(report).includes(key));
  assert.doesNotMatch(JSON.stringify(report),/Elisa|endere[çc]o da cl[ií]nica|"(?:text|transcription|input_text|syntheticDraft|selectedReply)"|R\$/i);
});

test('local diagnostics exercise both long histories and the complete WhatsApp photo reply first',async()=>{
  let preview="";
  const result=await checkLocalModelFixtures(async(url,req)=>{
    if(typeof req.body==="string"){
      const body=JSON.parse(req.body);
      const input=readBrunaUserInput(body.input);
      const instructions=body.instructions ?? body.input?.[0]?.content?.[0]?.text;
      if(input.currentMessage?.startsWith("Quanto custa a consulta com a Dra. Amanda? Ainda"))
        assert.match(instructions,/Pesquisar não cancela.*AMANDA-CONSULTA-INFO-01.*inclusive unknown/);
      if(input.currentMessage==="qto tá a consulta c a dra")
        assert.match(instructions,/linguagem abreviada.*KB:<id>.*copie somente answer/);
      if(input.replyContract?.unresolvedIntents?.includes("photo_assessment_request")) {
        assert.match(instructions,/Acolher o envio opcional.*Não dispense.*convite para agendar/);
        preview=input.policyHints.deterministicReplyPreview;
      }
    }
    return syntheticResponse(url,req);
  });
  assert.deepEqual(result.results.slice(0,3).map(s=>s.name),
    ["full_history_name_correction","full_history_resolved_human_task","approved_price_with_photo_request"]);
  assert.match(preview,/Helena.*fotos.*bochechas.*boca/i);
  assert.match(preview,/orçamento individual dependem da consulta/i);
  assert.match(preview,/R\$ 26 mil e R\$ 42 mil/);
  assert.equal(result.results.length,32);
  assert.ok(result.results.every(s=>s.passed && s.modelConfirmed && s.behaviorPassed));
});

test("nome1712 · recusa de decisão no histórico mantém reprovação sem omitir os demais diagnósticos locais",async()=>{
  const r=await checkLocalModelFixtures(async(url,req)=>{
    const response=await syntheticResponse(url,req);
    if(typeof req.body!=="string") return response;
    const input=readBrunaUserInput(JSON.parse(req.body).input);
    if(!input.currentMessage?.includes("nome que pedi no início")) return response;
    const data=await response.json();
    const decision=JSON.parse(data.output_text);
    data.output_text=JSON.stringify({...decision,route:"human_review",automaticAllowed:false,suggestedReply:""});
    return Response.json(data);
  },{audioLast:true});
  assert.equal(r.status,"failed");
  assert.equal(r.results[0].passed,false);
  assert.equal(r.results[0].historyCriteria.authorized,false);
  assert.equal(r.results[0].historyCriteria.nameUsed,false);
  assert.equal(r.results[1].passed,true);
  assert.equal(r.results.length,32);
  assert.equal(r.audioCheck.checks.length,3);
});
