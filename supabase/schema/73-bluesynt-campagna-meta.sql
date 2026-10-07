-- BLOCCO 73 — BLUESYNT: LA CAMPAGNA DIVENTA «META STAGE 1» (07/10/2026)
--
-- Richiesta dell'utente. Il preventivo di Bluesynt, accettato l'11/09,
-- aveva una voce sola «Campagna Pubblicitaria Google / Meta / Linkedin»
-- (codice Meta Stage 1, quantità 12). Il 07/10 l'utente l'ha divisa in tre
-- voci (Google, LinkedIn, Meta, quantità 1): Google e LinkedIn sono nate
-- risalvando, ma il progetto vecchio è rimasto col nome di prima e «1 di 12».
-- Qui SOLO quel progetto e il suo piano:
--   · nome «Campagna Pubblicitaria Meta Stage 1», 1 di 1;
--   · il piano prende lo stesso nome (col vecchio, che conteneva «Google»,
--     era stato preparato come campagna GOOGLE con 5 sezioni);
--   · via le 5 sezioni Google del piano, TUTTE VUOTE (niente testo, note
--     o risposta del cliente): riaperto, il piano Meta mostra la tabella
--     degli annunci.
-- Nessuno step del progetto è stato fatto: gli step non si toccano.
-- Scritto senza $$ e senza ; dentro i testi.

update public.progetti
set titolo = 'Campagna Pubblicitaria Meta Stage 1', quantita = 1, pezzi_totali = 1, aggiornato_at = now()
where id = 'd505faf0-a632-4286-b683-cea88b3ca388';

update public.piani
set servizio_nome = 'Campagna Pubblicitaria Meta Stage 1', aggiornato_at = now()
where id = '7ff87402-2ee6-4107-8347-af272d10618b';

delete from public.piano_righe
where piano_id = '7ff87402-2ee6-4107-8347-af272d10618b'
  and argomento in ('Parole chiave', 'Titoli', 'Descrizioni', 'Callout', 'Snippet strutturati')
  and contenuto is null
  and coalesce(note, '') = ''
  and coalesce(note_cliente, '') = ''
  and approvata_dal_cliente is null;

-- controllo: nome nuovo, 1 di 1, piano rinominato, 0 righe nel piano
select (select titolo || ' | pezzo ' || numero_pezzo || ' di ' || pezzi_totali from public.progetti where id = 'd505faf0-a632-4286-b683-cea88b3ca388') as progetto,
       (select servizio_nome from public.piani where id = '7ff87402-2ee6-4107-8347-af272d10618b') as piano,
       (select count(*) from public.piano_righe where piano_id = '7ff87402-2ee6-4107-8347-af272d10618b') as righe_del_piano;
