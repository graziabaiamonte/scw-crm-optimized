-- ═══════════════════════════════════════════════════════════════════════
-- PULIZIA DEI DATI DEMO E DI PROVA (27/08/2026) — da lanciare UNA volta.
--
-- Via i rimasugli del collaudo, su richiesta dell'utente:
--   • i piani DEMO seminati per vedere i report pieni: «Spatium (DEMO)»
--     e «Veco (DEMO)» (ids demo-*/demo2-*, coi progetti-giro e i token
--     del modulo online: cancellare il piano spegne anche il link);
--   • «test 1 azienda» con tutto il suo giro: 6 preventivi, 85 progetti,
--     3 piani in bozza, le notifiche e il documento di prova «test docum»
--     (va via solo il collegamento nel CRM: il file su SharePoint resta).
--
-- NON si toccano: la Spatium VERA coi suoi 122 progetti e 2 piani, il
-- preventivo Canobbio, il contatto Marcello Canobbio, le 30 aziende
-- dell'import, team, catalogo, report, newsletter, aree operative.
--
-- Nel codice gli stessi id sono nel registro CANCELLATE_PER_SEMPRE
-- (riparazioni.ts): ogni browser li toglie dalla propria copia e la
-- sincronizzazione li ricancella se dovessero risorgere.
-- ═══════════════════════════════════════════════════════════════════════

-- 1) le righe dei piani demo e di prova (prima dei piani)
delete from public.piano_righe
 where piano_id in ('demo-piano-cliente-piano', 'demo2-veco-piano',
                    '9e7cb5ee-374e-4609-8180-e948c02f1377',
                    '1db2b5d6-a5e5-4d39-81d6-7753527c9554',
                    '28d16fcc-14d0-44ec-9dca-eda09400ad28');

-- 2) i piani (i token del modulo online muoiono con loro)
delete from public.piani
 where id in ('demo-piano-cliente-piano', 'demo2-veco-piano',
              '9e7cb5ee-374e-4609-8180-e948c02f1377',
              '1db2b5d6-a5e5-4d39-81d6-7753527c9554',
              '28d16fcc-14d0-44ec-9dca-eda09400ad28');

-- 3) i progetti (sezioni e step cadono per cascata)
delete from public.progetti
 where cliente_nome = 'test 1 azienda'
    or id in ('demo-piano-cliente-prog', 'demo2-veco-prog');

-- 4) i preventivi di prova
delete from public.preventivi where cliente = 'test 1 azienda';

-- 5) le notifiche del collaudo
delete from public.notifiche where testo ilike '%test 1 azienda%';

-- 6) il documento di prova «test docum» (solo il collegamento nel CRM)
delete from public.documenti
 where id = 'a0d59c88-d65a-4f70-b894-17592258f466';

-- 7) gli «assegnato a» dell'azienda di prova (se ce ne fossero)
delete from public.assegnati
 where contesto_id = 'cf0f57e9-7fc1-4c32-953b-889b3b13f7d8';

-- 8) l'azienda «test 1 azienda» (per ultima: i figli sono già andati)
delete from public.aziende
 where id = 'cf0f57e9-7fc1-4c32-953b-889b3b13f7d8';

-- controllo: i numeri attesi dopo la pulizia
--   aziende 31 · preventivi 2 · progetti 122 · piani 2 · piano_righe 0
--   notifiche 9 · documenti 0 · contatti 1
select 'aziende' as tabella, count(*) as righe from public.aziende
union all select 'preventivi', count(*) from public.preventivi
union all select 'progetti', count(*) from public.progetti
union all select 'piani', count(*) from public.piani
union all select 'piano_righe', count(*) from public.piano_righe
union all select 'notifiche', count(*) from public.notifiche
union all select 'documenti', count(*) from public.documenti
union all select 'contatti (persone, intatte)', count(*) from public.contatti
order by 1;
