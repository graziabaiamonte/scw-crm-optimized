-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 51 — PREVENTIVO MG CAR TRUCK: I RIFERIMENTI DELL ANALISI
-- E VIA LA VOCE LINKEDIN (23/09/2026, richiesta dell utente)
--
-- Stessa cosa fatta su WallBang col blocco 46: ogni voce del preventivo
-- porta i codici dei rilievi che risolve, presi dal «Verbale di
-- sopralluogo MG Car Truck» del 14 settembre 2026. Cinque aree:
--   SG-01..SG-13  Area 1 — Sistemi e gestionali
--   IT-01..IT-15  Area 2 — Infrastruttura IT (rapporto Zapi Informatica)
--   PR-01..PR-20  Area 3 — Check-up privacy
--   OR-01..OR-03  Area 4 — Organizzazione del lavoro e tutele
--   QC-01..QC-08  Area 5 — Questioni aperte da chiarire
--
-- ⚠️ I CODICI SI SCRIVONO PER ESTESO, uno per uno, separati da virgola.
-- Niente frecce e niente intervalli: il documento usa «PR-01 → PR-05» ma
-- quel carattere, incollato in un editor web, si puo rovinare. Cosi non
-- c e niente da interpretare, ne per il database ne per il cliente.
--
-- ⚠️ REGOLA: un codice sta su UNA voce sola, cosi il cliente legge la
-- tabella e capisce quale servizio risolve quale rilievo. Dove lo stesso
-- rilievo viene toccato due volte — prima in emergenza e poi in modo
-- definitivo — il codice va sulla voce che lo CHIUDE davvero:
--   IT-02 backup      → «Identita, protezione e rete» (quello definitivo,
--                       col test di ripristino), non al backup provvisorio
--   IT-06 cifratura   → idem: la messa in sicurezza immediata archivia
--                       solo la chiave di OFFICINA-PC
--   IT-07 endpoint    → idem: in emergenza si toglie solo il Kaspersky
--                       scaduto, la console gestita arriva dopo
--   IT-08 condivisioni→ «Interventi strutturali», dove i dati finiscono
--                       sull archivio di rete coi permessi per reparto
--   PR-06 riesame     → «Aggiornamenti e Verifica Annuale»: e il riesame
--                       periodico, non l impianto documentale iniziale
--
-- ⚠️ VIA LA GESTIONE SOCIAL LINKEDIN (3.600 € a canone annuale), su
-- richiesta dell utente. Era l unica voce senza riferimento: l analisi di
-- MG non ha un area marketing, quel servizio nasceva fuori dal
-- sopralluogo. Il preventivo passa da 11 a 10 voci, l imponibile da
-- 19.263 a 15.663 €, e i canoni annuali da 4.465 a 865 €.
-- La riga tolta e l ultima (ordine 10): le altre non si rinumerano.
--
-- ⚠️ RESTANO SENZA VOCE, e l utente deve decidere se va bene:
--   PR-15, PR-16, PR-17 — archivi, misure fisiche e videosorveglianza.
--     ⚠️ L analisi propone «Cartellonistica a norma GDPR» tra le
--     soluzioni presentate al cliente, ma nel preventivo non c e.
--   PR-20 — whistleblowing (a catalogo c e SWPCYWHI1, non venduto qui)
--   PR-08 — rimasta senza esito in sede, rimanda all Area 2
--   IT-03 — sostituzione delle due postazioni Windows 10 (hardware)
--   IT-09 — regolarizzazione licenze Office
--   IT-11 — passaggio a Windows 11 Pro
--   SG-01, SG-13 — «DA CHIARIRE» (linea Fastweb, informazioni vernici)
--   QC-01..QC-08 — questioni aperte, non sono servizi
--
-- ⚠️ PRIMA DI LANCIARLO: chiudere o ricaricare il CRM su OGNI computer, e
-- NON tenere aperto questo preventivo in modifica — il 22/09 una scheda
-- rimasta aperta ha disfatto il lavoro fatto sul preventivo 56.
--
-- A parte la riga tolta, si tocca SOLO la colonna `codice_riferimento`:
-- nomi, descrizioni scritte a mano e prezzi non si sfiorano.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. PRIMA: com e messo adesso ──────────────────────────────────────
select ordine, codice, nome, prezzo_netto, codice_riferimento
  from public.preventivo_righe
 where preventivo_id = '66f47107-ad0a-4dae-9557-7da28b6744a1'
 order by ordine;

-- ── 2. VIA LA VOCE LINKEDIN ───────────────────────────────────────────
delete from public.preventivo_righe
 where preventivo_id = '66f47107-ad0a-4dae-9557-7da28b6744a1'
   and codice = 'SWGSLS1';

-- ── 3. I RIFERIMENTI, VOCE PER VOCE ───────────────────────────────────
update public.preventivo_righe
   set codice_riferimento = case codice
         -- Area 2 · infrastruttura IT
         when 'SWIIS1'       then 'IT-01, IT-04, IT-05, IT-14'
         when 'SWIDPR'       then 'IT-02, IT-06, IT-07, IT-10, IT-12, PR-07, PR-09'
         when 'SWISS1'       then 'IT-08, IT-13, IT-15'
         -- Area 3 · privacy
         when 'SWPCYVERS2'   then 'PR-01, PR-02, PR-03, PR-04, PR-05, PR-10, PR-11, PR-12'
         when 'SWPCYELM'     then 'PR-13, PR-14'
         when 'SWPCYAGGVER1' then 'PR-06'
         -- Area 1 · sistemi e gestionali (con l Area 4 dove si tocca)
         when 'SWGEST1'      then 'SG-02, SG-03, SG-04, SG-05'
         when 'SWGEST2'      then 'SG-06, SG-07, SG-08, SG-09, SG-10, OR-01'
         when 'SWGEST3'      then 'SG-11, SG-12, OR-02, OR-03'
         -- formazione
         when 'SWSFAI001'    then 'PR-18, PR-19'
         else codice_riferimento end
 where preventivo_id = '66f47107-ad0a-4dae-9557-7da28b6744a1';

-- ── 4. DOPO: 10 righe, tutte col loro riferimento, nessuno ripetuto ───
select ordine, codice_riferimento, nome, prezzo_netto
  from public.preventivo_righe
 where preventivo_id = '66f47107-ad0a-4dae-9557-7da28b6744a1'
 order by ordine;
