// ชั้นฐานข้อมูลบางๆ: query(text, params) -> rows[] และ tx([[text, params], ...]) ทำงานใน transaction เดียว
// ใช้ Neon (HTTP) บน Vercel · เทสต์/dev สลับเป็น PGlite ผ่าน setDb()
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';
import { AMPHOES } from './constants.js';

const pcuSeed = () => JSON.parse(readFileSync(new URL('./pcu_seed.json', import.meta.url), 'utf8'));

let override = null;
export const setDb = (db) => { override = db; };

export function getDb() {
  if (override) return override;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const sql = neon(url);
  return {
    query: async (text, params = []) => sql.query(text, params),
    tx: async (stmts) => { await sql.transaction(stmts.map(([t, p]) => sql.query(t, p))); },
  };
}

export function pgliteAdapter(pg) {
  return {
    query: async (text, params = []) => (await pg.query(text, params)).rows,
    tx: async (stmts) => { await pg.transaction(async (t) => { for (const [text, params] of stmts) await t.query(text, params); }); },
  };
}

const schemaSql = () => readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

/** สร้างตาราง + ข้อมูลอ้างอิง (อำเภอ, ชื่อ ICD) — รันซ้ำได้ */
export async function migrate(db) {
  for (const stmt of schemaSql().split(/;\s*\n/).map(s => s.trim()).filter(Boolean)) await db.query(stmt);
  for (const [code, name] of AMPHOES) {
    await db.query('insert into amphoes (code, name) values ($1, $2) on conflict (code) do update set name = excluded.name', [code, name]);
  }
  for (const [code, name, amphoe] of pcuSeed()) {
    await db.query('insert into pcu_names (hospcode, name, amphoe) values ($1,$2,$3) on conflict (hospcode) do update set name = excluded.name, amphoe = excluded.amphoe', [code, name, amphoe]);
  }
  const icd = [
    ['S720', 'กระดูกคอสะโพกหัก', 'Fracture of neck of femur'], ['S721', 'กระดูกสะโพกช่วงโทรแคนเทอร์หัก', 'Pertrochanteric fracture'],
    ['S722', 'กระดูกสะโพกใต้โทรแคนเทอร์หัก', 'Subtrochanteric fracture'], ['S525', 'กระดูกปลายแขนท่อนล่าง (เรเดียส) หัก', 'Fracture of lower end of radius'],
    ['S526', 'กระดูกปลายแขนล่างทั้งสองท่อนหัก', 'Fracture of lower end of both ulna and radius'], ['S422', 'กระดูกต้นแขนส่วนบนหัก', 'Fracture of upper end of humerus'],
    ['S220', 'กระดูกสันหลังส่วนอกหัก', 'Fracture of thoracic vertebra'], ['S221', 'กระดูกสันหลังส่วนอกหักหลายตำแหน่ง', 'Multiple fractures of thoracic spine'],
    ['S320', 'กระดูกสันหลังส่วนเอวหัก', 'Fracture of lumbar vertebra'], ['S327', 'กระดูกสันหลังส่วนเอวและเชิงกรานหักหลายตำแหน่ง', 'Multiple fractures of lumbar spine and pelvis'],
  ];
  for (const r of icd) await db.query('insert into icd_names (code, name_th, name_en) values ($1,$2,$3) on conflict (code) do nothing', r);
}
