-- 155 · I servizi Scalaweb come «Consigli degli esperti» pronti (30/11/2026)
-- Richiesta di Simone: nella libreria dei consigli del report mensile vanno
-- i servizi che offriamo. L'operativo, report per report, sceglie quello
-- adatto agli obiettivi e ai risultati del cliente e lo adatta (le modifiche
-- valgono solo per quel report). Si cambiano in Super Admin › Report mensile.
-- Video intervista e Notapp c'erano già (blocco 152). Se un consiglio c'è
-- già, non si tocca.

insert into public.report_testi (id, tipo, titolo, testo, evidenza, chiusura, ordine, creato_da_nome, aggiornato_at) values ('cons-servizio-fotografico', 'consiglio', 'Servizio fotografico', 'Le immagini sono la prima cosa che un cliente guarda. Foto professionali, realizzate da noi nella tua sede, fanno percepire **qualità e cura** prima ancora di leggere una parola.

Con un servizio fotografico dedicato rinnoviamo i contenuti dei tuoi canali con **scatti autentici di persone, spazi e prodotti**, pronti per social, sito e Google Business Profile. Contenuti veri ottengono più interazioni delle immagini di repertorio e rendono la tua attività **riconoscibile**.', 'Mezza giornata di scatti + selezione ed editing delle immagini migliori', 'Chiedici una proposta su misura per la tua attività.', 3, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, evidenza, chiusura, ordine, creato_da_nome, aggiornato_at) values ('cons-foto-video', 'consiglio', 'Foto + video', 'Oggi i contenuti video sono quelli che raggiungono più persone, soprattutto con Reel e storie. Unire **foto e video in un''unica giornata di produzione** ti dà materiale per settimane di comunicazione.

Realizziamo **scatti professionali e brevi video** pensati per i formati social: dietro le quinte, prodotti, persone e lavorazioni. Un archivio di contenuti autentici che rende il piano editoriale **più vario, più visto e più coinvolgente**.', 'Una giornata di produzione: foto + video brevi per social e sito', 'Raccontiamo insieme la tua attività, con immagini che parlano di te.', 4, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, evidenza, chiusura, ordine, creato_da_nome, aggiornato_at) values ('cons-google-business-profile', 'consiglio', 'Google Business Profile', 'Quando qualcuno cerca un servizio nella tua zona, la prima cosa che vede è la **scheda Google** dell''attività: orari, foto, recensioni e indicazioni. Una scheda curata porta **chiamate, visite e richieste**, una scheda trascurata le manda ai concorrenti.

Con la gestione del Google Business Profile ottimizziamo le informazioni, pubblichiamo **post e aggiornamenti** regolari, curiamo le immagini e ti aiutiamo nella **gestione delle recensioni**, monitorando ogni mese visualizzazioni, chiamate e indicazioni stradali.', 'Più visibilità nelle ricerche locali e su Google Maps', 'Fatti trovare nel momento esatto in cui ti stanno cercando.', 5, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, evidenza, chiusura, ordine, creato_da_nome, aggiornato_at) values ('cons-campagne-social', 'consiglio', 'Campagne social', 'I contenuti organici costruiscono la relazione, le **campagne sponsorizzate** la portano a molte più persone. Con un budget anche contenuto possiamo raggiungere **il pubblico giusto, nella zona giusta**, al momento giusto.

Studiamo obiettivi e pubblico, prepariamo inserzioni e testi coerenti con il tuo brand e **monitoriamo i risultati** durante tutta la campagna, ottimizzando in corso d''opera per ottenere più contatti, visite e interazioni.', 'Campagne Meta (Facebook e Instagram) su misura per i tuoi obiettivi', 'Trasformiamo la visibilità in nuovi contatti.', 6, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, evidenza, chiusura, ordine, creato_da_nome, aggiornato_at) values ('cons-campagna-google', 'consiglio', 'Campagna Google', 'Su Google le persone cercano **esattamente quello che offri**, nel momento in cui ne hanno bisogno. Una campagna Google Ads ti fa comparire **tra i primi risultati** proprio per quelle ricerche.

Selezioniamo le **parole chiave più profittevoli**, scriviamo annunci efficaci, impostiamo la geolocalizzazione sulla tua area e gestiamo il budget per ottenere **richieste e contatti qualificati**, con un monitoraggio costante dei risultati.', 'Intercetta chi ti sta già cercando su Google', 'Mettiamo la tua attività davanti ai clienti giusti.', 7, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, evidenza, chiusura, ordine, creato_da_nome, aggiornato_at) values ('cons-email-marketing-espositori', 'consiglio', 'Email marketing per espositori', 'Partecipare a una fiera è un investimento importante: la differenza la fanno **i contatti che riesci a portare allo stand** e quelli che riesci a coltivare dopo.

Con una sequenza di **email prima, durante e dopo la fiera** invitiamo clienti e potenziali clienti a venirti a trovare, ricordiamo stand e appuntamenti e trasformiamo i contatti raccolti in **relazioni commerciali**, con testi e grafiche coerenti con il tuo brand.', 'Inviti, promemoria e follow-up per la tua prossima fiera', 'Arriva in fiera con un''agenda già piena di appuntamenti.', 8, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, evidenza, chiusura, ordine, creato_da_nome, aggiornato_at) values ('cons-gestione-social', 'consiglio', 'Gestione social', 'Essere presenti sui social con continuità è ciò che fa ricordare un''attività. Una gestione professionale significa **un piano editoriale studiato**, contenuti curati e un **presidio costante** di commenti e messaggi.

Ci occupiamo di tutto: dalla strategia ai testi, dalle grafiche alla programmazione, fino all''**analisi mensile dei risultati**, così ogni contenuto diventa un tassello di una comunicazione coerente e riconoscibile.', 'Piano editoriale + contenuti + gestione dei canali, ogni mese', 'Lascia a noi i tuoi social e concentrati sul tuo lavoro.', 9, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, evidenza, chiusura, ordine, creato_da_nome, aggiornato_at) values ('cons-ottimizzazione-seo', 'consiglio', 'Ottimizzazione SEO', 'Un sito che non compare su Google è un sito che pochi vedono. L''ottimizzazione SEO lavora per portare il tuo sito **più in alto nei risultati di ricerca**, in modo stabile e senza pagare ogni clic.

Analizziamo le **parole chiave del tuo settore**, ottimizziamo contenuti e aspetti tecnici delle pagine, miglioriamo la velocità del sito e studiamo i concorrenti per individuare **spazi di crescita**, con un monitoraggio continuo del posizionamento.', 'Più visite dal motore di ricerca, mese dopo mese', 'Fatti trovare da chi cerca quello che offri.', 10, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, evidenza, chiusura, ordine, creato_da_nome, aggiornato_at) values ('cons-landing-page', 'consiglio', 'Landing page', 'Quando una campagna funziona, la pagina su cui arrivano le persone fa la differenza tra **un visitatore e un contatto**. Una landing page è una pagina pensata per **un solo obiettivo**: farti chiedere un preventivo, una chiamata o un appuntamento.

Progettiamo testi, grafica e modulo di contatto per **guidare chi arriva all''azione**, con una pagina veloce, chiara e ottimizzata per il telefono, collegata alle tue campagne per misurare ogni richiesta.', 'Una pagina dedicata per trasformare le visite in richieste', 'Diamo alle tue campagne la pagina che meritano.', 11, 'CRM (report)', now()) on conflict (id) do nothing;

-- Controllo: attesi 11 consigli
select count(*) as consigli from public.report_testi where tipo = 'consiglio';
