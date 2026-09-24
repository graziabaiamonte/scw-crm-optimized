-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 56 — IL TIMBRO: QUANDO UNA RIGA È STATA CAMBIATA L ULTIMA VOLTA
-- (24/09/2026, dopo gli appuntamenti che si s facevano e i compiti che
-- saltavano di giorno)
--
-- IL PROBLEMA. Quando due computer hanno la stessa riga diversa, il CRM
-- deve decidere chi ha ragione. Oggi lo decide guardando la «ricevuta»
-- dell ultima spinta riuscita di quel browser: se la copia locale non
-- combacia, si presume «lavoro scritto qui e non ancora salito» e vince
-- il locale. Ma quella ricevuta e una faccenda interna di ogni browser, e
-- quando si disallinea — una scheda aperta da ore, una sincronizzazione
-- finita in errore — il browser si convince di avere del lavoro non
-- salvato e sovrascrive quello buono: il «non fatto» di ieri copre il
-- «fatto» di oggi.
--
-- LA RADICE. Appuntamenti, compiti e note NON portavano nessuna data di
-- ultima modifica, quindi il CRM non poteva sapere quale copia fosse la
-- piu fresca. Progetti, preventivi e anagrafiche ce l hanno gia — e
-- infatti non hanno mai dato questo problema.
--
-- ⚠️ QUESTO BLOCCO NON CAMBIA NESSUN COMPORTAMENTO. Aggiunge tre colonne
-- che il CRM comincia a riempire da solo a ogni salvataggio. Il timbro
-- per ora NON decide niente: la regola «fra due copie vince la piu
-- recente» arriva dopo, quando le righe avranno un timbro addosso.
-- Metterla oggi sarebbe inutile: confronterebbe tre caselle vuote.
--
-- Le colonne nascono VUOTE: le righe di prima non hanno un timbro, e va
-- bene cosi — lo prenderanno la prima volta che qualcuno le tocca.
--
-- ⚠️ PRIMA DI LANCIARLO: chiudere o ricaricare il CRM su OGNI computer.
--
-- Si aggiungono tre colonne e basta: nessun dato esistente viene toccato.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. LE TRE COLONNE ─────────────────────────────────────────────────
alter table public.eventi
  add column if not exists aggiornato_at timestamptz;

alter table public.compiti
  add column if not exists aggiornato_at timestamptz;

alter table public.note
  add column if not exists aggiornato_at timestamptz;

-- ── 2. DOPO: ci sono, e sono vuote su tutto quello di prima ───────────
select count(*) as eventi,  count(aggiornato_at) as eventi_col_timbro  from public.eventi;

select count(*) as compiti, count(aggiornato_at) as compiti_col_timbro from public.compiti;

select count(*) as note,    count(aggiornato_at) as note_col_timbro    from public.note;
