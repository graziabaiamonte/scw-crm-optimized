-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 15 — LE NEWSLETTER DI SCALAWEB (21/08/2026)
--
-- Le newsletter che Scalaweb manda ai PROPRI contatti (da non confondere
-- col servizio mail marketing venduto ai clienti). Decisioni prese:
--   · spedisce BREVO, comandato dal CRM via API (chiave BREVO_API_KEY);
--   · destinatari misti: Contatti-persone E caselle delle Aziende,
--     scelti campagna per campagna, con de-duplica delle email;
--   · CONSENSI tracciati nel CRM (stato + data + origine) sia sul
--     contatto che sull'azienda; le disiscrizioni tornano da Brevo;
--   · campagne libere, nessuna ricorrenza: solo lo storico;
--   · il futuro sito di Scalaweb manderà le iscrizioni all'endpoint
--     /api/newsletter/iscrizione, che scrive qui con origine 'sito'.
-- ═══════════════════════════════════════════════════════════════════════

-- ── consensi: sul contatto (persona) e sulla casella dell'azienda ──────
-- Nessun valore = mai chiesto (e non si spedisce). 'si' è l'unico stato
-- che riceve; 'disiscritto' arriva anche da Brevo e non va riacceso a mano
-- senza un nuovo consenso.
alter table public.contatti
  add column if not exists consenso_newsletter text
    check (consenso_newsletter is null or
           consenso_newsletter in ('si','no','disiscritto')),
  add column if not exists consenso_data timestamptz,
  add column if not exists consenso_origine text
    check (consenso_origine is null or
           consenso_origine in ('sito','manuale','import'));

alter table public.aziende
  add column if not exists consenso_newsletter text
    check (consenso_newsletter is null or
           consenso_newsletter in ('si','no','disiscritto')),
  add column if not exists consenso_data timestamptz,
  add column if not exists consenso_origine text
    check (consenso_origine is null or
           consenso_origine in ('sito','manuale','import'));

-- ── la voce di menù «newsletter» diventa lecita per i gruppi ───────────
alter table public.gruppo_sezioni
  drop constraint if exists gruppo_sezioni_sezione_check;
alter table public.gruppo_sezioni
  add constraint gruppo_sezioni_sezione_check
  check (sezione in ('oggi','calendario','contatti','aziende','prodotti',
                     'preventivi','report','assistenza','newsletter',
                     'super-admin'));

-- ── LE CAMPAGNE ────────────────────────────────────────────────────────
-- Una riga per campagna. La grafica vive in Brevo (modello_id); qui stanno
-- nome, oggetto, mittente, lo stato e — dopo l'invio — i numeri.
create table if not exists public.newsletter_campagne (
  id                text primary key,
  nome              text not null,
  oggetto           text,
  mittente_nome     text,
  mittente_email    text,
  modello_id        integer,              -- il modello grafico dentro Brevo
  modello_nome      text,                 -- fotografia leggibile del nome
  stato             text not null default 'bozza'
                    check (stato in ('bozza','inviata')),
  brevo_campagna_id integer,              -- id della campagna creata su Brevo
  brevo_lista_id    integer,              -- id della lista destinatari su Brevo
  inviata_at        timestamptz,
  -- {inviate, consegnate, aperture, click, disiscrizioni, bounce, aggiornatoAt}
  risultati         jsonb,
  creato_da_id      text,
  creato_da_nome    text,
  creato_at         timestamptz not null default now()
);

-- (aggiunta della stessa sera) LA TIPOLOGIA: raggruppamento libero
-- dell'elenco, come nei Report — «Mensile», «Auguri», «Promozioni»…
-- Chi ha già lanciato il blocco può rilanciare TUTTO il blocco (è
-- rieseguibile) o solo questa riga.
alter table public.newsletter_campagne
  add column if not exists tipologia text;

-- ── I DESTINATARI (fotografati al salvataggio, de-duplicati per email) ─
-- Snapshot volutamente senza vincoli verso contatti/aziende: lo storico
-- di una campagna spedita non deve sbriciolarsi se una scheda si cancella.
create table if not exists public.newsletter_destinatari (
  campagna_id text not null references public.newsletter_campagne(id) on delete cascade,
  email       text not null,
  nome        text,
  fonte       text not null default 'contatto'
              check (fonte in ('contatto','azienda')),
  ref_id      text,                       -- id della scheda di provenienza
  primary key (campagna_id, email)
);
create index if not exists newsletter_dest_campagna
  on public.newsletter_destinatari (campagna_id);

-- ── REGOLE DI ACCESSO ──────────────────────────────────────────────────
-- Come i dati operativi: legge chi è entrato, scrive chi è ATTIVO
-- (utente_corrente() risponde solo per gli attivi). Chi vede la voce di
-- menù lo decide il gruppo, non il database.
alter table public.newsletter_campagne   enable row level security;
alter table public.newsletter_destinatari enable row level security;

do $$
declare t text;
begin
  foreach t in array array['newsletter_campagne','newsletter_destinatari']
  loop
    execute format('drop policy if exists "%s_lettura" on public.%I', t, t);
    execute format(
      'create policy "%s_lettura" on public.%I for select to authenticated using (true)', t, t);

    execute format('drop policy if exists "%s_scrittura" on public.%I', t, t);
    execute format(
      'create policy "%s_scrittura" on public.%I for all to authenticated
         using (public.utente_corrente() is not null)
         with check (public.utente_corrente() is not null)', t, t);
  end loop;
end;
$$;

-- ── il canale live per le tabelle nuove ────────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['newsletter_campagne','newsletter_destinatari']
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then
      null; -- già nel canale: bene così
    end;
  end loop;
end;
$$;

-- controllo: le due tabelle nuove hanno le regole, e il consenso è
-- comparso su contatti e aziende. Quattro righe "ok" = blocco a posto.
select tablename::text as controllo, count(*)::text || ' regole' as esito
from pg_policies
where schemaname = 'public'
  and tablename in ('newsletter_campagne','newsletter_destinatari')
group by tablename
union all
select 'consenso_newsletter su ' || table_name, 'ok'
from information_schema.columns
where table_schema = 'public'
  and column_name = 'consenso_newsletter'
  and table_name in ('contatti','aziende')
order by 1;
