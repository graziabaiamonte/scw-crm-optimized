-- BLOCCO 104 — PED: L'ORDINE DELLE RIGHE (21/10/2026)
--
-- Richiesta delle operative: una riga nuova finiva sempre in fondo anche
-- con una data di prima. Ora le righe stanno in ordine di data e si possono
-- trascinare dove si vuole. Questa colonna ricorda i piani in cui le righe
-- sono state messe in ordine a mano (quelli non si riordinano più da soli).
-- Solo una colonna nuova, spenta: nessun dato esistente cambia.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.

alter table public.piani add column if not exists ordine_manuale boolean not null default false;

-- controllo: la colonna c'è
select count(*) as colonna_nuova
from information_schema.columns
where table_schema = 'public' and table_name = 'piani' and column_name = 'ordine_manuale';
