-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 24 — IL DIARIO DELLE MODIFICHE (02/09/2026)
--
-- Ogni volta che si mette mano a qualcosa di gia' calendarizzato — uno
-- step, la consegna di un progetto, un compito, un appuntamento — resta
-- scritto COSA e' cambiato, da cosa a cosa, chi l'ha fatto e (se lo
-- scrive) perche'.
--
-- LA STORICITA' E' IL PUNTO. Una data che balla tre volte racconta
-- qualcosa che una nota sola, riscritta sopra ogni volta, cancellerebbe.
-- Qui restano tutte e tre le righe: un domani, rivedendo un progetto, si
-- legge la sua storia invece del solo ultimo stato.
--
-- `da` e `a` sono TESTO e non date: cosi' lo stesso diario tiene «12/09 →
-- 19/09» e «"Bozza grafica" → "Bozza grafica esecutiva"». Chi legge vuole
-- sapere cos'e' cambiato, non di che tipo era il dato.
--
-- LA MOTIVAZIONE E' FACOLTATIVA: la modifica si registra comunque. Un
-- campo obbligatorio su un gesto che si fa venti volte al giorno lo si
-- aggira scrivendo «x». Resta scritto cos'e' cambiato e per mano di chi,
-- che e' gia' l'informazione principale.
-- ═══════════════════════════════════════════════════════════════════════

create table if not exists public.modifiche (
  id             uuid primary key,
  -- step | consegna | compito | evento
  tipo           text not null,
  -- l'id della cosa toccata (step, progetto, compito, evento)
  riferimento_id text not null,
  -- il progetto a cui appartiene, quando ce n'e' uno
  lavoro_id      text,
  -- nome e cliente copiati qui: il diario si legge senza dover andare a
  -- cercare la cosa modificata, che intanto potrebbe non esserci piu'
  titolo         text,
  cliente        text,
  -- data | descrizione | durata | stato
  cosa           text not null,
  da             text,
  a              text,
  motivo         text,
  chi_id         text,
  chi_nome       text,
  creato_at      timestamptz not null default now()
);

create index if not exists modifiche_riferimento
  on public.modifiche (riferimento_id, creato_at desc);
create index if not exists modifiche_lavoro
  on public.modifiche (lavoro_id, creato_at desc);
create index if not exists modifiche_quando
  on public.modifiche (creato_at desc);

-- ── REGOLE DI ACCESSO ──────────────────────────────────────────────────
-- Il diario lo legge e lo scrive chi e' entrato: e' il registro di
-- squadra, non un archivio riservato. Cancellare NO: uno storico che si
-- puo' ripulire non e' uno storico.
alter table public.modifiche enable row level security;

drop policy if exists "modifiche_lettura" on public.modifiche;
create policy "modifiche_lettura" on public.modifiche
  for select to authenticated using (true);

drop policy if exists "modifiche_inserimento" on public.modifiche;
create policy "modifiche_inserimento" on public.modifiche
  for insert to authenticated with check (true);

-- il motivo si puo' aggiungere o correggere: arriva subito dopo la
-- modifica, e capita di volerlo sistemare
drop policy if exists "modifiche_aggiornamento" on public.modifiche;
create policy "modifiche_aggiornamento" on public.modifiche
  for update to authenticated using (true) with check (true);

-- ── controllo ──────────────────────────────────────────────────────────
select 'modifiche' as tabella, count(*) as righe from public.modifiche;
