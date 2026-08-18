-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 6 — IL CONTORNO
-- Da: notifiche-store.ts · tickets-store.ts · impostazioni-store.ts ·
--     password-store.ts (cassaforte) · progressivi-store.ts
--
-- NON si migra: `crm-preventivo-draft` (la bozza in composizione resta nel
-- browser di chi la sta scrivendo) · `crm-avanzamento` (il vecchio modulo
-- Produzione, cancellato) · `crm-venditori` (superato dal team: nessun dato).
-- Richiede i BLOCCHI 1 e 2.
-- ═══════════════════════════════════════════════════════════════════════

-- ── NOTIFICHE (la campana 🔔) ──────────────────────────────────────────
create table if not exists public.notifiche (
  id          text primary key,
  tipo        text not null check (tipo in ('task','compito','nota','evento','ticket',
                                            'azienda','contatto','servizio','preventivo','password')),
  testo       text not null,
  da_nome     text,
  -- destinatari e chi ha letto: elenchi di id utente. Restano elenchi
  -- (niente tabella di collegamento): una notifica è usa-e-getta.
  per_ids     text[] not null default '{}',
  letto_da    text[] not null default '{}',
  gruppo_nome text,
  href        text,
  creato_at   timestamptz not null default now()
);
create index if not exists notifiche_creato on public.notifiche (creato_at desc);

-- ── COMUNICAZIONI (i ticket) ───────────────────────────────────────────
create table if not exists public.ticket (
  id             text primary key,
  titolo         text not null,
  collegato_tipo text check (collegato_tipo in
                   ('azienda','contatto','servizio','preventivo','voce_preventivo')),
  collegato_id   text,
  collegato_nome text,
  azienda_id     text references public.aziende(id) on delete set null,
  azienda_nome   text,
  descrizione    text,
  stato          text not null default 'aperto'
                 check (stato in ('aperto','in_lavorazione','chiuso')),
  priorita       text not null default 'media' check (priorita in ('alta','media','bassa')),
  chiuso_at      timestamptz,
  creato_da_id   text references public.utenti(id) on delete set null,
  creato_da_nome text,
  creato_at      timestamptz not null default now()
);
create index if not exists ticket_stato   on public.ticket (stato);
create index if not exists ticket_azienda on public.ticket (azienda_id);

-- La cronologia della gestione del ticket.
create table if not exists public.ticket_commenti (
  id        text primary key,
  ticket_id text not null references public.ticket(id) on delete cascade,
  testo     text not null,
  da_id     text references public.utenti(id) on delete set null,
  da_nome   text not null,
  creato_at timestamptz not null default now()
);
create index if not exists commenti_ticket on public.ticket_commenti (ticket_id, creato_at);

-- ── IMPOSTAZIONI (una riga per voce: si aggiunge senza toccare lo schema) ──
create table if not exists public.impostazioni (
  chiave    text primary key,      -- "sharepointUrl", "msTenantId"…
  valore    text,
  aggiornato_at timestamptz not null default now()
);

drop trigger if exists tocca_impostazioni on public.impostazioni;
create trigger tocca_impostazioni before update on public.impostazioni
  for each row execute function public.tocca_aggiornato();

-- ── CASSAFORTE (le credenziali dei clienti) ────────────────────────────
-- ⚠️ Il CRM le tiene già oggi in chiaro nel browser; qui restano in chiaro
-- ma protette dalle regole (le legge solo chi entra). La cifratura vera è
-- un passo suo, da fare quando c'è il login.
create table if not exists public.cassaforte (
  id            text primary key,
  piattaforma   text not null,
  link          text,
  utente        text,
  email         text,
  password      text,
  telefono      text,
  note          text,
  azienda_id    text references public.aziende(id) on delete set null,
  azienda_nome  text,
  contatto_id   text references public.contatti(id) on delete set null,
  contatto_nome text,
  creato_at     timestamptz not null default now(),
  aggiornato_at timestamptz not null default now()
);
create index if not exists cassaforte_azienda on public.cassaforte (azienda_id);

drop trigger if exists tocca_cassaforte on public.cassaforte;
create trigger tocca_cassaforte before update on public.cassaforte
  for each row execute function public.tocca_aggiornato();

-- ── NUMERI PROGRESSIVI (AZ-0014, PS-0091…) ─────────────────────────────
create table if not exists public.progressivi (
  registro text primary key check (registro in ('aziende','contatti','servizi',
                                                'preventivi','ticket')),
  ultimo   integer not null default 0
);

-- ── REGOLE DI ACCESSO ──────────────────────────────────────────────────
alter table public.notifiche       enable row level security;
alter table public.ticket          enable row level security;
alter table public.ticket_commenti enable row level security;
alter table public.impostazioni    enable row level security;
alter table public.cassaforte      enable row level security;
alter table public.progressivi     enable row level security;

do $$
declare t text;
begin
  foreach t in array array['notifiche','ticket','ticket_commenti',
                           'impostazioni','cassaforte','progressivi']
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

-- ── CONTROLLO FINALE (blocchi 5 e 6 insieme) ───────────────────────────
select
  c.relname        as tabella,
  c.relrowsecurity as protetta,
  (select count(*) from pg_policies p
     where p.schemaname = 'public' and p.tablename = c.relname) as regole
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('piani','piano_righe',
                    'notifiche','ticket','ticket_commenti',
                    'impostazioni','cassaforte','progressivi')
order by c.relname;
