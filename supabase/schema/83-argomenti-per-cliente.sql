-- BLOCCO 83 — GLI ARGOMENTI DEL PIANO LEGATI AI CLIENTI (12/10/2026)
--
-- Richiesta dell'utente: gli argomenti di Super Admin › Argomenti piano
-- vanno legati a UNO O PIÙ clienti, così nei piani gli operativi vedranno
-- solo quelli del loro cliente.
-- Una colonna nuova: aziende_ids (elenco degli id delle aziende, vuoto =
-- ancora di nessun cliente). Niente legame forzato con aziende: se
-- un'azienda sparisce, il suo id resta lì senza fare danni.
--
-- «Fammi già ritrovare i legami di quelli che hanno gli argomenti registrati
-- nei piani, gli altri li legherò io»: ogni argomento viene legato ai
-- clienti nei cui piani è già stato scelto almeno una volta. Gli altri
-- restano «Senza cliente» in Super Admin.
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.argomenti_piano add column if not exists aziende_ids text[] not null default '{}';

update public.argomenti_piano g
set aziende_ids = (
  select array_agg(distinct p.azienda_id order by p.azienda_id)
  from public.piano_righe r
  join public.piani p on p.id = r.piano_id
  where r.argomento = g.nome and p.azienda_id is not null
)
where g.aziende_ids = '{}'
  and exists (
    select 1
    from public.piano_righe r
    join public.piani p on p.id = r.piano_id
    where r.argomento = g.nome and p.azienda_id is not null
  );

-- controllo: ogni argomento con i suoi clienti (vuoto = da legare a mano)
select g.nome as argomento,
       coalesce((select string_agg(coalesce(a.azienda, a.nome), ', ' order by a.azienda)
                 from public.aziende a
                 where a.id = any (g.aziende_ids)), '— senza cliente —') as clienti
from public.argomenti_piano g
order by g.nome;
