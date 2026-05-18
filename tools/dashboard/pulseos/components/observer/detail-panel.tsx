"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { deriveTaskStatus } from "@/lib/pulse/derive";
import type { GraphNode, HubState, PulseEvent } from "@/lib/pulse/schema";
import { statusPill } from "@/lib/pulse/ui";
import { cn } from "@/lib/utils";

function Pill({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium",
        statusPill(status),
      )}
    >
      {status}
    </span>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 text-[11px]">
      <span className="text-muted">{label}</span>
      <span className="text-right text-slate-300">{value}</span>
    </div>
  );
}

function EventList({ events }: { events: PulseEvent[] }) {
  if (events.length === 0) {
    return <p className="text-[11px] text-muted">no events</p>;
  }
  return (
    <ul className="space-y-1">
      {events
        .slice()
        .sort((a, b) => b.seq - a.seq)
        .map((e) => (
          <li key={e.id} className="text-[11px] text-slate-300">
            <span className="font-mono text-[10px] text-accent">{e.type}</span> — {e.summary}
          </li>
        ))}
    </ul>
  );
}

/**
 * Detail panel for the selected graph node. Pure read-only display — node
 * facts, related events, and (for an agent/tool) a stored transcript snippet.
 * No input box, no PTY, no "continue" — transcripts are scrollback only.
 */
export function DetailPanel({
  node,
  hub,
  events,
}: {
  node: GraphNode | null;
  hub: HubState;
  events: PulseEvent[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Detail</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!node && <p className="text-[11px] text-muted">select a node on the canvas</p>}

        {node?.kind === "task" &&
          (() => {
            const task = hub.tasks.find((t) => t.id === node.id);
            const taskEvents = events.filter((e) => e.task_id === node.id);
            return (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-100">{task?.title}</span>
                  <Pill status={deriveTaskStatus(node.id, events)} />
                </div>
                <div className="space-y-1">
                  <Row label="task" value={node.id} />
                  <Row label="project" value={task?.project ?? "—"} />
                  <Row label="created" value={task?.created_at ?? "—"} />
                  <Row label="obsidian" value={task?.obsidian_note ?? "—"} />
                  <Row label="events" value={String(taskEvents.length)} />
                </div>
              </>
            );
          })()}

        {(node?.kind === "agent" || node?.kind === "tool") &&
          (() => {
            const agent = hub.agents.find((a) => a.id === node.id);
            const railEvents = events.filter((e) => e.rail === agent?.rail);
            const transcript = hub.sessions[0]?.transcripts[agent?.rail ?? ""] ?? [];
            return (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-100">{agent?.label}</span>
                  <Pill status={node.status} />
                </div>
                <div className="space-y-1">
                  <Row label="rail" value={agent?.rail ?? "—"} />
                  <Row label="kind" value={agent?.kind ?? "—"} />
                  {agent?.note && <Row label="note" value={agent.note} />}
                </div>
                {transcript.length > 0 && (
                  <div>
                    <p className="mb-1 text-[11px] font-medium text-muted">transcript (read-only)</p>
                    <pre className="max-h-32 overflow-y-auto rounded-md border border-border bg-bg/60 p-2 font-mono text-[10px] leading-relaxed text-slate-400">
                      {transcript.join("\n")}
                    </pre>
                  </div>
                )}
                <div>
                  <p className="mb-1 text-[11px] font-medium text-muted">rail events</p>
                  <EventList events={railEvents} />
                </div>
              </>
            );
          })()}

        {node?.kind === "project" &&
          (() => {
            const project = hub.projects.find((p) => p.id === node.id);
            const tasks = hub.tasks.filter((t) => t.project === node.id);
            return (
              <>
                <span className="text-sm font-semibold text-slate-100">{project?.label}</span>
                <Row label="tasks" value={String(tasks.length)} />
                <ul className="space-y-1">
                  {tasks.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-slate-300">{t.title}</span>
                      <Pill status={deriveTaskStatus(t.id, events)} />
                    </li>
                  ))}
                  {tasks.length === 0 && <li className="text-[11px] text-muted">no active tasks</li>}
                </ul>
              </>
            );
          })()}

        {node?.kind === "file" &&
          (() => {
            const fileEvents = events.filter(
              (e) => e.type === "file.touched" && e.payload.path === node.label,
            );
            return (
              <>
                <span className="break-all font-mono text-[12px] text-slate-100">{node.label}</span>
                <Row label="touched by" value={`${fileEvents.length} event(s)`} />
                <EventList events={fileEvents} />
              </>
            );
          })()}
      </CardContent>
    </Card>
  );
}
