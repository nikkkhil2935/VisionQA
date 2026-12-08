export type Attempt = { elapsedMs: number; error: string | null };
export function retryable(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { status?: number; name?: string; code?: string };
  if (typeof e.status === "number") {
    return e.status === 429 || (e.status >= 500 && e.status <= 599);
  }
  return (
    [
      "RateLimitError",
      "APIConnectionError",
      "APIConnectionTimeoutError",
      "TimeoutError",
      "AbortError",
    ].includes(e.name ?? "") ||
    ["ECONNRESET", "ETIMEDOUT", "EAI_AGAIN"].includes(e.code ?? "")
  );
}
export class AttemptFailure extends Error {
  constructor(public readonly attempts: Attempt[]) {
    super("Request failed after bounded attempts");
  }
}
const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export async function retry<T>(
  work: () => Promise<T>,
  sleep = delay,
  random = Math.random,
) {
  const attempts: Attempt[] = [];
  for (let i = 0; i < 3; i++) {
    await sleep(1500);
    const start = performance.now();
    try {
      const value = await work();
      attempts.push({ elapsedMs: performance.now() - start, error: null });
      return { value, attempts };
    } catch (error) {
      const e = error as { status?: number; name?: string };
      attempts.push({
        elapsedMs: performance.now() - start,
        error:
          typeof e?.status === "number"
            ? String(e.status)
            : (e?.name ?? "unknown"),
      });
      if (i === 2 || !retryable(error)) throw new AttemptFailure(attempts);
      const base =
        e?.status === 429 || e?.name === "RateLimitError" ? 30000 : 2000;
      await sleep(base * 2 ** i + Math.floor(random() * 1000));
    }
  }
  throw new AttemptFailure(attempts);
}
