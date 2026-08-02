"use strict";

// Fallback provider used when ALPHA_VANTAGE_API_KEY isn't set, so the
// terminal is usable out of the box instead of hard-erroring. Data is
// synthetic but deterministic (seeded by the symbol string) — the same
// symbol always produces the same read, and the API response is flagged
// `demo: true` so the frontend can label it clearly. This is a stand-in for
// real market data, not an attempt to simulate any real security.

function seededRandom(seed) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return function () {
    h ^= h << 13; h >>>= 0;
    h ^= h >> 17;
    h ^= h << 5; h >>>= 0;
    return (h >>> 0) / 4294967295;
  };
}

async function fetchDailyBars(symbol) {
  const rand = seededRandom(symbol + ":bars");
  const n = 280;
  const drift = (rand() - 0.42) * 0.006; // slight bullish skew on average, but varies per symbol
  let price = 40 + rand() * 260;
  const bars = [];
  const start = new Date();
  start.setDate(start.getDate() - n);
  for (let i = 0; i < n; i++) {
    const shock = (rand() - 0.5) * 2;
    price = Math.max(1, price * (1 + drift + shock * 0.014));
    const high = price * (1 + Math.abs(shock) * 0.012);
    const low = price * (1 - Math.abs(shock) * 0.012);
    const volume = Math.round((800_000 + rand() * 4_000_000));
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    bars.push({ date: d.toISOString().slice(0, 10), open: price, high, low, close: price, volume });
  }
  return bars;
}

async function fetchOverview(symbol) {
  const rand = seededRandom(symbol + ":fund");
  const pe = 8 + rand() * 45;
  const peg = 0.5 + rand() * 3;
  const margin = -0.05 + rand() * 0.35;
  const roe = -0.05 + rand() * 0.4;
  const revGrowth = -0.1 + rand() * 0.35;
  const earnGrowth = -0.15 + rand() * 0.45;
  return {
    Symbol: symbol,
    Name: `${symbol} Holdings (demo)`,
    Sector: ["Technology", "Healthcare", "Financials", "Industrials", "Energy"][Math.floor(rand() * 5)],
    Industry: "Demo Industry Group",
    MarketCapitalization: String(Math.round((2 + rand() * 400) * 1e9)),
    PERatio: pe.toFixed(2),
    PEGRatio: peg.toFixed(2),
    ProfitMargin: margin.toFixed(4),
    ReturnOnEquityTTM: roe.toFixed(4),
    QuarterlyRevenueGrowthYOY: revGrowth.toFixed(4),
    QuarterlyEarningsGrowthYOY: earnGrowth.toFixed(4),
    AnalystTargetPrice: null, // filled relative to current price by the caller-side estimate below
  };
}

module.exports = { fetchDailyBars, fetchOverview, isDemo: true };
