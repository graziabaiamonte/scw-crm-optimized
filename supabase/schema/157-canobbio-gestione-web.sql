-- BLOCCO 157 — CANOBBIO: «GESTIONE WEB» DA DICEMBRE (04/12/2026)
--
-- Richiesta dell utente: nel preventivo accettato di CANOBBIO TEXTILE
-- ENGINEERING mancava la gestione del sito. Si aggiunge la voce «Gestione
-- Web» (SWGWCS2, canone mensile, 90 euro come a catalogo) col periodo «Dal»
-- 01/12/2026: i mesi passati non si contano, i giri vanno da dicembre 2026
-- a maggio 2027 (6 giri). Le date del contratto non cambiano.
--
-- Dopo averlo lanciato: Ctrl+F5, aprire il preventivo di Canobbio e premere
-- «Salva modifiche»: i 6 giri nascono nella sveglia.
-- Scritto senza $$ e senza ; dentro i testi.

insert into public.preventivo_righe
  (preventivo_id, id, codice, ordine, nome, ricorrenza, prezzo_netto, quantita, descrizione, periodo)
values
  ('2c5e1b72-49c7-4c69-969f-33b548e7fb91', '8232adc473c8e51c67af5234e705c3d2', 'SWGWCS2', 6, 'Gestione Web', 'mensile', 90.00, 1,
   'Abbonamento a canone mensile Presa in carico e passaggi di consegna, Back up, Aggiornamenti necessari, Ottimizzazione seo on site e off site base, Check e configurazione strutture Verifica https',
   '{"inizio": "2026-12-01"}'::jsonb);

-- il timbro: i browser aperti prendono la copia nuova del preventivo
update public.preventivi set aggiornato_at = now()
where id = '2c5e1b72-49c7-4c69-969f-33b548e7fb91';

-- controllo: devono uscire 7 righe, l ultima «Gestione Web» con inizio 2026-12-01
select ordine, codice, nome, ricorrenza, prezzo_netto, periodo
from public.preventivo_righe
where preventivo_id = '2c5e1b72-49c7-4c69-969f-33b548e7fb91'
order by ordine;
