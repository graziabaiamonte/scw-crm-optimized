-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 48 — LA CHECK-LIST DEL BRIEFING (SWBRIEF)
-- (23/09/2026, richiesta dell utente)
--
-- «Briefing» era l unico servizio del CRM senza nessuna check-list: zero
-- sezioni e zero punti. È saltato fuori dal controllo a tappeto sulle
-- check-list ed è il primo che si chiude.
--
-- Il briefing è l incontro in cui si raccoglie dal cliente tutto quello
-- che serve per partire, quindi la check-list è fatta per non uscire da
-- quella riunione senza qualcosa in mano: prima si arriva preparati
-- (avvio), poi si raccoglie voce per voce (lavorazione), poi si mette
-- nero su bianco e si chiede al cliente il materiale (chiusura).
--
-- Come in tutte le altre check-list del CRM, i contenuti GRAFICI e
-- quelli TESTUALI stanno su due voci diverse: sono due mestieri e
-- arrivano in due momenti diversi.
--
-- ⚠️ PRIMA DI LANCIARLO: chiudere o ricaricare il CRM su OGNI computer.
-- Una scheda rimasta aperta sull anagrafica Prodotti/Servizi rimanda su
-- la sua copia e disfa tutto — è successo il 22/09 col preventivo 56.
--
-- Il blocco si può rilanciare quante volte si vuole: prima cancella le
-- sezioni di SWBRIEF (e con loro gli step, per cascata) e poi le rifà.
-- Si tocca SOLO il servizio SWBRIEF.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. PRIMA: quello che c e adesso (deve essere vuoto) ───────────────
select z.id, z.nome, z.ordine, count(t.id) as step
  from public.servizio_sezioni z
  left join public.servizio_step t on t.sezione_id = z.id
 where z.servizio_id = 'SWBRIEF'
 group by z.id, z.nome, z.ordine
 order by z.ordine;

-- ── 2. Pulizia, cosi il blocco si puo rilanciare ──────────────────────
delete from public.servizio_sezioni where servizio_id = 'SWBRIEF';

-- ── 3. LE TRE SEZIONI ─────────────────────────────────────────────────
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine)
values
  ('SWBRIEF:avvio',       'SWBRIEF', 'Check-list di AVVIO',    true,  0),
  ('SWBRIEF:lavorazione', 'SWBRIEF', 'Lavorazione',            false, 1),
  ('SWBRIEF:chiusura',    'SWBRIEF', 'Check-list di CHIUSURA', false, 2);

-- ── 4. I PUNTI ────────────────────────────────────────────────────────
-- AVVIO: senza queste quattro cose il briefing non si fa
insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWBRIEF:avvio:0', 'SWBRIEF:avvio', 'Appuntamento fissato col cliente (data, ora, luogo o collegamento)', 0),
  ('SWBRIEF:avvio:1', 'SWBRIEF:avvio', 'Referente del cliente individuato, e chi decide', 1),
  ('SWBRIEF:avvio:2', 'SWBRIEF:avvio', 'Preventivo o richiesta di partenza letti in anticipo', 2),
  ('SWBRIEF:avvio:3', 'SWBRIEF:avvio', 'Traccia delle domande preparata', 3);

-- LAVORAZIONE: cosa si porta a casa dall incontro
insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWBRIEF:lavorazione:0', 'SWBRIEF:lavorazione', 'Obiettivo del cliente e problema da risolvere messi per iscritto', 0),
  ('SWBRIEF:lavorazione:1', 'SWBRIEF:lavorazione', 'Pubblico e mercato di riferimento raccolti', 1),
  ('SWBRIEF:lavorazione:2', 'SWBRIEF:lavorazione', 'Contenuti grafici esistenti visionati (logo, immagini, materiale del marchio)', 2),
  ('SWBRIEF:lavorazione:3', 'SWBRIEF:lavorazione', 'Contenuti testuali esistenti visionati (testi, cataloghi, presentazioni)', 3),
  ('SWBRIEF:lavorazione:4', 'SWBRIEF:lavorazione', 'Accessi e strumenti già in uso censiti (sito, social, posta, gestionale)', 4),
  ('SWBRIEF:lavorazione:5', 'SWBRIEF:lavorazione', 'Concorrenti e riferimenti graditi annotati', 5),
  ('SWBRIEF:lavorazione:6', 'SWBRIEF:lavorazione', 'Tempi, scadenze e budget dichiarati dal cliente', 6),
  ('SWBRIEF:lavorazione:7', 'SWBRIEF:lavorazione', 'Cosa deve consegnare il cliente, ed entro quando, concordato', 7);

-- CHIUSURA: il briefing non è finito finché non è scritto e confermato
insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWBRIEF:chiusura:0', 'SWBRIEF:chiusura', 'Verbale del briefing scritto e caricato nei documenti del cliente', 0),
  ('SWBRIEF:chiusura:1', 'SWBRIEF:chiusura', 'Riepilogo inviato al cliente e confermato', 1),
  ('SWBRIEF:chiusura:2', 'SWBRIEF:chiusura', 'Materiale grafico da ricevere richiesto per iscritto', 2),
  ('SWBRIEF:chiusura:3', 'SWBRIEF:chiusura', 'Materiale testuale da ricevere richiesto per iscritto', 3),
  ('SWBRIEF:chiusura:4', 'SWBRIEF:chiusura', 'Prossimo passo fissato con una data', 4);

-- ── 5. DOPO: tre sezioni, 17 punti ────────────────────────────────────
select z.ordine as sez, z.nome as sezione, z.bloccante, t.ordine, t.testo
  from public.servizio_sezioni z
  join public.servizio_step t on t.sezione_id = z.id
 where z.servizio_id = 'SWBRIEF'
 order by z.ordine, t.ordine;
