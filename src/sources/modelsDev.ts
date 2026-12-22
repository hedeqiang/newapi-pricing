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

const MODELS_DEV_URL = "https://models.dev/api.json";

interface RawModelsDevTier {
  input?: number;
  output?: number;
  cache_read?: number;
  cache_write?: number;
  input_audio?: number;
  output_audio?: number;
  reasoning?: number;
  tier?: {
    type?: string;
    size?: number;
  };
}

interface RawModelsDevCost {
  input?: number;
  output?: number;
  cache_read?: number;
  cache_write?: number;
  input_audio?: number;
  output_audio?: number;
  reasoning?: number;
  per_image?: number;
  context_over_200k?: RawModelsDevTier;
  tiers?: RawModelsDevTier[];
}

interface RawModelsDevModel {
  id?: string;
  name?: string;
  release_date?: string;
  last_updated?: string;
  cost?: RawModelsDevCost;
  limit?: {
    context?: number;
    output?: number;
  };
}

interface RawModelsDevProvider {
  id?: string;
  name?: string;
  models?: Record<string, RawModelsDevModel>;
}

function toFiniteNonNeg(v: unknown): number | undefined {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : undefined;
}

function extractCostFields(raw: RawModelsDevTier | RawModelsDevCost): CostFields {
  const out: CostFields = {};
  const fields: Array<[keyof CostFields, unknown]> = [
    ["input", raw.input],
    ["output", raw.output],
    ["cache_read", raw.cache_read],
    ["cache_write", raw.cache_write],
    ["input_audio", raw.input_audio],
    ["output_audio", raw.output_audio],
    ["reasoning", raw.reasoning],
    ["per_image", "per_image" in raw ? raw.per_image : undefined],
  ];
  for (const [k, v] of fields) {
    const num = toFiniteNonNeg(v);
    if (num !== undefined) {
      out[k] = num;
    }
  }
  return out;
}

function parseCost(raw: RawModelsDevCost): CostSpec {
  const base = extractCostFields(raw);
  const tiers: ContextTier[] = [];

  if (Array.isArray(raw.tiers)) {
    for (const t of raw.tiers) {
      if (t?.tier?.type === "context" && typeof t.tier.size === "number" && t.tier.size > 0) {
        tiers.push({
          ...extractCostFields(t),
          threshold: t.tier.size,
        });
      }
    }
  } else if (raw.context_over_200k) {
    tiers.push({
      ...extractCostFields(raw.context_over_200k),
      threshold: 200_000,
    });
  }

  return {
    ...base,
    currency: "USD",
    ...(tiers.length > 0 ? { tiers } : {}),
  };
}

export async function fetchModelsDev(
  catalog: ProvidersCatalog,
  options: { offline?: boolean }
): Promise<{ candidates: SourceModelCandidate[]; stat: SourceFetchStat }> {
  const start = Date.now();
  try {
    const raw = await fetchJsonWithCache<Record<string, RawModelsDevProvider>>(MODELS_DEV_URL, {
      cacheKey: "models-dev",
      offline: options.offline,
      timeoutMs: 30_000,
    });

    let rawCount = 0;
    const candidates: SourceModelCandidate[] = [];

    for (const [providerId, providerData] of Object.entries(raw)) {
      const models = providerData?.models;
      if (!models || typeof models !== "object") continue;
      rawCount += Object.keys(models).length;

      const cfg = catalog.providers[providerId];
      if (!cfg) continue;

      const excludeRegexes = (cfg.excludeModels ?? []).map((p) => new RegExp(p, "i"));
      const owner = cfg.owner ?? providerId;
      const priority = cfg.priority ?? 0;
      const subscription = Boolean(cfg.subscription);

      for (const [modelId, model] of Object.entries(models)) {
        if (!model?.cost || typeof model.cost !== "object") continue;
        if (excludeRegexes.some((re) => re.test(modelId))) continue;

        const cost = parseCost(model.cost);
        if (!isExpressibleCost(cost)) continue;

        const rawDate = model.release_date ?? model.last_updated;
        const releaseDate =
          typeof rawDate === "string" && /^\d{4}-\d{2}(-\d{2})?$/.test(rawDate.trim())
            ? rawDate.trim()
            : undefined;

        candidates.push({
          id: modelId,
          provider: providerId,
          owner,
          source: "models.dev",
          name: model.name,
          priority,
          subscription,
          cost,
          contextWindow: toFiniteNonNeg(model.limit?.context),
          maxOutput: toFiniteNonNeg(model.limit?.output),
          releaseDate,
        });
      }
    }

    return {
      candidates,
      stat: {
        source: "models.dev",
        ok: true,
        rawCount,
        acceptedCount: candidates.length,
        durationMs: Date.now() - start,
      },
    };
  } catch (err) {
    return {
      candidates: [],
      stat: {
        source: "models.dev",
        ok: false,
        rawCount: 0,
        acceptedCount: 0,
        durationMs: Date.now() - start,
        error: err instanceof Error ? err.message : String(err),
      },
    };
  }
}
