import { useState } from 'react';
import { useAggiorna } from './aggiorna.js';
import { Pannello, Colonne } from './ui.jsx';
import { conferma } from './conferma.js';

const spazio = (b) => `${(b / 1048576).toLocaleString('it-IT', { maximumFractionDigits: 1 })} MB su 1.024`;

// pagina dell'Host: crea le aziende e le attiva o sospende, senza vederne i dati
export default function Aziende({ api, Form, LinkInvito }) {
  const [lista, setLista] = useState(null);
  const [aperto, setAperto] = useState(false);
  const [aggiungi, setAggiungi] = useState(null);
  const [errore, setErrore] = useState('');
  const carica = () => api('/aziende/lista').then(setLista).catch((x) => setErrore(x.message));
  useAggiorna(carica);
  const azione = async (path, body, domanda, parola) => {
    if (domanda && !(await conferma(domanda, parola))) return;
    try { await api(path, body); setErrore(''); } catch (x) { setErrore(x.message); }
    carica();
  };
  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">Aziende</h2>
      <Colonne>
        <Pannello etichetta="Nuova azienda" aperto={aperto} onApri={() => setAperto(true)} onChiudi={() => setAperto(false)}>
          <Form button="Crea azienda" onSend={async (d) => { await api('/aziende/nuova', d); await carica(); setAperto(false); }}>
            <input name="nome" placeholder="Nome dell’azienda" aria-label="Nome dell’azienda" required />
            <input name="email" type="email" placeholder="Email del responsabile" aria-label="Email del responsabile" required />
          </Form>
          <p className="mt-3 text-sm text-stone-500">Poi manda al responsabile il link che compare sotto il suo nome. Sarà lui a invitare le sue persone.</p>
        </Pannello>
        <div className="space-y-2">
          {errore && <p role="alert" className="text-red-700">{errore}</p>}
          {lista && !lista.length && <p className="vuoto">Nessuna azienda ospitata. La tua resta com’è.</p>}
          <ul className="space-y-2">
            {lista?.map((a) => (
              <li key={a.id} className="card space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="break-words text-lg font-semibold">{a.nome}</p><p className="text-sm text-stone-500">{a.utenti} {a.utenti === 1 ? 'utente' : 'utenti'} · {spazio(a.spazio)}</p></div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${a.attiva ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-800'}`}>{a.attiva ? 'Attiva' : 'Sospesa'}</span>
                </div>
                {a.responsabili.map((r) => (
                  <div key={r.email} className="space-y-2 border-t border-stone-100 pt-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0"><p className="truncate">{r.email}</p><p className="text-sm text-stone-500">Responsabile · {r.iscritto ? 'registrato' : 'in attesa'}</p></div>
                      <button className="pericolo" onClick={() => azione(`/aziende/${a.id}/responsabile/togli`, { email: r.email }, `Togliere ${r.email}? Non potrà più entrare.`, 'Togli')}>Togli</button>
                    </div>
                    {!r.iscritto && r.codice && a.attiva ? <LinkInvito email={r.email} codice={r.codice} /> : null}
                  </div>
                ))}
                {aggiungi === a.id ? (
                  <Form button="Aggiungi responsabile" onSend={async (d) => { await api(`/aziende/${a.id}/responsabile`, d); setAggiungi(null); await carica(); }}>
                    <input name="email" type="email" placeholder="Email del responsabile" aria-label="Email del responsabile" required />
                  </Form>
                ) : <button className="azione" onClick={() => setAggiungi(a.id)}>Aggiungi responsabile</button>}
                <button className="btn2 w-full !py-3" onClick={() => azione(`/aziende/${a.id}/stato`, { attiva: !a.attiva }, a.attiva ? `Sospendere «${a.nome}»? Nessuno di loro potrà entrare finché non la riattivi. I dati restano.` : '', 'Sospendi')}>{a.attiva ? 'Sospendi' : 'Riattiva'}</button>
              </li>
            ))}
          </ul>
        </div>
      </Colonne>
    </div>
  );
}
