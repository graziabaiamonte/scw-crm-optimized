-- BLOCCO 97 — GLI OBIETTIVI DEI CLIENTI, PASSO 1 (18/10/2026)
--
-- Richiesta dell'utente: gli obiettivi si fissano col cliente PRIMA del
-- preventivo e per ogni obiettivo il CRM propone i prodotti/servizi.
--  · obiettivi_libreria : la libreria degli obiettivi, ognuno coi prodotti
--    collegati (servizi = elenco di {codice, tipo}: «modulo» = dal modulo
--    Doc SW01, «proposta» = aggiunto da noi). La leggono tutti, la cambia
--    solo la Proprietà (Super Admin › Obiettivi).
--    Riempita con gli abbinamenti del PDF «Obiettivi e prodotti» del 16/10.
--  · preventivi.obiettivi : gli obiettivi scelti in QUEL preventivo, col
--    grado, il budget e (se scritti) valore di oggi, traguardo, entro.
-- Solo aggiunte: nessun dato esistente toccato.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.
-- Scritto senza $$ e senza ; dentro i testi.

create table if not exists public.obiettivi_libreria (
  id              text primary key,
  nome            text not null,
  descrizione     text,
  indicatore      text,
  fonte           text,
  da_modulo       boolean not null default false,
  ordine          integer not null default 0,
  servizi         jsonb not null default '[]'::jsonb,
  ritirato        boolean not null default false,
  creato_da_id    text,
  creato_da_nome  text,
  creato_at       timestamptz not null default now(),
  aggiornato_at   timestamptz
);

drop trigger if exists tocca_obiettivi_libreria on public.obiettivi_libreria;
create trigger tocca_obiettivi_libreria before update on public.obiettivi_libreria
  for each row execute function public.tocca_aggiornato();

alter table public.obiettivi_libreria enable row level security;
revoke all on public.obiettivi_libreria from anon;

drop policy if exists "obiettivi_libreria_lettura" on public.obiettivi_libreria;
create policy "obiettivi_libreria_lettura" on public.obiettivi_libreria
  for select to authenticated using (public.utente_corrente() is not null);
drop policy if exists "obiettivi_libreria_proprieta" on public.obiettivi_libreria;
create policy "obiettivi_libreria_proprieta" on public.obiettivi_libreria
  for all to authenticated
  using (public.e_amministratore())
  with check (public.e_amministratore());

alter table public.preventivi add column if not exists obiettivi jsonb;

-- la libreria di partenza (dal PDF del 16/10)
insert into public.obiettivi_libreria (id, nome, indicatore, fonte, da_modulo, ordine, servizi)
values ('visibilita', 'Aumentare la visibilità', 'Clic e impressioni dal web, copertura e follower', 'Search Console, Meta', true, 1, '[{"codice":"SWBSFAS1","tipo":"modulo"},{"codice":"SWBSFAS2","tipo":"modulo"},{"codice":"SWCOMST1","tipo":"proposta"},{"codice":"SWCPLS1","tipo":"proposta"},{"codice":"SWCPLS2","tipo":"proposta"},{"codice":"SWCPLS3","tipo":"proposta"},{"codice":"SWCPMS1","tipo":"modulo"},{"codice":"SWCPMS2","tipo":"modulo"},{"codice":"SWCPMS3","tipo":"modulo"},{"codice":"SWCTDS1","tipo":"proposta"},{"codice":"SWGBPS1","tipo":"modulo"},{"codice":"SWGBPS2","tipo":"modulo"},{"codice":"SWGSFAS1","tipo":"proposta"},{"codice":"SWGSLS1","tipo":"modulo"},{"codice":"SWGSLS2","tipo":"modulo"},{"codice":"SWGSLS3","tipo":"modulo"},{"codice":"SWGSMS1","tipo":"modulo"},{"codice":"SWGSMS2","tipo":"modulo"},{"codice":"SWGSMS3","tipo":"modulo"},{"codice":"SWSEOS1","tipo":"modulo"},{"codice":"SWSEOS2","tipo":"modulo"},{"codice":"SWSEOS3","tipo":"modulo"},{"codice":"TELS1","tipo":"proposta"}]'::jsonb)
on conflict (id) do nothing
;
insert into public.obiettivi_libreria (id, nome, indicatore, fonte, da_modulo, ordine, servizi)
values ('vendite', 'Aumentare le vendite', 'Lead al mese, costo per lead, ordini', 'Dati campagna, Meta, a mano', true, 2, '[{"codice":"SWCGS1","tipo":"modulo"},{"codice":"SWCGS2","tipo":"modulo"},{"codice":"SWCGS3","tipo":"modulo"},{"codice":"SWCPLS1","tipo":"proposta"},{"codice":"SWCPLS2","tipo":"proposta"},{"codice":"SWCPLS3","tipo":"proposta"},{"codice":"SWCPMS1","tipo":"proposta"},{"codice":"SWCPMS2","tipo":"proposta"},{"codice":"SWCPMS3","tipo":"proposta"},{"codice":"SWECOCS1","tipo":"proposta"},{"codice":"SWECOCS2","tipo":"proposta"},{"codice":"SWECOCS3","tipo":"proposta"},{"codice":"SWECOM3","tipo":"proposta"},{"codice":"SWECOUS1","tipo":"proposta"},{"codice":"SWECOUS2","tipo":"proposta"},{"codice":"SWECOUS3","tipo":"proposta"},{"codice":"SWGBPS1","tipo":"modulo"},{"codice":"SWGBPS2","tipo":"modulo"},{"codice":"SWGSLS1","tipo":"modulo"},{"codice":"SWGSLS2","tipo":"modulo"},{"codice":"SWGSLS3","tipo":"modulo"},{"codice":"SWIPS","tipo":"proposta"},{"codice":"SWLANPS1","tipo":"modulo"},{"codice":"SWMMKS1","tipo":"modulo"},{"codice":"SWMMKS2","tipo":"modulo"},{"codice":"SWMMKS3","tipo":"modulo"},{"codice":"SWMMKS4","tipo":"modulo"},{"codice":"SWPRGECOS1","tipo":"proposta"},{"codice":"SWSEECOS1","tipo":"proposta"},{"codice":"SWSEOS1","tipo":"modulo"},{"codice":"SWSEOS2","tipo":"modulo"},{"codice":"SWSEOS3","tipo":"modulo"}]'::jsonb)
on conflict (id) do nothing
;
insert into public.obiettivi_libreria (id, nome, indicatore, fonte, da_modulo, ordine, servizi)
values ('restyling', 'Restyling sito e immagine', 'Lavori consegnati e approvati', 'A mano', true, 3, '[{"codice":"SWBIDS1","tipo":"modulo"},{"codice":"SWBIDS2","tipo":"modulo"},{"codice":"SWBIDS3","tipo":"modulo"},{"codice":"SWBIDS4","tipo":"modulo"},{"codice":"SWFOTS1","tipo":"modulo"},{"codice":"SWFOTS2","tipo":"modulo"},{"codice":"SWFOTS3","tipo":"modulo"},{"codice":"SWFOTS4","tipo":"modulo"},{"codice":"SWFOTS5","tipo":"modulo"},{"codice":"SWFOTS6","tipo":"modulo"},{"codice":"SWGRTOT","tipo":"proposta"},{"codice":"SWGWUS1","tipo":"proposta"},{"codice":"SWMCBRS1","tipo":"proposta"},{"codice":"SWMCBRS2","tipo":"proposta"},{"codice":"SWMCBRS3","tipo":"proposta"},{"codice":"SWMCBTS1","tipo":"proposta"},{"codice":"SWMCBTS2","tipo":"proposta"},{"codice":"SWMCFLS1","tipo":"proposta"},{"codice":"SWMCFLS2","tipo":"proposta"},{"codice":"SWMCFLS3","tipo":"proposta"},{"codice":"SWMCFLS4","tipo":"proposta"},{"codice":"SWMCRU","tipo":"proposta"},{"codice":"SWMSWS1","tipo":"modulo"},{"codice":"SWMSWS2","tipo":"modulo"},{"codice":"SWMSWS3","tipo":"modulo"},{"codice":"SWMTWS1","tipo":"modulo"},{"codice":"SWMTWS2","tipo":"modulo"},{"codice":"SWMTWS3","tipo":"modulo"},{"codice":"SWSITCS1","tipo":"proposta"},{"codice":"SWSITCS2","tipo":"proposta"},{"codice":"SWSITCS3","tipo":"proposta"},{"codice":"SWSITCUS1","tipo":"proposta"},{"codice":"SWSITCUSTS1","tipo":"proposta"},{"codice":"SWSITUS1","tipo":"proposta"},{"codice":"SWSITUS2","tipo":"proposta"},{"codice":"SWSITUS3","tipo":"proposta"},{"codice":"SWVIDS1","tipo":"modulo"},{"codice":"SWVIDS2","tipo":"modulo"},{"codice":"SWVIDS3","tipo":"modulo"},{"codice":"SWVIDS4","tipo":"modulo"},{"codice":"SWVIDS5","tipo":"modulo"},{"codice":"SWVIDS6","tipo":"modulo"}]'::jsonb)
on conflict (id) do nothing
;
insert into public.obiettivi_libreria (id, nome, indicatore, fonte, da_modulo, ordine, servizi)
values ('contenuti', 'Nuovi contenuti', 'Contenuti pubblicati al mese, interazioni', 'PED del CRM, Meta', true, 4, '[{"codice":"SWAVT","tipo":"proposta"},{"codice":"SWBSFAS1","tipo":"proposta"},{"codice":"SWBSFAS2","tipo":"proposta"},{"codice":"SWFOTS1","tipo":"modulo"},{"codice":"SWFOTS2","tipo":"modulo"},{"codice":"SWFOTS3","tipo":"modulo"},{"codice":"SWFOTS4","tipo":"modulo"},{"codice":"SWFOTS5","tipo":"modulo"},{"codice":"SWFOTS6","tipo":"modulo"},{"codice":"SWGBPS1","tipo":"modulo"},{"codice":"SWGBPS2","tipo":"modulo"},{"codice":"SWGRTOT","tipo":"proposta"},{"codice":"SWGSLS1","tipo":"modulo"},{"codice":"SWGSLS2","tipo":"proposta"},{"codice":"SWGSLS3","tipo":"proposta"},{"codice":"SWGSMS1","tipo":"modulo"},{"codice":"SWGSMS2","tipo":"modulo"},{"codice":"SWGSMS3","tipo":"modulo"},{"codice":"SWSFAI001","tipo":"proposta"},{"codice":"SWVIDS1","tipo":"modulo"},{"codice":"SWVIDS2","tipo":"modulo"},{"codice":"SWVIDS3","tipo":"modulo"},{"codice":"SWVIDS4","tipo":"modulo"},{"codice":"SWVIDS5","tipo":"modulo"},{"codice":"SWVIDS6","tipo":"modulo"}]'::jsonb)
on conflict (id) do nothing
;
insert into public.obiettivi_libreria (id, nome, indicatore, fonte, da_modulo, ordine, servizi)
values ('regola', 'Lavorare in regola e al sicuro', 'Adempimenti fatti sì/no', 'A mano', false, 5, '[{"codice":"SWGWS1","tipo":"proposta"},{"codice":"SWIDPR","tipo":"proposta"},{"codice":"SWIIS1","tipo":"proposta"},{"codice":"SWPCYAGGVER1","tipo":"proposta"},{"codice":"SWPCYELM","tipo":"proposta"},{"codice":"SWPCYLINGONE","tipo":"proposta"},{"codice":"SWPCYLINM","tipo":"proposta"},{"codice":"SWPCYMED","tipo":"proposta"},{"codice":"SWPCYMEDLINC","tipo":"proposta"},{"codice":"SWPCYVERS1","tipo":"proposta"},{"codice":"SWPCYVERS2","tipo":"proposta"},{"codice":"SWPCYWHI1","tipo":"proposta"}]'::jsonb)
on conflict (id) do nothing
;
insert into public.obiettivi_libreria (id, nome, indicatore, fonte, da_modulo, ordine, servizi)
values ('organizzare', 'Organizzare e automatizzare l''azienda', 'Ore risparmiate al mese (dichiarate dal cliente)', 'A mano', false, 6, '[{"codice":"SWAPPTCS1","tipo":"proposta"},{"codice":"SWAPPTCS2","tipo":"proposta"},{"codice":"SWAPPTCS3","tipo":"proposta"},{"codice":"SWAPPTS1","tipo":"proposta"},{"codice":"SWAPPTS2","tipo":"proposta"},{"codice":"SWAPPTS3","tipo":"proposta"},{"codice":"SWECOM1","tipo":"proposta"},{"codice":"SWECOM2","tipo":"proposta"},{"codice":"SWGAVT","tipo":"proposta"},{"codice":"SWGEST1","tipo":"proposta"},{"codice":"SWGEST2","tipo":"proposta"},{"codice":"SWGEST3","tipo":"proposta"},{"codice":"SWGWS2","tipo":"proposta"},{"codice":"SWNOTAPP","tipo":"proposta"},{"codice":"SWSOFTCUST1","tipo":"proposta"},{"codice":"SWSVILCUSTOM","tipo":"proposta"}]'::jsonb)
on conflict (id) do nothing
;
insert into public.obiettivi_libreria (id, nome, indicatore, fonte, da_modulo, ordine, servizi)
values ('assistenza', 'Assistenza e continuità', 'Interventi risolti, tempo di risposta', 'A mano', false, 7, '[{"codice":"SWASSTS1","tipo":"proposta"},{"codice":"SWASSTS2","tipo":"proposta"},{"codice":"SWEMS1","tipo":"proposta"},{"codice":"SWEMS3","tipo":"proposta"},{"codice":"SWGWCS2","tipo":"proposta"},{"codice":"SWGWSLIC","tipo":"proposta"},{"codice":"SWHDS1","tipo":"proposta"},{"codice":"SWHDS2","tipo":"proposta"},{"codice":"SWHDS3","tipo":"proposta"},{"codice":"SWHDS5","tipo":"proposta"},{"codice":"SWIAO","tipo":"proposta"},{"codice":"SWISS1","tipo":"proposta"}]'::jsonb)
on conflict (id) do nothing
;
insert into public.obiettivi_libreria (id, nome, indicatore, fonte, da_modulo, ordine, servizi)
values ('partenza', 'Servizi di partenza (analisi e strategia)', '', '', false, 8, '[{"codice":"SWANA360-1","tipo":"proposta"},{"codice":"SWBRIEF","tipo":"proposta"},{"codice":"SWSEMS1","tipo":"proposta"}]'::jsonb)
on conflict (id) do nothing
;

-- controllo: 8 obiettivi e la colonna sui preventivi
select
  (select count(*) from public.obiettivi_libreria) as obiettivi,
  (select sum(jsonb_array_length(servizi)) from public.obiettivi_libreria) as collegamenti,
  (select count(*) from information_schema.columns where table_name = 'preventivi' and column_name = 'obiettivi') as colonna_preventivi;
