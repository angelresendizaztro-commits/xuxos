// Prueba los datos de ejemplo. Base local vacía + schema.sql + demo.sql, npx wrangler dev, y luego node test/demo.test.mjs
import assert from 'node:assert/strict';
const U = process.env.URL_COMANDA || 'http://localhost:8787';
const user = () => { let c = ''; return async (m, p, b, want = 200) => { const r = await fetch(U + '/api/' + p, { method: m, headers: { Origin: U, 'Content-Type': 'application/json', Cookie: c }, body: b && JSON.stringify(b) }); const s = r.headers.get('set-cookie'); if (s) c = s.split(';')[0]; const d = await r.json(); assert.equal(r.status, want, p + ' ' + JSON.stringify(d)); return d; }; };
const ow = user(), eq = user(), P = 'clave-de-prueba-1';
await ow('POST', 'setup', { code: 'codigo-de-prueba', username: 'jefe', name: 'Jefe', pass: P });
await ow('POST', 'users', { username: 'cocina', name: 'Cocina', pass: P, role: 'equipo' }, 201); await eq('POST', 'login', { username: 'cocina', pass: P });
// Varios celulares a la vez no duplican ventas
const [s] = await Promise.all([ow('GET', 'state'), ow('GET', 'state'), eq('GET', 'state'), eq('GET', 'state')]);
assert.equal(s.demo, true);
const st = await ow('GET', 'state'); assert.equal(st.tickets.length, 3); assert.equal(st.tickets.flatMap(t => t.items).filter(i => i.note).length, 2);
const today = st.now.day, back = n => new Date(Date.parse(today) - n * 864e5).toISOString().slice(0, 10);
const w = await ow('GET', 'report?range=semana&date=' + back(7)); assert.ok(w.sold > 7000 && w.sold < 14000, String(w.sold)); assert.ok(w.profit > 0 && w.profit < w.sold);
for (const n of [30, 60]) assert.ok((await ow('GET', 'report?range=semana&date=' + back(n))).sold > 7000);
const pr = (await ow('GET', 'promos')).promos; assert.equal(pr.length, 2);
const [past, lim] = ['Pastor', 'Limonada'].map(n => pr.find(p => p.product === n).impact);
console.log('Semana pasada', w.sold, 'ganancia', w.profit, '| Pastor', past, '| Limonada', lim);
assert.ok(past.during.days >= 3 && past.before.days >= 3 && past.during.qty > past.before.qty);
const c = await ow('GET', 'cash?day=' + back(1)); console.log('Cortes', c.history.map(h => h.day + ' ' + h.diff).join(', ')); assert.equal(c.history.length, 7); assert.ok(c.history.every(h => [0, 12, -50].includes(h.diff)));
// Excel de los 85 días: el detalle, los días y los productos suman lo mismo
const q = `from=${back(84)}&to=${today}`, e = await ow('GET', 'export?' + q), rows = []; let after = 0, pages = 0;
do { const p = await ow('GET', `rows?${q}&after=${after}`); rows.push(...p.orders); after = p.next; pages++; } while (after);
const add = (l, f) => l.reduce((s, x) => s + f(x), 0), paid = rows.filter(o => o.status === 'cobrado'), sum = add(e.days, d => d.total);
assert.ok(pages > 1); assert.equal(new Set(rows.map(o => o.id)).size, rows.length); assert.equal(rows.length - paid.length, e.cancelled.n); assert.equal(e.demo, true);
assert.equal(sum, add(paid, o => o.total)); assert.equal(sum, add(paid, o => add(o.items, i => i[2] * i[3]))); assert.equal(sum, add(e.items, i => i.amount)); assert.equal(sum, add(e.days, d => d.efectivo + d.tarjeta + d.transferencia));
if (process.env.GUARDAR) (await import('node:fs')).writeFileSync(process.env.GUARDAR, JSON.stringify({ e, rows }));
console.log('Excel', rows.length, 'pedidos,', sum);
// Gastos de ejemplo: cuatro semanas, una sola vez aunque abran varios a la vez, y cuadran con lo vendido
{
  const [g] = await Promise.all([ow('GET', 'gastos'), ow('GET', 'gastos'), ow('GET', 'gastos')]), p = await ow('GET', 'gastos?week=' + back((new Date(today).getUTCDay() + 6) % 7 + 7));
  assert.equal(g.lines.length, 12); assert.equal(p.lines.length, 12); assert.equal(g.weeks, 4); assert.ok(p.lines.every(l => l.paid > 0)); assert.ok(g.lines.some(l => l.paid === null)); assert.ok(g.lines.every(l => l.unit !== 'kg' || l.grp !== 'Carnes' || !g.need[l.name].kg || l.qty === g.need[l.name].kg));
  console.log('Gastos', add(g.lines, l => l.qty * l.price), 'de', g.budget, g.lines.filter(l => l.grp === 'Carnes').map(l => l.name + ' ' + l.qty).join(', '), 'semana pasada', add(p.lines, l => l.paid), 'venta', p.sold);
}
// Borrar: solo el dueño, con confirmación; quedan usuarios y costos corregidos
await eq('POST', 'orders', { ref: crypto.randomUUID(), who: 'Mesa 9', source: 'Mesa', mins: 5, items: [{ name: 'Asada', qty: 1, note: '' }] }, 201);
await ow('PUT', 'costs', { costs: { Asada: 20.5 } }); assert.equal((await ow('GET', 'costs')).demo.own, 1);
await eq('DELETE', 'demo', { confirm: true }, 403); await ow('DELETE', 'demo', {}, 400); await ow('DELETE', 'demo', { confirm: true });
const z = await ow('GET', 'state'); assert.equal(z.demo, false); assert.equal(z.tickets.length, 0);
{ const g = await ow('GET', 'gastos'); assert.equal(g.lines.length + g.prev.length, 0); assert.equal(g.budget, null); assert.deepEqual(g.raw, {}); }
const k = await ow('GET', 'costs'); assert.deepEqual(k.costs, { Asada: 20.5 }); assert.equal(k.demo, null);
assert.equal((await ow('GET', 'report?range=mes&date=' + today)).sold, 0); assert.equal((await ow('GET', 'promos')).promos.length, 0); assert.equal((await ow('GET', 'users')).users.length, 2);
// Ya con ventas reales, nadie las puede borrar por aquí
const o = await ow('POST', 'orders', { ref: crypto.randomUUID(), who: 'Mesa 1', source: 'Mesa', mins: 5, items: [{ name: 'Asada', qty: 1, note: '' }] }, 201); assert.equal(o.id, 1);
await ow('DELETE', 'demo', { confirm: true }, 409); assert.equal((await ow('GET', 'state')).tickets.length, 1);
console.log('Todo bien');
