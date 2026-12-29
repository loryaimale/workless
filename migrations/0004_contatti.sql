CREATE TABLE contatti (id TEXT PRIMARY KEY, utente_id TEXT NOT NULL REFERENCES utenti(id), nome TEXT NOT NULL, ruolo TEXT NOT NULL DEFAULT '', telefono TEXT NOT NULL DEFAULT '');
CREATE TABLE cantiere_contatti (cantiere_id TEXT NOT NULL REFERENCES cantieri(id) ON DELETE CASCADE, contatto_id TEXT NOT NULL REFERENCES contatti(id) ON DELETE CASCADE, PRIMARY KEY (cantiere_id, contatto_id));
