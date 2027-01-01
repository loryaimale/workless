-- "Da fare": lista con spunte per ogni cantiere
CREATE TABLE dafare (id TEXT PRIMARY KEY, cantiere_id TEXT NOT NULL REFERENCES cantieri(id) ON DELETE CASCADE, testo TEXT NOT NULL, fatto INTEGER NOT NULL DEFAULT 0, data INTEGER NOT NULL, autore_id TEXT NOT NULL, fatto_da TEXT, fatto_il INTEGER);
CREATE INDEX i_dafare ON dafare(cantiere_id);
