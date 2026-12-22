import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mergeAndCompile } from "../src/merge.js";
import { inferReleaseDateFromId } from "../src/sources/litellm.js";
import type { ProvidersCatalog, SourceModelCandidate } from "../src/types.js";

const catalog: ProvidersCatalog = {
  version: 1,
  exchangeRates: { CNY: 7.3 },
  providers: {
    anthropic: { priority: 30, cacheWrite1h: 2 },
    openai: { priority: 30, cacheWrite12h: 2.5 },
  },
};

describe("mergeAndCompile", () => {
  it("merges models.dev, openrouter, and overrides with correct priority and enrichment", () => {
    const candidates: SourceModelCandidate[] = [
      {
        id: "claude-opus-5-6",
        provider: "anthropic",
        owner: "anthropic",
        source: "models.dev",
        priority: 30,
        subscription: false,
        cost: { currency: "USD", input: 4, output: 20, cache_read: 0.2, cache_write: 5 },
      },
      {
        id: "claude-opus-5-6",
        provider: "anthropic",
        owner: "anthropic",
        source: "openrouter",
        priority: 30,
        subscription: false,
        cost: {
          currency: "USD",
          input: 4,
          output: 20,
          cache_read: 0.2,
          cache_write: 5,
          cache_write_1h: 8,
        },
      },
      {
        id: "claude-sonnet-5-6",
        provider: "anthropic",
        owner: "anthropic",
        source: "openrouter",
        priority: 30,
        subscription: false,
        cost: {
          currency: "USD",
          input: 2,
          output: 10,
          cache_read: 0.1,
          cache_write: 2.5,
          cache_write_1h: 4,
        },
      },
    ];

    const res = mergeAndCompile(candidates, catalog, {
      models: {
        "custom-hotfix-model": {
          provider: "anthropic",
          cost: { input: 1, output: 5 },
        },
      },
    });

    assert.equal(res.models.length, 3);

    const opus = res.models.find((m) => m.id === "claude-opus-5-6")!;
    assert.equal(opus.source, "models.dev");
    assert.deepEqual(opus.enrichedBy, ["openrouter"]);
    assert.equal(
      opus.billingExpr,
      'tier("standard", p * 4 + cr * 0.2 + cc * 5 + cc1h * 8 + c * 20)'
    );

    const sonnet = res.models.find((m) => m.id === "claude-sonnet-5-6")!;
    assert.equal(sonnet.source, "openrouter");
    assert.equal(
      sonnet.billingExpr,
      'tier("standard", p * 2 + cr * 0.1 + cc * 2.5 + cc1h * 4 + c * 10)'
    );

    const custom = res.models.find((m) => m.id === "custom-hotfix-model")!;
    assert.equal(custom.source, "override");
    assert.equal(custom.billingExpr, 'tier("standard", p * 1 + c * 5)');
  });

  it("supports disabling models via override", () => {
    const res = mergeAndCompile(
      [
        {
          id: "bad-model",
          provider: "openai",
          owner: "openai",
          source: "litellm",
          priority: 30,
          subscription: false,
          cost: { currency: "USD", input: 1, output: 2 },
        },
      ],
      catalog,
      { models: { "bad-model": { disabled: true } } }
    );
    assert.equal(res.models.length, 0);
  });

  it("sorts models newest-first by releaseDate and enriches missing dates across sources", () => {
    const res = mergeAndCompile(
      [
        {
          id: "old-model",
          provider: "openai",
          owner: "openai",
          source: "models.dev",
          priority: 30,
          subscription: false,
          releaseDate: "2025-08-07",
          cost: { currency: "USD", input: 1, output: 2 },
        },
        {
          id: "undated-model",
          provider: "openai",
          owner: "openai",
          source: "litellm",
          priority: 30,
          subscription: false,
          cost: { currency: "USD", input: 1, output: 2 },
        },
        {
          id: "newest-model",
          provider: "anthropic",
          owner: "anthropic",
          source: "models.dev",
          priority: 30,
          subscription: false,
          cost: { currency: "USD", input: 4, output: 20 },
        },
        {
          id: "newest-model",
          provider: "anthropic",
          owner: "anthropic",
          source: "openrouter",
          priority: 30,
          subscription: false,
          releaseDate: "2026-12-21",
          cost: { currency: "USD", input: 4, output: 20 },
        },
      ],
      catalog,
      { models: {} }
    );

    assert.deepEqual(
      res.models.map((m) => m.id),
      ["newest-model", "old-model", "undated-model"]
    );
    assert.equal(res.models[0]?.releaseDate, "2026-12-21");
  });

  it("infers release dates from versioned LiteLLM model IDs", () => {
    assert.equal(inferReleaseDateFromId("gpt-5-2025-08-07"), "2025-08-07");
    assert.equal(inferReleaseDateFromId("claude-opus-4-6-20260205"), "2026-02-05");
    assert.equal(inferReleaseDateFromId("doubao-seed-2-0-pro-260215"), "2026-02-15");
    assert.equal(inferReleaseDateFromId("gpt-4"), undefined);
  });
});
