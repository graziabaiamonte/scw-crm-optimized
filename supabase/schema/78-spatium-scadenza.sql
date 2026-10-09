-- BLOCCO 78 — SPATIUM: SCADENZA NEL CRM AL 01/08/2027 (09/10/2026)
--
-- Decisione dell'utente: con Spatium il lavoro è partito il giorno di start
-- del contratto (non il mese prima, come con gli altri clienti), quindi il
-- loro ritmo è un mese avanti e l'ultimo piano è di giugno 2027. Per il CRM
-- il contratto finisce il 01/08/2027: da lì avvisi e rinnovo automatico, e
-- «Allinea» toglie il giro in più di luglio 2027 (intatto).
-- Solo la data di fine di questo contratto.
-- Scritto senza $$ e senza ; dentro i testi.

update public.preventivi
set contratto_fine = '2027-08-01 12:00:00+00', aggiornato_at = now()
where id = '346810c7-db01-4379-827c-c9d3aa5896d4';

-- controllo
select cliente, durata_mesi,
       to_char(contratto_inizio, 'DD/MM/YYYY') as dal,
       to_char(contratto_fine, 'DD/MM/YYYY') as al
from public.preventivi
where id = '346810c7-db01-4379-827c-c9d3aa5896d4';
