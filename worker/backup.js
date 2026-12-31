// Copia di sicurezza nel secondo spazio R2 (BACKUP):
// - database: una volta al giorno, in db/AAAA-MM-GG.json, tenuta 30 giorni
// - foto e file: ogni ora quelli nuovi, in file/…; quelli eliminati dall'app restano 30 giorni
const GIORNI = 30, PER_VOLTA = 100;
const giorno = (t) => new Date(t).toISOString().slice(0, 10);

async function chiavi(bucket, prefix) {
  const tutte = [];
  let cursor;
  do {
    const r = await bucket.list({ prefix, cursor });
    tutte.push(...r.objects.map((o) => o.key));
    cursor = r.truncated ? r.cursor : undefined;
  } while (cursor);
  return tutte;
}

async function database(env, adesso) {
  const { results } = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite%' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT IN ('d1_migrations','sessioni','tentativi','sfide','reimposta') ORDER BY name").all();
  const parti = [];
  let righe = 0;
  for (const { name } of results) {
    const dati = (await env.DB.prepare(`SELECT * FROM "${name}"`).all()).results;
    righe += dati.length;
    parti.push(`${JSON.stringify(name)}:${JSON.stringify(dati)}`);
  }
  await env.BACKUP.put(`db/${giorno(adesso)}.json`, `{${parti.join(',')}}`);
  const vecchie = (await chiavi(env.BACKUP, 'db/')).filter((k) => k.slice(3, 13) < giorno(adesso - GIORNI * 864e5));
  if (vecchie.length) await env.BACKUP.delete(vecchie);
  return { database: giorno(adesso), righe };
}

export async function backup(env, { adesso = Date.now(), tutto = false } = {}) {
  const prima = await env.BACKUP.get('stato.json').then((o) => o?.json()) || {};
  const stato = { database: prima.database, righe: prima.righe, spariti: prima.spariti || {}, errore: '' };
  try {
    if (tutto || stato.database !== giorno(adesso)) Object.assign(stato, await database(env, adesso));
    const [veri, copie] = [await chiavi(env.FILE), await chiavi(env.BACKUP, 'file/')];
    const presenti = new Set(copie.map((k) => k.slice(5))), esistenti = new Set(veri);
    const nuovi = veri.filter((k) => !presenti.has(k));
    for (const k of nuovi.slice(0, PER_VOLTA)) {
      const o = await env.FILE.get(k);
      if (o) await env.BACKUP.put('file/' + k, o.body);
    }
    // eliminati dall'app: si segna quando, e dopo 30 giorni si tolgono anche dalla copia
    const spariti = {}, scaduti = [];
    for (const k of presenti) {
      if (esistenti.has(k)) continue;
      const da = stato.spariti[k] || adesso;
      if (adesso - da >= GIORNI * 864e5) scaduti.push('file/' + k);
      else spariti[k] = da;
    }
    for (let i = 0; i < scaduti.length; i += 1000) await env.BACKUP.delete(scaduti.slice(i, i + 1000));
    Object.assign(stato, { spariti, file: veri.length, mancanti: Math.max(0, nuovi.length - PER_VOLTA) });
  } catch (e) {
    console.error('backup', e);
    stato.errore = 'L’ultima copia non è riuscita';
  }
  stato.quando = adesso;
  await env.BACKUP.put('stato.json', JSON.stringify(stato));
  return stato;
}

export const statoBackup = (env) => env.BACKUP.get('stato.json').then((o) => o?.json() || {});
