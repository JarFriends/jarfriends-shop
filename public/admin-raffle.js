// The Raffle tab of the back office: the year-end community-wallet draw.
// Shows everyone's entries (account 1, bought or sold 2, both 3; owner and deactivated sellers left out),
// then a short spin picks ONE winner. The result is saved so the draw can be shown to be fair.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var el = function (tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  var tabs = document.querySelector('.tabs'), main = $('main');
  if (!tabs || !main) return;
  var key = function () { try { return localStorage.getItem('adminKey') || ''; } catch (e) { return ''; } };
  var api = function (body) {
    if (body) return fetch('/api/market', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ do: 'raffle', ak: key() }, body)) }).then(function (r) { return r.json(); });
    return fetch('/api/market?do=raffle&ak=' + encodeURIComponent(key()), { cache: 'no-store' }).then(function (r) { return r.json(); });
  };
  var btn = el('button', 'Raffle', 'ghost'); btn.type = 'button'; btn.setAttribute('aria-pressed', 'false');
  tabs.insertBefore(btn, $('out'));
  var box = el('div'); box.hidden = true; box.style.cssText = 'display:flex;flex-direction:column;gap:16px'; box.dataset.extraTab = '1';
  main.insertBefore(box, $('wOrders'));
  tabs.addEventListener('click', function (ev) { var b = ev.target.closest && ev.target.closest('button'); if (b && b !== btn && b.id !== 'out') { box.hidden = true; btn.setAttribute('aria-pressed', 'false'); } });

  function winnerCard(w, at, total, people) {
    var c = el('section', null, 'card'); c.style.cssText = 'gap:8px;border:2px solid #C9A45C';
    c.appendChild(el('div', '🏆 WINNER', 'mono gold'));
    var big = el('div', (w.name ? w.name + ' · ' : '') + w.email); big.style.cssText = 'font-size:26px;font-weight:800';
    c.appendChild(big);
    c.appendChild(el('div', w.why + ' · ' + w.entries + ' of ' + total + ' entries · drawn ' + new Date(at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) + ' · ' + people + ' people in the draw', 'small dim'));
    return c;
  }

  function draw(r) {
    box.textContent = '';
    var head = el('section', null, 'card'); head.style.gap = '8px';
    head.appendChild(el('h2', '🎟 Community wallet raffle'));
    head.appendChild(el('div', 'One cash winner. Entries: account = 1 · bought or sold = 2 · bought and sold = 3. Paid orders only, up to Dec 31, 11:59 PM Central. You and deactivated sellers are left out.', 'small dim'));
    head.appendChild(el('div', r.people + ' people · ' + r.total + ' entries' + (r.left && r.left.length ? ' · left out: ' + r.left.map(function (x) { return x.email + ' (' + x.why + ')'; }).join(', ') : ''), 'small'));
    box.appendChild(head);
    if (r.winner) box.appendChild(winnerCard(r.winner, r.drawnAt, r.total, r.people));

    var act = el('section', null, 'card'); act.style.gap = '10px';
    var spin = el('div', ''); spin.style.cssText = 'font-size:22px;font-weight:800;min-height:30px';
    var go = el('button', r.winner ? '🎲 Draw again (replaces the saved winner)' : '🎲 Draw the winner', 'solid'); go.type = 'button'; go.style.alignSelf = 'flex-start';
    var msg = el('div', '', 'small'); msg.setAttribute('role', 'status');
    act.appendChild(go); act.appendChild(spin); act.appendChild(msg);
    box.appendChild(act);
    go.addEventListener('click', function () {
      if (!r.rows.length) { msg.textContent = 'Nobody is in the raffle yet.'; return; }
      if (r.winner && !confirm('A winner is already saved. Draw again and replace them? The old result stays in the history.')) return;
      go.disabled = true; msg.textContent = '';
      // The spin is for show; the real pick happens on the server.
      var names = r.rows.map(function (p) { return p.name || p.email; }), i = 0, t0 = Date.now();
      var tick = setInterval(function () { spin.textContent = '🎲 ' + names[i++ % names.length]; }, 90);
      api({ again: !!r.winner }).then(function (x) {
        var wait = Math.max(0, 2600 - (Date.now() - t0));
        setTimeout(function () {
          clearInterval(tick); go.disabled = false;
          if (x.error) { spin.textContent = ''; msg.textContent = x.error; return; }
          spin.textContent = '';
          load();
        }, wait);
      }, function () { clearInterval(tick); go.disabled = false; msg.textContent = 'Could not draw. Try again.'; });
    });

    var lst = el('section', null, 'card'); lst.style.gap = '6px';
    lst.appendChild(el('h3', 'Everyone in the draw'));
    r.rows.forEach(function (p) {
      var row = el('div'); row.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;justify-content:space-between;border-bottom:1px solid rgba(201,164,92,.2);padding:4px 0';
      row.appendChild(el('span', (p.name ? p.name + ' · ' : '') + p.email + '  —  ' + p.why, 'small'));
      var n = el('b', p.entries + (p.entries === 1 ? ' entry' : ' entries')); n.style.color = '#C9A45C'; row.appendChild(n);
      lst.appendChild(row);
    });
    if (!r.rows.length) lst.appendChild(el('div', 'No accounts yet.', 'small dim'));
    box.appendChild(lst);
  }

  function load() {
    box.textContent = 'Loading...';
    api().then(function (r) { if (r.error) { box.textContent = r.error; return; } draw(r); }, function () { box.textContent = 'Could not load. Try again.'; });
  }
  btn.addEventListener('click', function () {
    Array.prototype.forEach.call(tabs.querySelectorAll('button'), function (b) { if (b.id !== 'out') b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
    ['wOrders', 'wPeople', 'wItems', 'none'].forEach(function (id) { if ($(id)) $(id).hidden = true; });
    Array.prototype.forEach.call(main.children, function (c) { if (c !== box && c.dataset && c.dataset.extraTab) c.hidden = true; });
    box.hidden = false; load();
  });
})();
