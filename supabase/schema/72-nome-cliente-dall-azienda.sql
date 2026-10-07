-- BLOCCO 72 — IL NOME DEL CLIENTE PRESO DALL'AZIENDA (07/10/2026)
--
-- Caso Gallia: l'azienda era «Studio Gallia» quando il preventivo è stato
-- accettato, poi è stata rinominata «Gallia». I progetti tengono il nome
-- del giorno in cui sono nati, e la sveglia (che raggruppa per nome)
-- mostrava due clienti. Da adesso il codice fa seguire il nome a progetti,
-- piani e preventivi quando si rinomina l'azienda; questo blocco sistema
-- quelli di prima. Al 07/10/2026: 50 progetti (32 Studio Gallia → Gallia,
-- 12 DOLCERIA DEL MORO SRL → DOLCERIA DEL MORO, 6 Antico Mulino → Antico
-- Molino) e 1 preventivo (Dolceria).
-- Cambia SOLO il nome: niente step, date, tempi o stati vengono toccati.
-- Il timbro di adesso fa vincere la copia del database sui browser aperti.
-- Scritto senza $$ e senza ; dentro i testi.

update public.progetti p
set cliente_nome = coalesce(nullif(a.azienda, ''), a.nome), aggiornato_at = now()
from public.aziende a
where a.id = p.azienda_id
  and coalesce(nullif(a.azienda, ''), a.nome) is not null
  and p.cliente_nome is distinct from coalesce(nullif(a.azienda, ''), a.nome);

update public.piani pi
set cliente_nome = coalesce(nullif(a.azienda, ''), a.nome), aggiornato_at = now()
from public.aziende a
where a.id = pi.azienda_id
  and coalesce(nullif(a.azienda, ''), a.nome) is not null
  and pi.cliente_nome is distinct from coalesce(nullif(a.azienda, ''), a.nome);

update public.preventivi pv
set cliente = coalesce(nullif(a.azienda, ''), a.nome), aggiornato_at = now()
from public.aziende a
where a.id = pv.azienda_id
  and coalesce(nullif(a.azienda, ''), a.nome) is not null
  and pv.cliente is distinct from coalesce(nullif(a.azienda, ''), a.nome);

-- controllo: devono essere zero tutti e tre
select (select count(*) from public.progetti p join public.aziende a on a.id = p.azienda_id where p.cliente_nome is distinct from coalesce(nullif(a.azienda, ''), a.nome)) as progetti_diversi,
       (select count(*) from public.piani pi join public.aziende a on a.id = pi.azienda_id where pi.cliente_nome is distinct from coalesce(nullif(a.azienda, ''), a.nome)) as piani_diversi,
       (select count(*) from public.preventivi pv join public.aziende a on a.id = pv.azienda_id where pv.cliente is distinct from coalesce(nullif(a.azienda, ''), a.nome)) as preventivi_diversi;
