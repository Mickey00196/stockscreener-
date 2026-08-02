"use strict";

const { sma, ema, rsi, macd, bollingerBands, atr, trailingPercentile, lastValid } = require("./indicators");

function clamp(v, lo = 0, hi = 100) { return Math.max(lo, Math.min(hi, v)); }

function rsiComponent(value) {
  if (value == null) return { score: 50, note: "RSI unavailable" };
  if (value < 30) return { score: 22, note: `RSI ${value.toFixed(1)} — oversold` };
  if (value < 45) return { score: 42, note: `RSI ${value.toFixed(1)} — soft` };
  if (value < 55) return { score: 55, note: `RSI ${value.toFixed(1)} — neutral` };
  if (value < 70) return { score: 82, note: `RSI ${value.toFixed(1)} — firm bullish momentum` };
  if (value < 80) return { score: 65, note: `RSI ${value.toFixed(1)} — overbought caution` };
  return { score: 42, note: `RSI ${value.toFixed(1)} — extended, reversal risk` };
}

function macdComponent(histogram) {
  const last = lastValid(histogram);
  const prev = (() => {
    for (let i = histogram.length - 2; i >= 0; i--) if (histogram[i] != null) return histogram[i];
    return null;
  })();
  if (last == null) return { score: 50, note: "MACD unavailable" };
  const rising = prev != null && last > prev;
  if (last > 0 && rising) return { score: 85, note: "MACD histogram positive and rising" };
  if (last > 0) return { score: 65, note: "MACD histogram positive but flattening" };
  if (last < 0 && !rising) return { score: 20, note: "MACD histogram negative and falling" };
  return { score: 38, note: "MACD histogram negative but improving" };
}

function trendComponent(close, s20, s50, s200) {
  if (s200 == null) return { score: 50, note: "Insufficient history for 200-day trend read" };
  let score = 0;
  const notes = [];
  if (close > s20) { score += 22; } else notes.push("below 20-day MA");
  if (close > s50) { score += 22; } else notes.push("below 50-day MA");
  if (close > s200) { score += 26; notes.push("above 200-day MA"); } else notes.push("below 200-day MA");
  if (s20 != null && s50 != null && s20 > s50 && s50 > s200) { score += 30; notes.push("bullish MA stack (20>50>200)"); }
  else if (s20 != null && s50 != null && s20 > s50) { score += 14; }
  score = clamp(score);
  const note = score >= 70 ? `Bullish structure (${notes.filter(n => n.startsWith("above") || n.startsWith("bullish")).join(", ") || "price above key averages"})`
    : score <= 35 ? `Bearish structure (${notes.slice(0, 2).join(", ")})`
    : `Mixed structure (${notes.slice(0, 2).join(", ")})`;
  return { score, note };
}

function volumeComponent(volumes, trendScore) {
  if (volumes.length < 21) return { score: 50, note: "Insufficient volume history" };
  const last = volumes[volumes.length - 1];
  const avg20 = volumes.slice(-21, -1).reduce((a, b) => a + b, 0) / 20;
  const ratio = avg20 > 0 ? last / avg20 : 1;
  const aboveAvg = ratio > 1.1;
  const bullish = trendScore >= 55;
  if (bullish && aboveAvg) return { score: 78, note: `Volume ${ratio.toFixed(1)}x 20-day average confirms the move` };
  if (bullish && !aboveAvg) return { score: 48, note: `Volume ${ratio.toFixed(1)}x average — weak conviction behind the trend` };
  if (!bullish && aboveAvg) return { score: 30, note: `Volume ${ratio.toFixed(1)}x average on a weak/bearish tape` };
  return { score: 50, note: `Volume ${ratio.toFixed(1)}x 20-day average — unremarkable` };
}

function volatilityContext(closes, bars) {
  const bb = bollingerBands(closes, 20, 2);
  const atrSeries = atr(bars, 14);
  const width = closes.map((_, i) =>
    bb.upper[i] != null && bb.lower[i] != null && bb.mid[i] ? (bb.upper[i] - bb.lower[i]) / bb.mid[i] : null
  );
  const widthPct = trailingPercentile(width, 252);
  const atrPct = trailingPercentile(atrSeries, 252);
  const lastClose = closes[closes.length - 1];
  const u = lastValid(bb.upper), l = lastValid(bb.lower);
  const percentB = u != null && l != null && u !== l ? (lastClose - l) / (u - l) : null;
  const squeeze = widthPct != null && widthPct < 20;
  return {
    percentB: percentB != null ? Math.round(percentB * 100) / 100 : null,
    bandwidthPercentile: widthPct,
    atrPercentile: atrPct,
    squeeze,
  };
}

// Weighted blend of trend / momentum / volume, with a small squeeze bonus —
// mirrors the spec's "Coiled Spring" idea: a tight range plus a bullish stack
// reads as a coiled setup, not just a static trend read.
function computeTechnicalScore(bars) {
  const closes = bars.map(b => b.close);
  const volumes = bars.map(b => b.volume);
  const s20 = lastValid(sma(closes, 20));
  const s50 = lastValid(sma(closes, 50));
  const s200 = lastValid(sma(closes, 200));
  const lastClose = closes[closes.length - 1];
  const rsiSeries = rsi(closes, 14);
  const { histogram } = macd(closes, 12, 26, 9);

  const trend = trendComponent(lastClose, s20, s50, s200);
  const momentumRsi = rsiComponent(lastValid(rsiSeries));
  const momentumMacd = macdComponent(histogram);
  const momentum = { score: Math.round((momentumRsi.score + momentumMacd.score) / 2), note: `${momentumRsi.note}; ${momentumMacd.note}` };
  const volume = volumeComponent(volumes, trend.score);
  const volCtx = volatilityContext(closes, bars);

  let score = trend.score * 0.45 + momentum.score * 0.35 + volume.score * 0.20;
  const notes = [trend.note, momentumRsi.note, momentumMacd.note, volume.note];
  if (volCtx.squeeze && trend.score >= 55) {
    score += 5;
    notes.push("Volatility contraction (tight range) ahead of a bullish structure — coiled setup");
  }
  score = clamp(Math.round(score));

  return {
    score,
    components: {
      trend: { score: trend.score, weight: 0.45, note: trend.note },
      momentum: { score: momentum.score, weight: 0.35, note: momentum.note },
      volume: { score: volume.score, weight: 0.20, note: volume.note },
    },
    indicators: {
      close: lastClose,
      sma20: s20, sma50: s50, sma200: s200,
      rsi14: lastValid(rsiSeries),
      macdHistogram: lastValid(histogram),
      ...volCtx,
    },
    rationale: notes,
    series: {
      dates: bars.map(b => b.date),
      close: closes,
      sma20: sma(closes, 20),
      sma50: sma(closes, 50),
      bbUpper: bollingerBands(closes, 20, 2).upper,
      bbLower: bollingerBands(closes, 20, 2).lower,
      rsi14: rsiSeries,
      macdHistogram: histogram,
    },
  };
}

module.exports = { computeTechnicalScore };
