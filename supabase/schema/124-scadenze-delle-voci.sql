-- BLOCCO 124 — LE SCADENZE DELLE VOCI E DEI PROGETTI (06/11/2026)
--
-- Richiesta dell utente: nel preventivo (e al «passa in produzione») ogni
-- voce può avere la sua scadenza, facoltativa. I suoi progetti nascono con
-- quella data nella sveglia («quando?»), gli operativi la possono cambiare,
-- e il report la usa per il semaforo.
--   preventivo_righe.scadenza = la scadenza della voce (vuota = nessuna)
--   progetti.data_da_voce     = la data della voce già portata sul progetto
--                               (se la voce cambia, il progetto si sposta)
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.preventivo_righe add column if not exists scadenza text;
alter table public.progetti add column if not exists data_da_voce text;

-- controllo: devono uscire 2 righe
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and ((table_name = 'preventivo_righe' and column_name = 'scadenza')
    or (table_name = 'progetti' and column_name = 'data_da_voce'))
order by table_name;
