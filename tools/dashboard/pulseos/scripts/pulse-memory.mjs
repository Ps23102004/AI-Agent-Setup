/**
 * pulse-memory — PulseOS Phase 22: the memory-intelligence CLI.
 *
 * Builds a retrieval index over PulseOS's OWN repo-local knowledge — the
 * `docs/ai-os/pulseos` docs, the recorded council runs, and the local-model
 * invocations — and searches it. A query is embedded with the local
 * `nomic-embed-text` rail; the most relevant memory is surfaced with a
 * citation.
 *
 * It NEVER:
 *   - reads the private Obsidian vault — repo-local sources only;
 *   - indexes a chunk that looks like a secret (`looksLikeSecret` screens all);
 *   - writes a note back anywhere — retrieval output is advisory, cited, and
 *     applied manually by the operator;
 *   - runs a shell command, spawns a process, or writes outside `.pulseos/`.
 *
 * Embeddings use the local Ollama `nomic-embed-text` model. If Ollama is
 * unavailable the index is still built (`embedding: []`) and search falls back
 * to keyword overlap — honestly, never silently.
 *
 * The memory model here MIRRORS lib/pulse/memory.ts; the parity test
 * (pulse-memory.test.ts) fails CI on drift.
 *
 * Usage:
 *   node scripts/pulse-memory.mjs index [--no-embed]
 *   node scripts/pulse-memory.mjs search --query "..." [--top 5]
 *   node scripts/pulse-memory.mjs status
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

export const MEMORY_DIR = resolve(HERE, "..", ".pulseos");
export const MEMORY_INDEX_PATH = join(MEMORY_DIR, "memory-index.jsonl");
const PULSEOS_DOCS_DIR = resolve(HERE, "..", "..", "..", "..", "docs", "ai-os", "pulseos");
const COUNCIL_LOG_PATH = join(MEMORY_DIR, "council-log.jsonl");
const MODEL_LOG_PATH = join(MEMORY_DIR, "model-invocations.jsonl");
const FEEDBACK_LOG_PATH = join(MEMORY_DIR, "feedback-log.jsonl");
const OLLAMA_BASE = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";
const EMBED_MODEL = "nomic-embed-text";
const EMBED_TIMEOUT_MS = 20_000;

/** Mirrors lib/pulse/memory.ts. */
export const MEMORY_SOURCES = ["doc", "council", "feedback"];
export const MEMORY_ITEM_KEYS = ["id", "source", "title", "text", "ref", "embedding", "chars"];
export const CHUNK_CHARS = 700;

const MEMORY_SOURCE_SET = new Set(MEMORY_SOURCES);
const MEMORY_ITEM_KEY_SET = new Set(MEMORY_ITEM_KEYS);

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const SECRET_SHAPES = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/,
  /\b(?:gh[pousr]|github_pat)_[A-Za-z0-9_]{16,}\b/,
  /\bxai-[A-Za-z0-9]{16,}\b/,
  /\bAIza[A-Za-z0-9_-]{20,}\b/,
  /\bBearer\s+[A-Za-z0-9._-]{16,}\b/i,
  /\b[A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL)\s*[=:]\s*\S{8,}/,
];

/** MIRRORS looksLikeSecret. */
export function looksLikeSecret(text) {
  return SECRET_SHAPES.some((re) => re.test(text));
}

/** MIRRORS chunkMarkdown. */
export function chunkMarkdown(text, maxChars = CHUNK_CHARS) {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  const chunks = [];
  let current = "";
  for (const para of paragraphs) {
    if (current.length === 0) {
      current = para;
    } else if (current.length + para.length + 2 <= maxChars) {
      current = `${current}\n\n${para}`;
    } else {
      chunks.push(current);
      current = para;
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

/** MIRRORS cosineSimilarity. */
export function cosineSimilarity(a, b) {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

const STOP_WORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "is", "it", "for", "on", "with", "as", "by", "at",
]);

function tokenize(text) {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
}

/** MIRRORS keywordScore. */
export function keywordScore(query, text) {
  const q = tokenize(query);
  if (q.length === 0) return 0;
  const textTokens = new Set(tokenize(text));
  const hits = q.filter((t) => textTokens.has(t)).length;
  return hits / q.length;
}

/** MIRRORS rankMemory. */
export function rankMemory(query, queryEmbedding, items, topK) {
  const hits = items.map((item) => {
    if (queryEmbedding.length > 0 && item.embedding.length === queryEmbedding.length) {
      return { item, score: cosineSimilarity(queryEmbedding, item.embedding), method: "embedding" };
    }
    return { item, score: keywordScore(query, `${item.title}\n${item.text}`), method: "keyword" };
  });
  return hits
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(0, topK));
}

/** MIRRORS validateMemoryItem. */
export function validateMemoryItem(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["memory item is not an object"] };

  for (const key of Object.keys(raw)) {
    if (!MEMORY_ITEM_KEY_SET.has(key)) errors.push(`${key}: unknown key`);
  }
  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (typeof raw.source !== "string" || !MEMORY_SOURCE_SET.has(raw.source))
    errors.push("source: not doc/council/feedback");
  if (typeof raw.title !== "string" || raw.title.length === 0) errors.push("title: missing");
  if (typeof raw.text !== "string" || raw.text.length === 0) {
    errors.push("text: missing");
  } else if (looksLikeSecret(raw.text)) {
    errors.push("text: looks like it carries a secret — excluded");
  }
  if (typeof raw.ref !== "string" || raw.ref.length === 0) errors.push("ref: missing citation");
  if (!Array.isArray(raw.embedding) || !raw.embedding.every((n) => typeof n === "number"))
    errors.push("embedding: must be a number array");
  if (typeof raw.chars !== "number" || raw.chars < 0) errors.push("chars: not a number");

  return errors.length > 0 ? { valid: false, errors } : { valid: true, item: raw };
}

/** MIRRORS parseMemoryIndex. */
export function parseMemoryIndex(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const v = validateMemoryItem(parsed);
    if (v.valid) out.push(v.item);
  }
  return out;
}

/** MIRRORS summarizeIndex. */
export function summarizeIndex(items) {
  return {
    total: items.length,
    doc: items.filter((i) => i.source === "doc").length,
    council: items.filter((i) => i.source === "council").length,
    feedback: items.filter((i) => i.source === "feedback").length,
    embedded: items.filter((i) => i.embedding.length > 0).length,
  };
}

/** Write the memory index. Path-bounded to `.pulseos/`. Overwrites (rebuild). */
export function writeMemoryIndex(items, indexPath = MEMORY_INDEX_PATH) {
  const target = resolve(indexPath);
  if (target !== resolve(MEMORY_INDEX_PATH) && !target.startsWith(resolve(MEMORY_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ dir`);
  }
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, items.map((i) => JSON.stringify(i)).join("\n") + (items.length ? "\n" : ""), "utf8");
  return items.length;
}

// ── The local nomic embedding call ──────────────────────────────────────────

/** Embed text with the local `nomic-embed-text` model. Returns `[]` on failure. */
export async function embed(text) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EMBED_TIMEOUT_MS);
  try {
    const res = await fetch(`${OLLAMA_BASE}/api/embeddings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: EMBED_MODEL, prompt: text }),
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json.embedding) ? json.embedding : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

// ── Source gathering ────────────────────────────────────────────────────────

/** Gather doc chunks from docs/ai-os/pulseos/*.md — repo-local, no vault. */
function gatherDocs() {
  const out = [];
  if (!existsSync(PULSEOS_DOCS_DIR)) return out;
  for (const file of readdirSync(PULSEOS_DOCS_DIR).filter((f) => f.endsWith(".md")).sort()) {
    let text;
    try {
      text = readFileSync(join(PULSEOS_DOCS_DIR, file), "utf8");
    } catch {
      continue;
    }
    const titleMatch = text.match(/^#\s+(.+)$/m);
    const docTitle = titleMatch ? titleMatch[1].trim() : file;
    chunkMarkdown(text).forEach((chunk, i) => {
      out.push({
        source: "doc",
        title: `${docTitle} (${i + 1})`,
        text: chunk,
        ref: `docs/ai-os/pulseos/${file}`,
      });
    });
  }
  return out;
}

/** Gather council-memory items from the recorded council runs. */
function gatherCouncil() {
  const out = [];
  if (!existsSync(COUNCIL_LOG_PATH)) return out;
  for (const line of readFileSync(COUNCIL_LOG_PATH, "utf8").split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let run;
    try {
      run = JSON.parse(line);
    } catch {
      continue;
    }
    if (!run || typeof run.id !== "string") continue;
    const turns = Array.isArray(run.turns)
      ? run.turns.map((t) => `${t.rail}:${t.verdict}`).join(", ")
      : "";
    out.push({
      source: "council",
      title: `Council run — ${run.kind}: ${run.title}`,
      text: `${run.kind} council run "${run.title}" — status ${run.status}, codex ${run.codexVerdict}. Turns: ${turns}.`,
      ref: `council-log.jsonl#${run.id}`,
    });
  }
  return out;
}

/** Gather feedback-learning items from the recorded model invocations. */
function gatherFeedback() {
  const out = [];
  if (!existsSync(MODEL_LOG_PATH)) return out;
  for (const line of readFileSync(MODEL_LOG_PATH, "utf8").split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let inv;
    try {
      inv = JSON.parse(line);
    } catch {
      continue;
    }
    if (!inv || typeof inv.id !== "string") continue;
    out.push({
      source: "feedback",
      title: `Model feedback — ${inv.rail} (${inv.status})`,
      text: `${inv.rail} (${inv.ollamaModel}) ${inv.status} in ${inv.durationMs}ms — ${inv.note}. Prompt: ${inv.promptSummary}.`,
      ref: `model-invocations.jsonl#${inv.id}`,
    });
  }
  return out;
}

/**
 * Gather council feedback-loop items from the Phase 24 feedback log — the
 * hardened `LocalModelFeedback` records of what a weak local model got wrong on
 * a council run. Lenient: a line that does not parse, or lacks the expected
 * shape, is skipped. The `index` command's secrets guard screens every chunk
 * before it is embedded, so a secret can never enter the index from here.
 */
function gatherCouncilFeedback() {
  const out = [];
  if (!existsSync(FEEDBACK_LOG_PATH)) return out;
  for (const line of readFileSync(FEEDBACK_LOG_PATH, "utf8").split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let fb;
    try {
      fb = JSON.parse(line);
    } catch {
      continue;
    }
    if (!fb || typeof fb.id !== "string" || typeof fb.runId !== "string") continue;
    const weaknesses = Array.isArray(fb.weaknesses) ? fb.weaknesses.join(", ") : "";
    out.push({
      source: "feedback",
      title: `Council feedback — ${fb.rail} on ${fb.taskKind} (${weaknesses})`,
      text:
        `${fb.rail} on a ${fb.taskKind} council run (${fb.runId}) — weaknesses: ${weaknesses}. ` +
        `Issue: ${fb.detail} Better pattern: ${fb.betterPattern || "(none recorded)"}. ` +
        `Retry recommended: ${fb.retryRecommended ? "yes" : "no"} (advisory). Reviewer: ${fb.reviewer}.`,
      ref: `feedback-log.jsonl#${fb.id}`,
    });
  }
  return out;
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

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(
      [
        "pulse-memory — PulseOS Phase 22 memory-intelligence CLI",
        "",
        "  index [--no-embed]              build the retrieval index",
        "  search --query <text> [--top 5] search the index (cited results)",
        "  status                          index stats",
        "",
        "Repo-local sources only — pulseos docs, council runs, model + council feedback.",
        "Embeddings: local nomic-embed-text. No vault dump, no secrets indexed.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (cmd === "index") {
    const noEmbed = flags["no-embed"] === "true" || flags["no-embed"] === true;
    const raw = [
      ...gatherDocs(),
      ...gatherCouncil(),
      ...gatherFeedback(),
      ...gatherCouncilFeedback(),
    ];
    const kept = raw.filter((r) => !looksLikeSecret(r.text));
    const skipped = raw.length - kept.length;
    console.log(`gathered ${raw.length} chunk(s); ${skipped} excluded by the secrets guard`);
    if (!noEmbed) console.log(`embedding with ${EMBED_MODEL} (this may take a moment)…`);

    const items = [];
    let n = 0;
    for (const r of kept) {
      const embedding = noEmbed ? [] : await embed(`${r.title}\n${r.text}`);
      const item = {
        id: `mem:${r.source}:${n++}`,
        source: r.source,
        title: r.title,
        text: r.text,
        ref: r.ref,
        embedding,
        chars: r.text.length,
      };
      const v = validateMemoryItem(item);
      if (v.valid) items.push(v.item);
    }
    const embeddedCount = items.filter((i) => i.embedding.length > 0).length;
    writeMemoryIndex(items);
    const s = summarizeIndex(items);
    console.log(
      `indexed ${s.total} item(s) — ${s.doc} doc, ${s.council} council, ${s.feedback} feedback`,
    );
    console.log(`${embeddedCount} embedded${embeddedCount === 0 && !noEmbed ? " (Ollama unavailable — keyword fallback)" : ""}`);
    console.log(`-> ${MEMORY_INDEX_PATH}`);
    process.exit(0);
  }

  if (cmd === "search") {
    const query = flags.query;
    const topK = flags.top && flags.top !== "true" ? Math.max(1, Number(flags.top)) : 5;
    if (!query || query === "true") {
      console.error('search needs --query "your question"');
      process.exit(2);
    }
    if (!existsSync(MEMORY_INDEX_PATH)) {
      console.error("no memory index — run `pulse-memory index` first");
      process.exit(1);
    }
    const items = parseMemoryIndex(readFileSync(MEMORY_INDEX_PATH, "utf8"));
    const queryEmbedding = await embed(query);
    const hits = rankMemory(query, queryEmbedding, items, topK);
    console.log(`── memory search · "${query}" ────────────────────────────────`);
    console.log(
      `${items.length} indexed · method: ${queryEmbedding.length > 0 ? "embedding" : "keyword fallback"}`,
    );
    console.log("");
    if (hits.length === 0) {
      console.log("no relevant memory found");
    } else {
      for (const h of hits) {
        console.log(`  [${h.score.toFixed(3)} ${h.method}] ${h.item.title}`);
        console.log(`    cite: ${h.item.ref}`);
        console.log(`    ${h.item.text.replace(/\s+/g, " ").slice(0, 160)}…`);
        console.log("");
      }
    }
    console.log("Advisory — cited context, applied manually. PulseOS wrote nothing.");
    process.exit(0);
  }

  if (cmd === "status") {
    if (!existsSync(MEMORY_INDEX_PATH)) {
      console.log("no memory index — run `pulse-memory index`");
      process.exit(0);
    }
    const s = summarizeIndex(parseMemoryIndex(readFileSync(MEMORY_INDEX_PATH, "utf8")));
    console.log("── memory index status ───────────────────────────────────────");
    console.log(`  total:    ${s.total}`);
    console.log(`  doc:      ${s.doc}`);
    console.log(`  council:  ${s.council}`);
    console.log(`  feedback: ${s.feedback}`);
    console.log(`  embedded: ${s.embedded}${s.embedded < s.total ? " (rest keyword-only)" : ""}`);
    process.exit(0);
  }

  console.error(`unknown command: ${cmd} (try: index | search | status)`);
  process.exit(2);
}

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  main();
}
