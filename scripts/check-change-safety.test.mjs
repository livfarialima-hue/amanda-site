import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  collectChangedFiles,
  validateAppointmentReminderContract,
  validateChangeSafety,
} from "./check-change-safety.mjs";

const PROJECT_ROOT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "..",
);

test("active candidate declares exactly every local change", () => {
  const result = validateChangeSafety({ root: PROJECT_ROOT });

  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.ok(
    result.checks.some((item) => item.code === "CHANGE_SCOPE_EXACT"),
  );
  assert.ok(
    result.checks.some(
      (item) => item.code === "REMINDER_CONTRACT_ALIGNED",
    ),
  );
});

test("an undeclared file blocks the candidate", () => {
  const change = JSON.parse(
    readFileSync(
      join(PROJECT_ROOT, "ops/CHANGE-CANDIDATE.json"),
      "utf8",
    ),
  );
  const changedFiles = collectChangedFiles(
    PROJECT_ROOT,
    change.baseCommit,
  );
  const result = validateChangeSafety({
    root: PROJECT_ROOT,
    checkGit: false,
    changedFiles: [...changedFiles, "arquivo-nao-declarado.txt"],
  });

  assert.equal(result.ok, false);
  assert.ok(
    result.errors.some(
      (item) => item.code === "CHANGE_SCOPE_DIVERGENCE",
    ),
  );
});

test("release mode remains blocked without explicit publication authorization", () => {
  const change = JSON.parse(
    readFileSync(
      join(PROJECT_ROOT, "ops/CHANGE-CANDIDATE.json"),
      "utf8",
    ),
  );
  const result = validateChangeSafety({
    root: PROJECT_ROOT,
    release: true,
    checkGit: false,
    changedFiles: collectChangedFiles(PROJECT_ROOT, change.baseCommit),
  });

  assert.equal(result.ok, false);
  assert.ok(
    result.errors.some(
      (item) => item.code === "CHANGE_PUBLICATION_NOT_AUTHORIZED",
    ),
  );
});

test("o preflight distingue a versão conjunta de uma branch histórica ou HEAD solto", () => {
  const root = mkdtempSync(join(tmpdir(), "preflight-origem-"));
  const git = (...args) => execFileSync("git", args, { cwd: root, windowsHide: true, stdio: "pipe" });
  git("init", "--initial-branch=reestruturacao-site");
  git("-c", "user.name=Teste", "-c", "user.email=teste@localhost", "commit", "--allow-empty", "-m", "base");
  for (const file of ["ops/CHANGE-CANDIDATE.json", "ops/IMPACT-REGISTRY.json"]) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    cpSync(join(PROJECT_ROOT, file), join(root, file));
  }
  const wrongBranch = () => validateChangeSafety({ root, release: true, checkGit: false, changedFiles: [] })
    .errors.some(item => item.code === "CHANGE_RELEASE_BRANCH_MISMATCH");
  assert.equal(wrongBranch(), false);
  git("switch", "-c", "historico");
  assert.equal(wrongBranch(), true);
  git("switch", "--detach");
  assert.equal(wrongBranch(), true);
});

test("cross-consumer drift in the care agenda is detected", () => {
  const root = mkdtempSync(join(tmpdir(), "liv-change-safety-"));
  const paths = [
    "apps-script/clinica-liv-leads/LembretesConsultas.gs",
    "apps-script/clinica-liv-leads/AgendaCuidados.gs",
    "netlify/functions/appointment-reminder.mjs",
    "netlify/functions/lib/ycloud-appointment-reminder.mjs",
  ];

  for (const path of paths) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    cpSync(join(PROJECT_ROOT, path), join(root, path));
  }

  const agendaPath = join(
    root,
    "apps-script/clinica-liv-leads/AgendaCuidados.gs",
  );
  const agenda = readFileSync(agendaPath, "utf8").replace(
    "principal: horarioAlvoLembretePrincipalConsulta_(consulta)",
    'principal: new Date("2026-09-01T16:30:00-03:00"),\n    confirmacao: new Date("2026-09-01T16:30:00-03:00")',
  );
  writeFileSync(agendaPath, agenda);

  const errors = validateAppointmentReminderContract(root);

  assert.ok(
    errors.some(
      (item) => item.code === "REMINDER_PLANNER_DIVERGENCE",
    ),
  );
});

test("restoring the fixed 10am cadence blocks publication", () => {
  const root = mkdtempSync(join(tmpdir(), "liv-reminder-cadence-"));
  for (const path of [
    "apps-script/clinica-liv-leads/LembretesConsultas.gs",
    "apps-script/clinica-liv-leads/AgendaCuidados.gs",
    "netlify/functions/appointment-reminder.mjs",
    "netlify/functions/lib/ycloud-appointment-reminder.mjs",
  ]) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    cpSync(join(PROJECT_ROOT, path), join(root, path));
  }
  const owner = join(root, "apps-script/clinica-liv-leads/LembretesConsultas.gs");
  writeFileSync(owner, readFileSync(owner, "utf8").replace(
    "singleReminderHoursBefore: 24,",
    'singleReminderDaysBefore: 1,\n  singleReminderTime: "10:00",',
  ));
  assert.ok(validateAppointmentReminderContract(root).some(
    (item) => item.code === "REMINDER_OWNER_CADENCE_INVALID",
  ));
});
