import { homedir } from "node:os";
import { resolve } from "node:path";

/** Expand a leading ~ to the user's home directory. */
export function expandHome(p: string): string {
  if (p === "~") return homedir();
  if (p.startsWith("~/")) return resolve(homedir(), p.slice(2));
  return p;
}

/** Resolve a path relative to the PulseCore app directory (process.cwd()). */
export function fromAppDir(p: string): string {
  return resolve(process.cwd(), expandHome(p));
}

/** The AI-Agent-Setup repo root — three levels up from tools/dashboard/pulse-core. */
export function repoRoot(): string {
  return resolve(process.cwd(), "../../..");
}
