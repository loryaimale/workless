import { useState } from 'react';
import { useAggiorna } from './aggiorna.js';

const quando = (t) => new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function Aiuto({ admin, api, Form, onLetti }) {
  const [lista, setLista] = useState(null);
  const [rispondo, setRispondo] = useState(null);
  const [errore, setErrore] = useState('');
  const carica = async () => {
    try {
      const l = await api('/aiuto');
      setLista(l);
      const ids = l.filter((m) => m.nuovo).map((m) => m.id);
      if (ids.length && !document.hidden) { await api('/aiuto/letti', { ids }); onLetti(); }
    } catch (x) { setErrore(x.message); }
  };
  useAggiorna(carica);
  const azione = async (path, body) => {
    try { await api(path, body); setErrore(''); } catch (x) { setErrore(x.message); }
    await carica();
  };

  return (
    <div className="max-w-2xl space-y-4">
      <h2 className="text-2xl font-bold">{admin ? 'Messaggi' : 'Aiuto'}</h2>
      {!admin && (
        <div className="card">
          <p className="mb-3 text-sm text-stone-600">Hai un problema o una richiesta? Scrivi qui: il messaggio arriva solo all’amministratore.</p>
          <Form button="Invia" onSend={async (d) => { await api('/aiuto', d); await carica(); }}>
            <textarea name="testo" rows={4} maxLength={2000} placeholder="Scrivi il tuo messaggio" aria-label="Messaggio" required />
          </Form>
        </div>
      )}
      {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
      {lista && !lista.length && <p className="vuoto">{admin ? 'Nessun messaggio ricevuto.' : 'Non hai ancora inviato messaggi.'}</p>}
      <ul className="space-y-3">
        {(lista || []).map((m) => (
          <li key={m.id} className={`card space-y-2 ${m.nuovo ? '!border-amber-400' : ''}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="min-w-0 break-words font-semibold">{admin ? m.autore : 'Tu'}{admin && <span className="block break-all text-xs font-normal text-stone-500">{m.email}{m.azienda && ` · ${m.azienda}`}</span>}</span>
              <span className="text-xs text-stone-500">{quando(m.data)}</span>
            </div>
            <p className="whitespace-pre-wrap break-words">{m.testo}</p>
            {!!m.risolto && <span className="inline-block rounded-full bg-emerald-100 px-2 py-0.5 text-xs text-emerald-900">Risolto</span>}
            {m.risposta && (
              <div className="rounded-xl bg-amber-100 p-3">
                <p className="text-xs font-semibold text-amber-900">{admin ? 'La tua risposta' : 'Risposta'} · {quando(m.data_risposta)}</p>
                <p className="whitespace-pre-wrap break-words">{m.risposta}</p>
              </div>
            )}
            {admin && (rispondo === m.id ? (
              <Form button="Invia risposta" onSend={async (d) => { await api(`/aiuto/${m.id}/rispondi`, d); setRispondo(null); await carica(); }}>
                <textarea name="risposta" rows={3} maxLength={2000} defaultValue={m.risposta || ''} aria-label="Risposta" required />
                <button type="button" onClick={() => setRispondo(null)} className="azione">Annulla</button>
              </Form>
            ) : (
              <div className="flex flex-wrap items-center gap-4">
                <button onClick={() => setRispondo(m.id)} className="btn !py-2 text-sm">{m.risposta ? 'Modifica risposta' : 'Rispondi'}</button>
                <button onClick={() => azione(`/aiuto/${m.id}/risolto`, { risolto: !m.risolto })} className="azione">{m.risolto ? 'Riapri' : 'Segna come risolto'}</button>
                <button onClick={async () => (await conferma('Eliminare questo messaggio?')) && azione(`/aiuto/${m.id}/elimina`, {})} className="pericolo">Elimina</button>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </div>
  );
}
