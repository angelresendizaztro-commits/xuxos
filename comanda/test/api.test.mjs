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
for (const [m, p, b] of [['GET', 'report?range=semana'], ['GET', 'export?from=2026-12-01&to=2026-12-02'], ['GET', 'rows?from=2026-12-01&to=2026-12-02'], ['PUT', 'goal', { goal: 1000 }], ['GET', 'cash'], ['PUT', 'cash', {}], ['GET', 'costs'], ['PUT', 'costs', {}], ['GET', 'promos'], ['POST', 'promos', {}], ['PATCH', 'promos/1', {}], ['GET', 'users'], ['POST', 'users', {}], ['PATCH', 'users/1', { active: false }]]) await is(eq(m, p, b), 403);
// Otro sitio no puede mandar cambios
await is(ow('PUT', 'goal', { goal: 5000 }, { Origin: 'https://malo.example' }), 403);
await is(ow('PUT', 'goal', { goal: 6000 }), 200); await is(ow('PUT', 'goal', { goal: -1 }), 400);
// Pedidos: precio del servidor, sin duplicados
const R = ref(), o = { who: 'Mesa <b>1</b>', source: 'Mesa', items: [{ name: 'Pastor', qty: 2, note: '' }, { name: 'Pastor', qty: 1, note: 'Sin cebolla' }, { name: 'Refresco', qty: 1, note: '' }], ref: R, total: 1 };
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
