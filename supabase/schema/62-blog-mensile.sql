-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 62 — LO SVILUPPO BLOG DIVENTA MENSILE (30/09/2026)
--
-- 1) In anagrafica «Sviluppo Blog Seo S1» e «S2» diventano mensili, con la
--    casella «Lavoro che si ripete ogni mese» accesa: dal prossimo
--    preventivo accettato nasce un giro per ogni mese venduto.
-- 2) Il blog di CANOBBIO TEXTILE ENGINEERING (preventivo accettato il
--    28/09, 12 mesi) era nato come progetto unico. Controllato il 30/09: mai
--    toccato (nessuno step fatto, niente minuti, date, piani, appuntamenti o
--    compiti collegati). Diventa il giro 1 di 12 e si creano i giri 2-12,
--    ognuno con le sue sezioni e i suoi step NUOVI, come fa il CRM quando
--    si accetta un preventivo.
-- Nessuna riga viene cancellata. Da lanciare UNA VOLTA SOLA.
-- ═══════════════════════════════════════════════════════════════════════

-- 1) l'anagrafica dei due prodotti
update public.servizi set ricorrenza = 'mensile', ricorrente_mensile = true where codice in ('SWBSFAS1', 'SWBSFAS2');

-- 2a) il progetto che c'è diventa il giro 1 di 12
update public.progetti set numero_giro = 1, giri_totali = 12, aggiornato_at = now() where id = 'ce0e07e4-7575-4eee-b74d-e4c2b449ccce' and numero_giro is null;

-- 2b) i giri dal 2 al 12, copiati dal giro 1 (solo se non esistono già)
insert into public.progetti (id, titolo, azienda_id, cliente_nome, capability, priorita, scadenza, link, note, stato, gruppo_id, gruppo_nome, specializzazioni, preventivo_id, servizio_codice, quantita, numero_pezzo, pezzi_totali, ore_budget, completato_at, mese, numero_giro, giri_totali, giro_di_avvio, apre_il, scadenza_invio, scadenza_ok, scadenza_piano, fatto, creato_da_id, creato_da_nome, creato_at, aggiornato_at, assegnati_a, assegnati_nomi, campagna, sblocca_dopo_id, avvio_deciso) select gen_random_uuid()::text, p.titolo, p.azienda_id, p.cliente_nome, p.capability, p.priorita, p.scadenza, p.link, p.note, 'da_fare', p.gruppo_id, p.gruppo_nome, p.specializzazioni, p.preventivo_id, p.servizio_codice, p.quantita, p.numero_pezzo, p.pezzi_totali, p.ore_budget, null, null, g, 12, false, null, null, null, null, false, p.creato_da_id, p.creato_da_nome, p.creato_at + g * interval '15 milliseconds', now(), p.assegnati_a, p.assegnati_nomi, p.campagna, null, false from public.progetti p cross join generate_series(2, 12) g where p.id = 'ce0e07e4-7575-4eee-b74d-e4c2b449ccce' and not exists (select 1 from public.progetti x where x.preventivo_id = p.preventivo_id and x.servizio_codice = 'SWBSFAS1' and x.numero_giro = g);

-- 2c) a ogni giro nuovo, le sezioni del giro 1 (id nuovi)
insert into public.progetto_sezioni (id, progetto_id, nome, bloccante, ordine) select gen_random_uuid()::text, np.id, s.nome, s.bloccante, s.ordine from public.progetti np join public.progetto_sezioni s on s.progetto_id = 'ce0e07e4-7575-4eee-b74d-e4c2b449ccce' where np.preventivo_id = '2c5e1b72-49c7-4c69-969f-33b548e7fb91' and np.servizio_codice = 'SWBSFAS1' and np.numero_giro between 2 and 12 and not exists (select 1 from public.progetto_sezioni y where y.progetto_id = np.id);

-- 2d) dentro ogni sezione nuova, gli step del giro 1, tutti da fare (id nuovi)
insert into public.progetto_step (id, sezione_id, testo, ordine, fatto) select gen_random_uuid()::text, ns.id, st.testo, st.ordine, false from public.progetti np join public.progetto_sezioni ns on ns.progetto_id = np.id join public.progetto_sezioni os on os.progetto_id = 'ce0e07e4-7575-4eee-b74d-e4c2b449ccce' and os.ordine = ns.ordine join public.progetto_step st on st.sezione_id = os.id where np.preventivo_id = '2c5e1b72-49c7-4c69-969f-33b548e7fb91' and np.servizio_codice = 'SWBSFAS1' and np.numero_giro between 2 and 12 and not exists (select 1 from public.progetto_step z where z.sezione_id = ns.id);

-- controllo: devono uscire 12 giri, ognuno con 3 sezioni e 10 step
select p.numero_giro, p.giri_totali, count(distinct s.id) as sezioni, count(st.id) as step from public.progetti p left join public.progetto_sezioni s on s.progetto_id = p.id left join public.progetto_step st on st.sezione_id = s.id where p.preventivo_id = '2c5e1b72-49c7-4c69-969f-33b548e7fb91' and p.servizio_codice = 'SWBSFAS1' group by p.numero_giro, p.giri_totali order by p.numero_giro;
