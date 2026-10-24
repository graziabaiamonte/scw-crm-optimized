-- BLOCCO 107 — LA COMMESSA: FOTOGRAFIA E REVISIONI (24/10/2026)
--
-- Fase 1 del checkup, decisione D1 = A: il preventivo accettato È la
-- commessa. All accettazione il CRM ne fotografa le voci (quantità, prezzi,
-- sconti, durata) e ogni modifica salvata dopo diventa una revisione con
-- chi, quando, motivo e cosa è cambiato voce per voce.
-- UNA RIGA PER REVISIONE: due persone che salvano insieme lasciano due
-- revisioni, nessuna si perde.
--  · numero: 0 = fotografia di partenza, poi 1, 2, 3...
--  · tipo: partenza | accettazione | revisione
--  · stato: valida | in_attesa | rifiutata (le ultime due per il passo 2,
--    la conferma della Proprietà)
-- Niente legame forzato col preventivo (come il diario delle note).
--
-- In fondo: la fotografia di partenza dei preventivi già accettati, com
-- erano oggi. Le modifiche fatte prima non si possono ricostruire.
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

create table if not exists public.preventivo_revisioni (
  id              text primary key,
  preventivo_id   text not null,
  numero          integer not null default 0,
  tipo            text not null default 'revisione',
  motivo_tipo     text,
  motivo          text,
  stato           text not null default 'valida',
  voci            jsonb not null default '[]'::jsonb,
  durata_mesi     integer,
  sconto_pct      numeric,
  differenze      jsonb,
  deciso_da_id    text,
  deciso_da_nome  text,
  deciso_at       timestamptz,
  creato_da_id    text,
  creato_da_nome  text,
  creato_at       timestamptz not null default now(),
  aggiornato_at   timestamptz not null default now()
);

create index if not exists preventivo_revisioni_preventivo on public.preventivo_revisioni (preventivo_id, numero);

drop trigger if exists tocca_preventivo_revisioni on public.preventivo_revisioni;
create trigger tocca_preventivo_revisioni before update on public.preventivo_revisioni
  for each row execute function public.tocca_aggiornato();

alter table public.preventivo_revisioni enable row level security;

drop policy if exists "preventivo_revisioni_lettura" on public.preventivo_revisioni;
create policy "preventivo_revisioni_lettura" on public.preventivo_revisioni
  for select to authenticated using (true);
drop policy if exists "preventivo_revisioni_scrittura" on public.preventivo_revisioni;
create policy "preventivo_revisioni_scrittura" on public.preventivo_revisioni
  for all to authenticated
  using (public.utente_corrente() is not null)
  with check (public.utente_corrente() is not null);

-- il canale live avvisa i colleghi quando arriva una revisione nuova
alter publication supabase_realtime add table public.preventivo_revisioni;

-- LA FOTOGRAFIA DI PARTENZA dei preventivi già accettati (situazione di oggi)
insert into public.preventivo_revisioni (id, preventivo_id, numero, tipo, motivo, stato, voci, durata_mesi, sconto_pct, creato_da_nome, creato_at)
select
  'partenza-' || p.id,
  p.id,
  0,
  'partenza',
  'Situazione al 24/10/2026 (le modifiche di prima non sono registrate)',
  'valida',
  coalesce(
    (select jsonb_agg(
       jsonb_strip_nulls(jsonb_build_object(
         'id', r.id,
         'codice', r.codice,
         'nome', r.nome,
         'ricorrenza', r.ricorrenza,
         'prezzoNetto', r.prezzo_netto,
         'quantita', r.quantita,
         'scontoPct', nullif(r.sconto_pct, 0)
       )) order by r.ordine)
     from public.preventivo_righe r
     where r.preventivo_id = p.id),
    '[]'::jsonb),
  p.durata_mesi,
  coalesce(p.sconto_pct, 0),
  'CRM',
  now()
from public.preventivi p
where p.stato = 'accettato'
on conflict (id) do nothing;

-- controllo: quante fotografie di partenza (devono essere quanti gli accettati)
select
  (select count(*) from public.preventivi where stato = 'accettato') as accettati,
  (select count(*) from public.preventivo_revisioni where tipo = 'partenza') as fotografie;
