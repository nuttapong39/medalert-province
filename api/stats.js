import { getDb } from '../lib/db.js';
import { buildStats } from '../lib/stats.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  try {
    const s = await buildStats(getDb(), { fy: req.query?.fy, h: req.query?.h });
    // CDN เก็บ 5 นาที — คนเปิดพร้อมกันเท่าไรก็ไม่ไปถึงฐานข้อมูล (ฐานข้อมูลโดนแค่ ~12 ครั้ง/ชม. ต่อปีงบต่อ รพ. ที่เลือก) และยอดที่ รพ. เพิ่งส่งขึ้นหน้าเว็บภายใน 5 นาที
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=60');
    return res.status(200).json(s);
  } catch (e) {
    console.error('stats failed:', e.message);
    return res.status(500).json({ error: 'internal error' });
  }
}
