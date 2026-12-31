-- accesso con Face ID / impronta (passkey): sul server resta solo la chiave pubblica
CREATE TABLE passkey (id TEXT PRIMARY KEY, utente_id TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE, chiave TEXT NOT NULL, contatore INTEGER NOT NULL, trasporti TEXT NOT NULL, nome TEXT NOT NULL, creata INTEGER NOT NULL, usata INTEGER);
CREATE INDEX passkey_utente ON passkey(utente_id);
-- richieste in corso, valide 5 minuti e una volta sola
CREATE TABLE sfide (sfida TEXT PRIMARY KEY, utente_id TEXT, scade INTEGER NOT NULL);
