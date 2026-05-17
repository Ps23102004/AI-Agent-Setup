import { Activity } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AgentStatus, HostInfo } from "@/lib/types";
import { formatBytes, formatUptime, timeAgo } from "@/lib/utils";

interface SystemHealthProps {
  host?: HostInfo;
  agents?: AgentStatus[];
  error: string | null;
  lastUpdated: number | null;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-bg p-2.5">
      <div className="text-[10px] uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-0.5 truncate text-sm font-medium text-slate-100">{value}</div>
    </div>
  );
}

export function SystemHealth({ host, agents, error, lastUpdated }: SystemHealthProps) {
  const count = (state: AgentStatus["state"]) =>
    agents?.filter((a) => a.state === state).length ?? 0;
  const online = count("online");
  const degraded = count("degraded");
  const offline = count("offline");
  const stub = count("stub");
  const memUsedPct =
    host && host.memTotal > 0 ? Math.round((1 - host.memFree / host.memTotal) * 100) : 0;

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-accent" />
          System Health
        </CardTitle>
        <Badge variant={error ? "offline" : "online"}>{error ? "poll error" : "polling"}</Badge>
      </CardHeader>
      <CardContent className="space-y-3 pt-2">
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px]">
          <span className="text-emerald-300">{online} online</span>
          <span className="text-amber-300">{degraded} degraded</span>
          <span className="text-rose-300">{offline} offline</span>
          <span className="text-slate-400">{stub} stub</span>
        </div>

        {host ? (
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Platform" value={host.platform} />
            <Stat label="Node" value={host.nodeVersion} />
            <Stat label="CPU cores" value={String(host.cpuCount)} />
            <Stat label="Load (1m)" value={host.loadavg[0]?.toFixed(2) ?? "—"} />
            <Stat label="Memory used" value={`${memUsedPct}%`} />
            <Stat
              label="Memory"
              value={`${formatBytes(host.memTotal - host.memFree)} / ${formatBytes(host.memTotal)}`}
            />
            <Stat label="Uptime" value={formatUptime(host.uptimeSec)} />
            <Stat label="Host" value={host.hostname} />
          </div>
        ) : (
          <p className="text-[11px] text-muted">Awaiting first status poll…</p>
        )}

        <div className="flex items-center justify-between border-t border-border pt-2 text-[11px] text-muted">
          <span>Last updated {timeAgo(lastUpdated)}</span>
          {error ? <span className="text-rose-300">{error}</span> : <span>via /api/status</span>}
        </div>
      </CardContent>
    </Card>
  );
}
