// Horario de la semana y días de excepción. El dueño los cambia en Dueño, Horario. Lo usan el servidor, la pantalla y el Excel.
const DAY = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'], ORDER = [1, 2, 3, 4, 5, 6, 0];
const MONTH = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const utc = d => new Date(d + 'T00:00:00Z'), dow = d => utc(d).getUTCDay(), add = (d, n) => new Date(+utc(d) + n * 864e5).toISOString().slice(0, 10);
const num = t => +t.slice(0, 2) + +t.slice(3) / 60, cap = s => s[0].toUpperCase() + s.slice(1);
export const KINDS = { cerrado: 'No abrimos', especial: 'Abrimos en otro horario', aviso: 'Abrimos normal, solo un mensaje' };
export const MSG_MAX = 140, AHEAD = 7; // el aviso de un cierre sale en la página 7 días antes

const WEEK = { 0: ['15:00', '22:00'], 1: null, 2: ['15:00', '22:00'], 3: ['15:00', '22:00'], 4: ['15:00', '22:00'], 5: ['15:00', '22:00'], 6: ['15:00', '22:00'] }; // el que se usa mientras el dueño no lo cambie
let week = WEEK, past = [], special = [];
/* week: { 0..6: ['15:00', '22:00'] o null }  past: [{ until, week }], los horarios de antes  special: [{ id, from, to, kind, open, close, msg }] */
export function setHours(s) { week = s?.week || WEEK; past = s?.past || []; special = s?.special || []; }
export const getSchedule = () => ({ week, past, special });
const weekOn = d => past.find(p => d <= p.until)?.week || week;
/* El horario nuevo cuenta desde hoy. El anterior se guarda para que las metas de semanas pasadas no cambien. */
export const changeWeek = (next, today) => { const until = add(today, -1); return { week: next, past: past.at(-1)?.until === until ? past : [...past, { until, week }].slice(-60) }; };
export const weekDays = d => ORDER.filter(w => (d ? weekOn(d) : week)[w]);
const rule = d => special.find(s => s.kind !== 'aviso' && d >= s.from && d <= s.to);
const textOf = d => { const r = rule(d); return r ? (r.kind === 'cerrado' ? null : [r.open, r.close]) : weekOn(d)[dow(d)]; };
/* Horas de una fecha en números ([15, 22]) o null si no se abre. */
export const hoursOf = d => { const h = textOf(d); return h && h.map(num); };
export const isOpen = d => !!textOf(d);
/* ¿Cuenta para la meta? Un día que normalmente se descansa no suma meta aunque se abra por excepción. */
export const hasGoal = d => isOpen(d) && !!weekOn(d)[dow(d)];
/* Horas completas que cubren esos días y las ventas que haya fuera de horario. */
export function hourSpan(days, sold = []) {
  const all = days.map(hoursOf).filter(Boolean), use = all.length ? all : Object.values(week).filter(Boolean).map(h => h.map(num));
  const a = Math.min(...use.map(h => Math.floor(h[0])), ...sold), b = Math.max(...use.map(h => Math.ceil(h[1])), ...sold.map(h => h + 1));
  return Array.from({ length: b - a }, (_, i) => a + i);
}
export const hourText = h => `${h % 12 || 12} ${h % 24 < 12 ? 'AM' : 'PM'}`;
export const timeText = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h % 24 < 12 ? 'AM' : 'PM'}`; };
const from = t => (/^(01|13):/.test(t) ? 'de la ' : 'de ') + timeText(t), longDay = d => `${DAY[dow(d)]} ${+d.slice(8)} de ${MONTH[+d.slice(5, 7) - 1]}`;
export const rangeOf = s => s.from === s.to ? `El ${longDay(s.from)}` : s.from.slice(0, 7) === s.to.slice(0, 7) ? `Del ${+s.from.slice(8)} al ${+s.to.slice(8)} de ${MONTH[+s.to.slice(5, 7) - 1]}` : `Del ${+s.from.slice(8)} de ${MONTH[+s.from.slice(5, 7) - 1]} al ${+s.to.slice(8)} de ${MONTH[+s.to.slice(5, 7) - 1]}`;
/* Lo que lee el cliente en la página. today: para decir "Hoy". */
export function noticeOf(s, today) {
  const now = s.from <= today && s.to >= today, when = now ? 'Hoy' : rangeOf(s), until = now && s.to > today ? ` Regresamos a nuestro horario después del ${longDay(s.to)}.` : '';
  const title = s.kind === 'aviso' ? '' : s.kind === 'cerrado' ? `${when} no abrimos.${until}` : `${when} abrimos ${from(s.open).replace('de la ', 'de ')} a ${timeText(s.close)}.`;
  return { title, msg: s.msg || '' };
}
/* Días seguidos con el mismo horario, juntos: "Martes a domingo, 3 PM a 10 PM". */
export function weekGroups() {
  const out = [];
  for (const d of ORDER) { const h = week[d], t = h ? `${timeText(h[0])} a ${timeText(h[1])}` : 'Cerrado', l = out.at(-1); if (l && l.hours === t) l.b = d; else out.push({ a: d, b: d, hours: t, open: !!h }); }
  return out.map(({ a, b, hours, open }) => ({ days: cap(a === b ? DAY[a] : `${DAY[a]} ${ORDER.indexOf(b) - ORDER.indexOf(a) === 1 ? 'y' : 'a'} ${DAY[b]}`), hours, open }));
}
/* Lo que se publica sin cuenta: solo horario y avisos. */
export function publicHours(today) {
  return {
    week, groups: weekGroups(), days: Array.from({ length: 100 }, (_, i) => { const day = add(today, i); return [day, textOf(day)]; }),
    notices: special.filter(s => s.to >= today && s.from <= add(today, s.kind === 'aviso' ? 0 : AHEAD)).sort((a, b) => a.from < b.from ? -1 : 1).map(s => noticeOf(s, today))
  };
}

/* Revisión de lo que llega. Devuelve el texto del error, o '' si está bien. */
const isTime = t => typeof t === 'string' && (/^([01]\d|2[0-3]):[0-5]\d$/.test(t) || t === '24:00');
const badPair = (a, b) => !isTime(a) || !isTime(b) ? 'Escribe la hora de abrir y la de cerrar' : num(a) >= num(b) ? 'La hora de cerrar debe ser después de la de abrir, el mismo día' : '';
export function wrongWeek(w) {
  if (!w || typeof w !== 'object') return 'Horario no válido.';
  for (const d of ORDER) if (w[d] !== null) { const bad = Array.isArray(w[d]) && w[d].length === 2 ? badPair(...w[d]) : 'Horario no válido'; if (bad) return `${cap(DAY[d])}: ${bad[0].toLowerCase()}${bad.slice(1)}.`; }
  return ORDER.some(d => w[d]) ? '' : 'Deja al menos un día abierto. Para cerrar unos días, usa una excepción.';
}
export function wrongSpecial(s, today, isDay) {
  if (!s || !Object.hasOwn(KINDS, s.kind)) return 'Elige qué pasa ese día.';
  if (!isDay(s.from) || !isDay(s.to)) return 'Elige las dos fechas.';
  if (s.from > s.to) return 'La primera fecha debe ir antes que la segunda.';
  if (s.from < today) return 'La fecha ya pasó.';
  if (s.to > add(s.from, 92) || s.from > add(today, 366)) return 'La excepción puede durar hasta 3 meses y empezar dentro de un año.';
  if (typeof s.msg !== 'string' || s.msg.length > MSG_MAX || /[\x00-\x1f]/.test(s.msg)) return `El mensaje puede llevar hasta ${MSG_MAX} letras.`;
  if (s.kind === 'aviso' && !s.msg.trim()) return 'Escribe el mensaje.';
  if (s.kind === 'especial') { const bad = badPair(s.open, s.close); if (bad) return bad + '.'; }
  if (s.kind !== 'aviso' && special.some(x => x.kind !== 'aviso' && x.from <= s.to && x.to >= s.from)) return 'Ya hay una excepción en esas fechas. Quítala primero.';
  return '';
}
