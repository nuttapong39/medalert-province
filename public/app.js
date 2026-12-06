(() => {
  const $ = (id) => document.getElementById(id);
  const th = (n) => Number(n).toLocaleString('th-TH');
  const COLORS = ['#1d4ed8', '#059669', '#d97706', '#7c3aed', '#0891b2', '#dc2626', '#4f46e5', '#65a30d'];
  const monthLabel = (ym) => new Date(ym + '-01T00:00:00').toLocaleDateString('th-TH', { month: 'short', year: '2-digit' });
  const monthShort = (ym) => new Date(ym + '-01T00:00:00').toLocaleDateString('th-TH', { month: 'short' });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let chart = null, data = null, mode = 'hosp';

  function rows(target, items, { max } = {}) {
    const box = $(target); box.replaceChildren();
    const top = max ?? Math.max(1, ...items.map(i => i.n || 0));
    if (!items.length || items.every(i => !i.n && !i.off)) { box.append(el('p', 'note', 'ยังไม่มีข้อมูล')); return; }
    for (const it of items) {
      const r = el('div', 'row' + (it.off ? ' off' : ''));
      r.append(el('span', 'lbl', it.label));
      const bar = el('span', 'bar'); const fill = el('i'); fill.style.width = it.off ? '0%' : Math.round((it.n / top) * 100) + '%'; bar.append(fill);
      r.append(bar, el('span', 'n', it.off ? 'ยังไม่เข้าร่วม' : th(it.n)));
      box.append(r);
    }
  }

  function drawChart() { FX.whenIn(FX.cardOf($('trend')), 'chart', buildChart); }   // วาดเมื่อการ์ดเข้าจอ กราฟจึงงอกให้เห็น
  function buildChart() {
    if (chart) chart.destroy();
    const cfg = { responsive: true, animation: FX.chartAnimation, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: 'คน' } } } };
    if (mode === 'hosp') {
      const t = data.trend, last = t.months.length - 1;
      const sets = t.hospitals.map((h, i) => ({ label: h.name, data: h.data, stack: 's', backgroundColor: (c) => COLORS[i % 8] + (c.dataIndex === last ? '66' : 'ff') }));
      chart = new Chart($('trend'), { type: 'bar', data: { labels: t.months.map(monthLabel), datasets: sets }, options: { ...cfg, scales: { ...cfg.scales, x: { stacked: true, ticks: { maxRotation: 60 } }, y: { ...cfg.scales.y, stacked: true } } } });
      $('trend-note').textContent = 'แท่งจางคือเดือนปัจจุบันที่ยังไม่สิ้นเดือน ตัวเลขยังเพิ่มขึ้นได้ · สีใหม่ที่ปรากฏคือโรงพยาบาลที่เพิ่งเข้าร่วม ไม่ใช่การเพิ่มของผู้ป่วย';
    } else {
      const months = ['2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'].map(monthShort);
      const sets = Object.keys(data.fy_compare).sort().map((fy, i, a) => ({ label: 'ปีงบ ' + fy, data: data.fy_compare[fy], borderColor: i === a.length - 1 ? '#1d4ed8' : '#94a3b8', backgroundColor: 'transparent', tension: .25, spanGaps: false, borderWidth: i === a.length - 1 ? 3 : 2 }));
      chart = new Chart($('trend'), { type: 'line', data: { labels: months, datasets: sets }, options: cfg });
      $('trend-note').textContent = 'เส้นแต่ละเส้นคือหนึ่งปีงบประมาณ (ต.ค.–ก.ย.) เส้นขาดคือเดือนที่ยังมาไม่ถึง';
    }
  }

  let sortKey = 'n', sortDir = -1;
  function drawTable() {
    const d = data.districts.slice();
    const val = (x) => x[sortKey] === null || x[sortKey] === undefined ? null : x[sortKey];
    d.sort((x, y) => {
      if (sortKey === 'name') return sortDir * x.name.localeCompare(y.name, 'th');
      const a = val(x), b = val(y);
      if (a === null && b === null) return x.name.localeCompare(y.name, 'th');
      if (a === null) return 1; if (b === null) return -1;     // ไม่มีข้อมูลอยู่ท้ายเสมอ
      return sortDir * (a - b) || x.name.localeCompare(y.name, 'th');
    });
    const num = (v) => v === null ? '–' : th(v);
    const chg = (v) => { if (v === null) return el('td', 'num', '–'); const c = el('td', 'num ' + (v > 0 ? 'up' : v < 0 ? 'down' : ''), (v > 0 ? '+' : '') + v + '%'); return c; };
    const body = $('dbody'); body.replaceChildren();
    for (const x of d) {
      const tr = el('tr', x.joined ? '' : 'off'), nm = el('td', '', x.name);
      if (!x.joined) { nm.append(el('span', 'badge gray', 'ยังไม่เข้าร่วม')); tr.append(nm, el('td', 'num', '–'), el('td', 'num', '–'), el('td', 'num', '–'), el('td', 'num', '–')); }
      else tr.append(nm, el('td', 'num', th(x.n)), el('td', 'num', num(x.prev)), chg(x.change_pct), el('td', 'num', num(x.last3)));
      body.append(tr);
    }
    const t = data.districts_total, foot = $('dfoot'); foot.replaceChildren();
    const tr = el('tr', 'total'); tr.append(el('td', '', 'รวมอำเภอที่เข้าร่วม'), el('td', 'num', th(t.n)), el('td', 'num', num(t.prev)), chg(t.change_pct), el('td', 'num', th(t.last3)));
    foot.append(tr);
    if (data.outside) { const o = el('tr'); o.append(el('td', '', 'นอกจังหวัด'), el('td', 'num', th(data.outside)), el('td', 'num', '–'), el('td', 'num', '–'), el('td', 'num', '–')); foot.append(o); }
    document.querySelectorAll('#dtable th').forEach(h => h.dataset.dir = h.dataset.k === sortKey ? (sortDir < 0 ? 'desc' : 'asc') : '');
  }
  document.querySelectorAll('#dtable th').forEach(h => h.addEventListener('click', () => {
    sortDir = h.dataset.k === sortKey ? -sortDir : (h.dataset.k === 'name' ? 1 : -1); sortKey = h.dataset.k; drawTable();
  }));

  function render(s) {
    data = s;
    $('demo').hidden = !s.demo;
    $('defv').textContent = s.definition;
    $('coverage').textContent = `เข้าร่วมแล้ว ${s.coverage.hospitals} โรงพยาบาล · ครอบคลุม ${s.coverage.amphoes} จาก ${s.coverage.amphoes_total} อำเภอ`;
    $('updated').textContent = 'ปรับปรุงล่าสุด ' + new Date(s.generated_at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
    const sel = $('fy'); sel.replaceChildren(...s.fy_options.map(f => { const o = el('option', '', 'ปีงบ ' + f); o.value = f; o.selected = f === s.fy; return o; }));
    $('fy-label').textContent = 'ปีงบ ' + s.fy;

    const k = s.kpi;
    $('k-total').textContent = th(k.fy_total);
    const ch = $('k-change'); ch.className = 'k-val';
    if (k.change_pct === null) { ch.textContent = '–'; $('k-prev').textContent = 'ยังไม่มีข้อมูลปีก่อนให้เทียบ'; }
    else { ch.textContent = (k.change_pct > 0 ? '+' : '') + k.change_pct + '%'; if (k.change_pct) ch.classList.add(k.change_pct > 0 ? 'up' : 'down'); $('k-prev').textContent = 'ปีงบก่อนช่วงเดียวกัน ' + th(k.prev_total) + ' คน-เดือน'; }
    $('k-last').textContent = k.last_full_month ? th(k.last_full_month.total) : '–';
    $('k-last-m').textContent = k.last_full_month ? monthLabel(k.last_full_month.ym) : '';
    const ci = $('k-change-ic'); ci.className = 'kpi-icon ' + (k.change_pct > 0 ? 'bg-red' : k.change_pct < 0 ? 'bg-green' : 'bg-amber'); ci.firstChild.textContent = k.change_pct > 0 ? 'trending_up' : k.change_pct < 0 ? 'trending_down' : 'trending_flat';
    $('k-hip').textContent = k.hip_share === null ? '–' : k.hip_share + '%';

    rows('districts', [...s.districts.map(d => ({ label: d.name, n: d.n, off: !d.joined })), ...(s.outside ? [{ label: 'นอกจังหวัด', n: s.outside }] : [])]
      .sort((a, b) => (a.off - b.off) || b.n - a.n));
    rows('sex', [{ label: 'หญิง', n: s.sex.F }, { label: 'ชาย', n: s.sex.M }]);
    rows('age', Object.entries(s.age).map(([l, n]) => ({ label: l + ' ปี', n })));
    const SITE = { S72: 'สะโพก (S72)', S52: 'แขนท่อนล่าง (S52)', S42: 'ต้นแขน (S42)', S22: 'ซี่โครง/อก (S22)', S32: 'สันหลังเอว/เชิงกราน (S32)' };
    rows('site', Object.entries(s.site).map(([c, n]) => ({ label: SITE[c], n })));
    rows('icd', s.top_icd.map(i => ({ label: `${i.code} ${i.name}`, n: i.n })));
    rows('pcu', s.top_pcu.map(i => ({ label: i.name, n: i.n })));

    const tb = $('hosp'); tb.replaceChildren();
    for (const h of s.hospitals) {
      const tr = el('tr'), name = el('td', '', h.name);
      if (h.stale) name.append(el('span', 'badge', 'ข้อมูลอาจไม่ครบ'));
      tr.append(name, el('td', 'num', th(h.fy_total)), el('td', 'num', th(h.sex.F)), el('td', 'num', th(h.sex.M)),
        el('td', 'num', th(h.age['60-69'])), el('td', 'num', th(h.age['70-79'])), el('td', 'num', th(h.age['80+'])),
        el('td', 'num', h.hip_share === null ? '–' : h.hip_share + '%'), el('td', 'num', th(h.referin)),
        el('td', '', h.last_submission ? new Date(h.last_submission).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : 'ยังไม่เคยส่ง'));
      tb.append(tr);
    }
    $('fy-label2').textContent = 'ปีงบ ' + s.fy;
    drawTable();
    drawChart();
    FX.run();
  }

  function load(fy) {
    $('err').hidden = true;
    fetch('/api/stats' + (fy ? '?fy=' + encodeURIComponent(fy) : '')).then(r => { if (!r.ok) throw 0; return r.json(); }).then(render).catch((e) => { console.error("render failed:", e); $("err").hidden = false; });
  }
  $('fy').addEventListener('change', (e) => load(e.target.value));
  for (const [id, m] of [['t-hosp', 'hosp'], ['t-fy', 'fy']]) $(id).addEventListener('click', () => {
    mode = m; $('t-hosp').classList.toggle('on', m === 'hosp'); $('t-fy').classList.toggle('on', m === 'fy');
    $('t-hosp').setAttribute('aria-selected', m === 'hosp'); $('t-fy').setAttribute('aria-selected', m === 'fy'); drawChart();
  });
  load();
})();
