// Seller Hub > Marketing > "Monthly community wallet raffle" — only on the owner's own shop (JarFriends).
// Pick a month, check everyone's entries (account 1, bought or sold 2, both 3), then draw ONE winner.
// The result is saved per month so the draw can be shown to be fair.
(function () {
  var el = function (tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var label = function (ym) { var p = ym.split('-'); return MONTHS[Number(p[1]) - 1] + ' ' + p[0]; };
  window.V2VRaffle = function (pane, o) {
    var q = function (extra) { return '&t=' + encodeURIComponent(o.tok) + (o.AS ? '&as=' + encodeURIComponent(o.AS) + '&ak=' + encodeURIComponent(o.AK) : '') + (extra || ''); };
    var get = function (ym) { return fetch('/api/market?do=raffle' + q('&month=' + ym), { cache: 'no-store' }).then(function (r) { return r.json(); }); };
    var post = function (ym, again) { return JF.api('/api/market', { do: 'raffle', t: o.tok, as: o.AS, ak: o.AK, month: ym, again: again }); };
    var c = el('section', null, 'card'); c.style.gap = '12px';
    c.appendChild(el('h2', '🎟 Monthly community wallet raffle'));
    c.appendChild(el('div', 'Only your JarFriends shop sees this. Entries for the month: account = 1 · bought or sold that month = 2 · bought and sold = 3. Paid orders only (New orders count). You and deactivated sellers are left out.', 'small dim'));
    // The last 12 months to pick from, newest first.
    var pick = el('select'), now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1;
    for (var i = 0; i < 12; i++) { var ym = y + '-' + String(m).padStart(2, '0'); pick.appendChild(new Option(label(ym) + (i === 0 ? ' (this month)' : ''), ym)); m--; if (!m) { m = 12; y--; } }
    var top = el('div'); top.style.cssText = 'display:flex;gap:10px;align-items:center;flex-wrap:wrap'; top.appendChild(pick);
    c.appendChild(top);
    var body = el('div'); body.style.cssText = 'display:flex;flex-direction:column;gap:12px'; c.appendChild(body);
    pane.insertBefore(c, pane.firstChild);

    function show(r) {
      body.textContent = '';
      body.appendChild(el('div', r.people + ' people · ' + r.total + ' entries · entries close ' + new Date(r.cutoff).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Chicago' }) + ' Central' + (r.left && r.left.length ? ' · left out: ' + r.left.map(function (x) { return x.email + ' (' + x.why + ')'; }).join(', ') : ''), 'small'));
      if (r.winner) {
        var w = el('div'); w.style.cssText = 'border:2px solid #C9A45C;border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:4px';
        w.appendChild(el('div', '🏆 ' + label(r.month).toUpperCase() + ' WINNER', 'mono gold'));
        var nm = el('div', (r.winner.name ? r.winner.name + ' · ' : '') + r.winner.email); nm.style.cssText = 'font-size:22px;font-weight:800'; w.appendChild(nm);
        w.appendChild(el('div', r.winner.why + ' · ' + r.winner.entries + ' of ' + r.total + ' entries · drawn ' + new Date(r.drawnAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }), 'small dim'));
        body.appendChild(w);
      }
      var spin = el('div', ''); spin.style.cssText = 'font-size:20px;font-weight:800;min-height:26px';
      var go = el('button', r.winner ? '🎲 Draw again (replaces this month\u2019s winner)' : '🎲 Draw ' + label(r.month) + '\u2019s winner', r.winner ? 'ghost' : 'solid'); go.type = 'button'; go.style.alignSelf = 'flex-start';
      var msg = el('div', '', 'small'); msg.setAttribute('role', 'status');
      body.appendChild(go); body.appendChild(spin); body.appendChild(msg);
      go.addEventListener('click', function () {
        if (!r.rows.length) { msg.textContent = 'Nobody is in this month\u2019s raffle yet.'; return; }
        if (r.cutoff > Date.now() && !confirm(label(r.month) + ' isn\u2019t over yet. Draw now anyway? Only entries so far will count.')) return;
        if (r.winner && !confirm('A winner is already saved for ' + label(r.month) + '. Draw again and replace them? The old result stays in the history.')) return;
        go.disabled = true; msg.textContent = '';
        var names = r.rows.map(function (p) { return p.name || p.email; }), k = 0, t0 = Date.now();
        var tick = setInterval(function () { spin.textContent = '🎲 ' + names[k++ % names.length]; }, 90);
        post(r.month, !!r.winner).then(function (x) {
          setTimeout(function () { clearInterval(tick); go.disabled = false; spin.textContent = ''; if (x.error) { msg.textContent = x.error; return; } load(); }, Math.max(0, 2600 - (Date.now() - t0)));
        }, function () { clearInterval(tick); go.disabled = false; msg.textContent = 'Could not draw. Try again.'; });
      });
      var det = el('details'); det.appendChild(el('summary', 'Everyone in the draw (' + r.people + ')'));
      r.rows.forEach(function (p) {
        var row = el('div'); row.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;justify-content:space-between;border-bottom:1px solid rgba(201,164,92,.2);padding:4px 0';
        row.appendChild(el('span', (p.name ? p.name + ' · ' : '') + p.email + ' — ' + p.why, 'small'));
        var n = el('b', p.entries + (p.entries === 1 ? ' entry' : ' entries')); n.style.color = '#C9A45C'; row.appendChild(n);
        det.appendChild(row);
      });
      body.appendChild(det);
    }
    function load() { body.textContent = 'Loading…'; get(pick.value).then(function (r) { if (r.error) { body.textContent = r.error; return; } show(r); }, function () { body.textContent = 'Could not load. Try again.'; }); }
    pick.addEventListener('change', load);
    load();
  };
})();
