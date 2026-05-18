import { memo } from "react";

import { Handle, Position, type NodeProps } from "@xyflow/react";
import {
  Activity,
  BookText,
  Bot,
  Boxes,
  ClipboardCheck,
  Cpu,
  Network,
  Radio,
  Share2,
  Workflow,
  type LucideIcon,
} from "lucide-react";

import type { GraphNode, NodeState } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  codex: ClipboardCheck,
  claude: Bot,
  "local-llm": Cpu,
  gitnexus: Share2,
  obsidian: BookText,
  openclaw: Network,
  ruflo: Workflow,
  octogent: Boxes,
  pulseos: Activity,
  "task-queue": Radio,
};

interface StateStyle {
  ring: string;
  dot: string;
  glow: string;
}

const STATE_STYLE: Record<NodeState, StateStyle> = {
  online: { ring: "border-emerald-400/60", dot: "bg-emerald-400", glow: "shadow-[0_0_26px_-6px_rgba(52,211,153,0.6)]" },
  degraded: { ring: "border-amber-400/60", dot: "bg-amber-400", glow: "shadow-[0_0_24px_-6px_rgba(251,191,36,0.55)]" },
  offline: { ring: "border-rose-500/50", dot: "bg-rose-500", glow: "shadow-[0_0_18px_-8px_rgba(244,63,94,0.5)]" },
  dormant: { ring: "border-violet-400/40", dot: "bg-violet-400/70", glow: "shadow-[0_0_16px_-8px_rgba(167,139,250,0.45)]" },
  idle: { ring: "border-sky-400/40", dot: "bg-sky-400/70", glow: "shadow-[0_0_16px_-8px_rgba(56,189,248,0.4)]" },
  unknown: { ring: "border-slate-500/40", dot: "bg-slate-500", glow: "" },
};

type SystemNodeData = GraphNode & { hot: boolean };

function SystemNodeComponent({ data }: NodeProps) {
  const node = data as unknown as SystemNodeData;
  const Icon = ICONS[node.id] ?? Activity;
  const style = STATE_STYLE[node.state] ?? STATE_STYLE.unknown;

  return (
    <div
      className={cn(
        "w-[178px] rounded-xl border bg-panel/95 px-3 py-2.5 backdrop-blur transition-all duration-300",
        style.ring,
        style.glow,
        node.hot && "scale-[1.05] ring-2 ring-accent/70",
      )}
    >
      <Handle type="target" position={Position.Top} className="!h-1.5 !w-1.5 !border-0 !bg-border" />
      <div className="flex items-center gap-2">
        <div className="rounded-lg border border-border bg-bg p-1.5">
          <Icon className="h-4 w-4 text-accent" />
        </div>
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold text-slate-100">{node.label}</div>
          <div className="truncate text-[10px] text-muted">{node.role}</div>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <span className={cn("h-1.5 w-1.5 rounded-full", style.dot, node.hot && "animate-pulse")} />
          <span className="text-[10px] uppercase tracking-wide text-muted">{node.state}</span>
        </span>
        <span className="text-[9px] uppercase tracking-wide text-muted/70">{node.kind}</span>
      </div>
      <Handle type="source" position={Position.Bottom} className="!h-1.5 !w-1.5 !border-0 !bg-border" />
    </div>
  );
}

export const SystemNode = memo(SystemNodeComponent);
