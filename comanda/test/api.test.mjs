// Prueba el servidor real con una base local: npx wrangler dev, y luego node test/api.test.mjs
import assert from 'node:assert/strict';
const U = process.env.URL_COMANDA || 'http://localhost:8787';
const user = () => { let c = ''; return async (m, p, b, h = {}) => { const r = await fetch(U + '/api/' + p, { method: m, headers: { Origin: U, 'Content-Type': 'application/json', Cookie: c, ...h }, body: b && JSON.stringify(b) }); const s = r.headers.get('set-cookie'); if (s) { assert.match(s, /HttpOnly; Secure; SameSite=Strict/); c = s.split(';')[0]; } return { s: r.status, d: await r.json() }; }; };
const ow = user(), eq = user(), no = user(), P = 'clave-de-prueba-1', ref = () => crypto.randomUUID();
const is = async (p, s) => { const r = await p; assert.equal(r.s, s, JSON.stringify(r.d)); return r.d; };

await is(no('GET', 'state'), 401);
await is(no('POST', 'setup', { code: 'mal', username: 'jefe', name: 'Jefe', pass: P }), 403);
await is(no('POST', 'setup', { code: 'codigo-de-prueba', username: 'jefe', name: 'Jefe', pass: 'corta' }), 400);
await is(ow('POST', 'setup', { code: 'codigo-de-prueba', username: 'Jefe', name: 'Jefe', pass: P }), 200);
await is(no('POST', 'setup', { code: 'codigo-de-prueba', username: 'otro', name: 'Otro', pass: P }), 409);
await is(ow('POST', 'users', { username: 'cocina', name: 'Cocina', role: 'equipo', pass: P }), 201);
await is(ow('POST', 'users', { username: 'cocina', name: 'Cocina', role: 'equipo', pass: P }), 409);
await is(eq('POST', 'login', { username: 'cocina', pass: P }), 200);
// El equipo no entra a nada del dueño
for (const [m, p, b] of [['GET', 'report?range=semana'], ['GET', 'export?from=2026-12-01&to=2026-12-02'], ['GET', 'rows?from=2026-12-01&to=2026-12-02'], ['PUT', 'goal', { goal: 1000 }], ['GET', 'cash'], ['PUT', 'cash', {}], ['GET', 'costs'], ['PUT', 'costs', {}], ['GET', 'promos'], ['POST', 'promos', {}], ['PATCH', 'promos/1', {}], ['GET', 'gastos'], ['POST', 'gastos', {}], ['PUT', 'gastos/presupuesto', {}], ['PUT', 'gastos/carne', {}], ['PATCH', 'gastos/1', {}], ['DELETE', 'gastos/1', {}], ['POST', 'gastos/copiar', {}], ['GET', 'users'], ['POST', 'users', {}], ['PATCH', 'users/1', { active: false }]]) await is(eq(m, p, b), 403);
// Otro sitio no puede mandar cambios
await is(ow('PUT', 'goal', { goal: 5000 }, { Origin: 'https://malo.example' }), 403);
await is(ow('PUT', 'goal', { goal: 6000 }), 200); await is(ow('PUT', 'goal', { goal: -1 }), 400);
// Pedidos: precio del servidor, sin duplicados
const R = ref(), o = { who: 'Luis <b>1</b>', source: 'WhatsApp', items: [{ name: 'Pastor', qty: 2, note: '' }, { name: 'Pastor', qty: 1, note: 'Sin cebolla' }, { name: 'Refresco', qty: 1, note: '' }], ref: R, total: 1 };
const { id } = await is(eq('POST', 'orders', o), 201); assert.equal((await is(eq('POST', 'orders', o), 201)).id, id);
let st = await is(eq('GET', 'state'), 200); assert.equal(st.tickets.length, 1); assert.equal(st.tickets[0].total, 152); assert.equal(st.tickets[0].items.length, 3); assert.equal(st.me.role, 'equipo');
for (const items of [{}, [], [null], ...[['Pastor', -1], ['Pastor', 1.5], ['Otro', 1], ['constructor', 1], ['Pastor', 1, 'x'.repeat(81)], ['Pastor', 1, 5]].map(([name, qty, note = '']) => [{ name, qty, note }]), [{ name: 'Pastor', qty: 1, note: '' }, { name: 'Pastor', qty: 1, note: ' ' }]]) await is(eq('POST', 'orders', { ...o, ref: ref(), items }), 400);
await is(eq('PATCH', `orders/${id}`, { status: 'cobrado', pay: 'tarjeta' }), 409);
await is(eq('PATCH', `orders/${id}`, { done: [] }), 200); await is(eq('PATCH', `orders/${id}`, { status: 'listo' }), 409); // falta revisar el "sin cebolla"
await is(eq('PATCH', `orders/${id}`, { done: [st.tickets[0].items.find(i => i.note).id] }), 200);
await is(eq('PATCH', `orders/${id}`, { status: 'listo' }), 200); await is(eq('PATCH', `orders/${id}`, { status: 'cobrado' }), 400); await is(eq('PATCH', `orders/${id}`, { status: 'cobrado', pay: 'efectivo' }), 200); await is(eq('PATCH', `orders/${id}`, { status: 'cobrado', pay: 'efectivo' }), 409);
const rep = r => is(ow('GET', 'report?range=' + r), 200);
for (const r of ['dia', 'semana', 'mes']) { const x = await rep(r); assert.equal(x.sold, 152); assert.equal(x.orders, 1); assert.equal(x.top.find(t => t.name === 'Pastor').qty, 3); assert.equal(x.bars.reduce((s, b) => s + b.value, 0), 152, r); }
assert.equal((await rep('semana')).target, 6000);
// Ganancia: 117 de venta de pastor menos 3 x 14.5; al refresco le falta el costo
await is(ow('PUT', 'costs', { costs: { Pastor: 14.5 } }), 200); await is(ow('PUT', 'costs', { costs: { Pastor: -1 } }), 400); await is(ow('PUT', 'costs', { costs: { Otro: 1 } }), 400);
let g = await rep('dia'); assert.equal(g.profit, 73.5); assert.deepEqual(g.missing, ['Refresco']);
// Corte: 500 + 152 - 100 = 552
const hoy = st.now.day; assert.deepEqual((await is(ow('GET', 'cash'), 200)).sales, { efectivo: 152 });
await is(ow('PUT', 'cash', { day: hoy, opening: 500, spent: 100, counted: 540.5 }), 200); await is(ow('PUT', 'cash', { day: hoy, opening: 500, spent: 100 }), 400); await is(ow('PUT', 'cash', { day: '2020-01-01', opening: 0, spent: 0, counted: 0 }), 400); await is(ow('PUT', 'cash', { day: '2999-01-01', opening: 0, spent: 0, counted: 0 }), 400);
g = await is(ow('GET', 'cash'), 200); assert.equal(g.close.counted, 540.5); assert.equal(g.history[0].diff, -11.5);
// Excel: el corte de hoy trae lo mismo que la pantalla
const X = `from=${hoy}&to=${hoy}`, x = await is(ow('GET', 'export?' + X), 200), y = await is(ow('GET', 'rows?' + X), 200);
assert.equal(x.days[0].total, 152); assert.equal(x.days[0].efectivo, 152); assert.equal(x.cash[0].counted, 540.5); assert.equal(x.cash[0].sales, 152); assert.equal(x.by, 'Jefe'); assert.equal(x.demo, false);
assert.equal(y.next, 0); assert.equal(y.orders.length, 1); assert.deepEqual(y.orders[0].items[1], ['Pastor', 'Sin cebolla', 1, 39]);
for (const q of ['', 'from=2026-12-02&to=2026-12-01', 'from=2026-13-01&to=2026-12-01', 'from=2020-01-01&to=' + hoy, 'from=' + hoy + '&to=2999-01-01']) for (const e of ['export?', 'rows?']) await is(ow('GET', e + q), 400);
await is(ow('GET', 'rows?' + X + '&after=x'), 400);
await is(eq('PATCH', `orders/${id}`, { status: 'regresar' }), 200); assert.deepEqual((await is(ow('GET', 'cash'), 200)).sales, {}); assert.equal((await rep('dia')).sold, 0);
await is(eq('PATCH', `orders/${id}`, { status: 'cancelado' }), 200); assert.equal((await rep('dia')).cancelled.total, 152);
// Promoción: baja el precio de pedidos nuevos
const day = st.now.day, promo = { name: 'Prueba', product: 'Pastor', price: 29, start: day, end: day, dows: [0, 1, 2, 3, 4, 5, 6] };
await is(ow('POST', 'promos', { ...promo, price: 39 }), 400); await is(ow('POST', 'promos', promo), 201);
await is(eq('POST', 'orders', { ...o, ref: ref() }), 201); st = await is(eq('GET', 'state'), 200); assert.equal(st.tickets[0].total, 122); assert.equal(st.promos.length, 1);
const pr = (await is(ow('GET', 'promos'), 200)).promos[0]; assert.equal(pr.impact.during.days, 0);
await is(ow('PATCH', `promos/${pr.id}`, {}), 200); assert.equal((await is(eq('GET', 'state'), 200)).promos.length, 0);
// Cambiar un pedido que ya está en la parrilla: misma cuenta, precio del servidor y nadie pisa a nadie
{
  const get = async i => (await is(eq('GET', 'state'), 200)).tickets.find(t => t.id === i), L = (name, qty, note = '') => ({ name, qty, note });
  const k = (await is(eq('GET', 'state'), 200)).tickets[0], put = (rev, items, r = ref(), i = k.id) => eq('PUT', `orders/${i}`, { rev, items, ref: r }), sold = (await rep('dia')).sold, r1 = ref();
  assert.equal(k.items[0].price, 29); // se pidió con promoción: conserva ese precio
  await is(no('PUT', `orders/${k.id}`, {}), 401); await is(no('GET', 'pagados'), 401);
  for (const bad of [[], [L('Otro', 1)], [L('Pastor', 0)], [L('Pastor', 1), L('Pastor', 2)]]) await is(put(0, bad), 400);
  await is(put(0, [L('Pastor', 2), L('Pastor', 2, 'Sin cebolla'), L('Asada', 1)], r1), 200); await is(put(0, [L('Pastor', 2), L('Pastor', 2, 'Sin cebolla'), L('Asada', 1)], r1), 200); // el mismo envío dos veces
  let t = await get(k.id); assert.equal(t.rev, 1); assert.equal(t.total, 4 * 29 + 42); assert.deepEqual(t.news.add, [['Pastor', 'Sin cebolla', 1], ['Asada', '', 1]]); assert.deepEqual(t.news.gone, [['Refresco', '', 1]]);
  await is(put(0, [L('Pastor', 9)]), 409); // pantalla vieja
  await is(eq('PATCH', `orders/${k.id}`, { done: [] }), 409); await is(eq('PATCH', `orders/${k.id}`, { status: 'cancelado' }), 409);
  const race = await Promise.all([1, 2, 3, 4, 5].map(q => put(1, [L('Pastor', 2), L('Asada', q), L('Limonada', q)]))); assert.deepEqual(race.map(r => r.s).sort(), [200, 409, 409, 409, 409]);
  t = await get(k.id); assert.equal(t.rev, 2); assert.equal(t.items.length, 3); assert.equal(t.items[1].qty, t.items[2].qty); assert.equal(t.total, t.items.reduce((s, i) => s + i.qty * i.price, 0));
  await is(eq('PATCH', `orders/${k.id}`, { status: 'listo', rev: 2 }), 409); // falta palomear lo nuevo
  await is(eq('PATCH', `orders/${k.id}`, { done: t.items.map(i => i.id), rev: 2 }), 200); await is(eq('PATCH', `orders/${k.id}`, { status: 'listo', rev: 2 }), 200);
  await is(put(2, [L('Pastor', 2), L('Refresco', 1)]), 200); t = await get(k.id); assert.equal(t.status, 'pendiente'); assert.deepEqual(t.done, [t.items.find(i => i.name === 'Pastor').id]); // vuelve a la parrilla solo por lo nuevo
  await is(eq('PATCH', `orders/${k.id}`, { done: t.items.map(i => i.id), rev: 3 }), 200); await is(eq('PATCH', `orders/${k.id}`, { status: 'listo', rev: 3 }), 200);
  await is(eq('POST', 'orders', { parent: k.id, items: [L('Asada', 1)], ref: ref() }), 409); // todavía no se paga
  await is(eq('PATCH', `orders/${k.id}`, { status: 'cobrado', pay: 'efectivo', rev: 1 }), 409); await is(eq('PATCH', `orders/${k.id}`, { status: 'cobrado', pay: 'efectivo', rev: 3 }), 200);
  await is(put(3, [L('Pastor', 1)]), 409); assert.equal((await rep('dia')).sold, sold + 93);
  // Agregar a un ticket pagado: lo pagado no cambia y lo nuevo se cobra aparte
  const r2 = ref(), more = (r, items = [L('Asada', 2, 'Sin cilantro')], parent = k.id) => eq('POST', 'orders', { parent, items, ref: r, who: 'Otro', source: 'Otro' });
  for (const p of [null, 'x', 1.5]) await is(more(ref(), undefined, p), 400); await is(more(ref(), undefined, 99999), 409);
  const twice = await Promise.all([more(r2), more(r2), more(ref()), more(ref())]), won = twice.filter(r => r.s === 201); assert.ok(won.length >= 1 && new Set(won.map(r => r.d.id)).size === 1, JSON.stringify(twice));
  const c = won[0].d.id; t = await get(c); assert.equal(t.parent, k.id); assert.equal(t.who, k.who); assert.equal(t.source, 'WhatsApp'); assert.equal(t.total, 84); assert.equal(t.paid.length, 1); assert.equal(t.paid[0].total, 93); assert.equal(t.paid[0].items.length, 2);
  assert.equal((await rep('dia')).sold, sold + 93); await is(eq('PATCH', `orders/${k.id}`, { status: 'regresar' }), 409); await is(more(ref(), undefined, c), 409);
  await is(put(0, [L('Asada', 2, 'Sin cilantro'), L('Refresco', 1)], ref(), c), 200); t = await get(c); await is(eq('PATCH', `orders/${c}`, { done: t.items.map(i => i.id), rev: 1 }), 200); await is(eq('PATCH', `orders/${c}`, { status: 'listo', rev: 1 }), 200); await is(eq('PATCH', `orders/${c}`, { status: 'cobrado', pay: 'tarjeta', rev: 1 }), 200);
  const a = (await is(eq('GET', 'pagados'), 200)).paid.find(x => x.id === k.id); assert.deepEqual(a.parts.map(p => [p.total, p.pay]), [[93, 'efectivo'], [119, 'tarjeta']]);
  const e = await is(ow('GET', 'export?' + X), 200), rw = (await is(ow('GET', 'rows?' + X), 200)).orders, paid = rw.filter(o => o.status === 'cobrado'), sum = (l, f) => l.reduce((s, o) => s + f(o), 0);
  assert.equal(e.days[0].total, sold + 212); assert.equal(sum(paid, o => o.total), sold + 212); assert.equal(sum(paid, o => sum(o.items, i => i[2] * i[3])), sold + 212); assert.equal(e.days[0].efectivo, 93); assert.equal(e.days[0].tarjeta, 119); assert.equal(e.days[0].orders, 1); assert.equal(sum(e.sources, s => s.orders), 1); assert.equal(rw.find(o => o.id === c).parent, k.id);
  assert.deepEqual((await is(ow('GET', 'cash'), 200)).sales, { efectivo: 93, tarjeta: 119 });
  const c2 = (await is(more(ref()), 201)).id; assert.equal((await get(c2)).paid.length, 2); await is(eq('PATCH', `orders/${c2}`, { status: 'cancelado', rev: 0 }), 200); // se puede agregar otra vez, y cancelar solo eso
}
// Mejoras: el servidor siempre cobra la del taco, y la parrilla solo palomea el taco
{
  const L = (name, qty, note = '') => ({ name, qty, note }), { id } = await is(eq('POST', 'orders', { who: 'Mesa 10', source: 'Mesa', ref: ref(), items: [L('Pastor', 2, 'A quesadilla'), L('Asada', 1)] }), 201), get = async () => (await is(eq('GET', 'state'), 200)).tickets.find(t => t.id === id);
  let t = await get(); assert.equal(t.total, 2 * (39 + 15) + 42); assert.equal(t.items.find(i => i.name === 'Mejora a quesadilla').qty, 2);
  await is(eq('PUT', `orders/${id}`, { rev: 0, ref: ref(), items: [L('Pastor', 2, 'A quesadilla'), L('Asada', 1, 'A gringa'), L('Mejora a quesadilla', 2), L('Mejora a gringa', 1)] }), 200); t = await get(); assert.equal(t.total, 108 + 72);
  await is(eq('PATCH', `orders/${id}`, { status: 'listo', rev: 1 }), 409); await is(eq('PATCH', `orders/${id}`, { done: t.items.filter(i => i.note).map(i => i.id), rev: 1 }), 200); await is(eq('PATCH', `orders/${id}`, { status: 'listo', rev: 1 }), 200); await is(eq('PATCH', `orders/${id}`, { status: 'cancelado', rev: 1 }), 200);
}
// Mesas: del 1 al 10 y una sola cuenta abierta por mesa, aunque manden varios celulares a la vez
{
  const L = (name, qty, note = '') => ({ name, qty, note }), send = (items, r = ref(), who = 'Mesa 3') => eq('POST', 'orders', { who, source: 'Mesa', items, ref: r }), open = async () => (await is(eq('GET', 'state'), 200)).tickets.filter(t => t.who === 'Mesa 3');
  for (const who of ['Mesa 0', 'Mesa 11', 'Mesa', '3', 'mesa 3']) await is(send([L('Asada', 1)], ref(), who), 400);
  const refs = Array.from({ length: 6 }, ref), all = await Promise.all([...refs, ...refs].map(r => send([L('Asada', 1), L('Pastor', 1, 'A quesadilla')], r))); assert.ok(all.every(r => r.s === 201), JSON.stringify(all.map(r => r.d))); assert.equal(new Set(all.map(r => r.d.id)).size, 1);
  let [t, ...more] = await open(); assert.equal(more.length, 0); assert.deepEqual(t.items.map(i => i.qty), [6, 6, 6]); assert.equal(t.total, 6 * (42 + 39 + 15));
  await is(eq('PATCH', `orders/${t.id}`, { done: t.items.map(i => i.id), rev: t.rev }), 200); await is(eq('PATCH', `orders/${t.id}`, { status: 'listo', rev: t.rev }), 200);
  const late = ref(), j = await is(send([L('Refresco', 1)], late), 201); assert.deepEqual([j.id, j.joined, j.back], [t.id, true, true]); [t] = await open(); assert.equal(t.status, 'pendiente'); assert.deepEqual(t.news.add, [['Refresco', '', 1]]);
  await is(send([L('Refresco', 95)]), 201); await is(send([L('Refresco', 95)]), 400); [t] = await open(); await is(eq('PATCH', `orders/${t.id}`, { done: t.items.map(i => i.id), rev: t.rev }), 200); await is(eq('PATCH', `orders/${t.id}`, { status: 'listo', rev: t.rev }), 200); await is(eq('PATCH', `orders/${t.id}`, { status: 'cobrado', pay: 'efectivo', rev: t.rev }), 200);
  assert.equal((await is(send([L('Refresco', 1)], late), 201)).id, t.id); assert.equal((await open()).length, 0); // reenvío tardío: no abre otra cuenta
  const n = await is(send([L('Asada', 1)]), 201); assert.notEqual(n.id, t.id); await is(eq('PATCH', `orders/${n.id}`, { status: 'cancelado', rev: 0 }), 200); // ya pagada, la mesa empieza de cero
}
// Gastos: lista y presupuesto por semana; no mueve ventas ni caja
{
  const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), get = async w => is(ow('GET', 'gastos' + (w ? '?week=' + w : '')), 200), cash0 = await is(ow('GET', 'cash'), 200), rep0 = await rep('semana');
  let g = await get(); const W = g.week, next = plus(W, 7); assert.equal(new Date(W).getUTCDay(), 1); assert.equal(g.live, true); assert.equal(g.budget, null); assert.equal(g.lines.length, 0); assert.equal(g.sold, rep0.sold);
  const line = { week: W, grp: 'Carnes', name: 'Arrachera', unit: 'kg', qty: 3.5, price: 268.5 };
  for (const bad of [{ week: plus(W, 1) }, { week: plus(W, 70) }, { week: 'x' }, { grp: '' }, { name: ' ' }, { name: 'x'.repeat(41) }, { unit: 'litro' }, { unit: 'constructor' }, { qty: 0 }, { qty: '3' }, { qty: -1 }, { price: -1 }, { price: null }, { paid: 'x' }, { unit: 'total', qty: 2 }]) await is(ow('POST', 'gastos', { ...line, ...bad }), 400);
  await is(ow('POST', 'gastos', line), 200); await is(ow('POST', 'gastos', line), 409); await is(ow('POST', 'gastos', { ...line, grp: 'Limpieza <b>', name: 'Jabón', unit: 'total', qty: 1, price: 120 }), 200);
  for (const amount of [0, -1, 'x', null]) await is(ow('PUT', 'gastos/presupuesto', { week: W, amount }), 400); await is(ow('PUT', 'gastos/presupuesto', { week: W, amount: 3000 }), 200);
  g = await get(); const [x, y2] = g.lines; assert.equal(g.budget, 3000); assert.deepEqual([x.qty, x.price, x.paid], [3.5, 268.5, null]); assert.ok(g.groups.includes('Limpieza <b>'));
  await is(ow('PATCH', `gastos/${x.id}`, { paid: -1 }), 400); await is(ow('PATCH', `gastos/${x.id}`, { paid: 945 }), 200); await is(ow('PATCH', `gastos/${y2.id}`, { ...line, qty: 1 }), 409); await is(ow('PATCH', 'gastos/99999', { paid: 1 }), 409);
  await is(ow('POST', 'gastos/copiar', { week: next }), 200); await is(ow('POST', 'gastos/copiar', { week: next }), 409); const n = await get(next); assert.equal(n.budget, 3000); assert.deepEqual(n.lines.map(l => [l.name, l.price, l.paid]), [['Arrachera', 270, null], ['Jabón', 120, null]]); assert.equal(n.prev.length, 2);
  await is(ow('DELETE', `gastos/${y2.id}`, {}), 200); await is(ow('DELETE', `gastos/${y2.id}`, {}), 409); assert.equal((await get()).lines.length, 1);
  for (const raw of [null, { Otro: { taco: 80 } }, { Asada: { taco: 0 } }, { Asada: { taco: 9000 } }, { Asada: 5 }]) await is(ow('PUT', 'gastos/carne', { raw }), 400);
  await is(ow('PUT', 'gastos/carne', { raw: { Pastor: { taco: 80 } } }), 200); assert.deepEqual((await get()).raw, { Pastor: { taco: 80 } }); const later = await get(next); assert.equal(later.need.Pastor.kg, null); // la semana en curso todavía no cuenta
  assert.deepEqual(await is(ow('GET', 'cash'), 200), cash0); assert.deepEqual((await rep('semana')).sold, rep0.sold);
}
// Horario: solo el dueño lo cambia; cualquiera lo lee
{
  const pub = async () => { const r = await fetch(U + '/api/horario'); assert.equal(r.headers.get('access-control-allow-origin'), '*'); return r.json(); }, h0 = await pub(), T = st.now.day, plus = n => new Date(Date.parse(T + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  assert.deepEqual(Object.keys(h0).sort(), ['days', 'groups', 'notices', 'week']); assert.equal(h0.week[1], null); assert.equal(h0.days.length, 100);
  const ex = { from: plus(2), to: plus(2), kind: 'cerrado', msg: 'Festejamos <b>un cumpleaños</b>' };
  for (const c of [eq, no]) for (const [m, p, b] of [['PUT', 'horario', { week: h0.week }], ['POST', 'especial', ex], ['DELETE', 'especial/1', {}]]) await is(c(m, p, b), c === eq ? 403 : 401);
  await is(ow('POST', 'especial', ex, { Origin: 'https://malo.example' }), 403);
  for (const bad of [{ kind: 'otro' }, { kind: 'constructor' }, { from: plus(-1) }, { from: '2026-02-30' }, { to: plus(1) }, { to: plus(200) }, { msg: 'x'.repeat(141) }, { msg: 5 }, { kind: 'aviso', msg: ' ' }, { kind: 'especial' }, { kind: 'especial', open: '18:00', close: '15:00' }, { kind: 'especial', open: '25:00', close: '26:00' }]) await is(ow('POST', 'especial', { ...ex, ...bad }), 400);
  await is(ow('POST', 'especial', ex), 201); await is(ow('POST', 'especial', { ...ex, from: plus(1) }), 400); // no se enciman
  await is(ow('POST', 'especial', { from: T, to: T, kind: 'especial', open: '10:00', close: '24:00', msg: '' }), 201); await is(ow('POST', 'especial', { from: T, to: plus(3), kind: 'aviso', msg: 'Hola' }), 201);
  const h1 = await pub(); assert.deepEqual(h1.days[0], [T, ['10:00', '24:00']]); assert.equal(h1.days[2][1], null); assert.equal(h1.notices.length, 3); assert.ok(h1.notices.some(n => n.msg === ex.msg && /no abrimos/.test(n.title)));
  for (const s of (await is(ow('GET', 'state'), 200)).hours.special) await is(ow('DELETE', `especial/${s.id}`, {}), 200);
  assert.deepEqual((await pub()).days, h0.days); assert.equal((await pub()).notices.length, 0);
  for (const w of [null, {}, { ...h0.week, 2: ['15:00'] }, { ...h0.week, 2: ['22:00', '15:00'] }, { ...h0.week, 2: ['a', 'b'] }, { 0: null, 1: null, 2: null, 3: null, 4: null, 5: null, 6: null }]) await is(ow('PUT', 'horario', { week: w }), 400);
  await is(ow('PUT', 'horario', { week: { ...h0.week, 1: ['09:00', '14:30'], 2: null } }), 200); const h2 = await pub(); assert.deepEqual(h2.week[1], ['09:00', '14:30']); assert.equal(h2.week[2], null); assert.ok(h2.groups.some(g => g.days === 'Lunes' && g.hours === '9 AM a 2:30 PM'));
  await is(ow('PUT', 'horario', { week: h0.week }), 200);
}
// Quitar acceso cierra la sesión al momento; no te lo puedes quitar tú
const us = (await is(ow('GET', 'users'), 200)).users; assert.ok(!JSON.stringify(us).includes('hash'));
await is(ow('PATCH', `users/${us.find(u => u.me).id}`, { active: false }), 400);
await is(ow('PATCH', `users/${us.find(u => !u.me).id}`, { active: false }), 200); await is(eq('GET', 'state'), 401); await is(eq('POST', 'login', { username: 'cocina', pass: P }), 401);
// Se bloquea tras 5 intentos, aunque lleguen a la vez
const many = await Promise.all(Array.from({ length: 12 }, () => no('POST', 'login', { username: 'jefe', pass: 'incorrecta-1' }))); assert.equal(many.filter(r => r.s === 401).length, 5);
await is(no('POST', 'login', { username: 'jefe', pass: P }), 429);
await is(ow('POST', 'logout', {}), 200); await is(ow('GET', 'state'), 401);
console.log('Todo bien');
