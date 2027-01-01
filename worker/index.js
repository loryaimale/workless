import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { bodyLimit } from 'hono/body-limit';
import { backup, statoBackup } from './backup.js';
import { opzioniNuova, registra, opzioniAccesso, riconosci } from './passkey.js';
import { configurato, nuovoSegreto, verifica, nuoviCodici, pulito } from './codice.js';
import { UNITA_PREV, ALIQUOTE, leggiNumero, totali } from '../src/calcolo.js';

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
// importi scritti all'italiana: "48.000" vuol dire quarantottomila
const centesimi = (v) => { const t = String(v ?? '').trim(); const n = Math.round((t ? leggiNumero(t) : 0) * 100); return Number.isFinite(n) && n >= 0 && n <= 1e11 ? n : null; };
const coord = (v, max) => (typeof v === 'number' && Math.abs(v) <= max ? v : null);

const MB = 1024 * 1024;
const TIPI = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];
const caricamento = (c) => c.req.method === 'POST' && /^\/api\/(cantieri|clienti)\/[^/]+\/file$/.test(c.req.path) || (c.req.method === 'POST' && c.req.path === '/api/azienda/logo');
const piccolo = bodyLimit({ maxSize: 10 * 1024 });
const medio = bodyLimit({ maxSize: 200 * 1024 }); // un preventivo ha molte righe
app.use('*', (c, next) => (caricamento(c) ? next() : /^\/api\/preventivi(\/|$)/.test(c.req.path) ? medio(c, next) : piccolo(c, next)));
app.use('*', async (c, next) => {
  const origin = c.req.header('Origin');
  if (c.req.method !== 'GET') {
    if (origin && origin !== new URL(c.req.url).origin) return c.json({ error: 'Richiesta non consentita' }, 403);
    const atteso = caricamento(c) ? c.req.header('X-Nome-File') : c.req.header('Content-Type')?.startsWith('application/json');
    if (!atteso) return c.json({ error: 'Formato non valido' }, 415);
  }
  await next();
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Strict-Transport-Security', 'max-age=31536000');
});

// EMAIL_AMMESSE: email dell'amministratore, impostata come Secret su Cloudflare
const amministratore = (c, email) => (c.env.EMAIL_AMMESSE || '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean).includes(email);
async function limita(c, chiave, massimo = 10) {
  const da = Date.now() - 15 * 60 * 1000;
  await c.env.DB.prepare('DELETE FROM tentativi WHERE quando<=?').bind(da).run();
  // conteggio e inserimento in un'unica istruzione: richieste simultanee non superano il limite
  const r = await c.env.DB.prepare('INSERT INTO tentativi SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM tentativi WHERE chiave=?1 AND quando>?3) < ?4').bind(chiave, Date.now(), da, massimo).run();
  return !r.meta.changes;
}
// EMAIL_AMMESSE è l'Host: gestisce le aziende e lavora nella propria ('prima')
const RUOLI = ['operaio', 'ufficio', 'amministrazione'];
const MIA = 'prima';
// ruolo e azienda della persona, oppure null se non può entrare (invito tolto o azienda sospesa)
async function accessoDi(c, email) {
  if (amministratore(c, email)) return { ruolo: 'admin', azienda: MIA };
  const i = await c.env.DB.prepare('SELECT i.ruolo, i.azienda_id azienda FROM inviti i JOIN aziende a ON a.id=i.azienda_id WHERE i.email=? AND a.attiva=1').bind(email).first();
  return i || null;
}
// crea l'invito; a chi non ha un account serve il codice contenuto nel link.
// Falso se l'email appartiene già a un'altra azienda (una email, una azienda)
async function invita(c, email, azienda) {
  if (amministratore(c, email)) return false;
  await c.env.DB.prepare('INSERT OR IGNORE INTO inviti (email,data,codice,azienda_id) VALUES (?1,?2,CASE WHEN EXISTS (SELECT 1 FROM utenti WHERE email=?1) THEN NULL ELSE ?3 END,?4)').bind(email, Date.now(), rnd(16), azienda).run();
  return !!(await c.env.DB.prepare('SELECT 1 x FROM inviti WHERE email=? AND azienda_id=?').bind(email, azienda).first());
}
const ALTRA = 'Questa email non si può invitare: è già usata altrove';
// nome leggibile del dispositivo, ricavato dal browser
const dispositivo = (c) => {
  const a = c.req.header('User-Agent') || '';
  const cosa = ['iPhone', 'iPad', 'Android', 'Macintosh', 'Windows', 'Linux'].find((n) => a.includes(n)) || 'Dispositivo';
  const con = [['Edg', 'Edge'], ['Firefox', 'Firefox'], ['FxiOS', 'Firefox'], ['CriOS', 'Chrome'], ['Chrome', 'Chrome'], ['Safari', 'Safari']].find(([k]) => a.includes(k));
  return `${cosa === 'Macintosh' ? 'Mac' : cosa}${con ? ` · ${con[1]}` : ''}`;
};
async function apriSessione(c, utenteId, metodo = 'password') {
  const token = rnd(32), ora = Date.now();
  await c.env.DB.prepare('INSERT INTO sessioni (token,utente_id,scade,creata,usata,dispositivo,metodo) VALUES (?,?,?,?,?,?,?)').bind(await sha(token), utenteId, ora + 30 * 864e5, ora, ora, dispositivo(c), metodo).run();
  setCookie(c, 'sessione', token, { httpOnly: true, secure: true, sameSite: 'Strict', path: '/', maxAge: 30 * 86400 });
}

// ---- codice a 6 cifre ----
const fattore = (c, id) => c.env.DB.prepare('SELECT * FROM due_fattori WHERE utente_id=?').bind(id).first();
// accetta il codice dell'app (mai due volte lo stesso) oppure un codice di emergenza (usa e getta)
async function codiceGiusto(c, f, codice) {
  const v = pulito(codice);
  if (/^\d{6}$/.test(v)) {
    const passo = await verifica(c.env, f.segreto, v);
    return !!passo && !!(await c.env.DB.prepare('UPDATE due_fattori SET ultimo=?1 WHERE utente_id=?2 AND ultimo<?1').bind(passo, f.utente_id).run()).meta.changes;
  }
  return !!(await c.env.DB.prepare('DELETE FROM codici_emergenza WHERE utente_id=? AND hash=?').bind(f.utente_id, await sha(v)).run()).meta.changes;
}
async function salvaCodici(c, id) {
  const codici = nuoviCodici(), db = c.env.DB;
  const hash = await Promise.all(codici.map((x) => sha(pulito(x))));
  await db.batch([db.prepare('DELETE FROM codici_emergenza WHERE utente_id=?').bind(id), ...hash.map((h) => db.prepare('INSERT INTO codici_emergenza VALUES (?,?)').bind(id, h))]);
  return codici;
}
// per chi ha perso il telefono: si toglie il codice e la persona esce ovunque
async function azzeraCodice(c, email) {
  const db = c.env.DB, chi = '(SELECT id FROM utenti WHERE email=?)';
  await db.batch(['due_fattori', 'codici_emergenza', 'passkey', 'sessioni'].map((t) => db.prepare(`DELETE FROM ${t} WHERE utente_id IN ${chi}`).bind(email)));
}

app.post('/registrati', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const nome = testo(b.nome, 60), email = testo(b.email).toLowerCase(), password = typeof b.password === 'string' ? b.password : '';
  if (!nome || !/^\S+@\S+\.\S+$/.test(email) || password.length < 10 || password.length > 128) return c.json({ error: 'Inserisci nome, email valida e una password di almeno 10 caratteri' }, 400);
  if (await limita(c, 'reg:' + (c.req.header('CF-Connecting-IP') || 'locale'))) return c.json({ error: 'Troppi tentativi, riprova tra 15 minuti' }, 429);
  if (!amministratore(c, email) && !(await c.env.DB.prepare('SELECT 1 x FROM inviti i JOIN aziende a ON a.id=i.azienda_id WHERE i.email=? AND i.codice=? AND a.attiva=1').bind(email, testo(b.codice, 64)).first())) return c.json({ error: 'Per registrarti apri il link di invito che hai ricevuto, oppure chiedine uno nuovo' }, 403);
  const id = crypto.randomUUID(), sale = rnd(16);
  const r = await c.env.DB.prepare('INSERT OR IGNORE INTO utenti VALUES (?,?,?,?,?)').bind(id, nome, email, await hashPassword(password, sale), sale).run();
  if (!r.meta.changes) return c.json({ error: 'Registrazione non riuscita. Hai già un account?' }, 409);
  await c.env.DB.prepare('UPDATE inviti SET codice=NULL WHERE email=?').bind(email).run();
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
  if (!(await accessoDi(c, u.email))) return c.json({ error: 'Il tuo accesso è stato disattivato' }, 403);
  const f = await fattore(c, u.id);
  if (f?.attivo) {
    if (!b.codice) return c.json({ serveCodice: true });
    if (await limita(c, 'cod:' + u.id)) return c.json({ error: 'Troppi tentativi, riprova tra 15 minuti' }, 429);
    if (!(await codiceGiusto(c, f, b.codice))) return c.json({ error: 'Codice non valido' }, 401);
  }
  await apriSessione(c, u.id);
  return c.json({ nome: u.nome });
});

// Face ID / impronta: vale da sola, perché unisce il dispositivo e il riconoscimento della persona
app.post('/passkey/accesso/inizia', async (c) => {
  // più largo del limite delle password: un ufficio intero esce dallo stesso indirizzo
  if (await limita(c, 'pk:' + (c.req.header('CF-Connecting-IP') || 'locale'), 40)) return c.json({ error: 'Troppi tentativi, riprova tra 15 minuti' }, 429);
  return c.json(await opzioniAccesso(c));
});
app.post('/passkey/accesso', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const u = await riconosci(c, b.risposta);
  if (!u) return c.json({ error: 'Accesso non riconosciuto. Entra con email e password' }, 401);
  if (!(await accessoDi(c, u.email))) return c.json({ error: 'Il tuo accesso è stato disattivato' }, 403);
  await apriSessione(c, u.id, 'passkey');
  return c.json({ nome: u.nome });
});

// ---- link per reimpostare la password ----
const validaPassword = (p) => typeof p === 'string' && p.length >= 10 && p.length <= 128;
async function cambiaPassword(c, id, password, tieni = '') {
  const sale = rnd(16), db = c.env.DB;
  await db.batch([
    db.prepare('UPDATE utenti SET hash=?, sale=? WHERE id=?').bind(await hashPassword(password, sale), sale, id),
    db.prepare('DELETE FROM sessioni WHERE utente_id=? AND token<>?').bind(id, tieni),
    db.prepare('DELETE FROM reimposta WHERE utente_id=?').bind(id),
  ]);
}
app.post('/password/reimposta', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  if (await limita(c, 'rei:' + (c.req.header('CF-Connecting-IP') || 'locale'), 20)) return c.json({ error: 'Troppi tentativi, riprova tra 15 minuti' }, 429);
  const hash = await sha(testo(b.token, 64));
  const u = await c.env.DB.prepare('SELECT u.id, u.email FROM reimposta r JOIN utenti u ON u.id=r.utente_id WHERE r.hash=? AND r.scade>?').bind(hash, Date.now()).first();
  if (!u || !(await accessoDi(c, u.email))) return c.json({ error: 'Link scaduto o già usato: chiedine uno nuovo' }, 410);
  if (!validaPassword(b.password)) return c.json({ error: 'La password deve avere almeno 10 caratteri' }, 400);
  const f = await fattore(c, u.id);
  if (f?.attivo) {
    if (!b.codice) return c.json({ serveCodice: true });
    if (await limita(c, 'cod:' + u.id)) return c.json({ error: 'Troppi tentativi, riprova tra 15 minuti' }, 429);
    if (!(await codiceGiusto(c, f, b.codice))) return c.json({ error: 'Codice non valido' }, 401);
  }
  // il link si consuma una volta sola, anche con due richieste insieme
  if (!(await c.env.DB.prepare('DELETE FROM reimposta WHERE hash=?').bind(hash).run()).meta.changes) return c.json({ error: 'Link già usato' }, 410);
  await cambiaPassword(c, u.id, b.password);
  return c.json({ ok: true });
});

app.use('*', async (c, next) => {
  const token = getCookie(c, 'sessione');
  const u = token && await c.env.DB.prepare('SELECT u.id, u.nome, u.email, s.token, s.usata, s.creata, s.metodo FROM sessioni s JOIN utenti u ON u.id=s.utente_id WHERE s.token=? AND s.scade>?').bind(await sha(token), Date.now()).first();
  const a = u && await accessoDi(c, u.email);
  if (!a) return c.json({ error: 'Accedi per continuare' }, 401);
  c.set('utente', u);
  c.set('ruolo', a.ruolo);
  c.set('azienda', a.azienda);
  if (Date.now() - (u.usata || 0) > 36e5) await c.env.DB.prepare('UPDATE sessioni SET usata=? WHERE token=?').bind(Date.now(), u.token).run();
  // Host e responsabili devono avere il codice: finché non lo attivano non vedono altro
  if ((a.ruolo === 'admin' || a.ruolo === 'responsabile') && configurato(c.env) && !/^\/api\/(io|esci|2fa\/(inizia|conferma))$/.test(c.req.path) && !(await fattore(c, u.id))?.attivo) return c.json({ error: 'Attiva prima il codice a 6 cifre' }, 403);
  await next();
});
// capo: comanda nella propria azienda (l'Host nella sua, il responsabile nelle altre)
const host = (c) => c.get('ruolo') === 'admin';
const capo = (c) => host(c) || c.get('ruolo') === 'responsabile';
const az = (c) => c.get('azienda');
app.get('/io', async (c) => {
  const a = await c.env.DB.prepare('SELECT nome FROM aziende WHERE id=?').bind(az(c)).first();
  const { id, nome, email } = c.get('utente');
  const f = await fattore(c, id);
  const rimasti = await c.env.DB.prepare('SELECT COUNT(*) n FROM codici_emergenza WHERE utente_id=?').bind(id).first();
  const codice = { disponibile: configurato(c.env), attivo: !!f?.attivo, obbligatorio: capo(c) && configurato(c.env), emergenza: rimasti.n };
  return c.json({ nome, email, senzaVecchia: appenaConImpronta(c), admin: capo(c), host: host(c), ruolo: c.get('ruolo'), azienda: a?.nome || '', codice });
});

// entrati da poco con Face ID / impronta: si può scegliere una password nuova senza la vecchia
const appenaConImpronta = (c) => c.get('utente').metodo === 'passkey' && Date.now() - c.get('utente').creata < 15 * 60e3;
// password di chi è già dentro, richiesta prima delle operazioni delicate
async function passwordGiusta(c, password) {
  const u = await c.env.DB.prepare('SELECT hash, sale FROM utenti WHERE id=?').bind(c.get('utente').id).first();
  return (await hashPassword(String(password || '').slice(0, 128), u.sale)) === u.hash;
}
app.use('/2fa/*', async (c, next) => {
  if (await limita(c, '2fa:' + c.get('utente').id)) return c.json({ error: 'Troppi tentativi, riprova tra 15 minuti' }, 429);
  await next();
});
app.post('/2fa/inizia', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const { id, email } = c.get('utente');
  if (!configurato(c.env)) return c.json({ error: 'Funzione non ancora configurata' }, 503);
  if (!(await passwordGiusta(c, b.password))) return c.json({ error: 'Password errata' }, 403);
  if ((await fattore(c, id))?.attivo) return c.json({ error: 'Il codice è già attivo' }, 409);
  const { segreto, salvato } = await nuovoSegreto(c.env);
  await c.env.DB.prepare('INSERT INTO due_fattori (utente_id,segreto) VALUES (?1,?2) ON CONFLICT(utente_id) DO UPDATE SET segreto=?2, ultimo=0').bind(id, salvato).run();
  return c.json({ segreto, url: `otpauth://totp/WorkLess:${encodeURIComponent(email)}?secret=${segreto}&issuer=WorkLess` });
});
app.post('/2fa/conferma', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const { id } = c.get('utente');
  const f = await fattore(c, id);
  if (!f || f.attivo) return c.json({ error: 'Ricomincia l’attivazione' }, 409);
  if (!/^\d{6}$/.test(pulito(b.codice)) || !(await codiceGiusto(c, f, b.codice))) return c.json({ error: 'Codice non valido: controlla che sia quello di adesso' }, 400);
  await c.env.DB.prepare('UPDATE due_fattori SET attivo=1 WHERE utente_id=?').bind(id).run();
  // gli altri dispositivi erano entrati senza codice: escono
  await c.env.DB.prepare('DELETE FROM sessioni WHERE utente_id=? AND token<>?').bind(id, await sha(getCookie(c, 'sessione'))).run();
  return c.json({ codici: await salvaCodici(c, id) });
});
app.post('/2fa/nuovi-codici', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const f = await fattore(c, c.get('utente').id);
  if (!f?.attivo || !(await codiceGiusto(c, f, b.codice))) return c.json({ error: 'Codice non valido' }, 400);
  return c.json({ codici: await salvaCodici(c, f.utente_id) });
});
app.post('/2fa/disattiva', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  if (capo(c)) return c.json({ error: 'Per il tuo ruolo il codice è obbligatorio' }, 403);
  if (!(await passwordGiusta(c, b.password))) return c.json({ error: 'Password errata' }, 403);
  const f = await fattore(c, c.get('utente').id);
  if (!f?.attivo || !(await codiceGiusto(c, f, b.codice))) return c.json({ error: 'Codice non valido' }, 400);
  await c.env.DB.batch(['due_fattori', 'codici_emergenza'].map((t) => c.env.DB.prepare(`DELETE FROM ${t} WHERE utente_id=?`).bind(f.utente_id)));
  return c.json({ ok: true });
});

// dalle coordinate alla via, tramite OpenStreetMap (Nominatim)
app.post('/indirizzo', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const lat = coord(b.lat, 90), lng = coord(b.lng, 180);
  if (lat === null || lng === null) return c.json({ error: 'Posizione non valida' }, 400);
  if (await limita(c, 'geo:' + c.get('utente').id)) return c.json({ error: 'Troppe richieste, riprova tra 15 minuti' }, 429);
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=${lat}&lon=${lng}`, { headers: { 'User-Agent': 'WorkLess/1.0 (https://workless.day)', 'Accept-Language': 'it' }, signal: AbortSignal.timeout(6000) });
    const d = await r.json();
    const a = d.address || {};
    const via = [a.road || a.pedestrian || a.square, a.house_number].filter(Boolean).join(' ');
    const citta = a.city || a.town || a.village || a.municipality;
    const indirizzo = testo(via ? [via, citta].filter(Boolean).join(', ') : d.display_name, 120);
    if (indirizzo) return c.json({ indirizzo });
  } catch {}
  return c.json({ error: 'Indirizzo non trovato' }, 502);
});

app.post('/passkey/inizia', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const u = c.get('utente');
  if (await limita(c, '2fa:' + u.id)) return c.json({ error: 'Troppi tentativi, riprova tra 15 minuti' }, 429);
  // serve la password: chi trovasse il telefono aperto non può aggiungere il proprio dito
  if (!(await passwordGiusta(c, b.password))) return c.json({ error: 'Password errata' }, 403);
  return c.json(await opzioniNuova(c, u));
});
app.post('/passkey/registra', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  if (!(await registra(c, c.get('utente'), b.risposta, testo(b.nome, 40) || 'Dispositivo'))) return c.json({ error: 'Attivazione non riuscita, riprova' }, 400);
  return c.json({ ok: true });
});
app.get('/passkey/lista', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id, nome, creata, usata FROM passkey WHERE utente_id=? ORDER BY creata').bind(c.get('utente').id).all();
  return c.json(results);
});
app.post('/passkey/elimina', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const { id } = c.get('utente');
  const r = await c.env.DB.prepare('DELETE FROM passkey WHERE id=? AND utente_id=?').bind(testo(b.id, 1500), id).run();
  // togliendo un dispositivo si esce da tutti gli altri
  if (r.meta.changes) await c.env.DB.prepare('DELETE FROM sessioni WHERE utente_id=? AND token<>?').bind(id, await sha(getCookie(c, 'sessione'))).run();
  return c.json({ ok: true });
});

app.post('/password/cambia', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const u = c.get('utente');
  if (await limita(c, '2fa:' + u.id)) return c.json({ error: 'Troppi tentativi, riprova tra 15 minuti' }, 429);
  if (!appenaConImpronta(c) && !(await passwordGiusta(c, b.vecchia))) return c.json({ error: 'La password attuale non è giusta' }, 403);
  if (!validaPassword(b.password)) return c.json({ error: 'La nuova password deve avere almeno 10 caratteri' }, 400);
  await cambiaPassword(c, u.id, b.password, u.token);
  return c.json({ ok: true });
});
app.get('/dispositivi', async (c) => {
  const { id, token } = c.get('utente');
  const { results } = await c.env.DB.prepare('SELECT substr(token,1,16) id, dispositivo, creata, usata, token=?1 attuale FROM sessioni WHERE utente_id=?2 AND scade>?3 ORDER BY attuale DESC, usata DESC').bind(token, id, Date.now()).all();
  return c.json(results);
});
// senza id: esce da tutti gli altri
app.post('/dispositivi/esci', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const { id, token } = c.get('utente');
  await c.env.DB.prepare("DELETE FROM sessioni WHERE utente_id=?1 AND token<>?2 AND (?3='' OR substr(token,1,16)=?3)").bind(id, token, testo(b.id, 16)).run();
  return c.json({ ok: true });
});

async function creaLink(c, email) {
  const u = await c.env.DB.prepare('SELECT id FROM utenti WHERE email=?').bind(email).first();
  if (!u) return c.json({ error: 'Questa persona non ha ancora un account' }, 409);
  const token = rnd(24), db = c.env.DB;
  await db.batch([
    db.prepare('DELETE FROM reimposta WHERE utente_id=? OR scade<?').bind(u.id, Date.now()),
    db.prepare('INSERT INTO reimposta VALUES (?,?,?)').bind(await sha(token), u.id, Date.now() + 864e5),
  ]);
  return c.json({ token });
}

app.use('/inviti/*', async (c, next) => {
  if (!capo(c)) return c.json({ error: 'Non autorizzato' }, 403);
  await next();
});
app.get('/inviti/lista', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT i.email, i.codice, i.ruolo, u.id IS NOT NULL iscritto, (EXISTS (SELECT 1 FROM due_fattori d WHERE d.utente_id=u.id AND d.attivo=1) OR EXISTS (SELECT 1 FROM passkey k WHERE k.utente_id=u.id)) dueFattori FROM inviti i LEFT JOIN utenti u ON u.email=i.email WHERE i.azienda_id=? ORDER BY i.email').bind(az(c)).all();
  return c.json(results.filter((i) => !amministratore(c, i.email)));
});
// i responsabili li gestisce solo l'Host, dalla pagina Aziende
const NON_CAPI = "email=? AND azienda_id=? AND ruolo<>'responsabile'";
app.post('/inviti/aggiungi', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const email = testo(b.email).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return c.json({ error: 'Email non valida' }, 400);
  if (!(await invita(c, email, az(c)))) return c.json({ error: ALTRA }, 409);
  if (RUOLI.includes(b.ruolo)) await c.env.DB.prepare(`UPDATE inviti SET ruolo=? WHERE ${NON_CAPI}`).bind(b.ruolo, email, az(c)).run();
  return c.json({ ok: true });
});
app.post('/inviti/ruolo', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  if (!RUOLI.includes(b.ruolo)) return c.json({ error: 'Ruolo non valido' }, 400);
  await c.env.DB.prepare(`UPDATE inviti SET ruolo=? WHERE ${NON_CAPI}`).bind(b.ruolo, testo(b.email).toLowerCase(), az(c)).run();
  return c.json({ ok: true });
});
async function togliInvito(c, email, condizione, azienda) {
  const r = await c.env.DB.prepare(`DELETE FROM inviti WHERE ${condizione}`).bind(email, azienda).run();
  if (r.meta.changes) await c.env.DB.prepare('DELETE FROM sessioni WHERE utente_id IN (SELECT id FROM utenti WHERE email=?)').bind(email).run();
}
app.post('/inviti/azzera-codice', async (c) => {
  const email = testo((await c.req.json().catch(() => ({}))).email).toLowerCase();
  if (!(await c.env.DB.prepare(`SELECT 1 x FROM inviti WHERE ${NON_CAPI}`).bind(email, az(c)).first())) return c.json({ error: 'Persona non trovata' }, 404);
  await azzeraCodice(c, email);
  return c.json({ ok: true });
});
app.post('/inviti/reimposta', async (c) => {
  const email = testo((await c.req.json().catch(() => ({}))).email).toLowerCase();
  if (amministratore(c, email) || !(await c.env.DB.prepare(`SELECT 1 x FROM inviti WHERE ${NON_CAPI}`).bind(email, az(c)).first())) return c.json({ error: 'Persona non trovata' }, 404);
  return creaLink(c, email);
});
app.post('/inviti/elimina', async (c) => {
  const email = testo((await c.req.json().catch(() => ({}))).email).toLowerCase();
  await togliInvito(c, email, NON_CAPI, az(c));
  return c.json({ ok: true });
});

// ---- copia di sicurezza: stato e avvio a mano, solo per l'Host ----
app.use('/backup/*', async (c, next) => {
  if (!host(c)) return c.json({ error: 'Non autorizzato' }, 403);
  await next();
});
const riassunto = ({ quando, database, file, mancanti, errore }) => ({ quando, database, file, mancanti, errore });
app.get('/backup/stato', async (c) => c.json(riassunto(await statoBackup(c.env))));
app.post('/backup/esegui', async (c) => {
  if (await limita(c, 'backup')) return c.json({ error: 'Troppe copie ravvicinate, riprova tra 15 minuti' }, 429);
  return c.json(riassunto(await backup(c.env, { tutto: true })));
});

// ---- aziende: solo l'Host, che vede la gestione ma non i dati ----
app.use('/aziende/*', async (c, next) => {
  if (!host(c)) return c.json({ error: 'Non autorizzato' }, 403);
  await next();
});
app.get('/aziende/lista', async (c) => {
  const [a, i] = await c.env.DB.batch([
    c.env.DB.prepare(`SELECT a.id, a.nome, a.attiva, (SELECT COUNT(*) FROM inviti i WHERE i.azienda_id=a.id) utenti, ${SPAZIO('a.id')} spazio FROM aziende a WHERE a.id<>'prima' ORDER BY a.nome COLLATE NOCASE`),
    c.env.DB.prepare("SELECT i.azienda_id, i.email, i.codice, u.id IS NOT NULL iscritto, (EXISTS (SELECT 1 FROM due_fattori d WHERE d.utente_id=u.id AND d.attivo=1) OR EXISTS (SELECT 1 FROM passkey k WHERE k.utente_id=u.id)) dueFattori FROM inviti i LEFT JOIN utenti u ON u.email=i.email WHERE i.ruolo='responsabile' AND i.azienda_id<>'prima' ORDER BY i.email"),
  ]);
  return c.json(a.results.map((x) => ({ ...x, responsabili: i.results.filter((r) => r.azienda_id === x.id) })));
});
const emailValida = (e) => /^\S+@\S+\.\S+$/.test(e);
async function nominaResponsabile(c, email, azienda) {
  if (!(await invita(c, email, azienda))) return false;
  await c.env.DB.prepare("UPDATE inviti SET ruolo='responsabile' WHERE email=? AND azienda_id=?").bind(email, azienda).run();
  return true;
}
app.post('/aziende/nuova', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const nome = testo(b.nome, 120), email = testo(b.email).toLowerCase();
  if (!nome || !emailValida(email)) return c.json({ error: 'Scrivi il nome dell’azienda e l’email del responsabile' }, 400);
  if (amministratore(c, email) || (await c.env.DB.prepare('SELECT 1 x FROM inviti WHERE email=?').bind(email).first())) return c.json({ error: ALTRA }, 409);
  const id = crypto.randomUUID();
  await c.env.DB.prepare('INSERT INTO aziende (id,nome,creata) VALUES (?,?,?)').bind(id, nome, Date.now()).run();
  await nominaResponsabile(c, email, id);
  return c.json({ ok: true });
});
const altraAzienda = (c) => c.env.DB.prepare("SELECT * FROM aziende WHERE id=? AND id<>'prima'").bind(c.req.param('id')).first();
app.post('/aziende/:id/stato', async (c) => {
  const a = await altraAzienda(c);
  if (!a) return c.json({ error: 'Azienda non trovata' }, 404);
  const attiva = (await c.req.json().catch(() => ({}))).attiva === true ? 1 : 0;
  await c.env.DB.prepare('UPDATE aziende SET attiva=? WHERE id=?').bind(attiva, a.id).run();
  // sospendendo, chi è dentro viene fatto uscire
  if (!attiva) await c.env.DB.prepare('DELETE FROM sessioni WHERE utente_id IN (SELECT u.id FROM utenti u JOIN inviti i ON i.email=u.email WHERE i.azienda_id=?)').bind(a.id).run();
  return c.json({ ok: true });
});
app.post('/aziende/:id/responsabile/azzera-codice', async (c) => {
  const a = await altraAzienda(c), email = testo((await c.req.json().catch(() => ({}))).email).toLowerCase();
  if (!a || !(await c.env.DB.prepare("SELECT 1 x FROM inviti WHERE email=? AND azienda_id=? AND ruolo='responsabile'").bind(email, a.id).first())) return c.json({ error: 'Persona non trovata' }, 404);
  await azzeraCodice(c, email);
  return c.json({ ok: true });
});
app.post('/aziende/:id/responsabile/reimposta', async (c) => {
  const a = await altraAzienda(c), email = testo((await c.req.json().catch(() => ({}))).email).toLowerCase();
  if (!a || !(await c.env.DB.prepare("SELECT 1 x FROM inviti WHERE email=? AND azienda_id=? AND ruolo='responsabile'").bind(email, a.id).first())) return c.json({ error: 'Persona non trovata' }, 404);
  return creaLink(c, email);
});
// eliminazione definitiva: solo da sospesa e riscrivendone il nome
app.post('/aziende/:id/elimina', async (c) => {
  const a = await altraAzienda(c);
  if (!a) return c.json({ error: 'Azienda non trovata' }, 404);
  if (a.attiva) return c.json({ error: 'Prima sospendi l’azienda' }, 409);
  const nome = testo((await c.req.json().catch(() => ({}))).nome, 120);
  if (nome !== (a.nome.trim() || 'ELIMINA')) return c.json({ error: 'Il nome scritto non corrisponde' }, 400);
  const db = c.env.DB, di = (sql) => db.prepare(sql).bind(a.id);
  const CANTIERI = '(SELECT id FROM cantieri WHERE azienda_id=?1)', CLIENTI = '(SELECT id FROM clienti WHERE azienda_id=?1)';
  const { results: file } = await di(`SELECT id FROM allegati WHERE cantiere_id IN ${CANTIERI} UNION ALL SELECT id FROM clienti_file WHERE cliente_id IN ${CLIENTI}`).all();
  // account da togliere: chi è invitato o ha inserito qualcosa in questa azienda
  // una condizione per tabella (D1 non accetta lunghe catene di UNION)
  const autori = [['cantieri.utente_id', 'azienda_id=?1'], ['contatti.utente_id', 'azienda_id=?1'], ['clienti.autore_id', 'azienda_id=?1'], ['preventivi.autore_id', 'azienda_id=?1'],
    ...['spese', 'note', 'allegati', 'acquisti', 'fasi', 'dafare', 'lavori_extra'].map((t) => [`${t}.autore_id`, `cantiere_id IN ${CANTIERI}`]), ['dafare.fatto_da', `cantiere_id IN ${CANTIERI}`]]
    .map(([x, dove]) => { const [t, col] = x.split('.'); return `OR id IN (SELECT ${col} FROM ${t} WHERE ${dove} AND ${col} IS NOT NULL)`; }).join(' ');
  const { results: persone } = await di(`SELECT id, email FROM utenti WHERE email IN (SELECT email FROM inviti WHERE azienda_id=?1) ${autori}`).all();
  const chiavi = [...file.map((f) => f.id), ...(a.logo ? [a.logo] : [])];
  for (let i = 0; i < chiavi.length; i += 1000) await c.env.FILE.delete(chiavi.slice(i, i + 1000));
  const ids = JSON.stringify(persone.filter((p) => !amministratore(c, p.email)).map((p) => p.id));
  const SCELTI = '(SELECT value FROM json_each(?1))';
  // chi ha ancora un invito o dei dati altrove tiene il suo account
  const altrove = ['cantieri.utente_id', 'contatti.utente_id', 'clienti.autore_id', 'preventivi.autore_id', 'spese.autore_id', 'note.autore_id', 'allegati.autore_id', 'acquisti.autore_id', 'fasi.autore_id', 'dafare.autore_id', 'dafare.fatto_da', 'lavori_extra.autore_id']
    .map((x) => { const [t, col] = x.split('.'); return `AND NOT EXISTS (SELECT 1 FROM ${t} WHERE ${t}.${col}=utenti.id)`; }).join(' ');
  // tutto in un colpo: o si elimina ogni cosa o niente
  await db.batch([
    ...['allegati', 'spese', 'acquisti', 'note', 'fasi', 'dafare', 'lavori_extra', 'conti', 'membri', 'cantiere_contatti'].map((t) => di(`DELETE FROM ${t} WHERE cantiere_id IN ${CANTIERI}`)),
    di('DELETE FROM cantieri WHERE azienda_id=?'),
    di(`DELETE FROM clienti_file WHERE cliente_id IN ${CLIENTI}`),
    ...['clienti', 'preventivi', 'contatori', 'voci', 'prodotti', 'proposte', 'contatti', 'inviti'].map((t) => di(`DELETE FROM ${t} WHERE azienda_id=?`)),
    db.prepare(`DELETE FROM sessioni WHERE utente_id IN ${SCELTI}`).bind(ids),
    db.prepare(`DELETE FROM utenti WHERE id IN ${SCELTI} ${altrove}`).bind(ids),
    db.prepare(`DELETE FROM messaggi WHERE autore_id IN ${SCELTI} AND autore_id NOT IN (SELECT id FROM utenti)`).bind(ids),
    di('DELETE FROM aziende WHERE id=?'),
  ]);
  return c.json({ ok: true });
});
app.post('/aziende/:id/responsabile', async (c) => {
  const a = await altraAzienda(c), email = testo((await c.req.json().catch(() => ({}))).email).toLowerCase();
  if (!a) return c.json({ error: 'Azienda non trovata' }, 404);
  if (!emailValida(email)) return c.json({ error: 'Email non valida' }, 400);
  if (!(await nominaResponsabile(c, email, a.id))) return c.json({ error: ALTRA }, 409);
  return c.json({ ok: true });
});
app.post('/aziende/:id/responsabile/togli', async (c) => {
  const a = await altraAzienda(c), email = testo((await c.req.json().catch(() => ({}))).email).toLowerCase();
  if (!a) return c.json({ error: 'Azienda non trovata' }, 404);
  await togliInvito(c, email, "email=? AND azienda_id=? AND ruolo='responsabile'", a.id);
  return c.json({ ok: true });
});

app.post('/esci', async (c) => {
  await c.env.DB.prepare('DELETE FROM sessioni WHERE token=?').bind(await sha(getCookie(c, 'sessione'))).run();
  deleteCookie(c, 'sessione', { path: '/', secure: true });
  return c.json({ ok: true });
});

// byte occupati dai file di un'azienda
const SPAZIO = (id) => `((SELECT COALESCE(SUM(f.dimensione),0) FROM allegati f JOIN cantieri q ON q.id=f.cantiere_id WHERE q.azienda_id=${id}) + (SELECT COALESCE(SUM(f.dimensione),0) FROM clienti_file f JOIN clienti k ON k.id=f.cliente_id WHERE k.azienda_id=${id}))`;

// accesso: operaio solo ai cantieri suoi o di squadra; gli altri ruoli a tutti.
// "proprietario" = gestisce il cantiere (voci e squadra): admin, amministrazione e chi l'ha creato
const ACCESSO = '(c.utente_id=?1 OR EXISTS (SELECT 1 FROM membri m WHERE m.cantiere_id=c.id AND m.email=?2))';
const SUO = 'c.azienda_id=?6';
const chi = (c) => { const r = c.get('ruolo'); return { controlla: capo(c) || r === 'amministrazione' ? 1 : 0, tutti: r === 'operaio' ? 0 : 1 }; };
// un intero cantiere lo elimina solo il capo dell'azienda
const eliminabile = (c) => capo(c);
const GESTISCE = '(?4 OR c.utente_id=?1) proprietario, c.utente_id=?1 creato';
const parametri = (c, id) => { const r = chi(c); return [c.get('utente').id, c.get('utente').email, id, r.controlla, r.tutti, az(c)]; };
const mio = (c) => c.env.DB.prepare(`SELECT c.*, ${GESTISCE} FROM cantieri c WHERE c.id=?3 AND ${SUO} AND (?5 OR ${ACCESSO})`).bind(...parametri(c, c.req.param('id'))).first();
const puo = (c, k, autore) => !!k.proprietario || autore === c.get('utente').id;

app.get('/cantieri', async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT c.*, ${GESTISCE}, (SELECT nome FROM utenti WHERE id=c.utente_id) capo, COALESCE(SUM(s.importo),0) speso FROM cantieri c LEFT JOIN spese s ON s.cantiere_id=c.id WHERE ?3 IS NULL AND ${SUO} AND (?5 OR ${ACCESSO}) GROUP BY c.id ORDER BY c.nome`).bind(...parametri(c, null)).all();
  return c.json(results.map((k) => ({ ...k, elimina: eliminabile(c), cambiaBudget: !!chi(c).controlla, utile: capo(c) })));
});
app.post('/cantieri', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const nome = testo(b.nome, 80), budget = centesimi(b.budget);
  if (!nome || budget === null) return c.json({ error: 'Controlla nome e budget' }, 400);
  await c.env.DB.prepare('INSERT INTO cantieri (id,utente_id,nome,indirizzo,lat,lng,budget,azienda_id) VALUES (?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(), c.get('utente').id, nome, testo(b.indirizzo, 200), coord(b.lat, 90), coord(b.lng, 180), budget, az(c)).run();
  return c.json({ ok: true });
});
// nome e indirizzo: chi gestisce il cantiere; budget: solo responsabili e amministrazione
app.post('/cantieri/:id/modifica', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  if (!k.proprietario) return c.json({ error: 'Non autorizzato' }, 403);
  const b = await corpo(c);
  const nome = testo(b.nome, 80), indirizzo = testo(b.indirizzo, 200);
  const budget = chi(c).controlla && b.budget !== undefined ? centesimi(b.budget) : k.budget;
  if (!nome || budget === null) return c.json({ error: 'Controlla nome e budget' }, 400);
  // se l'indirizzo cambia, la vecchia posizione sulla mappa non vale più
  await c.env.DB.prepare('UPDATE cantieri SET nome=?1, lat=CASE WHEN COALESCE(indirizzo,\'\')=?2 THEN lat END, lng=CASE WHEN COALESCE(indirizzo,\'\')=?2 THEN lng END, indirizzo=?2, budget=?3 WHERE id=?4').bind(nome, indirizzo, budget, k.id).run();
  return c.json({ ok: true });
});
app.post('/cantieri/:id/elimina', async (c) => {
  const k = await mio(c);
  if (!k || !eliminabile(c)) return c.json({ error: 'Cantiere non trovato' }, 404);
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
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  const { results } = await c.env.DB.prepare('SELECT s.*, u.nome autore FROM spese s LEFT JOIN utenti u ON u.id=s.autore_id WHERE s.cantiere_id=? ORDER BY s.data DESC').bind(k.id).all();
  return c.json(results.map((s) => ({ ...s, puo: puo(c, k, s.autore_id) })));
});
app.post('/cantieri/:id/spese', async (c) => {
  if (!(await mio(c))) return c.json({ error: 'Cantiere non trovato' }, 404);
  const b = await c.req.json().catch(() => ({}));
  const importo = centesimi(b.importo);
  if (!['Materiali', 'Manodopera', 'Trasporto', 'Varie'].includes(b.categoria) || !importo) return c.json({ error: 'Controlla categoria e importo' }, 400);
  await c.env.DB.prepare('INSERT INTO spese (autore_id,id,cantiere_id,categoria,importo,descrizione,data) VALUES (?,?,?,?,?,?,?)').bind(c.get('utente').id, crypto.randomUUID(), c.req.param('id'), b.categoria, importo, testo(b.descrizione, 200), Date.now()).run();
  return c.json({ ok: true });
});

app.get('/cantieri/:id/file', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  const { results } = await c.env.DB.prepare('SELECT id, nome, tipo, autore_id FROM allegati WHERE cantiere_id=? ORDER BY data DESC').bind(k.id).all();
  return c.json(results.map((f) => ({ ...f, puo: puo(c, k, f.autore_id) })));
});
// controlla e salva il file su R2; la riga nel database la scrive chi chiama
async function riceviFile(c) {
  const tipo = c.req.header('Content-Type') || '';
  if (!TIPI.includes(tipo)) return { risposta: c.json({ error: 'Puoi caricare solo foto e PDF' }, 415) };
  const troppo = () => ({ risposta: c.json({ error: 'File troppo grande: massimo 10 MB' }, 413) });
  if (Number(c.req.header('Content-Length')) > 10 * MB) return troppo();
  const dati = await c.req.arrayBuffer();
  if (dati.byteLength > 10 * MB) return troppo();
  // tetto totale: file e loro copia stanno insieme nei 10 GB gratuiti di R2
  const { tot } = await c.env.DB.prepare('SELECT COALESCE(SUM(dimensione),0) tot FROM (SELECT dimensione FROM allegati UNION ALL SELECT dimensione FROM clienti_file)').first();
  if (tot + dati.byteLength > 4608 * MB) return { risposta: c.json({ error: 'Spazio di archiviazione esaurito' }, 507) };
  if (az(c) !== MIA) {
    const { usato } = await c.env.DB.prepare(`SELECT ${SPAZIO('?1')} usato`).bind(az(c)).first();
    if (usato + dati.byteLength > 1024 * MB) return { risposta: c.json({ error: 'Spazio di archiviazione dell’azienda esaurito' }, 507) };
  }
  let nome = 'file';
  try { nome = testo(decodeURIComponent(c.req.header('X-Nome-File')), 150) || nome; } catch {}
  const id = crypto.randomUUID();
  await c.env.FILE.put(id, dati);
  return { id, nome, tipo, dimensione: dati.byteLength };
}
app.post('/cantieri/:id/file', async (c) => {
  if (!(await mio(c))) return c.json({ error: 'Cantiere non trovato' }, 404);
  const f = await riceviFile(c);
  if (f.risposta) return f.risposta;
  await c.env.DB.prepare('INSERT INTO allegati (autore_id,id,cantiere_id,nome,tipo,dimensione,data) VALUES (?,?,?,?,?,?,?)').bind(c.get('utente').id, f.id, c.req.param('id'), f.nome, f.tipo, f.dimensione, Date.now()).run();
  return c.json({ ok: true });
});
const mioFile = (c) => c.env.DB.prepare(`SELECT a.*, ${GESTISCE} FROM allegati a JOIN cantieri c ON c.id=a.cantiere_id WHERE a.id=?3 AND ${SUO} AND (?5 OR ${ACCESSO})`).bind(...parametri(c, c.req.param('id'))).first();
async function inviaFile(c, f) {
  const o = f && await c.env.FILE.get(f.id);
  if (!o) return c.json({ error: 'File non trovato' }, 404);
  const inLinea = ['image/jpeg', 'image/png', 'image/webp'].includes(f.tipo);
  return c.body(o.body, 200, {
    'Content-Type': f.tipo,
    'Content-Disposition': `${inLinea ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.nome)}`,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  });
}
app.get('/file/:id', async (c) => inviaFile(c, await mioFile(c)));
app.post('/file/:id/elimina', async (c) => {
  const f = await mioFile(c);
  if (!f || !puo(c, f, f.autore_id)) return c.json({ error: 'File non trovato' }, 404);
  await c.env.FILE.delete(f.id);
  await c.env.DB.prepare('DELETE FROM allegati WHERE id=?').bind(f.id).run();
  return c.json({ ok: true });
});

const corpo = (c) => c.req.json().catch(() => ({}));
app.get('/contatti', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id, nome, ruolo, telefono FROM contatti WHERE utente_id=? AND azienda_id=? ORDER BY nome').bind(c.get('utente').id, az(c)).all();
  return c.json(results);
});
// due numeri sono uguali anche se uno ha +39 e l'altro no
const chiaveTel = (t) => String(t).replace(/\D/g, '').replace(/^(00)?39(?=\d{9,10}$)/, '');
app.post('/contatti/importa', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  if (!Array.isArray(b.contatti) || !b.contatti.length || b.contatti.length > 20) return c.json({ error: 'Richiesta non valida' }, 400);
  const utente = c.get('utente').id;
  const { results } = await c.env.DB.prepare('SELECT telefono FROM contatti WHERE utente_id=? AND azienda_id=?').bind(utente, az(c)).all();
  const presenti = new Set(results.map((r) => chiaveTel(r.telefono)));
  const nuovi = [];
  for (const k of b.contatti) {
    const nome = testo(k?.nome, 80), telefono = testo(k?.telefono, 30);
    if (!nome || !/^\+?[0-9 ().\/-]{5,}$/.test(telefono) || presenti.has(chiaveTel(telefono))) continue;
    presenti.add(chiaveTel(telefono));
    nuovi.push(c.env.DB.prepare('INSERT INTO contatti (id,utente_id,nome,ruolo,telefono,azienda_id) VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(), utente, nome, testo(k.ruolo, 60), telefono, az(c)));
  }
  if (nuovi.length) await c.env.DB.batch(nuovi);
  return c.json({ aggiunti: nuovi.length, saltati: b.contatti.length - nuovi.length });
});
app.post('/contatti/elimina', async (c) => {
  const b = await corpo(c);
  await c.env.DB.prepare('DELETE FROM contatti WHERE id=? AND utente_id=? AND azienda_id=?').bind(testo(b.id), c.get('utente').id, az(c)).run();
  return c.json({ ok: true });
});
app.get('/cantieri/:id/contatti', async (c) => {
  const q = await mio(c);
  if (!q) return c.json({ error: 'Cantiere non trovato' }, 404);
  const { results } = await c.env.DB.prepare('SELECT k.id, k.nome, k.ruolo, k.telefono, x.autore_id FROM cantiere_contatti x JOIN contatti k ON k.id=x.contatto_id WHERE x.cantiere_id=? ORDER BY k.nome').bind(q.id).all();
  return c.json(results.map((k) => ({ ...k, puo: puo(c, q, k.autore_id) })));
});
app.post('/cantieri/:id/contatti', async (c) => {
  if (!(await mio(c))) return c.json({ error: 'Cantiere non trovato' }, 404);
  const b = await corpo(c), utente = c.get('utente').id;
  let id = testo(b.contatto);
  if (id) {
    if (!(await c.env.DB.prepare('SELECT 1 x FROM contatti WHERE id=? AND utente_id=? AND azienda_id=?').bind(id, utente, az(c)).first())) return c.json({ error: 'Contatto non trovato' }, 404);
  } else {
    const nome = testo(b.nome, 80), telefono = testo(b.telefono, 30);
    if (!nome || !/^\+?[0-9 ().\/-]{5,}$/.test(telefono)) return c.json({ error: 'Inserisci nome e un numero di telefono valido' }, 400);
    id = crypto.randomUUID();
    await c.env.DB.prepare('INSERT INTO contatti (id,utente_id,nome,ruolo,telefono,azienda_id) VALUES (?,?,?,?,?,?)').bind(id, utente, nome, testo(b.ruolo, 60), telefono, az(c)).run();
  }
  await c.env.DB.prepare('INSERT OR IGNORE INTO cantiere_contatti (cantiere_id,contatto_id,autore_id) VALUES (?,?,?)').bind(c.req.param('id'), id, utente).run();
  return c.json({ ok: true });
});
app.post('/cantieri/:id/contatti/togli', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  const b = await corpo(c);
  await c.env.DB.prepare('DELETE FROM cantiere_contatti WHERE cantiere_id=?1 AND contatto_id=?2 AND (?3 OR autore_id=?4)').bind(k.id, testo(b.contatto), k.proprietario, c.get('utente').id).run();
  return c.json({ ok: true });
});

app.post('/spese/:id/elimina', async (c) => {
  const r = chi(c);
  await c.env.DB.prepare('DELETE FROM spese WHERE id=?1 AND EXISTS (SELECT 1 FROM cantieri z WHERE z.id=spese.cantiere_id AND z.azienda_id=?6) AND (?3 OR EXISTS (SELECT 1 FROM cantieri c WHERE c.id=spese.cantiere_id AND (c.utente_id=?2 OR (spese.autore_id=?2 AND (?4 OR EXISTS (SELECT 1 FROM membri m WHERE m.cantiere_id=c.id AND m.email=?5))))))').bind(c.req.param('id'), c.get('utente').id, r.controlla, r.tutti, c.get('utente').email, az(c)).run();
  return c.json({ ok: true });
});

const squadra = async (c) => (await mio(c))?.proprietario;
app.get('/cantieri/:id/squadra', async (c) => {
  if (!(await squadra(c))) return c.json({ error: 'Non autorizzato' }, 403);
  const { results } = await c.env.DB.prepare('SELECT m.email, CASE WHEN i.email IS NOT NULL THEN u.nome END nome, i.codice FROM membri m LEFT JOIN inviti i ON i.email=m.email AND i.azienda_id=?2 LEFT JOIN utenti u ON u.email=m.email WHERE m.cantiere_id=?1 ORDER BY m.email').bind(c.req.param('id'), az(c)).all();
  // il link di invito lo vede solo il capo dell'azienda
  const admin = capo(c);
  return c.json(results.map((p) => ({ ...p, codice: admin ? p.codice : null })));
});
app.post('/cantieri/:id/squadra', async (c) => {
  if (!(await squadra(c))) return c.json({ error: 'Non autorizzato' }, 403);
  const email = testo((await corpo(c)).email).toLowerCase(), io = c.get('utente').email;
  if (!/^\S+@\S+\.\S+$/.test(email) || email === io) return c.json({ error: 'Inserisci l’email di un’altra persona' }, 400);
  // solo il capo può autorizzare nuove iscrizioni
  if (capo(c) && !amministratore(c, email) && !(await invita(c, email, az(c)))) return c.json({ error: ALTRA }, 409);
  await c.env.DB.prepare('INSERT OR IGNORE INTO membri VALUES (?,?)').bind(c.req.param('id'), email).run();
  return c.json({ ok: true });
});
app.post('/cantieri/:id/squadra/togli', async (c) => {
  if (!(await squadra(c))) return c.json({ error: 'Non autorizzato' }, 403);
  await c.env.DB.prepare('DELETE FROM membri WHERE cantiere_id=? AND email=?').bind(c.req.param('id'), testo((await corpo(c)).email)).run();
  return c.json({ ok: true });
});

const dataValida = (d) => /^20\d\d-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
// aggiunge la persona in rubrica (o riusa quella con lo stesso nome) e la collega al cantiere
async function nuovoResponsabile(c, cantiereId, nome, telefono) {
  const utente = c.get('utente').id;
  const esistente = await c.env.DB.prepare("SELECT id FROM contatti WHERE utente_id=?1 AND lower(nome)=lower(?2) AND (?3='' OR telefono=?3) AND azienda_id=?4").bind(utente, nome, telefono, az(c)).first();
  const id = esistente?.id || crypto.randomUUID();
  if (!esistente) await c.env.DB.prepare('INSERT INTO contatti (id,utente_id,nome,ruolo,telefono,azienda_id) VALUES (?,?,?,?,?,?)').bind(id, utente, nome, '', telefono, az(c)).run();
  await c.env.DB.prepare('INSERT OR IGNORE INTO cantiere_contatti (cantiere_id,contatto_id,autore_id) VALUES (?,?,?)').bind(cantiereId, id, utente).run();
  return id;
}
// restituisce i campi validati di una fase, oppure un messaggio di errore
async function campiFase(c, cantiereId, attuale) {
  const b = await corpo(c);
  const nome = testo(b.nome, 80), inizio = testo(b.inizio, 10), fine = testo(b.fine, 10), contatto = testo(b.contatto) || null;
  if (!nome || !dataValida(inizio) || !dataValida(fine)) return { errore: 'Inserisci nome e date' };
  if (fine < inizio) return { errore: 'La data di fine viene prima dell’inizio' };
  // "nuovo": il responsabile viene creato direttamente dal cronoprogramma
  if (contatto === 'nuovo') {
    const persona = testo(b.nuovoNome, 80), telefono = testo(b.nuovoTelefono, 30);
    if (!persona) return { errore: 'Scrivi il nome del responsabile' };
    if (telefono && !/^\+?[0-9 ().\/-]{5,}$/.test(telefono)) return { errore: 'Numero di telefono non valido' };
    return { valori: [nome, inizio, fine, await nuovoResponsabile(c, cantiereId, persona, telefono)] };
  }
  if (contatto && contatto !== attuale && !(await c.env.DB.prepare('SELECT 1 x FROM cantiere_contatti WHERE cantiere_id=? AND contatto_id=?').bind(cantiereId, contatto).first())) return { errore: 'Il responsabile deve essere un contatto del cantiere' };
  return { valori: [nome, inizio, fine, contatto] };
}
const unaFase = (c, cantiereId) => c.env.DB.prepare('SELECT * FROM fasi WHERE id=? AND cantiere_id=?').bind(c.req.param('fase'), cantiereId).first();

app.get('/cantieri/:id/fasi', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  const { results } = await c.env.DB.prepare('SELECT f.*, x.nome responsabile FROM fasi f LEFT JOIN contatti x ON x.id=f.contatto_id WHERE f.cantiere_id=? ORDER BY f.inizio, f.fine').bind(k.id).all();
  return c.json(results.map((f) => ({ ...f, puo: puo(c, k, f.autore_id) })));
});
app.post('/cantieri/:id/fasi', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  const { valori, errore } = await campiFase(c, k.id);
  if (errore) return c.json({ error: errore }, 400);
  const [nome, inizio, fine, contatto] = valori;
  await c.env.DB.prepare('INSERT INTO fasi (id,cantiere_id,nome,inizio,fine,contatto_id,autore_id) VALUES (?,?,?,?,?,?,?)').bind(crypto.randomUUID(), k.id, nome, inizio, fine, contatto, c.get('utente').id).run();
  return c.json({ ok: true });
});
app.post('/cantieri/:id/fasi/:fase', async (c) => {
  const k = await mio(c);
  const f = k && await unaFase(c, k.id);
  if (!f || !puo(c, k, f.autore_id)) return c.json({ error: 'Fase non trovata' }, 404);
  const { valori, errore } = await campiFase(c, k.id, f.contatto_id);
  if (errore) return c.json({ error: errore }, 400);
  await c.env.DB.prepare('UPDATE fasi SET nome=?, inizio=?, fine=?, contatto_id=? WHERE id=?').bind(...valori, f.id).run();
  return c.json({ ok: true });
});
// lo stato può aggiornarlo chiunque nella squadra
app.post('/cantieri/:id/fasi/:fase/stato', async (c) => {
  const k = await mio(c);
  const f = k && await unaFase(c, k.id);
  const stato = (await corpo(c)).stato;
  if (!f || !['da fare', 'in corso', 'finita'].includes(stato)) return c.json({ error: 'Fase non trovata' }, 404);
  await c.env.DB.prepare('UPDATE fasi SET stato=? WHERE id=?').bind(stato, f.id).run();
  return c.json({ ok: true });
});
app.post('/cantieri/:id/fasi/:fase/elimina', async (c) => {
  const k = await mio(c);
  const f = k && await unaFase(c, k.id);
  if (!f || !puo(c, k, f.autore_id)) return c.json({ error: 'Fase non trovata' }, 404);
  await c.env.DB.prepare('DELETE FROM fasi WHERE id=?').bind(f.id).run();
  return c.json({ ok: true });
});

app.get('/cantieri/:id/note', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  const { results } = await c.env.DB.prepare('SELECT n.id, n.testo, n.data, n.autore_id, u.nome autore FROM note n LEFT JOIN utenti u ON u.id=n.autore_id WHERE n.cantiere_id=? ORDER BY n.data DESC').bind(k.id).all();
  return c.json(results.map((n) => ({ ...n, puo: puo(c, k, n.autore_id) })));
});
app.post('/cantieri/:id/note', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  const scritto = testo((await corpo(c)).testo, 1000);
  if (!scritto) return c.json({ error: 'Scrivi qualcosa nella nota' }, 400);
  await c.env.DB.prepare('INSERT INTO note VALUES (?,?,?,?,?)').bind(crypto.randomUUID(), k.id, scritto, Date.now(), c.get('utente').id).run();
  return c.json({ ok: true });
});
app.post('/cantieri/:id/note/:nota/elimina', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  await c.env.DB.prepare('DELETE FROM note WHERE id=?1 AND cantiere_id=?2 AND (?3 OR autore_id=?4)').bind(c.req.param('nota'), k.id, k.proprietario, c.get('utente').id).run();
  return c.json({ ok: true });
});

// ---- lista acquisti e catalogo prodotti ----
const UNITA = ['pz', 'sacchi', 'scatole', 'm', 'm²', 'm³', 'kg', 'litri'];
const soloCapo = async (c, next) => {
  if (!capo(c)) return c.json({ error: 'Non autorizzato' }, 403);
  await next();
};
const nuovoProdotto = (c, nome, unita) => [
  c.env.DB.prepare('INSERT OR IGNORE INTO prodotti (id,nome,unita,posizione,azienda_id) SELECT ?1,?2,?3,COALESCE(MAX(posizione),0)+1,?4 FROM prodotti WHERE azienda_id=?4').bind(crypto.randomUUID(), nome, unita, az(c)),
  c.env.DB.prepare('DELETE FROM proposte WHERE nome=? AND azienda_id=?').bind(nome, az(c)),
];

app.get('/prodotti', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id, nome, unita FROM prodotti WHERE azienda_id=? ORDER BY posizione, nome').bind(az(c)).all();
  return c.json(results);
});
app.post('/prodotti', soloCapo, async (c) => {
  const b = await corpo(c);
  const nomi = String(b.nomi || '').split('\n').map((x) => testo(x, 80)).filter(Boolean);
  if (!nomi.length || nomi.length > 200 || !UNITA.includes(b.unita)) return c.json({ error: 'Scrivi da 1 a 200 prodotti, uno per riga' }, 400);
  await c.env.DB.batch(nomi.flatMap((n) => nuovoProdotto(c, n, b.unita)));
  return c.json({ ok: true });
});
app.post('/prodotti/:id/elimina', soloCapo, async (c) => {
  await c.env.DB.prepare('DELETE FROM prodotti WHERE id=? AND azienda_id=?').bind(c.req.param('id'), az(c)).run();
  return c.json({ ok: true });
});
app.post('/prodotti/:id/sposta', soloCapo, async (c) => {
  const verso = (await corpo(c)).verso === -1 ? -1 : 1;
  const { results } = await c.env.DB.prepare('SELECT id FROM prodotti WHERE azienda_id=? ORDER BY posizione, nome').bind(az(c)).all();
  const ids = results.map((r) => r.id), da = ids.indexOf(c.req.param('id')), a = da + verso;
  if (da < 0 || a < 0 || a >= ids.length) return c.json({ ok: true });
  [ids[da], ids[a]] = [ids[a], ids[da]];
  await c.env.DB.batch(ids.map((id, i) => c.env.DB.prepare('UPDATE prodotti SET posizione=? WHERE id=?').bind(i + 1, id)));
  return c.json({ ok: true });
});
app.get('/proposte', soloCapo, async (c) => {
  const { results } = await c.env.DB.prepare('SELECT p.id, p.nome, p.unita, u.nome autore FROM proposte p LEFT JOIN utenti u ON u.id=p.autore_id WHERE p.azienda_id=? ORDER BY p.data').bind(az(c)).all();
  return c.json(results);
});
app.post('/proposte/:id/approva', soloCapo, async (c) => {
  const p = await c.env.DB.prepare('SELECT nome, unita FROM proposte WHERE id=? AND azienda_id=?').bind(c.req.param('id'), az(c)).first();
  if (p) await c.env.DB.batch(nuovoProdotto(c, p.nome, p.unita));
  return c.json({ ok: true });
});
app.post('/proposte/:id/ignora', soloCapo, async (c) => {
  await c.env.DB.prepare('DELETE FROM proposte WHERE id=? AND azienda_id=?').bind(c.req.param('id'), az(c)).run();
  return c.json({ ok: true });
});

app.get('/cantieri/:id/acquisti', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  const { results } = await c.env.DB.prepare('SELECT a.id, a.nome, a.quantita, a.unita, a.comprato, a.autore_id, u.nome autore FROM acquisti a LEFT JOIN utenti u ON u.id=a.autore_id WHERE a.cantiere_id=? ORDER BY a.data DESC').bind(k.id).all();
  return c.json(results.map((v) => ({ ...v, puo: puo(c, k, v.autore_id) })));
});
app.post('/cantieri/:id/acquisti', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  const b = await corpo(c), utente = c.get('utente');
  let nome = testo(b.nome, 80);
  const quantita = Number(String(b.quantita ?? '').replace(',', '.'));
  if (!nome || !(quantita > 0 && quantita <= 1e6) || !UNITA.includes(b.unita)) return c.json({ error: 'Controlla prodotto e quantità' }, 400);
  const noto = await c.env.DB.prepare('SELECT nome FROM prodotti WHERE nome=? AND azienda_id=?').bind(nome, az(c)).first();
  if (noto) nome = noto.nome;
  const comandi = [c.env.DB.prepare('INSERT INTO acquisti (id,cantiere_id,nome,quantita,unita,data,autore_id) VALUES (?,?,?,?,?,?,?)').bind(crypto.randomUUID(), k.id, nome, quantita, b.unita, Date.now(), utente.id)];
  // voce fuori catalogo scritta da un operatore: arriva all'amministratore come proposta
  if (!noto && !capo(c)) comandi.push(c.env.DB.prepare('INSERT OR IGNORE INTO proposte (id,nome,unita,autore_id,data,azienda_id) VALUES (?,?,?,?,?,?)').bind(crypto.randomUUID(), nome, b.unita, utente.id, Date.now(), az(c)));
  await c.env.DB.batch(comandi);
  return c.json({ ok: true });
});
// la spunta può metterla chiunque lavori al cantiere
app.post('/cantieri/:id/acquisti/:voce/comprato', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  await c.env.DB.prepare('UPDATE acquisti SET comprato=? WHERE id=? AND cantiere_id=?').bind((await corpo(c)).comprato === true ? 1 : 0, c.req.param('voce'), k.id).run();
  return c.json({ ok: true });
});
app.post('/cantieri/:id/acquisti/:voce/elimina', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  await c.env.DB.prepare('DELETE FROM acquisti WHERE id=?1 AND cantiere_id=?2 AND (?3 OR autore_id=?4)').bind(c.req.param('voce'), k.id, k.proprietario, c.get('utente').id).run();
  return c.json({ ok: true });
});

// ---- utile e lavori aggiuntivi: solo Host e responsabili ----
const STATI_EXTRA = ['Da approvare', 'Accettato', 'Rifiutato'];
const deiConti = async (c) => (capo(c) ? mio(c) : null);
const vietato = (c) => c.json({ error: 'Cantiere non trovato' }, 404);
app.get('/cantieri/:id/utile', async (c) => {
  const k = await deiConti(c);
  if (!k) return vietato(c);
  const conto = await c.env.DB.prepare('SELECT prezzo FROM conti WHERE cantiere_id=?').bind(k.id).first();
  const { n } = await c.env.DB.prepare('SELECT COALESCE(SUM(importo),0) n FROM spese WHERE cantiere_id=?').bind(k.id).first();
  const { results } = await c.env.DB.prepare('SELECT id, descrizione, costo, ricarico, prezzo, stato FROM lavori_extra WHERE cantiere_id=? ORDER BY data DESC').bind(k.id).all();
  return c.json({ prezzo: conto?.prezzo ?? null, budget: k.budget, speso: n, extra: results });
});
app.post('/cantieri/:id/utile/prezzo', async (c) => {
  const k = await deiConti(c);
  if (!k) return vietato(c);
  const prezzo = centesimi((await corpo(c)).prezzo);
  if (prezzo === null) return c.json({ error: 'Controlla il prezzo' }, 400);
  await c.env.DB.prepare('INSERT INTO conti (cantiere_id,prezzo) VALUES (?1,?2) ON CONFLICT(cantiere_id) DO UPDATE SET prezzo=?2').bind(k.id, prezzo).run();
  return c.json({ ok: true });
});
app.post('/cantieri/:id/utile/extra', async (c) => {
  const k = await deiConti(c);
  if (!k) return vietato(c);
  const b = await corpo(c);
  const descrizione = testo(b.descrizione, 300), costo = centesimi(b.costo);
  const ricarico = testo(String(b.ricarico ?? '')) ? leggiNumero(String(b.ricarico).replace('%', '')) : 0;
  if (!descrizione || !costo || !(ricarico >= 0 && ricarico <= 1000)) return c.json({ error: 'Controlla descrizione, costo e ricarico' }, 400);
  const prezzo = testo(String(b.prezzo ?? '')) ? centesimi(b.prezzo) : Math.round(costo * (1 + ricarico / 100));
  if (prezzo === null) return c.json({ error: 'Controlla il prezzo' }, 400);
  await c.env.DB.prepare('INSERT INTO lavori_extra (id,cantiere_id,descrizione,costo,ricarico,prezzo,data,autore_id) VALUES (?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(), k.id, descrizione, costo, ricarico, prezzo, Date.now(), c.get('utente').id).run();
  return c.json({ ok: true });
});
app.post('/cantieri/:id/utile/extra/:voce/stato', async (c) => {
  const k = await deiConti(c);
  if (!k) return vietato(c);
  const { stato } = await corpo(c);
  if (!STATI_EXTRA.includes(stato)) return c.json({ error: 'Stato non valido' }, 400);
  await c.env.DB.prepare('UPDATE lavori_extra SET stato=? WHERE id=? AND cantiere_id=?').bind(stato, c.req.param('voce'), k.id).run();
  return c.json({ ok: true });
});
app.post('/cantieri/:id/utile/extra/:voce/elimina', async (c) => {
  const k = await deiConti(c);
  if (!k) return vietato(c);
  await c.env.DB.prepare('DELETE FROM lavori_extra WHERE id=? AND cantiere_id=?').bind(c.req.param('voce'), k.id).run();
  return c.json({ ok: true });
});

// ---- cose rimaste da fare in cantiere ----
app.get('/cantieri/:id/dafare', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  const { results } = await c.env.DB.prepare('SELECT d.id, d.testo, d.fatto, d.fatto_il, d.autore_id, u.nome autore, f.nome fatto_da FROM dafare d LEFT JOIN utenti u ON u.id=d.autore_id LEFT JOIN utenti f ON f.id=d.fatto_da WHERE d.cantiere_id=? ORDER BY d.fatto, COALESCE(-d.fatto_il, d.data)').bind(k.id).all();
  return c.json(results.map((v) => ({ ...v, puo: puo(c, k, v.autore_id) })));
});
app.post('/cantieri/:id/dafare', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  const voce = testo((await corpo(c)).testo, 200);
  if (!voce) return c.json({ error: 'Scrivi cosa rimane da fare' }, 400);
  await c.env.DB.prepare('INSERT INTO dafare (id,cantiere_id,testo,data,autore_id) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(), k.id, voce, Date.now(), c.get('utente').id).run();
  return c.json({ ok: true });
});
// la spunta può metterla (e toglierla) chiunque lavori al cantiere
app.post('/cantieri/:id/dafare/:voce/fatto', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  const fatto = (await corpo(c)).fatto === true;
  await c.env.DB.prepare('UPDATE dafare SET fatto=?1, fatto_da=?2, fatto_il=?3 WHERE id=?4 AND cantiere_id=?5 AND fatto<>?1').bind(fatto ? 1 : 0, fatto ? c.get('utente').id : null, fatto ? Date.now() : null, c.req.param('voce'), k.id).run();
  return c.json({ ok: true });
});
app.post('/cantieri/:id/dafare/:voce/elimina', async (c) => {
  const k = await mio(c);
  if (!k) return c.json({ error: 'Cantiere non trovato' }, 404);
  await c.env.DB.prepare('DELETE FROM dafare WHERE id=?1 AND cantiere_id=?2 AND (?3 OR autore_id=?4)').bind(c.req.param('voce'), k.id, k.proprietario, c.get('utente').id).run();
  return c.json({ ok: true });
});

// Aiuto: ognuno vede solo i propri messaggi, l'amministratore li vede tutti e risponde
const sonoAdmin = (c) => host(c);
const soloHost = async (c, next) => {
  if (!host(c)) return c.json({ error: 'Non autorizzato' }, 403);
  await next();
};
app.get('/aiuto', async (c) => {
  const admin = sonoAdmin(c);
  const q = `SELECT m.id, m.testo, m.data, m.risposta, m.data_risposta, m.risolto, ${admin ? "u.nome autore, u.email, (SELECT z.nome FROM inviti i JOIN aziende z ON z.id=i.azienda_id WHERE i.email=u.email AND z.id<>'prima') azienda, m.letto_admin=0" : 'm.letto_utente=0'} nuovo FROM messaggi m LEFT JOIN utenti u ON u.id=m.autore_id ${admin ? '' : 'WHERE m.autore_id=?'} ORDER BY m.data DESC LIMIT 200`;
  const s = c.env.DB.prepare(q);
  const { results } = await (admin ? s : s.bind(c.get('utente').id)).all();
  return c.json(results);
});
app.get('/aiuto/nuovi', async (c) => {
  const s = sonoAdmin(c)
    ? c.env.DB.prepare('SELECT COUNT(*) n FROM messaggi WHERE letto_admin=0')
    : c.env.DB.prepare('SELECT COUNT(*) n FROM messaggi WHERE letto_utente=0 AND autore_id=?').bind(c.get('utente').id);
  return c.json(await s.first());
});
app.post('/aiuto', async (c) => {
  const messaggio = testo((await corpo(c)).testo, 2000);
  if (!messaggio) return c.json({ error: 'Scrivi il messaggio' }, 400);
  if (await limita(c, 'aiuto:' + c.get('utente').id)) return c.json({ error: 'Hai inviato troppi messaggi, riprova tra 15 minuti' }, 429);
  await c.env.DB.prepare('INSERT INTO messaggi (id,autore_id,testo,data) VALUES (?,?,?,?)').bind(crypto.randomUUID(), c.get('utente').id, messaggio, Date.now()).run();
  return c.json({ ok: true });
});
// segna come letti solo i messaggi che si sono davvero visti
app.post('/aiuto/letti', async (c) => {
  const ids = (await corpo(c)).ids;
  if (!Array.isArray(ids) || !ids.length) return c.json({ ok: true });
  const admin = sonoAdmin(c);
  await c.env.DB.batch(ids.slice(0, 200).map((id) => admin
    ? c.env.DB.prepare('UPDATE messaggi SET letto_admin=1 WHERE id=?').bind(String(id))
    : c.env.DB.prepare('UPDATE messaggi SET letto_utente=1 WHERE id=? AND autore_id=?').bind(String(id), c.get('utente').id)));
  return c.json({ ok: true });
});
app.post('/aiuto/:id/rispondi', soloHost, async (c) => {
  const risposta = testo((await corpo(c)).risposta, 2000);
  if (!risposta) return c.json({ error: 'Scrivi la risposta' }, 400);
  await c.env.DB.prepare('UPDATE messaggi SET risposta=?, data_risposta=?, letto_utente=0, letto_admin=1 WHERE id=?').bind(risposta, Date.now(), c.req.param('id')).run();
  return c.json({ ok: true });
});
app.post('/aiuto/:id/risolto', soloHost, async (c) => {
  await c.env.DB.prepare('UPDATE messaggi SET risolto=? WHERE id=?').bind((await corpo(c)).risolto ? 1 : 0, c.req.param('id')).run();
  return c.json({ ok: true });
});
app.post('/aiuto/:id/elimina', soloHost, async (c) => {
  await c.env.DB.prepare('DELETE FROM messaggi WHERE id=?').bind(c.req.param('id')).run();
  return c.json({ ok: true });
});

// ---- clienti (CRM): ufficio, amministrazione e admin ----
const STATI_CLIENTE = ['Nuovo contatto', 'Preventivo inviato', 'Accettato', 'Perso'];
app.use('/clienti/*', async (c, next) => {
  if (c.get('ruolo') === 'operaio') return c.json({ error: 'Non autorizzato' }, 403);
  await next();
});
function campiCliente(b) {
  const k = { nome: testo(b.nome, 80), telefono: testo(b.telefono, 30), email: testo(b.email), indirizzo: testo(b.indirizzo, 200), note: testo(b.note, 2000), stato: b.stato || STATI_CLIENTE[0], richiamare: testo(b.richiamare, 10) };
  if (!k.nome) return { errore: 'Scrivi il nome del cliente' };
  if (k.telefono && !/^\+?[0-9 ().\/-]{5,}$/.test(k.telefono)) return { errore: 'Numero di telefono non valido' };
  if (k.email && !/^\S+@\S+\.\S+$/.test(k.email)) return { errore: 'Email non valida' };
  if (!STATI_CLIENTE.includes(k.stato) || (k.richiamare && !dataValida(k.richiamare))) return { errore: 'Controlla stato e data' };
  return { valori: [k.nome, k.telefono, k.email, k.indirizzo, k.note, k.stato, k.richiamare] };
}
const unCliente = (c) => c.env.DB.prepare('SELECT * FROM clienti WHERE id=? AND azienda_id=?').bind(c.req.param('id'), az(c)).first();
app.get('/clienti', async (c) => {
  // il collegamento al cantiere vale solo finché il cantiere esiste
  const { results } = await c.env.DB.prepare('SELECT k.*, q.id cantiere_id FROM clienti k LEFT JOIN cantieri q ON q.id=k.cantiere_id WHERE k.azienda_id=? ORDER BY k.nome COLLATE NOCASE').bind(az(c)).all();
  const elimina = capo(c);
  return c.json(results.map((k) => ({ ...k, elimina })));
});
app.post('/clienti', async (c) => {
  const { valori, errore } = campiCliente(await corpo(c));
  if (errore) return c.json({ error: errore }, 400);
  await c.env.DB.prepare('INSERT INTO clienti (nome,telefono,email,indirizzo,note,stato,richiamare,id,autore_id,data,azienda_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)').bind(...valori, crypto.randomUUID(), c.get('utente').id, Date.now(), az(c)).run();
  return c.json({ ok: true });
});
app.post('/clienti/:id', async (c) => {
  const { valori, errore } = campiCliente(await corpo(c));
  if (errore) return c.json({ error: errore }, 400);
  await c.env.DB.prepare('UPDATE clienti SET nome=?, telefono=?, email=?, indirizzo=?, note=?, stato=?, richiamare=? WHERE id=? AND azienda_id=?').bind(...valori, c.req.param('id'), az(c)).run();
  return c.json({ ok: true });
});
app.post('/clienti/:id/elimina', soloCapo, async (c) => {
  const id = c.req.param('id');
  if (!(await unCliente(c))) return c.json({ error: 'Cliente non trovato' }, 404);
  const { results } = await c.env.DB.prepare('SELECT id FROM clienti_file WHERE cliente_id=?').bind(id).all();
  for (let i = 0; i < results.length; i += 1000) await c.env.FILE.delete(results.slice(i, i + 1000).map((f) => f.id));
  await c.env.DB.batch([c.env.DB.prepare('DELETE FROM clienti_file WHERE cliente_id=?').bind(id), c.env.DB.prepare('DELETE FROM clienti WHERE id=?').bind(id)]);
  return c.json({ ok: true });
});
app.post('/clienti/:id/cantiere', async (c) => {
  const k = await unCliente(c), budget = centesimi((await corpo(c)).budget);
  if (!k) return c.json({ error: 'Cliente non trovato' }, 404);
  if (budget === null) return c.json({ error: 'Controlla il budget' }, 400);
  const id = crypto.randomUUID();
  // in un colpo solo: due tocchi ravvicinati non creano due cantieri
  const [r] = await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO cantieri (id,utente_id,nome,indirizzo,lat,lng,budget,azienda_id) SELECT ?1,?2,nome,indirizzo,NULL,NULL,?3,azienda_id FROM clienti WHERE id=?4 AND NOT EXISTS (SELECT 1 FROM cantieri q WHERE q.id=clienti.cantiere_id)').bind(id, c.get('utente').id, budget, k.id),
    c.env.DB.prepare("UPDATE clienti SET cantiere_id=?1, stato='Accettato', richiamare='' WHERE id=?2 AND EXISTS (SELECT 1 FROM cantieri WHERE id=?1)").bind(id, k.id),
  ]);
  if (!r.meta.changes) return c.json({ error: 'Il cantiere di questo cliente esiste già' }, 409);
  return c.json({ ok: true });
});

app.get('/clienti/:id/file', async (c) => {
  if (!(await unCliente(c))) return c.json({ error: 'Cliente non trovato' }, 404);
  const { results } = await c.env.DB.prepare('SELECT id, nome, tipo, autore_id FROM clienti_file WHERE cliente_id=? ORDER BY data DESC').bind(c.req.param('id')).all();
  return c.json(results.map((f) => ({ ...f, puo: !!chi(c).controlla || f.autore_id === c.get('utente').id })));
});
app.post('/clienti/:id/file', async (c) => {
  if (!(await unCliente(c))) return c.json({ error: 'Cliente non trovato' }, 404);
  const f = await riceviFile(c);
  if (f.risposta) return f.risposta;
  await c.env.DB.prepare('INSERT INTO clienti_file (id,cliente_id,nome,tipo,dimensione,data,autore_id) VALUES (?,?,?,?,?,?,?)').bind(f.id, c.req.param('id'), f.nome, f.tipo, f.dimensione, Date.now(), c.get('utente').id).run();
  return c.json({ ok: true });
});
const fileCliente = (c) => c.env.DB.prepare('SELECT f.* FROM clienti_file f JOIN clienti k ON k.id=f.cliente_id WHERE f.id=? AND f.cliente_id=? AND k.azienda_id=?').bind(c.req.param('file'), c.req.param('id'), az(c)).first();
app.get('/clienti/:id/file/:file', async (c) => inviaFile(c, await fileCliente(c)));
app.post('/clienti/:id/file/:file/elimina', async (c) => {
  const f = await fileCliente(c);
  if (!f || !(chi(c).controlla || f.autore_id === c.get('utente').id)) return c.json({ error: 'File non trovato' }, 404);
  await c.env.FILE.delete(f.id);
  await c.env.DB.prepare('DELETE FROM clienti_file WHERE id=?').bind(f.id).run();
  return c.json({ ok: true });
});

// ---- preventivi: ufficio, amministrazione e admin ----
const STATI_PREV = ['Bozza', 'Inviato', 'Accettato', 'Rifiutato'];
const nonOperaio = async (c, next) => {
  if (c.get('ruolo') === 'operaio') return c.json({ error: 'Non autorizzato' }, 403);
  await next();
};
for (const p of ['/preventivi/*', '/voci/*', '/azienda/*']) app.use(p, nonOperaio);

// dati aziendali: li cambiano solo admin e amministrazione
const soloDirezione = async (c, next) => {
  if (!chi(c).controlla) return c.json({ error: 'I dati aziendali li modifica l’amministrazione' }, 403);
  await next();
};
const leggiAzienda = (c) => c.env.DB.prepare('SELECT * FROM aziende WHERE id=?').bind(az(c)).first();
app.get('/azienda', async (c) => {
  const a = await leggiAzienda(c);
  return c.json({ ...a, modifica: !!chi(c).controlla });
});
app.post('/azienda', soloDirezione, async (c) => {
  const b = await corpo(c);
  await c.env.DB.prepare('UPDATE aziende SET nome=?, indirizzo=?, piva=?, telefono=?, email=?, condizioni=? WHERE id=?').bind(testo(b.nome, 120), testo(b.indirizzo, 200), testo(b.piva, 40), testo(b.telefono, 40), testo(b.email), testo(b.condizioni, 3000), az(c)).run();
  return c.json({ ok: true });
});
// posizione e grandezza del logo sul preventivo
app.post('/azienda/stile', soloDirezione, async (c) => {
  const b = await c.req.json().catch(() => ({}));
  if (!['sinistra', 'centro', 'destra'].includes(b.pos) || !Number.isInteger(b.dim) || b.dim < 15 || b.dim > 100) return c.json({ error: 'Impostazioni del logo non valide' }, 400);
  await c.env.DB.prepare('UPDATE aziende SET logo_pos=?, logo_dim=? WHERE id=?').bind(b.pos, b.dim, az(c)).run();
  return c.json({ ok: true });
});

app.post('/azienda/logo', soloDirezione, async (c) => {
  const tipo = c.req.header('Content-Type') || '';
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(tipo)) return c.json({ error: 'Il logo deve essere un’immagine PNG o JPG' }, 415);
  const dati = await c.req.arrayBuffer();
  if (dati.byteLength > MB) return c.json({ error: 'Logo troppo grande: massimo 1 MB' }, 413);
  const vecchio = (await leggiAzienda(c)).logo, id = 'logo-' + crypto.randomUUID();
  await c.env.FILE.put(id, dati);
  await c.env.DB.prepare('UPDATE aziende SET logo=?, logo_tipo=? WHERE id=?').bind(id, tipo, az(c)).run();
  if (vecchio) await c.env.FILE.delete(vecchio);
  return c.json({ ok: true });
});
app.get('/azienda/logo', async (c) => {
  const a = await leggiAzienda(c);
  return inviaFile(c, a.logo ? { id: a.logo, tipo: a.logo_tipo, nome: 'logo' } : null);
});

// riga valida oppure null
function riga(r) {
  const descrizione = testo(r?.descrizione, 500), quantita = leggiNumero(r?.quantita), euro = leggiNumero(r?.prezzo), iva = Number(r?.iva);
  if (!descrizione || !(quantita > 0 && quantita <= 1e6) || !(euro >= 0 && euro <= 1e7) || !UNITA_PREV.includes(r.unita) || !ALIQUOTE.includes(iva)) return null;
  return { descrizione, quantita, unita: r.unita, prezzo: Math.round(euro * 100), iva };
}
async function campiPreventivo(c) {
  const b = await corpo(c);
  const righe = Array.isArray(b.righe) && b.righe.length <= 100 ? b.righe.map(riga) : [];
  if (!righe.length || righe.includes(null)) return { errore: 'Controlla le righe: servono descrizione, quantità e prezzo' };
  const data = testo(b.data, 10), validita = Number(b.validita);
  if (!dataValida(data) || !Number.isInteger(validita) || validita < 1 || validita > 365) return { errore: 'Controlla data e giorni di validità' };
  let cliente = null;
  if (b.cliente_id === 'nuovo') {
    const nome = testo(b.nuovoNome, 80);
    if (!nome) return { errore: 'Scrivi il nome del cliente' };
    cliente = { id: crypto.randomUUID(), nome, indirizzo: testo(b.nuovoIndirizzo, 200), nuovo: true };
  } else cliente = await c.env.DB.prepare('SELECT id, nome, indirizzo FROM clienti WHERE id=? AND azienda_id=?').bind(testo(b.cliente_id), az(c)).first();
  if (!cliente) return { errore: 'Scegli il cliente' };
  const t = totali(righe);
  const comandi = cliente.nuovo ? [c.env.DB.prepare('INSERT INTO clienti (id,nome,indirizzo,autore_id,data,azienda_id) VALUES (?,?,?,?,?,?)').bind(cliente.id, cliente.nome, cliente.indirizzo, c.get('utente').id, Date.now(), az(c))] : [];
  return { cliente, comandi, data, anno: Number(data.slice(0, 4)), valori: [cliente.id, cliente.nome, cliente.indirizzo, data, validita, testo(b.oggetto, 200), testo(b.condizioni, 3000), JSON.stringify(righe), t.imponibile, t.iva, t.totale] };
}
const uscita = (p) => ({ ...p, righe: JSON.parse(p.righe) });
app.get('/preventivi', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT p.*, q.id cantiere_id FROM preventivi p LEFT JOIN cantieri q ON q.id=p.cantiere_id WHERE p.azienda_id=? ORDER BY p.anno DESC, p.numero DESC').bind(az(c)).all();
  const elimina = capo(c);
  return c.json(results.map((p) => ({ ...uscita(p), elimina })));
});
// il numero riparte ogni anno e non viene mai riusato
async function inserisciPreventivo(c, anno, valori, prima = []) {
  const id = crypto.randomUUID();
  await c.env.DB.batch([
    ...prima,
    c.env.DB.prepare('INSERT INTO contatori VALUES (?1,?2,1) ON CONFLICT(azienda_id,anno) DO UPDATE SET ultimo=ultimo+1').bind(az(c), anno),
    c.env.DB.prepare('INSERT INTO preventivi (cliente_id,cliente_nome,cliente_indirizzo,data,validita,oggetto,condizioni,righe,imponibile,iva,totale,id,anno,numero,autore_id,creato,azienda_id) SELECT ?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,ultimo,?14,?15,?16 FROM contatori WHERE anno=?13 AND azienda_id=?16').bind(...valori, id, anno, c.get('utente').id, Date.now(), az(c)),
  ]);
  return id;
}
app.post('/preventivi', async (c) => {
  const p = await campiPreventivo(c);
  if (p.errore) return c.json({ error: p.errore }, 400);
  return c.json({ id: await inserisciPreventivo(c, p.anno, p.valori, p.comandi) });
});
const unPreventivo = (c) => c.env.DB.prepare('SELECT * FROM preventivi WHERE id=? AND azienda_id=?').bind(c.req.param('id'), az(c)).first();
app.post('/preventivi/:id', async (c) => {
  if (!(await unPreventivo(c))) return c.json({ error: 'Preventivo non trovato' }, 404);
  const p = await campiPreventivo(c);
  if (p.errore) return c.json({ error: p.errore }, 400);
  await c.env.DB.batch([...p.comandi, c.env.DB.prepare('UPDATE preventivi SET cliente_id=?, cliente_nome=?, cliente_indirizzo=?, data=?, validita=?, oggetto=?, condizioni=?, righe=?, imponibile=?, iva=?, totale=? WHERE id=?').bind(...p.valori, c.req.param('id'))]);
  return c.json({ id: c.req.param('id') });
});
app.post('/preventivi/:id/stato', async (c) => {
  const stato = (await corpo(c)).stato;
  if (!STATI_PREV.includes(stato)) return c.json({ error: 'Stato non valido' }, 400);
  await c.env.DB.prepare('UPDATE preventivi SET stato=? WHERE id=? AND azienda_id=?').bind(stato, c.req.param('id'), az(c)).run();
  return c.json({ ok: true });
});
app.post('/preventivi/:id/duplica', async (c) => {
  const p = await unPreventivo(c);
  if (!p) return c.json({ error: 'Preventivo non trovato' }, 404);
  const oggi = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
  return c.json({ id: await inserisciPreventivo(c, Number(oggi.slice(0, 4)), [p.cliente_id, p.cliente_nome, p.cliente_indirizzo, oggi, p.validita, p.oggetto, p.condizioni, p.righe, p.imponibile, p.iva, p.totale]) });
});
app.post('/preventivi/:id/cantiere', async (c) => {
  const p = await unPreventivo(c);
  if (!p) return c.json({ error: 'Preventivo non trovato' }, 404);
  const id = crypto.randomUUID(), nome = testo([p.cliente_nome, p.oggetto].filter(Boolean).join(' · '), 80);
  const [r] = await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO cantieri (id,utente_id,nome,indirizzo,lat,lng,budget,azienda_id) SELECT ?1,?2,?3,cliente_indirizzo,NULL,NULL,0,azienda_id FROM preventivi WHERE id=?4 AND NOT EXISTS (SELECT 1 FROM cantieri q WHERE q.id=preventivi.cantiere_id)').bind(id, c.get('utente').id, nome, p.id),
    c.env.DB.prepare('INSERT INTO conti (cantiere_id,prezzo) SELECT ?1,imponibile FROM preventivi WHERE id=?2 AND EXISTS (SELECT 1 FROM cantieri WHERE id=?1)').bind(id, p.id),
    c.env.DB.prepare("UPDATE preventivi SET cantiere_id=?1, stato='Accettato' WHERE id=?2 AND EXISTS (SELECT 1 FROM cantieri WHERE id=?1)").bind(id, p.id),
    c.env.DB.prepare("UPDATE clienti SET stato='Accettato', richiamare='', cantiere_id=CASE WHEN EXISTS (SELECT 1 FROM cantieri q WHERE q.id=clienti.cantiere_id) THEN cantiere_id ELSE ?1 END WHERE id=?2 AND EXISTS (SELECT 1 FROM cantieri WHERE id=?1)").bind(id, p.cliente_id),
  ]);
  if (!r.meta.changes) return c.json({ error: 'Il cantiere di questo preventivo esiste già' }, 409);
  return c.json({ ok: true, cantiere: id });
});
app.post('/preventivi/:id/elimina', soloCapo, async (c) => {
  await c.env.DB.prepare('DELETE FROM preventivi WHERE id=? AND azienda_id=?').bind(c.req.param('id'), az(c)).run();
  return c.json({ ok: true });
});

app.get('/voci', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM voci WHERE azienda_id=? ORDER BY descrizione COLLATE NOCASE').bind(az(c)).all();
  return c.json(results);
});
app.post('/voci', async (c) => {
  const r = riga({ quantita: 1, ...(await corpo(c)) });
  if (!r) return c.json({ error: 'Servono descrizione e prezzo' }, 400);
  // stessa descrizione: si aggiorna il prezzo
  await c.env.DB.prepare('INSERT INTO voci (id,descrizione,unita,prezzo,iva,azienda_id) VALUES (?,?,?,?,?,?) ON CONFLICT(azienda_id,descrizione) DO UPDATE SET unita=excluded.unita, prezzo=excluded.prezzo, iva=excluded.iva').bind(crypto.randomUUID(), r.descrizione, r.unita, r.prezzo, r.iva, az(c)).run();
  return c.json({ ok: true });
});
app.post('/voci/:id/elimina', async (c) => {
  await c.env.DB.prepare('DELETE FROM voci WHERE id=? AND azienda_id=?').bind(c.req.param('id'), az(c)).run();
  return c.json({ ok: true });
});

app.onError((e, c) => { console.error(e); return c.json({ error: 'Errore del server' }, 500); });
export default {
  fetch: app.fetch,
  // chiamata da Cloudflare ogni ora (vedi wrangler.jsonc)
  scheduled: (evento, env, ctx) => ctx.waitUntil(backup(env)),
};
