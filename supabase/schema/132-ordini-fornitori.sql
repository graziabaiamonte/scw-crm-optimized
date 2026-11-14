-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 132 — GLI ORDINI AI FORNITORI (14/11/2026)
--
-- La zona «Ordini fornitori»: le richieste d'ordine che Scalaweb manda ai
-- suoi fornitori (fotografi, collaboratori, servizi esterni), con il PDF
-- uguale al modello cartaceo «Ordine FSW». La numerazione riparte da
-- FSW 0035 (l'ultimo fatto a mano è il 0034 del 04/02/2025).
--
-- Una riga per ordine; le voci dell'ordine stanno nella colonna «righe»
-- (elenco JSON: descrizione, data, consegna entro, importo).
--
-- L'ORDINE È LEGATO AL PREVENTIVO mandato al cliente (preventivo_id, e se
-- serve la sua voce, riga_id): così si traccia ordine → preventivo, e il
-- CRM scrive da solo il COSTO dell'ordine fra i costi di quel preventivo
-- (colonna nuova costi.ordine_id). Margine della commessa, Redditività,
-- Control Room e conto del cliente lo contano senza scriverlo due volte.
-- Sono soldi: li vede e li scrive solo la Proprietà.
--
-- Da lanciare PRIMA della pubblicazione.
-- ═══════════════════════════════════════════════════════════════════════

create table if not exists public.ordini_fornitori (
  id              text primary key,
  numero          integer not null check (numero > 0),
  data            date not null,
  fornitore_id    text,
  fornitore_nome  text,
  azienda_id      text,
  azienda_nome    text,
  preventivo_id   text,
  riga_id         text,
  righe           jsonb not null default '[]'::jsonb,
  iva             numeric not null default 22 check (iva >= 0),
  pagamento       text not null default 'unatantum' check (pagamento in ('unatantum', 'periodico')),
  note            text,
  profast         boolean not null default true,
  stato           text not null default 'bozza' check (stato in ('bozza', 'inviato', 'accettato', 'consegnato', 'fatturato', 'pagato', 'annullato')),
  consegnato_il   date,
  creato_da_id    text,
  creato_da_nome  text,
  creato_at       timestamptz not null default now(),
  aggiornato_at   timestamptz
);

-- due ordini con lo stesso numero non devono esistere
create unique index if not exists ordini_fornitori_numero on public.ordini_fornitori (numero);
create index if not exists ordini_fornitori_fornitore on public.ordini_fornitori (fornitore_id);

-- (se la tabella esistesse già senza il preventivo)
alter table public.ordini_fornitori add column if not exists preventivo_id text;
alter table public.ordini_fornitori add column if not exists riga_id text;
create index if not exists ordini_fornitori_preventivo on public.ordini_fornitori (preventivo_id);

-- Il costo scritto dal CRM per un ordine porta il numero di quell'ordine
alter table public.costi add column if not exists ordine_id text;

drop trigger if exists tocca_ordini_fornitori on public.ordini_fornitori;
create trigger tocca_ordini_fornitori before update on public.ordini_fornitori
  for each row execute function public.tocca_aggiornato();

alter table public.ordini_fornitori enable row level security;
revoke all on public.ordini_fornitori from anon;

drop policy if exists "ordini_fornitori_proprieta" on public.ordini_fornitori;
create policy "ordini_fornitori_proprieta" on public.ordini_fornitori
  for all to authenticated
  using (public.e_amministratore())
  with check (public.e_amministratore());

alter publication supabase_realtime add table public.ordini_fornitori;

-- IL MODELLO DELL'ORDINE: i testi fissi del PDF (termini e condizioni,
-- programma ProFast, nota sotto le voci) e l'immagine di TIMBRO E FIRMA di
-- Scalaweb. Si cambiano da Super Admin. Tabella a parte e solo per la
-- Proprietà: la firma non deve poterla scaricare chiunque entri nel CRM.
create table if not exists public.ordini_modello (
  chiave         text primary key,
  valore         text,
  aggiornato_at  timestamptz not null default now()
);

drop trigger if exists tocca_ordini_modello on public.ordini_modello;
create trigger tocca_ordini_modello before update on public.ordini_modello
  for each row execute function public.tocca_aggiornato();

alter table public.ordini_modello enable row level security;
revoke all on public.ordini_modello from anon;

drop policy if exists "ordini_modello_proprieta" on public.ordini_modello;
create policy "ordini_modello_proprieta" on public.ordini_modello
  for all to authenticated
  using (public.e_amministratore())
  with check (public.e_amministratore());

alter publication supabase_realtime add table public.ordini_modello;

-- La nuova voce di menu «Ordini fornitori» diventa lecita per i gruppi…
alter table public.gruppo_sezioni drop constraint if exists gruppo_sezioni_sezione_check;

alter table public.gruppo_sezioni add constraint gruppo_sezioni_sezione_check check (sezione in ('oggi','calendario','contatti','aziende','prodotti','preventivi','report','assistenza','newsletter','vendite','bandi','ordini','super-admin'));

-- …e si accende subito ai gruppi della Proprietà
insert into public.gruppo_sezioni (gruppo_id, sezione) select g.id, 'ordini' from public.gruppi g where g.padre_id is null and g.livello = 'admin' on conflict do nothing;

-- Controllo: tabella pronta (0 ordini) e voce accesa ai gruppi della Proprietà
select
  (select count(*) from public.ordini_fornitori) as ordini,
  (select count(*) from public.ordini_modello) as testi_modello,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'costi' and column_name = 'ordine_id') as colonna_costi_ordine,
  (select count(*) from public.gruppo_sezioni where sezione = 'ordini') as gruppi_con_la_voce;
