import { authenticate } from './auth.js';
import { validatePayload } from './validate.js';
import { MAX_BODY_BYTES, RATE_LIMIT_PER_HOUR } from './constants.js';

const CHUNK = 400;
const out = (status, json) => ({ status, json });

/**
 * POST /api/report — ฟังก์ชันล้วน (ไม่ผูกกับ Vercel) เพื่อทดสอบได้
 * req = { method, headers, body(อ็อบเจ็กต์ที่ parse แล้ว), rawLength }
 */
export async function handleReport(req, db, now = new Date()) {
  if (req.method !== 'POST') return out(405, { error: 'POST only' });
  const hosp = await authenticate(db, req.headers?.authorization);
  if (!hosp) return out(401, { error: 'Report Key ไม่ถูกต้องหรือถูกยกเลิก' });

  const recent = await db.query(`select count(*)::int c from submissions where hospcode = $1 and received_at > $2`,
    [hosp.hospcode, new Date(now.getTime() - 3600e3).toISOString()]);
  if (recent[0].c >= RATE_LIMIT_PER_HOUR) return out(429, { error: 'ส่งบ่อยเกินไป ลองใหม่ภายหลัง' });

  const size = req.rawLength ?? JSON.stringify(req.body ?? null).length;
  if (size > MAX_BODY_BYTES) return out(413, { error: 'ข้อมูลใหญ่เกินกำหนด' });

  const v = validatePayload(req.body, now);
  if (!v.ok) return out(400, { error: v.error });

  // แทนที่ข้อมูลของ รพ. นี้ในช่วง from–to ทั้งชุด (ส่งซ้ำกี่ครั้งก็ไม่ทำให้ยอดเบิ้ล)
  const stmts = [['delete from monthly_counts where hospcode = $1 and ym between $2 and $3', [hosp.hospcode, v.from, v.to]]];
  for (let i = 0; i < v.rows.length; i += CHUNK) {
    const part = v.rows.slice(i, i + CHUNK), params = [hosp.hospcode];
    const values = part.map(([ym, dim, value, n], j) => { params.push(ym, dim, value, n); const b = 2 + j * 4; return `($1,$${b},$${b + 1},$${b + 2},$${b + 3})`; });
    stmts.push([`insert into monthly_counts (hospcode, ym, dim, value, n) values ${values.join(',')}`, params]);
  }
  stmts.push(['insert into submissions (hospcode, received_at, from_ym, to_ym, definition, medalert_version, rows) values ($1,$2,$3,$4,$5,$6,$7)',
    [hosp.hospcode, now.toISOString(), v.from, v.to, req.body.definition, v.version, v.rows.length]]);
  await db.tx(stmts);
  return out(200, { ok: true, rows: v.rows.length });
}
