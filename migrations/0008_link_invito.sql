ALTER TABLE inviti ADD COLUMN codice TEXT;
-- chi ha già un account resta autorizzato: si blocca togliendolo dagli Inviti
INSERT OR IGNORE INTO inviti (email, data) SELECT email, unixepoch() * 1000 FROM utenti;
UPDATE inviti SET codice = lower(hex(randomblob(16))) WHERE email NOT IN (SELECT email FROM utenti);
