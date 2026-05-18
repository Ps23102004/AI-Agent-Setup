import type { GraphResponse, NodeState } from "@/lib/types";

const STATE_STYLE: Record<NodeState, string> = {
  online: "text-emerald-300",
  degraded: "text-amber-300",
  offline: "text-rose-300",
  dormant: "text-violet-300",
  idle: "text-sky-300",
  unknown: "text-slate-400",
};

const STATE_ORDER: NodeState[] = ["online", "degraded", "offline", "dormant", "idle"];

interface ObservatoryPanelProps {
  graph: GraphResponse | null;
  eventCount: number;
}

/**
 * Read-only observability summary — node-state counts, layer legend, and event
 * throughput. Display only; it has no controls and triggers no actions.
 */
export function ObservatoryPanel({ graph, eventCount }: ObservatoryPanelProps) {
  const nodes = graph?.nodes ?? [];
  const layers = [...new Set(nodes.map((n) => n.layer))];

  return (
    <aside className="pointer-events-auto absolute left-4 top-[72px] z-10 w-[232px] rounded-xl border border-border bg-panel/90 p-3 backdrop-blur">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-200">
        Observatory
      </div>

      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {STATE_ORDER.map((state) => (
          <div
            key={state}
            className="flex items-center justify-between rounded-md border border-border bg-bg px-2 py-1"
          >
            <span className="text-[10px] uppercase text-muted">{state}</span>
            <span className={`text-xs font-semibold ${STATE_STYLE[state]}`}>
              {nodes.filter((n) => n.state === state).length}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-between text-[10px] text-muted">
        <span>{nodes.length} nodes</span>
        <span>{eventCount} events streamed</span>
      </div>

      <div className="mt-2 border-t border-border pt-2">
        <div className="text-[10px] uppercase tracking-wide text-muted">Layers</div>
        <div className="mt-1 flex flex-wrap gap-1">
          {layers.map((layer) => (
            <span
              key={layer}
              className="rounded border border-border bg-bg px-1.5 py-0.5 text-[9px] text-slate-300"
            >
              {layer}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-2 text-[9px] text-muted">read-only · observation only</div>
    </aside>
  );
}
