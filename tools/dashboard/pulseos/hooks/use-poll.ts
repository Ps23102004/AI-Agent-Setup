"use client";

import { useEffect, useState } from "react";

import type { StatusResponse } from "@/lib/types";

export interface PollState {
  data: StatusResponse | null;
  error: string | null;
  lastUpdated: number | null;
}

/**
 * Poll GET /api/status on an interval.
 *
 * This is the MVP's real-time transport. The structure is intentionally
 * swappable: a WebSocket/SSE channel can replace the fetch loop without
 * changing consumers — see pulseos.config.json -> dashboard.realtime.
 */
export function useStatus(intervalMs: number): PollState {
  const [state, setState] = useState<PollState>({ data: null, error: null, lastUpdated: null });

  useEffect(() => {
    let active = true;

    async function tick() {
      try {
        const res = await fetch("/api/status", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as StatusResponse;
        if (!active) return;
        setState({ data, error: null, lastUpdated: Date.now() });
      } catch (err) {
        if (!active) return;
        setState((prev) => ({ ...prev, error: (err as Error).message }));
      }
    }

    tick();
    const id = setInterval(tick, Math.max(1500, intervalMs));
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [intervalMs]);

  return state;
}
