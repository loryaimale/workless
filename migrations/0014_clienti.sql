CREATE TABLE clienti (
  id TEXT PRIMARY KEY,
  nome TEXT NOT NULL,
  telefono TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  indirizzo TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  stato TEXT NOT NULL DEFAULT 'Nuovo contatto',
  richiamare TEXT NOT NULL DEFAULT '',
  cantiere_id TEXT,
  autore_id TEXT NOT NULL,
  data INTEGER NOT NULL
);
CREATE TABLE clienti_file (
  id TEXT PRIMARY KEY,
  cliente_id TEXT NOT NULL REFERENCES clienti(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  tipo TEXT NOT NULL,
  dimensione INTEGER NOT NULL,
  data INTEGER NOT NULL,
  autore_id TEXT NOT NULL
);
CREATE INDEX i_clienti_file ON clienti_file(cliente_id);
