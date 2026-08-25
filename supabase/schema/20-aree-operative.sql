-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 20 — LE AREE OPERATIVE (25/08/2026)
-- Le aree di Scalaweb (Privacy, Siti Web, Grafica, Business Intelligence…
-- i nomi si decideranno strada facendo: per questo sono un elenco gestito,
-- rinominabile). Ogni CONTATTO può stare in una o più aree: servono a
-- MIRARE le newsletter («manda a tutti quelli di Privacy»).
-- ⚠️ Da lanciare SUBITO dopo la pubblicazione: senza, la spinta di
-- contatti e aree va in spia rossa.
-- ═══════════════════════════════════════════════════════════════════════

create table if not exists public.aree_operative (
  id        text primary key,
  nome      text not null,
  creato_at timestamptz not null default now()
);

-- il contatto porta gli ID delle sue aree (rinominare un'area non tocca
-- nessun contatto)
alter table public.contatti
  add column if not exists aree_operative text[] not null default '{}';

-- ── regole di accesso: lettura per chi è entrato, scrittura per gli attivi
alter table public.aree_operative enable row level security;
drop policy if exists "aree_operative_lettura" on public.aree_operative;
create policy "aree_operative_lettura" on public.aree_operative
  for select to authenticated using (true);
-- anagrafica di GOVERNO (si gestisce da Super Admin): scrive solo
-- l'amministratore, tutti gli altri leggono e scelgono
drop policy if exists "aree_operative_scrittura" on public.aree_operative;
create policy "aree_operative_scrittura" on public.aree_operative
  for all to authenticated
  using (public.e_amministratore())
  with check (public.e_amministratore());

-- ── il canale live avvisa anche per le aree
do $$
begin
  execute 'alter publication supabase_realtime add table public.aree_operative';
exception when duplicate_object then
  null;
end;
$$;

-- controllo: la tabella e la colonna nuova devono comparire
select 'aree_operative' as cosa, count(*) as righe from public.aree_operative
union all
select 'colonna contatti', count(*) from information_schema.columns
 where table_schema = 'public' and table_name = 'contatti'
   and column_name = 'aree_operative';
