"use strict";

require("dotenv").config({ path: require("path").join(__dirname, ".env") });

const path = require("path");
const express = require("express");
const { createAnalyzeRouter } = require("./routes/analyze");

const PORT = process.env.PORT || 8787;
const hasApiKey = Boolean(process.env.ALPHA_VANTAGE_API_KEY);

// No key configured -> fall back to the deterministic demo provider so the
// terminal is usable out of the box, clearly flagged as demo data via the
// `demo: true` field on every /api/analyze response.
const provider = hasApiKey ? require("./services/provider") : require("./services/demoProvider");

const app = express();
app.use(createAnalyzeRouter(provider, { demo: !hasApiKey }));
app.use(express.static(path.join(__dirname, "..")));

app.listen(PORT, () => {
  console.log(`BASERATE terminal server listening on http://localhost:${PORT}`);
  if (!hasApiKey) {
    console.warn(
      "ALPHA_VANTAGE_API_KEY is not set — serving deterministic demo data on /api/analyze. " +
      "Set a free key in server/.env (see server/.env.example) for real market data."
    );
  }
});
