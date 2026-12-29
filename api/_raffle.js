// The year-end community-wallet raffle (back office > Raffle). One cash winner.
// Entries, at most 3 per person: a veefam.io account = 1; bought OR sold = 2; bought AND sold = 3.
// Only paid orders count (off-site "New order" ones included; cancelled ones are gone from sold/ already).
// Left out: the owner (and the owner's own shops), and anyone whose seller shop is not approved (paused/deactivated).
// Everything up to the cut-off counts: Dec 31, 11:59 PM Central.
const crypto = require('crypto');
const store = require('./_store');
const M = require('./_sellers');

const CUTOFF = Date.parse('2027-01-01T05:59:59Z'); // Dec 31 2026, 11:59:59 PM Central
const KEY = 'settings/raffle-2026.json';

async function build() {
  const { list } = await import('@vercel/blob');
  // Everyone with an account made before the cut-off.
  const people = {};
  let cur;
  do {
    const r = await list({ prefix: 'users/', limit: 1000, cursor: cur });
    await Promise.all((r.blobs || []).map(async (bl) => {
      if (bl.pathname.indexOf('users/code/') === 0 || bl.pathname.indexOf('users/terms/') === 0) return;
      const u = await store.read(bl.pathname).catch(() => null);
      if (!u || !u.email) return;
      const e = String(u.email).trim().toLowerCase();
      if ((u.at || 0) > CUTOFF) return;
      people[e] = { email: e, name: u.name || '', bought: 0, sold: 0 };
    }));
    cur = r.hasMore ? r.cursor : null;
  } while (cur);

  // Who is left out, and each shop's email.
  const owner = (process.env.OWNER_EMAIL || '').trim().toLowerCase();
  const out = {}; // email -> reason
  if (owner) out[owner] = 'the owner';
  const sellers = await M.all();
  const emailOfShop = {};
  sellers.forEach((s) => {
    const e = String(s.email || '').trim().toLowerCase();
    emailOfShop[s.slug] = e;
    if (M.isProtected(s.slug, s.email)) out[e] = 'the owner';
    else if (s.status !== 'approved') out[e] = 'seller shop ' + (s.status === 'paused' ? 'deactivated' : s.status);
  });

  // Paid orders up to the cut-off: who bought, who sold.
  (await M.ledger(null)).forEach((r) => {
    if (!r.paid || (r.at || 0) > CUTOFF) return;
    const b = String(r.email || '').trim().toLowerCase();
    if (b && people[b]) people[b].bought++;
    const se = emailOfShop[r.seller];
    if (se && people[se]) people[se].sold++;
  });

  const rows = [], left = [];
  Object.keys(people).sort().forEach((e) => {
    const p = people[e];
    if (out[e]) { left.push({ email: e, name: p.name, why: out[e] }); return; }
    p.entries = p.bought && p.sold ? 3 : (p.bought || p.sold ? 2 : 1);
    p.why = 'Account' + (p.bought ? ' · bought x' + p.bought : '') + (p.sold ? ' · sold x' + p.sold : '');
    rows.push(p);
  });
  rows.sort((a, b) => b.entries - a.entries || a.email.localeCompare(b.email));
  return { rows, left, total: rows.reduce((t, p) => t + p.entries, 0) };
}

async function entries() {
  const b = await build();
  const saved = await store.read(KEY).catch(() => null);
  return { rows: b.rows, left: b.left, total: b.total, people: b.rows.length, cutoff: CUTOFF, winner: (saved && saved.winner) || null, drawnAt: (saved && saved.at) || 0 };
}

// One weighted pick: someone with 3 entries has 3 times the chance of someone with 1.
async function draw(again) {
  const saved = await store.read(KEY).catch(() => null);
  if (saved && saved.winner && !again) return { ok: true, already: true, winner: saved.winner, at: saved.at, total: saved.total, people: saved.people };
  const b = await build();
  if (!b.rows.length) return { error: 'Nobody is in the raffle yet.' };
  let n = crypto.randomInt(b.total);
  let winner = b.rows[0];
  for (const p of b.rows) { n -= p.entries; if (n < 0) { winner = p; break; } }
  const rec = { at: Date.now(), winner: { email: winner.email, name: winner.name, entries: winner.entries, why: winner.why }, total: b.total, people: b.rows.length, cutoff: CUTOFF,
    list: b.rows.map((p) => ({ email: p.email, entries: p.entries })), left: b.left, redraw: !!(saved && saved.winner), history: ((saved && saved.history) || []).concat(saved && saved.winner ? [{ at: saved.at, winner: saved.winner }] : []) };
  await store.write(KEY, rec);
  return { ok: true, winner: rec.winner, at: rec.at, total: rec.total, people: rec.people };
}

module.exports = { entries, draw, CUTOFF };
