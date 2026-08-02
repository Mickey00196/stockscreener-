"use strict";

const express = require("express");
const { computeTechnicalScore } = require("../services/technicalScore");
const { computeFundamentalScore } = require("../services/fundamentalScore");
const { computeVerdict } = require("../services/verdict");

const SYMBOL_RE = /^[A-Za-z.\-]{1,10}$/;

// Takes a provider ({ fetchDailyBars, fetchOverview }) so the route can be
// unit-tested against a stub without hitting the network — see
// server/test/analyze.route.test.js.
function createAnalyzeRouter(provider, options = {}) {
  const router = express.Router();
  const demo = Boolean(options.demo);

  router.get("/api/analyze/:symbol", async (req, res) => {
    const symbol = String(req.params.symbol || "").toUpperCase().trim();
    if (!SYMBOL_RE.test(symbol)) {
      return res.status(400).json({ error: "Invalid symbol format." });
    }

    try {
      const [bars, overview] = await Promise.all([
        provider.fetchDailyBars(symbol),
        provider.fetchOverview(symbol).catch(() => ({})), // fundamentals are best-effort
      ]);

      if (!bars || bars.length < 30) {
        return res.status(422).json({ error: `Not enough price history for "${symbol}" to compute indicators.` });
      }

      const technical = computeTechnicalScore(bars);
      overview._currentPrice = technical.indicators.close;
      const fundamental = computeFundamentalScore(overview);
      const verdict = computeVerdict(technical, fundamental);

      res.json({
        symbol,
        asOf: bars[bars.length - 1].date,
        demo,
        technical,
        fundamental,
        verdict,
      });
    } catch (err) {
      if (err.code === "NO_API_KEY") return res.status(501).json({ error: err.message, code: err.code });
      if (err.code === "UNKNOWN_SYMBOL") return res.status(404).json({ error: err.message, code: err.code });
      if (err.code === "RATE_LIMITED") return res.status(429).json({ error: err.message, code: err.code });
      console.error("[/api/analyze] unexpected error:", err);
      res.status(502).json({ error: "Upstream data provider error.", code: "UPSTREAM_ERROR" });
    }
  });

  return router;
}

module.exports = { createAnalyzeRouter };
