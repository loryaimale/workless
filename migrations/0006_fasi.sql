CREATE TABLE fasi (id TEXT PRIMARY KEY, cantiere_id TEXT NOT NULL REFERENCES cantieri(id) ON DELETE CASCADE, nome TEXT NOT NULL, inizio TEXT NOT NULL, fine TEXT NOT NULL, stato TEXT NOT NULL DEFAULT 'da fare', contatto_id TEXT REFERENCES contatti(id) ON DELETE SET NULL, autore_id TEXT NOT NULL);
CREATE INDEX i_fasi ON fasi(cantiere_id);
