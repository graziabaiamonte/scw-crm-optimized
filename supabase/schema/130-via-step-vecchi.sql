-- BLOCCO 130 — VIA GLI STEP VECCHI DA SITO, E-COMMERCE E BRAND IDENTITY (10/11/2026)
--
-- Richiesta dell utente: i 15 step di prima (rimasti in fondo col blocco 128)
-- non servono a nessun cliente. Sito Vetrina Stage 2, E-commerce una tantum
-- Stage 1 e Brand Identity Stage 4 restano con i soli step nuovi.
-- Solo il CATALOGO: nei progetti gli step vecchi vanno via con «Aggiorna»
-- (Super Admin › Step dei preventivi), tranne quelli già lavorati.
-- Scritto senza $$ e senza ; dentro i testi.

delete from public.servizio_sezioni where servizio_id in ('SWSITUS2', 'SWECOUS1', 'SWBIDS4');
-- SWSITUS2
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWSITUS2§avvio', 'SWSITUS2', 'Check-list di AVVIO', true, 0);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWSITUS2§avvio§0', 'SWSITUS2§avvio', 'Brief col cliente', 0), ('SWSITUS2§avvio§1', 'SWSITUS2§avvio', 'Accessi hosting/dominio', 1), ('SWSITUS2§avvio§2', 'SWSITUS2§avvio', 'Verifica sicurezza https', 2), ('SWSITUS2§avvio§3', 'SWSITUS2§avvio', 'Installazione piattaforma sito', 3);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWSITUS2§lavorazione', 'SWSITUS2', 'Lavorazione', false, 1);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWSITUS2§lavorazione§0', 'SWSITUS2§lavorazione', 'Creazione struttura', 0), ('SWSITUS2§lavorazione§1', 'SWSITUS2§lavorazione', 'Ricezione e inserimento testi', 1), ('SWSITUS2§lavorazione§2', 'SWSITUS2§lavorazione', 'Ricezione e inserimento immagini e loghi', 2), ('SWSITUS2§lavorazione§3', 'SWSITUS2§lavorazione', 'Ottimizzazione mobile e velocità', 3), ('SWSITUS2§lavorazione§4', 'SWSITUS2§lavorazione', 'Messa online', 4);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWSITUS2§chiusura', 'SWSITUS2', 'Check-list di CHIUSURA', false, 2);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWSITUS2§chiusura§0', 'SWSITUS2§chiusura', 'Test su desktop e mobile superati', 0), ('SWSITUS2§chiusura§1', 'SWSITUS2§chiusura', 'Moduli di contatto provati (e-mail in arrivo)', 1), ('SWSITUS2§chiusura§2', 'SWSITUS2§chiusura', 'Backup fatto', 2);
-- SWECOUS1
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWECOUS1§avvio', 'SWECOUS1', 'Check-list di AVVIO', true, 0);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWECOUS1§avvio§0', 'SWECOUS1§avvio', 'Brief col cliente', 0), ('SWECOUS1§avvio§1', 'SWECOUS1§avvio', 'Accessi hosting/dominio', 1), ('SWECOUS1§avvio§2', 'SWECOUS1§avvio', 'Verifica sicurezza https', 2), ('SWECOUS1§avvio§3', 'SWECOUS1§avvio', 'Installazione piattaforma e-commerce', 3);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWECOUS1§lavorazione', 'SWECOUS1', 'Lavorazione', false, 1);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWECOUS1§lavorazione§0', 'SWECOUS1§lavorazione', 'Creazione dell’e-commerce', 0), ('SWECOUS1§lavorazione§1', 'SWECOUS1§lavorazione', 'Raccolta materiali col cliente (info e immagini)', 1), ('SWECOUS1§lavorazione§2', 'SWECOUS1§lavorazione', 'Caricamento prodotti (schede, prezzi, foto)', 2), ('SWECOUS1§lavorazione§3', 'SWECOUS1§lavorazione', 'Configurazione metodi di pagamento e spedizione', 3), ('SWECOUS1§lavorazione§4', 'SWECOUS1§lavorazione', 'Impostazione IVA, resi e documenti legali', 4), ('SWECOUS1§lavorazione§5', 'SWECOUS1§lavorazione', 'Messa online', 5);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWECOUS1§chiusura', 'SWECOUS1', 'Check-list di CHIUSURA', false, 2);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWECOUS1§chiusura§0', 'SWECOUS1§chiusura', 'Ordine di prova completato (pagamento ed e-mail)', 0), ('SWECOUS1§chiusura§1', 'SWECOUS1§chiusura', 'Test su desktop e mobile superati', 1), ('SWECOUS1§chiusura§2', 'SWECOUS1§chiusura', 'Backup fatto', 2);
-- SWBIDS4
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWBIDS4§avvio', 'SWBIDS4', 'Check-list di AVVIO', true, 0);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWBIDS4§avvio§0', 'SWBIDS4§avvio', 'Brief e valori del brand raccolti', 0), ('SWBIDS4§avvio§1', 'SWBIDS4§avvio', 'Riferimenti ed esempi graditi al cliente ricevuti', 1);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWBIDS4§lavorazione', 'SWBIDS4', 'Lavorazione', false, 1);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWBIDS4§lavorazione§0', 'SWBIDS4§lavorazione', 'Definizione identità e tov', 0), ('SWBIDS4§lavorazione§1', 'SWBIDS4§lavorazione', 'Palette colori e font', 1), ('SWBIDS4§lavorazione§2', 'SWBIDS4§lavorazione', 'Proposte logo', 2), ('SWBIDS4§lavorazione§3', 'SWBIDS4§lavorazione', 'Proposte grafiche', 3), ('SWBIDS4§lavorazione§4', 'SWBIDS4§lavorazione', 'Manuale del brand definitivo', 4);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWBIDS4§chiusura', 'SWBIDS4', 'Check-list di CHIUSURA', false, 2);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWBIDS4§chiusura§0', 'SWBIDS4§chiusura', 'Identity approvata dal cliente', 0), ('SWBIDS4§chiusura§1', 'SWBIDS4§chiusura', 'File consegnati (vettoriale, PNG, versioni b/n)', 1);

-- il timbro: i CRM aperti rileggono questi prodotti
update public.servizi set aggiornato_at = now() where codice in ('SWSITUS2', 'SWECOUS1', 'SWBIDS4');

-- controllo: SWBIDS4 3 sezioni 9 step, SWECOUS1 3 sezioni 13 step, SWSITUS2 3 sezioni 12 step
select s.codice, count(distinct z.id) as sezioni, count(t.id) as step from public.servizi s left join public.servizio_sezioni z on z.servizio_id = s.id left join public.servizio_step t on t.sezione_id = z.id where s.codice in ('SWSITUS2', 'SWECOUS1', 'SWBIDS4') group by s.codice order by s.codice;
