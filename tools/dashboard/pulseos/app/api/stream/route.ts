// Server-Sent Events endpoint for the Task Stream panel.
//
// This streams the REAL orchestration event bus — events published by the
// GitNexus, RuFlo, and OpenClaw collectors. There is no synthetic/demo feed.
// A newly-connected client is replayed the recent ring-buffer history first.

import { bootstrapCollectors, getEventBus } from "@/lib/server/collector";
import type { StreamEvent } from "@/lib/types";

export const dynamic = "force-dynamic";

export function GET(): Response {
  bootstrapCollectors();
  const bus = getEventBus();
  const encoder = new TextEncoder();

  let unsubscribe: (() => void) | undefined;
  let keepAlive: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (text: string): boolean => {
        try {
          controller.enqueue(encoder.encode(text));
          return true;
        } catch {
          return false;
        }
      };
      const cleanup = () => {
        unsubscribe?.();
        unsubscribe = undefined;
        if (keepAlive) clearInterval(keepAlive);
        keepAlive = undefined;
      };
      const send = (event: StreamEvent): boolean => write(`data: ${JSON.stringify(event)}\n\n`);

      send({
        type: "hello",
        ts: Date.now(),
        source: "pulseos",
        message: "orchestration event bus",
      });
      for (const event of bus.recent()) send(event);

      unsubscribe = bus.subscribe((event) => {
        if (!send(event)) cleanup();
      });

      // Comment-line keepalive so idle connections are not dropped by proxies.
      keepAlive = setInterval(() => {
        if (!write(": ping\n\n")) cleanup();
      }, 20000);
    },
    cancel() {
      unsubscribe?.();
      if (keepAlive) clearInterval(keepAlive);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
