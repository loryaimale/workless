CREATE TABLE allegati (id TEXT PRIMARY KEY, cantiere_id TEXT NOT NULL REFERENCES cantieri(id), nome TEXT NOT NULL, tipo TEXT NOT NULL, dimensione INTEGER NOT NULL, data INTEGER NOT NULL);
CREATE INDEX i_allegati ON allegati(cantiere_id);
