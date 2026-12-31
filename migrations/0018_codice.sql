-- codice a 6 cifre (secondo passaggio di accesso) e codici di emergenza
CREATE TABLE due_fattori (utente_id TEXT PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE, segreto TEXT NOT NULL, attivo INTEGER NOT NULL DEFAULT 0, ultimo INTEGER NOT NULL DEFAULT 0);
CREATE TABLE codici_emergenza (utente_id TEXT NOT NULL REFERENCES utenti(id) ON DELETE CASCADE, hash TEXT NOT NULL, PRIMARY KEY (utente_id, hash));
