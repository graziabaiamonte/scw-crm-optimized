-- 57 · RECUPERO DELLE MODIFICHE PERSE (25/09/2026)
--
-- Il 24/09 sono arrivate due colonne nuove (timbro e durata). Ogni browser,
-- alla prima apertura dopo l'aggiornamento, non riconosceva più la sua
-- ricevuta e ha rimandato su la sua copia vecchia, coprendo le modifiche
-- fatte nel frattempo da altri computer. Qui si rimettono quelle che il
-- diario delle modifiche ha registrato e che sul database non ci sono più.
--
-- Il timbro si mette ad adesso: così, con il codice nuovo, nessuna copia
-- vecchia rimasta in un browser può più ricoprirle.
--
-- Solo date e descrizioni: il diario non registra le spunte «fatto».

-- COMPITI di Simone: descrizioni
update public.compiti set note = 'Offerta preparata. Tel x prendere appuntamento e portarla. passo domani pausa pranzo x portarlo.', aggiornato_at = now() where id = 'b479a8fe-da6e-49e9-aa1a-286992bd0571';
update public.compiti set note = 'vedere mail che vi ho inviato venerdì per capire di cosa stiamo parlando x la Pubblica Amministrazione. partita!', aggiornato_at = now() where id = 'f3e9e5d5-02aa-4335-b12a-b0710d29f8c2';
update public.compiti set note = 'inviata offerta. in attesa', aggiornato_at = now() where id = 'ea124787-0226-4ec9-a198-cac022bdd52b';

-- COMPITI di Simone: Sinergia (data e nota), Checkup del mercoledì, MAVALA
update public.compiti set entro_data = '2026-09-25', note = 'arrivato ok', aggiornato_at = now() where id = '1f1bead6-5961-472a-8c09-7cb46d52f87f';
update public.compiti set entro_data = '2026-09-25', aggiornato_at = now() where id = 'd42a1301-2654-4ed6-b938-1d0c82940cec';
update public.compiti set entro_data = '2026-09-25', aggiornato_at = now() where id = 'ffd9a2b3-8d11-4c26-8d16-9f2edcc88797';
update public.compiti set entro_data = '2026-09-25', aggiornato_at = now() where id = '5c09f131-bcf3-42de-bbf8-c36027922a96';

-- APPUNTAMENTI di Kristal: stesso orario, il giorno che aveva scelto lei
update public.eventi set quando = '2026-09-24T11:30:00+00:00', aggiornato_at = now() where id = '78e66442-274e-4366-830b-2dd662a4020c';
update public.eventi set quando = '2026-09-24T09:30:00+00:00', aggiornato_at = now() where id = '4ff5fb3b-b365-41f1-97cf-81ca68ecd13e';
update public.eventi set quando = '2026-09-28T08:00:00+00:00', aggiornato_at = now() where id = '9c0926e4-267a-419d-a01a-2990eef07e3f';

-- APPUNTAMENTO di Stefano
update public.eventi set quando = '2026-09-22T06:30:00+00:00', aggiornato_at = now() where id = 'a1674205-c1d5-4f83-a96f-ce0444f6906a';

-- La verifica la fa Claude leggendo il database: qui niente select.
