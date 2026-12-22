import type {
  ContextTier,
  CostFields,
  CostSpec,
  ProviderConfig,
  ScheduleWindow,
} from "./types.js";

/**
 * Formats a non-negative finite number for NewAPI expr-lang without
 * floating-point noise (e.g. 0.30000000000000004 -> "0.3") and never in
 * scientific notation (e.g. 0.0000005 -> "0.0000005").
 */
export function formatNum(n: number): string {
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`Invalid price coefficient: ${n}`);
  }
  if (n === 0) return "0";

  // Round to 8 significant digits to eliminate IEEE-754 multiplication dust.
  const rounded = Number(n.toPrecision(8));
  if (rounded === 0) return "0";

  const fixed = rounded.toFixed(10);
  return fixed.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
}

/**
 * Formats a context threshold into NewAPI's conventional tier label token.
 * e.g. 200000 -> "200k", 32768 -> "32768", 128000 -> "128k".
 */
export function formatThresholdLabel(size: number): string {
  if (size >= 1000 && size % 1000 === 0) {
    return `${size / 1000}k`;
  }
  return String(size);
}

/**
 * Scales all monetary fields in a CostFields object by `factor` (e.g. currency -> USD).
 */
export function scaleCostFields(fields: CostFields, factor: number): CostFields {
  if (factor === 1) return { ...fields };
  const out: CostFields = {};
  const keys: Array<keyof CostFields> = [
    "input",
    "output",
    "cache_read",
    "cache_write",
    "cache_write_1h",
    "cache_write_12h",
    "input_audio",
    "output_audio",
    "reasoning",
    "per_image",
  ];
  for (const key of keys) {
    const val = fields[key];
    if (typeof val === "number" && Number.isFinite(val)) {
      out[key] = Number((val * factor).toPrecision(8));
    }
  }
  return out;
}

/**
 * Normalizes a CostSpec to USD using `exchangeRates`.
 */
export function normalizeCostToUsd(
  cost: CostSpec,
  exchangeRates: Record<string, number>
): CostSpec {
  const currency = (cost.currency ?? "USD").toUpperCase();
  if (currency === "USD") {
    return {
      ...cost,
      currency: "USD",
    };
  }
  const rate = exchangeRates[currency];
  if (!rate || rate <= 0) {
    throw new Error(`Missing exchange rate for currency "${currency}"`);
  }
  const factor = 1 / rate;
  const scaled = scaleCostFields(cost, factor);
  const tiers: ContextTier[] | undefined = cost.tiers?.map((tier) => ({
    ...scaleCostFields(tier, factor),
    threshold: tier.threshold,
  }));
  const schedule = cost.schedule
    ? {
        ...cost.schedule,
        peak: normalizeCostToUsd(cost.schedule.peak, exchangeRates),
        offPeak: normalizeCostToUsd(cost.schedule.offPeak, exchangeRates),
      }
    : undefined;

  return {
    ...scaled,
    currency: "USD",
    ...(tiers && tiers.length > 0 ? { tiers } : {}),
    ...(schedule ? { schedule } : {}),
  };
}

function buildLeafExpr(
  tierName: string,
  fields: CostFields,
  provider?: ProviderConfig,
  useReasoningAsOutput = false
): string {
  // Per-image pricing (no token input price)
  if (
    fields.input === undefined &&
    typeof fields.per_image === "number" &&
    Number.isFinite(fields.per_image)
  ) {
    const imageTier = tierName === "standard" ? "image" : tierName;
    return `tier("${imageTier}", fixed(${formatNum(fields.per_image)})) * image_count`;
  }

  const terms: string[] = [];

  const p = fields.input;
  if (typeof p === "number" && Number.isFinite(p)) {
    terms.push(`p * ${formatNum(p)}`);
  }

  if (typeof fields.cache_read === "number" && Number.isFinite(fields.cache_read)) {
    terms.push(`cr * ${formatNum(fields.cache_read)}`);
  }

  if (typeof fields.cache_write === "number" && Number.isFinite(fields.cache_write)) {
    terms.push(`cc * ${formatNum(fields.cache_write)}`);

    // Long-lived cache writes: prefer explicit value, otherwise derive from provider multiplier * input
    const explicit1h = fields.cache_write_1h;
    const derived1h =
      explicit1h !== undefined
        ? explicit1h
        : provider?.cacheWrite1h !== undefined && typeof p === "number"
          ? p * provider.cacheWrite1h
          : undefined;
    if (typeof derived1h === "number" && Number.isFinite(derived1h)) {
      terms.push(`cc1h * ${formatNum(derived1h)}`);
    }

    const explicit12h = fields.cache_write_12h;
    const derived12h =
      explicit12h !== undefined
        ? explicit12h
        : provider?.cacheWrite12h !== undefined && typeof p === "number"
          ? p * provider.cacheWrite12h
          : undefined;
    if (typeof derived12h === "number" && Number.isFinite(derived12h)) {
      terms.push(`cc12h * ${formatNum(derived12h)}`);
    }
  } else {
    // Handle explicit long-lived cache write even if short-lived cache_write is absent
    if (typeof fields.cache_write_1h === "number" && Number.isFinite(fields.cache_write_1h)) {
      terms.push(`cc1h * ${formatNum(fields.cache_write_1h)}`);
    }
    if (typeof fields.cache_write_12h === "number" && Number.isFinite(fields.cache_write_12h)) {
      terms.push(`cc12h * ${formatNum(fields.cache_write_12h)}`);
    }
  }

  if (typeof fields.input_audio === "number" && Number.isFinite(fields.input_audio)) {
    terms.push(`ai * ${formatNum(fields.input_audio)}`);
  }

  const outRate =
    useReasoningAsOutput && typeof fields.reasoning === "number"
      ? fields.reasoning
      : fields.output;
  if (typeof outRate === "number" && Number.isFinite(outRate)) {
    terms.push(`c * ${formatNum(outRate)}`);
  }

  if (typeof fields.output_audio === "number" && Number.isFinite(fields.output_audio)) {
    terms.push(`ao * ${formatNum(fields.output_audio)}`);
  }

  if (terms.length === 0) {
    throw new Error(`No expressible pricing fields for tier "${tierName}"`);
  }

  return `tier("${tierName}", ${terms.join(" + ")})`;
}

function buildTieredExpr(
  cost: CostSpec,
  provider?: ProviderConfig,
  labelPrefix = "",
  useReasoningAsOutput = false
): string {
  const validTiers = (cost.tiers ?? [])
    .filter((t) => Number.isFinite(t.threshold) && t.threshold > 0)
    .sort((a, b) => a.threshold - b.threshold);

  if (validTiers.length === 0) {
    const baseName = labelPrefix || "standard";
    return buildLeafExpr(baseName, cost, provider, useReasoningAsOutput);
  }

  const prefix = labelPrefix ? `${labelPrefix}_` : "";
  const segments: Array<{ condition?: string; expr: string }> = [];

  // First tier: [0, validTiers[0].threshold]
  const firstThreshold = validTiers[0]!.threshold;
  const firstLabel = `${prefix}0_${formatThresholdLabel(firstThreshold)}`;
  segments.push({
    condition: `len <= ${firstThreshold}`,
    expr: buildLeafExpr(firstLabel, cost, provider, useReasoningAsOutput),
  });

  // Intermediate and final tiers
  for (let i = 0; i < validTiers.length; i++) {
    const current = validTiers[i]!;
    const next = validTiers[i + 1];
    // Inherit missing fields from base cost, EXCEPT derived long-lived cache write
    // fields when the tier has its own input price (so provider multipliers re-derive
    // cc1h/cc12h for the tier's input price instead of reusing the base tier's value).
    const baseWithoutStaleDerived: CostFields = { ...cost };
    if (current.input !== undefined && current.input !== cost.input) {
      if (current.cache_write_1h === undefined) {
        delete baseWithoutStaleDerived.cache_write_1h;
      }
      if (current.cache_write_12h === undefined) {
        delete baseWithoutStaleDerived.cache_write_12h;
      }
    }
    const merged: CostFields = { ...baseWithoutStaleDerived, ...current };
    const startLabel = formatThresholdLabel(current.threshold);

    if (next) {
      const endLabel = formatThresholdLabel(next.threshold);
      const label = `${prefix}${startLabel}_${endLabel}`;
      segments.push({
        condition: `len <= ${next.threshold}`,
        expr: buildLeafExpr(label, merged, provider, useReasoningAsOutput),
      });
    } else {
      const label = `${prefix}${startLabel}_plus`;
      segments.push({
        expr: buildLeafExpr(label, merged, provider, useReasoningAsOutput),
      });
    }
  }

  // Chain right-associative ternaries
  let result = segments[segments.length - 1]!.expr;
  for (let i = segments.length - 2; i >= 0; i--) {
    const seg = segments[i]!;
    result = `${seg.condition} ? ${seg.expr} : ${result}`;
  }
  return result;
}

function hasDistinctReasoning(cost: CostSpec): boolean {
  if (
    typeof cost.reasoning === "number" &&
    typeof cost.output === "number" &&
    cost.reasoning !== cost.output
  ) {
    return true;
  }
  return (cost.tiers ?? []).some(
    (t) =>
      typeof t.reasoning === "number" &&
      typeof (t.output ?? cost.output) === "number" &&
      t.reasoning !== (t.output ?? cost.output)
  );
}

function formatToggleCondition(param: string, value: boolean | string | number): string {
  const rhs = typeof value === "string" ? `"${value}"` : String(value);
  return `param("${param}") == ${rhs}`;
}

function buildThinkingAndTierExpr(cost: CostSpec, provider?: ProviderConfig): string {
  if (provider?.thinkingToggle && hasDistinctReasoning(cost)) {
    const cond = formatToggleCondition(
      provider.thinkingToggle.param,
      provider.thinkingToggle.value
    );
    const thinkingBranch = buildTieredExpr(cost, provider, "thinking", true);
    const standardBranch = buildTieredExpr(cost, provider, "", false);
    const wrapThinking = thinkingBranch.includes("?") ? `(${thinkingBranch})` : thinkingBranch;
    const wrapStandard = standardBranch.includes("?") ? `(${standardBranch})` : standardBranch;
    return `${cond} ? ${wrapThinking} : ${wrapStandard}`;
  }

  return buildTieredExpr(cost, provider, "", false);
}

function buildScheduleCondition(win: ScheduleWindow): string {
  const parts: string[] = [];

  if (win.weekdays && win.weekdays.length > 0) {
    const sorted = [...new Set(win.weekdays)].sort((a, b) => a - b);
    const isContiguous =
      sorted.length > 1 && sorted[sorted.length - 1]! - sorted[0]! === sorted.length - 1;
    if (isContiguous) {
      parts.push(`weekday("UTC") >= ${sorted[0]} && weekday("UTC") <= ${sorted[sorted.length - 1]}`);
    } else if (sorted.length === 1) {
      parts.push(`weekday("UTC") == ${sorted[0]}`);
    } else {
      parts.push(`(${sorted.map((d) => `weekday("UTC") == ${d}`).join(" || ")})`);
    }
  }

  if (win.hours.length > 0) {
    const hourParts = win.hours.map(
      ([start, end]) => `(hour("UTC") >= ${start} && hour("UTC") < ${end})`
    );
    parts.push(hourParts.length === 1 ? hourParts[0]! : `(${hourParts.join(" || ")})`);
  }

  return parts.join(" && ");
}

/**
 * Compiles a USD-normalized CostSpec into a NewAPI v1 `tiered_expr` billing expression.
 */
export function compileBillingExpr(cost: CostSpec, provider?: ProviderConfig): string {
  if (cost.schedule) {
    const cond = buildScheduleCondition(cost.schedule.window);
    const peakInner = buildTieredExpr(
      cost.schedule.peak,
      provider,
      cost.schedule.label,
      false
    );
    const offPeakInner = buildTieredExpr(
      cost.schedule.offPeak,
      provider,
      cost.schedule.fallbackLabel,
      false
    );
    const wrapPeak = peakInner.includes("?") ? `(${peakInner})` : peakInner;
    const wrapOff = offPeakInner.includes("?") ? `(${offPeakInner})` : offPeakInner;
    return `${cond} ? ${wrapPeak} : ${wrapOff}`;
  }

  return buildThinkingAndTierExpr(cost, provider);
}

export function isExpressibleCost(cost: CostSpec): boolean {
  if (cost.schedule) {
    return isExpressibleCost(cost.schedule.peak) && isExpressibleCost(cost.schedule.offPeak);
  }
  const hasTokenInput = typeof cost.input === "number" && Number.isFinite(cost.input) && cost.input >= 0;
  const hasPerImage =
    typeof cost.per_image === "number" && Number.isFinite(cost.per_image) && cost.per_image >= 0;
  return hasTokenInput || hasPerImage;
}
