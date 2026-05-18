"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * The rail / capability audit — the 9 PulseOS rails, what each is allowed to do
 * in Phase 1, and its phase. Every rail's action capability is "none": PulseOS
 * observes, it does not act (docs/ai-os/pulseos/04-agent-rails.md, 08-tool-audit.md).
 */
const RAILS: { rail: string; capability: string; phase: string }[] = [
  { rail: "codex", capability: "observed (fixture)", phase: "P1" },
  { rail: "claude", capability: "observed (fixture)", phase: "P1" },
  { rail: "gitnexus", capability: "observed → collector", phase: "P1 · P2" },
  { rail: "research", capability: "deferred", phase: "P3" },
  { rail: "local-llm", capability: "deferred", phase: "P3" },
  { rail: "memory", capability: "metadata (read-only)", phase: "P1 · P2" },
  { rail: "phone", capability: "mock", phase: "P1 → live P3" },
  { rail: "dashboard", capability: "host UI", phase: "P1" },
  { rail: "validation", capability: "observed → collector", phase: "P1 · P2" },
];

export function RailAudit() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Rails &amp; capabilities</CardTitle>
      </CardHeader>
      <CardContent>
        <table className="w-full text-[11px]">
          <thead>
            <tr className="text-left text-muted">
              <th className="pb-1 font-medium">rail</th>
              <th className="pb-1 font-medium">P1 capability</th>
              <th className="pb-1 font-medium">actions</th>
              <th className="pb-1 text-right font-medium">phase</th>
            </tr>
          </thead>
          <tbody>
            {RAILS.map((r) => (
              <tr key={r.rail} className="border-t border-border/60">
                <td className="py-1 font-mono text-[10px] text-slate-200">{r.rail}</td>
                <td className="py-1 text-slate-300">{r.capability}</td>
                <td className="py-1 text-rose-300/80">none</td>
                <td className="py-1 text-right font-mono text-[10px] text-muted">{r.phase}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 border-t border-border pt-2 text-[10px] text-muted">
          Every rail&apos;s action capability is <span className="text-rose-300/80">none</span> — PulseOS
          observes; it never invokes a rail. Execution is Phase-6-gated.
        </p>
      </CardContent>
    </Card>
  );
}
