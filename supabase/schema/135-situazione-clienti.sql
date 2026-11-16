-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 135 — LA SITUAZIONE DEL CLIENTE (16/11/2026)
--
-- Report › Marketing › «Situazione del cliente» (richiesta di Simone): per
-- ogni cliente i numeri dei canali mese per mese, l'analisi (in breve,
-- cosa ha funzionato e cosa proponiamo, cosa dire al cliente) e i
-- controlli dei numeri da verificare prima di sentirlo.
-- Una riga per cliente:
--   · dati     = i numeri (mesi, canali, metriche, da dove arrivano), gli
--                eventi che spiegano i picchi e le percentuali scritte nei
--                report (per controllarle)
--   · analisi  = i testi dell'analisi
--   · verifiche = gli avvisi già guardati («Giusto così» / «Corretto»)
-- Oggi i numeri li carica Claude leggendo i report PDF della cartella
-- «Brief e Report»; quando i portali saranno collegati arriveranno da lì.
-- La vedono Proprietà e Marketing (il filtro è nel CRM: non ci sono soldi).
--
-- Da lanciare PRIMA della pubblicazione.
-- ═══════════════════════════════════════════════════════════════════════

create table if not exists public.situazioni_clienti (
  id              text primary key,
  azienda_id      text not null,
  azienda_nome    text,
  dati            jsonb not null default '{}'::jsonb,
  analisi         jsonb not null default '{}'::jsonb,
  verifiche       jsonb not null default '{}'::jsonb,
  creato_da_id    text,
  creato_da_nome  text,
  creato_at       timestamptz not null default now(),
  aggiornato_at   timestamptz
);

create index if not exists situazioni_clienti_azienda on public.situazioni_clienti (azienda_id);

drop trigger if exists tocca_situazioni_clienti on public.situazioni_clienti;
create trigger tocca_situazioni_clienti before update on public.situazioni_clienti
  for each row execute function public.tocca_aggiornato();

alter table public.situazioni_clienti enable row level security;
revoke all on public.situazioni_clienti from anon;

drop policy if exists "situazioni_clienti_team" on public.situazioni_clienti;
create policy "situazioni_clienti_team" on public.situazioni_clienti
  for all to authenticated
  using (public.utente_corrente() is not null)
  with check (public.utente_corrente() is not null);

alter publication supabase_realtime add table public.situazioni_clienti;

-- Controllo: la tabella c'è (0 righe: i clienti si caricano dopo)
select count(*) as situazioni from public.situazioni_clienti;
