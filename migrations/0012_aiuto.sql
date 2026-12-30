CREATE TABLE messaggi (
  id TEXT PRIMARY KEY,
  autore_id TEXT NOT NULL,
  testo TEXT NOT NULL,
  data INTEGER NOT NULL,
  risposta TEXT,
  data_risposta INTEGER,
  risolto INTEGER NOT NULL DEFAULT 0,
  letto_admin INTEGER NOT NULL DEFAULT 0,
  letto_utente INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX i_messaggi ON messaggi(autore_id);
