-- BLOCCO 96 — L'ECONOMIA DEI LAVORI: COSTI ORARI E INCASSI (17/10/2026)
--
-- Richiesta dell'utente: «quanto ci costa un progetto in base ai tempi dei
-- ragazzi e a quanto lo vendiamo, con la spunta se è già stato pagato».
--  · costi_orari : il costo di un'ora di ogni persona (id = id della
--    persona). Senza riga vale 35 €/h.
--  · incassi     : lo stato di pagamento di una voce da incassare.
--    id = <riga_id>:<periodo> · periodo = '2026-10' (canoni) oppure
--    'acconto' / 'saldo' (una tantum). Esiste solo quando si segna
--    qualcosa: senza riga la voce è «da pagare».
-- Le vede e le scrive SOLO la Proprietà (e_amministratore, che vuole anche
-- la verifica in due passaggi).
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.
-- Scritto senza $$ e senza ; dentro i testi.

create table if not exists public.costi_orari (
  id              text primary key,
  persona_nome    text,
  costo_orario    numeric not null default 35 check (costo_orario >= 0),
  creato_da_id    text,
  creato_da_nome  text,
  creato_at       timestamptz not null default now(),
  aggiornato_at   timestamptz
);

create table if not exists public.incassi (
  id              text primary key,
  preventivo_id   text not null,
  riga_id         text not null,
  periodo         text not null,
  importo_dovuto  numeric check (importo_dovuto >= 0),
  importo_pagato  numeric check (importo_pagato >= 0),
  pagato_il       date,
  nota            text,
  creato_da_id    text,
  creato_da_nome  text,
  creato_at       timestamptz not null default now(),
  aggiornato_at   timestamptz
);

create index if not exists incassi_preventivo on public.incassi (preventivo_id);
create index if not exists incassi_riga on public.incassi (riga_id);

drop trigger if exists tocca_costi_orari on public.costi_orari;
create trigger tocca_costi_orari before update on public.costi_orari
  for each row execute function public.tocca_aggiornato();
drop trigger if exists tocca_incassi on public.incassi;
create trigger tocca_incassi before update on public.incassi
  for each row execute function public.tocca_aggiornato();

alter table public.costi_orari enable row level security;
alter table public.incassi enable row level security;
revoke all on public.costi_orari from anon;
revoke all on public.incassi from anon;

drop policy if exists "costi_orari_proprieta" on public.costi_orari;
create policy "costi_orari_proprieta" on public.costi_orari
  for all to authenticated
  using (public.e_amministratore())
  with check (public.e_amministratore());

drop policy if exists "incassi_proprieta" on public.incassi;
create policy "incassi_proprieta" on public.incassi
  for all to authenticated
  using (public.e_amministratore())
  with check (public.e_amministratore());

-- controllo: le due tabelle, vuote e protette
select
  (select count(*) from public.costi_orari) as costi_orari,
  (select count(*) from public.incassi) as incassi,
  (select relrowsecurity from pg_class where oid = 'public.costi_orari'::regclass) as costi_protetti,
  (select relrowsecurity from pg_class where oid = 'public.incassi'::regclass) as incassi_protetti;
