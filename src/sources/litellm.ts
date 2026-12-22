import { isExpressibleCost } from "../billing.js";
import type {
  ContextTier,
  CostSpec,
  ProvidersCatalog,
  SourceFetchStat,
  SourceModelCandidate,
} from "../types.js";
import { fetchJsonWithCache } from "./fetch.js";

const LITELLM_URL =
  "https://raw.githubusercontent.com/BerriAI/litellm/main/model_prices_and_context_window.json";
const PER_MILLION = 1_000_000;

interface RawLiteLlmEntry {
  litellm_provider?: string;
  mode?: string;
  max_input_tokens?: number;
  max_tokens?: number;
  max_output_tokens?: number;
  input_cost_per_token?: number;
  output_cost_per_token?: number;
  cache_read_input_token_cost?: number;
  cache_creation_input_token_cost?: number;
  cache_creation_input_token_cost_above_1hr?: number;
  input_cost_per_audio_token?: number;
  output_cost_per_audio_token?: number;
  output_cost_per_image?: number;
  input_cost_per_token_above_128k_tokens?: number;
  output_cost_per_token_above_128k_tokens?: number;
  input_cost_per_token_above_200k_tokens?: number;
  output_cost_per_token_above_200k_tokens?: number;
  cache_read_input_token_cost_above_200k_tokens?: number;
  cache_creation_input_token_cost_above_200k_tokens?: number;
  input_cost_per_token_above_272k_tokens?: number;
  output_cost_per_token_above_272k_tokens?: number;
}

const ALLOWED_MODES = new Set(["chat", "completion", "responses", "image_generation"]);

function perMillion(v: unknown): number | undefined {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return undefined;
  return Number((v * PER_MILLION).toPrecision(8));
}

function nonNeg(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined;
}

/**
 * Extracts a YYYY-MM-DD release date from common versioned model ID suffixes
 * such as `-2025-08-07`, `-20260205`, or `-260215`.
 */
export function inferReleaseDateFromId(modelId: string): string | undefined {
  const iso = modelId.match(/(?:^|[-_])(20[2-3]\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?:$|[-_])/);
  if (iso) {
    return `${iso[1]}-${iso[2]}-${iso[3]}`;
  }
  const compact8 = modelId.match(/(?:^|[-_])(20[2-3]\d)(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:$|[-_])/);
  if (compact8) {
    return `${compact8[1]}-${compact8[2]}-${compact8[3]}`;
  }
  const compact6 = modelId.match(/(?:^|[-_])(2[3-9])(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])(?:$|[-_])/);
  if (compact6) {
    return `20${compact6[1]}-${compact6[2]}-${compact6[3]}`;
  }
  return undefined;
}

export async function fetchLiteLlm(
  catalog: ProvidersCatalog,
  options: { offline?: boolean }
): Promise<{ candidates: SourceModelCandidate[]; stat: SourceFetchStat }> {
  const start = Date.now();
  try {
    const raw = await fetchJsonWithCache<Record<string, RawLiteLlmEntry>>(LITELLM_URL, {
      cacheKey: "litellm",
      offline: options.offline,
      timeoutMs: 30_000,
    });

    const providerMap = new Map<string, string>();
    for (const [providerId, cfg] of Object.entries(catalog.providers)) {
      for (const lp of cfg.litellmProviders ?? []) {
        providerMap.set(lp.toLowerCase(), providerId);
      }
    }

    const entries = Object.entries(raw);
    const candidates: SourceModelCandidate[] = [];

    for (const [rawId, entry] of entries) {
      if (rawId === "sample_spec" || !entry || typeof entry !== "object") continue;
      if (!entry.litellm_provider) continue;
      if (entry.mode && !ALLOWED_MODES.has(entry.mode)) continue;

      // Skip cloud/reseller prefixed IDs, fine-tune prefixes, and batch variants
      if (
        rawId.includes("/") ||
        rawId.startsWith("ft:") ||
        rawId.includes(":batch") ||
        rawId.startsWith("anthropic.") ||
        rawId.startsWith("us.") ||
        rawId.startsWith("eu.") ||
        rawId.startsWith("global.") ||
        rawId.startsWith("in.") ||
        rawId.startsWith("us-gov.")
      ) {
        continue;
      }

      const providerId = providerMap.get(entry.litellm_provider.toLowerCase());
      if (!providerId) continue;

      const cfg = catalog.providers[providerId]!;
      const excludeRegexes = (cfg.excludeModels ?? []).map((p) => new RegExp(p, "i"));
      if (excludeRegexes.some((re) => re.test(rawId))) continue;

      const input = perMillion(entry.input_cost_per_token);
      const output = perMillion(entry.output_cost_per_token);
      const cacheRead = perMillion(entry.cache_read_input_token_cost);
      const cacheWrite = perMillion(entry.cache_creation_input_token_cost);
      const cacheWrite1h = perMillion(entry.cache_creation_input_token_cost_above_1hr);
      const inputAudio = perMillion(entry.input_cost_per_audio_token);
      const outputAudio = perMillion(entry.output_cost_per_audio_token);
      const perImage = input === undefined ? nonNeg(entry.output_cost_per_image) : undefined;

      const tiers: ContextTier[] = [];
      const addTier = (
        threshold: number,
        tIn: unknown,
        tOut: unknown,
        tCr?: unknown,
        tCc?: unknown
      ) => {
        const ti = perMillion(tIn);
        const to = perMillion(tOut);
        if (ti !== undefined || to !== undefined) {
          tiers.push({
            threshold,
            ...(ti !== undefined ? { input: ti } : {}),
            ...(to !== undefined ? { output: to } : {}),
            ...(perMillion(tCr) !== undefined ? { cache_read: perMillion(tCr) } : {}),
            ...(perMillion(tCc) !== undefined ? { cache_write: perMillion(tCc) } : {}),
          });
        }
      };

      addTier(
        128_000,
        entry.input_cost_per_token_above_128k_tokens,
        entry.output_cost_per_token_above_128k_tokens
      );
      addTier(
        200_000,
        entry.input_cost_per_token_above_200k_tokens,
        entry.output_cost_per_token_above_200k_tokens,
        entry.cache_read_input_token_cost_above_200k_tokens,
        entry.cache_creation_input_token_cost_above_200k_tokens
      );
      addTier(
        272_000,
        entry.input_cost_per_token_above_272k_tokens,
        entry.output_cost_per_token_above_272k_tokens
      );

      const cost: CostSpec = {
        currency: "USD",
        ...(input !== undefined ? { input } : {}),
        ...(output !== undefined ? { output } : {}),
        ...(cacheRead !== undefined ? { cache_read: cacheRead } : {}),
        ...(cacheWrite !== undefined ? { cache_write: cacheWrite } : {}),
        ...(cacheWrite1h !== undefined ? { cache_write_1h: cacheWrite1h } : {}),
        ...(inputAudio !== undefined ? { input_audio: inputAudio } : {}),
        ...(outputAudio !== undefined ? { output_audio: outputAudio } : {}),
        ...(perImage !== undefined && perImage > 0 ? { per_image: perImage } : {}),
        ...(tiers.length > 0 ? { tiers } : {}),
      };

      if (!isExpressibleCost(cost)) continue;

      candidates.push({
        id: rawId,
        provider: providerId,
        owner: cfg.owner ?? providerId,
        source: "litellm",
        priority: cfg.priority ?? 0,
        subscription: Boolean(cfg.subscription),
        cost,
        contextWindow: nonNeg(entry.max_input_tokens),
        maxOutput: nonNeg(entry.max_output_tokens ?? entry.max_tokens),
        releaseDate: inferReleaseDateFromId(rawId),
      });
    }

    return {
      candidates,
      stat: {
        source: "litellm",
        ok: true,
        rawCount: entries.length,
        acceptedCount: candidates.length,
        durationMs: Date.now() - start,
      },
    };
  } catch (err) {
    return {
      candidates: [],
      stat: {
        source: "litellm",
        ok: false,
        rawCount: 0,
        acceptedCount: 0,
        durationMs: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
      },
    };
  }
}
