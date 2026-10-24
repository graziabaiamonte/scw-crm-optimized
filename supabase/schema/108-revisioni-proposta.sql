-- BLOCCO 108 — LA COMMESSA: LA MODIFICA DA CONFERMARE (24/10/2026)
--
-- Fase 1 del checkup, passo 2 (regola decisa dall utente): se il lavoro
-- sul preventivo accettato è già iniziato e la modifica la fa chi non è
-- della Proprietà, il preventivo NON cambia subito. La modifica resta in
-- attesa in questa colonna (tutto quello che il salvataggio avrebbe
-- scritto) finché la Proprietà la conferma o la rifiuta.
-- Solo una colonna nuova, vuota: nessun dato esistente cambia.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.

alter table public.preventivo_revisioni add column if not exists proposta jsonb;
