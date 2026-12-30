// crea il PDF del preventivo (A4, misure in millimetri)
import { importoRiga, totali } from './calcolo.js';

const M = 14, L = 210, FONDO = 297 - 18;
const AMBRA = [245, 158, 11], GRIGIO = [110, 105, 100], NERO = [30, 30, 30];
// il carattere del PDF non ha emoji e simboli particolari: si tolgono
const pulito = (t) => String(t ?? '').replace(/\u202f/g, ' ').replace(/[^\n\x20-\x7e\xa0-\xff€’‘“”–—…•]/g, '');
const euro = (c) => pulito((c / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' }));
const data = (d) => new Date(d + 'T12:00:00').toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' });
export const nomeFile = (p) => `Preventivo ${p.numero}-${p.anno} ${p.cliente_nome}`.replace(/[^\p{L}\p{N} ._-]/gu, '').trim() + '.pdf';

export function creaPdf(jsPDF, p, a, logo) {
  const d = new jsPDF({ unit: 'mm', format: 'a4' });
  let y = M;
  const stile = (dimensione = 10, grassetto = false, colore = NERO) => { d.setFontSize(dimensione); d.setFont('helvetica', grassetto ? 'bold' : 'normal'); d.setTextColor(...colore); };
  const righeDi = (t, larghezza) => (pulito(t) ? d.splitTextToSize(pulito(t), larghezza) : []);
  const spazio = (serve, dopo) => { if (y + serve <= FONDO) return; d.addPage(); y = M + 4; dopo?.(); };
  // testo lungo, che può continuare sulla pagina dopo
  const paragrafo = (t, x, larghezza, passo = 4.6) => { for (const r of righeDi(t, larghezza)) { spazio(passo); d.text(r, x, y); y += passo; } };

  // intestazione: azienda a sinistra, numero a destra
  if (logo) {
    const s = Math.min(50 / logo.larghezza, 22 / logo.altezza);
    d.addImage(logo.dati, 'PNG', M, y, logo.larghezza * s, logo.altezza * s);
    y += logo.altezza * s + 6;
  } else y += 4;
  const inizio = y;
  stile(13, true);
  paragrafo(a.nome, M, 100, 5.5);
  stile(9, false, GRIGIO);
  paragrafo([a.indirizzo, a.piva && `P.IVA ${a.piva}`, a.telefono, a.email].filter(Boolean).join('\n'), M, 100, 4.2);
  stile(15, true); d.text(`Preventivo n. ${p.numero}/${p.anno}`, L - M, M + 6, { align: 'right' });
  stile(10); d.text(`Data: ${data(p.data)}`, L - M, M + 12, { align: 'right' }); d.text(`Valido ${p.validita} giorni`, L - M, M + 17, { align: 'right' });
  y = Math.max(y, inizio, M + 20) + 2;
  d.setDrawColor(...AMBRA); d.setLineWidth(1.2); d.line(M, y, L - M, y); y += 9;

  stile(9, false, GRIGIO); d.text('Cliente', M, y); y += 5;
  stile(11, true); paragrafo(p.cliente_nome, M, L - 2 * M, 5);
  stile(10); paragrafo(p.cliente_indirizzo, M, L - 2 * M);
  if (p.oggetto) { y += 3; paragrafo(`Oggetto: ${p.oggetto}`, M, L - 2 * M); }
  y += 5;

  const col = { q: 128, prezzo: 154, iva: 168, importo: L - M };
  const testata = () => {
    stile(9, true);
    d.text('Descrizione', M, y); d.text('Q.tà', col.q, y, { align: 'right' }); d.text('Prezzo', col.prezzo, y, { align: 'right' }); d.text('IVA', col.iva, y, { align: 'right' }); d.text('Importo', col.importo, y, { align: 'right' });
    y += 2; d.setDrawColor(...GRIGIO); d.setLineWidth(0.3); d.line(M, y, L - M, y); y += 5;
  };
  spazio(20);
  testata();
  for (const r of p.righe) {
    stile(9.5);
    const testo = righeDi(r.descrizione, 92);
    spazio(Math.min(testo.length, 8) * 4.4 + 4, testata);
    stile(9.5);
    d.text(pulito(`${String(r.quantita).replace('.', ',')} ${r.unita}`), col.q, y, { align: 'right' });
    d.text(euro(r.prezzo), col.prezzo, y, { align: 'right' });
    d.text(`${r.iva}%`, col.iva, y, { align: 'right' });
    d.text(euro(importoRiga(r)), col.importo, y, { align: 'right' });
    for (const t of testo) { spazio(4.4, () => { testata(); stile(9.5); }); d.text(t, M, y); y += 4.4; }
    d.setDrawColor(225, 222, 218); d.setLineWidth(0.2); d.line(M, y - 1.5, L - M, y - 1.5); y += 3.5;
  }

  const t = totali(p.righe);
  spazio(22 + t.aliquote.length * 5);
  y += 2;
  const voce = (nome, valore, colore) => { stile(10, false, colore); d.text(nome, 120, y); d.text(valore, L - M, y, { align: 'right' }); y += 5; };
  voce('Imponibile', euro(t.imponibile));
  for (const x of t.aliquote) voce(`IVA ${x.aliquota}% su ${euro(x.base)}`, euro(x.imposta), GRIGIO);
  d.setDrawColor(...AMBRA); d.setLineWidth(0.8); d.line(120, y - 2, L - M, y - 2); y += 4;
  stile(14, true); d.text('Totale', 120, y); d.text(euro(t.totale), L - M, y, { align: 'right' }); y += 10;

  if (p.condizioni) {
    spazio(14);
    stile(9, false, GRIGIO); d.text('Condizioni e note', M, y); y += 5;
    stile(10); paragrafo(p.condizioni, M, L - 2 * M);
  }
  spazio(28);
  y += 20;
  d.setDrawColor(...GRIGIO); d.setLineWidth(0.3); d.line(M, y, 85, y); d.line(120, y, L - M, y); y += 4.5;
  stile(9); d.text('Data', M, y); d.text('Firma per accettazione', 120, y);

  const pagine = d.getNumberOfPages();
  if (pagine > 1) for (let i = 1; i <= pagine; i++) { d.setPage(i); stile(8, false, GRIGIO); d.text(`Pagina ${i} di ${pagine}`, L - M, 297 - 8, { align: 'right' }); }
  return d.output('blob');
}

// il logo, ridisegnato come PNG (il PDF non legge tutti i formati)
export const caricaLogo = (url) => new Promise((ok) => {
  const img = new Image();
  img.onload = () => {
    const s = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
    const tela = Object.assign(document.createElement('canvas'), { width: Math.round(img.naturalWidth * s), height: Math.round(img.naturalHeight * s) });
    tela.getContext('2d').drawImage(img, 0, 0, tela.width, tela.height);
    ok({ dati: tela.toDataURL('image/png'), larghezza: tela.width, altezza: tela.height });
  };
  img.onerror = () => ok(null);
  img.src = url;
});
