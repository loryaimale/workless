import { useState } from 'react';
import { useAggiorna } from './aggiorna.js';
import { Pannello, Colonne } from './ui.jsx';
import { conferma } from './conferma.js';

export default function DaFare({ cantiere, api, Form }) {
  const [voci, setVoci] = useState([]);
  const [aperto, setAperto] = useState(false);
  const [errore, setErrore] = useState('');
  const base = `/cantieri/${cantiere}/dafare`;
  const carica = () => api(base).then(setVoci).catch((x) => setErrore(x.message));
  useAggiorna(carica, cantiere);
  const azione = async (path, body) => {
    try { await api(path, body); setErrore(''); } catch (x) { setErrore(x.message); }
    await carica();
  };
  // la spunta si vede subito; se il salvataggio fallisce si ricarica lo stato vero
  const spunta = (id, fatto) => {
    setVoci((l) => l.map((v) => (v.id === id ? { ...v, fatto } : v)));
    azione(`${base}/${id}/fatto`, { fatto });
  };
  const sotto = (v) => (v.fatto
    ? v.fatto_il && `Fatta da ${v.fatto_da || 'un utente rimosso'} il ${new Date(v.fatto_il).toLocaleDateString('it-IT')}`
    : v.autore);

  const riga = (v) => (
    <li key={v.id} className="flex items-center gap-3 py-2">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1">
        <input type="checkbox" className="!h-6 !w-6 shrink-0 accent-emerald-600" checked={!!v.fatto} onChange={(e) => spunta(v.id, e.target.checked)} />
        <span className="min-w-0 flex-1 break-words"><span className={v.fatto ? 'text-stone-500 line-through' : 'font-medium'}>{v.testo}</span><span className="block text-xs font-normal text-stone-500">{sotto(v)}</span></span>
      </label>
      {v.puo && <button aria-label={`Elimina ${v.testo}`} onClick={async () => (await conferma(`Togliere «${v.testo}» dalla lista?`, 'Togli')) && azione(`${base}/${v.id}/elimina`, {})} className="pericolo px-1 text-xl">×</button>}
    </li>
  );
  const gruppo = (titolo, lista) => !!lista.length && (
    <div>
      <h3 className="mb-1 text-sm text-stone-500">{titolo} ({lista.length})</h3>
      <ul className="card divide-y divide-stone-100 !py-1">{lista.map(riga)}</ul>
    </div>
  );

  return (
    <Colonne>
      <Pannello etichetta="Aggiungi cosa da fare" titolo="Nuova cosa da fare" aperto={aperto} onApri={() => setAperto(true)} onChiudi={() => setAperto(false)}>
        <Form button="Aggiungi" onSend={async (d) => { await api(base, d); setAperto(false); await carica(); }}>
          <input name="testo" placeholder="Cosa rimane da fare?" aria-label="Cosa da fare" maxLength={200} required />
        </Form>
      </Pannello>
      <div className="space-y-4">
        {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
        {!voci.length && <p className="vuoto">Niente da fare, per ora.</p>}
        {gruppo('Da fare', voci.filter((v) => !v.fatto))}
        {gruppo('Fatte', voci.filter((v) => v.fatto))}
      </div>
    </Colonne>
  );
}
