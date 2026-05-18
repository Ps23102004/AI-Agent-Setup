export interface ProbeResult {
  ok: boolean;
  status: number;
  latencyMs: number;
  error?: string;
}

/**
 * Safe, time-boxed, read-only HTTP probe (GET). Never throws.
 * `error: "timeout"` distinguishes an unresponsive (hung) server from a
 * connection-refused (down) one.
 */
export async function probe(url: string, timeoutMs = 2500): Promise<ProbeResult> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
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
      error: name === "AbortError" || name === "TimeoutError" ? "timeout" : (err as Error).message,
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Read-only GET that parses JSON. Returns null on any failure. */
export async function getJson<T>(url: string, timeoutMs = 2500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: "GET", signal: controller.signal, cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
