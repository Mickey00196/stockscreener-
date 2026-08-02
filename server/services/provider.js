"use strict";

// Market-data provider — Alpha Vantage by default (free key at
// alphavantage.co, no card required). Swap this module out for another
// vendor (Twelve Data, Polygon, etc.) without touching the scoring engine —
// everything downstream only depends on the two shapes returned here:
//   fetchDailyBars(symbol)  -> [{ date, open, high, low, close, volume }, oldest first]
//   fetchOverview(symbol)   -> Alpha Vantage OVERVIEW-shaped object (or {})

const BASE_URL = "https://www.alphavantage.co/query";

async function alphaVantageGet(params) {
  const apiKey = process.env.ALPHA_VANTAGE_API_KEY;
  if (!apiKey) {
    const err = new Error(
      "ALPHA_VANTAGE_API_KEY is not set. Get a free key at https://www.alphavantage.co/support/#api-key " +
      "and set it in server/.env (see server/.env.example)."
    );
    err.code = "NO_API_KEY";
    throw err;
  }
  const url = new URL(BASE_URL);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("apikey", apiKey);

  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) {
    const err = new Error(`Alpha Vantage request failed: HTTP ${res.status}`);
    err.code = "UPSTREAM_HTTP_ERROR";
    throw err;
  }
  const json = await res.json();
  if (json.Note || json.Information) {
    // Alpha Vantage returns 200 with a Note/Information body on rate-limit hits
    const err = new Error(json.Note || json.Information);
    err.code = "RATE_LIMITED";
    throw err;
  }
  if (json["Error Message"]) {
    const err = new Error(json["Error Message"]);
    err.code = "UNKNOWN_SYMBOL";
    throw err;
  }
  return json;
}

async function fetchDailyBars(symbol) {
  const json = await alphaVantageGet({
    function: "TIME_SERIES_DAILY_ADJUSTED",
    symbol,
    outputsize: "full",
  });
  const series = json["Time Series (Daily)"];
  if (!series) {
    const err = new Error(`No daily time series returned for "${symbol}".`);
    err.code = "UNKNOWN_SYMBOL";
    throw err;
  }
  const bars = Object.entries(series)
    .map(([date, row]) => ({
      date,
      open: parseFloat(row["1. open"]),
      high: parseFloat(row["2. high"]),
      low: parseFloat(row["3. low"]),
      close: parseFloat(row["4. close"]),
      volume: parseFloat(row["6. volume"]),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return bars.slice(-300); // last ~14 months is plenty for SMA200 + headroom
}

async function fetchOverview(symbol) {
  const json = await alphaVantageGet({ function: "OVERVIEW", symbol });
  return json && json.Symbol ? json : {};
}

module.exports = { fetchDailyBars, fetchOverview };
