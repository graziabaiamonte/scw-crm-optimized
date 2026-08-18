-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 2 — AZIENDE E CONTATTI
-- Da: contatti-store.ts · persone-store.ts · interazioni-store.ts ·
--     note-store.ts · documenti-store.ts
--
-- ATTENZIONE AI NOMI: nel menù del CRM «Aziende» sono le schede di
-- `contatti-store` (quelle con le zone Contatti/Clienti/Partner/Fornitori)
-- e «Contatti» sono le PERSONE dentro l'azienda, cioè `persone-store`.
-- Le tabelle seguono il menù, che è quello che si legge a video:
--   aziende  ⇐ contatti-store
--   contatti ⇐ persone-store
--
-- Richiede il BLOCCO 1 (usa la tabella utenti e i gruppi).
-- ═══════════════════════════════════════════════════════════════════════

-- ── AZIENDE ────────────────────────────────────────────────────────────
-- Una scheda per azienda/lead. `relazione` è la ZONA in cui sta: si nasce
-- "contatto" e si diventa cliente, partner o fornitore.
create table if not exists public.aziende (
  id                  text primary key,
  nome                text not null,        -- il referente principale
  azienda             text,                 -- ragione sociale
  telefono            text,
  email               text,
  settori             text[] not null default '{}',
  settore             text,                 -- (storico) scritto a mano
  -- indirizzo: la stringa leggibile più i pezzi compilabili a mano
  indirizzo           text,
  via                 text,
  citta               text,
  provincia           text,
  cap                 text,
  lat                 double precision,
  lng                 double precision,
  tipo                text not null default 'lead'
                      check (tipo in ('lead','chiamare','incontrare','da_fare')),
  relazione           text not null default 'contatto'
                      check (relazione in ('contatto','cliente','partner','fornitore')),
  stage               text check (stage in ('nuovo','contattato','appuntamento',
                                            'proposta','vinto','perso')),
  venditore_id        text references public.utenti(id) on delete set null,
  quando              timestamptz,          -- appuntamento/chiamata/scadenza
  note                text,
  -- classificazione del lead
  fonte               text check (fonte in ('passaparola','sito','fiera','chiamata',
                                            'social','campagna','import','altro')),
  temperatura         text check (temperatura in ('caldo','tiepido','freddo')),
  valore_potenziale   numeric(12,2),
  motivo_perdita      text,
  tags                text[] not null default '{}',
  cliente_dal         timestamptz,          -- quando è diventato cliente
  -- tappe dei piani mensili su misura per questo cliente: se ci sono
  -- vincono su quelle del servizio
  giorni_preparazione integer check (giorni_preparazione > 0),
  giorni_ok_cliente   integer check (giorni_ok_cliente > 0),
  -- gruppo aziendale: questa azienda è "membro di" un'altra del CRM
  membro_di_id        text references public.aziende(id) on delete set null,
  fatto               boolean not null default false,
  creato_da_id        text references public.utenti(id) on delete set null,
  creato_da_nome      text,                 -- fotografia del nome di allora
  creato_at           timestamptz not null default now(),
  aggiornato_at       timestamptz not null default now(),
  constraint azienda_non_membro_di_se check (membro_di_id is null or membro_di_id <> id)
);
create index if not exists aziende_relazione on public.aziende (relazione);
create index if not exists aziende_stage     on public.aziende (stage);
create index if not exists aziende_venditore on public.aziende (venditore_id);
create index if not exists aziende_membro_di on public.aziende (membro_di_id);

drop trigger if exists tocca_aziende on public.aziende;
create trigger tocca_aziende before update on public.aziende
  for each row execute function public.tocca_aggiornato();

-- ── CONTATTI (le persone dentro l'azienda) ─────────────────────────────
create table if not exists public.contatti (
  id             text primary key,
  nome           text not null,
  azienda_id     text references public.aziende(id) on delete set null,
  azienda_nome   text,                     -- fotografia leggibile
  ruolo          text,                     -- "Titolare", "Resp. marketing"…
  telefono       text,
  email          text,
  note           text,
  assegnato_a    text references public.utenti(id) on delete set null,
  creato_da_id   text references public.utenti(id) on delete set null,
  creato_da_nome text,
  creato_at      timestamptz not null default now(),
  aggiornato_at  timestamptz not null default now()
);
create index if not exists contatti_azienda on public.contatti (azienda_id);

drop trigger if exists tocca_contatti on public.contatti;
create trigger tocca_contatti before update on public.contatti
  for each row execute function public.tocca_aggiornato();

-- ── CHI SEGUE COSA («Assegnato a») ─────────────────────────────────────
-- Vale per QUALSIASI scheda (azienda, servizio, progetto, piano…) e può
-- puntare a una persona OPPURE a un gruppo: nel CRM i due convivono nello
-- stesso campo. Nasce qui perché la usa già l'anagrafica, e la riusano i
-- blocchi successivi.
create table if not exists public.assegnati (
  contesto_tipo text not null check (contesto_tipo in
                  ('azienda','contatto','preventivo','ticket','servizio',
                   'progetto','piano')),
  contesto_id   text not null,
  utente_id     text references public.utenti(id) on delete cascade,
  gruppo_id     text references public.gruppi(id) on delete cascade,
  creato_at     timestamptz not null default now(),
  -- o una persona o un gruppo: mai tutti e due, mai nessuno dei due
  constraint assegnato_persona_o_gruppo check (
    (utente_id is not null and gruppo_id is null) or
    (utente_id is null and gruppo_id is not null))
);
create unique index if not exists assegnati_unico on public.assegnati
  (contesto_tipo, contesto_id, coalesce(utente_id,''), coalesce(gruppo_id,''));
create index if not exists assegnati_contesto on public.assegnati (contesto_tipo, contesto_id);

-- ── INTERAZIONI (la storia dei contatti con l'azienda) ─────────────────
create table if not exists public.interazioni (
  id         text primary key,
  azienda_id text not null references public.aziende(id) on delete cascade,
  tipo       text not null check (tipo in ('chiamata','email','whatsapp','nota')),
  testo      text,
  data       timestamptz not null default now(),
  creato_at  timestamptz not null default now()
);
create index if not exists interazioni_azienda on public.interazioni (azienda_id, data desc);

-- ── NOTE FRA PERSONE ───────────────────────────────────────────────────
-- Un messaggio interno da una persona a un'altra; se ha una data compare
-- quel giorno nel calendario di chi la riceve.
create table if not exists public.note (
  id        text primary key,
  testo     text not null,
  da_id     text references public.utenti(id) on delete set null,
  da_nome   text not null,
  a_id      text references public.utenti(id) on delete cascade,
  a_nome    text not null,
  quando    timestamptz,
  cliente   text,                          -- riferimento libero a un cliente
  letta     boolean not null default false,
  creato_at timestamptz not null default now()
);
create index if not exists note_destinatario on public.note (a_id, letta);

-- ── DOCUMENTI (solo LINK a SharePoint, nessun file qui dentro) ─────────
create table if not exists public.documenti (
  id               text primary key,
  link             text not null,
  nome             text not null,
  descrizione      text,
  contesto_tipo    text not null check (contesto_tipo in
                     ('azienda','contatto','preventivo','ticket','servizio')),
  contesto_id      text not null,
  aggiunto_da_id   text references public.utenti(id) on delete set null,
  aggiunto_da_nome text,
  creato_at        timestamptz not null default now()
);
create index if not exists documenti_contesto on public.documenti (contesto_tipo, contesto_id);

-- ── REGOLE DI ACCESSO ──────────────────────────────────────────────────
-- Come nel blocco 1: chi ha fatto il login legge, la Proprietà scrive.
-- Le regole fini (i Fornitori solo a direttore e capo, il venditore che vede
-- i suoi) si aggiungono quando accendiamo il login vero, tutte insieme.
alter table public.aziende     enable row level security;
alter table public.contatti    enable row level security;
alter table public.assegnati   enable row level security;
alter table public.interazioni enable row level security;
alter table public.note        enable row level security;
alter table public.documenti   enable row level security;

do $$
declare t text;
begin
  foreach t in array array['aziende','contatti','assegnati','interazioni','note','documenti']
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
  and c.relname in ('aziende','contatti','assegnati','interazioni','note','documenti')
order by c.relname;
