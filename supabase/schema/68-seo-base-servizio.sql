-- BLOCCO 68 — IL SERVIZIO «OTTIMIZZAZIONE SEO BASE» (03/10/2026)
--
-- Richiesta dell'utente: ogni sito venduto a canone mensile (categoria
-- «Sito web Canone»: Sito Vetrina 1-2-3, E-commerce 1-2-3, Landing Page 1)
-- comprende ogni mese un giro di SEO base. Questo è il servizio che quei
-- giri copiano: RITIRATO dal catalogo (non si vende da solo, prezzo 0),
-- ricorrente mensile, con una check-list corta di un mese.
-- Da lanciare PRIMA del blocco 69 e prima di pubblicare il codice.
-- Scritto senza $$ e senza ; dentro i testi.

insert into public.servizi (id, codice, nome, categoria, ricorrenza, descrizione, prezzo_netto, custom, gruppo_id, ricorrente_mensile, sotto_task, checklist_avvio, checklist_chiusura, campagna, ritirato, ritirato_il) values ('SWSEOBASE', 'SWSEOBASE', 'Ottimizzazione SEO base', 'MARKETING', 'mensile', 'Ottimizzazione SEO di base compresa ogni mese nei siti a canone: controllo di Search Console, titoli e meta description, velocità e link, nota del mese al cliente.', 0, false, '81e53c32-8082-4cc5-99f0-626b50a53af7', true, '{}', '{}', '{}', false, true, now()) on conflict (id) do nothing;

insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWSEOBASE§mese', 'SWSEOBASE', 'SEO base del mese', false, 0) on conflict (id) do nothing;

insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWSEOBASE§mese§1', 'SWSEOBASE§mese', 'Controllo Search Console: errori e pagine indicizzate', 0) on conflict (id) do nothing;
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWSEOBASE§mese§2', 'SWSEOBASE§mese', 'Titoli e meta description delle pagine nuove o modificate', 1) on conflict (id) do nothing;
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWSEOBASE§mese§3', 'SWSEOBASE§mese', 'Controllo velocità e link non funzionanti', 2) on conflict (id) do nothing;
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWSEOBASE§mese§4', 'SWSEOBASE§mese', 'Nota del mese al cliente', 3) on conflict (id) do nothing;

-- chi lo lavora: le stesse figure dell'Ottimizzazione Seo venduta a parte
insert into public.servizio_specializzazioni (servizio_id, specializzazione_id) values ('SWSEOBASE', 'marketing') on conflict do nothing;
insert into public.servizio_specializzazioni (servizio_id, specializzazione_id) values ('SWSEOBASE', 'sviluppo') on conflict do nothing;

-- controllo: 1 servizio, 1 sezione, 4 step, 2 figure
select (select count(*) from public.servizi where id = 'SWSEOBASE') as servizio,
       (select count(*) from public.servizio_sezioni where servizio_id = 'SWSEOBASE') as sezioni,
       (select count(*) from public.servizio_step where sezione_id = 'SWSEOBASE§mese') as step,
       (select count(*) from public.servizio_specializzazioni where servizio_id = 'SWSEOBASE') as figure;
