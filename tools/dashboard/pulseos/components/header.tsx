import { Activity } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import type { PulseConfig } from "@/lib/config";
import { cn } from "@/lib/utils";

const NAV = [
  { id: "dashboard", label: "Dashboard", href: "/" },
  { id: "observer", label: "Observer", href: "/observer" },
] as const;

export function Header({
  config,
  active = "dashboard",
}: {
  config: PulseConfig;
  active?: "dashboard" | "observer";
}) {
  const helixMode = config.helix?.workflowMode ?? "unknown";
  const port = config.dashboard?.port ?? 4317;

  return (
    <header className="border-b border-border bg-panel/60 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-accent/15 p-2">
            <Activity className="h-5 w-5 text-accent" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-slate-100">
              PulseOS
              <span className="ml-2 align-middle text-[11px] font-normal text-muted">
                v{config.version ?? "0.0.0"}
              </span>
            </h1>
            <p className="text-[11px] text-muted">AI Operating System · orchestration dashboard</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <nav className="flex items-center gap-1">
            {NAV.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  active === item.id
                    ? "bg-accent/15 text-accent"
                    : "text-muted hover:bg-panelhover hover:text-slate-200",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Badge variant="neutral">Helix: {helixMode}</Badge>
            <Badge variant="neutral">:{port}</Badge>
          </div>
        </div>
      </div>
    </header>
  );
}
