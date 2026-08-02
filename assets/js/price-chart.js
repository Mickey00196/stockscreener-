/* Real-data price/RSI/MACD renderers — no synthetic paths here, everything
   is drawn straight from the technical.series payload the API returns. */

(function () {
  function setupCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth || canvas.width;
    const cssH = canvas.clientHeight || canvas.height;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);
    return { ctx, w: cssW, h: cssH };
  }

  function niceRange(min, max, pad = 0.06) {
    const span = (max - min) || 1;
    return [min - span * pad, max + span * pad];
  }

  window.renderPriceChart = function renderPriceChart(canvas, series) {
    const { ctx, w, h } = setupCanvas(canvas);
    const padL = 52, padR = 12, padT = 12, padB = 20;
    const plotW = w - padL - padR, plotH = h - padT - padB;

    const n = series.close.length;
    const allVals = [...series.close, ...series.bbUpper, ...series.bbLower].filter(v => v != null);
    const [minV, maxV] = niceRange(Math.min(...allVals), Math.max(...allVals));

    const x = i => padL + (i / (n - 1)) * plotW;
    const y = v => padT + plotH - ((v - minV) / (maxV - minV)) * plotH;

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.fillStyle = 'rgba(155,160,171,0.7)';
    for (let g = 0; g <= 4; g++) {
      const v = minV + (g / 4) * (maxV - minV);
      const yy = y(v);
      ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + plotW, yy); ctx.stroke();
      ctx.fillText('$' + v.toFixed(v < 10 ? 2 : 0), 2, yy + 3);
    }

    function line(vals, color, width) {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath();
      let started = false;
      for (let i = 0; i < n; i++) {
        if (vals[i] == null) continue;
        const px = x(i), py = y(vals[i]);
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    // Bollinger band shading
    ctx.fillStyle = 'rgba(124,143,214,0.08)';
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < n; i++) {
      if (series.bbUpper[i] == null) continue;
      const px = x(i), py = y(series.bbUpper[i]);
      if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
    }
    for (let i = n - 1; i >= 0; i--) {
      if (series.bbLower[i] == null) continue;
      ctx.lineTo(x(i), y(series.bbLower[i]));
    }
    ctx.closePath(); ctx.fill();

    line(series.bbUpper, 'rgba(124,143,214,0.35)', 1);
    line(series.bbLower, 'rgba(124,143,214,0.35)', 1);
    line(series.sma50, 'rgba(224,169,64,0.55)', 1.5);
    line(series.sma20, '#f2c168', 1.5);
    line(series.close, '#eae7e0', 1.8);

    // endpoint marker
    const lastIdx = n - 1;
    const lastClose = series.close[lastIdx];
    ctx.fillStyle = '#eae7e0';
    ctx.beginPath(); ctx.arc(x(lastIdx), y(lastClose), 3, 0, Math.PI * 2); ctx.fill();
  };

  window.renderRsiChart = function renderRsiChart(canvas, rsiSeries) {
    const { ctx, w, h } = setupCanvas(canvas);
    const padL = 30, padR = 8, padT = 8, padB = 8;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    const n = rsiSeries.length;
    const y = v => padT + plotH - (v / 100) * plotH;
    const x = i => padL + (i / (n - 1)) * plotW;

    ctx.strokeStyle = 'rgba(239,107,98,0.25)';
    ctx.setLineDash([2, 3]);
    [30, 70].forEach(level => {
      ctx.beginPath(); ctx.moveTo(padL, y(level)); ctx.lineTo(padL + plotW, y(level)); ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.font = '9px "IBM Plex Mono", monospace';
    ctx.fillStyle = 'rgba(155,160,171,0.7)';
    ctx.fillText('70', 2, y(70) + 3);
    ctx.fillText('30', 2, y(30) + 3);

    ctx.strokeStyle = '#7c8fd6'; ctx.lineWidth = 1.5; ctx.beginPath();
    let started = false;
    for (let i = 0; i < n; i++) {
      if (rsiSeries[i] == null) continue;
      const px = x(i), py = y(rsiSeries[i]);
      if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
    }
    ctx.stroke();
  };

  window.renderMacdChart = function renderMacdChart(canvas, histSeries) {
    const { ctx, w, h } = setupCanvas(canvas);
    const padL = 30, padR = 8, padT = 8, padB = 8;
    const plotW = w - padL - padR, plotH = h - padT - padB;
    const n = histSeries.length;
    const clean = histSeries.filter(v => v != null);
    const maxAbs = Math.max(0.01, ...clean.map(Math.abs));
    const x = i => padL + (i / (n - 1)) * plotW;
    const yZero = padT + plotH / 2;
    const barW = Math.max(1, plotW / n - 1);

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.moveTo(padL, yZero); ctx.lineTo(padL + plotW, yZero); ctx.stroke();

    for (let i = 0; i < n; i++) {
      const v = histSeries[i];
      if (v == null) continue;
      const barH = (Math.abs(v) / maxAbs) * (plotH / 2);
      ctx.fillStyle = v >= 0 ? 'rgba(53,208,164,0.75)' : 'rgba(239,107,98,0.75)';
      const px = x(i) - barW / 2;
      if (v >= 0) ctx.fillRect(px, yZero - barH, barW, barH);
      else ctx.fillRect(px, yZero, barW, barH);
    }
  };
})();
