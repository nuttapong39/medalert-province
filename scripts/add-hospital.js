// node scripts/add-hospital.js <รหัส รพ. 5 หลัก> "<ชื่อ>" <รหัสอำเภอ 4 หลัก เช่น 5509>
import { getDb } from '../lib/db.js';
import { AMPHOES } from '../lib/constants.js';
const [code, name, amphoe] = process.argv.slice(2);
if (!/^\d{5}$/.test(code || '') || !name || !AMPHOES.some(a => a[0] === amphoe)) { console.error('usage: add-hospital.js <5-digit hospcode> "<name>" <amphoe code e.g. 5509>'); process.exit(1); }
await getDb().query(`insert into hospitals (hospcode, name, amphoe) values ($1,$2,$3)
  on conflict (hospcode) do update set name = excluded.name, amphoe = excluded.amphoe, active = true`, [code, name, amphoe]);
console.log('ok', code, name, amphoe);
