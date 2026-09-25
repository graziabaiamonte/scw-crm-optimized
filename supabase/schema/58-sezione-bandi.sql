-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 58 — LA VOCE DI MENÙ «BANDI» (25/09/2026)
--
-- I bandi a fondo perduto aperti in Piemonte, Lombardia, Liguria, Valle
-- d'Aosta, Emilia-Romagna e nazionali, letti dal registro del Ministero
-- (incentivi.gov.it). Nessuna tabella nuova: i bandi non si salvano, si
-- leggono dalla fonte.
--
-- Qui si rende lecita la nuova sezione per i gruppi e la si accende a chi
-- propone ai clienti. Da lanciare PRIMA della pubblicazione.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.gruppo_sezioni drop constraint if exists gruppo_sezioni_sezione_check;

alter table public.gruppo_sezioni add constraint gruppo_sezioni_sezione_check check (sezione in ('oggi','calendario','contatti','aziende','prodotti','preventivi','report','assistenza','newsletter','vendite','bandi','super-admin'));

-- Chi la vede subito: Venditori, Amministrazione, Proprietà. Agli altri si
-- accende quando serve, da Super Admin › Utenti e Gruppi.
insert into public.gruppo_sezioni (gruppo_id, sezione) select g.id, 'bandi' from public.gruppi g where g.padre_id is null and g.livello in ('venditore', 'responsabile', 'admin') on conflict do nothing;
