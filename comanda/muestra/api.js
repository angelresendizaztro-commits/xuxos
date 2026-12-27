// Muestra sin servidor: ventas inventadas, siempre iguales, en memoria. Fecha fija: viernes 18 de diciembre de 2026.
import { PRICE, amend, isDay, addDays, daysIn, before, total, dow, isOpen, span, period, priceOn, promoOn, report, impact } from './core.js';
import { setHours, getSchedule, changeWeek, wrongWeek, wrongSpecial } from './horario.js';
export const DEMO = true;
const T0 = Date.now(), BASE = Date.UTC(2026, 11, 19, 2, 12), TODAY = '2026-12-18';
const now = () => { const ms = BASE + Date.now() - T0; return { day: TODAY, hour: 20.2 + (Date.now() - T0) / 36e5, ms }; };
let me = null, goal = 10000, next = 1, seed = 98;
const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const promos = [
  { id: 1, name: 'Miércoles de pastor', product: 'Pastor', price: 29, start: '2026-11-25', end: '2026-12-30', dows: [3] },
  { id: 2, name: 'Jueves de limonada', product: 'Limonada', price: 35, start: '2026-12-03', end: '2026-12-31', dows: [4] }
];
let users = [{ id: 1, username: 'dueno', name: 'Dueño', role: 'dueno', active: 1 }, { id: 2, username: 'parrilla', name: 'Parrilla', role: 'equipo', active: 1 }, { id: 3, username: 'caja', name: 'Caja', role: 'equipo', active: 1 }];
const POP = [['Tocineta', 15], ['Arrachera', 13], ['Pastor', 8], ['Asada', 7], ['Jalapeño XuxoSpecial', 7], ['Refresco', 11], ['Hamburguesa de tocineta', 3], ['Limonada', 5], ['Mejora a quesadilla', 5], ['Bistec', 4], ['Chorizo', 3], ['Cebollitas o nopales', 2], ['Pastor ½ kg', 1], ['Arrachera ½ kg', 1]];
const WHEN = [1, 1, 2, 4, 5, 4, 2], sales = [];
const pick = list => { let x = rand() * list.reduce((s, i) => s + i[1], 0); for (const i of list) if ((x -= i[1]) < 0) return i[0]; return list[0][0]; };
const totalOf = (items, day) => items.reduce((s, [n, q]) => s + q * priceOn(n, promos, day), 0);
for (const day of span('2026-10-01', TODAY)) {
  if (!isOpen(day)) continue;
  const wed = promoOn(promos[0], day);
  let left = [2250, 0, 1330, 1240, 1500, 2050, 2500][dow(day)] * (.88 + rand() * .24) * (wed ? 1.2 : 1);
  if (day === TODAY) left = 2050;
  while (left > 60) {
    const items = {}, pop = POP.map(([n, w]) => [n, wed && n === 'Pastor' ? w * 3 : w]);
    for (let k = 2 + rand() * 2 | 0; k--;) { const n = pick(pop); items[n] = (items[n] || 0) + (n.includes('kg') || n.startsWith('Hamb') ? 1 : 1 + (rand() * 2 | 0)); }
    const list = Object.entries(items), total = totalOf(list, day);
    let hour = 15 + pick(WHEN.map((w, i) => [i, w])); if (day === TODAY) hour = Math.min(20, hour);
    sales.push({ day, hour, total, items: list.map(([n, q]) => [n, q, priceOn(n, promos, day)]) }); left -= total;
  }
}
let tickets = [], cancelled = [];
const HOW = ['efectivo', 'tarjeta', 'efectivo', 'efectivo', 'transferencia', 'efectivo', 'tarjeta', 'efectivo'];
sales.forEach((s, i) => { s.pay = HOW[i % 8]; });
const costs = { 'Jalapeño XuxoSpecial': 31, Tocineta: 22, Arrachera: 27, Asada: 19, Bistec: 18, Pastor: 14, 'Hamburguesa de tocineta': 68, 'Hamburguesa de arrachera': 74, 'Mejora a quesadilla': 6, 'Pastor ½ kg': 98, 'Arrachera ½ kg': 150, 'Cebollitas o nopales': 14, Refresco: 16, Limonada: 11 };
const cashOf = day => sales.filter(s => s.day === day && s.pay === 'efectivo').reduce((x, s) => x + s.total, 0);
const cash = Object.fromEntries([['2026-12-17', 0], ['2026-12-16', -50], ['2026-12-15', 0], ['2026-12-13', 12], ['2026-12-12', 0], ['2026-12-11', 0]].map(([d, diff]) => [d, { opening: 500, spent: 120, counted: 380 + cashOf(d) + diff, note: '', closed_at: 1 }]));
let line = 1;
const push = (who, source, items, mins, parent = null) => { const list = items.map(i => ({ note: '', price: priceOn(i.name, promos, TODAY), ...i, id: line++ })); tickets.push({ id: next++, parent, rev: 0, news: {}, who, source, due_at: now().ms + mins * 6e4, status: 'pendiente', done: [], items: list, total: total(list.map(i => ({ t: i.qty * i.price })), 't') }); return next - 1; };
// Los de hoy llevan ticket, para poder agregarles algo
sales.filter(s => s.day === TODAY).reverse().forEach((s, i) => { s.t = { id: 114 - i, parent: null, rev: 0, news: {}, who: 'Mesa ' + (i % 8 + 1), source: 'Mesa', status: 'cobrado', done: [], total: s.total, items: s.items.map(([name, qty, price]) => ({ id: line++, name, note: '', qty, price })) }; });
next = 115;
push('Mesa 4', 'Mesa', [{ name: 'Tocineta', qty: 2 }, { name: 'Tocineta', qty: 1, note: 'Sin cebolla, sin cilantro' }, { name: 'Mejora a quesadilla', qty: 2 }, { name: 'Refresco', qty: 2 }], -2); tickets[0].done = [tickets[0].items[3].id];
push('Mariana', 'WhatsApp', [{ name: 'Hamburguesa de arrachera', qty: 1, note: 'Sin jitomate' }, { name: 'Arrachera', qty: 2 }], 18);
push('Mesa 2', 'Mesa', [{ name: 'Pastor ½ kg', qty: 1 }, { name: 'Cebollitas o nopales', qty: 1 }, { name: 'Agua grande', qty: 1 }], 11);

const rows = () => {
  const days = {}, items = {}, hours = {};
  for (const s of sales) {
    const d = days[s.day] ??= { day: s.day, total: 0, orders: 0 }; d.total += s.total; if (!s.t?.parent) d.orders++;
    const h = hours[s.day + s.hour] ??= { day: s.day, hour: s.hour, total: 0 }; h.total += s.total;
    for (const [n, q, p] of s.items) { const i = items[s.day + n] ??= { day: s.day, name: n, qty: 0, amount: 0 }; i.qty += q; i.amount += q * p; }
  }
  return { days: Object.values(days), items: Object.values(items), hours: Object.values(hours) };
};
const partsOf = id => sales.filter(s => s.t && (s.t.id === id || s.t.parent === id)).sort((a, b) => a.t.id - b.t.id).map(s => ({ id: s.t.id, total: s.total, pay: s.pay, items: s.t.items }));
const clash = m => { throw Object.assign(new Error(m), { status: 409 }); };
const no = m => { throw Object.assign(new Error(m), { status: 400 }); };
export async function call(method, path, b) {
  const [url, qs] = path.split('?'), id = +url.split('/')[1], key = `${method} ${url.split('/')[0]}`, t = tickets.find(x => x.id === id);
  if (key === 'POST login') { me = b.username === 'dueno' ? { name: 'Dueño', role: 'dueno' } : { name: 'Parrilla', role: 'equipo' }; return { me }; }
  if (!me) throw Object.assign(new Error('Inicia sesión.'), { status: 401 });
  if (key === 'POST logout') { me = null; return {}; }
  if (key === 'GET state') return structuredClone({ me, now: now(), hours: getSchedule(), promos: promos.filter(p => p.start <= TODAY && p.end >= TODAY), tickets: tickets.sort((x, y) => x.due_at - y.due_at).map(t => t.parent ? { ...t, paid: partsOf(t.parent) } : t) });
  if (key === 'GET pagados') return structuredClone({ paid: sales.filter(s => s.t && s.day === TODAY && !s.t.parent).map(s => s.t).sort((a, b) => b.id - a.id).map(({ id, who, source }) => ({ id, who, source, parts: partsOf(id) })) });
  if (key === 'PUT orders') { if (!t || t.rev !== b.rev) clash('Ese pedido ya cambió en otro dispositivo.'); const n = amend(t, b.items, x => priceOn(x, promos, TODAY)), old = t.items; Object.assign(t, { total: n.total, status: n.status, done: n.done, news: n.news, rev: t.rev + 1, due_at: n.back ? Math.max(t.due_at, now().ms + 15 * 6e4) : t.due_at, items: n.rows.map(r => ({ ...r, id: old.find(i => i.name === r.name && i.note === r.note)?.id ?? line++ })) }); return { back: n.back }; }
  if (key === 'POST orders' && b.parent) { const s = sales.find(x => x.t?.id === b.parent); if (!s || tickets.some(x => x.parent === b.parent)) clash('Solo se puede agregar a un ticket pagado hoy que no tenga nada pendiente.'); return { id: push(s.t.who, s.t.source, b.items, b.mins ?? 15, b.parent) }; }
  if (key === 'POST orders') return { id: push(b.who, b.source, b.items, b.mins ?? 15) };
  if (key === 'PATCH orders') {
    if (b.done) { t.done = b.done; return {}; }
    if (b.status === 'listo' && t.items.some(i => (i.note || t.news.add?.some(([n, x]) => n === i.name && x === i.note)) && !t.done.includes(i.id))) clash('Primero revisa y palomea lo marcado.');
    if (b.status === 'regresar' && [...tickets, ...sales.map(s => s.t || {})].some(x => x.parent === id)) clash('A ese ticket ya se le agregaron productos. Ya no se puede deshacer su cobro.');
    if (b.status === 'cobrado') { t.sale = { day: TODAY, hour: Math.floor(now().hour), total: t.total, items: t.items.map(i => [i.name, i.qty, i.price]) }; t.sale.pay = b.pay; t.sale.t = t; sales.push(t.sale); tickets = tickets.filter(x => x !== t); }
    else if (b.status === 'regresar') { const i = sales.findIndex(s => s.t?.id === id); tickets.push(sales[i].t); sales.splice(i, 1); }
    else if (b.status === 'cancelado') { cancelled.push(t); tickets = tickets.filter(x => x !== t); }
    else if (t) { t.status = b.status; if (b.status === 'listo') t.news = {}; }
    else { const c = cancelled.find(x => x.id === id); c.status = 'pendiente'; tickets.push(c); cancelled = cancelled.filter(x => x !== c); }
    return {};
  }
  if (me.role !== 'dueno') throw Object.assign(new Error('Esta parte es solo para el dueño.'), { status: 403 });
  if (key === 'GET report') { const q = new URLSearchParams(qs), range = q.get('range'), date = q.get('date') || TODAY, [x, y] = period(range, date), c = x <= TODAY && y >= TODAY ? cancelled : []; return { ...report({ range, date, now: now(), goal, ...rows(), costs }), goal, date, cancelled: { n: c.length, total: c.reduce((s, k) => s + k.total, 0) } }; }
  if (key === 'GET export' || key === 'GET rows') {
    const q = new URLSearchParams(qs), a = q.get('from'), z = q.get('to'); if (!isDay(a) || !isDay(z) || a > z || z > TODAY) no('Revisa las fechas del corte.'); if (daysIn(a, z) > 366) no('El corte puede llevar hasta un año.');
    const inside = (x, y) => sales.filter(s => s.day >= x && s.day <= y), p = inside(a, z), off = TODAY >= a && TODAY <= z ? cancelled : [], sum = (l, k) => total(l.filter(s => s.pay === k), 'total');
    if (key === 'GET rows') return { orders: [...p.map((s, i) => ({ id: s.t?.id ?? i + 1, parent: s.t?.parent, who: s.t?.who ?? 'Ejemplo', source: s.t?.source ?? 'Mesa', status: 'cobrado', total: s.total, pay: s.pay, day: s.day, at: Date.parse(s.day + 'T00:00:00-06:00') + s.hour * 36e5, by: s.t ? me.name : 'Ejemplo', items: s.items.map(([n, k, c]) => [n, '', k, c]) })), ...off.map(t => ({ id: t.id, who: t.who, source: t.source, status: 'cancelado', total: t.total, pay: null, day: TODAY, at: 0, by: me.name, items: t.items.map(i => [i.name, i.note, i.qty, i.price]) }))], next: 0 };
    const all = rows(), cut = l => l.filter(x => x.day >= a && x.day <= z), [pa, pb] = before(a, z), w = inside(pa, pb), src = {}; for (const s of p) { const g = src[s.t?.source ?? 'Mesa'] ??= { source: s.t?.source ?? 'Mesa', orders: 0, total: 0 }; if (!s.t?.parent) g.orders++; g.total += s.total; }
    return { from: a, to: z, now: now(), by: me.name, demo: true, goal, costs, days: cut(all.days).map(d => { const l = sales.filter(s => s.day === d.day); return { ...d, efectivo: sum(l, 'efectivo'), tarjeta: sum(l, 'tarjeta'), transferencia: sum(l, 'transferencia') }; }), items: cut(all.items), hours: cut(all.hours), sources: Object.values(src).sort((x, y) => y.total - x.total), cancelled: { n: off.length, total: total(off, 'total') }, cash: Object.entries(cash).filter(([d]) => d >= a && d <= z).sort().map(([day, c]) => ({ day, ...c, sales: cashOf(day) })), promos: promos.filter(x => x.start <= z && x.end >= a).map(x => ({ ...x, impact: impact(x, { ...all, costs }, TODAY) })), prev: { from: pa, to: pb, orders: w.filter(s => !s.t?.parent).length, total: total(w, 'total'), full: sales[0].day <= pa } };
  }
  if (key === 'PUT horario') { const bad = wrongWeek(b.week); if (bad) no(bad); setHours({ ...getSchedule(), ...changeWeek(b.week, TODAY) }); return {}; }
  if (key === 'POST especial') { const s = { ...b, id: Date.now() }, bad = wrongSpecial(s, TODAY, isDay); if (bad) no(bad); setHours({ ...getSchedule(), special: [...getSchedule().special, s] }); return {}; }
  if (key === 'DELETE especial') { setHours({ ...getSchedule(), special: getSchedule().special.filter(s => s.id !== id) }); return {}; }
  if (key === 'PUT goal') { goal = b.goal; return {}; }
  if (key === 'GET promos') return { promos: promos.map(p => ({ ...p, impact: impact(p, { ...rows(), costs }, TODAY) })), costs };
  if (key === 'POST promos') { if (!b.name.trim()) no('Ponle nombre a la promoción.'); if (!(b.price > 0 && b.price < PRICE[b.product])) no('El precio de promoción debe ser menor al normal.'); if (!b.dows.length) no('Elige al menos un día.'); if (!b.start || !b.end || b.start > b.end) no('Revisa las fechas.'); promos.unshift({ ...b, id: Date.now() }); return {}; }
  if (key === 'PATCH promos') { const p = promos.find(x => x.id === id), e = addDays(TODAY, -1); if (p.end > e) p.end = e; return {}; }
  if (key === 'GET cash') { const day = new URLSearchParams(qs).get('day') || TODAY, by = {}; for (const s of sales) if (s.day === day) by[s.pay] = (by[s.pay] || 0) + s.total; return { day, sales: by, close: cash[day] || null, opening: 500, history: Object.keys(cash).sort().reverse().slice(0, 7).map(d => ({ day: d, diff: cash[d].counted - cash[d].opening + cash[d].spent - cashOf(d) })) }; }
  if (key === 'PUT cash') { cash[b.day] = { ...b, closed_at: 1 }; return {}; }
  if (key === 'GET costs') return { costs: { ...costs }, goal };
  if (key === 'PUT costs') { for (const [n, c] of Object.entries(b.costs)) if (c === null) delete costs[n]; else costs[n] = c; return {}; }
  if (key === 'GET respaldo') return { backup: null };
  if (key === 'GET users') return { users: users.map(u => ({ ...u, me: u.id === 1 })) };
  if (key === 'POST users') { users.push({ id: Date.now(), username: b.username, name: b.name, role: b.role, active: 1 }); return {}; }
  if (key === 'PATCH users') { if ('active' in b) users.find(u => u.id === id).active = b.active ? 1 : 0; return {}; }
}
