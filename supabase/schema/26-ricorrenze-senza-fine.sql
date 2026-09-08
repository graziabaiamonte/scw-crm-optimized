-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 26 — LE RICORRENZE SENZA FINE (08/09/2026)
--
-- Richiesta dell'utente: «dare la possibilita' di creare una ricorrenza
-- all'infinito, come fa il calendario di Outlook. Se poi si elimina una
-- ricorrenza si puo' chiedere se si vuole eliminare solo quella o
-- l'intera ricorrenza».
--
-- COME FUNZIONA, E PERCHE' COSI'. Le ripetizioni restano COPIE VERE, una
-- per data: un compito si spunta, porta le ore fatte, ha le sue
-- check-list e le sue note, quindi ognuna dev'essere una cosa a se'. Con
-- le copie l'infinito non esiste — qualcuno le deve pur scrivere — e
-- allora si guarda avanti DUE ANNI, e il CRM allunga la serie da solo
-- man mano che il tempo passa. Per chi lavora e' infinito; per il
-- database resta un elenco sano.
--
-- Queste tre colonne sono il filo che tiene insieme le copie nate
-- insieme: senza, «elimina tutta la serie» non saprebbe cosa toccare e
-- la serie senza fine non saprebbe come proseguire.
-- ═══════════════════════════════════════════════════════════════════════

-- il filo comune alle copie nate insieme
alter table public.compiti add column if not exists serie_id text;
-- ogni quanto si ripete: serve a sapere come prolungarla
alter table public.compiti add column if not exists serie_cadenza text;
-- vero = non ha una fine decisa
alter table public.compiti add column if not exists serie_senza_fine boolean not null default false;

alter table public.eventi add column if not exists serie_id text;
alter table public.eventi add column if not exists serie_cadenza text;
alter table public.eventi add column if not exists serie_senza_fine boolean not null default false;

-- si cerca sempre «tutti quelli di questa serie»: senza indice, con
-- migliaia di righe, sarebbe una scorsa completa ogni volta
create index if not exists compiti_serie on public.compiti (serie_id);
create index if not exists eventi_serie  on public.eventi  (serie_id);

-- ── controllo ──────────────────────────────────────────────────────────
select 'compiti' as tabella,
       count(*) filter (where serie_id is not null)      as in_serie,
       count(*) filter (where serie_senza_fine)          as senza_fine
  from public.compiti
union all
select 'eventi',
       count(*) filter (where serie_id is not null),
       count(*) filter (where serie_senza_fine)
  from public.eventi;
