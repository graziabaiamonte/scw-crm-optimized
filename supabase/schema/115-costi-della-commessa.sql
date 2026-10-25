-- BLOCCO 115 — I COSTI DELLA COMMESSA (25/10/2026)
--
-- Fase 4 del checkup: i costi extra (fornitori, stampe, budget
-- pubblicitario) si scrivono dentro il preventivo accettato e vanno nel
-- margine. L archivio dei costi c era già (blocco 13, lo vede solo la
-- Proprietà): qui si lega alla commessa e, se serve, alla sua voce.
-- Gli acquisti (prezzo d acquisto del catalogo) li calcola il CRM: niente
-- da salvare.
-- Solo due colonne nuove, vuote: nessun dato esistente cambia.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.

alter table public.costi add column if not exists preventivo_id text;
alter table public.costi add column if not exists riga_id text;
