-- BLOCCO 148 — AREE OPERATIVE PER TUTTI, ANCHE PER LE AZIENDE (25/11/2026)
--
-- Richiesta dell utente: chi non è legato a nessuna area le prende TUTTE
-- (poi chi si disiscrive da un area si aggiorna a mano). I legami che ci
-- sono già restano come sono. Da ora ogni contatto e ogni azienda nuova
-- deve avere almeno un area.
--  1. le aziende hanno ora le loro aree (colonna nuova aree_operative)
--  2. un azienda prende le aree dei suoi contatti, se ne hanno, altrimenti
--     tutte (prima dei contatti, così vale quello che c era)
--  3. i contatti senza aree le prendono tutte
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.aziende add column if not exists aree_operative text[] not null default '{}';

update public.aziende a set aree_operative = coalesce((select array_agg(distinct x) from public.contatti c cross join unnest(c.aree_operative) as x where c.azienda_id = a.id), (select array_agg(id order by nome) from public.aree_operative)), aggiornato_at = now() where coalesce(cardinality(a.aree_operative), 0) = 0;

update public.contatti set aree_operative = (select array_agg(id order by nome) from public.aree_operative), aggiornato_at = now() where coalesce(cardinality(aree_operative), 0) = 0;

-- controllo: devono uscire 0 e 0
select count(*) as aziende_senza_area from public.aziende where coalesce(cardinality(aree_operative), 0) = 0;
select count(*) as contatti_senza_area from public.contatti where coalesce(cardinality(aree_operative), 0) = 0;
