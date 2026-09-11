-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 36 — IL PROGETTO «ANALISI 360°» DI MG CAR TRUCK TORNA A POSTO
-- (11/09/2026)
--
-- Cosa era successo. Stamattina alle 08:50 il preventivo di Mg Car Truck
-- e stato accettato mentre dentro c era un prodotto chiamato «Analisi
-- 360°», che nel catalogo non esiste piu. Il progetto e quindi nato
-- monco: senza collegamento al prodotto, senza gruppo, senza
-- specializzazione e soprattutto senza il lavoro da fare. Alle 10:20 il
-- preventivo e stato corretto — ora la riga e «Checkup Aziendale 360°»
-- (SWANA360-1) — ma i progetti gia nati non si rifanno da soli, ed e
-- giusto cosi: rifarli scombinerebbe il lavoro gia avviato.
--
-- L utente non vuole buttarlo e rifarlo: lo si aggiusta dov e. Qui il
-- progetto viene ricollegato al prodotto giusto e gli si mette dentro il
-- suo lavoro, copiato dalla scheda del prodotto:
--   · prodotto  → SWANA360-1 «Checkup Aziendale 360°»
--   · gruppo    → Proprieta (quello scritto sul prodotto)
--   · specializzazione → privacy (la «tipologia Privacy»)
--   · sezione   → «Check List», con dentro il suo step
--
-- Il titolo resta «Analisi 360°»: e il nome con cui il progetto e
-- conosciuto, e cambiarlo confonderebbe chi lo sta guardando.
--
-- ⚠️ DOPO AVERLO LANCIATO, far ricaricare il CRM a chi ce l ha aperto:
-- chi tiene in memoria la copia vecchia del progetto (quella senza
-- sezioni) potrebbe rimandarla su e cancellare di nuovo il lavoro.
--
-- Scritto in forma semplice: nessuna funzione, nessuna unione di query,
-- nessun punto e virgola dentro le stringhe (l editor SQL di Supabase si
-- perde su quelle cose).
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. IL PROGETTO TORNA COLLEGATO AL SUO PRODOTTO ────────────────────
update public.progetti
   set servizio_codice  = 'SWANA360-1',
       gruppo_id        = 'd56ed4ed-8a8b-4109-b2e0-1202d74b776b',
       specializzazioni = array['privacy']
 where id = 'c56f2ce7-5fc8-4243-bce5-d63e3b48c521';

-- ── 2. LA SEZIONE DI LAVORO ───────────────────────────────────────────
-- (gli id sono fissi apposta: cosi lo step qui sotto sa a chi attaccarsi,
--  e rilanciare il blocco non crea doppioni)
delete from public.progetto_sezioni
 where id = '71a21d69-97d7-475b-94b7-3f787b63e4a8';

insert into public.progetto_sezioni (id, progetto_id, nome, bloccante, ordine)
select '71a21d69-97d7-475b-94b7-3f787b63e4a8',
       'c56f2ce7-5fc8-4243-bce5-d63e3b48c521',
       s.nome, s.bloccante, s.ordine
  from public.servizio_sezioni s
 where s.servizio_id = 'SWANA360-1';

-- ── 3. GLI STEP, COPIATI DALLA SCHEDA DEL PRODOTTO ────────────────────
insert into public.progetto_step (id, sezione_id, testo, ordine, fatto)
select gen_random_uuid()::text,
       '71a21d69-97d7-475b-94b7-3f787b63e4a8',
       t.testo, t.ordine, false
  from public.servizio_step t
  join public.servizio_sezioni s on s.id = t.sezione_id
 where s.servizio_id = 'SWANA360-1';

-- ── 4. CONTROLLI ──────────────────────────────────────────────────────
-- (a) il progetto: deve avere prodotto, gruppo e specializzazione
select titolo, servizio_codice, gruppo_id, specializzazioni
  from public.progetti
 where id = 'c56f2ce7-5fc8-4243-bce5-d63e3b48c521';

-- (b) le sue sezioni: deve uscire «Check List»
select nome, bloccante, ordine
  from public.progetto_sezioni
 where progetto_id = 'c56f2ce7-5fc8-4243-bce5-d63e3b48c521';

-- (c) i suoi step: deve uscire «Analisi in Azienda»
select testo, ordine, fatto
  from public.progetto_step
 where sezione_id = '71a21d69-97d7-475b-94b7-3f787b63e4a8'
 order by ordine;
