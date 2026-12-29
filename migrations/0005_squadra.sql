CREATE TABLE membri (cantiere_id TEXT NOT NULL REFERENCES cantieri(id) ON DELETE CASCADE, email TEXT NOT NULL, PRIMARY KEY (cantiere_id, email));
CREATE INDEX i_membri ON membri(email);
ALTER TABLE spese ADD COLUMN autore_id TEXT;
ALTER TABLE allegati ADD COLUMN autore_id TEXT;
ALTER TABLE cantiere_contatti ADD COLUMN autore_id TEXT;
