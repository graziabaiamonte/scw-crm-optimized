-- BLOCCO 143 — I REPORT MENSILI DI ELENA KOLT E NOICOMPRIAMOMETALLI VISIBILI (23/11/2026)
--
-- I «Report mensile» di questi due contratti sono nati senza persone e
-- senza figure: così li vede solo la Proprietà, non le operative.
-- Si danno a Diletta e Kristal con le figure degli altri progetti dello
-- stesso preventivo (grafica, marketing, sviluppo). Solo i report non
-- ancora chiusi e ancora senza persone. Niente altro cambia.
-- Scritto senza $$ e senza ; dentro i testi.

update public.progetti set assegnati_a = array['diletta','kristal'], assegnati_nomi = array['Diletta','Kristal'], specializzazioni = array['grafica','marketing','sviluppo'], aggiornato_at = now() where servizio_codice = 'REPORT' and preventivo_id in ('55c6738d-7435-4e66-bb7a-af431f6ff220', '672eb63e-151d-4a9d-add5-8b2548453592') and stato <> 'completato' and coalesce(array_length(assegnati_a, 1), 0) = 0;

-- noicompriamometalli.it: il report di DICEMBRE, che mancava (il contratto
-- arriva a fine dicembre). Uguale a quello di novembre, già con le persone.
insert into public.progetti (id, titolo, azienda_id, cliente_nome, capability, scadenza, stato, specializzazioni, preventivo_id, servizio_codice, mese, numero_giro, giri_totali, giro_di_avvio, apre_il, fatto, creato_da_nome, creato_at, aggiornato_at, assegnati_a, assegnati_nomi, avvio_deciso) values ('25eac417-0232-4539-9f6f-67fbabc27d78', 'Report mensile', 'e9e0c5fb-4e97-4ebe-a0d4-f65ff0fdda90', 'noicompriamometalli.it', 'marketing', '2027-01-05T17:00:00+00:00', 'da_fare', array['grafica','marketing','sviluppo'], '672eb63e-151d-4a9d-add5-8b2548453592', 'REPORT', '2026-12', 3, 3, false, '2026-11-30T23:00:00+00:00', false, 'CRM (report)', now(), now(), array['diletta','kristal'], array['Diletta','Kristal'], false) on conflict (id) do nothing;
insert into public.progetto_sezioni (id, progetto_id, nome, bloccante, ordine) values ('79e326b3-448e-4487-bd00-a6a89e092319', '25eac417-0232-4539-9f6f-67fbabc27d78', 'Report del mese', false, 0) on conflict (id) do nothing;
insert into public.progetto_step (id, sezione_id, testo, ordine, fatto, riga_piano_id, saltato, non_previsto) values ('ce66da45-1b26-42ef-b156-b08ae459eb69', '79e326b3-448e-4487-bd00-a6a89e092319', 'Fare i report del mese (tutti i servizi)', 0, false, 'report-di:mese', false, false) on conflict (id) do nothing;
-- i due report di prima ora sono «1 di 3» e «2 di 3»
update public.progetti set giri_totali = 3, aggiornato_at = now() where servizio_codice = 'REPORT' and preventivo_id = '672eb63e-151d-4a9d-add5-8b2548453592' and giri_totali = 2;

-- controllo: Elena Kolt 14 report, noicompriamometalli.it 3, tutti con Diletta e Kristal
select cliente_nome, count(*) as report, count(*) filter (where coalesce(array_length(assegnati_a, 1), 0) = 2) as con_persone from public.progetti where servizio_codice = 'REPORT' and preventivo_id in ('55c6738d-7435-4e66-bb7a-af431f6ff220', '672eb63e-151d-4a9d-add5-8b2548453592') group by cliente_nome;
