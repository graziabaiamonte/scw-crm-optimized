-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 46 — PREVENTIVO 56 (WALLBANG): UN RIFERIMENTO, UNA VOCE SOLA
-- (21/09/2026, richiesta dell utente)
--
-- Il blocco 42 aveva messo su ogni voce tutti i codici dell analisi che
-- quella voce sfiora. Risultato: sei codici finivano su piu righe —
-- C-02 su tre, C-05 su due, P1 su tre, S-01 e S-06 su due, M-03 su tre —
-- e il cliente, leggendo la tabella, non capiva quale servizio risolve
-- quale problema.
--
-- Qui ogni codice torna su UNA voce sola, quella che lo risolve davvero
-- secondo la colonna SOLUZIONE del documento «Sopralluogo Wallbang
-- Padel». Una voce puo ancora portare piu codici (risolve piu problemi);
-- un codice non puo stare su due voci.
--
-- Due codici dell analisi si sdoppiano, perche a un solo punto del
-- documento rispondono piu servizi distinti del preventivo:
--   P1  → P1a (avvio adeguamento e impianto documentale)
--         P1b (aggiornamenti e verifica annuale)
--         — il documento ha davvero due blocchi P1 con due soluzioni
--   M-03 → M-03a (Google) · M-03b (Meta) · M-03c (Google Business)
--         — stesso problema, tre canali, tre voci acquistabili a parte
--
-- Restano senza voce, e va bene cosi: C-03 (Adobe da regolarizzare o
-- disinstallare), P4 (rilievo locali e videosorveglianza) e P5
-- (formazione al personale): non sono servizi venduti in questo
-- preventivo.
--
-- ⚠️ P2 (sicurezza dei dati e incidenti) si appoggia alla voce
-- «Attivazione Google Workspace e sicurezza di base»: il documento dice
-- testualmente che si risolve con «gli interventi della Parte 1 per
-- identita, protezione e centralizzazione dei dati».
--
-- ⚠️ 23/09 — IL BLOCCO 42 È STATO CANCELLATO DA UN BROWSER. Il 22/09
-- alle 06:16 il preventivo 56 è stato risalvato da una copia vecchia:
-- tutti i `codice_riferimento` sono tornati a NULL e le righe sono
-- tornate nell ordine di prima. Per questo qui sotto si rifà ANCHE
-- l ordine delle parti dell analisi, che il blocco 42 aveva sistemato:
-- prima la tecnica, poi la privacy, poi sito ed e-commerce, poi il
-- marketing.
--
-- ⚠️ PRIMA DI LANCIARLO, SUL SERIO: chiudere o ricaricare il CRM su
-- OGNI computer, e non tenere aperto il preventivo 56 in modifica. È
-- esattamente cosi che si è perso il lavoro del blocco 42.
--
-- ⚠️ La chiave delle righe è (preventivo_id, ordine): per riordinarle si
-- spostano prima tutte di 100, poi si assegna l ordine definitivo.
--
-- Si toccano SOLO `codice_riferimento` e `ordine`: descrizioni, nomi e
-- prezzi non si sfiorano.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. PRIMA: com e messo adesso ──────────────────────────────────────
select ordine, codice, nome, codice_riferimento
  from public.preventivo_righe
 where preventivo_id = 'f6414ff7-09ba-48e2-aa04-b31382a54545'
 order by ordine;

-- ── 2. I RIFERIMENTI, UNO PER CASA ────────────────────────────────────
update public.preventivo_righe
   set codice_riferimento = case codice
         -- Parte 1 · tecnica e sicurezza
         when 'SWGWS2'       then 'C-01, C-04'
         when 'SWGWS1'       then 'C-02, C-05, C-07, P2'
         when 'SWGWSLIC'     then 'C-06'
         -- Parte 2 · privacy
         when 'SWPCYELM'     then 'P3'
         when 'SWPCYVERS1'   then 'P1a'
         when 'SWPCYAGGVER1' then 'P1b'
         -- Parte 3 · sito ed e-commerce
         when 'SWMSWS3'      then 'S-06'
         when 'SWPRGECOS1'   then 'S-01, S-05'
         when 'SWECOM1'      then 'S-02, S-03, S-04, M-04'
         -- Parte 4 · marketing
         when 'SWECOM2'      then 'M-01, M-02, M-05'
         when 'SWCGS1'       then 'M-03a'
         when 'SWCPMS1'      then 'M-03b'
         when 'SWGBPS1'      then 'M-03c'
         when 'SWVIDS2'      then 'M-06'
         else codice_riferimento end
 where preventivo_id = 'f6414ff7-09ba-48e2-aa04-b31382a54545';

-- ── 3. L ORDINE DELLE PARTI: prima tutte da parte, poi al posto giusto ─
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

-- ── 4. DOPO: 14 righe, in ordine, nessun codice ripetuto ──────────────
select ordine, codice_riferimento, nome
  from public.preventivo_righe
 where preventivo_id = 'f6414ff7-09ba-48e2-aa04-b31382a54545'
 order by ordine;
