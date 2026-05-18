"use client";

import { useEffect, useState } from "react";

import type { GraphResponse } from "@/lib/types";

export interface GraphState {
  graph: GraphResponse | null;
  error: string | null;
}

/** Poll GET /api/graph for the live orchestration graph. */
export function useGraph(intervalMs = 5000): GraphState {
  const [graph, setGraph] = useState<GraphResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function tick() {
      try {
        const res = await fetch("/api/graph", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as GraphResponse;
        if (!active) return;
        setGraph(data);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError((err as Error).message);
      }
    }
    void tick();
    const id = setInterval(tick, Math.max(2000, intervalMs));
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [intervalMs]);

  return { graph, error };
}
