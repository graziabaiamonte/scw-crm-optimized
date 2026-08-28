-- ═══════════════════════════════════════════════════════════════════════
-- RIPARTENZA DEL CALCOLO SCADENZE (28/08/2026) — da lanciare UNA volta,
-- subito dopo la pubblicazione.
--
-- È cambiata la regola con cui nascono i giri mensili:
--   • via il «15 + 5» (piano da mandare entro, ok atteso entro, definitivo)
--   • via la consegna sulle singole voci del preventivo
--   • resta SOLO la «Scadenza esecuzione lavori» del preventivo, ed è lei
--     a dire in che mese parte il primo piano
--   • il piano non blocca più il lavoro: niente sezione «Piano di …»
--
-- I progetti e i piani già nati porterebbero date che non vogliono più
-- dire niente. Erano ancora prove: si buttano, e i PREVENTIVI restano ma
-- tornano «Pronto», così si riaccettano col calcolo nuovo.
--
-- NON si toccano: aziende, contatti, catalogo, team, gruppi, report,
-- widget, newsletter, documenti, cassaforte, impostazioni.
-- ═══════════════════════════════════════════════════════════════════════

-- 1) via i piani (le righe cadono per cascata)
delete from public.piani;

-- 2) via i progetti (sezioni e step cadono per cascata)
delete from public.progetti;

-- 3) gli «assegnato a» rimasti appesi a progetti e piani
delete from public.assegnati
 where contesto_tipo in ('progetto', 'piano');

-- 4) i preventivi restano, ma nessuno è più accettato
update public.preventivi
   set stato = 'pronto'
 where stato = 'accettato';

-- 5) le colonne del vecchio calcolo restano nel database ma non le legge
--    più nessuno. Si possono togliere quando si vuole, senza fretta:
--    alter table public.progetti     drop column if exists scadenza_invio;
--    alter table public.progetti     drop column if exists scadenza_ok;
--    alter table public.progetti     drop column if exists scadenza_piano;
--    alter table public.progetti     drop column if exists giro_di_avvio;
--    alter table public.piani        drop column if exists scadenza_invio;
--    alter table public.piani        drop column if exists scadenza_ok;
--    alter table public.piani        drop column if exists scadenza_piano;

-- controllo: progetti e piani devono essere 0, e nessun preventivo accettato
select 'progetti' as cosa, count(*) as righe from public.progetti
union all select 'piani', count(*) from public.piani
union all select 'preventivi accettati', count(*)
  from public.preventivi where stato = 'accettato'
union all select 'preventivi in tutto', count(*) from public.preventivi
order by 1;
