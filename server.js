const http = require('http'), https = require('https'), crypto = require('crypto');
const P = process.env.PORT || 8792, B = 'https://ingame.help.supercellsupport.com', KEY = process.env.KEY || 'sk-' + crypto.randomBytes(24).toString('hex');
const G = ['boom-beach', 'brawl-stars', 'clash-of-clans', 'clash-royale', 'hay-day', 'mo-co', 'squad-busters'], C = '0289PYLQGRJCUV';
const u = () => crypto.randomUUID(), T = () => '#' + Array.from({ length: 4 + Math.random() * 6 | 0 }, () => C[crypto.randomInt(14)]).join(''), S = s => s.split('-')[0] + '-' + Date.now();
const tk = t => { let a = 0, b = 0; for (const h of t) { const x = h.codePointAt(0); (x > 0x2e7f && x < 0xa000 || x > 0xabff && x < 0xd7b0 || x > 0xfeff && x < 0xfff0) ? a++ : b++ } return Math.max(1, Math.ceil(a + b / 4)) };
const q = (p, b, t) => new Promise((ok, no) => {
  const r = https.request(B + p, { method: 'POST', timeout: 6e4, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: 'Bearer ' + t } : {}) } },
    s => { let d = ''; s.on('data', x => d += x); s.on('end', () => { try { ok([s.statusCode, JSON.parse(d)]) } catch { ok([s.statusCode, null]) } }) });
  r.on('timeout', () => r.destroy(Error('timeout'))); r.on('error', no); r.end(b);
});
const K = new Map(), M = new Map(), Z = m => new Promise(r => setTimeout(r, m));

async function tok(g) {
  const x = K.get(g);
  if (x && x.e > Date.now()) return x.t;
  const i = u(), [s, j] = await q('/api/chat/init', JSON.stringify({ game: g, playerTag: T(), sessionId: i, supportSessionId: S(i), language: 'zh_cn' }));
  if (s != 200 || !j?.token) throw Error('init ' + s);
  K.set(g, { t: j.token, e: Date.now() + 864e5 });
  return j.token;
}

async function chat(m, ms, f) {
  const g = m.replace(/^supercell-/, '');
  if (!G.includes(g)) throw Object.assign(Error('bad model'), { c: 400 });
  let h = ms.filter(x => x && (x.role == 'user' || x.role == 'assistant')).map(x => ({ content: typeof x.content == 'string' ? x.content : '' + (x.content || ''), role: x.role }));
  if (!h.length) throw Object.assign(Error('no msg'), { c: 400 });
  let e = null;
  if (f) {
    e = M.get(g + ':' + f) || null;
    if (!e) { const i = u(); e = { tag: T(), sid: i, ssid: S(i), h: [] }; M.set(g + ':' + f, e) }
    const ex = new Set(e.h.map(x => x.role + '\0' + x.content)), fr = h.filter(x => !ex.has(x.role + '\0' + x.content));
    if (fr.length) e.h.push(...fr); else { const l = [...h].reverse().find(x => x.role == 'user'); if (l) e.h.push(l) }
    let n = e.h.reduce((s, x) => s + x.content.length, 0);
    while (n > 8e3 && e.h.length > 1) n -= e.h.shift().content.length;
    h = e.h;
    for (const k of M.keys()) { if (M.size <= 200) break; M.delete(k) }
  }
  const pc = h.reduce((s, x) => s + x.content.length, 0), cx = { game: g, playerTag: e?.tag || T(), sessionId: e?.sid || u(), supportSessionId: e?.ssid || null, language: 'zh_cn' };
  if (!cx.supportSessionId) cx.supportSessionId = S(cx.sessionId);
  const bd = JSON.stringify({ chat_history: h, context: cx, rt_mode: true });
  let t = await tok(g), [s, j] = await q('/api/chat/send', bd, t);
  if (s == 401) { K.delete(g); t = await tok(g); [s, j] = await q('/api/chat/send', bd, t) }
  if (s != 200 || !j?.message?.content) throw Object.assign(Error('send ' + s), { c: 502 });
  const r = j.message.content;
  if (e) e.h.push({ content: r, role: 'assistant' });
  return { r, pc };
}

http.createServer((rq, rs) => {
  const p = rq.url.split('?')[0], J = (o, s = 200) => { if (rs.headersSent) return rs.end(); rs.writeHead(s, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify(o)) };
  if (KEY && rq.headers.authorization !== 'Bearer ' + KEY && rq.headers['x-api-key'] !== KEY) return J({ error: { message: 'unauthorized' } }, 401);
  if (rq.method == 'GET' && p == '/v1/models') return J({ object: 'list', data: G.map(id => ({ id, object: 'model', created: 0, owned_by: 'supercell' })) });
  if (rq.method != 'POST' || p != '/v1/chat/completions') return J({ error: { message: '404' } }, 404);
  let w = '';
  rq.on('data', x => { w += x; if (w.length > 1e6) rq.destroy() });
  rq.on('end', async () => {
    try {
      const b = JSON.parse(w), ms = b.messages || [], fu = ms.find(x => x?.role == 'user' && typeof x.content == 'string' && x.content.trim());
      const fp = (typeof b.session_id == 'string' && b.session_id.slice(0, 200)) || (fu && 'user:' + fu.content.slice(0, 200)), m = b.model || 'brawl-stars', stream = b.stream === true || b.stream == 'true';
      const { r, pc } = await chat(m, ms, fp), n = tk(r), id = 'chatcmpl-' + u();
      if (!stream) return J({ id, object: 'chat.completion', created: Date.now() / 1e3 | 0, model: m, choices: [{ index: 0, message: { role: 'assistant', content: r }, finish_reason: 'stop' }], usage: { prompt_tokens: pc, completion_tokens: n, total_tokens: pc + n } });
      const W = d => rs.write('data: ' + JSON.stringify(d) + '\n\n'), bs = { id, object: 'chat.completion.chunk', created: Date.now() / 1e3 | 0, model: m };
      rs.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      W({ ...bs, choices: [{ index: 0, delta: { role: 'assistant' }, finish_reason: null }] });
      const st = 12, dl = Math.max(8, Math.round(n / 105 * 1e3 / Math.max(1, Math.ceil(r.length / st))));
      for (let i = 0; i < r.length; i += st) {
        if (rs.writableEnded) return;
        W({ ...bs, choices: [{ index: 0, delta: { content: r.slice(i, i + st) }, finish_reason: null }] });
        await Z(dl);
      }
      if (rs.writableEnded) return;
      W({ ...bs, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
      W({ ...bs, choices: [], usage: { prompt_tokens: pc, completion_tokens: n, total_tokens: pc + n } });
      rs.write('data: [DONE]\n\n'); rs.end();
    } catch (e) { J({ error: { message: e.message } }, e.c || 502) }
  });
}).listen(P, () => console.log('scai :' + P + '\nkey: ' + KEY));
