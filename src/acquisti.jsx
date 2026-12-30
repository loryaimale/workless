import { useState } from 'react';
import { useAggiorna } from './aggiorna.js';
import { Pannello, Colonne } from './ui.jsx';
import { conferma } from './conferma.js';

const UNITA = ['pz', 'sacchi', 'scatole', 'm', 'm²', 'm³', 'kg', 'litri'];
const numero = (q) => q.toLocaleString('it-IT');
const Unita = (props) => <select name="unita" aria-label="Unità di misura" {...props}>{UNITA.map((u) => <option key={u}>{u}</option>)}</select>;

export default function Acquisti({ cantiere, api, Form }) {
  const [voci, setVoci] = useState([]);
  const [catalogo, setCatalogo] = useState([]);
  const [aperto, setAperto] = useState(false);
  const [nome, setNome] = useState('');
  const [unita, setUnita] = useState('pz');
  const [errore, setErrore] = useState('');
  const base = `/cantieri/${cantiere}/acquisti`;
  const carica = () => api(base).then(setVoci).catch((x) => setErrore(x.message));
  useAggiorna(() => { carica(); api('/prodotti').then(setCatalogo).catch(() => {}); }, cantiere);
  const azione = async (path, body) => {
    try { await api(path, body); setErrore(''); } catch (x) { setErrore(x.message); }
    await carica();
  };
  // la spunta si vede subito; se il salvataggio fallisce si ricarica lo stato vero
  const spunta = (id, comprato) => {
    setVoci((l) => l.map((v) => (v.id === id ? { ...v, comprato } : v)));
    azione(`${base}/${id}/comprato`, { comprato });
  };
  const apri = () => { api('/prodotti').then(setCatalogo).catch(() => {}); setAperto(true); };

  const cercato = nome.trim().toLowerCase();
  const scelto = catalogo.find((p) => p.nome.toLowerCase() === cercato);
  const suggeriti = scelto ? [] : catalogo.filter((p) => p.nome.toLowerCase().includes(cercato));

  const riga = (v) => (
    <li key={v.id} className="flex items-center gap-3 py-2">
      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 py-1">
        <input type="checkbox" className="!h-6 !w-6 shrink-0 accent-emerald-600" checked={!!v.comprato} onChange={(e) => spunta(v.id, e.target.checked)} />
        <span className={`min-w-0 flex-1 break-words ${v.comprato ? 'text-stone-500 line-through' : 'font-medium'}`}>{v.nome}<span className="block text-xs font-normal text-stone-500">{v.autore}</span></span>
        <span className="shrink-0 font-semibold">{numero(v.quantita)} {v.unita}</span>
      </label>
      {v.puo && <button aria-label={`Elimina ${v.nome}`} onClick={async () => (await conferma(`Togliere «${v.nome}» dalla lista?`, 'Togli')) && azione(`${base}/${v.id}/elimina`, {})} className="pericolo px-1 text-xl">×</button>}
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
      <Pannello etichetta="Aggiungi prodotto" aperto={aperto} onApri={apri} onChiudi={() => setAperto(false)}>
        <Form button="Aggiungi alla lista" onSend={async (d) => { await api(base, d); setNome(''); setUnita('pz'); setAperto(false); await carica(); }}>
          <input name="nome" placeholder="Cerca o scrivi il prodotto" aria-label="Prodotto" autoComplete="off" maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} required />
          {!!suggeriti.length && (
            <ul className="max-h-40 divide-y divide-stone-100 overflow-y-auto rounded-xl border border-stone-200">
              {suggeriti.map((p) => (<li key={p.id}><button type="button" onClick={() => { setNome(p.nome); setUnita(p.unita); }} className="flex w-full cursor-pointer justify-between gap-3 px-3 py-2 text-left hover:bg-amber-50"><span>{p.nome}</span><span className="text-sm text-stone-500">{p.unita}</span></button></li>))}
            </ul>
          )}
          {!!cercato && !scelto && <p className="text-sm text-stone-500">Non è nel catalogo? Aggiungilo pure così come l’hai scritto.</p>}
          <div className="grid grid-cols-2 gap-3">
            <input name="quantita" inputMode="decimal" placeholder="Quantità" aria-label="Quantità" required />
            <Unita value={unita} onChange={(e) => setUnita(e.target.value)} />
          </div>
        </Form>
      </Pannello>
      <div className="space-y-4">
        {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
        {!voci.length && <p className="vuoto">La lista è vuota.</p>}
        {gruppo('Da comprare', voci.filter((v) => !v.comprato))}
        {gruppo('Acquistati', voci.filter((v) => v.comprato))}
      </div>
    </Colonne>
  );
}

// catalogo principale: solo amministratore
export function Prodotti({ api, Form }) {
  const [lista, setLista] = useState([]);
  const [proposte, setProposte] = useState([]);
  const [aperto, setAperto] = useState(false);
  const [cerca, setCerca] = useState('');
  const [errore, setErrore] = useState('');
  const carica = () => Promise.all([api('/prodotti'), api('/proposte')]).then(([a, b]) => { setLista(a); setProposte(b); }).catch((x) => setErrore(x.message));
  useAggiorna(carica);
  const azione = async (path) => {
    try { await api(path, {}); setErrore(''); } catch (x) { setErrore(x.message); }
    await carica();
  };
  const trovati = lista.filter((p) => p.nome.toLowerCase().includes(cerca.trim().toLowerCase()));
  const sposta = async (i, verso) => {
    const n = [...lista], altro = i + verso;
    const id = n[i].id;
    [n[i], n[altro]] = [n[altro], n[i]];
    setLista(n); // lo scambio si vede subito, poi si salva
    try { await api(`/prodotti/${id}/sposta`, { verso }); setErrore(''); } catch (x) { setErrore(x.message); }
    await carica();
  };
  const freccia = (p, i, verso, segno, testo, ferma) => (
    <button type="button" aria-label={`${testo} ${p.nome}`} disabled={ferma} onClick={() => sposta(i, verso)} className="h-7 w-9 cursor-pointer rounded-lg bg-amber-100 text-sm text-amber-950 hover:bg-amber-200 disabled:cursor-default disabled:opacity-30">{segno}</button>
  );
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">Prodotti</h2>
      <Colonne>
        <Pannello etichetta="Nuovo prodotto" titolo="Aggiungi al catalogo" aperto={aperto} onApri={() => setAperto(true)} onChiudi={() => setAperto(false)}>
          <Form button="Aggiungi" onSend={async (d) => { await api('/prodotti', d); setAperto(false); await carica(); }}>
            <textarea name="nomi" rows={5} placeholder={'Un prodotto per riga, ad esempio:\nCemento\nTubo corrugato'} aria-label="Nomi dei prodotti, uno per riga" required />
            <Unita />
          </Form>
          <p className="mt-3 text-sm text-stone-500">Se incolli più righe, avranno tutte la stessa unità di misura.</p>
        </Pannello>
        <div className="space-y-4">
          {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
          {!!proposte.length && (
            <div className="space-y-2">
              <h3 className="text-sm text-stone-500">Proposti dagli operatori ({proposte.length})</h3>
              <ul className="space-y-2">
                {proposte.map((p) => (
                  <li key={p.id} className="rounded-2xl bg-amber-100 p-4">
                    <div className="flex justify-between gap-3"><span className="min-w-0 break-words font-medium">{p.nome} <span className="text-sm font-normal text-amber-900">{p.unita}</span></span><span className="shrink-0 text-sm text-amber-900">{p.autore}</span></div>
                    <div className="mt-2 flex items-center gap-4"><button onClick={() => azione(`/proposte/${p.id}/approva`)} className="btn !py-2 text-sm">Aggiungi al catalogo</button><button onClick={() => azione(`/proposte/${p.id}/ignora`)} className="azione">Ignora</button></div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <input type="search" placeholder="Cerca nel catalogo" aria-label="Cerca nel catalogo" value={cerca} onChange={(e) => setCerca(e.target.value)} />
          {!trovati.length && <p className="vuoto">{lista.length ? 'Nessun prodotto trovato.' : 'Il catalogo è vuoto.'}</p>}
          {!!trovati.length && (
            <ul className="card divide-y divide-stone-100 !py-1">
              {trovati.map((p, i) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                  {!cerca.trim() && (
                    <div className="flex shrink-0 flex-col gap-1">
                      {freccia(p, i, -1, '↑', 'Sposta su', i === 0)}
                      {freccia(p, i, 1, '↓', 'Sposta giù', i === trovati.length - 1)}
                    </div>
                  )}
                  <span className="min-w-0 flex-1 break-words">{p.nome} <span className="text-sm text-stone-500">{p.unita}</span></span>
                  <button onClick={async () => (await conferma(`Togliere «${p.nome}» dal catalogo? Le liste dei cantieri non cambiano.`, 'Togli')) && azione(`/prodotti/${p.id}/elimina`)} className="pericolo">Elimina</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Colonne>
    </div>
  );
}
