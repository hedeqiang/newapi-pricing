import { isExpressibleCost } from "../billing.js";
import type {
  ContextTier,
  CostFields,
  CostSpec,
  ProvidersCatalog,
  SourceFetchStat,
  SourceModelCandidate,
} from "../types.js";
import { fetchJsonWithCache } from "./fetch.js";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/models";
const PER_MILLION = 1_000_000;

interface RawOpenRouterOverride {
  min_prompt_tokens?: number;
  prompt?: string | number;
  completion?: string | number;
  input_cache_read?: string | number;
  input_cache_write?: string | number;
  input_cache_write_1h?: string | number;
  audio?: string | number;
  audio_output?: string | number;
}

interface RawOpenRouterPricing {
  prompt?: string | number;
  completion?: string | number;
  input_cache_read?: string | number;
  input_cache_write?: string | number;
  input_cache_write_1h?: string | number;
  audio?: string | number;
  audio_output?: string | number;
  image?: string | number;
  overrides?: RawOpenRouterOverride[];
}

interface RawOpenRouterModel {
  id: string;
  name?: string;
  created?: number;
  context_length?: number;
  top_provider?: {
    max_completion_tokens?: number | null;
  };
  pricing?: RawOpenRouterPricing;
}

function parsePerTokenToPerMillion(v: string | number | undefined): number | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  const num = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Number((num * PER_MILLION).toPrecision(8));
}

function parsePerUnit(v: string | number | undefined): number | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  const num = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Number(num.toPrecision(8));
}

/**
 * Normalizes OpenRouter model slugs into direct first-party API model IDs.
 * Most notably, Anthropic's official API uses hyphens (`claude-opus-5-6`)
 * while OpenRouter uses dots (`anthropic/claude-opus-5.6`).
 */
export function normalizeOpenRouterModelId(providerId: string, rawSlug: string): string {
  if (providerId === "anthropic") {
    return rawSlug.replace(/(claude-[a-z-]+-\d+)\.(\d+)/g, "$1-$2");
  }
  return rawSlug;
}

function extractPricingFields(
  p: RawOpenRouterPricing | RawOpenRouterOverride
): CostFields {
  const out: CostFields = {};
  const input = parsePerTokenToPerMillion(p.prompt);
  const output = parsePerTokenToPerMillion(p.completion);
  const cacheRead = parsePerTokenToPerMillion(p.input_cache_read);
  const cacheWrite = parsePerTokenToPerMillion(p.input_cache_write);
  const cacheWrite1h = parsePerTokenToPerMillion(p.input_cache_write_1h);
  const inputAudio = parsePerTokenToPerMillion(p.audio);
  const outputAudio = parsePerTokenToPerMillion(p.audio_output);

  if (input !== undefined) out.input = input;
  if (output !== undefined) out.output = output;
  if (cacheRead !== undefined) out.cache_read = cacheRead;
  if (cacheWrite !== undefined) out.cache_write = cacheWrite;
  if (cacheWrite1h !== undefined) out.cache_write_1h = cacheWrite1h;
  if (inputAudio !== undefined) out.input_audio = inputAudio;
  if (outputAudio !== undefined) out.output_audio = outputAudio;

  if (input === undefined && "image" in p) {
    const perImage = parsePerUnit(p.image);
    if (perImage !== undefined && perImage > 0) {
      out.per_image = perImage;
    }
  }

  return out;
}

export async function fetchOpenRouter(
  catalog: ProvidersCatalog,
  options: { offline?: boolean }
): Promise<{ candidates: SourceModelCandidate[]; stat: SourceFetchStat }> {
  const start = Date.now();
  try {
    const raw = await fetchJsonWithCache<{ data?: RawOpenRouterModel[] }>(OPENROUTER_URL, {
      cacheKey: "openrouter",
      offline: options.offline,
      timeoutMs: 25_000,
    });

    const models = Array.isArray(raw?.data) ? raw.data : [];

    // Build prefix -> providerId lookup from providers.json
    const prefixMap = new Map<string, string>();
    for (const [providerId, cfg] of Object.entries(catalog.providers)) {
      if (cfg.openrouterPrefix) {
        prefixMap.set(cfg.openrouterPrefix.toLowerCase(), providerId);
      }
    }

    const candidates: SourceModelCandidate[] = [];

    for (const m of models) {
      if (!m?.id || !m.pricing) continue;
      // Skip shadow/aggregator prefixes and routing suffixes like :free, :batch, :nitro, :exacto
      if (m.id.startsWith("~") || m.id.includes(":")) continue;

      const slashIdx = m.id.indexOf("/");
      if (slashIdx <= 0) continue;

      const prefix = m.id.slice(0, slashIdx).toLowerCase();
      const rawSlug = m.id.slice(slashIdx + 1);
      const providerId = prefixMap.get(prefix);
      if (!providerId) continue;

      const cfg = catalog.providers[providerId]!;
      const modelId = normalizeOpenRouterModelId(providerId, rawSlug);

      const excludeRegexes = (cfg.excludeModels ?? []).map((p) => new RegExp(p, "i"));
      if (excludeRegexes.some((re) => re.test(modelId))) continue;

      const base = extractPricingFields(m.pricing);
      const tiers: ContextTier[] = [];
      if (Array.isArray(m.pricing.overrides)) {
        for (const ov of m.pricing.overrides) {
          if (typeof ov.min_prompt_tokens === "number" && ov.min_prompt_tokens > 0) {
            tiers.push({
              ...extractPricingFields(ov),
              threshold: ov.min_prompt_tokens,
            });
          }
        }
      }

      const cost: CostSpec = {
        ...base,
        currency: "USD",
        ...(tiers.length > 0 ? { tiers } : {}),
      };

      if (!isExpressibleCost(cost)) continue;

      const releaseDate =
        typeof m.created === "number" && Number.isFinite(m.created) && m.created > 0
          ? new Date(m.created * 1000).toISOString().slice(0, 10)
          : undefined;

      candidates.push({
        id: modelId,
        provider: providerId,
        owner: cfg.owner ?? providerId,
        source: "openrouter",
        name: m.name,
        priority: cfg.priority ?? 0,
        subscription: Boolean(cfg.subscription),
        cost,
        contextWindow:
          typeof m.context_length === "number" && m.context_length > 0
            ? m.context_length
            : undefined,
        maxOutput:
          typeof m.top_provider?.max_completion_tokens === "number" &&
          m.top_provider.max_completion_tokens > 0
            ? m.top_provider.max_completion_tokens
            : undefined,
        releaseDate,
      });
    }

    return {
      candidates,
      stat: {
        source: "openrouter",
        ok: true,
        rawCount: models.length,
        acceptedCount: candidates.length,
        durationMs: Date.now() - start,
      },
    };
  } catch (err) {
    return {
      candidates: [],
      stat: {
        source: "openrouter",
        ok: false,
        rawCount: 0,
        acceptedCount: 0,
        durationMs: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
      },
    };
  }
}
