import { useState } from 'react';
import { useAggiorna, occupato } from './aggiorna.js';
import { Pannello, Colonne } from './ui.jsx';
import { conferma } from './conferma.js';
import { numero } from './vcard.js';

const STATI = ['Nuovo contatto', 'Preventivo inviato', 'Accettato', 'Perso'];
const COLORI = { 'Nuovo contatto': 'bg-sky-100 text-sky-900', 'Preventivo inviato': 'bg-amber-200 text-amber-950', Accettato: 'bg-emerald-100 text-emerald-900', Perso: 'bg-stone-200 text-stone-700' };
const TIPI = 'image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf';
const oggi = () => new Date().toLocaleDateString('en-CA');
const data = (d) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
const daRichiamare = (k) => !!k.richiamare && k.richiamare <= oggi() && !['Accettato', 'Perso'].includes(k.stato);
const Stato = ({ stato }) => <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${COLORI[stato]}`}>{stato}</span>;
const whatsapp = (t) => { const n = t.replace(/\D/g, ''); return 'https://wa.me/' + (t.trim().startsWith('+') ? n : n.startsWith('00') ? n.slice(2) : '39' + n); };

function Campi({ k = {} }) {
  return (
    <>
      <input name="nome" placeholder="Nome o azienda" aria-label="Nome o azienda" defaultValue={k.nome} maxLength={80} required />
      <input name="telefono" type="tel" placeholder="Telefono" aria-label="Telefono" defaultValue={k.telefono} maxLength={30} />
      <input name="email" type="email" placeholder="Email" aria-label="Email" defaultValue={k.email} />
      <input name="indirizzo" placeholder="Indirizzo" aria-label="Indirizzo" defaultValue={k.indirizzo} maxLength={200} />
      <label className="block text-sm">Stato<select name="stato" defaultValue={k.stato || STATI[0]}>{STATI.map((s) => <option key={s}>{s}</option>)}</select></label>
      <label className="block text-sm">Da richiamare il (facoltativo)<input type="date" name="richiamare" defaultValue={k.richiamare} /></label>
      <textarea name="note" rows={3} placeholder="Note" aria-label="Note" defaultValue={k.note} maxLength={2000} />
    </>
  );
}

function FileCliente({ id, api }) {
  const [file, setFile] = useState([]);
  const [stato, setStato] = useState('');
  const base = `/clienti/${id}/file`;
  const carica = () => api(base).then(setFile).catch((x) => setStato(x.message));
  useAggiorna(carica, id);
  const invia = (e) => occupato(async () => {
    const input = e.target, scelti = [...input.files];
    let errore = '';
    for (const [i, f] of scelti.entries()) {
      setStato(`Carico ${i + 1} di ${scelti.length}…`);
      try {
        const r = await fetch('/api' + base, { method: 'POST', headers: { 'Content-Type': f.type, 'X-Nome-File': encodeURIComponent(f.name) }, body: f });
        if (!r.ok) errore = `${f.name}: ${(await r.json().catch(() => ({}))).error || 'caricamento non riuscito'}`;
      } catch { errore = `${f.name}: connessione non riuscita`; }
    }
    input.value = ''; setStato(errore); carica();
  });
  const elimina = async (f) => {
    if (!(await conferma(`Eliminare «${f.nome}»?`))) return;
    try { await api(`${base}/${f.id}/elimina`, {}); carica(); } catch (x) { setStato(x.message); }
  };
  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">File e preventivi</h3>
        <label className="btn !py-2 text-sm">Aggiungi<input type="file" accept={TIPI} multiple hidden onChange={invia} /></label>
      </div>
      {stato && <p role="status" className="text-sm text-stone-600">{stato}</p>}
      {!file.length && <p className="text-stone-500">Nessun file.</p>}
      <ul className="divide-y divide-stone-100">
        {file.map((f) => (
          <li key={f.id} className="flex items-center gap-3 py-2">
            <a href={`/api${base}/${f.id}`} target="_blank" rel="noreferrer" className="azione min-w-0 flex-1 truncate">{f.nome}</a>
            {f.puo && <button onClick={() => elimina(f)} className="pericolo">Elimina</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Scheda({ k, api, Form, ricarica, onBack, apriCantiere }) {
  const [modifica, setModifica] = useState(false);
  const [crea, setCrea] = useState(false);
  const [errore, setErrore] = useState('');
  const elimina = async () => {
    if (!(await conferma(`Eliminare il cliente «${k.nome}» con i suoi file? Non si può annullare.`))) return;
    try { await api(`/clienti/${k.id}/elimina`, {}); onBack(); await ricarica(); } catch (x) { setErrore(x.message); }
  };
  return (
    <div className="space-y-4">
      <div>
        <button onClick={onBack} className="azione">← Clienti</button>
        <div className="flex flex-wrap items-center gap-3"><h2 className="min-w-0 break-words text-2xl font-bold">{k.nome}</h2><Stato stato={k.stato} /></div>
      </div>
      {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
        <div className="card space-y-3">
          {modifica ? (
            <Form button="Salva modifiche" onSend={async (d) => { await api(`/clienti/${k.id}`, d); await ricarica(); setModifica(false); }}>
              <Campi k={k} />
              <button type="button" onClick={() => setModifica(false)} className="azione w-full">Annulla</button>
            </Form>
          ) : (
            <>
              {daRichiamare(k) && <p className="rounded-xl bg-red-100 px-3 py-2 font-semibold text-red-800">Da richiamare: {data(k.richiamare)}</p>}
              {k.richiamare && !daRichiamare(k) && <p className="text-sm text-stone-600">Richiamare il {data(k.richiamare)}</p>}
              {k.telefono && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-auto">{k.telefono}</span>
                  <a href={`tel:${numero(k.telefono)}`} className="btn !py-2 text-sm">Chiama</a>
                  <a href={whatsapp(k.telefono)} target="_blank" rel="noreferrer" className="rounded-xl bg-emerald-100 px-3 py-2 text-sm font-semibold text-emerald-900">WhatsApp</a>
                </div>
              )}
              {k.email && <p className="break-all"><a className="azione" href={`mailto:${k.email}`}>{k.email}</a></p>}
              {k.indirizzo && <p className="break-words"><a className="azione" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(k.indirizzo)}`} target="_blank" rel="noreferrer">{k.indirizzo}</a></p>}
              {k.note && <p className="whitespace-pre-wrap break-words rounded-xl bg-stone-100 p-3">{k.note}</p>}
              <button onClick={() => setModifica(true)} className="btn2 w-full !py-3">Modifica scheda</button>
            </>
          )}
        </div>
        <div className="space-y-4">
          <div className="card space-y-3">
            {k.cantiere_id ? (
              <button onClick={() => apriCantiere(k.cantiere_id)} className="btn w-full">Apri il cantiere</button>
            ) : crea ? (
              <Form button="Crea cantiere" onSend={async (d) => { await api(`/clienti/${k.id}/cantiere`, d); setCrea(false); await ricarica(); }}>
                <p className="text-sm text-stone-600">Il cantiere prende nome e indirizzo del cliente.</p>
                <input name="budget" inputMode="decimal" placeholder="Budget in € (facoltativo)" aria-label="Budget" />
                <button type="button" onClick={() => setCrea(false)} className="azione w-full">Annulla</button>
              </Form>
            ) : <button onClick={() => setCrea(true)} className="btn w-full">Trasforma in cantiere</button>}
          </div>
          <FileCliente id={k.id} api={api} />
          {k.elimina && <button onClick={elimina} className="pericolo">Elimina cliente</button>}
        </div>
      </div>
    </div>
  );
}

export default function Clienti({ api, Form, apriCantiere }) {
  const [lista, setLista] = useState(null);
  const [id, setId] = useState(null);
  const [aperto, setAperto] = useState(false);
  const [cerca, setCerca] = useState('');
  const [filtro, setFiltro] = useState('');
  const [errore, setErrore] = useState('');
  const carica = () => api('/clienti').then((l) => { setLista(l); setErrore(''); }).catch((x) => setErrore(x.message));
  useAggiorna(carica);
  const scelto = lista?.find((k) => k.id === id);
  if (scelto) return <Scheda key={scelto.id} k={scelto} api={api} Form={Form} ricarica={carica} onBack={() => setId(null)} apriCantiere={apriCantiere} />;
  // prima chi è da richiamare, poi in ordine alfabetico
  const trovati = (lista || [])
    .filter((k) => (!filtro || k.stato === filtro) && `${k.nome} ${k.telefono} ${k.email} ${k.indirizzo}`.toLowerCase().includes(cerca.trim().toLowerCase()))
    .sort((a, b) => daRichiamare(b) - daRichiamare(a));
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">Clienti</h2>
      <Colonne>
        <Pannello etichetta="Nuovo cliente" aperto={aperto} onApri={() => setAperto(true)} onChiudi={() => setAperto(false)}>
          <Form button="Salva cliente" onSend={async (d) => { await api('/clienti', d); setAperto(false); await carica(); }}><Campi /></Form>
        </Pannello>
        <div className="space-y-3">
          {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <input type="search" placeholder="Cerca cliente" aria-label="Cerca cliente" value={cerca} onChange={(e) => setCerca(e.target.value)} />
            <select aria-label="Filtra per stato" value={filtro} onChange={(e) => setFiltro(e.target.value)}><option value="">Tutti gli stati</option>{STATI.map((s) => <option key={s}>{s}</option>)}</select>
          </div>
          {lista && !trovati.length && <p className="vuoto">{lista.length ? 'Nessun cliente trovato.' : 'Non ci sono ancora clienti.'}</p>}
          <ul className="space-y-2">
            {trovati.map((k) => (
              <li key={k.id}>
                <button onClick={() => { setId(k.id); window.scrollTo(0, 0); }} className={`card w-full cursor-pointer text-left hover:border-amber-400 ${daRichiamare(k) ? '!border-red-400' : ''}`}>
                  <div className="flex items-center justify-between gap-3"><span className="min-w-0 truncate text-lg font-semibold">{k.nome}</span><Stato stato={k.stato} /></div>
                  <p className="truncate text-sm text-stone-500">{[k.telefono, k.indirizzo].filter(Boolean).join(' · ') || 'Nessun recapito'}</p>
                  {daRichiamare(k) && <p className="mt-1 text-sm font-semibold text-red-700">Da richiamare: {data(k.richiamare)}</p>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </Colonne>
    </div>
  );
}
