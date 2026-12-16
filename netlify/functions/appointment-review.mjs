import {
  getAppointmentReview,
  updateAppointmentReview,
  verifyAppointmentReviewToken,
} from "./lib/appointment-review-store.mjs";
import { usableKnownPatientName } from "./lib/profile-name.mjs";
import { professionalByKey, isAutomatedAppointmentProfessional } from "./lib/professional-registry.mjs";

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function htmlPage(title, body, status = 200) {
  return new Response(
    `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(title)} — Clínica LIV</title>
  <style>
    :root{color-scheme:light;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#f5f2ec;color:#231f1c}
    body{margin:0;padding:24px}.card{max-width:560px;margin:6vh auto;background:#fff;border-radius:18px;padding:28px;box-shadow:0 12px 36px rgba(35,31,28,.1)}
    h1{font-size:24px;margin:0 0 16px}.details{background:#f7f5f1;border-radius:12px;padding:16px;line-height:1.6}.actions{display:flex;gap:12px;flex-wrap:wrap;margin-top:22px}
    button{border:0;border-radius:10px;padding:13px 18px;font-size:16px;font-weight:650;cursor:pointer}.confirm{background:#175b46;color:#fff}.dismiss{background:#e9e4dc;color:#3d3732}
    .note{font-size:14px;color:#665f58;margin-top:18px}
  </style>
</head>
<body><main class="card">${body}</main></body>
</html>`,
    {
      status,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store, max-age=0",
        "x-robots-tag": "noindex, nofollow",
      },
    },
  );
}

function tokenFromUrl(url) {
  return {
    id: url.searchParams.get("id") || "",
    expiresAt: url.searchParams.get("exp") || "",
    signature: url.searchParams.get("sig") || "",
  };
}

async function tokenFromRequest(request) {
  if (request.method === "GET") {
    return tokenFromUrl(new URL(request.url));
  }
  const form = await request.formData();
  return {
    id: String(form.get("id") || ""),
    expiresAt: String(form.get("exp") || ""),
    signature: String(form.get("sig") || ""),
    action: String(form.get("action") || "confirm"),
    registrationChecked: form.get("registrationChecked") === "yes",
  };
}

async function deliverSheetsAction(
  action,
  payload,
  { env = process.env, fetchImpl = fetch } = {},
) {
  const url = env.GOOGLE_SHEETS_WEBHOOK_URL;
  const secret = env.GOOGLE_SHEETS_WEBHOOK_SECRET;
  if (!url || !secret) {
    return { ok: false, errorCode: "configuration_missing" };
  }

  try {
    const response = await fetchImpl(url, {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ secret, action, ...payload }),
      redirect: "follow",
    });
    const body = await response.json().catch(() => ({}));
    return {
      ok: response.ok && body?.ok === true,
      responseData: body,
      errorCode: body?.error || `http_${response.status}`,
    };
  } catch {
    return { ok: false, errorCode: "request_failed" };
  }
}

function appointmentDetails(appointment) {
  const patientName =
    usableKnownPatientName(appointment.name) || "Não informado";
  return [
    `<strong>Paciente:</strong> ${escapeHtml(patientName)}`,
    `<strong>Telefone:</strong> ${escapeHtml(appointment.phone)}`,
    `<strong>Data:</strong> ${escapeHtml(appointment.scheduledDate)}`,
    `<strong>Horário:</strong> ${escapeHtml(appointment.scheduledTime)}`,
    `<strong>Profissional:</strong> ${escapeHtml(appointment.professional)}`,
  ].join("<br>");
}

function reservationFailureMessage(reservation) {
  const errorCode =
    reservation.responseData?.calendarError ||
    reservation.errorCode ||
    "registration_failed";

  if (errorCode === "room_not_available") {
    return "Já existe outro compromisso na Sala 1 no mesmo intervalo. Nenhum novo agendamento foi confirmado por este link; ajuste o horário e tente novamente.";
  }
  if (errorCode === "slot_not_available") {
    return "O horário não está disponível na grade automática. Se este foi um agendamento confirmado pela equipe, tente novamente; se o problema continuar, confira a Sala 1 e a agenda.";
  }

  return `Motivo: ${errorCode}. Confira se o horário ainda está disponível.`;
}

function appointmentProfessionalKey(value) {
  const professional = String(value || "");
  if (/\bdaniel\b/i.test(professional)) return "daniel";
  if (/\bamanda\b/i.test(professional)) return "amanda";
  return "";
}

async function hydrateKnownAppointmentName({
  review,
  appointment,
  env,
  fetchImpl,
  updateAppointmentReviewImpl,
}) {
  const currentName = usableKnownPatientName(appointment.name);
  if (currentName || !appointment.phone) {
    return currentName
      ? { ...appointment, name: currentName }
      : appointment;
  }

  const lookup = await deliverSheetsAction(
    "get_patient_relationship",
    {
      patient: {
        phone: appointment.phone,
        professional: appointmentProfessionalKey(
          appointment.professional,
        ),
        includeIdentity: true,
      },
    },
    { env, fetchImpl },
  );
  const knownName = usableKnownPatientName(
    lookup.responseData?.relationship?.patientName,
  );
  if (!knownName) return appointment;

  const hydratedAppointment = { ...appointment, name: knownName };
  try {
    await updateAppointmentReviewImpl(review.id, {
      appointment: hydratedAppointment,
    });
  } catch {
    // The secure review can still display and submit the resolved name even
    // when the optional cache update is unavailable.
  }
  return hydratedAppointment;
}

export async function handleAppointmentReview(
  request,
  {
    env = process.env,
    fetchImpl = fetch,
    getAppointmentReviewImpl = getAppointmentReview,
    updateAppointmentReviewImpl = updateAppointmentReview,
    verifyTokenImpl = verifyAppointmentReviewToken,
  } = {},
) {
  if (!new Set(["GET", "POST"]).has(request.method)) {
    return htmlPage("Método não permitido", "<h1>Método não permitido</h1>", 405);
  }

  let token;
  try {
    token = await tokenFromRequest(request);
  } catch {
    return htmlPage("Link inválido", "<h1>Este link é inválido.</h1>", 400);
  }
  const verification = verifyTokenImpl(token, { env });
  if (!verification.ok) {
    const expired = verification.errorCode === "expired_token";
    return htmlPage(
      expired ? "Link expirado" : "Link inválido",
      `<h1>${expired ? "Este link expirou." : "Este link é inválido."}</h1><p>Confira o e-mail mais recente ou ajuste o agendamento diretamente na planilha.</p>`,
      expired ? 410 : 403,
    );
  }

  const review = await getAppointmentReviewImpl(verification.id);
  if (!review) {
    return htmlPage("Revisão não encontrada", "<h1>Revisão não encontrada.</h1>", 404);
  }
  const appointment = await hydrateKnownAppointmentName({
    review,
    appointment: review.appointment || {},
    env,
    fetchImpl,
    updateAppointmentReviewImpl,
  });

  if (request.method === "GET") {
    if (review.status === "approved") {
      return htmlPage(
        "Agendamento confirmado",
        `<h1>Agendamento já confirmado</h1><div class="details">${appointmentDetails(appointment)}</div>`,
      );
    }
    if (review.status === "dismissed") {
      return htmlPage(
        "Revisão encerrada",
        "<h1>Este caso já foi marcado como não sendo um agendamento.</h1>",
      );
    }
    const fields = [
      ["id", token.id],
      ["exp", token.expiresAt],
      ["sig", token.signature],
    ]
      .map(([name, value]) => `<input type="hidden" name="${name}" value="${escapeHtml(value)}">`)
      .join("");
    return htmlPage(
      "Revisar agendamento",
      `<h1>Este é um agendamento?</h1>
       <div class="details">${appointmentDetails(appointment)}</div>
       <form method="post"><div class="actions">${fields}
         <label><input type="checkbox" name="registrationChecked" value="yes" required> Conferi o nome completo e o CPF de quem vai se consultar.</label>
         <button class="confirm" name="action" value="confirm">Confirmar e atualizar agenda</button>
         <button class="dismiss" name="action" value="dismiss" formnovalidate>Não era agendamento</button>
       </div></form>
       <p class="note">A agenda só será alterada após a confirmação acima.</p>`,
    );
  }

  if (token.action === "dismiss") {
    await updateAppointmentReviewImpl(review.id, { status: "dismissed" });
    return htmlPage(
      "Revisão encerrada",
      "<h1>Pronto.</h1><p>Nenhum horário foi bloqueado e nenhuma consulta foi criada.</p>",
    );
  }

  if (review.status === "approved") {
    return htmlPage(
      "Agendamento confirmado",
      `<h1>Agendamento já confirmado</h1><div class="details">${appointmentDetails(appointment)}</div>`,
    );
  }

  if (review.status !== "pending" || token.action !== "confirm" || !token.registrationChecked) {
    return htmlPage("Cadastro pendente",
      "<h1>Confira o nome completo e o CPF antes de confirmar a consulta.</h1><p>A agenda não foi alterada.</p>", 409);
  }
  const reservation = await deliverSheetsAction(
    "reserve_appointment_slot",
    {
      appointment: {
        ...appointment,
        humanConfirmed: true,
      },
    },
    { env, fetchImpl },
  );
  if (!reservation.ok || reservation.responseData?.reserved !== true) {
    return htmlPage(
      "Não foi possível confirmar",
      `<h1>Não foi possível atualizar a agenda.</h1><div class="details">${appointmentDetails(appointment)}</div><p>${escapeHtml(reservationFailureMessage(reservation))}</p>`,
      409,
    );
  }

  await updateAppointmentReviewImpl(review.id, {
    status: "approved",
    approvedAt: new Date().toISOString(),
  });
  const clinician = professionalByKey(appointment.professional);
  const day = String(appointment.scheduledDate || "");
  const time = String(appointment.scheduledTime || "");
  const date = new Date(day + "T12:00:00Z");
  const canConfirm = isAutomatedAppointmentProfessional(appointment.professional) &&
    /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(+date) && date.toISOString().startsWith(day) &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) &&
    Date.parse(day + "T" + time + ":00-03:00") > Date.now() &&
    !reservation.responseData?.duplicate && !reservation.responseData?.roomConflict;
  const draft = canConfirm
    ? "Olá! Sua consulta com " + (clinician.key === "amanda" ? "a " : "o ") + clinician.displayName +
      " está confirmada para " + day.split("-").reverse().join("/") + " às " + time + " (horário de São Paulo)."
    : "";
  await deliverSheetsAction(
    "send_review_alert_email",
    {
      alert: {
        eventId: `${review.id}:approved`,
        patientName: appointment.name,
        patientPhone: appointment.phone,
        messageText: [
          "AGENDAMENTO CONFIRMADO PELO LINK DO E-MAIL",
          `Data: ${appointment.scheduledDate}`,
          `Horário: ${appointment.scheduledTime}`,
          "A consulta foi registrada e a agenda foi atualizada.",
          ...(draft ? ["Conferir data, modalidade e última mensagem. Usar somente se ainda faltar avisar a pessoa.",
            "Sugestão para copiar após conferir:", draft] :
            ["SEM SUGESTÃO PRONTA. Confira a agenda e a conversa antes de responder."]),
        ].join("\n"),
      },
    },
    { env, fetchImpl },
  );

  return htmlPage(
    "Agendamento confirmado",
    `<h1>Agendamento confirmado</h1><div class="details">${appointmentDetails(appointment)}</div><p>A consulta foi registrada e a agenda foi atualizada.</p>`,
  );
}

export default (request) => handleAppointmentReview(request);
