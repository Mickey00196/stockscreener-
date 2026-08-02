"use strict";

// Fundamentals scoring against an Alpha-Vantage-shaped OVERVIEW object
// (https://www.alphavantage.co/documentation/#company-overview). Every
// numeric field on that endpoint arrives as a string, and missing data is
// literally the string "None" — normalize both before scoring.

function num(v) {
  if (v == null) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v).trim();
  if (s === "" || s === "None" || s === "-" || s === "NaN") return null;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

function bucket(value, thresholds, scores, missingScore = 50) {
  if (value == null) return missingScore;
  for (let i = 0; i < thresholds.length; i++) {
    if (value < thresholds[i]) return scores[i];
  }
  return scores[scores.length - 1];
}

function computeFundamentalScore(overview) {
  // `_currentPrice` is injected by the route regardless of whether real
  // fundamentals came back, so gate availability on a real field instead of
  // raw key count.
  if (!overview || !overview.Symbol) {
    return {
      score: null,
      available: false,
      components: {},
      rationale: ["No fundamentals data returned for this symbol — treated as neutral and excluded from confidence weighting."],
    };
  }

  const pe = num(overview.PERatio);
  const peg = num(overview.PEGRatio);
  const profitMargin = num(overview.ProfitMargin);
  const roe = num(overview.ReturnOnEquityTTM);
  const revGrowth = num(overview.QuarterlyRevenueGrowthYOY);
  const earnGrowth = num(overview.QuarterlyEarningsGrowthYOY);
  const targetPrice = num(overview.AnalystTargetPrice);

  const peScore = pe != null && pe > 0 ? bucket(pe, [15, 25, 35, 50], [90, 70, 50, 30, 15]) : 50;
  const pegScore = peg != null && peg > 0 ? bucket(peg, [1, 2, 3], [90, 65, 40, 25]) : 50;
  const valuation = {
    score: Math.round((peScore + pegScore) / 2),
    weight: 0.30,
    note: pe != null
      ? `P/E ${pe.toFixed(1)}${peg != null ? `, PEG ${peg.toFixed(2)}` : ""}`
      : "P/E unavailable — valuation treated as neutral",
  };

  const marginScore = profitMargin != null ? bucket(profitMargin * 100, [0, 10, 20], [20, 50, 70, 90]) : 50;
  const roeScore = roe != null ? bucket(roe * 100, [0, 10, 20], [20, 50, 70, 90]) : 50;
  const profitability = {
    score: Math.round((marginScore + roeScore) / 2),
    weight: 0.25,
    note: profitMargin != null
      ? `Net margin ${(profitMargin * 100).toFixed(1)}%${roe != null ? `, ROE ${(roe * 100).toFixed(1)}%` : ""}`
      : "Margin/ROE unavailable — profitability treated as neutral",
  };

  const revScore = revGrowth != null ? bucket(revGrowth * 100, [0, 10, 20], [25, 55, 75, 90]) : 50;
  const earnScore = earnGrowth != null ? bucket(earnGrowth * 100, [0, 10, 20], [25, 55, 75, 90]) : 50;
  const growth = {
    score: Math.round((revScore + earnScore) / 2),
    weight: 0.30,
    note: revGrowth != null
      ? `Revenue growth YoY ${(revGrowth * 100).toFixed(1)}%${earnGrowth != null ? `, earnings growth YoY ${(earnGrowth * 100).toFixed(1)}%` : ""}`
      : "Growth figures unavailable — treated as neutral",
  };

  const currentPrice = num(overview._currentPrice);
  let analystScore = 50, analystNote = "No analyst target price available";
  if (targetPrice != null && currentPrice != null && currentPrice > 0) {
    const upside = (targetPrice - currentPrice) / currentPrice;
    analystScore = clamp(50 + upside * 200);
    analystNote = `Analyst target $${targetPrice.toFixed(2)} implies ${(upside * 100).toFixed(1)}% ${upside >= 0 ? "upside" : "downside"} from $${currentPrice.toFixed(2)}`;
  }
  const analyst = { score: Math.round(analystScore), weight: 0.15, note: analystNote };

  const score = Math.round(
    valuation.score * valuation.weight +
    profitability.score * profitability.weight +
    growth.score * growth.weight +
    analyst.score * analyst.weight
  );

  return {
    score,
    available: true,
    components: { valuation, profitability, growth, analyst },
    rationale: [valuation.note, profitability.note, growth.note, analyst.note],
    raw: {
      peRatio: pe, pegRatio: peg, profitMargin, roe, revGrowth, earnGrowth, analystTargetPrice: targetPrice,
      marketCap: num(overview.MarketCapitalization),
      sector: overview.Sector || null,
      industry: overview.Industry || null,
      name: overview.Name || null,
      description: overview.Description || null,
    },
  };
}

function clamp(v, lo = 0, hi = 100) { return Math.max(lo, Math.min(hi, v)); }

module.exports = { computeFundamentalScore };
