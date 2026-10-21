-- BLOCCO 105 — LA COLONNA «numeri» DEI PROGRESSIVI (21/10/2026)
--
-- Trovata con la prova di ripristino: nel CRM vero progressivi.numeri
-- (quale numero ha ogni azienda, contatto, preventivo, prodotto: AZ-0024,
-- PREV-0065…) c'è, ma nessun blocco la creava — era stata aggiunta a mano.
-- Ricostruendo il database dai blocchi mancava. Qui entra nella storia.
-- Nel CRM vero NON cambia niente (la colonna c'è già): non serve lanciarlo
-- lì; serve a chi ricostruisce il database da zero (vedi scripts/).

alter table public.progressivi add column if not exists numeri jsonb;
