-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 54 — VIA DAL REGISTRO LE LAPIDI DELLE NOTIFICHE
-- (24/09/2026, subito dopo la prima prova del registro)
--
-- Alla prima prova il registro ha funzionato — i due compiti cancellati
-- hanno lasciato la loro lapide — ma si e riempito anche di diciannove
-- lapidi di NOTIFICHE, e quelle non ci devono stare.
--
-- Perche succedeva: le notifiche tengono le ultime 200, e a ogni notifica
-- nuova la piu vecchia cade dalla coda. Per la sincronizzazione quella
-- caduta e una cancellazione come un altra, quindi le scriveva la lapide.
-- Il registro sarebbe cresciuto di una riga per ogni notifica, per
-- sempre, e senza servire a niente: se una notifica vecchia tornasse non
-- farebbe male a nessuno.
--
-- Nel codice ora c e l interruttore `senzaLapidi` sulla tabella delle
-- notifiche, quindi da adesso non se ne scrivono piu. Qui si tolgono
-- quelle gia scritte.
--
-- ⚠️ SI TOCCA SOLO il registro, e solo le righe delle notifiche: le
-- lapidi dei compiti (quelle vere) non si sfiorano.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. PRIMA: quante ce ne sono, e di che cosa ────────────────────────
select chiave, count(*) as lapidi
  from public.cancellati
 group by chiave
 order by lapidi desc;

-- ── 2. VIA QUELLE DELLE NOTIFICHE ─────────────────────────────────────
delete from public.cancellati
 where chiave = 'crm-notifiche';

-- ── 3. DOPO: devono restare solo le lapidi vere ───────────────────────
select chiave, count(*) as lapidi
  from public.cancellati
 group by chiave
 order by lapidi desc;
