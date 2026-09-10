-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 32 — LO STESSO PRODOTTO SU PIÙ RIGHE DEL PREVENTIVO (10/09/2026)
--
-- Richiesta dell'utente: nel preventivo lo stesso servizio deve poter
-- stare su righe diverse, con la sua variante di descrizione e il suo
-- prezzo. Prima «Aggiungi» sommava la quantità, perché la riga era
-- identificata dal codice prodotto — anche qui nel database, dove la
-- chiave delle righe era (preventivo, codice): due righe uguali si
-- sarebbero sovrascritte. La chiave diventa (preventivo, ordine): la
-- posizione della riga, che il CRM scrive sempre ed è unica per forza.
-- Stessa cosa per le righe dei contratti, che nascono dal preventivo.
--
-- ⚠️ DA LANCIARE PRIMA della pubblicazione del codice nuovo: con la
-- chiave vecchia la seconda riga uguale andrebbe persa.
-- ═══════════════════════════════════════════════════════════════════════

-- controllo preventivo: nessun doppione di (preventivo, ordine) — deve
-- tornare 0 righe (l'ordine è l'indice della riga, quindi unico)
select preventivo_id, ordine, count(*)
  from public.preventivo_righe
 group by preventivo_id, ordine having count(*) > 1;

alter table public.preventivo_righe
  drop constraint if exists preventivo_righe_pkey;
alter table public.preventivo_righe
  add primary key (preventivo_id, ordine);

alter table public.contratto_righe
  drop constraint if exists contratto_righe_pkey;
alter table public.contratto_righe
  add primary key (contratto_id, ordine);

-- controllo: le due chiavi nuove
select conrelid::regclass as tabella, pg_get_constraintdef(oid) as chiave
  from pg_constraint
 where contype = 'p'
   and conrelid in ('public.preventivo_righe'::regclass,
                    'public.contratto_righe'::regclass);
