(() => {
  const $ = (id) => document.getElementById(id);
  const th = (n) => Number(n).toLocaleString('th-TH');
  const COLORS = ['#059669', '#0369a1', '#7c3aed', '#d97706', '#9f1239', '#0e7490', '#ea580c', '#dc2626'];
  Chart.defaults.font.family = "Kanit, system-ui, sans-serif"; Chart.defaults.color = '#64748b';
  const monthLabel = (ym) => new Date(ym + '-01T00:00:00').toLocaleDateString('th-TH', { month: 'short', year: '2-digit' });
  const monthShort = (ym) => new Date(ym + '-01T00:00:00').toLocaleDateString('th-TH', { month: 'short' });
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let chart = null, data = null, scope = 'total', range = '12';
  const hFromUrl = () => new URLSearchParams(location.search).get('h') || '';
  let hos = hFromUrl();   // รหัส รพ. ที่กำลังดู ('' = ทั้งจังหวัด) อยู่ใน URL จึงบันทึก/ส่งลิงก์ต่อได้
  let fy = '';            // ปีงบที่ผู้ชมเลือก ('' = ค่าเริ่มต้นจากเซิร์ฟเวอร์)
  const urlFor = (h) => location.pathname + (h ? '?h=' + encodeURIComponent(h) : '');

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

  // ชื่อยาวใช้ตัวย่อ: โรงพยาบาลส่งเสริมสุขภาพตำบล → รพ.สต.
  const abbr = (n) => String(n).replace(/โรงพยาบาลส่งเสริมสุขภาพตำบล\s*/g, 'รพ.สต.').replace(/โรงพยาบาล\s*/g, 'รพ.').trim();

  // ชื่อภาษาไทยยาว: แบ่งเป็น 2 บรรทัดตามขอบเขตคำ (Intl.Segmenter) ให้ความยาวสองบรรทัดใกล้เคียงกัน
  const twoLines = (t) => {
    if (t.length <= 14) return [t];
    let words;
    try { words = [...new Intl.Segmenter('th', { granularity: 'word' }).segment(t)].map(x => x.segment); } catch (e) { words = t.split(''); }
    let best = 0, bestDiff = Infinity, acc = 0;
    for (let i = 0; i < words.length - 1; i++) { acc += words[i].length; const d = Math.abs(acc - (t.length - acc)); if (d < bestDiff) { bestDiff = d; best = acc; } }
    return best ? [t.slice(0, best).trim(), t.slice(best).trim()] : [t];
  };
  const wrapPcu = (t) => { const m = /^(รพ\.สต\.)(.+)$/.exec(t), rest = m ? m[2] : t, head = m ? [m[1]] : []; return [...head, ...(rest.length > 13 && rest.includes(' ') ? (() => { const cut = rest.lastIndexOf(' ', 13) > 0 ? rest.lastIndexOf(' ', 13) : rest.indexOf(' '); return [rest.slice(0, cut), rest.slice(cut + 1)]; })() : [rest])].filter(Boolean); };

  // ข้อความช่วงเวลาของยอดในการ์ด เช่น "ช่วงเวลา: ต.ค. 2569 – ธ.ค. 2569 (ปีงบ 2570) · เดือนล่าสุดยังไม่ครบเดือน"
  const ymTh = (ym) => new Date(ym + '-01T00:00:00').toLocaleDateString('th-TH', { month: 'short', year: 'numeric' });
  function period(id) {
    const p = data.period, box = $(id + '-period'); box.replaceChildren(el('span', 'msi', 'date_range'));
    const t = el('span'); t.append('ช่วงเวลา: '); t.append(el('b', '', ymTh(p.from) + ' – ' + ymTh(p.to)));
    t.append(` (ปีงบ ${data.fy})` + (p.partial ? ' · เดือนล่าสุดยังไม่ครบเดือน' : '')); box.append(t);
  }

  // กราฟแท่งแนวตั้ง 10 อันดับ: items = [{ lines: [บรรทัดใต้แท่ง], title: หัวข้อ tooltip, n }]
  const hb = {};
  function hbar(id, items, fontSize) {
    const box = $(id + '-box'), cv = $(id + '-c'), values = items.map(i => i.n);
    box.querySelectorAll('.note').forEach(e => e.remove());
    if (hb[id]) { hb[id].destroy(); hb[id] = null; }
    period(id);
    // ไม่มีข้อมูล: งานว่างทับงานวาดที่ยังรอการ์ดเข้าจอ ไม่งั้นกราฟของ รพ. ก่อนหน้าจะโผล่มา
    if (!items.length) { FX.whenIn(FX.cardOf(box), 'hb-' + id, () => {}); cv.hidden = true; box.style.height = 'auto'; cv.parentElement.style.height = 'auto'; cv.parentElement.style.minWidth = '0'; box.append(el('p', 'note', 'ยังไม่มีข้อมูล')); return; }
    cv.hidden = false; box.style.height = 'auto'; const inn = cv.parentElement; inn.style.height = '380px'; inn.style.minWidth = items.length * (id === 'icd' ? 96 : 84) + 'px';   // จอแคบ: กราฟกว้างพอให้ชื่อไม่ซ้อน แล้วเลื่อนดูด้านข้าง
    FX.whenIn(FX.cardOf(box), 'hb-' + id, () => {
      if (hb[id]) hb[id].destroy();
      const labelPlugin = { id: 'hbl', afterDatasetsDraw(c) {
        const { ctx } = c; ctx.save(); ctx.fillStyle = '#334155'; ctx.font = '500 13px Kanit'; ctx.textAlign = 'center';
        c.getDatasetMeta(0).data.forEach((bar, i) => ctx.fillText(th(values[i]), bar.x, bar.y - 7));
        ctx.restore();
      } };
      hb[id] = new Chart(cv, { type: 'bar', plugins: [labelPlugin],
        data: { labels: items.map(i => i.lines), datasets: [{ data: values, backgroundColor: '#059669', hoverBackgroundColor: '#047857', borderRadius: 6, maxBarThickness: 64 }] },
        options: { responsive: true, maintainAspectRatio: false, animation: FX.chartAnimation, layout: { padding: { top: 24 } },
          interaction: { mode: 'index', intersect: false },
          plugins: { legend: { display: false }, tooltip: { enabled: true, padding: 10, titleFont: { size: 13 }, bodyFont: { size: 13 },
            callbacks: { title: (c) => items[c[0].dataIndex].title, label: (c) => th(c.parsed.y) + ' คน-เดือน' } } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#eef2f7' }, title: { display: true, text: 'คน-เดือน' } },
            x: { grid: { display: false }, ticks: { autoSkip: false, maxRotation: 0, minRotation: 0, font: { size: fontSize } } } } } });
    });
  }

  function drawChart() { FX.whenIn(FX.cardOf($('trend')), 'chart', buildChart); }   // วาดเมื่อการ์ดเข้าจอ กราฟจึงงอกให้เห็น

  const sum = (a) => a.reduce((x, y) => x + (y || 0), 0);
  const pct = (cur, prev) => prev > 0 ? Math.round((cur - prev) / prev * 1000) / 10 : null;
  const arrow = (v) => v === null ? '–' : (v > 0 ? '▲ ' : v < 0 ? '▼ ' : '') + Math.abs(v) + '%';
  const statBox = (title, big, unit, lines) => {
    const box = $('tr-stats'); box.replaceChildren(el('div', 't', title));
    const b = el('div', 'tr-big', big); b.append(el('small', '', unit)); box.append(b);
    for (const [txt, strong, cls] of lines) { const d = el('div', 's', txt + ' '); d.append(el('b', cls || '', strong)); box.append(d); }
  };
  const legend = (items) => { const lg = $('tr-legend'); lg.replaceChildren(); for (const [cls, style, text] of items) { const sp = el('span'); const i = el('i', cls); if (style) { if (cls === 'lg-line') i.style.borderTopColor = style; else i.style.background = style; } sp.append(i, text); lg.append(sp); } };
  // ตัวเลขเหนือแท่ง (เฉพาะกราฟแท่งคู่) — ปีนี้สีเข้ม ปีก่อนสีเทา
  const valueLabels = { id: 'vl', afterDatasetsDraw(c) {
    if (!c.options.plugins.vl || !c.options.plugins.vl.on) return;
    const { ctx } = c; ctx.save(); ctx.font = '500 11px Kanit'; ctx.textAlign = 'center';
    c.data.datasets.forEach((ds, di) => {
      if (ds.type && ds.type !== 'bar') return;
      ctx.fillStyle = ds.vlColor || '#334155';
      c.getDatasetMeta(di).data.forEach((bar, i) => { const v = ds.data[i]; if (v > 0) ctx.fillText(v, bar.x, bar.y - 5); });
    });
    ctx.restore();
  } };
  // กล่องข้อมูลตอนชี้: บอกส่วนต่างเทียบปีก่อนท้ายกล่อง
  const diffFooter = (cur, prev) => (items) => {
    const i = items[0].dataIndex, c = cur[i], p = prev[i];
    if (c === null || c === undefined || p === null || p === undefined) return '';
    const d = c - p, pc = pct(c, p);
    return 'เทียบปีก่อน ' + (d > 0 ? '+' : '') + d + (pc === null ? '' : ' (' + (pc > 0 ? '+' : '') + pc + '%)');
  };
  const PRIOR = '#94a3b8';
  // กราฟแท่งคู่กว้างขั้นต่ำ แล้วเลื่อนดูด้านข้างได้บนจอแคบ (ไม่ให้แท่งบีบ/ตัวเลขทับกัน)
  const trendWidth = (px) => { const w = $('trend').parentElement; w.style.minWidth = px ? px + 'px' : ''; };

  function buildChart() {
    if (chart) chart.destroy();
    const base = { responsive: true, maintainAspectRatio: false, animation: FX.chartAnimation, interaction: { mode: 'index', intersect: false }, layout: { padding: { top: 16 } },   // ที่ว่างให้ตัวเลขบนแท่งสูงสุด
      plugins: { legend: { display: false }, vl: { on: false } },
      scales: { x: { grid: { display: false }, ticks: { maxRotation: 60 } }, y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: '#eef2f7' }, title: { display: true, text: 'คน' } } } };
    trendWidth(0);
    if (range === 'fy') {
      const y0 = data.fy - 544;                                               // ต.ค. ของปีงบนี้อยู่ปี ค.ศ. = (พ.ศ.ปีงบ − 543) − 1
      const fyYm = Array.from({ length: 12 }, (_, i) => i < 3 ? `${y0}-${10 + i}` : `${y0 + 1}-${String(i - 2).padStart(2, '0')}`);
      const noPrev = data.fy - 1 < Math.min(...data.fy_options);               // ปีก่อนหน้าข้อมูลที่เริ่มเก็บ = ไม่มีให้เทียบ ไม่ใช่ 0
      const cur = data.fy_compare[data.fy] || [], prv = noPrev ? cur.map(() => null) : (data.fy_compare[data.fy - 1] || cur.map(() => null));
      const isPart = (i) => fyYm[i] === data.trend.partial_ym;
      const sets = [
        { type: 'bar', label: 'ปีงบ ' + (data.fy - 1), data: prv, backgroundColor: PRIOR, vlColor: '#64748b', borderRadius: 3, maxBarThickness: 24 },
        { type: 'bar', label: 'ปีงบ ' + data.fy, data: cur, backgroundColor: (c) => isPart(c.dataIndex) ? '#05966955' : '#059669', borderRadius: 3, maxBarThickness: 24 }];
      chart = new Chart($('trend'), { data: { labels: fyYm.map(monthShort), datasets: sets }, plugins: [valueLabels],
        options: { ...base, plugins: { ...base.plugins, vl: { on: true }, tooltip: { callbacks: { footer: diffFooter(cur, prv) } } } } });
      trendWidth(780);
      const k = data.kpi;
      statBox('ยอดสะสมปีงบ ' + data.fy, th(k.fy_total), 'คน-เดือน', [['เทียบช่วงเดียวกันปีก่อน', arrow(k.change_pct), k.change_pct > 0 ? 'up' : k.change_pct < 0 ? 'down' : '']]);
      legend([['lg-bar', '#059669', 'ปีงบ ' + data.fy], ['lg-bar', PRIOR, 'ปีงบ ' + (data.fy - 1)], ['lg-part', null, 'ยังไม่ครบเดือน']]);
      $('trend-note').textContent = 'แท่งคู่แต่ละเดือน: เทา = ปีงบก่อน เขียว = ปีงบนี้ (ต.ค.–ก.ย.) แท่งเขียวจางคือเดือนปัจจุบันที่ยังไม่สิ้นเดือน เดือนที่ยังมาไม่ถึงไม่มีแท่ง';
      return;
    }
    const t = data.trend, all = t.months, n = range === '12' ? 12 : all.length, from = all.length - n;
    const totals = all.map((_, i) => sum(t.hospitals.map(h => h.data[i])));
    const idx = Array.from({ length: n }, (_, i) => from + i), labels = idx.map(i => monthLabel(all[i]));
    const partial = (i) => all[i] === t.partial_ym;
    if (scope === 'total' && n <= 12) {
      const curD = idx.map(i => totals[i]), prvD = idx.map(i => i - 12 >= 0 ? totals[i - 12] : null);
      const prev = { type: 'bar', label: 'ปีก่อน', data: prvD, backgroundColor: PRIOR, vlColor: '#64748b', borderRadius: 3, maxBarThickness: 24 };
      const bars = { type: 'bar', label: 'ช่วงนี้', data: curD, borderRadius: 3, maxBarThickness: 24, backgroundColor: (c) => partial(idx[c.dataIndex]) ? '#05966955' : '#059669' };
      chart = new Chart($('trend'), { data: { labels, datasets: [prev, bars] }, plugins: [valueLabels],
        options: { ...base, plugins: { ...base.plugins, vl: { on: true }, tooltip: { callbacks: { footer: diffFooter(curD, prvD) } } } } });
      trendWidth(780);
      legend([['lg-bar', '#059669', 'ช่วงนี้'], ['lg-bar', PRIOR, 'ปีก่อน (เดือนเดียวกัน)'], ['lg-part', null, 'ยังไม่ครบเดือน']]);
    } else if (scope === 'total') {
      const bars = { type: 'bar', label: 'ช่วงนี้', data: idx.map(i => totals[i]), order: 1, borderRadius: 4, maxBarThickness: 46,
        backgroundColor: (c) => partial(idx[c.dataIndex]) ? '#05966955' : '#059669' };
      const prev = { type: 'line', label: 'ปีก่อน', data: idx.map(i => i - 12 >= 0 ? totals[i - 12] : null), order: 0, borderColor: PRIOR, backgroundColor: PRIOR, borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, tension: .25, spanGaps: false };
      chart = new Chart($('trend'), { data: { labels, datasets: [bars, prev] }, options: base });
      legend([['lg-bar', '#059669', 'ช่วงนี้'], ['lg-line', null, 'ปีก่อน'], ['lg-part', null, 'ยังไม่ครบเดือน']]);
    } else {
      const sets = t.hospitals.map((h, k) => ({ label: h.name, data: idx.map(i => h.data[i]), stack: 's', borderRadius: 2, maxBarThickness: 46, backgroundColor: (c) => COLORS[k % COLORS.length] + (partial(idx[c.dataIndex]) ? '66' : 'ff') }));
      chart = new Chart($('trend'), { type: 'bar', data: { labels, datasets: sets }, options: { ...base, plugins: { ...base.plugins, legend: { display: true, position: 'bottom' } }, scales: { ...base.scales, x: { ...base.scales.x, stacked: true }, y: { ...base.scales.y, stacked: true } } } });
      legend([]);
    }
    // กล่องสรุป: นับเฉพาะเดือนที่ครบ เทียบกับเดือนเดียวกันของปีก่อน (เท่าที่มีข้อมูลปีก่อน)
    const done = idx.filter(i => !partial(i)), withPrev = done.filter(i => i - 12 >= 0);
    const tot = sum(done.map(i => totals[i])), cur = sum(withPrev.map(i => totals[i])), pv = sum(withPrev.map(i => totals[i - 12]));
    const ch = pct(cur, pv);
    statBox('รวมในช่วงที่เลือก', th(tot), 'คน-เดือน', [['เฉลี่ย', (done.length ? (tot / done.length).toFixed(1) : '–') + ' ต่อเดือน'], ['เทียบปีก่อน', arrow(ch), ch > 0 ? 'up' : ch < 0 ? 'down' : '']]);
    $('trend-note').textContent = 'แท่งจางคือเดือนปัจจุบันที่ยังไม่สิ้นเดือน (ไม่นับในสรุป) ตัวเลขยังเพิ่มขึ้นได้' + (data.hospital ? '' : ' · สีใหม่ที่ปรากฏในมุมมองแยกตาม รพ. คือโรงพยาบาลที่เพิ่งเข้าร่วม ไม่ใช่การเพิ่มของผู้ป่วย');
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

  const dateTime = (iso) => new Date(iso).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
  const sentText = (h) => h.last_submission ? 'ส่งยอดล่าสุด ' + dateTime(h.last_submission) : 'ยังไม่เคยส่งยอด';
  const compare = (id, value, text) => { const e = $(id); e.hidden = !data.province || value === null; e.textContent = e.hidden ? '' : text; };
  const mark = (attr, value) => document.querySelectorAll('[data-' + attr + ']').forEach((x) => { const on = x.dataset[attr] === value; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });

  // สลับระหว่างภาพรวมจังหวัดกับ รพ. เดียว: หัวข้อ แถบบอกสถานะ และส่วนที่ใช้ได้เฉพาะภาพรวม
  function drawScope(s) {
    const one = s.hospital, info = one && s.hospitals.find(h => h.hospcode === one.hospcode), place = one ? abbr(one.name) : 'จังหวัดน่าน';
    if (hos && !one) { hos = ''; history.replaceState(null, '', urlFor('')); }   // รหัสใน URL ไม่รู้จัก
    document.title = one ? place + ' · ผู้สูงอายุกระดูกหัก' : 'ผู้สูงอายุกระดูกหัก · น่าน';   // ชื่อบุ๊กมาร์กแยกตาม รพ.
    $('hos').replaceChildren(...[{ hospcode: '', name: 'ทั้งจังหวัด' }, ...s.hospitals].map((h) => { const o = el('option', '', abbr(h.name)); o.value = h.hospcode; o.selected = h.hospcode === hos; return o; }));
    $('place').textContent = place;
    $('sb-scope').textContent = one ? place : 'ภาพรวมจังหวัด';
    $('crumb-h').textContent = place; $('crumb-h').hidden = $('crumb-sep').hidden = !one;
    $('scope').hidden = !one;
    if (one) { $('scope-title').textContent = 'กำลังดูเฉพาะผู้ป่วยที่รักษาใน ' + place; $('scope-link').textContent = location.origin + urlFor(one.hospcode); }
    $('coverage').textContent = one ? (info.stale ? 'ข้อมูลอาจไม่ครบ · ' : '') + sentText(info)
      : `เข้าร่วมแล้ว ${s.coverage.hospitals} โรงพยาบาล · ครอบคลุม ${s.coverage.amphoes} จาก ${s.coverage.amphoes_total} อำเภอ`;
    document.querySelectorAll('.at').forEach((e) => { e.textContent = one ? ' · ' + place : ''; });
    $('area-title').textContent = one ? 'ผู้ป่วยของ ' + place + ' อาศัยอยู่อำเภอใด' : 'รายอำเภอที่อยู่ของผู้ป่วย';
    $('note-one').hidden = !one; $('note-all').hidden = !!one;
    $('sec-compare').hidden = $('sb-compare').hidden = $('seg-scope').hidden = !!one;
    if (one) { scope = 'total'; mark('scope', scope); }
  }

  function render(s) {
    data = s;
    $('demo').hidden = !s.demo;
    $('yr').textContent = new Date().getFullYear() + 543;
    drawScope(s);
    $('updated').textContent = 'ปรับปรุงล่าสุด ' + dateTime(s.generated_at);
    const sel = $('fy'); sel.replaceChildren(...s.fy_options.map(f => { const o = el('option', '', 'ปีงบ ' + f); o.value = f; o.selected = f === s.fy; return o; }));
    $('fy-label').textContent = 'ปีงบ ' + s.fy;

    const k = s.kpi;
    $('k-total').textContent = th(k.fy_total);
    const ch = $('k-change'); ch.className = 'k-val';
    if (k.change_pct === null) { ch.textContent = '–'; $('k-prev').textContent = 'ยังไม่มีข้อมูลปีก่อนให้เทียบ'; }
    else { ch.textContent = (k.change_pct > 0 ? '+' : '') + k.change_pct + '%'; if (k.change_pct) ch.classList.add(k.change_pct > 0 ? 'up' : 'down'); $('k-prev').textContent = 'ปีงบก่อนช่วงเดียวกัน ' + th(k.prev_total) + ' คน-เดือน'; }
    $('k-last').textContent = k.last_full_month ? th(k.last_full_month.total) : '–';
    // รพ. ที่ขาดส่ง: 0 อาจแปลว่ายังไม่ได้ส่ง จึงต้องบอกที่การ์ดด้วย
    const late = s.hospital && s.hospitals.some(h => h.hospcode === s.hospital.hospcode && h.stale);
    $('k-last-m').textContent = k.last_full_month ? monthLabel(k.last_full_month.ym) + (late ? ' · ข้อมูลอาจไม่ครบ' : '') : '';
    const ci = $('k-change-ic'); ci.className = 'kpi-icon ' + (k.change_pct > 0 ? 'bg-red' : k.change_pct < 0 ? 'bg-green' : 'bg-amber'); ci.firstChild.textContent = k.change_pct > 0 ? 'trending_up' : k.change_pct < 0 ? 'trending_down' : 'trending_flat';
    $('k-hip').textContent = k.hip_share === null ? '–' : k.hip_share + '%';
    const p = s.province || {};
    compare('c-total', p.share_pct, 'คิดเป็น ' + p.share_pct + '% ของทั้งจังหวัด');
    compare('c-change', p.change_pct, 'ทั้งจังหวัด ' + (p.change_pct > 0 ? '+' : '') + p.change_pct + '%');
    compare('c-hip', p.hip_share, 'ทั้งจังหวัด ' + p.hip_share + '%');

    const areas = s.hospital ? s.districts.filter(d => d.n) : s.districts;
    rows('districts', [...areas.map(d => ({ label: d.name, n: d.n, off: !s.hospital && !d.joined })), ...(s.outside ? [{ label: 'นอกจังหวัด', n: s.outside }] : [])]
      .sort((a, b) => (a.off - b.off) || b.n - a.n));
    rows('sex', [{ label: 'หญิง', n: s.sex.F }, { label: 'ชาย', n: s.sex.M }]);
    rows('age', Object.entries(s.age).map(([l, n]) => ({ label: l + ' ปี', n })));
    const SITE = { S72: 'สะโพก (S72)', S52: 'แขนท่อนล่าง (S52)', S42: 'ต้นแขน (S42)', S22: 'ซี่โครง/อก (S22)', S32: 'สันหลังเอว/เชิงกราน (S32)' };
    rows('site', Object.entries(s.site).map(([c, n]) => ({ label: SITE[c], n })));
    hbar('icd', s.top_icd.map(i => ({ lines: [i.code, ...twoLines(i.name)], title: i.code + ' ' + i.name, n: i.n })), 11);   // รหัส + ชื่อภาษาไทย 2 บรรทัด
    hbar('pcu', s.top_pcu.map(i => ({ lines: wrapPcu(abbr(i.name)), title: abbr(i.name), n: i.n })), 12);

    const tb = $('hosp'); tb.replaceChildren();
    for (const h of s.hospitals) {
      const tr = el('tr', h.hospcode === hos ? 'sel' : ''), name = el('td', 'hname');
      const dot = el('span', 'live-dot' + (h.stale ? '' : ' on')); dot.title = sentText(h); dot.setAttribute('aria-hidden', 'true');
      const link = el('button', 'hlink', h.name); link.type = 'button'; link.addEventListener('click', () => pick(h.hospcode));
      name.append(dot, link);
      if (h.stale) name.append(el('span', 'badge', 'ข้อมูลอาจไม่ครบ'));
      else name.append(el('span', 'badge live', 'Active'));
      tr.append(name, el('td', 'num', th(h.fy_total)), el('td', 'num', th(h.sex.F)), el('td', 'num', th(h.sex.M)),
        el('td', 'num', th(h.age['60-69'])), el('td', 'num', th(h.age['70-79'])), el('td', 'num', th(h.age['80+'])),
        el('td', 'num', h.hip_share === null ? '–' : h.hip_share + '%'), el('td', 'num', th(h.referin)),
        el('td', '', h.last_submission ? dateTime(h.last_submission) : 'ยังไม่เคยส่ง'));
      tb.append(tr);
    }
    $('fy-label2').textContent = 'ปีงบ ' + s.fy;
    drawTable();
    drawChart();
    FX.run();
  }

  let seq = 0;   // กดสลับเร็ว ๆ: แสดงเฉพาะคำตอบของคำขอล่าสุด
  function load() {
    $('err').hidden = true;
    const q = new URLSearchParams(), req = ++seq;
    if (fy) q.set('fy', fy);
    if (hos) q.set('h', hos);
    const qs = q.toString();
    fetch('/api/stats' + (qs ? '?' + qs : '')).then(r => { if (!r.ok) throw 0; return r.json(); }).then((s) => { if (req === seq) render(s); })
      .catch((e) => {
        if (req !== seq) return;
        console.error("render failed:", e); $("err").hidden = false;
        if (!data) return;
        // ให้ URL และช่องเลือกตรงกับข้อมูลที่ยังแสดงอยู่ จะได้เลือกใหม่เพื่อลองอีกครั้งได้
        hos = data.hospital ? data.hospital.hospcode : ''; fy = data.fy;
        history.replaceState(null, '', urlFor(hos)); $('hos').value = hos; $('fy').value = fy;
      });
  }
  function pick(h) {
    if (h === hos) return;
    hos = h;
    history.pushState(null, '', urlFor(h));
    window.scrollTo({ top: 0 });
    load();
  }
  $('hos').addEventListener('change', (e) => pick(e.target.value));
  $('back').addEventListener('click', () => pick(''));
  $('copy').addEventListener('click', () => {
    const done = (text) => { $('copy').textContent = text; setTimeout(() => { $('copy').textContent = 'คัดลอกลิงก์'; }, 2500); };
    navigator.clipboard.writeText($('scope-link').textContent).then(() => done('คัดลอกแล้ว ✓'), () => done('คัดลอกไม่ได้'));
  });
  // ปุ่มย้อนกลับของเบราว์เซอร์ (การกดเมนูในหน้าก็ยิง popstate แต่ h ไม่เปลี่ยน จึงไม่โหลดซ้ำ)
  addEventListener('popstate', () => { if (hFromUrl() !== hos) { hos = hFromUrl(); load(); } });
  $('fy').addEventListener('change', (e) => { fy = e.target.value; load(); });
  const seg = (attr, set) => document.querySelectorAll('[data-' + attr + ']').forEach((b) => b.addEventListener('click', () => {
    set(b.dataset[attr]);
    mark(attr, b.dataset[attr]);
    drawChart();
  }));
  // มุมมอง "เทียบปีงบ" ไม่มีโหมดแยกตาม รพ. — กดสลับ รวม/แยก ขณะอยู่มุมมองนั้นให้กลับไปมุมมอง 12 เดือน (ไม่ใช่ปุ่มกดแล้วไม่เปลี่ยนอะไร)
  seg('scope', (v) => {
    scope = v;
    if (range === 'fy') { range = '12'; mark('range', range); }
  });
  seg('range', (v) => { range = v; });

  // นาฬิกา/วันที่ไทยบน topbar
  const tick = () => { const d = new Date();
    $('clock-d').textContent = d.toLocaleDateString('th-TH-u-ca-buddhist', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    $('clock-t').textContent = 'เวลา ' + d.toLocaleTimeString('th-TH', { hour12: false }) + ' น.'; };
  tick(); setInterval(tick, 1000);

  // sidebar: เปิด/ปิดบนมือถือ + ไฮไลต์ส่วนที่กำลังอ่าน
  const sb = $('sb'), ov = $('sbOverlay'), toggle = (open) => { sb.classList.toggle('open', open); ov.classList.toggle('open', open); };
  $('burger').addEventListener('click', () => toggle(!sb.classList.contains('open')));
  ov.addEventListener('click', () => toggle(false));
  sb.querySelectorAll('a[data-sec]').forEach((a) => a.addEventListener('click', () => toggle(false)));
  if ('IntersectionObserver' in window) {
    const links = [...sb.querySelectorAll('a[data-sec]')], seen = new Map();
    const spy = new IntersectionObserver((es) => {
      es.forEach((e) => seen.set(e.target.id, e.isIntersecting ? e.boundingClientRect.top : null));
      const cur = [...seen].filter(([, t]) => t !== null).sort((a, b) => a[1] - b[1])[0];
      links.forEach((l) => l.classList.toggle('on', !!cur && l.dataset.sec === cur[0]));
    }, { rootMargin: '-70px 0px -55% 0px' });
    links.forEach((l) => { const t = $(l.dataset.sec); if (t) spy.observe(t); });
  }
  load();
})();
