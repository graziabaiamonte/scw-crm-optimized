-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 55 — URGENTE: IL REGISTRO DELLE CANCELLAZIONI LO SCRIVONO TUTTI
-- (24/09/2026, fascia rossa comparsa a Kristal appena entrata)
--
-- IL GUASTO. Creando la tabella `cancellati` (blocco 53) ho copiato le
-- regole di accesso dal blocco 4, che diceva «scrive solo la Proprieta».
-- Ma le tabelle operative del CRM seguono la regola del BLOCCO 9:
-- «scrive chiunque sia entrato e attivo». Risultato: a Kristal, che e
-- Operativi, il database rifiuta la scrittura delle lapidi e il CRM
-- mostra la fascia rossa
--     «cancellati: new row violates row-level security policy»
-- con le modifiche in attesa che non salgono.
--
-- ⚠️ NIENTE E ANDATO PERSO. Le cancellazioni sono avvenute davvero, le
-- lapidi sono rimaste sul suo computer e appena la regola e corretta
-- salgono da sole: il CRM riprova per conto suo.
--
-- LA CORREZIONE. Il registro e una tabella OPERATIVA: registra
-- cancellazioni che il database ha gia permesso. Quindi deve avere la
-- stessa regola delle altre — la legge chiunque (se non la leggi, non
-- sai che quella riga e morta e la rimandi su), la scrive chi e attivo.
--
-- ⚠️ Perche NON si e visto prima: le due prove di stamattina le ha fatte
-- l utente, che e Proprieta e quindi passava. Il difetto si vede solo
-- con un utente non amministratore.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. PRIMA: la regola sbagliata ─────────────────────────────────────
select policyname, cmd, qual
  from pg_policies
 where schemaname = 'public' and tablename = 'cancellati'
 order by policyname;

-- ── 2. LA REGOLA GIUSTA, la stessa delle altre tabelle operative ──────
drop policy if exists "cancellati_scrittura" on public.cancellati;
create policy "cancellati_scrittura" on public.cancellati
  for all to authenticated
  using (public.utente_corrente() is not null)
  with check (public.utente_corrente() is not null);

-- la lettura resta aperta a chiunque sia entrato: senza, un browser non
-- saprebbe che una riga e morta e la farebbe risorgere
drop policy if exists "cancellati_lettura" on public.cancellati;
create policy "cancellati_lettura" on public.cancellati
  for select to authenticated
  using (true);

-- ── 3. DOPO: deve dire «utente_corrente() IS NOT NULL» ────────────────
select policyname, cmd, qual
  from pg_policies
 where schemaname = 'public' and tablename = 'cancellati'
 order by policyname;
