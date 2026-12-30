// finestra di conferma al centro dello schermo, al posto di quella del browser
const nuovo = (tipo, classi, testo) => Object.assign(document.createElement(tipo), { className: classi, textContent: testo || '' });

export function conferma(domanda, azione = 'Elimina') {
  return new Promise((risposta) => {
    const finestra = nuovo('dialog', 'm-auto w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-3xl bg-white p-0 text-stone-800 shadow-2xl backdrop:bg-black/50');
    finestra.setAttribute('aria-label', 'Conferma');
    finestra.dataset.occupato = '1'; // niente ricarica automatica mentre è aperta
    const testata = nuovo('p', 'bg-amber-100 px-5 py-3 text-lg font-bold text-amber-950', 'Confermi?');
    const testo = nuovo('p', 'break-words px-5 py-4', domanda);
    const bottoni = nuovo('div', 'grid grid-cols-2 gap-3 px-5 pb-5');
    const no = nuovo('button', 'btn2 !py-3', 'Annulla');
    const si = nuovo('button', 'cursor-pointer rounded-xl bg-orange-600 px-4 py-3 font-bold text-white hover:bg-orange-700', azione);
    const chiudi = (esito) => { finestra.close(); finestra.remove(); risposta(esito); };
    no.type = si.type = 'button';
    no.autofocus = true; // il tasto Invio non elimina per sbaglio
    no.onclick = () => chiudi(false);
    si.onclick = () => chiudi(true);
    finestra.oncancel = (e) => { e.preventDefault(); chiudi(false); }; // tasto Esc
    finestra.onclick = (e) => { if (e.target === finestra) chiudi(false); }; // tocco fuori
    bottoni.append(no, si);
    finestra.append(testata, testo, bottoni);
    document.body.append(finestra);
    finestra.showModal();
  });
}
