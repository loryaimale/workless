// Trasforma una copia automatica (db/AAAA-MM-GG.json) in un file SQL da ricaricare.
// node scripts/ripristina.mjs copia.json > ripristino.sql
import { readFileSync } from 'node:fs';

const dati = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const valore = (v) => (v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replaceAll("'", "''")}'`);
console.log('PRAGMA defer_foreign_keys=true;');
for (const [tabella, righe] of Object.entries(dati)) {
  // ON CONFLICT aggiorna senza cancellare: REPLACE eliminerebbe a catena i dati collegati
  for (const r of righe) {
    const campi = Object.keys(r).map((k) => `"${k}"`);
    console.log(`INSERT INTO "${tabella}" (${campi.join(',')}) VALUES (${Object.values(r).map(valore).join(',')}) ON CONFLICT DO UPDATE SET ${campi.map((k) => `${k}=excluded.${k}`).join(',')};`);
  }
}
