ALTER TABLE acquisti ADD COLUMN posizione REAL NOT NULL DEFAULT 0;
-- mantiene l'ordine attuale (le voci più recenti in alto); quelle nuove andranno in fondo
UPDATE acquisti SET posizione = -data;
