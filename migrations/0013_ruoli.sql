-- operaio, ufficio, amministrazione (l'admin è deciso dal Secret EMAIL_AMMESSE)
ALTER TABLE inviti ADD COLUMN ruolo TEXT NOT NULL DEFAULT 'operaio';
