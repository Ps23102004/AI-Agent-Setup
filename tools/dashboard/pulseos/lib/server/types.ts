// Server-side snapshot types produced by the orchestration collectors.
// These never leave the server verbatim — routes summarize them into
// AgentStatus.checks for the client.

export type ServeState = "healthy" | "hung" | "down" | "unknown";

export interface GitNexusSnapshot {
  serve: {
    state: ServeState;
    url: string;
    version?: string;
    latencyMs?: number;
    detail: string;
  };
  index: {
    present: boolean;
    indexedAt?: string;
    indexedCommit?: string;
    currentCommit?: string;
    fresh?: boolean;
    stats?: {
      files: number;
      nodes: number;
      edges: number;
      processes: number;
      communities: number;
    };
    detail: string;
  };
  checkedAt: number;
}

export interface RufloSnapshot {
  initialized: boolean;
  claudeFlowDir: string;
  swarmDir: string;
  daemon: { running: boolean; pid?: number; detail: string };
  agents: { total: number; active: number };
  tasks: { total: number; byStatus: Record<string, number> };
  detail: string;
  checkedAt: number;
}

export type OpenClawConnState = "connected" | "connecting" | "disconnected";

export interface OpenClawChannel {
  id: string;
  label?: string;
  configured: boolean;
  running: boolean;
  lastError?: string;
}

export interface OpenClawSnapshot {
  connection: {
    state: OpenClawConnState;
    wsUrl: string;
    serverVersion?: string;
    detail: string;
  };
  channels: OpenClawChannel[];
  agents: { total: number; defaultId?: string };
  sessions: { total: number };
  skills: { total: number; eligible: number; disabled: number };
  lastEventAt?: number;
  checkedAt: number;
}
