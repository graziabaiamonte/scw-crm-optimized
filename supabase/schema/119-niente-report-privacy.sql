-- BLOCCO 119 — VIA I DUE REPORT DEL MESE NATI DAI PACCHETTI PRIVACY (02/11/2026)
--
-- Richiesta dell utente: chi ha solo pacchetti privacy non ha il report a
-- fine mese (es. Mil. Soc.). Il codice nuovo non li fa più nascere. Questo
-- blocco toglie i due già nati a ottobre, quando si è chiuso un lavoro privacy:
--   - Centogrigio, report di ottobre (nato il 19/10)
--   - Mil. Soc., report di ottobre (nato il 30/10)
-- Controllato il 02/11: tutti e due con l unico step NON fatto, senza data,
-- senza tempo e senza note. Si tolgono SOLO se sono ancora così intatti.
--
-- Prima si scrive la «lapide» (registro delle cancellazioni), così i CRM
-- aperti non li rimandano su, poi si cancellano (sezioni e step vanno via
-- da soli con il progetto).
--
-- ⚠️ DOPO averlo lanciato: ricaricare il CRM (F5) nei browser aperti.
-- Scritto senza $$ e senza ; dentro i testi.

-- 1. le lapidi (solo se ancora intatti)
insert into public.cancellati (id, chiave, riga_id, chi_nome)
select 'crm-lavori|' || p.id, 'crm-lavori', p.id, 'Blocco 119'
from public.progetti p
where p.id in ('b6f2b668-3e55-4629-bd68-68e378ecd848', '51da133a-c35e-4751-a940-1548b2fb3ea3')
  and not exists (
    select 1 from public.progetto_step st
    join public.progetto_sezioni se on se.id = st.sezione_id
    where se.progetto_id = p.id
      and (st.fatto or st.quando is not null or st.minuti is not null or coalesce(st.note::text, '') not in ('', 'null', '[]'))
  )
on conflict (id) do nothing;

-- 2. via i due progetti (solo quelli che hanno la lapide)
delete from public.progetti
where id in ('b6f2b668-3e55-4629-bd68-68e378ecd848', '51da133a-c35e-4751-a940-1548b2fb3ea3')
  and id in (select riga_id from public.cancellati where chiave = 'crm-lavori');

-- controllo: lapidi 2, progetti rimasti 0
select
  (select count(*) from public.cancellati where id in ('crm-lavori|b6f2b668-3e55-4629-bd68-68e378ecd848', 'crm-lavori|51da133a-c35e-4751-a940-1548b2fb3ea3')) as lapidi,
  (select count(*) from public.progetti where id in ('b6f2b668-3e55-4629-bd68-68e378ecd848', '51da133a-c35e-4751-a940-1548b2fb3ea3')) as progetti_rimasti;
