/**
 * True only for loopback URLs. Local-LLM calls must stay on the local host —
 * prompts (which may contain sensitive context) are never sent off-machine.
 */
export function isLocalUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^\[|\]$/g, "");
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

export interface OllamaModel {
  name: string;
  sizeBytes: number;
}

/** List installed Ollama models. Fails closed (null) on a non-local URL. */
export async function listModels(url: string, timeoutMs = 4000): Promise<OllamaModel[] | null> {
  if (!isLocalUrl(url)) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${url}/api/tags`, { signal: controller.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as { models?: { name?: string; size?: number }[] };
    return (data.models ?? [])
      .map((m) => ({ name: m.name ?? "", sizeBytes: m.size ?? 0 }))
      .filter((m) => m.name.length > 0);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface GenerateResult {
  ok: boolean;
  output: string;
  error?: string;
}

/**
 * Non-streaming local generation via Ollama. Read-only model inference — it
 * runs no tools and has no side effects. Fails closed on a non-local URL, so
 * a prompt is never sent off-host.
 */
export async function generate(
  url: string,
  model: string,
  prompt: string,
  timeoutMs: number,
): Promise<GenerateResult> {
  if (!isLocalUrl(url)) return { ok: false, output: "", error: "non-local Ollama URL refused" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${url}/api/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model, prompt, stream: false }),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, output: "", error: `HTTP ${res.status}` };
    const data = (await res.json()) as { response?: string };
    return { ok: true, output: typeof data.response === "string" ? data.response : "" };
  } catch (err) {
    const name = (err as Error).name;
    return {
      ok: false,
      output: "",
      error: name === "AbortError" ? "timeout" : (err as Error).message,
    };
  } finally {
    clearTimeout(timer);
  }
}
