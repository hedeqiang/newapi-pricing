export type PriceSource = "override" | "models.dev" | "openrouter" | "litellm";

export interface CostFields {
  input?: number;
  output?: number;
  cache_read?: number;
  cache_write?: number;
  cache_write_1h?: number;
  cache_write_12h?: number;
  input_audio?: number;
  output_audio?: number;
  reasoning?: number;
  per_image?: number;
}

export interface ContextTier extends CostFields {
  /** Upper bound (inclusive) of the preceding tier, i.e. threshold where this tier activates (len > threshold). */
  threshold: number;
}

export interface ScheduleWindow {
  /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
  weekdays?: number[];
  /** Half-open UTC hour intervals [start, end) */
  hours: Array<[number, number]>;
}

export interface ScheduleRule {
  label: string;
  fallbackLabel: string;
  window: ScheduleWindow;
  peak: CostSpec;
  offPeak: CostSpec;
}

export interface CostSpec extends CostFields {
  currency?: string;
  tiers?: ContextTier[];
  schedule?: ScheduleRule;
}

export interface ThinkingToggle {
  param: string;
  value: boolean | string | number;
}

export interface ProviderConfig {
  priority?: number;
  owner?: string;
  currency?: string;
  subscription?: boolean;
  excludeModels?: string[];
  cacheWrite1h?: number;
  cacheWrite12h?: number;
  thinkingToggle?: ThinkingToggle;
  openrouterPrefix?: string;
  litellmProviders?: string[];
}

export interface ProvidersCatalog {
  version: number;
  exchangeRates: Record<string, number>;
  providers: Record<string, ProviderConfig>;
}

export interface OverrideEntry {
  provider?: string;
  name?: string;
  disabled?: boolean;
  cost?: CostSpec;
  /** Escape hatch: publish an exact NewAPI billing_expr string verbatim. */
  billingExpr?: string;
  contextWindow?: number;
  maxOutput?: number;
  releaseDate?: string;
  notes?: string;
}

export interface OverridesFile {
  models: Record<string, OverrideEntry>;
}

export interface SourceModelCandidate {
  id: string;
  provider: string;
  owner: string;
  source: PriceSource;
  name?: string;
  priority: number;
  subscription: boolean;
  cost: CostSpec;
  contextWindow?: number;
  maxOutput?: number;
  releaseDate?: string;
  billingExpr?: string;
}

export interface NormalizedModel {
  id: string;
  provider: string;
  owner: string;
  source: PriceSource;
  enrichedBy?: PriceSource[];
  name?: string;
  cost: CostSpec;
  contextWindow?: number;
  maxOutput?: number;
  releaseDate?: string;
  billingMode: "tiered_expr";
  billingExpr: string;
}

export interface NewApiRatioConfig {
  success: true;
  message: string;
  data: {
    billing_mode: Record<string, "tiered_expr">;
    billing_expr: Record<string, string>;
  };
}

export interface SourceFetchStat {
  source: PriceSource;
  ok: boolean;
  rawCount: number;
  acceptedCount: number;
  durationMs: number;
  error?: string;
}

export interface Manifest {
  version: number;
  generatedAt: string;
  hash: string;
  exchangeRates: Record<string, number>;
  stats: {
    totalModels: number;
    providers: number;
    bySource: Record<string, number>;
    enrichedModels: number;
  };
  sources: SourceFetchStat[];
  warnings: string[];
}
