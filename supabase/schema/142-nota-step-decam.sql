-- BLOCCO 142 — LA PRIMA NOTA SU UNO STEP: DECAM, PREVENTIVO N. 126 (20/11/2026)
--
-- Preventivo n. 126 di Decam (Creazione pagina prodotto e form di contatto),
-- step «sviluppare la pagina dedicata». Solo questo preventivo, solo la
-- colonna delle note. Non scrive se una nota c è già.
-- Scritto senza $$ e senza ; dentro i testi.

update public.preventivi set note_step = jsonb_build_object('SWINSPRODS1', jsonb_build_object('step::sviluppare la pagina dedicata', jsonb_build_object('testo', 'Al posto di Acquistare con un click, dal momento in cui il cliente clicca, fare un contatto diretto all'' azienda ed inserire anche il pulsante chiama / contatta su whatsapp. per ogni prodotto messaggio personalizzato in modo che l'' azienda capisca di che prodotto si tratti.', 'at', to_jsonb(now()), 'daNome', 'Simone'))), aggiornato_at = now() where id = 'c4311442-e988-4308-bf0a-16d2430a47f1' and note_step is null;

-- controllo: deve uscire 1 riga con la nota
select cliente, note_step from public.preventivi where id = 'c4311442-e988-4308-bf0a-16d2430a47f1';
