// Accesso con Face ID / impronta (standard WebAuthn, libreria SimpleWebAuthn)
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { isoBase64URL } from '@simplewebauthn/server/helpers';

// il sito per cui vale la chiave: una passkey di workless.day non funziona su nessun altro indirizzo
const sito = (c) => { const u = new URL(c.req.url); return { rpID: u.hostname, origin: u.origin }; };

async function salvaSfida(db, sfida, utente) {
  await db.batch([
    db.prepare('DELETE FROM sfide WHERE scade<?').bind(Date.now()),
    db.prepare('INSERT INTO sfide VALUES (?,?,?)').bind(sfida, utente, Date.now() + 5 * 60e3),
  ]);
}
// controlla che la richiesta sia stata creata da noi e la consuma
const consuma = (db, utente) => async (sfida) => !!(await db.prepare('DELETE FROM sfide WHERE sfida=? AND utente_id IS ? AND scade>?').bind(sfida, utente, Date.now()).run()).meta.changes;

export async function opzioniNuova(c, utente) {
  const { results } = await c.env.DB.prepare('SELECT id, trasporti FROM passkey WHERE utente_id=?').bind(utente.id).all();
  const o = await generateRegistrationOptions({
    rpName: 'WorkLess', rpID: sito(c).rpID, userName: utente.email, userDisplayName: utente.nome,
    userID: new TextEncoder().encode(utente.id), attestationType: 'none',
    excludeCredentials: results.map((p) => ({ id: p.id, transports: JSON.parse(p.trasporti) })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
  });
  await salvaSfida(c.env.DB, o.challenge, utente.id);
  return o;
}

export async function registra(c, utente, risposta, nome) {
  const { rpID, origin } = sito(c);
  const v = await verifyRegistrationResponse({ response: risposta, expectedChallenge: consuma(c.env.DB, utente.id), expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }).catch(() => null);
  if (!v?.verified) return false;
  const k = v.registrationInfo.credential;
  const r = await c.env.DB.prepare('INSERT OR IGNORE INTO passkey VALUES (?,?,?,?,?,?,?,NULL)').bind(k.id, utente.id, isoBase64URL.fromBuffer(k.publicKey), k.counter, JSON.stringify(k.transports || []), nome, Date.now()).run();
  return !!r.meta.changes;
}

export async function opzioniAccesso(c) {
  const o = await generateAuthenticationOptions({ rpID: sito(c).rpID, userVerification: 'required' });
  await salvaSfida(c.env.DB, o.challenge, null);
  return o;
}

// restituisce l'utente a cui appartiene la chiave, oppure null
export async function riconosci(c, risposta) {
  const p = typeof risposta?.id === 'string' && await c.env.DB.prepare('SELECT * FROM passkey WHERE id=?').bind(risposta.id).first();
  if (!p) return null;
  const { rpID, origin } = sito(c);
  const v = await verifyAuthenticationResponse({
    response: risposta, expectedChallenge: consuma(c.env.DB, null), expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
    credential: { id: p.id, publicKey: isoBase64URL.toBuffer(p.chiave), counter: p.contatore, transports: JSON.parse(p.trasporti) },
  }).catch(() => null);
  if (!v?.verified) return null;
  await c.env.DB.prepare('UPDATE passkey SET contatore=?, usata=? WHERE id=?').bind(v.authenticationInfo.newCounter, Date.now(), p.id).run();
  return c.env.DB.prepare('SELECT id, nome, email FROM utenti WHERE id=?').bind(p.utente_id).first();
}
