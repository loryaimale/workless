CREATE TABLE azienda (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  nome TEXT NOT NULL DEFAULT '', indirizzo TEXT NOT NULL DEFAULT '', piva TEXT NOT NULL DEFAULT '',
  telefono TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', condizioni TEXT NOT NULL DEFAULT '',
  logo TEXT, logo_tipo TEXT
);
INSERT INTO azienda (id) VALUES (1);
CREATE TABLE contatori (anno INTEGER PRIMARY KEY, ultimo INTEGER NOT NULL);
CREATE TABLE preventivi (
  id TEXT PRIMARY KEY, anno INTEGER NOT NULL, numero INTEGER NOT NULL,
  cliente_id TEXT, cliente_nome TEXT NOT NULL, cliente_indirizzo TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL, validita INTEGER NOT NULL, oggetto TEXT NOT NULL DEFAULT '', condizioni TEXT NOT NULL DEFAULT '',
  stato TEXT NOT NULL DEFAULT 'Bozza', righe TEXT NOT NULL,
  imponibile INTEGER NOT NULL, iva INTEGER NOT NULL, totale INTEGER NOT NULL,
  cantiere_id TEXT, autore_id TEXT NOT NULL, creato INTEGER NOT NULL,
  UNIQUE (anno, numero)
);
CREATE TABLE voci (id TEXT PRIMARY KEY, descrizione TEXT NOT NULL UNIQUE COLLATE NOCASE, unita TEXT NOT NULL, prezzo INTEGER NOT NULL, iva INTEGER NOT NULL);
