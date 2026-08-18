-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 1 — PERSONE E ACCESSI
-- Da: src/lib/team-store.ts · specializzazioni-store.ts · gruppi-store.ts
--
-- Sono le fondamenta: tutto il resto (chi ha creato una scheda, a chi è
-- assegnato un progetto, chi vede cosa) punta qui.
-- Si lancia nel SQL Editor di Supabase. È scritto per poter essere rilanciato
-- senza danni: crea solo ciò che manca.
-- ═══════════════════════════════════════════════════════════════════════

-- Aggiorna da sé la data di ultima modifica delle righe. Serve a tutti i
-- blocchi, quindi nasce qui.
create or replace function public.tocca_aggiornato()
returns trigger
language plpgsql
as $$
begin
  new.aggiornato_at = now();
  return new;
end;
$$;

-- ── UTENTI ─────────────────────────────────────────────────────────────
-- L'id resta quello di adesso ("diletta", "kristal", "ceo"…): è il nome con
-- cui il CRM li chiama dappertutto. `auth_id` è il collegamento al login di
-- Supabase, e resta vuoto finché non accendiamo gli accessi veri.
create table if not exists public.utenti (
  id             text primary key,
  auth_id        uuid unique references auth.users(id) on delete set null,
  nome           text not null,
  email          text,
  ruolo          text not null default 'operativo'
                 check (ruolo in ('venditore','responsabile','operativo','admin')),
  -- passepartout: vede tutto il CRM qualunque cosa dica il suo gruppo
  accesso_totale boolean not null default false,
  -- colore personale nel calendario: uno per persona, non si ripete
  colore         text,
  attivo         boolean not null default true,
  creato_at      timestamptz not null default now(),
  aggiornato_at  timestamptz not null default now()
);
create unique index if not exists utenti_colore_unico
  on public.utenti (colore) where colore is not null;
create index if not exists utenti_ruolo on public.utenti (ruolo);

drop trigger if exists tocca_utenti on public.utenti;
create trigger tocca_utenti before update on public.utenti
  for each row execute function public.tocca_aggiornato();

-- ── SPECIALIZZAZIONI ───────────────────────────────────────────────────
-- Le competenze con cui si instrada il lavoro (grafica, marketing…).
-- Anagrafica gestita dal capo: si aggiungono e si rinominano.
create table if not exists public.specializzazioni (
  id        text primary key,          -- slug: "grafica", "foto-e-video"
  nome      text not null,
  creato_at timestamptz not null default now()
);

-- Chi ha quali specializzazioni (un utente può averne più d'una).
create table if not exists public.utente_specializzazioni (
  utente_id           text not null references public.utenti(id) on delete cascade,
  specializzazione_id text not null references public.specializzazioni(id) on delete cascade,
  primary key (utente_id, specializzazione_id)
);

-- ── GRUPPI ─────────────────────────────────────────────────────────────
-- I gruppi principali sono anche i gruppi di ACCESSO: dicono quali voci di
-- menù vedono i loro membri (`gruppo_sezioni`) e di che tipo di utenti si
-- tratta (`livello`). Un gruppo può essere sotto-gruppo di un altro.
create table if not exists public.gruppi (
  id        text primary key,
  nome      text not null,
  padre_id  text references public.gruppi(id) on delete set null,
  livello   text check (livello in ('venditore','responsabile','operativo','admin')),
  creato_at timestamptz not null default now(),
  -- un gruppo non può essere padre di se stesso
  constraint gruppo_non_padre_di_se check (padre_id is null or padre_id <> id)
);
create index if not exists gruppi_padre on public.gruppi (padre_id);

create table if not exists public.gruppo_membri (
  gruppo_id text not null references public.gruppi(id) on delete cascade,
  utente_id text not null references public.utenti(id) on delete cascade,
  primary key (gruppo_id, utente_id)
);

-- Le voci di menù aperte a un gruppo. Una riga per sezione: così si legge a
-- occhio nel pannello di Supabase e l'elenco è controllato.
create table if not exists public.gruppo_sezioni (
  gruppo_id text not null references public.gruppi(id) on delete cascade,
  sezione   text not null check (sezione in (
              'oggi','calendario','contatti','aziende','prodotti',
              'preventivi','report','assistenza','super-admin')),
  primary key (gruppo_id, sezione)
);

-- ── CHI SONO IO (serve alle regole di accesso) ─────────────────────────
-- Funzioni "security definer": leggono la tabella utenti scavalcando le
-- regole, altrimenti una regola che interroga `utenti` chiamerebbe se stessa
-- all'infinito.
create or replace function public.utente_corrente()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select id from public.utenti where auth_id = auth.uid() limit 1;
$$;

create or replace function public.e_amministratore()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select ruolo = 'admin' or accesso_totale
       from public.utenti where auth_id = auth.uid() limit 1),
    false);
$$;

-- ── REGOLE DI ACCESSO (RLS) ────────────────────────────────────────────
-- Acceso su tutto: senza regola esplicita nessuno legge niente. Per ora chi
-- ha fatto il login legge l'anagrafica di sistema, e solo la Proprietà (o chi
-- ha il passepartout) la modifica. Le regole fini arrivano coi blocchi dei
-- dati veri.
alter table public.utenti                 enable row level security;
alter table public.specializzazioni       enable row level security;
alter table public.utente_specializzazioni enable row level security;
alter table public.gruppi                 enable row level security;
alter table public.gruppo_membri          enable row level security;
alter table public.gruppo_sezioni         enable row level security;

do $$
declare t text;
begin
  foreach t in array array['utenti','specializzazioni','utente_specializzazioni',
                           'gruppi','gruppo_membri','gruppo_sezioni']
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
-- Quello che compare qui sotto dopo il Run è la prova che il blocco è a posto.
select
  c.relname                                as tabella,
  c.relrowsecurity                         as protetta,
  (select count(*) from pg_policies p
     where p.schemaname = 'public' and p.tablename = c.relname) as regole
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('utenti','specializzazioni','utente_specializzazioni',
                    'gruppi','gruppo_membri','gruppo_sezioni')
order by c.relname;
