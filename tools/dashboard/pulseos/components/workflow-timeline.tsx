import { Check, Circle, GitBranch, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PipelineStage } from "@/lib/types";
import { cn } from "@/lib/utils";

// Demo progress — the MVP has no live run log yet.
const DEMO_ACTIVE_INDEX = 3;

type StageState = "done" | "active" | "pending";

function StageIcon({ state }: { state: StageState }) {
  if (state === "done") return <Check className="h-3.5 w-3.5 text-emerald-400" />;
  if (state === "active") return <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />;
  return <Circle className="h-3.5 w-3.5 text-muted" />;
}

export function WorkflowTimeline({ pipeline }: { pipeline?: PipelineStage[] }) {
  const stages = pipeline ?? [];

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-accent" />
          Workflow Timeline
        </CardTitle>
        <Badge variant="stub">demo run</Badge>
      </CardHeader>
      <CardContent className="pt-3">
        {stages.length === 0 ? (
          <p className="text-[11px] text-muted">No pipeline configured in pulseos.config.json.</p>
        ) : (
          stages.map((s, i) => {
            const state: StageState =
              i < DEMO_ACTIVE_INDEX ? "done" : i === DEMO_ACTIVE_INDEX ? "active" : "pending";
            const last = i === stages.length - 1;
            return (
              <div key={s.id} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full border border-border bg-bg">
                    <StageIcon state={state} />
                  </div>
                  {!last && <div className="my-0.5 w-px flex-1 bg-border" />}
                </div>
                <div className={cn("pb-4", last && "pb-0")}>
                  <div className={cn("text-sm", state === "pending" ? "text-muted" : "text-slate-100")}>
                    {s.label}
                  </div>
                  <div className="text-[11px] text-muted">{s.owner}</div>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
