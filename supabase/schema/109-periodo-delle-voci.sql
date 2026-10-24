-- BLOCCO 109 — LA COMMESSA: IL PERIODO DI OGNI VOCE (24/10/2026)
--
-- Fase 1 del checkup, passo 3 (deciso dall utente il 21/10). Ogni voce del
-- preventivo accettato ha il suo periodo, calcolato dal pagamento e dalle
-- date del contratto. Questa colonna serve solo quando lo si corregge a
-- mano (es. PrivacyLab segnato una tantum ma annuale) o quando la
-- Proprietà dice una volta «va bene così». Non cambia prezzi, PDF, giri
-- né step.
-- Solo una colonna nuova, vuota: nessun dato esistente cambia.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.

alter table public.preventivo_righe add column if not exists periodo jsonb;
