# medalert-province

แดชบอร์ดสาธารณะระดับจังหวัดน่าน: สถิติผู้สูงอายุ (≥60 ปี) กระดูกหักจากการพลัดตกหกล้ม รวมจาก รพ. ที่ใช้ MedAlert
**รับเฉพาะยอดรวม ไม่มีข้อมูลรายบุคคล** (ดู ADR-0008 ใน repo MedAlert)

สถาปัตยกรรม: MedAlert (LAN) → `POST /api/report` (Bearer Report Key) → Neon Postgres → `GET /api/stats` (CDN แคช 5 นาที) → `public/` (HTML + Chart.js)

ดูรายโรงพยาบาล: เลือกจากช่อง "โรงพยาบาล" หรือเปิดลิงก์ `/?h=<รหัส รพ.>` (API: `/api/stats?h=<รหัส>`) · รหัสที่ไม่รู้จัก = ภาพรวมจังหวัด

## เริ่มใช้งาน
- `npm install` · `npm test` (ใช้ PGlite ไม่ต้องมีฐานข้อมูลจริง)
- `npm run dev` → http://localhost:8787 ด้วย **ข้อมูลสมมติ** (มีแถบเตือนบนหน้าเว็บ)

## ติดตั้งจริง (Vercel + Neon)
1. สร้างโปรเจกต์ Neon แล้วตั้ง `DATABASE_URL` ใน Vercel (บัญชีใช้อีเมลองค์กรของ รพ.)
2. `DATABASE_URL=... npm run migrate`
3. เพิ่ม รพ.: `node scripts/add-hospital.js 10716 "รพ.เชียงกลาง" 5509`
4. ออกคีย์: `node scripts/issue-key.js 10716` → ส่งให้ รพ. ทางช่องทางปลอดภัย (ฐานข้อมูลเก็บแค่ SHA-256) · ยกเลิก: `scripts/revoke-key.js <id>`
5. รพ. ตั้ง URL `https://<โดเมน>/api/report` + Report Key ในแท็บ "ส่งยอดจังหวัด" ของ MedAlert

## ที่ต้องทำก่อนเปิดจริง
- (เสร็จแล้ว) รหัส 15 อำเภอตรวจกับตาราง thaiaddress ของ HOSxP · ชื่อหน่วยบริการ 336 แห่งอยู่ใน `lib/pcu_seed.json` และโหลดตอน migrate
- หนังสือยินยอมรายโรงพยาบาล + DPIA (บันทึกความเสี่ยงยอดเล็ก)
