-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 47 — CHECK-LIST: LA GRAFICA E I TESTI SU DUE VOCI DIVERSE
-- (23/09/2026, richiesta dell utente)
--
-- In 39 punti di check-list il contenuto grafico e quello testuale
-- stavano nella stessa riga: «Creazione contenuti (grafiche e testi)»,
-- «Testi, logo e contatti ricevuti» e simili. Chi spunta la casella non
-- puo dire di aver fatto meta lavoro, e due mestieri diversi finiscono
-- sotto un unico segno di spunta.
--
-- Qui ogni voce diventa DUE: prima il contenuto grafico, subito sotto
-- quello testuale. I punti che seguivano scalano di uno.
--
-- ⚠️ PRIMA DI LANCIARLO: chiudere o ricaricare il CRM su OGNI computer.
-- Una scheda rimasta aperta sull anagrafica Prodotti/Servizi rimanda su
-- la sua copia e disfa tutto — e successo il 22/09 col preventivo 56.
--
-- Si tocca SOLO la tabella servizio_step: i servizi, le sezioni, i
-- prezzi e tutto il resto non si sfiorano.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. PRIMA: quante sono e dove stanno ───────────────────────────────
select t.testo, count(*) as quante
  from public.servizio_step t
 where t.testo in (
            'Testi, logo e contatti ricevuti',
            'Creazione contenuti (grafiche e testi)',
            'Creazione annunci (testi e grafiche)',
            'Testi, immagini e logo del cliente ricevuti',
            'Testi e foto ricevuti'
       )
 group by t.testo
 order by quante desc;

-- ── 2. SI FA POSTO: chi viene dopo scala di uno ───────────────────────
update public.servizio_step s
   set ordine = s.ordine + 1
  from public.servizio_step t
 where t.sezione_id = s.sezione_id
   and t.ordine < s.ordine
   and t.testo in (
            'Testi, logo e contatti ricevuti',
            'Creazione contenuti (grafiche e testi)',
            'Creazione annunci (testi e grafiche)',
            'Testi, immagini e logo del cliente ricevuti',
            'Testi e foto ricevuti'
       );

-- ── 3. LA VOCE NUOVA: il contenuto TESTUALE, subito sotto ─────────────
-- (va fatto PRIMA del punto 4, che cambia il testo delle righe vecchie)
insert into public.servizio_step (id, sezione_id, testo, ordine)
select t.id || '-testuali',
       t.sezione_id,
       case t.testo
           when 'Testi, logo e contatti ricevuti'
             then 'Contenuti testuali ricevuti (testi e contatti)'
           when 'Creazione contenuti (grafiche e testi)'
             then 'Creazione contenuti testuali'
           when 'Creazione annunci (testi e grafiche)'
             then 'Creazione annunci: contenuti testuali'
           when 'Testi, immagini e logo del cliente ricevuti'
             then 'Contenuti testuali del cliente ricevuti'
           when 'Testi e foto ricevuti'
             then 'Contenuti testuali ricevuti'
           end,
       t.ordine + 1
  from public.servizio_step t
 where t.testo in (
            'Testi, logo e contatti ricevuti',
            'Creazione contenuti (grafiche e testi)',
            'Creazione annunci (testi e grafiche)',
            'Testi, immagini e logo del cliente ricevuti',
            'Testi e foto ricevuti'
       );

-- ── 4. LA VOCE VECCHIA diventa il contenuto GRAFICO ───────────────────
update public.servizio_step
   set testo = case testo
         when 'Testi, logo e contatti ricevuti'
           then 'Contenuti grafici ricevuti (logo)'
         when 'Creazione contenuti (grafiche e testi)'
           then 'Creazione contenuti grafici'
         when 'Creazione annunci (testi e grafiche)'
           then 'Creazione annunci: contenuti grafici'
         when 'Testi, immagini e logo del cliente ricevuti'
           then 'Contenuti grafici del cliente ricevuti (immagini e logo)'
         when 'Testi e foto ricevuti'
           then 'Contenuti grafici ricevuti (foto)'
         else testo end
 where testo in (
            'Testi, logo e contatti ricevuti',
            'Creazione contenuti (grafiche e testi)',
            'Creazione annunci (testi e grafiche)',
            'Testi, immagini e logo del cliente ricevuti',
            'Testi e foto ricevuti'
       );

-- ── 5. DOPO: le coppie, una sotto l altra ─────────────────────────────
select z.servizio_id, z.nome as sezione, t.ordine, t.testo
  from public.servizio_step t
  join public.servizio_sezioni z on z.id = t.sezione_id
 where t.testo like 'Contenuti grafic%'
    or t.testo like 'Contenuti testual%'
    or t.testo like 'Creazione contenuti %'
    or t.testo like 'Creazione annunci: %'
 order by z.servizio_id, z.ordine, t.ordine;
