import { getDb } from '../lib/db.js';
import { buildStats } from '../lib/stats.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  try {
    const s = await buildStats(getDb(), { fy: req.query?.fy });
    // CDN เก็บ 1 ชม. — คนเปิดพร้อมกันเท่าไรก็ไม่ไปถึงฐานข้อมูล
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=600');
    return res.status(200).json(s);
  } catch (e) {
    console.error('stats failed:', e.message);
    return res.status(500).json({ error: 'internal error' });
  }
}
