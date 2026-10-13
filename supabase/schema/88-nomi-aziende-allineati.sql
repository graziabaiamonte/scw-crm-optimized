-- BLOCCO 88 — I NOMI DELLE AZIENDE ALLINEATI (13/10/2026)
--
-- «Rinomina sicura», fase 2. Molte tabelle tengono accanto al codice
-- dell'azienda anche il suo nome. Finora una rinomina aggiornava solo
-- progetti, piani e preventivi: il resto è rimasto col nome vecchio.
-- Oggi sono 6 appuntamenti e 7 persone dei Contatti su 4 aziende
-- rinominate (Creativa→Creattiva, Mista Spa→Mista, Studio Gallia→Gallia,
-- Dolceria del Moro SRL→Dolceria del Moro).
-- Qui si rimette il nome di oggi DOVE C'È IL CODICE dell'azienda, in tutte
-- le tabelle che ne tengono una copia. Da ora in poi lo fa il CRM da solo
-- a ogni rinomina. Si tocca solo il nome, niente altro.
--
-- Si può lanciare prima o dopo il codice nuovo. Si può rilanciare.
-- Scritto senza $$ e senza ; dentro i testi.

update public.eventi t set azienda_nome = trim(coalesce(nullif(a.azienda, ''), a.nome))
from public.aziende a
where a.id = t.azienda_id and t.azienda_nome is distinct from trim(coalesce(nullif(a.azienda, ''), a.nome));

update public.eventi t set collegato_nome = trim(coalesce(nullif(a.azienda, ''), a.nome))
from public.aziende a
where t.collegato_tipo = 'azienda' and a.id = t.collegato_id and t.collegato_nome is distinct from trim(coalesce(nullif(a.azienda, ''), a.nome));

update public.compiti t set azienda_nome = trim(coalesce(nullif(a.azienda, ''), a.nome))
from public.aziende a
where a.id = t.azienda_id and t.azienda_nome is distinct from trim(coalesce(nullif(a.azienda, ''), a.nome));

update public.compiti t set collegato_nome = trim(coalesce(nullif(a.azienda, ''), a.nome))
from public.aziende a
where t.collegato_tipo = 'azienda' and a.id = t.collegato_id and t.collegato_nome is distinct from trim(coalesce(nullif(a.azienda, ''), a.nome));

update public.contatti t set azienda_nome = trim(coalesce(nullif(a.azienda, ''), a.nome))
from public.aziende a
where a.id = t.azienda_id and t.azienda_nome is distinct from trim(coalesce(nullif(a.azienda, ''), a.nome));

update public.opportunita t set azienda_nome = trim(coalesce(nullif(a.azienda, ''), a.nome))
from public.aziende a
where a.id = t.azienda_id and t.azienda_nome is distinct from trim(coalesce(nullif(a.azienda, ''), a.nome));

update public.ticket t set azienda_nome = trim(coalesce(nullif(a.azienda, ''), a.nome))
from public.aziende a
where a.id = t.azienda_id and t.azienda_nome is distinct from trim(coalesce(nullif(a.azienda, ''), a.nome));

update public.ticket t set collegato_nome = trim(coalesce(nullif(a.azienda, ''), a.nome))
from public.aziende a
where t.collegato_tipo = 'azienda' and a.id = t.collegato_id and t.collegato_nome is distinct from trim(coalesce(nullif(a.azienda, ''), a.nome));

update public.scadenze_attivita t set azienda_nome = trim(coalesce(nullif(a.azienda, ''), a.nome))
from public.aziende a
where a.id = t.azienda_id and t.azienda_nome is distinct from trim(coalesce(nullif(a.azienda, ''), a.nome));

update public.scadenze_attivita t set collegato_nome = trim(coalesce(nullif(a.azienda, ''), a.nome))
from public.aziende a
where t.collegato_tipo = 'azienda' and a.id = t.collegato_id and t.collegato_nome is distinct from trim(coalesce(nullif(a.azienda, ''), a.nome));

-- controllo: quanti nomi restano diversi da quello dell'azienda (devono essere 0)
select
  (select count(*) from public.eventi t join public.aziende a on a.id = t.azienda_id
     where t.azienda_nome is distinct from trim(coalesce(nullif(a.azienda, ''), a.nome))) as appuntamenti,
  (select count(*) from public.contatti t join public.aziende a on a.id = t.azienda_id
     where t.azienda_nome is distinct from trim(coalesce(nullif(a.azienda, ''), a.nome))) as persone,
  (select count(*) from public.compiti t join public.aziende a on a.id = t.azienda_id
     where t.azienda_nome is distinct from trim(coalesce(nullif(a.azienda, ''), a.nome))) as compiti;
