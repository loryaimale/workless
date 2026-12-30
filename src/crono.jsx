import { useState } from 'react';
import { useAggiorna } from './aggiorna.js';
import { Pannello, Colonne } from './ui.jsx';
import { conferma } from './conferma.js';

const STATI = ['da fare', 'in corso', 'finita'];
const COLORI = { 'da fare': 'bg-stone-400', 'in corso': 'bg-amber-500', finita: 'bg-emerald-600' };
const giorno = (d) => Date.parse(d + 'T00:00:00Z') / 864e5;
const breve = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export default function Crono({ cantiere, api }) {
  const [fasi, setFasi] = useState([]);
  const [contatti, setContatti] = useState([]);
  const [form, setForm] = useState({}); // {} = nuova fase, fase = modifica
  const [aperto, setAperto] = useState(false);
  const [errore, setErrore] = useState('');
  const [attesa, setAttesa] = useState(false);
  const base = `/cantieri/${cantiere}/fasi`;
  const carica = () => api(base).then(setFasi).catch((x) => setErrore(x.message));

  const leggiContatti = () => api(`/cantieri/${cantiere}/contatti`).then(setContatti).catch((x) => setErrore(x.message));
  useAggiorna(() => { carica(); leggiContatti(); }, cantiere);
  const [nuovoNome, setNuovoNome] = useState(false);
  const apri = (f) => { setErrore(''); setForm(f); setNuovoNome(false); setAperto(true); };
  const chiudi = () => { setForm({}); setNuovoNome(false); setAperto(false); };
  const azione = async (path, body) => {
    try { await api(path, body); setErrore(''); await carica(); } catch (x) { setErrore(x.message); }
  };
  const salva = async (e) => {
    e.preventDefault();
    const modulo = e.currentTarget, d = Object.fromEntries(new FormData(modulo));
    setAttesa(true); setErrore('');
    try { await api(form.id ? `${base}/${form.id}` : base, d); modulo.reset(); chiudi(); await Promise.all([carica(), leggiContatti()]); }
    catch (x) { setErrore(x.message); }
    setAttesa(false);
  };

  const oggi = new Date().toLocaleDateString('en-CA');
  const primo = Math.min(...fasi.map((f) => giorno(f.inizio)));
  const totale = Math.max(...fasi.map((f) => giorno(f.fine))) - primo + 1;
  const posizione = (g) => ((g - primo) / totale) * 100;
  const mostraOggi = fasi.length && giorno(oggi) >= primo && giorno(oggi) < primo + totale;

  return (
    <Colonne>
      <Pannello etichetta="Aggiungi fase" titolo={form.id ? 'Modifica fase' : 'Nuova fase'} aperto={aperto} onApri={() => apri({})} onChiudi={chiudi}>
        <form key={form.id || 'nuova'} onSubmit={salva} className="space-y-3">
          <input name="nome" placeholder="Nome della fase" defaultValue={form.nome} maxLength={80} required />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-1">
            <label className="min-w-0 text-sm">Inizio<input type="date" name="inizio" defaultValue={form.inizio || oggi} required /></label>
            <label className="min-w-0 text-sm">Fine<input type="date" name="fine" defaultValue={form.fine || oggi} required /></label>
          </div>
          <label className="block text-sm">Responsabile (facoltativo)
            <select name="contatto" defaultValue={form.contatto_id || ''} onChange={(e) => setNuovoNome(e.target.value === 'nuovo')}>
              <option value="">Nessuno</option>
              {form.contatto_id && !contatti.some((k) => k.id === form.contatto_id) && <option value={form.contatto_id}>{form.responsabile}</option>}
              {contatti.map((k) => <option key={k.id} value={k.id}>{k.nome}</option>)}
              <option value="nuovo">+ Nuovo nome…</option>
            </select>
          </label>
          {nuovoNome && (
            <div className="space-y-3">
              <input name="nuovoNome" placeholder="Nome del responsabile" aria-label="Nome del responsabile" maxLength={80} required />
              <input name="nuovoTelefono" type="tel" placeholder="Telefono (facoltativo)" aria-label="Telefono del responsabile" maxLength={30} />
            </div>
          )}
          <button className="btn w-full" disabled={attesa}>{attesa ? 'Attendi…' : form.id ? 'Salva modifiche' : 'Aggiungi fase'}</button>
          {form.id && <button type="button" onClick={chiudi} className="azione w-full">Annulla modifica</button>}
        </form>
      </Pannello>
      <div className="card space-y-3">
        {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
      {!fasi.length && <p className="text-stone-500">Nessuna fase in programma.</p>}
      {!!fasi.length && <p className="flex justify-between text-xs text-stone-500"><span>{breve(fasi[0].inizio)}</span>{mostraOggi ? <span>la linea scura è oggi</span> : null}<span>{breve(new Date((primo + totale - 1) * 864e5).toISOString().slice(0, 10))}</span></p>}
      <ul className="space-y-4">
        {fasi.map((f) => {
          const ritardo = f.stato !== 'finita' && f.fine < oggi;
          return (
            <li key={f.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <p className="font-medium">{f.nome}</p>
                <p className={`text-sm ${ritardo ? 'font-semibold text-red-700' : 'text-stone-500'}`}>{breve(f.inizio)} – {breve(f.fine)}{ritardo ? ' · in ritardo' : ''}</p>
              </div>
              {f.responsabile && <p className="text-sm text-stone-500">Responsabile: {f.responsabile}</p>}
              <div className="relative mt-1 h-3 overflow-hidden rounded-full bg-stone-100">
                <div className={`absolute h-full rounded-full ${ritardo ? 'bg-red-600' : COLORI[f.stato]}`} style={{ left: `${posizione(giorno(f.inizio))}%`, width: `${Math.max(2, ((giorno(f.fine) - giorno(f.inizio) + 1) / totale) * 100)}%` }} />
                {mostraOggi ? <div className="absolute h-full w-0.5 bg-stone-800" style={{ left: `${posizione(giorno(oggi))}%` }} /> : null}
              </div>
              <div className="mt-2 flex items-center gap-4">
                <select aria-label={`Stato di ${f.nome}`} className="!w-auto !py-1" value={f.stato} onChange={(e) => azione(`${base}/${f.id}/stato`, { stato: e.target.value })}>
                  {STATI.map((s) => <option key={s}>{s}</option>)}
                </select>
                {f.puo && <button onClick={() => apri(f)} className="text-sm text-orange-700 cursor-pointer">Modifica</button>}
                {f.puo && <button onClick={async () => (await conferma(`Eliminare la fase «${f.nome}»?`)) && azione(`${base}/${f.id}/elimina`, {})} className="text-sm text-red-700 cursor-pointer">Elimina</button>}
              </div>
            </li>
          );
        })}
      </ul>
      </div>
    </Colonne>
  );
}
