// Tests for the listing assistant (api/_assist.js and its routes in api/market.js).
// Runs the real /api/market handler against an in-memory stand-in for Vercel Blob storage: no network, no real data.
//
//   node test/assist.test.js
//
// It copies api/ into a temporary folder next to a fake @vercel/blob, so nothing in the repo is changed.
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'veefam-assist-'));
fs.cpSync(path.join(ROOT, 'api'), path.join(TMP, 'api'), { recursive: true });
const BLOB = path.join(TMP, 'node_modules', '@vercel', 'blob');
fs.mkdirSync(BLOB, { recursive: true });
fs.writeFileSync(path.join(BLOB, 'package.json'), JSON.stringify({ name: '@vercel/blob', main: 'index.js' }));
// The fake storage: put/get/list/del over a Map shared through globalThis.
fs.writeFileSync(path.join(BLOB, 'index.js'), `
const M = globalThis.__blobs || (globalThis.__blobs = new Map());
exports.put = async (p, data) => { M.set(p, { buf: Buffer.isBuffer(data) ? data : Buffer.from(String(data)), at: new Date() }); return { pathname: p }; };
exports.get = async (p) => { const x = M.get(p); return x ? { statusCode: 200, stream: new Response(x.buf).body } : null; };
exports.list = async (o) => ({ blobs: [...M.keys()].filter((k) => k.startsWith((o && o.prefix) || '')).map((k) => ({ pathname: k, uploadedAt: M.get(k).at })), hasMore: false });
exports.del = async (p) => { [].concat(p).forEach((k) => M.delete(k)); };
`);
for (const dep of ['pdf-lib', '@vercel/og']) { try { require.resolve(dep, { paths: [ROOT] }); } catch (e) { /* not needed for these routes */ } }

process.env.BLOB_READ_WRITE_TOKEN = 'test';
process.env.INVOICE_SECRET = 'test-secret-for-assistant-tests';
delete process.env.RESEND_API_KEY;
const blobs = globalThis.__blobs || (globalThis.__blobs = new Map());

const api = path.join(TMP, 'api');
const lib = require(path.join(api, '_lib'));
const U = require(path.join(api, '_users'));
U.hasAgreed = async () => true; // everyone in the test has signed the Terms
const S = require(path.join(api, '_sellers'));
const handler = require(path.join(api, 'market'));
const photoRoute = require(path.join(api, 'photo'));

const tok = (email) => lib.sign({ a: 1, e: email, x: Math.floor(Date.now() / 1000) + 3600 });
const SELLER = 'seller@example.com', ASST = 'helper@example.com', OTHER = 'stranger@example.com', SELLER2 = 'other-seller@example.com';
const JPEG = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.alloc(2000, 7)]).toString('base64');

function call(method, who, params) {
  return new Promise((resolve) => {
    const body = Object.assign({ t: who ? tok(who) : '' }, params);
    const req = { method: method, headers: { host: 'localhost:3000' }, query: method === 'GET' ? body : { do: params.do }, body: method === 'POST' ? body : {} };
    let code = 200; const headers = {};
    const res = {
      status(c) { code = c; return res; }, setHeader(k, v) { headers[k.toLowerCase()] = v; }, getHeader(k) { return headers[k.toLowerCase()]; },
      json(o) { resolve({ code: code, body: o }); }, send(o) { resolve({ code: code, body: o }); }, end() { resolve({ code: code, body: null, headers: headers }); }
    };
    handler(req, res);
  });
}
const GET = (who, p) => call('GET', who, p);
const POST = (who, p) => call('POST', who, p);
function photo(query) {
  return new Promise((resolve) => {
    let code = 200; const headers = {};
    const res = { status(c) { code = c; return res; }, setHeader(k, v) { headers[k.toLowerCase()] = v; }, getHeader(k) { return headers[k.toLowerCase()]; }, send() { resolve({ code: code, headers: headers }); }, end() { resolve({ code: this.statusCode || code, headers: headers }); } };
    photoRoute({ query: query }, res);
  });
}
const listingFiles = (slug) => [...blobs.keys()].filter((k) => k.startsWith('market/' + slug + '/'));
const draftBase = { name: 'VeeFriends Comic 23 Lava', price: '50', stock: '1', shipMode: 'free', desc: 'Sealed.' };

async function seed() {
  for (const [slug, email, name] of [['shop1', SELLER, 'Shop One'], ['shop2', SELLER2, 'Shop Two']]) {
    await S.save({ slug: slug, email: email, name: name, status: 'approved', at: Date.now() });
    const { put } = require(BLOB);
    await put('sellers/e/' + S.hashOf(email) + '.json', JSON.stringify({ slug: slug }));
  }
  // A live listing of shop1's own, made by the seller.
  const r = await S.saveListing(await S.bySlug('shop1'), { name: 'Seller own piece', price: '20', stock: '2', shipMode: 'free' });
  return r.listing.id;
}

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
let liveId, draft;

test('an account with no invite sees no shop and cannot make drafts', async () => {
  const h = await GET(ASST, { do: 'asst-home' });
  assert.strictEqual(h.body.shop, null);
  const s = await POST(ASST, Object.assign({ do: 'asst-save', nonce: 'aaaaaaaaaaaa' }, draftBase));
  assert.strictEqual(s.code, 403);
});
test('the seller cannot invite their own account', async () => {
  const r = await POST(SELLER, { do: 'assist-set', email: SELLER, canPublish: false });
  assert.strictEqual(r.code, 400);
});
test('the seller invites an assistant without publish permission', async () => {
  const r = await POST(SELLER, { do: 'assist-set', email: ASST, canPublish: false });
  assert.strictEqual(r.code, 200);
  assert.strictEqual(r.body.assistant.email, ASST);
  assert.strictEqual(r.body.assistant.canPublish, false);
  const h = await GET(ASST, { do: 'asst-home' });
  assert.strictEqual(h.body.shop.slug, 'shop1');
  assert.strictEqual(h.body.canPublish, false);
});
test('another shop cannot take an assistant that already helps a shop', async () => {
  const r = await POST(SELLER2, { do: 'assist-set', email: ASST, canPublish: true });
  assert.strictEqual(r.code, 400);
});
test('creating a draft twice with the same request id makes one draft', async () => {
  const before = listingFiles('shop1').length;
  const a = await POST(ASST, Object.assign({ do: 'asst-save', nonce: 'nonce-one-1234' }, draftBase));
  const b = await POST(ASST, Object.assign({ do: 'asst-save', nonce: 'nonce-one-1234' }, draftBase));
  assert.strictEqual(a.code, 200); assert.strictEqual(b.code, 200);
  assert.strictEqual(a.body.draft.id, b.body.draft.id);
  assert.strictEqual(listingFiles('shop1').length, before + 1);
  draft = a.body.draft; assert.strictEqual(draft.ver, 1);
});
test('a draft stays private: not in the shop, not on its page, photo locked', async () => {
  const p = await POST(ASST, { do: 'asst-photo', id: draft.id, data: JPEG });
  assert.strictEqual(p.code, 200); draft = p.body.draft; assert.strictEqual(draft.ver, 2);
  const shop = await GET(null, { do: 'shop' });
  assert.ok(!JSON.stringify(shop.body).includes(draft.id), 'draft must not be in the public shop');
  const item = await GET(null, { do: 'item', id: draft.id });
  assert.strictEqual(item.code, 404);
  const pub = await photo({ id: draft.id });
  assert.strictEqual(pub.headers.location, '/blindbox.svg', 'photo without a key must not show');
  const k = new URL('http://x' + draft.photos[0]).searchParams;
  const ok = await photo({ id: draft.id, v: k.get('v'), k: k.get('k') });
  assert.strictEqual(ok.code, 200);
});
test('the assistant cannot touch other listings, orders, payouts or settings', async () => {
  const e = await POST(ASST, { do: 'asst-save', id: liveId, name: 'Hijack', price: '1', stock: '1', shipMode: 'free' });
  assert.strictEqual(e.code, 403);
  const ph = await POST(ASST, { do: 'asst-photo', id: liveId, data: JPEG });
  assert.strictEqual(ph.code, 403);
  const me = await GET(ASST, { do: 'me' });
  assert.strictEqual(me.body.seller, null, 'the assistant has no seller view');
  for (const d of ['listing', 'remove', 'profile', 'assist-set', 'assist-revoke']) {
    const r = await POST(ASST, { do: d, id: liveId, name: 'x', price: '1', stock: '1', email: OTHER });
    assert.ok(r.code === 403 || r.code === 400, d + ' must be refused (got ' + r.code + ')');
  }
  const own = await S.bySlug('shop1'); const live = (await S.listings()).filter((p) => p.id === liveId)[0];
  assert.strictEqual(live.name, 'Seller own piece'); assert.ok(own);
});
test('an assistant without publish permission cannot publish', async () => {
  const r = await POST(ASST, { do: 'asst-publish', id: draft.id, ver: draft.ver });
  assert.strictEqual(r.code, 403);
  const p = (await S.listings()).filter((x) => x.id === draft.id)[0];
  assert.strictEqual(p.hidden, true);
});
test('with permission, an old version cannot publish newer content', async () => {
  await POST(SELLER, { do: 'assist-set', email: ASST, canPublish: true });
  const changed = await POST(ASST, Object.assign({ do: 'asst-save', id: draft.id }, draftBase, { price: '45' }));
  assert.strictEqual(changed.body.draft.ver, 3);
  const r = await POST(ASST, { do: 'asst-publish', id: draft.id, ver: 2 });
  assert.strictEqual(r.code, 409);
  assert.strictEqual(r.body.ver, 3);
  draft = changed.body.draft;
});
test('a change by the seller in Seller Hub also makes a new version', async () => {
  const before = (await S.listings()).filter((x) => x.id === draft.id)[0].ver;
  await POST(SELLER, Object.assign({ do: 'listing', id: draft.id, hidden: true }, draftBase, { price: '44' }));
  const after = (await S.listings()).filter((x) => x.id === draft.id)[0];
  assert.strictEqual(after.ver, before + 1);
  const r = await POST(ASST, { do: 'asst-publish', id: draft.id, ver: before });
  assert.strictEqual(r.code, 409, 'the old version cannot publish the seller-edited draft');
  const back = await POST(ASST, Object.assign({ do: 'asst-save', id: draft.id }, draftBase, { price: '45' }));
  draft = back.body.draft; assert.strictEqual(draft.ver, after.ver + 1);
});
test('publishing the right version goes live once; repeats return the same listing', async () => {
  const before = listingFiles('shop1').length;
  const [a, b] = await Promise.all([POST(ASST, { do: 'asst-publish', id: draft.id, ver: draft.ver }), POST(ASST, { do: 'asst-publish', id: draft.id, ver: draft.ver })]);
  const c = await POST(ASST, { do: 'asst-publish', id: draft.id, ver: draft.ver });
  [a, b, c].forEach((r) => { assert.strictEqual(r.code, 200, JSON.stringify(r.body)); assert.strictEqual(r.body.id, draft.id); });
  assert.strictEqual(c.body.repeat, true);
  assert.strictEqual(listingFiles('shop1').length, before, 'no new listing files');
  const p = (await S.listings()).filter((x) => x.id === draft.id)[0];
  assert.strictEqual(p.hidden, false); assert.strictEqual(p.price, 45); assert.strictEqual(p.pubVer, draft.ver); assert.strictEqual(p.pubBy, ASST);
  // The public shop list (api/market.js shopItems) is cached for 15 seconds, so check its source.
  assert.ok((await S.products()).some((x) => x.id === draft.id), 'the published piece is in the shop');
  const pub = await photo({ id: draft.id, v: '1' });
  assert.notStrictEqual(pub.headers.location, '/blindbox.svg', 'a live piece shows its photo');
  const log = await GET(SELLER, { do: 'assist' });
  const lines = log.body.log.filter((x) => x.id === draft.id);
  assert.strictEqual(lines.length, 1, 'one log line');
  assert.strictEqual(lines[0].by, ASST); assert.strictEqual(lines[0].ver, draft.ver);
  assert.ok(/not verified/.test(lines[0].approval), 'the log does not claim the approval was verified');
});
test('a published piece cannot be edited or re-published by the assistant', async () => {
  const e = await POST(ASST, Object.assign({ do: 'asst-save', id: draft.id }, draftBase, { price: '1' }));
  assert.strictEqual(e.code, 403);
  const p = await POST(ASST, { do: 'asst-publish', id: draft.id, ver: draft.ver + 1 });
  assert.strictEqual(p.code, 409);
});
test('revoking stops a signed-in assistant on its next click', async () => {
  const d2 = await POST(ASST, Object.assign({ do: 'asst-save', nonce: 'nonce-two-5678' }, draftBase));
  assert.strictEqual(d2.code, 200);
  const sameToken = tok(ASST);
  await POST(SELLER, { do: 'assist-revoke' });
  const call2 = (p) => new Promise((resolve) => { const req = { method: 'POST', headers: { host: 'x' }, query: { do: p.do }, body: Object.assign({ t: sameToken }, p) }; let code = 200; const res = { status(c) { code = c; return res; }, setHeader() {}, getHeader() {}, json(o) { resolve({ code: code, body: o }); } }; handler(req, res); });
  assert.strictEqual((await call2({ do: 'asst-save', id: d2.body.draft.id, name: 'x', price: '9', stock: '1', shipMode: 'free' })).code, 403);
  assert.strictEqual((await call2({ do: 'asst-photo', id: d2.body.draft.id, data: JPEG })).code, 403);
  assert.strictEqual((await call2({ do: 'asst-publish', id: d2.body.draft.id, ver: 1 })).code, 403);
  const h = await GET(ASST, { do: 'asst-home' });
  assert.strictEqual(h.body.shop, null);
  const still = (await S.listings()).filter((x) => x.id === d2.body.draft.id)[0];
  assert.strictEqual(still.hidden, true, 'the draft stays private');
});
test('after revoking, another shop can invite that account', async () => {
  const r = await POST(SELLER2, { do: 'assist-set', email: ASST, canPublish: false });
  assert.strictEqual(r.code, 200);
  const h = await GET(ASST, { do: 'asst-home' });
  assert.strictEqual(h.body.shop.slug, 'shop2');
  assert.strictEqual(h.body.drafts.length, 0, 'it sees nothing from shop1');
});

(async () => {
  liveId = await seed();
  let fail = 0;
  for (const [name, fn] of tests) {
    try { await fn(); console.log('  ✓ ' + name); }
    catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + (e && e.message)); }
  }
  console.log(fail ? '\n' + fail + ' failed' : '\nAll ' + tests.length + ' passed');
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(fail ? 1 : 0);
})();
