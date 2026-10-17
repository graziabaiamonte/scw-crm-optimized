-- BLOCCO 95 — IL CODICE FISSO DELLE VOCI DEL PREVENTIVO (17/10/2026)
--
-- Punto 5 della fase 0 (checkup del 16/10). Oggi una voce del preventivo
-- è «la riga numero 3 del preventivo X»: se si spostano o si inseriscono
-- righe, la posizione cambia. Serve un codice che resti attaccato alla
-- voce, perché incassi e report di redditività si appoggiano lì (lo stesso
-- servizio può stare due volte nello stesso preventivo, a prezzi diversi).
--  · preventivo_righe.id : il codice fisso della voce
--  · progetti.riga_id    : la voce da cui nasce il progetto (la SEO base
--    porta quella del sito a canone; i Report del mese non ne hanno)
-- L'abbinamento progetto → voce usa la stessa regola del CRM: i pezzi di
-- uno stesso servizio si numerano di seguito, riga dopo riga, in ordine.
-- Simulato sui dati veri il 17/10: 188 voci, 393 progetti su 393 abbinati.
-- Nessun dato cancellato o cambiato: solo colonne nuove riempite.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice, in un momento tranquillo.
-- Scritto senza $$ e senza ; dentro i testi.

-- 1) le colonne nuove
alter table public.preventivo_righe add column if not exists id text;
alter table public.progetti add column if not exists riga_id text;

-- 2) il codice fisso di ogni voce che esiste già
update public.preventivo_righe
set id = md5(preventivo_id || ':' || ordine::text)
where id is null;

-- 3) ogni progetto alla sua voce (stessa regola del CRM)
update public.progetti p
set riga_id = x.id, aggiornato_at = now()
from (
  select r.id, r.preventivo_id, r.codice,
    sum(greatest(1, round(coalesce(r.quantita, 1)))) over (partition by r.preventivo_id, r.codice order by r.ordine) as fino,
    greatest(1, round(coalesce(r.quantita, 1))) as q
  from public.preventivo_righe r
) x
where p.riga_id is null
  and p.preventivo_id = x.preventivo_id
  and p.servizio_codice = x.codice
  and coalesce(p.numero_pezzo, 1) > x.fino - x.q
  and coalesce(p.numero_pezzo, 1) <= x.fino;

-- 4) la SEO base alla voce del sito a canone che la comprende
update public.progetti p
set riga_id = x.id, aggiornato_at = now()
from (
  select r.id, r.preventivo_id,
    sum(greatest(1, round(coalesce(r.quantita, 1)))) over (partition by r.preventivo_id order by r.ordine) as fino,
    greatest(1, round(coalesce(r.quantita, 1))) as q
  from public.preventivo_righe r
  join public.servizi s on s.codice = r.codice
  where lower(trim(s.categoria)) = 'sito web canone'
) x
where p.riga_id is null
  and p.servizio_codice = 'SWSEOBASE'
  and p.preventivo_id = x.preventivo_id
  and coalesce(p.numero_pezzo, 1) > x.fino - x.q
  and coalesce(p.numero_pezzo, 1) <= x.fino;

-- 5) il timbro sui preventivi con voci, così nessun browser aperto rimanda
--    su una copia vecchia
update public.preventivi
set aggiornato_at = now()
where id in (select distinct preventivo_id from public.preventivo_righe);

-- controllo: voci_senza_codice = 0 · progetti_senza_voce = 0
-- (al 17/10 mattina: voci 188, progetti_con_voce 393)
select
  (select count(*) from public.preventivo_righe) as voci,
  (select count(*) from public.preventivo_righe where id is null) as voci_senza_codice,
  (select count(*) from public.progetti where riga_id is not null) as progetti_con_voce,
  (select count(*) from public.progetti where preventivo_id is not null and servizio_codice <> 'REPORT' and riga_id is null) as progetti_senza_voce;
