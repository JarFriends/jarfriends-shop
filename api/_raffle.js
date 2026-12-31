// The monthly community-wallet raffle, run by the owner from the JarFriends shop's Seller Hub. One cash winner a month.
// Entries, at most 3 per person: a veefam.io account = 1; bought OR sold = 2; bought AND sold = 3.
// Only paid orders count (off-site "New order" ones included; cancelled ones are gone from sold/ already).
// Left out: the owner (and the owner's own shops), and anyone whose seller shop is not approved (paused/deactivated).
// Accounts made by the end of the month; buying and selling at any time on the site up to then (Central time).
const crypto = require('crypto');
const store = require('./_store');
const M = require('./_sellers');

// Midnight Central at the start of a month ('2026-12'), as a timestamp. Central is UTC-6 in winter, UTC-5 in summer.
const startOf = (ym) => { const [y, m] = ym.split('-').map(Number); const guess = Date.UTC(y, m - 1, 1, 6); const off = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Chicago', hour: 'numeric', hour12: false }).format(new Date(guess)); return guess - (Number(off) % 24) * 3600000; };
const nextYm = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 12 ? (y + 1) + '-01' : y + '-' + String(m + 1).padStart(2, '0'); };
const thisYm = () => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit' }).format(new Date()); return p.slice(0, 7); };
const okYm = (ym) => (/^20\d\d-(0[1-9]|1[0-2])$/.test(String(ym || '')) ? String(ym) : thisYm());
const KEY = (ym) => 'settings/raffle-' + ym + '.json';

async function build(ym) {
  const FROM = startOf(ym), CUTOFF = startOf(nextYm(ym)) - 1;
  const { list } = await import('@vercel/blob');
  // Everyone with an account made before the cut-off.
  const people = {};
  let cur, unconfirmed = 0;
  do {
    const r = await list({ prefix: 'users/', limit: 1000, cursor: cur });
    await Promise.all((r.blobs || []).map(async (bl) => {
      if (bl.pathname.indexOf('users/code/') === 0 || bl.pathname.indexOf('users/terms/') === 0) return;
      const u = await store.read(bl.pathname).catch(() => null);
      if (!u || !u.email) return;
      const e = String(u.email).trim().toLowerCase();
      if ((u.at || 0) > CUTOFF) return;
      // Only confirmed accounts (email code, Google, or a password that was confirmed). Sign-ups never confirmed are mostly bots.
      if (!u.verified && !u.pwOk) { unconfirmed++; return; }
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
    if (!r.paid || (r.at || 0) > CUTOFF) return; // any time on the site, up to the month's end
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
  return { rows, left, unconfirmed, total: rows.reduce((t, p) => t + p.entries, 0) };
}

async function entries(ym0) {
  const ym = okYm(ym0), b = await build(ym);
  const saved = await store.read(KEY(ym)).catch(() => null);
  return { month: ym, rows: b.rows, left: b.left, unconfirmed: b.unconfirmed, total: b.total, people: b.rows.length, cutoff: startOf(nextYm(ym)) - 1, winner: (saved && saved.winner) || null, drawnAt: (saved && saved.at) || 0 };
}

// One weighted pick: someone with 3 entries has 3 times the chance of someone with 1.
async function draw(ym0, again) {
  const ym = okYm(ym0), CUTOFF = startOf(nextYm(ym)) - 1;
  const saved = await store.read(KEY(ym)).catch(() => null);
  if (saved && saved.winner && !again) return { ok: true, already: true, winner: saved.winner, at: saved.at, total: saved.total, people: saved.people };
  const b = await build(ym);
  if (!b.rows.length) return { error: 'Nobody is in the raffle yet.' };
  let n = crypto.randomInt(b.total);
  let winner = b.rows[0];
  for (const p of b.rows) { n -= p.entries; if (n < 0) { winner = p; break; } }
  const rec = { at: Date.now(), winner: { email: winner.email, name: winner.name, entries: winner.entries, why: winner.why }, total: b.total, people: b.rows.length, cutoff: CUTOFF,
    list: b.rows.map((p) => ({ email: p.email, entries: p.entries })), left: b.left, redraw: !!(saved && saved.winner), history: ((saved && saved.history) || []).concat(saved && saved.winner ? [{ at: saved.at, winner: saved.winner }] : []) };
  rec.month = ym;
  await store.write(KEY(ym), rec);
  return { ok: true, winner: rec.winner, at: rec.at, total: rec.total, people: rec.people };
}

// Clear a month's saved winner (it stays in the history), so the month can be drawn fresh.
async function reset(ym0) {
  const ym = okYm(ym0), saved = await store.read(KEY(ym)).catch(() => null);
  if (!saved || !saved.winner) return { ok: true };
  await store.write(KEY(ym), { month: ym, winner: null, history: (saved.history || []).concat([{ at: saved.at, winner: saved.winner, reset: Date.now() }]) });
  return { ok: true };
}

module.exports = { entries, draw, reset, thisYm, startOf };
