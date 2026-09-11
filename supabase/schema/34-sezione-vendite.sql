-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 34 — LA VOCE DI MENÙ «VENDITE» (11/09/2026)
--
-- Richiesta dell'utente: il calendario dei venditori non deve stare dentro
-- ai Contatti, ma per conto suo — con la vista MESE e lo spostamento nel
-- tempo, come il calendario della produzione — così un venditore vede in
-- un colpo d'occhio tutti i contatti spalmati nel tempo. Dentro alla
-- scheda di un contatto o di un'azienda resta solo la timeline di QUELLO.
--
-- Qui si rende lecita la nuova sezione per i gruppi: senza, il database
-- rifiuta la riga e il Super Admin non può accendere la voce a nessuno.
-- Da lanciare PRIMA della pubblicazione.
-- ═══════════════════════════════════════════════════════════════════════

alter table public.gruppo_sezioni
  drop constraint if exists gruppo_sezioni_sezione_check;
alter table public.gruppo_sezioni
  add constraint gruppo_sezioni_sezione_check
  check (sezione in ('oggi','calendario','contatti','aziende','prodotti',
                     'preventivi','report','assistenza','newsletter',
                     'vendite','super-admin'));

-- ── chi la vede subito ─────────────────────────────────────────────────
-- I gruppi che vendono: Venditori, Amministrazione, Proprietà. Agli altri
-- si accende quando serve, da Super Admin › Utenti e Gruppi.
insert into public.gruppo_sezioni (gruppo_id, sezione)
select g.id, 'vendite'
  from public.gruppi g
 where g.padre_id is null
   and g.livello in ('venditore', 'responsabile', 'admin')
on conflict do nothing;

-- controllo: a quali gruppi è accesa
select g.nome as gruppo, gs.sezione
  from public.gruppo_sezioni gs
  join public.gruppi g on g.id = gs.gruppo_id
 where gs.sezione = 'vendite'
 order by g.nome;
