// Codice a 6 cifre delle app di autenticazione (TOTP, RFC 6238).
// Il segreto è salvato cifrato con la chiave CHIAVE_CODICI, che sta solo nei Secret di Cloudflare.
const enc = new TextEncoder();
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const daHex = (s) => new Uint8Array(s.match(/../g).map((x) => parseInt(x, 16)));
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export const configurato = (env) => (env.CHIAVE_CODICI || '').length >= 32;
const chiave = async (env) => crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(env.CHIAVE_CODICI)), 'AES-GCM', false, ['encrypt', 'decrypt']);

export function base32(bytes) {
  let bit = 0, valore = 0, testo = '';
  for (const b of bytes) {
    valore = (valore << 8) | b; bit += 8;
    while (bit >= 5) { testo += ALFABETO[(valore >>> (bit - 5)) & 31]; bit -= 5; }
  }
  return bit ? testo + ALFABETO[(valore << (5 - bit)) & 31] : testo;
}

export async function nuovoSegreto(env) {
  const segreto = crypto.getRandomValues(new Uint8Array(20)), iv = crypto.getRandomValues(new Uint8Array(12));
  const cifrato = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await chiave(env), segreto);
  return { segreto: base32(segreto), salvato: `${hex(iv)}:${hex(cifrato)}` };
}

export async function codiceAl(segreto, passo) {
  const k = await crypto.subtle.importKey('raw', segreto, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const msg = new DataView(new ArrayBuffer(8));
  msg.setUint32(4, passo);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', k, msg.buffer));
  const o = h[19] & 15;
  const n = (((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1000000;
  return String(n).padStart(6, '0');
}

// restituisce il "passo" (30 secondi) del codice giusto, oppure 0
export async function verifica(env, salvato, codice, adesso = Date.now()) {
  if (!configurato(env) || !/^\d{6}$/.test(codice)) return 0;
  const [iv, cifrato] = salvato.split(':');
  const segreto = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: daHex(iv) }, await chiave(env), daHex(cifrato)).catch(() => null);
  if (!segreto) return 0;
  const ora = Math.floor(adesso / 30000);
  for (const passo of [ora, ora - 1, ora + 1]) if (await codiceAl(segreto, passo) === codice) return passo;
  return 0;
}

export const pulito = (v) => (typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20) : '');
export const nuoviCodici = () => Array.from({ length: 10 }, () => base32(crypto.getRandomValues(new Uint8Array(7))).slice(0, 10).replace(/(.{5})/, '$1-'));
