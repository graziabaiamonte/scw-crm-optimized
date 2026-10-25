-- BLOCCO 114 — LE MODALITÀ DI PAGAMENTO (25/10/2026)
--
-- Fase 3 del checkup (decisione D6 dell utente): la Proprietà crea in Super
-- Admin i modelli di pagamento fatti di rate (percentuale + momento +
-- metodo); nel preventivo si sceglie solo dalla tendina e il testo del
-- documento lo scrive il modello. Le rate dividono anche l incasso delle
-- voci una tantum (prima sempre 50 e 50).
--  · la tabella dei modelli: la leggono tutti (serve alla tendina del
--    preventivo), la scrive solo la Proprietà
--  · il modello STANDARD di oggi: 50% all ordine + saldo a fine lavori,
--    Ri.Ba., «Prezzi Iva Esclusa.»
--  · preventivi.modalita_id: la modalità scelta
--  · collegati allo standard: i preventivi col testo standard (tutti) e
--    gli accettati senza testo o con solo «Prezzi Iva Esclusa.» (decisione
--    dell utente). Il TESTO dei preventivi non cambia.
-- Gli incassi già segnati restano agganciati: la prima rata all ordine si
-- chiama sempre «acconto», la prima a fine lavori «saldo».
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.
-- Scritto senza $$ e senza ; dentro i testi.

create table if not exists public.modalita_pagamento (
  id              text primary key,
  nome            text not null,
  rate            jsonb not null default '[]'::jsonb,
  metodo_canoni   text,
  nota            text,
  standard        boolean not null default false,
  cliente_id      text,
  attiva          boolean not null default true,
  creato_da_id    text,
  creato_da_nome  text,
  creato_at       timestamptz not null default now(),
  aggiornato_at   timestamptz not null default now()
);

drop trigger if exists tocca_modalita_pagamento on public.modalita_pagamento;
create trigger tocca_modalita_pagamento before update on public.modalita_pagamento
  for each row execute function public.tocca_aggiornato();

alter table public.modalita_pagamento enable row level security;

drop policy if exists "modalita_pagamento_lettura" on public.modalita_pagamento;
create policy "modalita_pagamento_lettura" on public.modalita_pagamento
  for select to authenticated using (public.utente_corrente() is not null);
drop policy if exists "modalita_pagamento_proprieta" on public.modalita_pagamento;
create policy "modalita_pagamento_proprieta" on public.modalita_pagamento
  for all to authenticated
  using (public.e_amministratore())
  with check (public.e_amministratore());

alter publication supabase_realtime add table public.modalita_pagamento;

-- il modello standard di oggi
insert into public.modalita_pagamento (id, nome, rate, nota, standard, creato_da_nome)
values (
  'standard-50-50',
  '50% all''ordine + saldo a fine lavori (Ri.Ba.)',
  '[{"pct": 50, "momento": "ordine", "metodo": "Ri.Ba."}, {"pct": 50, "momento": "fine_lavori", "metodo": "Ri.Ba."}]'::jsonb,
  'Prezzi Iva Esclusa.',
  true,
  'CRM'
)
on conflict (id) do nothing;

-- la modalità scelta in ogni preventivo
alter table public.preventivi add column if not exists modalita_id text;

-- collegati allo standard: il testo standard (tutti i preventivi)
update public.preventivi
set modalita_id = 'standard-50-50', aggiornato_at = now()
where modalita_id is null
  and condizioni_pagamento ilike '%ordine con Ri.Ba.%Saldo a fine lavori con Ri.Ba.%';

-- e gli accettati senza testo o con solo «Prezzi Iva Esclusa.»
update public.preventivi
set modalita_id = 'standard-50-50', aggiornato_at = now()
where modalita_id is null
  and stato = 'accettato'
  and (condizioni_pagamento is null
       or trim(condizioni_pagamento) = ''
       or trim(condizioni_pagamento) ilike 'prezzi iva esclusa%');

-- controllo: gli accettati collegati (36 attesi) e quelli da sistemare (5)
select
  count(*) filter (where modalita_id is not null) as collegati,
  count(*) filter (where modalita_id is null) as da_sistemare
from public.preventivi
where stato = 'accettato';
