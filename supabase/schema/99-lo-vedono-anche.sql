-- BLOCCO 99 — «LO VEDONO»: STEP E COMPITI ANCHE NEL CALENDARIO DI UNA COLLEGA (19/10/2026)
--
-- Richiesta dell'utente: Kristal mette a calendario degli step e vuole che
-- li veda anche Diletta, nel suo calendario. Uno step e un compito avevano
-- una persona sola: ora dalla scheda del calendario se ne aggiungono altre.
--  · anche_a    : gli id delle persone aggiunte
--  · anche_nomi : i loro nomi, nello stesso ordine
-- Chi se l'era preso resta lui. Gli appuntamenti non ne hanno bisogno:
-- hanno già i partecipanti.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.
-- Solo colonne nuove, vuote: nessun dato esistente cambia.

alter table public.progetto_step add column if not exists anche_a text[] not null default '{}';
alter table public.progetto_step add column if not exists anche_nomi text[] not null default '{}';
alter table public.compiti add column if not exists anche_a text[] not null default '{}';
alter table public.compiti add column if not exists anche_nomi text[] not null default '{}';

-- controllo: le quattro colonne ci sono
select count(*) as colonne_nuove
from information_schema.columns
where table_schema = 'public'
  and table_name in ('progetto_step', 'compiti')
  and column_name in ('anche_a', 'anche_nomi');
