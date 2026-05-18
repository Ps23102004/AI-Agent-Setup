"use client";

import { useEffect, useRef, useState } from "react";

import type { StreamEvent } from "@/lib/types";

export interface EventStreamState {
  events: StreamEvent[];
  /** Node ids that emitted a real event within the last few seconds. */
  hotNodes: Set<string>;
  connected: boolean;
}

const HOT_MS = 4000;
const MAX_EVENTS = 80;

/**
 * Subscribe to the real orchestration event bus over SSE. A node becomes
 * "hot" for HOT_MS after each real event from it — that, and only that,
 * drives edge animation. There is no synthetic activity.
 */
export function useEventStream(): EventStreamState {
  const [events, setEvents] = useState<StreamEvent[]>([]);
  const [hotNodes, setHotNodes] = useState<Set<string>>(new Set());
  const [connected, setConnected] = useState(false);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    const timerMap = timers.current;
    const es = new EventSource("/api/stream");
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (e) => {
      let data: StreamEvent;
      try {
        data = JSON.parse(e.data) as StreamEvent;
      } catch {
        return;
      }
      if (data.type !== "event") return;
      setEvents((prev) => [data, ...prev].slice(0, MAX_EVENTS));

      const src = data.source;
      if (!src) return;
      setHotNodes((prev) => new Set(prev).add(src));
      const existing = timerMap.get(src);
      if (existing) clearTimeout(existing);
      timerMap.set(
        src,
        setTimeout(() => {
          setHotNodes((prev) => {
            const next = new Set(prev);
            next.delete(src);
            return next;
          });
          timerMap.delete(src);
        }, HOT_MS),
      );
    };

    return () => {
      es.close();
      timerMap.forEach((t) => clearTimeout(t));
      timerMap.clear();
    };
  }, []);

  return { events, hotNodes, connected };
}
