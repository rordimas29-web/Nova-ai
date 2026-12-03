// POST /api/solve  (juga tersedia sebagai /solve lewat rewrite di vercel.json)
import { getConfig, responder, configError, tokenOk, clientIp, limited, readJson, generate, parseQuiz, AiError, SYS } from '../lib/nova.js';

export default async function handler(req, res) {
  const { send, fail } = responder(res);
  try {
    if (req.method !== 'POST') return send(404, { error: 'not found' });
    const cfg = getConfig();
    if (cfg.missing.length) return configError(cfg, send);
    if (!tokenOk(cfg, req.headers['x-nova-token'])) return send(401, { error: 'Token salah' });
    if (limited(cfg, clientIp(cfg, req))) return send(429, { error: 'Terlalu banyak permintaan', code: 'RATE_LIMITED', retryAfter: 60 }, { 'retry-after': '60' });

    const parsed = await readJson(req);
    if (parsed.error) return send(parsed.status, { error: parsed.error });
    const b = parsed.value;
    if (!b || typeof b !== 'object' || Array.isArray(b)) return send(400, { error: 'Permintaan tidak valid' });
    const sys = Object.hasOwn(SYS, b.mode) ? SYS[b.mode] : undefined;
    if (!sys || typeof b.text !== 'string' || !b.text.trim()) return send(400, { error: 'Permintaan tidak valid' });
    const kkm = b.mode === 'kkm_gen';
    const n = Math.max(1, Math.min(+b.n || 5, 10));
    const u = kkm ? `Topik: ${b.text.slice(0, 500)}\nTingkat: ${String(b.level || 'sedang').slice(0, 20)}\nJumlah soal: ${n}` : b.text.slice(0, 20000);

    try {
      const deadline = Date.now() + cfg.budgetMs; // satu anggaran waktu untuk seluruh request
      const opts = { json: kkm, mode: b.mode, n, deadline };
      let g = await generate(cfg, sys, u, opts);
      if (!kkm) return send(200, { answer: g.truncated ? g.text + '\n\n[Jawaban terpotong karena terlalu panjang. Pecah soalnya menjadi bagian lebih kecil.]' : g.text, model: g.model });
      let quiz = parseQuiz(g.text, n);
      if (!quiz) { g = await generate(cfg, sys, u, opts); quiz = parseQuiz(g.text, n); } // 1x ulang jika JSON rusak
      if (!quiz) throw new AiError(502, 'AI_BAD_FORMAT', 'AI mengembalikan soal dengan format tidak valid. Coba lagi.', { retryable: true });
      return send(200, { answer: JSON.stringify(quiz), model: g.model });
    } catch (e) {
      if (e instanceof AiError) return fail(e);
      throw e;
    }
  } catch (e) {
    console.error('[server]', e?.message || e);
    send(500, { error: 'Kesalahan server' });
  }
}
