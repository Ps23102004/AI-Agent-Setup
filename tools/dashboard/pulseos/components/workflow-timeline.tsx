import { Circle, GitBranch } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PipelineStage } from "@/lib/types";

/**
 * Static reference view of the AI Council routing pipeline.
 *
 * Per-stage run progress is intentionally NOT shown — PulseOS has no live
 * workflow-run log yet, and showing fake done/active/pending states would be
 * misleading. This panel renders the pipeline definition (real config) only.
 */
export function WorkflowTimeline({ pipeline }: { pipeline?: PipelineStage[] }) {
  const stages = pipeline ?? [];

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <GitBranch className="h-4 w-4 text-accent" />
          Workflow Pipeline
        </CardTitle>
        <Badge variant="neutral">reference</Badge>
      </CardHeader>
      <CardContent className="pt-3">
        <p className="mb-3 text-[10px] uppercase tracking-wide text-muted">
          AI Council routing · static reference — live run tracking not yet wired
        </p>
        {stages.length === 0 ? (
          <p className="text-[11px] text-muted">No pipeline configured in pulseos.config.json.</p>
        ) : (
          stages.map((stage, i) => {
            const last = i === stages.length - 1;
            return (
              <div key={stage.id} className="flex gap-3">
                <div className="flex flex-col items-center">
                  <div className="flex h-6 w-6 items-center justify-center rounded-full border border-border bg-bg">
                    <Circle className="h-3 w-3 text-muted" />
                  </div>
                  {!last && <div className="my-0.5 w-px flex-1 bg-border" />}
                </div>
                <div className={last ? "pb-0" : "pb-4"}>
                  <div className="text-sm text-slate-100">{stage.label}</div>
                  <div className="text-[11px] text-muted">{stage.owner}</div>
                </div>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
