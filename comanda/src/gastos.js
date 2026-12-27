// Pestaña Gastos del dueño. No toca pedidos, corte de caja ni ganancia: es el plan de compras y lo que costó.
import { addDays } from '../public/core.js';
import { MEATS, LINES_MAX, weekOf, meatNeed, copyOf, cleanLine, wrongWeekDay, wrongLine, wrongPaid, wrongRaw } from '../public/gastos.js';
import { fillSpend } from './demo.js';

export const getRaw = async db => JSON.parse((await db.prepare("SELECT value FROM settings WHERE key = 'raw'").first())?.value || '{}');
/* Lo vendido en las 4 semanas completas anteriores, solo de carnes. */
export async function meatSold(db, week, today) {
  const end = week < weekOf(today) ? week : weekOf(today), names = MEATS.flatMap(m => [m, m + ' ½ kg', m + ' 1 kg']);
  const [d, i] = await db.batch([
    db.prepare("SELECT DISTINCT closed_day day FROM orders WHERE status = 'cobrado' AND closed_day BETWEEN ? AND ?").bind(addDays(end, -28), addDays(end, -1)),
    db.prepare("SELECT i.name, SUM(i.qty) qty FROM orders o JOIN items i ON i.order_id = o.id WHERE o.status = 'cobrado' AND o.closed_day BETWEEN ?1 AND ?2 AND i.name IN (SELECT value FROM json_each(?3)) GROUP BY i.name").bind(addDays(end, -28), addDays(end, -1), JSON.stringify(names))
  ]);
  return [i.results, new Set(d.results.map(x => weekOf(x.day))).size];
}
const LINES = 'SELECT id, grp, name, unit, qty, price, paid FROM spend WHERE week = ? ORDER BY id';
const PREV = 'SELECT id, grp, name, unit, qty, price, paid FROM spend WHERE week = (SELECT MAX(week) FROM spend WHERE week < ?) ORDER BY id';
/* Devuelve los datos, o { error, status }. */
export async function gastos(db, m, path, body, url, now) {
  const no = (error, status = 400) => ({ error, status }), changed = (r, msg = 'Ese gasto ya no está en la lista.') => r.meta.changes ? { ok: 1 } : no(msg, 409);
  if (m === 'GET' && path === 'gastos') {
    const week = url.searchParams.get('week') || weekOf(now.day), bad = wrongWeekDay(week, now.day); if (bad) return no(bad);
    await fillSpend(db, now);
    const raw = await getRaw(db), [sold, weeks] = await meatSold(db, week, now.day);
    const [b, l, p, s, g] = await db.batch([
      db.prepare('SELECT amount FROM budgets WHERE week = ?').bind(week), db.prepare(LINES).bind(week), db.prepare(PREV).bind(week),
      db.prepare("SELECT COALESCE(SUM(total), 0) total FROM orders WHERE status = 'cobrado' AND closed_day BETWEEN ? AND ?").bind(week, addDays(week, 6)),
      db.prepare('SELECT DISTINCT grp FROM spend WHERE week >= ? LIMIT 40').bind(addDays(week, -84))
    ]);
    return { week, live: week === weekOf(now.day), budget: b.results[0]?.amount ?? null, lines: l.results, prev: p.results, sold: s.results[0].total, groups: g.results.map(x => x.grp), need: meatNeed(sold, weeks, raw), weeks, raw };
  }
  if (m === 'PUT' && path === 'gastos/carne') {
    const bad = wrongRaw(body.raw); if (bad) return no(bad);
    await db.prepare("INSERT INTO settings (key, value) VALUES ('raw', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1").bind(JSON.stringify(body.raw)).run(); return { ok: 1 };
  }
  const id = path.match(/^gastos\/(\d+)$/)?.[1];
  if (m === 'DELETE' && id) return changed(await db.prepare('DELETE FROM spend WHERE id = ?').bind(+id).run());
  if (m === 'PATCH' && id) {
    if ('paid' in body) { const bad = wrongPaid(body.paid); return bad ? no(bad) : changed(await db.prepare('UPDATE spend SET paid = ? WHERE id = ?').bind(body.paid === null ? null : Math.round(body.paid * 100) / 100, +id).run()); }
    const bad = wrongLine(body); if (bad) return no(bad); const l = cleanLine(body);
    return changed(await db.prepare('UPDATE OR IGNORE spend SET grp = ?, name = ?, unit = ?, qty = ?, price = ? WHERE id = ?').bind(l.grp, l.name, l.unit, l.qty, l.price, +id).run(), `${l.name} ya está en la lista.`);
  }
  const late = wrongWeekDay(body.week, now.day); if (late) return no(late);
  if (m === 'PUT' && path === 'gastos/presupuesto') {
    if (typeof body.amount !== 'number' || !(body.amount >= 1 && body.amount <= 9999999)) return no('Escribe un presupuesto válido.');
    await db.prepare('INSERT INTO budgets (week, amount) VALUES (?1, ?2) ON CONFLICT(week) DO UPDATE SET amount = ?2').bind(body.week, Math.round(body.amount * 100) / 100).run(); return { ok: 1 };
  }
  if (m === 'POST' && path === 'gastos') {
    const bad = wrongLine(body) || wrongPaid(body.paid ?? null); if (bad) return no(bad); const l = cleanLine(body);
    if ((await db.prepare('SELECT COUNT(*) n FROM spend WHERE week = ?').bind(body.week).first()).n >= LINES_MAX) return no('La lista ya está llena. Quita algo antes.');
    return changed(await db.prepare('INSERT OR IGNORE INTO spend (week, grp, name, unit, qty, price, paid) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(body.week, l.grp, l.name, l.unit, l.qty, l.price, body.paid ?? null).run(), `${l.name} ya está en la lista.`);
  }
  if (m === 'POST' && path === 'gastos/copiar') { // solo si la semana está vacía
    const [p, b] = await db.batch([db.prepare(PREV).bind(body.week), db.prepare('SELECT amount FROM budgets WHERE week < ? AND amount IS NOT NULL ORDER BY week DESC LIMIT 1').bind(body.week)]);
    if (!p.results.length) return no('No hay una lista anterior para copiar.', 409);
    const j = i => `json_extract(j.value, '$[${i}]')`, rows = JSON.stringify(copyOf(p.results).map(l => [l.grp, l.name, l.unit, l.qty, l.price]));
    const [r] = await db.batch([
      db.prepare(`INSERT OR IGNORE INTO spend (week, grp, name, unit, qty, price) SELECT ?1, ${[0, 1, 2, 3, 4].map(j)} FROM json_each(?2) j WHERE NOT EXISTS (SELECT 1 FROM spend WHERE week = ?1)`).bind(body.week, rows),
      ...(b.results[0] ? [db.prepare('INSERT OR IGNORE INTO budgets (week, amount) VALUES (?, ?)').bind(body.week, b.results[0].amount)] : [])
    ]);
    return changed(r, 'Esta semana ya tiene lista.');
  }
  return no('No encontrado.', 404);
}
