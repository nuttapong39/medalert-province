// นิยามกลาง Provincial Count รุ่น pc-1 — ต้องตรงกับ PROVINCE_* ใน MedAlert (province_report.php)
export const DEFINITION = 'pc-1';
export const SCHEMA = 1;
export const START_YM = '2022-10';                 // ปีงบ 2566 เริ่ม 1 ต.ค. 2565
export const PROVINCE = '55';                      // น่าน
export const AGE_BANDS = ['60-69', '70-79', '80+'];
export const SITES = ['S72', 'S52', 'S42', 'S22', 'S32'];
export const ICDS = ['S720', 'S721', 'S722', 'S525', 'S526', 'S422', 'S220', 'S221', 'S320', 'S327'];
export const DIMS = ['area', 'pcu', 'sex', 'age', 'site', 'icd'];
export const MAX_ROWS = 20000;
export const MAX_N = 100000;
export const MAX_BODY_BYTES = 256 * 1024;
export const RATE_LIMIT_PER_HOUR = 30;
// อำเภอของจังหวัดน่าน (15 อำเภอ) — ตรวจกับรายชื่ออย่างเป็นทางการก่อนใช้งานจริง
export const AMPHOES = [
  ['5501', 'เมืองน่าน'], ['5502', 'แม่จริม'], ['5503', 'บ้านหลวง'], ['5504', 'นาน้อย'], ['5505', 'ปัว'],
  ['5506', 'ท่าวังผา'], ['5507', 'เวียงสา'], ['5508', 'ทุ่งช้าง'], ['5509', 'เชียงกลาง'], ['5510', 'นาหมื่น'],
  ['5511', 'สันติสุข'], ['5512', 'บ่อเกลือ'], ['5513', 'สองแคว'], ['5514', 'ภูเพียง'], ['5515', 'เฉลิมพระเกียรติ'],
];
