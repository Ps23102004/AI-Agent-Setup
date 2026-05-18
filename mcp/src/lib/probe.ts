export interface ProbeResult {
  ok: boolean;
  status: number;
  latencyMs: number;
  error?: string;
}

/** Read-only, time-boxed HTTP GET probe. Never throws. */
export async function probe(url: string, timeoutMs = 2500): Promise<ProbeResult> {
  const start = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      signal: controller.signal,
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

/** Read-only HTTP GET that parses JSON. Returns null on any failure. */
export async function getJson<T>(url: string, timeoutMs = 2500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: "GET", signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
