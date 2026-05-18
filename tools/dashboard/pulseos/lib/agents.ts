import type { AgentKind } from "./types";

/** Static registry of the agents/tools PulseOS tracks. */
export interface AgentDef {
  id: string;
  label: string;
  role: string;
  kind: AgentKind;
  /** Binary name to detect on PATH (read-only lookup, never executed). */
  cli?: string;
  /** Key into config.services whose `healthCheck` URL should be probed. */
  httpProbe?: string;
  /** Special filesystem detection performed for this agent. */
  fsCheck?: "obsidian-vault" | "ruflo-folder";
  /**
   * Env var holding this provider's API key. Only the *presence* of the var is
   * checked (server-side) — the value is never read into the payload, logged,
   * or sent to the browser. A web provider shows "configured" iff this is set.
   */
  apiKeyEnv?: string;
}

export const AGENTS: AgentDef[] = [
  { id: "claude",    label: "Claude",    role: "Operator · Coder · Executor", kind: "provider", cli: "claude" },
  { id: "codex",     label: "Codex",     role: "Planner · Reviewer",          kind: "provider", cli: "codex" },
  { id: "openai",    label: "OpenAI",    role: "Web Strategy · Synthesis",    kind: "provider", apiKeyEnv: "OPENAI_API_KEY" },
  { id: "gemini",    label: "Gemini",    role: "Deep Research · Large Context", kind: "provider", apiKeyEnv: "GEMINI_API_KEY" },
  { id: "grok",      label: "Grok",      role: "Critic · Trend Research",     kind: "provider", apiKeyEnv: "XAI_API_KEY" },
  { id: "local-llm", label: "Local LLM", role: "Private · Offline (Ollama)",  kind: "service", cli: "ollama", httpProbe: "ollama" },
  { id: "gitnexus",  label: "GitNexus",  role: "Repo Graph · Impact",         kind: "tool", cli: "gitnexus" },
  { id: "obsidian",  label: "Obsidian",  role: "Long-term Memory",            kind: "tool", fsCheck: "obsidian-vault" },
  { id: "openclaw",  label: "OpenClaw",  role: "Local Gateway",               kind: "service", cli: "openclaw" },
  { id: "ruflo",     label: "RuFlo",     role: "Execution Swarm",             kind: "tool", fsCheck: "ruflo-folder" },
];
