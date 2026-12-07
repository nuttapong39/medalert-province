import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStats, fyOf } from '../lib/stats.js';
import { freshDb } from './helpers.js';

const NOW = new Date('2026-12-06T10:00:00+07:00');   // ปีงบ 2570 (ต.ค. 69 – ก.ย. 70) เดือนปัจจุบัน 2026-12

async function put(db, h, ym, dim, value, n) { await db.query(`insert into monthly_counts values ($1,$2,$3,$4,$5) on conflict (hospcode, ym, dim, value) do update set n = monthly_counts.n + excluded.n`, [h, ym, dim, value, n]); }
async function seed() {
  const db = await freshDb();
  // ปีงบ 2570: ต.ค.=2, พ.ย.=4 (เชียงกลาง) ; ปัว ต.ค.=1
  for (const [h, ym, a, n] of [['10716', '2026-10', '5509', 2], ['10716', '2026-11', '5509', 3], ['10716', '2026-11', 'OUT', 1], ['10717', '2026-10', '5505', 1]]) {
    await put(db, h, ym, 'area', a, n);
    await put(db, h, ym, 'site', a === '5505' ? 'S52' : 'S72', n);
    await put(db, h, ym, 'icd', a === '5505' ? 'S525' : 'S720', n);
    await put(db, h, ym, 'sex', 'F', n);
    await put(db, h, ym, 'age', '70-79', n);
  }
  await put(db, '10716', '2026-11', 'pcu', '03456', 2);
  await put(db, '10716', '2026-11', 'referin', 'all', 3);
  // ปีงบ 2569 (เทียบ): ต.ค.=2, พ.ย.=2, ธ.ค.=5 (ช่วงเดียวกัน = 9) และ ก.พ.=4 (เลยช่วง)
  for (const [ym, n] of [['2025-10', 2], ['2025-11', 2], ['2025-12', 5], ['2026-02', 4]]) await put(db, '10716', ym, 'area', '5509', n);
  await db.query(`insert into submissions (hospcode, received_at, from_ym, to_ym, definition, rows) values ('10716','2026-12-06T02:00:00Z','2025-12','2026-12','pc-1',1)`);
  await db.query(`insert into submissions (hospcode, received_at, from_ym, to_ym, definition, rows) values ('10717','2026-11-20T02:00:00Z','2025-12','2026-12','pc-1',1)`);
  return db;
}

test('fyOf: ต.ค.–ธ.ค. เป็นปีงบถัดไป (พ.ศ.)', () => {
  assert.equal(fyOf('2026-10'), 2570); assert.equal(fyOf('2026-09'), 2569); assert.equal(fyOf('2026-12'), 2570); assert.equal(fyOf('2027-01'), 2570);
});
test('KPI: ยอดสะสมปีงบ เทียบช่วงเดียวกันปีก่อน เดือนล่าสุดที่ครบ', async () => {
  const s = await buildStats(await seed(), { now: NOW, fy: 2570 });
  assert.equal(s.fy, 2570);
  assert.equal(s.kpi.fy_total, 7);                    // 2+3+1+1
  assert.equal(s.kpi.prev_total, 9);                  // ต.ค.–ธ.ค. ของปีงบ 2569
  assert.equal(s.kpi.change_pct, -22.2);
  assert.deepEqual(s.kpi.last_full_month, { ym: '2026-11', total: 4 });
  assert.equal(s.kpi.hip_share, 85.7);                // S72 = 6 จาก 7
});
test('กราฟแนวโน้ม 36 เดือน แยกตาม รพ. และเดือนปัจจุบันเป็น partial', async () => {
  const s = await buildStats(await seed(), { now: NOW, fy: 2570 });
  assert.equal(s.trend.months.length, 36);
  assert.equal(s.trend.months.at(-1), '2026-12');
  assert.equal(s.trend.partial_ym, '2026-12');
  const cc = s.trend.hospitals.find(h => h.hospcode === '10716');
  assert.equal(cc.data[s.trend.months.indexOf('2026-11')], 4);
});
test('เทียบปีงบ: 12 ช่องเริ่ม ต.ค. เดือนอนาคตเป็น null', async () => {
  const s = await buildStats(await seed(), { now: NOW, fy: 2570 });
  assert.deepEqual(s.fy_compare[2570].slice(0, 4), [3, 4, 0, null]);
  assert.deepEqual(s.fy_compare[2569].slice(0, 6), [2, 2, 5, 0, 4, 0]);
});
test('รายอำเภอ: อำเภอที่ไม่มี รพ. เข้าร่วมเป็น joined=false (ไม่ใช่ 0)', async () => {
  const s = await buildStats(await seed(), { now: NOW, fy: 2570 });
  const by = Object.fromEntries(s.districts.map(d => [d.code, d]));
  assert.deepEqual([by['5509'].joined, by['5509'].n], [true, 5]);
  assert.deepEqual([by['5505'].joined, by['5505'].n], [true, 1]);
  assert.equal(by['5508'].joined, false);
  assert.equal(s.outside, 1);
  assert.deepEqual(s.coverage, { hospitals: 2, amphoes: 2, amphoes_total: 15 });
});
test('ลักษณะผู้ป่วย Top 10 ICD และ รพ.สต. (ใช้ชื่อถ้ามี ไม่งั้นใช้รหัส)', async () => {
  const db = await seed();
  await db.query(`insert into pcu_names values ('03456','รพ.สต.ทดสอบ','5509')`);
  const s = await buildStats(db, { now: NOW, fy: 2570 });
  assert.deepEqual(s.sex, { F: 7, M: 0 });
  assert.equal(s.age['70-79'], 7);
  assert.equal(s.top_icd[0].code, 'S720');
  assert.match(s.top_icd[0].name, /สะโพก/);
  assert.deepEqual(s.top_pcu, [{ code: '03456', name: 'รพ.สต.ทดสอบ', n: 2 }]);
});
test('Top 10: เรียงมากไปน้อยและตัดเหลือ 10 อันดับ', async () => {
  const db = await seed();
  for (let i = 1; i <= 12; i++) await put(db, '10716', '2026-11', 'pcu', '0' + String(3000 + i), i);   // 12 รพ.สต. ยอด 1..12
  const s = await buildStats(db, { now: NOW, fy: 2570 });
  assert.equal(s.top_pcu.length, 10);
  assert.deepEqual(s.top_pcu.map(x => x.n), [12, 11, 10, 9, 8, 7, 6, 5, 4, 3]);
});
test('ตาราง รพ.: ยอด รับส่งต่อ ส่งล่าสุด และป้าย stale เมื่อเกิน 3 วัน', async () => {
  const s = await buildStats(await seed(), { now: NOW, fy: 2570 });
  const a = s.hospitals.find(h => h.hospcode === '10716'), b = s.hospitals.find(h => h.hospcode === '10717');
  assert.deepEqual([a.fy_total, a.referin, a.stale], [6, 3, false]);
  assert.deepEqual([b.fy_total, b.stale], [1, true]);
});
test('เลือกปีงบเอง และ fy ที่ไม่ถูกต้องหรือไม่ระบุตกกลับเป็นปีงบที่ครบแล้วล่าสุด', async () => {
  const db = await seed();
  assert.equal((await buildStats(db, { now: NOW, fy: 2569 })).kpi.fy_total, 13);
  assert.equal((await buildStats(db, { now: NOW, fy: 1999 })).fy, 2569);  // ค่าไม่ถูกต้อง → ปีงบที่ครบแล้วล่าสุด
  assert.equal((await buildStats(db, { now: NOW })).fy, 2569);          // ไม่ระบุ → ค่าเริ่มต้นเดียวกัน
  assert.ok((await buildStats(db, { now: NOW })).fy_options.includes(2566));
});
test('ยังไม่มีข้อมูลเลย: ไม่ error และไม่หารศูนย์', async () => {
  const s = await buildStats(await freshDb(), { now: NOW });
  assert.equal(s.kpi.fy_total, 0); assert.equal(s.kpi.change_pct, null); assert.equal(s.kpi.hip_share, null);
  assert.equal(s.kpi.last_full_month, null);
});
test('ผลลัพธ์ไม่มีฟิลด์ระบุตัวบุคคล', async () => {
  const j = JSON.stringify(await buildStats(await seed(), { now: NOW, fy: 2570 }));
  assert.ok(!/key_hash|report_key|"hn"|"cid"/i.test(j));
});

test('migrate โหลดชื่อ รพ.สต. ของน่านให้พร้อมใช้', async () => {
  const db = await freshDb();
  const r = await db.query(`select count(*)::int c from pcu_names`);
  assert.ok(r[0].c > 100);
});

test('ตารางรายอำเภอ: เทียบช่วงเดียวกันปีก่อน % และ 3 เดือนล่าสุดที่ครบ', async () => {
  const s = await buildStats(await seed(), { now: NOW, fy: 2570 });
  const by = Object.fromEntries(s.districts.map(d => [d.code, d]));
  assert.deepEqual([by['5509'].n, by['5509'].prev, by['5509'].change_pct, by['5509'].last3], [5, 9, -44.4, 5]);
  assert.deepEqual([by['5505'].n, by['5505'].prev, by['5505'].change_pct, by['5505'].last3], [1, 0, null, 1]);
  assert.deepEqual([by['5508'].joined, by['5508'].prev, by['5508'].change_pct, by['5508'].last3], [false, null, null, null]);
  assert.equal(s.districts_total.n, 6);
  assert.equal(s.districts_total.prev, 9);
});
test('ตาราง รพ.: แยกเพศ ช่วงอายุ และสัดส่วนสะโพก', async () => {
  const s = await buildStats(await seed(), { now: NOW, fy: 2570 });
  const a = s.hospitals.find(h => h.hospcode === '10716');
  assert.deepEqual(a.sex, { F: 6, M: 0 });
  assert.deepEqual(a.age, { '60-69': 0, '70-79': 6, '80+': 0 });
  assert.equal(a.hip_share, 100);
  const empty = (await buildStats(await freshDb(), { now: NOW }));
  assert.deepEqual(empty.districts_total, { n: 0, prev: 0, change_pct: null, last3: 0 });
});

test('เลือก รพ. (h): ยอดและกราฟแนวโน้มนับเฉพาะ รพ. นั้น ตารางเข้าร่วมยังครบทุกแห่ง', async () => {
  const s = await buildStats(await seed(), { now: NOW, fy: 2570, h: '10717' });
  assert.deepEqual(s.hospital, { hospcode: '10717', name: 'รพ.ทดสอบ' });
  assert.equal(s.kpi.fy_total, 1);
  assert.equal(s.kpi.hip_share, 0);
  assert.deepEqual(s.trend.hospitals.map(x => x.hospcode), ['10717']);
  assert.deepEqual(s.fy_compare[2570].slice(0, 3), [1, 0, 0]);
  assert.deepEqual([s.sex, s.site.S52, s.site.S72], [{ F: 1, M: 0 }, 1, 0]);
  assert.deepEqual(s.top_icd.map(x => x.code), ['S525']);
  assert.deepEqual(s.top_pcu, []);
  const by = Object.fromEntries(s.districts.map(d => [d.code, d.n]));
  assert.deepEqual([by['5505'], by['5509'], s.outside], [1, 0, 0]);
  assert.deepEqual(s.hospitals.map(x => x.fy_total).sort(), [1, 6]);
  assert.equal(s.coverage.hospitals, 2);
});
test('เลือก รพ.: ได้ค่าของทั้งจังหวัดไว้เทียบ (สัดส่วนยอด การเปลี่ยนแปลง สะโพก) · ดูทั้งจังหวัดไม่มี', async () => {
  const db = await seed();
  const s = await buildStats(db, { now: NOW, fy: 2570, h: '10717' });
  assert.deepEqual(s.province, { share_pct: 14.3, change_pct: -22.2, hip_share: 85.7 });   // 1 จาก 7 คน-เดือน
  assert.equal((await buildStats(db, { now: NOW, fy: 2570 })).province, null);
});
test('เลือก รพ. ที่เดือนล่าสุดไม่มีผู้ป่วย: แสดง 0 ของเดือนเดียวกับจังหวัด ไม่ย้อนไปเดือนก่อน', async () => {
  const s = await buildStats(await seed(), { now: NOW, fy: 2570, h: '10717' });           // 10717 มีเคสแค่ ต.ค.
  assert.deepEqual(s.kpi.last_full_month, { ym: '2026-11', total: 0 });
});
test('รหัส รพ. ที่ไม่รู้จัก = ดูทั้งจังหวัด · รพ. ที่ยังไม่มีข้อมูลเลยไม่ error', async () => {
  const db = await seed();
  const unknown = await buildStats(db, { now: NOW, fy: 2570, h: '99999' });
  assert.deepEqual([unknown.hospital, unknown.kpi.fy_total, unknown.trend.hospitals.length], [null, 7, 2]);
  await db.query(`insert into hospitals (hospcode, name, amphoe) values ('10718','รพ.ใหม่','5508')`);
  const fresh = await buildStats(db, { now: NOW, fy: 2570, h: '10718' });
  assert.deepEqual([fresh.kpi.fy_total, fresh.kpi.last_full_month, fresh.kpi.hip_share, fresh.province.share_pct], [0, null, null, 0]);
});
