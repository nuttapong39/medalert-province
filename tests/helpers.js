import { PGlite } from '@electric-sql/pglite';
import { pgliteAdapter, migrate } from '../lib/db.js';
import { hashKey } from '../lib/auth.js';

export const KEY = 'mak_' + 'a'.repeat(64);
export async function freshDb() {
  const db = pgliteAdapter(new PGlite());
  await migrate(db);
  await db.query(`insert into hospitals (hospcode, name, amphoe) values ('10716','รพ.เชียงกลาง','5509'),('10717','รพ.ทดสอบ','5505')`);
  await db.query(`insert into report_keys (hospcode, key_hash) values ('10716',$1)`, [hashKey(KEY)]);
  return db;
}
export const payload = (over = {}) => ({
  schema: 1, definition: 'pc-1', medalert_version: 'x', from: '2026-10', to: '2026-12',
  area: [['2026-11', '5509', 3], ['2026-11', 'OUT', 1]], pcu: [['2026-11', '03456', 2]],
  sex: [['2026-11', 'F', 3], ['2026-11', 'M', 1]], age: [['2026-11', '70-79', 4]],
  site: [['2026-11', 'S72', 4]], icd: [['2026-11', 'S720', 4]], referin: [['2026-11', 2]], ...over,
});
