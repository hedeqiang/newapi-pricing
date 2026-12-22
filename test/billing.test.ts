import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compileBillingExpr, formatNum, normalizeCostToUsd } from "../src/billing.js";
import { normalizeOpenRouterModelId } from "../src/sources/openrouter.js";

describe("formatNum", () => {
  it("strips floating point dust and avoids scientific notation", () => {
    assert.equal(formatNum(0), "0");
    assert.equal(formatNum(0.1 + 0.2), "0.3");
    assert.equal(formatNum(4), "4");
    assert.equal(formatNum(0.0000005), "0.0000005");
    assert.equal(formatNum(6.25), "6.25");
  });
});

describe("compileBillingExpr", () => {
  it("compiles Anthropic flat pricing with 1h cache write multiplier", () => {
    const expr = compileBillingExpr(
      { input: 4, output: 20, cache_read: 0.2, cache_write: 5 },
      { cacheWrite1h: 2 }
    );
    assert.equal(
      expr,
      'tier("standard", p * 4 + cr * 0.2 + cc * 5 + cc1h * 8 + c * 20)'
    );
  });

  it("compiles OpenAI tiered pricing with 12h cache write multiplier", () => {
    const expr = compileBillingExpr(
      {
        input: 5,
        output: 30,
        cache_read: 0.5,
        cache_write: 6.25,
        tiers: [
          {
            threshold: 272000,
            input: 10,
            output: 45,
            cache_read: 1,
            cache_write: 12.5,
          },
        ],
      },
      { cacheWrite12h: 2.5 }
    );
    assert.equal(
      expr,
      'len <= 272000 ? tier("0_272k", p * 5 + cr * 0.5 + cc * 6.25 + cc12h * 12.5 + c * 30) : tier("272k_plus", p * 10 + cr * 1 + cc * 12.5 + cc12h * 25 + c * 45)'
    );
  });

  it("compiles Alibaba thinkingToggle nested with context tiers", () => {
    const expr = compileBillingExpr(
      {
        input: 0.4,
        output: 1.2,
        reasoning: 4,
        cache_read: 0.08,
        cache_write: 0.5,
        tiers: [
          {
            threshold: 256000,
            input: 1.2,
            output: 3.6,
            reasoning: 12,
            cache_read: 0.24,
            cache_write: 1.5,
          },
        ],
      },
      { thinkingToggle: { param: "enable_thinking", value: true } }
    );
    assert.equal(
      expr,
      'param("enable_thinking") == true ? (len <= 256000 ? tier("thinking_0_256k", p * 0.4 + cr * 0.08 + cc * 0.5 + c * 4) : tier("thinking_256k_plus", p * 1.2 + cr * 0.24 + cc * 1.5 + c * 12)) : (len <= 256000 ? tier("0_256k", p * 0.4 + cr * 0.08 + cc * 0.5 + c * 1.2) : tier("256k_plus", p * 1.2 + cr * 0.24 + cc * 1.5 + c * 3.6))'
    );
  });

  it("compiles UTC schedule expressions", () => {
    const expr = compileBillingExpr({
      schedule: {
        label: "peak",
        fallbackLabel: "off_peak",
        window: { weekdays: [1, 2, 3, 4, 5], hours: [[1, 4], [6, 10]] },
        peak: { input: 0.3, cache_read: 0.006, output: 1.2 },
        offPeak: { input: 0.15, cache_read: 0.003, output: 0.6 },
      },
    });
    assert.equal(
      expr,
      'weekday("UTC") >= 1 && weekday("UTC") <= 5 && ((hour("UTC") >= 1 && hour("UTC") < 4) || (hour("UTC") >= 6 && hour("UTC") < 10)) ? tier("peak", p * 0.3 + cr * 0.006 + c * 1.2) : tier("off_peak", p * 0.15 + cr * 0.003 + c * 0.6)'
    );
  });

  it("compiles per-image pricing", () => {
    const expr = compileBillingExpr({ per_image: 0.04 });
    assert.equal(expr, 'tier("image", fixed(0.04)) * image_count');
  });

  it("re-derives tier cc1h instead of reusing base cache_write_1h on higher context tiers", () => {
    const expr = compileBillingExpr(
      {
        input: 0.1,
        output: 0.5,
        cache_read: 0.01,
        cache_write: 0.125,
        cache_write_1h: 0.2,
        tiers: [
          {
            threshold: 100000,
            input: 0.5,
            output: 2.5,
            cache_read: 0.05,
            cache_write: 0.625,
          },
        ],
      },
      { cacheWrite1h: 2 }
    );
    assert.equal(
      expr,
      'len <= 100000 ? tier("0_100k", p * 0.1 + cr * 0.01 + cc * 0.125 + cc1h * 0.2 + c * 0.5) : tier("100k_plus", p * 0.5 + cr * 0.05 + cc * 0.625 + cc1h * 1 + c * 2.5)'
    );
  });

  it("preserves explicit zero cache rates", () => {
    const expr = compileBillingExpr({ input: 0, output: 0, cache_read: 0, cache_write: 0 });
    assert.equal(expr, 'tier("standard", p * 0 + cr * 0 + cc * 0 + c * 0)');
  });
});

describe("normalizeCostToUsd", () => {
  it("converts CNY lists to USD", () => {
    const usd = normalizeCostToUsd(
      { currency: "CNY", input: 7.3, output: 14.6 },
      { CNY: 7.3 }
    );
    assert.equal(usd.currency, "USD");
    assert.equal(usd.input, 1);
    assert.equal(usd.output, 2);
  });
});

describe("normalizeOpenRouterModelId", () => {
  it("converts Anthropic dot versions to hyphenated official API IDs", () => {
    assert.equal(normalizeOpenRouterModelId("anthropic", "claude-opus-5.6"), "claude-opus-5-6");
    assert.equal(normalizeOpenRouterModelId("anthropic", "claude-sonnet-5.6"), "claude-sonnet-5-6");
    assert.equal(normalizeOpenRouterModelId("anthropic", "claude-haiku-4.5"), "claude-haiku-4-5");
    assert.equal(normalizeOpenRouterModelId("openai", "gpt-5.6"), "gpt-5.6");
  });
});
