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
    return Math.max(1, Math.round(row.tvl_usd * row.category_multiple * row.growth_multiplier * row.maturity_multiplier));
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
  function chip(cat) {
    var h = 0;
    for (var i = 0; i < cat.length; i++) h = (h * 31 + cat.charCodeAt(i)) % 360;
    return el('span', { class: 'chip', style: 'background:hsl(' + h + ' 45% 92%);color:hsl(' + h + ' 45% 28%)', text: cat });
  }
  function dotChip(cat) {
    var h = 0;
    for (var i = 0; i < cat.length; i++) h = (h * 31 + cat.charCodeAt(i)) % 360;
    return el('span', { class: 'chip-dot', style: 'background:hsl(' + h + ' 60% 45%)', title: cat });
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
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and about $' + (capital >= 150 ? 8 : 4) + ' of gas', time: '15 minutes to set up' },
      { text: 'Each week, make one ' + weeklyActionFor(p) + ' on ' + chain + ' through ' + p.name + ' so the position stays active.', cost: 'about $2 of gas a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot, because ' + holdReason(p.age_days) + '.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: riskCheckFor(p), cost: 'no fee to check', time: '10 minutes' },
      { text: "Before you withdraw, open the protocol's own page and claim only from the link it publishes.", cost: 'no fee to check, and never pay to claim', time: '10 minutes' },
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
      else if (key === 'multiple') { av = a.category_multiple || 0; bv = b.category_multiple || 0; }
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
      : 'Pre-token protocols, strongest implied value first. Select a row for its model and farm plan.' + (filteredActive ? ' Ranks are global, not sequential after filtering.' : '');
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
        tr.appendChild(el('td', { class: 'num', text: r.category_multiple.toFixed(4) }));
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
    else { headCells.push(sortHeader('age', 'Age'), sortHeader('multiple', 'Cat. mult.'), sortHeader('implied', 'Implied value')); }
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
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Category multiple' }), el('b', { class: 'num', text: row.category_multiple.toFixed(4) + (mult ? '  (live n=' + mult.live_n + ', median ' + (mult.live_median === null ? 'null' : mult.live_median.toFixed(4)) + ')' : '') })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) + '  ->  x' + row.growth_multiplier.toFixed(4) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) + '  ->  x' + row.maturity_multiplier.toFixed(4) })),
        el('div', null, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the same function scores every protocol. The page recomputes this row as ' + fmtUsd(impliedOf(row)) + (impliedOf(row) === row.implied_value_usd ? ', the same number board.json carries.' : ', which differs from the board.') + ' This is an estimate, not a price.' })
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
    shell.appendChild(el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: DATA.watchlist_size + ' watchlist protocols, ranked by implied value' }),
        el('p', { text: 'The watchlist is the floor: every protocol with at least $' + Math.round(DATA.floor_usd / 1e6) + 'M of TVL and no token on record. The board ranks all ' + DATA.board_size + ' rankable pre-token protocols, watchlist plus ' + DATA.early_size + ' below the floor. Ranked out are bridges, wrapped and staked products, liquid staking and restaking, and exchange-named products: they are not protocols waiting on a token of their own. Top row: ' + (top ? top.name + ' at ' + fmtUsd(top.implied_value_usd) : 'none') + '. Implied value is a model, not a promise.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.watchlist_size + ' / ' + DATA.watchlist_size })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows scored' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Early rows below the floor' }), el('b', { text: String(DATA.early_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols set aside' }), el('b', { text: String(DATA.live_size) }))
      )
    ));
    // Top-10 chart, global top 10 by implied value.
    var chart = el('section', { class: 'panel chart', 'aria-label': 'Top 10 by implied value' });
    chart.appendChild(el('h2', { text: 'Top 10 by implied value' }));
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
    // Model panel
    var m = DATA.model;
    var multRows = (DATA.category_multiples || []).map(function (c) {
      return el('tr', null,
        el('td', null, chip(c.category)),
        el('td', { class: 'num', text: String(c.live_n) }),
        el('td', { class: 'num', text: c.live_median === null ? 'null' : c.live_median.toFixed(4) }),
        el('td', { class: 'num', text: c.multiple.toFixed(4) })
      );
    });
    shell.appendChild(el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'Comparables model, radar-3. Each category multiple is the winsorised median mcap/TVL of its live-token protocols, shrunk toward the overall median 0.2138 with a prior weight of 20, then clamped to 0.08 to 0.35. No protocol name is special-cased. Excluded from ranking, by the watchlist definition, are the Bridge, Canonical Bridge, Liquid Staking, Liquid Restaking, Restaked BTC and CEX categories, names carrying a whole word wrapped, staked or staking, names beginning with an exchange name, and versioned names; excluded categories use the overall median 0.2138 as their multiple, so a bridge never prices a ranked row.' }),
      el('div', { class: 'formula' },
        'implied = round( tvl_usd x category_multiple x (1 + clamp(change_7d, -40, 60) / 100 x 0.7) x (0.75 + min(age_days, 365) / 365 x 0.25) )'
      ),
      el('p', { class: 'sub', text: 'Age is days since first listing, unknown age uses 180 days. Growth weight ' + m.growth_weight + ', maturity floor ' + m.maturity_floor + ', maturity range ' + m.maturity_range + '. A missing 7-day change is null, not 0%. Live-token protocols are set aside with market caps shown, never mixed into the ranking.' }),
      el('h3', { text: 'Category multiples from the snapshot' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'mult-table' },
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Live n' }), el('th', { scope: 'col', text: 'Median mcap/TVL' }), el('th', { scope: 'col', text: 'Multiple used' }))),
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
