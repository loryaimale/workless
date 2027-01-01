const DISEGNI = {
  cantieri: 'M4 21V5l8-3 8 3v16M9 21v-5h6v5M8 8h2M14 8h2M8 12h2M14 12h2',
  rubrica: 'M6 3h13v18H6zM3 8h3M3 16h3M12.5 8.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4M9 17c1-3 6-3 7 0',
  aziende: 'M3 21V8l6-3v16M9 21V3l12 5v13M2 21h20M13 11h4M13 15h4',
  inviti: 'M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M2 21c1-7 13-7 14 0M19 8v6M16 11h6',
  prodotti: 'M3 4h2l2.5 12h10l2.5-8H6.5M9 20h.01M17 20h.01',
  Lavori: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 14h5M11 17h5',
  'Da fare': 'M4 6l2 2 3-3M4 13l2 2 3-3M4 20l2 2 3-3M13 6h8M13 13h8M13 20h8',
  Utile: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  Note: 'M5 3h10l4 4v14H5zM15 3v4h4M8 12h8M8 16h6',
  Acquisti: 'M3 4h2l2.5 12h10l2.5-8H6.5M9 20h.01M17 20h.01',
  Spese: 'M18 6.5A7 7 0 1 0 18 17.5M4 10h9M4 14h9',
  File: 'M3 5h18v14H3zM3 16l5-5 5 5 3-3 5 5M15.5 9h.01',
  Persone: 'M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M2 21c1-7 13-7 14 0M16 4a4 4 0 0 1 0 8M18 15c2.5.7 3.7 2.7 4 6',
  aiuto: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9.5 9.5a2.5 2.5 0 1 1 3.500 2.300c-.700.300-1 .900-1 1.700M12 17h.01',
  preventivi: 'M6 2h9l4 4v16H6zM15 2v5h4M9 12h7M9 16h7',
  clienti: 'M3 7h18v13H3zM8 7V4h8v3M3 13h18',
  altro: 'M5 12h.01M12 12h.01M19 12h.01',
  profilo: 'M12 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10M3 22c2-8 16-8 18 0',
};

export const Icona = ({ nome }) => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={DISEGNI[nome]} /></svg>
);

// Telefono: pulsante fisso in basso che apre il modulo dal fondo.
// Computer: il modulo resta visibile accanto all'elenco (oppure in una finestra, se "finestra").
export function Pannello({ etichetta, titolo = etichetta, aperto, onApri, onChiudi, finestra, children }) {
  return (
    <>
      <button onClick={onApri} className={`btn fixed inset-x-4 bottom-20 z-10 shadow-lg ${finestra ? 'md:static md:shadow-none' : 'md:hidden'}`}>+ {etichetta}</button>
      <div className={`${aperto ? 'fixed inset-0 z-30 flex items-end justify-center bg-black/40 md:items-center' : 'hidden'} ${finestra ? '' : 'md:static md:z-auto md:block md:bg-transparent'}`} onClick={(e) => e.target === e.currentTarget && onChiudi()}>
        <div role="group" aria-label={titolo} className={`max-h-[85vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 md:max-w-md md:rounded-2xl ${finestra ? '' : 'md:sticky md:top-4 md:max-h-none md:max-w-none md:border md:border-stone-200 md:p-4'}`}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="font-semibold">{titolo}</h3>
            <button type="button" onClick={onChiudi} className={`azione ${finestra ? '' : 'md:hidden'}`}>Chiudi</button>
          </div>
          {children}
        </div>
      </div>
    </>
  );
}

export const Colonne = ({ children }) => <div className="grid grid-cols-1 gap-4 md:grid-cols-[18rem_minmax(0,1fr)] md:items-start">{children}</div>;
