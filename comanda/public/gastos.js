// Gastos de la semana: presupuesto, lista de compras y kilos de carne según lo vendido. Lo usan el servidor, la pantalla y la muestra.
import { isDay, addDays, period } from './core.js';
export const GROUPS = ['Carnes', 'Verduras', 'Tortillas', 'Bebidas', 'Otros'];
export const UNITS = { kg: 'kilo', pza: 'pieza', total: 'aproximado' };
export const MEATS = ['Tocineta', 'Arrachera', 'Asada', 'Bistec', 'Pastor', 'Chorizo'];
export const LINES_MAX = 60;
const PLAIN = 1000; // gramos crudos por kilo vendido, mientras el dueño no diga cuántos son
const round = n => Math.round(n * 100) / 100;

export const weekOf = day => period('semana', day)[0];
export const planned = l => round(l.qty * l.price); // lo que se calcula que va a costar
export const spentOf = list => round(list.reduce((s, l) => s + (l.paid ?? 0), 0));
/* Lo ya comprado cuenta con lo que costó de verdad; lo demás, con lo calculado. */
export const listTotal = list => round(list.reduce((s, l) => s + (l.paid ?? planned(l)), 0));
/* Precio real por kilo o pieza, para la lista que sigue. */
export const lastPrice = l => l.paid == null || l.unit !== 'total' && !l.qty ? l.price : l.unit === 'total' ? l.paid : round(l.paid / l.qty);
export function risesOf(list, prev) { // renglones que cambiaron de precio desde la lista anterior, 3% o más: { id: diferencia }
  const was = new Map(prev.map(l => [`${l.grp}\n${l.name}\n${l.unit}`, lastPrice(l)])), out = {};
  for (const l of list) { const p = l.unit !== 'total' && was.get(`${l.grp}\n${l.name}\n${l.unit}`), d = p ? round(lastPrice(l) - p) : 0; if (Math.abs(d) >= Math.max(1, p * .03)) out[l.id] = d; }
  return out;
}
/* sold: [{ name, qty }] de `weeks` semanas. raw: { Arrachera: { taco: gramos crudos, kilo: gramos crudos } }.
   Devuelve lo que se vende en una semana normal y los kilos crudos que hacen falta, al medio kilo de arriba. */
export function meatNeed(sold, weeks, raw = {}) {
  const of = n => sold.find(s => s.name === n)?.qty || 0;
  return Object.fromEntries(MEATS.map(m => {
    const tacos = weeks ? of(m) / weeks : 0, kilos = weeks ? (of(m + ' ½ kg') / 2 + of(m + ' 1 kg')) / weeks : 0, g = raw[m] || {};
    return [m, { tacos: Math.round(tacos), kilos: Math.round(kilos * 10) / 10, kg: g.taco && tacos + kilos ? Math.ceil((tacos * g.taco + kilos * (g.kilo || PLAIN)) / 500 - 1e-9) / 2 : null }];
  }));
}
const num = (v, max) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
const words = (v, max) => typeof v === 'string' && v.trim() && v.trim().length <= max && !/[\x00-\x1f]/.test(v);
export const wrongWeekDay = (week, today) => !isDay(week) || weekOf(week) !== week || week > addDays(today, 35) || week < addDays(today, -400) ? 'Semana no válida.' : '';
export function wrongLine(l) {
  if (!words(l.grp, 24)) return 'Elige el tipo de gasto.';
  if (!words(l.name, 40)) return 'Escribe qué vas a comprar.';
  if (!Object.hasOwn(UNITS, l.unit)) return 'Elige cómo se compra.';
  if (!num(l.qty, 9999) || !l.qty || l.unit === 'total' && l.qty !== 1) return 'Escribe cuánto vas a comprar.';
  return num(l.price, 999999) ? '' : 'Escribe cuánto cuesta.';
}
export const cleanLine = l => ({ grp: l.grp.trim(), name: l.name.trim(), unit: l.unit, qty: Math.round(l.qty * 1000) / 1000, price: round(l.price) });
export const wrongPaid = p => p === null || num(p, 999999) ? '' : 'Escribe cuánto pagaste.';
export const wrongRaw = raw => raw && typeof raw === 'object' && !Array.isArray(raw) && Object.entries(raw).every(([m, g]) => MEATS.includes(m) && g && typeof g === 'object' && ['taco', 'kilo'].every(k => g[k] == null || num(g[k], 5000) && g[k] > 0)) ? '' : 'Revisa los gramos.';
/* La lista de la semana anterior con sus últimos precios, sin marcar nada como comprado. */
export const copyOf = list => list.map(l => ({ grp: l.grp, name: l.name, unit: l.unit, qty: l.qty, price: lastPrice(l) }));
