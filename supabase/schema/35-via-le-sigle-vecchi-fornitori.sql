-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 35 — VIA LE SIGLE DEI VECCHI FORNITORI DAI TESTI (11/09/2026)
--
-- Richiesta: far sparire «ex DGP», «ex Essetech», «ex DueEsseTi», «ex PI»
-- dai testi sparsi per il CRM, tenendo tutto il resto. Cercate in ogni
-- campo di testo: ci sono solo DGP e DueEsseTi, in 69 righe — 32 titoli
-- di compiti, 23 di eventi, 13 notifiche e una nota. «Essetech» e «ex PI»
-- non esistono da nessuna parte.
--
-- La sigla sparisce in tutte le forme in cui e scritta: «(Chiara ex
-- DGP)», «(Stefania - ex DGP)», «(Juri - DGP)», «(Cosmina x DGP)»,
-- «(Anna - AL di DGP)», «(Orietta DGP)», «(ex DGP)», «(DGP)». Dopo si
-- ripuliscono le parentesi rimaste vuote e gli spazi doppi.
--
-- DUE ECCEZIONI decise insieme:
--  · «(DGP x PrivacyLab)» diventa «(x PrivacyLab)», e va bene cosi;
--  · in una nota la sigla sta dentro al discorso — «la Privacy la
--    continua a fare con DGP» — e togliendola la frase si romperebbe:
--    li si scrive «il vecchio fornitore».
--
-- SI PUO TORNARE INDIETRO: prima di toccare niente, i testi originali
-- finiscono in `sigle_backup_20260911`. In fondo c e il comando per
-- rimetterli, commentato.
--
-- ⚠️ SCRITTO IN FORMA SEMPLICE APPOSTA (secondo tentativo): niente
-- funzioni, niente unione di query, niente punto e virgola dentro le
-- stringhe. L editor SQL di Supabase spezza il testo sui punti e virgola
-- con un conto suo, e sulla prima versione si era perso.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. LA COPIA DI SICUREZZA (una tabella per campo) ───────────────────
drop table if exists public.sigle_backup_20260911;

create table public.sigle_backup_20260911 (
  tabella text,
  campo   text,
  id      text,
  testo   text
);

insert into public.sigle_backup_20260911 (tabella, campo, id, testo)
select 'compiti', 'titolo', id, titolo from public.compiti
 where titolo ~* '\y(DGP|DueEsseTi|Essetech)\y';

insert into public.sigle_backup_20260911 (tabella, campo, id, testo)
select 'compiti', 'note', id, note from public.compiti
 where note ~* '\y(DGP|DueEsseTi|Essetech)\y';

insert into public.sigle_backup_20260911 (tabella, campo, id, testo)
select 'eventi', 'titolo', id, titolo from public.eventi
 where titolo ~* '\y(DGP|DueEsseTi|Essetech)\y';

insert into public.sigle_backup_20260911 (tabella, campo, id, testo)
select 'eventi', 'note', id, note from public.eventi
 where note ~* '\y(DGP|DueEsseTi|Essetech)\y';

insert into public.sigle_backup_20260911 (tabella, campo, id, testo)
select 'notifiche', 'testo', id, testo from public.notifiche
 where testo ~* '\y(DGP|DueEsseTi|Essetech)\y';

insert into public.sigle_backup_20260911 (tabella, campo, id, testo)
select 'interazioni', 'testo', id, testo from public.interazioni
 where testo ~* '\y(DGP|DueEsseTi|Essetech)\y';

-- ── 2. L ECCEZIONE: la sigla dentro al discorso ────────────────────────
-- Va fatta PRIMA della pulizia generale, altrimenti la frase si rompe.
update public.compiti
   set note = regexp_replace(note, '\yDGP\y', 'il vecchio fornitore', 'gi')
 where note ~* 'con\s+DGP\y';

update public.eventi
   set note = regexp_replace(note, '\yDGP\y', 'il vecchio fornitore', 'gi')
 where note ~* 'con\s+DGP\y';

-- ── 3. LA PULIZIA ──────────────────────────────────────────────────────
-- Sempre lo stesso giro, campo per campo: si toglie la sigla insieme a
-- quello che la introduce (ex, x, di) e al trattino che la precede, poi
-- si chiudono le parentesi rimaste vuote e si tolgono gli spazi doppi.
-- ⚠️ In PostgreSQL il confine di parola e `\y`, non `\b`.

update public.compiti set titolo = btrim(
  regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(titolo, '\s*[-–]?\s*\y(ex|x|di)?\s*(DGP|DueEsseTi|Essetech)\y', '', 'gi'),
        '\(\s*\)', '', 'g'),
      '\(\s+', '(', 'g'),
    '\s+\)', ')', 'g'),
  '[ \t]{2,}', ' ', 'g')
) where titolo ~* '\y(DGP|DueEsseTi|Essetech)\y';

update public.compiti set note = btrim(
  regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(note, '\s*[-–]?\s*\y(ex|x|di)?\s*(DGP|DueEsseTi|Essetech)\y', '', 'gi'),
        '\(\s*\)', '', 'g'),
      '\(\s+', '(', 'g'),
    '\s+\)', ')', 'g'),
  '[ \t]{2,}', ' ', 'g')
) where note ~* '\y(DGP|DueEsseTi|Essetech)\y';

update public.eventi set titolo = btrim(
  regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(titolo, '\s*[-–]?\s*\y(ex|x|di)?\s*(DGP|DueEsseTi|Essetech)\y', '', 'gi'),
        '\(\s*\)', '', 'g'),
      '\(\s+', '(', 'g'),
    '\s+\)', ')', 'g'),
  '[ \t]{2,}', ' ', 'g')
) where titolo ~* '\y(DGP|DueEsseTi|Essetech)\y';

update public.eventi set note = btrim(
  regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(note, '\s*[-–]?\s*\y(ex|x|di)?\s*(DGP|DueEsseTi|Essetech)\y', '', 'gi'),
        '\(\s*\)', '', 'g'),
      '\(\s+', '(', 'g'),
    '\s+\)', ')', 'g'),
  '[ \t]{2,}', ' ', 'g')
) where note ~* '\y(DGP|DueEsseTi|Essetech)\y';

update public.notifiche set testo = btrim(
  regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(testo, '\s*[-–]?\s*\y(ex|x|di)?\s*(DGP|DueEsseTi|Essetech)\y', '', 'gi'),
        '\(\s*\)', '', 'g'),
      '\(\s+', '(', 'g'),
    '\s+\)', ')', 'g'),
  '[ \t]{2,}', ' ', 'g')
) where testo ~* '\y(DGP|DueEsseTi|Essetech)\y';

update public.interazioni set testo = btrim(
  regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(testo, '\s*[-–]?\s*\y(ex|x|di)?\s*(DGP|DueEsseTi|Essetech)\y', '', 'gi'),
        '\(\s*\)', '', 'g'),
      '\(\s+', '(', 'g'),
    '\s+\)', ')', 'g'),
  '[ \t]{2,}', ' ', 'g')
) where testo ~* '\y(DGP|DueEsseTi|Essetech)\y';

-- ── 4. CONTROLLI (una query per volta, si guardano i risultati) ────────

-- (a) quante righe sono state messe al sicuro
select tabella, campo, count(*) as righe
  from public.sigle_backup_20260911
 group by tabella, campo
 order by tabella, campo;

-- (b) com e venuta la nota con la sigla dentro al discorso
select note from public.compiti where note ilike '%vecchio fornitore%';

-- (c) cosa resta con le sigle: deve uscire ZERO in tutti e quattro
select count(*) as compiti_titolo from public.compiti
 where titolo ~* '\y(DGP|DueEsseTi|Essetech)\y';

select count(*) as eventi_titolo from public.eventi
 where titolo ~* '\y(DGP|DueEsseTi|Essetech)\y';

select count(*) as notifiche from public.notifiche
 where testo ~* '\y(DGP|DueEsseTi|Essetech)\y';

select count(*) as compiti_note from public.compiti
 where note ~* '\y(DGP|DueEsseTi|Essetech)\y' and note not ilike '%vecchio fornitore%';

-- (d) un assaggio dei titoli ripuliti
select titolo from public.compiti
 where id in (select id from public.sigle_backup_20260911 where campo = 'titolo')
 order by titolo limit 12;

-- ── SE QUALCOSA NON VA, SI TORNA INDIETRO ──────────────────────────────
-- Togliere i trattini davanti e lanciare solo queste.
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
