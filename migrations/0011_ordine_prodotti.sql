ALTER TABLE prodotti ADD COLUMN posizione REAL NOT NULL DEFAULT 0;
-- si parte dall'ordine alfabetico attuale; i prodotti nuovi andranno in fondo
UPDATE prodotti SET posizione = (SELECT COUNT(*) FROM prodotti p WHERE p.nome <= prodotti.nome);
