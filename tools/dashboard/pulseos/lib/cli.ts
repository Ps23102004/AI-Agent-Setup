import { accessSync, constants, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Common install locations beyond $PATH (homebrew, npm globals, tool homes).
const EXTRA_DIRS: string[] = [
  "/opt/homebrew/bin",
  "/usr/local/bin",
  "/usr/bin",
  "/bin",
  join(homedir(), ".local/bin"),
  join(homedir(), ".npm-global/bin"),
  join(homedir(), ".claude/local"),
  join(homedir(), ".codex/bin"),
  join(homedir(), ".bun/bin"),
];

export interface CliResult {
  found: boolean;
  path: string | null;
}

/**
 * Resolve a command to an executable file by scanning $PATH (plus a few
 * common install dirs). This is a *read-only* filesystem lookup — the binary
 * is never executed, so no agent or tool is run.
 */
export function findOnPath(cmd: string): CliResult {
  const pathDirs = (process.env.PATH ?? "").split(":").filter(Boolean);
  const seen = new Set<string>();

  for (const dir of [...pathDirs, ...EXTRA_DIRS]) {
    if (seen.has(dir)) continue;
    seen.add(dir);
    const full = join(dir, cmd);
    try {
      accessSync(full, constants.X_OK);
      return { found: true, path: full };
    } catch {
      // not present / not executable here — keep looking
    }
  }
  return { found: false, path: null };
}

export interface CodexAuthResult {
  exists: boolean;
  mtimeMs: number | null;
}

/**
 * Read-only presence/mtime check for the Codex CLI's auth file. Never reads
 * or logs the file's contents (it may hold a token) — existence and last-write
 * time are enough to distinguish "never logged in" from "logged in, but a
 * live call might still fail on quota/billing," which findOnPath() alone
 * cannot tell apart.
 */
export function checkCodexAuth(): CodexAuthResult {
  const authPath = join(homedir(), ".codex", "auth.json");
  try {
    const stat = statSync(authPath);
    return { exists: true, mtimeMs: stat.mtimeMs };
  } catch {
    return { exists: false, mtimeMs: null };
  }
}
