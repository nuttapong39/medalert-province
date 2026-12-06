import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePayload } from '../lib/validate.js';

const NOW = new Date('2026-12-06T10:00:00+07:00');
const good = () => ({
  schema: 1, definition: 'pc-1', medalert_version: '2026.12.06.1608', from: '2025-12', to: '2026-12',
  area: [['2026-11', '5509', 3], ['2026-11', 'OUT', 1]],
  pcu: [['2026-11', '03456', 2]],
  sex: [['2026-11', 'F', 3], ['2026-11', 'M', 1]],
  age: [['2026-11', '60-69', 1], ['2026-11', '80+', 3]],
  site: [['2026-11', 'S72', 2], ['2026-11', 'S52', 2]],
  icd: [['2026-11', 'S720', 2], ['2026-11', 'S525', 2]],
  referin: [['2026-11', 5]],
});
const bad = (mut) => { const p = good(); mut(p); return validatePayload(p, NOW); };

test('payload ที่ถูกต้องผ่าน', () => {
  const r = validatePayload(good(), NOW);
  assert.equal(r.ok, true);
  assert.equal(r.rows.length, 2 + 1 + 2 + 2 + 2 + 2 + 1);
});
test('schema/definition ผิดไม่ผ่าน', () => {
  assert.equal(bad(p => { p.schema = 2; }).ok, false);
  assert.equal(bad(p => { p.definition = 'pc-9'; }).ok, false);
});
test('ช่วงเดือนผิดรูปแบบ/ย้อนกลับ/อนาคต/ก่อนเริ่มโครงการ', () => {
  assert.equal(bad(p => { p.from = '2026-13'; }).ok, false);
  assert.equal(bad(p => { p.from = '2026-12'; p.to = '2026-11'; }).ok, false);
  assert.equal(bad(p => { p.to = '2027-01'; }).ok, false);
  assert.equal(bad(p => { p.from = '2022-09'; }).ok, false);
});
test('แถวนอกช่วง from–to ไม่ผ่าน', () => {
  assert.equal(bad(p => { p.area[0][0] = '2025-11'; }).ok, false);
});
test('ค่าที่ไม่รู้จักไม่ผ่านทุกมิติ', () => {
  assert.equal(bad(p => { p.area[0][1] = '5599'; }).ok, false);
  assert.equal(bad(p => { p.area[0][1] = '6309'; }).ok, false);
  assert.equal(bad(p => { p.pcu[0][1] = '3456'; }).ok, false);
  assert.equal(bad(p => { p.sex[0][1] = 'X'; }).ok, false);
  assert.equal(bad(p => { p.age[0][1] = '90+'; }).ok, false);
  assert.equal(bad(p => { p.site[0][1] = 'S99'; }).ok, false);
  assert.equal(bad(p => { p.icd[0][1] = 'W010'; }).ok, false);
});
test('จำนวนต้องเป็นจำนวนเต็มบวกไม่เกินเพดาน', () => {
  for (const n of [0, -1, 1.5, '3', 100001, null]) assert.equal(bad(p => { p.referin[0][1] = n; }).ok, false, String(n));
});
test('แถวซ้ำ (เดือน+ค่า) ไม่ผ่าน', () => {
  assert.equal(bad(p => { p.sex.push(['2026-11', 'F', 1]); }).ok, false);
});
test('ผลรวมแต่ละมิติของเดือนต้องเท่ากับยอดรวม', () => {
  assert.equal(bad(p => { p.sex[0][2] = 2; }).ok, false);
  assert.equal(bad(p => { p.icd[0][2] = 5; }).ok, false);
});
test('pcu รวมเกินยอดรวมของเดือนไม่ได้', () => {
  assert.equal(bad(p => { p.pcu[0][2] = 9; }).ok, false);
});
test('ต้องมีครบทุกมิติ และเป็น array', () => {
  assert.equal(bad(p => { delete p.icd; }).ok, false);
  assert.equal(bad(p => { p.area = 'x'; }).ok, false);
  assert.equal(validatePayload(null, NOW).ok, false);
  assert.equal(validatePayload('x', NOW).ok, false);
});
test('ช่วงว่าง (ไม่มีเคสเลย) ผ่านได้', () => {
  const p = good(); for (const k of ['area', 'pcu', 'sex', 'age', 'site', 'icd', 'referin']) p[k] = [];
  assert.equal(validatePayload(p, NOW).ok, true);
});
test('ฟิลด์แปลกปลอมถูกปฏิเสธ (กันข้อมูลรายบุคคลหลุดมา)', () => {
  assert.equal(bad(p => { p.hn = '0001'; }).ok, false);
  assert.equal(bad(p => { p.patients = []; }).ok, false);
});
test('จำนวนแถวมากเกินไปไม่ผ่าน', () => {
  assert.equal(bad(p => { p.pcu = Array.from({ length: 20001 }, (_, i) => ['2026-11', String(i).padStart(5, '0'), 1]); }).ok, false);
});
