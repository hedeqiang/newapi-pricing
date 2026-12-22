import { compileBillingExpr, isExpressibleCost, normalizeCostToUsd } from "./billing.js";
import type {
  CostSpec,
  NormalizedModel,
  OverridesFile,
  PriceSource,
  ProvidersCatalog,
  SourceModelCandidate,
} from "./types.js";

const SOURCE_RANK: Record<PriceSource, number> = {
  override: 4,
  "models.dev": 3,
  openrouter: 2,
  litellm: 1,
};

function compareCandidates(a: SourceModelCandidate, b: SourceModelCandidate): number {
  // 1. Source priority: override > models.dev > openrouter > litellm
  if (SOURCE_RANK[a.source] !== SOURCE_RANK[b.source]) {
    return SOURCE_RANK[b.source] - SOURCE_RANK[a.source];
  }
  // 2. Pay-as-you-go over subscription plans
  if (a.subscription !== b.subscription) {
    return a.subscription ? 1 : -1;
  }
  // 3. Provider priority (higher wins)
  if (a.priority !== b.priority) {
    return b.priority - a.priority;
  }
  // 4. Deterministic tie-breaker by provider id
  return a.provider.localeCompare(b.provider);
}

/**
 * Enriches missing optional fields (like cache_write_1h, cache_read, cache_write,
 * contextWindow, maxOutput) from lower-priority sources ONLY when the base input/output
 * prices match (to prevent mixing incompatible tiers or regional prices).
 */
function enrichMissingFields(
  primary: SourceModelCandidate,
  secondary: SourceModelCandidate
): boolean {
  const pCost = primary.cost;
  const sCost = secondary.cost;

  const sameBasePrice =
    pCost.input !== undefined &&
    sCost.input !== undefined &&
    Math.abs(pCost.input - sCost.input) < 1e-6 &&
    (pCost.output === undefined ||
      sCost.output === undefined ||
      Math.abs(pCost.output - sCost.output) < 1e-6);

  if (!sameBasePrice) return false;

  let changed = false;

  if (pCost.cache_read === undefined && sCost.cache_read !== undefined) {
    pCost.cache_read = sCost.cache_read;
    changed = true;
  }
  if (pCost.cache_write === undefined && sCost.cache_write !== undefined) {
    pCost.cache_write = sCost.cache_write;
    changed = true;
  }
  if (pCost.cache_write_1h === undefined && sCost.cache_write_1h !== undefined) {
    pCost.cache_write_1h = sCost.cache_write_1h;
    changed = true;
  }
  if (
    (!pCost.tiers || pCost.tiers.length === 0) &&
    sCost.tiers &&
    sCost.tiers.length > 0
  ) {
    pCost.tiers = sCost.tiers;
    changed = true;
  } else if (pCost.tiers && sCost.tiers) {
    for (const pTier of pCost.tiers) {
      const sTier = sCost.tiers.find((t) => t.threshold === pTier.threshold);
      if (
        sTier &&
        pTier.cache_write_1h === undefined &&
        sTier.cache_write_1h !== undefined
      ) {
        pTier.cache_write_1h = sTier.cache_write_1h;
        changed = true;
      }
    }
  }
  if (primary.contextWindow === undefined && secondary.contextWindow !== undefined) {
    primary.contextWindow = secondary.contextWindow;
  }
  if (primary.maxOutput === undefined && secondary.maxOutput !== undefined) {
    primary.maxOutput = secondary.maxOutput;
  }

  return changed;
}

function releaseDateSortKey(date?: string): string {
  if (!date) return "";
  // Pad YYYY-MM to YYYY-MM-00 so YYYY-MM-DD sorts cleanly above YYYY-MM of same month
  return date.length === 7 ? `${date}-00` : date;
}

function compareByReleaseDateDesc(a: NormalizedModel, b: NormalizedModel): number {
  const ka = releaseDateSortKey(a.releaseDate);
  const kb = releaseDateSortKey(b.releaseDate);
  if (ka !== kb) {
    if (!ka) return 1;
    if (!kb) return -1;
    return kb.localeCompare(ka);
  }
  return a.id.localeCompare(b.id);
}

export interface MergeResult {
  models: NormalizedModel[];
  byProvider: Map<string, NormalizedModel[]>;
  warnings: string[];
  enrichedCount: number;
}

export function mergeAndCompile(
  allCandidates: SourceModelCandidate[],
  catalog: ProvidersCatalog,
  overrides: OverridesFile
): MergeResult {
  const warnings: string[] = [];
  const grouped = new Map<string, SourceModelCandidate[]>();

  for (const c of allCandidates) {
    const list = grouped.get(c.id);
    if (list) {
      list.push(c);
    } else {
      grouped.set(c.id, [c]);
    }
  }

  // Handle disabled overrides and new override-only models
  const overrideModels = overrides.models ?? {};
  for (const [modelId, ov] of Object.entries(overrideModels)) {
    if (ov.disabled) {
      grouped.delete(modelId);
      continue;
    }
    if (!grouped.has(modelId)) {
      if (!ov.cost && !ov.billingExpr) {
        warnings.push(`override "${modelId}" has neither cost nor billingExpr; skipped`);
        continue;
      }
      const providerId = ov.provider ?? "custom";
      const cfg = catalog.providers[providerId];
      grouped.set(modelId, [
        {
          id: modelId,
          provider: providerId,
          owner: cfg?.owner ?? providerId,
          source: "override",
          name: ov.name,
          priority: 1000,
          subscription: false,
          cost: ov.cost ?? { currency: "USD" },
          contextWindow: ov.contextWindow,
          maxOutput: ov.maxOutput,
          releaseDate: ov.releaseDate,
          billingExpr: ov.billingExpr,
        },
      ]);
    }
  }

  const normalized: NormalizedModel[] = [];
  const byProvider = new Map<string, NormalizedModel[]>();
  let enrichedCount = 0;

  const sortedIds = [...grouped.keys()].sort((a, b) => a.localeCompare(b));

  for (const modelId of sortedIds) {
    const list = grouped.get(modelId)!;
    list.sort(compareCandidates);

    // Clone the winning candidate so enrichment doesn't mutate inputs
    const winner: SourceModelCandidate = {
      ...list[0]!,
      cost: structuredClone(list[0]!.cost),
    };

    const enrichedBy = new Set<PriceSource>();

    // Enrich missing cache/tier metadata and releaseDate from lower-priority sources
    for (let i = 1; i < list.length; i++) {
      const alt = list[i]!;
      if (!winner.releaseDate && alt.releaseDate) {
        winner.releaseDate = alt.releaseDate;
      }
      if (alt.source !== winner.source && enrichMissingFields(winner, alt)) {
        enrichedBy.add(alt.source);
      }
    }

    // Apply partial or full override on top of existing upstream model
    const ov = overrideModels[modelId];
    let rawExprOverride = winner.billingExpr;
    if (ov && !ov.disabled && winner.source !== "override") {
      if (ov.provider) {
        winner.provider = ov.provider;
        winner.owner = catalog.providers[ov.provider]?.owner ?? ov.provider;
      }
      if (ov.name) winner.name = ov.name;
      if (ov.contextWindow !== undefined) winner.contextWindow = ov.contextWindow;
      if (ov.maxOutput !== undefined) winner.maxOutput = ov.maxOutput;
      if (ov.releaseDate !== undefined) winner.releaseDate = ov.releaseDate;
      if (ov.cost) {
        // If override declares a different currency, replace wholesale; otherwise merge fields
        if (ov.cost.currency && ov.cost.currency.toUpperCase() !== "USD") {
          winner.cost = structuredClone(ov.cost);
        } else {
          winner.cost = { ...winner.cost, ...structuredClone(ov.cost) };
        }
      }
      if (ov.billingExpr) {
        rawExprOverride = ov.billingExpr;
      }
      winner.source = "override";
    }

    const providerCfg = catalog.providers[winner.provider];

    let usdCost: CostSpec;
    try {
      usdCost = normalizeCostToUsd(winner.cost, catalog.exchangeRates);
    } catch (err) {
      warnings.push(
        `model "${modelId}" (${winner.provider}): ${err instanceof Error ? err.message : String(err)}`
      );
      continue;
    }

    let billingExpr: string;
    if (rawExprOverride) {
      billingExpr = rawExprOverride;
    } else {
      if (!isExpressibleCost(usdCost)) {
        warnings.push(`model "${modelId}" (${winner.provider}): cost is not expressible; skipped`);
        continue;
      }
      try {
        billingExpr = compileBillingExpr(usdCost, providerCfg);
      } catch (err) {
        warnings.push(
          `model "${modelId}" (${winner.provider}): compile error: ${err instanceof Error ? err.message : String(err)}`
        );
        continue;
      }
    }

    if (enrichedBy.size > 0) {
      enrichedCount++;
    }

    const item: NormalizedModel = {
      id: modelId,
      provider: winner.provider,
      owner: winner.owner,
      source: winner.source,
      ...(enrichedBy.size > 0 ? { enrichedBy: [...enrichedBy] } : {}),
      ...(winner.name ? { name: winner.name } : {}),
      cost: usdCost,
      ...(winner.contextWindow ? { contextWindow: winner.contextWindow } : {}),
      ...(winner.maxOutput ? { maxOutput: winner.maxOutput } : {}),
      ...(winner.releaseDate ? { releaseDate: winner.releaseDate } : {}),
      billingMode: "tiered_expr",
      billingExpr,
    };

    normalized.push(item);

    const providerList = byProvider.get(winner.provider);
    if (providerList) {
      providerList.push(item);
    } else {
      byProvider.set(winner.provider, [item]);
    }
  }

  normalized.sort(compareByReleaseDateDesc);
  for (const list of byProvider.values()) {
    list.sort(compareByReleaseDateDesc);
  }

  return { models: normalized, byProvider, warnings, enrichedCount };
}
