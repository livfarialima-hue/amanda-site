import assert from "node:assert/strict";
import test from "node:test";
import {
  clearExternalProfessionalContext,
  detectExternalProfessionalAppointment,
  getExternalProfessionalContext,
  isDrHenriqueOperationalAppointmentRequest,
  isDrHenriqueStaniakAppointmentMessage,
  isExplicitAmandaInquiry,
  markExternalProfessionalContext,
  resolveExternalAppointment,
} from "./external-professional-context.mjs";

function fakeStore() {
  const values = new Map();
  return {
    values,
    getStoreImpl() {
      return {
        async setJSON(key, value) {
          values.set(key, value);
        },
        async get(key) {
          return values.get(key) || null;
        },
        async delete(key) {
          values.delete(key);
        },
      };
    },
  };
}

const CONFIRMATION = `
Agendamento confirmado.
Nome: JACQUELINE EMMA RINA MONACELLI ÂNGELO
Data: 05/08/2026 - 4ª Feira
Horário: 16h00
Médico: Dr. Henrique Lane Staniak
`;

test("recognizes only a structured Dr. Henrique Staniak appointment", () => {
  assert.equal(
    isDrHenriqueStaniakAppointmentMessage(CONFIRMATION),
    true,
  );
  assert.equal(
    isDrHenriqueStaniakAppointmentMessage(
      "O Dr. Henrique Staniak indicou a Dra. Amanda.",
    ),
    false,
  );
});

test("recognizes a scheduling request for a Dr. Henrique patient", () => {
  assert.equal(
    isDrHenriqueOperationalAppointmentRequest(
      "Gostaria de marcar uma consulta de uma paciente do Dr Henrique na quarta às 16:00.",
    ),
    true,
  );
  assert.equal(
    isDrHenriqueOperationalAppointmentRequest(
      "O Dr. Henrique indicou a Dra. Amanda.",
    ),
    false,
  );
});

test("recognizes Marina, Laerte, Matheus and another named professional without capturing referrals", () => {
  assert.equal(
    detectExternalProfessionalAppointment(
      "Quero marcar consulta com a Dra. Marina Silva na quinta às 14h.",
    )?.key,
    "dra_marina_silva",
  );
  assert.equal(
    detectExternalProfessionalAppointment(
      "Agendamento com Dr. Laerte amanhã às 10h.",
    )?.key,
    "dr_laerte",
  );
  assert.equal(
    detectExternalProfessionalAppointment(
      "Consulta com Matheus (ortop) na terça às 15h.",
    )?.key,
    "matheus_ortopedia",
  );
  assert.equal(
    detectExternalProfessionalAppointment(
      "Gostaria de agendar com a Dra. Beatriz Souza na terça às 11h.",
    )?.displayName,
    "Dra. Beatriz Souza",
  );
  assert.equal(
    detectExternalProfessionalAppointment(
      "O Dr. Henrique indicou a Dra. Amanda para lifting facial.",
    ),
    null,
  );
});

test("external context expires and can be released for an Amanda inquiry", async () => {
  const storage = fakeStore();
  const phone = "+5511999990000";
  const now = Date.parse("2026-08-03T15:00:00.000Z");

  await markExternalProfessionalContext(
    {
      phone,
      at: now,
      professional: "dr_henrique_staniak",
      displayName: "Dr. Henrique Lane Staniak",
    },
    { getStoreImpl: storage.getStoreImpl, now },
  );
  assert.equal(
    (await getExternalProfessionalContext(phone, {
      getStoreImpl: storage.getStoreImpl,
      now,
    }))?.professional,
    "dr_henrique_staniak",
  );
  assert.equal(
    isExplicitAmandaInquiry(
      "Quero saber sobre lifting facial com a Dra. Amanda",
    ),
    true,
  );

  await clearExternalProfessionalContext(phone, {
    getStoreImpl: storage.getStoreImpl,
  });
  assert.equal(
    await getExternalProfessionalContext(phone, {
      getStoreImpl: storage.getStoreImpl,
      now,
    }),
    null,
  );
});

test("EXT-1612 · título seguido de uma frase não identifica outra pessoa", () => {
  for (const phrase of [
    "A Dra está em cirurgia e vai verificar a agenda de 12/02.",
    "A Dra. tem consulta na quinta.",
    "O Dr vai verificar a agenda de amanhã.",
    "A Dra retorna na quarta para confirmar o horário.",
    "A Dra. pode atender na sexta? Quero marcar consulta.",
    "Dra poderia verificar a agenda para amanhã?",
    "A Dra ainda não abriu a agenda de quinta.",
    "A Dra. Amanda atende amanhã? Quero marcar consulta.",
  ]) assert.equal(detectExternalProfessionalAppointment(phrase), null, phrase);
  for (const [name, expected] of [
    ["Dra. Helena na quinta", "Dra. Helena"],
    ["Dr. Caio Torres amanhã", "Dr. Caio Torres"],
    ["Dra. Estela Souza na sexta", "Dra. Estela Souza"],
  ]) assert.equal(detectExternalProfessionalAppointment("Quero uma consulta com a " + name)?.displayName, expected);
});

test("EXT-1612 · contexto sintético inválido já persistido não exclui novos contatos", async () => {
  const storage = fakeStore();
  const phone = "+5511900000011";
  for (const displayName of ["Dra. Esta Em Cirurgia", "Dra. Tem Consulta", "Dr. Vai Verificar", "Dra. Ainda Nao Abriu"]) {
    await markExternalProfessionalContext({ phone, professional:"external_123456789abc", displayName }, storage);
    assert.equal(storage.values.size, 1);
    assert.equal(await getExternalProfessionalContext(phone, storage), null);
  }
  await markExternalProfessionalContext({ phone, professional:"external_123456789abc", displayName:"Dra. Estela Souza" }, storage);
  assert.equal((await getExternalProfessionalContext(phone, storage)).displayName, "Dra. Estela Souza");
});

test("EXT-1612 · o contato mais recente e explícito prevalece sobre rotas antigas", () => {
  const stored = { professional:"dr_laerte", displayName:"Dr. Laerte", updatedAt:"2026-09-12T15:00:00Z" };
  const human = { source:"human", text:"Vamos verificar o retorno com a Dra. Amanda.", at:"2026-09-12T15:05:00Z" };
  const check = (turn, text="Entendido") => resolveExternalAppointment({ text, stored, turns:[turn] });
  assert.equal(check(human), null);
  assert.equal(check({...human,text:"Bom dia"}, "Não quero com a Dra. Amanda.").key, stored.professional);
  assert.equal(check({...human, at:"2026-09-12T14:00:00Z"}).key, stored.professional);
  assert.equal(check({...human, source:"bruna"}).key, stored.professional);
  assert.equal(check({...human, text:"A equipe da clínica retornará em breve."}).key, stored.professional);
  assert.equal(check({...human, text:"Não quero com a Dra. Amanda."}).key, stored.professional);
  assert.equal(check(human, "Quero marcar com o Dr. Henrique amanhã às 15h.").key, "dr_henrique_staniak");
  assert.equal(check(human, "Quero consulta de cirurgia plástica com a Dra. Marina na quinta.").key, "dra_marina_silva");
  assert.equal(check(human, "O Dr. Henrique indicou a Dra. Amanda. Quero marcar consulta na quarta."), null);
});
