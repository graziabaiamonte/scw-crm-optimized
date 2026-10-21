-- BLOCCO 103 — RASSEGNA: SECONDO RITOCCO DEL VOCABOLARIO (21/10/2026)
--
-- Dopo i primi due giri con le ricerche nuove (20/10 ore 16 e 21/10 ore 9):
--  · Siti: fuori i «down» dei servizi (Google Cloud down, disservizi)
--  · Software: fuori le cimici (era passata «soluzioni»)
--  · Strategia: fuori il digitale terrestre e lo streaming tv, e via «pmi»
--    e «imprese» dalle parole che bastano da sole (facevano entrare
--    notizie generiche sulle PMI)
-- Solo parole: vale subito anche per le notizie già raccolte.
-- Scritto senza $$ e senza ; dentro i testi.

insert into public.notizie_parole_area (area_id, parola, tipo) select a.id, x.parola, 'evita' from public.aree_operative a join (values ('down'), ('disservizi'), ('non funzionan'), ('cathie'), ('palantir')) as x(parola) on true where a.nome = 'Siti Web ed E-Commerce' on conflict do nothing;
insert into public.notizie_parole_area (area_id, parola, tipo) select a.id, x.parola, 'evita' from public.aree_operative a join (values ('cimici'), ('famiglie')) as x(parola) on true where a.nome = 'Software e Soluzioni Digitali' on conflict do nothing;
insert into public.notizie_parole_area (area_id, parola, tipo) select a.id, x.parola, 'evita' from public.aree_operative a join (values ('digitale terrestre'), ('streaming'), ('avvocato')) as x(parola) on true where a.nome = 'Strategia ed Analisi' on conflict do nothing;
delete from public.notizie_parole_area where tipo = 'serve' and parola in ('pmi', 'imprese') and area_id = (select id from public.aree_operative where nome = 'Strategia ed Analisi');

-- controllo
select
  (select count(*) from public.notizie_parole_area where tipo = 'serve') as parole_serve,
  (select count(*) from public.notizie_parole_area where tipo = 'evita') as parole_evita;
