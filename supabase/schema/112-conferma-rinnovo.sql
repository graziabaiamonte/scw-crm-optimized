-- BLOCCO 112 — LA CODA DELLE DECISIONI: «IL CLIENTE HA DISDETTO?» (24/10/2026)
--
-- Fase 5 del checkup, passo 2 (decisione D9 dell utente): 30 giorni prima
-- della fine di un contratto col rinnovo automatico la Proprietà risponde
-- «non ha disdetto» (rinnovo confermato) o «ha disdetto». Questa colonna
-- ricorda la conferma: per quale scadenza, chi e quando. Senza risposta
-- alla scadenza si rinnova lo stesso, segnato «senza conferma».
-- Le risposte sulle singole voci (licenze, voci annuali) stanno nel periodo
-- della voce (colonna del blocco 109): niente di nuovo da creare.
-- Solo una colonna nuova, vuota: nessun dato esistente cambia.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.

alter table public.preventivi add column if not exists conferma_rinnovo jsonb;
