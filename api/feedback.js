// "Ideas & criticism" box (public/feedback.js). POST { text, kind: 'idea'|'problem'|'praise', name?, email?, page }.
// Kept in msgs/ so it shows in the back office Messages tab, emailed to the owner and posted to Discord.
// Name and email are optional: people can be honest without signing anything.
const crypto = require('crypto');
const store = require('./_store');
const { mail } = require('./_lib');
const clip = (v, n) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
const KINDS = { idea: '💡 Idea', problem: '🛠 Something to fix', praise: '👍 What works' };
const seen = new Map();
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });
  let b = req.body || {};
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  if (clip(b.website, 10)) return res.json({ ok: true }); // hidden field: bots fill it
  const text = clip(b.text, 2000), kind = KINDS[b.kind] ? b.kind : 'idea';
  const name = clip(b.name, 80), email = clip(b.email, 160).toLowerCase(), page = clip(b.page, 120);
  if (text.length < 3) return res.status(400).json({ error: 'Write your idea or criticism first.' });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'That email does not look right. You can leave it empty.' });
  // A few a minute per visitor at most, and the same words twice count once.
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim(), now = Date.now(), w = (seen.get(ip) || []).filter((t) => now - t < 60000);
  if (w.length >= 3) return res.status(429).json({ error: 'Thanks! Give it a minute before sending more.' });
  w.push(now); seen.set(ip, w);
  const key = crypto.createHash('sha1').update(text.toLowerCase()).digest('hex').slice(0, 10);
  if (!store.on()) return res.status(503).json({ error: 'Could not send that just now. Try again later.' });
  if (await store.read('msgs/idea-' + key + '.json').catch(() => null)) return res.json({ ok: true });
  const rec = { at: now, kind: 'idea', type: kind, name: name || 'Anonymous', email: email, topic: KINDS[kind], issue: text, page: page };
  await store.write('msgs/idea-' + key + '.json', rec);
  const owner = (process.env.OWNER_EMAIL || '').trim();
  if (owner) await mail(owner, KINDS[kind] + ' from ' + rec.name + (page ? ' (' + page + ')' : ''), [text, '', 'From: ' + rec.name + (email ? ' <' + email + '>' : ' (no email given)'), page ? 'Page: ' + page : ''], 'idea-' + key).catch(() => null);
  await require('./_discord')(KINDS[kind] + ' · ' + rec.name + (page ? ' · ' + page : '') + '\n' + text.slice(0, 1500)).catch(() => null);
  res.json({ ok: true });
};
