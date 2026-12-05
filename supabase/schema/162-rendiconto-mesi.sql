-- BLOCCO 162 — IL RENDICONTO «COME L'EXCEL» (05/12/2026)
--
-- Richiesta della Proprietà: un rendiconto più manuale, impostato come il
-- vecchio Excel «Rendiconto CLIENTI SW1». Per ogni cliente e mese una riga:
--  · ore     : le ore giuste scritte a mano (vuoto = valgono quelle del CRM)
--  · pagato  : quanto ha pagato il cliente, imponibile, nel mese dell'incasso
--  · costi   : fornitori esterni scritti a mano  [{id, importo, descrizione}]
--  · varie   : spese varie scritte a mano        [{id, importo, descrizione}]
--  · ordini  : le scelte sui costi degli ordini fornitori {idCosto: true/false}
--  · origine : 'excel' = numeri importati dal vecchio Excel (blocco 163)
-- id = <azienda_id>:<YYYY-MM>. Solo la Proprietà (e_amministratore).
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza doppio dollaro e senza punto e virgola dentro i testi.

create table if not exists public.rendiconto_mesi (
  id              text primary key,
  azienda_id      text not null,
  azienda_nome    text,
  mese            text not null check (mese ~ '^[0-9]{4}-[0-9]{2}$'),
  ore             numeric,
  pagato          numeric,
  costi           jsonb not null default '[]'::jsonb,
  varie           jsonb not null default '[]'::jsonb,
  ordini          jsonb not null default '{}'::jsonb,
  origine         text,
  nota            text,
  creato_da_id    text,
  creato_da_nome  text,
  creato_at       timestamptz not null default now(),
  aggiornato_at   timestamptz
);

create index if not exists rendiconto_mesi_azienda on public.rendiconto_mesi (azienda_id);
create index if not exists rendiconto_mesi_mese on public.rendiconto_mesi (mese);

drop trigger if exists tocca_rendiconto_mesi on public.rendiconto_mesi;
create trigger tocca_rendiconto_mesi before update on public.rendiconto_mesi
  for each row execute function public.tocca_aggiornato();

alter table public.rendiconto_mesi enable row level security;
revoke all on public.rendiconto_mesi from anon;

drop policy if exists "rendiconto_mesi_proprieta" on public.rendiconto_mesi;
create policy "rendiconto_mesi_proprieta" on public.rendiconto_mesi
  for all to authenticated
  using (public.e_amministratore())
  with check (public.e_amministratore());

alter publication supabase_realtime add table public.rendiconto_mesi;

-- controllo: la tabella c'è (attese 0 righe) e la regola è una
select
  (select count(*) from public.rendiconto_mesi) as righe,
  (select count(*) from pg_policies where tablename = 'rendiconto_mesi') as regole;
