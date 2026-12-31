import { useEffect, useState } from 'react';
import { startRegistration, startAuthentication, browserSupportsWebAuthn } from '@simplewebauthn/browser';
import { conferma } from './conferma.js';
import qrcode from 'qrcode-generator';

const immagine = (testo) => { const q = qrcode(0, 'M'); q.addData(testo); q.make(); return q.createDataURL(4, 8); };
const copia = (testo) => navigator.clipboard.writeText(testo).catch(() => window.prompt('Copia', testo));
export const CampoCodice = ({ testo = 'Codice a 6 cifre' }) => <input name="codice" inputMode="numeric" autoComplete="one-time-code" placeholder={testo} aria-label={testo} maxLength="12" required />;

function Emergenza({ codici, onFine }) {
  const testo = `Codici di emergenza WorkLess (ognuno vale una volta sola)\n\n${codici.join('\n')}\n`;
  const [copiato, setCopiato] = useState(false);
  return (
    <div className="space-y-3" data-occupato>
      <p className="font-semibold">Salva questi codici di emergenza</p>
      <p className="text-sm text-stone-600">Servono per entrare se perdi il telefono. Ognuno vale una volta sola e non li vedrai più: stampali o scrivili e tienili al sicuro.</p>
      <ul className="grid grid-cols-2 gap-2 rounded-xl bg-stone-100 p-3 text-center font-mono">{codici.map((c) => <li key={c}>{c}</li>)}</ul>
      <button type="button" className="btn2 w-full !py-3" onClick={() => copia(testo).then(() => setCopiato(true))}>{copiato ? 'Copiati ✓' : 'Copia i codici'}</button>
      <button type="button" className="btn w-full" onClick={onFine}>Li ho salvati</button>
    </div>
  );
}

// attivazione guidata: password, inquadra, conferma, codici di emergenza
export function Attiva({ api, Form, email, onFine }) {
  const [dati, setDati] = useState(null);
  const [codici, setCodici] = useState(null);
  if (codici) return <Emergenza codici={codici} onFine={onFine} />;
  if (!dati) return (
    <Form key="password" button="Continua" onSend={async (d) => setDati(await api('/2fa/inizia', d))}>
      <p className="text-sm text-stone-600">Per cominciare riscrivi la tua password ({email}).</p>
      <input name="password" type="password" placeholder="Password" aria-label="Password" autoComplete="current-password" required />
    </Form>
  );
  return (
    <div className="space-y-4" data-occupato>
      <div className="space-y-2">
        <p className="font-semibold">1. Aggiungi WorkLess alla tua app dei codici</p>
        <p className="text-sm text-stone-600">Va bene l’app Password dell’iPhone, Google Authenticator o Microsoft Authenticator.</p>
        <p className="text-sm text-stone-600">Sei sul telefono dove hai l’app? Tocca qui:</p>
        <a className="btn2 block w-full text-center !py-3" href={dati.url}>Apri l’app dei codici</a>
        <p className="text-sm text-stone-600">Sei al computer? Inquadra questo quadrato con il telefono:</p>
        <img src={immagine(dati.url)} alt="Codice da inquadrare" className="mx-auto w-48 rounded-xl border border-stone-200" />
        <button type="button" className="w-full text-sm text-orange-700 cursor-pointer" onClick={() => copia(dati.segreto)}>Non funziona? Copia la chiave e incollala nell’app</button>
      </div>
      <p className="font-semibold">2. Scrivi il codice che vedi nell’app</p>
      <Form button="Attiva" onSend={async (d) => setCodici((await api('/2fa/conferma', d)).codici)}>
        <CampoCodice />
      </Form>
    </div>
  );
}

// riquadro nel Profilo
export function Sicurezza({ api, Form, email, codice, onCambiato }) {
  const [aperto, setAperto] = useState('');
  const [codici, setCodici] = useState(null);
  const fine = () => { setAperto(''); setCodici(null); onCambiato(); };
  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">Codice a 6 cifre</h3>
        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${codice.attivo ? 'bg-emerald-100 text-emerald-900' : 'bg-stone-100 text-stone-600'}`}>{codice.attivo ? 'Attivo' : 'Non attivo'}</span>
      </div>
      {codici ? <Emergenza codici={codici} onFine={fine} />
        : aperto === 'attiva' ? <Attiva api={api} Form={Form} email={email} onFine={fine} />
        : aperto === 'codici' ? (
          <Form button="Crea nuovi codici" onSend={async (d) => setCodici((await api('/2fa/nuovi-codici', d)).codici)}><p className="text-sm text-stone-600">Quelli vecchi smetteranno di valere.</p><CampoCodice /></Form>
        ) : aperto === 'disattiva' ? (
          <Form button="Disattiva" onSend={async (d) => { await api('/2fa/disattiva', d); fine(); }}><input name="password" type="password" placeholder="Password" aria-label="Password" autoComplete="current-password" required /><CampoCodice /></Form>
        ) : !codice.disponibile ? <p className="text-sm text-stone-600">Non ancora disponibile.</p>
        : !codice.attivo ? <button className="btn w-full" onClick={() => setAperto('attiva')}>Attiva</button>
        : (
          <>
            <p className="text-sm text-stone-600">Codici di emergenza rimasti: {codice.emergenza}</p>
            <button className="btn2 w-full !py-3" onClick={() => setAperto('codici')}>Nuovi codici di emergenza</button>
            {!codice.obbligatorio && <button className="pericolo" onClick={() => setAperto('disattiva')}>Disattiva</button>}
          </>
        )}
      {aperto && !codici && <button className="azione" onClick={() => setAperto('')}>Annulla</button>}
    </div>
  );
}

export const haPasskey = browserSupportsWebAuthn();
const annullato = (x) => x.name === 'NotAllowedError' || x.name === 'AbortError';
const dispositivo = () => ['iPhone', 'iPad', 'Android', 'Mac', 'Windows'].find((n) => navigator.userAgent.includes(n)) || 'Dispositivo';
const giorno = (t) => new Date(t).toLocaleDateString('it-IT');

// pulsante nella schermata di accesso
export function EntraConImpronta({ api, onOk }) {
  const [errore, setErrore] = useState('');
  const entra = async () => {
    setErrore('');
    try {
      const risposta = await startAuthentication({ optionsJSON: await api('/passkey/accesso/inizia', {}) });
      onOk(await api('/passkey/accesso', { risposta }));
    } catch (x) { if (!annullato(x)) setErrore(x.message); }
  };
  if (!haPasskey) return null;
  return (
    <div className="space-y-2">
      <button type="button" className="btn2 w-full !py-3 !text-base" onClick={entra}>Entra con Face ID o impronta</button>
      {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
    </div>
  );
}

// riquadro nel Profilo
export function Impronta({ api, Form }) {
  const [lista, setLista] = useState([]);
  const [aperto, setAperto] = useState(false);
  const [errore, setErrore] = useState('');
  const carica = () => api('/passkey/lista').then(setLista).catch((x) => setErrore(x.message));
  useEffect(() => { carica(); }, []);
  const attiva = async (d) => {
    try {
      const risposta = await startRegistration({ optionsJSON: await api('/passkey/inizia', d) });
      await api('/passkey/registra', { risposta, nome: dispositivo() });
    } catch (x) {
      if (annullato(x)) throw new Error('Operazione annullata');
      if (x.name === 'InvalidStateError') throw new Error('Questo dispositivo è già attivo (iPhone e Mac possono condividere la chiave tramite iCloud)');
      throw x;
    }
    setAperto(false); await carica();
  };
  const togli = async (p) => {
    if (!(await conferma(`Rimuovere «${p.nome}»? Uscirai anche da tutti gli altri dispositivi.`, 'Rimuovi'))) return;
    try { await api('/passkey/elimina', { id: p.id }); setErrore(''); } catch (x) { setErrore(x.message); }
    carica();
  };
  return (
    <div className="card space-y-3">
      <h3 className="font-semibold">Face ID o impronta</h3>
      {errore && <p role="alert" className="text-sm text-red-700">{errore}</p>}
      {!!lista.length && (
        <ul className="divide-y divide-stone-100">
          {lista.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-2">
              <div><p className="font-medium">{p.nome}</p><p className="text-sm text-stone-500">Attivato il {giorno(p.creata)}{p.usata ? ` · usato il ${giorno(p.usata)}` : ''}</p></div>
              <button className="pericolo" onClick={() => togli(p)}>Rimuovi</button>
            </li>
          ))}
        </ul>
      )}
      {!haPasskey ? <p className="text-sm text-stone-600">Questo dispositivo non lo permette.</p>
        : aperto ? (
          <>
            <Form button="Attiva" onSend={attiva}>
              <p className="text-sm text-stone-600">Riscrivi la password, poi conferma con il volto o il dito.</p>
              <input name="password" type="password" placeholder="Password" aria-label="Password" autoComplete="current-password" required />
            </Form>
            <button className="azione" onClick={() => setAperto(false)}>Annulla</button>
          </>
        ) : <button className="btn w-full" onClick={() => setAperto(true)}>Attiva su questo dispositivo</button>}
      <p className="text-xs text-stone-500">Il volto e l’impronta restano sul tuo dispositivo: WorkLess non li riceve.</p>
    </div>
  );
}
