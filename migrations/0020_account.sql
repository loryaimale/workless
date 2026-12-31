-- dispositivi collegati: quando, da dove e come si è entrati
ALTER TABLE sessioni ADD COLUMN creata INTEGER;
ALTER TABLE sessioni ADD COLUMN usata INTEGER;
ALTER TABLE sessioni ADD COLUMN dispositivo TEXT;
ALTER TABLE sessioni ADD COLUMN metodo TEXT;
-- link per reimpostare la password: 24 ore, una volta sola (si salva solo l'impronta del link)
CREATE TABLE reimposta (hash TEXT PRIMARY KEY, utente_id TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE, scade INTEGER NOT NULL);
