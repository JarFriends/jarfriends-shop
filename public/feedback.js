// "Ideas & criticism": a small box at the bottom of the page. Anyone can send an idea, something to fix,
// or what they like; name and email are optional. Goes to the owner (back office Messages, email, Discord).
(function () {
  var mk = function (tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  var go = function () {
    if (document.getElementById('v-ideas')) return;
    var s = mk('section'); s.id = 'v-ideas'; s.className = 'wrap';
    s.style.cssText = 'margin:32px auto 96px;border:1px solid #C9A45C;border-radius:14px;padding:18px;display:flex;flex-direction:column;gap:10px;max-width:760px';
    s.appendChild(mk('h2', '💬 Ideas & criticism'));
    s.appendChild(mk('div', 'Tell us what to add, what\u2019s broken or annoying, or what you like. Honest is best: your name and email are optional.', 'small dim'));
    var kinds = mk('div'); kinds.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap'; var kind = 'idea';
    [['idea', '💡 Idea'], ['problem', '🛠 Something to fix'], ['praise', '👍 What works']].forEach(function (k, i) {
      var b = mk('button', k[1], i ? 'ghost' : 'solid'); b.type = 'button'; b.style.cssText = 'padding:6px 12px;min-height:0';
      b.addEventListener('click', function () { kind = k[0]; Array.prototype.forEach.call(kinds.children, function (x) { x.className = x === b ? 'solid' : 'ghost'; }); });
      kinds.appendChild(b);
    });
    s.appendChild(kinds);
    var t = mk('textarea'); t.rows = 3; t.maxLength = 2000; t.placeholder = 'e.g. Add a way to… / The checkout was confusing when… / I love the party pricing'; t.style.width = '100%';
    var row = mk('div'); row.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px';
    var nm = mk('input'); nm.placeholder = 'Name (optional)'; nm.maxLength = 80;
    var em = mk('input'); em.type = 'email'; em.placeholder = 'Email, if you want a reply (optional)'; em.maxLength = 160;
    var hp = mk('input'); hp.name = 'website'; hp.tabIndex = -1; hp.autocomplete = 'off'; hp.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px';
    row.appendChild(nm); row.appendChild(em);
    var send = mk('button', 'Send', 'solid'); send.type = 'button'; send.style.alignSelf = 'flex-start';
    var msg = mk('div', '', 'small'); msg.setAttribute('role', 'status');
    s.appendChild(t); s.appendChild(row); s.appendChild(hp); s.appendChild(send); s.appendChild(msg);
    send.addEventListener('click', function () {
      if (t.value.trim().length < 3) { msg.textContent = 'Write your idea or criticism first.'; t.focus(); return; }
      send.disabled = true; msg.textContent = 'Sending…';
      fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: t.value, kind: kind, name: nm.value, email: em.value, website: hp.value, page: location.pathname }) })
        .then(function (r) { return r.json(); }).then(function (x) { send.disabled = false; if (x.error) { msg.textContent = x.error; return; } t.value = ''; msg.textContent = '✓ Thanks! It went straight to the VeeFam team.'; }, function () { send.disabled = false; msg.textContent = 'Could not send. Try again.'; });
    });
    var foot = document.querySelector('footer');
    if (foot && foot.parentNode) foot.parentNode.insertBefore(s, foot); else document.body.appendChild(s);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
