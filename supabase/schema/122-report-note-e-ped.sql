-- BLOCCO 122 — REPORT: NOTE DI PROGETTI E STEP, E IL LINK DEL PED COPIATO (05/11/2026)
--
-- Richiesta dell utente: nel report si vogliono vedere anche le note di
-- progetti e step (nessuna, solo l ultima, o tutta la storia), e per i PED
-- se il link per il cliente è stato copiato.
--   report.mostra_note        = la scelta sulle note (no, ultima, tutte)
--   report.con_agenda         = anche appuntamenti e compiti (di fabbrica no)
--   piani.link_copiato_at     = quando è stato premuto «Copia link cliente»
--   piani.link_copiato_da_nome = chi l ha premuto
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.report add column if not exists mostra_note text;
alter table public.report add column if not exists con_agenda boolean default false;
alter table public.piani add column if not exists link_copiato_at timestamptz;
alter table public.piani add column if not exists link_copiato_da_nome text;

-- controllo: devono uscire 4 righe
select table_name, column_name, data_type
from information_schema.columns
where table_schema = 'public'
  and ((table_name = 'report' and column_name in ('mostra_note', 'con_agenda'))
    or (table_name = 'piani' and column_name in ('link_copiato_at', 'link_copiato_da_nome')))
order by table_name, column_name;
