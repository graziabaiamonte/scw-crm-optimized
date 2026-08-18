# CRM Scalaweb — Specifica Tecnica e Funzionale (v2)

> Documento di progetto per costruire il CRM Scalaweb. Questa è la **versione 2**: integra le migliorie emerse in analisi rispetto alla prima stesura.
> Fonte di verità del progetto insieme a [`supabase/schema.sql`](../supabase/schema.sql).

**Azienda:** Scalaweb SRL — Web Agency + Marketing + sviluppo di servizi/prodotti propri
**Stack:** Next.js (App Router) + TypeScript + Tailwind + shadcn/ui · Supabase (Postgres, Auth, RLS, Realtime, Edge Functions, pg_cron) · React-Leaflet + OpenStreetMap · TanStack Query · Web Push + Resend
**Porta locale dedicata:** 3002 (per non collidere con gli altri progetti: timbratura 3000, rifiuti 3001)

---

## 0. Migliorie applicate nella v2 (changelog)

Rispetto alla prima stesura sono state introdotte queste correzioni/aggiunte (dettaglio tecnico nello schema SQL):

| # | Migliorìa | Perché |
|---|---|---|
| **FIX-1** | **RLS su tutte le tabelle sensibili** (`client_operators`, `services`, `teams`, `reminder_rules`, `initiative_sales`, `development_points`, `documents`) | Nella v1 restavano scoperte: chiunque poteva assegnarsi clienti o leggere vendite/ROI interni. |
| **FIX-2** | **Fuso orario Europe/Rome** nel motore promemoria | Con l'ora UTC, "giorno 15" e "ore 8:00" scattavano sfasati e gli orari appuntamenti erano sbagliati. |
| **FIX-3** | **Motore promemoria che legge le soglie da `reminder_rules`** | La v1 le aveva scritte fisse nel codice: la promessa "configurabile da admin" non era reale. |
| **FIX-4** | **Rollover mensile** (`generate_advancement_sheets`) | Nessuno creava le schede del mese nuovo dai servizi ricorrenti: andavano fatte a mano. |
| **FIX-5** | **`reminder_offsets` degli appuntamenti rispettati** (1 giorno e 1 ora, distinti) | La v1 notificava solo "entro 24h", ignorando gli offset per-appuntamento. |
| **NEW-1** | **Tabella `documents` + bucket Storage** | Il profilo cliente ha il tab Documenti ma la tabella non esisteva. |
| **NEW-2** | **Audit (`created_by`/`updated_by`) + soft-delete (`archived_at`)** | Sapere chi ha modificato cosa; non perdere lo storico cancellando a cascata. |
| **NEW-3** | **Ricerca globale** (estensione `pg_trgm` + indici trigram) | La ricerca Ctrl+K richiedeva supporto lato DB, assente nella v1. |
| **DEC-1** | **Pipeline chiarita**: `clients.status` = ciclo anagrafico (lead→cliente); `deals.stage` = pipeline commerciale vera | Evita il doppio "a che punto siamo" che violava il principio "un dato, un posto". *(Scelta modificabile.)* |

**Note operative aggiunte** (fuori dallo schema):
- **iOS/PWA**: le notifiche Web Push su iPhone funzionano **solo se l'app è installata come PWA** (schermata Home, iOS 16.4+). Va incluso manifest + istruzioni "Aggiungi a schermata Home", altrimenti i venditori con iPhone non ricevono i promemoria appuntamento.
- **GDPR / regione dati**: si trattano dati personali di clienti → creare il progetto Supabase in **regione UE** (es. Francoforte) fin da subito (non modificabile dopo).
- **Geocoding**: Nominatim (gratis) impone **1 richiesta/secondo** → lo script di import deve avere throttling + cache (colonna `geocoded_at`), altrimenti l'import batch viene bloccato.

---

## 1. Visione e principio guida

Il CRM non è "un archivio dove cercare le cose", ma un **software proattivo**: è lui che ti dice cosa fare oggi. L'utente apre l'app e vede subito la sua lista di azioni, riceve notifiche quando qualcosa sta per scadere o va male, e non deve ricordare nulla a memoria.

Tre principi non negoziabili:
1. **Proattività** — il sistema genera automaticamente promemoria e alert. L'utente reagisce, non monitora.
2. **Usabilità e non-dispersività** — poche schermate chiare, una home per ruolo, ogni informazione ha un solo posto.
3. **Un dato, molte viste** — lo stesso cliente si vede su **mappa d'Italia**, in **tabella** e nel **profilo**, leggendo lo stesso database.

---

## 2. Le tre zone del CRM

### 2.1 Zona Rete Vendita (Commerciale)
Per i **venditori**: creano il profilo cliente (lead → prospect → cliente).
- Creazione rapida lead (≤ 30 s da mobile), **mappa d'Italia** con pin filtrabili, **tabella** clienti, **profilo** con storico, **pipeline** di vendita (sulle trattative — vedi DEC-1), **promemoria intelligenti**.

### 2.2 Zona Team Operativo (Produzione)
Per il **reparto operativo**, due sotto-gruppi:
- **Servizi** — catalogo servizi con task ricorrenti e tempi.
- **Clienti** — clienti attivi con **Scheda Produzione** (lavori/scadenze) e **Scheda Avanzamento** mensile.
- **Avanzamento** ricalcolato automaticamente man mano che si spuntano i task; **alert avanzamento basso** a metà mese all'operatore + responsabile.
- **[FIX-4]** Le schede di avanzamento del mese nuovo vengono **generate automaticamente** dai servizi ricorrenti del cliente.

### 2.3 Zona Sviluppi Interni
Per **titolari/responsabili**: iniziative/prodotti con stato e roadmap, vendite interne, punti di sviluppo (backlog), **investimento vs beneficio + ROI**, dashboard decisionale.
- **[FIX-1]** Tutta la zona (iniziative, vendite, backlog) è ora protetta: **solo admin/responsabile**.

---

## 2bis. Principio "minimo sforzo, massimo controllo" (trasversale)

Ogni utente deve avere tutto sotto controllo, modificabile e raggiungibile col minimo sforzo. Regole di design ovunque:
- **Tre click al massimo** dalla Home a qualunque azione.
- **Home per ruolo** = punto di partenza unico ("cosa devo fare oggi").
- **Modifica inline** dove vedi il dato (doppio click su cella, stato dal profilo, task spuntabili).
- **Azioni rapide** su ogni riga (Registra contatto · Fissa appuntamento · Cambia stato · Assegna).
- **Ricerca globale** (Ctrl/⌘+K) — **[NEW-3]** supportata da indici trigram sul DB.
- **Inserimento in pochi secondi**, salvataggio automatico, **mobile-first**, stesso dato aggiornabile ovunque in tempo reale.

Criterio di accettazione: ogni schermata va testata con "un utente nuovo ci arriva da solo, in pochi secondi?".

---

## 3. Ruoli e permessi

| Ruolo | Rete Vendita | Team Operativo | Sviluppi Interni |
|---|---|---|---|
| **Admin / Titolare** | Tutto | Tutto | Tutto |
| **Responsabile** | Lettura + report | Tutto + assegnazioni | Lettura/scrittura |
| **Venditore** | Solo i propri clienti/lead (+ mappa) | — | — |
| **Operativo** | Lettura anagrafica cliente | Solo i clienti/servizi assegnati | — |

- Ogni cliente ha un `owner` (venditore) e uno o più **operatori assegnati** (`client_operators`).
- Permessi a **livello di riga (RLS)**, non solo nell'interfaccia — **[FIX-1]** ora attivi su tutte le tabelle.

---

## 4. Modello dati

Riferimento completo ed eseguibile: [`supabase/schema.sql`](../supabase/schema.sql). In sintesi:

- **Utenti/org**: `users` (estende `auth.users`), `teams`.
- **Rete Vendita**: `clients` (con geo, `archived_at`, `created_by/updated_by`, `geocoded_at`), `client_operators`, `contacts`, `interactions` (aggiornano `last_contact_at`), `appointments` (con `outcome`), `deals` (pipeline).
- **Team Operativo**: `services`, `client_services` (con `responsible_id`), `production_jobs`, `advancement_sheets`, `advancement_tasks` (ricalcolo % via trigger).
- **Sviluppi Interni**: `initiatives` (ROI calcolato), `initiative_sales`, `development_points`.
- **Documenti**: `documents` **[NEW-1]** (+ bucket Storage `documents`).
- **Notifiche/regole**: `reminder_rules` (con `code` stabile), `notifications` (con `dedup_key`), `push_subscriptions`.

**[DEC-1] Pipeline — dove sta il dato:** `clients.status` traccia il **ciclo anagrafico** del contatto (lead→…→cliente/perso); la **pipeline commerciale vera** (con valore, probabilità, stage kanban) sta su `deals`. Così non ci sono due fonti che raccontano "a che punto siamo". *Se preferisci gestire la pipeline direttamente sul cliente, si può cambiare — dimmelo.*

---

## 5. Motore dei promemoria proattivi

Funzione `run_reminder_engine()` invocata da **pg_cron** (ogni ora). **[FIX-2]** usa il fuso **Europe/Rome**; **[FIX-3]** legge le soglie da `reminder_rules` (modificabili da pannello admin).

### Regole (seed in `reminder_rules`, `code` stabile)
1. `lead_no_contact` — lead senza contatto da ≥ N giorni (default 2) → notifica al venditore.
2. `client_followup` — `last_contact_at` più vecchio di N giorni → follow-up.
3. `appointment_soon` — **[FIX-5]** promemoria agli offset in `reminder_offsets` (default 1 giorno e 1 ora prima, distinti).
4. `appointment_noresult` — appuntamento passato senza `outcome` → "Com'è andato?".
5. `advancement_low_mid` — giorno 15, avanzamento < soglia (default 40%) → operatore + responsabile.
6. `advancement_low_end` — giorno 25, avanzamento < 80% → alert crescente.
7. `prod_job_due` — lavoro in scadenza entro 2 giorni.
8. `deal_stale` — trattativa ferma da > 14 giorni.

**Fase 1 implementa 1, 3, 5.** Anti-spam via `dedup_key` (entità + regola + giorno/offset).

### Canali
In-app (sempre, campanella realtime), Push browser (service worker — **nota iOS/PWA**), Email (Resend). *(Fase 2: WhatsApp/Telegram.)*

---

## 6. Frontend — schermate

- **Home operativa ("Oggi")** per ruolo: azioni di oggi, appuntamenti, alert, contatori.
- **Rete Vendita**: mappa (pin/cluster/filtri) ⇄ tabella con stessi filtri; profilo (Timeline, Appuntamenti, Trattative, Servizi, **Documenti**); form Nuovo Lead con geocoding automatico; pipeline kanban (sui deals).
- **Team Operativo**: catalogo servizi; clienti in produzione (barra %); Scheda Avanzamento (checklist realtime, rosso se sotto soglia); Scheda Produzione (lista + calendario).
- **Sviluppi Interni**: board iniziative con ROI; dettaglio investimento/beneficio; dashboard costi vs ritorno.
- **Campanella notifiche** realtime in alto a destra (badge + deep-link).

---

## 7. Migrazione dagli Excel

1. **Scheda Produzione** → `clients` + `production_jobs`.
2. **Scheda Avanzamento** → `advancement_sheets` del mese + `advancement_tasks` con pesi.
3. **Anagrafica clienti** → `clients` + geocoding batch (**throttling + `geocoded_at`**).
4. Script di import (Node) + schermata "Importa da Excel" con anteprima e mappatura colonne.

> Durante la fase pilota tieni Excel e CRM in parallelo 2–4 settimane, poi dismetti Excel.

---

## 8. Roadmap

**Fase 1 — MVP**: auth+ruoli+3 zone; anagrafica/mappa/tabella/profilo/interazioni/appuntamenti; motore promemoria regole 1/3/5 + campanella in-app; import Excel clienti/produzione.
**Fase 2 — Operatività completa**: Scheda Produzione + Avanzamento con alert; pipeline/trattative; email + push; pannello regole configurabili; **rollover mensile attivo**.
**Fase 3 — Sviluppi interni + ottimizzazione**: zona iniziative/ROI; dashboard direzionali; canali extra (WhatsApp/Telegram).

---

## 9. Definition of Done — Fase 1

- [ ] Login con ruoli + RLS attiva (un venditore vede solo i suoi clienti; le tabelle Sviluppi Interni non trapelano).
- [ ] Creazione lead in < 30 s da mobile, con pin sulla mappa.
- [ ] Mappa, tabella e profilo mostrano gli stessi dati.
- [ ] Registrazione chiamata/email/appuntamento dal profilo.
- [ ] Promemoria "lead senza contatto" generato automaticamente (fuso Europe/Rome).
- [ ] Promemoria appuntamento a 1 giorno **e** 1 ora prima (offset distinti).
- [ ] Alert "avanzamento basso a metà mese" a operatore + responsabile.
- [ ] Import di un Excel di prova senza perdita di dati.
- [ ] Campanella notifiche realtime con badge e deep-link.

---

## 10. Decisioni ancora aperte (mi servono da te)

1. **Volume clienti/lead** (ordine di grandezza) — incide su mappa/cluster e geocoding.
2. **File Excel reali** (Produzione, Avanzamento, anagrafica) — per l'import su misura.
3. **Lista utenti reali + ruoli** — per popolare `users`.
4. **Pipeline** (DEC-1): confermi "stato sul cliente + pipeline sui deals" o la vuoi tutta sul cliente?
5. Più avanti: **geocoding** (Nominatim vs Google) ed **email** (account Resend + dominio).

---

*Documento vivo: aggiornare soglie, regole e campi man mano che l'uso reale lo richiede.*
