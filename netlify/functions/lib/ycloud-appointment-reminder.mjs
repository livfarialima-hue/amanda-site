import { readYCloudAcceptance } from "./ycloud-message-observability.mjs";
import { fetchWithConversationArchive } from "./conversation-archive-outbox.mjs";

const YCLOUD_MESSAGES_URL =
  "https://api.ycloud.com/v2/whatsapp/messages";
const DEFAULT_TEMPLATE_NAME = "lembrete_consulta_liv_v1";
const DEFAULT_TEMPLATE_LANGUAGE = "pt_BR";
const REQUEST_TIMEOUT_MS = 8_000;
const CLINIC_ADDRESS =
  "R. Pais Leme, 215, cj. 710 — Pinheiros, São Paulo, CEP 05424-150";
const CLINIC_MAPS_URL =
  "https://maps.app.goo.gl/yDFBmbcn5oDpHSM46";

function normalizePhone(value) {
  const compact = String(value || "").replace(/[\s()-]/g, "");

  if (/^\+\d{8,15}$/.test(compact)) return compact;
  if (/^55\d{10,11}$/.test(compact)) return `+${compact}`;

  return null;
}

function limitedText(value, maximumLength) {
  return Array.from(String(value || "").trim())
    .slice(0, maximumLength)
    .join("");
}

export function appointmentReminderPatientName(value) {
  const firstName = limitedText(value, 120)
    .split(/\s+/)[0]
    .replace(/[^A-Za-zÀ-ÖØ-öø-ÿ'’-]/g, "");
  const normalized = firstName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (
    firstName.length < 2 ||
    new Set([
      "nao",
      "informado",
      "paciente",
      "cliente",
      "desconhecido",
    ]).has(normalized)
  ) {
    return "";
  }

  return firstName;
}

export function appointmentReminderLocation(value) {
  const location = String(value || "").trim();

  if (/maps\.google\.com|google\.com\/maps|maps\.app\.goo\.gl/i.test(location)) {
    return location;
  }

  if (/(?:rua|r\.)\s*pais\s+leme\s*,?\s*215/i.test(location)) {
    return `${location}\nGoogle Maps: ${CLINIC_MAPS_URL}`;
  }

  if (
    !location ||
    /cl[ií]nica\s+liv|faria\s+lima/i.test(location)
  ) {
    const clinicLabel = location || "na Clínica LIV Faria Lima";
    return `${clinicLabel}, ${CLINIC_ADDRESS}\nGoogle Maps: ${CLINIC_MAPS_URL}`;
  }

  return location;
}

function externalIdFor(appointmentId, reminderKind) {
  const normalized = `${appointmentId}-${reminderKind}`
    .replace(/[^A-Za-z0-9_-]/g, "-")
    .slice(0, 90);

  return normalized
    ? `liv-appointment-${normalized}`
    : undefined;
}

export function isAppointmentReminderConfigured(
  env = process.env,
  from,
) {
  return Boolean(
    env.YCLOUD_API_KEY &&
      normalizePhone(from || env.WHATSAPP_SENDER_NUMBER) &&
      String(
        env.YCLOUD_APPOINTMENT_REMINDER_TEMPLATE_NAME ||
          DEFAULT_TEMPLATE_NAME,
      ).trim(),
  );
}

export async function sendYCloudAppointmentReminder(
  {
    appointmentId,
    reminderKind,
    patientPhone,
    patientName,
    professional,
    appointmentDate,
    appointmentTime,
    location,
    from: inputFrom,
  },
  { env = process.env, fetchImpl = fetch } = {},
) {
  const apiKey = env.YCLOUD_API_KEY;
  const from = normalizePhone(
    inputFrom || env.WHATSAPP_SENDER_NUMBER,
  );
  const to = normalizePhone(patientPhone);
  const safePatientName = appointmentReminderPatientName(
    patientName,
  );

  if (!apiKey || !from || !to) {
    return {
      status: "skipped",
      httpStatus: null,
      errorCode: "configuration_missing",
    };
  }

  if (!safePatientName) {
    return {
      status: "skipped",
      httpStatus: null,
      errorCode: "invalid_patient_name",
    };
  }

  const parameters = [
    safePatientName,
    limitedText(professional, 120) || "nossa equipe",
    limitedText(appointmentDate, 40),
    limitedText(appointmentTime, 20),
    limitedText(appointmentReminderLocation(location), 180),
  ];

  if (!parameters[2] || !parameters[3]) {
    return {
      status: "skipped",
      httpStatus: null,
      errorCode: "invalid_appointment",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS,
  );

  try {
    const externalId = externalIdFor(
      appointmentId,
      reminderKind,
    );
    const response = await fetchWithConversationArchive(YCLOUD_MESSAGES_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json; charset=utf-8",
        "X-API-Key": apiKey,
      },
      body: JSON.stringify({
        from,
        to,
        type: "template",
        externalId,
        template: {
          name: String(
            env.YCLOUD_APPOINTMENT_REMINDER_TEMPLATE_NAME ||
              DEFAULT_TEMPLATE_NAME,
          ),
          language: {
            code: String(
              env.YCLOUD_APPOINTMENT_REMINDER_TEMPLATE_LANGUAGE ||
                DEFAULT_TEMPLATE_LANGUAGE,
            ),
          },
          components: [
            {
              type: "body",
              parameters: parameters.map((text) => ({
                type: "text",
                text,
              })),
            },
          ],
        },
      }),
      signal: controller.signal,
    }, { env, fetchImpl, source: "appointment_reminder_template", text: `Olá, ${parameters[0]}! Este é um lembrete da sua consulta com ${parameters[1]}, marcada para ${parameters[2]} às ${parameters[3]}, ${parameters[4]}. Se precisar ajustar o horário, responda por aqui.` });

    if (!response.ok) {
      return {
        status: "failed",
        httpStatus: response.status,
        errorCode: "http_error",
      };
    }

    return {
      status: "completed",
      httpStatus: response.status,
      errorCode: "none",
      ...(await readYCloudAcceptance(response, { externalId, to })),
    };
  } catch (error) {
    return {
      status: "failed",
      httpStatus: null,
      errorCode:
        error?.name === "AbortError"
          ? "timeout"
          : "request_failed",
    };
  } finally {
    clearTimeout(timeout);
  }
}
