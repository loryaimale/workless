import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { bodyLimit } from 'hono/body-limit';

const app = new Hono().basePath('/api');
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const rnd = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async (t) => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));
async function hashPassword(password, sale) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(sale), iterations: 100000 }, key, 256));
}
const testo = (v, max = 120) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const centesimi = (v) => { const n = Math.round(Number(String(v ?? '').replace(',', '.')) * 100); return Number.isFinite(n) && n >= 0 && n <= 1e11 ? n : null; };
const coord = (v, max) => (typeof v === 'number' && Math.abs(v) <= max ? v : null);

app.use('*', bodyLimit({ maxSize: 10 * 1024 }));
app.use('*', async (c, next) => {
  const origin = c.req.header('Origin');
  if (c.req.method !== 'GET') {
    if (origin && origin !== new URL(c.req.url).origin) return c.json({ error: 'Richiesta non consentita' }, 403);
    if (!c.req.header('Content-Type')?.startsWith('application/json')) return c.json({ error: 'Formato non valido' }, 415);
  }
  await next();
  c.header('Cache-Control', 'no-store');
});

async function limita(c, chiave) {
  const da = Date.now() - 15 * 60 * 1000;
  const { n } = await c.env.DB.prepare('SELECT COUNT(*) n FROM tentativi WHERE chiave=? AND quando>?').bind(chiave, da).first();
  if (n >= 10) return true;
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM tentativi WHERE quando<=?').bind(da),
    c.env.DB.prepare('INSERT INTO tentativi VALUES (?,?)').bind(chiave, Date.now()),
  ]);
  return false;
}
async function apriSessione(c, utenteId) {
  const token = rnd(32);
  await c.env.DB.prepare('INSERT INTO sessioni VALUES (?,?,?)').bind(await sha(token), utenteId, Date.now() + 30 * 864e5).run();
  setCookie(c, 'sessione', token, { httpOnly: true, secure: true, sameSite: 'Strict', path: '/', maxAge: 30 * 86400 });
}

app.post('/registrati', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const nome = testo(b.nome, 60), email = testo(b.email).toLowerCase(), password = typeof b.password === 'string' ? b.password : '';
  if (!nome || !/^\S+@\S+\.\S+$/.test(email) || password.length < 10 || password.length > 128) return c.json({ error: 'Inserisci nome, email valida e una password di almeno 10 caratteri' }, 400);
  if (await limita(c, 'reg:' + (c.req.header('CF-Connecting-IP') || 'locale'))) return c.json({ error: 'Troppi tentativi, riprova tra 15 minuti' }, 429);
  const id = crypto.randomUUID(), sale = rnd(16);
  const r = await c.env.DB.prepare('INSERT OR IGNORE INTO utenti VALUES (?,?,?,?,?)').bind(id, nome, email, await hashPassword(password, sale), sale).run();
  if (!r.meta.changes) return c.json({ error: 'Registrazione non riuscita. Hai già un account?' }, 409);
  await apriSessione(c, id);
  return c.json({ nome });
});

app.post('/accedi', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const email = testo(b.email).toLowerCase();
  if (await limita(c, `log:${c.req.header('CF-Connecting-IP') || 'locale'}:${email}`)) return c.json({ error: 'Troppi tentativi, riprova tra 15 minuti' }, 429);
  const u = await c.env.DB.prepare('SELECT * FROM utenti WHERE email=?').bind(email).first();
  const h = await hashPassword(String(b.password || '').slice(0, 128), u?.sale || 'nessuno');
  if (!u || h !== u.hash) return c.json({ error: 'Email o password errate' }, 401);
  await apriSessione(c, u.id);
  return c.json({ nome: u.nome });
});

app.use('*', async (c, next) => {
  const token = getCookie(c, 'sessione');
  const u = token && await c.env.DB.prepare('SELECT u.id, u.nome FROM sessioni s JOIN utenti u ON u.id=s.utente_id WHERE s.token=? AND s.scade>?').bind(await sha(token), Date.now()).first();
  if (!u) return c.json({ error: 'Accedi per continuare' }, 401);
  c.set('utente', u);
  await next();
});

app.get('/io', (c) => c.json({ nome: c.get('utente').nome }));
app.post('/esci', async (c) => {
  await c.env.DB.prepare('DELETE FROM sessioni WHERE token=?').bind(await sha(getCookie(c, 'sessione'))).run();
  deleteCookie(c, 'sessione', { path: '/', secure: true });
  return c.json({ ok: true });
});

const mio = (c) => c.env.DB.prepare('SELECT * FROM cantieri WHERE id=? AND utente_id=?').bind(c.req.param('id'), c.get('utente').id).first();

app.get('/cantieri', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT c.*, COALESCE(SUM(s.importo),0) speso FROM cantieri c LEFT JOIN spese s ON s.cantiere_id=c.id WHERE c.utente_id=? GROUP BY c.id ORDER BY c.nome').bind(c.get('utente').id).all();
  return c.json(results);
});
app.post('/cantieri', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const nome = testo(b.nome, 80), budget = centesimi(b.budget);
  if (!nome || budget === null) return c.json({ error: 'Controlla nome e budget' }, 400);
  await c.env.DB.prepare('INSERT INTO cantieri VALUES (?,?,?,?,?,?,?)').bind(crypto.randomUUID(), c.get('utente').id, nome, testo(b.indirizzo, 200), coord(b.lat, 90), coord(b.lng, 180), budget).run();
  return c.json({ ok: true });
});
app.post('/cantieri/:id/elimina', async (c) => {
  if (!(await mio(c))) return c.json({ error: 'Cantiere non trovato' }, 404);
  const id = c.req.param('id');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM spese WHERE cantiere_id=?').bind(id),
    c.env.DB.prepare('DELETE FROM cantieri WHERE id=?').bind(id),
  ]);
  return c.json({ ok: true });
});
app.get('/cantieri/:id/spese', async (c) => {
  if (!(await mio(c))) return c.json({ error: 'Cantiere non trovato' }, 404);
  const { results } = await c.env.DB.prepare('SELECT * FROM spese WHERE cantiere_id=? ORDER BY data DESC').bind(c.req.param('id')).all();
  return c.json(results);
});
app.post('/cantieri/:id/spese', async (c) => {
  if (!(await mio(c))) return c.json({ error: 'Cantiere non trovato' }, 404);
  const b = await c.req.json().catch(() => ({}));
  const importo = centesimi(b.importo);
  if (!['Materiali', 'Manodopera', 'Trasporto', 'Varie'].includes(b.categoria) || !importo) return c.json({ error: 'Controlla categoria e importo' }, 400);
  await c.env.DB.prepare('INSERT INTO spese VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(), c.req.param('id'), b.categoria, importo, testo(b.descrizione, 200), Date.now()).run();
  return c.json({ ok: true });
});

app.onError((e, c) => { console.error(e); return c.json({ error: 'Errore del server' }, 500); });
export default app;
