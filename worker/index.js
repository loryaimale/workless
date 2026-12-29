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

const MB = 1024 * 1024;
const TIPI = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];
const caricamento = (c) => c.req.method === 'POST' && /^\/api\/cantieri\/[^/]+\/file$/.test(c.req.path);
const piccolo = bodyLimit({ maxSize: 10 * 1024 });
app.use('*', (c, next) => (caricamento(c) ? next() : piccolo(c, next)));
app.use('*', async (c, next) => {
  const origin = c.req.header('Origin');
  if (c.req.method !== 'GET') {
    if (origin && origin !== new URL(c.req.url).origin) return c.json({ error: 'Richiesta non consentita' }, 403);
    const atteso = caricamento(c) ? c.req.header('X-Nome-File') : c.req.header('Content-Type')?.startsWith('application/json');
    if (!atteso) return c.json({ error: 'Formato non valido' }, 415);
  }
  await next();
  c.header('Cache-Control', 'no-store');
});

// EMAIL_AMMESSE: email dell'amministratore, impostata come Secret su Cloudflare
const amministratore = (c, email) => (c.env.EMAIL_AMMESSE || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean).includes(email);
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
  if (!amministratore(c, email) && !(await c.env.DB.prepare('SELECT 1 x FROM inviti WHERE email=?').bind(email).first())) return c.json({ error: 'Iscrizione solo su invito: chiedi di essere invitato' }, 403);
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
  const u = token && await c.env.DB.prepare('SELECT u.id, u.nome, u.email FROM sessioni s JOIN utenti u ON u.id=s.utente_id WHERE s.token=? AND s.scade>?').bind(await sha(token), Date.now()).first();
  if (!u) return c.json({ error: 'Accedi per continuare' }, 401);
  c.set('utente', u);
  await next();
});

app.get('/io', (c) => c.json({ nome: c.get('utente').nome, admin: amministratore(c, c.get('utente').email) }));

app.use('/inviti/*', async (c, next) => {
  if (!amministratore(c, c.get('utente').email)) return c.json({ error: 'Non autorizzato' }, 403);
  await next();
});
app.get('/inviti/lista', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT i.email, u.id IS NOT NULL iscritto FROM inviti i LEFT JOIN utenti u ON u.email=i.email ORDER BY i.email').all();
  return c.json(results);
});
app.post('/inviti/aggiungi', async (c) => {
  const email = testo((await c.req.json().catch(() => ({}))).email).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return c.json({ error: 'Email non valida' }, 400);
  await c.env.DB.prepare('INSERT OR IGNORE INTO inviti VALUES (?,?)').bind(email, Date.now()).run();
  return c.json({ ok: true });
});
app.post('/inviti/elimina', async (c) => {
  const email = testo((await c.req.json().catch(() => ({}))).email).toLowerCase();
  await c.env.DB.prepare('DELETE FROM inviti WHERE email=?').bind(email).run();
  return c.json({ ok: true });
});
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
  const { results } = await c.env.DB.prepare('SELECT id FROM allegati WHERE cantiere_id=?').bind(id).all();
  for (let i = 0; i < results.length; i += 1000) await c.env.FILE.delete(results.slice(i, i + 1000).map((f) => f.id));
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM allegati WHERE cantiere_id=?').bind(id),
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

app.get('/cantieri/:id/file', async (c) => {
  if (!(await mio(c))) return c.json({ error: 'Cantiere non trovato' }, 404);
  const { results } = await c.env.DB.prepare('SELECT id, nome, tipo, dimensione, data FROM allegati WHERE cantiere_id=? ORDER BY data DESC').bind(c.req.param('id')).all();
  return c.json(results);
});
app.post('/cantieri/:id/file', async (c) => {
  if (!(await mio(c))) return c.json({ error: 'Cantiere non trovato' }, 404);
  const tipo = c.req.header('Content-Type') || '';
  if (!TIPI.includes(tipo)) return c.json({ error: 'Puoi caricare solo foto e PDF' }, 415);
  const troppo = () => c.json({ error: 'File troppo grande: massimo 10 MB' }, 413);
  if (Number(c.req.header('Content-Length')) > 10 * MB) return troppo();
  const dati = await c.req.arrayBuffer();
  if (dati.byteLength > 10 * MB) return troppo();
  // tetto totale sotto i 10 GB gratuiti di R2
  const { tot } = await c.env.DB.prepare('SELECT COALESCE(SUM(dimensione),0) tot FROM allegati').first();
  if (tot + dati.byteLength > 9 * 1024 * MB) return c.json({ error: 'Spazio di archiviazione esaurito' }, 507);
  let nome = 'file';
  try { nome = testo(decodeURIComponent(c.req.header('X-Nome-File')), 150) || nome; } catch {}
  const id = crypto.randomUUID();
  await c.env.FILE.put(id, dati);
  await c.env.DB.prepare('INSERT INTO allegati VALUES (?,?,?,?,?,?)').bind(id, c.req.param('id'), nome, tipo, dati.byteLength, Date.now()).run();
  return c.json({ ok: true });
});
const mioFile = (c) => c.env.DB.prepare('SELECT a.* FROM allegati a JOIN cantieri c ON c.id=a.cantiere_id WHERE a.id=? AND c.utente_id=?').bind(c.req.param('id'), c.get('utente').id).first();
app.get('/file/:id', async (c) => {
  const f = await mioFile(c);
  const o = f && await c.env.FILE.get(f.id);
  if (!o) return c.json({ error: 'File non trovato' }, 404);
  const inLinea = ['image/jpeg', 'image/png', 'image/webp'].includes(f.tipo);
  return c.body(o.body, 200, {
    'Content-Type': f.tipo,
    'Content-Disposition': `${inLinea ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.nome)}`,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
});
app.post('/file/:id/elimina', async (c) => {
  const f = await mioFile(c);
  if (!f) return c.json({ error: 'File non trovato' }, 404);
  await c.env.FILE.delete(f.id);
  await c.env.DB.prepare('DELETE FROM allegati WHERE id=?').bind(f.id).run();
  return c.json({ ok: true });
});

const corpo = (c) => c.req.json().catch(() => ({}));
app.get('/contatti', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id, nome, ruolo, telefono FROM contatti WHERE utente_id=? ORDER BY nome').bind(c.get('utente').id).all();
  return c.json(results);
});
app.post('/contatti/elimina', async (c) => {
  const b = await corpo(c);
  await c.env.DB.prepare('DELETE FROM contatti WHERE id=? AND utente_id=?').bind(testo(b.id), c.get('utente').id).run();
  return c.json({ ok: true });
});
app.get('/cantieri/:id/contatti', async (c) => {
  if (!(await mio(c))) return c.json({ error: 'Cantiere non trovato' }, 404);
  const { results } = await c.env.DB.prepare('SELECT k.id, k.nome, k.ruolo, k.telefono FROM cantiere_contatti x JOIN contatti k ON k.id=x.contatto_id WHERE x.cantiere_id=? ORDER BY k.nome').bind(c.req.param('id')).all();
  return c.json(results);
});
app.post('/cantieri/:id/contatti', async (c) => {
  if (!(await mio(c))) return c.json({ error: 'Cantiere non trovato' }, 404);
  const b = await corpo(c), utente = c.get('utente').id;
  let id = testo(b.contatto);
  if (id) {
    if (!(await c.env.DB.prepare('SELECT 1 x FROM contatti WHERE id=? AND utente_id=?').bind(id, utente).first())) return c.json({ error: 'Contatto non trovato' }, 404);
  } else {
    const nome = testo(b.nome, 80), telefono = testo(b.telefono, 30);
    if (!nome || !/^\+?[0-9 ().\/-]{5,}$/.test(telefono)) return c.json({ error: 'Inserisci nome e un numero di telefono valido' }, 400);
    id = crypto.randomUUID();
    await c.env.DB.prepare('INSERT INTO contatti VALUES (?,?,?,?,?)').bind(id, utente, nome, testo(b.ruolo, 60), telefono).run();
  }
  await c.env.DB.prepare('INSERT OR IGNORE INTO cantiere_contatti VALUES (?,?)').bind(c.req.param('id'), id).run();
  return c.json({ ok: true });
});
app.post('/cantieri/:id/contatti/togli', async (c) => {
  if (!(await mio(c))) return c.json({ error: 'Cantiere non trovato' }, 404);
  const b = await corpo(c);
  await c.env.DB.prepare('DELETE FROM cantiere_contatti WHERE cantiere_id=? AND contatto_id=?').bind(c.req.param('id'), testo(b.contatto)).run();
  return c.json({ ok: true });
});

app.onError((e, c) => { console.error(e); return c.json({ error: 'Errore del server' }, 500); });
export default app;
