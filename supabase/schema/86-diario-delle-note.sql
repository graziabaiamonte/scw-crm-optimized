-- BLOCCO 86 — IL DIARIO DELLE NOTE SU TUTTO IL CALENDARIO (13/10/2026)
--
-- Richiesta dell'utente: «che si possano mettere note in ciascun posto, se
-- servono, e che ogni nota sia registrata con chi l'ha inserita, tenendo
-- traccia delle vecchie note come storico». Gli step ce l'avevano già
-- (blocco 79). Ora anche appuntamenti, compiti, consegne dei progetti e
-- dei preventivi, azioni dei contatti.
-- UNA RIGA PER NOTA, non un elenco dentro la riga dell'impegno: se due
-- persone scrivono una nota sullo stesso appuntamento nello stesso
-- momento, restano tutte e due (un elenco riscritto da due browser ne
-- perderebbe una). Il campo «Note» che c'era resta la descrizione fissa.
--  · tipo: evento | compito | progetto | preventivo | azienda
--  · riferimento_id: l'id della cosa a cui è attaccata
-- Niente legame forzato: una nota di un impegno tolto resta nel database.
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

create table if not exists public.note_diario (
  id              text primary key,
  tipo            text not null,
  riferimento_id  text not null,
  testo           text not null,
  creato_da_id    text,
  creato_da_nome  text,
  creato_at       timestamptz not null default now()
);

create index if not exists note_diario_riferimento on public.note_diario (tipo, riferimento_id);

alter table public.note_diario enable row level security;

drop policy if exists "note_diario_lettura" on public.note_diario;
create policy "note_diario_lettura" on public.note_diario
  for select to authenticated using (true);
drop policy if exists "note_diario_scrittura" on public.note_diario;
create policy "note_diario_scrittura" on public.note_diario
  for all to authenticated
  using (public.utente_corrente() is not null)
  with check (public.utente_corrente() is not null);

-- il canale live avvisa i colleghi quando arriva una nota nuova
alter publication supabase_realtime add table public.note_diario;

-- controllo: la tabella e le sue regole (devono essere 2)
select tablename as tabella, count(*) as regole
from pg_policies
where schemaname = 'public' and tablename = 'note_diario'
group by tablename;
