import test from 'node:test';
import assert from 'node:assert/strict';
import { setHours, getSchedule, changeWeek, isOpen, publicHours } from '../public/horario.js';
import { meatNeed, listTotal, spentOf, risesOf, copyOf } from '../public/gastos.js';
import { period, previous, report, impact, priceOn, move, amend, fold, unfold, cover, kitchen } from '../public/core.js';
const base = { goal: 6000, items: [], hours: [] };
test('la semana va de lunes a domingo, también en domingo y cambio de año', () => {
  assert.deepEqual(period('semana', '2026-12-20'), ['2026-12-14', '2026-12-20']); assert.deepEqual(period('semana', '2027-01-01'), ['2026-12-28', '2027-01-03']);
  assert.deepEqual(previous('mes', '2027-01-01'), ['2026-12-01', '2026-12-31']); assert.equal(move('mes', '2026-12-31', -1), '2026-11-30');
});
test('el ritmo cuenta días completos y la parte de hoy', () => {
  const r = report({ ...base, range: 'semana', date: '2026-12-18', now: { day: '2026-12-18', hour: 18.5 }, days: [{ day: '2026-12-15', total: 1200, orders: 5 }, { day: '2026-12-08', total: 600, orders: 3 }, { day: '2026-12-12', total: 900, orders: 3 }] });
  assert.equal(r.pace, 3500); assert.equal(r.target, 6000); assert.equal(r.before, 600); assert.equal(r.bars.length, 6);
});
test('el mes suma lo mismo por semanas', () => {
  const days = Array.from({ length: 31 }, (_, i) => ({ day: `2026-12-${String(i + 1).padStart(2, '0')}`, total: 10, orders: 1 }));
  const r = report({ ...base, range: 'mes', date: '2026-12-10', now: { day: '2027-01-05', hour: 16 }, days }); assert.equal(r.sold, 310); assert.equal(r.bars.reduce((s, b) => s + b.value, 0), 310); assert.equal(r.target, 27000);
});
test('la promoción se compara con los mismos días y no cuenta hoy', () => {
  const p = { product: 'Pastor', price: 29, start: '2026-12-02', end: '2026-12-31', dows: [3] };
  assert.equal(priceOn('Pastor', [p], '2026-12-09'), 29); assert.equal(priceOn('Pastor', [p], '2026-12-10'), 39);
  const d = (day, total) => ({ day, total }), i = (day, qty) => ({ day, name: 'Pastor', qty, amount: qty * 30 });
  const x = impact(p, { days: [d('2026-11-18', 1000), d('2026-11-25', 1200), d('2026-11-26', 9999), d('2026-12-02', 1500), d('2026-12-09', 50)], items: [i('2026-11-18', 10), i('2026-12-02', 30)] }, '2026-12-09');
  assert.deepEqual([x.before.days, x.before.qty, x.before.total, x.during.days, x.during.qty], [2, 5, 1100, 1, 30]);
});
test('los días de excepción cambian la meta, el horario y el aviso', () => {
  const s = (from, to, kind, x = {}) => ({ id: 1, from, to, kind, msg: '', ...x }), run = () => report({ ...base, range: 'semana', date: '2026-12-18', now: { day: '2026-12-18', hour: 0 }, days: [] });
  const t0 = run().target, n0 = run().bars.length;
  setHours({ special: [s('2026-12-19', '2026-12-19', 'cerrado')] }); assert.ok(run().target < t0); assert.equal(run().bars.length, n0 - 1); assert.equal(isOpen('2026-12-19'), false);
  setHours({ special: [s('2026-12-14', '2026-12-14', 'especial', { open: '10:00', close: '14:00' })] }); assert.equal(run().target, t0); assert.equal(isOpen('2026-12-14'), true); // lunes extra: se vende, pero no sube la meta
  assert.equal(report({ ...base, range: 'dia', date: '2026-12-14', now: { day: '2026-12-15', hour: 0 }, days: [] }).bars.map(b => b.label).join(), '10 AM,11 AM,12 PM,1 PM');
  setHours({ special: [s('2026-12-14', '2026-12-20', 'cerrado')] }); const r = run(); assert.equal(r.target, 0); assert.equal(r.pace, 0); for (const x of ['dia', 'semana', 'mes']) assert.ok(report({ ...base, range: x, date: '2026-12-18', now: { day: '2026-12-18', hour: 16 }, days: [] }).bars.length);
  assert.equal(publicHours('2026-12-13').notices[0].title, 'Del 14 al 20 de diciembre no abrimos.'); assert.equal(publicHours('2026-12-01').notices.length, 0);
  assert.equal(publicHours('2026-12-15').notices[0].title, 'Hoy no abrimos. Regresamos a nuestro horario después del domingo 20 de diciembre.');
  setHours({}); assert.equal(run().target, t0);
});
test('un horario nuevo no cambia las metas de semanas pasadas', () => {
  const at = date => report({ ...base, range: 'semana', date, now: { day: '2026-12-18', hour: 0 }, days: [] }), t0 = at('2026-12-08').target, w = getSchedule().week;
  setHours(changeWeek({ ...w, 1: ['14:00', '20:00'] }, '2026-12-18')); assert.equal(at('2026-12-08').target, t0); assert.equal(isOpen('2026-12-07'), false); assert.equal(isOpen('2026-12-21'), true); assert.equal(at('2026-12-22').target, t0); assert.equal(at('2026-12-22').bars.length, 7);
  setHours(changeWeek({ ...w, 0: null }, '2026-12-18')); assert.equal(getSchedule().past.length, 1); assert.equal(isOpen('2026-12-20'), false);
  setHours({});
});
test('cambiar un pedido conserva precios y marca lo nuevo y lo que ya no va', () => {
  const L = (name, qty, note = '') => ({ name, note, qty }), price = () => 99;
  const t = { status: 'pendiente', done: [1], news: {}, items: [{ id: 1, ...L('Pastor', 2), price: 29 }, { id: 2, ...L('Refresco', 1), price: 35 }] };
  const a = amend(t, [L('Pastor', 3), L('Pastor', 1, 'Sin cebolla'), L('Asada', 1)], price);
  assert.equal(a.total, 4 * 29 + 99); assert.deepEqual(a.done, []); assert.deepEqual(a.news, { add: [['Pastor', '', 1], ['Pastor', 'Sin cebolla', 1], ['Asada', '', 1]], gone: [['Refresco', '', 1]] });
  // Quitar algo que apenas se había agregado no deja aviso; quitar algo ya hecho sí
  const u = { ...t, done: a.done, news: a.news, items: a.rows.map((r, i) => ({ id: i + 1, ...r })) }, b = amend(u, [L('Pastor', 2), L('Refresco', 1)], price);
  assert.deepEqual(b.news, { add: [['Refresco', '', 1]], gone: [] });
  const ready = { ...t, status: 'listo', done: [] }, less = amend(ready, [L('Pastor', 1)], price), more = amend(ready, [L('Pastor', 2), L('Refresco', 2)], price);
  assert.equal(less.status, 'listo'); assert.deepEqual(less.news, { add: [], gone: [] }); assert.equal(more.status, 'pendiente'); assert.ok(more.back); assert.deepEqual(more.done, [1]);
});
test('gastos: kilos según lo vendido, totales y precios que cambian', () => {
  const n = meatNeed([{ name: 'Arrachera', qty: 160 }, { name: 'Pastor ½ kg', qty: 8 }, { name: 'Asada', qty: 4 }], 4, { Arrachera: { taco: 80 }, Pastor: { taco: 80, kilo: 1350 } });
  assert.deepEqual(n.Arrachera, { tacos: 40, kilos: 0, kg: 3.5 }); assert.deepEqual(n.Pastor, { tacos: 0, kilos: 1, kg: 1.5 }); assert.equal(n.Asada.kg, null); assert.equal(n.Bistec.kg, null);
  const L = (id, name, unit, qty, price, paid = null) => ({ id, grp: 'Carnes', name, unit, qty, price, paid }), list = [L(1, 'Arrachera', 'kg', 3.5, 268), L(2, 'Verdura', 'total', 1, 300, 280)];
  assert.equal(listTotal(list), 938 + 280); assert.equal(spentOf(list), 280); assert.deepEqual(risesOf(list, [L(9, 'Arrachera', 'kg', 4, 250, 1016)]), { 1: 14 });
  assert.deepEqual(copyOf([L(9, 'Arrachera', 'kg', 4, 250, 1016)]), [{ grp: 'Carnes', name: 'Arrachera', unit: 'kg', qty: 4, price: 254 }]);
});
test('mejoras: el taco lleva la suya y se cobra en su renglón', () => {
  const L = (name, qty, note = '') => ({ name, qty, note }), cart = [L('Pastor', 2, 'A quesadilla'), L('Asada', 1, 'A quesadilla. Sin cebolla'), L('Asada', 1), L('Mejora a quesadilla', 1), L('Bistec', 1, 'A gringa')], all = unfold(cart);
  assert.deepEqual(all.filter(l => l.name.startsWith('Mejora')), [L('Mejora a quesadilla', 4), L('Mejora a gringa', 1)]); assert.deepEqual(fold(all), cart); assert.deepEqual(cover(all), all); assert.deepEqual(cover([L('Pastor', 2, 'A volcán')]), [L('Pastor', 2, 'A volcán'), L('Mejora a volcán', 2)]);
  assert.deepEqual(fold([L('Refresco', 1, 'A quesadilla'), L('Mejora a quesadilla', 1)]).length, 2); // solo los tacos se mejoran
  const items = [{ id: 1, ...L('Pastor', 2, 'A quesadilla') }, { id: 2, ...L('Mejora a quesadilla', 2) }], news = { add: [['Pastor', 'A quesadilla', 2], ['Mejora a quesadilla', '', 2]], gone: [['Asada', 'A gringa', 1], ['Mejora a gringa', '', 1]] };
  const k = kitchen({ items, news, done: [] }); assert.equal(k.items.length, 1); assert.equal(k.add.size, 1); assert.equal(k.gone.length, 1); assert.ok(k.pending); assert.ok(!kitchen({ items, news, done: [1] }).pending);
});
