// Listing assistant: a seller lets one separate account (a helper, or an AI agent that can sign in and fill in
// forms) make draft listings for their shop. Normal pages only (public/assist.html and Seller Hub > Settings);
// the routes sit in api/market.js under do=assist* (the seller) and do=asst-* (the assistant).
//
//   assist/<slug>.json            { email, canPublish, at }        the invite; deleting it revokes at once
//   assist/by/<hash(email)>.json  { slug }                          which shop an assistant account helps
//   assist/n/<slug>/<nonce>.json  { id }                            a repeated "create draft" click gets the same draft
//   assist/log/<slug>.json        { list: [...] }                   who published what and when (newest first)
//   lock/<id>.json                { on }                            draft photos are private (api/photo.js)
//
// A draft is the shop's own listing file (market/<slug>/<id>.json) with asstDraft, draftBy, ver, hidden: true, so
// it never shows in the market, search or checkout. The assistant can change only its own drafts, never a live
// listing, and sees nothing else of the shop: no orders, payouts, buyers or settings.
//
// Publishing needs the seller's separate "can publish" permission and the draft version the assistant showed the
// seller (any change since bumps the version, so an old "yes" cannot publish newer content). A repeat click returns
// the same listing. The log records that the assistant said the seller approved by text: VeeFam does not check that.
const store = require('./_store');
const M = require('./_sellers');
const { sign } = require('./_lib');

const norm = (e) => String(e || '').trim().toLowerCase();
const okEmail = (e) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e);
const recKey = (slug) => 'assist/' + slug + '.json';
const byKey = (email) => 'assist/by/' + M.hashOf(norm(email)) + '.json';
const logKey = (slug) => 'assist/log/' + slug + '.json';
// Fields an assistant may set on a draft. Cost, auctions, party pricing, reserves and Blind Box stay with the seller.
const FIELDS = ['name', 'desc', 'price', 'stock', 'section', 'sale', 'shipMode', 'shipping', 'returns', 'pkgPreset', 'pkgOz', 'pkgL', 'pkgW', 'pkgH'];

// A photo address only the assistant (for 2 hours) can open while the piece is a draft.
const photoKey = (id) => encodeURIComponent(sign({ k: 'bph', id: id, x: Date.now() + 2 * 3600000 }));
const photos = (p) => (p.photo ? ['/api/photo?id=' + p.id + '&v=' + p.photo + '&k=' + photoKey(p.id)] : [])
  .concat((p.more || []).map((m) => '/api/photo?id=' + p.id + '-' + m + '&k=' + photoKey(p.id)));
const isDraft = (p) => !!(p && p.asstDraft && p.hidden && !p.pubAt);

// ---- The seller ----
async function forSeller(seller) {
  const rec = await store.read(recKey(seller.slug));
  const log = (await store.read(logKey(seller.slug))) || { list: [] };
  return { assistant: rec ? { email: rec.email, canPublish: !!rec.canPublish, at: rec.at } : null, log: log.list.slice(0, 50) };
}
async function invite(seller, f) {
  const email = norm(f.email);
  if (!okEmail(email)) return { error: 'Type the assistant account’s email.' };
  if (email === norm(seller.email)) return { error: 'Use a separate account for the assistant, not your own.' };
  const other = await store.read(byKey(email));
  if (other && other.slug !== seller.slug && (await store.read(recKey(other.slug)))) return { error: 'That account already helps another shop.' };
  const was = await store.read(recKey(seller.slug));
  if (was && norm(was.email) !== email) await store.write(byKey(was.email), { slug: '' });
  const rec = { email: email, canPublish: !!f.canPublish && f.canPublish !== 'false', at: was && norm(was.email) === email ? was.at : Date.now() };
  await store.write(recKey(seller.slug), rec);
  await store.write(byKey(email), { slug: seller.slug });
  return { ok: true, assistant: rec, isNew: !was || norm(was.email) !== email };
}
async function revoke(seller) {
  const was = await store.read(recKey(seller.slug));
  if (!was) return { ok: true };
  const { del } = await import('@vercel/blob');
  await del(recKey(seller.slug)).catch(() => null);
  await store.write(byKey(was.email), { slug: '' });
  return { ok: true };
}

// ---- The assistant ----
// Which shop this account may help, checked on every request, so a revoke or a paused shop stops it at once.
async function shopFor(me) {
  const ix = await store.read(byKey(me));
  if (!ix || !ix.slug) return null;
  const rec = await store.read(recKey(ix.slug));
  if (!rec || norm(rec.email) !== norm(me)) return null;
  const seller = await M.bySlug(ix.slug);
  if (!seller || seller.status !== 'approved') return null;
  return { seller: seller, rec: rec };
}
const view = (p) => ({ id: p.id, ver: p.ver || 1, name: p.name, desc: p.desc || '', price: p.price, salePct: p.salePct || 0, stock: p.stock,
  section: p.section || '', shipMode: p.shipMode, shipping: p.shipping, returns: p.returns || 'no', pkg: p.pkg, photos: photos(p),
  live: !isDraft(p), pubAt: p.pubAt || 0, pubVer: p.pubVer || 0 });
async function home(me) {
  const c = await shopFor(me);
  if (!c) return { shop: null };
  const mine = (await M.listings()).filter((p) => p.seller === c.seller.slug && p.draftBy === norm(me) && (isDraft(p) || p.pubAt));
  return { shop: { slug: c.seller.slug, name: c.seller.name }, canPublish: !!c.rec.canPublish, sections: M.SECTIONS,
    drafts: mine.sort((a, b) => (b.updated || 0) - (a.updated || 0)).map(view) };
}
// The assistant's own draft, still a draft; anything else (a live listing, another account's draft) is refused.
async function ownDraft(c, me, id) {
  if (!M.isSellerPid(id)) return null;
  const p = await store.read('market/' + c.seller.slug + '/' + id + '.json');
  return p && p.seller === c.seller.slug && p.draftBy === norm(me) && isDraft(p) ? p : null;
}
async function save(me, b) {
  const c = await shopFor(me);
  if (!c) return { status: 403, error: 'This account is not a listing assistant for any shop right now.' };
  const f = {}; FIELDS.forEach((k) => { if (b[k] !== undefined) f[k] = b[k]; });
  f.hidden = true;
  let was = null;
  if (b.id) {
    was = await ownDraft(c, me, String(b.id));
    if (!was) return { status: 403, error: 'You can only change your own drafts that are not live yet.' };
    f.id = was.id;
  } else {
    // A repeated "create" (double tap, retry) with the same nonce returns the draft already made.
    const nonce = String(b.nonce || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
    if (nonce.length < 8) return { status: 400, error: 'Missing request id. Reload the page and try again.' };
    const seen = await store.read('assist/n/' + c.seller.slug + '/' + nonce + '.json');
    if (seen && seen.id) { const p0 = await ownDraft(c, me, seen.id); if (p0) return { draft: view(p0), repeat: true }; }
  }
  const r = await M.saveListing(c.seller, f);
  if (r.error) return { status: 400, error: r.error };
  const id = r.listing.id;
  if (!b.id) await store.write('assist/n/' + c.seller.slug + '/' + String(b.nonce).replace(/[^A-Za-z0-9]/g, '').slice(0, 40) + '.json', { id: id });
  await store.write('lock/' + id + '.json', { on: true });
  const p = await M.setListing(c.seller, id, { hidden: true, asstDraft: true, draftBy: norm(me), lockPh: true, ver: was ? Math.max(r.listing.ver || 0, (was.ver || 1) + 1) : 1 });
  return { draft: view(p) };
}
// A photo for the assistant's own draft: the main photo, or one more (up to 8 in all). Any change bumps the version.
async function photo(me, b) {
  const c = await shopFor(me);
  if (!c) return { status: 403, error: 'This account is not a listing assistant for any shop right now.' };
  const p = await ownDraft(c, me, String(b.id || ''));
  if (!p) return { status: 403, error: 'You can only add photos to your own drafts that are not live yet.' };
  const buf = Buffer.from(String(b.data || '').replace(/^data:image\/jpeg;base64,/, ''), 'base64');
  if (buf.length < 1000 || buf.length > 1500000 || buf[0] !== 0xFF || buf[1] !== 0xD8) return { status: 400, error: 'That photo could not be used. Try another one.' };
  const { put } = await import('@vercel/blob');
  const extra = !!b.extra && b.extra !== 'false' && p.photo;
  const fields = { ver: (p.ver || 1) + 1 };
  if (extra) {
    const more = (p.more || []).slice(); if (more.length >= 7) return { status: 400, error: 'Up to 8 photos per piece.' };
    const k = Date.now().toString(36).slice(-6); await put('photos/' + p.id + '-' + k + '.jpg', buf, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'image/jpeg' });
    more.push(k); fields.more = more;
  } else {
    await put('photos/' + p.id + '.jpg', buf, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: 'image/jpeg' });
    fields.photo = Date.now();
  }
  return { draft: view(await M.setListing(c.seller, p.id, fields)) };
}
async function discard(me, b) {
  const c = await shopFor(me);
  if (!c) return { status: 403, error: 'This account is not a listing assistant for any shop right now.' };
  const p = await ownDraft(c, me, String(b.id || ''));
  if (!p) return { status: 403, error: 'You can only delete your own drafts that are not live yet.' };
  return { ok: await M.removeListing(c.seller, p.id) };
}
// Publish the exact version the seller said yes to. Needs the separate publish permission.
async function publish(me, b) {
  const c = await shopFor(me);
  if (!c) return { status: 403, error: 'This account is not a listing assistant for any shop right now.' };
  if (!c.rec.canPublish) return { status: 403, error: 'The seller has not allowed this account to publish. Ask them to switch on “Can publish” in Seller Hub, or let them publish it.' };
  const id = String(b.id || ''), ver = Math.floor(Number(b.ver));
  if (!M.isSellerPid(id)) return { status: 404, error: 'That draft was not found.' };
  const p = await store.read('market/' + c.seller.slug + '/' + id + '.json');
  if (!p || p.seller !== c.seller.slug || p.draftBy !== norm(me)) return { status: 404, error: 'That draft was not found.' };
  // Already published at this version (a repeat click): the same listing, nothing new.
  if (p.pubAt && p.pubVer === ver) return { ok: true, repeat: true, id: p.id, url: '/piece.html?id=' + p.id };
  if (!isDraft(p)) return { status: 409, error: 'This piece is no longer a draft, so it cannot be published from here.' };
  if (ver !== (p.ver || 1)) return { status: 409, error: 'The draft changed since that version (it is now version ' + (p.ver || 1) + '). Show the seller the new version and ask again.', ver: p.ver || 1 };
  if (!p.photo) return { status: 400, error: 'Add a photo first.' };
  if (!(Number(p.stock) > 0)) return { status: 400, error: 'Set how many are for sale first.' };
  const at = Date.now();
  await store.write('lock/' + id + '.json', { on: false });
  const live = await M.setListing(c.seller, id, { hidden: false, asstDraft: false, lockPh: false, pubAt: at, pubVer: ver, pubBy: norm(me), created: at, bumped: at });
  // One log line per piece and version, so a repeat cannot add a second one.
  const L = (await store.read(logKey(c.seller.slug))) || { list: [] };
  if (!L.list.some((x) => x.id === id && x.ver === ver)) {
    L.list.unshift({ at: at, by: norm(me), id: id, ver: ver, name: live.name, price: live.price, salePct: live.salePct || 0, stock: live.stock,
      approval: 'Assistant reported the seller said yes by text (not verified by VeeFam)' });
    L.list = L.list.slice(0, 500);
    await store.write(logKey(c.seller.slug), L);
  }
  console.log('ASSIST_PUBLISH', c.seller.slug, id, 'v' + ver, M.hashOf(me));
  return { ok: true, id: id, url: '/piece.html?id=' + id };
}

module.exports = { forSeller, invite, revoke, shopFor, home, save, photo, discard, publish, isDraft, FIELDS };
