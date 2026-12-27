// Datos de ejemplo para enseñar la comanda. Se activan con demo.sql y se borran desde Ajustes.
// Mientras estén activos se completan solos hasta la hora actual, para que la demostración nunca se vea vieja.
import { CATEGORY, UPS, addDays, dow, isOpen, span, priceOn, promoOn } from '../public/core.js';
import { weekOf, planned, meatNeed } from '../public/gastos.js';
import { meatSold, getRaw } from './gastos.js';

const HISTORY = 84, FRESH = 10 * 6e4;
const POP = [['Tocineta', 15], ['Arrachera', 13], ['Pastor', 8], ['Asada', 7], ['Jalapeño XuxoSpecial', 7], ['Refresco', 11], ['Hamburguesa de tocineta', 3], ['Limonada', 5], ['Mejora a quesadilla', 5], ['Bistec', 4], ['Chorizo', 3], ['Cebollitas o nopales', 2], ['Pastor ½ kg', 1], ['Arrachera ½ kg', 1]];
const WHEN = [1, 1, 2, 4, 5, 4, 2], DAY = [2000, 0, 1480, 1380, 1580, 1900, 2250], LIFT = { Pastor: 3, Limonada: .9 };
const HOW = [['efectivo', 5], ['tarjeta', 2], ['transferencia', 1]], WHO = [['Mesa', 6], ['Para llevar', 2], ['WhatsApp', 2]];
export const COSTS = { 'Jalapeño XuxoSpecial': 31, Tocineta: 22, Arrachera: 27, Asada: 19, Bistec: 18, Pastor: 14, 'Hamburguesa de tocineta': 68, 'Hamburguesa de arrachera': 74, 'Mejora a quesadilla': 6, 'Pastor ½ kg': 98, 'Arrachera ½ kg': 150, 'Cebollitas o nopales': 14, Refresco: 16, Limonada: 11 };
const promosFor = today => [
  { name: 'Miércoles de pastor', product: 'Pastor', price: 29, start: addDays(today, -29), end: addDays(today, 13), dows: [3] },
  { name: 'Jueves de limonada', product: 'Limonada', price: 35, start: addDays(today, -21), end: addDays(today, 14), dows: [4] }
];
const at = (day, hour) => Date.parse(day + 'T00:00:00-06:00') + hour * 36e5; // Querétaro no cambia de horario
const random = text => { let s = 144; for (const c of text) s = (s * 31 + c.charCodeAt(0)) % 2147483647; for (let i = 0; i < 5; i++) s = s * 16807 % 2147483647; return () => (s = s * 16807 % 2147483647) / 2147483647; };

/* La mejora va con su taco, igual que cuando se toma el pedido. No cambia lo que se cobra. */
function onTacos(rows) {
  return UPS.reduce((list, u) => {
    let n = list.find(r => r[0] === u.name)?.[1] || 0;
    return !n ? list : list.flatMap(r => { const [name, qty, price, note] = r, k = CATEGORY[name] === 'Tacos' && !note ? Math.min(n, qty) : 0; n -= k; return k ? [[name, k, price, u.tag], ...(qty > k ? [[name, qty - k, price]] : [])] : [r]; });
  }, rows);
}
export function salesOf(day, promos) {
  if (!isOpen(day)) return [];
  const rand = random(day), pick = list => { let x = rand() * list.reduce((s, i) => s + i[1], 0); for (const i of list) if ((x -= i[1]) < 0) return i[0]; return list[0][0]; };
  const on = promos.filter(p => promoOn(p, day)), pop = POP.map(([n, w]) => [n, on.some(p => p.product === n) ? w * (LIFT[n] || 1.6) : w]), out = [];
  let left = DAY[dow(day)] * (.88 + rand() * .24) * (on.some(p => LIFT[p.product] > 1) ? 1.2 : 1);
  while (left > 60) {
    const items = {};
    for (let k = 2 + rand() * 2 | 0; k--;) { const n = pick(pop); items[n] = (items[n] || 0) + (n.includes('kg') || n.startsWith('Hamb') ? 1 : 1 + (rand() * 2 | 0)); }
    const rows = Object.entries(items).map(([n, q]) => [n, q, priceOn(n, promos, day)]), total = rows.reduce((s, [, q, p]) => s + q * p, 0), source = pick(WHO);
    out.push({ rows: onTacos(rows), total, source, who: source === 'Mesa' ? 'Mesa ' + (1 + (rand() * 10 | 0)) : pick([['Mariana', 1], ['Luis', 1], ['Sofía', 1], ['Jorge', 1]]), hour: 15 + pick(WHEN.map((w, i) => [i, w])) + rand() * .98, pay: pick(HOW), status: rand() < .015 ? 'cancelado' : 'cobrado' });
    left -= total;
  }
  return out.sort((a, b) => a.hour - b.hour);
}

const getDemo = async db => (await db.prepare("SELECT value FROM settings WHERE key = 'demo'").first())?.value;
/* Devuelve si hay datos de ejemplo y agrega lo que falte desde la última vez. */
export async function fillDemo(db, now) {
  const was = await getDemo(db); if (was === undefined) return false;
  const last = +was; if (now.ms - last < FRESH) return true;
  const first = !last, lastDay = first ? addDays(now.day, -HISTORY) : new Date(last - 6 * 36e5).toISOString().slice(0, 10);
  const promos = first ? promosFor(now.day) : (await db.prepare('SELECT * FROM promos').all()).results.map(p => ({ ...p, dows: [...p.dows].map(Number) }));
  const orders = [], items = [], add = (ref, o, day, made, due, status, closed) => { orders.push([ref, o.who, o.source, Math.round(made), Math.round(due), status, o.total, closed ? day : null, closed ? Math.floor(o.hour) : null, status === 'cobrado' ? o.pay : null]); for (const [n, q, p, note = ''] of o.rows) items.push([ref, n, note, q, p]); };
  for (const day of span(lastDay, now.day)) salesOf(day, promos).forEach((o, i) => {
    const end = at(day, o.hour); if (end > last && end <= now.ms) add(`demo-${day}-${i}-${now.ms}`, o, day, end - 25 * 6e4, end - 10 * 6e4, o.status, true);
  });
  const fresh = first || lastDay !== now.day;
  if (fresh) [
    ['Mesa 4', 'Mesa', [['Tocineta', 2], ['Tocineta', 1, 'Sin cebolla, sin cilantro'], ['Refresco', 2]], 6],
    ['Mesa 2', 'Mesa', [['Pastor ½ kg', 1], ['Cebollitas o nopales', 1], ['Agua grande', 1]], 11],
    ['Mariana', 'WhatsApp', [['Hamburguesa de arrachera', 1, 'Sin jitomate'], ['Arrachera', 2]], 18]
  ].forEach(([who, source, list, mins], i) => { const rows = list.map(([n, q, note]) => [n, q, priceOn(n, promos, now.day), note]); add(`demo-${now.day}-abierto-${i}`, { who, source, rows, total: rows.reduce((s, [, q, p]) => s + q * p, 0) }, now.day, now.ms, now.ms + mins * 6e4, 'pendiente', false); });
  const cuts = span(lastDay, addDays(now.day, -1)).filter(isOpen).map(d => { const r = random('caja' + d)(); return [d, r < .1 ? -50 : r < .2 ? 12 : 0, at(d, 22.3)]; });
  // Todo va junto y solo si nadie lo completó mientras tanto. Así dos celulares a la vez no duplican ventas.
  const same = "(SELECT value FROM settings WHERE key = 'demo') = ?2", j = i => `json_extract(j.value, '$[${i}]')`, run = (sql, list) => db.prepare(sql).bind(JSON.stringify(list), was);
  await db.batch([
    ...(fresh ? [
      db.prepare(`DELETE FROM items WHERE order_id IN (SELECT id FROM orders WHERE ref LIKE 'demo-%-abierto-%' AND status IN ('pendiente', 'listo') AND created_at < ?1) AND ${same}`).bind(at(now.day, 0), was),
      db.prepare(`DELETE FROM orders WHERE ref LIKE 'demo-%-abierto-%' AND status IN ('pendiente', 'listo') AND created_at < ?1 AND ${same}`).bind(at(now.day, 0), was)
    ] : []),
    run(`INSERT OR IGNORE INTO orders (ref, who, source, created_at, due_at, status, total, created_by, closed_day, closed_hour, closed_by, pay) SELECT ${[0, 1, 2, 3, 4, 5, 6].map(j)}, 0, ${j(7)}, ${j(8)}, 0, ${j(9)} FROM json_each(?1) j WHERE ${same} AND NOT (${j(5)} = 'pendiente' AND ${j(2)} = 'Mesa' AND EXISTS (SELECT 1 FROM orders o WHERE o.status IN ('pendiente', 'listo') AND o.source = 'Mesa' AND o.who = ${j(1)}))`, orders),
    run(`INSERT OR IGNORE INTO items (order_id, name, note, qty, price) SELECT o.id, ${[1, 2, 3, 4].map(j)} FROM json_each(?1) j CROSS JOIN orders o ON o.ref = ${j(0)} WHERE ${same}`, items),
    run(`INSERT OR IGNORE INTO cash (day, opening, spent, counted, closed_at, closed_by) SELECT ${j(0)}, 500, 120, 380 + ${j(1)} + COALESCE((SELECT SUM(total) FROM orders WHERE status = 'cobrado' AND closed_day = ${j(0)} AND pay = 'efectivo'), 0), ${j(2)}, 0 FROM json_each(?1) j WHERE ${same}`, cuts),
    ...(first ? [
      run(`INSERT INTO promos (name, product, price, start, end, dows) SELECT ${[0, 1, 2, 3, 4, 5].map(j)} FROM json_each(?1) j WHERE ${same}`, promos.map(p => [p.name, p.product, p.price, p.start, p.end, p.dows.join('')])),
      run(`INSERT OR IGNORE INTO costs (product, cost) SELECT ${j(0)}, ${j(1)} FROM json_each(?1) j WHERE ${same}`, Object.entries(COSTS))
    ] : []),
    db.prepare("UPDATE orders SET due_at = ?1 WHERE ref LIKE 'demo-%-abierto-%' AND status = 'pendiente' AND due_at < ?2").bind(now.ms + 12 * 6e4, now.ms - 20 * 6e4),
    db.prepare("UPDATE settings SET value = ?1 WHERE key = 'demo' AND value = ?2").bind(String(now.ms), was)
  ]);
  return true;
}
/* Lista de compras de ejemplo: esta semana a medias y las 3 anteriores ya compradas. No toca una semana que ya tenga presupuesto o lista. */
export const RAW = Object.fromEntries(['Tocineta', 'Arrachera', 'Asada', 'Bistec', 'Pastor', 'Chorizo'].map(m => [m, { taco: 80, kilo: 1350 }]));
export const SHOP = [['Carnes', 'Arrachera', 'kg', 0, 268], ['Carnes', 'Tocineta', 'kg', 0, 185], ['Carnes', 'Asada', 'kg', 0, 210], ['Carnes', 'Bistec', 'kg', 0, 198], ['Carnes', 'Pastor', 'kg', 0, 142], ['Carnes', 'Chorizo', 'kg', 0, 128], ['Verduras', 'Cebolla, cilantro y limón', 'total', 1, 380], ['Verduras', 'Jalapeños y nopales', 'total', 1, 220], ['Tortillas', 'Tortilla de maíz', 'kg', 9, 26], ['Bebidas', 'Refrescos', 'pza', 24, 16], ['Otros', 'Carbón y gas', 'total', 1, 420], ['Otros', 'Servilletas y empaques', 'total', 1, 160]];
export const sampleLines = (need, back) => SHOP.map(([grp, name, unit, qty, price], i) => {
  const l = { grp, name, unit, qty: need[name]?.kg || qty || 1, price: price - (name === 'Arrachera' && back ? 14 : 0) };
  return { ...l, paid: back || i < 5 ? Math.round(planned(l) * (i === (back + 1) ? 1.04 : 1)) : null };
});
export const SAMPLE_BUDGET = 5500;
export async function fillSpend(db, now) {
  if (await getDemo(db) === undefined) return;
  const all = [3, 2, 1, 0].map(n => addDays(weekOf(now.day), -7 * n)), has = new Set((await db.prepare('SELECT week FROM budgets WHERE week >= ?1 UNION SELECT week FROM spend WHERE week >= ?1').bind(all[0]).all()).results.map(r => r.week)), weeks = all.filter(w => !has.has(w));
  if (!weeks.length) return;
  await db.prepare("INSERT OR IGNORE INTO settings (key, value) SELECT 'raw', ? WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'demo')").bind(JSON.stringify(RAW)).run();
  const [sold, n] = await meatSold(db, weekOf(now.day), now.day), need = meatNeed(sold, n, await getRaw(db)), j = i => `json_extract(j.value, '$[${i}]')`;
  const rows = weeks.flatMap(w => sampleLines(need, 3 - all.indexOf(w)).map(l => [w, l.grp, l.name, l.unit, l.qty, l.price, l.paid]));
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO spend (week, grp, name, unit, qty, price, paid) SELECT ${[0, 1, 2, 3, 4, 5, 6].map(j)} FROM json_each(?1) j WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'demo') AND NOT EXISTS (SELECT 1 FROM budgets b WHERE b.week = ${j(0)})`).bind(JSON.stringify(rows)),
    ...weeks.map(w => db.prepare("INSERT OR IGNORE INTO budgets (week, amount) SELECT ?, ? WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'demo')").bind(w, SAMPLE_BUDGET))
  ]);
}
export async function demoInfo(db) {
  if (await getDemo(db) === undefined) return null;
  return { own: (await db.prepare("SELECT COUNT(*) n FROM orders WHERE ref NOT LIKE 'demo-%'").first()).n };
}
/* Deja la comanda en cero para vender de verdad. Se quedan los usuarios, la meta y los costos que ya se corrigieron. */
export async function clearDemo(db) {
  if (await getDemo(db) === undefined) return false;
  await db.batch([
    ...['items', 'orders', 'cash', 'promos', 'spend', 'budgets'].map(t => db.prepare(`DELETE FROM ${t} WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'demo')`)),
    db.prepare("DELETE FROM costs WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'demo') AND EXISTS (SELECT 1 FROM json_each(?1) j WHERE j.key = costs.product AND j.value = costs.cost)").bind(JSON.stringify(COSTS)),
    db.prepare("DELETE FROM settings WHERE key = 'raw' AND value = ? AND EXISTS (SELECT 1 FROM settings WHERE key = 'demo')").bind(JSON.stringify(RAW)),
    db.prepare("DELETE FROM sqlite_sequence WHERE name = 'orders'"), db.prepare("DELETE FROM settings WHERE key = 'demo'")
  ]);
  return true;
}
