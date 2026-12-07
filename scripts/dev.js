// เซิร์ฟเวอร์ dev: Postgres ในหน่วยความจำ (PGlite) + ข้อมูล *สมมติ* เท่านั้น — ใช้ดูหน้าเว็บ ไม่เกี่ยวกับ Neon จริง
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pgliteAdapter, migrate, setDb } from '../lib/db.js';
import { handleReport } from '../lib/report.js';
import { buildStats } from '../lib/stats.js';
import { hashKey } from '../lib/auth.js';
import { ICDS, SITES, AGE_BANDS } from '../lib/constants.js';

process.env.DEMO = '1';
const db = pgliteAdapter(new PGlite());
setDb(db);
await migrate(db);

// รพ.สมมติ 3 แห่ง (ไม่ใช่ รพ. จริง) + ยอดสมมติ 36 เดือน
const hosp = [['99001', 'รพ.ตัวอย่าง ก', '5509', 5], ['99002', 'รพ.ตัวอย่าง ข', '5505', 3], ['99003', 'รพ.ตัวอย่าง ค', '5501', 8]];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const now = new Date();
for (const [code, name, amp, base] of hosp) {
  await db.query('insert into hospitals (hospcode, name, amphoe) values ($1,$2,$3)', [code, name, amp]);
  const stmts = [];
  for (let i = 0; i < 36; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)), ym = d.toISOString().slice(0, 7);
    const n = Math.max(0, Math.round(base * (0.6 + rnd() * 0.9)));
    if (!n) continue;
    const add = (dim, value, k) => k > 0 && stmts.push(['insert into monthly_counts values ($1,$2,$3,$4,$5) on conflict (hospcode, ym, dim, value) do update set n = monthly_counts.n + excluded.n', [code, ym, dim, value, k]]);
    for (let k = 0; k < n; k++) {
      add('area', rnd() < 0.85 ? amp : (rnd() < 0.5 ? '5506' : 'OUT'), 1);
      add('sex', rnd() < 0.75 ? 'F' : 'M', 1);
      add('age', AGE_BANDS[Math.floor(rnd() * rnd() * 3)], 1);
      const icd = ICDS[Math.floor(rnd() * rnd() * ICDS.length)];
      add('icd', icd, 1); add('site', icd.slice(0, 3), 1);
      if (rnd() < 0.5) add('pcu', String(3000 + Math.floor(rnd() * 10)).padStart(5, '0'), 1);
    }
    add('referin', 'all', Math.round(n * 0.15));
  }
  for (const s of stmts) await db.query(...s);
  await db.query(`insert into submissions (hospcode, received_at, from_ym, to_ym, definition, rows) values ($1,$2,'2022-10','2026-12','pc-1',1)`,
    [code, new Date(now - (code === '99003' ? 6 * 86400e3 : 3600e3)).toISOString()]);
}
for (let i = 0; i < 10; i++) await db.query('insert into pcu_names values ($1,$2,$3) on conflict do nothing', [String(3000 + i).padStart(5, '0'), i % 2 ? `โรงพยาบาลส่งเสริมสุขภาพตำบลบ้านตัวอย่าง ${i + 1} ตำบลเชียงกลาง` : `โรงพยาบาลส่งเสริมสุขภาพตำบลตัวอย่าง ${i + 1}`, '5509']);
await db.query(`insert into report_keys (hospcode, key_hash) values ('99001',$1)`, [hashKey('mak_' + 'd'.repeat(64))]);

const root = join(fileURLToPath(import.meta.url), '..', '..', 'public');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/stats') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(await buildStats(db, { fy: u.searchParams.get('fy'), h: u.searchParams.get('h') }))); }
    if (u.pathname === '/api/report') {
      let raw = ''; for await (const c of req) raw += c;
      let body; try { body = JSON.parse(raw); } catch { body = null; }
      const r = await handleReport({ method: req.method, headers: req.headers, body, rawLength: raw.length }, db);
      res.statusCode = r.status; res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(r.json));
    }
    const f = normalize(join(root, u.pathname === '/' ? 'index.html' : u.pathname));
    if (!f.startsWith(root)) { res.statusCode = 403; return res.end(); }
    res.setHeader('content-type', mime[extname(f)] || 'application/octet-stream'); res.end(await readFile(f));
  } catch (e) { res.statusCode = e.code === 'ENOENT' ? 404 : 500; res.end('error'); }
}).listen(8787, () => console.log('http://localhost:8787  (ข้อมูลสมมติ)'));
