-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 5 — PIANI MENSILI
-- Da: piani-store.ts (il piano del mese con le righe da far approvare al
-- cliente: regola 15+5, ok riga per riga, timbri per le statistiche)
-- Richiede i BLOCCHI 1–4 (il piano appartiene a un giro mensile: progetti).
-- ═══════════════════════════════════════════════════════════════════════

create table if not exists public.piani (
  id                text primary key,
  -- il giro mensile di cui questo è il piano (uno per giro)
  progetto_id       text not null unique references public.progetti(id) on delete cascade,
  azienda_id        text references public.aziende(id) on delete set null,
  cliente_nome      text not null,
  servizio_codice   text references public.servizi(id) on delete set null,
  servizio_nome     text not null,
  mese              text not null check (mese ~ '^\d{4}-\d{2}$'),  -- mese di LAVORO
  stato             text not null default 'bozza'
                    check (stato in ('bozza','inviato','da_rivedere',
                                     'approvato','approvato_scaduto')),
  -- nota generale del cliente (oltre a quelle riga per riga)
  note_cliente      text,
  -- le tappe, COPIATE dal giro: restano anche se il servizio poi cambia
  scadenza_invio    timestamptz,
  scadenza_ok       timestamptz,
  scadenza_piano    timestamptz,
  -- ── TIMBRI: da qui escono le statistiche (puntualità di invio, tempo di
  -- risposta, giri di modifiche, % approvata al primo colpo). Li mette il
  -- CRM da sé. `approvato_scaduto` distingue l'ok tacito da quello vero.
  inviato_at        timestamptz,           -- il PRIMO invio: non si perde mai
  risposta_at       timestamptz,
  approvato_at      timestamptz,
  giri_di_modifiche integer not null default 0,
  creato_da_id      text references public.utenti(id) on delete set null,
  creato_da_nome    text,
  creato_at         timestamptz not null default now(),
  aggiornato_at     timestamptz not null default now()
);
create index if not exists piani_azienda on public.piani (azienda_id);
create index if not exists piani_mese    on public.piani (mese);
create index if not exists piani_stato   on public.piani (stato);

drop trigger if exists tocca_piani on public.piani;
create trigger tocca_piani before update on public.piani
  for each row execute function public.tocca_aggiornato();

-- Le righe del piano: un contenuto per riga, coi canali — non colonne
-- fisse per canale (i doppioni dell'Excel non si riportano).
create table if not exists public.piano_righe (
  id            text primary key,
  piano_id      text not null references public.piani(id) on delete cascade,
  ordine        integer not null default 0,
  -- il giorno del contenuto; vuoto = riga che vale per tutto il mese
  -- (come il foglio "Campagne Meta": non tutti i servizi vanno per giorni)
  data          timestamptz,
  argomento     text,
  contenuto     text,                      -- UN testo solo
  varianti      jsonb,                     -- testi diversi solo per chi li vuole
  -- il materiale: SOLO link a SharePoint, nessun file dentro al database
  link_media    text,
  nome_media    text,
  hashtag       text,
  tipologia     text,
  canali        text[] not null default '{}',
  url           text,                      -- dove porta il contenuto
  note          text,                      -- note NOSTRE, per gli operativi
  stato         text not null default 'da_approvare'
                check (stato in ('non_approvato','da_approvare','da_programmare',
                                 'programmato','pubblicato')),
  -- il giro col cliente, riga per riga
  approvata_dal_cliente boolean,
  note_cliente  text,
  -- timbri (li mette il CRM)
  programmato_at timestamptz,
  pubblicato_at  timestamptz,
  fatto_da_id    text references public.utenti(id) on delete set null,
  fatto_da_nome  text
);
create index if not exists piano_righe_piano on public.piano_righe (piano_id, ordine);
create index if not exists piano_righe_data  on public.piano_righe (data)
  where data is not null;

-- ── REGOLE DI ACCESSO ──────────────────────────────────────────────────
alter table public.piani       enable row level security;
alter table public.piano_righe enable row level security;

do $$
declare t text;
begin
  foreach t in array array['piani','piano_righe']
  loop
    execute format('drop policy if exists "%s_lettura" on public.%I', t, t);
    execute format(
      'create policy "%s_lettura" on public.%I for select to authenticated using (true)', t, t);
    execute format('drop policy if exists "%s_scrittura" on public.%I', t, t);
    execute format(
      'create policy "%s_scrittura" on public.%I for all to authenticated
         using (public.e_amministratore()) with check (public.e_amministratore())', t, t);
  end loop;
end;
$$;
