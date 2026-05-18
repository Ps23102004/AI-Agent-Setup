"use client";

import { Lock, Radio, ShieldAlert } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  NOTIFICATION_TEMPLATES,
  TEMPLATE_KEYS,
  TRANSPORT_READINESS,
  dryRunTransport,
  renderTemplate,
} from "@/lib/pulse/transport";

/**
 * The notification-transport panel — PulseOS Phase 13.
 *
 * Pure display. It shows three honest facts:
 *  1. the transport runs in **dry-run** mode — channel `mock`, nothing is
 *     transmitted, and there is no inbound path;
 *  2. the **8 message templates** the transport can render — each shown with
 *     its dry-run delivery line (the text a real transport WOULD send);
 *  3. the **readiness gates** that must ALL clear before a real outbound
 *     transport is even considered — every one unmet by design.
 *
 * There is no send button, no test-send control, and no inbound field. The
 * panel reads only static module data — no new route, no write path. Real
 * outbound send is Parth-gated (docs/ai-os/pulseos/27-phase-13-...md).
 */
export function NotificationTransport() {
  const readiness = TRANSPORT_READINESS;
  const unmet = readiness.gates.filter((g) => !g.met).length;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <Radio className="h-3.5 w-3.5 text-accent" />
          Notification transport
        </CardTitle>
        <span className="text-[11px] text-muted">
          transport: {dryRunTransport.name} · mode: {dryRunTransport.mode} · inbound: none
        </span>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-start gap-1.5 rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
          <p className="text-[10px] text-sky-200/90">{readiness.summary}</p>
        </div>

        {/* Template catalogue — the 8 workflow templates, each dry-run rendered. */}
        <div>
          <p className="mb-1 text-[11px] font-medium text-muted">
            Message templates — {TEMPLATE_KEYS.length}, all dry-run
          </p>
          <ul className="space-y-1">
            {TEMPLATE_KEYS.map((key) => {
              const template = NOTIFICATION_TEMPLATES[key];
              const rendered = renderTemplate(key, {
                taskId: "task-demo",
                detail: template.headline,
              });
              const delivery = dryRunTransport.deliver(rendered);
              const attention = rendered.priority === "attention";
              return (
                <li
                  key={key}
                  className="rounded-md border border-border bg-panelhover/40 px-2.5 py-1.5"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        attention ? "bg-rose-400" : "bg-slate-400"
                      }`}
                    />
                    <span className="font-mono text-[10px] text-accent">{key}</span>
                    <span className="text-[10px] text-muted">{template.label}</span>
                    <span className="ml-auto rounded-full border border-sky-500/30 bg-sky-500/10 px-1.5 text-[9px] font-medium text-sky-300">
                      dry-run
                    </span>
                  </div>
                  <p className="mt-0.5 pl-3.5 font-mono text-[10px] text-slate-300">
                    {delivery.renderedText}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Readiness gates — all unmet by design. */}
        <div>
          <p className="mb-1 flex items-center gap-1 text-[11px] font-medium text-muted">
            <Lock className="h-3 w-3" />
            Gates before a real outbound transport — {unmet}/{readiness.gates.length} unmet
          </p>
          <ul className="space-y-1">
            {readiness.gates.map((gate) => (
              <li
                key={gate.label}
                className="flex items-start gap-1.5 text-[10px] text-slate-400"
              >
                <span
                  className={`mt-0.5 font-mono ${gate.met ? "text-emerald-400/80" : "text-rose-400/80"}`}
                  aria-hidden
                >
                  {gate.met ? "✓" : "✗"}
                </span>
                <span>
                  <span className="text-slate-300">{gate.label}</span>
                  <span className="text-muted"> — {gate.note}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="border-t border-border pt-2 text-[10px] text-muted">
          Read-only — Phase 13 notification transport is dry-run only. The
          transport <em>renders</em> these summaries; it never sends one, and
          never receives a command or reply. Run{" "}
          <code className="text-slate-300">npm run notify -- --templates</code> for the
          same catalogue on the command line.
        </p>
      </CardContent>
    </Card>
  );
}
