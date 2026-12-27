// Menú, fechas y cuentas. Lo usan el servidor y la muestra, para que calculen igual.
import { isOpen, hasGoal, hoursOf, hourSpan, hourText, weekDays } from './horario.js';
export { isOpen, hasGoal, hourSpan, hourText, weekDays };
export const MENU = {
  Tacos: [['Jalapeño XuxoSpecial', 69, 'taco-jalapeno'], ['Tocineta', 52, 'taco-tocineta'], ['Arrachera', 50, 'taco-arrachera'], ['Asada', 42], ['Bistec', 42], ['Chorizo', 39], ['Pastor', 39, 'taco-pastor']],
  Mejoras: [['Mejora a quesadilla', 15], ['Mejora a volcán', 20], ['Mejora a gringa', 30]],
  Hamburguesa: [['Hamburguesa de tocineta', 146, 'burger-bokeh'], ['Hamburguesa de arrachera', 146, 'burger-bokeh']],
  'Por kilo': [['Tocineta ½ kg', 255], ['Tocineta 1 kg', 499], ['Arrachera ½ kg', 250], ['Arrachera 1 kg', 479], ['Asada ½ kg', 220], ['Asada 1 kg', 409], ['Bistec ½ kg', 220], ['Bistec 1 kg', 409], ['Pastor ½ kg', 200], ['Pastor 1 kg', 389], ['Chorizo ½ kg', 200], ['Chorizo 1 kg', 389]],
  Extras: [['Cebollitas o nopales', 45], ['Jalapeño light con queso', 30], ['Quesadilla', 20]],
  Bebidas: [['Refresco', 35], ['Agua chica', 35], ['Agua grande', 50], ['Rusa', 45], ['Limonada', 45], ['Limonada especial', 50]]
};
// Lo que se puede quitar con un toque. Falta que XUXO'S confirme sus ingredientes; lo demás se escribe.
export const WITHOUT = { Tacos: ['cebolla', 'cilantro', 'jitomate', 'salsa'], Hamburguesa: ['cebolla', 'jitomate', 'lechuga', 'queso', 'aderezo'], 'Por kilo': ['cebolla', 'cilantro', 'salsa'] };
export const PAY = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' };
export const NOTE_MAX = 80;
export const TABLES = Array.from({ length: 10 }, (_, i) => 'Mesa ' + (i + 1));
export const CATEGORY = Object.fromEntries(Object.entries(MENU).flatMap(([c, l]) => l.map(i => [i[0], c])));
export const PRICE = Object.fromEntries(Object.values(MENU).flat().map(i => [i[0], i[1]]));

export const lineKey = l => l.name + '\n' + l.note;

export const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const D = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const M = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const utc = d => new Date(d + 'T00:00:00Z');
export const isDay = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(utc(d)) && utc(d).toISOString().slice(0, 10) === d;
export const addDays = (d, n) => new Date(+utc(d) + n * 864e5).toISOString().slice(0, 10);
export const dow = d => utc(d).getUTCDay();
export const span = (a, b) => { const o = []; for (let d = a; d <= b; d = addDays(d, 1)) o.push(d); return o; };
export const shortDay = d => `${+d.slice(8)} de ${M[+d.slice(5, 7) - 1]}`;
export const daysIn = (a, b) => Math.round((utc(b) - utc(a)) / 864e5) + 1;
export const rangeText = (a, b) => a === b ? `${DAYS[dow(a)]} ${shortDay(a)} de ${a.slice(0, 4)}` : a.slice(0, 7) === b.slice(0, 7) ? `Del ${+a.slice(8)} al ${shortDay(b)} de ${b.slice(0, 4)}` : `Del ${shortDay(a)}${a.slice(0, 4) === b.slice(0, 4) ? '' : ' de ' + a.slice(0, 4)} al ${shortDay(b)} de ${b.slice(0, 4)}`;
const lastOfMonth = d => { const x = utc(d); return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).toISOString().slice(0, 10); };

export function period(range, date) {
  if (range === 'dia') return [date, date];
  if (range === 'mes') return [date.slice(0, 8) + '01', lastOfMonth(date)];
  const a = addDays(date, -((dow(date) + 6) % 7));
  return [a, addDays(a, 6)];
}
// Un día se compara con el mismo día de la semana anterior: un sábado no vende como un martes.
export function previous(range, a) {
  return range === 'mes' ? period('mes', addDays(a, -1)) : [addDays(a, -7), range === 'dia' ? addDays(a, -7) : addDays(a, -1)];
}
export const move = (range, date, n) => range === 'dia' ? addDays(date, n) : range === 'semana' ? addDays(date, 7 * n) : n < 0 ? addDays(period('mes', date)[0], -1) : addDays(period('mes', date)[1], 1);
// Un corte de varios días se compara con las mismas fechas recorridas en semanas completas, para que caigan en los mismos días.
export const before = (a, b) => { const n = Math.ceil(daysIn(a, b) / 7) * 7; return [addDays(a, -n), addDays(b, -n)]; };

export const promoOn = (p, d) => d >= p.start && d <= p.end && p.dows.includes(dow(d));
export function priceOn(name, promos, d) {
  const hit = promos.filter(p => p.product === name && promoOn(p, d)).map(p => p.price);
  return Math.min(PRICE[name], ...hit);
}

export const total = (rows, f) => rows.reduce((s, r) => s + r[f], 0);
const between = (rows, a, b) => rows.filter(r => r.day >= a && r.day <= b);

// La ganancia usa el costo capturado hoy. null: falta el costo.
export const gain = (r, cost) => cost == null ? null : r.amount - r.qty * cost;

/* days: [{day,total,orders}]  items: [{day,name,qty,amount}]  hours: [{day,hour,total}]  now: {day,hour} */
// Meta de un día: la de la semana entre los días que se abría entonces. Un día de excepción no suma.
export const dayGoal = (d, goal) => hasGoal(d) ? goal / weekDays(d).length : 0;
export function report({ range, date, now, goal, days, items, hours, costs = {} }) {
  const [a, b] = period(range, date), daily = d => dayGoal(d, goal), sumGoal = list => list.reduce((s, d) => s + daily(d), 0);
  const opens = span(a, b).filter(isOpen), target = Math.round(sumGoal(opens));
  const live = now.day >= a && now.day <= b, part = (h => h ? Math.min(1, Math.max(0, (now.hour - h[0]) / (h[1] - h[0]))) : 0)(hoursOf(now.day));
  const pace = Math.round(opens.reduce((s, d) => s + (d < now.day ? 1 : d === now.day ? part : 0) * daily(d), 0));
  const cur = between(days, a, b), sold = total(cur, 'total'), orders = total(cur, 'orders');

  let [pa, pb] = previous(range, a);
  if (live && range !== 'dia') { const cut = addDays(pa, span(a, now.day).length - 1); if (cut < pb) pb = cut; }
  const was = total(between(days, pa, pb), 'total');

  const of = (from, to) => total(between(days, from, to), 'total');
  const bars = range === 'dia'
    ? hourSpan([a], hours.filter(x => x.day === a).map(x => x.hour)).map(h => ({ label: hourText(h), value: total(hours.filter(x => x.day === a && x.hour === h), 'total'), future: live && h > now.hour, now: live && h === Math.floor(now.hour) }))
    : range === 'semana'
      ? (opens.length || cur.length ? span(a, b).filter(d => isOpen(d) || of(d, d)) : span(a, b)).map(d => ({ label: D[dow(d)], value: of(d, d), goal: Math.round(daily(d)), future: d > now.day, now: d === now.day }))
      : weeks(a, b).map(([x, y]) => ({ label: +x.slice(8) === +y.slice(8) ? `${+x.slice(8)}` : `${+x.slice(8)} al ${+y.slice(8)}`, value: of(x, y), goal: Math.round(sumGoal(span(x, y))), future: x > now.day, now: x <= now.day && y >= now.day }));

  const sums = {};
  for (const r of between(items, a, b)) { const t = sums[r.name] ??= { name: r.name, qty: 0, amount: 0, was: 0, wasAmount: 0 }; t.qty += r.qty; t.amount += r.amount; }
  for (const r of between(items, pa, pb)) if (sums[r.name]) { sums[r.name].was += r.qty; sums[r.name].wasAmount += r.amount; }
  const top = Object.values(sums).map(t => ({ ...t, cost: costs[t.name] ?? null, profit: gain(t, costs[t.name]), wasProfit: gain({ amount: t.wasAmount, qty: t.was }, costs[t.name]) }));
  const profit = total(top.filter(t => t.profit !== null), 'profit'), missing = top.filter(t => t.profit === null).map(t => t.name);
  return { profit, missing, range, from: a, to: b, live, title: title(range, a, b), sold, target, pace, orders, before: was, bars, top };
}
export function weeks(a, b) { const o = []; for (let x = a; x <= b;) { const y = period('semana', x)[1]; o.push([x, y < b ? y : b]); x = addDays(y, 1); } const open = o.filter(([x, y]) => span(x, y).some(isOpen)); return open.length ? open : o; }
function title(range, a, b) {
  if (range === 'dia') return `${DAYS[dow(a)]} ${shortDay(a)}`;
  if (range === 'mes') return `${M[+a.slice(5, 7) - 1]} de ${a.slice(0, 4)}`;
  return a.slice(0, 7) === b.slice(0, 7) ? `${+a.slice(8)} al ${shortDay(b)}` : `${shortDay(a)} al ${shortDay(b)}`;
}

// Promoción contra los mismos días de la semana de las 4 semanas anteriores. Solo días completos y con venta.
export function impact(p, { days, items, costs = {} }, today) {
  const sold = Object.fromEntries(days.map(d => [d.day, d.total]));
  const on = span(p.start, p.end < today ? p.end : addDays(today, -1)).filter(d => p.dows.includes(dow(d)) && sold[d] > 0);
  const off = span(addDays(p.start, -28), addDays(p.start, -1)).filter(d => p.dows.includes(dow(d)) && sold[d] > 0);
  const avg = (list, f) => list.length ? list.reduce((s, d) => s + f(d), 0) / list.length : 0;
  const it = {}; for (const r of items) if (r.name === p.product) it[r.day] = r;
  const side = l => ({ days: l.length, qty: avg(l, d => it[d]?.qty || 0), amount: avg(l, d => it[d]?.amount || 0), total: avg(l, d => sold[d]) });
  const full = l => { const x = side(l); return { ...x, profit: gain(x, costs[p.product]) }; };
  return { before: full(off), during: full(on) };
}

/* Mejoras. Un taco mejorado lleva "A quesadilla" al inicio de su nota y la mejora se cobra en su renglón de siempre ("Mejora a quesadilla"),
   así ventas, costos y Excel no cambian. En pantalla se ven juntos: `fold` esconde las mejoras que ya van en un taco y `unfold` las regresa. */
export const UPS = MENU.Mejoras.map(([name, price]) => ({ name, price, tag: 'A ' + name.slice(9) }));
export const upOf = l => CATEGORY[l.name] === 'Tacos' && UPS.find(u => l.note === u.tag || l.note.startsWith(u.tag + '. ')) || null;
const inTacos = (list, u) => list.reduce((s, l) => s + (upOf(l) === u ? l.qty : 0), 0);
const setUps = (list, qty) => { // qty(la mejora, piezas que tiene, piezas que van en tacos)
  const out = list.map(l => ({ ...l }));
  for (const u of UPS) { const n = inTacos(list, u), l = out.find(x => x.name === u.name && !x.note), q = n && qty(l?.qty || 0, n); if (!n) continue; if (l) l.qty = q; else if (q > 0) out.push({ name: u.name, note: '', qty: q }); }
  return out.filter(l => l.qty > 0);
};
export const fold = list => setUps(list, (q, n) => Math.max(0, q - n));
export const unfold = list => setUps(list, (q, n) => q + n);
export const cover = list => setUps(list, (q, n) => Math.max(q, n)); // ningún taco mejorado se queda sin cobrar su mejora
/* Suma lo nuevo a lo que ya tenía el pedido. Con `unfold` ya hecho en las dos listas, las mejoras también se suman. */
export function join(old, more) {
  const out = new Map(); for (const { name, note, qty } of [...old, ...more]) { const k = lineKey({ name, note }), l = out.get(k); if (l) l.qty += qty; else out.set(k, { name, note, qty }); }
  return [...out.values()];
}
/* Lo que se ve en la parrilla: renglones, lo nuevo y lo que ya no va; y si falta palomear algo. */
export function kitchen(t) {
  const lines = l => fold((l || []).map(([name, note, qty]) => ({ name, note, qty }))), add = new Map(lines(t.news.add).map(l => [lineKey(l), l.qty])), items = fold(t.items);
  return { items, add, gone: lines(t.news.gone), pending: items.some(l => (l.note || add.has(lineKey(l))) && !t.done.includes(l.id)) };
}

/* Cambia un pedido que ya está en la parrilla. t: el pedido guardado; list: cómo debe quedar [{ name, note, qty }].
   Lo que ya estaba conserva su precio. `add` y `gone` le dicen a la parrilla qué es nuevo y qué ya no va: [producto, nota, piezas]. */
export function amend(t, list, price) {
  const key = lineKey, was = new Map(t.items.map(i => [key(i), i])), will = new Map(list.map(i => [key(i), i])), ready = t.status === 'listo';
  const marks = l => new Map((ready ? [] : l || []).map(([name, note, n]) => [key({ name, note }), n])), add = marks(t.news.add), gone = marks(t.news.gone);
  const done = new Set(ready ? t.items.map(i => i.id) : t.done), rows = list.map(({ name, note, qty }) => ({ name, note, qty, price: (was.get(key({ name, note })) || t.items.find(i => i.name === name))?.price ?? price(name) }));
  let more = false;
  for (const k of new Set([...was.keys(), ...will.keys()])) {
    const old = was.get(k), d = (will.get(k)?.qty || 0) - (old?.qty || 0);
    if (d > 0) { more = true; if (done.delete(old?.id)) add.delete(k); add.set(k, (add.get(k) || 0) + d); gone.set(k, Math.max(0, (gone.get(k) || 0) - d)); }
    if (d < 0) { const own = done.has(old.id) ? 0 : Math.min(add.get(k) || 0, -d); add.set(k, (add.get(k) || 0) - own); gone.set(k, (gone.get(k) || 0) - d - own); }
    if (old && !will.has(k)) { done.delete(old.id); add.delete(k); }
  }
  const status = more ? 'pendiente' : t.status, out = m => status === 'listo' ? [] : [...m].filter(([, n]) => n > 0).map(([k, n]) => [...k.split('\n'), n]);
  return { rows, status, back: ready && more, total: rows.reduce((s, r) => s + r.qty * r.price, 0), done: [...done], news: { add: out(add), gone: out(gone) } };
}
