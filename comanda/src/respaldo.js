// Respaldo semanal: copia toda la base a un almacén privado (KV, enlace RESPALDO). Nunca sale por la API.
// Para recuperar los datos: restaurar.mjs, explicado en README.md.
const SKIP = ['sessions', 'attempts']; // solo su estructura: al restaurar, cada quien vuelve a entrar
const ROWS = 1500, KEEP = 366 * 86400; // renglones por consulta (D1 entrega hasta 2 MB por celda) y segundos que se guarda cada copia
export const LATE = 8 * 864e5; // pasado este tiempo sin copia, se avisa al dueño

export const lastBackup = async db => JSON.parse((await db.prepare("SELECT value FROM settings WHERE key = 'respaldo'").first())?.value || 'null');

/* La tarea corre varias veces la misma noche. Si una ya copió, las demás no hacen nada; si falló, la siguiente lo intenta. */
export async function weeklyBackup(db, store, now) {
  const last = await lastBackup(db);
  return last && now.ms - last.ms < 864e5 ? last : backup(db, store, now);
}
export async function backup(db, store, now) {
  const schema = (await db.prepare("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite!_%' ESCAPE '!' AND name NOT LIKE '!_cf!_%' ESCAPE '!' AND name NOT LIKE 'd1!_%' ESCAPE '!'").all()).results;
  const names = schema.filter(s => s.type === 'table' && !SKIP.includes(s.name)).map(s => s.name);
  const info = await db.batch(names.flatMap(t => [db.prepare(`PRAGMA table_info("${t}")`), db.prepare(`SELECT COALESCE(MAX(rowid), 0) m FROM "${t}"`)]));
  const jobs = [];
  names.forEach((t, i) => {
    const cols = info[i * 2].results.map(c => c.name), max = info[i * 2 + 1].results[0].m;
    jobs.push({ t, cols, sql: `SELECT COUNT(*) n FROM "${t}"` });
    for (let a = 0; a === 0 || a < max; a += ROWS) jobs.push({ t, sql: `SELECT json_group_array(json_array(${cols.map(c => `"${c}"`).join(', ')})) j, COUNT(*) n FROM "${t}" WHERE rowid > ${a}${a + ROWS < max ? ` AND rowid <= ${a + ROWS}` : ''}` });
  });
  const got = await db.batch(jobs.map(j => db.prepare(j.sql))); // un solo lote: todas las tablas quedan del mismo instante
  const tables = {};
  jobs.forEach((j, i) => { const r = got[i].results[0]; if (j.cols) tables[j.t] = { cols: j.cols, n: r.n, seen: 0, parts: [] }; else { tables[j.t].seen += r.n; if (r.n) tables[j.t].parts.push(r.j.slice(1, -1)); } });
  for (const t of names) if (tables[t].seen !== tables[t].n) throw Error(`Respaldo incompleto en ${t}: ${tables[t].seen} de ${tables[t].n}`);
  const file = `{"version":1,"ms":${now.ms},"day":"${now.day}","schema":${JSON.stringify(schema.map(s => s.sql))},"tables":{${names.map(t => `"${t}":{"cols":${JSON.stringify(tables[t].cols)},"n":${tables[t].n},"rows":[${tables[t].parts.join(',')}]}`).join(',')}}}`;
  const last = { ms: now.ms, day: now.day, orders: tables.orders.n };
  await store.put(`respaldo-${now.day}`, file, { expirationTtl: KEEP, metadata: last });
  await db.prepare("INSERT INTO settings (key, value) VALUES ('respaldo', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1").bind(JSON.stringify(last)).run();
  return last;
}
