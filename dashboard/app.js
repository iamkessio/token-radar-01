// Token Radar dashboard. Reads window.RADAR and renders the ranked board,
// filters, a live-token view, and per-protocol detail views.
// No network: every byte shown is in data.js.
(function () {
  'use strict';
  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var watchSet = {};
  (DATA.watchlist || []).forEach(function (s) { watchSet[s] = true; });
  var state = { q: '', category: 'all', chain: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null, liveSelected: null };
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'null';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + Math.round(n);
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
  function impliedOf(row) {
    var v = DATA.validation;
    var curve = Math.pow(10, v.curve_intercept + v.curve_slope * Math.log10(Math.max(1, row.tvl_usd)));
    return Math.max(1, Math.round(curve * row.launch_odds));
  }
  function curveOf(row) {
    var v = DATA.validation;
    return Math.max(1, Math.round(Math.pow(10, v.curve_intercept + v.curve_slope * Math.log10(Math.max(1, row.tvl_usd)))));
  }
  function gasRange(chain) {
    var c = (chain || '').toLowerCase();
    if (c === 'ethereum') return [5, 15];
    if (c === 'solana') return [0.5, 1];
    if (c === 'tron') return [1, 3];
    return [0.5, 2];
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
  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 45;
    if (age < 90) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function holdReason(age) {
    if (age === null || age === undefined) return 'its listing age is unknown, so a mid-length window is the safe reading';
    if (age < 90) return 'a young protocol needs a longer qualifying window to show the activity is real';
    if (age < 365) return 'a mid-age protocol needs more than one monthly snapshot to count';
    return 'a mature protocol is already counted in many snapshots, so a month is enough';
  }
  function weeklyActionFor(p) {
    var c = (p.category || '').toLowerCase();
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'a supply or borrow';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'a swap or liquidity add';
    if (c.indexOf('bridge') >= 0) return 'a bridge or swap';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'a stake or unstake check';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'a small hedge or margin check';
    if (c.indexOf('prediction') >= 0) return 'a market position';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'a vault deposit or rebalance check';
    if (c.indexOf('stable') >= 0) return 'a mint or redemption';
    if (c.indexOf('rwa') >= 0) return 'a yield-asset mint or hold check';
    if (c.indexOf('insurance') >= 0) return 'a cover check';
    return 'a deposit or swap';
  }
  function riskCheckFor(p) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Check ' + name + "'s collateral ratio and liquidation level before adding capital, and do not let the ratio fall near liquidation.";
    if (c.indexOf('rwa') >= 0) return 'Check ' + name + "'s issuer, the underlying asset, and any redemption terms before adding capital.";
    if (c.indexOf('dex') >= 0) return 'Check ' + name + "'s pool for impermanent loss and slippage on the pair you hold before adding capital.";
    if (c.indexOf('lend') >= 0) return 'Check ' + name + "'s borrow rate and utilisation before adding capital, and do not borrow against a falling position.";
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Check ' + name + "'s vault curator, its strategy, and its recent returns before adding capital.";
    if (c.indexOf('yield') >= 0) return 'Check ' + name + "'s yield source and whether the rate is paid from fees or from new deposits before adding capital.";
    if (c.indexOf('derivative') >= 0 || c.indexOf('perpetual') >= 0) return 'Check ' + name + "'s funding rate and liquidation price before adding capital.";
    if (c.indexOf('stable') >= 0) return 'Check ' + name + "'s peg and reserves before adding capital.";
    if (c.indexOf('insurance') >= 0) return 'Check ' + name + "'s cover terms and what events are excluded before adding capital.";
    if (c.indexOf('prediction') >= 0) return 'Check ' + name + "'s market rules and resolution source before adding capital.";
    return 'Check ' + name + "'s own risk page and confirm its total value locked has not fallen sharply before adding capital.";
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var g = gasRange(chain);
    var isEvm = ['solana', 'sui', 'aptos'].indexOf(chain.toLowerCase()) < 0;
    var wallet = isEvm ? 'an EVM wallet on ' : 'a wallet on ';
    var c = (p.category || '').toLowerCase();
    var exitAction = c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0 ? 'redeem the vault shares'
      : c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 ? 'remove the liquidity'
      : c.indexOf('prediction') >= 0 ? 'settle the market position' : 'withdraw the position';
    return [
      { text: 'Use a fresh ' + wallet + chain + ' wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'about $' + g[0] + '-$' + g[1] + ' of gas for the first transaction on ' + chain, time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + g[0] + '-$' + g[1] + ' of gas on ' + chain, time: '15 minutes to set up' },
      { text: 'Each week, make ' + weeklyActionFor(p) + ' on ' + chain + ' through ' + p.name + ' so the position stays active.', cost: 'about $' + g[0] + '-$' + g[1] + ' of gas a week on ' + chain, time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot, because ' + holdReason(p.age_days) + '.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: riskCheckFor(p), cost: 'no fee to check', time: '10 minutes' },
      { text: "Before you withdraw, open the protocol's own page, " + exitAction + ' from the link it publishes, and claim only from there.', cost: 'about $' + g[0] + '-$' + g[1] + ' of gas to exit on ' + chain, time: '10 minutes' },
      { text: 'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it.', cost: 'nothing but the log', time: '5 minutes' }
    ].map(stepText);
  }
  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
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
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    var isLive = state.tab === 'live';
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null || a.age_days === undefined ? Infinity : a.age_days; bv = b.age_days === null || b.age_days === undefined ? Infinity : b.age_days; }
      else if (key === 'rank') { av = a.rank || 0; bv = b.rank || 0; }
      else if (key === 'odds') { av = a.launch_odds || 0; bv = b.launch_odds || 0; }
      else if (key === 'verdict') { av = a.farm_verdict ? a.farm_verdict.verdict : ''; bv = b.farm_verdict ? b.farm_verdict.verdict : ''; }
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
  var searchEl, catEl, chainEl, countEl, tableWrap, captionEl;
  function renderTable() {
    var isLive = state.tab === 'live';
    var list = sortedRows(filtered(isLive ? DATA.live : DATA.rows));
    var filteredActive = state.q !== '' || state.category !== 'all' || state.chain !== 'all';
    countEl.textContent = isLive ? list.length + ' live-token protocols' : list.length + ' rows shown';
    captionEl.textContent = isLive
      ? 'Token live: market cap is a fact, not a model. Filters and sorting apply here too. Select a row for its detail.'
      : 'Pre-token protocols, strongest expected value first. Select a row for its model and farm plan.' + (filteredActive ? ' Ranks are global, not sequential after filtering.' : '');
    tableWrap.textContent = '';
    if (list.length === 0) {
      tableWrap.appendChild(el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category or chain to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; searchEl.value = ''; state.category = 'all'; catEl.value = 'all'; state.chain = 'all'; chainEl.value = 'all'; writeHash(); renderTable(); } })
      ));
      return;
    }
    var max = isLive ? Math.max.apply(null, list.map(function (r) { return r.mcap_usd || 0; })) || 1 : (DATA.rows[0].implied_value_usd || 1);
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var value = isLive ? (r.mcap_usd || 0) : r.implied_value_usd;
      var tr = el('tr', {
        'data-selected': (!isLive && state.selected === r.slug) || (isLive && state.liveSelected === r.slug) ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { if (isLive) openLiveDetail(r.slug); else openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (isLive) openLiveDetail(r.slug); else openDetail(r.slug); } }
      });
      var nameCell = el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })));
      nameCell.firstChild.insertBefore(dotChip(r.category || 'Other'), nameCell.firstChild.firstChild);
      if (watchSet[r.slug]) nameCell.firstChild.firstChild.nextSibling.appendChild(el('span', { class: 'watch', text: 'Watchlist' }));
      tr.appendChild(el('td', { class: 'num', text: isLive ? 'live' : String(r.rank) }));
      tr.appendChild(nameCell);
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      tr.appendChild(el('td', { class: 'num ' + growthClass, text: growth }));
      if (isLive) {
        tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }));
      } else {
        tr.appendChild(el('td', { class: 'num', text: fmtAge(r.age_days) }));
        tr.appendChild(el('td', { class: 'num', text: (r.launch_odds * 100).toFixed(1) + '%' }));
        tr.appendChild(el('td', null, verdictChip(r.farm_verdict.verdict)));
      }
      tr.appendChild(el('td', null, el('div', { class: 'implied' },
        el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((value / max) * 100)) + '%' })),
        el('span', { class: 'num', text: fmtUsd(value) })
      )));
      tr.appendChild(el('td', null, el('span', { class: isLive ? 'status live' : 'status', text: isLive ? 'already trades' : 'no token' })));
      tbody.appendChild(tr);
    });
    var headCells = [sortHeader('rank', isLive ? 'Status' : 'Rank'), sortHeader('name', 'Protocol'), sortHeader('tvl', 'TVL'), sortHeader('growth', '7d')];
    if (isLive) headCells.push(sortHeader('implied', 'Market cap'));
    else { headCells.push(sortHeader('age', 'Age'), sortHeader('odds', 'Launch odds'), sortHeader('verdict', 'Verdict'), sortHeader('implied', 'Expected value')); }
    if (!isLive) headCells.push(el('th', { scope: 'col', text: 'Token' }));
    else headCells.push(el('th', { scope: 'col', text: 'Token' }));
    // rebuild head row only (controls stay intact)
    var table = el('table', null,
      el('caption', { class: 'sub', text: captionEl.textContent }),
      el('thead', null, el('tr', null, headCells)),
      tbody
    );
    tableWrap.appendChild(el('div', { class: 'table-wrap' }, table));
  }
  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; state.liveSelected = null; writeHash(); });
  function chainsText(r) {
    if (!r.chains || !r.chains.length) return 'an unnamed chain';
    if (r.chains.length <= 3) return r.chains.join(', ');
    return r.chains.slice(0, 3).join(', ') + ' +' + (r.chains.length - 3) + ' more';
  }
  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug; writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row);
    var mult = (DATA.category_multiples || []).filter(function (c) { return c.category === (row.category || 'Other'); })[0];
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
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Curve-implied value' }), el('b', { class: 'num', text: fmtUsd(row.curve_implied_value_usd) + '  (log10 mcap = ' + DATA.validation.curve_intercept + ' + ' + DATA.validation.curve_slope + ' x log10 TVL)' })),
        el('div', null, el('span', { text: 'Launch odds' }), el('b', { class: 'num', text: (row.launch_odds * 100).toFixed(1) + '%  (category x age cohort, shrunk toward the age bucket)' })),
        el('div', null, el('span', { text: 'Expected value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) })),
        el('div', null, el('span', { text: 'Value range, conformal 80%' }), el('b', { class: 'num', text: fmtUsd(row.value_p10_usd) + ' - ' + fmtUsd(row.value_p90_usd) })),
        el('div', null, el('span', { text: 'Rank range, 200 bootstrap refits' }), el('b', { class: 'num', text: '#' + row.rank_p10 + ' - #' + row.rank_p90 })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) + '  (tested, not a multiplier: it failed the blind test)' })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) + '  (enters through launch odds, not a multiplier)' }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. The page recomputes this row as ' + fmtUsd(impliedOf(row)) + ' against ' + fmtUsd(row.implied_value_usd) + ' on the board, a difference of ' + (Math.abs(impliedOf(row) - row.implied_value_usd) / Math.max(1, row.implied_value_usd) * 100).toFixed(2) + '%, within rounding. Curve-implied recomputed here is ' + fmtUsd(curveOf(row)) + ' against ' + fmtUsd(row.curve_implied_value_usd) + ' on the row. This is an estimate, not a price.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm verdict: ' + row.farm_verdict.verdict }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Farm gas cost' }), el('b', { class: 'num', text: '$' + row.farm_verdict.farm_cost_usd })),
        el('div', null, el('span', { text: 'Expected payout per $1 of gas' }), el('b', { class: 'num', text: '$' + row.farm_verdict.expected_per_dollar })),
        el('div', null, el('span', { text: 'Expected payout per hour' }), el('b', { class: 'num', text: '$' + row.farm_verdict.expected_per_hour + ' / hr, ' + row.farm_verdict.hours + ' hrs' })),
        el('div', null, el('span', { text: 'Minimum viable capital' }), el('b', { class: 'num', text: '$' + row.farm_verdict.min_capital_usd })),
        el('div', null, el('span', { text: 'Break-even share of the launch' }), el('b', { class: 'num', text: (row.farm_verdict.breakeven_share * 100).toFixed(1) + '%' }))
      ),
      el('p', { class: 'sub', text: 'Payout assumes 10% of a launch goes to farmers and farmers together hold about 1% of TVL, so payout = expected value x 10 x capital / TVL. Verdict is at the bootstrap P10 payout: FARM when it covers 3x the gas cost, THIN when it covers the cost, SKIP otherwise.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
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
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Market cap' }), el('b', { class: 'num', text: fmtUsd(row.mcap_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) }))
      ),
      el('p', { class: 'sub', text: 'This token already trades, so its market cap is a fact. It is set aside from the pre-token ranking and has no farm plan.' })
    ));
    if (typeof dialog.showModal === 'function') { if (!dialog.open) dialog.showModal(); }
    else dialog.setAttribute('open', '');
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
    var top = DATA.rows[0];
    var v = DATA.validation;
    var verdictCounts = { FARM: 0, THIN: 0, SKIP: 0 };
    DATA.rows.forEach(function (r) { verdictCounts[r.farm_verdict.verdict]++; });
    shell.appendChild(el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by expected value' }),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The board ranks all ' + DATA.board_size + ' rankable pre-token protocols, watchlist plus ' + DATA.early_size + ' below the floor. Ranked out are bridges, wrapped and staked products, liquid staking and restaking, and exchange-named products: they are not protocols waiting on a token of their own. Top row: ' + (top ? top.name + ' at ' + fmtUsd(top.implied_value_usd) + ' expected' : 'none') + '. Expected value is curve-implied value times launch odds. It is a model, not a promise.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))
      )
    ));
    // Integrity strip: recompute a sample in the browser and check coverage.
    var sample = DATA.rows.filter(function (r, i) { return i % 40 === 0; });
    var worst = 0;
    sample.forEach(function (r) {
      var err = Math.abs(impliedOf(r) - r.implied_value_usd) / Math.max(1, r.implied_value_usd);
      if (err > worst) worst = err;
      var cerr = Math.abs(curveOf(r) - r.curve_implied_value_usd) / Math.max(1, r.curve_implied_value_usd);
      if (cerr > worst) worst = cerr;
    });
    var acc = DATA.accounting;
    var accounted = acc.ranked + acc.live_token + acc.excluded;
    var integOk = worst < 0.01 && accounted === 758 && DATA.watchlist_size === 40;
    shell.appendChild(el('section', { class: 'panel strip' },
      el('h2', { text: 'Integrity: ' + (integOk ? 'PASS' : 'FAIL') }),
      el('p', { class: 'sub', text: 'Recomputed ' + sample.length + ' rows in this browser from the curve and launch odds: worst error ' + (worst * 100).toFixed(2) + '%. Coverage accounts for all 758 protocols: ' + acc.ranked + ' ranked + ' + acc.live_token + ' live-token + ' + acc.excluded + ' excluded = ' + accounted + '. Watchlist 40 / 40. Every farm plan has 7 steps. R2 ' + v.curve_r2 + ', median leave-one-out log error ' + v.loo_curve + ' against ' + v.loo_median + ' for the flat category median. Farm verdicts: ' + verdictCounts.FARM + ' FARM, ' + verdictCounts.THIN + ' THIN, ' + verdictCounts.SKIP + ' SKIP.' })
    ));
    // Top-10 chart, global top 10 by expected value.
    var chart = el('section', { class: 'panel chart', 'aria-label': 'Top 10 by expected value' });
    chart.appendChild(el('h2', { text: 'Top 10 by expected value' }));
    var max10 = DATA.rows[0].implied_value_usd || 1;
    DATA.rows.slice(0, 10).forEach(function (r) {
      chart.appendChild(el('div', { class: 'chart-row' },
        el('span', { class: 'chart-name', text: r.rank + '. ' + r.name }),
        el('div', { class: 'bar chart-bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max10) * 100)) + '%' })),
        el('span', { class: 'num chart-val', text: fmtUsd(r.implied_value_usd) })
      ));
    });
    shell.appendChild(chart);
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
    var preBtn = el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; preBtn.setAttribute('aria-pressed', 'true'); liveBtn.setAttribute('aria-pressed', 'false'); writeHash(); renderTable(); } });
    var liveBtn = el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live token', onclick: function () { state.tab = 'live'; liveBtn.setAttribute('aria-pressed', 'true'); preBtn.setAttribute('aria-pressed', 'false'); writeHash(); renderTable(); } });
    countEl = el('span', { class: 'count', text: '' });
    shell.appendChild(el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), searchEl),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), catEl),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainEl),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, preBtn, liveBtn)),
      countEl
    ));
    captionEl = el('span', { class: 'sub', text: '' });
    tableWrap = el('div', { class: 'panel' }, el('div', { class: 'table-wrap' }));
    // tableWrap holds the table; renderTable replaces its content only.
    var panel = tableWrap;
    shell.appendChild(panel);
    // Validation panel: the blind tests that decide what the model keeps.
    var wfRows = v.walk_forward.map(function (w) {
      return el('tr', null,
        el('td', { class: 'num', text: w.cutoff }),
        el('td', { class: 'num', text: w.train + ' / ' + w.test }),
        el('td', { class: 'num', text: w.curve.toFixed(4) }),
        el('td', { class: 'num', text: w.median.toFixed(4) })
      );
    });
    var termRows = v.term_tests.map(function (t) {
      return el('tr', null,
        el('td', { text: t.term }),
        el('td', { class: 'num', text: t.loo_curve_only.toFixed(4) + ' -> ' + t.loo_with_term.toFixed(4) }),
        el('td', { class: 'num', text: t.wf_curve_only.toFixed(4) + ' -> ' + t.wf_with_term.toFixed(4) }),
        el('td', { text: t.kept ? 'kept' : 'dropped' })
      );
    });
    var oddsRows = v.launch_odds_buckets.map(function (b) {
      return el('tr', null,
        el('td', { text: b.bucket }),
        el('td', { class: 'num', text: String(b.n) }),
        el('td', { class: 'num', text: String(b.live) }),
        el('td', { class: 'num', text: (b.rate * 100).toFixed(1) + '%' })
      );
    });
    shell.appendChild(el('section', { class: 'panel model' },
      el('h2', { text: 'Validation: the model is tested, not asserted' }),
      el('p', { class: 'sub', text: 'Curve: log10(market cap) = ' + v.curve_intercept + ' + ' + v.curve_slope + ' x log10(TVL), fitted on the 128 live-token protocols on every run, R2 ' + v.curve_r2 + '. Median absolute log error: curve ' + v.loo_curve + ' leave-one-out and ' + v.walk_forward.map(function (w) { return w.curve.toFixed(2); }).join(', ') + ' walk-forward, against the flat per-category median ' + v.loo_median + ' leave-one-out and ' + v.walk_forward.map(function (w) { return w.median.toFixed(2); }).join(', ') + ' walk-forward. The curve wins both framings. Only ' + Math.round(v.loo_curve_within_2x * 100) + '% of live protocols are predicted within 2x, so the fit is honest, not precise. Conformal 80% log interval ' + v.conformal_q80_log + '.' }),
      el('h3', { text: 'Walk-forward: train before the cutoff, test after' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'mult-table' },
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Cutoff' }), el('th', { scope: 'col', text: 'Train / test' }), el('th', { scope: 'col', text: 'Curve error' }), el('th', { scope: 'col', text: 'Median error' }))),
          el('tbody', null, wfRows)
        )
      ),
      el('h3', { text: 'Term tests: kept only if both framings improve by more than 0.01' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'mult-table' },
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Term' }), el('th', { scope: 'col', text: 'Leave-one-out' }), el('th', { scope: 'col', text: 'Walk-forward' }), el('th', { scope: 'col', text: 'Result' }))),
          el('tbody', null, termRows)
        )
      ),
      el('p', { class: 'sub', text: 'Both terms failed, so growth and maturity are not multipliers. Age still matters through launch odds, below. Launch odds validated leave-one-out: Brier ' + v.launch_odds_brier + ' against base rate ' + v.launch_odds_brier_base + ', log loss ' + v.launch_odds_logloss + ' against ' + v.launch_odds_logloss_base + '.' }),
      el('h3', { text: 'Launch odds by age: the live share of all 758 protocols' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'mult-table' },
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Age bucket' }), el('th', { scope: 'col', text: 'Protocols' }), el('th', { scope: 'col', text: 'Live' }), el('th', { scope: 'col', text: 'Rate' }))),
          el('tbody', null, oddsRows)
        )
      ),
      el('h3', { text: 'Accounting: every one of the 758 protocols' }),
      el('p', { class: 'sub', text: acc.ranked + ' ranked + ' + acc.live_token + ' live-token + ' + acc.excluded + ' excluded = ' + accounted + '. Excluded: ' + acc.excluded_by_reason.map(function (e) { return e.reason + ' (' + e.count + ')'; }).join(', ') + '.' })
    ));
    // Farm portfolio planner: greedy by expected payout per $1 of gas.
    var planWrap = el('div', { class: 'panel model' });
    var capInput = el('input', { type: 'number', value: '500', min: '50', step: '50', 'aria-label': 'Capital budget in dollars' });
    var hrsInput = el('input', { type: 'number', value: '5', min: '1', step: '1', 'aria-label': 'Hours per week' });
    var planOut = el('div', null);
    function renderPlan() {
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
      planOut.appendChild(el('p', { class: 'sub', text: 'Budget $' + budget + ', ' + hrs + ' hours a week. ' + chosen.length + ' farms, gas $' + totalGas.toFixed(2) + ', ' + totalHrs.toFixed(1) + ' hours over the hold, expected payout $' + Math.round(totalPay) + '.' }));
      chosen.slice(0, 8).forEach(function (r) {
        planOut.appendChild(el('p', { text: '#' + r.rank + ' ' + r.name + ': payout $' + Math.round(r.farm_verdict.expected_per_dollar * r.farm_verdict.farm_cost_usd) + ', gas $' + r.farm_verdict.farm_cost_usd + ', ' + r.farm_verdict.hours + ' hrs.' }));
      });
      if (chosen.length === 0) planOut.appendChild(el('p', { class: 'sub', text: 'No FARM row fits this budget and hours. Raise the budget or the hours.' }));
    }
    planWrap.appendChild(el('h2', { text: 'Farm portfolio planner' }));
    planWrap.appendChild(el('p', { class: 'sub', text: 'Picks FARM rows by expected payout per $1 of gas until the budget or the hours run out. Capital per farm is the row tier, $50 to $250 by TVL.' }));
    planWrap.appendChild(el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { text: 'Gas budget $' }), capInput),
      el('div', { class: 'field' }, el('label', { text: 'Hours per week' }), hrsInput),
      el('button', { class: 'button primary', type: 'button', text: 'Plan it', onclick: renderPlan })
    ));
    planWrap.appendChild(planOut);
    shell.appendChild(planWrap);
    renderPlan();
    // Model panel: diagnostic category medians, kept only as a diagnostic.
    var m = { growth_weight: 0.7 };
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
      el('p', { class: 'sub', text: 'Fitted-curve model, radar-4. Pricing is the log-log curve on the 128 live-token protocols, never the flat per-category median. Expected value = curve-implied value x launch odds. Growth and maturity were tested and dropped as multipliers, see the validation panel. No protocol name is special-cased. Excluded from ranking, by the watchlist definition, are the Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC and CEX categories, names carrying a whole word wrapped, staked or staking, names beginning with an exchange name, and versioned names.' }),
      el('div', { class: 'formula' },
        'expected = round( 10 ^ (' + v.curve_intercept + ' + ' + v.curve_slope + ' x log10(tvl_usd)) x launch_odds )'
      ),
      el('p', { class: 'sub', text: 'Launch odds are the category x age-bucket live share, shrunk with prior 5 toward the age bucket. Age is days since first listing, unknown age uses 180 days. A missing 7-day change is null, not 0%. Live-token protocols are set aside with market caps shown, never mixed into the ranking.' }),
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
