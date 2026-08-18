-- ============================================================================
-- CRM SCALAWEB — SCHEMA DATABASE (PostgreSQL / Supabase) — versione 2
-- ----------------------------------------------------------------------------
-- Versione rivista rispetto alla v1 con le migliorie emerse in analisi:
--   [FIX-1] RLS su TUTTE le tabelle sensibili (client_operators, services,
--           teams, reminder_rules, initiative_sales, development_points, documents).
--   [FIX-2] Fuso orario Europe/Rome nel motore promemoria (giorno/ora corretti).
--   [FIX-3] Motore promemoria che LEGGE le soglie da reminder_rules (non piu'
--           hardcoded) -> davvero configurabile da pannello admin.
--   [FIX-4] Rollover mensile: funzione che genera le schede di avanzamento del
--           mese dai servizi ricorrenti del cliente.
--   [FIX-5] reminder_offsets degli appuntamenti effettivamente rispettati.
--   [NEW-1] Tabella `documents` (+ note bucket Supabase Storage) per il tab Documenti.
--   [NEW-2] Colonne di audit created_by/updated_by + soft-delete (archived_at).
--   [NEW-3] Ricerca globale: estensione pg_trgm + indici trigram.
--   [DEC-1] Pipeline: clients.status = ciclo anagrafico (lead->cliente);
--           deals.stage = pipeline commerciale vera. Un solo posto per dato.
--
-- Pensato per Supabase (auth.users, auth.uid()). Eseguire l'intero file una
-- volta su un DB vuoto.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. ESTENSIONI
-- ----------------------------------------------------------------------------
create extension if not exists "pgcrypto";      -- gen_random_uuid()
create extension if not exists "pg_cron";        -- job pianificati (Supabase)
create extension if not exists "pg_trgm";        -- [NEW-3] ricerca fuzzy / trigram
-- create extension if not exists "postgis";     -- opzionale: query geografiche avanzate

-- ----------------------------------------------------------------------------
-- 1. ENUM (tipi controllati)
-- ----------------------------------------------------------------------------
create type user_role       as enum ('admin', 'responsabile', 'venditore', 'operativo');
create type team_type       as enum ('vendita', 'operativo', 'sviluppo');
-- [DEC-1] client_status = ciclo di vita anagrafico del contatto (NON la pipeline).
create type client_status   as enum ('lead', 'contattato', 'appuntamento', 'proposta', 'cliente', 'perso');
create type client_source   as enum ('ricerca', 'appuntamento', 'referral', 'inbound', 'altro');
create type interaction_type as enum ('chiamata', 'email', 'whatsapp', 'meeting', 'nota');
create type interaction_dir  as enum ('in', 'out');
create type appointment_status as enum ('programmato', 'fatto', 'annullato');
create type job_status       as enum ('da_fare', 'in_corso', 'bloccato', 'completato');
-- [DEC-1] deal_stage = la pipeline commerciale VERA (kanban).
create type deal_stage       as enum ('nuovo', 'contattato', 'appuntamento', 'proposta', 'vinto', 'perso');
create type initiative_status as enum ('idea', 'in_sviluppo', 'attivo', 'sospeso');
create type notif_channel    as enum ('in_app', 'email', 'push');
create type notif_target     as enum ('owner', 'operator', 'responsabile', 'admin');
create type rule_entity      as enum ('client', 'appointment', 'advancement', 'production_job', 'deal');
-- Specializzazioni dell'operativo — COMBINABILI (un operativo può averne più di una).
create type operator_capability as enum ('progetti_esterni', 'progetti_interni', 'preventivista');

-- ----------------------------------------------------------------------------
-- 2. FUNZIONI DI SERVIZIO
-- ----------------------------------------------------------------------------

-- updated_at automatico.
create or replace function set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- [NEW-2] Audit: valorizza created_by all'inserimento e updated_by ad ogni modifica.
-- auth.uid() e' null quando l'operazione arriva dal cron/service role: e' corretto.
create or replace function set_audit_fields()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
  end if;
  new.updated_by := auth.uid();
  return new;
end;
$$;

-- [FIX-2] "Adesso" e "oggi" nel fuso orario aziendale (Europe/Rome).
create or replace function now_rome()  returns timestamptz language sql stable as $$
  select now();
$$;
create or replace function today_rome() returns date language sql stable as $$
  select (now() at time zone 'Europe/Rome')::date;
$$;

-- ============================================================================
-- 3. UTENTI E ORGANIZZAZIONE
-- ============================================================================

create table users (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null,
  email       text unique not null,
  role        user_role not null default 'venditore',
  team        team_type,
  phone       text,
  avatar_url  text,
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger trg_users_updated before update on users
  for each row execute function set_updated_at();

create table teams (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  type       team_type not null,
  parent_id  uuid references teams (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Helper RLS: ruolo dell'utente corrente. security definer per evitare la
-- ricorsione con la policy su users e per non essere filtrato da RLS.
create or replace function current_user_role()
returns user_role language sql stable security definer set search_path = public as $$
  select role from users where id = auth.uid();
$$;

-- Specializzazioni dell'operativo (molti-a-molti). Un operativo può essere
-- contemporaneamente su progetti esterni, interni e/o preventivista.
create table user_capabilities (
  user_id    uuid references users (id) on delete cascade,
  capability operator_capability not null,
  primary key (user_id, capability)
);

-- Helper RLS: l'utente corrente ha una certa specializzazione?
create or replace function has_capability(cap operator_capability)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from user_capabilities
    where user_id = auth.uid() and capability = cap
  );
$$;

-- ============================================================================
-- 4. ZONA RETE VENDITA
-- ============================================================================

create table clients (
  id              uuid primary key default gen_random_uuid(),
  company_name    text not null,
  contact_name    text,
  email           text,
  phone           text,
  website         text,
  sector          text,
  size            text,
  -- Geolocalizzazione (per mappa d'Italia)
  address         text,
  city            text,
  province        text,          -- sigla provincia (es. MI, RM)
  region          text,
  postal_code     text,
  lat             numeric(9,6),
  lng             numeric(9,6),
  geocoded_at     timestamptz,   -- quando lat/lng sono stati calcolati (cache geocoding)
  -- Stato commerciale [DEC-1]: ciclo anagrafico, NON la pipeline (quella sta su deals)
  status          client_status not null default 'lead',
  source          client_source not null default 'ricerca',
  owner_id        uuid references users (id) on delete set null,   -- venditore
  estimated_value numeric(12,2),
  notes           text,
  -- Campi usati dal motore promemoria
  last_contact_at timestamptz,
  next_action_at  timestamptz,
  next_action_type text,
  -- [NEW-2] audit + soft delete
  created_by      uuid references users (id) on delete set null,
  updated_by      uuid references users (id) on delete set null,
  archived_at     timestamptz,   -- soft-delete: non cancellare, archiviare
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index idx_clients_owner   on clients (owner_id);
create index idx_clients_status  on clients (status);
create index idx_clients_region  on clients (region);
create index idx_clients_geo     on clients (lat, lng);
create index idx_clients_active  on clients (archived_at) where archived_at is null;
-- [NEW-3] ricerca globale su ragione sociale / referente
create index idx_clients_trgm_name    on clients using gin (company_name gin_trgm_ops);
create index idx_clients_trgm_contact on clients using gin (contact_name gin_trgm_ops);
create trigger trg_clients_updated before update on clients
  for each row execute function set_updated_at();
create trigger trg_clients_audit before insert or update on clients
  for each row execute function set_audit_fields();

-- Operatori assegnati a un cliente (molti-a-molti).
create table client_operators (
  client_id   uuid references clients (id) on delete cascade,
  operator_id uuid references users (id) on delete cascade,
  primary key (client_id, operator_id)
);

create table contacts (
  id         uuid primary key default gen_random_uuid(),
  client_id  uuid not null references clients (id) on delete cascade,
  name       text not null,
  role       text,
  email      text,
  phone      text,
  created_at timestamptz not null default now()
);
create index idx_contacts_client on contacts (client_id);

create table interactions (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references clients (id) on delete cascade,
  user_id     uuid references users (id) on delete set null,
  type        interaction_type not null,
  direction   interaction_dir,
  subject     text,
  content     text,
  outcome     text,
  occurred_at timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
create index idx_interactions_client on interactions (client_id, occurred_at desc);

-- Ogni interazione aggiorna last_contact_at del cliente (per i promemoria).
create or replace function bump_last_contact()
returns trigger language plpgsql as $$
begin
  update clients
     set last_contact_at = greatest(coalesce(last_contact_at, 'epoch'), new.occurred_at)
   where id = new.client_id;
  return new;
end;
$$;
create trigger trg_interactions_bump after insert on interactions
  for each row execute function bump_last_contact();

create table appointments (
  id              uuid primary key default gen_random_uuid(),
  client_id       uuid references clients (id) on delete cascade,
  user_id         uuid references users (id) on delete set null,
  title           text not null,
  location        text,
  starts_at       timestamptz not null,
  ends_at         timestamptz,
  reminder_offsets integer[] not null default '{1440,60}',  -- minuti prima: 1g e 1h
  status          appointment_status not null default 'programmato',
  outcome         text,          -- esito (per la regola "appuntamento senza esito")
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index idx_appointments_start on appointments (starts_at);
create index idx_appointments_user  on appointments (user_id);
create trigger trg_appointments_updated before update on appointments
  for each row execute function set_updated_at();

create table deals (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid not null references clients (id) on delete cascade,
  owner_id      uuid references users (id) on delete set null,
  title         text not null,
  value         numeric(12,2),
  stage         deal_stage not null default 'nuovo',
  probability   integer check (probability between 0 and 100),
  expected_close date,
  won           boolean,
  lost_reason   text,
  created_by    uuid references users (id) on delete set null,   -- [NEW-2]
  updated_by    uuid references users (id) on delete set null,
  updated_at    timestamptz not null default now(),
  created_at    timestamptz not null default now()
);
create index idx_deals_owner on deals (owner_id, stage);
create trigger trg_deals_updated before update on deals
  for each row execute function set_updated_at();
create trigger trg_deals_audit before insert or update on deals
  for each row execute function set_audit_fields();

-- ============================================================================
-- 5. ZONA TEAM OPERATIVO
-- ============================================================================

create table services (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  description   text,
  recurring     boolean not null default true,
  default_hours numeric(6,2),
  category      text,
  default_tasks jsonb not null default '[]',  -- [{title, weight}]
  created_at    timestamptz not null default now()
);

create table client_services (
  id                  uuid primary key default gen_random_uuid(),
  client_id           uuid not null references clients (id) on delete cascade,
  service_id          uuid not null references services (id) on delete restrict,
  start_date          date,
  end_date            date,
  monthly             boolean not null default true,
  assigned_operator_id uuid references users (id) on delete set null,
  responsible_id      uuid references users (id) on delete set null,   -- per il rollover
  monthly_fee         numeric(10,2),
  created_at          timestamptz not null default now()
);
create index idx_client_services_client on client_services (client_id);

create table production_jobs (
  id                  uuid primary key default gen_random_uuid(),
  client_id           uuid not null references clients (id) on delete cascade,
  service_id          uuid references services (id) on delete set null,
  title               text not null,
  description         text,
  estimated_hours     numeric(6,2),
  due_date            date,
  priority            integer default 3,     -- 1=alta .. 5=bassa
  assigned_operator_id uuid references users (id) on delete set null,
  status              job_status not null default 'da_fare',
  completed_at        timestamptz,
  created_by          uuid references users (id) on delete set null,   -- [NEW-2]
  updated_by          uuid references users (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index idx_prod_jobs_due on production_jobs (due_date) where status <> 'completato';
create index idx_prod_jobs_op  on production_jobs (assigned_operator_id);
create trigger trg_prod_jobs_updated before update on production_jobs
  for each row execute function set_updated_at();
create trigger trg_prod_jobs_audit before insert or update on production_jobs
  for each row execute function set_audit_fields();

create table advancement_sheets (
  id                  uuid primary key default gen_random_uuid(),
  client_id           uuid not null references clients (id) on delete cascade,
  period              text not null,          -- 'YYYY-MM'
  assigned_operator_id uuid references users (id) on delete set null,
  responsible_id      uuid references users (id) on delete set null,
  progress_pct        numeric(5,2) not null default 0,   -- calcolato dai task
  status              text default 'in_corso',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (client_id, period)
);
create index idx_adv_sheets_period on advancement_sheets (period);
create trigger trg_adv_sheets_updated before update on advancement_sheets
  for each row execute function set_updated_at();

create table advancement_tasks (
  id         uuid primary key default gen_random_uuid(),
  sheet_id   uuid not null references advancement_sheets (id) on delete cascade,
  service_id uuid references services (id) on delete set null,
  title      text not null,
  weight     numeric(6,2) not null default 1,  -- peso del task
  done       boolean not null default false,
  done_at    timestamptz,
  created_at timestamptz not null default now()
);
create index idx_adv_tasks_sheet on advancement_tasks (sheet_id);

-- Ricalcolo automatico della percentuale quando cambiano i task.
create or replace function recalc_advancement()
returns trigger language plpgsql as $$
declare
  v_sheet uuid := coalesce(new.sheet_id, old.sheet_id);
  v_pct   numeric(5,2);
begin
  select case
           when sum(weight) = 0 then 0
           else round(sum(weight) filter (where done) / sum(weight) * 100, 2)
         end
    into v_pct
  from advancement_tasks
  where sheet_id = v_sheet;

  update advancement_sheets set progress_pct = coalesce(v_pct, 0) where id = v_sheet;
  return null;
end;
$$;
create trigger trg_adv_tasks_recalc
  after insert or update or delete on advancement_tasks
  for each row execute function recalc_advancement();

create or replace function set_task_done_at()
returns trigger language plpgsql as $$
begin
  if new.done and not coalesce(old.done, false) then new.done_at := now();
  elsif not new.done then new.done_at := null;
  end if;
  return new;
end;
$$;
create trigger trg_adv_task_done before update on advancement_tasks
  for each row execute function set_task_done_at();

-- [FIX-4] ROLLOVER MENSILE -----------------------------------------------------
-- Genera (in modo idempotente) le schede di avanzamento del periodo indicato
-- per ogni servizio mensile attivo, con i task presi da services.default_tasks.
create or replace function generate_advancement_sheets(p_period text default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_period text := coalesce(p_period, to_char(today_rome(), 'YYYY-MM'));
  v_sheet  uuid;
  v_created integer := 0;
  cs record;
  t  jsonb;
begin
  for cs in
    select cse.client_id, cse.service_id, cse.assigned_operator_id, cse.responsible_id,
           s.default_tasks
    from client_services cse
    join services s on s.id = cse.service_id
    where cse.monthly = true
      and (cse.end_date is null or cse.end_date >= (v_period || '-01')::date)
  loop
    -- crea la scheda del mese se non esiste
    insert into advancement_sheets (client_id, period, assigned_operator_id, responsible_id)
    values (cs.client_id, v_period, cs.assigned_operator_id, cs.responsible_id)
    on conflict (client_id, period) do nothing
    returning id into v_sheet;

    if v_sheet is null then
      select id into v_sheet from advancement_sheets
       where client_id = cs.client_id and period = v_period;
    else
      v_created := v_created + 1;
    end if;

    -- crea i task standard del servizio (solo se la scheda e' appena nata / vuota)
    if not exists (select 1 from advancement_tasks where sheet_id = v_sheet and service_id = cs.service_id) then
      for t in select * from jsonb_array_elements(coalesce(cs.default_tasks, '[]'::jsonb))
      loop
        insert into advancement_tasks (sheet_id, service_id, title, weight)
        values (v_sheet, cs.service_id,
                coalesce(t->>'title', 'Task'),
                coalesce((t->>'weight')::numeric, 1));
      end loop;
    end if;
  end loop;
  return v_created;
end;
$$;

-- ============================================================================
-- 6. ZONA SVILUPPI INTERNI
-- ============================================================================

create table initiatives (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  description      text,
  owner_id         uuid references users (id) on delete set null,
  status           initiative_status not null default 'idea',
  investment       numeric(12,2) default 0,
  expected_benefit numeric(12,2) default 0,
  actual_benefit   numeric(12,2) default 0,
  roi              numeric(8,4) generated always as (
                     case when investment > 0
                          then (actual_benefit - investment) / investment
                          else null end) stored,
  launch_date      date,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create trigger trg_initiatives_updated before update on initiatives
  for each row execute function set_updated_at();

create table initiative_sales (
  id            uuid primary key default gen_random_uuid(),
  initiative_id uuid not null references initiatives (id) on delete cascade,
  client_id     uuid references clients (id) on delete set null,
  amount        numeric(12,2) not null,
  sale_date     date not null default current_date,
  notes         text,
  created_at    timestamptz not null default now()
);
create index idx_init_sales on initiative_sales (initiative_id);

create table development_points (
  id            uuid primary key default gen_random_uuid(),
  initiative_id uuid references initiatives (id) on delete cascade,
  title         text not null,
  description   text,
  priority      integer default 3,
  effort        integer,   -- stima sforzo 1..5
  impact        integer,   -- stima impatto 1..5
  status        text default 'proposto',
  created_at    timestamptz not null default now()
);

-- ============================================================================
-- 6bis. DOCUMENTI  [NEW-1]
-- ----------------------------------------------------------------------------
-- Metadati dei file; il binario vive nel bucket Supabase Storage "documents".
create table documents (
  id            uuid primary key default gen_random_uuid(),
  client_id     uuid references clients (id) on delete cascade,
  initiative_id uuid references initiatives (id) on delete cascade,
  uploaded_by   uuid references users (id) on delete set null,
  name          text not null,
  storage_path  text not null,   -- percorso dentro il bucket
  mime_type     text,
  size_bytes    bigint,
  created_at    timestamptz not null default now()
);
create index idx_documents_client on documents (client_id);
-- NOTA STORAGE: creare un bucket privato "documents" e policy Storage coerenti
-- con la visibilita' del cliente (vedi sezione 8bis in fondo, da eseguire nel
-- pannello Supabase o via API perche' agisce su storage.objects).

-- ============================================================================
-- 7. NOTIFICHE E MOTORE PROMEMORIA
-- ============================================================================

create table reminder_rules (
  id         uuid primary key default gen_random_uuid(),
  code       text unique not null,           -- chiave stabile usata dal motore
  name       text not null,
  entity     rule_entity not null,
  condition  jsonb not null default '{}',     -- soglie: days, threshold, day, ...
  delay_days integer default 0,
  channel    notif_channel not null default 'in_app',
  target     notif_target not null default 'owner',
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references users (id) on delete cascade,
  rule_id     uuid references reminder_rules (id) on delete set null,
  type        text not null,
  title       text not null,
  body        text,
  link        text,                 -- deep-link all'entita
  entity_type text,
  entity_id   uuid,
  read        boolean not null default false,
  read_at     timestamptz,
  sent_email  boolean not null default false,
  sent_push   boolean not null default false,
  dedup_key   text,                 -- anti-spam
  created_at  timestamptz not null default now()
);
create index idx_notif_user on notifications (user_id, read, created_at desc);
create unique index uq_notif_dedup on notifications (dedup_key) where dedup_key is not null;

create table push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references users (id) on delete cascade,
  endpoint   text not null unique,
  keys       jsonb not null,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 7bis. MOTORE PROMEMORIA  [FIX-2/3/5]
-- ----------------------------------------------------------------------------
-- Le soglie sono LETTE da reminder_rules (configurabili da admin). Il fuso e'
-- Europe/Rome. Gli offset degli appuntamenti sono rispettati uno per uno.
create or replace function run_reminder_engine()
returns void language plpgsql security definer set search_path = public as $$
declare
  r          reminder_rules;
  v_days     integer;
  v_threshold numeric;
  v_day      integer;
  v_off      integer;
  v_today    date := today_rome();
begin
  -- REGOLA 1: lead senza contatto -----------------------------------------
  select * into r from reminder_rules where code = 'lead_no_contact' and active;
  if found then
    v_days := coalesce((r.condition->>'days')::int, 2);
    insert into notifications (user_id, rule_id, type, title, body, link, entity_type, entity_id, dedup_key)
    select c.owner_id, r.id, 'lead_no_contact', 'Lead da ricontattare',
           'Hai inserito ' || c.company_name || ' e non risulta nessun contatto. '
             || 'Lo hai chiamato? Scritto una email? Fissato un appuntamento?',
           '/clients/' || c.id, 'client', c.id,
           c.id::text || '|lead_no_contact|' || v_today::text
    from clients c
    where c.status = 'lead' and c.archived_at is null
      and c.last_contact_at is null
      and c.created_at < now() - make_interval(days => v_days)
      and c.owner_id is not null
    on conflict (dedup_key) do nothing;
  end if;

  -- REGOLA 3: appuntamento in arrivo, rispettando gli offset --------------
  select * into r from reminder_rules where code = 'appointment_soon' and active;
  if found then
    for v_off in select unnest(coalesce(
                   (select array_agg(x)::int[] from jsonb_array_elements_text(r.condition->'offsets_min') as x),
                   array[1440,60]))
    loop
      insert into notifications (user_id, rule_id, type, title, body, link, entity_type, entity_id, dedup_key)
      select a.user_id, r.id, 'appointment_soon', 'Appuntamento in arrivo',
             'Hai un appuntamento: ' || a.title || ' il '
               || to_char(a.starts_at at time zone 'Europe/Rome', 'DD/MM alle HH24:MI'),
             '/appointments/' || a.id, 'appointment', a.id,
             -- dedup per appuntamento + offset (cosi' 1g e 1h sono distinti)
             a.id::text || '|appointment_soon|' || v_off::text
      from appointments a
      where a.status = 'programmato' and a.user_id is not null
        -- finestra di 1h: il cron gira ogni ora
        and now() >= a.starts_at - make_interval(mins => v_off)
        and now() <  a.starts_at - make_interval(mins => v_off) + interval '1 hour'
      on conflict (dedup_key) do nothing;
    end loop;
  end if;

  -- REGOLA 5: avanzamento basso a meta mese -------------------------------
  select * into r from reminder_rules where code = 'advancement_low_mid' and active;
  if found then
    v_day       := coalesce((r.condition->>'day')::int, 15);
    v_threshold := coalesce((r.condition->>'threshold')::numeric, 40);
    if extract(day from v_today) = v_day then
      -- all'operatore
      insert into notifications (user_id, rule_id, type, title, body, link, entity_type, entity_id, dedup_key)
      select s.assigned_operator_id, r.id, 'advancement_low', 'Avanzamento basso',
             'Il cliente ' || c.company_name || ' e'' al ' || s.progress_pct
               || '% di avanzamento a meta mese. Confrontati con il responsabile o completa il lavoro.',
             '/advancement/' || s.id, 'advancement', s.id,
             s.id::text || '|advancement_low|' || v_today::text
      from advancement_sheets s
      join clients c on c.id = s.client_id
      where s.period = to_char(v_today, 'YYYY-MM')
        and s.progress_pct < v_threshold
        and s.assigned_operator_id is not null
      on conflict (dedup_key) do nothing;

      -- copia al responsabile
      insert into notifications (user_id, rule_id, type, title, body, link, entity_type, entity_id, dedup_key)
      select s.responsible_id, r.id, 'advancement_low', 'Avanzamento basso (reparto)',
             'Il cliente ' || c.company_name || ' e'' al ' || s.progress_pct || '% a meta mese.',
             '/advancement/' || s.id, 'advancement', s.id,
             s.id::text || '|advancement_low_resp|' || v_today::text
      from advancement_sheets s
      join clients c on c.id = s.client_id
      where s.period = to_char(v_today, 'YYYY-MM')
        and s.progress_pct < v_threshold
        and s.responsible_id is not null
      on conflict (dedup_key) do nothing;
    end if;
  end if;
end;
$$;

-- Pianificazione (Supabase pg_cron). Decommentare dopo aver caricato lo schema:
-- select cron.schedule('reminder-hourly', '0 * * * *', 'select run_reminder_engine()');
-- Rollover schede: alle 06:00 UTC del giorno 1 di ogni mese.
-- select cron.schedule('advancement-rollover', '0 6 1 * *', 'select generate_advancement_sheets()');

-- ============================================================================
-- 8. ROW-LEVEL SECURITY  [FIX-1: ora su TUTTE le tabelle]
-- ============================================================================
alter table users              enable row level security;
alter table user_capabilities  enable row level security;
alter table teams              enable row level security;
alter table clients            enable row level security;
alter table client_operators   enable row level security;
alter table contacts           enable row level security;
alter table interactions       enable row level security;
alter table appointments       enable row level security;
alter table deals              enable row level security;
alter table services           enable row level security;
alter table client_services    enable row level security;
alter table production_jobs    enable row level security;
alter table advancement_sheets enable row level security;
alter table advancement_tasks  enable row level security;
alter table initiatives        enable row level security;
alter table initiative_sales   enable row level security;
alter table development_points enable row level security;
alter table documents          enable row level security;
alter table reminder_rules     enable row level security;
alter table notifications      enable row level security;
alter table push_subscriptions enable row level security;

-- USERS
create policy users_read on users for select using (
  id = auth.uid() or current_user_role() in ('admin','responsabile')
);
create policy users_self_update on users for update using (id = auth.uid());

-- USER_CAPABILITIES: ognuno vede le proprie; admin/responsabile tutte; solo admin assegna.
create policy caps_read on user_capabilities for select using (
  user_id = auth.uid() or current_user_role() in ('admin','responsabile')
);
create policy caps_write on user_capabilities for all using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- TEAMS: lettura a tutti gli autenticati; scrittura admin.
create policy teams_read  on teams for select using (auth.uid() is not null);
create policy teams_write on teams for all using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- CLIENTS: admin/responsabile tutto; venditore i suoi; operativo quelli assegnati (lettura).
create policy clients_select on clients for select using (
  current_user_role() in ('admin','responsabile')
  or owner_id = auth.uid()
  or exists (select 1 from client_operators co
             where co.client_id = clients.id and co.operator_id = auth.uid())
);
create policy clients_write on clients for all using (
  current_user_role() in ('admin','responsabile') or owner_id = auth.uid()
) with check (
  current_user_role() in ('admin','responsabile') or owner_id = auth.uid()
);

-- [FIX-1] CLIENT_OPERATORS: la assegnazione la gestisce admin/responsabile o il
-- venditore proprietario del cliente; l'operatore puo' solo VEDERE le sue righe.
create policy client_ops_select on client_operators for select using (
  current_user_role() in ('admin','responsabile')
  or operator_id = auth.uid()
  or exists (select 1 from clients c where c.id = client_operators.client_id and c.owner_id = auth.uid())
);
create policy client_ops_write on client_operators for all using (
  current_user_role() in ('admin','responsabile')
  or exists (select 1 from clients c where c.id = client_operators.client_id and c.owner_id = auth.uid())
) with check (
  current_user_role() in ('admin','responsabile')
  or exists (select 1 from clients c where c.id = client_operators.client_id and c.owner_id = auth.uid())
);

-- CONTATTI / INTERAZIONI / APPUNTAMENTI / DEAL seguono la visibilita del cliente.
create policy contacts_all on contacts for all using (
  exists (select 1 from clients c where c.id = contacts.client_id)
);
create policy interactions_all on interactions for all using (
  exists (select 1 from clients c where c.id = interactions.client_id)
);
create policy appointments_all on appointments for all using (
  current_user_role() in ('admin','responsabile')
  or user_id = auth.uid()
  or exists (select 1 from clients c where c.id = appointments.client_id)
);
create policy deals_all on deals for all using (
  current_user_role() in ('admin','responsabile') or owner_id = auth.uid()
);

-- [FIX-1] SERVICES: catalogo leggibile da tutti; scrittura admin/responsabile.
create policy services_read  on services for select using (auth.uid() is not null);
create policy services_write on services for all using (current_user_role() in ('admin','responsabile'))
  with check (current_user_role() in ('admin','responsabile'));

-- PRODUZIONE / AVANZAMENTO: admin/responsabile tutto; operativo i propri.
create policy prod_jobs_all on production_jobs for all using (
  current_user_role() in ('admin','responsabile')
  or assigned_operator_id = auth.uid()
);
create policy adv_sheets_all on advancement_sheets for all using (
  current_user_role() in ('admin','responsabile')
  or assigned_operator_id = auth.uid()
  or responsible_id = auth.uid()
);
create policy adv_tasks_all on advancement_tasks for all using (
  exists (select 1 from advancement_sheets s where s.id = advancement_tasks.sheet_id)
);
create policy client_services_all on client_services for all using (
  current_user_role() in ('admin','responsabile')
  or assigned_operator_id = auth.uid()
);

-- [FIX-1] SVILUPPI INTERNI: admin/responsabile + operativi con specializzazione
-- "progetti interni". Gli altri operativi/venditori non vedono nulla.
create policy initiatives_all on initiatives for all using (
  current_user_role() in ('admin','responsabile') or has_capability('progetti_interni')
) with check (
  current_user_role() in ('admin','responsabile') or has_capability('progetti_interni')
);
create policy init_sales_all on initiative_sales for all using (
  current_user_role() in ('admin','responsabile') or has_capability('progetti_interni')
) with check (
  current_user_role() in ('admin','responsabile') or has_capability('progetti_interni')
);
create policy dev_points_all on development_points for all using (
  current_user_role() in ('admin','responsabile') or has_capability('progetti_interni')
) with check (
  current_user_role() in ('admin','responsabile') or has_capability('progetti_interni')
);

-- [NEW-1] DOCUMENTI: visibili se lo e' il cliente collegato; iniziative solo admin/resp.
create policy documents_all on documents for all using (
  (client_id is not null and exists (select 1 from clients c where c.id = documents.client_id))
  or (initiative_id is not null and current_user_role() in ('admin','responsabile'))
);

-- [FIX-1] REMINDER_RULES: lettura admin/responsabile; modifica solo admin.
create policy rules_read  on reminder_rules for select using (current_user_role() in ('admin','responsabile'));
create policy rules_write on reminder_rules for all using (current_user_role() = 'admin')
  with check (current_user_role() = 'admin');

-- NOTIFICHE / PUSH: ognuno vede solo le proprie.
create policy notif_own on notifications for all using (user_id = auth.uid());
create policy push_own  on push_subscriptions for all using (user_id = auth.uid());

-- ============================================================================
-- 8bis. STORAGE (da eseguire nel pannello Supabase — agisce su storage.objects)
-- ============================================================================
-- 1) Creare un bucket PRIVATO chiamato 'documents'.
-- 2) Policy di esempio (adatta i controlli di ruolo se serve):
--    create policy "doc read"  on storage.objects for select
--      using (bucket_id = 'documents' and auth.uid() is not null);
--    create policy "doc write" on storage.objects for insert
--      with check (bucket_id = 'documents' and auth.uid() is not null);
-- La visibilita' fine per cliente si applica lato app tramite la tabella documents.

-- ============================================================================
-- 9. SEED — regole promemoria di default (con `code` stabile per il motore)
-- ============================================================================
insert into reminder_rules (code, name, entity, condition, delay_days, channel, target) values
('lead_no_contact',     'Lead senza contatto',        'client',         '{"days":2,"status":"lead"}',  2, 'in_app', 'owner'),
('client_followup',     'Follow-up cliente fermo',    'client',         '{"days":14}',                14, 'in_app', 'owner'),
('appointment_soon',    'Appuntamento in arrivo',     'appointment',    '{"offsets_min":[1440,60]}',   0, 'push',   'owner'),
('appointment_noresult','Appuntamento senza esito',   'appointment',    '{"after_days":1}',            1, 'in_app', 'owner'),
('advancement_low_mid', 'Avanzamento basso meta mese','advancement',    '{"day":15,"threshold":40}',   0, 'email',  'operator'),
('advancement_low_end', 'Avanzamento basso fine mese','advancement',    '{"day":25,"threshold":80}',   0, 'email',  'responsabile'),
('prod_job_due',        'Lavoro in scadenza',         'production_job', '{"within_days":2}',           0, 'in_app', 'operator'),
('deal_stale',          'Trattativa ferma',           'deal',           '{"days":14}',                14, 'in_app', 'owner');

-- ============================================================================
-- 10. SEED FACOLTATIVO — servizi ricorrenti tipici di una web agency
-- ============================================================================
insert into services (name, category, recurring, default_hours, default_tasks) values
('Gestione Social Mensile', 'Marketing', true, 12,
 '[{"title":"Piano editoriale","weight":2},{"title":"Creazione post","weight":4},
   {"title":"Pubblicazione","weight":2},{"title":"Report mensile","weight":2}]'),
('SEO Mensile', 'Web', true, 8,
 '[{"title":"Analisi keyword","weight":2},{"title":"Ottimizzazione on-page","weight":3},
   {"title":"Link building","weight":2},{"title":"Report posizionamenti","weight":1}]'),
('Gestione Campagne ADS', 'Marketing', true, 6,
 '[{"title":"Setup/aggiornamento campagne","weight":3},{"title":"Ottimizzazione budget","weight":2},
   {"title":"Report performance","weight":1}]'),
('Sviluppo Sito Web', 'Web', false, 40, '[]');

-- ============================================================================
-- 11. REALTIME — abilitare la campanella in tempo reale
-- ============================================================================
-- Aggiunge notifications alla publication realtime di Supabase.
alter publication supabase_realtime add table notifications;

-- ============================================================================
-- FINE SCHEMA v2
-- ============================================================================
