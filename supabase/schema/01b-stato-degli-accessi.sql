-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 1b — LO STATO DELL'ACCESSO
--
-- Regola dettata dall'utente (18/08/2026): «il "chi sei" sarà collegato
-- all'accesso che un utente farà; l'admin potrà dare gli accessi con
-- determinati ruoli PRIMA di accettare l'utente».
--
-- Quindi una persona può stare nel CRM in tre condizioni diverse, e il
-- semplice acceso/spento non basta:
--   in_attesa — l'admin le ha già dato ruolo e gruppo, ma non è ancora
--               stata accettata: esiste, non entra
--   attivo    — entra e lavora
--   sospeso   — è stata bloccata senza cancellarla (lo storico resta:
--               chi ha creato una scheda, chi ha lavorato un progetto)
--
-- `auth_id` resta il ponte col login vero: si riempie quando la persona
-- si registra, riconosciuta dalla mail.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.utenti
  add column if not exists stato text not null default 'attivo'
  check (stato in ('in_attesa','attivo','sospeso'));

-- `attivo` (sì/no) diceva meno ed è nato ieri: chi era spento diventa
-- sospeso, poi la colonna sparisce.
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema='public' and table_name='utenti' and column_name='attivo') then
    update public.utenti set stato = 'sospeso' where attivo = false;
    alter table public.utenti drop column attivo;
  end if;
end;
$$;

create index if not exists utenti_stato on public.utenti (stato);

-- Chi è sospeso o in attesa non comanda: l'amministratore vale solo se è
-- davvero attivo.
create or replace function public.e_amministratore()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select (ruolo = 'admin' or accesso_totale) and stato = 'attivo'
       from public.utenti where auth_id = auth.uid() limit 1),
    false);
$$;

-- Stessa cosa per "chi sono io": se non sei attivo, per il CRM non ci sei.
create or replace function public.utente_corrente()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select id from public.utenti
   where auth_id = auth.uid() and stato = 'attivo' limit 1;
$$;

-- controllo
select column_name as colonna, data_type as tipo, column_default as predefinito
from information_schema.columns
where table_schema = 'public' and table_name = 'utenti'
order by ordinal_position;
