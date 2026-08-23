-- ═══════════════════════════════════════════════════════════════════════
-- PULIZIA DI FINE COLLAUDO (~20/08/2026) — da lanciare UNA volta.
--
-- Via tutto il lavoro di prova: progetti (con sezioni e step), piani
-- (con righe), compiti, contratti, comunicazioni, eventi, costi,
-- interazioni, notifiche, documenti, preventivi e le aziende di prova
-- rimaste. I figli cadono per cascata.
--
-- NON si toccano: utenti, gruppi, catalogo servizi, sconti, impostazioni,
-- progressivi, report, widget, newsletter (campagne e destinatari),
-- contatti-persone (hanno i consensi newsletter veri), cassaforte,
-- e le 30 AZIENDE NUOVE importate dalla Check-list (riconosciute dal
-- timbro «Import Check-list Luglio»).
-- ═══════════════════════════════════════════════════════════════════════

delete from public.progetti;
delete from public.piani;
delete from public.compiti;
delete from public.contratti;
delete from public.ticket;
delete from public.eventi;
delete from public.costi;
delete from public.interazioni;
delete from public.notifiche;
delete from public.documenti;
delete from public.preventivi;
-- le aziende di prova rimaste: quelle dell'import si salvano
delete from public.aziende
  where creato_da_nome is distinct from 'Import Check-list Luglio';
-- gli "assegnato a" dei contesti spazzati (le persone tengono i loro)
delete from public.assegnati
  where contesto_tipo in ('azienda','preventivo','ticket','progetto','piano');

-- controllo: le righe rimaste per tabella (aziende deve dire 30)
select 'aziende' as tabella, count(*) as righe from public.aziende
union all select 'preventivi', count(*) from public.preventivi
union all select 'progetti', count(*) from public.progetti
union all select 'piani', count(*) from public.piani
union all select 'compiti', count(*) from public.compiti
union all select 'contratti', count(*) from public.contratti
union all select 'ticket', count(*) from public.ticket
union all select 'eventi', count(*) from public.eventi
union all select 'costi', count(*) from public.costi
union all select 'interazioni', count(*) from public.interazioni
union all select 'notifiche', count(*) from public.notifiche
union all select 'documenti', count(*) from public.documenti
union all select 'contatti (persone, intatte)', count(*) from public.contatti
order by 1;
