-- più aziende: ognuna vede solo i propri dati. Quello che esiste già diventa l'azienda 'prima'
CREATE TABLE aziende (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL DEFAULT '', indirizzo TEXT NOT NULL DEFAULT '', piva TEXT NOT NULL DEFAULT '',
  telefono TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', condizioni TEXT NOT NULL DEFAULT '',
  logo TEXT, logo_tipo TEXT, logo_pos TEXT NOT NULL DEFAULT 'centro', logo_dim INTEGER NOT NULL DEFAULT 40,
  attiva INTEGER NOT NULL DEFAULT 1, creata INTEGER NOT NULL DEFAULT 0
);
INSERT INTO aziende (id,nome,indirizzo,piva,telefono,email,condizioni,logo,logo_tipo,logo_pos,logo_dim)
  SELECT 'prima',nome,indirizzo,piva,telefono,email,condizioni,logo,logo_tipo,logo_pos,logo_dim FROM azienda WHERE id=1;

ALTER TABLE inviti ADD COLUMN azienda_id TEXT NOT NULL DEFAULT 'prima';
ALTER TABLE cantieri ADD COLUMN azienda_id TEXT NOT NULL DEFAULT 'prima';
ALTER TABLE clienti ADD COLUMN azienda_id TEXT NOT NULL DEFAULT 'prima';
ALTER TABLE contatti ADD COLUMN azienda_id TEXT NOT NULL DEFAULT 'prima';
CREATE INDEX i_cantieri_azienda ON cantieri(azienda_id);

-- numerazione dei preventivi separata per azienda
CREATE TABLE contatori_nuovi (azienda_id TEXT NOT NULL, anno INTEGER NOT NULL, ultimo INTEGER NOT NULL, PRIMARY KEY (azienda_id, anno));
INSERT INTO contatori_nuovi SELECT 'prima', anno, ultimo FROM contatori;
DROP TABLE contatori;
ALTER TABLE contatori_nuovi RENAME TO contatori;

CREATE TABLE preventivi_nuovi (
  id TEXT PRIMARY KEY, anno INTEGER NOT NULL, numero INTEGER NOT NULL,
  cliente_id TEXT, cliente_nome TEXT NOT NULL, cliente_indirizzo TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL, validita INTEGER NOT NULL, oggetto TEXT NOT NULL DEFAULT '', condizioni TEXT NOT NULL DEFAULT '',
  stato TEXT NOT NULL DEFAULT 'Bozza', righe TEXT NOT NULL,
  imponibile INTEGER NOT NULL, iva INTEGER NOT NULL, totale INTEGER NOT NULL,
  cantiere_id TEXT, autore_id TEXT NOT NULL, creato INTEGER NOT NULL,
  azienda_id TEXT NOT NULL DEFAULT 'prima',
  UNIQUE (azienda_id, anno, numero)
);
INSERT INTO preventivi_nuovi (id,anno,numero,cliente_id,cliente_nome,cliente_indirizzo,data,validita,oggetto,condizioni,stato,righe,imponibile,iva,totale,cantiere_id,autore_id,creato)
  SELECT id,anno,numero,cliente_id,cliente_nome,cliente_indirizzo,data,validita,oggetto,condizioni,stato,righe,imponibile,iva,totale,cantiere_id,autore_id,creato FROM preventivi;
DROP TABLE preventivi;
ALTER TABLE preventivi_nuovi RENAME TO preventivi;

-- cataloghi separati per azienda
CREATE TABLE voci_nuove (id TEXT PRIMARY KEY, descrizione TEXT NOT NULL COLLATE NOCASE, unita TEXT NOT NULL, prezzo INTEGER NOT NULL, iva INTEGER NOT NULL, azienda_id TEXT NOT NULL DEFAULT 'prima', UNIQUE (azienda_id, descrizione));
INSERT INTO voci_nuove (id,descrizione,unita,prezzo,iva) SELECT id,descrizione,unita,prezzo,iva FROM voci;
DROP TABLE voci;
ALTER TABLE voci_nuove RENAME TO voci;

CREATE TABLE prodotti_nuovi (id TEXT PRIMARY KEY, nome TEXT NOT NULL COLLATE NOCASE, unita TEXT NOT NULL, posizione REAL NOT NULL DEFAULT 0, azienda_id TEXT NOT NULL DEFAULT 'prima', UNIQUE (azienda_id, nome));
INSERT INTO prodotti_nuovi (id,nome,unita,posizione) SELECT id,nome,unita,posizione FROM prodotti;
DROP TABLE prodotti;
ALTER TABLE prodotti_nuovi RENAME TO prodotti;

CREATE TABLE proposte_nuove (id TEXT PRIMARY KEY, nome TEXT NOT NULL COLLATE NOCASE, unita TEXT NOT NULL, autore_id TEXT NOT NULL, data INTEGER NOT NULL, azienda_id TEXT NOT NULL DEFAULT 'prima', UNIQUE (azienda_id, nome));
INSERT INTO proposte_nuove (id,nome,unita,autore_id,data) SELECT id,nome,unita,autore_id,data FROM proposte;
DROP TABLE proposte;
ALTER TABLE proposte_nuove RENAME TO proposte;
