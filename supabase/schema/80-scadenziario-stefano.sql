-- BLOCCO 80 — LO SCADENZIARIO DI STEFANO (10/10/2026)
--
-- Richiesta dell'utente: uno scadenziario suo (fisco, commercialista, banca,
-- fornitori, clienti, team, assicurazioni…) dentro il CRM, nel menù solo per
-- lui. Le tabelle seguono lo schema che ha portato (scadenziario-scalaweb/v1)
-- con tre ritocchi per stare nel CRM:
--   · il responsabile è una PERSONA DEL TEAM (responsabile_id → utenti), così
--     la scadenza diventa un compito nel suo calendario;
--   · i timbri si chiamano come nel resto del CRM (creato_at, aggiornato_at,
--     creato_da_id / _nome, fatto_da_id / _nome);
--   · le regole: legge e scrive SOLO l'utente di Stefano
--   · come nel CRM, la scadenza si lega a un'azienda o a un contatto
--     (collegato_tipo / _id / _nome, azienda_id / _nome), oppure a una
--     descrizione libera (controparte).
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

create table if not exists public.scadenze_attivita (
  id                 text primary key,
  titolo             text not null,
  area               text not null default 'Altro',
  frequenza          text not null check (frequenza in ('mensile','trimestrale','annuale','settimanale','mensile_nth','una_tantum','da_definire')),
  giorno             smallint check (giorno between 1 and 31),
  giorno_settimana   smallint check (giorno_settimana between 1 and 7),
  nth                smallint check (nth in (1,2,3,4,-1)),
  mesi               smallint[] not null default '{}',
  data               date,
  responsabile_id    text references public.utenti(id) on delete set null,
  responsabile_nome  text,
  collegato_tipo     text,
  collegato_id       text,
  collegato_nome     text,
  azienda_id         text,
  azienda_nome       text,
  controparte        text,
  importo            numeric(12,2),
  prova_richiesta    boolean not null default false,
  note               text,
  attiva             boolean not null default true,
  dal                date not null default current_date,
  creato_da_id       text,
  creato_da_nome     text,
  creato_at          timestamptz not null default now(),
  aggiornato_at      timestamptz not null default now()
);

create table if not exists public.scadenze_esecuzioni (
  id             text primary key,
  attivita_id    text not null references public.scadenze_attivita(id) on delete cascade,
  titolo         text,
  area           text,
  periodo        text not null,
  scadenza       date not null,
  stato          text not null check (stato in ('fatto','non_dovuto')),
  fatto_il       timestamptz not null default now(),
  fatto_da_id    text,
  fatto_da_nome  text,
  riferimento    text,
  importo        numeric(12,2),
  nota           text,
  unique (attivita_id, periodo)
);

create index if not exists scadenze_esecuzioni_scadenza_idx on public.scadenze_esecuzioni (scadenza);
create index if not exists scadenze_attivita_area_idx on public.scadenze_attivita (area) where attiva;

drop trigger if exists tocca_scadenze_attivita on public.scadenze_attivita;
create trigger tocca_scadenze_attivita before update on public.scadenze_attivita
  for each row execute function public.tocca_aggiornato();

alter table public.scadenze_attivita   enable row level security;
alter table public.scadenze_esecuzioni enable row level security;

-- SOLO STEFANO legge e scrive
drop policy if exists "scadenze_attivita_stefano" on public.scadenze_attivita;
create policy "scadenze_attivita_stefano" on public.scadenze_attivita
  for all to authenticated
  using (public.utente_corrente() = 'ad042d22-211b-441a-830a-eeb24688daf0')
  with check (public.utente_corrente() = 'ad042d22-211b-441a-830a-eeb24688daf0');

drop policy if exists "scadenze_esecuzioni_stefano" on public.scadenze_esecuzioni;
create policy "scadenze_esecuzioni_stefano" on public.scadenze_esecuzioni
  for all to authenticated
  using (public.utente_corrente() = 'ad042d22-211b-441a-830a-eeb24688daf0')
  with check (public.utente_corrente() = 'ad042d22-211b-441a-830a-eeb24688daf0');

-- I pagamenti segnati fatti senza la prova (come nella pagina di prima)
create or replace view public.scadenze_senza_prova
with (security_invoker = true) as
select e.*
from public.scadenze_esecuzioni e
join public.scadenze_attivita a on a.id = e.attivita_id
where e.stato = 'fatto'
  and a.prova_richiesta
  and coalesce(trim(e.riferimento), '') = '';

-- controllo: le due tabelle e le loro regole
select tablename as tabella, count(*) as regole
from pg_policies
where schemaname = 'public' and tablename in ('scadenze_attivita','scadenze_esecuzioni')
group by tablename
order by tablename;
