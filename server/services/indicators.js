"use strict";

// Pure technical-indicator math over an array of OHLCV bars.
// Each bar: { date: 'YYYY-MM-DD', open, high, low, close, volume }
// Oldest bar first (index 0), most recent bar last.

function sma(values, period) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function ema(values, period) {
  const out = new Array(values.length).fill(null);
  const k = 2 / (period + 1);
  let prev = null;
  for (let i = 0; i < values.length; i++) {
    if (values[i] == null) continue;
    if (prev == null) {
      // seed with SMA of the first `period` values once enough data exists
      if (i >= period - 1) {
        const slice = values.slice(i - period + 1, i + 1);
        prev = slice.reduce((a, b) => a + b, 0) / period;
        out[i] = prev;
      }
    } else {
      prev = values[i] * k + prev * (1 - k);
      out[i] = prev;
    }
  }
  return out;
}

function rsi(closes, period = 14) {
  const out = new Array(closes.length).fill(null);
  let avgGain = 0, avgLoss = 0;
  for (let i = 1; i < closes.length; i++) {
    const change = closes[i] - closes[i - 1];
    const gain = Math.max(change, 0);
    const loss = Math.max(-change, 0);
    if (i <= period) {
      avgGain += gain;
      avgLoss += loss;
      if (i === period) {
        avgGain /= period;
        avgLoss /= period;
        out[i] = rsiFromAvg(avgGain, avgLoss);
      }
    } else {
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      out[i] = rsiFromAvg(avgGain, avgLoss);
    }
  }
  return out;
}
function rsiFromAvg(avgGain, avgLoss) {
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function macd(closes, fast = 12, slow = 26, signalPeriod = 9) {
  const emaFast = ema(closes, fast);
  const emaSlow = ema(closes, slow);
  const macdLine = closes.map((_, i) =>
    emaFast[i] != null && emaSlow[i] != null ? emaFast[i] - emaSlow[i] : null
  );
  const signalInput = macdLine.map(v => (v == null ? null : v));
  // ema() expects a dense array; compact then re-expand to keep alignment
  const firstValid = signalInput.findIndex(v => v != null);
  const compact = firstValid === -1 ? [] : signalInput.slice(firstValid);
  const signalCompact = ema(compact, signalPeriod);
  const signalLine = new Array(closes.length).fill(null);
  if (firstValid !== -1) {
    for (let i = 0; i < signalCompact.length; i++) signalLine[firstValid + i] = signalCompact[i];
  }
  const histogram = closes.map((_, i) =>
    macdLine[i] != null && signalLine[i] != null ? macdLine[i] - signalLine[i] : null
  );
  return { macdLine, signalLine, histogram };
}

function bollingerBands(closes, period = 20, mult = 2) {
  const mid = sma(closes, period);
  const upper = new Array(closes.length).fill(null);
  const lower = new Array(closes.length).fill(null);
  for (let i = 0; i < closes.length; i++) {
    if (mid[i] == null) continue;
    const slice = closes.slice(i - period + 1, i + 1);
    const mean = mid[i];
    const variance = slice.reduce((a, v) => a + (v - mean) ** 2, 0) / period;
    const sd = Math.sqrt(variance);
    upper[i] = mean + mult * sd;
    lower[i] = mean - mult * sd;
  }
  return { mid, upper, lower };
}

function atr(bars, period = 14) {
  const trueRanges = bars.map((bar, i) => {
    if (i === 0) return bar.high - bar.low;
    const prevClose = bars[i - 1].close;
    return Math.max(
      bar.high - bar.low,
      Math.abs(bar.high - prevClose),
      Math.abs(bar.low - prevClose)
    );
  });
  // Wilder's smoothing, same recurrence as RSI's average gain/loss
  const out = new Array(bars.length).fill(null);
  let avg = 0;
  for (let i = 0; i < trueRanges.length; i++) {
    if (i < period) {
      avg += trueRanges[i];
      if (i === period - 1) { avg /= period; out[i] = avg; }
    } else {
      avg = (avg * (period - 1) + trueRanges[i]) / period;
      out[i] = avg;
    }
  }
  return out;
}

// Percentile rank of the most recent value within its own trailing history —
// used to turn ATR (and other unbounded series) into a 0-100 reading, the
// same normalization the spec calls for on every feature.
function trailingPercentile(values, lookback = 252) {
  const clean = values.filter(v => v != null);
  if (clean.length < 5) return null;
  const window = clean.slice(-lookback);
  const latest = window[window.length - 1];
  const rank = window.filter(v => v <= latest).length;
  return Math.round((rank / window.length) * 100);
}

function lastValid(arr) {
  for (let i = arr.length - 1; i >= 0; i--) if (arr[i] != null) return arr[i];
  return null;
}

module.exports = { sma, ema, rsi, macd, bollingerBands, atr, trailingPercentile, lastValid };
