/* effect ตอนเปิดหน้า: การ์ดเลื่อนขึ้นเมื่อเข้าจอ (ครั้งเดียวต่อการ์ด) · ตัวเลขวิ่งนับ · แถบยืด · กราฟงอกจากฐาน
   ปิดทั้งหมดเมื่อผู้ใช้ตั้งค่า "ลดการเคลื่อนไหว" — ตัวเลขและกราฟแสดงค่าจริงทันที */
(() => {
  const ok = !matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window;
  if (ok) document.documentElement.classList.add('fx');
  const seen = new WeakSet(), pending = new WeakMap();   // การ์ด -> Map(คีย์ -> งานที่รอ)
  const cardOf = (e) => e.closest('.card');

  function reveal(card) {
    if (seen.has(card)) return;
    seen.add(card); card.classList.add('in');
    const jobs = pending.get(card); pending.delete(card);
    if (jobs) jobs.forEach((fn) => fn());
  }
  // รันเมื่อการ์ดเข้าจอแล้ว (ถ้าเข้าแล้วรันทันที) · คีย์เดิมที่รออยู่ถูกแทนที่ ไม่รันซ้ำซ้อน
  function whenIn(card, key, fn) {
    if (!ok || !card || seen.has(card)) return fn();
    if (!pending.has(card)) pending.set(card, new Map());
    pending.get(card).set(key, fn);
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!ok) return;
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { reveal(e.target); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -60px 0px' });
    document.querySelectorAll('.card').forEach((c) => io.observe(c));
  });

  const NUM = /^([+-]?)(\d[\d,]*(?:\.\d+)?)(%?)$/;
  function count(el) {
    const text = el.textContent.trim(), m = NUM.exec(text);
    cancelAnimationFrame(el._raf);
    if (!ok) return;
    if (!m) return whenIn(cardOf(el), el, () => {});          // "–" / ข้อความ ไม่วิ่ง และทับงานนับของค่าเก่าที่ยังรอการ์ดเข้าจอ
    const to = parseFloat(m[2].replace(/,/g, '')), dec = (m[2].split('.')[1] || '').length;
    const fmt = (v) => m[1] + v.toLocaleString('th-TH', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + m[3];
    el.textContent = fmt(0);
    whenIn(cardOf(el), el, () => {
      const t0 = performance.now(), dur = 1000;
      const step = (t) => {
        const p = Math.min(1, (t - t0) / dur);
        if (p < 1) { el.textContent = fmt(to * (1 - Math.pow(1 - p, 3))); el._raf = requestAnimationFrame(step); }
        else el.textContent = text;                          // จบด้วยค่าจริงตัวอักษรต่อตัวอักษร
      };
      el._raf = requestAnimationFrame(step);
    });
  }

  function bars() {
    if (!ok) return;
    document.querySelectorAll('.bar i').forEach((i) => {
      const w = i.style.width, row = i.closest('.row'), idx = [...row.parentNode.children].indexOf(row);
      i.style.transition = 'none'; i.style.width = '0%';
      whenIn(cardOf(i), i, () => {
        i.getBoundingClientRect();                           // บังคับให้เบราว์เซอร์รับค่าเริ่มต้น 0% ก่อน
        i.style.transition = ''; i.style.transitionDelay = Math.min(idx, 12) * 60 + 'ms'; i.style.width = w;
      });
    });
  }

  window.FX = {
    ok, whenIn, cardOf,
    run() { document.querySelectorAll('.k-val, .row .n').forEach(count); bars(); },
    chartAnimation: ok ? { duration: 1100, easing: 'easeOutCubic', delay: (c) => (c.type === 'data' && c.mode === 'default' ? c.dataIndex * 20 : 0) } : false,
  };
})();
