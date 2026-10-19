-- BLOCCO 98 — LA CASSAFORTE COMUNE DELLE PASSWORD (19/10/2026)
--
-- Fino a oggi ogni browser aveva la SUA cassaforte, cifrata col suo PIN e
-- mai salita al database: Kristal non vedeva le password inserite da
-- Stefano. Decisione dell'utente: una cassaforte sola per tutti e quattro,
-- col PIN d'ufficio (quello già scelto da Stefano).
--
-- Qui arrivano SOLO dati già cifrati nel browser col PIN: chi guarda la
-- tabella vede caratteri senza senso, il PIN non esce mai dal browser.
--  · la riga id = 'chiave-ufficio' tiene il sale e la frase di controllo
--    del PIN (salt, iv, dati)
--  · ogni altra riga è una credenziale cifrata (iv, dati)
-- La vecchia tabella `cassaforte` (colonne in chiaro, sempre vuota) resta
-- dov'è e non si usa più.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.
-- Scritto senza $$ e senza ; dentro i testi.

create table if not exists public.cassaforte_cifrata (
  id             text primary key,
  iv             text not null,
  dati           text not null,
  salt           text,
  creato_at      timestamptz not null default now(),
  aggiornato_at  timestamptz not null default now()
);

drop trigger if exists tocca_cassaforte_cifrata on public.cassaforte_cifrata;
create trigger tocca_cassaforte_cifrata before update on public.cassaforte_cifrata
  for each row execute function public.tocca_aggiornato();

alter table public.cassaforte_cifrata enable row level security;
revoke all on public.cassaforte_cifrata from anon;

drop policy if exists "cassaforte_cifrata_ufficio" on public.cassaforte_cifrata;
create policy "cassaforte_cifrata_ufficio" on public.cassaforte_cifrata
  for all to authenticated
  using (public.utente_corrente() is not null)
  with check (public.utente_corrente() is not null);

-- controllo: la tabella, vuota e protetta
select
  (select count(*) from public.cassaforte_cifrata) as righe,
  (select relrowsecurity from pg_class where oid = 'public.cassaforte_cifrata'::regclass) as protetta;
