import type { NodeStatus } from "@/lib/types";

/**
 * Base class for read-only polling adapters. Each adapter refreshes a
 * normalized NodeStatus snapshot on an interval. refresh() must never throw
 * out of the adapter — failures degrade to an offline/unknown status.
 */
export abstract class PollingCollector {
  private timer?: ReturnType<typeof setInterval>;
  private started = false;

  constructor(private readonly intervalMs: number) {}

  start(): void {
    if (this.started) return;
    this.started = true;
    void this.tick();
    this.timer = setInterval(() => void this.tick(), this.intervalMs);
  }

  private async tick(): Promise<void> {
    try {
      await this.refresh();
    } catch {
      // adapters absorb their own errors — never crash the collector loop
    }
  }

  protected abstract refresh(): Promise<void>;

  abstract getStatus(): NodeStatus;
}
