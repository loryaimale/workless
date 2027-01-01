import { useEffect, useState } from 'react';
import { caricaLogo, larghezzaLogo, useLogo } from './logo.js';
import { useAggiorna, occupato } from './aggiorna.js';
import { conferma } from './conferma.js';
import { UNITA_PREV, ALIQUOTE, leggiNumero, importoRiga, totali } from './calcolo.js';

const STATI = ['Bozza', 'Inviato', 'Accettato', 'Rifiutato'];
const COLORI = { Bozza: 'bg-stone-200 text-stone-700', Inviato: 'bg-amber-200 text-amber-950', Accettato: 'bg-emerald-100 text-emerald-900', Rifiutato: 'bg-red-100 text-red-800' };
const euro = (c) => (c / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
const scritto = (n) => String(n).replace('.', ',');
const oggi = () => new Date().toLocaleDateString('en-CA');
const data = (d) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
const sigla = (p) => `${p.numero}/${p.anno}`;
const Stato = ({ stato }) => <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${COLORI[stato]}`}>{stato}</span>;

let chiave = 0;
const rigaVuota = () => ({ k: ++chiave, descrizione: '', quantita: '1', unita: 'pz', prezzo: '', iva: 22 });
// riga digitata -> numeri, per i conti mentre si scrive
const calcolabile = (r) => ({ quantita: leggiNumero(r.quantita) || 0, prezzo: Math.round((leggiNumero(r.prezzo) || 0) * 100), iva: Number(r.iva) });

function Totali({ righe }) {
  const t = totali(righe);
  return (
    <dl className="ml-auto w-full max-w-xs space-y-1 break-inside-avoid">
      <div className="flex justify-between"><dt>Imponibile</dt><dd>{euro(t.imponibile)}</dd></div>
      {t.aliquote.map((a) => <div key={a.aliquota} className="flex justify-between text-stone-600"><dt>IVA {a.aliquota}% su {euro(a.base)}</dt><dd>{euro(a.imposta)}</dd></div>)}
      <div className="flex justify-between border-t-2 border-amber-500 pt-1 text-xl font-bold"><dt>Totale</dt><dd>{euro(t.totale)}</dd></div>
    </dl>
  );
}

function Editor({ p, api, azienda, onFatto, onAnnulla }) {
  const [clienti, setClienti] = useState([]);
  const [voci, setVoci] = useState([]);
  const [f, setF] = useState(() => p
    ? { cliente_id: p.cliente_id, nuovoNome: '', nuovoIndirizzo: '', data: p.data, validita: String(p.validita), oggetto: p.oggetto, condizioni: p.condizioni }
    : { cliente_id: '', nuovoNome: '', nuovoIndirizzo: '', data: oggi(), validita: '30', oggetto: '', condizioni: azienda?.condizioni || '' });
  const [righe, setRighe] = useState(() => (p ? p.righe.map((r) => ({ ...r, k: ++chiave, quantita: scritto(r.quantita), prezzo: scritto(r.prezzo / 100) })) : [rigaVuota()]));
  const [messaggio, setMessaggio] = useState('');
  const [errore, setErrore] = useState('');
  const [attesa, setAttesa] = useState(false);
  useEffect(() => {
    api('/clienti').then(setClienti).catch((x) => setErrore(x.message));
    api('/voci').then(setVoci).catch(() => {});
  }, []);
  const campo = (nome) => ({ value: f[nome], onChange: (e) => setF({ ...f, [nome]: e.target.value }) });
  const cambia = (k, nome, valore) => setRighe((l) => l.map((r) => (r.k === k ? { ...r, [nome]: valore } : r)));
  const daVoce = (id) => {
    const v = voci.find((x) => x.id === id);
    if (!v) return;
    const nuova = { k: ++chiave, descrizione: v.descrizione, quantita: '1', unita: v.unita, prezzo: scritto(v.prezzo / 100), iva: v.iva };
    setRighe((l) => (l.length === 1 && !l[0].descrizione && !l[0].prezzo ? [nuova] : [...l, nuova]));
  };
  const salvaVoce = async (r) => {
    try { await api('/voci', r); setVoci(await api('/voci')); setErrore(''); setMessaggio(`«${r.descrizione}» salvata tra le voci.`); }
    catch (x) { setMessaggio(''); setErrore(x.message); }
  };
  const salva = async (e) => {
    e.preventDefault();
    setAttesa(true); setErrore('');
    try { const r = await api(p ? `/preventivi/${p.id}` : '/preventivi', { ...f, righe }); await onFatto(r.id); }
    catch (x) { setErrore(x.message); setAttesa(false); }
  };

  return (
    <form onSubmit={salva} className="space-y-4" data-occupato>
      <div>
        <button type="button" onClick={onAnnulla} className="azione">← Annulla</button>
        <h2 className="text-2xl font-bold">{p ? `Modifica preventivo ${sigla(p)}` : 'Nuovo preventivo'}</h2>
      </div>
      <div className="card grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="min-w-0 text-sm md:col-span-2">Cliente
          <select {...campo('cliente_id')} required>
            <option value="">Scegli…</option>
            <option value="nuovo">+ Nuovo cliente…</option>
            {clienti.map((k) => <option key={k.id} value={k.id}>{k.nome}</option>)}
          </select>
        </label>
        {f.cliente_id === 'nuovo' && (<>
          <input placeholder="Nome o azienda" aria-label="Nome del nuovo cliente" maxLength={80} required {...campo('nuovoNome')} />
          <input placeholder="Indirizzo" aria-label="Indirizzo del nuovo cliente" maxLength={200} {...campo('nuovoIndirizzo')} />
        </>)}
        <input className="md:col-span-2" placeholder="Oggetto (es. Rifacimento bagno)" aria-label="Oggetto" maxLength={200} {...campo('oggetto')} />
        <label className="min-w-0 text-sm">Data<input type="date" required {...campo('data')} /></label>
        <label className="min-w-0 text-sm">Valido per (giorni)<input inputMode="numeric" required {...campo('validita')} /></label>
      </div>

      {righe.map((r, i) => (
        <fieldset key={r.k} aria-label={`Riga ${i + 1}`} className="card space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="font-semibold">Riga {i + 1}</span>
            {righe.length > 1 && <button type="button" onClick={() => setRighe((l) => l.filter((x) => x.k !== r.k))} className="pericolo">Togli riga</button>}
          </div>
          <textarea rows={2} placeholder="Descrizione del lavoro o materiale" aria-label="Descrizione" maxLength={500} required value={r.descrizione} onChange={(e) => cambia(r.k, 'descrizione', e.target.value)} />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <label className="min-w-0 text-sm">Quantità<input inputMode="decimal" required value={r.quantita} onChange={(e) => cambia(r.k, 'quantita', e.target.value)} /></label>
            <label className="min-w-0 text-sm">Unità<select value={r.unita} onChange={(e) => cambia(r.k, 'unita', e.target.value)}>{UNITA_PREV.map((u) => <option key={u}>{u}</option>)}</select></label>
            <label className="min-w-0 text-sm">Prezzo unitario €<input inputMode="decimal" required value={r.prezzo} onChange={(e) => cambia(r.k, 'prezzo', e.target.value)} /></label>
            <label className="min-w-0 text-sm">IVA<select value={r.iva} onChange={(e) => cambia(r.k, 'iva', Number(e.target.value))}>{ALIQUOTE.map((a) => <option key={a} value={a}>{a}%</option>)}</select></label>
          </div>
          <div className="flex items-center justify-between gap-3">
            <button type="button" onClick={() => salvaVoce(r)} className="azione">Salva tra le voci</button>
            <span className="font-semibold">{euro(importoRiga(calcolabile(r)))}</span>
          </div>
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => setRighe((l) => [...l, rigaVuota()])} className="btn2 !py-3">+ Aggiungi riga</button>
        {!!voci.length && (
          <select aria-label="Aggiungi da voci salvate" className="!w-auto min-w-0 flex-1" value="" onChange={(e) => daVoce(e.target.value)}>
            <option value="">+ Dalle voci salvate…</option>
            {voci.map((v) => <option key={v.id} value={v.id}>{v.descrizione} ({euro(v.prezzo)})</option>)}
          </select>
        )}
      </div>
      {messaggio && <p role="status" className="text-sm text-emerald-800">{messaggio}</p>}
      <label className="card block text-sm">Condizioni di pagamento e note<textarea rows={4} maxLength={3000} {...campo('condizioni')} /></label>
      <div className="card"><Totali righe={righe.map(calcolabile)} /></div>
      {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
      <button className="btn w-full !py-4" disabled={attesa}>{attesa ? 'Attendi…' : 'Salva preventivo'}</button>
    </form>
  );
}

// il foglio che si vede e che diventa PDF
// il logo come starà sul foglio
function Logo({ logo, pos, dim }) {
  if (!logo) return null;
  const posto = { sinistra: 'mr-auto', centro: 'mx-auto', destra: 'ml-auto' }[pos];
  return <img src={logo.dati} alt="Logo" style={{ width: `${larghezzaLogo(logo, dim)}%` }} className={`block h-auto ${posto}`} />;
}

function Foglio({ p, a }) {
  const logo = useLogo(a.logo);
  return (
    <article className="card space-y-6 !p-5 text-sm print:!border-0 print:!p-0">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-4 border-amber-500 pb-4">
        {logo && <div className="w-full"><Logo logo={logo} pos={a.logo_pos} dim={a.logo_dim} /></div>}
        <div className="min-w-0">
          <p className="text-lg font-bold">{a.nome}</p>
          <p className="whitespace-pre-line text-stone-600">{[a.indirizzo, a.piva && `P.IVA ${a.piva}`, a.telefono, a.email].filter(Boolean).join('\n')}</p>
        </div>
        <div className="sm:text-right print:text-right">
          <p className="text-xl font-bold">Preventivo n. {sigla(p)}</p>
          <p>Data: {data(p.data)}</p>
          <p>Valido {p.validita} giorni</p>
        </div>
      </header>
      <div>
        <p className="text-stone-500">Cliente</p>
        <p className="font-semibold">{p.cliente_nome}</p>
        <p>{p.cliente_indirizzo}</p>
        {p.oggetto && <p className="mt-3"><span className="text-stone-500">Oggetto: </span>{p.oggetto}</p>}
      </div>
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-stone-400 text-left">
            <th className="py-1 pr-2">Descrizione</th>
            <th className="hidden px-2 py-1 text-right sm:table-cell print:table-cell">Q.tà</th>
            <th className="hidden px-2 py-1 text-right sm:table-cell print:table-cell">Prezzo</th>
            <th className="hidden px-2 py-1 text-right sm:table-cell print:table-cell">IVA</th>
            <th className="py-1 pl-2 text-right">Importo</th>
          </tr>
        </thead>
        <tbody>
          {p.righe.map((r, i) => (
            <tr key={i} className="break-inside-avoid border-b border-stone-200 align-top">
              <td className="whitespace-pre-line break-words py-2 pr-2">{r.descrizione}
                <span className="block text-xs text-stone-500 sm:hidden print:hidden">{scritto(r.quantita)} {r.unita} × {euro(r.prezzo)} · IVA {r.iva}%</span>
              </td>
              <td className="hidden whitespace-nowrap px-2 py-2 text-right sm:table-cell print:table-cell">{scritto(r.quantita)} {r.unita}</td>
              <td className="hidden whitespace-nowrap px-2 py-2 text-right sm:table-cell print:table-cell">{euro(r.prezzo)}</td>
              <td className="hidden px-2 py-2 text-right sm:table-cell print:table-cell">{r.iva}%</td>
              <td className="whitespace-nowrap py-2 pl-2 text-right">{euro(importoRiga(r))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Totali righe={p.righe} />
      {p.condizioni && <div className="break-inside-avoid"><p className="text-stone-500">Condizioni e note</p><p className="whitespace-pre-line break-words">{p.condizioni}</p></div>}
      <div className="grid break-inside-avoid grid-cols-2 gap-10 pt-10">
        <p className="border-t border-stone-400 pt-1">Data</p>
        <p className="border-t border-stone-400 pt-1">Firma per accettazione</p>
      </div>
    </article>
  );
}

function Scheda({ p, api, azienda, apri, ricarica, onBack, onModifica, apriCantiere }) {
  const [errore, setErrore] = useState('');
  const [attesa, setAttesa] = useState(false);
  const fai = async (lavoro) => {
    setAttesa(true); setErrore('');
    try { await lavoro(); } catch (x) { setErrore(x.message); }
    setAttesa(false);
  };
  // libreria e logo si preparano prima: al tocco il PDF è pronto subito (l'iPhone lo richiede per "Condividi")
  const [pronto, setPronto] = useState(null);
  useEffect(() => {
    let attivo = true;
    Promise.all([import('jspdf'), import('./pdf.js'), azienda.logo ? caricaLogo(`/api/azienda/logo?v=${azienda.logo}`) : null])
      .then(([{ jsPDF }, m, logo]) => attivo && setPronto({ jsPDF, m, logo }))
      .catch(() => attivo && setErrore('Non riesco a preparare il PDF: ricarica la pagina.'));
    return () => { attivo = false; };
  }, [azienda.logo]);
  const pdf = async () => {
    setErrore('');
    try {
      const nome = pronto.m.nomeFile(p);
      const file = new File([pronto.m.creaPdf(pronto.jsPDF, p, azienda, pronto.logo)], nome, { type: 'application/pdf' });
      // sul telefono si apre "Condividi"; sul computer il file si scarica
      if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return; }
        catch (x) { if (x.name === 'AbortError') return; }
      }
      const url = URL.createObjectURL(file);
      const link = Object.assign(document.createElement('a'), { href: url, download: nome });
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch { setErrore('Non riesco a creare il PDF. Riprova.'); }
  };
  return (
    <div className="space-y-4">
      <div className="space-y-3 print:hidden">
        <button onClick={onBack} className="azione">← Preventivi</button>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-bold">Preventivo {sigla(p)}</h2>
          <select aria-label="Stato del preventivo" className="!w-auto !py-1" value={p.stato} onChange={(e) => fai(async () => { await api(`/preventivi/${p.id}/stato`, { stato: e.target.value }); await ricarica(); })}>{STATI.map((s) => <option key={s}>{s}</option>)}</select>
        </div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <button onClick={pdf} disabled={!pronto} className="btn">{pronto ? 'Scarica PDF' : 'Preparo…'}</button>
          <button onClick={onModifica} className="btn2 !py-3">Modifica</button>
          <button disabled={attesa} onClick={() => fai(async () => { const r = await api(`/preventivi/${p.id}/duplica`, {}); await ricarica(); apri(r.id); })} className="btn2 !py-3">Duplica</button>
          {p.cantiere_id
            ? <button onClick={() => apriCantiere(p.cantiere_id)} className="btn2 !py-3">Apri il cantiere</button>
            : <button disabled={attesa} onClick={async () => (await conferma('Creare un cantiere da questo preventivo? Il budget di spesa si inserisce poi nel cantiere.', 'Crea')) && fai(async () => { await api(`/preventivi/${p.id}/cantiere`, {}); await ricarica(); })} className="btn2 !py-3">Trasforma in cantiere</button>}
        </div>
        {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
        {!azienda.nome && <p className="rounded-xl bg-amber-100 p-3 text-sm">Mancano i dati aziendali: inseriscili da «Dati azienda» nell’elenco dei preventivi.</p>}
      </div>
      <Foglio p={p} a={azienda} />
      {p.elimina && <button onClick={async () => (await conferma(`Eliminare il preventivo ${sigla(p)}? Non si può annullare.`)) && fai(async () => { await api(`/preventivi/${p.id}/elimina`, {}); onBack(); await ricarica(); })} className="pericolo print:hidden">Elimina preventivo</button>}
    </div>
  );
}

function Azienda({ api, Form, azienda, ricarica, onBack }) {
  const [stato, setStato] = useState('');
  const [pos, setPos] = useState(azienda.logo_pos);
  const [dim, setDim] = useState(azienda.logo_dim);
  const immagine = useLogo(azienda.logo);
  const salvaStile = () => api('/azienda/stile', { pos, dim });
  const logo = (e) => occupato(async () => {
    const input = e.target, f = input.files[0];
    if (!f) return;
    setStato('Carico il logo…');
    try {
      const r = await fetch('/api/azienda/logo', { method: 'POST', headers: { 'Content-Type': f.type, 'X-Nome-File': encodeURIComponent(f.name) }, body: f });
      setStato(r.ok ? 'Logo salvato.' : (await r.json().catch(() => ({}))).error || 'Caricamento non riuscito');
    } catch { setStato('Connessione non riuscita'); }
    input.value = ''; await ricarica();
  });
  return (
    <div className="max-w-xl space-y-4">
      <div><button onClick={onBack} className="azione">← Preventivi</button><h2 className="text-2xl font-bold">Dati azienda</h2></div>
      <div className="card space-y-3">
        {immagine && (
          <>
            <p className="text-sm font-semibold">Anteprima della parte alta del foglio</p>
            <div className="rounded-lg border border-stone-300 bg-white p-[7%]">
              <Logo logo={immagine} pos={pos} dim={dim} />
              <div className="mt-4 flex justify-between border-b-4 border-amber-500 pb-3" aria-hidden="true">
                <div className="w-1/3 space-y-1"><div className="h-2 rounded bg-stone-300" /><div className="h-2 w-2/3 rounded bg-stone-200" /></div>
                <div className="w-1/4 space-y-1"><div className="h-2 rounded bg-stone-300" /><div className="h-2 rounded bg-stone-200" /></div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Posizione del logo">
              {[['sinistra', 'Sinistra'], ['centro', 'Centro'], ['destra', 'Destra']].map(([v, nome]) => (
                <button key={v} type="button" aria-pressed={pos === v} onClick={() => { setPos(v); setStato(''); }} className={`${pos === v ? 'btn' : 'btn2'} !px-2 !py-3 !text-sm`}>{nome}</button>
              ))}
            </div>
            <label className="block text-sm font-semibold">Grandezza
              <input type="range" min="15" max="100" value={dim} onChange={(e) => { setDim(Number(e.target.value)); setStato(''); }} className="mt-2 w-full accent-amber-500" />
            </label>
            <button type="button" className="btn w-full" onClick={() => occupato(async () => {
              try { await salvaStile(); await ricarica(); setStato('Posizione e grandezza salvate.'); } catch (x) { setStato(x.message); }
            })}>Salva posizione e grandezza</button>
          </>
        )}
        <label className="btn2 block !py-3 text-center">{azienda.logo ? 'Cambia logo' : 'Carica il logo (PNG o JPG, massimo 1 MB)'}<input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={logo} /></label>
        {stato && <p role="status" className="text-sm text-stone-600">{stato}</p>}
      </div>
      <div className="card">
        <Form button="Salva dati" onSend={async (d) => { await api('/azienda', d); await salvaStile(); await ricarica(); setStato(''); onBack(); }}>
          <input name="nome" placeholder="Nome dell’azienda" aria-label="Nome dell’azienda" defaultValue={azienda.nome} />
          <input name="indirizzo" placeholder="Indirizzo" aria-label="Indirizzo" defaultValue={azienda.indirizzo} />
          <input name="piva" placeholder="Partita IVA" aria-label="Partita IVA" defaultValue={azienda.piva} />
          <input name="telefono" type="tel" placeholder="Telefono" aria-label="Telefono" defaultValue={azienda.telefono} />
          <input name="email" type="email" placeholder="Email" aria-label="Email" defaultValue={azienda.email} />
          <textarea name="condizioni" rows={5} placeholder="Condizioni di pagamento abituali (compariranno in ogni nuovo preventivo)" aria-label="Condizioni abituali" defaultValue={azienda.condizioni} />
        </Form>
      </div>
    </div>
  );
}

function Voci({ api, onBack }) {
  const [voci, setVoci] = useState(null);
  const carica = () => api('/voci').then(setVoci).catch(() => {});
  useAggiorna(carica);
  return (
    <div className="max-w-2xl space-y-4">
      <div><button onClick={onBack} className="azione">← Preventivi</button><h2 className="text-2xl font-bold">Voci salvate</h2></div>
      {voci && !voci.length && <p className="vuoto">Nessuna voce. Mentre scrivi un preventivo, premi «Salva tra le voci».</p>}
      {!!voci?.length && (
        <ul className="card divide-y divide-stone-100 !py-1">
          {voci.map((v) => (
            <li key={v.id} className="flex items-center justify-between gap-3 py-3">
              <span className="min-w-0 break-words">{v.descrizione}<span className="block text-sm text-stone-500">{euro(v.prezzo)} / {v.unita} · IVA {v.iva}%</span></span>
              <button onClick={async () => { if (await conferma(`Togliere «${v.descrizione}» dalle voci salvate?`, 'Togli')) { await api(`/voci/${v.id}/elimina`, {}).catch(() => {}); carica(); } }} className="pericolo">Elimina</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Preventivi({ api, Form, apriCantiere }) {
  const [lista, setLista] = useState(null);
  const [azienda, setAzienda] = useState(null);
  const [vista, setVista] = useState({ nome: 'lista' });
  const [cerca, setCerca] = useState('');
  const [filtro, setFiltro] = useState('');
  const [errore, setErrore] = useState('');
  const carica = () => Promise.all([api('/preventivi'), api('/azienda')]).then(([l, a]) => { setLista(l); setAzienda(a); setErrore(''); }).catch((x) => setErrore(x.message));
  useAggiorna(carica);
  const vai = (nome, id) => { setVista({ nome, id }); window.scrollTo(0, 0); };
  const indietro = () => vai('lista');
  if (!lista || !azienda) return errore ? <p role="alert" className="text-red-700">{errore}</p> : null;
  const scelto = lista.find((p) => p.id === vista.id);
  if (vista.nome === 'azienda' && azienda.modifica) return <Azienda api={api} Form={Form} azienda={azienda} ricarica={carica} onBack={indietro} />;
  if (vista.nome === 'voci') return <Voci api={api} onBack={indietro} />;
  if (vista.nome === 'editor') return <Editor key={vista.id || 'nuovo'} p={scelto} api={api} azienda={azienda} onAnnulla={() => (scelto ? vai('scheda', scelto.id) : indietro())} onFatto={async (id) => { await carica(); vai('scheda', id); }} />;
  if (vista.nome === 'scheda' && scelto) return <Scheda key={scelto.id} p={scelto} api={api} azienda={azienda} apri={(id) => vai('scheda', id)} ricarica={carica} onBack={indietro} onModifica={() => vai('editor', scelto.id)} apriCantiere={apriCantiere} />;

  const trovati = lista.filter((p) => (!filtro || p.stato === filtro) && `${sigla(p)} ${p.cliente_nome} ${p.oggetto}`.toLowerCase().includes(cerca.trim().toLowerCase()));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Preventivi</h2>
        <div className="flex gap-2">
          <button onClick={() => vai('voci')} className="btn2">Voci salvate</button>
          {azienda.modifica && <button onClick={() => vai('azienda')} className="btn2">Dati azienda</button>}
        </div>
      </div>
      <button onClick={() => vai('editor')} className="btn w-full !py-4 md:w-auto">+ Nuovo preventivo</button>
      {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <input type="search" placeholder="Cerca per cliente, oggetto o numero" aria-label="Cerca preventivo" value={cerca} onChange={(e) => setCerca(e.target.value)} />
        <select aria-label="Filtra per stato" value={filtro} onChange={(e) => setFiltro(e.target.value)}><option value="">Tutti gli stati</option>{STATI.map((s) => <option key={s}>{s}</option>)}</select>
      </div>
      {!trovati.length && <p className="vuoto">{lista.length ? 'Nessun preventivo trovato.' : 'Non ci sono ancora preventivi.'}</p>}
      <ul className="space-y-2">
        {trovati.map((p) => (
          <li key={p.id}>
            <button onClick={() => vai('scheda', p.id)} className="card w-full cursor-pointer text-left hover:border-amber-400">
              <div className="flex items-center justify-between gap-3"><span className="min-w-0 truncate text-lg font-semibold">{p.cliente_nome}</span><Stato stato={p.stato} /></div>
              <p className="truncate text-sm text-stone-500">{[`n. ${sigla(p)}`, data(p.data), p.oggetto].filter(Boolean).join(' · ')}</p>
              <p className="mt-1 font-semibold">{euro(p.totale)}</p>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
