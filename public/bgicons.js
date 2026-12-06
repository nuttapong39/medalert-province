/* ไอคอนทั้งหมดที่ใช้ในหน้านี้ ตัวละ 1 อัน กระจายตำแหน่งสุ่มเป็นลายพื้นหลังจาง ๆ
   สีวนตามโทนสีของ module ใน MedAlert (ตกแต่งอย่างเดียว ไม่มีความหมายต่อข้อมูล) */
(() => {
  const ICONS = ['checklist', 'trending_up', 'trending_down', 'trending_flat', 'today', 'personal_injury', 'show_chart', 'location_on',
    'table_chart', 'wc', 'elderly', 'stethoscope', 'home_health', 'local_hospital', 'shield_person', 'health_and_safety'];
  // [สว่าง, เข้ม] ของแต่ละ module: พลัดตก, จิตเวช, ยาอันตราย, อุบัติเหตุ, Hematocrit, High Alert, Lab, Covid, ไข้เลือดออก, เลปโต, brand
  const MODULES = [['#10b981', '#059669'], ['#0ea5e9', '#0369a1'], ['#8b5cf6', '#7c3aed'], ['#f59e0b', '#d97706'], ['#f43f5e', '#9f1239'],
    ['#22d3ee', '#0e7490'], ['#22d3ee', '#0891b2'], ['#f97316', '#ea580c'], ['#ef4444', '#dc2626'], ['#14b8a6', '#0f766e'], ['#3b82f6', '#1d4ed8']];
  const shuffle = (a) => a.slice().sort(() => Math.random() - .5);
  const r = (a, b) => a + Math.random() * (b - a);
  const layer = document.createElement('div');
  layer.className = 'bg-icons'; layer.setAttribute('aria-hidden', 'true');
  document.body.prepend(layer);

  function build() {
    const W = document.documentElement.clientWidth, side = (W - 1120) / 2;       // ขอบว่างข้างคอลัมน์หลัก (กว้าง 1120px)
    const icons = shuffle(ICONS), colors = shuffle(MODULES), slot = 100 / icons.length;
    icons.forEach((name, i) => {
      const size = r(96, 150), e = document.createElement('span');
      let x;                                                                        // จอกว้าง: วางที่ขอบซ้าย/ขวาให้เห็นชัด · จอแคบ: ที่ไหนก็ได้
      if (side > size + 20) x = Math.random() < .5 ? r(8, side - size - 8) : W - side + r(8, side - size - 8);
      else x = r(-size * .3, W - size * .7);
      const [lo, hi] = colors[i % colors.length];
      e.className = 'msi bgi'; e.textContent = name;
      e.style.cssText = `left:${x / W * 100}%;top:${i * slot + r(0, slot * .6)}%;font-size:${size}px;transform:rotate(${r(-25, 25)}deg);background-image:linear-gradient(135deg,${lo},${hi})`;
      layer.append(e);
    });
  }
  const go = () => build();
  (document.fonts && document.fonts.load ? Promise.race([document.fonts.load('24px "Material Symbols Outlined"'), new Promise((s) => setTimeout(s, 2500))]) : Promise.resolve()).then(go, go);
})();
