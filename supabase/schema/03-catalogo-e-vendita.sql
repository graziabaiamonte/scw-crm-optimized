-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 3 — CATALOGO E VENDITA
-- Da: servizi-store.ts · sconti-store.ts · archivio-preventivi-store.ts ·
--     contratti-store.ts (le righe: preventivo-store.ts)
--
-- Qui sta il giro commerciale: che cosa vendiamo, a quanto, con che sconto,
-- e cosa è stato firmato.
-- Richiede i BLOCCHI 1 e 2 (utenti, gruppi, aziende).
-- ═══════════════════════════════════════════════════════════════════════

-- ── SERVIZI (il catalogo, 91 voci dall'Excel) ──────────────────────────
-- L'id è il CODICE interno (SWSEOS2, SWBIDS1…): è quello che il CRM usa
-- dappertutto, e cambiarlo vorrebbe dire perdere i riferimenti.
create table if not exists public.servizi (
  id                  text primary key,     -- = codice
  codice              text not null unique,
  nome                text not null,
  categoria           text,
  -- PAGAMENTO: come si vende. Da qui si ricava da sé quale contratto si
  -- allega (canone ⇒ Rateale/Mensile, una tantum ⇒ Una Tantum): la vecchia
  -- tendina "Tipo di contratto" era un doppione ed è stata eliminata.
  ricorrenza          text not null default 'una_tantum'
                      check (ricorrenza in ('una_tantum','mensile','trimestrale',
                                            'semestrale','annuale')),
  descrizione         text,
  prezzo_netto        numeric(12,2),        -- prezzo di VENDITA
  prezzo_acquisto     numeric(12,2),        -- quanto costa a noi
  tempo_override      numeric(8,2),         -- ore messe a mano (vincono sulla formula)
  custom              boolean not null default false,  -- creato a mano, non dal catalogo
  -- CHI LO LAVORA: il progetto che ne nasce lo vede questo gruppo, e se ci
  -- sono specializzazioni solo chi le ha (vedi servizio_specializzazioni)
  gruppo_id           text references public.gruppi(id) on delete set null,
  -- LAVORO CHE SI RIPETE OGNI MESE: interruttore a sé, non si deduce da
  -- categoria o descrizione
  ricorrente_mensile  boolean not null default false,
  -- le tappe del piano dentro il mese precedente (di fabbrica 15 e 5)
  giorni_preparazione integer check (giorni_preparazione > 0),
  giorni_ok_cliente   integer check (giorni_ok_cliente > 0),
  -- (storico) il modello vecchio, prima delle sezioni: si conserva
  sotto_task          text[] not null default '{}',
  checklist_avvio     text[] not null default '{}',
  checklist_chiusura  text[] not null default '{}',
  creato_da_id        text references public.utenti(id) on delete set null,
  creato_da_nome      text,
  creato_at           timestamptz not null default now(),
  aggiornato_at       timestamptz not null default now()
);
create index if not exists servizi_categoria on public.servizi (categoria);
create index if not exists servizi_ricorrente on public.servizi (ricorrente_mensile)
  where ricorrente_mensile;

drop trigger if exists tocca_servizi on public.servizi;
create trigger tocca_servizi before update on public.servizi
  for each row execute function public.tocca_aggiornato();

-- Le SEZIONI di lavoro del servizio (Check-list di AVVIO, Lavorazione,
-- Chiusura…). La prima è "bloccante": finché non è spuntata, il resto non
-- si programma. Se un servizio non ne ha, il CRM usa quelle di modello.
create table if not exists public.servizio_sezioni (
  id         text primary key,
  servizio_id text not null references public.servizi(id) on delete cascade,
  nome       text not null,
  bloccante  boolean not null default false,
  ordine     integer not null default 0
);
create index if not exists sezioni_servizio on public.servizio_sezioni (servizio_id, ordine);

-- Gli step dentro una sezione: sono il testo dei compiti che l'operativo
-- si troverà nel progetto.
create table if not exists public.servizio_step (
  id       text primary key,
  sezione_id text not null references public.servizio_sezioni(id) on delete cascade,
  testo    text not null,
  ordine   integer not null default 0
);
create index if not exists step_sezione on public.servizio_step (sezione_id, ordine);

-- Quali competenze richiede il servizio (combinabili).
create table if not exists public.servizio_specializzazioni (
  servizio_id         text not null references public.servizi(id) on delete cascade,
  specializzazione_id text not null references public.specializzazioni(id) on delete cascade,
  primary key (servizio_id, specializzazione_id)
);

-- ── SCONTI (li crea il capo, gli altri li vedono e basta) ──────────────
create table if not exists public.sconti (
  id          text primary key,
  nome        text not null,               -- "Cliente storico", "Sconto - GRATIS"
  percentuale numeric(5,2) not null check (percentuale >= 0 and percentuale <= 100),
  note        text,
  creato_at   timestamptz not null default now()
);

-- ── PREVENTIVI (l'archivio di quelli fatti) ────────────────────────────
create table if not exists public.preventivi (
  id             text primary key,
  cliente        text not null,            -- come è stato scritto sul preventivo
  azienda_id     text references public.aziende(id) on delete set null,
  destinazione   text check (destinazione in ('cliente','capo','venditore')),
  stato          text not null default 'da_finire'
                 check (stato in ('da_finire','pronto','inviato','accettato','non_accettato')),
  sconto_pct     numeric(5,2) not null default 0,   -- sconto finale su tutto
  sconto_id      text references public.sconti(id) on delete set null,
  scadenza       timestamptz,              -- entro quando va eseguito il lavoro
  durata_mesi    integer check (durata_mesi > 0),   -- va nel contratto
  data           timestamptz not null default now(),-- quando è stato creato
  inviato_at     timestamptz,              -- quando è stato MANDATO al cliente
  modificato_at  timestamptz,
  creato_da_id   text references public.utenti(id) on delete set null,
  creato_da_nome text,
  creato_at      timestamptz not null default now(),
  aggiornato_at  timestamptz not null default now()
);
create index if not exists preventivi_azienda on public.preventivi (azienda_id);
create index if not exists preventivi_stato   on public.preventivi (stato);

drop trigger if exists tocca_preventivi on public.preventivi;
create trigger tocca_preventivi before update on public.preventivi
  for each row execute function public.tocca_aggiornato();

-- Le voci del preventivo. Un servizio compare una volta sola per
-- preventivo (le quantità stanno nella riga), quindi la chiave è la coppia.
create table if not exists public.preventivo_righe (
  preventivo_id text not null references public.preventivi(id) on delete cascade,
  codice        text not null,             -- il servizio, come codice
  ordine        integer not null default 0,
  nome          text not null,             -- fotografia del nome di allora
  ricorrenza    text not null default 'una_tantum'
                check (ricorrenza in ('una_tantum','mensile','trimestrale',
                                      'semestrale','annuale')),
  prezzo_netto  numeric(12,2),
  quantita      integer not null default 1 check (quantita > 0),
  descrizione   text,
  iva           numeric(5,2),              -- se manca vale il 22%
  scadenza      timestamptz,               -- questa voce può avere la sua
  -- sconto DI RIGA: si salva anche la percentuale, non solo l'id, così un
  -- preventivo già mandato non cambia valore se poi lo sconto viene ritoccato
  sconto_id     text references public.sconti(id) on delete set null,
  sconto_pct    numeric(5,2),
  primary key (preventivo_id, codice)
);

-- ── CONTRATTI (quello che è stato firmato) ─────────────────────────────
create table if not exists public.contratti (
  id                 text primary key,
  azienda_id         text not null references public.aziende(id) on delete cascade,
  cliente_nome       text not null,        -- fotografia leggibile
  preventivo_id      text references public.preventivi(id) on delete set null,
  oggetto            text not null,
  sconto_pct         numeric(5,2) not null default 0,
  data_inizio        date not null,
  durata_mesi        integer not null check (durata_mesi > 0),
  data_scadenza      date not null,        -- inizio + durata
  rinnovo_automatico boolean not null default false,
  -- stato messo a mano: rinnovato e disdetto vincono sempre sulle date
  stato              text not null default 'attivo'
                     check (stato in ('attivo','in_scadenza','scaduto','rinnovato','disdetto')),
  note               text,
  creato_at          timestamptz not null default now(),
  aggiornato_at      timestamptz not null default now()
);
create index if not exists contratti_azienda   on public.contratti (azienda_id);
create index if not exists contratti_scadenza  on public.contratti (data_scadenza);

drop trigger if exists tocca_contratti on public.contratti;
create trigger tocca_contratti before update on public.contratti
  for each row execute function public.tocca_aggiornato();

-- Le voci del contratto: sono una FOTOGRAFIA del preventivo accettato, non
-- un collegamento — se domani il listino cambia, il contratto firmato resta
-- quello che è.
create table if not exists public.contratto_righe (
  contratto_id text not null references public.contratti(id) on delete cascade,
  codice       text not null,
  ordine       integer not null default 0,
  nome         text not null,
  ricorrenza   text not null default 'una_tantum'
               check (ricorrenza in ('una_tantum','mensile','trimestrale',
                                     'semestrale','annuale')),
  prezzo_netto numeric(12,2),
  quantita     integer not null default 1 check (quantita > 0),
  descrizione  text,
  iva          numeric(5,2),
  scadenza     timestamptz,
  sconto_id    text references public.sconti(id) on delete set null,
  sconto_pct   numeric(5,2),
  primary key (contratto_id, codice)
);

-- ── REGOLE DI ACCESSO ──────────────────────────────────────────────────
-- Come nei blocchi precedenti. ⚠️ I PREZZI nascosti ai preventivisti sono
-- una regola a parte: si fa quando c'è il login, perché richiede di sapere
-- chi sta guardando.
alter table public.servizi                  enable row level security;
alter table public.servizio_sezioni         enable row level security;
alter table public.servizio_step            enable row level security;
alter table public.servizio_specializzazioni enable row level security;
alter table public.sconti                   enable row level security;
alter table public.preventivi               enable row level security;
alter table public.preventivo_righe         enable row level security;
alter table public.contratti                enable row level security;
alter table public.contratto_righe          enable row level security;

do $$
declare t text;
begin
  foreach t in array array['servizi','servizio_sezioni','servizio_step',
                           'servizio_specializzazioni','sconti','preventivi',
                           'preventivo_righe','contratti','contratto_righe']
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

-- ── CONTROLLO FINALE ───────────────────────────────────────────────────
select
  c.relname        as tabella,
  c.relrowsecurity as protetta,
  (select count(*) from pg_policies p
     where p.schemaname = 'public' and p.tablename = c.relname) as regole
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('servizi','servizio_sezioni','servizio_step',
                    'servizio_specializzazioni','sconti','preventivi',
                    'preventivo_righe','contratti','contratto_righe')
order by c.relname;
