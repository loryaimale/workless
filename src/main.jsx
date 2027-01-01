import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { useAggiorna, occupato, ricorda, ricordato } from './aggiorna.js';
import { leggiVcard, numero } from './vcard.js';
import Crono from './crono.jsx';
import Acquisti, { Prodotti } from './acquisti.jsx';
import DaFare from './dafare.jsx';
import Utile from './utile.jsx';
import Aiuto from './aiuto.jsx';
import Clienti from './clienti.jsx';
import Preventivi from './preventivi.jsx';
import Aziende from './aziende.jsx';
import { Icona, Pannello, Colonne } from './ui.jsx';
import { conferma } from './conferma.js';
import { Attiva, Sicurezza, CampoCodice, Impronta, EntraConImpronta, Account, LinkPassword, Reimposta } from './sicurezza.jsx';

const RUOLI = { operaio: 'Operaio', ufficio: 'Ufficio', amministrazione: 'Amministrazione', responsabile: 'Responsabile', admin: 'Host' };
const SceltaRuolo = (props) => <select name="ruolo" aria-label="Ruolo" {...props}>{['operaio', 'ufficio', 'amministrazione'].map((r) => <option key={r} value={r}>{RUOLI[r]}</option>)}</select>;

const api = (path, body) => (body ? occupato(() => chiama(path, body)) : chiama(path));

async function chiama(path, body) {
  const r = await fetch('/api' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const d = await r.json().catch(() => ({}));
  // accesso scaduto o disattivato: si torna alla schermata di accesso
  if (r.status === 401) window.dispatchEvent(new Event('uscito'));
  if (!r.ok) throw new Error(d.error || 'Connessione non riuscita');
  return d;
}
const euro = (c) => (c / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
const dati = (e) => Object.fromEntries(new FormData(e.currentTarget));

function Form({ onSend, children, button }) {
  const [errore, setErrore] = useState('');
  const [attesa, setAttesa] = useState(false);
  const invia = async (e) => {
    e.preventDefault();
    const form = e.currentTarget, d = dati(e);
    setAttesa(true); setErrore('');
    try { await onSend(d); form.reset(); } catch (x) { setErrore(x.message); }
    setAttesa(false);
  };
  return (<form onSubmit={invia} className="space-y-3">{children}{errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}<button className="btn w-full" disabled={attesa}>{attesa ? 'Attendi…' : button}</button></form>);
}

// link di invito: workless.day/#invito=CODICE&email=...
function LinkInvito({ email, codice }) {
  const [copiato, setCopiato] = useState('');
  const link = `${window.location.origin}/#${new URLSearchParams({ invito: codice, email })}`;
  const copia = () => navigator.clipboard.writeText(link).then(() => setCopiato('Copiato ✓'), () => window.prompt('Copia il link', link));
  return (
    <div className="flex flex-wrap gap-2">
      <a className="rounded-xl bg-emerald-100 px-3 py-2 text-sm font-semibold text-emerald-900" href={`https://wa.me/?text=${encodeURIComponent(`Ti invito su WorkLess. Apri il link e scegli nome e password: ${link}`)}`} target="_blank" rel="noreferrer">Invia su WhatsApp</a>
      <button type="button" onClick={copia} className="btn2">{copiato || 'Copia link'}</button>
    </div>
  );
}

function Accesso({ onOk }) {
  const [invito] = useState(() => new URLSearchParams(window.location.hash.slice(1)));
  const codice = invito.get('invito');
  const [nuovo, setNuovo] = useState(!!codice);
  const [primo, setPrimo] = useState(null); // email e password già scritte, in attesa del codice
  const [emergenza, setEmergenza] = useState(false);
  if (primo) return (
    <main className="mx-auto max-w-sm px-4 py-16 space-y-5">
      <h1 className="text-center text-4xl font-bold text-amber-500">WorkLess</h1>
      <div className="card space-y-4" data-occupato>
        <p className="text-center text-sm text-stone-600">{emergenza ? 'Scrivi uno dei tuoi codici di emergenza.' : 'Scrivi il codice che vedi nella tua app dei codici.'}</p>
        <Form key={emergenza ? 'e' : 'c'} button="Entra" onSend={async (d) => { const r = await api('/accedi', { ...primo, ...d }); window.history.replaceState(null, '', window.location.pathname); onOk(r); }}>
          {emergenza ? <input name="codice" placeholder="Codice di emergenza" aria-label="Codice di emergenza" autoComplete="off" autoCapitalize="characters" required autoFocus /> : <CampoCodice />}
        </Form>
        <button className="w-full text-sm text-orange-700 cursor-pointer" onClick={() => setEmergenza(!emergenza)}>{emergenza ? 'Uso il codice dell’app' : 'Ho perso il telefono'}</button>
        <button className="azione" onClick={() => setPrimo(null)}>Indietro</button>
      </div>
    </main>
  );
  return (
    <main className="mx-auto max-w-sm px-4 py-16 space-y-5">
      <h1 className="text-center text-4xl font-bold text-amber-500">WorkLess</h1>
      <div className="card space-y-4">
        {nuovo && codice && <p className="text-center text-sm text-stone-600">Sei stato invitato: scegli il tuo nome e una password.</p>}
        <Form button={nuovo ? 'Crea account' : 'Accedi'} onSend={async (d) => { const r = await api(nuovo ? '/registrati' : '/accedi', nuovo ? { ...d, codice } : d); if (r.serveCodice) { setPrimo(d); return; } window.history.replaceState(null, '', window.location.pathname); onOk(r); }}>
          {nuovo && <input name="nome" placeholder="Nome" autoComplete="name" required />}
          <input name="email" type="email" placeholder="Email" autoComplete="email" defaultValue={invito.get('email') || ''} required />
          <input name="password" type="password" placeholder={nuovo ? 'Password (almeno 10 caratteri)' : 'Password'} autoComplete={nuovo ? 'new-password' : 'current-password'} required />
        </Form>
        {!nuovo && <EntraConImpronta api={api} onOk={onOk} />}
        <button className="w-full text-sm text-orange-700 cursor-pointer" onClick={() => setNuovo(!nuovo)}>{nuovo ? 'Ho già un account' : 'Crea un nuovo account'}</button>
      </div>
    </main>
  );
}

function Barra({ speso, budget }) {
  const p = budget ? speso / budget : 0;
  return (<div className="mt-3 h-2 overflow-hidden rounded-full bg-stone-100"><div className={`h-full ${p >= 0.95 ? 'bg-orange-600' : p >= 0.7 ? 'bg-amber-500' : 'bg-emerald-600'}`} style={{ width: `${Math.min(100, p * 100)}%` }} /></div>);
}

function Allegati({ cantiere }) {
  const [file, setFile] = useState([]);
  const [stato, setStato] = useState('');
  const carica = () => api(`/cantieri/${cantiere}/file`).then(setFile).catch((x) => setStato(x.message));
  useAggiorna(carica, cantiere);
  const invia = (e) => occupato(async () => {
    const input = e.target, scelti = [...input.files];
    let errore = '';
    for (const [i, f] of scelti.entries()) {
      setStato(`Carico ${i + 1} di ${scelti.length}…`);
      try {
        const r = await fetch(`/api/cantieri/${cantiere}/file`, { method: 'POST', headers: { 'Content-Type': f.type, 'X-Nome-File': encodeURIComponent(f.name) }, body: f });
        if (!r.ok) errore = `${f.name}: ${(await r.json().catch(() => ({}))).error || 'caricamento non riuscito'}`;
      } catch { errore = `${f.name}: connessione non riuscita`; }
    }
    input.value = ''; setStato(errore); carica();
  });
  const elimina = async (f) => {
    if (!(await conferma(`Eliminare «${f.nome}»?`))) return;
    try { await api(`/file/${f.id}/elimina`, {}); carica(); } catch (x) { setStato(x.message); }
  };
  return (
    <div className="space-y-4">
      <label className="btn block text-center md:inline-block">Aggiungi foto o PDF<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf" multiple hidden onChange={invia} /></label>
      {stato && <p role="status" className="text-sm text-stone-600">{stato}</p>}
      {!file.length && <p className="vuoto">Nessun file caricato.</p>}
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {file.map((f) => (
          <li key={f.id} className="overflow-hidden rounded-xl border border-stone-200 bg-white">
            <a href={`/api/file/${f.id}`} target="_blank" rel="noreferrer" className="block">
              {['image/jpeg', 'image/png', 'image/webp'].includes(f.tipo)
                ? <img src={`/api/file/${f.id}`} alt={f.nome} loading="lazy" className="h-28 w-full object-cover" />
                : <span className="flex h-28 items-center justify-center bg-amber-100 font-semibold">{f.tipo === 'application/pdf' ? 'PDF' : 'FOTO'}</span>}
              <span className="block truncate px-2 pt-2 text-sm">{f.nome}</span>
            </a>
            {f.puo && <button onClick={() => elimina(f)} className="pericolo px-2 py-2">Elimina</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

// numeri senza prefisso internazionale: si assume l'Italia
const whatsapp = (t) => { const n = t.replace(/\D/g, ''); return 'https://wa.me/' + (t.trim().startsWith('+') ? n : n.startsWith('00') ? n.slice(2) : '39' + n); };

function Contatti({ cantiere }) {
  const [lista, setLista] = useState([]);
  const [rubrica, setRubrica] = useState([]);
  const [aperto, setAperto] = useState(false);
  const [errore, setErrore] = useState('');
  const base = `/cantieri/${cantiere}/contatti`;
  const carica = async () => {
    try { const [a, b] = await Promise.all([api(base), api('/contatti')]); setLista(a); setRubrica(b); }
    catch (x) { setErrore(x.message); }
  };
  useAggiorna(carica, cantiere);
  const azione = async (path, body, domanda) => {
    if (domanda && !(await conferma(domanda))) return;
    try { await api(path, body); setErrore(''); await carica(); } catch (x) { setErrore(x.message); }
  };
  const [cerca, setCerca] = useState('');
  const liberi = rubrica.filter((r) => !lista.some((x) => x.id === r.id));
  const trovati = liberi.filter((r) => `${r.nome} ${r.ruolo} ${r.telefono}`.toLowerCase().includes(cerca.trim().toLowerCase()));
  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between"><h3 className="font-semibold">Contatti</h3><button onClick={() => setAperto(!aperto)} className="text-orange-700 cursor-pointer">{aperto ? 'Chiudi' : 'Aggiungi'}</button></div>
      {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
      {!lista.length && <p className="text-stone-500">Nessun contatto per questo cantiere.</p>}
      <ul className="divide-y divide-stone-100">
        {lista.map((k) => (
          <li key={k.id} className="flex flex-wrap items-center gap-2 py-2">
            <div className="min-w-0 basis-full sm:basis-0 sm:grow"><p className="truncate font-medium">{k.nome}</p><p className="text-sm text-stone-500">{k.ruolo || k.telefono}</p></div>
            {k.telefono ? (<>
            <a href={`tel:${k.telefono.replace(/[^0-9+]/g, '')}`} className="btn !py-2 text-sm">Chiama</a>
            <a href={whatsapp(k.telefono)} target="_blank" rel="noreferrer" className="rounded-xl bg-emerald-100 px-3 py-2 text-sm font-semibold text-emerald-900">WhatsApp</a>
            </>) : <span className="text-sm text-stone-500">Numero mancante</span>}
            {k.puo && <button onClick={() => azione(base + '/togli', { contatto: k.id })} className="text-sm text-red-700 cursor-pointer">Togli</button>}
          </li>
        ))}
      </ul>
      {aperto && (
        <div className="space-y-4 border-t border-stone-200 pt-3">
          {!!liberi.length && (
            <div>
              <p className="mb-2 text-sm font-medium">Dalla tua rubrica</p>
              <input className="mb-2" type="search" placeholder="Cerca per nome, ruolo o numero" value={cerca} onChange={(e) => setCerca(e.target.value)} />
              {!trovati.length && <p className="text-sm text-stone-500">Nessun contatto trovato.</p>}
              <ul className="max-h-72 space-y-2 overflow-y-auto">
                {trovati.map((r) => (
                  <li key={r.id} className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 truncate">{r.nome} <span className="text-sm text-stone-500">{r.ruolo}</span></span>
                    <button onClick={() => azione(base, { contatto: r.id })} className="text-orange-700 cursor-pointer">Aggiungi</button>
                    <button onClick={() => azione('/contatti/elimina', { id: r.id }, `Eliminare «${r.nome}» dalla rubrica e da tutti i cantieri?`)} className="text-sm text-red-700 cursor-pointer">Elimina</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="text-sm font-medium">Nuovo contatto</p>
          <Form button="Salva contatto" onSend={async (d) => { await api(base, d); await carica(); }}>
            <input name="nome" placeholder="Nome" required />
            <input name="ruolo" placeholder="Ruolo (es. elettricista)" />
            <input name="telefono" type="tel" placeholder="Telefono" required />
          </Form>
        </div>
      )}
    </div>
  );
}

function Squadra({ cantiere }) {
  const [lista, setLista] = useState([]);
  const [errore, setErrore] = useState('');
  const [aperto, setAperto] = useState(false);
  const base = `/cantieri/${cantiere}/squadra`;
  const carica = () => api(base).then(setLista).catch((x) => setErrore(x.message));
  useAggiorna(carica, cantiere);
  const togli = async (email) => {
    if (!(await conferma(`Togliere ${email} dalla squadra?`, 'Togli'))) return;
    try { await api(base + '/togli', { email }); carica(); } catch (x) { setErrore(x.message); }
  };
  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between"><h3 className="font-semibold">Squadra</h3><button onClick={() => setAperto(!aperto)} className="azione">{aperto ? 'Chiudi' : 'Aggiungi'}</button></div>
      <p className="text-sm text-stone-500">Chi aggiungi vede spese, budget, file e contatti di questo cantiere.</p>
      {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
      <ul className="divide-y divide-stone-100">
        {lista.map((p) => (
          <li key={p.email} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <div className="min-w-0"><p className="truncate font-medium">{p.nome || p.email}</p><p className="truncate text-sm text-stone-500">{p.nome ? p.email : 'Non ancora registrato'}</p></div>
            <button onClick={() => togli(p.email)} className="text-sm text-red-700 cursor-pointer">Togli</button>
            {!p.nome && p.codice && <div className="basis-full"><LinkInvito email={p.email} codice={p.codice} /></div>}
          </li>
        ))}
      </ul>
      {aperto && (
        <Form button="Aggiungi alla squadra" onSend={async (d) => { await api(base, d); await carica(); setAperto(false); }}>
          <input name="email" type="email" placeholder="Email del collega" required />
        </Form>
      )}
    </div>
  );
}

function Note({ cantiere }) {
  const [note, setNote] = useState([]);
  const [errore, setErrore] = useState('');
  const [aperto, setAperto] = useState(false);
  const base = `/cantieri/${cantiere}/note`;
  const carica = () => api(base).then(setNote).catch((x) => setErrore(x.message));
  useAggiorna(carica, cantiere);
  const elimina = async (id) => {
    if (!(await conferma('Eliminare questa nota?'))) return;
    try { await api(`${base}/${id}/elimina`, {}); setErrore(''); await carica(); } catch (x) { setErrore(x.message); }
  };
  return (
    <Colonne>
      <Pannello etichetta="Nuova nota" aperto={aperto} onApri={() => setAperto(true)} onChiudi={() => setAperto(false)}>
        <Form button="Salva nota" onSend={async (d) => { await api(base, d); await carica(); setAperto(false); }}>
          <textarea name="testo" rows={4} maxLength={1000} placeholder="Scrivi qui una nota…" aria-label="Testo della nota" required />
        </Form>
      </Pannello>
      <div className="space-y-2">
        {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
        {!note.length && <p className="vuoto">Nessuna nota per questo cantiere.</p>}
        <ul className="space-y-2">
          {note.map((n) => (
            <li key={n.id} className="card">
              <p className="whitespace-pre-wrap break-words">{n.testo}</p>
              <div className="mt-2 flex justify-between gap-3 text-sm text-stone-500">
                <span>{n.autore} · {new Date(n.data).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}</span>
                {n.puo && <button onClick={() => elimina(n.id)} className="pericolo">Elimina</button>}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Colonne>
  );
}

function Spese({ c, onChange }) {
  const [spese, setSpese] = useState([]);
  const [aperto, setAperto] = useState(false);
  const carica = () => api(`/cantieri/${c.id}/spese`).then(setSpese).catch(() => {});
  useAggiorna(carica, c.id);
  const elimina = async (id) => {
    if (!(await conferma('Eliminare questa spesa?'))) return;
    try { await api(`/spese/${id}/elimina`, {}); await carica(); await onChange(); } catch (x) { window.alert(x.message); }
  };
  return (
    <Colonne>
      <Pannello etichetta="Aggiungi spesa" aperto={aperto} onApri={() => setAperto(true)} onChiudi={() => setAperto(false)}>
        <Form button="Salva spesa" onSend={async (d) => { await api(`/cantieri/${c.id}/spese`, d); await carica(); await onChange(); setAperto(false); }}>
          <select name="categoria" aria-label="Categoria">{['Materiali', 'Manodopera', 'Trasporto', 'Varie'].map((x) => <option key={x}>{x}</option>)}</select>
          <input name="importo" inputMode="decimal" placeholder="Importo in €" required />
          <input name="descrizione" placeholder="Descrizione (facoltativa)" maxLength={200} />
        </Form>
      </Pannello>
      <div>
        {!spese.length && <p className="vuoto">Nessuna spesa registrata.</p>}
        {!!spese.length && (
          <ul className="card divide-y divide-stone-100 !py-1">
            {spese.map((s) => (
              <li key={s.id} className="flex justify-between gap-3 py-3">
                <div className="min-w-0"><p className="font-medium">{s.categoria}</p><p className="break-words text-sm text-stone-500">{[s.descrizione, new Date(s.data).toLocaleDateString('it-IT'), s.autore].filter(Boolean).join(' · ')}</p></div>
                <div className="shrink-0 text-right"><p className="font-semibold">{euro(s.importo)}</p>{s.puo && <button onClick={() => elimina(s.id)} className="pericolo">Elimina</button>}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Colonne>
  );
}

const SCHEDE = ['Lavori', 'Da fare', 'Note', 'Acquisti', 'Spese', 'File', 'Persone'];

const COLORE = { Utile: 'text-lime-700', Lavori: 'text-emerald-700', 'Da fare': 'text-rose-700', Note: 'text-teal-700', Acquisti: 'text-orange-700', Spese: 'text-amber-700', File: 'text-sky-700', Persone: 'text-violet-700' };

function Dettaglio({ c, onBack, onChange }) {
  const [scheda, setScheda] = useState(() => ricordato('scheda:' + c.id, SCHEDE[0]));
  useEffect(() => ricorda('scheda:' + c.id, scheda), [c.id, scheda]);
  const schede = c.utile ? [...SCHEDE, 'Utile'] : SCHEDE;
  const [menu, setMenu] = useState(false);
  const [modifica, setModifica] = useState(false);
  const destinazione = encodeURIComponent(c.indirizzo || (c.lat != null ? `${c.lat},${c.lng}` : ''));
  const elimina = async () => {
    setMenu(false);
    if (!(await conferma(`Eliminare «${c.nome}» con tutte le spese e i file? Non si può annullare.`))) return;
    try { await api(`/cantieri/${c.id}/elimina`, {}); await onChange(); onBack(); }
    catch (x) { window.alert(x.message); }
  };
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <button onClick={onBack} className="azione">← Cantieri</button>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <h2 className="min-w-0 break-words text-2xl font-bold">{c.nome}</h2>
            {destinazione && (
              <div className="flex flex-wrap gap-2">
                <a className="rounded-xl bg-amber-500 px-3 py-2.5 text-sm font-bold text-amber-950 shadow-sm hover:bg-amber-400" href={`https://www.google.com/maps/search/?api=1&query=${destinazione}`} target="_blank" rel="noreferrer">Google Maps</a>
                <a className="rounded-xl bg-amber-500 px-3 py-2.5 text-sm font-bold text-amber-950 shadow-sm hover:bg-amber-400" href={`https://maps.apple.com/?q=${destinazione}`} target="_blank" rel="noreferrer">Apple Maps</a>
              </div>
            )}
          </div>
          {!c.creato && <p className="text-sm text-stone-500">Creato da {c.capo}</p>}
        </div>
        {!!(c.proprietario || c.elimina) && (
          <div className="relative">
            <button onClick={() => setMenu(!menu)} aria-label="Altre azioni" aria-expanded={menu} className="cursor-pointer rounded-xl px-3 py-1 text-2xl leading-none hover:bg-stone-200">⋯</button>
            {menu && (
              <div className="absolute right-0 z-20 w-48 rounded-xl border border-stone-200 bg-white p-1 shadow-lg">
                {!!c.proprietario && <button onClick={() => { setMenu(false); setModifica(true); }} className="w-full cursor-pointer rounded-lg px-3 py-2 text-left hover:bg-amber-50">Modifica cantiere</button>}
                {!!c.elimina && <button onClick={elimina} className="w-full cursor-pointer rounded-lg px-3 py-2 text-left text-red-700 hover:bg-red-50">Elimina cantiere</button>}
              </div>
            )}
          </div>
        )}
      </div>
      {modifica && (
        <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 md:items-center" onClick={(e) => e.target === e.currentTarget && setModifica(false)}>
          <div role="dialog" aria-label="Modifica cantiere" className="max-h-[85vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 md:max-w-md md:rounded-2xl">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="font-semibold">Modifica cantiere</h3>
              <button type="button" onClick={() => setModifica(false)} className="azione">Chiudi</button>
            </div>
            <Form button="Salva" onSend={async (d) => { await api(`/cantieri/${c.id}/modifica`, d); await onChange(); setModifica(false); }}>
              <label className="block text-sm text-stone-600">Nome<input name="nome" defaultValue={c.nome} maxLength={80} required /></label>
              <label className="block text-sm text-stone-600">Indirizzo<input name="indirizzo" defaultValue={c.indirizzo} maxLength={200} /></label>
              {c.cambiaBudget && <label className="block text-sm text-stone-600">Budget iniziale in €<input name="budget" inputMode="decimal" defaultValue={String(c.budget / 100).replace('.', ',')} required /></label>}
            </Form>
          </div>
        </div>
      )}
      <div className="rounded-2xl bg-amber-100 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="text-3xl font-bold">{euro(c.speso)} <span className="text-sm font-normal text-amber-900">su {euro(c.budget)}</span></p>
        </div>
        <Barra {...c} />
        {c.indirizzo && <p className="mt-2 text-sm text-amber-900">{c.indirizzo}</p>}
      </div>
      <div role="tablist" aria-label="Sezioni del cantiere" className={`grid grid-cols-4 gap-2 ${c.utile ? 'lg:grid-cols-8' : 'md:grid-cols-7'}`}>
        {schede.map((x) => (
          <button key={x} role="tab" aria-selected={scheda === x} onClick={() => setScheda(x)} className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl border py-3 text-sm font-semibold shadow-sm ${scheda === x ? 'border-amber-500 bg-amber-500 text-amber-950' : 'border-stone-300 bg-white text-stone-700 hover:border-amber-400'}`}>
            <span className={scheda === x ? '' : COLORE[x]}><Icona nome={x} /></span>{x}
          </button>
        ))}
      </div>
      {scheda === 'Lavori' && <Crono cantiere={c.id} api={api} />}
      {scheda === 'Utile' && !!c.utile && <Utile cantiere={c.id} api={api} Form={Form} />}
      {scheda === 'Da fare' && <DaFare cantiere={c.id} api={api} Form={Form} />}
      {scheda === 'Note' && <Note cantiere={c.id} />}
      {scheda === 'Acquisti' && <Acquisti cantiere={c.id} api={api} Form={Form} />}
      {scheda === 'Spese' && <Spese c={c} onChange={onChange} />}
      {scheda === 'File' && <Allegati cantiere={c.id} />}
      {scheda === 'Persone' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
          <Contatti cantiere={c.id} />
          {!!c.proprietario && <Squadra cantiere={c.id} />}
        </div>
      )}
    </div>
  );
}

function Inviti() {
  const [aperto, setAperto] = useState(false);
  const [lista, setLista] = useState([]);
  const [errore, setErrore] = useState('');
  const carica = () => api('/inviti/lista').then(setLista).catch((x) => setErrore(x.message));
  useAggiorna(carica);
  const togli = async (email) => {
    if (!(await conferma(`Togliere l'invito a ${email}? Non potrà più entrare nell'app.`, 'Togli'))) return;
    try { await api('/inviti/elimina', { email }); carica(); } catch (x) { setErrore(x.message); }
  };
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">Inviti</h2>
      <Colonne>
        <Pannello etichetta="Invita" titolo="Nuovo invito" aperto={aperto} onApri={() => setAperto(true)} onChiudi={() => setAperto(false)}>
          <Form button="Invita" onSend={async (d) => { await api('/inviti/aggiungi', d); await carica(); setAperto(false); }}>
            <input name="email" type="email" placeholder="Email da invitare" required />
            <SceltaRuolo />
          </Form>
          <p className="mt-3 text-sm text-stone-500">Poi mandale il link che compare accanto al suo nome. Togliendo un invito, la persona non può più entrare.</p>
        </Pannello>
        <div className="space-y-2">
          {errore && <p role="alert" className="text-red-700">{errore}</p>}
          {!lista.length && <p className="vuoto">Nessun invitato.</p>}
          <ul className="space-y-2">
            {lista.map((i) => (
              <li key={i.email} className="card space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0"><p className="truncate font-medium">{i.email}</p><p className="text-sm text-stone-500">{i.iscritto ? 'Già registrato' : 'In attesa'}</p></div>
                  {i.ruolo === 'responsabile' ? <span className="text-sm font-semibold text-stone-500">Responsabile</span> : <button onClick={() => togli(i.email)} className="pericolo">Togli</button>}
                </div>
                {i.ruolo !== 'responsabile' && <label className="flex items-center gap-3 text-sm">Ruolo<SceltaRuolo value={i.ruolo} onChange={async (e) => { try { await api('/inviti/ruolo', { email: i.email, ruolo: e.target.value }); setErrore(''); } catch (x) { setErrore(x.message); } carica(); }} /></label>}
                {!i.iscritto && i.codice && <LinkInvito email={i.email} codice={i.codice} />}
                {!!i.iscritto && i.ruolo !== 'responsabile' && <LinkPassword api={api} path="/inviti/reimposta" email={i.email} />}
                {!!i.dueFattori && i.ruolo !== 'responsabile' && <button className="azione" onClick={async () => { if (!(await conferma(`Azzerare codice e Face ID di ${i.email}? Fallo solo se ha perso il telefono.`, 'Azzera'))) return; try { await api('/inviti/azzera-codice', { email: i.email }); setErrore(''); } catch (x) { setErrore(x.message); } carica(); }}>Azzera accessi (telefono perso)</button>}
              </li>
            ))}
          </ul>
        </div>
      </Colonne>
    </div>
  );
}

const selettore = 'contacts' in navigator && 'ContactsManager' in window;

function Rubrica() {
  const [aperto, setAperto] = useState(false);
  const [lista, setLista] = useState([]);
  const [cerca, setCerca] = useState('');
  const [anteprima, setAnteprima] = useState(null);
  const [scelti, setScelti] = useState(new Set());
  const [filtro, setFiltro] = useState('');
  const [messaggio, setMessaggio] = useState('');
  const [attesa, setAttesa] = useState(false);
  const carica = () => api('/contatti').then(setLista).catch((x) => setMessaggio(x.message));
  useAggiorna(carica);
  const trova = (l, q) => l.filter((k) => `${k.nome} ${k.ruolo || ''} ${k.telefono}`.toLowerCase().includes(q.toLowerCase()));

  const importa = async (contatti) => {
    setAttesa(true); setMessaggio('');
    let aggiunti = 0, saltati = 0;
    try {
      for (let i = 0; i < contatti.length; i += 20) {
        const r = await api('/contatti/importa', { contatti: contatti.slice(i, i + 20) });
        aggiunti += r.aggiunti; saltati += r.saltati;
      }
      setMessaggio(`Importati: ${aggiunti}.${saltati ? ` Saltati perché già presenti o non validi: ${saltati}.` : ''}`);
      setAnteprima(null);
    } catch (x) { setMessaggio(x.message); }
    setAttesa(false); carica();
  };
  const daTelefono = async () => {
    try {
      const presi = await navigator.contacts.select(['name', 'tel'], { multiple: true });
      const validi = presi.map((p) => ({ nome: p.name?.[0] || numero(p.tel?.[0]), telefono: numero(p.tel?.[0]) })).filter((k) => k.telefono);
      if (validi.length) await importa(validi);
    } catch { setMessaggio('Impossibile aprire la rubrica del telefono.'); }
  };
  const daFile = async (e) => {
    const input = e.target, file = input.files[0];
    if (!file) return;
    setAperto(false);
    const trovati = leggiVcard(await file.text()).map((k, i) => ({ ...k, i }));
    input.value = '';
    if (!trovati.length) return setMessaggio('Nel file non ho trovato contatti con un numero di telefono.');
    setMessaggio(''); setFiltro('');
    setScelti(new Set(trovati.length === 1 ? [0] : []));
    setAnteprima(trovati);
  };
  const cambia = (i) => { const s = new Set(scelti); s.has(i) ? s.delete(i) : s.add(i); setScelti(s); };
  const elimina = async (k) => {
    if (!(await conferma(`Eliminare «${k.nome}» dalla rubrica e da tutti i cantieri?`))) return;
    try { await api('/contatti/elimina', { id: k.id }); carica(); } catch (x) { setMessaggio(x.message); }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">Rubrica</h2>
      <Colonne>
        <Pannello etichetta="Nuovo contatto" aperto={aperto} onApri={() => setAperto(true)} onChiudi={() => setAperto(false)}>
          <Form button="Salva contatto" onSend={async (d) => {
            const r = await api('/contatti/importa', { contatti: [d] });
            if (!r.aggiunti) throw new Error('Numero non valido o già in rubrica');
            setMessaggio(''); await carica(); setAperto(false);
          }}>
            <input name="nome" placeholder="Nome" required />
            <input name="ruolo" placeholder="Ruolo (es. elettricista)" />
            <input name="telefono" type="tel" placeholder="Telefono" required />
          </Form>
          <div className="mt-4 space-y-2 border-t border-stone-200 pt-4">
            {selettore && <button onClick={async () => { await daTelefono(); setAperto(false); }} disabled={attesa} className="btn2 w-full !py-3">Importa dal telefono</button>}
            <label className="btn2 block w-full !py-3 text-center">Importa da file contatto (.vcf)<input type="file" accept=".vcf,text/vcard,text/x-vcard" hidden onChange={daFile} /></label>
          </div>
        </Pannello>
        <div className="space-y-3">
          {messaggio && <p role="status" className="text-sm text-stone-600">{messaggio}</p>}
          {anteprima && (
            <div className="card space-y-3" data-occupato>
              <p className="font-semibold">Scegli chi importare ({scelti.size} di {anteprima.length})</p>
              {anteprima.length > 8 && <input placeholder="Cerca nel file" value={filtro} onChange={(e) => setFiltro(e.target.value)} />}
              <ul className="max-h-72 divide-y divide-stone-100 overflow-y-auto">
                {trova(anteprima, filtro).map((k) => (
                  <li key={k.i}><label className="flex cursor-pointer items-center gap-3 py-2"><input type="checkbox" className="!h-5 !w-5" checked={scelti.has(k.i)} onChange={() => cambia(k.i)} /><span className="min-w-0 flex-1 truncate">{k.nome}</span><span className="text-sm text-stone-500">{k.telefono}</span></label></li>
                ))}
              </ul>
              <button className="btn w-full" disabled={attesa || !scelti.size} onClick={() => importa(anteprima.filter((k) => scelti.has(k.i)).map(({ nome, telefono }) => ({ nome, telefono })))}>{attesa ? 'Attendi…' : 'Importa selezionati'}</button>
              <button className="azione w-full" onClick={() => setAnteprima(null)}>Annulla</button>
            </div>
          )}
          <input type="search" placeholder="Cerca per nome, ruolo o numero" value={cerca} onChange={(e) => setCerca(e.target.value)} />
          {!lista.length && <p className="vuoto">La rubrica è vuota.</p>}
          <ul className="space-y-2">
            {trova(lista, cerca).map((k) => (
              <li key={k.id} className="card flex flex-wrap items-center gap-2">
                <div className="min-w-0 basis-full sm:basis-0 sm:grow"><p className="truncate font-medium">{k.nome}</p><p className="text-sm text-stone-500">{k.ruolo ? `${k.ruolo} · ` : ''}{k.telefono}</p></div>
                {k.telefono ? (<>
            <a href={`tel:${numero(k.telefono)}`} className="btn !py-2 text-sm">Chiama</a>
                <a href={whatsapp(k.telefono)} target="_blank" rel="noreferrer" className="rounded-xl bg-emerald-100 px-3 py-2 text-sm font-semibold text-emerald-900">WhatsApp</a>
            </>) : <span className="text-sm text-stone-500">Numero mancante</span>}
                <button onClick={() => elimina(k)} className="pericolo ml-auto sm:ml-2">Elimina</button>
              </li>
            ))}
          </ul>
        </div>
      </Colonne>
    </div>
  );
}

// stato della copia di sicurezza, nel profilo dell'Host
function Backup() {
  const [s, setS] = useState(null);
  const [errore, setErrore] = useState('');
  const [attesa, setAttesa] = useState(false);
  useEffect(() => { api('/backup/stato').then(setS).catch((x) => setErrore(x.message)); }, []);
  const esegui = async () => {
    setAttesa(true); setErrore('');
    try { setS(await api('/backup/esegui', {})); } catch (x) { setErrore(x.message); }
    setAttesa(false);
  };
  const quando = s?.quando && new Date(s.quando).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });
  return (
    <div className="card space-y-3">
      <h3 className="font-semibold">Copia di sicurezza</h3>
      {s && <p className="text-sm text-stone-600">{quando ? `Ultima copia: ${quando} · ${s.file ?? 0} file` : 'Nessuna copia ancora fatta.'}{s.mancanti > 0 && ` · ${s.mancanti} ancora da copiare`}</p>}
      {s?.quando && Date.now() - s.quando > 2 * 864e5 && <p role="alert" className="text-sm text-red-700">Attenzione: la copia è ferma da più di 2 giorni.</p>}
      {(errore || s?.errore) && <p role="alert" className="text-sm text-red-700">{errore || s.errore}</p>}
      <button onClick={esegui} disabled={attesa} className="btn2 w-full !py-3">{attesa ? 'Copio…' : 'Fai una copia adesso'}</button>
    </div>
  );
}

function Cantieri({ nome, admin, host, azienda, ruolo, onExit, email, codice, onCambiato, senzaVecchia }) {
  const [pagina, setPagina] = useState(() => ricordato('pagina', 'cantieri'));
  const [lista, setLista] = useState(null);
  const [id, setId] = useState(() => ricordato('cantiere', null));
  useEffect(() => { ricorda('pagina', pagina); ricorda('cantiere', id); }, [pagina, id]);
  const [nuovo, setNuovo] = useState(false);
  const [cerca, setCerca] = useState('');
  const [pos, setPos] = useState(null);
  const carica = () => api('/cantieri').then(setLista).catch(() => {});
  useAggiorna(carica);
  const [nuovi, setNuovi] = useState(0);
  const contaNuovi = () => api('/aiuto/nuovi').then((r) => setNuovi(r.n)).catch(() => {});
  useAggiorna(contaNuovi);
  const scelto = lista?.find((c) => c.id === id);
  const vai = (p) => { setPagina(p); setId(null); window.scrollTo(0, 0); };
  const [cercoVia, setCercoVia] = useState('');
  const chiudiNuovo = () => { setNuovo(false); setPos(null); setCercoVia(''); };
  const posizione = (e) => {
    const campo = e.currentTarget.form.elements.indirizzo;
    setCercoVia('Cerco la posizione…');
    navigator.geolocation.getCurrentPosition(async (p) => {
      const punto = { lat: p.coords.latitude, lng: p.coords.longitude };
      setPos(punto);
      try { campo.value = (await api('/indirizzo', punto)).indirizzo; setCercoVia('Controlla la via: puoi correggerla a mano.'); }
      catch { campo.value = `${punto.lat.toFixed(6)}, ${punto.lng.toFixed(6)}`; setCercoVia('Via non trovata: ho scritto le coordinate.'); }
    }, () => setCercoVia('Posizione non disponibile: controlla i permessi del browser.'), { enableHighAccuracy: true, timeout: 15000 });
  };
  const ufficio = ruolo !== 'operaio';
  const apriCantiere = async (cid) => { await carica(); setPagina('cantieri'); setId(cid); window.scrollTo(0, 0); };
  const voci = [['cantieri', 'Cantieri'], ...(ufficio ? [['clienti', 'Clienti'], ['preventivi', 'Preventivi']] : []), ['rubrica', 'Rubrica'], ...(admin ? [['prodotti', 'Prodotti'], ['inviti', 'Inviti']] : []), ...(host ? [['aziende', 'Aziende']] : []), ['aiuto', 'Aiuto'], ['profilo', 'Profilo']];
  // sul telefono, con i clienti, le voci meno usate stanno dentro "Altro"
  const principali = ['cantieri', 'clienti', 'preventivi'];
  const secondarie = voci.filter(([p]) => !principali.includes(p));
  const inAltro = (p) => ufficio && !principali.includes(p);
  const pallino = (etichetta) => <span aria-label={etichetta} className="absolute -right-3 -top-1 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-4 text-white">{nuovi}</span>;
  const stileVoce = (attiva) => `flex-1 cursor-pointer flex-col items-center gap-0.5 py-2 text-xs md:flex-none md:flex-row md:gap-3 md:rounded-xl md:px-3 md:py-3 md:text-base ${attiva ? 'font-semibold text-amber-700 md:bg-amber-100 md:text-amber-950' : 'text-stone-500 md:hover:bg-stone-100'}`;
  const trovati = (lista || []).filter((c) => `${c.nome} ${c.indirizzo || ''}`.toLowerCase().includes(cerca.trim().toLowerCase()));
  return (
    <div className="md:flex">
      <nav className="print:!hidden fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:h-screen md:w-52 md:shrink-0 md:flex-col md:justify-start md:gap-1 md:border-r md:border-t-0 md:p-3">
        <p className="hidden px-3 py-2 text-2xl font-bold text-amber-500 md:block">WorkLess</p>
        {voci.map(([p, testo]) => (
          <button key={p} onClick={() => vai(p)} aria-current={pagina === p ? 'page' : undefined} className={`${inAltro(p) ? 'hidden md:flex' : 'flex'} ${stileVoce(pagina === p)} ${p === 'profilo' ? 'md:mt-auto' : ''}`}><span className="relative"><Icona nome={p} />{p === 'aiuto' && nuovi > 0 && pallino(`${nuovi} nuovi`)}</span>{testo}</button>
        ))}
        {ufficio && <button onClick={() => vai('altro')} aria-current={pagina === 'altro' ? 'page' : undefined} className={`flex md:hidden ${stileVoce(pagina === 'altro' || inAltro(pagina))}`}><span className="relative"><Icona nome="altro" />{nuovi > 0 && pallino(`${nuovi} nuovi messaggi`)}</span>Altro</button>}
      </nav>
      <main className="mx-auto w-full min-w-0 max-w-5xl px-4 pb-40 pt-4 md:px-8 md:pb-10 md:pt-6 print:max-w-none print:p-0">
        {pagina === 'altro' && (
          <div className="space-y-3">
            <h2 className="text-2xl font-bold">Altro</h2>
            {secondarie.map(([p, testo]) => (
              <button key={p} onClick={() => vai(p)} className="card flex w-full cursor-pointer items-center gap-4 text-left text-lg font-semibold"><span className="text-amber-700"><Icona nome={p} /></span>{testo}{p === 'aiuto' && nuovi > 0 && <span className="ml-auto rounded-full bg-red-600 px-2 text-sm text-white">{nuovi}</span>}</button>
            ))}
          </div>
        )}
        {pagina === 'clienti' && ufficio && <Clienti api={api} Form={Form} apriCantiere={apriCantiere} />}
        {pagina === 'preventivi' && ufficio && <Preventivi api={api} Form={Form} apriCantiere={apriCantiere} />}
        {pagina === 'rubrica' && <Rubrica />}
        {pagina === 'inviti' && admin && <Inviti />}
        {pagina === 'aziende' && host && <Aziende api={api} Form={Form} LinkInvito={LinkInvito} />}
        {pagina === 'prodotti' && <Prodotti api={api} Form={Form} />}
        {pagina === 'aiuto' && <Aiuto admin={host} api={api} Form={Form} onLetti={contaNuovi} />}
        {pagina === 'profilo' && (
          <div className="max-w-md space-y-4">
            <h2 className="text-2xl font-bold">Profilo</h2>
            <div className="card space-y-4"><p>Ciao <span className="font-semibold">{nome}</span><span className="block text-sm text-stone-500">Ruolo: {RUOLI[ruolo]}</span>{azienda && <span className="block text-sm text-stone-500">Azienda: {azienda}</span>}</p><button onClick={onExit} className="btn2 w-full !py-3">Esci dall’account</button></div>
            <Impronta api={api} Form={Form} />
            <Account api={api} Form={Form} email={email} senzaVecchia={senzaVecchia} />
            <Sicurezza api={api} Form={Form} email={email} codice={codice} onCambiato={onCambiato} />
            {host && <Backup />}
          </div>
        )}
        {pagina === 'cantieri' && (scelto ? <Dettaglio key={scelto.id} c={scelto} onBack={() => setId(null)} onChange={carica} /> : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-2xl font-bold">{ruolo === 'operaio' ? 'I tuoi cantieri' : 'Cantieri'}</h2>
              <Pannello finestra etichetta="Nuovo cantiere" aperto={nuovo} onApri={() => setNuovo(true)} onChiudi={chiudiNuovo}>
                <Form button="Salva cantiere" onSend={async (d) => { await api('/cantieri', { ...d, ...pos }); chiudiNuovo(); await carica(); }}>
                  <input name="nome" placeholder="Nome cantiere" required />
                  <input name="indirizzo" placeholder="Indirizzo" />
                  <input name="budget" inputMode="decimal" placeholder="Budget in €" />
                  <button type="button" onClick={posizione} className="btn2 w-full !py-3">{pos ? 'Posizione acquisita ✓' : 'Usa la mia posizione'}</button>
                  {cercoVia && <p role="status" className="text-sm text-stone-600">{cercoVia}</p>}
                  <p className="text-xs text-stone-500">Ricerca della via: © <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a></p>
                </Form>
              </Pannello>
            </div>
            {!!lista?.length && <input type="search" placeholder="Cerca cantiere" aria-label="Cerca cantiere" value={cerca} onChange={(e) => setCerca(e.target.value)} />}
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {trovati.map((c) => (
                <li key={c.id}>
                  <button onClick={() => { setId(c.id); window.scrollTo(0, 0); }} className="card h-full w-full cursor-pointer text-left hover:border-amber-400 hover:shadow-md">
                    <div className="flex justify-between gap-3"><span className="min-w-0 truncate text-lg font-semibold">{c.nome}</span>{!c.creato && <span className="max-w-[45%] self-center truncate rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-900">di {c.capo}</span>}</div>
                    <p className="truncate text-sm text-stone-500">{c.indirizzo || 'Indirizzo non indicato'}</p>
                    <p className="mt-3 font-semibold">{euro(c.speso)} <span className="text-sm font-normal text-stone-500">su {euro(c.budget)}</span></p>
                    <Barra {...c} />
                  </button>
                </li>
              ))}
            </ul>
            {lista && !lista.length && <p className="vuoto">Nessun cantiere: creane uno.</p>}
            {!!lista?.length && !trovati.length && <p className="vuoto">Nessun cantiere trovato.</p>}
          </div>
        ))}
      </main>
    </div>
  );
}

function App() {
  const [io, setIo] = useState();
  useEffect(() => {
    const fuori = () => setIo(null);
    // quando si torna sull'app si ricontrolla che l'accesso sia ancora valido
    const controlla = () => { if (!document.hidden) api('/io').catch(() => {}); };
    window.addEventListener('uscito', fuori);
    document.addEventListener('visibilitychange', controlla);
    api('/io').then(setIo).catch(() => setIo(null));
    return () => { window.removeEventListener('uscito', fuori); document.removeEventListener('visibilitychange', controlla); };
  }, []);
  // il ruolo può cambiare mentre l'app è aperta
  useAggiorna(() => { api('/io').then(setIo).catch(() => {}); });
  // una volta aperta, l'attivazione obbligatoria resta finché i codici di emergenza non sono salvati
  const [obbligo, setObbligo] = useState(false);
  if (io?.codice.obbligatorio && !io.codice.attivo && !obbligo) setObbligo(true);
  if (!io && obbligo) setObbligo(false);
  const [reimposta, setReimposta] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('reimposta'));
  useEffect(() => {
    const leggi = () => setReimposta(new URLSearchParams(window.location.hash.slice(1)).get('reimposta'));
    window.addEventListener('hashchange', leggi);
    return () => window.removeEventListener('hashchange', leggi);
  }, []);
  if (reimposta) return <Reimposta api={api} Form={Form} token={reimposta} onFine={() => { window.history.replaceState(null, '', window.location.pathname); setReimposta(null); setIo(undefined); api('/io').then(setIo).catch(() => setIo(null)); }} />;
  if (io === undefined) return null;
  const ricarica = () => api('/io').then(setIo).catch(() => {});
  const esci = async () => { try { await api('/esci', {}); sessionStorage.clear(); setIo(null); } catch (x) { window.alert(x.message); } };
  if (!io) return <Accesso onOk={() => api('/io').then(setIo)} />;
  if (obbligo) return (
    <main className="mx-auto max-w-sm px-4 py-10 space-y-5">
      <h1 className="text-center text-4xl font-bold text-amber-500">WorkLess</h1>
      <div className="card space-y-4">
        <h2 className="text-xl font-bold">Proteggi il tuo account</h2>
        <p className="text-sm text-stone-600">Per il tuo ruolo serve anche un codice a 6 cifre, oltre alla password. Si imposta una volta sola.</p>
        <Attiva api={api} Form={Form} email={io.email} onFine={async () => { await ricarica(); setObbligo(false); }} />
      </div>
      <button className="azione" onClick={esci}>Esci</button>
    </main>
  );
  return <Cantieri nome={io.nome} email={io.email} codice={io.codice} onCambiato={ricarica} senzaVecchia={io.senzaVecchia} admin={io.admin} host={io.host} azienda={io.azienda} ruolo={io.ruolo} onExit={esci} />;
}
createRoot(document.getElementById('root')).render(<App />);
