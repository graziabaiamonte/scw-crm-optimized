-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 49 — CHECK-LIST DEI LAVORI AFFIDATI ALL IT ESTERNO
-- (23/09/2026, richiesta dell utente)
--
-- «Interventi back up e sicurezza standard» e «Interventi strutturali»
-- non li facciamo noi: li esegue un collaboratore IT esterno. Avevano
-- una sezione sola con un punto solo — «Contattare IT per lavori» e
-- «Valutare sulla base del preventivo accettato L IT da contattare» —
-- cioe il promemoria di una telefonata, non una check-list.
--
-- Qui i punti sono quelli della SORVEGLIANZA, che e il lavoro vero che
-- resta in capo a noi: scegliere la figura giusta, farla partire,
-- seguire l avanzamento, verificare il risultato sulle postazioni del
-- cliente e consegnare. Il rapporto scritto del collaboratore si chiede
-- sempre: e l unica prova che il lavoro e stato fatto.
--
-- ⚠️ PRIMA DI LANCIARLO: chiudere o ricaricare il CRM su OGNI computer.
-- Una scheda rimasta aperta sull anagrafica Prodotti/Servizi rimanda su
-- la sua copia e disfa tutto — e successo il 22/09 col preventivo 56.
--
-- Il blocco si puo rilanciare: prima cancella le sezioni dei due
-- servizi (e con loro gli step, per cascata) e poi le rifa.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. PRIMA: com e messo adesso ──────────────────────────────────────
select z.servizio_id, z.nome as sezione, t.ordine, t.testo
  from public.servizio_sezioni z
  left join public.servizio_step t on t.sezione_id = z.id
 where z.servizio_id in ('SWIIS1', 'SWISS1')
 order by z.servizio_id, z.ordine, t.ordine;

-- ── 2. Pulizia, cosi il blocco si puo rilanciare ──────────────────────
delete from public.servizio_sezioni where servizio_id in ('SWIIS1', 'SWISS1');

-- ═══ SWIIS1 · Interventi back up e sicurezza standard ═════
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine)
values
  ('SWIIS1:avvio', 'SWIIS1', 'Check-list di AVVIO', true, 0),
  ('SWIIS1:lavorazione', 'SWIIS1', 'Lavorazione', false, 1),
  ('SWIIS1:chiusura', 'SWIIS1', 'Check-list di CHIUSURA', false, 2);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWIIS1:avvio:0', 'SWIIS1:avvio', 'Collaboratore IT esterno individuato sulla base del preventivo accettato', 0),
  ('SWIIS1:avvio:1', 'SWIIS1:avvio', 'Disponibilità e tempi del collaboratore IT confermati', 1),
  ('SWIIS1:avvio:2', 'SWIIS1:avvio', 'Perimetro dell''intervento definito (postazioni, dati e servizi da proteggere)', 2),
  ('SWIIS1:avvio:3', 'SWIIS1:avvio', 'Accessi e credenziali del cliente ricevuti', 3);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWIIS1:lavorazione:0', 'SWIIS1:lavorazione', 'Collaboratore IT contattato per l''avvio dei lavori', 0),
  ('SWIIS1:lavorazione:1', 'SWIIS1:lavorazione', 'Data dell''intervento concordata col cliente e col collaboratore IT', 1),
  ('SWIIS1:lavorazione:2', 'SWIIS1:lavorazione', 'Avanzamento dei lavori verificato col collaboratore IT', 2),
  ('SWIIS1:lavorazione:3', 'SWIIS1:lavorazione', 'Rapporto dell''intervento ricevuto per iscritto dal collaboratore IT', 3),
  ('SWIIS1:lavorazione:4', 'SWIIS1:lavorazione', 'Prova di ripristino del backup vista e documentata', 4);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWIIS1:chiusura:0', 'SWIIS1:chiusura', 'Intervento verificato da noi sulle postazioni del cliente', 0),
  ('SWIIS1:chiusura:1', 'SWIIS1:chiusura', 'Rapporto del collaboratore IT caricato nei documenti del cliente', 1),
  ('SWIIS1:chiusura:2', 'SWIIS1:chiusura', 'Cliente informato dell''esito', 2),
  ('SWIIS1:chiusura:3', 'SWIIS1:chiusura', 'Prossima verifica del backup programmata', 3);

-- ═══ SWISS1 · Interventi strutturali ══════════════════════
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine)
values
  ('SWISS1:avvio', 'SWISS1', 'Check-list di AVVIO', true, 0),
  ('SWISS1:lavorazione', 'SWISS1', 'Lavorazione', false, 1),
  ('SWISS1:chiusura', 'SWISS1', 'Check-list di CHIUSURA', false, 2);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWISS1:avvio:0', 'SWISS1:avvio', 'Collaboratore IT esterno individuato sulla base del preventivo accettato', 0),
  ('SWISS1:avvio:1', 'SWISS1:avvio', 'Disponibilità e tempi del collaboratore IT confermati', 1),
  ('SWISS1:avvio:2', 'SWISS1:avvio', 'Lavori da fare definiti per iscritto col collaboratore IT', 2),
  ('SWISS1:avvio:3', 'SWISS1:avvio', 'Accessi, credenziali e finestra di fermo concordati col cliente', 3);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWISS1:lavorazione:0', 'SWISS1:lavorazione', 'Collaboratore IT contattato per l''avvio dei lavori', 0),
  ('SWISS1:lavorazione:1', 'SWISS1:lavorazione', 'Data dei lavori concordata col cliente e col collaboratore IT', 1),
  ('SWISS1:lavorazione:2', 'SWISS1:lavorazione', 'Backup fatto prima di toccare l''esistente', 2),
  ('SWISS1:lavorazione:3', 'SWISS1:lavorazione', 'Avanzamento dei lavori verificato col collaboratore IT', 3),
  ('SWISS1:lavorazione:4', 'SWISS1:lavorazione', 'Rapporto dell''intervento ricevuto per iscritto dal collaboratore IT', 4);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWISS1:chiusura:0', 'SWISS1:chiusura', 'Lavori verificati da noi, col cliente operativo', 0),
  ('SWISS1:chiusura:1', 'SWISS1:chiusura', 'Rapporto del collaboratore IT caricato nei documenti del cliente', 1),
  ('SWISS1:chiusura:2', 'SWISS1:chiusura', 'Cliente informato dell''esito e istruito sulle novità', 2),
  ('SWISS1:chiusura:3', 'SWISS1:chiusura', 'Ok definitivo del cliente ricevuto', 3);

-- ── 3. DOPO: tre sezioni per servizio, 26 punti in tutto ────────────
select z.servizio_id, z.ordine as sez, z.nome as sezione, z.bloccante, t.ordine, t.testo
  from public.servizio_sezioni z
  join public.servizio_step t on t.sezione_id = z.id
 where z.servizio_id in ('SWIIS1', 'SWISS1')
 order by z.servizio_id, z.ordine, t.ordine;
