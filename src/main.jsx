import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { leggiVcard, numero } from './vcard.js';
import Crono from './crono.jsx';

async function api(path, body) {
  const r = await fetch('/api' + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  const d = await r.json().catch(() => ({}));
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

function Accesso({ onOk }) {
  const [nuovo, setNuovo] = useState(false);
  return (
    <main className="mx-auto max-w-sm px-4 py-16 space-y-5">
      <h1 className="text-center text-4xl font-bold text-amber-500">WorkLess</h1>
      <div className="card space-y-4">
        <Form button={nuovo ? 'Crea account' : 'Accedi'} onSend={async (d) => onOk(await api(nuovo ? '/registrati' : '/accedi', d))}>
          {nuovo && <input name="nome" placeholder="Nome" autoComplete="name" required />}
          <input name="email" type="email" placeholder="Email" autoComplete="email" required />
          <input name="password" type="password" placeholder={nuovo ? 'Password (almeno 10 caratteri)' : 'Password'} autoComplete={nuovo ? 'new-password' : 'current-password'} required />
        </Form>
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
  useEffect(() => { carica(); }, [cantiere]);
  const invia = async (e) => {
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
  };
  const elimina = async (f) => {
    if (!window.confirm(`Eliminare «${f.nome}»?`)) return;
    try { await api(`/file/${f.id}/elimina`, {}); carica(); } catch (x) { setStato(x.message); }
  };
  return (
    <div className="card space-y-3">
      <h3 className="font-semibold">File e foto</h3>
      <label className="btn block text-center">Aggiungi foto o PDF<input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf" multiple hidden onChange={invia} /></label>
      {stato && <p role="status" className="text-sm text-stone-600">{stato}</p>}
      {!file.length && <p className="text-stone-500">Nessun file caricato.</p>}
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {file.map((f) => (
          <li key={f.id} className="overflow-hidden rounded-xl border border-stone-200">
            <a href={`/api/file/${f.id}`} target="_blank" rel="noreferrer" className="block">
              {['image/jpeg', 'image/png', 'image/webp'].includes(f.tipo)
                ? <img src={`/api/file/${f.id}`} alt={f.nome} loading="lazy" className="h-28 w-full object-cover" />
                : <span className="flex h-28 items-center justify-center bg-amber-100 font-semibold">{f.tipo === 'application/pdf' ? 'PDF' : 'FOTO'}</span>}
              <span className="block truncate px-2 pt-2 text-sm">{f.nome}</span>
            </a>
            {f.puo && <button onClick={() => elimina(f)} className="px-2 py-2 text-sm text-red-700 cursor-pointer">Elimina</button>}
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
  useEffect(() => { carica(); }, [cantiere]);
  const azione = async (path, body, domanda) => {
    if (domanda && !window.confirm(domanda)) return;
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
            <a href={`tel:${k.telefono.replace(/[^0-9+]/g, '')}`} className="btn !py-2 text-sm">Chiama</a>
            <a href={whatsapp(k.telefono)} target="_blank" rel="noreferrer" className="rounded-xl bg-emerald-100 px-3 py-2 text-sm font-semibold text-emerald-900">WhatsApp</a>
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
  const base = `/cantieri/${cantiere}/squadra`;
  const carica = () => api(base).then(setLista).catch((x) => setErrore(x.message));
  useEffect(() => { carica(); }, [cantiere]);
  const togli = async (email) => {
    if (!window.confirm(`Togliere ${email} dalla squadra?`)) return;
    try { await api(base + '/togli', { email }); carica(); } catch (x) { setErrore(x.message); }
  };
  return (
    <div className="card space-y-3">
      <h3 className="font-semibold">Squadra</h3>
      <p className="text-sm text-stone-500">Chi aggiungi vede spese, budget, file e contatti di questo cantiere.</p>
      {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
      <ul className="divide-y divide-stone-100">
        {lista.map((p) => (
          <li key={p.email} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0"><p className="truncate font-medium">{p.nome || p.email}</p><p className="truncate text-sm text-stone-500">{p.nome ? p.email : 'Non ancora registrato'}</p></div>
            <button onClick={() => togli(p.email)} className="text-sm text-red-700 cursor-pointer">Togli</button>
          </li>
        ))}
      </ul>
      <Form button="Aggiungi alla squadra" onSend={async (d) => { await api(base, d); await carica(); }}>
        <input name="email" type="email" placeholder="Email del collega" required />
      </Form>
    </div>
  );
}

function Note({ cantiere }) {
  const [note, setNote] = useState([]);
  const [errore, setErrore] = useState('');
  const base = `/cantieri/${cantiere}/note`;
  const carica = () => api(base).then(setNote).catch((x) => setErrore(x.message));
  useEffect(() => { carica(); }, [cantiere]);
  const elimina = async (id) => {
    if (!window.confirm('Eliminare questa nota?')) return;
    try { await api(`${base}/${id}/elimina`, {}); setErrore(''); await carica(); } catch (x) { setErrore(x.message); }
  };
  return (
    <div className="card space-y-3">
      <h3 className="font-semibold">Note</h3>
      <Form button="Salva nota" onSend={async (d) => { await api(base, d); await carica(); }}>
        <textarea name="testo" rows={3} maxLength={1000} placeholder="Scrivi qui una nota…" aria-label="Nuova nota" className="w-full rounded-xl border border-stone-300 bg-white px-3 py-3 text-base" required />
      </Form>
      {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
      <ul className="divide-y divide-stone-100">
        {note.map((n) => (
          <li key={n.id} className="py-2">
            <p className="whitespace-pre-wrap break-words">{n.testo}</p>
            <div className="flex justify-between gap-3 text-sm text-stone-500">
              <span>{n.autore} · {new Date(n.data).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}</span>
              {n.puo && <button onClick={() => elimina(n.id)} className="text-red-700 cursor-pointer">Elimina</button>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Dettaglio({ c, onBack, onChange }) {
  const [spese, setSpese] = useState([]);
  const carica = () => api(`/cantieri/${c.id}/spese`).then(setSpese).catch(() => {});
  useEffect(() => { carica(); }, [c.id]);
  const destinazione = encodeURIComponent(c.indirizzo || (c.lat != null ? `${c.lat},${c.lng}` : ''));
  const elimina = async () => {
    if (!window.confirm(`Eliminare «${c.nome}» con tutte le spese e i file? Non si può annullare.`)) return;
    try { await api(`/cantieri/${c.id}/elimina`, {}); await onChange(); onBack(); }
    catch (x) { window.alert(x.message); }
  };
  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-orange-700 cursor-pointer">← Tutti i cantieri</button>
      <div className="card">
        <h2 className="text-xl font-semibold">{c.nome}</h2>
        <p className="text-sm text-stone-500">{c.indirizzo}</p>
        {destinazione && (
          <div className="mt-2 flex flex-wrap gap-2">
            <a className="rounded-xl bg-amber-100 px-3 py-2 text-sm font-medium" href={`https://www.google.com/maps/search/?api=1&query=${destinazione}`} target="_blank" rel="noreferrer">Google Maps</a>
            <a className="rounded-xl bg-amber-100 px-3 py-2 text-sm font-medium" href={`https://maps.apple.com/?q=${destinazione}`} target="_blank" rel="noreferrer">Apple Maps</a>
          </div>
        )}
        <p className="mt-2 text-2xl font-bold">{euro(c.speso)} <span className="text-sm font-normal text-stone-500">su {euro(c.budget)}</span></p>
        <Barra {...c} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <div className="card">
          <h3 className="mb-3 font-semibold">Aggiungi spesa</h3>
          <Form button="Salva spesa" onSend={async (d) => { await api(`/cantieri/${c.id}/spese`, d); await carica(); await onChange(); }}>
            <select name="categoria">{['Materiali', 'Manodopera', 'Trasporto', 'Varie'].map((x) => <option key={x}>{x}</option>)}</select>
            <input name="importo" inputMode="decimal" placeholder="Importo in €" required />
            <input name="descrizione" placeholder="Descrizione (facoltativa)" maxLength={200} />
          </Form>
        </div>
        <ul className="space-y-2">
          {!spese.length && <li className="text-stone-500">Nessuna spesa registrata.</li>}
          {spese.map((s) => (<li key={s.id} className="card flex justify-between gap-3"><div><p className="font-medium">{s.categoria}</p><p className="text-sm text-stone-500">{s.descrizione} · {new Date(s.data).toLocaleDateString('it-IT')}{s.autore ? ` · ${s.autore}` : ''}</p></div><div className="text-right"><p className="font-semibold">{euro(s.importo)}</p>{s.puo && <button onClick={async () => { if (!window.confirm('Eliminare questa spesa?')) return; try { await api(`/spese/${s.id}/elimina`, {}); await carica(); await onChange(); } catch (x) { window.alert(x.message); } }} className="text-sm text-red-700 cursor-pointer">Elimina</button>}</div></li>))}
        </ul>
      </div>
      {!!c.proprietario && <Squadra cantiere={c.id} />}
      {!c.proprietario && <p className="text-sm text-stone-500">Cantiere condiviso con te da {c.capo}.</p>}
      <Note cantiere={c.id} />
      <Crono cantiere={c.id} api={api} />
      <Contatti cantiere={c.id} />
      <Allegati cantiere={c.id} />
      {!!c.proprietario && <button onClick={elimina} className="w-full rounded-xl border border-red-300 py-3 font-medium text-red-700 cursor-pointer">Elimina cantiere</button>}
    </div>
  );
}

function Inviti({ onBack }) {
  const [lista, setLista] = useState([]);
  const [errore, setErrore] = useState('');
  const carica = () => api('/inviti/lista').then(setLista).catch((x) => setErrore(x.message));
  useEffect(() => { carica(); }, []);
  const togli = async (email) => {
    if (!window.confirm(`Togliere l'invito a ${email}?`)) return;
    try { await api('/inviti/elimina', { email }); carica(); } catch (x) { setErrore(x.message); }
  };
  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-orange-700 cursor-pointer">← Torna ai cantieri</button>
      <div className="card">
        <h2 className="mb-3 text-xl font-semibold">Inviti</h2>
        <Form button="Invita" onSend={async (d) => { await api('/inviti/aggiungi', d); await carica(); }}>
          <input name="email" type="email" placeholder="Email da invitare" required />
        </Form>
        <p className="mt-3 text-sm text-stone-500">L’app non invia email: avvisa tu la persona di registrarsi su workless.day.</p>
      </div>
      {errore && <p role="alert" className="text-red-700">{errore}</p>}
      <ul className="space-y-2">
        {!lista.length && <li className="text-stone-500">Nessun invitato.</li>}
        {lista.map((i) => (
          <li key={i.email} className="card flex items-center justify-between gap-3">
            <div className="min-w-0"><p className="truncate font-medium">{i.email}</p><p className="text-sm text-stone-500">{i.iscritto ? 'Già registrato' : 'In attesa'}</p></div>
            <button onClick={() => togli(i.email)} className="text-sm text-red-700 cursor-pointer">Togli</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const selettore = 'contacts' in navigator && 'ContactsManager' in window;

function Rubrica({ onBack }) {
  const [lista, setLista] = useState([]);
  const [cerca, setCerca] = useState('');
  const [anteprima, setAnteprima] = useState(null);
  const [scelti, setScelti] = useState(new Set());
  const [filtro, setFiltro] = useState('');
  const [messaggio, setMessaggio] = useState('');
  const [attesa, setAttesa] = useState(false);
  const carica = () => api('/contatti').then(setLista).catch((x) => setMessaggio(x.message));
  useEffect(() => { carica(); }, []);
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
    const trovati = leggiVcard(await file.text()).map((k, i) => ({ ...k, i }));
    input.value = '';
    if (!trovati.length) return setMessaggio('Nel file non ho trovato contatti con un numero di telefono.');
    setMessaggio(''); setFiltro('');
    setScelti(new Set(trovati.length === 1 ? [0] : []));
    setAnteprima(trovati);
  };
  const cambia = (i) => { const s = new Set(scelti); s.has(i) ? s.delete(i) : s.add(i); setScelti(s); };
  const elimina = async (k) => {
    if (!window.confirm(`Eliminare «${k.nome}» dalla rubrica e da tutti i cantieri?`)) return;
    try { await api('/contatti/elimina', { id: k.id }); carica(); } catch (x) { setMessaggio(x.message); }
  };

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="text-orange-700 cursor-pointer">← Torna ai cantieri</button>
      <h2 className="text-xl font-semibold">Rubrica</h2>
      <div className="card space-y-3">
        {selettore && <button onClick={daTelefono} disabled={attesa} className="btn w-full">Importa dal telefono</button>}
        <label className="block w-full cursor-pointer rounded-xl bg-amber-100 px-4 py-3 text-center font-semibold">Importa da file contatto (.vcf)<input type="file" accept=".vcf,text/vcard,text/x-vcard" hidden onChange={daFile} /></label>
        {messaggio && <p role="status" className="text-sm text-stone-600">{messaggio}</p>}
      </div>
      {anteprima && (
        <div className="card space-y-3">
          <p className="font-semibold">Scegli chi importare ({scelti.size} di {anteprima.length})</p>
          {anteprima.length > 8 && <input placeholder="Cerca nel file" value={filtro} onChange={(e) => setFiltro(e.target.value)} />}
          <ul className="max-h-72 divide-y divide-stone-100 overflow-y-auto">
            {trova(anteprima, filtro).map((k) => (
              <li key={k.i}><label className="flex cursor-pointer items-center gap-3 py-2"><input type="checkbox" className="!h-5 !w-5" checked={scelti.has(k.i)} onChange={() => cambia(k.i)} /><span className="min-w-0 flex-1 truncate">{k.nome}</span><span className="text-sm text-stone-500">{k.telefono}</span></label></li>
            ))}
          </ul>
          <button className="btn w-full" disabled={attesa || !scelti.size} onClick={() => importa(anteprima.filter((k) => scelti.has(k.i)).map(({ nome, telefono }) => ({ nome, telefono })))}>{attesa ? 'Attendi…' : 'Importa selezionati'}</button>
          <button className="w-full text-sm text-orange-700 cursor-pointer" onClick={() => setAnteprima(null)}>Annulla</button>
        </div>
      )}
      <input placeholder="Cerca per nome, ruolo o numero" value={cerca} onChange={(e) => setCerca(e.target.value)} />
      <ul className="space-y-2">
        {!lista.length && <li className="text-stone-500">La rubrica è vuota.</li>}
        {trova(lista, cerca).map((k) => (
          <li key={k.id} className="card flex flex-wrap items-center gap-2">
            <div className="min-w-0 basis-full sm:basis-0 sm:grow"><p className="truncate font-medium">{k.nome}</p><p className="text-sm text-stone-500">{k.ruolo ? `${k.ruolo} · ` : ''}{k.telefono}</p></div>
            <a href={`tel:${numero(k.telefono)}`} className="btn !py-2 text-sm">Chiama</a>
            <a href={whatsapp(k.telefono)} target="_blank" rel="noreferrer" className="rounded-xl bg-emerald-100 px-3 py-2 text-sm font-semibold text-emerald-900">WhatsApp</a>
            <button onClick={() => elimina(k)} className="text-sm text-red-700 cursor-pointer">Elimina</button>
          </li>
        ))}
      </ul>
      <div className="card">
        <h3 className="mb-3 font-semibold">Nuovo contatto</h3>
        <Form button="Salva contatto" onSend={async (d) => {
          const r = await api('/contatti/importa', { contatti: [d] });
          if (!r.aggiunti) throw new Error('Numero non valido o già in rubrica');
          setMessaggio(''); await carica();
        }}>
          <input name="nome" placeholder="Nome" required />
          <input name="ruolo" placeholder="Ruolo (es. elettricista)" />
          <input name="telefono" type="tel" placeholder="Telefono" required />
        </Form>
      </div>
    </div>
  );
}

function Cantieri({ nome, admin, onExit }) {
  const [rubrica, setRubrica] = useState(false);
  const [inviti, setInviti] = useState(false);
  const [lista, setLista] = useState([]);
  const [id, setId] = useState(null);
  const [nuovo, setNuovo] = useState(false);
  const [pos, setPos] = useState(null);
  const carica = () => api('/cantieri').then(setLista).catch(() => {});
  useEffect(() => { carica(); }, []);
  const scelto = lista.find((c) => c.id === id);
  const posizione = () => navigator.geolocation.getCurrentPosition((p) => setPos({ lat: p.coords.latitude, lng: p.coords.longitude }), () => alert('Posizione non disponibile: controlla i permessi del browser.'));
  return (
    <div className="mx-auto max-w-4xl px-4 py-5 space-y-4">
      <header className="flex items-center justify-between"><div><p className="text-sm text-stone-500">Ciao {nome}</p><h1 className="text-2xl font-bold text-amber-500">WorkLess</h1></div><div className="flex gap-4"><button onClick={() => { setRubrica(true); setInviti(false); setId(null); }} className="text-orange-700 cursor-pointer">Rubrica</button>{admin && <button onClick={() => { setInviti(true); setRubrica(false); setId(null); }} className="text-orange-700 cursor-pointer">Inviti</button>}<button onClick={onExit} className="text-orange-700 cursor-pointer">Esci</button></div></header>
      {rubrica ? <Rubrica onBack={() => setRubrica(false)} /> : inviti ? <Inviti onBack={() => setInviti(false)} /> : scelto ? <Dettaglio c={scelto} onBack={() => setId(null)} onChange={carica} /> : (
        <>
          <ul className="grid gap-3 md:grid-cols-2">
            {lista.map((c) => (<li key={c.id}><button onClick={() => setId(c.id)} className="card w-full text-left cursor-pointer hover:border-amber-400"><div className="flex justify-between gap-3"><span className="font-semibold">{c.nome}{!c.proprietario && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-900">Condiviso</span>}</span><span>{euro(c.speso)}</span></div><p className="text-sm text-stone-500">{c.indirizzo || 'Indirizzo non indicato'}</p><Barra {...c} /></button></li>))}
          </ul>
          {!lista.length && <p className="text-stone-500">Nessun cantiere: creane uno.</p>}
          {!nuovo ? <button className="btn w-full" onClick={() => setNuovo(true)}>Nuovo cantiere</button> : (
            <div className="card">
              <Form button="Salva cantiere" onSend={async (d) => { await api('/cantieri', { ...d, ...pos }); setNuovo(false); setPos(null); await carica(); }}>
                <input name="nome" placeholder="Nome cantiere" required />
                <input name="indirizzo" placeholder="Indirizzo" />
                <input name="budget" inputMode="decimal" placeholder="Budget in €" />
                <button type="button" onClick={posizione} className="w-full rounded-xl bg-amber-100 py-3 cursor-pointer">{pos ? 'Posizione acquisita ✓' : 'Usa la mia posizione'}</button>
              </Form>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function App() {
  const [io, setIo] = useState();
  useEffect(() => { api('/io').then(setIo).catch(() => setIo(null)); }, []);
  if (io === undefined) return null;
  return io ? <Cantieri nome={io.nome} admin={io.admin} onExit={async () => { await api('/esci', {}); setIo(null); }} /> : <Accesso onOk={() => api('/io').then(setIo)} />;
}
createRoot(document.getElementById('root')).render(<App />);
