// Seller Hub > Marketing > "Monthly community wallet raffle" — only on the owner's own shop (JarFriends).
// Pick a month, check everyone's entries (account 1, bought or sold 2, both 3), then draw ONE winner.
// The result is saved per month so the draw can be shown to be fair.
(function () {
  var el = function (tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var label = function (ym) { var p = ym.split('-'); return MONTHS[Number(p[1]) - 1] + ' ' + p[0]; };
  // Names on screen are safe to record: a person's name, or their email with most of it hidden.
  // "Mike Stevens" shows as "Mike S."; a one-word username stays as it is.
  var shown = function (p) { var nm = String(p.name || '').trim(); if (nm) { var w = nm.split(/\s+/); return w.length > 1 ? w[0] + ' ' + w[w.length - 1].charAt(0).toUpperCase() + '.' : nm; } var e = String(p.email || ''), at = e.indexOf('@'); return at > 2 ? e.slice(0, 2) + '•••' + e.slice(at) : '•••' + e.slice(at); };
  // The full-screen draw: press SPIN, a reel of names slows down and stops on the winner the server picked.
  function stage(r, post, done) {
    var ov = el('div'); ov.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:radial-gradient(circle at 50% 40%,#16352A,#06100C 70%);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;color:#F3EEDC;font-family:inherit;text-align:center;padding:20px';
    var cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; ov.appendChild(cv);
    var kick = el('div', '✦ VEEFAM COMMUNITY WALLET ✦'); kick.style.cssText = 'letter-spacing:.3em;color:#C9A45C;font-size:14px;font-weight:700';
    var ttl = el('div', label(r.month) + ' Raffle'); ttl.style.cssText = 'font-size:clamp(30px,6vw,64px);font-weight:900;line-height:1';
    var sub = el('div', r.people + ' collectors · ' + r.total + ' entries'); sub.style.cssText = 'color:#CFE0D6;font-size:18px';
    var H = 84, win = el('div'); win.style.cssText = 'position:relative;width:min(640px,92vw);height:' + (H * 3) + 'px;overflow:hidden;border:3px solid #C9A45C;border-radius:20px;background:#0B1712;box-shadow:0 0 60px rgba(201,164,92,.25)';
    var strip = el('div'); strip.style.cssText = 'position:absolute;left:0;right:0;top:0;will-change:transform';
    var band = el('div'); band.style.cssText = 'position:absolute;left:0;right:0;top:' + H + 'px;height:' + H + 'px;border-top:2px solid #C9A45C;border-bottom:2px solid #C9A45C;background:rgba(201,164,92,.10);pointer-events:none';
    var fade = el('div'); fade.style.cssText = 'position:absolute;inset:0;pointer-events:none;background:linear-gradient(#0B1712,transparent 30%,transparent 70%,#0B1712)';
    win.appendChild(strip); win.appendChild(band); win.appendChild(fade);
    var cell = function (t) { var d = el('div', t); d.style.cssText = 'height:' + H + 'px;display:flex;align-items:center;justify-content:center;font-size:clamp(24px,4.4vw,40px);font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 16px'; return d; };
    // A pool where each person appears once per entry, so the reel looks as weighted as the real draw.
    var pool = []; r.rows.forEach(function (p) { for (var i = 0; i < p.entries; i++) pool.push(shown(p)); });
    var rnd = function () { return pool[Math.floor(Math.random() * pool.length)]; };
    strip.appendChild(cell('')); for (var i = 0; i < 6; i++) strip.appendChild(cell(rnd()));
    var go = el('button', 'SPIN'); go.type = 'button'; go.style.cssText = 'font-size:28px;font-weight:900;letter-spacing:.12em;padding:16px 56px;border-radius:999px;border:0;background:linear-gradient(180deg,#F3DDA3,#C9A45C);color:#0B1410;cursor:pointer;box-shadow:0 8px 30px rgba(201,164,92,.4)';
    var out = el('div', ''); out.style.cssText = 'min-height:70px;display:flex;flex-direction:column;gap:6px;align-items:center';
    var bar = el('div'); bar.style.cssText = 'position:absolute;top:14px;right:14px;display:flex;gap:8px;z-index:2';
    var snd = true, mute = el('button', '🔊'); mute.type = 'button'; mute.title = 'Sound on/off';
    var x = el('button', '✕ Close'); x.type = 'button';
    [mute, x].forEach(function (b) { b.style.cssText = 'background:rgba(0,0,0,.4);color:#F3EEDC;border:1px solid #C9A45C;border-radius:999px;padding:6px 12px;cursor:pointer'; bar.appendChild(b); });
    mute.addEventListener('click', function () { snd = !snd; mute.textContent = snd ? '🔊' : '🔇'; });
    [kick, ttl, sub, win, go, out].forEach(function (n) { n.style.position = n.style.position || 'relative'; ov.appendChild(n); }); ov.appendChild(bar);
    // Everything else on the page (menu, help bubble, tours) is hidden while the draw screen is up, for a clean recording.
    var hidden = Array.prototype.filter.call(document.body.children, function (n) { return n !== ov && n.style.display !== 'none'; });
    hidden.forEach(function (n) { n.dataset.rfWas = n.style.visibility; n.style.visibility = 'hidden'; });
    document.body.appendChild(ov);
    var close = function () { stopConf = true; ov.remove(); hidden.forEach(function (n) { n.style.visibility = n.dataset.rfWas || ''; delete n.dataset.rfWas; }); done(); };
    x.addEventListener('click', close);
    // Sound: a short click for each name, and a chord at the end.
    var ac = null; var tone = function (f, d, v) { if (!snd) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); var o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; o.type = 'triangle'; g.gain.setValueAtTime(v || 0.08, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d); o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch (e) {} };
    // Confetti.
    var stopConf = false;
    var confetti = function () {
      var g = cv.getContext('2d'), W = cv.width = ov.clientWidth, Hh = cv.height = ov.clientHeight, cols = ['#C9A45C', '#F3DDA3', '#F3EEDC', '#3FA27A', '#E8C77A'], ps = [];
      for (var i = 0; i < 220; i++) ps.push({ x: W / 2 + (Math.random() - .5) * 200, y: Hh / 2, vx: (Math.random() - .5) * 18, vy: -Math.random() * 18 - 4, s: 5 + Math.random() * 7, r: Math.random() * 6, c: cols[i % cols.length] });
      var t0 = Date.now();
      (function step() { if (stopConf) return; g.clearRect(0, 0, W, Hh); ps.forEach(function (p) { p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += .15; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); g.restore(); }); if (Date.now() - t0 < 6000) requestAnimationFrame(step); else g.clearRect(0, 0, W, Hh); })();
    };
    go.addEventListener('click', function () {
      go.disabled = true; go.style.opacity = '.5'; go.textContent = 'DRAWING…'; out.textContent = '';
      post(r.month, !!r.winner).then(function (res) {
        if (res.error) { go.disabled = false; go.style.opacity = '1'; go.textContent = 'SPIN'; out.textContent = res.error; return; }
        // Build a long reel that ends with the winner in the middle row.
        strip.textContent = ''; strip.style.transform = 'translateY(0)';
        var N = 150; strip.appendChild(cell(''));
        for (var k = 0; k < N; k++) strip.appendChild(cell(rnd()));
        var wn = shown(res.winner), other = function () { for (var z = 0; z < 20; z++) { var c = rnd(); if (c !== wn) return c; } return ''; };
        strip.lastChild.textContent = other(); strip.appendChild(cell(wn)); strip.appendChild(cell(other()));
        var end = (N) * H, dur = 15000, t0 = 0, last = -1;
        var big = el('div', ''); big.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:clamp(90px,18vw,200px);font-weight:900;color:#F3DDA3;text-shadow:0 0 40px rgba(243,221,163,.6);pointer-events:none;z-index:3;background:rgba(6,16,12,.72)';
        ov.appendChild(big);
        var count = function (n) {
          if (n === 0) { big.remove(); t0 = performance.now(); requestAnimationFrame(frame); return; }
          big.textContent = n; tone(440, 0.25, 0.12); big.animate([{ transform: 'scale(1.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.9)', opacity: 0 }], { duration: 950 });
          setTimeout(function () { count(n - 1); }, 1000);
        };
        var ease = function (t) { return 1 - Math.pow(1 - t, 3); };
        function frame(now) {
          var t = Math.min(1, (now - t0) / dur), y = ease(t) * end;
          go.textContent = t < 1 ? Math.ceil((dur - (now - t0)) / 1000) + 's' : 'DONE';
          strip.style.transform = 'translateY(' + (-y) + 'px)';
          var idx = Math.floor(y / H); if (idx !== last) { last = idx; tone(660 + (idx % 3) * 60, 0.05, 0.05); }
          if (t < 1) { requestAnimationFrame(frame); return; }
          tone(523, 0.9, 0.12); setTimeout(function () { tone(659, 0.9, 0.12); }, 120); setTimeout(function () { tone(784, 1.4, 0.14); }, 240);
          band.style.background = 'rgba(201,164,92,.28)'; band.style.boxShadow = '0 0 40px rgba(243,221,163,.6)';
          var w1 = el('div', '🏆 WINNER 🏆'); w1.style.cssText = 'color:#F3DDA3;font-weight:900;letter-spacing:.25em;font-size:22px';
          var w2 = el('div', shown(res.winner) + ' · ' + res.winner.entries + (res.winner.entries === 1 ? ' entry' : ' entries') + ' of ' + res.total); w2.style.cssText = 'color:#CFE0D6;font-size:16px';
          out.appendChild(w1); out.appendChild(w2);
          go.textContent = 'DONE'; confetti();
        }
        go.textContent = 'GET READY'; count(3);
      }, function () { go.disabled = false; go.style.opacity = '1'; go.textContent = 'SPIN'; out.textContent = 'Could not draw. Check your connection and try again.'; });
    });
  }
  window.V2VRaffle = function (pane, o) {
    var q = function (extra) { return '&t=' + encodeURIComponent(o.tok) + (o.AS ? '&as=' + encodeURIComponent(o.AS) + '&ak=' + encodeURIComponent(o.AK) : '') + (extra || ''); };
    var get = function (ym) { return fetch('/api/market?do=raffle' + q('&month=' + ym), { cache: 'no-store' }).then(function (r) { return r.json(); }); };
    var post = function (ym, again) { return JF.api('/api/market', { do: 'raffle', t: o.tok, as: o.AS, ak: o.AK, month: ym, again: again }); };
    var c = el('section', null, 'card'); c.style.gap = '12px';
    c.appendChild(el('h2', '🎟 Monthly community wallet raffle'));
    c.appendChild(el('div', 'Only your JarFriends shop sees this. Entries: account = 1 · ever bought or sold on VeeFam = 2 · bought and sold = 3 (max 3). Paid orders only (New orders count). You and deactivated sellers are left out.', 'small dim'));
    // The last 12 months to pick from, newest first.
    var pick = el('select'), now = new Date(), y = now.getFullYear(), m = now.getMonth() + 1;
    for (var i = 0; i < 12; i++) { var ym = y + '-' + String(m).padStart(2, '0'); pick.appendChild(new Option(label(ym) + (i === 0 ? ' (this month)' : ''), ym)); m--; if (!m) { m = 12; y--; } }
    var top = el('div'); top.style.cssText = 'display:flex;gap:10px;align-items:center;flex-wrap:wrap'; top.appendChild(pick);
    c.appendChild(top);
    var body = el('div'); body.style.cssText = 'display:flex;flex-direction:column;gap:12px'; c.appendChild(body);
    pane.insertBefore(c, pane.firstChild);

    function show(r) {
      body.textContent = '';
      body.appendChild(el('div', r.people + ' people · ' + r.total + ' entries · entries close ' + new Date(r.cutoff).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Chicago' }) + ' Central' + (r.unconfirmed ? ' · ' + r.unconfirmed + ' unconfirmed sign-ups skipped (likely bots)' : '') + (r.left && r.left.length ? ' · left out: ' + r.left.map(function (x) { return x.email + ' (' + x.why + ')'; }).join(', ') : ''), 'small'));
      if (r.winner) {
        var w = el('div'); w.style.cssText = 'border:2px solid #C9A45C;border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:4px';
        w.appendChild(el('div', '🏆 ' + label(r.month).toUpperCase() + ' WINNER', 'mono gold'));
        var nm = el('div', (r.winner.name ? r.winner.name + ' · ' : '') + r.winner.email); nm.style.cssText = 'font-size:22px;font-weight:800'; w.appendChild(nm);
        w.appendChild(el('div', r.winner.why + ' · ' + r.winner.entries + ' of ' + r.total + ' entries · drawn ' + new Date(r.drawnAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }), 'small dim'));
        body.appendChild(w);
      }
      if (r.winner) {
        var rs = el('button', '↺ Reset ' + label(r.month) + ' (clear this winner)', 'ghost'); rs.type = 'button'; rs.style.alignSelf = 'flex-start';
        rs.addEventListener('click', function () { if (!confirm('Clear ' + label(r.month) + '\u2019s winner so you can draw fresh? It stays in the history.')) return; rs.disabled = true; JF.api('/api/market', { do: 'raffle', t: o.tok, as: o.AS, ak: o.AK, month: r.month, reset: true }).then(function () { load(); }); });
        body.appendChild(rs);
      }
      var spin = el('div', ''); spin.style.cssText = 'font-size:20px;font-weight:800;min-height:26px';
      var go = el('button', r.winner ? '🎲 Draw again (replaces this month\u2019s winner)' : '🎲 Draw ' + label(r.month) + '\u2019s winner', r.winner ? 'ghost' : 'solid'); go.type = 'button'; go.style.alignSelf = 'flex-start';
      if (!r.winner) go.textContent = '🎬 Open the draw screen for ' + label(r.month);
      var msg = el('div', '', 'small'); msg.setAttribute('role', 'status');
      body.appendChild(go); body.appendChild(spin); body.appendChild(msg);
      go.addEventListener('click', function () {
        if (!r.rows.length) { msg.textContent = 'Nobody is in this month\u2019s raffle yet.'; return; }
        if (r.cutoff > Date.now() && !confirm(label(r.month) + ' isn\u2019t over yet. Draw now anyway? Only entries so far will count.')) return;
        if (r.winner && !confirm('A winner is already saved for ' + label(r.month) + '. Draw again and replace them? The old result stays in the history.')) return;
        stage(r, post, function () { load(); });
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
