import { PRICE, PAY, NOTE_MAX, TABLES, amend, cover, join, kitchen, isDay, addDays, daysIn, before, period, previous, priceOn, report, impact } from '../public/core.js';
import { setHours, getSchedule, changeWeek, publicHours, wrongWeek, wrongSpecial } from '../public/horario.js';
import { gastos } from './gastos.js';
import { fillDemo, demoInfo, clearDemo } from './demo.js';
import { weeklyBackup, lastBackup, LATE } from './respaldo.js';

const HOURS = 12, TRIES = 5, LOCK_MIN = 15, ITER = 100000; // 100,000 es el máximo que permite Cloudflare Workers
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra } });
class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const need = (ok, msg, status = 400) => { if (!ok) throw new Fail(status, msg); };
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const rnd = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
async function hashPass(pass, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ITER }, k, 256));
}
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length); return d === 0; };
export function clock(ms = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: +p.hour + +p.minute / 60, ms };
}
const cookie = (v, age) => `__Host-xuxos=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
const text = (v, max, msg) => { need(typeof v === 'string' && v.trim() && v.trim().length <= max, msg); return v.trim(); };
const amount = (v, max, msg) => { need(typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max, msg); return Math.round(v * 100) / 100; };
const goodPass = p => need(typeof p === 'string' && p.length >= 10 && p.length <= 100, 'La contraseña debe tener al menos 10 caracteres.');
const goodUser = u => { u = text(u, 30, 'Escribe un usuario.').toLowerCase(); need(/^[a-z0-9._-]{3,30}$/.test(u), 'El usuario lleva de 3 a 30 letras sin acento, números, punto o guion.'); return u; };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { return await api(req, env.DB, env, url); }
    catch (e) {
      if (e instanceof Fail) return json({ error: e.message }, e.status);
      console.error(e); return json({ error: 'Algo falló. Intenta otra vez.' }, 500);
    }
  },
  async scheduled(_, env) { await weeklyBackup(env.DB, env.RESPALDO, clock()); }
};

async function api(req, db, env, url) {
  const path = url.pathname.slice(5), m = req.method, now = clock();
  let body = {};
  if (m !== 'GET') {
    need(req.headers.get('Origin') === url.origin, 'Solicitud no permitida.', 403);
    need((req.headers.get('Content-Type') || '').startsWith('application/json'), 'Solicitud no válida.', 415);
    const raw = await req.text(); need(raw.length < 20000, 'Solicitud demasiado grande.', 413);
    try { body = JSON.parse(raw); } catch { throw new Fail(400, 'Solicitud no válida.'); }
    need(body && typeof body === 'object' && !Array.isArray(body), 'Solicitud no válida.');
  }
  if (m === 'GET' && path === 'horario') { await loadHours(db); return json(publicHours(now.day), 200, { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=60' }); } // sin cuenta: lo leen las páginas
  if (m === 'POST' && path === 'login') return login(req, db, body, now);
  if (m === 'POST' && path === 'setup') return setup(db, env, body, now);

  const token = (req.headers.get('Cookie') || '').match(/(?:^|;\s*)__Host-xuxos=([a-f0-9]{64})/)?.[1];
  const me = token && await db.prepare('SELECT u.id, u.username, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ? AND u.active = 1').bind(await sha(token), now.ms).first();
  need(me, 'Inicia sesión.', 401);
  if (m === 'POST' && path === 'logout') { await db.prepare('DELETE FROM sessions WHERE token = ?').bind(await sha(token)).run(); return json({ ok: 1 }, 200, { 'Set-Cookie': cookie('', 0) }); }

  await loadHours(db);
  // Equipo y dueño
  if (m === 'GET' && path === 'state') return json({ demo: await fillDemo(db, now), hours: getSchedule(), me: { name: me.name, role: me.role }, now, promos: await promosOn(db, now.day), tickets: await tickets(db) });
  if (m === 'POST' && path === 'orders') return newOrder(db, body, me, now);
  let id = path.match(/^orders\/(\d+)$/)?.[1];
  if (m === 'PATCH' && id) return changeOrder(db, +id, body, me, now);
  if (m === 'PUT' && id) return editOrder(db, +id, body, now);
  if (m === 'GET' && path === 'pagados') return json({ paid: await paidToday(db, now.day) });

  // Solo dueño
  need(me.role === 'dueno', 'Esta parte es solo para el dueño.', 403);
  if (m === 'GET' && path === 'report') return getReport(db, url, now);
  if (m === 'GET' && path === 'export') return getExport(db, url, now, me);
  if (m === 'GET' && path === 'rows') return getRows(db, url, now);
  if (m === 'PUT' && path === 'goal') {
    need(Number.isInteger(body.goal) && body.goal >= 100 && body.goal <= 9999999, 'Escribe una meta válida.');
    await db.prepare("INSERT INTO settings (key, value) VALUES ('goal', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1").bind(String(body.goal)).run(); return json({ ok: 1 });
  }
  if (m === 'PUT' && path === 'horario') {
    const bad = wrongWeek(body.week); need(!bad, bad);
    await save(db, 'hours', changeWeek(Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [d, body.week[d]])), now.day)); return json({ ok: 1 });
  }
  if (m === 'POST' && path === 'especial') {
    const { from, to, kind, open, close } = body, s = { id: now.ms, from, to, kind, msg: typeof body.msg === 'string' ? body.msg.trim() : body.msg, ...(kind === 'especial' ? { open, close } : {}) }, bad = wrongSpecial(s, now.day, isDay); need(!bad, bad);
    const list = getSchedule().special; need(list.filter(x => x.to >= now.day).length < 30, 'Ya hay muchas excepciones. Quita alguna.');
    await save(db, 'special', [...list, s].slice(-200)); return json({ ok: 1 }, 201); // las pasadas se quedan para que las cuentas de esos días no cambien
  }
  const gone = path.match(/^especial\/(\d+)$/)?.[1];
  if (m === 'DELETE' && gone) {
    // Si ya empezó, se termina ayer; si no, se quita.
    await save(db, 'special', getSchedule().special.flatMap(x => x.id !== +gone ? [x] : x.from < now.day ? [{ ...x, to: x.to < now.day ? x.to : addDays(now.day, -1) }] : [])); return json({ ok: 1 });
  }
  if (path === 'gastos' || path.startsWith('gastos/')) { const r = await gastos(db, m, path, body, url, now); need(!r.error, r.error, r.status); return json(r); }
  if (path === 'cash' && m === 'GET') return getCash(db, url, now);
  if (path === 'cash' && m === 'PUT') {
    need(isDay(body.day) && body.day <= now.day && body.day >= addDays(now.day, -7), 'Solo se puede hacer el corte de los últimos 7 días.');
    const v = ['opening', 'spent', 'counted'].map(k => amount(body[k], 9999999, 'Revisa las cantidades.')), note = typeof body.note === 'string' ? body.note.trim().slice(0, 120) : '';
    await db.prepare('INSERT INTO cash (day, opening, spent, counted, note, closed_at, closed_by) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT(day) DO UPDATE SET opening = ?2, spent = ?3, counted = ?4, note = ?5, closed_at = ?6, closed_by = ?7').bind(body.day, ...v, note, now.ms, me.id).run(); return json({ ok: 1 });
  }
  if (path === 'costs' && m === 'GET') return json({ costs: await getCosts(db), goal: await getGoal(db), demo: await demoInfo(db) });
  if (path === 'costs' && m === 'PUT') {
    const list = Object.entries(body.costs || {}); need(list.length && list.length <= 60 && list.every(([n]) => Object.hasOwn(PRICE, n)), 'Producto no válido.');
    await db.batch(list.map(([n, c]) => c === null ? db.prepare('DELETE FROM costs WHERE product = ?').bind(n) : db.prepare('INSERT INTO costs (product, cost) VALUES (?1, ?2) ON CONFLICT(product) DO UPDATE SET cost = ?2').bind(n, amount(c, 9999, `Revisa el costo de ${n}.`)))); return json({ ok: 1 });
  }
  if (path === 'demo' && m === 'DELETE') { need(body.confirm === true, 'Falta confirmar.'); need(await clearDemo(db), 'Ya no hay datos de ejemplo.', 409); return json({ ok: 1 }); }
  if (path === 'promos' && m === 'GET') return listPromos(db, now);
  if (path === 'promos' && m === 'POST') {
    const name = text(body.name, 40, 'Ponle nombre a la promoción.');
    need(Object.hasOwn(PRICE, body.product), 'Elige un producto.');
    need(Number.isInteger(body.price) && body.price > 0 && body.price < PRICE[body.product], 'El precio de promoción debe ser menor al normal.');
    need(isDay(body.start) && isDay(body.end) && body.start <= body.end && body.end <= addDays(body.start, 366), 'Revisa las fechas.');
    need(Array.isArray(body.dows) && body.dows.length && body.dows.length <= 7 && body.dows.every(d => Number.isInteger(d) && d >= 0 && d <= 6), 'Elige al menos un día.');
    await db.prepare('INSERT INTO promos (name, product, price, start, end, dows) VALUES (?, ?, ?, ?, ?, ?)').bind(name, body.product, body.price, body.start, body.end, [...new Set(body.dows)].join('')).run(); return json({ ok: 1 }, 201);
  }
  id = path.match(/^promos\/(\d+)$/)?.[1];
  if (m === 'PATCH' && id) { await db.prepare('UPDATE promos SET end = MIN(end, ?) WHERE id = ?').bind(addDays(now.day, -1), +id).run(); return json({ ok: 1 }); }
  if (path === 'respaldo' && m === 'GET') { const last = await lastBackup(db); return json({ backup: last && { ...last, late: now.ms - last.ms > LATE } }); }
  if (path === 'users' && m === 'GET') return json({ users: (await db.prepare('SELECT id, username, name, role, active FROM users ORDER BY active DESC, role, name').all()).results.map(u => ({ ...u, me: u.id === me.id })) });
  if (path === 'users' && m === 'POST') {
    const username = goodUser(body.username), name = text(body.name, 40, 'Escribe el nombre.'); goodPass(body.pass);
    need(['equipo', 'dueno'].includes(body.role), 'Elige el tipo de acceso.');
    need(!await db.prepare('SELECT 1 FROM users WHERE username = ?').bind(username).first(), 'Ese usuario ya existe.', 409);
    const salt = rnd(16);
    await db.prepare('INSERT INTO users (username, name, role, salt, hash) VALUES (?, ?, ?, ?, ?)').bind(username, name, body.role, salt, await hashPass(body.pass, salt)).run(); return json({ ok: 1 }, 201);
  }
  id = path.match(/^users\/(\d+)$/)?.[1];
  if (m === 'PATCH' && id) {
    if ('active' in body) {
      need(+id !== me.id, 'No puedes quitarte el acceso a ti mismo.');
      await db.batch([db.prepare('UPDATE users SET active = ? WHERE id = ?').bind(body.active ? 1 : 0, +id), db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(+id)]);
    } else {
      goodPass(body.pass); const salt = rnd(16);
      await db.batch([db.prepare('UPDATE users SET salt = ?, hash = ? WHERE id = ?').bind(salt, await hashPass(body.pass, salt), +id), db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?').bind(+id, await sha(token))]);
    }
    return json({ ok: 1 });
  }
  throw new Fail(404, 'No encontrado.');
}

const save = (db, key, value) => db.prepare('INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2').bind(key, JSON.stringify(value)).run();
async function loadHours(db) {
  const o = Object.fromEntries((await db.prepare("SELECT key, value FROM settings WHERE key IN ('hours', 'special')").all()).results.map(r => [r.key, JSON.parse(r.value)]));
  setHours({ ...o.hours, special: o.special });
}

async function login(req, db, body, now) {
  need(typeof body.username === 'string' && typeof body.pass === 'string' && body.username.length <= 60 && body.pass.length <= 100, 'Usuario o contraseña incorrectos.', 401);
  const username = body.username.trim().toLowerCase();
  const ip = req.headers.get('CF-Connecting-IP') || 'local', since = now.ms - LOCK_MIN * 6e4;
  // Por usuario y red, por red, y por usuario en total. Así un extraño no bloquea al dueño con 5 intentos.
  const limits = [[`u:${username}|${ip}`, TRIES], ['ip:' + ip, TRIES * 6], ['u:' + username, TRIES * 10]];
  // Contar y anotar va en un solo paso, para que muchos intentos a la vez no se salten el límite.
  const saved = await db.batch([db.prepare('DELETE FROM attempts WHERE at < ?').bind(since),
    ...limits.map(([k, n]) => db.prepare('INSERT INTO attempts (key, at) SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM attempts WHERE key = ?1) < ?3').bind(k, now.ms, n))]);
  need(saved.slice(1).every(r => r.meta.changes), `Demasiados intentos. Espera ${LOCK_MIN} minutos.`, 429);
  const u = await db.prepare('SELECT id, name, role, salt, hash FROM users WHERE username = ? AND active = 1').bind(username).first();
  const got = await hashPass(body.pass, u?.salt || 'sin-usuario'); // mismo tiempo exista o no el usuario
  need(same(got, u?.hash || 'x'.repeat(64)) && u, 'Usuario o contraseña incorrectos.', 401);
  await db.prepare('DELETE FROM attempts WHERE key = ?').bind(limits[0][0]).run();
  return session(db, u, now);
}
async function session(db, u, now) {
  const t = rnd(32);
  await db.batch([db.prepare('DELETE FROM sessions WHERE expires < ?').bind(now.ms), db.prepare('INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)').bind(await sha(t), u.id, now.ms + HOURS * 36e5)]);
  return json({ me: { name: u.name, role: u.role } }, 200, { 'Set-Cookie': cookie(t, HOURS * 3600) });
}
// Crea al primer dueño. Solo funciona con el código secreto y mientras no haya usuarios.
async function setup(db, env, body, now) {
  need(env.SETUP_CODE && typeof body.code === 'string' && same(await sha(body.code), await sha(env.SETUP_CODE)), 'Código incorrecto.', 403);
  const username = goodUser(body.username), name = text(body.name, 40, 'Escribe tu nombre.'); goodPass(body.pass);
  const salt = rnd(16), hash = await hashPass(body.pass, salt);
  const u = await db.prepare("INSERT INTO users (username, name, role, salt, hash) SELECT ?, ?, 'dueno', ?, ? WHERE NOT EXISTS (SELECT 1 FROM users) RETURNING id, name, role").bind(username, name, salt, hash).first();
  need(u, 'La cuenta del dueño ya existe.', 409);
  return session(db, u, now);
}

const parsePromo = p => ({ ...p, dows: [...p.dows].map(Number) });
const promosOn = async (db, day) => (await db.prepare('SELECT * FROM promos WHERE start <= ?1 AND end >= ?1').bind(day).all()).results.map(parsePromo);
async function tickets(db) {
  const [o, i] = await db.batch([
    db.prepare("SELECT id, who, source, due_at, status, done, total, parent, rev, news FROM orders WHERE status IN ('pendiente', 'listo') ORDER BY due_at"),
    db.prepare("SELECT id, order_id, name, note, qty, price FROM items WHERE order_id IN (SELECT id FROM orders WHERE status IN ('pendiente', 'listo')) ORDER BY id")
  ]), paid = await partsOf(db, o.results.filter(t => t.parent).map(t => t.parent));
  return o.results.map(t => ({ ...t, done: JSON.parse(t.done), news: JSON.parse(t.news), items: i.results.filter(x => x.order_id === t.id).map(({ order_id, ...x }) => x), ...(t.parent ? { paid: paid[t.parent] || [] } : {}) }));
}
/* Una cuenta es el primer pedido más lo que se le agregó después de pagar (`parent`). Cada cobro queda guardado aparte y no se toca,
   para que la caja, las ventas y el Excel de lo ya cobrado no cambien. */
const parts = (orders, items) => { const by = {}, out = {}; for (const { order_id, ...x } of items) (by[order_id] ??= []).push(x); for (const { parent, ...o } of orders) (out[parent ?? o.id] ??= []).push({ ...o, items: by[o.id] || [] }); return out; };
async function partsOf(db, ids) {
  if (!ids.length) return {};
  const mine = "+status = 'cobrado' AND (id IN (SELECT value FROM json_each(?1)) OR parent IN (SELECT value FROM json_each(?1)))", list = JSON.stringify(ids); // el + evita recorrer todas las ventas
  const [p, i] = await db.batch([
    db.prepare(`SELECT id, parent, total, pay FROM orders WHERE ${mine} ORDER BY id`).bind(list),
    db.prepare(`SELECT order_id, name, note, qty FROM items WHERE order_id IN (SELECT id FROM orders WHERE ${mine}) ORDER BY id`).bind(list)
  ]);
  return parts(p.results, i.results);
}
async function paidToday(db, day) {
  const o = (await db.prepare("SELECT id, who, source FROM orders WHERE status = 'cobrado' AND closed_day = ? AND parent IS NULL ORDER BY id DESC LIMIT 80").bind(day).all()).results, by = await partsOf(db, o.map(x => x.id));
  return o.map(x => ({ ...x, parts: by[x.id] || [] }));
}
// Cada renglón: producto, cantidad y nota ("Sin cebolla"). El mismo producto puede ir en dos renglones con notas distintas.
function goodItems(items, known = []) {
  need(Array.isArray(items) && items.length && items.length <= 40 && items.every(i => i && typeof i.name === 'string' && (Object.hasOwn(PRICE, i.name) || known.includes(i.name)) && Number.isInteger(i.qty) && i.qty > 0 && i.qty <= 99 && typeof i.note === 'string' && i.note.length <= NOTE_MAX && !/[\x00-\x1f]/.test(i.note)), 'Revisa los productos.');
  const list = items.map(({ name, qty, note }) => ({ name, qty, note: note.trim() }));
  need(new Set(list.map(i => i.name + '\n' + i.note)).size === list.length, 'Hay renglones repetidos.');
  const all = cover(list); need(all.every(i => i.qty <= 99), 'Son demasiadas mejoras en un pedido.'); return all;
}
const goodRef = ref => need(typeof ref === 'string' && /^[\w-]{8,40}$/.test(ref), 'Pedido no válido.');
async function newOrder(db, body, me, now) {
  // Con `parent` se agrega a un ticket pagado hoy: toma su mesa y su tipo, y se cobra aparte.
  const more = 'parent' in body, who = more || text(body.who, 24, 'Falta la mesa o el nombre.');
  need(more ? Number.isInteger(body.parent) : ['Mesa', 'Para llevar', 'WhatsApp'].includes(body.source), more ? 'Pedido no válido.' : 'Elige el tipo de pedido.');
  goodRef(body.ref);
  const table = !more && body.source === 'Mesa'; need(!table || TABLES.includes(who), 'Elige una mesa del 1 al 10.');
  const items = goodItems(body.items);
  const mins = Number.isInteger(body.mins) && body.mins >= 0 && body.mins <= 420 ? body.mins : 15;
  if (table) for (let i = 0; i < 5; i++) {
    const r = await tableOrder(db, who, body.ref, items, mins, now) || await insertOrder(db, body, who, items, mins, me, now); if (r) return json(r, 201);
  }
  const r = !table && await insertOrder(db, body, who, items, mins, me, now); need(r, table ? CHANGED : 'Solo se puede agregar a un ticket pagado hoy que no tenga nada pendiente.', 409);
  return json(r, 201);
}
async function insertOrder(db, body, who, items, mins, me, now) {
  const more = 'parent' in body;
  // El precio siempre lo pone el servidor.
  const promos = await promosOn(db, now.day), rows = items.map(i => [i.name, i.qty, priceOn(i.name, promos, now.day), i.note]);
  const total = rows.reduce((s, [, q, p]) => s + q * p, 0);
  // `ref` evita que un pedido se repita si el celular lo manda dos veces.
  const res = await db.batch([
    more ? db.prepare(`INSERT OR IGNORE INTO orders (ref, who, source, created_at, due_at, total, created_by, parent) SELECT ?1, who, source, ?2, ?3, ?4, ?5, id FROM orders p
        WHERE id = ?6 AND parent IS NULL AND status = 'cobrado' AND closed_day = ?7 AND NOT EXISTS (SELECT 1 FROM orders c WHERE c.parent = p.id AND c.status IN ('pendiente', 'listo'))`).bind(body.ref, now.ms, now.ms + mins * 6e4, total, me.id, body.parent, now.day)
      : db.prepare(`INSERT OR IGNORE INTO orders (ref, who, source, created_at, due_at, total, created_by) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE ?3 <> 'Mesa' OR NOT EXISTS (${OPEN.replace('?', '?2')})`).bind(body.ref, who, body.source, now.ms, now.ms + mins * 6e4, total, me.id),
    ...rows.map(([n, q, p, note]) => db.prepare('INSERT OR IGNORE INTO items (order_id, name, note, qty, price) SELECT id, ?, ?, ?, ? FROM orders WHERE ref = ? AND total = ? AND rev = 0').bind(n, note, q, p, body.ref, total)),
    db.prepare('SELECT id FROM orders WHERE ref = ?').bind(body.ref)
  ]);
  return res.at(-1).results[0] || null;
}
const CHANGED = 'Ese pedido ya cambió en otro dispositivo.';
/* Agregar, quitar o cambiar productos de un pedido sin cobrar. `rev` es la versión que vio quien lo cambia. */
async function editOrder(db, id, body, now) {
  goodRef(body.ref); need(Number.isInteger(body.rev), 'Pedido no válido.');
  const r = await rewrite(db, id, body.ref, now, 15, old => goodItems(body.items, old.map(x => x.name)), body.rev);
  need(r, CHANGED, 409); return json({ ok: 1, back: r.back });
}
/* Guarda la lista nueva de un pedido abierto. Devuelve null si ya se cobró, se canceló o no es la versión `rev`.
   news.refs recuerda los últimos envíos, para que un celular que manda dos veces no agregue doble. */
async function rewrite(db, id, ref, now, mins, build, rev) {
  const promos = await promosOn(db, now.day);
  for (let i = 0; i < 8; i++) { // se repite si alguien más lo cambió justo en ese momento
    const [o, l] = await db.batch([db.prepare('SELECT ref, status, done, rev, news FROM orders WHERE id = ?').bind(id), db.prepare('SELECT id, name, note, qty, price FROM items WHERE order_id = ? ORDER BY id').bind(id)]), t = o.results[0];
    need(t, 'Pedido no válido.'); const news = JSON.parse(t.news), refs = news.refs || [];
    if (t.ref === ref || refs.includes(ref)) return { back: false };
    if (rev !== undefined && t.rev !== rev || !['pendiente', 'listo'].includes(t.status)) return null;
    const n = amend({ ...t, done: JSON.parse(t.done), news, items: l.results }, build(l.results), name => priceOn(name, promos, now.day));
    const mine = "EXISTS (SELECT 1 FROM orders WHERE id = ?1 AND rev = ?2 AND json_extract(news, '$.refs[#-1]') = ?3)", rows = JSON.stringify(n.rows.map(r => [r.name, r.note, r.qty, r.price])), j = x => `json_extract(j.value, '$[${x}]')`;
    const r = await db.batch([
      db.prepare('UPDATE orders SET total = ?, status = ?, done = ?, news = ?, rev = rev + 1, due_at = MAX(due_at, ?) WHERE id = ? AND rev = ? AND status = ? AND done = ?').bind(n.total, n.status, JSON.stringify(n.done), JSON.stringify({ refs: [...refs, ref].slice(-12), ...n.news }), n.back ? now.ms + mins * 6e4 : 0, id, t.rev, t.status, t.done),
      db.prepare(`DELETE FROM items WHERE order_id = ?1 AND ${mine} AND NOT EXISTS (SELECT 1 FROM json_each(?4) j WHERE ${j(0)} = items.name AND ${j(1)} = items.note)`).bind(id, t.rev + 1, ref, rows),
      db.prepare(`INSERT INTO items (order_id, name, note, qty, price) SELECT ?1, ${[0, 1, 2, 3].map(j)} FROM json_each(?4) j WHERE ${mine} ON CONFLICT (order_id, name, note) DO UPDATE SET qty = excluded.qty`).bind(id, t.rev + 1, ref, rows)
    ]);
    if (r[0].meta.changes) return { back: n.back };
  }
  throw new Fail(409, CHANGED);
}
/* Una mesa tiene una sola cuenta abierta: si ya hay, lo nuevo se suma a esa. */
const OPEN = "SELECT id FROM orders WHERE status IN ('pendiente', 'listo') AND source = 'Mesa' AND who = ?";
async function tableOrder(db, who, ref, items, mins, now) {
  // Un reenvío de algo ya sumado, aunque la cuenta se haya cobrado mientras tanto
  const old = await db.prepare('SELECT id FROM (SELECT id, ref, news FROM orders ORDER BY id DESC LIMIT 200) WHERE ref = ?1 OR EXISTS (SELECT 1 FROM json_each(news, \'$.refs\') j WHERE j.value = ?1)').bind(ref).first(); if (old) return { id: old.id };
  const open = await db.prepare(OPEN + ' ORDER BY id DESC LIMIT 1').bind(who).first(); if (!open) return null;
  const r = await rewrite(db, open.id, ref, now, mins, l => { const all = join(l, items); need(all.length <= 40 && all.every(x => x.qty <= 99), 'Esa mesa ya lleva demasiados productos en una cuenta.'); return all; });
  return r && { id: open.id, joined: true, back: r.back };
}
const MOVES = { listo: ['pendiente'], pendiente: ['listo', 'cancelado'], cobrado: ['listo'], cancelado: ['pendiente', 'listo'], regresar: ['cobrado'] };
async function changeOrder(db, id, body, me, now) {
  const rev = body.rev ?? 0; need(Number.isInteger(rev), 'Pedido no válido.');
  if (Array.isArray(body.done)) {
    need(body.done.length <= 40 && body.done.every(Number.isInteger), 'Pedido no válido.');
    const r = await db.prepare("UPDATE orders SET done = ? WHERE id = ? AND status = 'pendiente' AND rev = ?").bind(JSON.stringify(body.done), id, rev).run(); need(r.meta.changes, CHANGED, 409); return json({ ok: 1 });
  }
  const from = Object.hasOwn(MOVES, body.status) && MOVES[body.status]; need(from, 'Cambio no válido.');
  const to = body.status === 'regresar' ? 'listo' : body.status;
  if (to === 'listo' && body.status === 'listo') {
    // Lo que lleva un cambio, y lo que se agregó después, se palomea antes de poder marcar el pedido listo.
    const [o, i] = await db.batch([db.prepare('SELECT done, news FROM orders WHERE id = ?').bind(id), db.prepare('SELECT id, name, note, qty FROM items WHERE order_id = ?').bind(id)]);
    need(!kitchen({ done: JSON.parse(o.results[0]?.done || '[]'), news: JSON.parse(o.results[0]?.news || '{}'), items: i.results }).pending, 'Primero revisa y palomea lo marcado.', 409);
  }
  const marks = from.map(() => '?').join(','), paid = to === 'cobrado'; need(!paid || Object.hasOwn(PAY, body.pay), 'Elige cómo pagó.');
  const closed = paid || to === 'cancelado';
  if (body.status === 'regresar') need(!await db.prepare("SELECT 1 FROM orders WHERE parent = ? AND status <> 'cancelado'").bind(id).first(), 'A ese ticket ya se le agregaron productos. Ya no se puede deshacer su cobro.', 409);
  // Un cobro o una cancelación solo se deshace el mismo día. Para avanzar, hay que haber visto la última versión del pedido.
  const seen = ['listo', 'cobrado', 'cancelado'].includes(body.status);
  const r = await db.prepare(`UPDATE orders SET status = ?, closed_day = ?, closed_hour = ?, closed_by = ?, pay = ?${to === 'listo' ? ", news = json_object('refs', json(COALESCE(json_extract(news, '$.refs'), '[]')))" : ''} WHERE id = ? AND status IN (${marks}) AND (closed_day IS NULL OR closed_day = ?)${seen ? ' AND rev = ?' : ''}`)
    .bind(to, closed ? now.day : null, closed ? Math.floor(now.hour) : null, closed ? me.id : null, paid ? body.pay : null, id, ...from, now.day, ...(seen ? [rev] : [])).run();
  need(r.meta.changes, CHANGED, 409);
  return json({ ok: 1 });
}

// Un ticket con agregados cuenta como un solo pedido del día.
const COUNT = "COUNT(DISTINCT closed_day || '-' || COALESCE(parent, id))";
const SALES = "FROM orders o WHERE o.status = 'cobrado' AND o.closed_day BETWEEN ?1 AND ?2";
const dayRows = (db, a, b) => db.prepare(`SELECT closed_day day, SUM(total) total, ${COUNT} orders ${SALES} GROUP BY closed_day`).bind(a, b);
const itemRows = (db, a, b) => db.prepare(`SELECT o.closed_day day, i.name, SUM(i.qty) qty, SUM(i.qty * i.price) amount FROM orders o JOIN items i ON i.order_id = o.id WHERE o.status = 'cobrado' AND o.closed_day BETWEEN ?1 AND ?2 GROUP BY o.closed_day, i.name`).bind(a, b);
const getCosts = async db => Object.fromEntries((await db.prepare('SELECT product, cost FROM costs').all()).results.map(r => [r.product, r.cost]));
const getGoal = async db => +((await db.prepare("SELECT value FROM settings WHERE key = 'goal'").first())?.value || 10000);
// Debe haber = con lo que se abrió + ventas en efectivo - lo que salió de la caja.
async function getCash(db, url, now) {
  const day = url.searchParams.get('day') || now.day; need(isDay(day) && day <= now.day, 'Fecha no válida.');
  const [pay, close, last, history] = await db.batch([
    db.prepare("SELECT pay, SUM(total) total, COUNT(*) orders FROM orders WHERE status = 'cobrado' AND closed_day = ? GROUP BY pay").bind(day),
    db.prepare('SELECT opening, spent, counted, note, closed_at FROM cash WHERE day = ?').bind(day),
    db.prepare('SELECT opening FROM cash WHERE day < ? ORDER BY day DESC LIMIT 1').bind(day),
    db.prepare("SELECT c.day, c.counted - (c.opening - c.spent + COALESCE((SELECT SUM(total) FROM orders WHERE status = 'cobrado' AND closed_day = c.day AND pay = 'efectivo'), 0)) diff FROM cash c ORDER BY c.day DESC LIMIT 7")
  ]);
  return json({ day, sales: Object.fromEntries(pay.results.map(r => [r.pay || 'otro', r.total])), close: close.results[0] || null, opening: last.results[0]?.opening ?? 0, history: history.results });
}
async function getReport(db, url, now) {
  const range = url.searchParams.get('range'), date = url.searchParams.get('date') || now.day;
  need(['dia', 'semana', 'mes'].includes(range) && isDay(date), 'Fecha no válida.');
  const [a, b] = period(range, date), [pa] = previous(range, a);
  const costs = await getCosts(db), g = await getGoal(db);
  const [days, items, hours, gone] = await db.batch([
    dayRows(db, pa, b), itemRows(db, pa, b),
    db.prepare(`SELECT closed_day day, closed_hour hour, SUM(total) total ${SALES} GROUP BY closed_day, closed_hour`).bind(a, range === 'dia' ? b : a),
    db.prepare("SELECT COUNT(*) n, COALESCE(SUM(total), 0) total FROM orders WHERE status = 'cancelado' AND closed_day BETWEEN ? AND ?").bind(a, b)
  ]);
  return json({ ...report({ range, date, now, goal: g, days: days.results, items: items.results, hours: hours.results, costs }), goal: g, date, cancelled: gone.results[0] });
}
/* Todo lo que necesita el Excel de un corte, ya sumado. El detalle va aparte, en partes (getRows). */
function cutRange(url, now) {
  const a = url.searchParams.get('from'), b = url.searchParams.get('to');
  need(isDay(a) && isDay(b) && a <= b && b <= now.day, 'Revisa las fechas del corte.'); need(daysIn(a, b) <= 366, 'El corte puede llevar hasta un año.');
  return [a, b];
}
async function getExport(db, url, now, me) {
  const [a, b] = cutRange(url, now), [pa, pb] = before(a, b);
  const [days, items, hours, sources, gone, cash, was, promos] = await db.batch([
    db.prepare(`SELECT closed_day day, ${COUNT} orders, SUM(total) total, SUM(CASE WHEN pay = 'efectivo' THEN total ELSE 0 END) efectivo, SUM(CASE WHEN pay = 'tarjeta' THEN total ELSE 0 END) tarjeta, SUM(CASE WHEN pay = 'transferencia' THEN total ELSE 0 END) transferencia ${SALES} GROUP BY closed_day ORDER BY closed_day`).bind(a, b),
    itemRows(db, a, b),
    db.prepare(`SELECT closed_day day, closed_hour hour, SUM(total) total ${SALES} GROUP BY closed_day, closed_hour`).bind(a, b),
    db.prepare(`SELECT source, ${COUNT} orders, SUM(total) total ${SALES} GROUP BY source ORDER BY total DESC`).bind(a, b),
    db.prepare("SELECT COUNT(*) n, COALESCE(SUM(total), 0) total FROM orders WHERE status = 'cancelado' AND closed_day BETWEEN ? AND ?").bind(a, b),
    db.prepare("SELECT c.day, c.opening, c.spent, c.counted, c.note, COALESCE((SELECT SUM(total) FROM orders WHERE status = 'cobrado' AND closed_day = c.day AND pay = 'efectivo'), 0) sales FROM cash c WHERE c.day BETWEEN ? AND ? ORDER BY c.day").bind(a, b),
    db.prepare(`SELECT ${COUNT} orders, COALESCE(SUM(total), 0) total, (SELECT MIN(closed_day) FROM orders WHERE status = 'cobrado') since ${SALES}`).bind(pa, pb),
    db.prepare('SELECT * FROM promos WHERE start <= ?2 AND end >= ?1 ORDER BY start').bind(a, b)
  ]);
  const costs = await getCosts(db), list = promos.results.map(parsePromo), w = was.results[0];
  let effect = [];
  if (list.length) {
    const from = addDays(list.reduce((x, p) => p.start < x ? p.start : x, a), -28), [d, i] = await db.batch([dayRows(db, from, now.day), itemRows(db, from, now.day)]);
    effect = list.map(p => ({ ...p, impact: impact(p, { days: d.results, items: i.results, costs }, now.day) }));
  }
  return json({ from: a, to: b, now, by: me.name, demo: !!await demoInfo(db), goal: await getGoal(db), costs, days: days.results, items: items.results, hours: hours.results, sources: sources.results, cancelled: gone.results[0], cash: cash.results, promos: effect, prev: { from: pa, to: pb, orders: w.orders, total: w.total, full: !!w.since && w.since <= pa } });
}
const PAGE = 500;
async function getRows(db, url, now) {
  const [a, b] = cutRange(url, now), after = Number(url.searchParams.get('after') || 0); need(Number.isInteger(after) && after >= 0, 'Solicitud no válida.');
  const o = (await db.prepare("SELECT o.id, o.parent, o.who, o.source, o.status, o.total, o.pay, o.closed_day day, o.created_at at, COALESCE(u.name, 'Ejemplo') by FROM orders o LEFT JOIN users u ON u.id = o.closed_by WHERE o.id > ?3 AND o.status IN ('cobrado', 'cancelado') AND o.closed_day BETWEEN ?1 AND ?2 ORDER BY o.id LIMIT ?4").bind(a, b, after, PAGE).all()).results;
  if (!o.length) return json({ orders: [], next: 0 });
  const i = (await db.prepare("SELECT i.order_id, i.name, i.note, i.qty, i.price FROM items i JOIN orders o ON o.id = i.order_id WHERE o.id BETWEEN ? AND ? AND o.status IN ('cobrado', 'cancelado') AND o.closed_day BETWEEN ? AND ? ORDER BY i.id").bind(o[0].id, o.at(-1).id, a, b).all()).results;
  const by = {}; for (const x of i) (by[x.order_id] ??= []).push([x.name, x.note, x.qty, x.price]);
  return json({ orders: o.map(x => ({ ...x, items: by[x.id] || [] })), next: o.length === PAGE ? o.at(-1).id : 0 });
}
async function listPromos(db, now) {
  const promos = (await db.prepare('SELECT * FROM promos ORDER BY start DESC, id DESC LIMIT 12').all()).results.map(parsePromo);
  if (!promos.length) return json({ promos: [], costs: await getCosts(db) });
  const a = addDays(promos.reduce((x, p) => p.start < x ? p.start : x, now.day), -28);
  const costs = await getCosts(db);
  const [d, i] = await db.batch([dayRows(db, a, now.day), itemRows(db, a, now.day)]);
  return json({ promos: promos.map(p => ({ ...p, impact: impact(p, { days: d.results, items: i.results, costs }, now.day) })), costs });
}
