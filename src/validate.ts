import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Manifest, NewApiRatioConfig } from "./types.js";

const DIST_DIR = join(process.cwd(), "dist");

function hasBalancedDelimiters(expr: string): boolean {
  let parens = 0;
  let inQuotes = false;
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '"' && expr[i - 1] !== "\\") {
      inQuotes = !inQuotes;
      continue;
    }
    if (inQuotes) continue;
    if (ch === "(") parens++;
    if (ch === ")") parens--;
    if (parens < 0) return false;
  }
  return parens === 0 && !inQuotes;
}

export function validateBillingExpr(modelId: string, expr: string): string[] {
  const errors: string[] = [];
  if (!expr || typeof expr !== "string") {
    errors.push(`${modelId}: empty or non-string expression`);
    return errors;
  }
  if (!expr.includes('tier("')) {
    errors.push(`${modelId}: expression missing tier("...") wrapper: ${expr}`);
  }
  if (/\b(NaN|Infinity|undefined|null)\b/.test(expr)) {
    errors.push(`${modelId}: expression contains invalid literal: ${expr}`);
  }
  if (/\d[eE][+-]?\d/.test(expr)) {
    errors.push(`${modelId}: expression contains scientific notation: ${expr}`);
  }
  if (!hasBalancedDelimiters(expr)) {
    errors.push(`${modelId}: expression has unbalanced parens or quotes: ${expr}`);
  }
  return errors;
}

async function main(): Promise<void> {
  const ratioPath = join(DIST_DIR, "api", "newapi", "ratio_config-v1-base.json");
  const manifestPath = join(DIST_DIR, "api", "manifest.json");

  const [ratioRaw, manifestRaw] = await Promise.all([
    readFile(ratioPath, "utf8"),
    readFile(manifestPath, "utf8"),
  ]);

  const ratio = JSON.parse(ratioRaw) as NewApiRatioConfig;
  const manifest = JSON.parse(manifestRaw) as Manifest;

  const errors: string[] = [];

  if (ratio.success !== true) {
    errors.push("ratio_config.success must be true");
  }

  const modeKeys = Object.keys(ratio.data?.billing_mode ?? {});
  const exprKeys = Object.keys(ratio.data?.billing_expr ?? {});

  if (modeKeys.length !== exprKeys.length) {
    errors.push(
      `billing_mode (${modeKeys.length}) and billing_expr (${exprKeys.length}) key counts differ`
    );
  }
  if (exprKeys.length < 200) {
    errors.push(`Too few models generated (${exprKeys.length} < 200); possible upstream failure`);
  }

  for (const id of exprKeys) {
    if (ratio.data.billing_mode[id] !== "tiered_expr") {
      errors.push(`${id}: billing_mode is "${ratio.data.billing_mode[id]}", expected "tiered_expr"`);
    }
    errors.push(...validateBillingExpr(id, ratio.data.billing_expr[id]!));
  }

  if (errors.length > 0) {
    console.error(`[validate] Found ${errors.length} error(s):`);
    for (const err of errors.slice(0, 30)) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `[validate] OK — verified ${exprKeys.length} models across ${manifest.stats.providers} providers (hash=${manifest.hash.slice(0, 12)}).`
  );
}

main().catch((err) => {
  console.error("[validate] Failed:", err);
  process.exit(1);
});
