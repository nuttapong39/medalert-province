import { AMPHOES, START_YM, AGE_BANDS } from './constants.js';
import { currentYm } from './validate.js';

const STALE_MS = 3 * 86400e3;
const round1 = (x) => Math.round(x * 10) / 10;
const sum = (a) => a.reduce((s, x) => s + x, 0);
const share = (n, d) => (d > 0 ? round1(n / d * 100) : null);       // n เป็นกี่ % ของ d
const pct = (n, p) => (p > 0 ? round1((n - p) / p * 100) : null);   // เปลี่ยนแปลงกี่ % จาก p

/** ปีงบประมาณ (พ.ศ.) ของเดือน 'YYYY-MM' — ต.ค. เป็นต้นไปนับเป็นปีงบถัดไป */
export const fyOf = (ym) => { const y = +ym.slice(0, 4), m = +ym.slice(5, 7); return (m >= 10 ? y + 1 : y) + 543; };
const fyMonths = (fy) => Array.from({ length: 12 }, (_, i) => { const m = ((9 + i) % 12) + 1, y = fy - 543 - (m >= 10 ? 1 : 0); return `${y}-${String(m).padStart(2, '0')}`; });
const TOP_N = 10;   // จำนวนอันดับของ ICD-10 และ รพ.สต. ที่แสดง
const addMonths = (ym, k) => { const t = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1)); return t.toISOString().slice(0, 7); };

export async function buildStats(db, { now = new Date(), fy: reqFy, h: reqH } = {}) {
  const cur = currentYm(now), curFy = fyOf(cur), firstFy = fyOf(START_YM);
  const fy = Number.isInteger(+reqFy) && +reqFy >= firstFy && +reqFy <= curFy ? +reqFy : Math.max(firstFy, curFy - 1);  // ค่าเริ่มต้น = ปีงบที่ครบแล้วล่าสุด
  const months = fyMonths(fy);

  const [hospitals, allArea, allAreaVal, allDims, subs, icdNames, pcuNames] = await Promise.all([
    db.query(`select hospcode, name, amphoe from hospitals where active order by name`),
    db.query(`select hospcode, ym, sum(n)::int n from monthly_counts where dim = 'area' group by 1, 2`),
    db.query(`select hospcode, value, ym, sum(n)::int n from monthly_counts where dim = 'area' group by 1, 2, 3`),
    db.query(`select hospcode, dim, value, sum(n)::int n from monthly_counts where ym between $1 and $2 group by 1, 2, 3`, [months[0], months[11]]),
    db.query(`select hospcode, max(received_at) last from submissions group by 1`),
    db.query(`select code, name_th from icd_names`),
    db.query(`select hospcode, name from pcu_names`),
  ]);
  // h = รหัส รพ. ที่ผู้ชมเลือก (ไม่รู้จัก = ดูทั้งจังหวัด) · ทุกยอดด้านล่างกรองตามนี้ ยกเว้นตาราง รพ. และความครอบคลุม
  const picked = hospitals.find(x => x.hospcode === reqH) || null;
  const mine = (rows) => (picked ? rows.filter(r => r.hospcode === picked.hospcode) : rows);
  const area = mine(allArea), areaVal = mine(allAreaVal), dims = mine(allDims);

  const monthly = (h) => Object.fromEntries(area.filter(r => r.hospcode === h).map(r => [r.ym.trim(), r.n]));
  const byYm = {};
  for (const r of area) byYm[r.ym.trim()] = (byYm[r.ym.trim()] || 0) + r.n;
  const fyTotal = (f) => sum(fyMonths(f).map(m => byYm[m] || 0));

  // KPI
  const idx = fy === curFy ? months.indexOf(cur) : 11;
  const prevMonths = fyMonths(fy - 1).slice(0, idx + 1);
  const total = sum(months.map(m => byYm[m] || 0)), prev = sum(prevMonths.map(m => byYm[m] || 0));
  // ดู รพ. เดียวใช้เดือนเดียวกับทั้งจังหวัด (เดือนที่ รพ. ไม่มีผู้ป่วย = 0) · ยังไม่มีข้อมูลเลย = ไม่แสดง
  const lastFull = area.length ? allArea.map(r => r.ym.trim()).filter(m => m < cur).sort().at(-1) : undefined;
  const sumDim = (dim, value) => sum(dims.filter(r => r.dim === dim && (value === undefined || r.value === value)).map(r => r.n));
  const hip = sumDim('site', 'S72');

  // ดู รพ. เดียว: คำนวณค่าของทั้งจังหวัดช่วงเดียวกันไว้เทียบ
  let province = null;
  if (picked) {
    const sumIn = (ms) => sum(allArea.filter(r => ms.includes(r.ym.trim())).map(r => r.n));
    const all = sumIn(months), allHip = sum(allDims.filter(r => r.dim === 'site' && r.value === 'S72').map(r => r.n));
    province = { share_pct: share(total, all), change_pct: pct(all, sumIn(prevMonths)), hip_share: share(allHip, all) };
  }

  // กราฟแนวโน้ม 36 เดือนล่าสุด แยกตาม รพ.
  const win = Array.from({ length: 36 }, (_, i) => addMonths(cur, i - 35));
  const trendHosp = (picked ? [picked] : hospitals).map(h => { const m = monthly(h.hospcode); return { hospcode: h.hospcode, name: h.name, data: win.map(x => m[x] || 0) }; });

  const compare = {};
  for (const f of [fy - 1, fy]) if (f >= firstFy - 1) compare[f] = fyMonths(f).map(m => (m > cur ? null : byYm[m] || 0));

  // รายอำเภอที่อยู่ของผู้ป่วย
  const areaN = {}; for (const r of dims) if (r.dim === 'area') areaN[r.value] = (areaN[r.value] || 0) + r.n;
  const joinedAmphoe = new Set(hospitals.map(h => h.amphoe).filter(Boolean));
  const areaYm = {}; for (const r of areaVal) { const m = (areaYm[r.value] ||= {}), k = r.ym.trim(); m[k] = (m[k] || 0) + r.n; }
  const last3m = [-3, -2, -1].map(k => addMonths(cur, k));
  const districts = AMPHOES.map(([code, name]) => {
    const joined = joinedAmphoe.has(code), m = areaYm[code] || {};
    const prevN = sum(prevMonths.map(x => m[x] || 0)), n = areaN[code] || 0;
    return { code, name, joined, n, prev: joined ? prevN : null, change_pct: joined ? pct(n, prevN) : null, last3: joined ? sum(last3m.map(x => m[x] || 0)) : null };
  });
  const joinedD = districts.filter(d => d.joined);
  const dTotal = { n: sum(joinedD.map(d => d.n)), prev: sum(joinedD.map(d => d.prev)), last3: sum(joinedD.map(d => d.last3)) };
  dTotal.change_pct = pct(dTotal.n, dTotal.prev);

  const tally = (dim) => { const o = {}; for (const r of dims) if (r.dim === dim) o[r.value] = (o[r.value] || 0) + r.n; return o; };
  const top = (dim, names) => Object.entries(tally(dim)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, TOP_N)
    .map(([code, n]) => ({ code, name: names.get(code) || code, n }));
  const sex = tally('sex'), age = tally('age'), site = tally('site');

  const lastSub = Object.fromEntries(subs.map(s => [s.hospcode, new Date(s.last)]));
  return {
    hospital: picked && { hospcode: picked.hospcode, name: picked.name },
    province,
    generated_at: now.toISOString(),
    definition: 'pc-1',
    demo: process.env.DEMO === '1',
    period: { from: months[0], to: fy === curFy ? cur : months[11], partial: fy === curFy },   // ช่วงเดือนของยอดที่แสดง (ปีงบที่เลือก)
    fy, fy_options: Array.from({ length: curFy - firstFy + 1 }, (_, i) => curFy - i),
    coverage: { hospitals: hospitals.length, amphoes: joinedAmphoe.size, amphoes_total: AMPHOES.length },
    kpi: {
      fy_total: total, prev_total: prev, change_pct: pct(total, prev),
      last_full_month: lastFull ? { ym: lastFull, total: byYm[lastFull] || 0 } : null,
      hip_share: share(hip, total),
    },
    trend: { months: win, partial_ym: cur, hospitals: trendHosp },
    fy_compare: compare,
    districts, districts_total: { n: dTotal.n, prev: dTotal.prev, change_pct: dTotal.change_pct, last3: dTotal.last3 }, outside: areaN.OUT || 0,
    sex: { F: sex.F || 0, M: sex.M || 0 },
    age: Object.fromEntries(AGE_BANDS.map(b => [b, age[b] || 0])),
    site: Object.fromEntries(['S72', 'S52', 'S42', 'S22', 'S32'].map(s => [s, site[s] || 0])),
    top_icd: top('icd', new Map(icdNames.map(r => [r.code, r.name_th]))),
    top_pcu: top('pcu', new Map(pcuNames.map(r => [r.hospcode, r.name]))),
    hospitals: hospitals.map(h => {
      const of = (dim, v) => sum(allDims.filter(r => r.hospcode === h.hospcode && r.dim === dim && (v === undefined || r.value === v)).map(r => r.n));
      const t = of('area');
      return {
      hospcode: h.hospcode, name: h.name,
      fy_total: t,
      sex: { F: of('sex', 'F'), M: of('sex', 'M') },
      age: Object.fromEntries(AGE_BANDS.map(b => [b, of('age', b)])),
      hip_share: share(of('site', 'S72'), t),
      referin: sum(allDims.filter(r => r.hospcode === h.hospcode && r.dim === 'referin').map(r => r.n)),
      last_submission: lastSub[h.hospcode] ? lastSub[h.hospcode].toISOString() : null,
      stale: !lastSub[h.hospcode] || now - lastSub[h.hospcode] > STALE_MS,
    }; }),
  };
}
