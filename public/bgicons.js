/* ไอคอนทั้งหมดที่ใช้ในหน้านี้ ตัวละ 1 อัน กระจายตำแหน่งสุ่มเป็นลายพื้นหลังจาง ๆ
   สีวนตามโทนสีของ module ใน MedAlert (ตกแต่งอย่างเดียว ไม่มีความหมายต่อข้อมูล) */
(() => {
  // เฉพาะไอคอนที่เกี่ยวกับ module พลัดตกหกล้ม (ผู้สูงอายุ กระดูกหัก การดูแล/รพ.) · สีเขียวประจำ module
  const ICONS = ['personal_injury', 'elderly', 'health_and_safety', 'stethoscope', 'local_hospital', 'home_health'];
  const MODULES = [['#10b981', '#059669']];
  const shuffle = (a) => a.slice().sort(() => Math.random() - .5);
  const r = (a, b) => a + Math.random() * (b - a);
  const layer = document.createElement('div');
  layer.className = 'bg-icons'; layer.setAttribute('aria-hidden', 'true');
  (document.getElementById('main') || document.body).prepend(layer);

  function build() {
    const host = layer.parentNode, W = host.clientWidth, side = (W - 1440) / 2;   // ขอบว่างข้างคอลัมน์หลัก (กว้างสูงสุด 1440px)
    const icons = shuffle(ICONS), colors = shuffle(MODULES), slot = 100 / icons.length;
    icons.forEach((name, i) => {
      const size = r(96, 150), e = document.createElement('span');
      let x;                                                                        // จอกว้าง: วางที่ขอบซ้าย/ขวาให้เห็นชัด · จอแคบ: ที่ไหนก็ได้
      if (side > 40) x = Math.random() < .5 ? r(-size * .3, side - size * .55) : W - side + r(-size * .45, side - size * .7);   // ให้โผล่พ้นขอบการ์ดออกมา
      else x = Math.random() < .5 ? r(-size * .55, -size * .15) : W - size + r(size * .15, size * .55);   // จอพอดีเนื้อหา: ชิดขอบจอ โผล่ครึ่งเดียว
      const [lo, hi] = colors[i % colors.length];
      e.className = 'msi bgi'; e.textContent = name;
      e.style.cssText = `left:${x / W * 100}%;top:${i * slot + r(0, slot * .6)}%;font-size:${size}px;transform:rotate(${r(-25, 25)}deg);background-image:linear-gradient(135deg,${lo},${hi})`;
      layer.append(e);
    });
  }
  const go = () => build();
  (document.fonts && document.fonts.load ? Promise.race([document.fonts.load('24px "Material Symbols Outlined"'), new Promise((s) => setTimeout(s, 2500))]) : Promise.resolve()).then(go, go);
})();
