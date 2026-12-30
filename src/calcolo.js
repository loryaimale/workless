// conti del preventivo: gli stessi nell'app e sul server
export const UNITA_PREV = ['pz', 'a corpo', 'ore', 'm', 'm²', 'm³', 'kg', 'litri', 'sacchi', 'scatole'];
export const ALIQUOTE = [22, 10, 4, 0];
// scritti all'italiana: "1250", "12,5", "1.250" (milleduecentocinquanta), "1.250,50"; va bene anche "12.5"
export const leggiNumero = (v) => {
  const t = String(v ?? '').trim().replace(/[€\s]/g, '');
  if (!t) return NaN;
  if (t.includes(',')) return Number(t.replace(/\./g, '').replace(',', '.'));
  return Number(/^[1-9]\d{0,2}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t);
};
export const importoRiga = (r) => Math.round(r.quantita * r.prezzo); // prezzo in centesimi
export function totali(righe) {
  const basi = {};
  for (const r of righe) basi[r.iva] = (basi[r.iva] || 0) + importoRiga(r);
  const aliquote = Object.keys(basi).map(Number).sort((a, b) => b - a).map((a) => ({ aliquota: a, base: basi[a], imposta: Math.round((basi[a] * a) / 100) }));
  const imponibile = aliquote.reduce((s, x) => s + x.base, 0), iva = aliquote.reduce((s, x) => s + x.imposta, 0);
  return { aliquote, imponibile, iva, totale: imponibile + iva };
}
