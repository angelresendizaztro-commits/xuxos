// Convierte un respaldo en SQL para una base NUEVA y vacía: node restaurar.mjs respaldo.json > restaurar.sql
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const lit = v => v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`;
export function toSql(file) {
  if (file.version !== 1) throw Error('Versión de respaldo desconocida.');
  const out = ['PRAGMA defer_foreign_keys = on;', ...file.schema.map(s => s + ';')];
  for (const [t, { cols, n, rows }] of Object.entries(file.tables)) {
    if (rows.length !== n) throw Error(`El respaldo de ${t} está incompleto: ${rows.length} de ${n}.`);
    const head = `INSERT INTO "${t}" (${cols.map(c => `"${c}"`).join(', ')}) VALUES `; let part = [], size = 0;
    const flush = () => { if (part.length) out.push(head + part.join(',') + ';'); part = []; size = 0; };
    for (const r of rows) { const v = `(${r.map(lit).join(',')})`; if (size + v.length > 30000) flush(); part.push(v); size += v.length; } // D1 acepta hasta 100 KB por instrucción
    flush();
  }
  return out;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) console.log(toSql(JSON.parse(readFileSync(process.argv[2], 'utf8'))).join('\n'));
