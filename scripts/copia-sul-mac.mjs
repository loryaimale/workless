// Scarica sul computer una copia completa: database e file.
// Si usa dalla cartella di WorkLess con:  node scripts/copia-sul-mac.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, renameSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const base = join(homedir(), 'WorkLess-backup'); // fuori dalla cartella del codice: non finisce su GitHub
const file = join(base, 'file');
mkdirSync(file, { recursive: true, mode: 0o700 });
const oggi = new Date().toLocaleDateString('en-CA');
const wrangler = (argomenti, mostra = true) => execFileSync('npx', ['wrangler', ...argomenti], { encoding: 'utf8', stdio: mostra ? 'inherit' : ['inherit', 'pipe', 'inherit'], maxBuffer: 50 * 1024 * 1024 });

console.log('1/2  Scarico il database…');
wrangler(['d1', 'export', 'workless-db', '--remote', `--output=${join(base, `database-${oggi}.sql`)}`]);

console.log('2/2  Scarico foto e file…');
const elenco = (sql) => JSON.parse(wrangler(['d1', 'execute', 'workless-db', '--remote', '--json', '--command', sql], false))[0].results.map((r) => r.id);
const chiavi = [...elenco('SELECT id FROM allegati UNION ALL SELECT id FROM clienti_file'), ...elenco('SELECT logo id FROM aziende WHERE logo IS NOT NULL')];
let nuovi = 0, falliti = 0;
for (const k of chiavi) {
  const meta = join(file, k);
  if (existsSync(meta)) continue;
  try {
    wrangler(['r2', 'object', 'get', `workless-file/${k}`, `--file=${meta}.parziale`, '--remote'], false);
    renameSync(`${meta}.parziale`, meta);
    nuovi++;
  } catch { rmSync(`${meta}.parziale`, { force: true }); falliti++; }
}
console.log(`\nFATTO. Copia in ${base}: ${chiavi.length} file in elenco, ${nuovi} nuovi scaricati.`);
if (falliti) console.log(`ATTENZIONE: ${falliti} file non scaricati. Riprova più tardi.`);
