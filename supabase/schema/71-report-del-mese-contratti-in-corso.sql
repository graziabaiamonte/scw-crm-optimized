-- BLOCCO 71 — I REPORT DEL MESE PER I CONTRATTI GIÀ IN CORSO (03/10/2026)
--
-- Regola decisa con l'utente (il codice la applica ai preventivi accettati
-- da ora in poi, questo blocco a quelli di prima):
--   · per ogni preventivo accettato con CANONI mensili, una voce «Report
--     mensile» per ogni mese del contratto, da fare ENTRO IL 5 DEL MESE
--     DOPO coi dati del mese; dentro un punto per ogni canone;
--   · i lavori UNA TANTUM hanno il loro report una volta sola, nella voce
--     del mese in cui sono stati chiusi;
--   · per i contratti in corso si parte dal report di SETTEMBRE 2026
--     (entro il 5 ottobre), niente mesi più vecchi.
-- Al 03/10/2026: 210 voci in 22 preventivi, 295 punti di canone, 4 punti di
-- lavori una tantum chiusi a settembre (Spatium) + quelli chiusi a ottobre.
-- Gli id si calcolano da preventivo e mese: rilanciarlo non crea doppioni.
-- Scritto senza $$ e senza ; dentro i testi.

-- 0. il servizio «Report mensile» (05/10/2026): ogni progetto deve puntare a
-- un servizio del catalogo, quindi le voci report hanno il loro. RITIRATO
-- (non si vende), prezzo 0, NON ricorrente: i giri li decide il contratto
-- del preventivo, e così non conta come canone a se stesso.
insert into public.servizi (id, codice, nome, categoria, ricorrenza, descrizione, prezzo_netto, custom, ricorrente_mensile, sotto_task, checklist_avvio, checklist_chiusura, campagna, ritirato, ritirato_il) values ('REPORT', 'REPORT', 'Report mensile', 'MARKETING', 'mensile', 'Report del mese al cliente: i dati del mese di tutti i servizi e lavori del preventivo, entro il 5 del mese dopo. Nasce da solo per ogni contratto.', 0, false, false, '{}', '{}', '{}', false, true, now()) on conflict (id) do nothing;

-- 1. le voci mensili
insert into public.progetti (id, titolo, azienda_id, cliente_nome, capability, stato, specializzazioni, preventivo_id, servizio_codice, mese, numero_giro, giri_totali, scadenza, apre_il, fatto, creato_da_nome, creato_at, aggiornato_at, assegnati_a, assegnati_nomi)
select md5(c.preventivo_id || ':report:' || to_char(m.m, 'YYYY-MM'))::uuid::text,
       'Report mensile', c.azienda_id, c.cliente_nome, 'marketing', 'da_fare', coalesce(c.figure, '{}'),
       c.preventivo_id, 'REPORT', to_char(m.m, 'YYYY-MM'), m.g, c.durata,
       (m.m + interval '1 month' + interval '4 days 18 hours') at time zone 'Europe/Rome',
       case when m.m <= date '2026-09-01' then null else (m.m + interval '1 month' - interval '1 day') at time zone 'Europe/Rome' end,
       false, 'CRM (report)', now(), now(), coalesce(c.ids, '{}'), coalesce(c.nomi, '{}')
from (
  select p.preventivo_id,
         max(p.azienda_id) as azienda_id,
         max(p.cliente_nome) as cliente_nome,
         date_trunc('month', min(p.creato_at) at time zone 'Europe/Rome')::date as inizio,
         greatest(1, coalesce(max(pv.durata_mesi), 1)) as durata,
         (select array_agg(distinct f) from public.progetti q cross join unnest(q.specializzazioni) as f where q.preventivo_id = p.preventivo_id) as figure,
         (select array_agg(a.id order by a.id) from (select distinct x.id, x.nome from public.progetti q cross join unnest(q.assegnati_a, q.assegnati_nomi) as x(id, nome) where q.preventivo_id = p.preventivo_id and x.id is not null) a) as ids,
         (select array_agg(a.nome order by a.id) from (select distinct x.id, x.nome from public.progetti q cross join unnest(q.assegnati_a, q.assegnati_nomi) as x(id, nome) where q.preventivo_id = p.preventivo_id and x.id is not null) a) as nomi
  from public.progetti p
  join public.preventivi pv on pv.id = p.preventivo_id
  where pv.stato = 'accettato'
    and p.servizio_codice is distinct from 'REPORT'
    and exists (select 1 from public.progetti q join public.servizi s on s.codice = q.servizio_codice where q.preventivo_id = p.preventivo_id and q.numero_giro is not null and s.ricorrente_mensile and not s.campagna)
  group by p.preventivo_id
) c
cross join lateral (select (c.inizio + make_interval(months => g - 1))::date as m, g from generate_series(1, c.durata) as g) m
where m.m >= date '2026-09-01'
on conflict (id) do nothing;

-- 2. la sezione di ogni voce
insert into public.progetto_sezioni (id, progetto_id, nome, bloccante, ordine)
select md5(x.id || ':sezione')::uuid::text, x.id, 'Report del mese', false, 0
from public.progetti x
where x.servizio_codice = 'REPORT' and x.creato_da_nome = 'CRM (report)'
on conflict (id) do nothing;

-- 3. un punto per ogni canone del preventivo
insert into public.progetto_step (id, sezione_id, testo, ordine, fatto, riga_piano_id)
select md5(ps.id || ':canone:' || k.codice)::uuid::text, ps.id, 'Report ' || k.nome, k.ordine, false, 'report-di:canone:' || k.codice
from public.progetti x
join public.progetto_sezioni ps on ps.progetto_id = x.id
cross join lateral (
  select s.codice, s.nome, (row_number() over (order by s.codice) - 1)::int as ordine
  from public.servizi s
  where s.ricorrente_mensile and not s.campagna
    and exists (select 1 from public.progetti q where q.preventivo_id = x.preventivo_id and q.servizio_codice = s.codice and q.numero_giro is not null)
) k
where x.servizio_codice = 'REPORT' and x.creato_da_nome = 'CRM (report)'
on conflict (id) do nothing;

-- 4. i lavori una tantum già chiusi (da settembre): nella voce del loro mese
insert into public.progetto_step (id, sezione_id, testo, ordine, fatto, riga_piano_id)
select md5(ps.id || ':una:' || u.id)::uuid::text, ps.id,
       'Report ' || u.titolo || case when coalesce(u.pezzi_totali, 1) > 1 then ' (' || u.numero_pezzo || ' di ' || u.pezzi_totali || ')' else '' end,
       (100 + row_number() over (partition by ps.id order by u.titolo))::int, false, 'report-di:' || u.id
from public.progetti u
join public.progetti x on x.preventivo_id = u.preventivo_id and x.servizio_codice = 'REPORT' and x.creato_da_nome = 'CRM (report)'
     and x.mese = to_char(u.completato_at at time zone 'Europe/Rome', 'YYYY-MM')
join public.progetto_sezioni ps on ps.progetto_id = x.id
where u.numero_giro is null
  and u.servizio_codice is distinct from 'REPORT'
  and u.completato_at >= timestamp '2026-09-01 00:00' at time zone 'Europe/Rome'
on conflict (id) do nothing;

-- controllo (al 03/10/2026: 210 voci, 210 sezioni, 295 punti canone, almeno 4 punti una tantum)
select (select count(*) from public.progetti where servizio_codice = 'REPORT') as voci,
       (select count(*) from public.progetto_sezioni ps join public.progetti x on x.id = ps.progetto_id where x.servizio_codice = 'REPORT') as sezioni,
       (select count(*) from public.progetto_step where riga_piano_id like 'report-di:canone:%') as punti_canone,
       (select count(*) from public.progetto_step where riga_piano_id like 'report-di:%' and riga_piano_id not like 'report-di:canone:%') as punti_una_tantum;
