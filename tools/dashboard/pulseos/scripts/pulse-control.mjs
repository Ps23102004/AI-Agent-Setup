/**
 * pulse-control — PulseOS Phase 19: the controlled-action runner.
 *
 * Runs ONE of the 5 allowlisted, non-destructive controlled actions — and only
 * when every gate clears. Operator-invoked only.
 *
 * The runner uses `execFile` with a FIXED `argv` from the allowlist. There is
 * NO shell (`shell: true` is never passed), NO command string from input, and
 * NO way to run anything off the allowlist. A real run additionally needs:
 *   - the kill switch clear (`.pulseos/KILL` absent),
 *   - a valid, active `ApprovalGrant` (Phase 18) whose `requestedAction`
 *     matches the action and whose ledger chain is intact,
 *   - the explicit `--execute` flag.
 * Every attempt — dry-run, completed, rejected, blocked, killed — is appended
 * to `.pulseos/control-log.jsonl`.
 *
 * It NEVER: runs an arbitrary command, opens a shell, pushes git, deletes
 * anything, or writes outside `.pulseos/` (beyond the allowlisted commands'
 * own regenerable artefacts).
 *
 * The allowlist + gate here MIRROR lib/pulse/controlled-actions.ts; the parity
 * test (pulse-control.test.ts) fails CI on drift.
 *
 * Usage:
 *   node scripts/pulse-control.mjs list
 *   node scripts/pulse-control.mjs run --action git-status [--grant <id>] [--execute]
 *   node scripts/pulse-control.mjs kill | resume | status
 */

import { execFile } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { parseGrantLedger, verifyGrantChain } from "./pulse-approval-grant.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

export const PKG_ROOT = resolve(HERE, "..");
export const CONTROL_DIR = join(PKG_ROOT, ".pulseos");
export const CONTROL_LOG_PATH = join(CONTROL_DIR, "control-log.jsonl");
export const KILL_SWITCH_PATH = join(CONTROL_DIR, "KILL");
export const GRANT_LOG_PATH = join(CONTROL_DIR, "approval-grants.jsonl");

/** Per-action wall-clock ceiling for a real run (ms). */
const RUN_TIMEOUT_MS = 240_000;
/** Output summary cap (chars). */
const OUTPUT_SUMMARY_MAX = 500;

/** Mirrors CONTROLLED_ACTION_IDS in lib/pulse/controlled-actions.ts. */
export const CONTROLLED_ACTION_IDS = [
  "git-status",
  "npm-test",
  "npm-build",
  "gitnexus-analyze",
  "pulse-emit",
];

/** Mirrors CONTROLLED_ACTIONS in lib/pulse/controlled-actions.ts. */
export const CONTROLLED_ACTIONS = {
  "git-status": {
    id: "git-status",
    label: "git status",
    command: "git",
    args: ["status", "--short", "--branch"],
    destructive: false,
    reversible: true,
    description: "Report the working-tree status — a pure read.",
    rollbackNote: "Read-only — nothing to roll back.",
  },
  "npm-test": {
    id: "npm-test",
    label: "npm test",
    command: "npm",
    args: ["test", "--silent"],
    destructive: false,
    reversible: true,
    description: "Run the PulseOS test suite (vitest).",
    rollbackNote: "No persistent change — vitest writes no artefact.",
  },
  "npm-build": {
    id: "npm-build",
    label: "npm run build",
    command: "npm",
    args: ["run", "build", "--silent"],
    destructive: false,
    reversible: true,
    description: "Build the PulseOS dashboard (writes .next/).",
    rollbackNote: ".next/ is a regenerable build artefact — rebuild to restore.",
  },
  "gitnexus-analyze": {
    id: "gitnexus-analyze",
    label: "npx gitnexus analyze",
    command: "npx",
    args: ["gitnexus", "analyze"],
    destructive: false,
    reversible: true,
    description: "Re-index the repo with GitNexus (writes .gitnexus/).",
    rollbackNote: ".gitnexus/ is a regenerable index — re-analyze to restore.",
  },
  "pulse-emit": {
    id: "pulse-emit",
    label: "pulse event emit (usage)",
    command: "node",
    args: ["scripts/pulse-emit.mjs", "--help"],
    destructive: false,
    reversible: true,
    description: "Invoke the pulse-emit CLI in its usage mode — emits nothing.",
    rollbackNote: "Usage mode appends nothing — nothing to roll back.",
  },
};

/** Mirrors CONTROL_STATUSES / CONTROL_RESULT_KEYS / FORBIDDEN_CONTROL_KEYS. */
export const CONTROL_STATUSES = ["dry-run", "completed", "rejected", "blocked", "killed"];
export const CONTROL_RESULT_KEYS = [
  "id",
  "actionId",
  "commandLine",
  "status",
  "exitCode",
  "outputSummary",
  "grantId",
  "detail",
  "durationMs",
  "ranAt",
];
export const FORBIDDEN_CONTROL_KEYS = [
  "command",
  "cmd",
  "shell",
  "exec",
  "spawn",
  "eval",
  "argv",
  "script",
  "env",
  "dispatch",
  "callback",
  "webhook",
  "token",
  "secret",
  "apikey",
  "api_key",
  "credential",
  "password",
];

const CONTROLLED_ACTION_ID_SET = new Set(CONTROLLED_ACTION_IDS);
const FORBIDDEN_CONTROL_KEY_SET = new Set(FORBIDDEN_CONTROL_KEYS);
const CONTROL_RESULT_KEY_SET = new Set(CONTROL_RESULT_KEYS);
const CONTROL_STATUS_SET = new Set(CONTROL_STATUSES);

/** MIRRORS isControlledAction. */
export function isControlledAction(id) {
  return CONTROLLED_ACTION_ID_SET.has(id);
}

/** MIRRORS resolveControlledAction. */
export function resolveControlledAction(id) {
  return isControlledAction(id) ? CONTROLLED_ACTIONS[id] : null;
}

/** MIRRORS isGrantActive (lib/pulse/approval-bridge.ts). */
function isGrantActive(grant, nowIso) {
  return Date.parse(nowIso) < Date.parse(grant.expiresAt);
}

/** MIRRORS evaluateActionGate. */
export function evaluateActionGate(input) {
  const { actionId, killSwitchEngaged, execute, grant, nowIso } = input;
  if (!isControlledAction(actionId)) {
    return {
      allowed: false,
      mode: "dry-run",
      reason: `"${actionId}" is not in the controlled-action allowlist — no arbitrary command runs`,
    };
  }
  if (killSwitchEngaged) {
    return {
      allowed: false,
      mode: "dry-run",
      reason: "kill switch is engaged — all controlled actions are blocked",
    };
  }
  if (!execute) {
    return {
      allowed: false,
      mode: "dry-run",
      reason: "dry-run — `--execute` was not requested; the command was previewed, not run",
    };
  }
  if (grant === null || grant === undefined) {
    return {
      allowed: false,
      mode: "dry-run",
      reason: "no approval grant — a real run needs a valid, active ApprovalGrant",
    };
  }
  if (grant.requestedAction !== actionId) {
    return {
      allowed: false,
      mode: "dry-run",
      reason: `grant authorises "${grant.requestedAction}", not "${actionId}" — mismatch`,
    };
  }
  if (!isGrantActive(grant, nowIso)) {
    return {
      allowed: false,
      mode: "dry-run",
      reason: `grant ${grant.id} has expired — a real run needs an active grant`,
    };
  }
  return {
    allowed: true,
    mode: "execute",
    reason: `authorised — allowlisted, kill switch clear, grant ${grant.id} active`,
  };
}

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** MIRRORS validateControlledActionResult. */
export function validateControlledActionResult(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["controlled-action result is not an object"] };

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_CONTROL_KEY_SET.has(lower)) errors.push(`${key}: imperative/command/secret key forbidden`);
    else if (!CONTROL_RESULT_KEY_SET.has(key)) errors.push(`${key}: unknown key`);
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (typeof raw.actionId !== "string" || !CONTROLLED_ACTION_ID_SET.has(raw.actionId))
    errors.push("actionId: not allowlisted");
  if (typeof raw.commandLine !== "string" || raw.commandLine.length === 0)
    errors.push("commandLine: missing");
  if (typeof raw.status !== "string" || !CONTROL_STATUS_SET.has(raw.status))
    errors.push("status: not a known status");
  if (raw.exitCode !== null && (typeof raw.exitCode !== "number" || !Number.isInteger(raw.exitCode)))
    errors.push("exitCode: must be an integer or null");
  if (typeof raw.outputSummary !== "string") errors.push("outputSummary: missing");
  if (raw.grantId !== null && (typeof raw.grantId !== "string" || raw.grantId.length === 0))
    errors.push("grantId: must be a non-empty string or null");
  if (typeof raw.detail !== "string") errors.push("detail: missing");
  if (typeof raw.durationMs !== "number" || raw.durationMs < 0)
    errors.push("durationMs: not a non-negative number");
  if (typeof raw.ranAt !== "string" || Number.isNaN(Date.parse(raw.ranAt)))
    errors.push("ranAt: not an ISO-8601 timestamp");

  return errors.length > 0 ? { valid: false, errors } : { valid: true, result: raw };
}

/** MIRRORS parseControlLog. */
export function parseControlLog(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const v = validateControlledActionResult(parsed);
    if (v.valid) out.push(v.result);
  }
  return out;
}

/** Append one result. Path-bounded to `.pulseos/`. */
export function appendControlResult(result, logPath = CONTROL_LOG_PATH) {
  const target = resolve(logPath);
  if (target !== resolve(CONTROL_LOG_PATH) && !target.startsWith(resolve(CONTROL_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ dir`);
  }
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(result)}\n`, "utf8");
  return result;
}

/** Whether the kill switch is engaged (`.pulseos/KILL` exists). */
export function isKillSwitchEngaged() {
  return existsSync(KILL_SWITCH_PATH);
}

// ── The real (allowlisted, shell-free) command run ──────────────────────────

/**
 * Run a fixed allowlisted command via `execFile` — NO shell. Returns
 * `{ status, exitCode, durationMs, output, detail }`; it never throws.
 */
function runCommand(spec) {
  return new Promise((resolveRun) => {
    const start = Date.now();
    execFile(
      spec.command,
      spec.args,
      { cwd: PKG_ROOT, timeout: RUN_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024, shell: false },
      (err, stdout, stderr) => {
        const durationMs = Date.now() - start;
        const output = `${stdout ?? ""}${stderr ?? ""}`.trim();
        if (err && err.killed) {
          resolveRun({
            status: "killed",
            exitCode: null,
            durationMs,
            output,
            detail: `terminated at the ${RUN_TIMEOUT_MS}ms timeout`,
          });
        } else if (err) {
          resolveRun({
            status: "completed",
            exitCode: typeof err.code === "number" ? err.code : 1,
            durationMs,
            output,
            detail: `command exited with code ${err.code}`,
          });
        } else {
          resolveRun({
            status: "completed",
            exitCode: 0,
            durationMs,
            output,
            detail: "command completed (exit 0)",
          });
        }
      },
    );
  });
}

function summarizeOutput(text) {
  const oneLine = text.replace(/\s+/g, " ").trim();
  return oneLine.length <= OUTPUT_SUMMARY_MAX ? oneLine : `${oneLine.slice(0, OUTPUT_SUMMARY_MAX)}…`;
}

function loadGrant(grantId) {
  if (!grantId || !existsSync(GRANT_LOG_PATH)) return { grant: null, chainOk: true };
  const grants = parseGrantLedger(readFileSync(GRANT_LOG_PATH, "utf8"));
  const chain = verifyGrantChain(grants);
  const grant = grants.find((g) => g.id === grantId) ?? null;
  return { grant, chainOk: chain.intact };
}

// ── CLI ─────────────────────────────────────────────────────────────────────

function parseFlags(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      const key = argv[i].slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[(i += 1)] : "true";
      flags[key] = val;
    }
  }
  return flags;
}

function recordAndExit(result, exitCode) {
  const v = validateControlledActionResult(result);
  if (!v.valid) {
    console.error("internal error — built an invalid result:");
    for (const e of v.errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  appendControlResult(v.result);
  console.log(`[${result.status}] ${result.actionId} — ${result.detail}`);
  console.log(`recorded ${result.id} -> ${CONTROL_LOG_PATH}`);
  process.exit(exitCode);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(
      [
        "pulse-control — PulseOS Phase 19 controlled-action runner",
        "",
        "  list                            print the allowlist + kill-switch state",
        "  run --action <id> [--grant <id>] [--execute]",
        "  kill | resume | status          control / show the kill switch",
        "",
        `actions: ${CONTROLLED_ACTION_IDS.join(" | ")}`,
        "Allowlist only, no shell. A real run needs --execute + an active grant",
        "+ the kill switch clear. Every attempt is audited.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (cmd === "list") {
    console.log("── controlled-action allowlist ───────────────────────────────");
    for (const id of CONTROLLED_ACTION_IDS) {
      const s = CONTROLLED_ACTIONS[id];
      console.log(`  ${id.padEnd(18)} ${s.command} ${s.args.join(" ")}`);
      console.log(`  ${" ".repeat(18)} ${s.description}`);
    }
    console.log("");
    console.log(`kill switch: ${isKillSwitchEngaged() ? "ENGAGED — actions blocked" : "clear"}`);
    process.exit(0);
  }

  if (cmd === "kill") {
    mkdirSync(CONTROL_DIR, { recursive: true });
    writeFileSync(KILL_SWITCH_PATH, `engaged ${new Date().toISOString()}\n`, "utf8");
    console.log("kill switch ENGAGED — all controlled actions are now blocked.");
    process.exit(0);
  }

  if (cmd === "resume") {
    if (existsSync(KILL_SWITCH_PATH)) rmSync(KILL_SWITCH_PATH);
    console.log("kill switch cleared — controlled actions may run again (still gated).");
    process.exit(0);
  }

  if (cmd === "status") {
    console.log(`kill switch: ${isKillSwitchEngaged() ? "ENGAGED" : "clear"}`);
    process.exit(0);
  }

  if (cmd === "run") {
    const actionId = flags.action;
    const grantId = flags.grant && flags.grant !== "true" ? flags.grant : null;
    const execute = flags.execute === "true" || flags.execute === true;
    const nowIso = new Date().toISOString();
    const id = `ctl:${Date.now()}`;

    if (!actionId || actionId === "true") {
      console.error(`run needs --action <one of: ${CONTROLLED_ACTION_IDS.join(", ")}>`);
      process.exit(2);
    }
    const spec = resolveControlledAction(actionId);
    const commandLine = spec ? `${spec.command} ${spec.args.join(" ")}` : `(unknown action ${actionId})`;

    const { grant, chainOk } = loadGrant(grantId);
    if (grantId && !chainOk) {
      recordAndExit(
        {
          id,
          actionId: isControlledAction(actionId) ? actionId : "git-status",
          commandLine,
          status: "rejected",
          exitCode: null,
          outputSummary: "",
          grantId,
          detail: "grant ledger hash chain is broken — refusing to trust the grant",
          durationMs: 0,
          ranAt: nowIso,
        },
        1,
      );
    }

    const gate = evaluateActionGate({
      actionId,
      killSwitchEngaged: isKillSwitchEngaged(),
      execute,
      grant,
      nowIso,
    });

    if (!gate.allowed) {
      // dry-run (execute not requested) vs rejected/blocked.
      const killed = isKillSwitchEngaged();
      const status = !execute && isControlledAction(actionId) ? "dry-run" : killed ? "blocked" : "rejected";
      recordAndExit(
        {
          id,
          actionId: isControlledAction(actionId) ? actionId : "git-status",
          commandLine,
          status,
          exitCode: null,
          outputSummary: status === "dry-run" ? `would run: ${commandLine}` : "",
          grantId,
          detail: gate.reason,
          durationMs: 0,
          ranAt: nowIso,
        },
        status === "dry-run" ? 0 : 1,
      );
      return;
    }

    // Authorised — run the fixed allowlisted command (no shell).
    console.log(`running [${actionId}]: ${commandLine}`);
    const outcome = await runCommand(spec);
    recordAndExit(
      {
        id,
        actionId,
        commandLine,
        status: outcome.status,
        exitCode: outcome.exitCode,
        outputSummary: summarizeOutput(outcome.output),
        grantId,
        detail: outcome.detail,
        durationMs: outcome.durationMs,
        ranAt: nowIso,
      },
      outcome.status === "completed" && outcome.exitCode === 0 ? 0 : 1,
    );
    return;
  }

  console.error(`unknown command: ${cmd} (try: list | run | kill | resume | status)`);
  process.exit(2);
}

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  main();
}
