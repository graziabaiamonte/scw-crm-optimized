-- BLOCCO 125 — IL CONTO DEL CLIENTE: INCASSI COME ARRIVANO E COSTI DEI FORNITORI (07/11/2026)
--
-- Richiesta dell'utente: «mi viene molto difficile sistemare il pagato non
-- pagato acconti ecc… qualcosa di più dinamico, scrivibile a mano». Deciso:
--  · movimenti : un INCASSO come è arrivato (un bonifico legato a una
--    fattura): cliente, data, importo, fattura, nota. Il CRM lo distribuisce
--    da solo sulle voci dovute più vecchie. «assegnazioni» = le voci a cui
--    è già stato dato a mano: [{voceId, importo}] (voceId = id della voce
--    da incassare, come gli incassi: <riga_id>:<periodo>).
--  · i 209 pagamenti segnati voce per voce fino a oggi diventano 36
--    movimenti (uno per cliente e giorno), con le stesse voci assegnate:
--    quello che risulta pagato NON cambia. La tabella incassi resta com'è
--    (importo dovuto corretto e note continuano a valere da lì).
--  · costi : chi l'ha fatto, il numero di fattura, ore × tariffa, e il
--    pagamento al fornitore (da pagare entro / pagato il). Da pagare entro =
--    promemoria nello scadenziario e nel calendario di Stefano.
-- I movimenti li vede e li scrive SOLO la Proprietà (e_amministratore).
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.
-- Scritto senza $$ e senza ; dentro i testi.

create table if not exists public.movimenti (
  id              text primary key,
  azienda_id      text not null,
  data            date not null,
  importo         numeric not null check (importo > 0),
  fattura         text,
  metodo          text,
  nota            text,
  assegnazioni    jsonb not null default '[]'::jsonb,
  creato_da_id    text,
  creato_da_nome  text,
  creato_at       timestamptz not null default now(),
  aggiornato_at   timestamptz
);

create index if not exists movimenti_azienda on public.movimenti (azienda_id);

drop trigger if exists tocca_movimenti on public.movimenti;
create trigger tocca_movimenti before update on public.movimenti
  for each row execute function public.tocca_aggiornato();

alter table public.movimenti enable row level security;
revoke all on public.movimenti from anon;

drop policy if exists "movimenti_proprieta" on public.movimenti;
create policy "movimenti_proprieta" on public.movimenti
  for all to authenticated
  using (public.e_amministratore())
  with check (public.e_amministratore());

alter publication supabase_realtime add table public.movimenti;

-- i pagamenti di oggi diventano movimenti: uno per cliente e giorno
insert into public.movimenti (id, azienda_id, data, importo, nota, assegnazioni, creato_da_nome, creato_at, aggiornato_at)
select
  'mov-' || md5(p.azienda_id || ':' || i.pagato_il::text),
  p.azienda_id,
  i.pagato_il,
  round(sum(i.importo_pagato), 2),
  'Segnato voce per voce prima del 07/11/2026',
  jsonb_agg(jsonb_build_object('voceId', i.id, 'importo', i.importo_pagato) order by i.id),
  'Passaggio al conto del cliente',
  now(),
  now()
from public.incassi i
join public.preventivi p on p.id = i.preventivo_id
where i.importo_pagato > 0 and i.pagato_il is not null and p.azienda_id is not null
group by p.azienda_id, i.pagato_il
on conflict (id) do nothing;

-- i costi: chi, fattura, ore × tariffa, pagamento al fornitore
alter table public.costi add column if not exists fornitore text;
alter table public.costi add column if not exists fattura text;
alter table public.costi add column if not exists ore numeric check (ore >= 0);
alter table public.costi add column if not exists tariffa numeric check (tariffa >= 0);
alter table public.costi add column if not exists pagare_entro date;
alter table public.costi add column if not exists pagato_il date;

-- controllo: atteso movimenti 36, totale uguale ai pagamenti di prima, colonne 6
select
  (select count(*) from public.movimenti) as movimenti,
  (select round(sum(importo), 2) from public.movimenti) as totale_movimenti,
  (select round(sum(importo_pagato), 2) from public.incassi where importo_pagato > 0) as totale_pagamenti_di_prima,
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'costi'
     and column_name in ('fornitore', 'fattura', 'ore', 'tariffa', 'pagare_entro', 'pagato_il')) as colonne_nuove_costi;
