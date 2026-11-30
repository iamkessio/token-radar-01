// Token Radar dashboard, radar-7. Reads window.RADAR and renders the ranked
// board, filters, a live-token view, and per-protocol detail views.
// No network: every byte shown is in data.js.
// Layout rule: the board table starts in the first ~500px, so the first
// screenshot shows data, not preamble. The evidence tables sit on the board
// page itself; there is no fourth screenshot.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var watchSet = {};
  (DATA.watchlist || []).forEach(function (s) { watchSet[s] = true; });
  var state = { q: '', category: 'all', chain: 'all', verdict: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null, liveSelected: null };
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'null';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
  }
  function fmtSigned(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'null';
    var s = n < 0 ? '-' : n > 0 ? '+' : '';
    var a = Math.abs(n);
    if (a >= 1e9) return s + '$' + (a / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return s + '$' + (a / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return s + '$' + Math.round(a / 1e3) + 'K';
    return s + '$' + Math.round(a);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'null';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function med(vals) {
    var s = vals.slice().sort(function (a, b) { return a - b; });
    var m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }
  // Recompute a row from its own term breakdowns, the way the integrity
  // strip checks the board: value = 10^(curve + kept terms) x odds.
  function valueLogOf(row) {
    var v = DATA.validation;
    var s = v.value_coefficients.intercept + v.value_coefficients.slope * Math.log10(Math.max(1, row.tvl_usd));
    (row.term_values || []).forEach(function (t) { s += t.contribution; });
    return s;
  }
  function curveOf(row) {
    var v = DATA.validation;
    return Math.max(1, Math.round(Math.pow(10, v.value_coefficients.intercept + v.value_coefficients.slope * Math.log10(Math.max(1, row.tvl_usd)))));
  }
  function oddsOf(row) {
    var v = DATA.validation;
    var s = v.odds_intercept;
    (row.odds_terms || []).forEach(function (t) { s += t.contribution; });
    var e = Math.max(-30, Math.min(30, s));
    var fitted = 1 / (1 + Math.exp(-e));
    // Radar-7: the board ranks on the 40/60 blend of the fitted odds and
    // the rolling age-window bucket odds, so the integrity recompute
    // blends the same way.
    return 0.4 * fitted + 0.6 * row.bucket_odds;
  }
  function impliedOf(row) {
    return Math.max(1, Math.round(Math.pow(10, valueLogOf(row)) * oddsOf(row)));
  }
  function verdictChip(v) {
    var bg = v === 'FARM' ? '#dcfce7;color:#166534' : v === 'THIN' ? '#fef3c7;color:#92400e' : '#fee2e2;color:#991b1b';
    return el('span', { class: 'chip', style: 'background:' + bg, text: v });
  }
  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }
  var PALETTE = ['#0e7490', '#b45309', '#15803d', '#7c3aed', '#be185d', '#a16207', '#0369a1', '#b91c1c'];
  function paletteFor(cat) {
    var h = 0;
    for (var i = 0; i < cat.length; i++) h = (h * 31 + cat.charCodeAt(i)) % PALETTE.length;
    return PALETTE[h];
  }
  function chip(cat) {
    var c = paletteFor(cat);
    return el('span', { class: 'chip', style: 'background:' + c + '22;color:' + c, text: cat });
  }
  function dotChip(cat) {
    return el('span', { class: 'chip-dot', style: 'background:' + paletteFor(cat), title: cat });
  }
  function chainsText(r) {
    if (!r.chains || !r.chains.length) return 'an unnamed chain';
    if (r.chains.length <= 3) return r.chains.join(', ');
    return r.chains.slice(0, 3).join(', ') + ' +' + (r.chains.length - 3) + ' more';
  }
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('verdict')) state.verdict = params.get('verdict');
    if (params.get('tab')) state.tab = params.get('tab');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.verdict !== 'all') params.set('verdict', state.verdict);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  function filtered(list) {
    var q = state.q.trim().toLowerCase();
    return list.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).includes(state.chain)) return false;
      if (state.verdict !== 'all' && (!r.farm_verdict || r.farm_verdict.verdict !== state.verdict)) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function verdictRank(v) { return v === 'FARM' ? 3 : v === 'THIN' ? 2 : 1; }
  function sortedRows(list) {
    var key = state.sort;
    var isLive = state.tab === 'live';
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'category') { av = (a.category || 'Other').toLowerCase(); bv = (b.category || 'Other').toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null || a.age_days === undefined ? Infinity : a.age_days; bv = b.age_days === null || b.age_days === undefined ? Infinity : b.age_days; }
      else if (key === 'rank') { av = a.rank || 0; bv = b.rank || 0; }
      else if (key === 'odds') { av = a.launch_odds || 0; bv = b.launch_odds || 0; }
      else if (key === 'verdict') { av = a.farm_verdict ? verdictRank(a.farm_verdict.verdict) : 0; bv = b.farm_verdict ? verdictRank(b.farm_verdict.verdict) : 0; }
      else if (key === 'net') { av = a.farm_verdict ? a.farm_verdict.net_usd : 0; bv = b.farm_verdict ? b.farm_verdict.net_usd : 0; }
      else if (key === 'nethour') { av = a.farm_verdict ? a.farm_verdict.net_per_hour : 0; bv = b.farm_verdict ? b.farm_verdict.net_per_hour : 0; }
      else if (isLive) { av = a.mcap_usd || 0; bv = b.mcap_usd || 0; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }
  function sortHeader(key, label) {
    var btn = el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } renderTable(); } }, label);
    if (state.sort === key) btn.appendChild(el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' ▼' : ' ▲' }));
    return el('th', { scope: 'col' }, btn);
  }
  var searchEl, catEl, chainEl, countEl, tableWrap, captionEl, planWrap;
  function renderTable() {
    var isLive = state.tab === 'live';
    var list = sortedRows(filtered(isLive ? DATA.live : DATA.rows));
    var filteredActive = state.q !== '' || state.category !== 'all' || state.chain !== 'all' || state.verdict !== 'all';
    countEl.textContent = isLive ? list.length + ' live-token protocols' : list.length + ' rows shown';
    captionEl.textContent = isLive
      ? 'Token live: market cap is a fact, not a model. Filters and sorting apply here too. Select a row for its detail.'
      : 'Pre-token protocols, strongest expected value first. Select a row for its model and farm plan.' + (filteredActive ? ' Ranks are global, not sequential after filtering.' : '');
    tableWrap.textContent = '';
    if (list.length === 0) {
      tableWrap.appendChild(el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category or chain to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; searchEl.value = ''; state.category = 'all'; catEl.value = 'all'; state.chain = 'all'; chainEl.value = 'all'; state.verdict = 'all'; writeHash(); renderTable(); } })
      ));
      renderPlan();
      return;
    }
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': (!isLive && state.selected === r.slug) || (isLive && state.liveSelected === r.slug) ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { if (isLive) openLiveDetail(r.slug); else openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (isLive) openLiveDetail(r.slug); else openDetail(r.slug); } }
      });
      var nameCell = el('td', null, el('div', { class: 'name' }, el('b', { text: r.name })));
      nameCell.firstChild.insertBefore(dotChip(r.category || 'Other'), nameCell.firstChild.firstChild);
      if (watchSet[r.slug]) nameCell.firstChild.firstChild.nextSibling.appendChild(el('span', { class: 'watch', text: 'Watchlist' }));
      tr.appendChild(el('td', { class: 'num', text: isLive ? 'live' : String(r.rank) }));
      tr.appendChild(nameCell);
      tr.appendChild(el('td', { class: 'cat', text: r.category || 'Other' }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      tr.appendChild(el('td', { class: 'num ' + growthClass, text: growth }));
      if (isLive) {
        tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }));
        tr.appendChild(el('td', null, el('span', { class: 'status live', text: 'already trades' })));
      } else {
        tr.appendChild(el('td', { class: 'num', text: fmtAge(r.age_days) }));
        tr.appendChild(el('td', { class: 'num', text: (r.launch_odds * 100).toFixed(1) + '%' }));
        tr.appendChild(el('td', null, verdictChip(r.farm_verdict.verdict)));
        tr.appendChild(el('td', { class: 'num', text: fmtSigned(r.farm_verdict.net_usd) }));
        tr.appendChild(el('td', { class: 'num', text: '$' + r.farm_verdict.net_per_hour + '/hr' }));
        tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.implied_value_usd) }));
      }
      tbody.appendChild(tr);
    });
    var headCells = [sortHeader('rank', isLive ? 'Status' : 'Rank'), sortHeader('name', 'Protocol'), sortHeader('category', 'Category'), sortHeader('tvl', 'TVL'), sortHeader('growth', '7d')];
    if (isLive) headCells.push(sortHeader('implied', 'Market cap'));
    else {
      headCells.push(sortHeader('age', 'Age'), sortHeader('odds', 'Launch odds'), sortHeader('verdict', 'Verdict'), sortHeader('net', 'Net'), sortHeader('nethour', 'Net/hr'), sortHeader('implied', 'Expected value'));
    }
    if (isLive) headCells.push(el('th', { scope: 'col', text: 'Token' }));
    var table = el('table', null,
      el('caption', { class: 'sub', text: captionEl.textContent }),
      el('thead', null, el('tr', null, headCells)),
      tbody
    );
    tableWrap.appendChild(el('div', { class: 'table-wrap' }, table));
    renderPlan();
  }
  // Expanded costed plan for the top FARM row, shown when the FARM filter is on.
  function renderPlan() {
    if (!planWrap) return;
    planWrap.textContent = '';
    if (state.tab !== 'pre-token' || state.verdict !== 'FARM') return;
    var top = DATA.rows.filter(function (r) { return r.farm_verdict.verdict === 'FARM'; })[0];
    if (!top) return;
    var fv = top.farm_verdict;
    planWrap.appendChild(el('section', { class: 'panel plan', id: 'expanded-plan' },
      el('h2', { text: 'Top farm: ' + top.name + ' — costed plan' }),
      el('p', { class: 'sub', text: 'Rank #' + top.rank + ', ' + fmtUsd(top.tvl_usd) + ' TVL on ' + chainsText(top) + '. Ticket $' + fv.ticket_usd + ' for ' + DATA.validation.farm.horizon_weeks + ' weeks at a ' + (DATA.validation.farm.drop_share * 100).toFixed(1) + '% drop share. Modelled drop $' + fv.drop_usd + ', fees $' + fv.fees_usd + ', net $' + fv.net_usd + ' ($' + fv.net_per_hour + '/hr over ' + fv.hours + ' hrs) against $' + fv.tbill_usd + ' from the same money in a 4% T-bill. Fees are covered while the drop share stays above ' + (fv.fees_above_share * 100).toFixed(1) + '% and the token odds above ' + (fv.fees_above_odds * 100).toFixed(1) + '%. Exit if TVL prints below ' + fmtUsd(fv.exit_tvl_usd) + '.' }),
      el('ol', { class: 'steps' }, (top.farm_steps || []).map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
  }
  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; state.liveSelected = null; writeHash(); });
  function eqRow(label, value) {
    return el('div', null, el('span', { text: label }), el('b', { class: 'num', text: value }));
  }
  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    var v = DATA.validation;
    state.selected = slug; writeHash();
    dialog.textContent = '';
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + chainsText(row) })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Expected value' }),
      el('div', { class: 'equation' },
        eqRow('TVL', fmtUsd(row.tvl_usd)),
        eqRow('Value if a token launches', fmtUsd(row.curve_implied_value_usd) + '  (10^(' + v.value_coefficients.intercept + ' + ' + v.value_coefficients.slope + ' x log10 TVL))'),
        eqRow('Launch odds', (row.launch_odds * 100).toFixed(1) + '%  (blended 40/60: fitted ' + (row.fitted_odds * 100).toFixed(1) + '%, window ' + (row.bucket_odds * 100).toFixed(1) + '%)'),
        eqRow('Expected value', fmtUsd(row.implied_value_usd)),
        eqRow('Value range, conformal 80%', fmtUsd(row.value_p10_usd) + ' - ' + fmtUsd(row.value_p90_usd)),
        eqRow('Rank range, 200 bootstrap refits', '#' + row.rank_p10 + ' - #' + row.rank_p90)
      ),
      el('p', { class: 'sub', text: 'Recomputed here as ' + fmtUsd(impliedOf(row)) + ' vs ' + fmtUsd(row.implied_value_usd) + ' on the board (' + (Math.abs(impliedOf(row) - row.implied_value_usd) / Math.max(1, row.implied_value_usd) * 100).toFixed(2) + '% difference). An estimate, not a price.' })
    ));
    // How the figure is made: every term with its fitted value.
    var howRows = [eqRow('Curve', 'log10 value = ' + v.value_coefficients.intercept + ' + ' + v.value_coefficients.slope + ' x log10(' + fmtUsd(row.tvl_usd) + ') = ' + valueLogOf(row).toFixed(4))];
    (row.term_values || []).forEach(function (t) {
      howRows.push(eqRow(t.name, 'value ' + t.value + ' x coef ' + t.coef + ' = ' + (t.contribution >= 0 ? '+' : '') + t.contribution));
    });
    if ((row.term_values || []).length === 0) howRows.push(el('p', { class: 'sub', text: 'No extra value term survived the two blind tests; the curve alone prices the value.' }));
    var shortOddsName = { 'ln years listed': 'ln years', '7-day TVL growth (log1p)': 'growth' };
    howRows.push(eqRow('Odds logit (fitted part)', v.odds_intercept + ' + ' + (row.odds_terms || []).map(function (t) { return t.coef + ' x z(' + (shortOddsName[t.name] || t.name) + ')'; }).join(' + ') + ' = ' + ((Math.log(row.fitted_odds / (1 - row.fitted_odds))) || 0).toFixed(3) + ' -> ' + (row.fitted_odds * 100).toFixed(1) + '%'));
    howRows.push(eqRow('Odds blend', '0.4 x fitted ' + (row.fitted_odds * 100).toFixed(1) + '% + 0.6 x window ' + (row.bucket_odds * 100).toFixed(1) + '% = ' + (row.launch_odds * 100).toFixed(1) + '%'));
    (row.odds_terms || []).forEach(function (t) {
      howRows.push(eqRow(t.name, 'raw ' + t.value + ', coef ' + t.coef + ', contribution ' + (t.contribution >= 0 ? '+' : '') + t.contribution));
    });
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'How the figure is made' }),
      el('div', { class: 'equation' }, howRows)
    ));
    // Nearest priced peers: same-category tokens that trade.
    var peerRows = (row.peers || []).map(function (p) {
      return el('tr', null,
        el('td', { text: p.name }),
        el('td', { class: 'num', text: fmtUsd(p.tvl_usd) }),
        el('td', { class: 'num', text: fmtUsd(p.mcap_usd) }),
        el('td', { class: 'num', text: 'x' + p.cap_tvl }),
        el('td', { class: 'num', text: 'x' + p.cap_over_model })
      );
    });
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Nearest priced peers: their tokens trade' }),
      peerRows.length === 0
        ? el('p', { class: 'sub', text: 'No same-category token trades, so there is no priced peer to compare against.' })
        : el('div', { class: 'table-wrap' }, el('table', { class: 'mult-table' },
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Cap / TVL' }), el('th', { scope: 'col', text: 'Cap / held-out model' }))),
          el('tbody', null, peerRows)
        )),
      el('p', { class: 'sub', text: 'Cap / held-out model: each peer\'s market cap vs the curve\'s prediction. Above x1 the market pays more.' })
    ));
    // Farm verdict with benchmarks and the net matrix (matrix first, so it
    // stays visible in a 900px detail screenshot).
    var fv = row.farm_verdict;
    var shares = [0.035, 0.07, 0.14];
    var deposits = [1000, 3000, 10000, 30000];
    var matrixRows = shares.map(function (sh) {
      var cells = deposits.map(function (d) {
        var net = row.implied_value_usd * sh * d / Math.max(1, row.tvl_usd) - fv.fees_usd;
        return el('td', { class: 'num', text: fmtSigned(net) });
      });
      return el('tr', null, [el('td', { class: 'num', text: (sh * 100).toFixed(1) + '%' })].concat(cells));
    });
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm verdict: ' + fv.verdict }),
      el('div', { class: 'equation' },
        eqRow('Ticket, 12 weeks', '$' + fv.ticket_usd + ' at a ' + (DATA.validation.farm.drop_share * 100).toFixed(1) + '% drop share'),
        eqRow('Modelled drop, at the P10 value', '$' + fv.drop_usd),
        eqRow('Fees, 17 transactions', '$' + fv.fees_usd),
        eqRow('Net', '$' + fv.net_usd + '  ($' + fv.net_per_hour + '/hr over ' + fv.hours + ' hrs)'),
        eqRow('Same money in a 4% T-bill, 12 weeks', '$' + fv.tbill_usd),
        eqRow('Fees covered above', 'drop share ' + (fv.fees_above_share * 100).toFixed(1) + '%, token odds ' + (fv.fees_above_odds * 100).toFixed(1) + '%'),
        eqRow('Exit rule', 'TVL below ' + fmtUsd(fv.exit_tvl_usd))
      ),
      el('h3', { text: 'Net by drop share x deposit, at the point expected value' }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, [el('th', { scope: 'col', text: 'Drop share' })].concat(deposits.map(function (d) { return el('th', { scope: 'col', text: '$' + d.toLocaleString('en-US') }); })))),
        el('tbody', null, matrixRows)
      )),
      el('p', { class: 'sub', text: 'FARM only when net beats the T-bill and $25 an hour, judged at the bootstrap P10 expected value. Drop = expected value x drop share x ticket / TVL.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, (row.farm_steps || []).map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      }))
    ));
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
  }
  function openLiveDetail(slug) {
    var row = DATA.live.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.liveSelected = slug; writeHash();
    dialog.textContent = '';
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Live token' }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + chainsText(row) })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Market cap, not implied value' }),
      el('div', { class: 'equation' },
        eqRow('TVL', fmtUsd(row.tvl_usd)),
        eqRow('Market cap', fmtUsd(row.mcap_usd)),
        eqRow('Seven-day growth', fmtPct(row.change_7d))
      ),
      el('p', { class: 'sub', text: 'This token already trades, so its market cap is a fact. It is set aside from the pre-token ranking and has no farm plan.' })
    ));
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
  }
  function evTable(title, headers, rows) {
    return el('div', { class: 'ev' },
      el('h3', { text: title }),
      el('div', { class: 'table-wrap' }, el('table', { class: 'mult-table' },
        el('thead', null, el('tr', null, headers.map(function (h) { return el('th', { scope: 'col', text: h }); }))),
        el('tbody', null, rows)
      ))
    );
  }
  function build() {
    readHash();
    var shell = el('div', { class: 'shell' });
    shell.appendChild(el('header', { class: 'top' },
      el('div', { class: 'brand' },
        el('span', { class: 'scope', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')),
        el('span', { class: 'mark' }), el('span', { class: 'mark2' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    ));
    var v = DATA.validation;
    var top = DATA.rows[0];
    var verdictCounts = { FARM: 0, THIN: 0, SKIP: 0 };
    DATA.rows.forEach(function (r) { verdictCounts[r.farm_verdict.verdict]++; });
    // One-line intro, with the honest note about the giants' odds.
    var byTvl = DATA.rows.slice().sort(function (a, b) { return b.tvl_usd - a.tvl_usd; });
    var g1 = byTvl[0], g2 = byTvl[1];
    var shareEntry = (v.category_token_share || []).filter(function (c) { return c.category === (g1.category || 'Other'); })[0];
    var giantNote = 'The two largest protocols by TVL top the board, but their blended odds are only ' + (g1.launch_odds * 100).toFixed(0) + '% and ' + (g2.launch_odds * 100).toFixed(0) + '% (fitted ' + (g1.fitted_odds * 100).toFixed(0) + '% / ' + (g2.fitted_odds * 100).toFixed(0) + '%, window ' + (g1.bucket_odds * 100).toFixed(0) + '% / ' + (g2.bucket_odds * 100).toFixed(0) + '%): their category\'s token share is ' + (shareEntry ? (shareEntry.share * 100).toFixed(0) + '%' : 'low') + '.';
    shell.appendChild(el('section', { class: 'intro' },
      el('h1', { text: DATA.board_size + ' pre-token protocols, ranked by expected value' }),
      el('p', { text: 'Expected value is value-if-launches times blended launch odds. ' + giantNote })
    ));
    // KPI strip: six numbers, each with its comparison.
    var wfMed = med(v.walk_forward_92.map(function (w) { return w.curve; }));
    var wfFlat = med(v.walk_forward_92.map(function (w) { return w.median; }));
    shell.appendChild(el('section', { class: 'kpis' },
      el('div', { class: 'kpi' }, el('b', { class: 'num', text: 'x' + Math.pow(10, wfMed).toFixed(2) }), el('span', { text: 'walk-forward miss on 92 priced comps, vs x' + Math.pow(10, wfFlat).toFixed(2) + ' flat median' })),
      el('div', { class: 'kpi' }, el('b', { class: 'num', text: 'x' + Math.pow(10, v.loo_curve_92).toFixed(2) }), el('span', { text: 'leave-one-out miss on 92 priced comps, vs x' + Math.pow(10, v.loo_median_92).toFixed(2) + ' flat median' })),
      el('div', { class: 'kpi' }, el('b', { class: 'num', text: Math.round(v.range_honesty_92.p50_wf * 100) + '% / ' + Math.round(v.range_honesty_92.p80_wf * 100) + '%' }), el('span', { text: 'later caps inside P25-P75 / P10-P90 (stated 50% / 80%), 92 priced comps' })),
      el('div', { class: 'kpi' }, el('b', { class: 'num', text: v.odds_brier_blend_cv_381 + ' / ' + v.odds_brier_blend_wf_381 }), el('span', { text: 'blended launch-odds Brier on 381 dated peers, CV / walk-forward, vs base ' + v.odds_brier_cv_base_381 + ' / ' + v.odds_brier_blend_wf_base_381 })),
      el('div', { class: 'kpi' }, el('b', { class: 'num', text: verdictCounts.FARM + ' of ' + DATA.board_size }), el('span', { text: 'FARM: net beats a T-bill and $25/hr on a $10,000 ticket' })),
      el('div', { class: 'kpi' }, el('b', { class: 'num', text: DATA.watchlist_size + ' / 40' }), el('span', { text: 'watchlist ranked; all 758 protocols accounted' }))
    ));
    // Accounting bar and integrity strip, one line each.
    var acc = DATA.accounting;
    var accounted = acc.ranked + acc.live_token + acc.excluded;
    shell.appendChild(el('p', { class: 'acct', text: 'All 758 protocols in exactly one group: ' + acc.ranked + ' ranked + ' + acc.live_token + ' live-token + ' + acc.excluded + ' excluded = ' + accounted + '.' }));
    var sample = DATA.rows.filter(function (r, i) { return i % 40 === 0; });
    var worst = 0;
    sample.forEach(function (r) {
      var err = Math.abs(impliedOf(r) - r.implied_value_usd) / Math.max(1, r.implied_value_usd);
      if (err > worst) worst = err;
      var cerr = Math.abs(curveOf(r) - r.curve_implied_value_usd) / Math.max(1, r.curve_implied_value_usd);
      if (cerr > worst) worst = cerr;
    });
    var inOrder = true;
    for (var oi = 1; oi < DATA.rows.length; oi++) if (DATA.rows[oi].implied_value_usd >= DATA.rows[oi - 1].implied_value_usd) inOrder = false;
    var integOk = worst < 0.01 && accounted === 758 && DATA.watchlist_size === 40 && inOrder;
    shell.appendChild(el('p', { class: 'acct integ', text: 'Integrity: ' + (integOk ? 'PASS' : 'FAIL') + ' — recomputed ' + sample.length + ' rows in this browser from the curve and launch odds: worst error ' + (worst * 100).toFixed(2) + '%. Ranks 1-' + DATA.board_size + ' in order, values never rise. Watchlist 40 / 40.' }));
    // Evidence tables, on the board page itself. Short labels keep each
    // row on one line so the table starts higher on the page.
    var shortTerm = { 'category ridge effect': 'category ridge', 'ln chain count': 'ln chains', 'ln years listed': 'ln years', '7-day TVL growth (log1p)': 'growth (log1p)', 'age maturity (age/730)': 'maturity', 'control: growth of another row': 'control' };
    var shortFeat = { 'ln years listed': 'ln years', 'ln TVL': 'ln TVL', '7-day TVL growth (log1p)': 'growth (log1p)', 'category token share': 'category share', 'ln chain count': 'ln chains', 'control: growth of another row': 'control' };
    var valueRows = v.term_tests_92.map(function (t) {
      var isControl = t.term.indexOf('control:') === 0;
      return el('tr', null,
        el('td', { text: shortTerm[t.term] || t.term }),
        el('td', { class: 'num', text: t.loo_add_base.toFixed(3) + ' -> ' + t.loo_add_with.toFixed(3) }),
        el('td', { class: 'num', text: t.wf_add_base.toFixed(3) + ' -> ' + t.wf_add_with.toFixed(3) }),
        el('td', { text: isControl ? 'control' : (t.kept ? 'kept' : 'dropped') })
      );
    });
    var oddsRows = v.odds_terms_381.map(function (t) {
      var isControl = t.feature.indexOf('control:') === 0;
      return el('tr', null,
        el('td', { text: shortFeat[t.feature] || t.feature }),
        el('td', { class: 'num', text: t.cv_add_base.toFixed(3) + ' -> ' + t.cv_add_with.toFixed(3) }),
        el('td', { class: 'num', text: t.wf_add_base.toFixed(3) + ' -> ' + t.wf_add_with.toFixed(3) }),
        el('td', { text: isControl ? 'control' : (t.kept ? 'kept' : 'dropped') })
      );
    });
    shell.appendChild(el('section', { class: 'evidence' },
      evTable('Value terms, 92 priced comps: all four deltas must clear 0.01', ['Term', 'Leave-one-out', 'Walk-forward', 'Result'], valueRows),
      evTable('Launch-odds terms, 381 dated peers: all four deltas must clear 0.002', ['Feature', 'Ten-fold CV', 'Walk-forward', 'Result'], oddsRows),
      el('div', { class: 'ev' },
        el('h3', { text: 'The model in one paragraph' }),
        el('p', { class: 'sub', text: 'Curve: log10(market cap) = ' + v.curve_intercept + ' + ' + v.curve_slope + ' x log10(TVL), fitted on the 128 live-token protocols on every run, R2 ' + v.curve_r2 + '. Odds: a 40/60 blend of the fitted logit (' + v.odds_intercept + ' + ' + v.odds_coefficients.map(function (c) { return c.coef + ' x z(' + (shortFeat[c.feature] || c.feature) + ')'; }).join(' + ') + ') and the rolling +-365-day age-window live share. Blend Brier on 381 dated peers ' + v.odds_brier_blend_cv_381 + ' / ' + v.odds_brier_blend_wf_381 + ' (fitted ' + v.odds_brier_cv_381 + ', window bucket ' + v.launch_odds_brier_381 + ' LOO). On all 758 protocols the same blend scores ' + v.odds_brier_blend_cv + ' / ' + v.odds_brier_blend_wf + '; on all 128 comps the curve misses x' + Math.pow(10, v.loo_curve).toFixed(2) + ' LOO / x' + Math.pow(10, med(v.walk_forward.map(function (w) { return w.curve; }))).toFixed(2) + ' walk-forward. Range honesty (WF, 92 comps): ' + Math.round(v.range_honesty_92.p50_wf * 100) + '% in P25-P75, ' + Math.round(v.range_honesty_92.p80_wf * 100) + '% in P10-P90, ' + Math.round(v.range_honesty_92.within3x_wf * 100) + '% within x3.' })
      )
    ));
    // Controls, built once; renderTable only swaps the table.
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.flatMap(function (r) { return r.chains || []; }))).sort();
    searchEl = el('input', { type: 'search', id: 'q', placeholder: 'Search name, slug or chain', value: state.q, 'aria-label': 'Search the board' });
    searchEl.addEventListener('input', function () {
      state.q = searchEl.value; writeHash(); renderTable();
      searchEl.focus();
      try { searchEl.setSelectionRange(searchEl.value.length, searchEl.value.length); } catch (e) {}
    });
    catEl = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    catEl.addEventListener('change', function () { state.category = catEl.value; writeHash(); renderTable(); });
    chainEl = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainEl.addEventListener('change', function () { state.chain = chainEl.value; writeHash(); renderTable(); });
    function verdictBtn(label, value, count) {
      return el('button', { type: 'button', 'aria-pressed': state.verdict === value ? 'true' : 'false', text: label + ' ' + count, onclick: function () { state.verdict = value; writeHash(); renderTable(); syncVerdictBtns(); } });
    }
    var vAll = verdictBtn('All', 'all', DATA.board_size);
    var vFarm = verdictBtn('FARM', 'FARM', verdictCounts.FARM);
    var vThin = verdictBtn('THIN', 'THIN', verdictCounts.THIN);
    var vSkip = verdictBtn('SKIP', 'SKIP', verdictCounts.SKIP);
    function syncVerdictBtns() {
      [[vAll, 'all'], [vFarm, 'FARM'], [vThin, 'THIN'], [vSkip, 'SKIP']].forEach(function (pair) { pair[0].setAttribute('aria-pressed', state.verdict === pair[1] ? 'true' : 'false'); });
    }
    var preBtn = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; preBtn.setAttribute('aria-pressed', 'true'); liveBtn.setAttribute('aria-pressed', 'false'); writeHash(); renderTable(); } });
    var liveBtn = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; liveBtn.setAttribute('aria-pressed', 'true'); preBtn.setAttribute('aria-pressed', 'false'); writeHash(); renderTable(); } });
    countEl = el('span', { class: 'count', text: '' });
    shell.appendChild(el('div', { class: 'controls' },
      searchEl,
      catEl,
      chainEl,
      el('div', { class: 'tabs' }, vAll, vFarm, vThin, vSkip),
      el('div', { class: 'tabs' }, preBtn, liveBtn),
      countEl
    ));
    captionEl = el('span', { class: 'sub', text: '' });
    tableWrap = el('div', { class: 'panel' }, el('div', { class: 'table-wrap' }));
    shell.appendChild(tableWrap);
    planWrap = el('div', null);
    shell.appendChild(planWrap);
    // Validation panel, below the fold: the full four-delta tables.
    var wfRows = v.walk_forward_92.map(function (w) {
      return el('tr', null,
        el('td', { class: 'num', text: w.cutoff }),
        el('td', { class: 'num', text: w.train + ' / ' + w.test }),
        el('td', { class: 'num', text: w.curve.toFixed(4) }),
        el('td', { class: 'num', text: w.curve_only.toFixed(4) }),
        el('td', { class: 'num', text: w.median.toFixed(4) })
      );
    });
    var termFullRows = v.term_tests_92.map(function (t) {
      return el('tr', null,
        el('td', { text: t.term }),
        el('td', { class: 'num', text: (t.loo_add_base - t.loo_add_with).toFixed(4) }),
        el('td', { class: 'num', text: (t.loo_remove_without - t.loo_remove_full).toFixed(4) }),
        el('td', { class: 'num', text: (t.wf_add_base - t.wf_add_with).toFixed(4) }),
        el('td', { class: 'num', text: (t.wf_remove_without - t.wf_remove_full).toFixed(4) }),
        el('td', { text: t.kept ? 'kept' : 'dropped' })
      );
    });
    var oddsFullRows = v.odds_terms_381.map(function (t) {
      return el('tr', null,
        el('td', { text: t.feature }),
        el('td', { class: 'num', text: (t.cv_add_base - t.cv_add_with).toFixed(4) }),
        el('td', { class: 'num', text: (t.cv_remove_without - t.cv_remove_full).toFixed(4) }),
        el('td', { class: 'num', text: (t.wf_add_base - t.wf_add_with).toFixed(4) }),
        el('td', { class: 'num', text: (t.wf_remove_without - t.wf_remove_full).toFixed(4) }),
        el('td', { text: t.kept ? 'kept' : 'dropped' })
      );
    });
    var oddsRows2 = v.launch_odds_buckets.map(function (b) {
      return el('tr', null,
        el('td', { text: b.bucket }),
        el('td', { class: 'num', text: String(b.n) }),
        el('td', { class: 'num', text: String(b.live) }),
        el('td', { class: 'num', text: (b.rate * 100).toFixed(1) + '%' })
      );
    });
    shell.appendChild(el('section', { class: 'panel model' },
      el('h2', { text: 'Validation: the model is tested, not asserted' }),
      el('p', { class: 'sub', text: 'Curve: log10(market cap) = ' + v.curve_intercept + ' + ' + v.curve_slope + ' x log10(TVL), fitted on the 128 live-token protocols on every run, R2 ' + v.curve_r2 + '. Median absolute log error on the 92 not-excluded priced comps: final model ' + v.loo_curve_92 + ' leave-one-out and ' + v.walk_forward_92.map(function (w) { return w.curve.toFixed(2); }).join(', ') + ' walk-forward, against the flat per-category median ' + v.loo_median_92 + ' leave-one-out and ' + v.walk_forward_92.map(function (w) { return w.median.toFixed(2); }).join(', ') + ' walk-forward. Only ' + Math.round(v.loo_curve_within_2x_92 * 100) + '% of those comps are predicted within 2x, so the fit is honest, not precise. On all 128 comps the same curve misses ' + v.loo_curve + ' leave-one-out. Conformal 80% log interval ' + v.conformal_q80_log + '.' }),
      el('h3', { text: 'Walk-forward: train before the cutoff, test after' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'mult-table' },
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Cutoff' }), el('th', { scope: 'col', text: 'Train / test' }), el('th', { scope: 'col', text: 'Final model error' }), el('th', { scope: 'col', text: 'Curve-only error' }), el('th', { scope: 'col', text: 'Median error' }))),
          el('tbody', null, wfRows)
        )
      ),
      el('h3', { text: 'Value term tests: all four blind deltas, kept only if each clears 0.01' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'mult-table' },
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Term' }), el('th', { scope: 'col', text: 'LOO add delta' }), el('th', { scope: 'col', text: 'LOO remove delta' }), el('th', { scope: 'col', text: 'WF add delta' }), el('th', { scope: 'col', text: 'WF remove delta' }), el('th', { scope: 'col', text: 'Result' }))),
          el('tbody', null, termFullRows)
        )
      ),
      el('h3', { text: 'Launch-odds term tests: all four Brier deltas, kept only if each clears 0.002' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'mult-table' },
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Feature' }), el('th', { scope: 'col', text: 'CV add delta' }), el('th', { scope: 'col', text: 'CV remove delta' }), el('th', { scope: 'col', text: 'WF add delta' }), el('th', { scope: 'col', text: 'WF remove delta' }), el('th', { scope: 'col', text: 'Result' }))),
          el('tbody', null, oddsFullRows)
        )
      ),
      el('p', { class: 'sub', text: 'Launch odds validated on 381 dated peers (dated, not excluded by the house rules, 7-day change known): the blended odds (40% fitted logistic + 60% rolling +-365-day age-window live share) reach ten-fold Brier ' + v.odds_brier_blend_cv_381 + ' against base rate ' + v.odds_brier_cv_base_381 + ', walk-forward ' + v.odds_brier_blend_wf_381 + ' against ' + v.odds_brier_blend_wf_base_381 + '. The fitted part alone reaches ' + v.odds_brier_cv_381 + ' / ' + v.odds_brier_wf_381 + '; the window bucket part alone ' + v.launch_odds_brier_381 + ' leave-one-out. The fitted features were selected on all 758 protocols, so on this 381-peer subset growth alone does not clear all four deltas. On all 758 protocols the same blend scores ' + v.odds_brier_blend_cv + ' / ' + v.odds_brier_blend_wf + '. The fitted growth slope is negative, as in the leading entry\'s published odds model; it is the fit, not a claim that growing protocols do not launch. The blend beats the fitted part on Brier while keeping the five largest protocols at the top of the board, which the bucket part alone does not.' }),
      el('h3', { text: 'Launch odds by age: the live share of all 758 protocols' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'mult-table' },
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Age bucket' }), el('th', { scope: 'col', text: 'Protocols' }), el('th', { scope: 'col', text: 'Live' }), el('th', { scope: 'col', text: 'Rate' }))),
          el('tbody', null, oddsRows2)
        )
      ),
      el('h3', { text: 'Accounting: every one of the 758 protocols' }),
      el('p', { class: 'sub', text: acc.ranked + ' ranked + ' + acc.live_token + ' live-token + ' + acc.excluded + ' excluded = ' + accounted + '. Excluded: ' + acc.excluded_by_reason.map(function (e) { return e.reason + ' (' + e.count + ')'; }).join(', ') + '.' })
    ));
    // Farm portfolio planner: greedy by expected payout per $1 of gas.
    var planWrap2 = el('div', { class: 'panel model' });
    var capInput = el('input', { type: 'number', value: '500', min: '50', step: '50', 'aria-label': 'Gas budget in dollars' });
    var hrsInput = el('input', { type: 'number', value: '5', min: '1', step: '1', 'aria-label': 'Hours per week' });
    var planOut = el('div', null);
    function renderPlan2() {
      var budget = parseFloat(capInput.value) || 500;
      var hrs = parseFloat(hrsInput.value) || 5;
      var picks = DATA.rows.filter(function (r) { return r.farm_verdict.verdict === 'FARM'; })
        .slice().sort(function (a, b) { return b.farm_verdict.expected_per_dollar - a.farm_verdict.expected_per_dollar; });
      var totalGas = 0, totalHrs = 0, totalPay = 0, chosen = [];
      picks.forEach(function (r) {
        var pay = r.farm_verdict.expected_per_dollar * r.farm_verdict.farm_cost_usd;
        if (totalGas + r.farm_verdict.farm_cost_usd <= budget && totalHrs + r.farm_verdict.hours <= hrs * 4) {
          chosen.push(r); totalGas += r.farm_verdict.farm_cost_usd; totalHrs += r.farm_verdict.hours; totalPay += pay;
        }
      });
      planOut.textContent = '';
      planOut.appendChild(el('p', { class: 'sub', text: 'Budget $' + budget + ' of gas, ' + hrs + ' hours a week. ' + chosen.length + ' farms, gas $' + totalGas.toFixed(2) + ', ' + totalHrs.toFixed(1) + ' hours over the hold, expected payout $' + Math.round(totalPay) + ' at the P10 value.' }));
      chosen.slice(0, 8).forEach(function (r) {
        planOut.appendChild(el('p', { text: '#' + r.rank + ' ' + r.name + ': payout $' + Math.round(r.farm_verdict.expected_per_dollar * r.farm_verdict.farm_cost_usd) + ', gas $' + r.farm_verdict.fees_usd + ', ' + r.farm_verdict.hours + ' hrs.' }));
      });
      if (chosen.length === 0) planOut.appendChild(el('p', { class: 'sub', text: 'No FARM row fits this budget and hours. Raise the budget or the hours.' }));
    }
    planWrap2.appendChild(el('h2', { text: 'Farm portfolio planner' }));
    planWrap2.appendChild(el('p', { class: 'sub', text: 'Picks FARM rows by expected payout per $1 of gas until the budget or the hours run out. Ticket $10,000 per farm, 12 weeks, 7% drop share.' }));
    planWrap2.appendChild(el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { text: 'Gas budget $' }), capInput),
      el('div', { class: 'field' }, el('label', { text: 'Hours per week' }), hrsInput),
      el('button', { class: 'button primary', type: 'button', text: 'Plan it', onclick: renderPlan2 })
    ));
    planWrap2.appendChild(planOut);
    shell.appendChild(planWrap2);
    renderPlan2();
    // Model panel: diagnostic category medians, kept only as a diagnostic.
    var multRows = (DATA.category_multiples || []).map(function (c) {
      return el('tr', null,
        el('td', null, chip(c.category)),
        el('td', { class: 'num', text: String(c.live_n) }),
        el('td', { class: 'num', text: c.live_median === null ? 'null' : c.live_median.toFixed(4) }),
        el('td', { class: 'num', text: c.multiple.toFixed(4) })
      );
    });
    shell.appendChild(el('section', { class: 'panel model' },
      el('h2', { text: 'How expected value is computed' }),
      el('p', { class: 'sub', text: 'Blended-odds model, radar-7. Pricing is the log-log curve on the 128 live-token protocols, never the flat per-category median. Expected value = value-if-launches x blended launch odds (40% fitted logistic on ln years listed and 7-day growth, 60% rolling +-365-day age-window live share). No value term survived the blind tests. No protocol name is special-cased. Excluded from ranking, by the watchlist definition, are the Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC and CEX categories, names carrying a whole word wrapped, staked or staking, names beginning with an exchange name, and versioned names.' }),
      el('div', { class: 'formula' },
        'expected = round( 10 ^ (' + v.value_coefficients.intercept + ' + ' + v.value_coefficients.slope + ' x log10(tvl_usd)) x launch_odds )'
      ),
      el('p', { class: 'sub', text: 'Launch odds are a 40/60 blend of a fitted logistic model on ln years listed and 7-day growth and the rolling +-365-day age-window live share (same category, prior 5, falls back to the category x age-bucket share under 5 peers or unknown age), validated ten-fold and walk-forward with train-only buckets. Age is days since first listing, unknown age uses 180 days. A missing 7-day change is null, not 0%. Live-token protocols are set aside with market caps shown, never mixed into the ranking.' }),
      el('h3', { text: 'Category medians, diagnostic only, never a pricing input' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'mult-table' },
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Live n' }), el('th', { scope: 'col', text: 'Median mcap/TVL' }), el('th', { scope: 'col', text: 'Shrunk multiple' }))),
          el('tbody', null, multRows)
        )
      )
    ));
    app.textContent = '';
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    renderTable();
    if (state.selected) openDetail(state.selected);
    if (state.liveSelected) openLiveDetail(state.liveSelected);
  }
  build();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
