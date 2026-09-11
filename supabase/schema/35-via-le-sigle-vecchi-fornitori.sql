-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 35 — VIA LE SIGLE DEI VECCHI FORNITORI DAI TESTI (11/09/2026)
--
-- Richiesta dell'utente: far sparire «ex DGP», «ex Essetech», «ex
-- DueEsseTi», «ex PI» dai testi sparsi per il CRM, tenendo tutto il
-- resto. Cercate in ogni campo di testo (compiti, eventi, diario,
-- anagrafiche, progetti, comunicazioni, note, notifiche): ci sono solo
-- DGP e DueEsseTi, in 69 righe — 32 titoli di compiti, 23 di eventi, 13
-- notifiche e una nota. «Essetech» e «ex PI» non esistono.
--
-- La sigla si toglie in TUTTE le forme in cui è scritta: «(Chiara ex
-- DGP)», «(Stefania - ex DGP)», «(Juri - DGP)», «(Cosmina x DGP)»,
-- «(Anna - AL di DGP)», «(Orietta DGP)», «(ex DGP)», «(DGP)». Dopo si
-- ripuliscono le parentesi rimaste vuote e gli spazi doppi.
--
-- DUE ECCEZIONI decise con l'utente:
--  · «(DGP x PrivacyLab)» diventa «(x PrivacyLab)» e va bene così;
--  · in una nota la sigla sta dentro al discorso — «la Privacy la
--    continua a fare con DGP» — e togliendola la frase si romperebbe:
--    lì si scrive «con il vecchio fornitore».
--
-- SI PUÒ TORNARE INDIETRO: prima di toccare niente, i testi originali
-- finiscono in `sigle_backup_20260911`. In fondo c'è il comando per
-- rimetterli, commentato.
-- ═══════════════════════════════════════════════════════════════════════

begin;

-- ── 1. LA COPIA DI SICUREZZA ───────────────────────────────────────────
drop table if exists public.sigle_backup_20260911;
create table public.sigle_backup_20260911 as
  select 'compiti'::text as tabella, 'titolo'::text as campo, id, titolo as testo
    from public.compiti
   where titolo ~* '\y(DGP|DueEsseTi|Essetech)\y'
  union all
  select 'compiti', 'note', id, note
    from public.compiti
   where note ~* '\y(DGP|DueEsseTi|Essetech)\y'
  union all
  select 'eventi', 'titolo', id, titolo
    from public.eventi
   where titolo ~* '\y(DGP|DueEsseTi|Essetech)\y'
  union all
  select 'eventi', 'note', id, note
    from public.eventi
   where note ~* '\y(DGP|DueEsseTi|Essetech)\y'
  union all
  select 'notifiche', 'testo', id, testo
    from public.notifiche
   where testo ~* '\y(DGP|DueEsseTi|Essetech)\y'
  union all
  select 'interazioni', 'testo', id, testo
    from public.interazioni
   where testo ~* '\y(DGP|DueEsseTi|Essetech)\y';

-- ── 2. LA REGOLA, UNA SOLA ─────────────────────────────────────────────
-- Toglie la sigla insieme a quello che la introduce (ex, x, di) e al
-- trattino che la precede, poi rimette in ordine parentesi e spazi.
-- ⚠️ In PostgreSQL il confine di parola è `\y`, non `\b` (che significa
-- tutt'altro).
-- ⚠️ Niente NULL in uscita: `titolo` non lo accetta, e una riga rifiutata
-- farebbe tornare indietro tutto il blocco.
create or replace function public.togli_sigle(t text) returns text
language sql immutable as $$
  select btrim(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(
            regexp_replace(
              regexp_replace(
                regexp_replace(t, '\s*[-–]?\s*\y(ex|x|di)?\s*(DGP|DueEsseTi|Essetech)\y', '', 'gi'),
              '\(\s*\)', '', 'g'),               -- parentesi rimaste vuote
            '\(\s+', '(', 'g'),                  -- spazio dopo la parentesi
          '\s+\)', ')', 'g'),                    -- spazio prima della chiusa
        '[ \t]{2,}', ' ', 'g'),                  -- spazi doppi
      '\s+([,.;])', '\1', 'g'),                  -- spazio prima di virgola e punto
    '^\s*[-–]\s*', '', '')                       -- trattino rimasto in testa
  );
$$;

-- ── 3. L'ECCEZIONE: la sigla dentro al discorso ────────────────────────
-- Va fatta PRIMA della pulizia generale, altrimenti la frase si rompe.
update public.compiti
   set note = regexp_replace(note, '\yDGP\y', 'il vecchio fornitore', 'gi')
 where note ~* 'con\s+DGP\y';

update public.eventi
   set note = regexp_replace(note, '\yDGP\y', 'il vecchio fornitore', 'gi')
 where note ~* 'con\s+DGP\y';

-- ── 4. LA PULIZIA ──────────────────────────────────────────────────────
update public.compiti
   set titolo = public.togli_sigle(titolo)
 where titolo ~* '\y(DGP|DueEsseTi|Essetech)\y';

update public.compiti
   set note = public.togli_sigle(note)
 where note ~* '\y(DGP|DueEsseTi|Essetech)\y';

update public.eventi
   set titolo = public.togli_sigle(titolo)
 where titolo ~* '\y(DGP|DueEsseTi|Essetech)\y';

update public.eventi
   set note = public.togli_sigle(note)
 where note ~* '\y(DGP|DueEsseTi|Essetech)\y';

update public.notifiche
   set testo = public.togli_sigle(testo)
 where testo ~* '\y(DGP|DueEsseTi|Essetech)\y';

update public.interazioni
   set testo = public.togli_sigle(testo)
 where testo ~* '\y(DGP|DueEsseTi|Essetech)\y';

-- la funzione ha finito il suo lavoro: non resta in giro
drop function if exists public.togli_sigle(text);

commit;

-- ── 5. CONTROLLO ───────────────────────────────────────────────────────
-- (a) quante righe erano state salvate nella copia di sicurezza
select tabella, campo, count(*) as righe
  from public.sigle_backup_20260911
 group by tabella, campo
 order by tabella, campo;

-- (b) cosa resta con le sigle: deve uscire SOLO la nota con «il vecchio
--     fornitore», nient'altro
select 'compiti' as tabella, titolo as testo from public.compiti
 where titolo ~* '\y(DGP|DueEsseTi|Essetech)\y'
union all
select 'compiti-note', note from public.compiti
 where note ~* '\y(DGP|DueEsseTi|Essetech)\y'
union all
select 'eventi', titolo from public.eventi
 where titolo ~* '\y(DGP|DueEsseTi|Essetech)\y'
union all
select 'notifiche', testo from public.notifiche
 where testo ~* '\y(DGP|DueEsseTi|Essetech)\y';

-- (c) un assaggio di come sono venuti i titoli
select titolo from public.compiti
 where id in (select id from public.sigle_backup_20260911 where campo = 'titolo')
 order by titolo
 limit 12;

-- ── SE QUALCOSA NON VA, SI TORNA INDIETRO ──────────────────────────────
-- update public.compiti c set titolo = b.testo
--   from public.sigle_backup_20260911 b
--  where b.tabella = 'compiti' and b.campo = 'titolo' and b.id = c.id;
-- update public.compiti c set note = b.testo
--   from public.sigle_backup_20260911 b
--  where b.tabella = 'compiti' and b.campo = 'note' and b.id = c.id;
-- update public.eventi e set titolo = b.testo
--   from public.sigle_backup_20260911 b
--  where b.tabella = 'eventi' and b.campo = 'titolo' and b.id = e.id;
-- update public.eventi e set note = b.testo
--   from public.sigle_backup_20260911 b
--  where b.tabella = 'eventi' and b.campo = 'note' and b.id = e.id;
-- update public.notifiche n set testo = b.testo
--   from public.sigle_backup_20260911 b
--  where b.tabella = 'notifiche' and b.id = n.id;
-- update public.interazioni i set testo = b.testo
--   from public.sigle_backup_20260911 b
--  where b.tabella = 'interazioni' and b.id = i.id;
