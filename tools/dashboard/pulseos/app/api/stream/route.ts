// Server-Sent Events task feed for the dashboard's Task Stream panel.
//
// IMPORTANT: this emits a *demo* feed. Every event is tagged `source: "demo"`
// so the UI can label it clearly. It is NOT a real task queue — wire it to
// RuFlo / the orchestration log to make it live. See README "Future integrations".

export const dynamic = "force-dynamic";

const DEMO_AGENTS = ["Claude", "Codex", "Gemini", "Grok", "Local LLM", "GitNexus", "RuFlo"];

const DEMO_TEMPLATES: { level: "info" | "ok" | "warn" | "error"; message: string }[] = [
  { level: "info", message: "received task — classifying intent" },
  { level: "info", message: "impact analysis requested via GitNexus" },
  { level: "ok", message: "impact analysis complete — blast radius LOW" },
  { level: "info", message: "drafting execution plan" },
  { level: "ok", message: "plan approved by reviewer" },
  { level: "info", message: "editing files in isolated worktree" },
  { level: "warn", message: "stale index detected — re-analyze suggested" },
  { level: "ok", message: "diff reviewed — no blocking issues" },
  { level: "ok", message: "changes logged to Obsidian" },
  { level: "error", message: "probe failed — service offline, retrying" },
];

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export async function GET() {
  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | undefined;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (obj: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        } catch {
          // Controller closed (client disconnected) — stop emitting.
          if (timer) clearInterval(timer);
        }
      };

      send({ type: "hello", ts: Date.now(), source: "demo", note: "demo task feed — not a real queue" });

      let n = 0;
      timer = setInterval(() => {
        n += 1;
        const tpl = pick(DEMO_TEMPLATES);
        send({
          type: "task",
          id: `evt-${Date.now()}-${n}`,
          ts: Date.now(),
          source: "demo",
          level: tpl.level,
          agent: pick(DEMO_AGENTS),
          message: tpl.message,
        });
      }, 4500);
    },
    cancel() {
      if (timer) clearInterval(timer);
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
