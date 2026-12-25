// Conexión con el servidor. La muestra usa muestra/api.js en lugar de este archivo.
export const DEMO = false;
export async function call(method, path, body) {
  let r;
  try { r = await fetch('/api/' + path, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) }); }
  catch { throw Object.assign(new Error('Sin conexión. Revisa el internet.'), { offline: true }); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'Algo falló. Intenta otra vez.'), { status: r.status });
  return data;
}
