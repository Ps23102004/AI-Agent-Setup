import { EventEmitter } from "node:events";

import type { StreamEvent, StreamLevel } from "@/lib/types";

const RING_SIZE = 200;

export interface PublishInput {
  /** Node id of the originating system. */
  source: string;
  level: StreamLevel;
  kind: string;
  message: string;
  ts?: number;
}

/**
 * In-process orchestration event bus for PulseCore.
 *
 * Producers = the read-only adapters. Consumer = the /api/stream SSE endpoint.
 * A ring buffer keeps recent events for replay. Every event is real — there is
 * NO synthetic/demo producer. Per-source timestamps drive edge animation.
 */
export class OrchestrationBus {
  private readonly emitter = new EventEmitter();
  private readonly ring: StreamEvent[] = [];
  private readonly lastBySource = new Map<string, number>();
  private lastAny = 0;
  private seq = 0;

  constructor() {
    this.emitter.setMaxListeners(0);
  }

  publish(input: PublishInput): void {
    this.seq += 1;
    const ts = input.ts ?? Date.now();
    const event: StreamEvent = {
      type: "event",
      id: `ev-${ts}-${this.seq}`,
      ts,
      source: input.source,
      level: input.level,
      kind: input.kind,
      message: input.message,
    };
    this.ring.push(event);
    if (this.ring.length > RING_SIZE) this.ring.shift();
    this.lastBySource.set(input.source, ts);
    this.lastAny = ts;
    this.emitter.emit("event", event);
  }

  subscribe(listener: (event: StreamEvent) => void): () => void {
    this.emitter.on("event", listener);
    return () => this.emitter.off("event", listener);
  }

  recent(): StreamEvent[] {
    return [...this.ring];
  }

  /** Most recent event timestamp for one source node, or null. */
  lastEventAt(source: string): number | null {
    return this.lastBySource.get(source) ?? null;
  }

  /** Most recent event timestamp across all sources (the bus itself), or null. */
  lastAnyEventAt(): number | null {
    return this.lastAny || null;
  }
}

const KEY = Symbol.for("pulsecore.orchestrationBus");

export function getEventBus(): OrchestrationBus {
  const g = globalThis as unknown as Record<symbol, OrchestrationBus | undefined>;
  if (!g[KEY]) g[KEY] = new OrchestrationBus();
  return g[KEY] as OrchestrationBus;
}
