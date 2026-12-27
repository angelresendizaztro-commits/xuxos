// Prueba el respaldo y su recuperación. Con npx wrangler dev abierto: node test/respaldo.test.mjs respaldo.json base-restaurada.sqlite base-original.sqlite
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { toSql } from '../restaurar.mjs';

const [, , json, out, original] = process.argv, file = JSON.parse(readFileSync(json, 'utf8'));
rmSync(out, { force: true }); const a = new DatabaseSync(original, { readOnly: true }), b = new DatabaseSync(out);
b.exec(toSql(file).join('\n'));
for (const t of Object.keys(file.tables)) {
  const all = db => db.prepare(`SELECT * FROM "${t}" ORDER BY rowid`).all().filter(r => r.key !== 'respaldo'); // esta marca se escribe después de copiar
  assert.deepEqual(all(b), all(a), t); console.log(t, all(b).length);
}
for (const t of ['sessions', 'attempts']) { assert.equal(b.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n, 0); assert.ok(!(t in file.tables)); }
assert.deepEqual(b.prepare('PRAGMA foreign_key_check').all(), []); assert.equal(b.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
file.tables.orders.rows.pop(); assert.throws(() => toSql(file), /incompleto/);
console.log('Todo bien');
