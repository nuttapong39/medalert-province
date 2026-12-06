import { DEFINITION, SCHEMA, START_YM, AGE_BANDS, SITES, ICDS, DIMS, MAX_ROWS, MAX_N, AMPHOES } from './constants.js';

const YM = /^\d{4}-(0[1-9]|1[0-2])$/;
const AMPHOE_CODES = new Set(AMPHOES.map(a => a[0]));
const ALLOWED = new Set(['schema', 'definition', 'medalert_version', 'from', 'to', ...DIMS, 'referin']);
const VALUE_OK = {
  area: v => v === 'OUT' || AMPHOE_CODES.has(v),
  pcu: v => /^\d{5}$/.test(v),
  sex: v => v === 'F' || v === 'M',
  age: v => AGE_BANDS.includes(v),
  site: v => SITES.includes(v),
  icd: v => ICDS.includes(v),
};

export const currentYm = (now) => {
  const t = new Date(now.getTime() + 7 * 3600e3);          // เวลาไทย
  return t.toISOString().slice(0, 7);
};

const fail = (error) => ({ ok: false, error });

/** ตรวจ payload จาก MedAlert — คืน rows แบบ flat [ym, dim, value, n] เมื่อผ่าน */
export function validatePayload(p, now = new Date()) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return fail('รูปแบบข้อมูลไม่ถูกต้อง');
  for (const k of Object.keys(p)) if (!ALLOWED.has(k)) return fail(`ไม่รับฟิลด์ ${k.slice(0, 20)}`);
  if (p.schema !== SCHEMA) return fail('schema ไม่ถูกต้อง');
  if (p.definition !== DEFINITION) return fail('definition ไม่ถูกต้อง');
  if (typeof p.medalert_version !== 'string' || p.medalert_version.length > 40) return fail('medalert_version ไม่ถูกต้อง');
  if (!YM.test(p.from ?? '') || !YM.test(p.to ?? '')) return fail('from/to ต้องเป็น YYYY-MM');
  if (p.from > p.to) return fail('from ต้องไม่เกิน to');
  if (p.from < START_YM) return fail(`from ต้องไม่ก่อน ${START_YM}`);
  if (p.to > currentYm(now)) return fail('to เป็นเดือนในอนาคต');

  const rows = [];
  const totals = {};                                         // dim -> ym -> sum
  let count = 0;
  for (const dim of [...DIMS, 'referin']) {
    const list = p[dim];
    if (!Array.isArray(list)) return fail(`ต้องมี ${dim} เป็น array`);
    count += list.length;
    if (count > MAX_ROWS) return fail('ข้อมูลมีแถวมากเกินไป');
    const seen = new Set();
    totals[dim] = {};
    for (const r of list) {
      const ref = dim === 'referin';
      if (!Array.isArray(r) || r.length !== (ref ? 2 : 3)) return fail(`${dim}: รูปแถวไม่ถูกต้อง`);
      const [ym, a, b] = r;
      const value = ref ? 'all' : a, n = ref ? a : b;
      if (typeof ym !== 'string' || !YM.test(ym) || ym < p.from || ym > p.to) return fail(`${dim}: เดือนอยู่นอกช่วง`);
      if (!ref && (typeof value !== 'string' || !VALUE_OK[dim](value))) return fail(`${dim}: ค่าที่ไม่รู้จัก`);
      if (!Number.isInteger(n) || n < 1 || n > MAX_N) return fail(`${dim}: จำนวนไม่ถูกต้อง`);
      const key = ym + '|' + value;
      if (seen.has(key)) return fail(`${dim}: แถวซ้ำ`);
      seen.add(key);
      totals[dim][ym] = (totals[dim][ym] || 0) + n;
      rows.push([ym, dim, value, n]);
    }
  }
  // ผลรวมของมิติที่ครอบคลุมทุกคนต้องเท่ากันในทุกเดือน และ รพ.สต. ต้องไม่เกินยอดรวม
  const months = new Set(Object.values(totals).flatMap(t => Object.keys(t)));
  for (const ym of months) {
    const base = totals.area[ym] || 0;
    for (const dim of ['sex', 'age', 'site', 'icd']) if ((totals[dim][ym] || 0) !== base) return fail(`${dim}: ผลรวมเดือน ${ym} ไม่เท่ายอดรวม`);
    if ((totals.pcu[ym] || 0) > base) return fail(`pcu: เกินยอดรวมเดือน ${ym}`);
  }
  return { ok: true, rows, from: p.from, to: p.to, version: p.medalert_version };
}
