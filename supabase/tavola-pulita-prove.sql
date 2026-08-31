-- ═══════════════════════════════════════════════════════════════════════
-- TAVOLA PULITA PER LE PROVE VERE (31/08/2026) — da lanciare UNA volta.
--
-- Via i PREVENTIVI e tutto quello che ne è nato: progetti (con sezioni e
-- step), piani (con righe), e le notifiche del collaudo che puntavano a
-- roba che non esiste più.
--
-- RESTANO — sono dati veri e non si toccano:
--   • le AZIENDE
--   • i CONTATTI (le persone, coi loro consensi)
--   • il CATALOGO SERVIZI
--   • team, gruppi, report, widget, newsletter, impostazioni, cassaforte
--
-- ⚠️ ORDINE IMPORTANTE — prima il codice, poi questo blocco:
--   1. aspetta che il deploy sia su (la bonifica `azzeraPerLeProve`);
--   2. lancia questo blocco;
--   3. ricarica il CRM in OGNI browser che lo usa.
-- Se un browser con la copia vecchia si sincronizza PRIMA di aver fatto
-- girare la bonifica, la fusione rispinge su tutto e i dati risorgono:
-- è successo il 31/08 coi 134 progetti tornati dopo la cancellazione.
-- ═══════════════════════════════════════════════════════════════════════

-- 1) i piani (le righe cadono per cascata)
delete from public.piani;

-- 2) i progetti (sezioni e step cadono per cascata)
delete from public.progetti;

-- 3) i preventivi (le righe cadono per cascata)
delete from public.preventivi;

-- 4) gli «assegnato a» rimasti appesi
delete from public.assegnati
 where contesto_tipo in ('preventivo', 'progetto', 'piano');

-- 5) le notifiche: sono usa-e-getta e puntavano tutte a roba cancellata
delete from public.notifiche;

-- controllo: le prime cinque devono essere 0, le altre restano piene
select 'preventivi' as cosa, count(*) as righe from public.preventivi
union all select 'progetti', count(*) from public.progetti
union all select 'progetto_step', count(*) from public.progetto_step
union all select 'piani', count(*) from public.piani
union all select 'notifiche', count(*) from public.notifiche
union all select '— aziende (restano)', count(*) from public.aziende
union all select '— contatti (restano)', count(*) from public.contatti
union all select '— servizi (restano)', count(*) from public.servizi
order by 1;
