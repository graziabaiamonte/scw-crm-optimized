-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 134 — RICHIESTA D'OFFERTA E CONFERMA D'ORDINE (14/11/2026)
--
-- Lo stesso ordine «FSW» si stampa in due vesti (richiesta dell'utente):
--   · RICHIESTA D'OFFERTA: si chiede il prezzo al fornitore, coi prezzi
--     lasciati in bianco oppure con un prezzo proposto da Scalaweb
--     (rdo_con_prezzi), e una data entro cui mandare l'offerta
--     (offerta_entro)
--   · CONFERMA D'ORDINE: il documento che dà il via alla produzione
-- Gli stati seguono il giro: bozza → offerta richiesta → offerta ricevuta
-- → confermato → consegnato → fatturato → pagato (o annullato).
-- I vecchi «inviato» e «accettato» diventano «confermato» (restano ammessi
-- per non far fallire un salvataggio da un CRM aperto col codice di prima).
--
-- Da lanciare PRIMA della pubblicazione. Si può lanciare due volte.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.ordini_fornitori add column if not exists rdo_con_prezzi boolean not null default false;
alter table public.ordini_fornitori add column if not exists offerta_entro date;

alter table public.ordini_fornitori drop constraint if exists ordini_fornitori_stato_check;

update public.ordini_fornitori set stato = 'confermato', aggiornato_at = now() where stato in ('inviato', 'accettato');

alter table public.ordini_fornitori add constraint ordini_fornitori_stato_check check (stato in ('bozza', 'offerta_richiesta', 'offerta_ricevuta', 'confermato', 'consegnato', 'fatturato', 'pagato', 'annullato', 'inviato', 'accettato'));

-- Controllo: 2 colonne nuove e gli stati degli ordini che ci sono
select
  (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'ordini_fornitori' and column_name in ('rdo_con_prezzi', 'offerta_entro')) as colonne_nuove,
  (select count(*) from public.ordini_fornitori) as ordini,
  (select count(*) from public.ordini_fornitori where stato in ('inviato', 'accettato')) as stati_vecchi_rimasti;
