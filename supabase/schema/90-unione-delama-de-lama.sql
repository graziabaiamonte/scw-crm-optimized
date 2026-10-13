-- BLOCCO 90 — UNIONE DI «delama» IN «De Lama Spa» (13/10/2026)
--
-- Richiesta dell'utente: tenere solo De Lama Spa e portarci i dati
-- dell'altra. Controllato prima (sola lettura):
--  · nessuna cartella SharePoint per nessuna delle due, nessun preventivo,
--    progetto, PED, compito, opportunità, password o documento;
--  · legati a «delama» solo la persona Galamozzi e l'appuntamento
--    «Chiamare Delama chiedere di Galamozzi» (01/09, da fare);
--  · «delama» ha telefono e email che su De Lama Spa mancano.
-- Fa le stesse cose del pulsante «Unisci con un'altra azienda»: sposta,
-- riempie i vuoti, ARCHIVIA delama (non la cancella), scrive nel diario.
--
-- Da lanciare DOPO il blocco 89 (colonne unita_in e archiviata_at).
-- Scritto senza $$ e senza ; dentro i testi.

-- 1. i dati che mancano a De Lama Spa (solo se vuoti)
update public.aziende set telefono = '0382 559501'
where id = '02b6f9bb-c643-4f96-a8a4-7266c22a43c6' and (telefono is null or telefono = '');

update public.aziende set email = 'info@delama.it'
where id = '02b6f9bb-c643-4f96-a8a4-7266c22a43c6' and (email is null or email = '');

-- 2. la persona Galamozzi passa a De Lama Spa
update public.contatti set azienda_id = '02b6f9bb-c643-4f96-a8a4-7266c22a43c6', azienda_nome = 'De Lama Spa'
where azienda_id = '5b81fa33-405f-4bdd-8fb0-26660ed4bccd';

-- 3. l'appuntamento passa a De Lama Spa
update public.eventi set azienda_id = '02b6f9bb-c643-4f96-a8a4-7266c22a43c6', azienda_nome = 'De Lama Spa'
where azienda_id = '5b81fa33-405f-4bdd-8fb0-26660ed4bccd';

update public.eventi set collegato_id = '02b6f9bb-c643-4f96-a8a4-7266c22a43c6', collegato_nome = 'De Lama Spa'
where collegato_tipo = 'azienda' and collegato_id = '5b81fa33-405f-4bdd-8fb0-26660ed4bccd';

-- 4. delama resta ARCHIVIATA, unita in De Lama Spa
update public.aziende set unita_in = '02b6f9bb-c643-4f96-a8a4-7266c22a43c6', archiviata_at = now()
where id = '5b81fa33-405f-4bdd-8fb0-26660ed4bccd' and unita_in is null;

-- 5. il diario
-- (il codice del diario è un uuid: se ne fa uno nuovo, una volta sola)
insert into public.modifiche (id, tipo, riferimento_id, titolo, cliente, cosa, da, a, chi_nome, creato_at)
select gen_random_uuid(), 'azienda', '02b6f9bb-c643-4f96-a8a4-7266c22a43c6', 'De Lama Spa', 'De Lama Spa', 'unione', 'delama', 'De Lama Spa', 'Proprietà (blocco 90)', now()
where not exists (
  select 1 from public.modifiche
  where cosa = 'unione' and da = 'delama' and riferimento_id = '02b6f9bb-c643-4f96-a8a4-7266c22a43c6'
);

-- controllo: delama archiviata, De Lama Spa con telefono e email, niente più legato a delama
select
  (select unita_in is not null from public.aziende where id = '5b81fa33-405f-4bdd-8fb0-26660ed4bccd') as delama_archiviata,
  (select telefono || ' / ' || email from public.aziende where id = '02b6f9bb-c643-4f96-a8a4-7266c22a43c6') as de_lama_recapiti,
  (select count(*) from public.contatti where azienda_id = '5b81fa33-405f-4bdd-8fb0-26660ed4bccd')
  + (select count(*) from public.eventi where azienda_id = '5b81fa33-405f-4bdd-8fb0-26660ed4bccd' or collegato_id = '5b81fa33-405f-4bdd-8fb0-26660ed4bccd') as ancora_su_delama;
