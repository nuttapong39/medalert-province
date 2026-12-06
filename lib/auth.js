import { createHash, randomBytes } from 'node:crypto';

export const hashKey = (k) => createHash('sha256').update(k).digest('hex');
export const newKey = () => 'mak_' + randomBytes(32).toString('hex');

/** คืน { hospcode, name } ของ Report Key ที่ใช้งานได้ หรือ null */
export async function authenticate(db, header) {
  const m = /^Bearer\s+(\S{16,200})$/.exec(header || '');
  if (!m) return null;
  const rows = await db.query(
    `select h.hospcode, h.name from report_keys k join hospitals h on h.hospcode = k.hospcode
     where k.key_hash = $1 and k.revoked_at is null and h.active`, [hashKey(m[1])]);
  return rows[0] || null;
}
