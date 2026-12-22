import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { mergeAndCompile } from "./merge.js";
import { renderFaviconSvg, renderIndexHtml } from "./site.js";
import { fetchLiteLlm } from "./sources/litellm.js";
import { fetchModelsDev } from "./sources/modelsDev.js";
import { fetchOpenRouter } from "./sources/openrouter.js";
import type {
  Manifest,
  NewApiRatioConfig,
  NormalizedModel,
  OverridesFile,
  ProvidersCatalog,
} from "./types.js";

const ROOT = process.cwd();
const DATA_DIR = join(ROOT, "data");
const DIST_DIR = join(ROOT, "dist");

function buildRatioConfig(models: NormalizedModel[]): NewApiRatioConfig {
  const billing_mode: Record<string, "tiered_expr"> = {};
  const billing_expr: Record<string, string> = {};
  const sorted = [...models].sort((a, b) => a.id.localeCompare(b.id));
  for (const m of sorted) {
    billing_mode[m.id] = m.billingMode;
    billing_expr[m.id] = m.billingExpr;
  }
  return {
    success: true,
    message: "",
    data: {
      billing_mode,
      billing_expr,
    },
  };
}

async function writeJson(filePath: string, data: unknown): Promise<void> {
  await writeFile(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

async function main(): Promise<void> {
  const offline = process.argv.includes("--offline");
  console.log(`[newapi-pricing] Building pricing feed (offline=${offline})...`);

  const [catalogRaw, overridesRaw] = await Promise.all([
    readFile(join(DATA_DIR, "providers.json"), "utf8"),
    readFile(join(DATA_DIR, "overrides.json"), "utf8"),
  ]);
  const catalog = JSON.parse(catalogRaw) as ProvidersCatalog;
  const overrides = JSON.parse(overridesRaw) as OverridesFile;

  // Fetch all upstream sources in parallel
  const [modelsDevRes, openRouterRes, liteLlmRes] = await Promise.all([
    fetchModelsDev(catalog, { offline }),
    fetchOpenRouter(catalog, { offline }),
    fetchLiteLlm(catalog, { offline }),
  ]);

  const sourceStats = [modelsDevRes.stat, openRouterRes.stat, liteLlmRes.stat];
  for (const s of sourceStats) {
    if (s.ok) {
      console.log(
        `  ✓ ${s.source}: accepted ${s.acceptedCount} / ${s.rawCount} raw (${s.durationMs}ms)`
      );
    } else {
      console.warn(`  ✗ ${s.source}: FAILED (${s.durationMs}ms) — ${s.error}`);
    }
  }

  const okCount = sourceStats.filter((s) => s.ok).length;
  if (okCount === 0) {
    throw new Error("All upstream sources failed; aborting build.");
  }

  const allCandidates = [
    ...modelsDevRes.candidates,
    ...openRouterRes.candidates,
    ...liteLlmRes.candidates,
  ];

  const { models, byProvider, warnings, enrichedCount } = mergeAndCompile(
    allCandidates,
    catalog,
    overrides
  );

  for (const s of sourceStats) {
    if (!s.ok) {
      warnings.push(`source "${s.source}" failed: ${s.error}`);
    }
  }

  const ratioConfig = buildRatioConfig(models);
  const contentHash = createHash("sha256")
    .update(JSON.stringify(ratioConfig))
    .digest("hex");

  const bySource: Record<string, number> = {};
  for (const m of models) {
    bySource[m.source] = (bySource[m.source] ?? 0) + 1;
  }

  const generatedAt = new Date().toISOString();
  const manifest: Manifest = {
    version: 1,
    generatedAt,
    hash: contentHash,
    exchangeRates: catalog.exchangeRates,
    stats: {
      totalModels: models.length,
      providers: byProvider.size,
      bySource,
      enrichedModels: enrichedCount,
    },
    sources: sourceStats,
    warnings,
  };

  // Clean and write dist/
  await rm(DIST_DIR, { recursive: true, force: true });
  const newapiDir = join(DIST_DIR, "api", "newapi");
  const providersDir = join(newapiDir, "providers");
  await mkdir(providersDir, { recursive: true });

  await Promise.all([
    writeJson(join(newapiDir, "ratio_config-v1-base.json"), ratioConfig),
    // Extensionless alias matching New API's built-in "ratio_config" (/api/ratio_config) sync endpoint
    writeJson(join(DIST_DIR, "api", "ratio_config"), ratioConfig),
    writeJson(join(DIST_DIR, "api", "prices.json"), {
      version: 1,
      generatedAt,
      hash: contentHash,
      count: models.length,
      models,
    }),
    writeJson(join(DIST_DIR, "api", "manifest.json"), manifest),
    writeFile(join(DIST_DIR, "index.html"), renderIndexHtml(manifest), "utf8"),
    writeFile(join(DIST_DIR, "favicon.svg"), renderFaviconSvg(), "utf8"),
    writeFile(join(DIST_DIR, ".nojekyll"), "", "utf8"),
  ]);

  // Write per-provider NewAPI ratio configs
  await Promise.all(
    [...byProvider.entries()].map(async ([providerId, providerModels]) => {
      const dir = join(providersDir, providerId);
      await mkdir(dir, { recursive: true });
      await writeJson(join(dir, "ratio_config-v1-base.json"), buildRatioConfig(providerModels));
    })
  );

  console.log(
    `[newapi-pricing] Built ${models.length} models across ${byProvider.size} providers (enriched: ${enrichedCount}, warnings: ${warnings.length}).`
  );
  console.log(`[newapi-pricing] Breakdown by source:`, bySource);
}

main().catch((err) => {
  console.error("[newapi-pricing] Build failed:", err);
  process.exit(1);
});
