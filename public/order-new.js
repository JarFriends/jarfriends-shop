// Seller Hub > Orders > "＋ New order": record a sale made off the site, then buy its label like any order.
// Pick one of your pieces, or type what you sold (that makes a piece that shows as sold). No VeeFam fee.
(function () {
  var mk = function (tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  var field = function (label, inp) { var l = mk('label', label); l.style.cssText = 'display:flex;flex-direction:column;gap:4px;font-size:13px'; l.appendChild(inp); return l; };
  var inp = function (type, ph) { var i = mk('input'); i.type = type || 'text'; if (ph) i.placeholder = ph; return i; };
  // "Jane Doe, 12 Main St, Apt 2, Chicago, IL 60601" (or the same on separate lines) into the address boxes.
  var split = function (t) {
    var parts = String(t || '').split(/\n|,/).map(function (x) { return x.trim(); }).filter(Boolean), o = {};
    if (parts.length < 3) return null;
    var last = parts[parts.length - 1], cc = '';
    if (/^(us|usa|united states( of america)?|[a-z]{2})$/i.test(last) && !/\d/.test(last)) { cc = /^us|united/i.test(last) ? 'US' : last.toUpperCase(); parts.pop(); last = parts[parts.length - 1]; }
    var m = /^([A-Za-z .]+?)\s+(\d{5}(?:-\d{4})?|[A-Z0-9 -]{3,10})$/.exec(last);
    if (m) { o.state = m[1].trim(); o.zip = m[2].trim(); parts.pop(); } else { var z = /(\d{5}(?:-\d{4})?)/.exec(last); if (z) { o.zip = z[1]; parts.pop(); } }
    if (/^\d/.test(parts[0] || '')) o.name = ''; else o.name = parts.shift();
    o.street1 = parts.shift() || ''; o.city = parts.pop() || ''; o.street2 = parts.join(', '); o.country = cc || 'US';
    return o;
  };
  window.V2VNewOrder = function (host, o) {
    var D = o.D, wrap = mk('section', null, 'card'); wrap.style.gap = '10px';
    wrap.appendChild(mk('h2', '＋ New order (sold off the site)'));
    wrap.appendChild(mk('div', 'Sold something in person, by text or at a show? Record it here, then buy its label like any order. No VeeFam fee. If you add the buyer\u2019s email and they have a VeeFam account, it shows in their purchases.', 'small'));
    var pick = mk('select'); pick.appendChild(new Option('✍️ Something new (type what you sold)', ''));
    (D.listings || []).filter(function (p) { return !p.removed && !p.auction && (p.left == null || p.left > 0); }).forEach(function (p) { pick.appendChild(new Option(p.name + ' · $' + Number(p.price).toFixed(2) + (p.left != null ? ' · ' + p.left + ' left' : ''), p.id)); });
    var name = inp('text', 'e.g. VeeFriends Lava Lion #23 card'); name.maxLength = 120;
    var nameF = field('What you sold (shows as sold in the market)', name);
    var q = inp('number'); q.value = '1'; q.min = '1'; q.max = '99';
    var price = inp('number', 'e.g. 40'); price.min = '0'; price.step = '0.01'; price.inputMode = 'decimal';
    var shipC = inp('number', '0'); shipC.min = '0'; shipC.step = '0.01'; shipC.inputMode = 'decimal';
    var pay = mk('select'); ['Cash', 'Venmo', 'Zelle', 'PayPal', 'Cash App', 'Card in person', 'Trade', 'Gift', 'Other'].forEach(function (x) { pay.appendChild(new Option(x, x)); });
    pick.addEventListener('change', function () { nameF.style.display = pick.value ? 'none' : ''; var p = (D.listings || []).filter(function (x) { return x.id === pick.value; })[0]; if (p && !price.value) price.value = Number(p.price).toFixed(2); });
    wrap.appendChild(field('Item', pick)); wrap.appendChild(nameF);
    var r1 = mk('div'); r1.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px';
    r1.appendChild(field('How many', q)); r1.appendChild(field('Price for all ($, 0 is ok)', price)); r1.appendChild(field('Shipping they paid ($)', shipC)); r1.appendChild(field('Paid by', pay));
    wrap.appendChild(r1);
    var paid = mk('select'); paid.appendChild(new Option('✅ Paid already: save the order, then buy the label', 'yes')); paid.appendChild(new Option('⏳ Not paid yet: email them a checkout link', 'no'));
    var paidNote = mk('div', 'They get an email with a link to buy it on VeeFam (only they can). It becomes a normal order when they pay, so the usual fee applies. Their email is needed.', 'small dim'); paidNote.style.display = 'none';
    wrap.appendChild(field('Payment', paid)); wrap.appendChild(paidNote);
    wrap.appendChild(mk('h3', 'Ship to'));
    // Past customers: the shop's saved list (CSV imports and earlier new orders) and everyone who bought on VeeFam.
    var past = mk('select'); past.appendChild(new Option('👤 Pick a past customer, or fill in a new one below', '')); var PAST = [];
    wrap.appendChild(past);
    var paste = mk('textarea'); paste.rows = 3; paste.placeholder = '📋 Paste the whole address here and we fill the boxes (name, street, city, state ZIP)';
    var A = { buyer: inp('text', 'Buyer name'), email: inp('email', 'Email (optional)'), street1: inp('text', 'Street'), street2: inp('text', 'Apt, suite (optional)'), city: inp('text', 'City'), state: inp('text', 'State'), zip: inp('text', 'ZIP'), country: inp('text', 'US') };
    A.country.value = 'US'; A.country.maxLength = 2;
    var fill = function (c) { A.buyer.value = c.name || ''; A.email.value = c.email || ''; A.street1.value = c.street1 || ''; A.street2.value = c.street2 || ''; A.city.value = c.city || ''; A.state.value = c.state || ''; A.zip.value = c.zip || ''; A.country.value = c.country || 'US'; };
    past.addEventListener('change', function () { var c = PAST[Number(past.value)]; if (c) fill(c); });
    var seen = {}, addPast = function (c) { var k = (c.email || '') + '|' + String(c.name || '').toLowerCase() + '|' + String(c.street1 || '').toLowerCase(); if (!c.name || seen[k]) return; seen[k] = 1; PAST.push(c); };
    var fillPast = function (saved) {
      (saved || []).forEach(addPast);
      (o.D.orders || []).slice().sort(function (x, y) { return (y.at || 0) - (x.at || 0); }).forEach(function (r) { if (!r.paid || !r.ship) return; var s0 = split(r.ship); if (!s0) return; addPast({ name: r.buyer || s0.name, email: r.email || '', street1: s0.street1, street2: s0.street2, city: s0.city, state: s0.state, zip: s0.zip, country: s0.country }); });
      PAST.sort(function (x, y) { return String(x.name).localeCompare(String(y.name)); });
      PAST.forEach(function (c, i) { past.appendChild(new Option(c.name + (c.city ? ' · ' + c.city + (c.state ? ', ' + c.state : '') : '') + (c.email ? ' · ' + c.email : ''), String(i))); });
      past.style.display = PAST.length ? '' : 'none';
    };
    fetch('/api/market?do=customers&t=' + encodeURIComponent(o.tok) + (o.AS ? '&as=' + encodeURIComponent(o.AS) + '&ak=' + encodeURIComponent(o.AK) : ''), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (x) { fillPast(x.customers); }, function () { fillPast([]); });
    paste.addEventListener('input', function () { var s = split(paste.value); if (!s) return; if (s.name) A.buyer.value = s.name; A.street1.value = s.street1; A.street2.value = s.street2; A.city.value = s.city; if (s.state) A.state.value = s.state; if (s.zip) A.zip.value = s.zip; A.country.value = s.country; });
    wrap.appendChild(paste);
    var r2 = mk('div'); r2.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px';
    ['buyer', 'email', 'street1', 'street2', 'city', 'state', 'zip', 'country'].forEach(function (k) { r2.appendChild(A[k]); });
    wrap.appendChild(r2);
    var msg = mk('div', '', 'small'); msg.setAttribute('role', 'status');
    var go = mk('button', 'Save as a paid order', 'solid'); go.type = 'button';
    paid.addEventListener('change', function () { var no = paid.value === 'no'; paidNote.style.display = no ? '' : 'none'; go.textContent = no ? 'Reserve it and email the checkout link' : 'Save as a paid order'; A.email.placeholder = no ? 'Email (needed for the link)' : 'Email (optional)'; });
    var cancel = mk('button', 'Cancel', 'ghost'); cancel.type = 'button'; cancel.addEventListener('click', function () { wrap.remove(); });
    var br = mk('div'); br.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap'; br.appendChild(go); br.appendChild(cancel);
    wrap.appendChild(br); wrap.appendChild(msg);
    go.addEventListener('click', function () {
      go.disabled = true; msg.textContent = 'Saving…';
      var body = { do: 'order-new', t: o.tok, as: o.AS, ak: o.AK, pid: pick.value, name: name.value, q: q.value, price: price.value, shipping: shipC.value, pay: pay.value, paid: paid.value === 'yes' };
      Object.keys(A).forEach(function (k) { body[k] = A[k].value; });
      JF.api('/api/market', body).then(function (x) {
        go.disabled = false;
        if (!x || x.error) { msg.textContent = (x && x.error) || 'Could not save. Try again.'; return; }
        if (x.unpaid) {
          msg.textContent = '✓ Reserved for ' + A.buyer.value + ' and emailed them the checkout link. When they pay, it shows in your orders ready to ship. Link: ';
          var lk = mk('a', x.link); lk.href = x.link; lk.target = '_blank'; lk.style.wordBreak = 'break-all'; msg.appendChild(lk);
          var cp = mk('button', 'Copy link', 'ghost'); cp.type = 'button'; cp.style.marginLeft = '8px'; cp.addEventListener('click', function () { if (navigator.clipboard) navigator.clipboard.writeText(x.link).then(function () { cp.textContent = '✓ Copied'; }); }); msg.appendChild(cp);
          go.disabled = true; return;
        }
        msg.textContent = '✓ Saved as order ' + x.n + '. Opening it so you can buy the label…';
        o.done(x.n);
      }, function () { go.disabled = false; msg.textContent = 'Could not save. Try again.'; });
    });
    host.insertBefore(wrap, host.firstChild);
    wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return wrap;
  };
})();
