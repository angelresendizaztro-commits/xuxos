import { DAYS, MENU, PRICE, WITHOUT, CATEGORY, NOTE_MAX, PAY, priceOn, lineKey, TABLES, UPS, upOf, fold, unfold, kitchen, move, period, shortDay, addDays, daysIn, rangeText } from './core.js';
import { setHours, getSchedule, noticeOf, rangeOf, timeText, KINDS, MSG_MAX, AHEAD } from './horario.js';
import { weekOf } from './gastos.js';
import { spendHtml, HOWTO } from './gastos-pantalla.js';
import { call, DEMO } from './api.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('es-MX');
const cents = n => (n < 0 ? '-$' : '$') + Math.abs(n).toLocaleString('es-MX', { minimumFractionDigits: Math.round(n * 100) % 100 ? 2 : 0, maximumFractionDigits: 2 });
const read = v => { const t = String(v).replace(/[$,\s]/g, ''); return /^\d+(\.\d{1,2})?$/.test(t) ? +t : null; };
const one = n => n.toLocaleString('es-MX', { maximumFractionDigits: 1 });
const hour = ms => new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', hour: 'numeric', minute: '2-digit', hour12: true }).format(ms).replace(/\s?a\.\s?m\./, ' AM').replace(/\s?p\.\s?m\./, ' PM');
const seg = (list, on, attr) => list.map(([v, t]) => `<button type="button" data-${attr}="${v}" aria-pressed="${v === on}">${t}</button>`).join('');

let me = null, now = null, skew = 0, promos = [], tickets = [], view = 'pedir', sub = 'ventas', known = new Set();
let cat = 'Tacos', type = 'Mesa', cart = [], edit = null, ref = null, upg = null, table = null, sending = false; // cart: renglones { name, qty, note }
let target = null, stash = null, paid = null; // target: el pedido que se está cambiando, o el ticket pagado al que se agrega; stash: lo que estaba sin mandar; paid: pagados hoy, si se están viendo
let range = 'semana', date = null, by = 'qty', rep = null, paying = 0, cutA = null, cutB = null, cutData = null, cashDay = null, box = null, undo = null, timer = 0;
let spendWeek = null, spend = null, gopen = null; // Gastos: semana, datos y qué renglón está abierto

/* Mostrar u ocultar lo escrito en una contraseña */
function reveal(b, on) { $(b.dataset.show).type = on ? 'text' : 'password'; b.textContent = on ? 'Ocultar' : 'Mostrar'; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Ocultar contraseña' : 'Mostrar contraseña'); }
document.addEventListener('click', e => { const b = e.target.closest('[data-show]'); if (b) reveal(b, $(b.dataset.show).type === 'password'); });

/* Entrar y salir */
const first = location.hash === '#instalar' && !DEMO;
$('first').hidden = !first;
if (first) { $('ln').textContent = 'Crea la cuenta del dueño. Solo se hace una vez.'; $('lp').autocomplete = 'new-password'; $('lgo').textContent = 'Crear cuenta'; }
if (DEMO) {
  $('ln').textContent = 'Muestra con ventas de ejemplo. Elige cómo entrar:';
  for (const el of $('lf').querySelectorAll('label, .pw, #lgo')) el.hidden = true;
  $('le').insertAdjacentHTML('beforebegin', '<div id="demo"><button type="button" class="go" data-u="dueno">Entrar como dueño</button><button type="button" class="ghost" data-u="parrilla">Entrar como equipo</button></div><p class="note">En la versión real, cada persona escribe su usuario y contraseña.</p>');
  $('demo').onclick = e => { const u = e.target.dataset.u; if (u) enter('login', { username: u, pass: '' }); };
}
async function enter(path, body) {
  $('le').textContent = ''; $('lgo').disabled = true;
  try { me = (await call('POST', path, body)).me; $('lp').value = ''; $('fc').value = ''; reveal(document.querySelector('[data-show=lp]'), false); if (first) history.replaceState(null, '', location.pathname); await start(); }
  catch (e) { $('le').textContent = e.message; }
  $('lgo').disabled = false;
}
$('lf').onsubmit = e => { e.preventDefault(); if (DEMO) return; const b = { username: $('lu').value, pass: $('lp').value }; first ? enter('setup', { ...b, name: $('fn').value, code: $('fc').value }) : enter('login', b); };
$('exit').onclick = async () => { try { await call('POST', 'logout', {}); } catch (e) { return toast(e.message); } out(); };
function out() { me = null; cutA = cutB = cutData = spendWeek = spend = gopen = null; $('sample').hidden = true; rep = null; tickets = []; cart = []; table = null; edit = target = stash = paid = null; known.clear(); $('paid').innerHTML = ''; $('paid').hidden = true; $('own').innerHTML = ''; $('tickets').innerHTML = ''; $('login').hidden = false; for (const i of ['nav', 'app', 'exit']) $(i).hidden = true; $('when').textContent = ''; $('toast').classList.remove('on'); }
async function start() {
  await load(); if (!me) return;
  $('login').hidden = true; for (const i of ['nav', 'app', 'exit']) $(i).hidden = false;
  view = me.role === 'dueno' ? 'dueno' : 'pedir'; date = now.day; range = 'semana'; sub = 'ventas';
  drawAll();
}
const fail = e => { if (e.status === 401 && me) { out(); $('le').textContent = 'Tu sesión terminó. Entra otra vez.'; } else if (!e.offline) toast(e.message); $('offline').hidden = !e.offline; };
async function load() {
  try {
    const s = await call('GET', 'state'); me = s.me; now = s.now; setHours(s.hours); $('sample').hidden = !s.demo; skew = now.ms - Date.now(); promos = s.promos; tickets = s.tickets; $('offline').hidden = true;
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
const cost = n => target?.price[n] ?? priceOn(n, promos, now.day);
const lineCost = l => cost(l.name) + (upOf(l) ? cost(upOf(l).name) : 0);
const cartSum = () => money(cart.reduce((s, l) => s + l.qty * lineCost(l), 0));
const count = n => cart.reduce((s, l) => s + (l.name === n ? l.qty : 0), 0);
function put(name, note, qty) { // junta renglones iguales y quita los vacíos
  const l = cart.find(x => x.name === name && x.note === note);
  if (l) l.qty = Math.min(99, l.qty + qty); else if (qty > 0) cart.push({ name, note, qty });
  cart = cart.filter(x => x.qty > 0); ref = null;
}
const noteOf = e => { const up = e.up ? e.up.tag : '', s = e.out.map((x, i) => `${i ? 'sin' : 'Sin'} ${x}`).join(', '), o = e.other.trim(); return [up, s, o].filter(Boolean).join('. ').slice(0, NOTE_MAX).trim(); };
const editor = l => `<div class="ed"><p><b>¿Cómo lo quiere?</b></p>
  ${CATEGORY[l.name] === 'Tacos' ? `<div class="cats">${UPS.map(u => `<button type="button" data-eu="${u.name}" aria-pressed="${edit.up === u}">${u.tag} +${money(cost(u.name))}</button>`).join('')}</div>` : ''}
  ${WITHOUT[CATEGORY[l.name]] ? `<div class="cats">${WITHOUT[CATEGORY[l.name]].map(x => `<button type="button" data-wo="${x}" aria-pressed="${edit.out.includes(x)}">Sin ${x}</button>`).join('')}</div>` : ''}
  <label class="who">Otro cambio<input id="other" maxlength="50" autocomplete="off" placeholder="Bien dorado, salsa aparte" value="${esc(edit.other)}"></label>
  ${l.qty > 1 ? `<div class="how"><span>¿Para cuántos de los ${l.qty}?</span><span class="q"><button type="button" data-h="-1" aria-label="Uno menos">−</button><output>${edit.qty}</output><button type="button" data-h="1" aria-label="Uno más">+</button></span></div>` : ''}
  <button type="button" class="go" data-ok="1">Guardar cambio</button></div>`;
const list = items => fold(items).map(i => `${i.qty} ${esc(i.name)}${i.note ? ` (${esc(i.note)})` : ''}`).join(', ');
const sumOf = parts => parts.reduce((s, p) => s + p.total, 0);
const paidBox = parts => `<div class="was">${parts.map(p => `<p><b>Ya pagado ${money(p.total)}</b> <span>${PAY[p.pay] || ''}</span></p><small>${list(p.items)}</small>`).join('')}</div>`;
const tableOf = () => type === 'Mesa' ? table || '' : $('who').value.trim().slice(0, 24);
// La más nueva, igual que el servidor
const openOf = w => w && tickets.filter(t => t.source === 'Mesa' ? t.who === w : t.who.toLowerCase() === w.toLowerCase()).sort((a, b) => b.id - a.id)[0];
const changed = () => { const m = new Map(target.was.map(l => [lineKey(l), l.qty])); return cart.length !== m.size || cart.some(l => m.get(lineKey(l)) !== l.qty); };
function open(t) { // guarda aparte lo que estaba sin mandar
  stash ||= { cart, type, table, who: $('who').value }; target = t; cart = (t.was || []).map(l => ({ ...l })); edit = ref = null; view = 'pedir'; drawAll(); scrollTo(0, 0); $('h1p').focus({ preventScroll: true });
}
const openEdit = k => open({ kind: 'edit', id: k.id, rev: k.rev, who: k.who, paid: k.paid || [], price: Object.fromEntries(k.items.map(i => [i.name, i.price])), was: fold(k.items).map(({ name, note, qty }) => ({ name, note, qty })) });
const openAdd = a => { const k = tickets.find(t => t.parent === a.id); k ? openEdit(k) : open({ kind: 'add', id: a.id, who: a.who, paid: a.parts, price: {} }); };
function leave(to) { ({ cart, type, table } = stash); $('who').value = stash.who; target = stash = edit = ref = null; view = to; drawAll(); scrollTo(0, 0); }
function drawSame() { // las mesas y lo que ya tiene abierto la elegida
  const show = !target && type === 'Mesa', tabs = show ? TABLES.map(t => { const k = openOf(t); return `<button type="button" data-table="${t}" class="${k ? 'busy' : ''}" aria-pressed="${t === table}" aria-label="${t}${k ? ', cuenta abierta de ' + money(k.total) : ''}"><b>${t.slice(5)}</b><small>${k ? money(k.total) : 'Libre'}</small></button>`; }).join('') : '';
  $('tables').hidden = !show; if ($('tables').innerHTML !== tabs) { const on = document.activeElement?.dataset?.table; $('tables').innerHTML = tabs; if (on) document.querySelector(`[data-table="${on}"]`)?.focus({ preventScroll: true }); }
  const k = !target && openOf(tableOf()), mesa = type === 'Mesa';
  const html = k ? `<div class="acct"><p><b>${esc(k.who)} ${mesa ? 'tiene su cuenta abierta' : 'ya tiene un pedido en la parrilla'}</b><span>${mesa ? `Lo que mandes se suma aquí. Lleva ${money(k.total)}` : `N.º ${k.id}`}: ${list(k.items)}</span></p><button type="button" class="ghost" data-join="${k.id}">${mesa ? 'Cambiar lo que ya pidió' : 'Agregar a ese pedido'}</button></div>` : '';
  if ($('same').innerHTML !== html) $('same').innerHTML = html;
}
async function save() { // guarda el pedido cambiado o lo agregado a un ticket pagado
  const t = target, add = t.kind === 'add', diff = add ? cart.map(l => ({ ...l })) : [...t.was.map(l => ({ ...l, qty: -l.qty })), ...cart.map(l => ({ ...l }))];
  ref ||= crypto.randomUUID(); sending = true; drawOrder();
  try {
    const r = await (add ? call('POST', 'orders', { parent: t.id, items: unfold(cart), mins: +$('mins').value, ref }) : call('PUT', 'orders/' + t.id, { rev: t.rev, items: unfold(cart), ref }));
    sending = false; await load(); if (!me) return; leave('parrilla'); if (paid) showPaid();
    toast(add ? `Lo nuevo de ${t.who} ya está en la parrilla, falta cobrarlo` : r.back ? `${t.who} volvió a la parrilla con lo nuevo` : `Se cambió el pedido de ${t.who}`);
  } catch (err) {
    sending = false; if (err.status !== 409) { fail(err); if (me) drawOrder(); return; }
    // Alguien más lo cambió: se toma lo último y se vuelve a poner encima lo que faltaba guardar.
    await load(); if (!me) return;
    const k = tickets.find(x => add ? x.parent === t.id : x.id === t.id);
    if (!k) { leave('parrilla'); return toast(add ? err.message : `El pedido de ${t.who} ya se cobró o se canceló. Si ya se pagó, agrégale desde Pagados hoy.`); }
    openEdit(k); diff.forEach(l => put(l.name, l.note, l.qty)); drawOrder(); toast('Alguien más cambió ese pedido. Ya está actualizado: revísalo y guarda otra vez.');
  }
}
function drawOrder() {
  const add = target?.kind === 'add';
  $('h1p').textContent = !target ? 'Tomar pedido' : add ? 'Agregar a ticket pagado' : 'Cambiar pedido';
  $('type').hidden = !!target; $('wb').hidden = !!target || type === 'Mesa'; $('data').hidden = !!target && !add; $('acct').hidden = !target;
  $('acct').innerHTML = target ? `<p><b>${esc(target.who)}</b><span>${add ? 'Lo que agregues se cobra aparte.' : 'Agrega, quita o cambia productos y guarda. Es la misma cuenta.'}</span></p>${target.paid.length ? paidBox(target.paid) : ''}<button type="button" class="ghost" id="leave">Salir sin guardar</button>` : '';
  drawSame();
  $('type').innerHTML = seg([['Mesa', 'Mesa'], ['Para llevar', 'Para llevar'], ['WhatsApp', 'WhatsApp']], type, 't');
  $('wl').textContent = 'Nombre';
  $('cats').innerHTML = Object.keys(MENU).map(c => `<button type="button" data-c="${c}" aria-pressed="${c === cat}">${c}</button>`).join('');
  $('items').innerHTML = MENU[cat].map(([n, p, img]) => {
    const q = count(n), c = cost(n);
    const taco = cat === 'Tacos', on = taco && upg === n, price = c < p ? `<strong>${money(c)} promoción</strong>, antes ${money(p)}` : money(p), pic = img ? `<img src="img/${img}.jpg" alt="">` : '';
    const step = (qty, attrs, what) => `<span class="q">${qty ? `<button type="button" ${attrs} data-d="-1" aria-label="Quitar ${what}">−</button><output>${qty}</output>` : ''}<button type="button" class="plus" ${attrs} data-d="1" aria-label="Agregar ${what}">+</button></span>`;
    if (!taco) return `<div class="it">${pic}<div><b>${n}</b><small>${price}</small></div>${step(q, `data-i="${n}"`, n)}</div>`;
    const kind = tag => cart.reduce((s, l) => s + (l.name === n && (upOf(l)?.tag || '') === tag ? l.qty : 0), 0), some = UPS.filter(u => kind(u.tag)).map(u => `${kind(u.tag)} ${u.tag.toLowerCase()}`).join(', ');
    return `<div class="it ${on ? 'on' : ''}"><button type="button" class="tap" data-up="${n}" aria-expanded="${on}">${pic}<span><b>${n}</b><small>${price}</small><em>${some && !on ? some : on ? 'Cerrar mejoras' : 'Toca para mejorarlo'}</em></span></button>${on ? (q ? `<span class="q"><output>${q}</output></span>` : '') : step(q, `data-i="${n}"`, n)}</div>
    ${on ? `<div class="ups">${[{ tag: '' }, ...UPS].map(u => `<div><span><b>${u.tag || 'Sin mejora'}</b><small>${u.tag ? `${money(c + cost(u.name))}, son ${money(cost(u.name))} más` : money(c)}</small></span>${step(kind(u.tag), `data-un="${n}" data-tag="${u.tag}"`, `${n} ${u.tag || 'sin mejora'}`)}</div>`).join('')}</div>` : ''}`;
  }).join('');
  $('lines').innerHTML = cart.length ? `<h2>${add ? 'Se va a agregar' : target ? 'Así queda el pedido' : 'Repásalo con el cliente'}</h2>${cart.map((l, i) => `<div class="ln"><div><b>${l.qty} ${l.name}</b>${l.note ? `<strong class="no">${esc(l.note)}</strong>` : '<small>Con todo</small>'}</div>${target ? `<span class="q"><button type="button" data-l="${i}" data-d="-1" aria-label="Uno menos de ${l.name}">−</button><button type="button" class="plus" data-l="${i}" data-d="1" aria-label="Uno más de ${l.name}">+</button></span>` : ''}<button type="button" class="ghost" data-e="${i}" aria-expanded="${edit?.i === i}">${edit?.i === i ? 'Cerrar' : 'Cambiar'}</button></div>${edit?.i === i ? editor(l) : ''}`).join('')}` : '';
  const c = cart.reduce((a, l) => a + l.qty, 0), sum = cartSum();
  if (target) {
    const why = !c ? (add ? 'Agrega algo al ticket' : 'Para quitar todo, cancela el pedido') : !add && !changed() ? 'Todavía no cambias nada' : '';
    $('cart').innerHTML = `<button type="button" id="send" ${why || sending ? 'disabled' : ''}><span>${why || (add ? `Agregar a ${esc(target.who)} (${c})` : 'Guardar cambios')}</span><span>${c ? sum : ''}</span></button>`; return;
  }
  $('cart').innerHTML = `<button type="button" id="send" ${c && !sending ? '' : 'disabled'}><span>${c ? `${type === 'Mesa' && openOf(table) ? `Sumar a ${table}` : 'Mandar a la parrilla'} (${c})` : 'Agrega algo al pedido'}</span><span>${c ? sum : ''}</span></button>`;
}
$('pedir').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.t) { if (type !== b.dataset.t) $('who').value = ''; type = b.dataset.t; drawOrder(); document.querySelector(`[data-t="${type}"]`).focus(); }
  else if (b.dataset.c) { cat = b.dataset.c; drawOrder(); document.querySelector(`[data-c="${cat}"]`).focus(); }
  else if (b.dataset.up) { upg = upg === b.dataset.up ? null : b.dataset.up; drawOrder(); document.querySelector(`[data-up="${b.dataset.up}"]`).focus(); }
  else if (b.dataset.un) { const n = b.dataset.un, d = +b.dataset.d, tag = b.dataset.tag, is = l => l.name === n && (upOf(l)?.tag || '') === tag, l = cart.find(x => is(x) && x.note === tag) || cart.findLast(is); put(n, d > 0 ? tag : l.note, d); edit = null; drawOrder(); document.querySelector(`.plus[data-un="${n}"][data-tag="${tag}"]`).focus(); }
  else if (b.dataset.i) { const i = b.dataset.i, d = +b.dataset.d, l = cart.find(x => x.name === i && !x.note) || cart.findLast(x => x.name === i); put(i, d > 0 ? '' : l.note, d); edit = null; drawOrder(); document.querySelector(`.plus[data-i="${i}"]`).focus(); }
  else if (b.dataset.table) { table = b.dataset.table; drawOrder(); document.querySelector(`[data-table="${table}"]`).focus({ preventScroll: true }); }
  else if (b.id === 'leave') leave('parrilla');
  else if (b.dataset.join) { const k = tickets.find(t => t.id === +b.dataset.join), extra = cart; if (!k) return; cart = []; table = null; $('who').value = ''; openEdit(k); extra.forEach(l => put(l.name, l.note, l.qty)); drawOrder(); }
  else if (b.dataset.l) { const l = cart[+b.dataset.l], d = b.dataset.d; put(l.name, l.note, +d); edit = null; drawOrder(); (document.querySelector(`[data-l="${b.dataset.l}"][data-d="${d}"]`) || $('send')).focus({ preventScroll: true }); }
  else if (b.dataset.e) { const i = +b.dataset.e, l = cart[i]; if (edit?.i === i) edit = null; else { const all = WITHOUT[CATEGORY[l.name]] || [], up = upOf(l), rest = up ? l.note.slice(up.tag.length + 2) : l.note, parts = rest.split('. '), out = all.filter(x => new RegExp(`(^|, )sin ${x}(,|$)`, 'i').test(parts[0])); edit = { i, up, out, other: out.length ? parts.slice(1).join('. ') : rest, qty: l.note ? l.qty : 1 }; } drawOrder(); document.querySelector(`[data-e="${i}"]`).focus(); }
  else if (b.dataset.wo) { const x = b.dataset.wo; edit.out = edit.out.includes(x) ? edit.out.filter(y => y !== x) : [...edit.out, x]; drawOrder(); document.querySelector(`[data-wo="${x}"]`).focus(); }
  else if (b.dataset.eu) { const u = UPS.find(x => x.name === b.dataset.eu); edit.up = edit.up === u ? null : u; drawOrder(); document.querySelector(`[data-eu="${u.name}"]`).focus(); }
  else if (b.dataset.h) { edit.qty = Math.max(1, Math.min(cart[edit.i].qty, edit.qty + +b.dataset.h)); drawOrder(); document.querySelector(`[data-h="${b.dataset.h}"]`).focus(); }
  else if (b.dataset.ok) { const l = cart[edit.i], { name, note } = l, q = Math.min(edit.qty, l.qty), n = noteOf(edit); if (n !== note) { put(name, note, -q); put(name, n, q); } edit = null; drawOrder(); $('send').focus({ preventScroll: true }); }
  else if (b.id === 'send') {
    if (edit) { toast('Guarda o cierra el cambio antes de mandar.'); return; }
    if (target) return save();
    const who = tableOf(); if (!who) { toast(type === 'Mesa' ? 'Elige la mesa.' : 'Escribe el nombre.'); return type === 'Mesa' ? $('tables').firstElementChild.focus() : $('who').focus(); }
    ref ||= crypto.randomUUID(); sending = true; drawOrder(); // el mismo folio si hay que reintentar
    try { const r = await call('POST', 'orders', { who, source: type, items: unfold(cart), mins: +$('mins').value, ref }); cart = []; ref = table = null; $('who').value = ''; toast(r.joined ? `Se sumó a la cuenta de ${who}` : `${who} ya está en la parrilla`); await load(); }
    catch (err) { fail(err); }
    sending = false; if (me) { drawOrder(); drawTickets(); }
  }
};

$('pedir').addEventListener('input', e => { if (e.target.id === 'other') edit.other = e.target.value; if (e.target.id === 'who') drawSame(); });

/* Parrilla */
function drawTickets() {
  if ($('nb')) $('nb').textContent = tickets.length;
  const t = Date.now() + skew;
  $('when').innerHTML = `<b>${hour(t)}</b><span>${DEMO ? 'Muestra, datos de ejemplo' : esc(me.name)}</span>`;
  const html = tickets.map(k => {
    const ok = k.status === 'listo', late = t > k.due_at && !ok, isNew = known.size && !known.has(k.id + ':' + k.rev), { items, add: news, gone } = kitchen(k);
    return `<article class="tk ${ok ? 'ok' : ''} ${isNew ? 'new' : ''}"><h3>${esc(k.who)}</h3><div class="m"><span>N.º ${k.id} · ${k.parent ? 'agregado al ' + k.parent : esc(k.source)}</span><span class="${late ? 'late' : ''}">${late ? 'Atrasado' : 'Para las ' + hour(k.due_at)}</span></div>
    ${k.paid?.length ? paidBox(k.paid) : ''}${news.size || gone.length ? '<p class="upd">Pedido modificado</p>' : ''}
    <ul>${items.map(l => { const d = ok || k.done.includes(l.id), n = news.get(lineKey(l)); return `<li class="${l.note ? 'chg' : ''} ${n ? 'add' : ''}"><button type="button" data-n="${k.id}" data-x="${l.id}" aria-pressed="${d}"><b>${l.qty}</b><span>${esc(l.name)}${l.note ? `<strong>${esc(l.note)}</strong>` : ''}${n ? `<em>${n === l.qty ? 'Nuevo' : `${n} más`}</em>` : ''}</span>${l.note || n ? `<i>${d ? '✓ Revisado' : 'Revisar'}</i>` : ''}</button></li>`; }).join('')}${gone.map(({ name, note, qty }) => `<li class="gone"><b>Ya no va:</b> ${qty} ${esc(name)}${note ? ` (${esc(note)})` : ''}</li>`).join('')}</ul>
    ${k.paid?.length ? `<p class="due">Falta por pagar <b>${money(k.total)}</b></p>` : ''}
    ${ok && paying === k.id ? `<p class="how2">¿Cómo pagó ${money(k.total)}?</p><div class="pay">${Object.entries(PAY).map(([v, t]) => `<button type="button" class="act" data-n="${k.id}" data-pay="${v}">${t}</button>`).join('')}</div><button type="button" class="del" data-n="${k.id}" data-back="1">Regresar</button>` : `<button type="button" class="act" data-n="${k.id}">${ok ? 'Cobrar ' + money(k.total) : 'Marcar listo'}</button><button type="button" class="mod" data-n="${k.id}">Agregar o cambiar</button><button type="button" class="del" data-n="${k.id}">${k.paid?.length ? 'Cancelar lo agregado' : 'Cancelar pedido'}</button>`}</article>`;
  }).join('') || '<p class="empty">No hay pedidos pendientes. Manda uno desde Tomar pedido.</p>';
  tickets.forEach(k => known.add(k.id + ':' + k.rev)); known.add(0);
  if ($('tickets').innerHTML !== html) $('tickets').innerHTML = html;
  drawPaid();
}
/* Pagados hoy: para agregarle algo a un ticket ya cobrado */
function drawPaid() {
  $('pt').textContent = paid ? 'Ocultar pagados hoy' : 'Ver pagados hoy'; $('pt').setAttribute('aria-expanded', !!paid); $('paid').hidden = !paid;
  const html = (paid || []).map(a => {
    const k = tickets.find(t => t.parent === a.id);
    return `<article class="tk"><h3>${esc(a.who)}</h3><div class="m"><span>N.º ${a.id} · ${esc(a.source)}</span></div>${paidBox(a.parts)}${k ? `<div class="was owe"><p><b>Falta por pagar ${money(k.total)}</b></p><small>${list(k.items)}</small></div>` : `<p class="due">Todo pagado <b>${money(sumOf(a.parts))}</b></p>`}<button type="button" class="act" data-add="${a.id}">Agregar productos</button></article>`;
  }).join('') || '<p class="empty">Hoy todavía no hay tickets pagados.</p>';
  if ($('paid').innerHTML !== html) $('paid').innerHTML = html;
}
async function showPaid() { try { paid = (await call('GET', 'pagados')).paid; } catch (e) { fail(e); } if (me) drawPaid(); }
$('pt').onclick = () => { if (paid) { paid = null; drawPaid(); } else showPaid(); };
$('paid').onclick = e => { const a = paid?.find(x => x.id === +e.target.closest('[data-add]')?.dataset.add); if (a) openAdd(a); };
async function change(id, body, msg, back) {
  try { await call('PATCH', 'orders/' + id, body); if (msg) toast(msg, back && (() => change(id, { status: back }))); } catch (e) { fail(e); }
  if (!me) return; await load(); if (!me) return; drawTickets(); if (paid) showPaid();
}
$('tickets').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const k = tickets.find(t => t.id === +b.dataset.n); if (!k) return;
  if (b.dataset.x) { if (k.status === 'listo') return; const x = +b.dataset.x; change(k.id, { rev: k.rev, done: k.done.includes(x) ? k.done.filter(d => d !== x) : [...k.done, x] }); return; }
  if (b.classList.contains('act') && k.status !== 'listo' && kitchen(k).pending) return toast('Primero revisa y palomea lo marcado.');
  if (b.className === 'mod') return openEdit(k);
  if (b.dataset.back) { paying = 0; return drawTickets(); }
  if (k.status === 'listo' && b.className === 'act' && !b.dataset.pay) { paying = k.id; drawTickets(); document.querySelector('[data-pay]')?.focus(); return; }
  b.disabled = true;
  if (b.className === 'del') change(k.id, { status: 'cancelado', rev: k.rev }, `Se canceló ${k.who}`, 'pendiente');
  else if (k.status === 'listo') change(k.id, { status: 'cobrado', rev: k.rev, pay: b.dataset.pay }, `${money(k.total)} en ${PAY[b.dataset.pay].toLowerCase()}`, 'regresar');
  else change(k.id, { status: 'listo', rev: k.rev }, `${k.who} está listo`, 'pendiente');
};

/* Dueño */
$('sub').onclick = e => { const b = e.target.closest('button'); if (b) { sub = b.dataset.s; drawOwner(); } };
async function drawOwner() {
  $('sub').innerHTML = seg([['ventas', 'Ventas'], ['excel', 'Excel'], ['caja', 'Caja'], ['gastos', 'Gastos'], ['promos', 'Promociones'], ['horario', 'Horario'], ['ajustes', 'Ajustes']], sub, 's');
  const s = sub;
  try {
    const get = { excel: () => { cutA ||= period('mes', now.day)[0]; cutB ||= now.day; return call('GET', `export?from=${cutA}&to=${cutB}`); }, ventas: () => call('GET', `report?range=${range}&date=${date}`), caja: () => call('GET', 'cash?day=' + (cashDay || now.day)), gastos: () => call('GET', 'gastos?week=' + (spendWeek ||= weekOf(now.day))), promos: () => call('GET', 'promos'), horario: load, ajustes: async () => ({ ...await call('GET', 'costs'), ...await call('GET', 'users'), ...await call('GET', 'respaldo') }) };
    const data = await get[s]();
    if (s !== sub || !me) return;
    if (s === 'ventas') { rep = data; drawSales(); } else if (s === 'excel') { cutData = data; await drawCut(); } else if (s === 'caja') { box = data; drawCash(); } else if (s === 'gastos') { spend = data; drawSpend(); } else if (s === 'promos') drawPromos(data); else if (s === 'horario') drawHours(); else drawSettings(data);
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
  const top = r.top.filter(t => t[by] !== null).sort((a, b) => b[by] - a[by]).slice(0, 8), was = { qty: 'was', amount: 'wasAmount', profit: 'wasProfit' }[by], most = Math.max(1, top[0]?.[by] || 0), f = by === 'qty' ? n => one(n) : money;
  const last = period(range, now.day)[1];
  $('own').innerHTML = `
  <div class="ctl"><div class="seg" id="rg" role="group" aria-label="Periodo">${seg([['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']], range, 'r')}</div>
    <div class="step"><button type="button" data-m="-1" aria-label="Anterior">‹</button><span>${r.title}</span><button type="button" data-m="1" aria-label="Siguiente" ${r.to >= last ? 'disabled' : ''}>›</button></div></div>
  <div class="hero"><div><h1>${head}</h1><p class="say">${say}</p>
    <div class="three"><div><b>${money(r.sold)}</b><span>vendido</span></div><div><b>${money(r.target)}</b><span>meta</span></div><div><b>${money(Math.max(0, left))}</b><span>${r.live || left <= 0 ? 'falta' : 'faltó'}</span></div></div></div>
    ${r.target ? `<div><div class="tacos" role="img" aria-label="${one(full)} de 10 tacos llenos">${tacos}</div><p class="key">Cada taco son ${money(unit)}. Llena los 10 y llegas a la meta.</p></div>` : ''}</div>
  <div class="h2"><h2>${{ dia: 'A qué hora se vende', semana: 'Cómo va cada día', mes: 'Cómo va cada semana' }[r.range]}</h2></div>
  <div class="cols">${cols}</div>
  <p class="note">${goals ? `La línea punteada es la meta de cada ${r.range === 'semana' ? 'día' : 'semana'}. Verde: se llegó.` : best.value ? `La hora más fuerte: ${best.label}.` : 'Todavía no hay ventas.'}</p>
  <div class="stats"><div><b>${r.orders}</b><span>pedidos cobrados</span></div><div><b>${pct === null ? 'Sin datos' : pct === 0 ? 'Igual' : `${pct > 0 ? '▲' : '▼'} ${Math.abs(pct)}%`}</b><span>contra ${w[2]}${r.live && r.range !== 'dia' ? ', a estas fechas' : ''}</span></div>
    <div><b>${r.top.length && r.missing.length === r.top.length ? 'Falta el costo' : money(r.profit)}</b><span>${r.missing.length ? 'ganancia, solo de lo que ya tiene costo' : 'ganancia, antes de renta, sueldos y gastos'}</span></div></div>
  ${r.cancelled.n ? `<p class="warn">${r.cancelled.n === 1 ? 'Se canceló 1 pedido' : `Se cancelaron ${r.cancelled.n} pedidos`} por ${money(r.cancelled.total)}. Pregunta qué pasó.</p>` : ''}
  <div class="h2"><h2>${by === 'profit' ? 'Lo que más deja' : 'Lo más vendido'} ${r.live ? w[0] : w[1]}</h2><div class="seg sm" id="by" role="group" aria-label="Ordenar por">${seg([['qty', 'Por piezas'], ['amount', 'Por venta'], ['profit', 'Por ganancia']], by, 'b')}</div></div>
  <div class="two">${top.map((t, i) => { const d = t[by] - t[was]; return `<div class="b"><i>${i + 1}</i><span>${esc(t.name)}</span><b>${f(t[by])}</b><s style="width:${Math.max(0, t[by] / most * 100)}%"></s><small>${by === 'profit' && t.qty ? `Deja ${money(t.profit / t.qty)} por pieza. ` : ''}${!r.before ? '' : d === 0 ? 'Igual que antes' : `${d > 0 ? '▲' : '▼'} ${f(Math.abs(d))} ${d > 0 ? 'más' : 'menos'} que ${w[2]}`}</small></div>`; }).join('') || `<p class="note">${r.top.length ? 'Captura los costos en Ajustes para ver esto.' : 'Aún no hay ventas en estas fechas.'}</p>`}</div>
  ${by === 'profit' && r.missing.length && top.length ? `<p class="note">Falta el costo de: ${r.missing.map(esc).join(', ')}. Se captura en Ajustes.</p>` : ''}`;
}
$('own').onclick = async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.r) { range = b.dataset.r; date = now.day; drawOwner(); }
  else if (b.dataset.m) { date = move(range, date, +b.dataset.m); if (date > now.day) date = now.day; drawOwner(); }
  else if (b.dataset.cut) { [cutA, cutB] = b.dataset.cut.split('|'); drawOwner(); }
  else if (b.id === 'xls') download(b);
  else if (b.dataset.cd) { cashDay = addDays(box.day, +b.dataset.cd); drawOwner(); }
  else if (b.dataset.gw) { spendWeek = addDays(spend.week, +b.dataset.gw); gopen = null; drawOwner(); }
  else if (b.dataset.g) spendTap(b);
  else if (b.dataset.b) { by = b.dataset.b; drawSales(); }
  else if (b.dataset.end) { try { await call('PATCH', 'promos/' + b.dataset.end, {}); toast('La promoción terminó'); await load(); drawOwner(); drawOrder(); } catch (x) { fail(x); } }
  else if (b.dataset.hx) { b.disabled = true; try { await call('DELETE', 'especial/' + b.dataset.hx, {}); toast('Excepción quitada'); drawOwner(); } catch (x) { b.disabled = false; fail(x); } }
  else if (b.id === 'wipe') { b.hidden = true; $('wiping').hidden = false; $('wipeno').focus(); }
  else if (b.id === 'wipeno') { $('wiping').hidden = true; $('wipe').hidden = false; $('wipe').focus(); }
  else if (b.id === 'wipeok') { b.disabled = true; try { await call('DELETE', 'demo', { confirm: true }); await load(); drawAll(); toast('Lista para vender de verdad'); } catch (x) { b.disabled = false; $('wiping').querySelector('.err').textContent = x.message; } }
  else if (b.dataset.off) { try { await call('PATCH', 'users/' + b.dataset.off, { active: b.dataset.on === '1' }); drawOwner(); } catch (x) { fail(x); } }
  else if (b.dataset.pw) { $('pwf').hidden = false; $('pwf').dataset.id = b.dataset.pw; $('pwn').textContent = `Nueva contraseña para ${b.dataset.name}`; $('pw').focus(); }
};
$('own').onsubmit = async e => {
  e.preventDefault(); const f = e.target, err = f.querySelector('.err');
  try {
    if (f.id === 'cf') { const v = cashForm(); if (Object.values(v).some(x => x === null)) { err.textContent = 'Escribe las tres cantidades. Si no hubo, pon 0.'; return; } await call('PUT', 'cash', { day: box.day, ...v, note: $('cn').value }); toast('Corte guardado'); }
    if (f.id === 'bf') { const v = read($('bud').value); if (!v) { err.textContent = 'Escribe cuánto puedes gastar.'; return; } await call('PUT', 'gastos/presupuesto', { week: spend.week, amount: v }); toast('Presupuesto guardado'); }
    if (f.classList.contains('line')) {
      const l = lineOf(f), id = f.dataset.line; if (!l.qty || l.price === null) { err.textContent = !l.qty ? 'Escribe cuánto vas a comprar.' : 'Escribe cuánto cuesta.'; return; }
      await (id ? call('PATCH', 'gastos/' + id, l) : call('POST', 'gastos', { ...l, week: spend.week })); gopen = null; toast(id ? 'Cambio guardado' : `${l.name} ya está en la lista`);
    }
    if (f.classList.contains('payf')) { const v = read(f.elements.paid.value); if (v === null) { err.textContent = 'Escribe cuánto pagaste.'; return; } await call('PATCH', 'gastos/' + f.dataset.pay, { paid: v }); gopen = null; toast('Compra anotada'); }
    if (f.id === 'rf') { const raw = {}; for (const i of f.querySelectorAll('[data-raw]')) { const t = i.value.trim(); if (!t) continue; const v = read(t); if (!v || v > 5000) { err.textContent = `Revisa los gramos de ${i.dataset.raw}.`; i.focus(); return; } (raw[i.dataset.raw] ??= {})[i.dataset.k] = v; } await call('PUT', 'gastos/carne', { raw }); toast('Gramos guardados'); }
    if (f.id === 'kf') { const o = {}; for (const i of f.querySelectorAll('[data-k]')) { const v = i.value.trim() ? read(i.value) : null; if (i.value.trim() && v === null) { err.textContent = `Revisa el costo de ${i.dataset.k}.`; i.focus(); return; } o[i.dataset.k] = v; } await call('PUT', 'costs', { costs: o }); toast('Costos guardados'); }
    if (f.id === 'gf') { const v = +$('goal').value.replace(/\D/g, ''); await call('PUT', 'goal', { goal: v }); toast('Meta guardada'); }
    if (f.id === 'pf') { await call('POST', 'promos', { name: $('pn').value, product: $('pp').value, price: +$('pc').value, start: $('ps').value, end: $('pe').value, dows: [...f.querySelectorAll('.dw input:checked')].map(i => +i.value) }); toast('Promoción guardada'); await load(); drawOrder(); }
    if (f.id === 'xf') { await call('POST', 'especial', specialForm()); toast('Excepción guardada'); }
    if (f.id === 'hf') { await call('PUT', 'horario', { week: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [d, f.querySelector(`[data-hd="${d}"]`).checked ? [$(`h${d}a`).value, clockOut($(`h${d}b`).value, true)] : null])) }); toast('Horario guardado'); }
    if (f.id === 'uf') { await call('POST', 'users', { name: $('un').value, username: $('uu').value, pass: $('uw').value, role: $('ur').value }); toast('Usuario creado'); }
    if (f.id === 'pwf') { await call('PATCH', 'users/' + f.dataset.id, { pass: $('pw').value }); toast('Contraseña cambiada'); }
    drawOwner();
  } catch (x) { if (err && x.status === 400 || x.status === 409) err ? err.textContent = x.message : toast(x.message); else fail(x); }
};
$('own').addEventListener('change', e => { if (e.target.id !== 'xa' && e.target.id !== 'xb') return; const a = $('xa').value, b = $('xb').value, bad = !a || !b ? 'Elige las dos fechas.' : a > b ? 'La primera fecha debe ir antes que la segunda.' : b > now.day ? 'La fecha final no puede pasar de hoy.' : daysIn(a, b) > 366 ? 'El corte puede llevar hasta un año.' : ''; $('xe').textContent = bad; $('xls').disabled = !!bad; if (!bad) { cutA = a; cutB = b; drawOwner(); } });
$('own').addEventListener('change', e => { const d = e.target.dataset.hd; if (d) { const r = e.target.closest('.hr'); r.querySelector('.hs').hidden = !e.target.checked; r.querySelector('.no2').hidden = e.target.checked; } });
$('own').addEventListener('input', e => { if (e.target.form?.id === 'xf') { if (e.target.id === 'ha' && $('hb').value < e.target.value) $('hb').value = e.target.value; specialHint(); } if (e.target.form?.classList.contains('line')) lineHint(e.target.form); if (e.target.form?.id === 'cf') cashSum(); if (e.target.form?.id === 'pf') promoHint(); });

/* Excel con el corte de una fecha a otra */
async function drawCut() {
  const { summary } = await import('./excel.js'), d = cutData; if (sub !== 'excel' || !d) return;
  const s = summary(d), t = now.day, w = period('semana', t)[0], m = period('mes', t)[0], pm = period('mes', addDays(m, -1)), on = document.activeElement?.id;
  const quick = [['Hoy', t, t], ['Esta semana', w, t], ['Semana pasada', addDays(w, -7), addDays(w, -1)], ['Este mes', m, t], ['Mes pasado', ...pm], ['Últimos 3 meses', addDays(t, -89), t]];
  $('own').innerHTML = `<h1>Tus cuentas en Excel</h1><p class="note">Elige de qué fecha a qué fecha y descarga el reporte.</p>
  <div class="cats" style="margin-top:18px">${quick.map(([n, a, b]) => `<button type="button" data-cut="${a}|${b}" aria-pressed="${a === cutA && b === cutB}">${n}</button>`).join('')}</div>
  <div class="cut"><label>Desde<input type="date" id="xa" value="${cutA}" max="${t}"></label><label>Hasta<input type="date" id="xb" value="${cutB}" max="${t}"></label></div><p class="err" id="xe" role="alert"></p>
  <div class="sheet"><div class="sh"><img src="img/logo.png" alt="" width="116" height="35"><div><b>Reporte de ventas</b><span>${rangeText(d.from, d.to)}</span></div></div>
    <div class="three"><div><b>${money(s.sold)}</b><span>venta</span></div><div><b>${s.orders && s.missing.length === s.products.length ? 'Falta costo' : money(s.profit)}</b><span>ganancia</span></div><div><b>${s.orders.toLocaleString('es-MX')}</b><span>pedidos</span></div></div>
    <button type="button" class="go" id="xls" ${s.orders ? '' : 'disabled'}>${s.orders ? 'Descargar Excel' : 'No hay ventas en estas fechas'}</button></div>
  <h2>Qué trae el archivo</h2><ul class="has">${['Resumen con gráficas', 'Ventas y meta de cada día', 'Horas y días más fuertes', 'Costo y ganancia por producto', 'Venta de cada mesa', 'Mejoras de cada taco', 'Cortes de caja', 'Promociones', 'Hoja para restar tus gastos', 'Cada pedido con su detalle'].map(x => `<li>${x}</li>`).join('')}</ul>
  <p class="note">Solo cuenta pedidos cobrados. La ganancia usa los costos que están en Ajustes${s.missing.length ? `; falta el de ${s.missing.length === 1 ? '1 producto' : s.missing.length + ' productos'}` : ''}.</p>`;
  if (on === 'xa' || on === 'xb') $(on).focus();
}
async function download(b) {
  const d = cutData, was = b.textContent; b.disabled = true; b.textContent = 'Preparando tu Excel…';
  try {
    const { report, fileName } = await import('./excel.js'), orders = []; let after = 0;
    do { const p = await call('GET', `rows?from=${d.from}&to=${d.to}&after=${after}`); orders.push(...p.orders); after = p.next; } while (after);
    const logo = new Uint8Array(await (await fetch('img/logo.png')).arrayBuffer()), file = await report(d, orders, logo).build();
    const url = URL.createObjectURL(new Blob([file], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })), a = document.createElement('a');
    a.href = url; a.download = fileName(d); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 6e4); toast('Tu Excel está listo en Descargas');
  } catch (e) { e.status || e.offline ? fail(e) : (console.error(e), toast('No se pudo crear el archivo. Intenta otra vez.')); }
  b.disabled = false; b.textContent = was;
}

/* Corte de caja */
const cashForm = () => ({ opening: read($('co').value), spent: read($('cs').value), counted: read($('cc').value) });
const verdictOf = d => Math.abs(d) < .005 ? ['Cuadra', 'ok'] : d < 0 ? [`Faltan ${cents(-d)}`, 'bad'] : [`Sobran ${cents(d)}`, 'mid'];
function cashSum() {
  const v = cashForm(), must = (v.opening || 0) + (box.sales.efectivo || 0) - (v.spent || 0);
  $('must').textContent = cents(must);
  const [t, c] = v.counted === null ? ['Cuenta el efectivo', ''] : verdictOf(Math.round((v.counted - must) * 100) / 100);
  $('cv').textContent = t; $('cv').className = 'cv ' + c;
}
function drawCash() {
  const b = box, c = b.close, val = (x, y) => c ? c[x] : y, old = b.day < addDays(now.day, -7), all = Object.values(b.sales).reduce((x, y) => x + y, 0);
  $('own').innerHTML = `<div class="ctl"><h1>¿Cuadra la caja?</h1><div class="step"><button type="button" data-cd="-1" aria-label="Día anterior">‹</button><span>${b.day === now.day ? 'Hoy, ' : ''}${shortDay(b.day)}</span><button type="button" data-cd="1" aria-label="Día siguiente" ${b.day >= now.day ? 'disabled' : ''}>›</button></div></div>
  <div class="two"><form class="cash" id="cf">
    <label><span>Con lo que se abrió</span><input id="co" inputmode="decimal" maxlength="12" value="${val('opening', b.opening)}"></label>
    <div><span>Más ventas en efectivo</span><b>${cents(b.sales.efectivo || 0)}</b></div>
    <label><span>Menos lo que salió de la caja</span><input id="cs" inputmode="decimal" maxlength="12" value="${val('spent', 0)}"></label>
    <div class="must"><span>Debe haber</span><b id="must"></b></div>
    <label><span>¿Cuánto contaste?</span><input id="cc" inputmode="decimal" maxlength="12" value="${val('counted', '')}"></label>
    <p id="cv" class="cv" role="status"></p>
    <label class="wide"><span>Nota, si algo no cuadra</span><input id="cn" maxlength="120" value="${esc(val('note', ''))}"></label>
    <p class="err" role="alert"></p>${old ? '<p class="note">Este corte ya no se puede cambiar.</p>' : `<button class="go">${c ? 'Corregir corte' : 'Guardar corte'}</button>`}</form>
  <div><h2>Cómo pagaron</h2>
    ${[...Object.entries(PAY), ...(b.sales.otro ? [['otro', 'Sin registrar']] : [])].map(([k, t]) => `<div class="b nb"><span>${t}</span><b>${money(b.sales[k] || 0)}</b><s style="width:${all ? (b.sales[k] || 0) / all * 100 : 0}%"></s><small>${{ tarjeta: 'Debe ser igual al cierre de tu terminal.', transferencia: 'Revísalo en tu banco.' }[k] || ''}</small></div>`).join('')}
    <h2>Últimos cortes</h2>${b.history.map(h => { const [t, k] = verdictOf(Math.round(h.diff * 100) / 100); return `<div class="hist"><span>${shortDay(h.day)}</span><b class="${k}">${k === 'ok' ? '✓ ' : ''}${t}</b></div>`; }).join('') || '<p class="note">Aquí aparecerán los cortes que guardes.</p>'}</div></div>`;
  cashSum();
}

/* Promociones */
const DOW = [[1, 'Lun'], [2, 'Mar'], [3, 'Mié'], [4, 'Jue'], [5, 'Vie'], [6, 'Sáb'], [0, 'Dom']];
let costNow = {};
const promoHint = () => { const n = $('pp').value, p = +$('pc').value, c = costNow[n]; $('ph').textContent = !p ? '' : c == null ? 'Captura su costo en Ajustes para saber cuánto deja.' : p > c ? `Deja ${cents(p - c)} por pieza. Hoy deja ${cents(PRICE[n] - c)}.` : `Ojo: cuesta ${cents(c)}, a ese precio se pierde dinero.`; };
/* Gastos */
function drawSpend() {
  $('own').innerHTML = spendHtml(spend, gopen, { esc, cents, now, isLast: w => w >= addDays(weekOf(now.day), 28) });
  for (const f of $('own').querySelectorAll('form.line')) lineHint(f);
}
function lineOf(f) {
  const v = n => f.elements[n].value.trim(), unit = v('unit'); return { grp: v('grp') === '+' ? v('ng') : v('grp'), name: v('name'), unit, qty: unit === 'total' ? 1 : read(v('qty')), price: read(v('price')) };
}
function lineHint(f) { // cambia las preguntas según cómo se compra y enseña la cuenta
  const l = lineOf(f), [, many, price] = HOWTO[l.unit], sum = l.qty && l.price !== null ? l.qty * l.price : 0;
  f.querySelector('.newg').hidden = f.elements.grp.value !== '+'; f.querySelector('.many').hidden = l.unit === 'total'; f.querySelector('.many span').textContent = many; f.querySelector('.pl').textContent = price;
  f.querySelector('.sum').textContent = sum && l.unit !== 'total' ? `Son ${cents(sum)} en total.` : '';
}
async function spendDo(m, path, body, msg, back) {
  const week = spend.week; try { await call(m, path, body); gopen = null; toast(msg, back); } catch (x) { fail(x); }
  if (me && sub === 'gastos' && spendWeek === week) await drawOwner();
}
async function spendTap(b) {
  const k = b.dataset.g, l = spend.lines.find(x => x.id === +(b.dataset.id || gopen?.id));
  if (k === 'close') { gopen = null; drawSpend(); }
  else if (k === 'copy') { b.disabled = true; await spendDo('POST', 'gastos/copiar', { week: spend.week }, 'Lista copiada'); }
  else if (k === 'add') { const old = spend.prev.find(x => x.name === b.dataset.m && x.unit === 'kg'); gopen = { kind: 'new', line: { grp: 'Carnes', name: b.dataset.m, unit: 'kg', qty: spend.need[b.dataset.m].kg, price: old?.price } }; drawSpend(); $('addh').scrollIntoView({ block: 'start' }); $('addh').nextElementSibling.nextElementSibling.elements.price.focus({ preventScroll: true }); }
  else if (!l) return;
  else if (k === 'pay' || k === 'edit') { gopen = { kind: k, id: l.id }; drawSpend(); const f = $('own').querySelector(k === 'pay' ? 'form.payf' : `form[data-line="${l.id}"]`); (f.elements.paid || f.elements.qty).focus(); }
  else if (k === 'unpay') { b.disabled = true; await spendDo('PATCH', 'gastos/' + l.id, { paid: null }, `${l.name} sigue pendiente`); }
  else if (k === 'kg') { b.disabled = true; await spendDo('PATCH', 'gastos/' + l.id, { ...l, paid: undefined, qty: spend.need[l.name].kg }, `${l.name}: ${spend.need[l.name].kg} kg`); }
  else if (k === 'drop') {
    b.disabled = true; const { grp, name, unit, qty, price, paid } = l, week = spend.week;
    await spendDo('DELETE', 'gastos/' + l.id, {}, `Se quitó ${name}`, async () => { try { await call('POST', 'gastos', { week, grp, name, unit, qty, price, paid }); if (sub === 'gastos') drawOwner(); } catch (x) { fail(x); } });
  }
}
function drawPromos({ promos: list, costs }) {
  costNow = costs;
  const bars = (a, b, f) => { const m = Math.max(a, b, .01); return `<div class="pair"><span>Antes</span><div><s style="width:calc((100% - 5em) * ${(a / m).toFixed(3)})"></s>${f(a)}</div><span>Con promo</span><div class="y"><s style="width:calc((100% - 5em) * ${(b / m).toFixed(3)})"></s>${f(b)}</div></div>`; };
  const verdict = ({ before: a, during: b }) => {
    if (!b.days) return 'Todavía no hay un día completo con la promoción.';
    if (!a.days) return 'No hay ventas anteriores para comparar.';
    const p = Math.round((b.qty / (a.qty || 1) - 1) * 100), t = Math.round(b.total - a.total), g = a.profit === null ? null : Math.round(b.profit - a.profit);
    return `${!a.qty ? 'Se empezó a vender' : p > 0 ? `Se vende ${p}% más` : p < 0 ? `Se vende ${-p}% menos` : 'Se vende igual'}, y el día completo vende ${t === 0 ? 'lo mismo' : `${money(Math.abs(t))} ${t > 0 ? 'más' : 'menos'}`}.${g === null ? '' : g === 0 ? ' El producto deja la misma ganancia.' : ` El producto deja ${money(Math.abs(g))} ${g > 0 ? 'más' : 'menos'} de ganancia al día.`}`;
  };
  $('own').innerHTML = `<h1>¿Funcionó la promo?</h1><p class="note" style="margin-bottom:18px">Se compara con los mismos días de las 4 semanas anteriores. La ganancia usa los costos que capturaste en Ajustes.</p>
  ${list.map(p => { const i = p.impact, on = p.end >= now.day; return `<article class="promo"><div class="h2" style="margin:0"><h2>${esc(p.name)}</h2>${on ? `<button type="button" class="ghost" data-end="${p.id}">Terminar</button>` : '<span class="note">Terminada</span>'}</div>
    <p class="note">${esc(p.product)} a ${money(p.price)}, antes ${money(PRICE[p.product])}. ${DOW.filter(([d]) => p.dows.includes(d)).map(x => x[1]).join(', ')}, del ${shortDay(p.start)} al ${shortDay(p.end)}.</p>
    <p class="ver">${verdict(i)}</p>
    ${i.during.days && i.before.days ? `<div class="cmp"><div><h3>Piezas por día</h3>${bars(i.before.qty, i.during.qty, one)}</div><div>${i.before.profit === null ? `<h3>Venta del producto por día</h3>${bars(i.before.amount, i.during.amount, money)}` : `<h3>Ganancia del producto por día</h3>${bars(Math.max(0, i.before.profit), Math.max(0, i.during.profit), money)}`}</div><div><h3>Venta total del día</h3>${bars(i.before.total, i.during.total, money)}</div></div><p class="note">${i.during.days} día${i.during.days > 1 ? 's' : ''} con promo contra ${i.before.days} sin promo.${i.during.days < 3 ? ' Son pocos días; espera más antes de decidir.' : ''}</p>` : ''}</article>`; }).join('') || '<p class="empty">Aún no hay promociones. Crea la primera aquí abajo.</p>'}
  <h2>Nueva promoción</h2>
  <form class="box" id="pf"><label>Nombre<input id="pn" maxlength="40" placeholder="Martes de pastor" required></label>
    <label>Producto<select id="pp">${Object.entries(MENU).map(([c, l]) => `<optgroup label="${c}">${l.map(([n, p]) => `<option value="${n}">${n}, ${money(p)}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <label>Precio de promoción<input id="pc" type="number" inputmode="numeric" min="1" step="1" required></label>
    <label>Empieza<input id="ps" type="date" value="${now.day}" required></label><label>Termina<input id="pe" type="date" value="${addDays(now.day, 27)}" required></label>
    <fieldset class="dw"><legend>Días</legend>${DOW.map(([d, n]) => `<label><input type="checkbox" value="${d}" aria-label="${n}"><span>${n}</span></label>`).join('')}</fieldset>
    <p class="note" id="ph" role="status"></p><p class="err" role="alert"></p><button class="go">Guardar promoción</button></form>`;
}

/* Horario y días de excepción */
const clockIn = t => t === '24:00' ? '00:00' : t, clockOut = (t, end) => end && t === '00:00' ? '24:00' : t;
const specialForm = () => ({ kind: $('hk').value, from: $('ha').value, to: $('hb').value || $('ha').value, open: $('ho').value, close: clockOut($('hc').value, true), msg: $('hm').value.trim() });
function specialHint() {
  const s = specialForm(); for (const i of ['hol', 'hcl']) $(i).hidden = s.kind !== 'especial'; $('hm').required = s.kind === 'aviso';
  if (!s.from || s.to < s.from || s.kind === 'especial' && !($('ho').value && $('hc').value)) { $('hp').hidden = true; return; }
  const { title, msg } = noticeOf(s, ''); $('hp').hidden = !title && !msg; $('hp').innerHTML = `<small>Así lo verán en la página</small>${title ? `<b>${esc(title)}</b>` : ''}${msg ? `<span>${esc(msg)}</span>` : ''}`;
}
function drawHours() {
  const { week, special } = getSchedule(), next = special.filter(s => s.to >= now.day).sort((a, b) => a.from < b.from ? -1 : 1);
  $('own').innerHTML = `<h1>Horario</h1><p class="note">Lo que guardes aquí se actualiza en tu página en un par de minutos. En Google Maps se cambia aparte.</p>
  <h2>Días de excepción</h2><p class="note">Para un cumpleaños, vacaciones o un día con otro horario. El aviso de que no abres sale en la página desde ${AHEAD} días antes, y ese día no cuenta para la meta.</p>
  <div style="margin-top:14px">${next.map(s => `<div class="usr"><div><b>${esc(rangeOf(s))}</b><small>${s.kind === 'especial' ? `Abres de ${timeText(s.open)} a ${timeText(s.close)}` : { cerrado: 'No abres', aviso: 'Horario normal, con mensaje' }[s.kind]}${s.msg ? `. “${esc(s.msg)}”` : ''}</small></div><button type="button" class="ghost" data-hx="${s.id}" aria-label="Quitar: ${esc(rangeOf(s))}">Quitar</button></div>`).join('') || '<p class="empty">No hay excepciones próximas.</p>'}</div>
  <form class="box" id="xf"><label>¿Qué pasa ese día?<select id="hk">${Object.entries(KINDS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
    <label>Desde<input type="date" id="ha" min="${now.day}" required></label><label>Hasta<input type="date" id="hb" min="${now.day}"></label>
    <label id="hol" hidden>Abres<input type="time" id="ho"></label><label id="hcl" hidden>Cierras<input type="time" id="hc"></label>
    <label class="full">Mensaje para tus clientes, si quieres<input id="hm" maxlength="${MSG_MAX}" autocomplete="off" placeholder="Hoy festejamos un cumpleaños. Los esperamos mañana."></label>
    <p class="seen full" id="hp" hidden></p><p class="err" role="alert"></p><button class="go">Guardar excepción</button></form>
  <h2>Horario de cada semana</h2>
  <form id="hf">${[1, 2, 3, 4, 5, 6, 0].map(d => { const h = week[d], ref = h || Object.values(week).find(Boolean); return `<fieldset class="hr"><legend class="vh">${DAYS[d]}</legend><label class="on"><input type="checkbox" data-hd="${d}" ${h ? 'checked' : ''}><span>${DAYS[d]}</span></label><span class="hs" ${h ? '' : 'hidden'}><input type="time" id="h${d}a" value="${clockIn(ref[0])}" aria-label="${DAYS[d]}, abre"> a <input type="time" id="h${d}b" value="${clockIn(ref[1])}" aria-label="${DAYS[d]}, cierra"></span><span class="no2" ${h ? 'hidden' : ''}>Cerrado</span></fieldset>`; }).join('')}
  <p class="err" role="alert"></p><button class="go">Guardar horario</button></form>`;
  specialHint();
}

/* Ajustes */
function drawSettings({ users: list, costs, goal, demo, backup }) {
  $('own').innerHTML = `<h1>Ajustes</h1>
  <h2>Meta de la semana</h2><form class="box" id="gf"><label>Pesos por semana<input id="goal" inputmode="numeric" maxlength="9" value="${goal.toLocaleString('es-MX')}" required></label><p class="err" role="alert"></p><button class="go">Guardar meta</button></form>
  <h2>Cuánto cuesta preparar cada producto</h2><p class="note">Suma carne, tortilla, verdura y empaque. Deja vacío lo que no sepas.</p>
  <form id="kf">${Object.entries(MENU).map(([c, l]) => `<details ${c === 'Tacos' ? 'open' : ''}><summary>${c} (${l.filter(([n]) => costs[n] != null).length} de ${l.length})</summary><div class="kost">${l.map(([n, p]) => `<label><span>${n}<small>Se vende en ${money(p)}</small></span><input data-k="${n}" inputmode="decimal" maxlength="8" value="${costs[n] ?? ''}"></label>`).join('')}</div></details>`).join('')}<p class="err" role="alert"></p><button class="go">Guardar costos</button></form>
  <h2>Quién puede entrar</h2><p class="note">El equipo ve Tomar pedido y Parrilla. El dueño ve todo.</p><div style="margin-top:16px">
  ${list.map(u => `<div class="usr ${u.active ? '' : 'off'}"><div><b>${esc(u.name)}</b><small>${esc(u.username)} · ${u.role === 'dueno' ? 'Dueño' : 'Equipo'}${u.active ? '' : ' · Sin acceso'}</small></div><button type="button" class="ghost" data-pw="${u.id}" data-name="${esc(u.name)}">Cambiar contraseña</button>${u.me ? '' : `<button type="button" class="ghost" data-off="${u.id}" data-on="${u.active ? 0 : 1}">${u.active ? 'Quitar acceso' : 'Dar acceso'}</button>`}</div>`).join('')}</div>
  <form class="box" id="pwf" hidden><div class="pw"><label><span id="pwn"></span><input id="pw" type="password" minlength="10" maxlength="100" autocomplete="new-password" required></label><button type="button" class="eye" data-show="pw" aria-pressed="false" aria-label="Mostrar contraseña">Mostrar</button></div><p class="err" role="alert"></p><button class="go">Guardar contraseña</button></form>
  <h2>Nuevo usuario</h2>
  <form class="box" id="uf"><label>Nombre<input id="un" maxlength="40" autocomplete="off" required></label><label>Usuario<input id="uu" maxlength="30" autocapitalize="none" autocomplete="off" required></label>
    <div class="pw"><label>Contraseña, 10 letras o más<input id="uw" type="password" minlength="10" maxlength="100" autocomplete="new-password" required></label><button type="button" class="eye" data-show="uw" aria-pressed="false" aria-label="Mostrar contraseña">Mostrar</button></div>
    <label>Acceso<select id="ur"><option value="equipo">Equipo: pedidos y parrilla</option><option value="dueno">Dueño: todo</option></select></label><p class="err" role="alert"></p><button class="go">Crear usuario</button></form>
  <h2>Respaldo de tus datos</h2><p class="note">Cada lunes en la madrugada se guarda una copia privada de pedidos, cortes, gastos, costos y usuarios. ${backup ? `Última copia: ${shortDay(backup.day)}, con ${backup.orders.toLocaleString('es-MX')} pedidos.` : 'Todavía no hay copias.'}</p>${backup?.late ? '<p class="err" role="alert">La copia de esta semana no se hizo. Avisa a quien instaló la comanda.</p>' : ''}
  ${demo ? `<h2>Empezar con ventas reales</h2><p class="note">Ahora ves ventas de ejemplo. Bórralas antes de vender de verdad, para que no se mezclen.</p>
  <button type="button" class="ghost" id="wipe" style="margin-top:14px">Borrar datos de ejemplo</button>
  <div class="wipe" id="wiping" hidden><p><b>¿Borrar todo y empezar en cero?</b></p><p>Se borran todos los pedidos, cortes, gastos y promociones${demo.own ? `, también ${demo.own === 1 ? 'el pedido que capturaron' : `los ${demo.own} pedidos que capturaron`} ustedes` : ''}. Se quedan los usuarios, la meta y los costos que ya corrigieron. No se puede deshacer.</p>
  <p class="err" role="alert"></p><div class="row"><button type="button" class="act" id="wipeok">Sí, borrar y empezar</button><button type="button" class="ghost" id="wipeno">No, regresar</button></div></div>` : ''}`;
}

/* Al día con los demás dispositivos */
let tick = 0;
setInterval(async () => {
  if (!me || document.hidden || sending) return;
  await load(); if (!me) return; drawTickets(); drawSame(); if (paid && view === 'parrilla') showPaid();
  if (++tick % 12 === 0 && view === 'dueno' && sub === 'ventas') drawOwner();
}, 5000);
if (!DEMO) start().catch(() => {});
