-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 7 — IL PONTE TRA LOGIN E PERSONE
--
-- Il giro deciso dall'utente (18/08): ci si REGISTRA con la propria mail →
-- l'admin APPROVA assegnando ruolo e gruppo → si ENTRA. E l'admin può
-- anche preparare l'accesso PRIMA: se la mail di chi si registra è già
-- su una persona del team, il collegamento avviene da solo e lo stato
-- resta quello che l'admin aveva scelto.
--
-- Richiede i blocchi 1 e 1b (utenti con `stato` e `auth_id`).
-- ═══════════════════════════════════════════════════════════════════════

-- Quando qualcuno si registra (nasce una riga in auth.users):
--  · se una persona del team ha GIÀ quella mail → si aggancia lì (auth_id),
--    e lo stato resta quello deciso dall'admin (accesso preparato prima);
--  · altrimenti nasce una persona nuova IN ATTESA, che l'admin approverà
--    dandole ruolo e gruppo.
create or replace function public.aggancia_registrazione()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  la_mail text := lower(new.email);
  il_nome text := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'nome'), ''),
    split_part(new.email, '@', 1));
begin
  update public.utenti
     set auth_id = new.id
   where auth_id is null and lower(email) = la_mail;

  if not found then
    insert into public.utenti (id, auth_id, nome, email, ruolo, stato)
    values (new.id::text, new.id, il_nome, new.email, 'operativo', 'in_attesa')
    on conflict (id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists su_registrazione on auth.users;
create trigger su_registrazione
  after insert on auth.users
  for each row execute function public.aggancia_registrazione();

-- ── IL MIO PROFILO ─────────────────────────────────────────────────────
-- Chi è entrato deve poter leggere il SUO stato anche quando non è ancora
-- attivo (per vedere la pagina "sei in attesa"): la regola di lettura del
-- blocco 1 già lo consente. Qui si aggiunge la funzione comoda che il CRM
-- chiama al login: chi sono, che ruolo ho, in che stato sono.
create or replace function public.mio_profilo()
returns table (
  id text, nome text, email text, ruolo text, stato text,
  accesso_totale boolean, colore text,
  specializzazioni text[], gruppo_id text, gruppo_nome text, sezioni text[]
)
language sql
stable
security definer
set search_path = public
as $$
  select
    u.id, u.nome, u.email, u.ruolo, u.stato, u.accesso_totale, u.colore,
    coalesce((select array_agg(us.specializzazione_id)
                from public.utente_specializzazioni us
               where us.utente_id = u.id), '{}'),
    g.id, g.nome,
    coalesce((select array_agg(gs.sezione)
                from public.gruppo_sezioni gs
               where gs.gruppo_id = g.id), '{}')
  from public.utenti u
  left join public.gruppo_membri gm on gm.utente_id = u.id
  left join public.gruppi g on g.id = gm.gruppo_id and g.padre_id is null
  where u.auth_id = auth.uid()
  limit 1;
$$;

-- ── PRIMO ACCESSO (bootstrap) ──────────────────────────────────────────
-- La mail del CEO va scritta sulla sua scheda PRIMA che si registri, così
-- la registrazione si aggancia lì e c'è subito un amministratore attivo.
update public.utenti set email = 'scalaweb1@gmail.com'
 where id = 'ceo' and (email is null or email = '');

-- Le altre tre si scrivono quando l'utente le fornisce, stessa forma:
-- update public.utenti set email = 'indirizzo@...' where id = 'diletta';
-- update public.utenti set email = 'indirizzo@...' where id = 'kristal';
-- update public.utenti set email = 'indirizzo@...' where id = 'simone';

-- controllo
select id, nome, email, ruolo, stato,
       (auth_id is not null) as collegato_al_login
from public.utenti order by id;
