-- BLOCCO 74 — LA SCADENZA DEI CONTRATTI (08/10/2026)
--
-- Richiesta dell'utente: «se scrivo nel preventivo durata 12 mesi, dal
-- momento in cui il cliente accetta viene fuori una scadenza a 12 mesi dal
-- giorno dell'accettazione». Poi gli avvisi a 90, 60, 30 e 7 giorni, al
-- venditore e alla Proprietà, con il rinnovo della stessa durata o di
-- 12, 24, 36 mesi.
--
-- Due colonne nuove sul preventivo:
--   · accettato_at — il giorno in cui è passato ad «Accettato» (la prima
--     volta). Da qui + la durata nasce la scadenza.
--   · rinnovi — l'elenco dei rinnovi fatti: [{mesi, at, daId, daNome}].
--     La durata scritta nel preventivo resta quella del primo periodo
--     (è quella che va nel contratto): i rinnovi si sommano a parte.
--
-- I contratti GIÀ accettati non hanno la data: si prende il giorno in cui
-- sono nati i loro progetti (è il momento dell'«Accettato SÌ»), e se non ne
-- hanno, l'ultima modifica del preventivo. La data si corregge poi dal
-- preventivo, se il contratto vero era partito prima.
--
-- ⚠️ Va lanciato PRIMA di pubblicare il codice nuovo.
-- Scritto senza $$ e senza ; dentro i testi.

alter table public.preventivi
  add column if not exists accettato_at timestamptz;

alter table public.preventivi
  add column if not exists rinnovi jsonb;

update public.preventivi p
set accettato_at = x.primo, aggiornato_at = now()
from (
  select preventivo_id, min(creato_at) as primo
  from public.progetti
  where preventivo_id is not null
  group by preventivo_id
) x
where x.preventivo_id = p.id
  and p.stato = 'accettato'
  and p.accettato_at is null;

update public.preventivi
set accettato_at = coalesce(modificato_at, data), aggiornato_at = now()
where stato = 'accettato'
  and accettato_at is null;

-- controllo: tutti gli accettati hanno la data (senza_data deve essere 0)
select count(*) filter (where stato = 'accettato') as accettati,
       count(*) filter (where stato = 'accettato' and accettato_at is not null) as con_data,
       count(*) filter (where stato = 'accettato' and accettato_at is null) as senza_data
from public.preventivi;
