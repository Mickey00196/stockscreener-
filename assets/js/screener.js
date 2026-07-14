(function () {
  const ASSETS = [
    { sym: 'NVEC', name: 'Novacore Energy Corp', cls: 'equity', price: 84.12, chg: 3.4, score: 91, tech: 88, inst: 84, sent: 76, onchain: null, setup: 'Coiled Spring', hr: 64, n: 212, regime: 'match' },
    { sym: 'ETH', name: 'Ethereum', cls: 'crypto', price: 3812.5, chg: 2.1, score: 88, tech: 82, inst: null, sent: 71, onchain: 90, setup: 'Whale Accumulation Divergence', hr: 59, n: 97, regime: 'match' },
    { sym: 'DRXN', name: 'Dyraxion Semiconductor', cls: 'equity', price: 212.4, chg: 1.8, score: 84, tech: 90, inst: 78, sent: 60, onchain: null, setup: 'VCP Breakout', hr: 57, n: 341, regime: 'match' },
    { sym: 'SOL', name: 'Solana', cls: 'crypto', price: 198.7, chg: -1.2, score: 79, tech: 74, inst: null, sent: 68, onchain: 81, setup: 'Funding Rate Reversion', hr: 52, n: 118, regime: 'partial' },
    { sym: 'QLTM', name: 'Qualitum Health', cls: 'equity', price: 46.8, chg: 0.6, score: 76, tech: 68, inst: 88, sent: 52, onchain: null, setup: 'Dark Pool Absorption', hr: 55, n: 64, regime: 'match' },
    { sym: 'BTC', name: 'Bitcoin', cls: 'crypto', price: 71230, chg: 0.9, score: 74, tech: 70, inst: null, sent: 58, onchain: 77, setup: 'MVRV Percentile Reset', hr: 61, n: 289, regime: 'match' },
    { sym: 'HLXA', name: 'Helixa Robotics', cls: 'equity', price: 132.9, chg: 4.7, score: 73, tech: 79, inst: 65, sent: 84, onchain: null, setup: 'Momentum Ignition', hr: 48, n: 176, regime: 'partial' },
    { sym: 'ARB', name: 'Arbitrum', cls: 'crypto', price: 1.84, chg: -3.1, score: 69, tech: 61, inst: null, sent: 44, onchain: 72, setup: 'Exchange Outflow Spike', hr: 53, n: 82, regime: 'mismatch' },
    { sym: 'TRVN', name: 'Travance Logistics', cls: 'equity', price: 58.3, chg: -0.4, score: 67, tech: 60, inst: 71, sent: 49, onchain: null, setup: '13F Net Add Cluster', hr: 58, n: 51, regime: 'match' },
    { sym: 'CRDX', name: 'Cardexa Financial', cls: 'equity', price: 91.6, chg: 1.1, score: 65, tech: 58, inst: 74, sent: 41, onchain: null, setup: 'Options Skew Compression', hr: 50, n: 133, regime: 'match' },
    { sym: 'OP', name: 'Optimism', cls: 'crypto', price: 2.41, chg: 2.8, score: 63, tech: 66, inst: null, sent: 55, onchain: 64, setup: 'Coiled Spring', hr: 46, n: 39, regime: 'partial' },
    { sym: 'MRDN', name: 'Meridian Aerospace', cls: 'equity', price: 305.2, chg: 0.2, score: 61, tech: 55, inst: 68, sent: 38, onchain: null, setup: 'Ascending Triangle', hr: 44, n: 224, regime: 'mismatch' },
    { sym: 'AVX', name: 'Avaxis Cloud', cls: 'equity', price: 27.4, chg: -2.3, score: 58, tech: 52, inst: 44, sent: 62, onchain: null, setup: 'Short Interest Trend Break', hr: 41, n: 96, regime: 'partial' },
    { sym: 'DOT', name: 'Polkadot', cls: 'crypto', price: 8.92, chg: -0.6, score: 55, tech: 49, inst: null, sent: 51, onchain: 58, setup: 'Funding Rate Reversion', hr: 39, n: 28, regime: 'mismatch' },
    { sym: 'KLTM', name: 'Kelton Materials', cls: 'equity', price: 73.9, chg: 0.9, score: 52, tech: 47, inst: 55, sent: 40, onchain: null, setup: 'Cup and Handle', hr: 47, n: 158, regime: 'match' },
  ];

  const state = { assetClass: 'all', minScore: 0, sortKey: 'score', sortDir: 'desc', selected: ASSETS[0].sym, setupFilter: new Set() };

  function confidenceBand(n) {
    if (n >= 150) return { cls: 'badge-high', label: 'High' };
    if (n >= 40) return { cls: 'badge-mod', label: 'Moderate' };
    return { cls: 'badge-low', label: 'Low' };
  }
  function regimeLabel(r) {
    return { match: 'Match', partial: 'Partial', mismatch: 'Mismatch' }[r];
  }
  function regimeBadgeCls(r) {
    return { match: 'badge-high', partial: 'badge-mod', mismatch: 'badge-low' }[r];
  }

  function uniqueSetups() {
    return [...new Set(ASSETS.map(a => a.setup))];
  }

  function renderFilters() {
    const el = document.getElementById('setup-filters');
    el.innerHTML = uniqueSetups().map(s => {
      const count = ASSETS.filter(a => a.setup === s).length;
      return `<label class="filter-check"><input type="checkbox" data-setup="${s}"><span>${s}</span><span class="count mono">${count}</span></label>`;
    }).join('');
    el.querySelectorAll('input').forEach(inp => {
      inp.addEventListener('change', () => {
        const val = inp.getAttribute('data-setup');
        if (inp.checked) state.setupFilter.add(val); else state.setupFilter.delete(val);
        renderTable();
      });
    });
  }

  function visibleAssets() {
    return ASSETS.filter(a => {
      if (state.assetClass !== 'all' && a.cls !== state.assetClass) return false;
      if (a.score < state.minScore) return false;
      if (state.setupFilter.size > 0 && !state.setupFilter.has(a.setup)) return false;
      return true;
    }).sort((a, b) => {
      const dir = state.sortDir === 'asc' ? 1 : -1;
      if (state.sortKey === 'sym') return a.sym.localeCompare(b.sym) * dir;
      return (a[state.sortKey] - b[state.sortKey]) * dir;
    });
  }

  function subscoreBars(a) {
    const vals = [a.tech, a.inst, a.sent, a.onchain];
    return `<div class="subscore-bars">` + vals.map(v => {
      const h = v == null ? 3 : Math.max(3, Math.round((v / 100) * 18));
      return `<i class="${v == null ? '' : 'on'}" style="height:${h}px"></i>`;
    }).join('') + `</div>`;
  }

  function renderTable() {
    const rows = visibleAssets();
    document.getElementById('row-count').textContent = rows.length + ' assets';
    const tbody = document.getElementById('scan-tbody');
    tbody.innerHTML = rows.map(a => {
      const band = confidenceBand(a.n);
      const chgCls = a.chg >= 0 ? 'change-pos' : 'change-neg';
      const chgSign = a.chg >= 0 ? '+' : '';
      return `<tr data-sym="${a.sym}" class="${a.sym === state.selected ? 'selected' : ''}">
        <td><div class="asset-cell"><span class="sym">${a.sym}</span><span class="name">${a.name}</span></div></td>
        <td class="change-cell ${chgCls}">${chgSign}${a.chg.toFixed(1)}%</td>
        <td class="score-cell">${a.score}</td>
        <td>${subscoreBars(a)}</td>
        <td class="setup-cell">${a.setup}</td>
        <td class="hitrate-cell">${a.hr}% <span class="n">(n=${a.n})</span></td>
        <td><span class="badge ${band.cls}">${band.label}</span></td>
        <td><span class="badge ${regimeBadgeCls(a.regime)}">${regimeLabel(a.regime)}</span></td>
      </tr>`;
    }).join('');
    tbody.querySelectorAll('tr').forEach(tr => {
      tr.addEventListener('click', () => {
        state.selected = tr.getAttribute('data-sym');
        renderTable();
        renderDrilldown();
      });
    });
  }

  function renderDrilldown() {
    const a = ASSETS.find(x => x.sym === state.selected);
    if (!a) return;
    const band = confidenceBand(a.n);
    document.getElementById('dd-sym').textContent = a.sym;
    document.getElementById('dd-price').textContent = '$' + a.price.toLocaleString();
    document.getElementById('dd-name').textContent = a.name + ' · ' + (a.cls === 'crypto' ? 'Crypto' : 'Equity');
    document.getElementById('dd-composite').textContent = a.score;
    document.getElementById('dd-setup').textContent = a.setup;
    document.getElementById('dd-regime-badge').className = 'badge ' + regimeBadgeCls(a.regime);
    document.getElementById('dd-regime-badge').textContent = 'Regime ' + regimeLabel(a.regime);

    const subs = [
      { l: 'Technical', v: a.tech },
      { l: 'Institutional', v: a.inst },
      { l: 'Sentiment', v: a.sent },
      { l: 'On-chain', v: a.onchain },
    ];
    document.getElementById('dd-subscores').innerHTML = subs.map(s => {
      if (s.v == null) return `<div class="dd-score-row"><span class="lbl">${s.l}</span><span class="bar-track"></span><span class="val mono">—</span></div>`;
      return `<div class="dd-score-row"><span class="lbl">${s.l}</span><span class="bar-track"><span class="bar-fill" style="width:${s.v}%"></span></span><span class="val mono">${s.v}</span></div>`;
    }).join('');

    const contPct = Math.min(74, Math.max(38, Math.round(a.hr + 6)));
    const failPct = Math.min(40, Math.max(12, Math.round((100 - contPct) * 0.62)));
    const chopPct = 100 - contPct - failPct;
    document.getElementById('dd-narrative').innerHTML =
      `<b>Current setup matches ${a.n} historical analogs</b> (similarity ≥ 0.85). In ${contPct}% of cases price continued in the setup's direction (median ${(a.hr / 10).toFixed(1)}% over 12 sessions). In ${failPct}% of cases the move failed and reverted within 5 sessions. In ${chopPct}% of cases price chopped sideways. <b>Confidence: ${band.label.toLowerCase()}</b> — sample size ${a.n}, regime ${a.regime === 'match' ? 'consistent' : a.regime === 'partial' ? 'partially consistent' : 'inconsistent'} with current market.`;

    const canvas = document.getElementById('dd-cone-chart');
    if (canvas && window.renderConeChart) {
      renderConeChart(canvas, a.sym + '-' + a.setup, { n: a.n, drift: (a.score - 50) / 40, vol: 2.2 });
    }
  }

  function wireControls() {
    document.querySelectorAll('.universe-tabs button').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.universe-tabs button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.assetClass = btn.getAttribute('data-cls');
        renderTable();
      });
    });
    const range = document.getElementById('score-range');
    range.addEventListener('input', () => {
      state.minScore = Number(range.value);
      document.getElementById('score-range-val').textContent = range.value;
      renderTable();
    });
    document.querySelectorAll('#scan-thead th[data-sort]').forEach(th => {
      th.addEventListener('click', () => {
        const key = th.getAttribute('data-sort');
        if (state.sortKey === key) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        else { state.sortKey = key; state.sortDir = 'desc'; }
        renderTable();
      });
    });
  }

  window.addEventListener('DOMContentLoaded', function () {
    renderFilters();
    wireControls();
    renderTable();
    renderDrilldown();
  });
})();
