-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 43 — «CON O SENZA RAGGRUPPAMENTI» SUL PREVENTIVO
-- (21/09/2026, richiesta dell utente)
--
-- Nella scheda del preventivo c e una scelta: il documento puo uscire
-- com e sempre stato — le voci divise in «Una tantum», «Canone annuale»
-- e un totale per ciascuno — oppure con tutte le voci di seguito, senza
-- quei titoli, e un totale unico in fondo.
--
-- E una scelta DI QUEL preventivo, non una regola per tutti: si salva
-- insieme a lui e per cambiarla si rimette la spunta e si risalva. Qui
-- si aggiunge la colonna che la conserva. Di fabbrica falso, cioe con i
-- raggruppamenti: i preventivi di ieri restano identici a come sono.
--
-- Si puo rilanciare senza fare danni.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.preventivi
  add column if not exists senza_raggruppamenti boolean not null default false;

-- ── controllo: la colonna c e, e nessun preventivo e cambiato ──────────
select column_name, data_type, column_default
  from information_schema.columns
 where table_schema = 'public'
   and table_name = 'preventivi'
   and column_name = 'senza_raggruppamenti';

select count(*) as preventivi_totali,
       count(*) filter (where senza_raggruppamenti) as senza_raggruppamenti
  from public.preventivi;
