// A shop's private customer list: customers/<slug>.json { list: [{ email, name, phone, street1, street2, city, state, zip, country, notes }] }.
// Filled by the CSV import and by every ＋ New order. Same person = same email, or (no email) same name and street.
const store = require('./_store');
const keyOf = (c) => (c.email ? c.email : 'n:' + String(c.name || '').toLowerCase().trim() + '|' + String(c.street1 || '').toLowerCase().trim());
async function add(slug, c) {
  const k0 = keyOf(c); if (!c.name && !c.email) return;
  const key = 'customers/' + slug + '.json', cur = (await store.read(key)) || { list: [] };
  const ns = (x) => String(x.name || '').toLowerCase().trim() + '|' + String(x.street1 || '').toLowerCase().trim();
  // Same email, or the same name and street where one side has no email yet.
  const hit = cur.list.filter((x) => keyOf(x) === k0)[0] || cur.list.filter((x) => (!x.email || !c.email) && c.name && ns(x) === ns(c))[0];
  if (hit) Object.keys(c).forEach((f) => { if (c[f]) hit[f] = c[f]; }); else cur.list.push(c);
  await store.write(key, { list: cur.list.slice(-20000), at: Date.now() });
}
module.exports = { add, keyOf };
