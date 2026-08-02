(function () {
  const els = {
    form: document.getElementById('term-search-form'),
    input: document.getElementById('term-symbol-input'),
    empty: document.getElementById('term-empty'),
    loading: document.getElementById('term-loading'),
    error: document.getElementById('term-error'),
    errorTitle: document.getElementById('term-error-title'),
    errorBody: document.getElementById('term-error-body'),
    errorHint: document.getElementById('term-error-hint'),
    result: document.getElementById('term-result'),
    demoBanner: document.getElementById('term-demo-banner'),
  };

  function showOnly(name) {
    ['empty', 'loading', 'error', 'result'].forEach(k => {
      els[k].hidden = k !== name;
    });
    if (name !== 'result') els.demoBanner.hidden = true;
  }

  function meterClass(score) {
    if (score >= 65) return 'good';
    if (score >= 45) return 'mid';
    return 'bad';
  }

  function renderBreakdownRows(container, entries) {
    container.innerHTML = entries.map(([label, c]) => `
      <div class="breakdown-row">
        <div class="row-top">
          <span class="factor">${label}</span>
          <span class="score mono">${c.score}<span style="color:var(--text-faint); font-size:0.75rem;"> / 100</span></span>
        </div>
        <div class="meter-track"><div class="meter-fill ${meterClass(c.score)}" style="width:${c.score}%"></div></div>
        <div class="row-top" style="margin-bottom:0;"><span class="weight">weight ${Math.round(c.weight * 100)}%</span></div>
        <div class="note">${c.note}</div>
      </div>
    `).join('');
  }

  async function runAnalysis(symbolRaw) {
    const symbol = symbolRaw.trim().toUpperCase();
    if (!symbol) return;
    els.input.value = symbol;
    showOnly('loading');

    let res, body;
    try {
      res = await fetch(`/api/analyze/${encodeURIComponent(symbol)}`);
      body = await res.json();
    } catch (netErr) {
      els.errorTitle.textContent = 'Could not reach the terminal backend';
      els.errorBody.textContent = 'The /api/analyze endpoint did not respond. Is the Node server running (npm start)?';
      els.errorHint.hidden = true;
      showOnly('error');
      return;
    }

    if (!res.ok) {
      els.errorHint.hidden = true;
      if (body.code === 'NO_API_KEY') {
        els.errorTitle.textContent = 'No data provider configured';
        els.errorBody.textContent = 'The backend needs a free Alpha Vantage API key to fetch real prices and fundamentals.';
        els.errorHint.hidden = false;
        els.errorHint.innerHTML = `Get a free key at <a href="https://www.alphavantage.co/support/#api-key" target="_blank" rel="noopener" style="color:var(--accent-strong)">alphavantage.co</a>, then set <code>ALPHA_VANTAGE_API_KEY</code> in <code>server/.env</code> (copy <code>server/.env.example</code>) and restart the server.`;
      } else if (body.code === 'UNKNOWN_SYMBOL') {
        els.errorTitle.textContent = `"${symbol}" not found`;
        els.errorBody.textContent = body.error || 'The data provider has no record for this symbol.';
      } else if (body.code === 'RATE_LIMITED') {
        els.errorTitle.textContent = 'Rate limited by the data provider';
        els.errorBody.textContent = body.error || 'Alpha Vantage’s free tier has a low daily/per-minute request cap. Wait a bit and try again.';
      } else {
        els.errorTitle.textContent = 'Something went wrong';
        els.errorBody.textContent = body.error || `Request failed with status ${res.status}.`;
      }
      showOnly('error');
      return;
    }

    render(body);
    els.demoBanner.hidden = !body.demo;
    showOnly('result');
  }

  function render(data) {
    const { technical, fundamental, verdict } = data;

    document.getElementById('v-symbol').textContent = data.symbol;
    document.getElementById('v-price').textContent = '$' + technical.indicators.close.toFixed(2);
    document.getElementById('v-name').textContent = fundamental.available
      ? [fundamental.raw.name, fundamental.raw.sector, fundamental.raw.industry].filter(Boolean).join(' · ')
      : '';
    document.getElementById('v-asof').textContent = data.asOf;
    document.getElementById('chart-symbol-label').textContent = data.symbol;

    const pill = document.getElementById('v-pill');
    pill.textContent = verdict.label;
    pill.className = 'verdict-pill tone-' + verdict.tone;
    document.getElementById('v-composite').textContent = verdict.composite + ' / 100 composite';

    const confEl = document.getElementById('v-confidence');
    if (verdict.confidenceNotes.length) {
      confEl.hidden = false;
      confEl.textContent = verdict.confidenceNotes.join(' ');
    } else {
      confEl.hidden = true;
    }

    document.getElementById('v-disclaimer').textContent = verdict.disclaimer;

    document.getElementById('tech-score-label').textContent = technical.score + ' / 100';
    renderBreakdownRows(document.getElementById('tech-breakdown'), [
      ['Trend', technical.components.trend],
      ['Momentum', technical.components.momentum],
      ['Volume confirmation', technical.components.volume],
    ]);

    const fundMetaEl = document.getElementById('fund-meta');
    const fundLabel = document.getElementById('fund-score-label');
    if (fundamental.available) {
      fundLabel.textContent = fundamental.score + ' / 100';
      fundMetaEl.hidden = false;
      const mc = fundamental.raw.marketCap;
      fundMetaEl.innerHTML = `<span class="tag">Market cap</span> ${mc ? '$' + (mc / 1e9).toFixed(1) + 'B' : '—'}`;
      renderBreakdownRows(document.getElementById('fund-breakdown'), [
        ['Valuation', fundamental.components.valuation],
        ['Profitability', fundamental.components.profitability],
        ['Growth', fundamental.components.growth],
        ['Analyst target', fundamental.components.analyst],
      ]);
    } else {
      fundLabel.textContent = 'unavailable';
      fundMetaEl.hidden = true;
      document.getElementById('fund-breakdown').innerHTML =
        `<div class="breakdown-row"><div class="note">${fundamental.rationale[0]}</div></div>`;
    }

    renderPriceChart(document.getElementById('price-chart'), technical.series);
    renderRsiChart(document.getElementById('rsi-chart'), technical.series.rsi14);
    renderMacdChart(document.getElementById('macd-chart'), technical.series.macdHistogram);
  }

  els.form.addEventListener('submit', (e) => {
    e.preventDefault();
    runAnalysis(els.input.value);
  });

  const params = new URLSearchParams(location.search);
  if (params.get('symbol')) runAnalysis(params.get('symbol'));
})();
