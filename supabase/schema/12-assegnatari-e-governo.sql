-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 12 — GLI ASSEGNATARI E IL GOVERNO NEL GIRO
--
-- Scoperto sull'indirizzo pubblico (18/08 sera): gli ASSEGNATARI dei
-- progetti non avevano una casa nel database — la sveglia non mostrava i
-- nomi — e gruppi, impostazioni e numeri progressivi restavano solo nel
-- browser dell'ufficio. Qui le colonne che mancavano, e il canale live
-- anche per le tabelle di governo.
-- ═══════════════════════════════════════════════════════════════════════

-- chi segue la scheda / a chi è assegnato il lavoro (fotografie di id e
-- nomi, come nel browser: la tabella `assegnati` generica resta per dopo)
alter table public.aziende
  add column if not exists assegnati_a text[] not null default '{}';
alter table public.progetti
  add column if not exists assegnati_a text[] not null default '{}',
  add column if not exists assegnati_nomi text[] not null default '{}';
alter table public.ticket
  add column if not exists assegnati_a text[] not null default '{}';

-- il canale live per le tabelle di governo (mancavano dal blocco 11)
do $$
declare t text;
begin
  foreach t in array array[
    'utenti','specializzazioni','utente_specializzazioni',
    'gruppi','gruppo_membri','gruppo_sezioni',
    'impostazioni','progressivi']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then
      null;
    end;
  end loop;
end;
$$;

-- controllo
select count(*) as tabelle_nel_canale_live
from pg_publication_tables where pubname = 'supabase_realtime';
