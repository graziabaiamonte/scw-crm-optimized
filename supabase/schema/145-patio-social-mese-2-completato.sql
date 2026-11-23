-- BLOCCO 145 — IL PATIO, GESTIONE SOCIAL META STAGE 1, MESE 2: COMPLETATO (23/11/2026)
--
-- Tutti e 7 gli step sono spuntati (ultima modifica 04/11), ma il progetto
-- era rimasto «da fare». Si segna completato, con la data dell ultima
-- spunta. Solo questo progetto, solo se è ancora da fare e se TUTTI i suoi
-- step sono fatti. Gli step non si toccano.
-- Scritto senza $$ e senza ; dentro i testi.

update public.progetti set stato = 'completato', fatto = true, completato_at = '2026-11-04T14:05:00+00:00', aggiornato_at = now() where id = 'dbb473f8-72cb-4f8d-bf8a-a39c9507c8aa' and stato = 'da_fare' and not exists (select 1 from public.progetto_sezioni z join public.progetto_step t on t.sezione_id = z.id where z.progetto_id = 'dbb473f8-72cb-4f8d-bf8a-a39c9507c8aa' and t.fatto = false and t.non_previsto = false);

-- controllo: deve uscire completato
select cliente_nome, numero_giro, stato, completato_at from public.progetti where id = 'dbb473f8-72cb-4f8d-bf8a-a39c9507c8aa';
