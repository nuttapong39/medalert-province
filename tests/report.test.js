import test from 'node:test';
import assert from 'node:assert/strict';
import { handleReport } from '../lib/report.js';
import { freshDb, payload, KEY } from './helpers.js';

const NOW = new Date('2026-12-06T10:00:00+07:00');
const req = (body, key = KEY, method = 'POST') => ({ method, headers: { authorization: key ? `Bearer ${key}` : undefined }, body });

test('ไม่มี/คีย์ผิด/คีย์ถูกยกเลิก = 401', async () => {
  const db = await freshDb();
  assert.equal((await handleReport(req(payload(), null), db, NOW)).status, 401);
  assert.equal((await handleReport(req(payload(), 'mak_' + 'b'.repeat(64)), db, NOW)).status, 401);
  await db.query(`update report_keys set revoked_at = now()`);
  assert.equal((await handleReport(req(payload()), db, NOW)).status, 401);
});
test('GET ไม่ได้ = 405', async () => {
  assert.equal((await handleReport(req(payload(), KEY, 'GET'), await freshDb(), NOW)).status, 405);
});
test('ส่งสำเร็จ: เก็บแถวและบันทึก submission ผูกกับ รพ. จากคีย์', async () => {
  const db = await freshDb();
  const r = await handleReport(req(payload()), db, NOW);
  assert.deepEqual(r, { status: 200, json: { ok: true, rows: 9 } });
  const c = await db.query(`select count(*)::int c, min(hospcode) h from monthly_counts`);
  assert.deepEqual([c[0].c, c[0].h], [9, '10716']);
  assert.equal((await db.query(`select count(*)::int c from submissions`))[0].c, 1);
});
test('ส่งซ้ำช่วงเดิม = แทนที่ ไม่เบิ้ล และข้อมูลนอกช่วงไม่ถูกแตะ', async () => {
  const db = await freshDb();
  await handleReport(req(payload({ from: '2026-09', to: '2026-12', area: [['2026-09', '5509', 1], ['2026-11', '5509', 3], ['2026-11', 'OUT', 1]], sex: [['2026-09', 'F', 1], ['2026-11', 'F', 3], ['2026-11', 'M', 1]], age: [['2026-09', '70-79', 1], ['2026-11', '70-79', 4]], site: [['2026-09', 'S72', 1], ['2026-11', 'S72', 4]], icd: [['2026-09', 'S720', 1], ['2026-11', 'S720', 4]], pcu: [], referin: [] })), db, NOW);
  await handleReport(req(payload()), db, NOW);            // ช่วง 2026-10..12
  await handleReport(req(payload()), db, NOW);            // ส่งซ้ำ
  const t = await db.query(`select ym, sum(n)::int n from monthly_counts where dim='area' group by ym order by ym`);
  assert.deepEqual(t.map(r => [r.ym.trim(), r.n]), [['2026-09', 1], ['2026-11', 4]]);
});
test('ข้อมูลเดือนที่หายไปในการส่งรอบใหม่ถูกลบ (HOSxP แก้ย้อนหลัง)', async () => {
  const db = await freshDb();
  await handleReport(req(payload()), db, NOW);
  const empty = payload({ area: [], pcu: [], sex: [], age: [], site: [], icd: [], referin: [] });
  await handleReport(req(empty), db, NOW);
  assert.equal((await db.query(`select count(*)::int c from monthly_counts`))[0].c, 0);
});
test('payload ไม่ผ่านตรวจ = 400 และไม่เขียนอะไร', async () => {
  const db = await freshDb();
  const r = await handleReport(req(payload({ sex: [['2026-11', 'F', 1]] })), db, NOW);
  assert.equal(r.status, 400);
  assert.equal((await db.query(`select count(*)::int c from monthly_counts`))[0].c, 0);
  assert.equal((await db.query(`select count(*)::int c from submissions`))[0].c, 0);
});
test('รพ. หนึ่งเขียนทับข้อมูลของอีก รพ. ไม่ได้', async () => {
  const db = await freshDb();
  await db.query(`insert into monthly_counts values ('10717','2026-11','area','5505',9)`);
  await handleReport(req(payload()), db, NOW);
  const r = await db.query(`select n from monthly_counts where hospcode='10717'`);
  assert.equal(r[0].n, 9);
});
test('ส่งเกิน 30 ครั้งต่อชั่วโมง = 429', async () => {
  const db = await freshDb();
  for (let i = 0; i < 30; i++) await db.query(`insert into submissions (hospcode, received_at, from_ym, to_ym, definition, rows) values ('10716',$1,'2026-10','2026-12','pc-1',1)`, [new Date(NOW.getTime() - 60e3).toISOString()]);
  assert.equal((await handleReport(req(payload()), db, NOW)).status, 429);
});
test('body ใหญ่เกิน 256 KB = 413', async () => {
  const r = await handleReport({ ...req(payload()), rawLength: 300 * 1024 }, await freshDb(), NOW);
  assert.equal(r.status, 413);
});
