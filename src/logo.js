import { useEffect, useState } from 'react';

// larghezza del logo in percentuale del foglio (l'altezza non supera mai 60 mm su 182 di larghezza utile)
export const larghezzaLogo = (logo, dim) => Math.min(dim, (60 / 182) * 100 * (logo.larghezza / logo.altezza));

// legge il logo, taglia i bordi bianchi o trasparenti e lo restituisce come PNG
export const caricaLogo = (url) => new Promise((ok) => {
  const img = new Image();
  img.onload = () => {
    const s = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
    const tela = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(img.naturalWidth * s)), height: Math.max(1, Math.round(img.naturalHeight * s)) });
    const ctx = tela.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, tela.width, tela.height);
    const { data } = ctx.getImageData(0, 0, tela.width, tela.height);
    let x0 = tela.width, y0 = tela.height, x1 = -1, y1 = -1;
    for (let y = 0; y < tela.height; y++) for (let x = 0; x < tela.width; x++) {
      const i = (y * tela.width + x) * 4;
      if (data[i + 3] < 16 || (data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240)) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = tela.width - 1; y1 = tela.height - 1; }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, r = Math.min(1, 1400 / Math.max(w, h));
    const taglio = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * r)), height: Math.max(1, Math.round(h * r)) });
    taglio.getContext('2d').drawImage(tela, x0, y0, w, h, 0, 0, taglio.width, taglio.height);
    ok({ dati: taglio.toDataURL('image/png'), larghezza: taglio.width, altezza: taglio.height });
  };
  img.onerror = () => ok(null);
  img.src = url;
});

export function useLogo(chiave) {
  const [logo, setLogo] = useState(null);
  useEffect(() => {
    let attivo = true;
    if (!chiave) setLogo(null);
    else caricaLogo(`/api/azienda/logo?v=${chiave}`).then((l) => attivo && setLogo(l));
    return () => { attivo = false; };
  }, [chiave]);
  return logo;
}
