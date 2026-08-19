-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 13 — LE FONDAMENTA DEI REPORT (19/08/2026)
--
-- Nato dall'analisi dei 6 Excel aziendali: le caselle che al CRM mancavano
-- per pensionarli, più le tabelle del nuovo modulo Report + widget.
--   · catalogo: «È una campagna» + piattaforma (contrassegno VERO, mai
--     dedotto dal nome);
--   · progetti: i numeri della campagna del mese (jsonb);
--   · aziende: monte ore mensile + dati di fatturazione;
--   · contatti: la ricorrenza commerciale (compleanno…);
--   · piani: l'obiettivo (dal PED);
--   · notifiche: la chiave anti-doppione delle notifiche automatiche;
--   · COSTI: fatture fornitori/varie/campagne per azienda (il pezzo che
--     mancava al Rendiconto) — li vede solo Proprietà/Amministrazione;
--   · REPORT e WIDGET: le definizioni salvate (ognuno i suoi, condivisione
--     mirata, l'amministratore vede tutto).
-- ═══════════════════════════════════════════════════════════════════════

-- ── catalogo: il contrassegno campagna ─────────────────────────────────
alter table public.servizi
  add column if not exists campagna boolean not null default false,
  add column if not exists piattaforma text;

-- ── progetti: i dati vivi della campagna del mese ──────────────────────
-- (un oggetto solo: obiettivo, dal, al, budget, spesa, impression, click,
-- conversioni, valoreConv, cplTarget — i KPI non si salvano mai)
alter table public.progetti
  add column if not exists campagna jsonb;

-- ── aziende: monte ore + dati di fatturazione ──────────────────────────
alter table public.aziende
  add column if not exists ore_mese numeric(8,2),
  add column if not exists partita_iva text,
  add column if not exists codice_fiscale text,
  add column if not exists codice_sdi text,
  add column if not exists pec_fatturazione text,
  add column if not exists sede_via text,
  add column if not exists sede_cap text,
  add column if not exists sede_citta text,
  add column if not exists sede_provincia text,
  add column if not exists sede_nazione text,
  add column if not exists iban text,
  add column if not exists condizioni_pagamento text,
  add column if not exists iva_default text;

-- ── contatti: la ricorrenza commerciale ────────────────────────────────
alter table public.contatti
  add column if not exists ricorrenza_data date,
  add column if not exists ricorrenza_tipo text
    check (ricorrenza_tipo is null or
           ricorrenza_tipo in ('compleanno','onomastico','anniversario','altro'));

-- ── piani: l'obiettivo del mese ────────────────────────────────────────
alter table public.piani
  add column if not exists obiettivo text;

-- ── notifiche: la chiave anti-doppione (ricorrenze: una all'anno) ──────
alter table public.notifiche
  add column if not exists chiave text;
create unique index if not exists notifiche_chiave_unica
  on public.notifiche (chiave) where chiave is not null;

-- ── COSTI ESTERNI: le uscite attribuite a un'azienda ───────────────────
create table if not exists public.costi (
  id             text primary key,
  azienda_id     text not null references public.aziende(id) on delete cascade,
  azienda_nome   text,
  data           date not null,
  importo        numeric(12,2) not null,
  descrizione    text,
  tipo           text not null default 'varie'
                 check (tipo in ('fornitore','varie','campagna')),
  progetto_id    text references public.progetti(id) on delete set null,
  creato_da_id   text,
  creato_da_nome text,
  creato_at      timestamptz not null default now()
);
create index if not exists costi_azienda on public.costi (azienda_id, data);

alter table public.costi enable row level security;

-- Sono soldi: vede e scrive SOLO Proprietà/Amministrazione (come i prezzi).
drop policy if exists "costi_lettura" on public.costi;
create policy "costi_lettura" on public.costi
  for select to authenticated
  using (
    public.ruolo_corrente() = 'responsabile'
    or public.e_amministratore()
  );
drop policy if exists "costi_scrittura" on public.costi;
create policy "costi_scrittura" on public.costi
  for all to authenticated
  using (
    public.ruolo_corrente() = 'responsabile'
    or public.e_amministratore()
  )
  with check (
    public.ruolo_corrente() = 'responsabile'
    or public.e_amministratore()
  );

-- ── REPORT: le definizioni salvate ─────────────────────────────────────
create table if not exists public.report (
  id             text primary key,
  nome           text not null,
  tipologia      text,                         -- raggruppamento libero
  fonte          text not null,                -- da quale contenitore pesca
  filtri         jsonb not null default '[]',  -- [{campo, operatore, valore}]
  raggruppa      text,                         -- campo di raggruppamento
  metrica        text,                         -- conteggio | somma
  campo_somma    text,                         -- cosa si somma (se somma)
  colonne        text[] not null default '{}', -- campi da vedere in tabella
  forme          text[] not null default '{tabella}', -- grafico/tabella/lista
  condiviso_con  text[] not null default '{}', -- utenti con cui è condiviso
  proprietario   text not null references public.utenti(id) on delete cascade,
  creato_at      timestamptz not null default now()
);

alter table public.report enable row level security;

-- Ognuno i suoi + quelli condivisi con lui; l'amministratore tutti.
drop policy if exists "report_lettura" on public.report;
create policy "report_lettura" on public.report
  for select to authenticated
  using (
    proprietario = public.utente_corrente()
    or public.utente_corrente() = any (condiviso_con)
    or public.e_amministratore()
  );
-- Scrive il proprietario; l'amministratore può crearne per chiunque.
drop policy if exists "report_scrittura" on public.report;
create policy "report_scrittura" on public.report
  for all to authenticated
  using (
    proprietario = public.utente_corrente()
    or public.e_amministratore()
  )
  with check (
    proprietario = public.utente_corrente()
    or public.e_amministratore()
  );

-- ── WIDGET: i riquadri della dashboard «Oggi», personali ───────────────
create table if not exists public.widget (
  id           text primary key,
  nome         text not null,                 -- nome customizzato dall'utente
  report_id    text not null references public.report(id) on delete cascade,
  forma        text not null default 'tabella'
               check (forma in ('grafico','tabella','lista','totale')),
  ordine       integer not null default 0,
  proprietario text not null references public.utenti(id) on delete cascade,
  creato_at    timestamptz not null default now()
);

alter table public.widget enable row level security;

drop policy if exists "widget_tutto" on public.widget;
create policy "widget_tutto" on public.widget
  for all to authenticated
  using (
    proprietario = public.utente_corrente()
    or public.e_amministratore()
  )
  with check (
    proprietario = public.utente_corrente()
    or public.e_amministratore()
  );

-- ── il canale live per le tabelle nuove ────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['costi','report','widget']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then
      null; -- già nel canale: bene così
    end;
  end loop;
end;
$$;

-- controllo: le tre tabelle nuove esistono e hanno le regole
select tablename as tabella,
       count(*) as regole
from pg_policies
where schemaname = 'public' and tablename in ('costi','report','widget')
group by tablename
order by tablename;
