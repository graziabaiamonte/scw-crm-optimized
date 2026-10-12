-- BLOCCO 85 — IL TIMER DEGLI STEP E I TEMPI DI LAVORO (12/10/2026)
--
-- Richiesta dell'utente: su ogni step un timer per persona (avvia, pausa,
-- riprendi n volte, somma e non si perde); «Salva il tempo» lo registra
-- sullo step con giorno e persona, e lo step diventa IN CORSO. Le ore
-- contano nei report da subito, ognuna nel suo giorno e alla sua persona.
--  · step_timer: il timer di una persona su uno step (secondi già contati
--    + da quando è acceso). id = "<persona>:<step>".
--  · step_tempi: i tempi salvati (timer o a mano).
-- Niente legame forzato con gli step: un tempo di uno step tolto non conta
-- più nei report (si leggono passando dagli step), ma non si perde.
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

create table if not exists public.step_timer (
  id              text primary key,
  step_id         text not null,
  progetto_id     text,
  persona_id      text not null,
  persona_nome    text,
  accumulato_sec  integer not null default 0 check (accumulato_sec >= 0),
  avviato_at      timestamptz,
  creato_at       timestamptz not null default now(),
  aggiornato_at   timestamptz not null default now()
);

create table if not exists public.step_tempi (
  id              text primary key,
  step_id         text not null,
  progetto_id     text,
  persona_id      text,
  persona_nome    text,
  minuti          integer not null check (minuti >= 0),
  giorno          date not null,
  origine         text not null default 'timer' check (origine in ('timer','mano')),
  creato_da_id    text,
  creato_da_nome  text,
  creato_at       timestamptz not null default now()
);

create index if not exists step_timer_step on public.step_timer (step_id);
create index if not exists step_tempi_step on public.step_tempi (step_id);
create index if not exists step_tempi_giorno on public.step_tempi (giorno);

drop trigger if exists tocca_step_timer on public.step_timer;
create trigger tocca_step_timer before update on public.step_timer
  for each row execute function public.tocca_aggiornato();

alter table public.step_timer enable row level security;
alter table public.step_tempi enable row level security;

drop policy if exists "step_timer_lettura" on public.step_timer;
create policy "step_timer_lettura" on public.step_timer
  for select to authenticated using (true);
drop policy if exists "step_timer_scrittura" on public.step_timer;
create policy "step_timer_scrittura" on public.step_timer
  for all to authenticated
  using (public.utente_corrente() is not null)
  with check (public.utente_corrente() is not null);

drop policy if exists "step_tempi_lettura" on public.step_tempi;
create policy "step_tempi_lettura" on public.step_tempi
  for select to authenticated using (true);
drop policy if exists "step_tempi_scrittura" on public.step_tempi;
create policy "step_tempi_scrittura" on public.step_tempi
  for all to authenticated
  using (public.utente_corrente() is not null)
  with check (public.utente_corrente() is not null);

-- il canale live avvisa per i tempi salvati. Il timer no: ogni avvio o
-- pausa di un collega farebbe comparire «novità» a tutti
alter publication supabase_realtime add table public.step_tempi;

-- controllo: le due tabelle e le loro regole
select tablename as tabella, count(*) as regole
from pg_policies
where schemaname = 'public' and tablename in ('step_timer','step_tempi')
group by tablename
order by tablename;
