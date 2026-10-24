-- BLOCCO 106 — PREVENTIVI: LA CARTELLA SHAREPOINT UNA VOLTA SOLA (24/10/2026)
--
-- Fase 0 del checkup. Ogni volta che un preventivo tornava ad «Accettato»
-- il CRM riscriveva su SharePoint la scheda d ordine e il contratto, anche
-- se erano già stati sistemati a mano. Questa colonna ricorda quando la
-- cartella è stata preparata: da lì in poi non si riscrive più.
-- Solo una colonna nuova, vuota: nessun dato esistente cambia.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.

alter table public.preventivi add column if not exists archiviato_at timestamptz;
