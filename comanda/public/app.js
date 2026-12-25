import { MENU, PRICE, WITHOUT, CATEGORY, NOTE_MAX, priceOn, move, period, shortDay, addDays } from './core.js';
import { call, DEMO } from './api.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('es-MX');
const one = n => n.toLocaleString('es-MX', { maximumFractionDigits: 1 });
const hour = ms => new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: 'numeric', minute: '2-digit', hour12: true }).format(ms).replace(/\s?a\.\s?m\./, ' AM').replace(/\s?p\.\s?m\./, ' PM');
const seg = (list, on, attr) => list.map(([v, t]) => `<button type="button" data-${attr}="${v}" aria-pressed="${v === on}">${t}</button>`).join('');

let me = null, now = null, skew = 0, promos = [], tickets = [], view = 'pedir', sub = 'ventas', known = new Set();
let cat = 'Tacos', type = 'Mesa', cart = [], edit = null, ref = null, sending = false; // cart: renglones { name, qty, note }
let range = 'semana', date = null, by = 'qty', rep = null, undo = null, timer = 0;

/* Entrar y salir */
const first = location.hash === '#instalar' && !DEMO;
$('first').hidden = !first;
if (first) { $('ln').textContent = 'Crea la cuenta del dueño. Solo se hace una vez.'; $('lp').autocomplete = 'new-password'; $('lgo').textContent = 'Crear cuenta'; }
if (DEMO) {
  $('ln').textContent = 'Muestra con ventas de ejemplo. Elige cómo entrar:';
  for (const el of $('lf').querySelectorAll('label, #lgo')) el.hidden = true;
  $('le').insertAdjacentHTML('beforebegin', '<div id="demo"><button type="button" class="go" data-u="dueno">Entrar como dueño</button><button type="button" class="ghost" data-u="parrilla">Entrar como equipo</button></div><p class="note">En la versión real, cada persona escribe su usuario y contraseña.</p>');
  $('demo').onclick = e => { const u = e.target.dataset.u; if (u) enter('login', { username: u, pass: '' }); };
}
async function enter(path, body) {
  $('le').textContent = ''; $('lgo').disabled = true;
  try { me = (await call('POST', path, body)).me; $('lp').value = ''; $('fc').value = ''; if (first) history.replaceState(null, '', location.pathname); await start(); }
  catch (e) { $('le').textContent = e.message; }
  $('lgo').disabled = false;
}
$('lf').onsubmit = e => { e.preventDefault(); if (DEMO) return; const b = { username: $('lu').value, pass: $('lp').value }; first ? enter('setup', { ...b, name: $('fn').value, code: $('fc').value }) : enter('login', b); };
$('exit').onclick = async () => { try { await call('POST', 'logout', {}); } catch (e) { return toast(e.message); } out(); };
function out() { me = null; rep = null; tickets = []; cart = []; edit = null; known.clear(); $('own').innerHTML = ''; $('tickets').innerHTML = ''; $('login').hidden = false; for (const i of ['nav', 'app', 'exit']) $(i).hidden = true; $('when').textContent = ''; $('toast').classList.remove('on'); }
async function start() {
  await load(); if (!me) return;
  $('login').hidden = true; for (const i of ['nav', 'app', 'exit']) $(i).hidden = false;
  view = me.role === 'dueno' ? 'dueno' : 'pedir'; date = now.day; range = 'semana'; sub = 'ventas';
  drawAll();
}
const fail = e => { if (e.status === 401 && me) { out(); $('le').textContent = 'Tu sesión terminó. Entra otra vez.'; } else if (!e.offline) toast(e.message); $('offline').hidden = !e.offline; };
async function load() {
  try {
    const s = await call('GET', 'state'); me = s.me; now = s.now; skew = now.ms - Date.now(); promos = s.promos; tickets = s.tickets; $('offline').hidden = true;
  } catch (e) { if (me) fail(e); else throw e; }
}
function toast(msg, back) {
  undo = back || null; $('undo').hidden = !back; $('toast').firstElementChild.textContent = msg; $('toast').classList.add('on');
  clearTimeout(timer); timer = setTimeout(() => $('toast').classList.remove('on'), 6000);
}
$('undo').onclick = () => { const f = undo; undo = null; $('toast').classList.remove('on'); f?.(); };

/* Pantallas */
function drawAll() {
  const tabs = [['pedir', 'Tomar pedido'], ['parrilla', 'Parrilla'], ...(me.role === 'dueno' ? [['dueno', 'Dueño']] : [])];
  $('nav').innerHTML = tabs.map(([v, t]) => `<button type="button" data-v="${v}" aria-current="${v === view}">${t}${v === 'parrilla' ? ' <i id="nb"></i>' : ''}</button>`).join('');
  $('app').dataset.v = view; $('dueno').hidden = me.role !== 'dueno';
  drawOrder(); drawTickets(); if (view === 'dueno') drawOwner();
}
$('nav').onclick = e => { const b = e.target.closest('button'); if (b) { view = b.dataset.v; drawAll(); scrollTo(0, 0); } };

/* Tomar pedido */
const cost = n => priceOn(n, promos, now.day);
const count = n => cart.reduce((s, l) => s + (l.name === n ? l.qty : 0), 0);
function put(name, note, qty) { // junta renglones iguales y quita los vacíos
  const l = cart.find(x => x.name === name && x.note === note);
  if (l) l.qty = Math.min(99, l.qty + qty); else if (qty > 0) cart.push({ name, note, qty });
  cart = cart.filter(x => x.qty > 0); ref = null;
}
const noteOf = e => { const s = e.out.map((x, i) => `${i ? 'sin' : 'Sin'} ${x}`).join(', '), o = e.other.trim(); return (s && o ? `${s}. ${o}` : s || o).slice(0, NOTE_MAX).trim(); };
const editor = l => `<div class="ed"><p><b>¿Cómo lo quiere?</b></p>
  ${WITHOUT[CATEGORY[l.name]] ? `<div class="cats">${WITHOUT[CATEGORY[l.name]].map(x => `<button type="button" data-wo="${x}" aria-pressed="${edit.out.includes(x)}">Sin ${x}</button>`).join('')}</div>` : ''}
  <label class="who">Otro cambio<input id="other" maxlength="50" autocomplete="off" placeholder="Bien dorado, salsa aparte" value="${esc(edit.other)}"></label>
  ${l.qty > 1 ? `<div class="how"><span>¿Para cuántos de los ${l.qty}?</span><span class="q"><button type="button" data-h="-1" aria-label="Uno menos">−</button><output>${edit.qty}</output><button type="button" data-h="1" aria-label="Uno más">+</button></span></div>` : ''}
  <button type="button" class="go" data-ok="1">Guardar cambio</button></div>`;
function drawOrder() {
  $('type').innerHTML = seg([['Mesa', 'Mesa'], ['Para llevar', 'Para llevar'], ['WhatsApp', 'WhatsApp']], type, 't');
  $('wl').textContent = type === 'Mesa' ? 'Número de mesa' : 'Nombre';
  $('cats').innerHTML = Object.keys(MENU).map(c => `<button type="button" data-c="${c}" aria-pressed="${c === cat}">${c}</button>`).join('');
  $('items').innerHTML = MENU[cat].map(([n, p, img]) => {
    const q = count(n), c = cost(n);
    return `<div class="it">${img ? `<img src="img/${img}.jpg" alt="">` : ''}<div><b>${n}</b><small>${c < p ? `<strong>${money(c)} promoción</strong>, antes ${money(p)}` : money(p)}</small></div><span class="q">${q ? `<button type="button" data-i="${n}" data-d="-1" aria-label="Quitar ${n}">−</button><output>${q}</output>` : ''}<button type="button" class="plus" data-i="${n}" data-d="1" aria-label="Agregar ${n}">+</button></span></div>`;
  }).join('');
  $('lines').innerHTML = cart.length ? `<h2>Repásalo con el cliente</h2>${cart.map((l, i) => `<div class="ln"><div><b>${l.qty} ${l.name}</b>${l.note ? `<strong class="no">${esc(l.note)}</strong>` : '<small>Con todo</small>'}</div><button type="button" class="ghost" data-e="${i}" aria-expanded="${edit?.i === i}">${edit?.i === i ? 'Cerrar' : 'Cambiar'}</button></div>${edit?.i === i ? editor(l) : ''}`).join('')}` : '';
  const c = cart.reduce((a, l) => a + l.qty, 0);
  $('cart').innerHTML = `<button type="button" id="send" ${c && !sending ? '' : 'disabled'}><span>${c ? `Mandar a la parrilla (${c})` : 'Agrega algo al pedido'}</span><span>${c ? money(cart.reduce((s, l) => s + l.qty * cost(l.name), 0)) : ''}</span></button>`;
}
$('pedir').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.t) { if (type !== b.dataset.t) $('who').value = ''; type = b.dataset.t; drawOrder(); document.querySelector(`[data-t="${type}"]`).focus(); }
  else if (b.dataset.c) { cat = b.dataset.c; drawOrder(); document.querySelector(`[data-c="${cat}"]`).focus(); }
  else if (b.dataset.i) { const i = b.dataset.i, d = +b.dataset.d, l = cart.find(x => x.name === i && !x.note) || cart.findLast(x => x.name === i); put(i, d > 0 ? '' : l.note, d); edit = null; drawOrder(); document.querySelector(`.plus[data-i="${i}"]`).focus(); }
  else if (b.dataset.e) { const i = +b.dataset.e, l = cart[i]; if (edit?.i === i) edit = null; else { const all = WITHOUT[CATEGORY[l.name]] || [], parts = l.note.split('. '), out = all.filter(x => new RegExp(`(^|, )sin ${x}(,|$)`, 'i').test(parts[0])); edit = { i, out, other: out.length ? parts.slice(1).join('. ') : l.note, qty: l.note ? l.qty : 1 }; } drawOrder(); document.querySelector(`[data-e="${i}"]`).focus(); }
  else if (b.dataset.wo) { const x = b.dataset.wo; edit.out = edit.out.includes(x) ? edit.out.filter(y => y !== x) : [...edit.out, x]; drawOrder(); document.querySelector(`[data-wo="${x}"]`).focus(); }
  else if (b.dataset.h) { edit.qty = Math.max(1, Math.min(cart[edit.i].qty, edit.qty + +b.dataset.h)); drawOrder(); document.querySelector(`[data-h="${b.dataset.h}"]`).focus(); }
  else if (b.dataset.ok) { const l = cart[edit.i], { name, note } = l, q = Math.min(edit.qty, l.qty), n = noteOf(edit); if (n !== note) { put(name, note, -q); put(name, n, q); } edit = null; drawOrder(); $('send').focus({ preventScroll: true }); }
  else if (b.id === 'send') {
    if (edit) { toast('Guarda o cierra el cambio antes de mandar.'); return; }
    const w = $('who').value.trim(); if (!w) { toast(type === 'Mesa' ? 'Escribe el número de mesa.' : 'Escribe el nombre.'); return $('who').focus(); }
    const who = type === 'Mesa' ? 'Mesa ' + w.replace(/^mesa\s*/i, '') : w;
    ref ||= crypto.randomUUID(); sending = true; drawOrder(); // el mismo folio si hay que reintentar
    try { await call('POST', 'orders', { who: who.slice(0, 24), source: type, items: cart, mins: +$('mins').value, ref }); cart = []; ref = null; $('who').value = ''; toast(`${who} ya está en la parrilla`); await load(); }
    catch (err) { fail(err); }
    sending = false; if (me) { drawOrder(); drawTickets(); }
  }
};

$('pedir').addEventListener('input', e => { if (e.target.id === 'other') edit.other = e.target.value; });

/* Parrilla */
function drawTickets() {
  if ($('nb')) $('nb').textContent = tickets.length;
  const t = Date.now() + skew;
  $('when').innerHTML = `<b>${hour(t)}</b><span>${DEMO ? 'Muestra, datos de ejemplo' : esc(me.name)}</span>`;
  const html = tickets.map(k => {
    const ok = k.status === 'listo', late = t > k.due_at && !ok, isNew = known.size && !known.has(k.id);
    return `<article class="tk ${ok ? 'ok' : ''} ${isNew ? 'new' : ''}"><h3>${esc(k.who)}</h3><div class="m"><span>N.º ${k.id} · ${esc(k.source)}</span><span class="${late ? 'late' : ''}">${late ? 'Atrasado' : 'Para las ' + hour(k.due_at)}</span></div>
    <ul>${k.items.map(l => { const d = ok || k.done.includes(l.id); return `<li class="${l.note ? 'chg' : ''}"><button type="button" data-n="${k.id}" data-x="${l.id}" aria-pressed="${d}"><b>${l.qty}</b><span>${esc(l.name)}${l.note ? `<strong>${esc(l.note)}</strong>` : ''}</span>${l.note ? `<i>${d ? '✓ Revisado' : 'Revisar'}</i>` : ''}</button></li>`; }).join('')}</ul>
    <button type="button" class="act" data-n="${k.id}">${ok ? 'Cobrar ' + money(k.total) : 'Marcar listo'}</button><button type="button" class="del" data-n="${k.id}">Cancelar pedido</button></article>`;
  }).join('') || '<p class="empty">No hay pedidos pendientes. Manda uno desde Tomar pedido.</p>';
  tickets.forEach(k => known.add(k.id)); known.add(0);
  if ($('tickets').innerHTML !== html) $('tickets').innerHTML = html;
}
async function change(id, body, msg, back) {
  try { await call('PATCH', 'orders/' + id, body); if (msg) toast(msg, back && (() => change(id, { status: back }))); } catch (e) { fail(e); }
  if (!me) return; await load(); if (me) drawTickets();
}
$('tickets').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const k = tickets.find(t => t.id === +b.dataset.n); if (!k) return;
  if (b.dataset.x) { if (k.status === 'listo') return; const x = +b.dataset.x; change(k.id, { done: k.done.includes(x) ? k.done.filter(d => d !== x) : [...k.done, x] }); return; }
  if (b.classList.contains('act') && k.status !== 'listo' && k.items.some(l => l.note && !k.done.includes(l.id))) return toast('Primero revisa y palomea lo marcado en rojo.');
  b.disabled = true;
  if (b.className === 'del') change(k.id, { status: 'cancelado' }, `Se canceló ${k.who}`, 'pendiente');
  else if (k.status === 'listo') change(k.id, { status: 'cobrado' }, `${money(k.total)} sumados a la venta`, 'regresar');
  else change(k.id, { status: 'listo' }, `${k.who} está listo`, 'pendiente');
};

/* Dueño */
$('sub').onclick = e => { const b = e.target.closest('button'); if (b) { sub = b.dataset.s; drawOwner(); } };
async function drawOwner() {
  $('sub').innerHTML = seg([['ventas', 'Ventas'], ['promos', 'Promociones'], ['users', 'Usuarios']], sub, 's');
  const s = sub;
  try {
    const data = await call('GET', s === 'ventas' ? `report?range=${range}&date=${date}` : s);
    if (s !== sub || !me) return;
    if (s === 'ventas') { rep = data; drawSales(); } else s === 'promos' ? drawPromos(data.promos) : drawUsers(data.users);
  } catch (e) { fail(e); }
}
const TACO = `<path d="M14 52A40 42 0 0 1 95 44L90 56H14Z" fill="#a85f14"/><path d="M5 46Q3 36 12 33 10 22 21 21 22 10 33 12 39 1 49 7 60 0 67 9 79 8 80 19 91 21 89 32 97 37 92 47Z" fill="#3f8f3a"/><path d="M12 44Q16 24 34 20 50 12 66 20 82 25 86 44Z" fill="#6b3014"/><g fill="#c9283c"><circle cx="24" cy="27" r="6"/><circle cx="46" cy="15" r="6.5"/><circle cx="71" cy="21" r="6"/></g><g fill="#fff"><circle cx="35" cy="21" r="3"/><circle cx="59" cy="16" r="3"/><circle cx="80" cy="32" r="3"/></g><path d="M4 56Q8 27 48 27 88 27 92 56 92 60 88 60H8Q4 60 4 56Z" fill="#fff3d6" stroke="#17120a" stroke-width="3"/><g fill="#d99a3d"><circle cx="28" cy="43" r="3"/><circle cx="50" cy="36" r="3.5"/><circle cx="68" cy="48" r="3"/><circle cx="44" cy="51" r="2.5"/></g>`;
const GHOST = '<path d="M4 56Q8 12 48 12 88 12 92 56 92 60 88 60H8Q4 60 4 56Z" fill="#17120a14" stroke="#17120a88" stroke-width="2.5" stroke-dasharray="6 5"/>';
const WORD = { dia: ['hoy', 'de ese día', ''], semana: ['esta semana', 'de esa semana', 'la semana anterior'], mes: ['este mes', 'de ese mes', 'el mes anterior'] };

function drawSales() {
  const r = rep, unit = r.target / 10, full = r.target ? r.sold / unit : 0, left = r.target - r.sold, diff = r.sold - r.pace, w = [...WORD[r.range]];
  if (r.range === 'dia') w[2] = `todo el ${r.title.split(' ')[0].toLowerCase()} anterior`;
  const head = !r.target ? 'Día de descanso' : left <= 0 ? '¡Meta cumplida!' : !r.live ? (r.from > now.day ? 'Aún no empieza' : 'No se llegó a la meta') : diff >= 0 ? 'Vas bien' : diff >= -r.pace * .1 ? 'Vas justo' : 'Vas abajo';
  const say = !r.target ? 'Los lunes no se abre.' : left <= 0 ? `Se vendieron ${money(-left)} más de lo planeado.` : !r.live ? (r.from > now.day ? '' : `Faltaron ${money(left)}.`) : `A esta hora lo normal es llevar ${money(r.pace)}. Llevas ${money(Math.abs(diff))} ${diff >= 0 ? 'más' : 'menos'}.`;
  const tacos = Array.from({ length: 10 }, (_, i) => { const f = Math.max(0, Math.min(1, full - i)); return `<svg viewBox="0 0 98 62" aria-hidden="true">${GHOST}${f > .02 ? `<clipPath id="c${i}"><rect x="0" y="-4" width="${f === 1 ? 98 : 4 + f * 88}" height="70"/></clipPath><g clip-path="url(#c${i})">${TACO}</g>` : ''}</svg>`; }).join('');
  const max = Math.max(1, ...r.bars.map(b => Math.max(b.value, b.goal || 0))), H = 150, goals = r.bars.some(b => b.goal);
  const cols = r.bars.map(b => {
    const ok = b.goal && b.value >= b.goal;
    return `<div class="col ${ok ? 'ok' : ''} ${b.now ? 'now' : ''} ${b.future ? 'fut' : ''}"><u>${money(b.value)}</u><div class="plot"><s style="height:${b.value / max * H}px"></s>${b.goal ? `<i style="bottom:${b.goal / max * H}px"></i>` : ''}</div><span>${b.label}</span>${goals ? `<em>${ok ? '✓ Meta' : b.future ? '' : b.now ? 'En curso' : 'Faltó'}</em>` : ''}</div>`;
  }).join('');
  const pct = r.before ? Math.round((r.sold / r.before - 1) * 100) : null, best = r.bars.reduce((a, b) => b.value > a.value ? b : a, r.bars[0]);
  const top = [...r.top].sort((a, b) => b[by] - a[by]).slice(0, 8), was = by === 'qty' ? 'was' : 'wasAmount', f = by === 'qty' ? n => one(n) : money;
  const last = period(range, now.day)[1];
  $('own').innerHTML = `
  <div class="ctl"><div class="seg" id="rg" role="group" aria-label="Periodo">${seg([['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']], range, 'r')}</div>
    <div class="step"><button type="button" data-m="-1" aria-label="Anterior">‹</button><span>${r.title}</span><button type="button" data-m="1" aria-label="Siguiente" ${r.to >= last ? 'disabled' : ''}>›</button></div></div>
  <div class="hero"><div><h1>${head}</h1><p class="say">${say}</p>
    <div class="three"><div><b>${money(r.sold)}</b><span>vendido</span></div><div><b>${money(r.target)}</b><span>meta</span></div><div><b>${money(Math.max(0, left))}</b><span>${r.live || left <= 0 ? 'falta' : 'faltó'}</span></div></div>
    <form class="meta" id="gf"><label for="goal">Cambiar meta semanal: $</label><input id="goal" inputmode="numeric" maxlength="9" value="${r.goal.toLocaleString('es-MX')}"></form></div>
    ${r.target ? `<div><div class="tacos" role="img" aria-label="${one(full)} de 10 tacos llenos">${tacos}</div><p class="key">Cada taco son ${money(unit)}. Llena los 10 y llegas a la meta.</p></div>` : ''}</div>
  <div class="h2"><h2>${{ dia: 'A qué hora se vende', semana: 'Cómo va cada día', mes: 'Cómo va cada semana' }[r.range]}</h2></div>
  <div class="cols">${cols}</div>
  <p class="note">${goals ? `La línea punteada es la meta de cada ${r.range === 'semana' ? 'día' : 'semana'}. Verde: se llegó.` : best.value ? `La hora más fuerte: ${best.label}.` : 'Todavía no hay ventas.'}</p>
  <div class="stats"><div><b>${r.orders}</b><span>pedidos cobrados</span></div><div><b>${money(r.orders ? r.sold / r.orders : 0)}</b><span>promedio por pedido</span></div>
    <div><b>${pct === null ? 'Sin datos' : pct === 0 ? 'Igual' : `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}%`}</b><span>contra ${w[2]}${r.live && r.range !== 'dia' ? ', a estas fechas' : ''}</span></div>
    <div><b>${r.cancelled.n}</b><span>cancelados${r.cancelled.n ? `, ${money(r.cancelled.total)}` : ''}</span></div></div>
  <div class="h2"><h2>Lo más vendido ${r.live ? w[0] : w[1]}</h2><div class="seg sm" id="by" role="group" aria-label="Ordenar por">${seg([['qty', 'Por piezas'], ['amount', 'Por dinero']], by, 'b')}</div></div>
  <div class="two">${top.map((t, i) => { const d = t[by] - t[was]; return `<div class="b"><i>${i + 1}</i><span>${esc(t.name)}</span><b>${f(t[by])}</b><s style="width:${t[by] / top[0][by] * 100}%"></s><small>${!r.before ? '' : d === 0 ? 'Igual que antes' : `${d > 0 ? '▲' : '▼'} ${f(Math.abs(d))} ${d > 0 ? 'más' : 'menos'} que ${w[2]}`}</small></div>`; }).join('') || '<p class="note">Aún no hay ventas en estas fechas.</p>'}</div>`;
}
$('own').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.r) { range = b.dataset.r; date = now.day; drawOwner(); }
  else if (b.dataset.m) { date = move(range, date, +b.dataset.m); if (date > now.day) date = now.day; drawOwner(); }
  else if (b.dataset.b) { by = b.dataset.b; drawSales(); }
  else if (b.dataset.end) { try { await call('PATCH', 'promos/' + b.dataset.end, {}); toast('La promoción terminó'); await load(); drawOwner(); drawOrder(); } catch (x) { fail(x); } }
  else if (b.dataset.off) { try { await call('PATCH', 'users/' + b.dataset.off, { active: b.dataset.on === '1' }); drawOwner(); } catch (x) { fail(x); } }
  else if (b.dataset.pw) { $('pwf').hidden = false; $('pwf').dataset.id = b.dataset.pw; $('pwn').textContent = `Nueva contraseña para ${b.dataset.name}`; $('pw').focus(); }
};
$('own').onsubmit = async e => {
  e.preventDefault(); const f = e.target, err = f.querySelector('.err');
  try {
    if (f.id === 'gf') { const v = +$('goal').value.replace(/\D/g, ''); await call('PUT', 'goal', { goal: v }); toast('Meta guardada'); }
    if (f.id === 'pf') { await call('POST', 'promos', { name: $('pn').value, product: $('pp').value, price: +$('pc').value, start: $('ps').value, end: $('pe').value, dows: [...f.querySelectorAll('.dw input:checked')].map(i => +i.value) }); toast('Promoción guardada'); await load(); drawOrder(); }
    if (f.id === 'uf') { await call('POST', 'users', { name: $('un').value, username: $('uu').value, pass: $('uw').value, role: $('ur').value }); toast('Usuario creado'); }
    if (f.id === 'pwf') { await call('PATCH', 'users/' + f.dataset.id, { pass: $('pw').value }); toast('Contraseña cambiada'); }
    drawOwner();
  } catch (x) { if (err && x.status === 400 || x.status === 409) err ? err.textContent = x.message : toast(x.message); else fail(x); }
};
$('own').addEventListener('change', e => { if (e.target.id === 'goal') e.target.form.requestSubmit(); });

/* Promociones */
const DOW = [[2, 'Mar'], [3, 'Mié'], [4, 'Jue'], [5, 'Vie'], [6, 'Sáb'], [0, 'Dom']];
function drawPromos(list) {
  const bars = (a, b, f) => { const m = Math.max(a, b, .01); return `<div class="pair"><span>Antes</span><div><s style="width:calc((100% - 5em) * ${(a / m).toFixed(3)})"></s>${f(a)}</div><span>Con promo</span><div class="y"><s style="width:calc((100% - 5em) * ${(b / m).toFixed(3)})"></s>${f(b)}</div></div>`; };
  const verdict = ({ before: a, during: b }) => {
    if (!b.days) return 'Todavía no hay un día completo con la promoción.';
    if (!a.days) return 'No hay ventas anteriores para comparar.';
    const p = Math.round((b.qty / (a.qty || 1) - 1) * 100), t = Math.round(b.total - a.total);
    return `${!a.qty ? 'Se empezó a vender' : p > 0 ? `Se vende ${p}% más` : p < 0 ? `Se vende ${-p}% menos` : 'Se vende igual'}, y el día completo deja ${t === 0 ? 'lo mismo' : `${money(Math.abs(t))} ${t > 0 ? 'más' : 'menos'}`}.`;
  };
  $('own').innerHTML = `<h1>¿Funcionó la promo?</h1><p class="note" style="margin-bottom:18px">Se compara con los mismos días de las 4 semanas anteriores. Es venta, no ganancia: falta restar lo que cuesta cada producto.</p>
  ${list.map(p => { const i = p.impact, on = p.end >= now.day; return `<article class="promo"><div class="h2" style="margin:0"><h2>${esc(p.name)}</h2>${on ? `<button type="button" class="ghost" data-end="${p.id}">Terminar</button>` : '<span class="note">Terminada</span>'}</div>
    <p class="note">${esc(p.product)} a ${money(p.price)}, antes ${money(PRICE[p.product])}. ${DOW.filter(([d]) => p.dows.includes(d)).map(x => x[1]).join(', ')}, del ${shortDay(p.start)} al ${shortDay(p.end)}.</p>
    <p class="ver">${verdict(i)}</p>
    ${i.during.days && i.before.days ? `<div class="cmp"><div><h3>Piezas por día</h3>${bars(i.before.qty, i.during.qty, one)}</div><div><h3>Venta del producto por día</h3>${bars(i.before.amount, i.during.amount, money)}</div><div><h3>Venta total del día</h3>${bars(i.before.total, i.during.total, money)}</div></div><p class="note">${i.during.days} día${i.during.days > 1 ? 's' : ''} con promo contra ${i.before.days} sin promo.${i.during.days < 3 ? ' Son pocos días; espera más antes de decidir.' : ''}</p>` : ''}</article>`; }).join('') || '<p class="empty">Aún no hay promociones. Crea la primera aquí abajo.</p>'}
  <h2>Nueva promoción</h2>
  <form class="box" id="pf"><label>Nombre<input id="pn" maxlength="40" placeholder="Martes de pastor" required></label>
    <label>Producto<select id="pp">${Object.entries(MENU).map(([c, l]) => `<optgroup label="${c}">${l.map(([n, p]) => `<option value="${n}">${n}, ${money(p)}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <label>Precio de promoción<input id="pc" type="number" inputmode="numeric" min="1" step="1" required></label>
    <label>Empieza<input id="ps" type="date" value="${now.day}" required></label><label>Termina<input id="pe" type="date" value="${addDays(now.day, 27)}" required></label>
    <fieldset class="dw"><legend>Días</legend>${DOW.map(([d, n]) => `<label><input type="checkbox" value="${d}" aria-label="${n}"><span>${n}</span></label>`).join('')}</fieldset>
    <p class="err" role="alert"></p><button class="go">Guardar promoción</button></form>`;
}

/* Usuarios */
function drawUsers(list) {
  $('own').innerHTML = `<h1>Quién puede entrar</h1><p class="note">El equipo ve Tomar pedido y Parrilla. El dueño ve todo.</p><div style="margin-top:16px">
  ${list.map(u => `<div class="usr ${u.active ? '' : 'off'}"><div><b>${esc(u.name)}</b><small>${esc(u.username)} · ${u.role === 'dueno' ? 'Dueño' : 'Equipo'}${u.active ? '' : ' · Sin acceso'}</small></div><button type="button" class="ghost" data-pw="${u.id}" data-name="${esc(u.name)}">Cambiar contraseña</button>${u.me ? '' : `<button type="button" class="ghost" data-off="${u.id}" data-on="${u.active ? 0 : 1}">${u.active ? 'Quitar acceso' : 'Dar acceso'}</button>`}</div>`).join('')}</div>
  <form class="box" id="pwf" hidden><label><span id="pwn"></span><input id="pw" type="password" minlength="10" maxlength="100" autocomplete="new-password" required></label><p class="err" role="alert"></p><button class="go">Guardar contraseña</button></form>
  <h2>Nuevo usuario</h2>
  <form class="box" id="uf"><label>Nombre<input id="un" maxlength="40" autocomplete="off" required></label><label>Usuario<input id="uu" maxlength="30" autocapitalize="none" autocomplete="off" required></label>
    <label>Contraseña, 10 letras o más<input id="uw" type="password" minlength="10" maxlength="100" autocomplete="new-password" required></label>
    <label>Acceso<select id="ur"><option value="equipo">Equipo: pedidos y parrilla</option><option value="dueno">Dueño: todo</option></select></label><p class="err" role="alert"></p><button class="go">Crear usuario</button></form>`;
}

/* Al día con los demás dispositivos */
let tick = 0;
setInterval(async () => {
  if (!me || document.hidden || sending) return;
  await load(); if (!me) return; drawTickets();
  if (++tick % 12 === 0 && view === 'dueno' && sub === 'ventas' && document.activeElement?.id !== 'goal') drawOwner();
}, 5000);
if (!DEMO) start().catch(() => {});
