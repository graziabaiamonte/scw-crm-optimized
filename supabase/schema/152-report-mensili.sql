-- ═══════════════════════════════════════════════════════════════════════
-- BLOCCO 152 — IL REPORT MENSILE DEL CLIENTE (28/11/2026)
--
-- Richiesta di Simone: gli operativi preparano da soli, con pochi clic, il
-- report mensile che oggi si fa in Canva. Due tabelle:
--   · report_mensili = un report per cliente e mese (id «azienda:2026-11»):
--     attività, numeri dei canali, risultati, consiglio. Stato: bozza →
--     da_approvare (l'operativo lo manda) → approvato (la Proprietà dà l'OK
--     e il PDF va nella cartella del cliente in SharePoint).
--   · report_testi = la libreria: i testi standard delle ATTIVITÀ (per
--     servizio, coi prefissi dei codici) e i CONSIGLI DEGLI ESPERTI pronti.
--     La cambia la Proprietà da Super Admin › Report mensile.
-- I testi di partenza vengono dai report Canva di Bluesynt, FSC e Gallia.
--
-- Da lanciare PRIMA della pubblicazione.
-- ═══════════════════════════════════════════════════════════════════════

create table if not exists public.report_mensili (
  id                 text primary key,
  azienda_id         text not null,
  azienda_nome       text,
  mese               text not null,
  stato              text not null default 'bozza',
  dati               jsonb not null default '{}'::jsonb,
  inviato_da_nome    text,
  inviato_at         timestamptz,
  approvato_da_nome  text,
  approvato_at       timestamptz,
  pdf_nome           text,
  pdf_url            text,
  creato_da_id       text,
  creato_da_nome     text,
  creato_at          timestamptz not null default now(),
  aggiornato_at      timestamptz
);

create index if not exists report_mensili_azienda on public.report_mensili (azienda_id, mese);

drop trigger if exists tocca_report_mensili on public.report_mensili;
create trigger tocca_report_mensili before update on public.report_mensili
  for each row execute function public.tocca_aggiornato();

alter table public.report_mensili enable row level security;
revoke all on public.report_mensili from anon;

drop policy if exists "report_mensili_team" on public.report_mensili;
create policy "report_mensili_team" on public.report_mensili
  for all to authenticated
  using (public.utente_corrente() is not null)
  with check (public.utente_corrente() is not null);

alter publication supabase_realtime add table public.report_mensili;

create table if not exists public.report_testi (
  id              text primary key,
  tipo            text not null,
  titolo          text not null,
  testo           text,
  prefissi        text,
  evidenza        text,
  chiusura        text,
  ordine          integer not null default 0,
  ritirato        boolean not null default false,
  creato_da_id    text,
  creato_da_nome  text,
  creato_at       timestamptz not null default now(),
  aggiornato_at   timestamptz
);

drop trigger if exists tocca_report_testi on public.report_testi;
create trigger tocca_report_testi before update on public.report_testi
  for each row execute function public.tocca_aggiornato();

alter table public.report_testi enable row level security;
revoke all on public.report_testi from anon;

drop policy if exists "report_testi_team" on public.report_testi;
create policy "report_testi_team" on public.report_testi
  for all to authenticated
  using (public.utente_corrente() is not null)
  with check (public.utente_corrente() is not null);

alter publication supabase_realtime add table public.report_testi;

-- I testi di partenza (se ci sono già, non si toccano)
insert into public.report_testi (id, tipo, titolo, testo, prefissi, ordine, creato_da_nome, aggiornato_at) values ('att-piano-editoriale', 'attivita', 'PIANO EDITORIALE', '**L''attività comprende l''analisi degli obiettivi** di comunicazione del mese, lo **studio del calendario e delle ricorrenze** utili a valorizzare il brand, la **definizione dei temi** e degli angoli di comunicazione, la **stesura dei testi** con relativa revisione, la selezione o la **produzione dei contenuti visivi** coerenti con l''identità aziendale e la **programmazione** ragionata delle uscite.

A questo si aggiunge il costante **allineamento tra messaggio, tono di voce e posizionamento**, affinché ogni contenuto sia un tassello di una narrazione continua e riconoscibile.', 'SWGSM, SWGSL, SWGSFA, SWCOMST', 1, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, prefissi, ordine, creato_da_nome, aggiornato_at) values ('att-gestione-social', 'attivita', 'GESTIONE SOCIAL', 'La presenza sui canali social prevede il presidio quotidiano delle piattaforme, con il **monitoraggio di pubblicazioni, commenti e messaggi** ricevuti, l''**analisi delle metriche** di engagement e reach, l''**interpretazione dei dati**, il conseguente adattamento dei contenuti ai formati e agli algoritmi in continua evoluzione di ciascun canale e il **monitoraggio delle attività dei competitor**.

È un lavoro di ascolto e ottimizzazione continua, dove la reattività e la lettura corretta dei segnali fanno la differenza.', 'SWGSM, SWGSL, SWGSFA, SWCOMST', 2, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, prefissi, ordine, creato_da_nome, aggiornato_at) values ('att-gbp', 'attivita', 'GOOGLE BUSINESS PROFILE', '**L''attività include l''ottimizzazione costante delle informazioni** aziendali, l''**aggiornamento** di orari, servizi e categorie, la **pubblicazione di post** e aggiornamenti, il **caricamento e la cura delle immagini**, la **gestione delle recensioni** e il **monitoraggio delle statistiche** di visualizzazione e interazione.

A questo si affianca l''**attenzione ai frequenti aggiornamenti degli strumenti Google** e alle logiche di **ranking locale**, che determinano quanto e come l''azienda viene mostrata a chi cerca nella propria zona. Una scheda curata e presidiata con continuità è ciò che consente di intercettare la domanda nel momento esatto in cui si manifesta.', 'SWGBP, SWCREGBP', 3, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, prefissi, ordine, creato_da_nome, aggiornato_at) values ('att-newsletter', 'attivita', 'NEWSLETTER', 'L''attività comprende la **definizione degli obiettivi e dei temi** di ciascun invio, la **gestione e la segmentazione delle liste** di contatti nel rispetto delle normative sulla privacy, la **stesura di testi** capaci di catturare l''attenzione e di spingere all''azione, la **progettazione grafica** del messaggio coerente con l''identità del brand e la **scelta strategica dei tempi e della frequenza** di invio.

A questo si aggiunge l''**analisi dei risultati** che permette di capire cosa funziona e di affinare progressivamente le comunicazioni successive. È proprio questo processo di ottimizzazione continua a rendere le mail uno strumento capace di generare relazioni, fiducia e opportunità concrete nel tempo.', 'SWMMK, SWAUTMC, SWEMS', 4, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, prefissi, ordine, creato_da_nome, aggiornato_at) values ('att-campagna-google', 'attivita', 'CAMPAGNA GOOGLE', 'L''attività comprende l''**analisi degli obiettivi e del pubblico** da intercettare, la **ricerca e la selezione delle parole chiave** più profittevoli, la **geolocalizzazione** nelle aree di maggiore interesse per l''azienda, la **stesura di annunci** persuasivi e coerenti con l''intento di ricerca, la **strutturazione delle campagne** e dei gruppi di annunci, l''impostazione delle offerte e la **strategia di distribuzione del budget**.', 'SWCGS', 5, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, prefissi, ordine, creato_da_nome, aggiornato_at) values ('att-campagna-meta', 'attivita', 'CAMPAGNA META', 'L''attività comprende la **definizione degli obiettivi** della campagna, l''**individuazione del pubblico** da raggiungere, la **preparazione dei contenuti e dei testi** delle inserzioni, l''impostazione del **budget e della durata** e il **monitoraggio delle performance**, apportando ottimizzazioni in corso d''opera per migliorare i risultati in termini di copertura, interazione e conversione.', 'SWCPMS', 6, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, prefissi, ordine, creato_da_nome, aggiornato_at) values ('att-campagna-linkedin', 'attivita', 'CAMPAGNA LINKEDIN', 'L''attività comprende la **definizione degli obiettivi** della campagna, la **scelta del pubblico professionale** per ruolo, settore e area geografica, la **preparazione delle inserzioni**, l''impostazione del **budget** e il **monitoraggio dei risultati**, con le ottimizzazioni necessarie durante il periodo di pubblicazione.', 'SWCPLS', 7, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, prefissi, ordine, creato_da_nome, aggiornato_at) values ('att-sito', 'attivita', 'GESTIONE E MANUTENZIONE SITO', 'L''attività comprende il **monitoraggio costante delle prestazioni** e dei tempi di caricamento, l''**aggiornamento di plugin, temi e componenti tecnici** per garantire stabilità e compatibilità, la **verifica del corretto funzionamento** di form, link e pagine, l''aggiornamento dei contenuti e delle informazioni aziendali e l''**ottimizzazione della fruibilità da dispositivi mobili**.

A questo si aggiunge la **risoluzione tempestiva di eventuali malfunzionamenti**, spesso invisibili all''utente ma determinanti per l''esperienza di navigazione, il **rinnovo del dominio**, la gestione dello spazio hosting, la configurazione dei parametri tecnici del sito e delle email collegate e i **controlli dei certificati di sicurezza** che garantiscono una connessione protetta.', 'SWGWCS, SWGWUS, SWHDS', 8, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, prefissi, ordine, creato_da_nome, aggiornato_at) values ('att-seo', 'attivita', 'OTTIMIZZAZIONE SEO E POSIZIONAMENTO', 'L''attività prevede l''**analisi delle parole chiave** più rilevanti per il settore e per gli obiettivi dell''azienda, l''**ottimizzazione dei contenuti e degli elementi tecnici** delle pagine, il **miglioramento della velocità** del sito, la costruzione dell''autorevolezza attraverso una **strategia di contenuti di valore** e il **monitoraggio continuo del posizionamento** sulle ricerche di interesse.

A questo si affianca un''attenta **analisi della concorrenza**: lo studio di come si posizionano i competitor, delle parole chiave su cui puntano e delle strategie che adottano permette di individuare spazi di crescita. Gli algoritmi di Google evolvono di continuo e i concorrenti lavorano nella stessa direzione: per questo serve un presidio costante.', 'SWSEO, SWBSFA, SWGEO', 9, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, prefissi, ordine, creato_da_nome, aggiornato_at) values ('att-grafiche', 'attivita', 'CREAZIONE GRAFICHE', 'L''attività ha compreso lo **studio di un''impostazione visiva** coerente con il messaggio da veicolare, la **scelta di colori, elementi grafici e icone** in linea con l''identità del brand, l''**organizzazione degli spazi** e la **gestione della leggibilità**.', 'SWMC, SWGRTOT, SWBID, SWBR, SWCAT, SWMATGAD', 10, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, prefissi, ordine, creato_da_nome, aggiornato_at) values ('att-video', 'attivita', 'EDITING VIDEO', 'A partire dal materiale video disponibile sono state svolte **attività di editing** finalizzate alla creazione di **contenuti brevi, ottimizzati per la pubblicazione sui social**: selezione delle parti migliori, montaggio, ritmo, testi a schermo e formati adatti a ciascun canale.', 'SWVIDS', 11, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, prefissi, ordine, creato_da_nome, aggiornato_at) values ('att-foto', 'attivita', 'SERVIZIO FOTOGRAFICO', 'Sono stati **realizzati ed editati materiali fotografici** dedicati, pensati per **valorizzare l''immagine dell''attività** e rendere la presenza online più curata, professionale e coerente con l''identità del brand.', 'SWFOTS', 12, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, evidenza, chiusura, ordine, creato_da_nome, aggiornato_at) values ('cons-video-intervista', 'consiglio', 'VIDEO INTERVISTA', 'Dietro ogni contenuto che pubblichiamo c''è un metodo preciso: analisi, confronto e ottimizzazioni. Ogni scelta nasce da dati reali e da un approccio creativo che evolve ogni mese.

Per aumentare in modo concreto la visibilità dei contenuti e rafforzare l''identità della tua attività attraverso lo storytelling, abbiamo studiato un''offerta su misura per te.
Questa soluzione permette di **dare un volto e una voce alla tua azienda, costruendo fiducia e riconoscibilità** diretta sul territorio.', '960€ invece di 1200€ per mezza giornata · SCONTATA DEL 20%', 'Agire ora significa ottenere risultati più concreti domani.', 1, 'CRM (report)', now()) on conflict (id) do nothing;

insert into public.report_testi (id, tipo, titolo, testo, evidenza, chiusura, ordine, creato_da_nome, aggiornato_at) values ('cons-notapp', 'consiglio', 'Sta arrivando Notapp!', 'La nuova app di Scalaweb per gestire scadenze in modo semplice e ordinato.

File, foto e documenti allegabili, stato delle attività aggiornabile e filtri intelligenti per avere tutto sotto controllo. Esportazione PDF inclusa.

**Meno caos, più controllo: inizia oggi ad automatizzare le tue scadenze e quelle dei tuoi clienti!**', '', 'A breve disponibile. Contattaci per averla!', 2, 'CRM (report)', now()) on conflict (id) do nothing;

-- Controllo: attesi 0 report, 12 attività e 2 consigli
select (select count(*) from public.report_mensili) as report,
       (select count(*) from public.report_testi where tipo = 'attivita') as attivita,
       (select count(*) from public.report_testi where tipo = 'consiglio') as consigli;
