// Seller Hub > Settings > "Import & export (CSV)".
// Templates (with a plain-English guide a seller can hand to any AI), import products as private drafts,
// import customers into the shop's private customer list, and export products, orders and customers.
// Everything a seller exports is their own shop's data. Imports never put anything live by themselves.
(function () {
  var PRODUCT_COLS = ['title', 'description', 'price', 'quantity', 'shipping', 'category', 'cost', 'photos'];
  var CUSTOMER_COLS = ['name', 'email', 'phone', 'street1', 'street2', 'city', 'state', 'zip', 'country', 'notes'];
  var GUIDE = [
    'VeeFam CSV guide (give this to your AI before it makes the file)',
    '',
    'General rules',
    '- Plain CSV, UTF-8, comma separated, first row is the header exactly as written below (lowercase).',
    '- Put any value that has a comma, quote or line break inside double quotes. Write a double quote inside a value as two double quotes ("").',
    '- One row per product or per customer. No totals, notes or blank rows in between.',
    '- Give the CSV as plain text in one code block in the chat (not only as a file), so the seller can copy it and paste it into VeeFam.',
    '- Prices are numbers in US dollars with no $ sign, e.g. 49.99.',
    '',
    'PRODUCTS (file: products.csv)',
    'Header: ' + PRODUCT_COLS.join(','),
    '- title (required): up to 120 characters, e.g. VeeFriends Lava Lamp Lion #23 Holo',
    '- description: up to 1200 characters. Condition, version, anything a buyer should know.',
    '- price (required): at least 1, e.g. 25 or 49.99',
    '- quantity: whole number, 1 if left blank',
    '- shipping: the word free, or a flat amount like 5. Blank means free.',
    '- category: one of the shop\u2019s categories (shown in Seller Hub). Leave blank if unsure.',
    '- cost: what you paid for it (private, only for your profit numbers). Optional.',
    '- photos (optional, last column): image file names for that product, separated by semicolons, first one is the main photo, up to 8, e.g. lion-front.jpg;lion-back.jpg. Use the exact file names (not links). The seller picks the CSV and those image files together when importing.',
    'Every product comes in as a hidden draft. The seller checks it and makes each one live in Seller Hub.',
    '',
    'CUSTOMERS (file: customers.csv)',
    'Header: ' + CUSTOMER_COLS.join(','),
    '- name (required), email (required, one per row, used to match duplicates)',
    '- phone, street1, street2, city, state, zip, country (2 letters, e.g. US), notes: optional',
    'Customers are a private list for the shop only. VeeFam does not email them.',
    '',
    'Example products.csv:',
    PRODUCT_COLS.join(','),
    'VeeFriends Lava Lamp Lion #23 Holo,"Sealed, never opened. Holo version.",49.99,1,free,Cards,30,lion-front.jpg;lion-back.jpg',
    'Gary Bee Figure,Mint in box,25,3,5,,,',
    '',
    'Example customers.csv:',
    CUSTOMER_COLS.join(','),
    'Jane Doe,jane@example.com,555-123-4567,12 Main St,,Chicago,IL,60601,US,Bought at the card show'
  ].join('\n');

  var q = function (v) { v = v == null ? '' : String(v); return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  var toCsv = function (cols, rows) { return [cols.join(',')].concat(rows.map(function (r) { return cols.map(function (c) { return q(r[c]); }).join(','); })).join('\r\n'); };
  var save = function (name, text, type) {
    var blob = new Blob([(type ? '' : '\ufeff') + text], { type: type || 'text/csv;charset=utf-8' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  // A small CSV reader: quotes, doubled quotes, commas and line breaks inside quotes.
  var parse = function (text) {
    text = String(text || '').replace(/^\ufeff/, '');
    var rows = [], row = [], f = '', i = 0, inQ = false, c;
    for (; i < text.length; i++) {
      c = text[i];
      if (inQ) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else inQ = false; } else f += c; continue; }
      if (c === '"') inQ = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    rows = rows.filter(function (r) { return r.some(function (x) { return String(x).trim() !== ''; }); });
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return String(h).trim().toLowerCase().replace(/\s+/g, '_'); });
    return rows.slice(1).map(function (r) { var o = {}; head.forEach(function (h, k) { o[h] = String(r[k] == null ? '' : r[k]).trim(); }); return o; });
  };
  var mk = function (tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  var btn = function (text, cls, fn) { var b = mk('button', text, cls || 'ghost'); b.type = 'button'; b.addEventListener('click', fn); return b; };
  var row = function () { var r = mk('div'); r.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;align-items:center'; return r; };
  var isCsv = function (f) { return /\.csv$/i.test(f.name || '') || /csv/.test(f.type || ''); };
  var picker = function (fn, pics) { var i = mk('input'); i.type = 'file'; i.accept = pics ? '.csv,text/csv,image/*' : '.csv,text/csv'; i.multiple = !!pics; i.style.display = 'none'; i.addEventListener('change', function () { var all = Array.prototype.slice.call(i.files || []), f = all.filter(isCsv)[0] || (!pics && all[0]); if (!f) return; var imgs = all.filter(function (x) { return /^image\//.test(x.type); }); var rd = new FileReader(); rd.onload = function () { fn(parse(rd.result), imgs); i.value = ''; }; rd.readAsText(f); }); return i; };
  // The same size as the Seller Hub photo upload: longest side 1200px, JPEG.
  var shrink = function (file) { return new Promise(function (ok, bad) { var img = new Image(), url = URL.createObjectURL(file); img.onload = function () { var k = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.85)); }; img.onerror = function () { bad(new Error('not a picture')); }; img.src = url; }); };

  window.V2VCsv = function (pane, o) {
    var D = o.D, call = function (body) { return JF.api('/api/market', Object.assign({ t: o.tok, as: o.AS, ak: o.AK }, body)); };
    var slug = (D.seller && D.seller.slug) || 'shop';
    var c = mk('section', null, 'card'); c.style.gap = '12px';
    c.appendChild(mk('h2', '📄 Import & export (CSV)'));
    c.appendChild(mk('div', 'Bring products or customers in from a spreadsheet, or take your products, orders and customers out. Using an AI to make the file? Download the guide and give it to the AI first, so the file comes out in the right shape.', 'small'));
    var msg = mk('div', '', 'small'); msg.setAttribute('role', 'status');

    c.appendChild(mk('h3', '1. Templates'));
    var r1 = row();
    r1.appendChild(btn('⬇ Guide for your AI (.txt)', 'solid', function () { var cats = (D.sections || []).length ? '\n\nThis shop\u2019s categories: ' + D.sections.join(', ') : ''; save('veefam-csv-guide.txt', GUIDE + cats + '\n', 'text/plain;charset=utf-8'); }));
    r1.appendChild(btn('📋 Copy guide', 'ghost', function () { var cats = (D.sections || []).length ? '\n\nThis shop\u2019s categories: ' + D.sections.join(', ') : ''; (navigator.clipboard ? navigator.clipboard.writeText(GUIDE + cats) : Promise.reject()).then(function () { msg.textContent = '✓ Guide copied. Paste it into your AI.'; }, function () { msg.textContent = 'Could not copy. Use the download button instead.'; }); }));
    r1.appendChild(btn('⬇ Products template', 'ghost', function () { save('products-template.csv', toCsv(PRODUCT_COLS, [{ title: 'VeeFriends Lava Lamp Lion #23 Holo', description: 'Sealed, never opened.', price: '49.99', quantity: '1', shipping: 'free', category: '', cost: '', photos: 'lion-front.jpg;lion-back.jpg' }])); }));
    r1.appendChild(btn('⬇ Customers template', 'ghost', function () { save('customers-template.csv', toCsv(CUSTOMER_COLS, [{ name: 'Jane Doe', email: 'jane@example.com', phone: '', street1: '12 Main St', street2: '', city: 'Chicago', state: 'IL', zip: '60601', country: 'US', notes: '' }])); }));
    c.appendChild(r1);

    c.appendChild(mk('h3', '2. Import'));
    var r2 = row();
    var report = mk('div', '', 'small'); report.style.cssText = 'display:none;flex-direction:column;gap:6px;border:1px solid #2E4A3B;border-radius:10px;padding:10px 12px';
    var pDo = function (rows, imgs) {
      rows = rows.filter(function (r) { return r.title || r.name; });
      if (!rows.length) { msg.textContent = 'No products found. Check the header row matches the template.'; return; }
      if (rows.length > 300) { msg.textContent = 'That file has ' + rows.length + ' products. Import up to 300 at a time.'; return; }
      imgs = imgs || []; report.style.display = 'none'; report.textContent = '';
      var hasCol = rows.some(function (r) { return 'photos' in r; });
      // Photo names per row, matched to the picked image files by file name (not case-sensitive).
      var files = {}, dupFile = {}, used = {}, listed = {};
      var base = function (n) { return String(n).toLowerCase().trim().replace(/\.(jpe?g|png|heic|heif|webp|gif)$/, ''); };
      imgs.forEach(function (f) { var k = base(f.name); if (files[k]) dupFile[k] = 1; else files[k] = f; });
      rows.forEach(function (r, n) {
        var names = String(r.photos || '').split(';').map(function (x) { return x.trim(); }).filter(Boolean), seen = {};
        r._pics = []; r._miss = []; r._dup = []; r._over = 0;
        names.forEach(function (nm) { var k = base(nm); if (seen[k]) { r._dup.push(nm); return; } seen[k] = 1; if (listed[k] != null && listed[k] !== n) r._dup.push(nm + ' (also row ' + (listed[k] + 2) + ')'); listed[k] = n; if (!files[k]) { r._miss.push(nm); return; } if (dupFile[k]) r._dup.push(nm + ' (picked twice)'); if (r._pics.length >= 8) { r._over++; return; } used[k] = 1; r._pics.push(files[k]); });
      });
      var start = function () { report.style.display = 'none'; run(rows); };
      if (!hasCol && !imgs.length) { if (confirm('Import ' + rows.length + ' product' + (rows.length === 1 ? '' : 's') + ' as hidden drafts? Nothing goes live until you add photos and make it live.')) start(); return; }
      var nMiss = 0, nDup = 0, nPics = 0;
      report.appendChild(mk('b', 'Check the photos before importing'));
      var lst = mk('div'); lst.style.cssText = 'display:flex;flex-direction:column;gap:6px;max-height:45vh;overflow:auto'; report.appendChild(lst);
      rows.forEach(function (r, n) {
        nMiss += r._miss.length; nDup += r._dup.length; nPics += r._pics.length;
        var t = 'Row ' + (n + 2) + ' · ' + (r.title || r.name) + ': ' + (r._pics.length ? '✓ ' + r._pics.map(function (f) { return f.name; }).join(', ') : 'no photos');
        if (r._miss.length) t += ' · ⚠ missing: ' + r._miss.join(', ');
        if (r._dup.length) t += ' · ⚠ duplicate: ' + r._dup.join(', ');
        if (r._over) t += ' · ⚠ ' + r._over + ' over the 8-photo limit (skipped)';
        var line = mk('div', t); if (r._miss.length || r._dup.length || r._over) line.style.color = '#E8A87C'; lst.appendChild(line);
      });
      var extra = imgs.filter(function (f) { return !used[base(f.name)]; }).map(function (f) { return f.name; });
      if (extra.length) { var ex = mk('div', 'ℹ Picked but not in the CSV (not used): ' + extra.join(', ')); ex.style.color = '#E8A87C'; lst.appendChild(ex); }
      if (hasCol && !imgs.length) report.appendChild(mk('div', 'ℹ Now press ＋ Add the photos and pick them (on a phone, from your Photos). They are matched to the rows by file name.'));
      var go = btn('Import ' + rows.length + ' draft' + (rows.length === 1 ? '' : 's') + ' with ' + nPics + ' photo' + (nPics === 1 ? '' : 's') + (nMiss + nDup ? ' anyway' : ''), 'solid', start);
      go.style.alignSelf = 'flex-start';
      var no = btn('Cancel', 'ghost', function () { report.style.display = 'none'; msg.textContent = ''; });
      var br = row(); br.appendChild(go); br.appendChild(no);
      if (hasCol) {
        var more = mk('input'); more.type = 'file'; more.accept = 'image/*'; more.multiple = true; more.style.display = 'none';
        more.addEventListener('change', function () { var add = Array.prototype.slice.call(more.files || []); if (add.length) pDo(rows, imgs.concat(add)); });
        var ab = btn(imgs.length ? '＋ Add more photos' : '＋ Add the photos', imgs.length && !nMiss ? 'ghost' : 'solid', function () { more.click(); });
        br.insertBefore(ab, go); br.appendChild(more);
        if (nMiss) { go.className = 'ghost'; }
      }
      report.appendChild(br);
      report.style.display = 'flex'; msg.textContent = nMiss + nDup ? '⚠ ' + nMiss + ' missing and ' + nDup + ' duplicate photo name' + (nMiss + nDup === 1 ? '' : 's') + '. Check the list, then import or cancel.' : '✓ All listed photos matched. Check the list, then import.';
      report.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    // One photo after another for a new draft, through the normal photo upload (main photo, then extras).
    var addPics = function (id, pics, bad, rn) {
      var k = 0;
      var one = function () {
        if (k >= pics.length) return Promise.resolve();
        var f = pics[k], first = k === 0; k++;
        return shrink(f).then(function (data) { return call({ do: first ? 'photo' : 'photo-more', id: id, data: data }); })
          .then(function (x) { if (x && x.error) bad.push('row ' + rn + ' photo ' + f.name + ' (' + x.error + ')'); }, function () { bad.push('row ' + rn + ' photo ' + f.name); })
          .then(one);
      };
      return one();
    };
    var run = function (rows) {
      var ok = 0, bad = [], i = 0;
      var next = function () {
        if (i >= rows.length) { msg.textContent = '✓ ' + ok + ' draft' + (ok === 1 ? '' : 's') + ' added to your pieces (hidden).' + (bad.length ? ' Skipped ' + bad.length + ': ' + bad.slice(0, 5).join('; ') + (bad.length > 5 ? '…' : '') : '') + ' Check them in your pieces, then make them live.'; return; }
        var r = rows[i++], s0 = String(r.shipping || '').trim().toLowerCase(), free = !s0 || s0 === 'free' || s0 === '0';
        msg.textContent = 'Importing ' + i + ' of ' + rows.length + '…';
        call({ do: 'listing', id: '', name: r.title || r.name, desc: r.description || '', price: String(r.price || '').replace(/[^0-9.]/g, ''), stock: String(r.quantity || '1').replace(/[^0-9]/g, '') || '1', shipping: free ? 'free' : s0.replace(/[^0-9.]/g, ''), shipMode: free ? 'free' : 'flat', section: r.category || '', cost: String(r.cost || '').replace(/[^0-9.]/g, ''), hidden: true, mode: 'buynow' })
          .then(function (x) { if (x && x.error) { bad.push('row ' + (i + 1) + ' (' + x.error + ')'); return; } ok++; var id = x && x.listing && x.listing.id; if (id && r._pics && r._pics.length) { msg.textContent = 'Importing ' + i + ' of ' + rows.length + ': adding ' + r._pics.length + ' photo' + (r._pics.length === 1 ? '' : 's') + '…'; return addPics(id, r._pics, bad, i + 1); } }, function () { bad.push('row ' + (i + 1)); })
          .then(next);
      };
      next();
    };
    var pIn = picker(pDo, true);
    var cDo = function (rows) {
      rows = rows.filter(function (r) { return r.email; });
      if (!rows.length) { msg.textContent = 'No customers with an email found. Check the header row matches the template.'; return; }
      msg.textContent = 'Importing ' + rows.length + ' customers…';
      call({ do: 'customers-import', rows: rows.slice(0, 5000) }).then(function (x) { msg.textContent = x.error || '✓ ' + x.added + ' added, ' + x.updated + ' updated. Your list now has ' + x.total + ' customer' + (x.total === 1 ? '' : 's') + '.'; });
    };
    var cIn = picker(cDo);
    // Drag a CSV in: onto this card, the drop box, or anywhere on the page while Settings is open.
    // Products or customers is told from the header row (title = products, email without title = customers).
    var takeFile = function (f, imgs) {
      if (!f) return;
      if (!/\.csv$/i.test(f.name || '') && !/csv|excel|text\/plain/.test(f.type || '')) { msg.textContent = 'That is not a CSV file. Save it as .csv first (in Excel or Google Sheets: File > Download / Save as > CSV).'; return; }
      var rd = new FileReader();
      rd.onload = function () { useText(rd.result, imgs); };
      rd.readAsText(f);
    };
    var useText = function (text, imgs) {
      {
        var rows = parse(text), keys = rows.length ? Object.keys(rows[0]) : [];
        if (!rows.length) { msg.textContent = 'That file has no rows under the header.'; return; }
        if (keys.indexOf('title') >= 0) pDo(rows, imgs);
        else if (keys.indexOf('email') >= 0) cDo(rows);
        else msg.textContent = 'Could not tell if this is products or customers. The first row needs the template headers (title,… for products or name,email,… for customers).';
      }
    };
    var zone = mk('div', '📂 Or drag a CSV file here, with its photos if it has a photos column (products or customers, we can tell which)', 'small');
    zone.style.cssText = 'border:1px dashed #C9A45C;border-radius:10px;padding:16px 12px;text-align:center;color:#C9A45C';
    var over = function (on) { zone.style.background = on ? 'rgba(201,164,92,.14)' : ''; };
    var isFiles = function (e) { var t = e.dataTransfer && e.dataTransfer.types; return t && Array.prototype.indexOf.call(t, 'Files') >= 0; };
    var onOver = function (e) { if (!document.body.contains(c) || !isFiles(e)) return; e.preventDefault(); over(true); };
    var onLeave = function (e) { if (!e.relatedTarget) over(false); };
    var onDrop = function (e) {
      if (!document.body.contains(c) || !isFiles(e)) return;
      if (e.target && e.target.closest && e.target.closest('[data-own-drop]')) return;
      e.preventDefault(); over(false);
      var all = Array.prototype.slice.call(e.dataTransfer.files || []), f = all.filter(isCsv)[0] || all[0]; takeFile(f, all.filter(function (x) { return /^image\//.test(x.type); }));
      c.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    if (window.__csvDrop) { document.removeEventListener('dragover', window.__csvDrop[0]); document.removeEventListener('dragleave', window.__csvDrop[1]); document.removeEventListener('drop', window.__csvDrop[2]); }
    window.__csvDrop = [onOver, onLeave, onDrop];
    document.addEventListener('dragover', onOver); document.addEventListener('dragleave', onLeave); document.addEventListener('drop', onDrop);
    r2.appendChild(btn('⬆ Import products CSV (+ photos)', 'solid', function () { pIn.click(); })); r2.appendChild(pIn);
    r2.appendChild(btn('⬆ Import customers CSV', 'ghost', function () { cIn.click(); })); r2.appendChild(cIn);
    c.appendChild(r2);
    c.appendChild(zone);
    var pt = mk('textarea'); pt.rows = 4; pt.placeholder = '📋 Or paste the CSV text from your AI here (no file needed)'; pt.style.cssText = 'width:100%;font:13px/1.4 monospace';
    var pr = row(); pr.appendChild(btn('Use pasted text', 'solid', function () {
      var t = pt.value.replace(/^\s*```[a-z]*\s*\n?/i, '').replace(/\n?```\s*$/, '').trim();
      if (!t) { msg.textContent = 'Paste the CSV text first.'; return; }
      useText(t, []);
    }));
    c.appendChild(pt); c.appendChild(pr);
    c.appendChild(report);

    c.appendChild(mk('h3', '3. Export'));
    var r3 = row(), day = new Date().toISOString().slice(0, 10);
    r3.appendChild(btn('⬇ Export products', 'ghost', function () {
      var L = (D.listings || []).filter(function (p) { return !p.removed; });
      save(slug + '-products-' + day + '.csv', toCsv(['id'].concat(PRODUCT_COLS, ['status']), L.map(function (p) { return { id: p.id, title: p.name, description: p.desc, price: p.price, quantity: p.left != null ? p.left : p.stock, shipping: p.shipMode === 'free' || !Number(p.shipping) ? 'free' : p.shipping, category: p.section || '', cost: p.cost || '', status: p.hidden ? 'hidden' : 'live' }; })));
    }));
    r3.appendChild(btn('⬇ Export orders', 'ghost', function () {
      var cols = ['order', 'date', 'product', 'quantity', 'buyer', 'email', 'ship_to', 'paid', 'sold_for', 'fee', 'you_get', 'tracking'];
      save(slug + '-orders-' + day + '.csv', toCsv(cols, (D.orders || []).map(function (x) { return { order: x.n, date: new Date(x.at).toISOString().slice(0, 10), product: x.product, quantity: x.q, buyer: x.buyer, email: x.email || '', ship_to: x.ship || '', paid: x.paid ? 'yes' : 'no', sold_for: (x.gross / 100).toFixed(2), fee: (x.fee / 100).toFixed(2), you_get: (x.net / 100).toFixed(2), tracking: x.tracking || '' }; })));
    }));
    r3.appendChild(btn('⬇ Export customers', 'ghost', function () {
      msg.textContent = 'Getting your customers…';
      fetch('/api/market?do=customers&t=' + encodeURIComponent(o.tok) + (o.AS ? '&as=' + encodeURIComponent(o.AS) + '&ak=' + encodeURIComponent(o.AK) : ''), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (x) {
        if (x.error) { msg.textContent = x.error; return; }
        var by = {};
        var keyOf = function (e, n) { return e ? String(e).toLowerCase() : 'name:' + String(n || '').toLowerCase().trim(); };
        (x.customers || []).forEach(function (k) { by[keyOf(k.email, k.name)] = Object.assign({ orders: 0, spent: 0 }, k); });
        (D.orders || []).filter(function (r) { return r.paid && (r.email || r.buyer); }).forEach(function (r) {
          var e = keyOf(r.email, r.buyer), k = by[e] || (by[e] = { name: r.buyer || '', email: r.email ? String(r.email).toLowerCase() : '', orders: 0, spent: 0, notes: '' });
          if (!k.name) k.name = r.buyer || ''; if (!k.street1 && r.ship) k.ship_to = r.ship;
          k.orders++; k.spent += r.gross || 0; k.last = Math.max(k.last || 0, r.at || 0);
        });
        var list = Object.keys(by).map(function (e) { var k = by[e]; k.spent = (k.spent / 100).toFixed(2); k.last_order = k.last ? new Date(k.last).toISOString().slice(0, 10) : ''; return k; });
        save(slug + '-customers-' + day + '.csv', toCsv(CUSTOMER_COLS.concat(['ship_to', 'orders', 'spent', 'last_order']), list));
        msg.textContent = '✓ ' + list.length + ' customers exported.';
      }, function () { msg.textContent = 'Could not load. Try again.'; });
    }));
    c.appendChild(r3);
    c.appendChild(msg);
    pane.appendChild(c);
    return c;
  };
})();
