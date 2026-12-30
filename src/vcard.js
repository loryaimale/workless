// Legge i file .vcf (vCard) esportati da iPhone, Android e Mac
const qp = (v) => {
  const byte = [];
  for (let i = 0; i < v.length; i++) {
    if (v[i] === '=' && /^[0-9A-F]{2}$/i.test(v.slice(i + 1, i + 3))) { byte.push(parseInt(v.slice(i + 1, i + 3), 16)); i += 2; }
    else byte.push(...new TextEncoder().encode(v[i]));
  }
  return new TextDecoder().decode(new Uint8Array(byte));
};
const pulisci = (v) => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();

export const numero = (t) => String(t || '').replace(/^tel:/i, '').replace(/[^0-9+]/g, '');

export function leggiVcard(testo) {
  const righe = testo
    .replace(/\r\n?/g, '\n')
    .replace(/(QUOTED-PRINTABLE[^\n]*)((?:=\n[^\n]*)+)/gi, (_, a, b) => a.replace(/=$/, '') + b.replace(/=?\n/g, ''))
    .replace(/=\n=/g, '=')
    .replace(/\n[ \t]/g, '')
    .split('\n');
  const contatti = [];
  let k = null;
  for (const riga of righe) {
    if (/^BEGIN:VCARD/i.test(riga)) k = { tel: [] };
    else if (/^END:VCARD/i.test(riga)) {
      const scelto = k?.tel.find((t) => t.cellulare) || k?.tel[0];
      const nome = k?.fn || k?.n || k?.org;
      if (nome && scelto) contatti.push({ nome, telefono: scelto.n });
      k = null;
    } else if (k) {
      const i = riga.indexOf(':');
      if (i < 0) continue;
      const testa = riga.slice(0, i).replace(/^[^.;:]+\./, '').toUpperCase();
      const campo = testa.split(';')[0];
      if (!['FN', 'N', 'ORG', 'TEL'].includes(campo)) continue;
      let v = riga.slice(i + 1);
      if (testa.includes('QUOTED-PRINTABLE')) v = qp(v);
      if (campo === 'TEL') { const n = numero(v); if (n.length >= 5) k.tel.push({ n, cellulare: /CELL|IPHONE|MOBILE/.test(testa) }); }
      else if (campo === 'FN') k.fn = pulisci(v);
      else if (campo === 'N') k.n = pulisci(v.split(';').slice(0, 2).reverse().join(' '));
      else k.org = pulisci(v.split(';')[0]);
    }
  }
  return contatti;
}
