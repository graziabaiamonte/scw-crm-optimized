-- BLOCCO 93 — LE SEGNALAZIONI DELLA REGOLA SULLE FONTI FIDATE (16/10/2026)
--
-- Punto S8 del piano di sicurezza. Il sito dice al browser da quali fonti
-- può caricare script, immagini e dati (CSP). Per qualche giorno la regola
-- è solo in OSSERVAZIONE: il browser non blocca niente, ma segnala cosa
-- avrebbe bloccato. Le segnalazioni finiscono qui, UNA riga per ogni
-- combinazione diversa (regola + fonte + pagina) con quante volte è
-- successo: se resta vuota (o ci sono solo estensioni del browser), la
-- regola si può accendere davvero.
-- Solo il server la legge e la scrive: nessun utente del CRM la vede.
--
-- ⚠️ Lanciarlo PRIMA di pubblicare il codice.
-- Scritto senza $$ e senza ; dentro i testi.

create table if not exists public.csp_segnalazioni (
  chiave      text primary key,
  direttiva   text not null,
  bloccato    text not null,
  pagina      text not null,
  volte       integer not null default 1,
  primo_at    timestamptz not null default now(),
  ultimo_at   timestamptz not null default now()
);

alter table public.csp_segnalazioni enable row level security;

revoke all on public.csp_segnalazioni from anon, authenticated;

-- controllo: deve rispondere 0 righe e la sicurezza accesa
select count(*) as righe, (select relrowsecurity from pg_class where oid = 'public.csp_segnalazioni'::regclass) as protetta
from public.csp_segnalazioni;
