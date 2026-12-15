import { createHash as hashAttempt } from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const source = await readFile(
  new URL("./LembretesConsultas.gs", import.meta.url),
  "utf8",
);

function formatDate(date, _timezone, format) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, part.value]),
  );

  return format
    .replace("yyyy", parts.year)
    .replace("MM", parts.month)
    .replace("dd", parts.day)
    .replace("HH", parts.hour)
    .replace("H", String(Number(parts.hour)))
    .replace("mm", parts.minute);
}

const context = vm.createContext({
  Utilities: { formatDate },
  Date,
});

vm.runInContext(source, context, {
  filename: "LembretesConsultas.gs",
});

test("only active appointment statuses receive reminders", () => {
  assert.equal(
    context.statusPermiteLembreteConsulta_(
      "Consulta agendada",
    ),
    true,
  );
  assert.equal(
    context.statusPermiteLembreteConsulta_("Confirmada"),
    true,
  );
  assert.equal(
    context.statusPermiteLembreteConsulta_("Cancelada"),
    false,
  );
  assert.equal(
    context.statusPermiteLembreteConsulta_(
      "Consulta realizada",
    ),
    false,
  );
});

test("explicit refusal of contact blocks reminders", () => {
  assert.equal(
    context.consentimentoPermiteLembreteConsulta_(""),
    false,
  );
  assert.equal(
    context.consentimentoPermiteLembreteConsulta_("Sim"),
    true,
  );
  assert.equal(
    context.consentimentoPermiteLembreteConsulta_("Não"),
    false,
  );
});

test("the single reminder is due exactly 24 hours before the appointment", () => {
  const appointment = new Date("2026-07-30T14:00:00-03:00");

  assert.equal(
    context.definirTipoLembreteConsulta_({
      now: new Date("2026-07-29T13:59:59-03:00"),
      appointment,
      reminder48hSent: "",
      sameDaySent: "",
    }),
    "",
  );

  assert.equal(
    context.definirTipoLembreteConsulta_({
      now: new Date("2026-07-29T14:00:00-03:00"),
      appointment,
      reminder48hSent: "",
      sameDaySent: "",
    }),
    "48h",
  );
});

test("an appointment that already received the old 48h reminder gets no second reminder", () => {
  const appointment = new Date("2026-07-30T14:00:00-03:00");

  assert.equal(
    context.definirTipoLembreteConsulta_({
      now: new Date("2026-07-29T14:00:00-03:00"),
      appointment,
      reminder48hSent: new Date(),
      sameDaySent: "",
    }),
    "",
  );
});

test("an appointment that already received the old same-day reminder gets no new reminder", () => {
  const appointment = new Date("2026-07-30T14:00:00-03:00");

  assert.equal(
    context.definirTipoLembreteConsulta_({
      now: new Date("2026-07-29T14:00:00-03:00"),
      appointment,
      reminder48hSent: "",
      sameDaySent: new Date(),
    }),
    "",
  );
});

test("a reminder attempt is never repeated even when the delivery response was lost", () => {
  const appointment = new Date("2026-07-30T14:00:00-03:00");

  assert.equal(
    context.definirTipoLembreteConsulta_({
      now: new Date("2026-07-29T14:15:00-03:00"),
      appointment,
      reminder48hSent: "",
      sameDaySent: "",
      lastAttempt: new Date("2026-07-29T10:00:00-03:00"),
    }),
    "",
  );
});

test("morning appointments retain their own time on the previous day", () => {
  const appointment = new Date("2026-07-30T09:00:00-03:00");
  const target =
    context.horarioAlvoLembretePrincipalConsulta_(appointment);

  assert.equal(target.toISOString(), "2026-07-29T12:00:00.000Z");
});

test("the 24-hour target preserves minutes across month and year boundaries", () => {
  for (const [appointment, expected] of [
    ["2026-10-20T10:30:00-03:00", "2026-10-19T13:30:00.000Z"],
    ["2026-11-01T16:15:00-03:00", "2026-10-31T19:15:00.000Z"],
    ["2027-01-01T18:45:00-03:00", "2026-12-31T21:45:00.000Z"],
  ]) {
    assert.equal(
      context.horarioAlvoLembretePrincipalConsulta_(new Date(appointment)).toISOString(),
      expected,
    );
  }
});

test("a monitored appointment converted to Date by Sheets keeps the same key", () => {
  assert.equal(
    context.normalizarChaveAgendamentoMonitorado_(
      new Date("2026-08-11T16:00:00-03:00"),
    ),
    "2026-08-11 16:00",
  );
});

test("text representations of a monitored appointment keep a stable key", () => {
  assert.equal(
    context.normalizarChaveAgendamentoMonitorado_(
      "2026-08-11 16:00:00",
    ),
    "2026-08-11 16:00",
  );
  assert.equal(
    context.normalizarChaveAgendamentoMonitorado_(
      "11/08/2026, 16:00:00",
    ),
    "2026-08-11 16:00",
  );
});

test("only explicit patient confirmation is treated as confirmed", () => {
  assert.equal(
    context.statusIndicaConfirmacaoDaPaciente_(
      "Consulta confirmada",
    ),
    true,
  );
  assert.equal(
    context.statusIndicaConfirmacaoDaPaciente_("Confirmada"),
    false,
  );
});

test("reminder processing never operates overnight", () => {
  assert.equal(
    context.estaNoHorarioLembretesConsultas_(
      new Date("2026-07-28T11:59:59.000Z"),
    ),
    false,
  );
  assert.equal(
    context.estaNoHorarioLembretesConsultas_(
      new Date("2026-07-28T12:00:00.000Z"),
    ),
    true,
  );
  assert.equal(
    context.estaNoHorarioLembretesConsultas_(
      new Date("2026-07-28T22:00:00.000Z"),
    ),
    false,
  );
});

test("clinic reminder location includes address and Google Maps", () => {
  const location = context.formatarLocalLembreteConsulta_(
    "Clínica LIV Faria Lima",
  );

  assert.match(location, /Rua Pais Leme, 215/);
  assert.match(location, /maps\.google\.com/);
});

test("custom reminder locations are not replaced", () => {
  assert.equal(
    context.formatarLocalLembreteConsulta_("Teleconsulta"),
    "Teleconsulta",
  );
});

test("automatic reminders fail closed without a valid Brazilian E.164 phone", () => {
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        context.validarDadosPacienteLembreteConsulta_({
          phone: "",
          name: "Maria Silva",
        }),
      ),
    ),
    { ok: false, reason: "missing_valid_phone" },
  );
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        context.validarDadosPacienteLembreteConsulta_({
          phone: "+5511999999999",
          name: "Maria Silva",
        }),
      ),
    ),
    {
      ok: true,
      phone: "+5511999999999",
      firstName: "Maria",
    },
  );
});

test("automatic reminders fail closed instead of inventing a patient name", () => {
  for (const name of ["", "Não informado", "Paciente"]) {
    const result =
      context.validarDadosPacienteLembreteConsulta_({
        phone: "+5511999999999",
        name,
      });

    assert.equal(result.ok, false);
    assert.equal(result.reason, "missing_valid_name");
  }
  assert.equal(context.primeiroNomeLembretesConsultas_(""), "");
});

test("in-person reminders require a live Calendar link", () => {
  const result = context.validarVinculoAgendaLembreteConsulta_(
    {
      appointment: new Date("2026-09-02T14:00:00-03:00"),
      consultationType: "Primeira consulta",
      location: "Clínica LIV",
      calendarId: "",
      calendarEventId: "",
      calendarSyncStatus: "",
    },
    null,
  );

  assert.equal(result.ok, false);
  assert.equal(result.reason, "calendar_link_missing");
});

test("an exact live Calendar event authorizes the reminder contract", () => {
  const calendarApp = {
    getCalendarById(calendarId) {
      assert.equal(calendarId, "calendar-1");
      return {
        getEventById(eventId) {
          assert.equal(eventId, "event-1");
          return {
            getStartTime: () =>
              new Date("2026-09-02T14:00:00-03:00"),
          };
        },
      };
    },
  };
  const result = context.validarVinculoAgendaLembreteConsulta_(
    {
      appointment: new Date("2026-09-02T14:00:00-03:00"),
      consultationType: "Primeira consulta",
      location: "Clínica LIV",
      calendarId: "calendar-1",
      calendarEventId: "event-1",
      calendarSyncStatus: "Sincronizado em 30/08/2026 12:00",
    },
    calendarApp,
  );

  assert.equal(result.ok, true);
  assert.equal(result.mode, "in_person");
});

test("a Calendar event moved to another time blocks the reminder", () => {
  const calendarApp = {
    getCalendarById: () => ({
      getEventById: () => ({
        getStartTime: () =>
          new Date("2026-09-02T15:00:00-03:00"),
      }),
    }),
  };
  const result = context.validarVinculoAgendaLembreteConsulta_(
    {
      appointment: new Date("2026-09-02T14:00:00-03:00"),
      location: "Clínica LIV",
      calendarId: "calendar-1",
      calendarEventId: "event-1",
      calendarSyncStatus: "Sincronizado em 30/08/2026 12:00",
    },
    calendarApp,
  );

  assert.equal(result.ok, false);
  assert.equal(result.reason, "calendar_start_mismatch");
});

test("Calendar read errors and deleted events fail closed", () => {
  const base = {
    appointment: new Date("2026-09-02T14:00:00-03:00"),
    location: "Clínica LIV",
    calendarId: "calendar-1",
    calendarEventId: "event-1",
    calendarSyncStatus: "Sincronizado em 30/08/2026 12:00",
  };
  const missing = context.validarVinculoAgendaLembreteConsulta_(
    base,
    {
      getCalendarById: () => ({ getEventById: () => null }),
    },
  );
  const failed = context.validarVinculoAgendaLembreteConsulta_(
    base,
    {
      getCalendarById: () => {
        throw new Error("calendar unavailable");
      },
    },
  );

  assert.equal(missing.ok, false);
  assert.equal(missing.reason, "calendar_event_missing");
  assert.equal(failed.ok, false);
  assert.equal(failed.reason, "calendar_read_failed");
});

test("only an explicitly synchronized remote appointment can omit Calendar", () => {
  const accepted = context.validarVinculoAgendaLembreteConsulta_(
    {
      appointment: new Date("2026-09-02T14:00:00-03:00"),
      consultationType: "Teleconsulta",
      location: "Teleconsulta",
      calendarSyncStatus: "Não se aplica — atendimento remoto",
    },
    null,
  );
  const incomplete = context.validarVinculoAgendaLembreteConsulta_(
    {
      appointment: new Date("2026-09-02T14:00:00-03:00"),
      consultationType: "Teleconsulta",
      location: "Teleconsulta",
      calendarSyncStatus: "",
    },
    null,
  );

  assert.equal(accepted.ok, true);
  assert.equal(accepted.mode, "remote");
  assert.equal(incomplete.ok, false);
  assert.equal(incomplete.reason, "remote_schedule_not_verified");
});

test("automatic reminders accept only explicitly supported professionals", () => {
  assert.deepEqual(
    JSON.parse(
      JSON.stringify(
        context.validarProfissionalLembreteConsulta_(
          "Dra. Amanda Schroeder",
        ),
      ),
    ),
    {
      ok: true,
      key: "amanda",
      label: "Dra. Amanda",
      owner: "Amanda/equipe",
    },
  );
  assert.equal(
    context.validarProfissionalLembreteConsulta_("Dr. Daniel")
      .key,
    "daniel",
  );
  assert.equal(
    context.validarProfissionalLembreteConsulta_("Dr. Matheus")
      .reason,
    "professional_not_automated",
  );
  assert.equal(
    context.validarProfissionalLembreteConsulta_("").reason,
    "professional_unidentified",
  );
});

test("read-only reconciliation separates aligned appointments from professional and Calendar blocks", () => {
  const headers = Object.values(
    vm.runInContext(
      "LEMBRETES_CONSULTAS_HEADERS",
      context,
    ),
  );
  const makeRow = (values) =>
    headers.map((header) => values[header] ?? "");
  const rows = [
    makeRow({
      "ID da consulta": "appointment-amanda",
      Profissional: "Dra. Amanda",
      "Data agendada": "15/09/2026",
      "Horário agendado": "10:00",
      Status: "Consulta agendada",
      "Tipo de consulta": "Primeira consulta",
      "Local / modalidade": "Clínica LIV",
      "ID da agenda Google": "calendar-amanda",
      "ID do evento Google": "event-amanda",
      "Sincronização Google Agenda":
        "Sincronizado em 12/09/2026 08:00",
    }),
    makeRow({
      "ID da consulta": "appointment-external",
      Profissional: "Dr. Matheus",
      "Data agendada": "16/09/2026",
      "Horário agendado": "11:00",
      Status: "Confirmada",
      "Tipo de consulta": "Primeira consulta",
      "Local / modalidade": "Clínica LIV",
      "ID da agenda Google": "calendar-external",
      "ID do evento Google": "event-external",
      "Sincronização Google Agenda":
        "Sincronizado em 12/09/2026 08:00",
    }),
    makeRow({
      "ID da consulta": "appointment-daniel",
      Profissional: "Dr. Daniel",
      "Data agendada": "17/09/2026",
      "Horário agendado": "12:00",
      Status: "Consulta agendada",
      "Tipo de consulta": "Primeira consulta",
      "Local / modalidade": "Clínica LIV",
      "ID da agenda Google": "calendar-daniel",
      "ID do evento Google": "event-missing",
      "Sincronização Google Agenda":
        "Sincronizado em 12/09/2026 08:00",
    }),
    makeRow({
      "ID da consulta": "appointment-cancelled",
      Profissional: "Dra. Amanda",
      "Data agendada": "18/09/2026",
      "Horário agendado": "13:00",
      Status: "Cancelada",
    }),
  ];
  const sheet = {
    getDataRange: () => ({
      getValues: () => [headers, ...rows],
    }),
  };
  const calendarApp = {
    getCalendarById(calendarId) {
      if (calendarId === "calendar-amanda") {
        return {
          getEventById: () => ({
            getStartTime: () =>
              new Date("2026-09-15T10:00:00-03:00"),
          }),
        };
      }
      if (calendarId === "calendar-daniel") {
        return { getEventById: () => null };
      }
      throw new Error(`unexpected calendar ${calendarId}`);
    },
  };

  const result = context.auditarReconciliacaoConsultasAgenda_(
    sheet,
    calendarApp,
    {
      now: new Date("2026-09-12T09:00:00-03:00"),
      daysAhead: 30,
    },
  );
  const plain = JSON.parse(JSON.stringify(result));

  assert.equal(plain.readOnly, true);
  assert.equal(plain.ok, false);
  assert.equal(plain.checked, 3);
  assert.equal(plain.aligned, 1);
  assert.equal(plain.blocked, 2);
  assert.deepEqual(plain.reasons, {
    professional_not_automated: 1,
    calendar_event_missing: 1,
  });
  assert.equal(
    plain.items.some(
      (item) => item.row === 5,
    ),
    false,
  );
});

test("the public Calendar diagnostic is read-only", () => {
  const start = source.indexOf(
    "function diagnosticarReconciliacaoConsultasAgenda",
  );
  const end = source.indexOf(
    "function validarVinculoAgendaLembreteConsulta_",
  );
  const diagnostic = source.slice(start, end);

  assert.match(
    diagnostic,
    /auditarReconciliacaoConsultasAgenda_/,
  );
  assert.doesNotMatch(
    diagnostic,
    /setValue|setValues|clearContent|appendRow|UrlFetchApp/,
  );
});

test("schedule verification happens before any reminder state write", () => {
  const start = source.indexOf(
    "function processarLembretesConsultasInterno_",
  );
  const end = source.indexOf(
    "function validarVinculoAgendaLembreteConsulta_",
  );
  const processor = source.slice(start, end);
  const verification = processor.indexOf(
    "validarVinculoAgendaLembreteConsulta_",
  );
  const monitoredWrite = processor.indexOf(
    "monitoredAppointmentRange.setValue",
  );
  const attemptReservation = processor.indexOf(
    "columns.lastAttempt + 1)\n      .setValue(now)",
  );

  assert.ok(verification >= 0);
  assert.ok(monitoredWrite > verification);
  assert.ok(attemptReservation > verification);
});

test("the safer reminder contract is default-off until coordinated activation", () => {
  assert.match(
    source,
    /safeContractProperty:\s*\n?\s*"LEMBRETES_CONSULTA_CONTRATO_SEGURO_ATIVO"/,
  );
  assert.match(source, /safe_contract_not_activated/);
  assert.match(
    source,
    /safeContractProperty[\s\S]*?"true"[\s\S]*?instalarGatilhoLembretesConsultas_/,
  );
});

test("reminder cancellation is bound to the current appointment and never cancels the consultation", () => {
  context.Utilities.computeHmacSha256Signature = (value, secret) =>
    Array.from(Buffer.from(`${secret}|${value}`, "utf8"));
  context.Utilities.base64EncodeWebSafe = (bytes) =>
    Buffer.from(bytes).toString("base64url");
  context.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: () => "test-secret",
    }),
  };
  context.SpreadsheetApp = { flush() {} };

  const headers = Object.values(
    vm.runInContext(
      "LEMBRETES_CONSULTAS_HEADERS",
      context,
    ),
  );
  const columns = Object.fromEntries(
    headers.map((header, index) => [header, index]),
  );
  const row = Array(headers.length).fill("");
  row[columns["ID da consulta"]] = "appointment-test-1";
  row[columns["Telefone (E.164)"]] = "+5511999990003";
  row[columns["Nome do paciente"]] = "Paciente Teste";
  row[columns.Profissional] = "Dra. Amanda";
  row[columns["Data agendada"]] = "03/09/2026";
  row[columns["Horário agendado"]] = "10:00";
  row[columns.Status] = "Consulta agendada";
  row[columns["ID da agenda Google"]] = "calendar-test";
  row[columns["ID do evento Google"]] = "event-test";
  const values = [headers, row];
  const sheet = {
    getLastRow: () => values.length,
    getLastColumn: () => headers.length,
    getDataRange: () => ({ getValues: () => values }),
    getRange(rowNumber, columnNumber, rowCount, columnCount) {
      return {
        getValues: () =>
          values
            .slice(rowNumber - 1, rowNumber - 1 + rowCount)
            .map((sourceRow) =>
              sourceRow.slice(
                columnNumber - 1,
                columnNumber - 1 + columnCount,
              ),
            ),
        setValue(value) {
          values[rowNumber - 1][columnNumber - 1] = value;
          return this;
        },
        setNumberFormat() {
          return this;
        },
      };
    },
  };
  const appointmentKey = "2026-09-03 10:00";
  const token = context.assinaturaCancelamentoLembreteConsulta_({
    appointmentId: "appointment-test-1",
    appointmentKey,
    calendarId: "calendar-test",
    calendarEventId: "event-test",
  });
  const result = context.cancelarLembreteConsultaPorToken_(
    sheet,
    token,
    new Date("2026-09-01T12:00:00-03:00"),
  );

  assert.equal(result.ok, true);
  assert.equal(result.alreadyCancelled, false);
  assert.equal(row[columns.Status], "Consulta agendada");
  assert.equal(
    row[columns["Agendamento do lembrete cancelado"]],
    appointmentKey,
  );
  assert.equal(
    row[columns["Motivo do cancelamento do lembrete"]],
    "Cancelado pela equipe no e-mail diário",
  );
  assert.equal(
    context.cancelarLembreteConsultaPorToken_(
      sheet,
      token,
      new Date("2026-09-01T12:05:00-03:00"),
    ).alreadyCancelled,
    true,
  );
  assert.notEqual(
    token,
    context.assinaturaCancelamentoLembreteConsulta_({
      appointmentId: "appointment-test-1",
      appointmentKey: "2026-09-03 11:00",
      calendarId: "calendar-test",
      calendarEventId: "event-test",
    }),
  );
});

test("the web app exposes only the dedicated reminder cancellation route", async () => {
  const codeSource = await readFile(
    new URL("./Code.gs", import.meta.url),
    "utf8",
  );

  assert.match(
    codeSource,
    /view === "cancelar_lembrete_consulta"[\s\S]*?renderCancelamentoLembreteConsulta_/,
  );
  assert.match(
    source,
    /Agendamento do lembrete cancelado/,
  );
});

const guards = readFileSync(new URL("./ContactPreferences.gs", import.meta.url),"utf8");
const syncSource = await readFile(new URL("./ConsultasSync.gs", import.meta.url), "utf8");

function fixtureVinculo() {
  const start = new Date("2027-03-09T16:00:00-03:00");
  const now = new Date("2027-03-08T16:05:00-03:00");
  const created = new Date("2027-03-07T13:00:00-03:00");
  const phone = "+5511000000000";
  const tab = "Google Ads - Conversões";
  const leads = [["opp-test", phone, "amanda", "Teste Fictício", "Consulta agendada",
    "FALSE", "", "", "", "", "", 2]];
  const crm = [["opp-test", phone, "amanda", tab, "2", "open", "Consulta agendada"]];
  const messages = [
    ["opp-test", phone, "amanda", "paciente", "IN", "07/03/2027 12:30:00",
      "Vou agendar no dia 09/03 às 16:00", "text", tab],
    ["opp-test", phone, "amanda", "equipe_humana", "OUT", "07/03/2027 13:10:00",
      "Sua consulta foi agendada!", "text", tab],
  ];
  const sources = { leads, crm, messages, now };
  const event = {
    getId: () => "test@google.com",
    getStartTime: () => start,
    getEndTime: () => new Date(+start + 3600000),
    getTitle: () => "16:00 consulta nova Teste",
    getDescription: () => "", getLocation: () => "",
    isRecurringEvent: () => false, isAllDayEvent: () => false,
    getDateCreated: () => created, getLastUpdated: () => created,
  };
  const calendar = { getEvents: () => [event], getEventById: () => event };
  const calls = [];
  const properties = { getProperty: () => null, getProperties:()=>({}) };
  const rows = [];
  const sheet = {
    getParent: () => book,
    getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }),
    getLastColumn: () => rows[0].length,
    getLastRow: () => rows.length,
    appendRow: row => rows.push(row.slice()),
    getRange: (r, c, n, width) => ({
      getValues: () => [rows[r-1].slice(c-1, c-1+width)],
      setValue: value => { rows[r-1][c-1] = value; },
      clearContent: () => { rows[r-1][c-1] = ""; },
    }),
  };
  const leadsTab = {getLastColumn:()=>2,getLastRow:()=>1,getRange:()=>({getDisplayValues:()=>[["Telefone (E.164)","Nunca responder com robô"]]})};
  const book = { getSheetByName: name => name === "Consultas" ? sheet :
    ["Google Ads - Conversões","Leads Dr. Daniel"].includes(name) ? leadsTab : null };
  const ctx = vm.createContext({
    Date, console, mapaPreferenciasClinica_: () => ({}),
    obterPreferenciasContatoLeads_:()=>({neverBotReply:false}), recusaWhatsAppAtiva_:()=>false,
    Utilities: { formatDate, getUuid: () => "synthetic", Charset:{UTF_8:"utf8"}, DigestAlgorithm:{SHA_256:"sha256"},
      computeDigest:(algo,data)=>Array.from(hashAttempt(algo).update(data).digest()) },
    CalendarApp: { getCalendarById: () => calendar },
    PropertiesService: { getScriptProperties: () => properties },
    SpreadsheetApp: { openById: () => book, flush() {} },
    UrlFetchApp: { fetch(url, args) {
      calls.push(JSON.parse(args.payload));
      if (ctx.fail) throw new Error("synthetic_timeout");
      return { getResponseCode: () => 200, getContentText: () => '{"ok":true,"sent":true}' };
    } },
  });
  vm.runInContext(syncSource + "\n" + source, ctx);
  if (typeof guards === "string") vm.runInContext(guards.slice(guards.indexOf("function identificadoresDuplicadosConsulta_")),ctx);
  rows.push([...new Set(vm.runInContext(
    "[...Object.values(CONSULTAS_SYNC_HEADERS),...Object.values(LEMBRETES_CONSULTAS_HEADERS)]", ctx,
  ))]);
  ctx.normalizarTelefonePreferenciaContato_ = value => String(value || "");
  ctx.lerFontesVinculoConsulta_ = () => sources;
  const enable = () => { properties.getProperty = k => k === "LEMBRETES_VINCULAR_CONFIRMADAS" ? "true" : null; };
  const run = () => ctx.processarLembretesConsultasInterno_(now, "fixture", properties);
  return { ctx, sheet, rows, calls, run, enable, calendar, event, sources };
}

test("synthetic: preview is read-only, activation links once and next cycle sends once", () => {
  const { ctx, rows, calls, run, enable } = fixtureVinculo();
  const preview = ctx.diagnosticarVinculosLembretes();
  assert.equal(preview.active, false);
  run();
  assert.equal(rows.length, 1);
  enable();
  run();
  assert.equal(rows.length, 2);
  assert.equal(calls.length, 0);
  assert.equal(rows[1][rows[0].indexOf("Consentimento para contato")], "");
  assert.equal(rows[1][rows[0].indexOf("ID do evento Google")], "test@google.com");
  assert.equal(run().sent, 0);
  rows[1][rows[0].indexOf("Consentimento para contato")] = "Sim";
  rows[1][rows[0].indexOf("Canal preferido")] = "WhatsApp";
  assert.equal(run().sent, 1);
  assert.equal(run().sent, 0);
  assert.equal(rows.length, 2);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].appointmentDate, "09/03/2027");
  assert.equal(calls[0].appointmentTime, "16:00");
  assert.match(calls[0].location, /maps\.google\.com/);
  assert.doesNotMatch(calls[0].location, /[\r\n\t]/);
});

test("synthetic: time-only reply needs final day and hour from the team", () => {
  const { sources, enable, run, rows } = fixtureVinculo();
  enable();
  sources.messages[0][6] = "Pode ser 16h";
  run();
  assert.equal(rows.length, 1);
  sources.messages[1][6] = "Reservei seu horário das 16:00 no dia 09/03. Obrigada!";
  run();
  assert.equal(rows.length, 2);
});

test("synthetic: no adoption on incomplete evidence, ambiguous identity or room conflict", () => {
  for (const change of [
    f => f.sources.messages.pop(),
    f => { f.sources.messages[1][3] = "bruna"; },
    f => { f.sources.messages[0][6] = "Pode ser dia 10/03 às 16h"; },
    f => { f.sources.messages[1][6] = "Às 17:00 sua consulta foi agendada"; },
    f => { f.sources.messages[1][6] = "Sua consulta foi agendada?"; },
    f => { f.sources.messages[0][6] = "Pode ser dia 10 às 16h"; f.sources.messages[1][6] = "Reservei seu horário das 16:00 no dia 09/03"; },
    f => { f.sources.leads[0][5] = "TRUE"; },
    f => { f.sources.leads[0][2] = "daniel"; },
    f => { f.sources.leads[0][4] = "Cancelada"; },
    f => { f.sources.crm[0][4] = "3"; },
    f => { f.sources.crm.push(f.sources.crm[0]); },
    f => { f.event.getTitle = () => "16:00 consulta nova Outra"; },
    f => { f.event.isRecurringEvent = () => true; },
    f => { f.calendar.getEvents = () => [f.event, { ...f.event }]; },
    f => { f.calendar.getEventById = () => null; },
  ]) {
    const f = fixtureVinculo();
    f.enable();
    change(f);
    assert.equal(f.run().reconciliationExceptions > 0, true, String(change));
    assert.equal(f.rows.length, 1);
    assert.equal(f.calls.length, 0);
  }
});

test("synthetic: live cancellation, changed evidence or missing event prevent dispatch", () => {
  for (const change of [
    f => { f.sources.messages.push([...f.sources.messages[0].slice(0,5),
      "07/03/2027 13:20:00","Preciso remarcar","text","Google Ads - Conversões"]); },
    f => { f.sources.leads[0][5] = "TRUE"; },
    f => { f.calendar.getEvents = () => []; },
    f => { f.rows[1][f.rows[0].indexOf("Agendamento do lembrete cancelado")] = "2027-03-09 16:00"; },
    f => { f.rows[1][f.rows[0].indexOf("Consentimento para contato")] = "Não"; },
    f => { f.rows[1][f.rows[0].indexOf("Telefone (E.164)")] = "+5511000000001"; },
    f => { f.rows.push(f.rows[1].slice()); },
    f => { f.ctx.PropertiesService.getScriptProperties().getProperty = () => null; },
  ]) {
    const f = fixtureVinculo();
    f.enable();
    f.run();
    assert.equal(f.rows.length, 2);
    change(f);
    f.run();
    assert.equal(f.calls.length, 0, String(change));
  }
});

test("synthetic: uncertain delivery reserves the attempt and cannot replay", () => {
  const f = fixtureVinculo();
  f.enable();
  f.run();
  f.rows[1][f.rows[0].indexOf("Consentimento para contato")] = "Sim";
  f.rows[1][f.rows[0].indexOf("Canal preferido")] = "WhatsApp";
  f.ctx.fail = true;
  assert.equal(f.run().failed, 1);
  f.run();
  assert.equal(f.calls.length, 1);
});

test("synthetic: only an unverified booking goes to the daily exception list, without writing", async () => {
  const f = fixtureVinculo();
  f.enable();
  vm.runInContext(await readFile(new URL("./AgendaCuidados.gs", import.meta.url), "utf8"), f.ctx);
  f.ctx.formatarDataRetomadas_ = (d, fmt) => formatDate(d, "", fmt);
  const daily = () => f.ctx.criarAgendaCuidadosConsultas_(f.sheet, f.sources.now, { raw: true });
  assert.equal(daily().length, 0);
  f.sources.messages.pop();
  const exceptions = daily();
  assert.equal(exceptions.length, 1);
  assert.equal(exceptions[0].automatico, false);
  assert.equal(exceptions[0].telefone, "");
  assert.match(exceptions[0].contexto, /2027-03-09 16:00/);
  assert.equal(f.rows.length, 1);
  assert.equal(f.calls.length, 0);
});

function syntheticDispatch() {
  const f=fixtureVinculo();
  const {ctx,rows,run,enable,calls,sources}=f;
  enable();run();
  const set=(key,value)=>{assert.notEqual(rows[0].indexOf(key),-1);rows[1][rows[0].indexOf(key)]=value};
  set("Consentimento para contato","Sim");
  set("Canal preferido","WhatsApp");
  const check=(request=calls[0],now=sources.now)=>ctx.verificarDisparoConsulta_("reminder",request,now);
  return {...f,set,check};
}
test("a conferência valida a tentativa antes do provedor e recusa repetição após o envio",()=>{
  const f=syntheticDispatch();
  f.ctx.UrlFetchApp.fetch=(_,args)=>{
    const body=JSON.parse(args.payload);
    f.calls.push(body);
    assert.match(body.consultationVersion,/^[a-f0-9]{64}$/);
    assert.equal(f.check().allowed,true);
    for (const field of ["appointmentId","appointmentTime","patientName","professional","patientPhone","location","consultationVersion"]) {
      assert.equal(f.check({...body,[field]:"inválido"}).allowed,false,field);
    }
    assert.equal(f.check(body,new Date(+f.sources.now+300001)).allowed,false);
    return {getResponseCode:()=>200,getContentText:()=>'{"ok":true,"sent":true}'};
  };
  assert.equal(f.run().sent,1);
  assert.equal(f.check().allowed,false);
  assert.equal(f.run().sent,0);
  assert.equal(f.calls.length,1);
});
test("antes do envio a Central retém telefone trocado, veto, reagendamento e ID duplicado",()=>{
  for(const change of [
    f=>f.set("Telefone (E.164)","+5511999999999"),
    f=>f.set("Consentimento para contato","Não"),
    f=>f.set("Canal preferido","Telefone"),
    f=>f.set("Horário agendado","13:00"),
    f=>f.set("Última tentativa de lembrete",new Date(+f.sources.now-60000)),
    f=>f.rows.push(f.rows[1].slice()),
    f=>{f.ctx.obterPreferenciasContatoLeads_=()=>({neverBotReply:true})},
  ]){
    const f=syntheticDispatch();
    f.ctx.SpreadsheetApp.flush=()=>{if(f.rows[1][f.rows[0].indexOf("Última tentativa de lembrete")])change(f)};
    f.run();
    assert.equal(f.calls.length,0,String(change));
  }
});
test("uma alteração no evento ou uma recusa posterior invalida a verificação sem reenvio",()=>{
  const f=syntheticDispatch();
  f.ctx.fail=true;f.run();
  assert.equal(f.calls.length,1);
  const get=f.event.getStartTime;
  f.event.getStartTime=()=>new Date(+get()+3600000);
  assert.equal(f.check().allowed,false);
  f.event.getStartTime=get;
  f.ctx.obterPreferenciasContatoLeads_=()=>({neverBotReply:true});
  assert.equal(f.check().allowed,false);
  f.run();assert.equal(f.calls.length,1);
});

test("mudar o evento no Calendar depois de reservar a tentativa impede a chamada ao Netlify",()=>{
  const f=syntheticDispatch();
  f.ctx.SpreadsheetApp.flush=()=>{
    if(f.rows[1][f.rows[0].indexOf("Última tentativa de lembrete")]){
      const start=f.event.getStartTime();
      f.event.getStartTime=()=>new Date(+start+3600000);
    }
  };
  f.run();
  assert.equal(f.calls.length,0);
  f.run();
  assert.equal(f.calls.length,0);
});
