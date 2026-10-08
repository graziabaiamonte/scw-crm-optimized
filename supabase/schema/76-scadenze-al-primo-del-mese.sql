-- BLOCCO 76 — LE SCADENZE CALCOLATE SEGUONO LA REGOLA DELL'UTENTE (08/10/2026)
--
-- La regola, detta dall'utente: il piano si prepara il mese prima, quindi un
-- contratto di 12 mesi «dal 1° gennaio al 1° febbraio dell'anno dopo» sono
-- 12 piani (preparati gennaio → dicembre, coprono febbraio → gennaio).
-- La scadenza è il 1° del mese DOPO l'ultimo mese coperto:
--   mese d'inizio + durata + 1, giorno 1.
--
-- Le date dettate dall'utente (blocco 75) seguono già questa regola. I
-- contratti nati nel CRM invece avevano «accettazione + durata» (es. 07/10/2026
-- + 12 = 07/10/2027): qui passano al 1° del mese giusto (01/11/2027).
-- Si toccano SOLO quelli la cui fine è ancora esattamente accettazione +
-- durata: le date scritte a mano non cambiano.
--
-- Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

update public.preventivi
set contratto_fine = date_trunc('month', accettato_at) + make_interval(months => durata_mesi + 1) + interval '12 hours',
    aggiornato_at = now()
where stato = 'accettato'
  and durata_mesi is not null
  and accettato_at is not null
  and contratto_fine = accettato_at + make_interval(months => durata_mesi);

-- controllo: le scadenze, ordinate
select cliente, durata_mesi,
       to_char(contratto_inizio, 'DD/MM/YYYY') as dal,
       to_char(contratto_fine, 'DD/MM/YYYY') as al
from public.preventivi
where contratto_fine is not null
order by contratto_fine, cliente;
