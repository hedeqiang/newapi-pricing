import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

const CACHE_DIR = join(process.cwd(), ".cache");

export interface FetchJsonOptions {
  cacheKey: string;
  offline?: boolean;
  timeoutMs?: number;
  retries?: number;
}

export async function fetchJsonWithCache<T>(
  url: string,
  options: FetchJsonOptions
): Promise<T> {
  const cachePath = join(CACHE_DIR, `${options.cacheKey}.json`);

  if (options.offline) {
    const raw = await readFile(cachePath, "utf8");
    return JSON.parse(raw) as T;
  }

  const retries = options.retries ?? 2;
  const timeoutMs = options.timeoutMs ?? 25_000;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "newapi-pricing/1.0 (+https://github.com/hedeqiang/newapi-pricing)",
          Accept: "application/json",
        },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText} for ${url}`);
      }
      const text = await res.text();
      const parsed = JSON.parse(text) as T;
      await mkdir(dirname(cachePath), { recursive: true });
      await writeFile(cachePath, text, "utf8");
      return parsed;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
