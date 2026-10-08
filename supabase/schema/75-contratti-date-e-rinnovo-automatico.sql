-- BLOCCO 75 — IL CONTRATTO SCRITTO E IL RINNOVO AUTOMATICO (08/10/2026)
--
-- Dopo il blocco 74 l'utente ha dato le date VERE dei contratti in corso, e
-- due regole nuove:
--   · la fine è quella scritta sul contratto (spesso 13 mesi dopo l'inizio),
--     non «accettazione + durata»;
--   · TUTTI i clienti hanno il RINNOVO AUTOMATICO (12 mesi, Orital 24) se
--     non danno disdetta entro 90 giorni prima della scadenza; al rinnovo
--     ripartono lavori e step.
--
-- Quattro colonne nuove sul preventivo:
--   · contratto_inizio, contratto_fine — il primo periodo come sul contratto
--   · rinnovo_auto_mesi — di quanti mesi si rinnova da solo (vuoto = no)
--   · disdetta_at — quando il cliente ha dato disdetta
--
-- Poi le date: prima per tutti i contratti accettati con una durata
-- (inizio = accettazione, fine = accettazione + durata, rinnovo 12), poi
-- quelle dettate dall'utente l'08/10. Il doppione di WallBang (6 mesi, del
-- 20/09) resta fuori: si cancella dal CRM.
--
-- I GIRI NON SI TOCCANO QUI: si allineano dal CRM (Super Admin › Contratti
-- › «Allinea tutti»), che aggiunge quelli che mancano e toglie solo quelli
-- mai toccati — così le cancellazioni arrivano a tutti i browser.
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.preventivi
  add column if not exists contratto_inizio timestamptz;

alter table public.preventivi
  add column if not exists contratto_fine timestamptz;

alter table public.preventivi
  add column if not exists rinnovo_auto_mesi integer;

alter table public.preventivi
  add column if not exists disdetta_at timestamptz;

-- tutti i contratti accettati con una durata: le date di regola
update public.preventivi
set contratto_inizio = accettato_at,
    contratto_fine = accettato_at + make_interval(months => durata_mesi),
    rinnovo_auto_mesi = 12,
    aggiornato_at = now()
where stato = 'accettato'
  and durata_mesi is not null
  and accettato_at is not null
  and contratto_fine is null
  and id <> 'b60193d7-dc7d-46be-8031-322dfa763a47';

-- le date vere dettate dall'utente (08/10/2026)
update public.preventivi set contratto_inizio = '2026-02-03 12:00:00+00', contratto_fine = '2027-03-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = 'ed648ac6-8011-40b1-abe3-c9c40fe9949a';
update public.preventivi set contratto_inizio = '2026-06-01 12:00:00+00', contratto_fine = '2027-07-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '2c5e1b72-49c7-4c69-969f-33b548e7fb91';
update public.preventivi set contratto_inizio = '2026-08-01 12:00:00+00', contratto_fine = '2027-09-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '346810c7-db01-4379-827c-c9d3aa5896d4';
update public.preventivi set contratto_inizio = '2026-01-01 12:00:00+00', contratto_fine = '2027-02-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '170cd746-a599-4b56-b01f-879d5c129bb9';
update public.preventivi set contratto_inizio = '2026-01-01 12:00:00+00', contratto_fine = '2027-02-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '6da0faf3-c42f-46d3-b82e-5cda2a4fb3b3';
update public.preventivi set contratto_inizio = '2026-09-01 12:00:00+00', contratto_fine = '2027-10-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '7642bc8d-0fb3-411c-aff5-8fffd640e128';
update public.preventivi set contratto_inizio = '2025-10-14 12:00:00+00', contratto_fine = '2027-11-01 12:00:00+00', rinnovo_auto_mesi = 24, aggiornato_at = now() where id = 'cbcb6dab-f5b5-49c3-b5eb-fa57d189a7ae';
update public.preventivi set contratto_inizio = '2026-06-01 12:00:00+00', contratto_fine = '2027-07-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '273daf13-c68d-44aa-ab73-0d7d259adbdf';
update public.preventivi set contratto_inizio = '2026-10-03 12:00:00+00', contratto_fine = '2027-11-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '2eb5cdd3-301c-4033-bbd5-5550b657e436';
update public.preventivi set contratto_inizio = '2026-01-08 12:00:00+00', contratto_fine = '2027-01-08 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '0c9a8b53-8b13-41a6-9321-0a21e072ef6b';
update public.preventivi set contratto_inizio = '2026-01-08 12:00:00+00', contratto_fine = '2027-01-08 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = 'b0a69953-1160-41dd-83fc-83e0fe72da52';
update public.preventivi set contratto_inizio = '2026-01-08 12:00:00+00', contratto_fine = '2027-01-08 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '59f44d82-9bf1-4a0b-a8c6-43487372daa8';
update public.preventivi set contratto_inizio = '2025-12-01 12:00:00+00', contratto_fine = '2027-01-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '8bc1cf0f-293e-44bf-97e9-fe90743d5655';
update public.preventivi set contratto_inizio = '2026-01-01 12:00:00+00', contratto_fine = '2027-02-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '41a4b5fa-a464-4e7d-b505-cb6147181885';
update public.preventivi set contratto_inizio = '2026-07-03 12:00:00+00', contratto_fine = '2027-08-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '0ffea57e-29e0-40e2-a97d-ce00daef679d';
update public.preventivi set contratto_inizio = '2026-04-01 12:00:00+00', contratto_fine = '2027-03-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '319bd89f-29bd-4b0e-8233-b4d250d6fc84';
update public.preventivi set contratto_inizio = '2026-05-01 12:00:00+00', contratto_fine = '2027-06-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = 'b25177c1-7736-4186-bce8-766e014b5d0f';
update public.preventivi set contratto_inizio = '2026-05-11 12:00:00+00', contratto_fine = '2027-06-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = '55537588-1354-46d6-aee9-64fd75819afe';
update public.preventivi set contratto_inizio = '2026-10-01 12:00:00+00', contratto_fine = '2027-05-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = 'ddec8955-494e-49e0-ae3e-6b8fb09287fd';
update public.preventivi set contratto_inizio = '2026-09-01 12:00:00+00', contratto_fine = '2026-12-01 12:00:00+00', rinnovo_auto_mesi = 12, aggiornato_at = now() where id = 'fa1bd0f2-3cd8-4f7d-ac51-48322b1b3687';
update public.preventivi set contratto_fine = '2027-01-01 12:00:00+00', aggiornato_at = now() where id = '9614f239-1bb1-4d58-97a8-c05916f11651';
update public.preventivi set contratto_fine = '2027-01-01 12:00:00+00', aggiornato_at = now() where id = '55c6738d-7435-4e66-bb7a-af431f6ff220';
update public.preventivi set contratto_fine = '2027-01-01 12:00:00+00', aggiornato_at = now() where id = '672eb63e-151d-4a9d-add5-8b2548453592';

-- controllo: un contratto per riga, ordinati per scadenza
select cliente, durata_mesi,
       to_char(contratto_inizio, 'DD/MM/YYYY') as dal,
       to_char(contratto_fine, 'DD/MM/YYYY') as al,
       rinnovo_auto_mesi as rinnovo
from public.preventivi
where contratto_fine is not null
order by contratto_fine, cliente;
