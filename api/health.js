// GET /api/health  (juga tersedia sebagai /health lewat rewrite di vercel.json)
import { getConfig, responder, configError } from '../lib/nova.js';

export default async function handler(req, res) {
  const { send } = responder(res);
  try {
    if (req.method !== 'GET') return send(404, { error: 'not found' });
    const cfg = getConfig();
    if (cfg.missing.length) return configError(cfg, send);
    return send(200, { ok: true, provider: 'gemini', model: cfg.mock ? 'mock' : cfg.models[0], ...(cfg.mock ? { mock: true } : {}) });
  } catch (e) {
    console.error('[server]', e?.message || e);
    send(500, { error: 'Kesalahan server' });
  }
}
