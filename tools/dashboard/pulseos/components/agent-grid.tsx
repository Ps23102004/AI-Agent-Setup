import { Boxes } from "lucide-react";

import { AgentCard } from "@/components/agent-card";
import { AGENTS } from "@/lib/agents";
import type { AgentStatus } from "@/lib/types";

export function AgentGrid({ agents }: { agents?: AgentStatus[] }) {
  // Before the first poll resolves, fall back to the static registry.
  const list: AgentStatus[] =
    agents ??
    AGENTS.map((a) => ({
      id: a.id,
      label: a.label,
      role: a.role,
      kind: a.kind,
      state: "checking" as const,
      detail: "Awaiting first status poll…",
    }));

  const online = list.filter((a) => a.state === "online").length;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <Boxes className="h-4 w-4 text-accent" />
          Agents &amp; Tools
        </h2>
        <span className="text-[11px] text-muted">
          {online}/{list.length} online
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((a) => (
          <AgentCard key={a.id} agent={a} />
        ))}
      </div>
    </section>
  );
}
