// Seller Hub > Settings > "Shop picture & savings banner": the round picture on the shop page and a short
// line next to the shop's tabs (e.g. "Save 30% OFF!! Use code LLOPVEE30"). Both show on /shop.html.
(function () {
  var mk = function (tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
  var shrink = function (file) { return new Promise(function (ok, bad) { var img = new Image(), url = URL.createObjectURL(file); img.onload = function () { var side = Math.min(img.width, img.height), c = document.createElement('canvas'); c.width = c.height = Math.min(600, side); var x = (img.width - side) / 2, y = (img.height - side) / 2; var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, x, y, side, side, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.88)); }; img.onerror = function () { bad(new Error('x')); }; img.src = url; }); };
  window.V2VShopLook = function (pane, o) {
    var s = o.D.seller || {}, call = function (b) { return JF.api('/api/market', Object.assign({ t: o.tok, as: o.AS, ak: o.AK }, b)); };
    var c = mk('section', null, 'card'); c.style.gap = '12px';
    c.appendChild(mk('h2', '🖼 Shop picture & savings banner'));
    c.appendChild(mk('div', 'Both show at the top of your shop page. Use a logo or a photo; it\u2019s cropped to a circle.', 'small dim'));
    var row = mk('div'); row.style.cssText = 'display:flex;gap:14px;align-items:center;flex-wrap:wrap';
    var av = mk('div'); av.style.cssText = 'width:88px;height:88px;border-radius:50%;border:2px solid #C9A45C;background:#0F1A15 center/cover no-repeat;display:flex;align-items:center;justify-content:center;font-weight:800;color:#C9A45C';
    var setAv = function (u) { av.style.backgroundImage = u ? 'url("' + u + '")' : ''; av.textContent = u ? '' : (s.name || '?').slice(0, 1).toUpperCase(); };
    setAv(s.pic ? o.picId : '');
    var inp = mk('input'); inp.type = 'file'; inp.accept = 'image/*'; inp.style.display = 'none';
    var pick = mk('button', s.pic ? 'Change picture' : 'Add a picture', 'solid'); pick.type = 'button'; pick.addEventListener('click', function () { inp.click(); });
    var rm = mk('button', 'Remove', 'ghost'); rm.type = 'button'; rm.hidden = !s.pic;
    var msg = mk('div', '', 'small'); msg.setAttribute('role', 'status');
    row.appendChild(av); row.appendChild(pick); row.appendChild(rm); row.appendChild(inp);
    c.appendChild(row);
    inp.addEventListener('change', function () {
      var f = inp.files && inp.files[0]; if (!f) return; msg.textContent = 'Uploading…';
      shrink(f).then(function (data) { return call({ do: 'shop-pic', data: data }); }).then(function (x) { inp.value = ''; if (x.error) { msg.textContent = x.error; return; } setAv(x.pic); s.pic = 1; pick.textContent = 'Change picture'; rm.hidden = false; msg.textContent = '✓ Picture saved. It\u2019s on your shop page now.'; }, function () { msg.textContent = 'That file could not be read. Try a JPG or PNG.'; });
    });
    rm.addEventListener('click', function () { call({ do: 'shop-pic', remove: true }).then(function (x) { if (x.error) { msg.textContent = x.error; return; } setAv(''); s.pic = 0; rm.hidden = true; pick.textContent = 'Add a picture'; msg.textContent = 'Picture removed.'; }); });
    var bn = mk('input'); bn.maxLength = 120; bn.value = s.banner || ''; bn.placeholder = 'e.g. Save 30% OFF!! Use code LLOPVEE30'; bn.style.width = '100%';
    var lb = mk('label', 'Savings banner (optional, up to 120 characters)'); lb.style.cssText = 'display:flex;flex-direction:column;gap:6px;font-size:14px'; lb.appendChild(bn);
    c.appendChild(lb);
    c.appendChild(mk('div', 'Tip: make your promo codes under Marketing, then mention the code here. Leave it empty to hide the banner.', 'small dim'));
    var sv = mk('button', 'Save banner', 'solid'); sv.type = 'button'; sv.style.alignSelf = 'flex-start';
    sv.addEventListener('click', function () { sv.disabled = true; call({ do: 'profile', banner: bn.value }).then(function (x) { sv.disabled = false; msg.textContent = x.error || (bn.value.trim() ? '✓ Banner saved. It\u2019s on your shop page now.' : 'Banner removed.'); s.banner = bn.value.trim(); }); });
    c.appendChild(sv); c.appendChild(msg);
    var link = mk('a', 'See my shop page →'); link.href = '/shop.html?s=' + encodeURIComponent(s.slug || ''); link.target = '_blank'; link.className = 'small'; c.appendChild(link);
    pane.appendChild(c);
  };
})();
