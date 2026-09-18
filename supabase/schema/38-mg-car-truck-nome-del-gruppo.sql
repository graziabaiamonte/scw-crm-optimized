-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 38 — «ANALISI 360°» DI MG CAR TRUCK: IL NOME DEL GRUPPO
-- (18/09/2026)
--
-- Il blocco 36 aveva scritto l id del gruppo Proprieta ma non il nome,
-- che il CRM usa solo a video («gruppo Proprieta» in calendario e nella
-- Sveglia). Qui si copia il nome dal gruppo stesso, cosi non si sbaglia.
-- Se l id del gruppo fosse sparito (un browser con la copia vecchia lo
-- puo aver rimandato su vuoto), lo si rimette.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. L ID DEL GRUPPO: se e vuoto lo si rimette ─────────────────────
update public.progetti
   set gruppo_id = 'd56ed4ed-8a8b-4109-b2e0-1202d74b776b'
 where id = 'c56f2ce7-5fc8-4243-bce5-d63e3b48c521'
   and gruppo_id is null;

-- ── 2. IL NOME, COPIATO DAL GRUPPO ───────────────────────────────────
update public.progetti p
   set gruppo_nome = g.nome
  from public.gruppi g
 where p.id = 'c56f2ce7-5fc8-4243-bce5-d63e3b48c521'
   and g.id = p.gruppo_id;

-- ── 3. CONTROLLO: gruppo_id pieno e gruppo_nome = Proprieta ──────────
select titolo, gruppo_id, gruppo_nome, specializzazioni, assegnati_nomi
  from public.progetti
 where id = 'c56f2ce7-5fc8-4243-bce5-d63e3b48c521';
