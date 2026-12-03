// GET /api/ai/check  (juga tersedia sebagai /ai/check lewat rewrite di vercel.json)
// Default: cek key + model tanpa memakai kuota generate. ?deep=1: uji generate sungguhan.
import { getConfig, responder, configError, tokenOk, geminiFetch, generate, AiError } from '../../lib/nova.js';

export default async function handler(req, res) {
  const { send } = responder(res);
  try {
    if (req.method !== 'GET') return send(404, { error: 'not found' });
    const cfg = getConfig();
    if (cfg.missing.length) return configError(cfg, send);
    if (!tokenOk(cfg, req.headers['x-nova-token'])) return send(401, { error: 'Token salah' });
    const t0 = Date.now();
    const model0 = cfg.mock ? 'mock' : cfg.models[0];
    try {
      const q = req.query?.deep ?? new URL(req.url || '/', 'http://localhost').searchParams.get('deep');
      const deep = String(Array.isArray(q) ? q[0] : q) === '1';
      let model = model0, reply;
      const deadline = Date.now() + cfg.budgetMs;
      if (deep) { const g = await generate(cfg, 'Balas hanya dengan kata: OK', 'ping', { deadline }); model = g.model; reply = g.text.slice(0, 40); }
      else if (!cfg.mock) await geminiFetch(cfg, `/models/${encodeURIComponent(model)}`, { deadline });
      return send(200, { ok: true, provider: 'gemini', model, fallbackModel: cfg.models[1] || null, deep, ...(reply ? { reply } : {}), ...(cfg.mock ? { mock: true } : {}), latencyMs: Date.now() - t0 });
    } catch (e) {
      if (!(e instanceof AiError)) throw e;
      const hdr = e.retryAfter ? { 'retry-after': String(e.retryAfter) } : {};
      return send(e.http, { ok: false, provider: 'gemini', model: model0, error: e.message, code: e.code, ...(e.retryAfter ? { retryAfter: e.retryAfter } : {}) }, hdr);
    }
  } catch (e) {
    console.error('[server]', e?.message || e);
    send(500, { error: 'Kesalahan server' });
  }
}
