export interface ProbeResult {
  ok: boolean;
  status: number;
  latencyMs: number;
  error?: string;
}

/**
 * Perform a safe, time-boxed HTTP health probe against a local service.
 * Used only for services that actually expose an HTTP endpoint
 * (OpenClaw gateway, Ollama). Never throws.
 */
export async function probe(url: string, timeoutMs = 2500): Promise<ProbeResult> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      cache: "no-store",
      redirect: "manual",
    });
    return { ok: res.status > 0 && res.status < 500, status: res.status, latencyMs: Date.now() - start };
  } catch (err) {
    const name = (err as Error).name;
    return {
      ok: false,
      status: 0,
      latencyMs: Date.now() - start,
      error: name === "AbortError" ? "timeout" : (err as Error).message,
    };
  } finally {
    clearTimeout(timer);
  }
}
