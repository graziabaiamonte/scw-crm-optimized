-- BLOCCO 77 — MG CAR TRUCK: SCADENZA AL 01/02/2027 (08/10/2026)
--
-- Decisione dell'utente: come per gli altri clienti, a dicembre va fatto il
-- lavoro di gennaio, quindi il contratto finisce il 01/02/2027 (non più
-- l'08/01/2027). Solo la data di fine dei suoi 3 contratti con durata.
-- I giri del mese in più (dicembre) li aggiunge poi «Allinea» dal CRM.
-- Scritto senza $$ e senza ; dentro i testi.

update public.preventivi
set contratto_fine = '2027-02-01 12:00:00+00', aggiornato_at = now()
where id in (
  '0c9a8b53-8b13-41a6-9321-0a21e072ef6b',
  'b0a69953-1160-41dd-83fc-83e0fe72da52',
  '59f44d82-9bf1-4a0b-a8c6-43487372daa8'
);

-- controllo: i 3 contratti di Mg Car Truck al 01/02/2027
select cliente, durata_mesi,
       to_char(contratto_inizio, 'DD/MM/YYYY') as dal,
       to_char(contratto_fine, 'DD/MM/YYYY') as al
from public.preventivi
where id in (
  '0c9a8b53-8b13-41a6-9321-0a21e072ef6b',
  'b0a69953-1160-41dd-83fc-83e0fe72da52',
  '59f44d82-9bf1-4a0b-a8c6-43487372daa8'
);
