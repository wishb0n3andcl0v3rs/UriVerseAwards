import { getStore } from '@netlify/blobs';

const CIERRE = new Date('2027-01-01T00:00:00-03:00');
const REVELA = new Date('2027-01-01T13:00:00-03:00');
const CATS = {
  proyecto: ['cancion', 'comic', 'serie'],
  personaje: ['mariela', 'cuarentena', 'angelita', 'maquina'],
  frase: ['papas', 'cono', 'naturaleza'],
  perro: ['cuarentena', 'cora', 'tita', 'luz']
};
const json = o => Response.json(o, { headers: { 'Cache-Control': 'no-store' } });

async function leer(store) {
  const { blobs } = await store.list({ prefix: 'v/' });
  return Promise.all(blobs.map(b => store.get(b.key, { type: 'json' })));
}
function conteo(datos) {
  const r = {};
  for (const c in CATS) r[c] = Object.fromEntries(CATS[c].map(n => [n, 0]));
  for (const d of datos) for (const c in CATS) if (d.votos[c] in r[c]) r[c][d.votos[c]]++;
  return r;
}

export default async req => {
  const store = getStore({ name: 'uriawards', consistency: 'strong' });
  if (req.method === 'GET') {
    const { blobs } = await store.list({ prefix: 'v/' });
    const r = { ok: true, total: blobs.length, ahora: Date.now() };
    if (Date.now() >= REVELA) r.resultados = conteo(await leer(store));
    return json(r);
  }
  let q;
  try { q = JSON.parse(await req.text()) || {}; } catch { return json({ ok: false, error: 'Faltan datos.' }); }

  if (q.accion === 'resultados') {
    const clave = (process.env.CLAVE || '').trim().toUpperCase();
    if (!clave || String(q.clave).trim().toUpperCase() !== clave)
      return json({ ok: false, error: 'Clave incorrecta.' });
    const datos = await leer(store);
    return json({ ok: true, resultados: conteo(datos), votantes: datos.map(d => d.nombre) });
  }

  if (Date.now() >= CIERRE) return json({ ok: false, error: 'La votación ya cerró.' });
  const nombre = String(q.nombre || '').trim().slice(0, 40);
  const id = String(q.id || '').replace(/[^a-z0-9]/g, '').slice(0, 40);
  const votos = q.votos || {};
  if (!nombre || !id || !Object.keys(CATS).every(c => CATS[c].includes(votos[c])))
    return json({ ok: false, error: 'Faltan datos.' });

  const repetido = { ok: false, error: 'Ya hay un voto con ese nombre o desde este celular.' };
  const equipo = await store.set('d/' + id, '1', { onlyIfNew: true });
  if (!equipo.modified) return json(repetido);
  const voto = await store.setJSON('v/' + encodeURIComponent(nombre.toLowerCase()), { nombre, votos }, { onlyIfNew: true });
  if (!voto.modified) { await store.delete('d/' + id); return json(repetido); }
  return json({ ok: true });
};

export const config = { path: '/api/votos' };

