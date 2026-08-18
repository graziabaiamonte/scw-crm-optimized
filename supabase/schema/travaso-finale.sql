-- ═══════════════════════════════════════════════════════════════════
-- TRAVASO FINALE — blocchi 4 e 6 (progetti, notifiche, impostazioni,
-- progressivi). Fonte: crm-backup-2026-08-18.json. Rilanciabile.
-- ═══════════════════════════════════════════════════════════════════

-- il registro dei numeri tiene anche QUALE numero ha ogni scheda
alter table public.progressivi add column if not exists numeri jsonb;

-- ── PROGETTI (1) ──
insert into public.progetti (id, titolo, azienda_id, cliente_nome, capability, priorita, scadenza, link, note, stato, gruppo_id, gruppo_nome, specializzazioni, preventivo_id, servizio_codice, quantita, numero_pezzo, pezzi_totali, ore_budget, completato_at, mese, numero_giro, giri_totali, giro_di_avvio, apre_il, scadenza_invio, scadenza_ok, scadenza_piano, fatto, creato_da_id, creato_da_nome, creato_at) values ('a536778a-f0fd-4e91-b417-f5f9afbd5d52', 'Gestione web Unatantum', '9650e20e-fd69-4f42-b991-5a6ec8db787d', 'test2', 'sviluppo', 'media', '2026-08-10T09:00', null, null, 'da_fare', null, null, '{}', null, null, null, null, null, null, null, null, null, null, false, null, null, null, null, false, null, null, '2026-08-10T08:34:24.947Z') on conflict (id) do nothing;

-- ── NOTIFICHE (5) ──
insert into public.notifiche (id, tipo, testo, da_nome, per_ids, letto_da, gruppo_nome, href, creato_at) values ('afa8c678-8cdb-4daf-bd40-da3578fc2e05', 'contatto', 'Hai preso in carico Test di contatto 2', 'CEO', array['ceo'], '{}', null, '/contatti', '2026-08-13T15:04:15.227Z') on conflict (id) do nothing;
insert into public.notifiche (id, tipo, testo, da_nome, per_ids, letto_da, gruppo_nome, href, creato_at) values ('1b05d147-96d0-4393-8a85-65d59525e3d3', 'contatto', 'Hai preso in carico Test di contatto 2', 'CEO', array['ceo'], '{}', null, '/contatti', '2026-08-13T15:04:15.227Z') on conflict (id) do nothing;
insert into public.notifiche (id, tipo, testo, da_nome, per_ids, letto_da, gruppo_nome, href, creato_at) values ('3e2867a6-cb2c-482c-b0b4-2059d39114c0', 'contatto', 'Hai preso in carico Test di contatto 1', 'CEO', array['ceo'], '{}', null, '/contatti', '2026-08-13T15:04:05.756Z') on conflict (id) do nothing;
insert into public.notifiche (id, tipo, testo, da_nome, per_ids, letto_da, gruppo_nome, href, creato_at) values ('73643ee5-d69b-4624-914d-7f5ab98a0f71', 'contatto', 'Hai preso in carico Test di contatto 1', 'CEO', array['ceo'], '{}', null, '/contatti', '2026-08-13T15:04:05.756Z') on conflict (id) do nothing;
insert into public.notifiche (id, tipo, testo, da_nome, per_ids, letto_da, gruppo_nome, href, creato_at) values ('534c6794-e9dc-42eb-8f4f-dc4cdf6fffce', 'azienda', 'Hai preso in carico Test di azienda', 'CEO', array['ceo'], array['ceo'], null, '/vendita/06fd3181-1a6a-47de-a365-60668bd65253', '2026-08-13T15:03:34.611Z') on conflict (id) do nothing;

-- ── IMPOSTAZIONI ──
insert into public.impostazioni (chiave, valore) values ('sharepointUrl', 'https://scalaweborg.sharepoint.com/sites/DatiClienti') on conflict (chiave) do nothing;

-- ── PROGRESSIVI ──
insert into public.progressivi (registro, ultimo, numeri) values ('preventivi', 1, '{"e2c0a475-4a45-4991-a0df-9acd815ad6b1":1}'::jsonb) on conflict (registro) do nothing;
insert into public.progressivi (registro, ultimo, numeri) values ('servizi', 91, '{"SWASSTS2":1,"SWASSTS1":2,"SWBIDS1":3,"SWBIDS2":4,"SWBIDS3":5,"SWBIDS4":6,"SWCGS1":7,"SWCGS2":8,"SWCGS3":9,"SWCPLS1":10,"SWCPLS2":11,"SWCPLS3":12,"SWCPMS1":13,"SWCPMS2":14,"SWCPMS3":15,"SWCTDS1":16,"SWMCBTS1":17,"SWMCBTS2":18,"SWMCFLS1":19,"SWMCFLS2":20,"SWMCFLS3":21,"SWMCFLS4":22,"SWECOUS2":23,"SWECOCS1":24,"SWECOCS2":25,"SWECOCS3":26,"SWECOUS1":27,"SWECOUS3":28,"SWGSLS1":29,"SWGSLS2":30,"SWGSLS3":31,"SWGSMS1":32,"SWGSMS2":33,"SWGSMS3":34,"SWGWCS2":35,"SWGWUS1":36,"SWGBPS1":37,"SWGBPS2":38,"SWHDS1":39,"SWHDS2":40,"SWHDS3":41,"SWIAO":42,"SWMSWS1":43,"SWMSWS2":44,"SWMSWS3":45,"SWMTWS1":46,"SWMTWS2":47,"SWMTWS3":48,"SWSEOS1":49,"SWSEOS2":50,"SWSEOS3":51,"SWVIDS1":52,"SWMMKS1":53,"SWMMKS2":54,"SWMMKS3":55,"SWMMKS4":56,"SWFOTS1":57,"SWFOTS2":58,"SWFOTS3":59,"SWFOTS4":60,"SWFOTS5":61,"SWFOTS6":62,"SWVIDS2":63,"SWVIDS3":64,"SWSITCS1":65,"SWSITUS1":66,"SWSITUS2":67,"SWSITCS2":68,"SWSITUS3":69,"SWSITCS3":70,"SWSITCUSTS1":71,"SWSITCUS1":72,"SWSEMS1":73,"SWAPPTCS1":74,"SWAPPTCS2":75,"SWAPPTCS3":76,"SWAPPTS1":77,"SWAPPTS2":78,"SWAPPTS3":79,"SWBSFAS1":80,"SWBSFAS2":81,"SWMCRU":82,"SWLANPS1":83,"SWMCBRS1":84,"SWMCBRS2":85,"SWMCBRS3":86,"SWVIDS4":87,"SWVIDS5":88,"SWVIDS6":89,"SWSFAI001":90,"TELS1":91}'::jsonb) on conflict (registro) do nothing;
insert into public.progressivi (registro, ultimo, numeri) values ('aziende', 2, '{"a0d90e6f-b99f-4407-814f-460d39ae1826":1,"9650e20e-fd69-4f42-b991-5a6ec8db787d":2}'::jsonb) on conflict (registro) do nothing;

-- ── CONTROLLO FINALE: tutto il database, tabella per tabella ──
select relname as tabella, n_live_tup as righe from pg_stat_user_tables
where schemaname='public' order by relname;
