-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 4 — IL LAVORO
-- Da: lavori-store.ts (progetti, sezioni, step, giri mensili) ·
--     eventi-store.ts · compiti-store.ts (argomenti.ts per i collegamenti)
--
-- È il cuore operativo: il preventivo accettato genera un PROGETTO per
-- pezzo venduto (e per i canoni un giro per ogni mese), il progetto ha le
-- sezioni con gli step, gli step si programmano in calendario.
-- Richiede i BLOCCHI 1, 2 e 3.
-- ═══════════════════════════════════════════════════════════════════════

-- ── PROGETTI (nel codice: "lavori") ────────────────────────────────────
create table if not exists public.progetti (
  id              text primary key,
  titolo          text not null,
  azienda_id      text references public.aziende(id) on delete set null,
  cliente_nome    text,                    -- fotografia leggibile
  -- a chi è destinato: una specializzazione, oppure direttore/venditore
  capability      text not null default 'marketing',
  priorita        text check (priorita in ('alta','media','bassa')),
  scadenza        timestamptz,             -- per i giri: fine del mese di lavoro
  link            text,                    -- brief, cartella, file esterno
  note            text,
  stato           text not null default 'da_fare'
                  check (stato in ('da_fare','in_corso','bloccato','completato')),
  gruppo_id       text references public.gruppi(id) on delete set null,
  gruppo_nome     text,
  -- specializzazioni richieste: FOTOGRAFIA copiata dal servizio quando il
  -- preventivo è stato accettato (il servizio può cambiare dopo, il
  -- progetto no) — per questo non è una tabella di collegamento
  specializzazioni text[] not null default '{}',
  -- da dove nasce
  preventivo_id   text references public.preventivi(id) on delete set null,
  servizio_codice text references public.servizi(id) on delete set null,
  quantita        integer check (quantita > 0),
  numero_pezzo    integer,                 -- "Logo 2 di 3"
  pezzi_totali    integer,
  ore_budget      numeric(8,2),
  completato_at   timestamptz,
  -- ── GIRO MENSILE (solo per i servizi ricorrenti) ──
  mese            text check (mese ~ '^\d{4}-\d{2}$'),  -- "2026-09"
  numero_giro     integer,                 -- 3 di 24
  giri_totali     integer,
  giro_di_avvio   boolean not null default false,
  apre_il         timestamptz,             -- da quando compare nella sveglia
  scadenza_invio  timestamptz,             -- piano da mandare entro (il 15)
  scadenza_ok     timestamptz,             -- ok del cliente entro (il 20)
  scadenza_piano  timestamptz,             -- piano definitivo (fine mese prima)
  fatto           boolean not null default false,
  creato_da_id    text references public.utenti(id) on delete set null,
  creato_da_nome  text,
  creato_at       timestamptz not null default now(),
  aggiornato_at   timestamptz not null default now()
);
create index if not exists progetti_azienda    on public.progetti (azienda_id);
create index if not exists progetti_stato      on public.progetti (stato) where not fatto;
create index if not exists progetti_preventivo on public.progetti (preventivo_id);
create index if not exists progetti_mese       on public.progetti (mese) where mese is not null;

drop trigger if exists tocca_progetti on public.progetti;
create trigger tocca_progetti before update on public.progetti
  for each row execute function public.tocca_aggiornato();

-- Le sezioni del progetto: nascono come copia di quelle del servizio, poi
-- vivono di vita propria (la prima è bloccante: finché non è finita, le
-- altre restano chiuse).
create table if not exists public.progetto_sezioni (
  id          text primary key,
  progetto_id text not null references public.progetti(id) on delete cascade,
  nome        text not null,
  bloccante   boolean not null default false,
  ordine      integer not null default 0
);
create index if not exists prog_sezioni_progetto
  on public.progetto_sezioni (progetto_id, ordine);

-- Gli step veri, quelli che si spuntano e si mettono in calendario.
create table if not exists public.progetto_step (
  id            text primary key,
  sezione_id    text not null references public.progetto_sezioni(id) on delete cascade,
  testo         text not null,
  ordine        integer not null default 0,
  fatto         boolean not null default false,
  fatto_at      timestamptz,
  minuti        integer check (minuti >= 0),   -- tempo davvero impiegato
  quando        timestamptz,                   -- programmato in calendario
  -- chi se l'è preso (l'ha messo in agenda)…
  assegnato_a   text references public.utenti(id) on delete set null,
  assegnato_nome text,
  -- …e chi l'ha davvero concluso: possono non coincidere, e i report
  -- ("chi ha fatto cosa e in quanto tempo") leggono questo
  fatto_da_id   text references public.utenti(id) on delete set null,
  fatto_da_nome text
);
create index if not exists prog_step_sezione on public.progetto_step (sezione_id, ordine);
create index if not exists prog_step_quando  on public.progetto_step (quando)
  where quando is not null and not fatto;
create index if not exists prog_step_assegnato on public.progetto_step (assegnato_a)
  where not fatto;

-- ── EVENTI (appuntamenti del calendario) ───────────────────────────────
-- `collegato_*` dice a cosa è legato (azienda, contatto, servizio,
-- preventivo o una sua voce); l'azienda resta anche come colonna sua,
-- perché è lì che vive la scheda.
create table if not exists public.eventi (
  id             text primary key,
  titolo         text not null,
  quando         timestamptz not null,
  collegato_tipo text check (collegato_tipo in
                   ('azienda','contatto','servizio','preventivo','voce_preventivo')),
  collegato_id   text,
  collegato_nome text,
  azienda_id     text references public.aziende(id) on delete set null,
  azienda_nome   text,
  note           text,
  fatto          boolean not null default false,
  creato_da_id   text references public.utenti(id) on delete set null,
  creato_da_nome text,
  creato_at      timestamptz not null default now()
);
create index if not exists eventi_quando  on public.eventi (quando);
create index if not exists eventi_azienda on public.eventi (azienda_id);

-- I partecipanti (persone del team) di un evento.
create table if not exists public.evento_partecipanti (
  evento_id text not null references public.eventi(id) on delete cascade,
  utente_id text not null references public.utenti(id) on delete cascade,
  primary key (evento_id, utente_id)
);

-- ── COMPITI (le cose "entro il", col padre facoltativo) ────────────────
create table if not exists public.compiti (
  id              text primary key,
  titolo          text not null,
  entro_data      date not null,           -- va fatto ENTRO questo giorno
  assegnato_a     text references public.utenti(id) on delete set null,
  assegnato_nome  text,
  collegato_tipo  text check (collegato_tipo in
                    ('azienda','contatto','servizio','preventivo','voce_preventivo')),
  collegato_id    text,
  collegato_nome  text,
  azienda_id      text references public.aziende(id) on delete set null,
  azienda_nome    text,
  progetto_id     text references public.progetti(id) on delete set null,
  preventivo_id   text references public.preventivi(id) on delete set null,
  servizio_codice text references public.servizi(id) on delete set null,
  area            text check (area in ('grafica','marketing','sviluppo')),
  ore_stimate     numeric(8,2),
  ore_effettive   numeric(8,2),            -- obbligatorie alla conclusione
  concluso_at     timestamptz,
  note            text,
  fatto           boolean not null default false,
  creato_da_id    text references public.utenti(id) on delete set null,
  creato_da_nome  text,
  creato_at       timestamptz not null default now()
);
create index if not exists compiti_entro     on public.compiti (entro_data) where not fatto;
create index if not exists compiti_assegnato on public.compiti (assegnato_a) where not fatto;

-- Le voci delle check-list del compito (avvio bloccante, chiusura per l'ok
-- definitivo; le vecchie liste uniche valgono come chiusura).
create table if not exists public.compito_checklist (
  compito_id text not null references public.compiti(id) on delete cascade,
  tipo       text not null check (tipo in ('avvio','chiusura')),
  ordine     integer not null default 0,
  testo      text not null,
  fatto      boolean not null default false,
  primary key (compito_id, tipo, ordine)
);

-- ── REGOLE DI ACCESSO ──────────────────────────────────────────────────
alter table public.progetti            enable row level security;
alter table public.progetto_sezioni    enable row level security;
alter table public.progetto_step       enable row level security;
alter table public.eventi              enable row level security;
alter table public.evento_partecipanti enable row level security;
alter table public.compiti             enable row level security;
alter table public.compito_checklist   enable row level security;

do $$
declare t text;
begin
  foreach t in array array['progetti','progetto_sezioni','progetto_step',
                           'eventi','evento_partecipanti','compiti','compito_checklist']
  loop
    execute format('drop policy if exists "%s_lettura" on public.%I', t, t);
    execute format(
      'create policy "%s_lettura" on public.%I for select to authenticated using (true)', t, t);
    execute format('drop policy if exists "%s_scrittura" on public.%I', t, t);
    execute format(
      'create policy "%s_scrittura" on public.%I for all to authenticated
         using (public.e_amministratore()) with check (public.e_amministratore())', t, t);
  end loop;
end;
$$;

-- ── CONTROLLO FINALE ───────────────────────────────────────────────────
select
  c.relname        as tabella,
  c.relrowsecurity as protetta,
  (select count(*) from pg_policies p
     where p.schemaname = 'public' and p.tablename = c.relname) as regole
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('progetti','progetto_sezioni','progetto_step',
                    'eventi','evento_partecipanti','compiti','compito_checklist')
order by c.relname;
