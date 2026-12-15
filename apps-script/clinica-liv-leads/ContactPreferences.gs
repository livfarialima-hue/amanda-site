const CONTACT_PREFERENCES_CONFIG = Object.freeze({
  sheetName: "Google Ads - Conversões",
  additionalSheetNames: Object.freeze(["Leads Dr. Daniel"]),
  phoneHeader: "Telefone (E.164)",
  neverFollowUpHeader: "Nunca retomar",
  neverBotReplyHeader: "Nunca responder com robô",
  suspendAutomaticFollowUpHeader: "Suspender retomada automática",
  reasonHeader: "Motivo / observação do bloqueio",
});

/**
 * Prepara os controles manuais sem alterar as 25 colunas usadas pela
 * ingestão e pelo Google Ads. As preferências ficam sempre depois do
 * esquema operacional existente.
 */
function garantirPreferenciasContatoLeads() {
  const spreadsheet = SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const sheet = spreadsheet.getSheetByName(CONFIG.sheetName);

  if (!sheet) {
    throw new Error("A aba de leads não foi encontrada.");
  }

  const result = garantirEstruturaPreferenciasContato_(sheet);
  CONTACT_PREFERENCES_CONFIG.additionalSheetNames.forEach(function (name) {
    const additional = spreadsheet.getSheetByName(name);
    if (additional) garantirEstruturaPreferenciasContato_(additional);
  });
  return result;
}

function planilhasPreferenciasContato_(file) {
  const names = [
    typeof CONFIG !== "undefined" && CONFIG.sheetName
      ? CONFIG.sheetName
      : CONTACT_PREFERENCES_CONFIG.sheetName,
  ].concat(CONTACT_PREFERENCES_CONFIG.additionalSheetNames || []);
  return names
    .filter(function unique(name, index) {
      return name && names.indexOf(name) === index;
    })
    .map(function find(name) {
      const sheet = file.getSheetByName(name);
      if (!sheet) throw new Error("contact_preference_sheet_missing");
      return sheet;
    })
    .filter(Boolean);
}

function garantirEstruturaPreferenciasContato_(sheet) {
  const lastColumn = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet
    .getRange(1, 1, 1, lastColumn)
    .getDisplayValues()[0]
    .map(function (value) {
      return String(value || "").trim();
    });
  const requiredHeaders = [
    CONTACT_PREFERENCES_CONFIG.neverFollowUpHeader,
    CONTACT_PREFERENCES_CONFIG.neverBotReplyHeader,
    CONTACT_PREFERENCES_CONFIG.suspendAutomaticFollowUpHeader,
    CONTACT_PREFERENCES_CONFIG.reasonHeader,
  ];

  requiredHeaders.forEach(function (header) {
    if (indiceCabecalhoPreferenciaContato_(headers, header) >= 0) {
      return;
    }

    headers.push(header);
    sheet.getRange(1, headers.length).setValue(header);
  });

  const neverFollowUpColumn =
    indiceCabecalhoPreferenciaContato_(
      headers,
      CONTACT_PREFERENCES_CONFIG.neverFollowUpHeader,
    ) + 1;
  const neverBotReplyColumn =
    indiceCabecalhoPreferenciaContato_(
      headers,
      CONTACT_PREFERENCES_CONFIG.neverBotReplyHeader,
    ) + 1;
  const suspendAutomaticFollowUpColumn =
    indiceCabecalhoPreferenciaContato_(
      headers,
      CONTACT_PREFERENCES_CONFIG.suspendAutomaticFollowUpHeader,
    ) + 1;
  const reasonColumn =
    indiceCabecalhoPreferenciaContato_(
      headers,
      CONTACT_PREFERENCES_CONFIG.reasonHeader,
    ) + 1;
  const availableRows = Math.max(sheet.getMaxRows() - 1, 1);
  const checkboxRule = SpreadsheetApp.newDataValidation()
    .requireCheckbox()
    .setAllowInvalid(false)
    .build();

  sheet
    .getRange(2, neverFollowUpColumn, availableRows, 1)
    .setDataValidation(checkboxRule);
  sheet
    .getRange(2, neverBotReplyColumn, availableRows, 1)
    .setDataValidation(checkboxRule);
  sheet
    .getRange(2, suspendAutomaticFollowUpColumn, availableRows, 1)
    .setDataValidation(checkboxRule);
  sheet
    .getRange(1, neverFollowUpColumn)
    .setNote(
      "Marque para impedir retomadas comerciais, aniversários, contatos de pacientes antigos e demais contatos proativos. Uma nova mensagem da própria pessoa ainda pode ser respondida.",
    );
  sheet
    .getRange(1, neverBotReplyColumn)
    .setNote(
      "Marque para impedir qualquer mensagem automática ao paciente, inclusive respostas, lembretes e acompanhamentos. O sistema pode continuar emitindo alerta interno para resposta humana.",
    );
  sheet
    .getRange(1, suspendAutomaticFollowUpColumn)
    .setNote(
      "Marque para suspender apenas a primeira retomada automática programada. Respostas normais do bot, lembretes de consulta e ações humanas não são bloqueados por este campo.",
    );
  sheet
    .getRange(1, reasonColumn)
    .setNote(
      "Campo administrativo opcional. Não é enviado ao paciente nem incluído nas instruções da IA.",
    );

  return {
    ok: true,
    neverFollowUpColumn: neverFollowUpColumn,
    neverBotReplyColumn: neverBotReplyColumn,
    suspendAutomaticFollowUpColumn:
      suspendAutomaticFollowUpColumn,
    reasonColumn: reasonColumn,
  };
}

/**
 * Bloqueia de forma permanente as retomadas de um contato. Esta é a mesma
 * preferência exposta como checkbox na aba Leads, para que o cancelamento
 * feito pela agenda diária não crie um segundo estado concorrente.
 */
function marcarNuncaRetomarPorTelefone_(spreadsheet, phone, reason) {
  const normalizedPhone = normalizarTelefonePreferenciaContato_(phone);

  if (!normalizedPhone) {
    return { ok: false, error: "invalid_phone" };
  }

  const file = spreadsheet || SpreadsheetApp.openById(CONFIG.spreadsheetId);
  const matches = [];
  planilhasPreferenciasContato_(file).forEach(function (sheet) {
    if (sheet.getLastRow() < 2) return;
    garantirEstruturaPreferenciasContato_(sheet);
    const lastColumn = sheet.getLastColumn();
    const headers = sheet
      .getRange(1, 1, 1, lastColumn)
      .getDisplayValues()[0];
    const phoneColumn = indiceCabecalhoPreferenciaContato_(
      headers,
      CONTACT_PREFERENCES_CONFIG.phoneHeader,
    );
    const neverFollowUpColumn = indiceCabecalhoPreferenciaContato_(
      headers,
      CONTACT_PREFERENCES_CONFIG.neverFollowUpHeader,
    );
    const reasonColumn = indiceCabecalhoPreferenciaContato_(
      headers,
      CONTACT_PREFERENCES_CONFIG.reasonHeader,
    );
    if (phoneColumn < 0 || neverFollowUpColumn < 0) return;
    const rows = sheet
      .getRange(2, 1, sheet.getLastRow() - 1, lastColumn)
      .getValues();
    rows.forEach(function (row, index) {
      if (
        normalizarTelefonePreferenciaContato_(row[phoneColumn]) !==
        normalizedPhone
      ) return;
      const rowNumber = index + 2;
      const alreadyBlocked = valorAtivoPreferenciaContato_(
        row[neverFollowUpColumn],
      );
      sheet.getRange(rowNumber, neverFollowUpColumn + 1).setValue(true);
      if (reasonColumn >= 0 && reason) {
        const reasonCell = sheet.getRange(rowNumber, reasonColumn + 1);
        if (!String(reasonCell.getDisplayValue() || "").trim()) {
          reasonCell.setValue(textoPreferenciaContato_(reason, 240));
        }
      }
      matches.push({
        sheet: typeof sheet.getName === "function" ? sheet.getName() : "Leads",
        row: rowNumber,
        alreadyBlocked,
      });
    });
  });
  if (!matches.length) return { ok: false, error: "lead_not_found" };
  return {
    ok: true,
    phone: normalizedPhone,
    row: matches[0].row,
    matches,
    alreadyBlocked: matches.every(function (match) {
      return match.alreadyBlocked;
    }),
  };
}

function obterPreferenciasContatoLeads_(spreadsheet, phone) {
  const normalizedPhone = normalizarTelefonePreferenciaContato_(phone);

  if (!normalizedPhone) {
    return preferenciasContatoDesconhecidas_();
  }

  const file = spreadsheet || SpreadsheetApp.openById(CONFIG.spreadsheetId);
  if (recusaWhatsAppAtiva_(normalizedPhone))
    return {found:true,neverFollowUp:true,neverBotReply:true,suspendAutomaticFollowUp:true};
  if (pausaWhatsAppAtiva_(normalizedPhone))
    return {found:true,neverFollowUp:false,neverBotReply:true,suspendAutomaticFollowUp:true,temporaryPause:true};
  const matches = planilhasPreferenciasContato_(file)
    .map(function read(sheet) {
      return lerPreferenciasContatoNaPlanilha_(sheet, normalizedPhone);
    })
    .filter(function found(value) {
      return value.found;
    });
  if (!matches.length) return preferenciasContatoDesconhecidas_();
  return {
    found: true,
    neverFollowUp: matches.some(function (value) {
      return value.neverFollowUp;
    }),
    neverBotReply: matches.some(function (value) {
      return value.neverBotReply;
    }),
    suspendAutomaticFollowUp: matches.some(function (value) {
      return value.suspendAutomaticFollowUp;
    }),
    blockReason: matches
      .map(function (value) { return value.blockReason; })
      .filter(Boolean)
      .join(" | ")
      .slice(0, 240),
  };
}

function lerPreferenciasContatoNaPlanilha_(sheet, normalizedPhone) {
  return carregarPreferenciasContatoPorTelefone_(sheet)[normalizedPhone] ||
    preferenciasContatoDesconhecidas_();
}

// Combine vetoes, including duplicate rows and both professional tabs.
function mapaPreferenciasClinica_(book) {
  const all = {};
  for (const sheet of planilhasPreferenciasContato_(book)) {
    const map = carregarPreferenciasContatoPorTelefone_(sheet);
    for (const phone of Object.keys(map)) {
      const previous = all[phone] || {};
      all[phone] = Object.assign({}, map[phone], {
        neverBotReply: Boolean(previous.neverBotReply || map[phone].neverBotReply),
        neverFollowUp: Boolean(previous.neverFollowUp || map[phone].neverFollowUp),
        suspendAutomaticFollowUp: Boolean(previous.suspendAutomaticFollowUp || map[phone].suspendAutomaticFollowUp),
      });
    }
  }
  return all;
}

function carregarPreferenciasContatoPorTelefone_(sheet) {
  const result = {};

  if (!sheet || sheet.getLastRow() < 1) throw new Error("contact_preference_header_missing");

  const lastColumn = sheet.getLastColumn();
  const headers = sheet
    .getRange(1, 1, 1, lastColumn)
    .getDisplayValues()[0];
  const phoneColumn = indiceCabecalhoPreferenciaContato_(
    headers,
    CONTACT_PREFERENCES_CONFIG.phoneHeader,
  );
  const neverFollowUpColumn = indiceCabecalhoPreferenciaContato_(
    headers,
    CONTACT_PREFERENCES_CONFIG.neverFollowUpHeader,
  );
  const neverBotReplyColumn = indiceCabecalhoPreferenciaContato_(
    headers,
    CONTACT_PREFERENCES_CONFIG.neverBotReplyHeader,
  );
  const suspendAutomaticFollowUpColumn =
    indiceCabecalhoPreferenciaContato_(
      headers,
      CONTACT_PREFERENCES_CONFIG.suspendAutomaticFollowUpHeader,
    );
  const reasonColumn = indiceCabecalhoPreferenciaContato_(
    headers,
    CONTACT_PREFERENCES_CONFIG.reasonHeader,
  );

  if (phoneColumn < 0 || neverBotReplyColumn < 0) {
    throw new Error("contact_preference_columns_missing");
  }

  if (sheet.getLastRow() === 1) return result;
  sheet
    .getRange(2, 1, sheet.getLastRow() - 1, lastColumn)
    .getValues()
    .forEach(function (row) {
      if ([phoneColumn,neverBotReplyColumn,neverFollowUpColumn,suspendAutomaticFollowUpColumn]
          .some(i=> i>=0 && /^#/.test(String(row[i]).trim()))) throw new Error("contact_preference_cell_error");
      const phone = normalizarTelefonePreferenciaContato_(
        row[phoneColumn],
      );
      if (!phone) return;

      const prior = result[phone] || {};
      result[phone] = {
        found: true,
        neverFollowUp: prior.neverFollowUp ||
          neverFollowUpColumn >= 0 &&
          valorAtivoPreferenciaContato_(
            row[neverFollowUpColumn],
          ),
        neverBotReply: prior.neverBotReply ||
          neverBotReplyColumn >= 0 &&
          valorAtivoPreferenciaContato_(
            row[neverBotReplyColumn],
          ),
        suspendAutomaticFollowUp: prior.suspendAutomaticFollowUp ||
          suspendAutomaticFollowUpColumn >= 0 &&
          valorAtivoPreferenciaContato_(
            row[suspendAutomaticFollowUpColumn],
          ),
        blockReason:
          reasonColumn >= 0
            ? textoPreferenciaContato_(row[reasonColumn], 240)
            : "",
      };
    });

  return result;
}

function anexarPreferenciasContatoRelacionamento_(
  relationship,
  preferences,
) {
  const safeRelationship = relationship || {};
  const safePreferences =
    preferences || preferenciasContatoDesconhecidas_();

  return Object.assign({}, safeRelationship, {
    contactPreferenceChecked: Boolean(preferences),
    contactPreferencesFound: safePreferences.found === true,
    neverFollowUp: safePreferences.neverFollowUp === true,
    neverBotReply: safePreferences.neverBotReply === true,
    suspendAutomaticFollowUp:
      safePreferences.suspendAutomaticFollowUp === true,
    blockReason: textoPreferenciaContato_(
      safePreferences.blockReason,
      240,
    ),
  });
}

function preferenciasContatoDesconhecidas_() {
  return {
    found: false,
    neverFollowUp: false,
    neverBotReply: false,
    suspendAutomaticFollowUp: false,
    blockReason: "",
  };
}

function indiceCabecalhoPreferenciaContato_(headers, expected) {
  const normalizedExpected = normalizarCabecalhoPreferenciaContato_(
    expected,
  );

  if ((headers || []).filter(h => normalizarCabecalhoPreferenciaContato_(h) === normalizedExpected).length > 1)
    throw new Error("contact_preference_duplicate_column");
  return (headers || []).findIndex(function (header) {
    return (
      normalizarCabecalhoPreferenciaContato_(header) ===
      normalizedExpected
    );
  });
}

function normalizarCabecalhoPreferenciaContato_(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function normalizarTelefonePreferenciaContato_(value) {
  const digits = String(value || "").replace(/\D/g, "");

  if (!digits) return "";
  if (digits.length >= 12 && digits.indexOf("55") === 0) {
    return "+" + digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return "+55" + digits;
  }

  return "+" + digits;
}

function valorAtivoPreferenciaContato_(value) {
  if (value === true || value === 1) return true;

  return ["sim", "true", "verdadeiro", "1", "x", "bloqueado"].includes(
    normalizarCabecalhoPreferenciaContato_(value),
  );
}

function textoPreferenciaContato_(value, limit) {
  return Array.from(String(value || "").trim())
    .slice(0, limit)
    .join("");
}

// Independent, monotonic veto. A new booking or later message cannot reset it.
function chaveRecusaWhatsApp_(phone) {
  const digits = normalizarTelefonePreferenciaContato_(phone);
  if (!digits) throw Error("invalid_contact");
  return "LIV_VETO_WA_" + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, digits)
    .map(b => ("0"+((b+256)%256).toString(16)).slice(-2)).join("");
}

// A temporary restriction needs review before scheduled outreach resumes.
// Never set or clear the opt-out column for a pause, including on storage failure.
function chavePausaWhatsApp_(phone) {
  return chaveRecusaWhatsApp_(phone).replace("LIV_VETO_WA_", "LIV_PAUSE_WA_");
}

function registrarPausaWhatsApp_(phone) {
  const props = PropertiesService.getScriptProperties();
  const key = chavePausaWhatsApp_(phone);
  props.setProperty(key, "review");
  if (props.getProperty(key) !== "review") throw Error("contact_pause_pending");
}

function pausaWhatsAppAtiva_(phone) {
  const props = PropertiesService.getScriptProperties();
  if (!Object.keys(props.getProperties()).some(k => k.startsWith("LIV_PAUSE_WA_"))) return false;
  return props.getProperty(chavePausaWhatsApp_(phone)) === "review";
}

function registrarRecusaWhatsApp_(phone) {
  const properties = PropertiesService.getScriptProperties();
  const key = chaveRecusaWhatsApp_(phone);
  try {
    properties.setProperty(key,"blocked");
    if (properties.getProperty(key)!=="blocked") throw Error("contact_veto_pending");
  } catch (error) {
    // Account-specific properties never suffice for a different trigger owner.
    // Reuse the existing shared opt-out column. Verify all matching rows.
    try {
      registrarRecusaNaPlanilha_(phone);
      return;
    } catch {
      // A full store can still accept a replacement of the reserved two bytes.
      // Only manual reconciliation can clear this hold.
      for (const flag of ["LIV_CONTACT_STORE_CHECK","LIV_CONTACT_WRITE_PROBE"]) {
        try { properties.setProperty(flag,"!!"); } catch {}
      }
      throw Error("contact_veto_pending");
    }
  }
}

function registrarRecusaNaPlanilha_(phone) {
    const book=SpreadsheetApp.openById(CONFIG.spreadsheetId);
    let recorded=false;
    for (const sheet of planilhasPreferenciasContato_(book)) {
      if (sheet.getLastRow()<2) continue;
      const headers=sheet.getRange(1,1,1,sheet.getLastColumn()).getDisplayValues()[0];
      const number=indiceCabecalhoPreferenciaContato_(headers,CONTACT_PREFERENCES_CONFIG.phoneHeader);
      const veto=indiceCabecalhoPreferenciaContato_(headers,CONTACT_PREFERENCES_CONFIG.neverBotReplyHeader);
      if (number<0 || veto<0) throw Error("contact_preference_columns_missing");
      const rows=sheet.getRange(2,1,sheet.getLastRow()-1,headers.length).getValues();
      rows.forEach((row,i)=>{
        if (normalizarTelefonePreferenciaContato_(row[number])!==normalizarTelefonePreferenciaContato_(phone)) return;
        const cell=sheet.getRange(i+2,veto+1);
        cell.setValue(true);
        SpreadsheetApp.flush();
        if (!valorAtivoPreferenciaContato_(cell.getValue())) throw Error("contact_veto_pending");
        recorded=true;
      });
    }
    if (recorded) return;
    throw Error("contact_veto_pending");
}

function recusaWhatsAppAtiva_(phone) {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty("LIV_PAUSE_CONTACT")==="true" ||
      props.getProperty("LIV_CONTACT_STORE_CHECK")==="!!" ||
      props.getProperty("LIV_CONTACT_WRITE_PROBE")==="!!") return true;
  if (typeof PropertiesService.getUserProperties === "function" &&
      PropertiesService.getUserProperties().getProperty(chaveRecusaWhatsApp_(phone))==="blocked") return true;
  if (!Object.keys(props.getProperties()).some(k=>k.startsWith("LIV_VETO_WA_"))) return false;
  return props.getProperty(chaveRecusaWhatsApp_(phone)) === "blocked";
}

function identificadoresDuplicadosConsulta_(values,idIndex,eventIndex) {
  const seen = new Set(), duplicates = new Set();
  for (const row of values.slice(1)) {
    for (const index of [idIndex,eventIndex]) {
      const key = String(row[index] || "").trim().replace(/@google\.com$/, "");
      if (!key) continue;
      if (seen.has(key)) duplicates.add(key);
      seen.add(key);
    }
  }
  return duplicates;
}

function cabecalhosConsultaUnicos_(headers) {
  const names = headers.map(h=>String(h || "").trim().normalize("NFD")
    .replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ")).filter(Boolean);
  return names.length===new Set(names).size;
}

// The sheet can be edited by a person even while the script holds its lock.
function fichaContatoInalterada_(sheet, headers, index, snapshot, id, event, ignored) {
  const latest = sheet.getDataRange().getValues();
  const current = latest[index];
  if (!current || JSON.stringify(latest[0])!==JSON.stringify(headers) || !current[id]) return false;
  const duplicates = identificadoresDuplicadosConsulta_(latest,id,event);
  if (duplicates.has(String(current[id]).trim()) || duplicates.has(String(current[event] || "").trim().replace(/@google\.com$/, ""))) return false;
  return headers.every((_,i)=>ignored.includes(i) || JSON.stringify(current[i])===JSON.stringify(snapshot[i]));
}

// Bind both deliveries to the original appointment and the exact attempt.
function versaoDisparoConsulta_(headers,row) {
  const columns=mapearCabecalhosConsultas_(headers);
  const reminderAttempt = headers.indexOf("Última tentativa de lembrete");
  const values = ["name","postLastAttempt","calendarEventId","calendarId","room","opportunityId","scheduledDate",
    "scheduledTime","durationMinutes","consultationType","location","status","completedDate",
    "professional","consent","preferredChannel"].map(k=>row[columns[CONSULTAS_SYNC_HEADERS[k]]]);
  // Apenas uma impressão digital sai da Central. A proposta, o evento e o
  // conteúdo da linha não devem circular no campo de controle da tentativa.
  const data = JSON.stringify([valueOf("id"), valueOf("phone"), ...values, row[reminderAttempt]]);
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, data, Utilities.Charset.UTF_8)
    .map(b => (b & 255).toString(16).padStart(2, "0")).join("");
  function valueOf(key) { return row[columns[CONSULTAS_SYNC_HEADERS[key]]]; }
}

function verificarDisparoConsulta_(kind,input,now) {
  if (pausaAgendaLiv_() || PropertiesService.getScriptProperties().getProperty("LIV_PAUSE_CONTACT")==="true")
    return {ok:true,allowed:false,paused:true};
  const denied = {ok:true,allowed:false};
  if (!["reminder","post"].includes(kind) || !input || !input.appointmentId) return denied;
  const book = SpreadsheetApp.openById(CONSULTAS_SYNC_CONFIG.spreadsheetId);
  const sheet = book.getSheetByName(CONSULTAS_SYNC_CONFIG.consultationsSheetName);
  const [headers,...rows] = sheet.getDataRange().getValues();
  if (!cabecalhosConsultaUnicos_(headers)) return denied;
  const cols = mapearCabecalhosConsultas_(headers);
  const value = (row,k)=>row[cols[CONSULTAS_SYNC_HEADERS[k]]];
  const matches = rows.filter(row=>String(value(row,"id")||"").trim()===input.appointmentId);
  if (matches.length!==1) return denied;
  const row = matches[0];
  if (versaoDisparoConsulta_(headers,row)!==input.consultationVersion) return denied;
  const phone = normalizarTelefonePreferenciaContato_(value(row,"phone"));
  const event = normalizarIdEventoConsulta_(value(row,"calendarEventId"));
  const pro = chaveProfissionalConsulta_(value(row,"professional"));
  if (!phone || phone!==normalizarTelefonePreferenciaContato_(input.patientPhone) ||
      !pro || !profissionalPermitidoAutomacaoConsulta_(value(row,"professional")) || pro!==chaveProfissionalConsulta_(input.professional) ||
      (event && rows.filter(r=>normalizarIdEventoConsulta_(value(r,"calendarEventId"))===event).length!==1) ||
      !consentimentoPermiteContatoConsultas_(value(row,"consent")) ||
      !canalPermiteWhatsAppConsulta_(row,cols) || value(row,"suppressionReason")) return denied;
  let attempt;
  if (kind==="reminder") {
    const c=mapearColunasLembretesConsultas_(headers);
    const appointment=combinarDataHorarioLembretesConsultas_(row[c.date],row[c.time]);
    const patient=validarDadosPacienteLembreteConsulta_({phone:row[c.phone],name:row[c.name]});
    if (!appointment || !patient.ok || patient.firstName!==input.patientName ||
        !statusPermiteLembreteConsulta_(row[c.status]) ||
        formatarLocalLembreteConsulta_(row[c.location]).replace(/\s+/g," ").trim()!==input.location ||
        input.reminderKind!=="48h" || row[c.reminder48h] || row[c.reminderSameDay] ||
        formatarDataLembretesConsultas_(appointment,"dd/MM/yyyy")!==input.appointmentDate ||
        formatarDataLembretesConsultas_(appointment,"HH:mm")!==input.appointmentTime ||
        normalizarChaveAgendamentoMonitorado_(row[c.reminderCancelledAppointment])===
          formatarDataLembretesConsultas_(appointment,"yyyy-MM-dd HH:mm")) return denied;
    const key = formatarDataLembretesConsultas_(appointment,"yyyy-MM-dd HH:mm");
    if (normalizarChaveAgendamentoMonitorado_(row[c.monitoredAppointment])!==key ||
        definirTipoLembreteConsulta_({now,appointment})!==input.reminderKind ||
        !validarVinculoAgendaLembreteConsulta_({
          appointment, appointmentKey:key, consultationType:row[c.consultationType],
          location:row[c.location], calendarId:row[c.calendarId], calendarEventId:row[c.calendarEventId],
          calendarSyncStatus:row[c.calendarSyncStatus]
        }, typeof CalendarApp === "undefined" ? null : CalendarApp).ok) return denied;
    attempt=row[c.lastAttempt];
  } else {
    if (value(row,"postLastError")!=="Pendente de confirmação") return denied;
    const eligible=avaliarElegibilidadePosConsulta_(row,cols,now);
    const human=dataConsultasSync_(value(row,"lastHumanInteractionAt"));
    if (!eligible.eligible || (human && human>=eligible.completedAt) ||
        String(value(row,"name")||"").trim()!==input.patientName ||
        value(row,"postSentAt") || value(row,"postSuppressedAt")) return denied;
    attempt=value(row,"postLastAttempt");
  }
  if (!(attempt instanceof Date)) return denied;
  const age=now.getTime()-new Date(attempt).getTime();
  if (!Number.isFinite(age) || age<0 || age>300000) return denied;
  const prefs=obterPreferenciasContatoLeads_(book,phone);
  if (prefs.neverBotReply!==false || (kind==="post" && (prefs.neverFollowUp || prefs.suspendAutomaticFollowUp))) return denied;
  return {ok:true,allowed:true,kind,appointmentId:input.appointmentId};
}
