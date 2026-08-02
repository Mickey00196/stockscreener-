"use strict";

const LABELS = [
  { min: 80, label: "Strong Buy", tone: "high" },
  { min: 65, label: "Buy", tone: "high" },
  { min: 45, label: "Hold", tone: "mod" },
  { min: 30, label: "Sell", tone: "low" },
  { min: -Infinity, label: "Strong Sell", tone: "low" },
];

function labelFor(score) {
  return LABELS.find(l => score >= l.min);
}

// Combines the technical and fundamental reads into one score. Weighting
// defaults to technical-leaning (0.55/0.45) because price action reacts to
// new information faster than quarterly fundamentals do; falls back to
// 100% technical if fundamentals are unavailable for the symbol, and says
// so explicitly rather than silently treating missing data as neutral-good.
function computeVerdict(technical, fundamental, weights = { technical: 0.55, fundamental: 0.45 }) {
  const hasFundamentals = fundamental && fundamental.available && fundamental.score != null;
  const effectiveWeights = hasFundamentals
    ? weights
    : { technical: 1, fundamental: 0 };

  const composite = Math.round(
    technical.score * effectiveWeights.technical +
    (hasFundamentals ? fundamental.score * effectiveWeights.fundamental : 0)
  );

  const { label, tone } = labelFor(composite);

  const confidenceNotes = [];
  if (!hasFundamentals) confidenceNotes.push("No fundamentals data — verdict is technical-only.");
  if (technical.indicators.sma200 == null) confidenceNotes.push("Under 200 trading days of history — trend read is provisional.");
  const confidence = confidenceNotes.length === 0 ? "standard" : "reduced";

  return {
    composite,
    label,
    tone,
    confidence,
    confidenceNotes,
    weights: effectiveWeights,
    breakdown: [
      { factor: "Technical", score: technical.score, weight: effectiveWeights.technical, components: technical.components },
      hasFundamentals
        ? { factor: "Fundamental", score: fundamental.score, weight: effectiveWeights.fundamental, components: fundamental.components }
        : { factor: "Fundamental", score: null, weight: 0, components: {}, note: "unavailable" },
    ],
    disclaimer:
      "Algorithmically generated from disclosed technical and fundamental rules. Not personalized investment advice — " +
      "it is a transparent rule-based opinion, not a certainty claim, and it carries no information about position sizing or risk tolerance.",
  };
}

module.exports = { computeVerdict };
