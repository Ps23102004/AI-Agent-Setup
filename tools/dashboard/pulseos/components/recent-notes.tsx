"use client";

import { useCallback, useEffect, useState } from "react";

import { Copy, ExternalLink, FileText, FolderOpen, RefreshCw } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { NotesResult } from "@/lib/types";
import { timeAgo } from "@/lib/utils";

const REFRESH_MS = 60_000;

export function RecentNotes() {
  const [data, setData] = useState<NotesResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notes", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setData((await res.json()) as NotesResult);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  async function copyPath(path: string) {
    try {
      await navigator.clipboard.writeText(path);
      setCopied(path);
      setTimeout(() => setCopied((c) => (c === path ? null : c)), 1500);
    } catch {
      // clipboard unavailable — ignore
    }
  }

  const notes = data?.notes ?? [];

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-accent" />
          Recent Obsidian Notes
        </CardTitle>
        <div className="flex items-center gap-2">
          <Badge variant={data?.available ? "online" : "stub"}>
            {data?.available ? `${notes.length} shown` : "vault unavailable"}
          </Badge>
          <button
            type="button"
            onClick={() => load()}
            className="text-muted transition-colors hover:text-slate-100"
            aria-label="Refresh notes"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </CardHeader>
      <CardContent className="pt-2">
        <p className="mb-2 text-[10px] uppercase tracking-wide text-muted">
          Read-only · latest modified markdown files (metadata only)
        </p>

        {error ? (
          <p className="text-[11px] text-rose-300">Could not load notes — {error}</p>
        ) : !data ? (
          <p className="text-[11px] text-muted">Loading…</p>
        ) : !data.available ? (
          <p className="text-[11px] text-muted">{data.reason ?? "Vault not available."}</p>
        ) : notes.length === 0 ? (
          <p className="text-[11px] text-muted">No markdown files found in the vault.</p>
        ) : (
          <div className="grid max-h-80 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {notes.map((n) => (
              <div key={n.path} className="rounded-lg border border-border bg-bg p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-accent" />
                    <span className="truncate text-[12px] text-slate-100" title={n.name}>
                      {n.name}
                    </span>
                  </div>
                  <span className="shrink-0 text-[10px] text-muted">{timeAgo(n.modifiedMs)}</span>
                </div>
                <div
                  className="mt-1 truncate font-mono text-[10px] text-muted"
                  title={n.path}
                >
                  {n.relPath}
                </div>
                <div className="mt-1.5 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => copyPath(n.path)}
                    className="inline-flex items-center gap-1 text-[10px] text-muted transition-colors hover:text-accent"
                  >
                    <Copy className="h-3 w-3" />
                    {copied === n.path ? "copied!" : "copy path"}
                  </button>
                  <a
                    href={n.obsidianUri}
                    className="inline-flex items-center gap-1 text-[10px] text-muted transition-colors hover:text-accent"
                  >
                    <ExternalLink className="h-3 w-3" />
                    open in Obsidian
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}

        {data?.vaultPath ? (
          <div className="mt-2 flex items-center gap-1.5 border-t border-border pt-2 text-[10px] text-muted">
            <FolderOpen className="h-3 w-3 shrink-0" />
            <span className="truncate font-mono" title={data.vaultPath}>
              {data.vaultPath}
            </span>
            {typeof data.scanned === "number" ? (
              <span className="ml-auto shrink-0">{data.scanned} scanned</span>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
