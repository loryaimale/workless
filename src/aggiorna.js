import { useEffect, useRef } from 'react';

const OGNI = 20000;
const ascoltatori = new Set();
let inCorso = 0; // salvataggi o caricamenti non ancora finiti

export const occupato = async (lavoro) => {
  inCorso++;
  try { return await lavoro(); } finally { inCorso--; }
};

// carica subito, poi di nuovo ogni 20 secondi e quando si torna sull'app
export function useAggiorna(carica, chiave) {
  const ultima = useRef(carica);
  ultima.current = carica;
  useEffect(() => {
    const giro = () => ultima.current();
    giro();
    ascoltatori.add(giro);
    return () => ascoltatori.delete(giro);
  }, [chiave]);
}

// si ricarica solo se non si perde nulla di ciò che si sta facendo
document.addEventListener('input', (e) => { e.target.dataset.toccato = '1'; });
document.addEventListener('reset', (e) => { e.target.querySelectorAll('[data-toccato]').forEach((x) => delete x.dataset.toccato); });
const staScrivendo = () =>
  inCorso > 0
  || !!document.querySelector('[data-occupato], .fixed.inset-0')
  || !!document.activeElement?.matches('form input, form textarea, form select')
  || [...document.querySelectorAll('form [data-toccato]')].some((x) => x.type !== 'file' && x.value !== '');

const versione = (html) => html.match(/\/assets\/index-[\w-]+\.js/)?.[0];
async function nuovaVersione() {
  const mia = versione(document.documentElement.innerHTML);
  if (!mia) return;
  const r = await fetch('/', { cache: 'no-store' });
  const online = r.ok && versione(await r.text());
  if (online && online !== mia && !staScrivendo()) window.location.reload();
}

const giro = () => {
  if (document.hidden || !navigator.onLine) return;
  ascoltatori.forEach((f) => f());
  nuovaVersione().catch(() => {});
};
setInterval(giro, OGNI);
document.addEventListener('visibilitychange', giro);

// il punto in cui ci si trova resta lo stesso dopo una ricarica
export const ricorda = (chiave, valore) => { try { sessionStorage.setItem(chiave, JSON.stringify(valore)); } catch {} };
export const ricordato = (chiave, altrimenti) => { try { return JSON.parse(sessionStorage.getItem(chiave)) ?? altrimenti; } catch { return altrimenti; } };
