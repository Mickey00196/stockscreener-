"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { createAnalyzeRouter } = require("../routes/analyze");

// Synthetic bars so the route can be exercised with zero network access —
// real provider wiring (server/services/provider.js) is exercised manually
// once ALPHA_VANTAGE_API_KEY is set, since this sandbox's outbound network
// policy blocks calls to api/data hosts entirely.
function synthBars(n, drift, startPrice) {
  let price = startPrice;
  let seed = 11;
  const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const bars = [];
  const start = new Date("2025-01-01");
  for (let i = 0; i < n; i++) {
    const shock = (rand() - 0.5) * 2;
    price = Math.max(1, price * (1 + drift + shock * 0.01));
    const d = new Date(start); d.setDate(d.getDate() + i);
    bars.push({
      date: d.toISOString().slice(0, 10),
      open: price, high: price * 1.01, low: price * 0.99, close: price,
      volume: 1_000_000,
    });
  }
  return bars;
}

function stubProvider(overrides = {}) {
  return {
    fetchDailyBars: async (symbol) => {
      if (symbol === "MISSING") { const e = new Error("unknown"); e.code = "UNKNOWN_SYMBOL"; throw e; }
      return synthBars(220, 0.002, 100);
    },
    fetchOverview: async () => ({
      Symbol: "AAA", PERatio: "20", PEGRatio: "1.2", ProfitMargin: "0.15",
      ReturnOnEquityTTM: "0.18", QuarterlyRevenueGrowthYOY: "0.08",
      QuarterlyEarningsGrowthYOY: "0.1", AnalystTargetPrice: "150",
    }),
    ...overrides,
  };
}

async function withServer(provider, fn) {
  const app = express();
  app.use(createAnalyzeRouter(provider));
  const server = app.listen(0);
  const port = server.address().port;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    server.close();
  }
}

test("returns technical + fundamental + verdict for a known symbol", async () => {
  await withServer(stubProvider(), async (base) => {
    const res = await fetch(`${base}/api/analyze/AAA`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.symbol, "AAA");
    assert.ok(body.technical.score >= 0 && body.technical.score <= 100);
    assert.ok(body.fundamental.available);
    assert.ok(["Strong Buy", "Buy", "Hold", "Sell", "Strong Sell"].includes(body.verdict.label));
    assert.ok(Array.isArray(body.verdict.breakdown));
  });
});

test("404s with a clear code for an unknown symbol", async () => {
  await withServer(stubProvider(), async (base) => {
    const res = await fetch(`${base}/api/analyze/MISSING`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.code, "UNKNOWN_SYMBOL");
  });
});

test("400s on a malformed symbol before ever calling the provider", async () => {
  let called = false;
  const provider = stubProvider({ fetchDailyBars: async () => { called = true; return []; } });
  await withServer(provider, async (base) => {
    const res = await fetch(`${base}/api/analyze/${encodeURIComponent("$$ not a symbol$$")}`);
    assert.equal(res.status, 400);
    assert.equal(called, false);
  });
});

test("degrades to technical-only when fundamentals are unavailable", async () => {
  const provider = stubProvider({ fetchOverview: async () => ({}) });
  await withServer(provider, async (base) => {
    const res = await fetch(`${base}/api/analyze/AAA`);
    const body = await res.json();
    assert.equal(body.fundamental.available, false);
    assert.equal(body.verdict.weights.fundamental, 0);
    assert.ok(body.verdict.confidenceNotes.length > 0);
  });
});
