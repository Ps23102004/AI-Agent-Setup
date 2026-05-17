import { EventEmitter } from "node:events";

import type { StreamEvent, StreamLevel, StreamSource } from "@/lib/types";

const RING_SIZE = 200;

export interface PublishInput {
  source: StreamSource;
  level: StreamLevel;
  kind: string;
  message: string;
  ts?: number;
}

/**
 * In-process orchestration event bus.
 *
 * Producers = the GitNexus / RuFlo / OpenClaw collectors.
 * Consumer  = the /api/stream SSE endpoint.
 *
 * A ring buffer keeps the most recent events so a newly-connected SSE client
 * can be replayed the recent history. Every event is real — there is no
 * synthetic/demo producer.
 */
export class OrchestrationBus {
  private readonly emitter = new EventEmitter();
  private readonly ring: StreamEvent[] = [];
  private seq = 0;

  constructor() {
    this.emitter.setMaxListeners(0);
  }

  publish(input: PublishInput): void {
    this.seq += 1;
    const event: StreamEvent = {
      type: "event",
      id: `ev-${Date.now()}-${this.seq}`,
      ts: input.ts ?? Date.now(),
      source: input.source,
      level: input.level,
      kind: input.kind,
      message: input.message,
    };
    this.ring.push(event);
    if (this.ring.length > RING_SIZE) this.ring.shift();
    this.emitter.emit("event", event);
  }

  subscribe(listener: (event: StreamEvent) => void): () => void {
    this.emitter.on("event", listener);
    return () => this.emitter.off("event", listener);
  }

  recent(): StreamEvent[] {
    return [...this.ring];
  }
}

// globalThis singleton so the bus survives Next.js dev HMR module reloads.
const KEY = Symbol.for("pulseos.orchestrationBus");

export function getEventBus(): OrchestrationBus {
  const g = globalThis as unknown as Record<symbol, OrchestrationBus | undefined>;
  if (!g[KEY]) g[KEY] = new OrchestrationBus();
  return g[KEY] as OrchestrationBus;
}
