-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 29 — LA FASE DELL'OPPORTUNITA' (09/09/2026)
--
-- Decisa con l'utente dopo aver scremato la lista lunga: cinque fasi piu'
-- le chiusure. Risponde a «dove siamo con questo?».
--   nuovo › in_contatto › qualificato › preventivo › negoziazione
-- Due sole le mette il venditore a mano (qualificato, negoziazione); le
-- altre si muovono da sole: il primo step scritto porta a in_contatto,
-- un preventivo per l'azienda porta a preventivo, Accettato SI'/NO
-- chiudono vinta/persa (che restano nello `stato`).
-- Scartate apposta: «incontro fissato» (e' uno step in programma), «da
-- ricontattare» (e' il risentire il), «in preparazione/presentato» (lo
-- dice lo stato del preventivo).
-- ═══════════════════════════════════════════════════════════════════════

alter table public.opportunita add column if not exists fase text;
alter table public.opportunita drop constraint if exists opportunita_fase_check;
alter table public.opportunita
  add constraint opportunita_fase_check
  check (fase is null or fase in ('nuovo','in_contatto','qualificato','preventivo','negoziazione'));

-- ── controllo ──────────────────────────────────────────────────────────
select coalesce(fase, 'nuovo') as fase, count(*) as opportunita
  from public.opportunita
 where stato = 'aperta'
 group by 1
 order by 1;
