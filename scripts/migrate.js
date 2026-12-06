// สร้างตาราง + ข้อมูลอ้างอิง (รันซ้ำได้):  DATABASE_URL=postgres://... npm run migrate
import { getDb, migrate } from '../lib/db.js';
await migrate(getDb());
console.log('migrated');
