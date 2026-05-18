import { Activity } from "lucide-react";

interface HeaderProps {
  connected: boolean;
  nodeCount: number;
  error: string | null;
}

export function Header({ connected, nodeCount, error }: HeaderProps) {
  return (
    <header className="pointer-events-none absolute left-0 right-0 top-0 z-10 flex items-start justify-between gap-3 p-4">
      <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-border bg-panel/90 px-3 py-2 backdrop-blur">
        <div className="rounded-lg bg-accent/15 p-1.5">
          <Activity className="h-4 w-4 text-accent" />
        </div>
        <div>
          <div className="text-sm font-semibold text-slate-100">PulseCore</div>
          <div className="text-[10px] text-muted">Live orchestration graph · read-only</div>
        </div>
      </div>
      <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-border bg-panel/90 px-3 py-2 text-[11px] backdrop-blur">
        <span className="flex items-center gap-1.5">
          <span
            className={`h-1.5 w-1.5 rounded-full ${connected ? "animate-pulse bg-emerald-400" : "bg-rose-500"}`}
          />
          <span className="text-muted">{connected ? "event bus live" : "stream offline"}</span>
        </span>
        <span className="text-border">·</span>
        <span className="text-muted">{nodeCount} nodes</span>
        {error ? (
          <>
            <span className="text-border">·</span>
            <span className="text-rose-300">{error}</span>
          </>
        ) : null}
      </div>
    </header>
  );
}
