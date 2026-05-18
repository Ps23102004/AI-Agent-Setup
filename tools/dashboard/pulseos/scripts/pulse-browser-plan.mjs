/**
 * pulse-browser-plan — PulseOS Phase 21: the browser-planning CLI.
 *
 * Records a `BrowserPlan` — a proposal to do ONE read-only thing in a browser.
 * It is PLANNING ONLY: it opens no browser, drives no Autobrowse, and executes
 * nothing. Operator-invoked.
 *
 * It NEVER:
 *   - opens a browser, navigates, or runs a browser driver / Playwright;
 *   - records a plan whose `proposedAction` is a mutating / auth / payment
 *     action — those are not valid `proposedAction` values;
 *   - records a non-`http`/`https` URL;
 *   - sets `approvalStatus` to anything but `unreviewed` — approval is a
 *     separate, manual human decision;
 *   - writes any file outside `.pulseos/`.
 *
 * The plan model here MIRRORS lib/pulse/browser-plan.ts; the parity test
 * (pulse-browser-plan.test.ts) fails CI on drift.
 *
 * Usage:
 *   node scripts/pulse-browser-plan.mjs actions
 *   node scripts/pulse-browser-plan.mjs record --task t --intent "..." \
 *        --url https://... --action read-page [--risk low] [--rationale "..."]
 *   node scripts/pulse-browser-plan.mjs list
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

export const PLAN_DIR = resolve(HERE, "..", ".pulseos");
export const PLAN_LOG_PATH = join(PLAN_DIR, "browser-plans.jsonl");

/** Mirrors lib/pulse/browser-plan.ts. */
export const BROWSER_ACTION_KINDS = ["navigate", "read-page", "screenshot", "extract-text"];
export const FORBIDDEN_BROWSER_ACTIONS = [
  "login",
  "signin",
  "sign-in",
  "submit",
  "purchase",
  "buy",
  "checkout",
  "pay",
  "payment",
  "order",
  "fill-form",
  "fill",
  "type",
  "click",
  "delete",
  "upload",
  "download",
  "post",
  "transfer",
];
export const PLAN_RISKS = ["low", "medium", "high"];
export const PLAN_APPROVAL_STATUSES = ["unreviewed", "approved", "rejected"];
export const BROWSER_PLAN_KEYS = [
  "id",
  "taskId",
  "intent",
  "targetUrl",
  "proposedAction",
  "risk",
  "rationale",
  "approvalStatus",
  "createdAt",
];
export const FORBIDDEN_PLAN_KEYS = [
  "command",
  "cmd",
  "exec",
  "run",
  "shell",
  "spawn",
  "eval",
  "script",
  "dispatch",
  "execute",
  "navigateto",
  "credentials",
  "token",
  "secret",
  "apikey",
  "api_key",
  "password",
  ...FORBIDDEN_BROWSER_ACTIONS,
];

const BROWSER_ACTION_KIND_SET = new Set(BROWSER_ACTION_KINDS);
const FORBIDDEN_BROWSER_ACTION_SET = new Set(FORBIDDEN_BROWSER_ACTIONS);
const FORBIDDEN_PLAN_KEY_SET = new Set(FORBIDDEN_PLAN_KEYS.map((k) => k.toLowerCase()));
const BROWSER_PLAN_KEY_SET = new Set(BROWSER_PLAN_KEYS);
const PLAN_RISK_SET = new Set(PLAN_RISKS);
const PLAN_APPROVAL_SET = new Set(PLAN_APPROVAL_STATUSES);

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** MIRRORS isSafeHttpUrl. */
export function isSafeHttpUrl(url) {
  if (!/^https?:\/\//i.test(url)) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const SENSITIVE_URL_HINTS = [
  "login",
  "signin",
  "sign-in",
  "checkout",
  "payment",
  "billing",
  "account",
  "admin",
  "password",
  "oauth",
];

/** MIRRORS flagUrlConcern. */
export function flagUrlConcern(url) {
  const lower = url.toLowerCase();
  const hit = SENSITIVE_URL_HINTS.find((h) => lower.includes(h));
  return hit
    ? {
        sensitive: true,
        note: `URL mentions "${hit}" — a sensitive surface; a read-only plan still applies, but review carefully`,
      }
    : { sensitive: false, note: "no sensitive-surface hints in the URL" };
}

/** MIRRORS validateBrowserPlan. */
export function validateBrowserPlan(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["browser plan is not an object"] };

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_PLAN_KEY_SET.has(lower)) errors.push(`${key}: imperative/mutating/secret key forbidden`);
    else if (!BROWSER_PLAN_KEY_SET.has(key)) errors.push(`${key}: unknown key`);
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) errors.push("taskId: missing");
  if (typeof raw.intent !== "string" || raw.intent.length === 0) errors.push("intent: missing");
  if (typeof raw.targetUrl !== "string" || !isSafeHttpUrl(raw.targetUrl))
    errors.push("targetUrl: not a plain http/https URL");
  if (typeof raw.proposedAction !== "string") {
    errors.push("proposedAction: missing");
  } else if (FORBIDDEN_BROWSER_ACTION_SET.has(raw.proposedAction.toLowerCase())) {
    errors.push(`proposedAction: "${raw.proposedAction}" is a mutating/auth/payment action — forbidden`);
  } else if (!BROWSER_ACTION_KIND_SET.has(raw.proposedAction)) {
    errors.push("proposedAction: not one of the 4 read-only kinds");
  }
  if (typeof raw.risk !== "string" || !PLAN_RISK_SET.has(raw.risk)) errors.push("risk: invalid");
  if (typeof raw.rationale !== "string" || raw.rationale.length === 0)
    errors.push("rationale: missing");
  if (typeof raw.approvalStatus !== "string" || !PLAN_APPROVAL_SET.has(raw.approvalStatus))
    errors.push("approvalStatus: invalid");
  if (typeof raw.createdAt !== "string" || Number.isNaN(Date.parse(raw.createdAt)))
    errors.push("createdAt: not an ISO-8601 timestamp");

  return errors.length > 0 ? { valid: false, errors } : { valid: true, plan: raw };
}

/** MIRRORS parseBrowserPlanLog. */
export function parseBrowserPlanLog(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const v = validateBrowserPlan(parsed);
    if (v.valid) out.push(v.plan);
  }
  return out;
}

/** Append one plan. Path-bounded to `.pulseos/`. */
export function appendBrowserPlan(plan, logPath = PLAN_LOG_PATH) {
  const target = resolve(logPath);
  if (target !== resolve(PLAN_LOG_PATH) && !target.startsWith(resolve(PLAN_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ dir`);
  }
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(plan)}\n`, "utf8");
  return plan;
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

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(
      [
        "pulse-browser-plan — PulseOS Phase 21 browser-planning CLI",
        "",
        "  actions                         list the 4 read-only action kinds",
        "  record --task <id> --intent <t> --url <https-url> --action <kind>",
        "         [--risk low|medium|high] [--rationale <text>]",
        "  list                            print recorded browser plans",
        "",
        `actions: ${BROWSER_ACTION_KINDS.join(" | ")}`,
        "Planning only — opens no browser, executes nothing. Plans are unreviewed.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (cmd === "actions") {
    console.log("── read-only browser action kinds ────────────────────────────");
    for (const k of BROWSER_ACTION_KINDS) console.log(`  ${k}`);
    console.log("");
    console.log("Mutating / auth / payment actions are not plannable — login,");
    console.log("submit, purchase, fill-form, click, delete, … are all forbidden.");
    process.exit(0);
  }

  if (cmd === "record") {
    const taskId = flags.task;
    const intent = flags.intent;
    const url = flags.url;
    const action = flags.action;
    const risk = flags.risk && flags.risk !== "true" ? flags.risk : "low";
    const rationale =
      flags.rationale && flags.rationale !== "true"
        ? flags.rationale
        : "a single read-only browser action — no auth, no form, no payment";

    const missing = [];
    if (!taskId || taskId === "true") missing.push("--task");
    if (!intent || intent === "true") missing.push("--intent");
    if (!url || url === "true") missing.push("--url");
    if (!action || action === "true") missing.push("--action");
    if (missing.length > 0) {
      console.error(`record needs: ${missing.join(", ")}`);
      process.exit(2);
    }

    const plan = {
      id: `plan:${Date.now()}`,
      taskId,
      intent,
      targetUrl: url,
      proposedAction: action,
      risk,
      rationale,
      approvalStatus: "unreviewed",
      createdAt: new Date().toISOString(),
    };
    const validation = validateBrowserPlan(plan);
    if (!validation.valid) {
      console.error("invalid BrowserPlan — not recorded:");
      for (const e of validation.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    appendBrowserPlan(validation.plan);
    const concern = flagUrlConcern(url);
    console.log(`recorded browser plan ${plan.id} (${action}, ${risk}, unreviewed)`);
    console.log(`  url: ${url}`);
    if (concern.sensitive) console.log(`  ⚠ ${concern.note}`);
    console.log(`  -> ${PLAN_LOG_PATH}`);
    console.log("planning only — PulseOS opened no browser and executed nothing.");
    process.exit(0);
  }

  if (cmd === "list") {
    if (!existsSync(PLAN_LOG_PATH)) {
      console.log("browser-plans log is empty");
      process.exit(0);
    }
    const plans = parseBrowserPlanLog(readFileSync(PLAN_LOG_PATH, "utf8"));
    if (plans.length === 0) {
      console.log("browser-plans log has no valid plans");
      process.exit(0);
    }
    for (const p of plans) {
      console.log(`  [${p.approvalStatus}] ${p.id} · ${p.proposedAction} · risk:${p.risk}`);
      console.log(`      ${p.intent}`);
      console.log(`      ${p.targetUrl}`);
    }
    process.exit(0);
  }

  console.error(`unknown command: ${cmd} (try: actions | record | list)`);
  process.exit(2);
}
