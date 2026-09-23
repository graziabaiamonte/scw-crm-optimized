-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 50 — CHECK-LIST PER SETTE SERVIZI CHE NE AVEVANO UNA RIGA
-- (23/09/2026, richiesta dell utente)
--
-- Dal controllo a tappeto: Checkup 360°, Integrazione tra i gestionali,
-- Hosting e Dominio Stage 5, Licenze e canoni ricorrenti, Servizio email
-- stage 1 e stage 3, Portale rivenditori. Tutti e sette avevano una
-- sezione sola con dentro un punto generico.
--
-- ⚠️ IL CHECKUP 360° NON SEGUE LO SCHEMA DELLE ALTRE. Invece di
-- avvio/lavorazione/chiusura ha SETTE sezioni: l avvio, poi una per
-- ciascuna delle cinque aree del sopralluogo (IT e sicurezza, privacy e
-- GDPR, sito ed e-commerce, marketing e comunicazione, CRM e
-- gestionali), poi la chiusura. È così che si svolge il sopralluogo ed
-- è così che poi si scrive il documento di analisi: chi lo esegue segue
-- le sezioni in ordine e non esce dall azienda con un area scoperta.
--
-- Dove si parla di contenuti, quelli GRAFICI e quelli TESTUALI stanno su
-- due voci diverse, come nel resto del CRM.
--
-- ⚠️ PRIMA DI LANCIARLO: chiudere o ricaricare il CRM su OGNI computer.
-- Una scheda rimasta aperta sull anagrafica Prodotti/Servizi rimanda su
-- la sua copia e disfa tutto — è successo il 22/09 col preventivo 56.
--
-- Il blocco si può rilanciare: prima cancella le sezioni dei sette
-- servizi (e con loro gli step, per cascata) e poi le rifà.
-- ═══════════════════════════════════════════════════════════════════════

-- ── 1. PRIMA: com è messo adesso ──────────────────────────────────────
select z.servizio_id, z.nome as sezione, t.ordine, t.testo
  from public.servizio_sezioni z
  left join public.servizio_step t on t.sezione_id = z.id
 where z.servizio_id in ('SWANA360-1', 'SWGEST1', 'SWHDS5', 'SWGWSLIC', 'SWEMS1', 'SWEMS3', 'SWECOM1')
 order by z.servizio_id, z.ordine, t.ordine;

-- ── 2. Pulizia, così il blocco si può rilanciare ──────────────────────
delete from public.servizio_sezioni where servizio_id in ('SWANA360-1', 'SWGEST1', 'SWHDS5', 'SWGWSLIC', 'SWEMS1', 'SWEMS3', 'SWECOM1');

-- ═══ SWANA360-1 · Checkup Aziendale 360° — 7 sezioni, 33 punti
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine)
values
  ('SWANA360-1:avvio', 'SWANA360-1', 'Check-list di AVVIO', true, 0),
  ('SWANA360-1:it', 'SWANA360-1', 'Rilievo IT e sicurezza', false, 1),
  ('SWANA360-1:privacy', 'SWANA360-1', 'Rilievo privacy e GDPR', false, 2),
  ('SWANA360-1:sito', 'SWANA360-1', 'Rilievo sito ed e-commerce', false, 3),
  ('SWANA360-1:marketing', 'SWANA360-1', 'Rilievo marketing e comunicazione', false, 4),
  ('SWANA360-1:crm', 'SWANA360-1', 'Rilievo CRM e gestionali', false, 5),
  ('SWANA360-1:chiusura', 'SWANA360-1', 'Check-list di CHIUSURA', false, 6);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWANA360-1:avvio:0', 'SWANA360-1:avvio', 'Sopralluogo fissato col cliente (data, sedi da visitare, referenti)', 0),
  ('SWANA360-1:avvio:1', 'SWANA360-1:avvio', 'Referente tecnico e referente amministrativo del cliente individuati', 1),
  ('SWANA360-1:avvio:2', 'SWANA360-1:avvio', 'Modulo di sopralluogo preparato per tutte e cinque le aree', 2),
  ('SWANA360-1:avvio:3', 'SWANA360-1:avvio', 'Autorizzazione del cliente a esaminare postazioni, account e documenti', 3);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWANA360-1:it:0', 'SWANA360-1:it', 'Postazioni censite (sistema operativo, età, licenze)', 0),
  ('SWANA360-1:it:1', 'SWANA360-1:it', 'Dove risiedono i dati di lavoro verificato (account personali o aziendali)', 1),
  ('SWANA360-1:it:2', 'SWANA360-1:it', 'Backup: presenza, frequenza e prova di ripristino verificati', 2),
  ('SWANA360-1:it:3', 'SWANA360-1:it', 'Antivirus, aggiornamenti e verifica in due passaggi controllati', 3),
  ('SWANA360-1:it:4', 'SWANA360-1:it', 'Rete, connettività e accessi da remoto rilevati', 4),
  ('SWANA360-1:it:5', 'SWANA360-1:it', 'Software privo di licenza segnalato', 5);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWANA360-1:privacy:0', 'SWANA360-1:privacy', 'Documentazione privacy richiesta (informative, registro, nomine)', 0),
  ('SWANA360-1:privacy:1', 'SWANA360-1:privacy', 'Fornitori che trattano dati censiti e contratti verificati', 1),
  ('SWANA360-1:privacy:2', 'SWANA360-1:privacy', 'Cookie banner e policy confrontati con gli strumenti davvero installati', 2),
  ('SWANA360-1:privacy:3', 'SWANA360-1:privacy', 'Archivi cartacei e videosorveglianza rilevati in tutte le sedi', 3),
  ('SWANA360-1:privacy:4', 'SWANA360-1:privacy', 'Formazione e autorizzazioni al personale verificate', 4);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWANA360-1:sito:0', 'SWANA360-1:sito', 'Catalogo online misurato (prodotti, disponibilità, politica di prezzo)', 0),
  ('SWANA360-1:sito:1', 'SWANA360-1:sito', 'Percorso di acquisto provato dal vivo, da computer e da telefono', 1),
  ('SWANA360-1:sito:2', 'SWANA360-1:sito', 'Dove finiscono i dati degli ordini verificato', 2),
  ('SWANA360-1:sito:3', 'SWANA360-1:sito', 'Prestazioni e posizionamento del sito rilevati', 3);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWANA360-1:marketing:0', 'SWANA360-1:marketing', 'Canali attivi censiti (social, newsletter, campagne, Google Business)', 0),
  ('SWANA360-1:marketing:1', 'SWANA360-1:marketing', 'Comunicazione ai clienti già acquisiti verificata', 1),
  ('SWANA360-1:marketing:2', 'SWANA360-1:marketing', 'Automazioni esistenti rilevate (carrelli, promozioni, riattivazione)', 2),
  ('SWANA360-1:marketing:3', 'SWANA360-1:marketing', 'Contenuti grafici disponibili censiti', 3),
  ('SWANA360-1:marketing:4', 'SWANA360-1:marketing', 'Contenuti testuali disponibili censiti', 4);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWANA360-1:crm:0', 'SWANA360-1:crm', 'Gestionali in uso censiti, con chi li usa e per cosa', 0),
  ('SWANA360-1:crm:1', 'SWANA360-1:crm', 'Interfacce disponibili verificate su ogni gestionale (API o esportazioni)', 1),
  ('SWANA360-1:crm:2', 'SWANA360-1:crm', 'Doppi inserimenti e passaggi manuali individuati', 2),
  ('SWANA360-1:crm:3', 'SWANA360-1:crm', 'Come circolano ordini, commesse e tempi rilevato', 3);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWANA360-1:chiusura:0', 'SWANA360-1:chiusura', 'Criticità numerate con codice, gravità e soluzione', 0),
  ('SWANA360-1:chiusura:1', 'SWANA360-1:chiusura', 'Documento di analisi scritto e riletto', 1),
  ('SWANA360-1:chiusura:2', 'SWANA360-1:chiusura', 'Analisi presentata al cliente', 2),
  ('SWANA360-1:chiusura:3', 'SWANA360-1:chiusura', 'Preventivo collegato ai codici delle criticità', 3),
  ('SWANA360-1:chiusura:4', 'SWANA360-1:chiusura', 'Copia del documento caricata nei documenti del cliente', 4);

-- ═══ SWGEST1 · Integrazione tra i gestionali — 3 sezioni, 14 punti
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine)
values
  ('SWGEST1:avvio', 'SWGEST1', 'Check-list di AVVIO', true, 0),
  ('SWGEST1:lavorazione', 'SWGEST1', 'Lavorazione', false, 1),
  ('SWGEST1:chiusura', 'SWGEST1', 'Check-list di CHIUSURA', false, 2);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWGEST1:avvio:0', 'SWGEST1:avvio', 'Gestionali coinvolti e versioni censiti', 0),
  ('SWGEST1:avvio:1', 'SWGEST1:avvio', 'Interfacce disponibili verificate su ogni gestionale (API o esportazioni)', 1),
  ('SWGEST1:avvio:2', 'SWGEST1:avvio', 'Credenziali amministrative ricevute per ogni sistema', 2),
  ('SWGEST1:avvio:3', 'SWGEST1:avvio', 'Flusso dei dati da ottenere concordato col cliente e messo per iscritto', 3);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWGEST1:lavorazione:0', 'SWGEST1:lavorazione', 'Tracciato dei dati definito, campo per campo', 0),
  ('SWGEST1:lavorazione:1', 'SWGEST1:lavorazione', 'Ambiente di prova preparato, separato da quello in uso', 1),
  ('SWGEST1:lavorazione:2', 'SWGEST1:lavorazione', 'Passaggio dal gestionale di origine a quello di destinazione sviluppato e provato', 2),
  ('SWGEST1:lavorazione:3', 'SWGEST1:lavorazione', 'Apertura automatica della commessa sul timbratore sviluppata e provata', 3),
  ('SWGEST1:lavorazione:4', 'SWGEST1:lavorazione', 'Rilevazione delle timbrature per commessa collegata al CRM', 4),
  ('SWGEST1:lavorazione:5', 'SWGEST1:lavorazione', 'Prova completa su dati veri, con l''ufficio che verifica il risultato', 5);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWGEST1:chiusura:0', 'SWGEST1:chiusura', 'Doppio inserimento manuale sparito, verificato con chi lavora', 0),
  ('SWGEST1:chiusura:1', 'SWGEST1:chiusura', 'Gestione degli errori e degli avvisi provata', 1),
  ('SWGEST1:chiusura:2', 'SWGEST1:chiusura', 'Istruzioni operative consegnate al cliente', 2),
  ('SWGEST1:chiusura:3', 'SWGEST1:chiusura', 'Ok definitivo del cliente ricevuto', 3);

-- ═══ SWHDS5 · Hosting e Dominio Stage 5 — 3 sezioni, 10 punti
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine)
values
  ('SWHDS5:avvio', 'SWHDS5', 'Check-list di AVVIO', true, 0),
  ('SWHDS5:lavorazione', 'SWHDS5', 'Lavorazione', false, 1),
  ('SWHDS5:chiusura', 'SWHDS5', 'Check-list di CHIUSURA', false, 2);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWHDS5:avvio:0', 'SWHDS5:avvio', 'Scadenze di dominio, hosting e certificato verificate', 0),
  ('SWHDS5:avvio:1', 'SWHDS5:avvio', 'Intestazione del dominio confermata (il cliente ne è il proprietario)', 1),
  ('SWHDS5:avvio:2', 'SWHDS5:avvio', 'Accessi al pannello di gestione disponibili', 2);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWHDS5:lavorazione:0', 'SWHDS5:lavorazione', 'Rinnovo del dominio eseguito', 0),
  ('SWHDS5:lavorazione:1', 'SWHDS5:lavorazione', 'Rinnovo dello spazio hosting eseguito', 1),
  ('SWHDS5:lavorazione:2', 'SWHDS5:lavorazione', 'Certificato SSL rinnovato e installato', 2),
  ('SWHDS5:lavorazione:3', 'SWHDS5:lavorazione', 'Sito raggiungibile in https verificato, senza avvisi del browser', 3);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWHDS5:chiusura:0', 'SWHDS5:chiusura', 'Nuove scadenze annotate e promemoria fissato', 0),
  ('SWHDS5:chiusura:1', 'SWHDS5:chiusura', 'Ricevute dei rinnovi caricate nei documenti del cliente', 1),
  ('SWHDS5:chiusura:2', 'SWHDS5:chiusura', 'Cliente informato del rinnovo e della prossima scadenza', 2);

-- ═══ SWGWSLIC · Licenze e canoni ricorrenti — 3 sezioni, 10 punti
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine)
values
  ('SWGWSLIC:avvio', 'SWGWSLIC', 'Check-list di AVVIO', true, 0),
  ('SWGWSLIC:lavorazione', 'SWGWSLIC', 'Lavorazione', false, 1),
  ('SWGWSLIC:chiusura', 'SWGWSLIC', 'Check-list di CHIUSURA', false, 2);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWGWSLIC:avvio:0', 'SWGWSLIC:avvio', 'Licenze da attivare o rinnovare elencate dal preventivo accettato', 0),
  ('SWGWSLIC:avvio:1', 'SWGWSLIC:avvio', 'Numero di utenti e di postazioni confermato col cliente', 1),
  ('SWGWSLIC:avvio:2', 'SWGWSLIC:avvio', 'Intestazione e metodo di pagamento concordati', 2);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWGWSLIC:lavorazione:0', 'SWGWSLIC:lavorazione', 'Licenze Google Workspace attivate o rinnovate per gli utenti previsti', 0),
  ('SWGWSLIC:lavorazione:1', 'SWGWSLIC:lavorazione', 'Licenze antivirus attivate o rinnovate sulle postazioni previste', 1),
  ('SWGWSLIC:lavorazione:2', 'SWGWSLIC:lavorazione', 'Rinnovo del dominio aziendale eseguito', 2),
  ('SWGWSLIC:lavorazione:3', 'SWGWSLIC:lavorazione', 'Utenze e assegnazioni verificate una per una', 3);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWGWSLIC:chiusura:0', 'SWGWSLIC:chiusura', 'Scadenze dei rinnovi annotate con promemoria', 0),
  ('SWGWSLIC:chiusura:1', 'SWGWSLIC:chiusura', 'Fatture e ricevute caricate nei documenti del cliente', 1),
  ('SWGWSLIC:chiusura:2', 'SWGWSLIC:chiusura', 'Riepilogo di licenze, utenti e costi inviato al cliente', 2);

-- ═══ SWEMS1 · Servizio email stage 1 — 3 sezioni, 11 punti
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine)
values
  ('SWEMS1:avvio', 'SWEMS1', 'Check-list di AVVIO', true, 0),
  ('SWEMS1:lavorazione', 'SWEMS1', 'Lavorazione', false, 1),
  ('SWEMS1:chiusura', 'SWEMS1', 'Check-list di CHIUSURA', false, 2);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWEMS1:avvio:0', 'SWEMS1:avvio', 'Dominio aziendale verificato e accesso al DNS disponibile', 0),
  ('SWEMS1:avvio:1', 'SWEMS1:avvio', 'Indirizzi da creare concordati col cliente (nomi e persone)', 1),
  ('SWEMS1:avvio:2', 'SWEMS1:avvio', 'Eventuale casella esistente da migrare individuata', 2);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWEMS1:lavorazione:0', 'SWEMS1:lavorazione', 'Casella da 5 GB creata sul dominio aziendale', 0),
  ('SWEMS1:lavorazione:1', 'SWEMS1:lavorazione', 'Antispam e antivirus attivati', 1),
  ('SWEMS1:lavorazione:2', 'SWEMS1:lavorazione', 'Record SPF, DKIM e DMARC impostati sul DNS', 2),
  ('SWEMS1:lavorazione:3', 'SWEMS1:lavorazione', 'Posta esistente migrata, se prevista', 3),
  ('SWEMS1:lavorazione:4', 'SWEMS1:lavorazione', 'Invio e ricezione provati, da computer e da telefono', 4);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWEMS1:chiusura:0', 'SWEMS1:chiusura', 'Recapito verificato con una prova di invio, senza finire nello spam', 0),
  ('SWEMS1:chiusura:1', 'SWEMS1:chiusura', 'Credenziali e istruzioni di configurazione consegnate al cliente', 1),
  ('SWEMS1:chiusura:2', 'SWEMS1:chiusura', 'Cliente informato e casella in uso', 2);

-- ═══ SWEMS3 · Servizio email stage 3 — 3 sezioni, 11 punti
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine)
values
  ('SWEMS3:avvio', 'SWEMS3', 'Check-list di AVVIO', true, 0),
  ('SWEMS3:lavorazione', 'SWEMS3', 'Lavorazione', false, 1),
  ('SWEMS3:chiusura', 'SWEMS3', 'Check-list di CHIUSURA', false, 2);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWEMS3:avvio:0', 'SWEMS3:avvio', 'Dominio aziendale verificato e accesso al DNS disponibile', 0),
  ('SWEMS3:avvio:1', 'SWEMS3:avvio', 'Indirizzi da creare concordati col cliente (nomi e persone)', 1),
  ('SWEMS3:avvio:2', 'SWEMS3:avvio', 'Eventuale casella esistente da migrare individuata', 2);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWEMS3:lavorazione:0', 'SWEMS3:lavorazione', 'Casella da 50 GB creata sul dominio aziendale', 0),
  ('SWEMS3:lavorazione:1', 'SWEMS3:lavorazione', 'Antispam e antivirus attivati', 1),
  ('SWEMS3:lavorazione:2', 'SWEMS3:lavorazione', 'Record SPF, DKIM e DMARC impostati sul DNS', 2),
  ('SWEMS3:lavorazione:3', 'SWEMS3:lavorazione', 'Posta esistente migrata, se prevista', 3),
  ('SWEMS3:lavorazione:4', 'SWEMS3:lavorazione', 'Invio e ricezione provati, da computer e da telefono', 4);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWEMS3:chiusura:0', 'SWEMS3:chiusura', 'Recapito verificato con una prova di invio, senza finire nello spam', 0),
  ('SWEMS3:chiusura:1', 'SWEMS3:chiusura', 'Credenziali e istruzioni di configurazione consegnate al cliente', 1),
  ('SWEMS3:chiusura:2', 'SWEMS3:chiusura', 'Cliente informato e casella in uso', 2);

-- ═══ SWECOM1 · Portale rivenditori e gestione ordini — 3 sezioni, 16 punti
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine)
values
  ('SWECOM1:avvio', 'SWECOM1', 'Check-list di AVVIO', true, 0),
  ('SWECOM1:lavorazione', 'SWECOM1', 'Lavorazione', false, 1),
  ('SWECOM1:chiusura', 'SWECOM1', 'Check-list di CHIUSURA', false, 2);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWECOM1:avvio:0', 'SWECOM1:avvio', 'Fasce di rivenditori e listini per fascia definiti col cliente', 0),
  ('SWECOM1:avvio:1', 'SWECOM1:avvio', 'Regole di sconto e meccaniche a quantità messe per iscritto', 1),
  ('SWECOM1:avvio:2', 'SWECOM1:avvio', 'Elenco dei rivenditori e dei loro dati ricevuto', 2),
  ('SWECOM1:avvio:3', 'SWECOM1:avvio', 'Canali da unificare censiti (online e offline) e chi li gestisce', 3);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWECOM1:lavorazione:0', 'SWECOM1:lavorazione', 'Area riservata ai rivenditori creata sulla piattaforma', 0),
  ('SWECOM1:lavorazione:1', 'SWECOM1:lavorazione', 'Listini e scontistiche per fascia caricati e applicati in automatico', 1),
  ('SWECOM1:lavorazione:2', 'SWECOM1:lavorazione', 'Meccaniche promozionali e acquisto a quantità impostati', 2),
  ('SWECOM1:lavorazione:3', 'SWECOM1:lavorazione', 'Dati di ordini e spedizioni unificati in un punto solo', 3),
  ('SWECOM1:lavorazione:4', 'SWECOM1:lavorazione', 'Stato di avanzamento dell''ordine condiviso coi soci', 4),
  ('SWECOM1:lavorazione:5', 'SWECOM1:lavorazione', 'Contenuti grafici dell''area riservata preparati', 5),
  ('SWECOM1:lavorazione:6', 'SWECOM1:lavorazione', 'Contenuti testuali dell''area riservata preparati', 6),
  ('SWECOM1:lavorazione:7', 'SWECOM1:lavorazione', 'Prova completa con un rivenditore pilota', 7);

insert into public.servizio_step (id, sezione_id, testo, ordine)
values
  ('SWECOM1:chiusura:0', 'SWECOM1:chiusura', 'Ordine di prova completato, dall''inserimento alla spedizione', 0),
  ('SWECOM1:chiusura:1', 'SWECOM1:chiusura', 'Tempi di evasione e passaggi manuali misurati prima e dopo', 1),
  ('SWECOM1:chiusura:2', 'SWECOM1:chiusura', 'Rivenditori avvisati e istruiti sull''area riservata', 2),
  ('SWECOM1:chiusura:3', 'SWECOM1:chiusura', 'Ok definitivo del cliente ricevuto', 3);

-- ── 3. DOPO: 25 sezioni e 105 punti sui sette servizi ─────────────────
select z.servizio_id, z.ordine as sez, z.nome as sezione, z.bloccante, t.ordine, t.testo
  from public.servizio_sezioni z
  join public.servizio_step t on t.sezione_id = z.id
 where z.servizio_id in ('SWANA360-1', 'SWGEST1', 'SWHDS5', 'SWGWSLIC', 'SWEMS1', 'SWEMS3', 'SWECOM1')
 order by z.servizio_id, z.ordine, t.ordine;
