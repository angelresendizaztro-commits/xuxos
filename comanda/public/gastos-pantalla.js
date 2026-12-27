// Dibuja la pestaña Gastos del dueño. Los toques y formularios los atiende app.js.
import { addDays, shortDay } from './core.js';
import { GROUPS, UNITS, MEATS, planned, spentOf, listTotal, risesOf } from './gastos.js';

const HOW = { kg: ['Por kilo', '¿Cuántos kilos?', 'Precio por kilo'], pza: ['Por pieza o paquete', '¿Cuántas piezas?', 'Precio por pieza'], total: ['Solo un aproximado', '', '¿Cuánto calculas gastar?'] };
const IDEAS = [...MEATS, 'Cebolla, cilantro y limón', 'Jitomate y chile', 'Nopales', 'Queso', 'Tortilla de maíz', 'Tortilla de harina', 'Pan para hamburguesa', 'Refrescos', 'Aguas', 'Carbón', 'Gas', 'Hielo', 'Servilletas y empaques'];
const kilos = n => n.toLocaleString('es-MX', { maximumFractionDigits: 3 });

/* Formulario para agregar (sin id) o cambiar un gasto */
function lineForm(l, groups, esc) {
  const all = [...new Set([...GROUPS, ...groups, ...(l.grp ? [l.grp] : [])])], unit = l.unit || 'kg', [, many, price] = HOW[unit];
  return `<form class="box line" data-line="${l.id || ''}"><label>Tipo de gasto<select name="grp">${all.map(g => `<option ${g === l.grp ? 'selected' : ''}>${esc(g)}</option>`).join('')}<option value="+">Otro tipo...</option></select></label>
    <label class="newg" hidden>Nombre del tipo nuevo<input name="ng" maxlength="24" autocomplete="off" placeholder="Limpieza"></label>
    <label>¿Qué vas a comprar?<input name="name" maxlength="40" list="ideas" autocomplete="off" value="${esc(l.name || '')}" required></label>
    <label>¿Cómo lo compras?<select name="unit">${Object.keys(UNITS).map(u => `<option value="${u}" ${u === unit ? 'selected' : ''}>${HOW[u][0]}</option>`).join('')}</select></label>
    <label class="many" ${unit === 'total' ? 'hidden' : ''}><span>${many}</span><input name="qty" inputmode="decimal" maxlength="8" value="${unit === 'total' ? '' : l.qty || ''}"></label>
    <label><span class="pl">${price}</span><input name="price" inputmode="decimal" maxlength="10" value="${l.price ?? ''}" required></label>
    <p class="note full sum" role="status"></p><p class="err" role="alert"></p><button class="go">${l.id ? 'Guardar cambio' : 'Agregar a la lista'}</button>
    ${l.id ? '<button type="button" class="ghost" data-g="close">Cerrar</button><button type="button" class="ghost" data-g="drop">Quitar de la lista</button>' : ''}</form>`;
}
export const HOWTO = HOW;

export function spendHtml(d, open, { esc, cents, now, isLast }) {
  const total = listTotal(d.lines), spent = spentOf(d.lines), b = d.budget, left = b === null ? 0 : Math.round((b - total) * 100) / 100, end = addDays(d.week, 6), rises = risesOf(d.lines, d.prev), past = end < now.day;
  const max = Math.max(b || 0, total) || 1, w = n => (n / max * 100).toFixed(2), kinds = [...new Set([...GROUPS, ...d.lines.map(l => l.grp)])].filter(g => d.lines.some(l => l.grp === g));
  const say = !d.lines.length ? ['Haz tu lista de compras', 'Pon cuánto puedes gastar y qué vas a comprar. Aquí ves si te alcanza.'] : b === null ? [`Tu lista suma ${cents(total)}`, 'Pon tu presupuesto para saber si te alcanza.']
    : left < 0 ? [`Te pasas por ${cents(-left)}`, past ? 'Se gastó más de lo planeado esa semana.' : 'Baja cantidades, busca mejor precio o sube el presupuesto.'] : [left ? `Te sobran ${cents(left)}` : 'Te alcanza justo', past ? 'Se gastó dentro de lo planeado.' : 'Todo lo de la lista cabe en tu presupuesto.'];
  const row = l => {
    if (open?.id === l.id && open.kind === 'edit') return lineForm(l, d.groups, esc);
    const n = l.unit === 'kg' && l.grp === 'Carnes' && l.paid === null ? d.need[l.name] : null, up = rises[l.id], diff = l.paid === null ? 0 : Math.round((l.paid - planned(l)) * 100) / 100, per = l.unit === 'kg' ? 'el kilo' : 'la pieza';
    const text = l.unit === 'total' ? 'Aproximado' : `${kilos(l.qty)} ${l.unit === 'kg' ? 'kg' : l.qty === 1 ? 'pieza' : 'piezas'} a ${cents(l.price)} ${per}`;
    return `<div class="gl ${l.paid === null ? '' : 'got'}"><div class="gt"><b>${esc(l.name)}</b><small>${text}</small>
      ${l.paid !== null ? `<small class="yes">✓ Comprado${diff ? `, ${cents(Math.abs(diff))} ${diff > 0 ? 'más' : 'menos'} de lo calculado` : ''}</small>` : ''}
      ${up ? `<small class="${up > 0 ? 'up' : 'yes'}">${up > 0 ? '▲ Subió' : '▼ Bajó'} ${cents(Math.abs(up))} ${per} desde la lista anterior</small>` : ''}
      ${n?.kg ? `<small class="need">Vendes ${soldText(n)} por semana. ${n.kg === l.qty ? `Con ${kilos(l.qty)} kg te alcanza.` : `Para eso hacen falta ${kilos(n.kg)} kg.`}${n.kg === l.qty ? '' : ` <button type="button" data-g="kg" data-id="${l.id}">Poner ${kilos(n.kg)} kg</button>`}</small>` : ''}</div>
      <b class="amt">${cents(l.paid ?? planned(l))}</b>
      ${open?.id === l.id && open.kind === 'pay' ? `<form class="payf" data-pay="${l.id}"><label>¿Cuánto pagaste en total?<input name="paid" inputmode="decimal" maxlength="10" value="${l.paid ?? planned(l)}"></label><button class="go">Guardar</button>${l.paid === null ? '<button type="button" class="ghost" data-g="close">Cerrar</button>' : `<button type="button" class="ghost" data-g="unpay" data-id="${l.id}">Todavía no lo compro</button>`}<p class="err" role="alert"></p></form>`
      : `<div class="gb"><button type="button" class="${l.paid === null ? 'buy' : 'ghost'}" data-g="pay" data-id="${l.id}">${l.paid === null ? 'Ya lo compré' : 'Corregir lo pagado'}</button><button type="button" class="ghost" data-g="edit" data-id="${l.id}">Cambiar</button></div>`}</div>`;
  };
  const missing = MEATS.filter(m => d.need[m].kg && !d.lines.some(l => l.name === m)), noRaw = MEATS.some(m => (d.need[m].tacos || d.need[m].kilos) && !d.need[m].kg);
  return `<div class="ctl"><h1>Gastos de la semana</h1><div class="step"><button type="button" data-gw="-7" aria-label="Semana anterior">‹</button><span>${d.live ? 'Esta semana<br>' : ''}${d.week.slice(0, 7) === end.slice(0, 7) ? +d.week.slice(8) : shortDay(d.week)} al ${shortDay(end)}</span><button type="button" data-gw="7" aria-label="Semana siguiente" ${isLast(d.week) ? 'disabled' : ''}>›</button></div></div>
  <div class="hero gh"><div><h2>${say[0]}</h2><p class="say">${say[1]}</p>
      <form class="meta" id="bf"><label for="bud">Presupuesto de la semana</label><input id="bud" inputmode="decimal" maxlength="10" value="${b === null ? '' : b.toLocaleString('es-MX')}"><button class="act">Guardar</button><p class="err" role="alert"></p></form></div>
    <div><div class="gbar" role="img" aria-label="Ya gastaste ${cents(spent)} y falta comprar ${cents(total - spent)}${b === null ? '' : `, de un presupuesto de ${cents(b)}`}"><s style="width:${w(spent)}%"></s><u style="width:${w(total - spent)}%"></u>${left < 0 ? `<i style="left:${w(b)}%"></i>` : ''}</div>
      <div class="three"><div><b>${cents(spent)}</b><span><i class="k1"></i> ya gastado</span></div><div><b>${cents(total - spent)}</b><span><i class="k2"></i> falta comprar</span></div><div><b>${cents(total)}</b><span>en total</span></div></div></div></div>
  ${past && d.sold && spent ? `<p class="note">Esa semana vendiste ${cents(d.sold)}. De cada $100 que entraron, ${cents(Math.round(spent / d.sold * 100))} se fueron en compras.</p>` : ''}
  ${!d.lines.length && d.prev.length ? `<div class="acct"><p><b>¿Compras más o menos lo mismo?</b><span>Copia tu lista anterior, con los últimos precios que pagaste, y cambia solo lo distinto.</span></p><button type="button" class="ghost" data-g="copy">Copiar la lista anterior</button></div>` : ''}
  ${kinds.map(g => { const l = d.lines.filter(x => x.grp === g); return `<div class="h2"><h2>${esc(g)}</h2><b>${cents(listTotal(l))}</b></div>${l.map(row).join('')}`; }).join('')}
  ${missing.length && !past ? `<div class="acct"><p><b>Se vende y no está en tu lista</b><span>Kilos para una semana como las últimas. Resta lo que tengas guardado.</span></p><div class="cats">${missing.map(m => `<button type="button" data-g="add" data-m="${m}">${m}, ${kilos(d.need[m].kg)} kg</button>`).join('')}</div></div>` : ''}
  <h2 id="addh">Agregar un gasto</h2><datalist id="ideas">${IDEAS.map(i => `<option value="${i}">`).join('')}</datalist>${lineForm(open?.kind === 'new' ? open.line : { grp: 'Carnes' }, d.groups, esc)}
  <details id="rd" ${noRaw ? 'open' : ''}><summary>Cuánta carne lleva cada taco</summary><p class="note">Con esto la comanda calcula cuántos kilos comprar, según lo que vendiste en las últimas ${d.weeks || 4} semanas. Pesa la carne cruda. No cuenta hamburguesas ni el Jalapeño XuxoSpecial.</p>
    <form id="rf"><div class="raw"><span></span><small>Gramos crudos por taco</small><small>Gramos crudos por kilo vendido</small>${MEATS.map(m => `<b>${m}</b><input data-raw="${m}" data-k="taco" inputmode="numeric" maxlength="4" aria-label="${m}, gramos crudos por taco" value="${d.raw[m]?.taco ?? ''}"><input data-raw="${m}" data-k="kilo" inputmode="numeric" maxlength="4" placeholder="1000" aria-label="${m}, gramos crudos por kilo vendido" value="${d.raw[m]?.kilo ?? ''}">`).join('')}</div><p class="err" role="alert"></p><button class="go">Guardar gramos</button></form></details>
  <p class="note">Esta lista es para planear y anotar tus compras. No cambia tu corte de caja ni la ganancia de Ventas.</p>`;
}
const soldText = n => [n.tacos ? `unos ${n.tacos} tacos` : '', n.kilos ? `${kilos(n.kilos)} kg por kilo` : ''].filter(Boolean).join(' y ') || 'muy poco';
