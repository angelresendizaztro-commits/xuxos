// Arma el reporte de ventas en Excel. d: datos ya sumados del corte; orders: detalle de pedidos; logo: PNG.
import { book, cell, range, serial } from './xlsx.js';
import { PRICE, CATEGORY, PAY, DAYS, daysIn, dow, isOpen, dayGoal, hourSpan, hourText, weekDays, span, weeks, shortDay, rangeText, total, gain } from './core.js';

const CARBON = '2A211D', ROJO = 'C9283C', ORO = 'FFCC33', FUEGO = 'FF7A1A', HOJA = '1F6B2E', PAPEL = 'FBF7F0', LINEA = 'E6DCCF', GRIS = '6B6059', CLARO = 'FFEBD9', CREMA = 'FFF4D6';
const PESOS = '"$"#,##0;[Red]-"$"#,##0', CENT = '"$"#,##0.00;[Red]-"$"#,##0.00', DIF = '+"$"#,##0;[Red]-"$"#,##0;"$"0', NUM = '#,##0', PCT = '0.0%', FECHA = 'dd/mm/yyyy', HORA = 'hh:mm';
const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('es-MX');
const pct = n => Math.round(n * 100) + '%';
const F = (f, v) => ({ f, v });
const mon = d => shortDay(d).split(' de ')[1].slice(0, 3);

/* Números del corte. Los usa también la vista previa en pantalla. */
export function summary(d) {
  const sold = total(d.days, 'total'), orders = total(d.days, 'orders'), sums = {};
  for (const r of d.items) { const t = sums[r.name] ??= { name: r.name, qty: 0, amount: 0 }; t.qty += r.qty; t.amount += r.amount; }
  const products = Object.values(sums).map(t => ({ ...t, cost: d.costs[t.name] ?? null, profit: gain(t, d.costs[t.name]) })).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name, 'es'));
  const known = products.filter(p => p.profit !== null), missing = products.filter(p => p.profit === null).map(p => p.name);
  const profit = total(known, 'profit'), base = total(known, 'amount');
  return { sold, orders, products, profit, base, missing, margin: base ? profit / base : null, change: d.prev.full && d.prev.total ? sold / d.prev.total - 1 : null };
}

/* Lo más importante, en frases. Solo dice lo que los datos sostienen. */
export function findings(d, s) {
  const out = [], days = d.days.filter(x => x.total > 0);
  if (!days.length) return ['No hay ventas cobradas en estas fechas.'];
  if (s.change !== null) out.push(`Se vendió ${Math.abs(s.change) < .005 ? 'lo mismo' : `${pct(Math.abs(s.change))} ${s.change > 0 ? 'más' : 'menos'}`} que en las mismas fechas de ${(n => n === 1 ? 'la semana anterior' : `${n} semanas antes`)(daysIn(d.prev.from, d.from) / 7 | 0)}: ${money(s.sold)} contra ${money(d.prev.total)}.`);
  const best = days.reduce((a, b) => b.total > a.total ? b : a);
  if (days.length > 1) out.push(`El mejor día fue ${DAYS[dow(best.day)].toLowerCase()} ${shortDay(best.day)}, con ${money(best.total)}.`);
  const known = s.products.filter(p => p.profit !== null).sort((a, b) => b.profit - a.profit), top = s.products[0];
  out.push(known[0] ? known[0].name === top.name ? `${top.name} es lo que más vende y lo que más deja: ${money(top.amount)} de venta y ${money(top.profit)} de ganancia.` : `${top.name} es lo que más vende (${money(top.amount)}), pero ${known[0].name} es lo que más deja (${money(known[0].profit)}).` : `${top.name} es lo que más vende: ${money(top.amount)}.`);
  const pays = Object.entries(PAY).map(([k, t]) => [t, total(d.days, k)]).sort((a, b) => b[1] - a[1]);
  out.push(`${pays[0][0]} es la forma de pago más usada: ${pct(pays[0][1] / s.sold)} de la venta.`);
  const miss = d.cash.reduce((x, c) => x + Math.min(0, diffOf(c)), 0);
  if (miss < -.004) out.push(`En los cortes de caja faltaron ${money(-miss)} en total. El detalle está en la hoja Caja.`);
  if (d.cancelled.n) out.push(`Se ${d.cancelled.n === 1 ? 'canceló 1 pedido' : `cancelaron ${d.cancelled.n} pedidos`} por ${money(d.cancelled.total)}, que no se cuentan en la venta.`);
  if (s.missing.length) out.push(`Falta el costo de ${s.missing.length === 1 ? '1 producto' : s.missing.length + ' productos'}, así que la ganancia solo cuenta los demás.`);
  return out;
}
const diffOf = c => Math.round((c.counted - (c.opening + c.sales - c.spent)) * 100) / 100;
export const fileName = d => `XUXOS_ventas_${d.from}${d.to === d.from ? '' : '_a_' + d.to}.xlsx`;

export function report(d, orders, logo) {
  const s = summary(d), when = rangeText(d.from, d.to), wb = book({ title: `XUXO'S Grill, reporte de ventas. ${when}`, author: "Comanda viva XUXO'S" });
  const H = { bold: true, color: 'FFFFFF', fill: CARBON, wrap: true, align: 'center', bottom: [ORO, 'medium'] }, HL = { ...H, align: 'left', indent: 1 };
  const base = (i, x) => ({ fill: i % 2 ? PAPEL : 'FFFFFF', bottom: [LINEA], ...x }), T = x => ({ bold: true, fill: CREMA, top: [CARBON, 'medium'], bottom: [CARBON, 'medium'], ...x });
  const goalOf = day => Math.round(dayGoal(day, d.goal));
  const stamp = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'long', timeStyle: 'short' }).format(d.now.ms).replace(/\sa\.\s?m\./, ' AM').replace(/\sp\.\s?m\./, ' PM');

  /* Encabezado igual en todas las hojas */
  const banner = (sh, last, name, sub) => {
    for (const r of [0, 1]) sh.fill(r, 0, r, last, { fill: ROJO });
    sh.set(0, 1, name, { size: 18, bold: true, color: 'FFFFFF', fill: ROJO, valign: 'bottom' }).set(1, 1, sub, { size: 11, color: 'FFE9E0', fill: ROJO, valign: 'top' });
    sh.fill(2, 0, 2, last, { fill: FUEGO }).height(0, 30).height(1, 22).height(2, 4);
    sh.set(3, 1, 'Volver al resumen', { size: 10, color: CARBON }).link(3, 1, "'Resumen'!A1"); return 5;
  };
  const sub = when + (d.demo ? '  ·  DATOS DE EJEMPLO' : '');

  /* 1. Resumen (se llena al final, porque toma los totales de las demás hojas) */
  const R = wb.sheet('Resumen', { cols: [2, ...Array(12).fill(12.5), 2], tab: ROJO });

  /* 2. Ventas por día */
  const open0 = span(d.from, d.to).filter(x => isOpen(x) || d.days.some(y => y.day === x)), list = open0.length ? open0 : [d.from], by = Object.fromEntries(d.days.map(x => [x.day, x])), profitDay = {};
  for (const r of d.items) profitDay[r.day] = (profitDay[r.day] || 0) + (gain(r, d.costs[r.name]) ?? 0);
  const V = wb.sheet('Ventas por día', { cols: [2, 13, 12, 10, 13, 13, 14, 14, 13, 14, 14, 3, 24, 13, 11, 11], hide: 15, freeze: [6, 0], repeat: 5 });
  let r0 = banner(V, 14, 'Ventas por día', sub);
  V.row(r0, 1, ['Fecha', 'Día', 'Pedidos', 'Efectivo', 'Tarjeta', 'Transferencia', 'Venta del día', 'Meta del día', 'Contra la meta', 'Ganancia'], [HL, HL, H, H, H, H, H, H, H, H]).height(r0, 32);
  const a = r0 + 1, z = r0 + list.length, nul = { orders: 0, efectivo: 0, tarjeta: 0, transferencia: 0, total: 0 };
  list.forEach((day, i) => {
    const r = a + i, x = by[day] || nul, m = base(i, { format: PESOS }), g = goalOf(day);
    V.set(r, 1, serial(day), base(i, { format: FECHA, align: 'left', indent: 1 })).set(r, 2, DAYS[dow(day)], base(i, { indent: 1, align: 'left' })).set(r, 3, x.orders, base(i, { format: NUM }))
      .row(r, 4, [x.efectivo, x.tarjeta, x.transferencia], m).set(r, 7, F(`SUM(${range(r, 4, r, 6)})`, x.efectivo + x.tarjeta + x.transferencia), base(i, { format: PESOS, bold: true })).set(r, 8, g, m).set(r, 9, F(`${cell(r, 7)}-${cell(r, 8)}`, x.total - g), base(i, { format: DIF, color: HOJA })).set(r, 10, Math.round((profitDay[day] || 0) * 100) / 100, m);
  });
  list.forEach((x, i) => V.set(a + i, 15, `${DAYS[dow(x)].slice(0, 3)} ${+x.slice(8)}`, { size: 9, color: GRIS, wrap: true }));
  const vt = z + 1, col1 = (k, v) => F(`SUM(${range(a, k, z, k)})`, v), goals = list.reduce((x, y) => x + goalOf(y), 0);
  V.set(vt, 1, 'Total', T({ indent: 1 })).set(vt, 2, null, T()).set(vt, 3, col1(3, s.orders), T({ format: NUM })).row(vt, 4, [col1(4, total(d.days, 'efectivo')), col1(5, total(d.days, 'tarjeta')), col1(6, total(d.days, 'transferencia')), col1(7, s.sold), col1(8, goals)], T({ format: PESOS })).set(vt, 9, col1(9, s.sold - goals), T({ format: DIF, color: HOJA })).set(vt, 10, col1(10, s.profit), T({ format: PESOS })).height(vt, 24);
  V.set(vt + 2, 1, 'La meta de la semana se reparte igual entre los días que se abre. La ganancia es la venta menos el costo de preparar.', { size: 10, color: GRIS, italic: true });
  // Por semana, a la derecha
  const wk = weeks(d.from, d.to), sumOf = (x, y) => d.days.filter(q => q.day >= x && q.day <= y);
  V.row(r0, 12, ['Semana', 'Venta', 'Pedidos'], [HL, H, H]);
  wk.forEach(([x, y], i) => { const q = sumOf(x, y), w = `${serial(x)}`, k = `${serial(y)}`, crit = `${range(a, 1, z, 1).replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')},">=${w}",${range(a, 1, z, 1).replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')},"<=${k}"`; V.set(a + i, 12, `${+x.slice(8)} ${mon(x)} al ${+y.slice(8)} ${mon(y)}`, base(i, { indent: 1, align: 'left' })).set(a + i, 13, F(`SUMIFS(${cell(a, 7, 1)}:${cell(z, 7, 1)},${crit})`, total(q, 'total')), base(i, { format: PESOS, bold: true })).set(a + i, 14, F(`SUMIFS(${cell(a, 3, 1)}:${cell(z, 3, 1)},${crit})`, total(q, 'orders')), base(i, { format: NUM })); });

  /* 3. Días y horas */
  const hours = hourSpan(list, d.hours.map(x => x.hour)), open = [1, 2, 3, 4, 5, 6, 0].filter(w => weekDays().includes(w) || list.some(x => dow(x) === w)), last = open.length - 1, nDays = open.map(w => list.filter(x => dow(x) === w && (x < d.now.day || by[x])).length);
  const Q = wb.sheet('Días y horas', { cols: [2, 16, ...Array(7).fill(13), 14, 2] });
  r0 = banner(Q, 10, 'Días y horas', sub);
  Q.set(r0, 1, 'Venta promedio por hora. Entre más oscuro, más se vende.', { bold: true, color: CARBON, size: 12 });
  Q.row(r0 + 1, 1, ['Hora', ...open.map(w => DAYS[w])], [HL, ...open.map(() => H)]).height(r0 + 1, 24);
  const heat = hours.map(h => open.map((w, k) => nDays[k] ? Math.round(d.hours.filter(x => dow(x.day) === w && x.hour === h).reduce((p, x) => p + x.total, 0) / nDays[k]) : 0));
  hours.forEach((h, i) => { Q.set(r0 + 2 + i, 1, `${hourText(h)} a ${hourText(h + 1)}`, { indent: 1, align: 'left', bold: true, bottom: [LINEA] }).row(r0 + 2 + i, 2, heat[i], { format: PESOS + ';"-"', align: 'center', bottom: [LINEA] }).height(r0 + 2 + i, 21); });
  Q.scale(range(r0 + 2, 2, r0 + 1 + hours.length, 2 + last), 'FFFFFF', FUEGO);
  const dq = r0 + hours.length + 4; Q.set(dq, 1, 'Cuánto vende cada día de la semana', { bold: true, color: CARBON, size: 12 });
  Q.row(dq + 1, 1, ['Día', 'Días en el corte', 'Venta total', 'Promedio por día'], [HL, H, H, H]).height(dq + 1, 32);
  const vr = c => `'Ventas por día'!${cell(a, c, 1)}:${cell(z, c, 1)}`, avg = open.map((w, k) => { const t = total(d.days.filter(x => dow(x.day) === w), 'total'); return [t, nDays[k] ? t / nDays[k] : 0]; });
  open.forEach((w, i) => { const r = dq + 2 + i; Q.set(r, 1, DAYS[w], base(i, { indent: 1, align: 'left' })).set(r, 2, nDays[i], base(i, { format: NUM, align: 'center' })).set(r, 3, F(`SUMIFS(${vr(7)},${vr(2)},${cell(r, 1)})`, avg[i][0]), base(i, { format: PESOS })).set(r, 4, F(`IF(${cell(r, 2)}=0,0,${cell(r, 3)}/${cell(r, 2)})`, avg[i][1]), base(i, { format: PESOS, bold: true })); });

  /* 4. Productos */
  const P = wb.sheet('Productos', { cols: [2, 34, 17, 10, 14, 11, 13, 14, 14, 11], freeze: [6, 2], repeat: 5 });
  r0 = banner(P, 9, 'Productos', sub);
  P.row(r0, 1, ['Producto', 'Categoría', 'Piezas', 'Venta', '% de la venta', 'Costo por pieza', 'Costo total', 'Ganancia', 'Margen'], [HL, HL, H, H, H, H, H, H, H]).height(r0, 32);
  const pa = r0 + 1, pz = r0 + Math.max(1, s.products.length), pt = pz + 1;
  s.products.forEach((p, i) => {
    const r = pa + i, no = p.cost === null;
    P.set(r, 1, p.name, base(i, { indent: 1, align: 'left', bold: true })).set(r, 2, CATEGORY[p.name] || 'Otro', base(i, { indent: 1, align: 'left' })).set(r, 3, p.qty, base(i, { format: NUM })).set(r, 4, p.amount, base(i, { format: PESOS })).set(r, 5, F(`IF(${cell(pt, 4, 1)}=0,0,${cell(r, 4)}/${cell(pt, 4, 1)})`, s.sold ? p.amount / s.sold : 0), base(i, { format: PCT }))
      .set(r, 6, no ? 'Falta costo' : p.cost, base(i, no ? { color: ROJO, align: 'right' } : { format: CENT })).set(r, 7, F(`IF(ISNUMBER(${cell(r, 6)}),${cell(r, 3)}*${cell(r, 6)},"")`, no ? '' : p.qty * p.cost), base(i, { format: PESOS })).set(r, 8, F(`IF(ISNUMBER(${cell(r, 6)}),${cell(r, 4)}-${cell(r, 7)},"")`, no ? '' : p.profit), base(i, { format: PESOS, bold: true })).set(r, 9, F(`IF(ISNUMBER(${cell(r, 8)}),${cell(r, 8)}/${cell(r, 4)},"")`, no ? '' : p.profit / p.amount), base(i, { format: PCT }));
  });
  if (!s.products.length) P.fill(pa, 1, pa, 9, base(0));
  const sp = (k, v) => F(`SUM(${range(pa, k, pz, k)})`, v), costAll = s.base - s.profit;
  P.set(pt, 1, 'Total', T({ indent: 1 })).set(pt, 2, null, T()).set(pt, 3, sp(3, total(s.products, 'qty')), T({ format: NUM })).set(pt, 4, sp(4, s.sold), T({ format: PESOS })).set(pt, 5, sp(5, s.sold ? 1 : 0), T({ format: PCT })).set(pt, 6, null, T()).set(pt, 7, sp(7, costAll), T({ format: PESOS })).set(pt, 8, sp(8, s.profit), T({ format: PESOS })).set(pt, 9, F(`IF(${cell(pt, 7)}+${cell(pt, 8)}=0,0,${cell(pt, 8)}/(${cell(pt, 7)}+${cell(pt, 8)}))`, s.margin || 0), T({ format: PCT })).height(pt, 24);
  P.set(pt + 2, 1, 'Puedes corregir el costo por pieza aquí y la ganancia se vuelve a calcular. Para que quede guardado, captúralo también en Ajustes.', { size: 10, color: GRIS, italic: true });
  if (s.products.length) P.filter(r0, 1, pz, 9);

  /* 6. Caja */
  const C = wb.sheet('Caja', { cols: [2, 13, 12, 14, 15, 15, 14, 14, 14, 13, 34], freeze: [6, 0], repeat: 5 });
  r0 = banner(C, 10, 'Cortes de caja', sub);
  C.row(r0, 1, ['Fecha', 'Día', 'Con lo que se abrió', 'Ventas en efectivo', 'Salió de la caja', 'Debe haber', 'Se contó', 'Diferencia', 'Resultado', 'Nota'], [HL, HL, H, H, H, H, H, H, H, HL]).height(r0, 32);
  const ca = r0 + 1, cz = r0 + Math.max(1, d.cash.length), ct = cz + 1;
  d.cash.forEach((c, i) => {
    const r = ca + i, m = base(i, { format: CENT }), x = diffOf(c);
    C.set(r, 1, serial(c.day), base(i, { format: FECHA, align: 'left', indent: 1 })).set(r, 2, DAYS[dow(c.day)], base(i, { indent: 1, align: 'left' })).row(r, 3, [c.opening, c.sales, c.spent, F(`${cell(r, 3)}+${cell(r, 4)}-${cell(r, 5)}`, c.opening + c.sales - c.spent), c.counted], m).set(r, 8, F(`ROUND(${cell(r, 7)}-${cell(r, 6)},2)`, x), base(i, { format: CENT, bold: true }))
      .set(r, 9, F(`IF(${cell(r, 8)}=0,"Cuadra",IF(${cell(r, 8)}<0,"Falta","Sobra"))`, x === 0 ? 'Cuadra' : x < 0 ? 'Falta' : 'Sobra'), base(i, { align: 'center', bold: true, color: x === 0 ? HOJA : x < 0 ? ROJO : 'A85F00' })).set(r, 10, c.note, base(i, { indent: 1, align: 'left' }));
  });
  if (!d.cash.length) C.fill(ca, 1, ca, 10, base(0)).set(ca, 1, 'No se guardaron cortes de caja en estas fechas.', base(0, { indent: 1 }));
  const sc = (k, v) => F(`SUM(${range(ca, k, cz, k)})`, v);
  C.set(ct, 1, 'Total', T({ indent: 1 })).row(ct, 2, [null, null], T()).set(ct, 4, sc(4, total(d.cash, 'sales')), T({ format: CENT })).set(ct, 5, sc(5, total(d.cash, 'spent')), T({ format: CENT })).row(ct, 6, [null, null], T()).set(ct, 8, sc(8, d.cash.reduce((x, c) => x + diffOf(c), 0)), T({ format: CENT })).row(ct, 9, [null, null], T()).height(ct, 24);

  /* 7. Promociones */
  const M = wb.sheet('Promociones', { cols: [2, 28, 24, 12, 12, 14, 14, 14, 14, 14, 2] });
  r0 = banner(M, 10, 'Promociones', sub);
  M.set(r0, 1, 'Descuentos registrados: antes contra durante', { bold: true, color: CARBON, size: 12 });
  M.row(r0 + 1, 1, ['Promoción', 'Producto', 'Precio normal', 'Precio promo', 'Piezas por día, antes', 'Piezas por día, con promo', 'Ganancia por día, antes', 'Ganancia por día, con promo', 'Cambio en ganancia'], [HL, HL, H, H, H, H, H, H, H]).height(r0 + 1, 46);
  d.promos.forEach((p, i) => { const r = r0 + 2 + i, { before: x, during: y } = p.impact, ok = x.days && y.days, k = ok && x.profit !== null; M.set(r, 1, p.name, base(i, { indent: 1, align: 'left', bold: true })).set(r, 2, p.product, base(i, { indent: 1, align: 'left' })).row(r, 3, [PRICE[p.product], p.price], base(i, { format: PESOS })).row(r, 5, ok ? [x.qty, y.qty] : ['Sin datos', 'Sin datos'], base(i, { format: '0.0', align: 'right' })).row(r, 7, k ? [x.profit, y.profit] : ['Sin datos', 'Sin datos'], base(i, { format: PESOS, align: 'right' })).set(r, 9, k ? F(`${cell(r, 8)}-${cell(r, 7)}`, y.profit - x.profit) : 'Sin datos', base(i, { format: DIF, color: HOJA, bold: true, align: 'right' })); });
  if (!d.promos.length) M.fill(r0 + 2, 1, r0 + 2, 9, base(0)).set(r0 + 2, 1, 'No hubo descuentos registrados en estas fechas.', base(0, { indent: 1 }));
  M.set(r0 + 2 + Math.max(1, d.promos.length), 1, 'Compara los mismos días de las 4 semanas anteriores a la promoción contra todos los días que lleva la promoción.', { size: 10, color: GRIS, italic: true });

  /* 8. Mis cuentas: para llevar los gastos aparte */
  const G = wb.sheet('Mis cuentas', { cols: [2, 44, 18, 3, 46], tab: ORO, portrait: true });
  r0 = banner(G, 4, 'Mis cuentas', sub);
  G.set(r0, 1, 'Escribe tus gastos en las celdas amarillas y verás cuánto queda.', { bold: true, color: CARBON, size: 12 });
  const L = (r, t, v, st = {}) => G.set(r, 1, t, { indent: 1, align: 'left', bottom: [LINEA], ...st }).set(r, 2, v, { format: PESOS, bottom: [LINEA], ...st, indent: 0, align: 'right' }).height(r, 24);
  const g0 = r0 + 2, spend = ['Renta', 'Sueldos', 'Gas', 'Luz, agua e internet', 'Comisiones de terminal y plataformas', 'Publicidad', 'Mantenimiento y equipo', 'Impuestos', 'Otros gastos'], g1 = g0 + 4;
  G.row(g0, 1, ['Concepto', 'Monto'], [HL, H]);
  L(g0 + 1, 'Venta del corte', F(`'Ventas por día'!${cell(vt, 7)}`, s.sold)); L(g0 + 2, 'Menos: costo de preparar lo vendido', F(`'Productos'!${cell(pt, 7)}`, costAll)); L(g0 + 3, 'Ganancia antes de gastos', F(`${cell(g0 + 1, 2)}-${cell(g0 + 2, 2)}`, s.sold - costAll), { bold: true, fill: CLARO });
  spend.forEach((t, i) => { L(g1 + i, t, null); G.set(g1 + i, 2, null, { format: PESOS, fill: 'FFF6BF', box: ['E0B93A'], align: 'right' }); });
  const ge = g1 + spend.length; G.money(range(g1, 2, ge - 1, 2));
  L(ge, 'Total de gastos', F(`SUM(${range(g1, 2, ge - 1, 2)})`, 0), { bold: true, fill: CLARO }); L(ge + 1, 'Lo que queda', F(`${cell(g0 + 3, 2)}-${cell(ge, 2)}`, s.sold - costAll), { bold: true, size: 15, color: 'FFFFFF', fill: CARBON }); G.height(ge + 1, 32);
  G.set(g0, 4, 'Cómo usarla', HL); [['Pon solo los gastos de estas mismas fechas.'], ['Si pagas la renta por mes y el corte es de una semana, pon la parte que toca.'], ['Lo que salió de la caja está en la hoja Caja.'], [s.missing.length ? `Falta el costo de ${s.missing.length === 1 ? '1 producto' : s.missing.length + ' productos'}: la ganancia real es menor.` : 'El costo de preparar viene de la hoja Productos.'], ['Este archivo te ayuda a llevar tus cuentas. Para impuestos, revísalo con tu contador.']].forEach(([t], i) => { G.set(g0 + 1 + i, 4, t, { wrap: true, bottom: [LINEA], size: 10, color: GRIS }); G.height(g0 + 1 + i, 30); });

  /* 9 y 10. Pedidos y detalle */
  const O = wb.sheet('Pedidos', { cols: [2, 10, 13, 13, 30, 14, 15, 13, 13, 18], tab: GRIS, freeze: [6, 0], repeat: 5 });
  r0 = banner(O, 9, 'Pedidos', sub);
  O.row(r0, 1, ['Folio', 'Fecha', 'Pidió a las', 'Mesa o cliente', 'Tipo', 'Pago', 'Total', 'Estado', 'Cobró'], [H, HL, H, HL, HL, HL, H, HL, HL]).height(r0, 24);
  const local = ms => (ms - 6 * 36e5) / 864e5 + 25569;
  orders.forEach((o, i) => { const r = r0 + 1 + i, off = o.status === 'cancelado', x = off ? { color: '9A3A2E', italic: true } : {}, l = base(i, { indent: 1, align: 'left', ...x }); O.set(r, 1, o.id, base(i, { align: 'center', ...x })).set(r, 2, serial(o.day), base(i, { format: FECHA, indent: 1, align: 'left', ...x })).set(r, 3, o.at ? Math.round(local(o.at) % 1 * 1440) / 1440 : null, base(i, { format: HORA, align: 'center', ...x })).row(r, 4, [o.parent ? `${o.who}, agregado al ${o.parent}` : o.who, o.source, off ? '' : PAY[o.pay] || 'Sin registrar'], l).set(r, 7, o.total, base(i, { format: PESOS, bold: !off, ...x })).set(r, 8, off ? 'Cancelado' : 'Cobrado', l).set(r, 9, o.by, l); });
  const oz = r0 + Math.max(1, orders.length), ot = oz + 1, OR = c => range(r0 + 1, c, oz, c); if (!orders.length) O.fill(oz, 1, oz, 9, base(0));
  O.set(ot, 1, 'Total cobrado', T({ indent: 1 })).row(ot, 2, Array(5).fill(null), T()).set(ot, 7, F(`SUMIFS(${OR(7)},${OR(8)},"Cobrado")`, orders.filter(o => o.status === 'cobrado').reduce((x, o) => x + o.total, 0)), T({ format: PESOS })).row(ot, 8, [null, null], T());
  if (orders.length) O.filter(r0, 1, oz, 9);
  const N = wb.sheet('Detalle', { cols: [2, 10, 13, 32, 44, 9, 12, 12, 13], tab: GRIS, freeze: [6, 0], repeat: 5 });
  r0 = banner(N, 8, 'Detalle de lo vendido', sub);
  N.row(r0, 1, ['Folio', 'Fecha', 'Producto', 'Cambios', 'Piezas', 'Precio', 'Importe', 'Estado'], [H, HL, HL, HL, H, H, H, HL]).height(r0, 24);
  let n = 0; for (const o of orders) for (const [name, note, qty, price] of o.items) { const r = r0 + 1 + n, l = base(n, { indent: 1, align: 'left' }); N.set(r, 1, o.id, base(n, { align: 'center' })).set(r, 2, serial(o.day), base(n, { format: FECHA, indent: 1, align: 'left' })).row(r, 3, [name, note], l).set(r, 5, qty, base(n, { format: NUM })).set(r, 6, price, base(n, { format: PESOS })).set(r, 7, F(`${cell(r, 5)}*${cell(r, 6)}`, qty * price), base(n, { format: PESOS, bold: true })).set(r, 8, o.status === 'cobrado' ? 'Cobrado' : 'Cancelado', l); n++; }
  if (n) N.filter(r0, 1, r0 + n, 8);

  /* Resumen */
  for (let r = 0; r < 4; r++) R.fill(r, 0, r, 13, { fill: ROJO });
  if (logo) R.image({ bytes: logo, at: [1, 0], size: [170, 52], nudge: [4, 10], alt: "XUXO'S Grill" });
  R.height(0, 26).height(1, 30).height(2, 22).height(3, 20).fill(4, 0, 4, 13, { fill: FUEGO }).height(4, 5);
  R.set(1, 3, 'Reporte de ventas', { size: 24, bold: true, color: 'FFFFFF', fill: ROJO }).set(2, 3, when, { size: 14, color: ORO, bold: true, fill: ROJO }).set(3, 3, "XUXO'S Grill", { size: 11, color: 'FFE9E0', fill: ROJO });
  R.merge(2, 9, 2, 12, `Corte hecho el ${stamp}`, { size: 10, color: 'FFE9E0', fill: ROJO, align: 'right' }).merge(3, 9, 3, 12, `Por ${d.by}`, { size: 10, color: 'FFE9E0', fill: ROJO, align: 'right' });
  if (d.demo) R.merge(1, 9, 1, 12, 'DATOS DE EJEMPLO', { size: 12, bold: true, color: CARBON, fill: ORO, align: 'center' });
  R.height(5, 14);
  const kpi = [
    ['Venta total', F(`'Ventas por día'!${cell(vt, 7)}`, s.sold), PESOS], ['Ganancia', F(`'Productos'!${cell(pt, 8)}`, s.profit), PESOS], ['Margen', F(`'Productos'!${cell(pt, 9)}`, s.margin || 0), PCT], ['Pedidos cobrados', F(`'Ventas por día'!${cell(vt, 3)}`, s.orders), NUM],
    ['Venta por pedido', F(`IF(${cell(7, 7)}=0,0,${cell(7, 1)}/${cell(7, 7)})`, s.orders ? s.sold / s.orders : 0), PESOS], ['Contra la meta', F(`IF('Ventas por día'!${cell(vt, 8)}=0,0,'Ventas por día'!${cell(vt, 7)}/'Ventas por día'!${cell(vt, 8)})`, goals ? s.sold / goals : 0), '0%']
  ], tone = [CARBON, HOJA, HOJA, CARBON, CARBON, s.sold >= goals ? HOJA : ROJO];
  kpi.forEach(([t, v, f], i) => { const c = 1 + i * 2, line = [tone[i], 'thick']; R.merge(6, c, 6, c + 1, t, { size: 10, color: GRIS, bold: true, fill: PAPEL, top: line, align: 'center' }).merge(7, c, 7, c + 1, v, { size: 20, bold: true, color: tone[i], fill: PAPEL, format: f, align: 'center', bottom: [LINEA] }); });
  R.height(6, 24).height(7, 36).height(8, 12);
  R.merge(9, 1, 9, 12, 'Lo más importante', { size: 14, bold: true, color: CARBON, bottom: [ORO, 'medium'] }).height(9, 26);
  let rr = 10; for (const t of findings(d, s)) R.merge(rr, 1, rr, 12, t, { indent: 1, wrap: true, bottom: [LINEA], align: 'left' }).height(rr++, 22);
  R.height(rr++, 12);
  // Tablas cortas y gráficas
  const byWeek = list.length > 45, cats = byWeek ? { ref: `'Ventas por día'!${cell(a, 12, 1)}:${cell(a + wk.length - 1, 12, 1)}`, v: [] } : null, chartA = rr;
  if (byWeek) cats.v = wk.map((_, i) => V.rows[a + i][12][0]);
  if (s.sold) {
    R.chart(byWeek ? { kind: 'col', title: 'Venta por semana', at: [1, rr, 9, rr + 14], cats, vals: { ref: `'Ventas por día'!${cell(a, 13, 1)}:${cell(a + wk.length - 1, 13, 1)}`, v: wk.map(([x, y]) => total(sumOf(x, y), 'total')) }, color: ROJO, labels: wk.length <= 14 }
      : { kind: 'col', title: 'Venta por día', at: [1, rr, 9, rr + 14], cats: { ref: `'Ventas por día'!${cell(a, 15, 1)}:${cell(z, 15, 1)}`, v: list.map(x => `${DAYS[dow(x)].slice(0, 3)} ${+x.slice(8)}`) }, vals: { ref: `'Ventas por día'!${cell(a, 7, 1)}:${cell(z, 7, 1)}`, v: list.map(x => by[x]?.total || 0) }, color: ROJO, labels: list.length <= 14 });
    R.chart({ kind: 'donut', title: 'Cómo pagaron', at: [9, rr, 13, rr + 14], cats: { ref: `'Resumen'!${cell(rr + 33, 7, 1)}:${cell(rr + 35, 7, 1)}`, v: Object.values(PAY) }, vals: { ref: `'Resumen'!${cell(rr + 33, 9, 1)}:${cell(rr + 35, 9, 1)}`, v: Object.keys(PAY).map(k => total(d.days, k)) }, colors: [ROJO, FUEGO, CARBON] });
    const ten = s.products.slice(0, 10);
    R.chart({ kind: 'bar', title: 'Los 10 productos que más venden', at: [1, rr + 15, 7, rr + 31], cats: { ref: `'Productos'!${cell(pa, 1, 1)}:${cell(pa + ten.length - 1, 1, 1)}`, v: ten.map(p => p.name) }, vals: { ref: `'Productos'!${cell(pa, 4, 1)}:${cell(pa + ten.length - 1, 4, 1)}`, v: ten.map(p => p.amount) }, color: FUEGO });
    R.chart({ kind: 'col', title: 'Venta promedio por día de la semana', at: [7, rr + 15, 13, rr + 31], cats: { ref: `'Días y horas'!${cell(dq + 2, 1, 1)}:${cell(dq + 2 + last, 1, 1)}`, v: open.map(w => DAYS[w]) }, vals: { ref: `'Días y horas'!${cell(dq + 2, 4, 1)}:${cell(dq + 2 + last, 4, 1)}`, v: avg.map(x => Math.round(x[1])) }, color: ROJO });
  }
  rr = chartA + 32;
  R.merge(rr, 1, rr, 5, 'Por dónde llegaron los pedidos', HL).merge(rr, 7, rr, 12, 'Cómo pagaron', HL);
  // Fila de títulos y filas de datos: 3 tipos de pedido y 3 formas de pago
  const three = i => ({ bottom: [LINEA], fill: i % 2 ? PAPEL : 'FFFFFF' });
  for (let i = 0; i < 3; i++) {
    const o = d.sources[i], r = rr + 1 + i, [k, t] = Object.entries(PAY)[i];
    R.merge(r, 1, r, 2, o ? o.source : null, { ...three(i), indent: 1, align: 'left' }).set(r, 3, o ? o.orders : null, { ...three(i), format: '#,##0" pedidos"' }).merge(r, 4, r, 5, o ? o.total : null, { ...three(i), format: PESOS, bold: true });
    R.merge(r, 7, r, 8, t, { ...three(i), indent: 1, align: 'left' }).merge(r, 9, r, 10, F(`'Ventas por día'!${cell(vt, 4 + i)}`, total(d.days, k)), { ...three(i), format: PESOS, bold: true }).merge(r, 11, r, 12, F(`IF(${cell(7, 1)}=0,0,${cell(r, 9)}/${cell(7, 1)})`, s.sold ? total(d.days, k) / s.sold : 0), { ...three(i), format: PCT, align: 'center' });
  }
  rr += 5;
  R.merge(rr, 1, rr, 12, 'Qué hay en este archivo', { size: 14, bold: true, color: CARBON, bottom: [ORO, 'medium'] }).height(rr, 26);
  [['Ventas por día', 'Venta, formas de pago, meta y ganancia de cada día'], ['Días y horas', 'A qué hora y qué día se vende más'], ['Productos', 'Piezas, venta, costo, ganancia y margen de cada producto'], ['Caja', 'Cortes guardados y si cuadraron'], ['Promociones', 'Qué dejó cada promoción'], ['Mis cuentas', 'Para restar renta, sueldos y otros gastos'], ['Pedidos', 'Cada pedido con su folio, hora y pago'], ['Detalle', 'Cada producto vendido, con sus cambios']]
    .forEach(([t, x], i) => { const r = rr + 1 + i; R.merge(r, 1, r, 3, t, { bold: true, color: CARBON, indent: 1, align: 'left', bottom: [LINEA] }).merge(r, 4, r, 12, x, { color: GRIS, align: 'left', bottom: [LINEA] }).link(r, 1, `'${t}'!A1`); });
  rr += 10; R.merge(rr, 1, rr + 1, 12, `Cuenta solo pedidos cobrados. La ganancia es la venta menos el costo de preparar, con los costos capturados hoy; no resta renta, sueldos ni otros gastos.${d.to === d.now.day ? ' El corte incluye el día de hoy hasta la hora indicada arriba.' : ''}`, { size: 10, italic: true, color: GRIS, wrap: true, valign: 'top', align: 'left' });
  R.height(rr, 18).height(rr + 1, 18);
  return wb;
}
