import { useState } from 'react';
import { useAggiorna } from './aggiorna.js';
import { Pannello } from './ui.jsx';
import { conferma } from './conferma.js';
import { leggiNumero } from './calcolo.js';

const STATI = ['Da approvare', 'Accettato', 'Rifiutato'];
const euro = (c) => (c / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
const perCento = (n) => `${n.toLocaleString('it-IT', { maximumFractionDigits: 1 })}%`;

export default function Utile({ cantiere, api, Form }) {
  const [d, setD] = useState(null);
  const [aperto, setAperto] = useState(false);
  const [cambia, setCambia] = useState(false);
  const [costo, setCosto] = useState('');
  const [ricarico, setRicarico] = useState('');
  const [errore, setErrore] = useState('');
  const base = `/cantieri/${cantiere}/utile`;
  const carica = () => api(base).then(setD).catch((x) => setErrore(x.message));
  useAggiorna(carica, cantiere);
  const azione = async (path, body) => {
    try { await api(path, body); setErrore(''); } catch (x) { setErrore(x.message); }
    await carica();
  };
  if (!d) return errore ? <p role="alert" className="text-sm text-red-700">{errore}</p> : null;

  const accettati = d.extra.filter((v) => v.stato === 'Accettato');
  const somma = (campo) => accettati.reduce((s, v) => s + v[campo], 0);
  const incassi = (d.prezzo || 0) + somma('prezzo');
  const previsti = d.budget + somma('costo');
  const costi = Math.max(previsti, d.speso);
  const utile = incassi - costi;
  // anteprima del prezzo da chiedere: costo più ricarico
  const proposto = Math.round(leggiNumero(costo) * (1 + (leggiNumero(ricarico) || 0) / 100) * 100);

  const riga = (nome, entra, esce) => (
    <tr className="border-t border-stone-100"><td className="py-2 pr-2">{nome}</td><td className="py-2 pr-2 text-right">{euro(entra)}</td><td className="py-2 pr-2 text-right">{euro(esce)}</td><td className="py-2 text-right font-semibold">{euro(entra - esce)}</td></tr>
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
      <Pannello etichetta="Lavoro aggiuntivo" titolo="Nuovo lavoro aggiuntivo" aperto={aperto} onApri={() => setAperto(true)} onChiudi={() => setAperto(false)}>
        <Form button="Aggiungi" onSend={async (x) => { await api(`${base}/extra`, x); setCosto(''); setRicarico(''); setAperto(false); await carica(); }}>
          <input name="descrizione" placeholder="Cosa bisogna fare?" aria-label="Descrizione" maxLength={300} required />
          <input name="costo" inputMode="decimal" placeholder="Quanto ti costa, in €" aria-label="Costo" value={costo} onChange={(e) => setCosto(e.target.value)} required />
          <input name="ricarico" inputMode="decimal" placeholder="Ricarico in % (es. 40)" aria-label="Ricarico" value={ricarico} onChange={(e) => setRicarico(e.target.value)} />
          {proposto > 0 && <p role="status" className="rounded-xl bg-amber-100 p-3 text-sm">Prezzo da chiedere: <span className="font-bold">{euro(proposto)}</span> + IVA</p>}
          <input name="prezzo" inputMode="decimal" placeholder="Altro prezzo (facoltativo)" aria-label="Prezzo al cliente, se diverso" />
        </Form>
      </Pannello>
      <div className="space-y-4">
        {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
        <div className="card space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm text-stone-500">Prezzo al cliente (senza IVA)<span className="block text-lg font-semibold text-stone-900">{d.prezzo === null ? 'Non indicato' : euro(d.prezzo)}</span></p>
            {!cambia && <button onClick={() => setCambia(true)} className="azione">{d.prezzo === null ? 'Scrivi il prezzo' : 'Modifica'}</button>}
          </div>
          {cambia && (
            <Form button="Salva prezzo" onSend={async (x) => { await api(`${base}/prezzo`, x); setCambia(false); await carica(); }}>
              <input name="prezzo" inputMode="decimal" aria-label="Prezzo al cliente" placeholder="Prezzo in €" defaultValue={d.prezzo === null ? '' : String(d.prezzo / 100).replace('.', ',')} required />
            </Form>
          )}
        </div>
        {d.prezzo !== null && (
          <>
            <div className={`rounded-2xl p-4 ${utile < 0 ? 'bg-red-100' : 'bg-emerald-100'}`}>
              <p className="text-sm">{utile < 0 ? 'Perdita prevista' : 'Utile previsto'}</p>
              <p className="text-3xl font-bold">{euro(utile)}{!!incassi && <span className="ml-2 text-base font-normal">{perCento((utile / incassi) * 100)}</span>}</p>
            </div>
            <div className="card overflow-x-auto !px-3">
              <table className="w-full whitespace-nowrap text-xs sm:text-sm">
                <thead><tr className="text-stone-500"><th className="pb-2 text-left font-normal"></th><th className="pb-2 pr-2 text-right font-normal">Incassi</th><th className="pb-2 pr-2 text-right font-normal">Costi</th><th className="pb-2 text-right font-normal">Utile</th></tr></thead>
                <tbody>
                  {riga('Iniziale', d.prezzo, d.budget)}
                  {!!accettati.length && riga('Aggiunte', somma('prezzo'), somma('costo'))}
                  {d.speso > previsti && riga('Sforo spese', 0, d.speso - previsti)}
                  {riga('Totale', incassi, costi)}
                </tbody>
              </table>
            </div>
            {!d.budget && <p className="rounded-xl bg-amber-100 p-3 text-sm">Manca il budget di spesa: inseriscilo da ⋯ → Modifica cantiere, altrimenti l’utile risulta più alto del vero.</p>}
          </>
        )}
        <p className="text-sm text-stone-500">Spese registrate finora: {euro(d.speso)}. Nei conti entrano solo i lavori aggiuntivi accettati.</p>
        {!!d.extra.length && (
          <div>
            <h3 className="mb-1 text-sm text-stone-500">Lavori aggiuntivi ({d.extra.length})</h3>
            <ul className="card divide-y divide-stone-100 !py-1">
              {d.extra.map((v) => (
                <li key={v.id} className="space-y-2 py-3">
                  <div className="flex justify-between gap-3">
                    <div className="min-w-0"><p className="break-words font-medium">{v.descrizione}</p><p className="text-sm text-stone-500">Costo {euro(v.costo)}{!!v.ricarico && ` · ricarico ${perCento(v.ricarico)}`}</p></div>
                    <p className="shrink-0 text-right font-semibold">{euro(v.prezzo)}<span className="block text-xs font-normal text-stone-500">utile {euro(v.prezzo - v.costo)}</span></p>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <select aria-label={`Stato di ${v.descrizione}`} className="!w-auto !py-1" value={v.stato} onChange={(e) => azione(`${base}/extra/${v.id}/stato`, { stato: e.target.value })}>{STATI.map((s) => <option key={s}>{s}</option>)}</select>
                    <button onClick={async () => (await conferma(`Eliminare «${v.descrizione}»?`)) && azione(`${base}/extra/${v.id}/elimina`, {})} className="pericolo">Elimina</button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
