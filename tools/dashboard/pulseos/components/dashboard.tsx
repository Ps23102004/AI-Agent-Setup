"use client";

import { AgentGrid } from "@/components/agent-grid";
import { RecentNotes } from "@/components/recent-notes";
import { ServiceLinks } from "@/components/service-links";
import { SystemHealth } from "@/components/system-health";
import { TaskStream } from "@/components/task-stream";
import { WorkflowTimeline } from "@/components/workflow-timeline";
import { useStatus } from "@/hooks/use-poll";
import type { PulseConfig } from "@/lib/config";

export function Dashboard({ config }: { config: PulseConfig }) {
  const pollMs = config.dashboard?.pollIntervalMs ?? 5000;
  const { data, error, lastUpdated } = useStatus(pollMs);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-6 py-6">
      <AgentGrid agents={data?.agents} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <TaskStream />
        <WorkflowTimeline pipeline={config.workflow?.pipeline} />
        <SystemHealth
          host={data?.host}
          agents={data?.agents}
          error={error}
          lastUpdated={lastUpdated}
        />
      </div>

      <RecentNotes />

      <ServiceLinks config={config} />
    </div>
  );
}
