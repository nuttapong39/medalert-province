import { getDb } from '../lib/db.js';
import { handleReport } from '../lib/report.js';

export default async function handler(req, res) {
  try {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { return res.status(400).json({ error: 'JSON ไม่ถูกต้อง' }); } }
    const len = Number(req.headers['content-length']);
    const r = await handleReport({ method: req.method, headers: req.headers, body, rawLength: Number.isFinite(len) ? len : undefined }, getDb());
    res.setHeader('Cache-Control', 'no-store');
    return res.status(r.status).json(r.json);
  } catch (e) {
    console.error('report failed:', e.message);
    return res.status(500).json({ error: 'internal error' });
  }
}
