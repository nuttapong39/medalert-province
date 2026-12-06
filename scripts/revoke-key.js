// node scripts/revoke-key.js <key id>
import { getDb } from '../lib/db.js';
const id = Number(process.argv[2]);
if (!Number.isInteger(id)) { console.error('usage: revoke-key.js <key id>'); process.exit(1); }
const r = await getDb().query('update report_keys set revoked_at = now() where id = $1 and revoked_at is null returning id', [id]);
console.log(r.length ? `revoked ${id}` : 'ไม่พบคีย์ที่ใช้งานอยู่');
