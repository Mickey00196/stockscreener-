/* Scenario Projection fan chart — median path + 25/75 & 10/90 percentile bands.
   Deterministic per seed so a given asset always renders the same cone. */

(function () {
  function seededRandom(seed) {
    let h = 0;
    for (let i = 0; i < seed.length; i++) { h = (h * 31 + seed.charCodeAt(i)) >>> 0; }
    return function () {
      h ^= h << 13; h >>>= 0;
      h ^= h >> 17;
      h ^= h << 5; h >>>= 0;
      return (h >>> 0) / 4294967295;
    };
  }

  // Builds a smooth-ish forward path from a drift + noise walk, in % return space.
  function buildPath(rand, sessions, drift, vol) {
    const path = [0];
    for (let i = 1; i <= sessions; i++) {
      const shock = (rand() - 0.5) * 2 * vol;
      path.push(path[i - 1] + drift + shock);
    }
    return path;
  }

  function percentile(arr, p) {
    const sorted = [...arr].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))));
    return sorted[idx];
  }

  window.renderConeChart = function renderConeChart(canvas, seed, opts) {
    opts = opts || {};
    const sessions = opts.sessions || 12;
    const nPaths = opts.n || 84;
    const drift = opts.drift != null ? opts.drift : 0.9;
    const vol = opts.vol != null ? opts.vol : 2.4;

    const rand = seededRandom(seed);
    const paths = [];
    for (let p = 0; p < nPaths; p++) {
      paths.push(buildPath(rand, sessions, drift + (rand() - 0.5) * 0.3, vol));
    }

    const bands = { p10: [], p25: [], p50: [], p75: [], p90: [] };
    for (let t = 0; t <= sessions; t++) {
      const col = paths.map(p => p[t]);
      bands.p10.push(percentile(col, 0.10));
      bands.p25.push(percentile(col, 0.25));
      bands.p50.push(percentile(col, 0.50));
      bands.p75.push(percentile(col, 0.75));
      bands.p90.push(percentile(col, 0.90));
    }

    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth || canvas.width;
    const cssH = canvas.clientHeight || canvas.height;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const padL = 38, padR = 14, padT = 16, padB = 24;
    const plotW = cssW - padL - padR;
    const plotH = cssH - padT - padB;

    const allVals = [...bands.p10, ...bands.p90, 0];
    const minV = Math.min(...allVals) - 1.5;
    const maxV = Math.max(...allVals) + 1.5;

    const x = t => padL + (t / sessions) * plotW;
    const y = v => padT + plotH - ((v - minV) / (maxV - minV)) * plotH;

    // gridlines
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    ctx.font = '10px "IBM Plex Mono", monospace';
    ctx.fillStyle = 'rgba(155,160,171,0.7)';
    const gridSteps = 4;
    for (let g = 0; g <= gridSteps; g++) {
      const v = minV + (g / gridSteps) * (maxV - minV);
      const yy = y(v);
      ctx.beginPath();
      ctx.moveTo(padL, yy);
      ctx.lineTo(padL + plotW, yy);
      ctx.stroke();
      ctx.fillText((v >= 0 ? '+' : '') + v.toFixed(0) + '%', 2, yy + 3);
    }

    // zero line
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(padL, y(0));
    ctx.lineTo(padL + plotW, y(0));
    ctx.stroke();

    function bandPath(top, bottom) {
      ctx.beginPath();
      ctx.moveTo(x(0), y(top[0]));
      for (let t = 0; t <= sessions; t++) ctx.lineTo(x(t), y(top[t]));
      for (let t = sessions; t >= 0; t--) ctx.lineTo(x(t), y(bottom[t]));
      ctx.closePath();
    }

    ctx.fillStyle = 'rgba(224,169,64,0.16)';
    bandPath(bands.p90, bands.p10);
    ctx.fill();

    ctx.fillStyle = 'rgba(224,169,64,0.38)';
    bandPath(bands.p75, bands.p25);
    ctx.fill();

    // median line
    ctx.strokeStyle = '#f2c168';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let t = 0; t <= sessions; t++) {
      const px = x(t), py = y(bands.p50[t]);
      if (t === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // endpoint marker
    const endX = x(sessions), endY = y(bands.p50[sessions]);
    ctx.fillStyle = '#f2c168';
    ctx.beginPath();
    ctx.arc(endX, endY, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // "today" marker at t=0
    ctx.strokeStyle = 'rgba(234,231,224,0.4)';
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(x(0), padT);
    ctx.lineTo(x(0), padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    return {
      median: bands.p50[sessions],
      p25: bands.p25[sessions],
      p75: bands.p75[sessions],
    };
  };

  window.addEventListener('DOMContentLoaded', function () {
    const hero = document.getElementById('cone-chart');
    if (hero) renderConeChart(hero, 'NVEC-coiled-spring', { n: 84, drift: 0.85, vol: 2.6 });
  });
})();
