// Token Radar's dashboard. It reads window.RADAR (written beside dashboard/ by main.ts) and renders
// the ranked board, a filterable table, a per-protocol detail drawer with the model's own inputs and
// the farm plan board.json carries for that row. No network: every byte it shows is in data.js.
// The farm plan shown here is the exact plan from the row, never recomputed, so the page and the
// board can never disagree.
(function () {
  'use strict';

  var DATA = window.RADAR;
  var app = document.getElementById('app');
  if (!DATA || !app) return;

  var state = { q: '', category: 'all', chain: 'all', tab: 'pre-token', sort: 'implied', watchlistOnly: false, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function pctClass(n) {
    if (n === null || n === undefined || !isFinite(n)) return '';
    return n > 0 ? 'up' : n < 0 ? 'down' : '';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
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

  // ---- header stats -------------------------------------------------------
  (function renderStats() {
    var stats = document.getElementById('stats');
    var items = [
      ['Snapshot', DATA.as_of],
      ['Protocols scanned', String(DATA.rows.length + DATA.live_size)],
      ['Watchlist covered', DATA.watchlist_size + ' / ' + DATA.watchlist_size],
      ['Board rows', String(DATA.board_size)],
      ['Live set aside', String(DATA.live_size)],
      ['Model', DATA.model_version],
    ];
    items.forEach(function (kv) {
      stats.appendChild(el('div', null, el('dt', { text: kv[0] }), el('dd', { text: kv[1] })));
    });
  })();

  // ---- model explainer ----------------------------------------------------
  (function renderModel() {
    var m = DATA.model;
    var box = document.getElementById('model');
    var peerItems = Object.keys(DATA.peers.by_category).sort().map(function (cat) {
      return el('li', null,
        el('b', { text: cat + ' ' }),
        document.createTextNode('×' + DATA.peers.by_category[cat].toFixed(3) + ' (' + (DATA.peers.peers_count[cat] || 0) + ' peers)'));
    });
    box.appendChild(el('h2', { text: 'How the radar values a launch' }));
    box.appendChild(el('p', { text: 'A token usually trades as a multiple of its protocol\u2019s TVL, and that multiple differs by what the protocol does. So the model reads the multiple off the protocols whose tokens already trade — the median market-cap-to-TVL ratio per category, falling back to the overall median where a category has fewer than five trading peers — then adjusts it for growth, for how long the protocol has run with no token, and for how many chains it runs on. Nothing here names a protocol: the same arithmetic scores every row.' }));
    box.appendChild(el('p', { class: 'formula', text: 'implied = TVL × peer multiple × (1 + clamp(7d change, -60, 120)% × ' + m.growth_weight + ') × (0.65 + min(age, 1095) / 1095 × 0.35) × (1 + 0.02 × min(chains − 1, 4))' }));
    box.appendChild(el('p', { text: 'Overall peer multiple ×' + DATA.peers.overall.toFixed(3) + ' across the snapshot\u2019s trading protocols. Category multiples:' }));
    box.appendChild(el('ul', { class: 'peers' }, peerItems));
    box.appendChild(el('p', { text: 'Wrapped, staked and bridged products of tokens that already trade are left out of the board entirely: a wrapped token is not a launch waiting to happen. Live-token protocols are shown apart, at the market\u2019s own value.' }));
  })();

  // ---- filter controls ----------------------------------------------------
  var qInput = document.getElementById('q');
  var catSelect = document.getElementById('category');
  var chainSelect = document.getElementById('chain');
  var sortSelect = document.getElementById('sort');
  var watchOnly = document.getElementById('watchlist-only');

  (function fillSelects() {
    var cats = {};
    var chains = {};
    DATA.rows.forEach(function (r) {
      if (r.category) cats[r.category] = true;
      (r.chains || []).forEach(function (c) { chains[c] = true; });
    });
    Object.keys(cats).sort().forEach(function (c) { catSelect.appendChild(el('option', { value: c, text: c })); });
    Object.keys(chains).sort().forEach(function (c) { chainSelect.appendChild(el('option', { value: c, text: c })); });
  })();

  function filteredRows() {
    var q = state.q.trim().toLowerCase();
    var rows = DATA.rows.filter(function (r) {
      if (state.watchlistOnly && !r.watchlist) return false;
      if (state.category !== 'all' && r.category !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    var key = state.sort;
    rows.sort(function (a, b) {
      var d = 0;
      if (key === 'implied') d = b.implied_value_usd - a.implied_value_usd;
      else if (key === 'tvl') d = b.tvl_usd - a.tvl_usd;
      else if (key === 'change') d = (b.change_7d === null ? -Infinity : b.change_7d) - (a.change_7d === null ? -Infinity : a.change_7d);
      else if (key === 'age') d = (b.age_days === null ? -1 : b.age_days) - (a.age_days === null ? -1 : a.age_days);
      return d || a.rank - b.rank;
    });
    return rows;
  }

  function renderRows() {
    var tbody = document.getElementById('rows');
    tbody.innerHTML = '';
    var rows = filteredRows();
    document.getElementById('count').textContent =
      rows.length + ' of ' + DATA.board_size + ' pre-token protocols' +
      (state.watchlistOnly ? ' (watchlist only)' : '') + ' · sorted by ' + sortSelect.options[sortSelect.selectedIndex].text;
    document.getElementById('empty').hidden = rows.length > 0;
    rows.forEach(function (r) {
      var tr = el('tr', { 'data-slug': r.slug, onclick: function () { select(r.slug, true); } });
      if (state.selected === r.slug) tr.className = 'selected';
      tr.appendChild(el('td', { class: 'rank num', text: String(r.rank) }));
      var nameCell = el('td', null, el('span', { class: 'name', text: r.name }), document.createTextNode(' '), el('span', { class: 'slug', text: r.slug }));
      if (r.watchlist) nameCell.appendChild(el('span', { class: 'badge', text: 'watchlist' }));
      tr.appendChild(nameCell);
      tr.appendChild(el('td', { class: 'chip', text: r.category || '—' }));
      tr.appendChild(el('td', { class: 'chip', text: (r.chains || []).slice(0, 3).join(', ') + ((r.chains || []).length > 3 ? ' +' + ((r.chains || []).length - 3) : '') }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      tr.appendChild(el('td', { class: 'num ' + pctClass(r.change_7d), text: fmtPct(r.change_7d) }));
      tr.appendChild(el('td', { class: 'num', text: fmtAge(r.age_days) }));
      tr.appendChild(el('td', { class: 'num implied', text: fmtUsd(r.implied_value_usd) }));
      tbody.appendChild(tr);
    });
  }

  function renderLive() {
    var tbody = document.getElementById('live-rows');
    tbody.innerHTML = '';
    document.getElementById('live-count').textContent = DATA.live.length + ' largest live-token protocols by market cap — already trading, not ranked.';
    DATA.live.forEach(function (r) {
      var tr = el('tr', null);
      tr.appendChild(el('td', null, el('span', { class: 'name', text: r.name }), document.createTextNode(' '), el('span', { class: 'slug', text: r.slug })));
      tr.appendChild(el('td', { class: 'chip', text: r.category || '—' }));
      tr.appendChild(el('td', { class: 'chip', text: (r.chains || []).slice(0, 3).join(', ') }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }));
      tr.appendChild(el('td', { class: 'num ' + pctClass(r.change_7d), text: fmtPct(r.change_7d) }));
      tbody.appendChild(tr);
    });
  }

  // ---- detail drawer ------------------------------------------------------
  function renderDetail() {
    var box = document.getElementById('detail');
    var row = null;
    if (state.selected) {
      for (var i = 0; i < DATA.rows.length; i++) if (DATA.rows[i].slug === state.selected) row = DATA.rows[i];
    }
    if (!row) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '';
    var base = row.tvl_usd * row.peer_multiple;
    box.appendChild(el('button', { class: 'close', type: 'button', text: 'Close', onclick: function () { select(null, true); } }));
    box.appendChild(el('h2', { text: '#' + row.rank + '  ' + row.name }));
    box.appendChild(el('p', { class: 'sub', text: (row.category || 'Uncategorised') + ' · ' + (row.chains || []).join(', ') + ' · listed ' + (row.listed_at || 'date unknown') + (row.watchlist ? ' · on the house watchlist' : '') + ' · records no token.' }));
    var grid = el('div', { class: 'grid' });
    [['Implied value', fmtUsd(row.implied_value_usd)], ['TVL', fmtUsd(row.tvl_usd)], ['7-day change', fmtPct(row.change_7d)], ['Age', fmtAge(row.age_days)], ['Peer multiple', '×' + row.peer_multiple.toFixed(3)], ['Chains', String((row.chains || []).length)]].forEach(function (kv) {
      grid.appendChild(el('div', { class: 'cell' }, el('span', { text: kv[0] }), el('b', { text: kv[1] })));
    });
    box.appendChild(grid);
    box.appendChild(el('p', { class: 'math', text: 'TVL ' + fmtUsd(row.tvl_usd) + ' × peer ×' + row.peer_multiple.toFixed(3) + ' = base ' + fmtUsd(base) + '  ·  growth ×' + row.growth_multiplier.toFixed(3) + '  ·  maturity ×' + row.maturity_multiplier.toFixed(3) + '  ·  chains ×' + row.chains_multiplier.toFixed(3) + '  =  ' + fmtUsd(row.implied_value_usd) }));
    box.appendChild(el('h3', { text: 'How to farm it' }));
    var ol = el('ol', { class: 'farm' });
    (row.farm_steps || []).forEach(function (s) { ol.appendChild(el('li', { text: s })); });
    box.appendChild(ol);
  }

  // ---- tabs, hash, events -------------------------------------------------
  function setTab(tab) {
    state.tab = tab;
    document.querySelectorAll('.tab').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-tab') === tab); });
    document.getElementById('board-wrap').hidden = tab !== 'pre-token';
    document.getElementById('live-wrap').hidden = tab !== 'live';
    if (tab === 'live') renderLive();
    writeHash();
  }
  function select(slug, push) {
    state.selected = slug;
    renderRows();
    renderDetail();
    if (push) writeHash();
    if (slug) document.getElementById('detail').scrollIntoView({ block: 'nearest' });
  }
  function readHash() {
    var params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    state.q = ''; state.category = 'all'; state.chain = 'all'; state.sort = 'implied'; state.watchlistOnly = false; state.selected = null;
    if (params.get('q')) { state.q = params.get('q'); qInput.value = state.q; }
    if (params.get('category')) { state.category = params.get('category'); catSelect.value = state.category; }
    if (params.get('chain')) { state.chain = params.get('chain'); chainSelect.value = state.chain; }
    if (params.get('sort')) { state.sort = params.get('sort'); sortSelect.value = state.sort; }
    if (params.get('watchlist') === '1') { state.watchlistOnly = true; watchOnly.checked = true; }
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('p')) state.selected = params.get('p');
    qInput.value = state.q;
    catSelect.value = state.category;
    chainSelect.value = state.chain;
    sortSelect.value = state.sort;
    watchOnly.checked = state.watchlistOnly;
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.sort !== 'implied') params.set('sort', state.sort);
    if (state.watchlistOnly) params.set('watchlist', '1');
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var h = params.toString();
    history.replaceState(null, '', h ? '#' + h : window.location.pathname + window.location.search);
  }

  document.querySelectorAll('.tab').forEach(function (b) {
    b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); });
  });
  qInput.addEventListener('input', function () { state.q = qInput.value; renderRows(); writeHash(); });
  catSelect.addEventListener('change', function () { state.category = catSelect.value; renderRows(); writeHash(); });
  chainSelect.addEventListener('change', function () { state.chain = chainSelect.value; renderRows(); writeHash(); });
  sortSelect.addEventListener('change', function () { state.sort = sortSelect.value; renderRows(); writeHash(); });
  watchOnly.addEventListener('change', function () { state.watchlistOnly = watchOnly.checked; renderRows(); writeHash(); });

  readHash();
  renderRows();
  renderDetail();
  if (state.tab === 'live') setTab('live');
  window.addEventListener('hashchange', function () { readHash(); renderRows(); renderDetail(); });
  app.setAttribute('aria-busy', 'false');
  window.__shotReady = true;
})();
