-- BLOCCO 131 — GLI STEP DEI PRODOTTI DI CARMA ITALIA (11/11/2026)
--
-- Richiesta dell utente: gli step messi a posto per Carma Italia valgono per
-- tutti i clienti che hanno questi prodotti (e per i preventivi futuri):
--   Campagna pubblicitaria Meta Stage 1 e Stage 2, Ottimizzazione SEO Stage 1,
--   Strategia, Formazione campagne pubblicitarie Meta.
-- Nuovo prodotto «Automazione e-mail Custom» (annuale, senza prezzo): la voce
-- di Carma oggi agganciata all Email Marketing Stage 2 si sposta lì dal CRM
-- (Super Admin › Step dei preventivi › Fai le sistemazioni).
-- Solo il CATALOGO. Scritto senza $$ e senza ; dentro i testi.

-- 1. il prodotto nuovo (impostazioni dall Email Marketing Stage 2, senza prezzo)
insert into public.servizi (id, codice, nome, categoria, ricorrenza, descrizione, prezzo_netto, custom, ricorrente_mensile, creato_da_nome, step_rinnovo) values ('SWAUTMC1', 'SWAUTMC1', 'Automazione e-mail Custom', 'Marketing Canone', 'annuale', 'Automazione e-mail su misura: obiettivo concordato col cliente, collegamento tra sito e piattaforma mail, template grafico, contenuti, liste contatti, prove di invio e pubblicazione dell''automazione.', null, true, false, 'CRM', '["Controllo che l''automazione funzioni (invii, link e liste)","Verifica collegamenti API e accessi","Aggiornamento contenuti, se serve"]'::jsonb) on conflict (id) do nothing;
-- il controllo di ogni anno (step del rinnovo), anche se il prodotto c'era già
update public.servizi set step_rinnovo = '["Controllo che l''automazione funzioni (invii, link e liste)","Verifica collegamenti API e accessi","Aggiornamento contenuti, se serve"]'::jsonb where codice = 'SWAUTMC1';
insert into public.servizio_specializzazioni (servizio_id, specializzazione_id) values ('SWAUTMC1', 'grafica'), ('SWAUTMC1', 'marketing') on conflict do nothing;

-- 2. gli step: via le sezioni di prima (gli step cadono con loro), poi le nuove
delete from public.servizio_sezioni where servizio_id in ('SWCPMS1', 'SWCPMS2', 'SWFORCAM', 'SWSEMS1', 'SWAUTMC1', 'SWSEOS1');
-- SWCPMS1
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWCPMS1§avvio', 'SWCPMS1', 'Check-list di AVVIO', true, 0);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWCPMS1§avvio§0', 'SWCPMS1§avvio', 'Accesso all''account pubblicitario ricevuto', 0), ('SWCPMS1§avvio§1', 'SWCPMS1§avvio', 'Budget, obiettivo e pubblico definiti col cliente', 1);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWCPMS1§lavorazione', 'SWCPMS1', 'Lavorazione', false, 1);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWCPMS1§lavorazione§0', 'SWCPMS1§lavorazione', 'Definizione strategia (settaggio, budget e durata)', 0), ('SWCPMS1§lavorazione§1', 'SWCPMS1§lavorazione', 'Impostazione tracciamenti', 1), ('SWCPMS1§lavorazione§2', 'SWCPMS1§lavorazione', 'Creazione contenuti grafici', 2), ('SWCPMS1§lavorazione§3', 'SWCPMS1§lavorazione', 'Creazione contenuti testuali', 3), ('SWCPMS1§lavorazione§4', 'SWCPMS1§lavorazione', 'Struttura campagna e gruppi annunci', 4), ('SWCPMS1§lavorazione§5', 'SWCPMS1§lavorazione', 'Lancio campagna', 5);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWCPMS1§chiusura', 'SWCPMS1', 'Check-list di CHIUSURA', false, 2);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWCPMS1§chiusura§0', 'SWCPMS1§chiusura', 'Monitoraggio e ottimizzazione', 0), ('SWCPMS1§chiusura§1', 'SWCPMS1§chiusura', 'Raccolta risultati mensili', 1);
-- SWCPMS2
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWCPMS2§avvio', 'SWCPMS2', 'Check-list di AVVIO', true, 0);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWCPMS2§avvio§0', 'SWCPMS2§avvio', 'Accesso all''account pubblicitario ricevuto', 0), ('SWCPMS2§avvio§1', 'SWCPMS2§avvio', 'Budget, obiettivo e pubblico definiti col cliente', 1);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWCPMS2§lavorazione', 'SWCPMS2', 'Lavorazione', false, 1);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWCPMS2§lavorazione§0', 'SWCPMS2§lavorazione', 'Definizione strategia (settaggio, budget e durata)', 0), ('SWCPMS2§lavorazione§1', 'SWCPMS2§lavorazione', 'Impostazione tracciamenti', 1), ('SWCPMS2§lavorazione§2', 'SWCPMS2§lavorazione', 'Creazione contenuti grafici', 2), ('SWCPMS2§lavorazione§3', 'SWCPMS2§lavorazione', 'Creazione contenuti testuali', 3), ('SWCPMS2§lavorazione§4', 'SWCPMS2§lavorazione', 'Struttura campagna e gruppi annunci', 4), ('SWCPMS2§lavorazione§5', 'SWCPMS2§lavorazione', 'Lancio campagna', 5);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWCPMS2§chiusura', 'SWCPMS2', 'Check-list di CHIUSURA', false, 2);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWCPMS2§chiusura§0', 'SWCPMS2§chiusura', 'Monitoraggio e ottimizzazione', 0), ('SWCPMS2§chiusura§1', 'SWCPMS2§chiusura', 'Raccolta risultati mensili', 1);
-- SWFORCAM
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWFORCAM§avvio', 'SWFORCAM', 'Check-list di AVVIO', true, 0);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWFORCAM§avvio§0', 'SWFORCAM§avvio', 'Definizione programma col cliente', 0), ('SWFORCAM§avvio§1', 'SWFORCAM§avvio', 'Definizione ore del progetto', 1);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWFORCAM§lavorazione', 'SWFORCAM', 'Lavorazione', false, 1);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWFORCAM§lavorazione§0', 'SWFORCAM§lavorazione', 'Preparazione programma formativo', 0), ('SWFORCAM§lavorazione§1', 'SWFORCAM§lavorazione', 'Lezioni', 1);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWFORCAM§chiusura', 'SWFORCAM', 'Check-list di CHIUSURA', false, 2);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWFORCAM§chiusura§0', 'SWFORCAM§chiusura', 'Chiusura formazione', 0);
-- SWSEMS1
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWSEMS1§avvio', 'SWSEMS1', 'Check-list di AVVIO', true, 0);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWSEMS1§avvio§0', 'SWSEMS1§avvio', 'Obiettivi e budget condivisi col cliente', 0), ('SWSEMS1§avvio§1', 'SWSEMS1§avvio', 'Materiali e dati ricevuti', 1);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWSEMS1§lavorazione', 'SWSEMS1', 'Lavorazione', false, 1);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWSEMS1§lavorazione§0', 'SWSEMS1§lavorazione', 'Analisi situazione comunicativa', 0), ('SWSEMS1§lavorazione§1', 'SWSEMS1§lavorazione', 'Analisi situazione di marketing', 1), ('SWSEMS1§lavorazione§2', 'SWSEMS1§lavorazione', 'Analisi situazione di vendita', 2), ('SWSEMS1§lavorazione§3', 'SWSEMS1§lavorazione', 'Analisi situazione privacy', 3), ('SWSEMS1§lavorazione§4', 'SWSEMS1§lavorazione', 'Ricerca e benchmark', 4), ('SWSEMS1§lavorazione§5', 'SWSEMS1§lavorazione', 'Stesura strategia/piano', 5);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWSEMS1§chiusura', 'SWSEMS1', 'Check-list di CHIUSURA', false, 2);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWSEMS1§chiusura§0', 'SWSEMS1§chiusura', 'Versione definitiva consegnata', 0);
-- SWAUTMC1
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWAUTMC1§avvio', 'SWAUTMC1', 'Check-list di AVVIO', true, 0);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWAUTMC1§avvio§0', 'SWAUTMC1§avvio', 'Obiettivo concordato col cliente', 0), ('SWAUTMC1§avvio§1', 'SWAUTMC1§avvio', 'Accessi alla piattaforma ricevuti', 1), ('SWAUTMC1§avvio§2', 'SWAUTMC1§avvio', 'Brief e accessi riferiti al fornitore (facoltativo)', 2);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWAUTMC1§lavorazione', 'SWAUTMC1', 'Lavorazione', false, 1);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWAUTMC1§lavorazione§0', 'SWAUTMC1§lavorazione', 'Controllo piattaforme sito e mail', 0), ('SWAUTMC1§lavorazione§1', 'SWAUTMC1§lavorazione', 'Collegare API', 1), ('SWAUTMC1§lavorazione§2', 'SWAUTMC1§lavorazione', 'Template grafico', 2), ('SWAUTMC1§lavorazione§3', 'SWAUTMC1§lavorazione', 'Redazione contenuti', 3), ('SWAUTMC1§lavorazione§4', 'SWAUTMC1§lavorazione', 'Configurazione liste contatti', 4), ('SWAUTMC1§lavorazione§5', 'SWAUTMC1§lavorazione', 'Invio di prova e verifica (mail, indirizzi e link)', 5);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWAUTMC1§chiusura', 'SWAUTMC1', 'Check-list di CHIUSURA', false, 2);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWAUTMC1§chiusura§0', 'SWAUTMC1§chiusura', 'Pubblicazione automazione', 0);
-- SWSEOS1
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWSEOS1§avvio', 'SWSEOS1', 'Check-list di AVVIO', true, 0);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWSEOS1§avvio§0', 'SWSEOS1§avvio', 'Accesso al sito', 0), ('SWSEOS1§avvio§1', 'SWSEOS1§avvio', 'Accesso alla Search Console', 1), ('SWSEOS1§avvio§2', 'SWSEOS1§avvio', 'Obiettivo concordato col cliente', 2);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWSEOS1§lavorazione', 'SWSEOS1', 'Lavorazione', false, 1);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWSEOS1§lavorazione§0', 'SWSEOS1§lavorazione', 'Analisi keyword e concorrenza', 0), ('SWSEOS1§lavorazione§1', 'SWSEOS1§lavorazione', 'Ottimizzazione on-page (titoli, meta, contenuti)', 1), ('SWSEOS1§lavorazione§2', 'SWSEOS1§lavorazione', 'Ottimizzazione tecnica (velocità, indicizzazione)', 2), ('SWSEOS1§lavorazione§3', 'SWSEOS1§lavorazione', 'Link interni e struttura', 3);
insert into public.servizio_sezioni (id, servizio_id, nome, bloccante, ordine) values ('SWSEOS1§chiusura', 'SWSEOS1', 'Check-list di CHIUSURA', false, 2);
insert into public.servizio_step (id, sezione_id, testo, ordine) values ('SWSEOS1§chiusura§0', 'SWSEOS1§chiusura', 'Sito indicizzato senza errori in Search Console', 0);

-- 2b. via da TUTTI i prodotti gli step «Revisione col cliente» / «Revisioni col cliente»
-- (richiesta dell utente 11/11: non devono esserci da nessuna parte). Restano
-- Via anche «Primo/Secondo giro di revisione» (Brand: evoluzione visiva). Resta solo
-- «Revisione madrelingua» (Traduzioni): è il controllo di un madrelingua.
-- Prima il timbro sui prodotti toccati, poi la cancellazione.
update public.servizi set aggiornato_at = now() where id in (select z.servizio_id from public.servizio_sezioni z join public.servizio_step t on t.sezione_id = z.id where lower(trim(t.testo)) in ('revisione col cliente', 'revisioni col cliente', 'primo giro di revisione', 'secondo giro di revisione'));
delete from public.servizio_step where lower(trim(testo)) in ('revisione col cliente', 'revisioni col cliente', 'primo giro di revisione', 'secondo giro di revisione');

-- 3. il timbro: i CRM aperti rileggono questi prodotti
update public.servizi set aggiornato_at = now() where codice in ('SWCPMS1', 'SWCPMS2', 'SWFORCAM', 'SWSEMS1', 'SWAUTMC1', 'SWSEOS1');

-- controllo: 6 righe, 3 sezioni ciascuna · step: SWCPMS1 10, SWCPMS2 10, SWFORCAM 5, SWSEMS1 9, SWAUTMC1 10, SWSEOS1 8
-- e questo deve dare 0 (nessuno step di revisione col cliente o giro di revisione rimasto)
select count(*) as revisioni_rimaste from public.servizio_step where lower(trim(testo)) in ('revisione col cliente', 'revisioni col cliente', 'primo giro di revisione', 'secondo giro di revisione');
select s.codice, s.nome, count(distinct z.id) as sezioni, count(t.id) as step from public.servizi s left join public.servizio_sezioni z on z.servizio_id = s.id left join public.servizio_step t on t.sezione_id = z.id where s.codice in ('SWCPMS1', 'SWCPMS2', 'SWFORCAM', 'SWSEMS1', 'SWAUTMC1', 'SWSEOS1') group by s.codice, s.nome order by s.codice;
