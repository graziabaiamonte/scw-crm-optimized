-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 11 — AGGIORNAMENTO LIVE + REGOLE FINI
--
-- Parte 1: il database AVVISA i browser collegati quando qualcosa cambia
-- (è il canale che fa comparire «Novità dai colleghi — aggiorna»).
-- Parte 2: le regole fini decise da tempo:
--   · i FORNITORI li vedono solo Amministrazione e Proprietà;
--   · le NOTE private le vedono mittente e destinatario (e la Proprietà);
--   · le NOTIFICHE ognuno le sue;
--   · la CASSAFORTE è chiusa ai venditori.
-- I prezzi nascosti ai preventivisti restano per ora una regola
-- dell'interfaccia: nasconderli anche nel database richiede viste dedicate
-- e si farà in un giro suo.
-- ═══════════════════════════════════════════════════════════════════════

-- ── PARTE 1: il canale degli avvisi ────────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array[
    'aziende','contatti','interazioni','note','sconti','documenti',
    'notifiche','cassaforte',
    'preventivi','preventivo_righe','progetti','progetto_sezioni',
    'progetto_step','piani','piano_righe','contratti','contratto_righe',
    'eventi','evento_partecipanti','compiti','compito_checklist',
    'ticket','ticket_commenti',
    'servizi','servizio_sezioni','servizio_step','servizio_specializzazioni']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then
      null; -- già nel canale: bene così
    end;
  end loop;
end;
$$;

-- ── PARTE 2: le regole fini ────────────────────────────────────────────

-- Che tipo di utente sono (solo se attivo). Serve alle regole qui sotto.
create or replace function public.ruolo_corrente()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select ruolo from public.utenti
   where auth_id = auth.uid() and stato = 'attivo' limit 1;
$$;

-- FORNITORI: la zona riservata (deciso da tempo: solo direttore e capo).
drop policy if exists "aziende_lettura" on public.aziende;
create policy "aziende_lettura" on public.aziende
  for select to authenticated
  using (
    relazione is distinct from 'fornitore'
    or public.ruolo_corrente() = 'responsabile'
    or public.e_amministratore()
  );

-- NOTE tra persone: le vede chi le scrive e chi le riceve.
drop policy if exists "note_lettura" on public.note;
create policy "note_lettura" on public.note
  for select to authenticated
  using (
    a_id = public.utente_corrente()
    or da_id = public.utente_corrente()
    or public.e_amministratore()
  );

-- NOTIFICHE: ognuno le sue.
drop policy if exists "notifiche_lettura" on public.notifiche;
create policy "notifiche_lettura" on public.notifiche
  for select to authenticated
  using (
    public.utente_corrente() = any (per_ids)
    or public.e_amministratore()
  );

-- CASSAFORTE: chiusa ai venditori (la usano operativi, amministrazione e
-- proprietà).
drop policy if exists "cassaforte_lettura" on public.cassaforte;
create policy "cassaforte_lettura" on public.cassaforte
  for select to authenticated
  using (
    public.ruolo_corrente() in ('operativo','responsabile')
    or public.e_amministratore()
  );

-- controllo: le tabelle nel canale live
select count(*) as tabelle_nel_canale_live
from pg_publication_tables
where pubname = 'supabase_realtime';
