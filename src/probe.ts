import {
  parseCacheControl,
  parseSeconds,
  remainingSeconds,
  validatorsFrom,
  type CacheReport,
} from "./cache.ts";

export type ProbeOptions = { method: string; timeoutMs: number };

export const DEFAULT_OPTIONS: ProbeOptions = { method: "HEAD", timeoutMs: 8000 };

export async function probeUrl(url: string, options: ProbeOptions): Promise<CacheReport> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs);
  try {
    const response = await fetch(url, {
      method: options.method,
      redirect: "follow",
      signal: controller.signal,
      headers: { "user-agent": "cacheprobe/0.1" },
    });
    const cacheControl = response.headers.get("cache-control");
    const directives = parseCacheControl(cacheControl);
    const age = parseSeconds(response.headers.get("age") ?? undefined) ?? 0;
    return {
      url: response.url || url,
      status: response.status,
      cacheControl,
      directives,
      ageSeconds: age,
      remainingSeconds: remainingSeconds(directives, age),
      validators: validatorsFrom(response.headers),
      error: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      url,
      status: 0,
      cacheControl: null,
      directives: parseCacheControl(null),
      ageSeconds: 0,
      remainingSeconds: null,
      validators: { etag: null, lastModified: null },
      error: message,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function probeAll(
  urls: string[],
  options: ProbeOptions,
  concurrency = 4,
): Promise<CacheReport[]> {
  const results: CacheReport[] = new Array(urls.length);
  let next = 0;
  const workers = Math.max(1, Math.min(concurrency, urls.length));
  async function worker(): Promise<void> {
    while (next < urls.length) {
      const index = next;
      next += 1;
      results[index] = await probeUrl(urls[index], options);
    }
  }
  await Promise.all(Array.from({ length: workers }, () => worker()));
  return results;
}
