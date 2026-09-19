-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 42 — PREVENTIVO 56 (WALLBANG): I RIFERIMENTI DELL ANALISI 360°
-- E LE RIGHE NELL ORDINE DELLE PARTI (19/09/2026, richiesta dell utente)
--
-- Ogni voce del preventivo porta il codice della criticita che risolve,
-- preso dal documento «Sopralluogo Wallbang Padel»: C-01..C-07 per la
-- Parte 1 (servizi tecnici e sicurezza), P1..P5 per la Parte 2 (privacy
-- e GDPR), S-01..S-06 per la Parte 3 (siti ed e-commerce), M-01..M-06
-- per la Parte 4 (marketing).
--
-- Le righe vengono anche RIORDINATE come le parti dell analisi: prima la
-- tecnica, poi la privacy, poi sito ed e-commerce, poi il marketing — e
-- dentro ogni parte in ordine di codice. Cosi il preventivo online e il
-- PDF che se ne esporta seguono lo stesso filo del documento.
--
-- ⚠️ La chiave delle righe e (preventivo_id, ordine): per riordinarle si
-- spostano prima tutte di 100, poi si assegna l ordine definitivo. Senza
-- questo passaggio due righe si pesterebbero sulla stessa chiave.
--
-- ⚠️ PRIMA DI LANCIARLO: chiudere o ricaricare il CRM su ogni computer,
-- e NON tenere aperto il preventivo 56 in modifica — un browser con la
-- copia vecchia la rimanderebbe su.
--
-- Si toccano SOLO due colonne, `codice_riferimento` e `ordine`: le
-- descrizioni delle voci, scritte a mano una per una, non si sfiorano.
--
-- Restano senza voce nel preventivo, e va bene cosi: C-03 (la suite
-- Adobe da regolarizzare o disinstallare, non e un servizio venduto) e
-- P4/P5 (rilievo dei locali e formazione: voci della check-list).
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. PRIMA: com e messo adesso ──────────────────────────────────────
select ordine, codice, nome, codice_riferimento
  from public.preventivo_righe
 where preventivo_id = 'f6414ff7-09ba-48e2-aa04-b31382a54545'
 order by ordine;

-- ── 2. I RIFERIMENTI, VOCE PER VOCE ───────────────────────────────────
update public.preventivo_righe
   set codice_riferimento = case codice
         when 'SWGWS2'       then 'C-01, C-02, C-04'
         when 'SWGWS1'       then 'C-02, C-05, C-07'
         when 'SWGWSLIC'     then 'C-02, C-05, C-06'
         when 'SWPCYELM'     then 'P1'
         when 'SWPCYVERS1'   then 'P1, P2, P3'
         when 'SWPCYAGGVER1' then 'P1'
         when 'SWMSWS3'      then 'S-01, S-06'
         when 'SWPRGECOS1'   then 'S-01, S-05, S-06'
         when 'SWECOM1'      then 'S-02, S-03, S-04, M-04'
         when 'SWECOM2'      then 'M-01, M-02, M-05'
         when 'SWCGS1'       then 'M-03'
         when 'SWCPMS1'      then 'M-03'
         when 'SWGBPS1'      then 'M-03'
         when 'SWVIDS2'      then 'M-06'
         else codice_riferimento end
 where preventivo_id = 'f6414ff7-09ba-48e2-aa04-b31382a54545';

-- ── 3. L ORDINE: prima tutte da parte, poi al posto giusto ────────────
update public.preventivo_righe
   set ordine = ordine + 100
 where preventivo_id = 'f6414ff7-09ba-48e2-aa04-b31382a54545';

update public.preventivo_righe
   set ordine = case codice
         when 'SWGWS2'       then 0
         when 'SWGWS1'       then 1
         when 'SWGWSLIC'     then 2
         when 'SWPCYELM'     then 3
         when 'SWPCYVERS1'   then 4
         when 'SWPCYAGGVER1' then 5
         when 'SWMSWS3'      then 6
         when 'SWPRGECOS1'   then 7
         when 'SWECOM1'      then 8
         when 'SWECOM2'      then 9
         when 'SWCGS1'       then 10
         when 'SWCPMS1'      then 11
         when 'SWGBPS1'      then 12
         when 'SWVIDS2'      then 13
         else ordine end
 where preventivo_id = 'f6414ff7-09ba-48e2-aa04-b31382a54545';

-- ── 4. DOPO: 14 righe, in ordine, tutte col loro riferimento ──────────
select ordine, codice, codice_riferimento, nome
  from public.preventivo_righe
 where preventivo_id = 'f6414ff7-09ba-48e2-aa04-b31382a54545'
 order by ordine;
