import {
  BookText,
  Bot,
  Check,
  ClipboardCheck,
  Cpu,
  ExternalLink,
  Flame,
  Minus,
  Network,
  Share2,
  Telescope,
  Workflow,
  X,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { AgentCheck, AgentState, AgentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  claude: Bot,
  codex: ClipboardCheck,
  gemini: Telescope,
  grok: Flame,
  "local-llm": Cpu,
  gitnexus: Share2,
  obsidian: BookText,
  openclaw: Network,
  ruflo: Workflow,
};

const STATE_LABEL: Record<AgentState, string> = {
  online: "Online",
  offline: "Offline",
  degraded: "Degraded",
  stub: "Stub",
  checking: "Checking",
};

const DOT: Record<AgentState, string> = {
  online: "bg-emerald-400",
  offline: "bg-rose-400",
  degraded: "bg-amber-400",
  stub: "bg-slate-500",
  checking: "bg-slate-400 animate-pulse",
};

function CheckRow({ check }: { check: AgentCheck }) {
  const failedSoft = !check.ok && check.optional;
  return (
    <div className="text-[11px]">
      <div className="flex min-w-0 items-center gap-1.5">
        {check.ok ? (
          <Check className="h-3 w-3 shrink-0 text-emerald-400" />
        ) : failedSoft ? (
          <Minus className="h-3 w-3 shrink-0 text-muted" />
        ) : (
          <X className="h-3 w-3 shrink-0 text-rose-400" />
        )}
        <span className="shrink-0 font-medium text-slate-300">{check.label}</span>
        <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-muted" title={check.detail}>
          {check.detail}
        </span>
      </div>
      {!check.ok && check.hint ? (
        <p className="ml-[18px] mt-0.5 text-[10px] leading-relaxed text-amber-300/80">{check.hint}</p>
      ) : null}
    </div>
  );
}

export function AgentCard({ agent }: { agent: AgentStatus }) {
  const Icon = ICONS[agent.id] ?? Bot;

  return (
    <Card className="flex flex-col p-4 transition-colors hover:bg-panelhover">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg border border-border bg-bg p-2">
            <Icon className="h-4 w-4 text-accent" />
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-100">{agent.label}</div>
            <div className="text-[11px] text-muted">{agent.role}</div>
          </div>
        </div>
        <Badge variant={agent.state}>
          <span className={cn("h-1.5 w-1.5 rounded-full", DOT[agent.state])} />
          {STATE_LABEL[agent.state]}
        </Badge>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-muted">{agent.detail}</p>

      {agent.url ? (
        <a
          href={agent.url}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-[11px] text-accent hover:underline"
        >
          <ExternalLink className="h-3 w-3" />
          {agent.url}
        </a>
      ) : null}

      {agent.checks?.length ? (
        <div className="mt-3 space-y-1.5 border-t border-border pt-3">
          {agent.checks.map((c) => (
            <CheckRow key={c.label} check={c} />
          ))}
        </div>
      ) : null}
    </Card>
  );
}
