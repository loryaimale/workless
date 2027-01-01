-- "Utile": prezzo al cliente e lavori aggiuntivi (tabelle a parte: li leggono solo Host e responsabili)
CREATE TABLE conti (cantiere_id TEXT PRIMARY KEY REFERENCES cantieri(id) ON DELETE CASCADE, prezzo INTEGER NOT NULL);
CREATE TABLE lavori_extra (id TEXT PRIMARY KEY, cantiere_id TEXT NOT NULL REFERENCES cantieri(id) ON DELETE CASCADE, descrizione TEXT NOT NULL, costo INTEGER NOT NULL, ricarico REAL NOT NULL DEFAULT 0, prezzo INTEGER NOT NULL, stato TEXT NOT NULL DEFAULT 'Da approvare', data INTEGER NOT NULL, autore_id TEXT NOT NULL);
CREATE INDEX i_lavori_extra ON lavori_extra(cantiere_id);
-- i cantieri nati da un preventivo partono con il prezzo senza IVA di quel preventivo
INSERT OR IGNORE INTO conti (cantiere_id, prezzo) SELECT p.cantiere_id, p.imponibile FROM preventivi p JOIN cantieri c ON c.id=p.cantiere_id;
