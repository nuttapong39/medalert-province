// node scripts/issue-key.js <รหัส รพ.>  — พิมพ์ Report Key ครั้งเดียว (ในฐานข้อมูลเก็บแค่ SHA-256) ส่งให้ รพ. ทางช่องทางปลอดภัย
import { getDb } from '../lib/db.js';
import { newKey, hashKey } from '../lib/auth.js';
const code = process.argv[2], db = getDb();
if (!/^\d{5}$/.test(code || '') || !(await db.query('select 1 from hospitals where hospcode = $1', [code])).length) { console.error('usage: issue-key.js <hospcode> (ต้องเพิ่ม รพ. ด้วย add-hospital.js ก่อน)'); process.exit(1); }
const key = newKey();
const [row] = await db.query('insert into report_keys (hospcode, key_hash) values ($1,$2) returning id', [code, hashKey(key)]);
console.log(`key id ${row.id} สำหรับ ${code}\nReport Key (แสดงครั้งเดียว):\n${key}`);
