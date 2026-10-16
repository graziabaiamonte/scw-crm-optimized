-- BLOCCO 92 — I GIRI IN PIÙ DI ELENA KOLT VISIBILI IN SVEGLIA (16/10/2026)
--
-- I due giri di gennaio 2027 (Gestione Social Meta Stage 2 e Ottimizzazione
-- Seo Stage 1, 3 di 3) sono nati con le regole dei REPORT: «si vede dal
-- 1° gennaio, consegna entro il 5 febbraio». Così erano nascosti dalla
-- sveglia. Errore corretto nel codice (commit di oggi). Qui si tolgono
-- apertura e consegna: come gli altri giri, la data la decide chi lavora.
-- Con aggiornato_at = now(): senza, un browser aperto rimanderebbe su la
-- sua copia vecchia.
--
-- Si può lanciare prima o dopo il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

update public.progetti
set apre_il = null, scadenza = null, aggiornato_at = now()
where id in ('6bc1ac02-8877-4cbd-895a-08b9bfde2ff9', 'c334ac94-1aa3-4368-a94b-b39b5b621b18')
  and numero_giro = 3;

-- controllo: devono essere 2 righe, senza apertura né consegna
select servizio_codice, numero_giro, giri_totali, mese, apre_il, scadenza
from public.progetti
where id in ('6bc1ac02-8877-4cbd-895a-08b9bfde2ff9', 'c334ac94-1aa3-4368-a94b-b39b5b621b18');
