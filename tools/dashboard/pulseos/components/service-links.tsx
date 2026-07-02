import { ExternalLink, Link2, Terminal } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PulseConfig } from "@/lib/config";

interface ServiceLink {
  label: string;
  url?: string;
  hint: string;
  cli?: boolean;
}

function str(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

export function ServiceLinks({ config }: { config: PulseConfig }) {
  const s = config.services ?? {};
  const links: ServiceLink[] = [
    { label: "Hermes Control UI", url: str(s.openclaw?.controlUi), hint: "Local gateway (OpenClaw)" },
    { label: "Ollama API", url: str(s.ollama?.baseUrl), hint: "Local LLM endpoint" },
    { label: "AI Maestro", url: str(s.aiMaestro?.url), hint: "Vendored agent dashboard" },
    { label: "Octogent Web", url: str(s.octogent?.webUrl), hint: "Agent control surface" },
    { label: "Octogent API", url: str(s.octogent?.apiUrl), hint: "Octogent backend" },
    { label: "GitNexus", hint: "CLI / MCP — no web UI", cli: true },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Link2 className="h-4 w-4 text-accent" />
          Local Services &amp; Links
        </CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-2 lg:grid-cols-3">
        {links.map((l) => (
          <div
            key={l.label}
            className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg p-3"
          >
            <div className="min-w-0">
              <div className="text-sm text-slate-100">{l.label}</div>
              <div className="truncate text-[11px] text-muted">{l.url ?? l.hint}</div>
            </div>
            {l.cli ? (
              <Terminal className="h-4 w-4 shrink-0 text-muted" />
            ) : l.url ? (
              <a
                href={l.url}
                target="_blank"
                rel="noreferrer"
                className="shrink-0 text-accent hover:text-slate-100"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            ) : (
              <span className="shrink-0 text-[10px] text-muted">unset</span>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
