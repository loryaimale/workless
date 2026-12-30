CREATE TABLE note (id TEXT PRIMARY KEY, cantiere_id TEXT NOT NULL REFERENCES cantieri(id) ON DELETE CASCADE, testo TEXT NOT NULL, data INTEGER NOT NULL, autore_id TEXT NOT NULL);
CREATE INDEX i_note ON note(cantiere_id);
