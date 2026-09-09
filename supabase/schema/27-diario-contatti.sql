-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 27 — IL DIARIO DEI CONTATTI A FREDDO (09/09/2026)
--
-- Richiesta dell'utente: i venditori devono poter segnare AL VOLO un
-- nominativo (con o senza azienda), scrivere «cosa abbiamo fatto» ogni
-- volta che lo sentono, e farsi ricordare «risentire il…». Veloce e
-- senza campi obbligatori.
--
-- COSA CAMBIA. La tabella `interazioni` (chiamate, email, WhatsApp, note)
-- era legata SOLO alle aziende. Da oggi una voce del diario puo' stare su
-- una PERSONA (tabella `contatti`), su un'azienda, o su tutte e due:
-- l'azienda smette di essere obbligatoria. Ogni voce puo' portare la data
-- «risentire il», e si firma con chi l'ha scritta (come le altre tabelle).
-- Sulla persona resta UNA sola data «risentire il», quella viva: e' quella
-- che la Dashboard mostra nel riquadro «Da risentire».
-- ═══════════════════════════════════════════════════════════════════════

-- l'azienda non e' piu' obbligatoria: un contatto a freddo spesso non ce l'ha
alter table public.interazioni alter column azienda_id drop not null;

-- la persona a cui si riferisce la voce
alter table public.interazioni
  add column if not exists contatto_id text references public.contatti(id) on delete cascade;

-- il promemoria deciso in quella voce («risentire il…»)
alter table public.interazioni add column if not exists risentire_il date;

-- chi l'ha scritta (finora mancava: il diario dei venditori lo vuole)
alter table public.interazioni
  add column if not exists creato_da_id text references public.utenti(id) on delete set null;
alter table public.interazioni add column if not exists creato_da_nome text;

-- un tipo in piu': l'incontro di persona
alter table public.interazioni drop constraint if exists interazioni_tipo_check;
alter table public.interazioni
  add constraint interazioni_tipo_check
  check (tipo in ('chiamata','email','whatsapp','incontro','nota'));

-- si legge sempre «il diario di questa persona, dal piu' recente»
create index if not exists interazioni_contatto
  on public.interazioni (contatto_id, data desc);

-- la data viva sulla persona: e' quella che conta per «Da risentire»
alter table public.contatti add column if not exists risentire_il date;
create index if not exists contatti_risentire on public.contatti (risentire_il);

-- ── controllo ──────────────────────────────────────────────────────────
select 'interazioni' as tabella,
       count(*)                                         as voci,
       count(*) filter (where contatto_id  is not null) as su_persone,
       count(*) filter (where azienda_id   is not null) as su_aziende,
       count(*) filter (where risentire_il is not null) as con_promemoria
  from public.interazioni
union all
select 'contatti',
       count(*),
       count(*) filter (where risentire_il is not null),
       null, null
  from public.contatti;
