-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 28 — LE OPPORTUNITA' E IL CALENDARIO VENDITE (09/09/2026)
--
-- Richiesta dell'utente, seconda parte dei contatti a freddo: un calendario
-- A PARTE per i venditori (niente a che fare con la produzione), con i
-- filtri Contatto e Azienda; sopra, una TIMELINE per ogni OPPORTUNITA'
-- (contatto × area operativa) con gli step fatti e in programma; nelle
-- Relazioni il totale delle opportunita'; negli elenchi l'ultimo step.
--
-- COME FUNZIONA. Uno step e' una voce del diario (`interazioni`): se
-- `fatto` e' vero e' successo, se e' falso e' IN PROGRAMMA e compare nel
-- calendario vendite alla sua `data`. `opportunita_id` lo mette nella
-- timeline giusta. Le opportunita' stanno nella tabella nuova.
-- ═══════════════════════════════════════════════════════════════════════

-- ── LE OPPORTUNITA' ────────────────────────────────────────────────────
create table if not exists public.opportunita (
  id              text primary key,
  contatto_id     text references public.contatti(id) on delete cascade,
  contatto_nome   text,                     -- fotografia leggibile
  azienda_id      text references public.aziende(id) on delete set null,
  azienda_nome    text,
  area_id         text references public.aree_operative(id) on delete set null,
  area_nome       text not null,            -- resta anche se l'area sparisce
  stato           text not null default 'aperta'
                  check (stato in ('aperta','vinta','persa')),
  motivo_perdita  text,
  note            text,
  preventivo_id   text references public.preventivi(id) on delete set null,
  aperta_il       timestamptz not null default now(),
  chiusa_il       timestamptz,
  creato_da_id    text references public.utenti(id) on delete set null,
  creato_da_nome  text,
  creato_at       timestamptz not null default now()
);
create index if not exists opportunita_contatto on public.opportunita (contatto_id);
create index if not exists opportunita_azienda  on public.opportunita (azienda_id);

-- ── GLI STEP: le voci del diario diventano anche il calendario ─────────
-- l'opportunita' di cui lo step fa parte
alter table public.interazioni
  add column if not exists opportunita_id text references public.opportunita(id) on delete set null;
-- vero = successo; falso = in programma (calendario vendite)
alter table public.interazioni add column if not exists fatto boolean not null default true;
-- quanto dura uno step in programma
alter table public.interazioni add column if not exists durata_min integer;
create index if not exists interazioni_opportunita on public.interazioni (opportunita_id, data);
-- il calendario chiede sempre «gli step in programma in questo periodo»
create index if not exists interazioni_programma on public.interazioni (fatto, data);

-- ── IL MOTIVO DELLA PERDITA SUL PREVENTIVO ─────────────────────────────
-- Quando un preventivo e' «Accettato NO», dall'elenco si sceglie il
-- perche' (prezzo, tempi, concorrente…): finisce qui, sull'azienda e
-- sull'opportunita' collegata. E' il dato delle statistiche sui persi.
alter table public.preventivi add column if not exists motivo_perdita text;

-- ── regole di accesso: come gli altri dati operativi ───────────────────
alter table public.opportunita enable row level security;
drop policy if exists "opportunita_lettura" on public.opportunita;
create policy "opportunita_lettura" on public.opportunita
  for select to authenticated using (true);
drop policy if exists "opportunita_scrittura" on public.opportunita;
create policy "opportunita_scrittura" on public.opportunita
  for all to authenticated
  using (public.utente_corrente() is not null)
  with check (public.utente_corrente() is not null);

-- ── il canale live avvisa anche per le opportunita' ────────────────────
do $$
begin
  execute 'alter publication supabase_realtime add table public.opportunita';
exception when duplicate_object then
  null;
end;
$$;

-- ── controllo ──────────────────────────────────────────────────────────
select 'opportunita' as cosa, count(*) as righe from public.opportunita
union all
select 'colonne nuove su interazioni', count(*) from information_schema.columns
 where table_schema = 'public' and table_name = 'interazioni'
   and column_name in ('opportunita_id','fatto','durata_min')
union all
select 'motivo_perdita su preventivi', count(*) from information_schema.columns
 where table_schema = 'public' and table_name = 'preventivi'
   and column_name = 'motivo_perdita';
