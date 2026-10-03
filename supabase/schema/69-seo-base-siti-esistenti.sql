-- BLOCCO 69 — I GIRI DI SEO BASE PER I SITI A CANONE GIÀ ACCETTATI (03/10/2026)
--
-- Decisione dell'utente: anche gli 11 siti a canone già nati (aperti e
-- completati) ricevono i loro giri mensili di «Ottimizzazione SEO base»,
-- tanti quanti i mesi del contratto del loro preventivo (101 giri al
-- 03/10/2026). Copia la check-list del servizio SWSEOBASE (blocco 68).
-- Gli id sono calcolati dal sito e dal numero del giro: rilanciarlo non
-- crea doppioni. Da lanciare DOPO il blocco 68.

insert into public.progetti (id, titolo, azienda_id, cliente_nome, capability, stato, gruppo_id, specializzazioni, preventivo_id, servizio_codice, quantita, numero_pezzo, pezzi_totali, numero_giro, giri_totali, fatto, creato_da_nome, creato_at, aggiornato_at, assegnati_a, assegnati_nomi)
select md5(p.id || ':seo-base:' || g)::uuid::text, 'Ottimizzazione SEO base — ' || p.titolo, p.azienda_id, p.cliente_nome, 'marketing', 'da_fare', '81e53c32-8082-4cc5-99f0-626b50a53af7', array['marketing', 'sviluppo'], p.preventivo_id, 'SWSEOBASE', p.quantita, p.numero_pezzo, p.pezzi_totali, g, greatest(1, coalesce(pv.durata_mesi, 1)), false, 'CRM', now(), now(), p.assegnati_a, p.assegnati_nomi
from public.progetti p
join public.preventivi pv on pv.id = p.preventivo_id
cross join generate_series(1, greatest(1, coalesce(pv.durata_mesi, 1))) as g
where p.servizio_codice in ('SWSITCS1', 'SWSITCS2', 'SWSITCS3', 'SWECOCS1', 'SWECOCS2', 'SWECOCS3', 'SWLANPS1')
on conflict (id) do nothing;

insert into public.progetto_sezioni (id, progetto_id, nome, bloccante, ordine)
select md5(x.id || ':sezione')::uuid::text, x.id, s.nome, s.bloccante, s.ordine
from public.progetti x
join public.servizio_sezioni s on s.servizio_id = 'SWSEOBASE'
where x.servizio_codice = 'SWSEOBASE'
on conflict (id) do nothing;

insert into public.progetto_step (id, sezione_id, testo, ordine, fatto)
select md5(ps.id || ':step:' || st.ordine)::uuid::text, ps.id, st.testo, st.ordine, false
from public.progetto_sezioni ps
join public.progetti x on x.id = ps.progetto_id and x.servizio_codice = 'SWSEOBASE'
join public.servizio_step st on st.sezione_id = 'SWSEOBASE§mese'
on conflict (id) do nothing;

-- controllo: giri, sezioni e step creati (al 03/10/2026: 101, 101, 404)
select (select count(*) from public.progetti where servizio_codice = 'SWSEOBASE') as giri,
       (select count(*) from public.progetto_sezioni ps join public.progetti x on x.id = ps.progetto_id where x.servizio_codice = 'SWSEOBASE') as sezioni,
       (select count(*) from public.progetto_step st join public.progetto_sezioni ps on ps.id = st.sezione_id join public.progetti x on x.id = ps.progetto_id where x.servizio_codice = 'SWSEOBASE') as step;
