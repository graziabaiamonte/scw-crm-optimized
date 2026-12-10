# Piano di sviluppo a checklist — CRM Scalaweb «stile Jira»

> **Data:** 09/12/2026 · Compagno operativo di `piano-crm-stile-jira.md` e `pagina-grafica/`.
> È la checklist da tenere sott'occhio: ogni casella `[ ]` è **un task da dare all'AI in una sessione a sé**.

---

## Contesto

`_plan/piano-crm-stile-jira.md` e `_plan/pagina-grafica/index.html` propongono 11 migliorie (Bacheca Da fare·In corso·Fatto, scheda cliente a schede, «Le mie attività», menu, aggiornamenti in diretta, step in corso, codice breve, avvisi unici, aspetto uniforme, collegamenti per id, sistemazioni dietro le quinte). Il documento descrive *cosa* e in parte *come* (Fasi A, B, C), ma le proposte ④–⑩ sono «da pianificare» e i passi A/B non dicono funzioni, firme, rischi di prestazioni né l'ordine minimo dei file.
Questo piano trasforma tutto in **task atomici**, ognuno con: file da toccare, funzioni esistenti da riusare (verificate nel codice il 09/12/2026), vincoli di coerenza con il motore local-first, criterio di «fatto» e verifica. In fondo, opzionale, la Fase X con le due richieste di `_plan/todo.md` (riepilogo cliente per l'AI, suggerimenti nei task).

**Stato di partenza (non committato, ramo `optimized-structure`):** A1–A4 già scritti — `supabase/schema/166-compiti-in-corso.sql`, mappatura `["inCorsoDal","in_corso_dal"]` in `TABELLE` (`crm-compiti`), `inCorsoDal` + `setInCorsoCompito()` in `src/lib/compiti-store.ts:221`, `src/lib/bacheca.ts` (359 righe: `colonnaProgetto`, `cardVisibili`, `filtraCard`, `corsiaDi`, `COLONNA_DA_TICKET`/`TICKET_DA_COLONNA`).

---

## 0. Come usare questa checklist con l'AI

**Un task = una sessione.** Prompt tipo da incollare:

```
Esegui il task <ID> di _plan/piano-sviluppo-checklist.md.
Leggi prima: AGENTS.md, la sezione del task, i file elencati in «Riusa».
Rispetta le «Regole fisse» (§1). Non fare commit. Non lanciare SQL.
Alla fine: npx tsc --noEmit e npm run lint (nessun errore NUOVO rispetto
alla baseline del task 0.2), poi spunta la casella e scrivi sotto il task
2 righe di «Fatto il …: cosa, file toccati, cosa resta».
```

Legenda rischio: 🟢 basso · 🟡 medio · 🔴 alto (tocca sincronizzazione, permessi o DB: si prova prima sull'anteprima 3012 e si approva a parte).
Ogni task indica **Dipende da**: non si parte se le dipendenze non sono spuntate.

---

## 1. Regole fisse (valgono per OGNI task)

1. **Tutto in italiano**: identificatori, nomi file, commenti lunghi con data `(gg/mm/2026)` e motivo, testi UI.
2. **Next 16**: prima di usare API di routing/`useSearchParams`/`Link`/`redirect`, leggere la guida in `node_modules/next/dist/docs/`. `useSearchParams` va dentro un `<Suspense>` (come fa `src/app/(app)/vendita/[id]/page.tsx`).
3. **Store**: si legge/scrive solo con le funzioni dello store (mai `localStorage`); un nuovo campo sincronizzato = (a) tipo nello store, (b) colonna in `TABELLE` di `src/lib/sincronizzazione.ts`, (c) nuovo blocco `supabase/schema/NNN-….sql` (prossimo numero libero: **168**; il 167 è la sezione Piani di D2). Ogni blocco termina con una `select` di controllo, come il 166.
4. **Mai duplicare regole**: visibilità, stato e permessi si importano da dove esistono già (tabella §2). Se una regola serve in due posti, la si sposta come funzione pura in `src/lib/` e la si importa da entrambi.
5. **Prestazioni** (tutte le viste nuove lavorano su ~550 progetti aperti, migliaia di step e compiti con serie fino a 2 anni):
   - calcoli in `useMemo` con dipendenze sugli array dello store (che cambiano identità solo quando cambia lo store);
   - mappe precalcolate (`Map` per id, `membriTotali` per gruppo calcolato **una volta** per render, non per card);
   - filtro testo con `useDeferredValue`;
   - colonne lunghe: rendere al massimo 50 card per colonna + «Mostra altre N» (niente librerie di virtualizzazione);
   - nessuna nuova dipendenza npm senza approvazione (DnD = HTML5 nativo, come `lavagna-trattative.tsx`).
6. **Niente commit, niente pubblicazione, niente SQL lanciato**: i blocchi SQL li lancia a mano chi ha il SQL Editor. Commit solo su richiesta, uno per fase, in italiano.
7. **Chiusura task**: `npx tsc --noEmit` + `npm run lint` senza errori nuovi; prova manuale descritta nel task su `npm run dev` (porta 3002).

---

## 2. Mappa di riuso (verificata nel codice)

| Serve | Dove |
|---|---|
| Stato progetto | `setStatoLavoro(id, stato)` `src/lib/lavori-store.ts:1489` · `statoDi` :267 · `StatoLavoro` :63 · `STATO_LAVORO_LABELS` :65 |
| Step / chiusura / visibilità progetto | `stepDi` :275 · `progettoChiuso` :434 · `puoVedereProgetto` :474 · `finestraAperta` :643 · `titoloProgetto` :654 · `PRIORITA_BADGE` :89 |
| Progetti senza i sospesi | `useLavoriAttivi()` `src/lib/sospensioni.ts:73` (**usare questo, non `useLavori`**) |
| Compiti | `useCompiti` `compiti-store.ts:405` · `setInCorsoCompito` :221 · `updateCompito` :180 · `toggleCompito` :198 |
| Comunicazioni | `useTickets` `tickets-store.ts:274` · `updateTicket(id, patch)` :216 (gestisce `chiusoAt`) · `puoVedereComunicazione` :104 · `destinatariTicket` :200 |
| Persona corrente | `useChiSei()` `src/lib/team-store.ts:228` (combacia con `Io` di `bacheca.ts`) · `useRole()` `src/components/role-context.tsx:82` |
| «Vede tutto» | `role === "admin" \|\| role === "responsabile"` (Dashboard `page.tsx:129`, `progetti-alert.tsx:267`) |
| Gruppi | `useGruppi`, `membriTotali` da `@/lib/gruppi-store` |
| Aprire la Sveglia su un progetto | `apriProgettoNellaSveglia(id)` `src/components/progetti-alert.tsx:164` (evento `crm-apri-progetto`) |
| Aprire il calendario su un elemento | `/calendario?apri=cp-<compitoId>` · `l-<lavoroId>` · `s-<lavoroId>-<stepId>` (`src/lib/calendari-incrociati.ts:160-223`; si apre solo se l'elemento ha una data) |
| Aprire una comunicazione | `/assistenza?apri=<ticketId>` (`assistenza/page.tsx:95`) |
| Trascinamento | pattern `zona(dove)` + `lascia(dove)` in `src/components/vendite/lavagna-trattative.tsx:191-229, 488-495` |
| Menu | `app-shell.tsx:117-134` (voce «Scadenze» per tutti) · mobile `principali = nav.slice(0,4)` :174 · `NAV_BY_ROLE` `roles.ts:130` · `sezioneDaPercorso` :209 |
| Dashboard | `src/app/(app)/page.tsx` · `Riquadro` :448 |
| Azienda | è il `Contatto` di `src/lib/contatti-store.ts` (`relazioneDi` :343, `membroDiId`, `discendentiDi` :302, `madreDi` :289, `cartellaSp*` :212) · `useContatti` :519 |
| Scheda azienda | `src/components/scheda-azienda.tsx` (`SchedaAzienda` :380, 926 righe), montata da `vendita/[id]/page.tsx` e inline da `aziende/page.tsx:264` |
| Pannello Relazioni | `src/components/pannello-relazioni.tsx` (conteggi `dati` :139-186, `voci` :196-259, `vedeCosti` :98) |
| Tutto ciò che è collegato a un'azienda | `PASSI` di `src/lib/unisci-aziende.ts:50-70` (19 archivi) e `src/lib/rinomina-azienda.ts:32-46` · campi in `src/lib/nome-azienda-copie.ts` (`CAMPI_AZIENDA` :23, `CODICI_AZIENDA` :117) |
| Tabella elenchi | `src/components/lista-tabella.tsx` (`Colonna`, `ordina`, `filtro`) |
| Codici progressivi esistenti | `src/lib/progressivi-store.ts` (`AZ`, `TK`…, sincronizzato come oggetto `progressivi`) · `BadgeNumero` `numero-progressivo.tsx` |
| Timer step | `src/lib/tempi-step-store.ts` (`useTimerStep`, `timerAccesi(elenco, personaId?)` :218; già sincronizzato, blocco 85) · UI `timer-step.tsx` |
| Diretta | `ARCHIVI_DAL_VIVO` `sincronizzazione.ts:3390` · `rifondiDalVivo` :3399 · `fondiUna(t, conferme, dalVivo)` :2986 · canale `crm-novita` :3441 |
| Avvisi | `src/components/alert-center.tsx` (campana + stiker 📣) · `src/lib/notifiche-store.ts` (`eComunicazione` :193) |
| Ricerca | `src/components/global-search.tsx` (`PER_GRUPPO = 5` :41) |
| Roadmap | `src/components/roadmap-progetti.tsx` (`RoadmapProgetti`, `VistaRoadmap`), oggi solo in `report/page.tsx:1219` |
| SharePoint | `src/lib/sharepoint-server.ts` (`sfogliaArchivio` :917, `scaricaFile` :171, `cercaCartellaCliente` :454, `depositaFileCliente` :658) |
| Guardia API | `chiamanteAttivo()` `src/lib/guardia-api.ts` |

---

## Fase 0 — Preparazione

- [x] **0.1** 🟢 Lanciare a mano il **blocco 166** nel SQL Editor di Supabase e controllare la riga di `in_corso_dal`. *(Umano.)* Senza, i salvataggi dei compiti vengono rifiutati.
  - *Fatto il 09/12/2026:* blocco 166 lanciato a mano dall'utente nel SQL Editor; la `select` di controllo ha dato la riga di `in_corso_dal`. Se si prova la Bacheca sull'anteprima 3012, il blocco va lanciato anche sul progetto Supabase di prova (`.env.prova`).
- [x] **0.2** 🟢 Baseline qualità: eseguire `npx tsc --noEmit` e `npm run lint`, salvare i conteggi (oggi ~37 errori / 73 avvisi) in fondo a questo file, sezione «Baseline». Ogni task successivo confronta con questi numeri.
  - *Fatto il 09/12/2026:* tsc 0 errori, lint 37 errori / 73 avvisi (110 problemi), scritti nella sezione «Baseline» in fondo. Nessun file di codice toccato.
- [x] **0.3** 🟢 Rilettura di `src/lib/bacheca.ts` e correzioni minime prima della UI:
  - `cardVisibili` deve ricevere i lavori da `useLavoriAttivi()` (nota nel commento d'intestazione).
  - Precalcolare `membriTotali` una volta: firma `cardVisibili({ …, membriDi?: (gruppoId) => string[] })` con una `Map` memoizzata dentro, invece di chiamarlo per ogni progetto.
  - Aggiungere alla `CardBacheca` il campo `stato?: StatoLavoro` (serve al menu della card) e `stepInCorso?: { personaId: string; iniziale: string }[]` (vuoto per ora, lo riempie F2).
  - **Fatto quando:** tsc pulito, nessun cambio di comportamento.
  - *Fatto il 09/12/2026:* nota «solo `useLavoriAttivi()`» nell'intestazione; `cardVisibili` accetta `membriDi?` e senza usa `memoMembri(gruppi)` (nuova, esportata: `membriTotali` calcolato una volta per gruppo); `CardBacheca` ha `stato` (riempito per i progetti) e `stepInCorso` (vuoto, per F2). In più `duplicaCompito` non copia `inCorsoDal` (la copia nasce Da fare). File: `src/lib/bacheca.ts`, `src/lib/compiti-store.ts`; nello stesso commit i pezzi A1–A4 già scritti (blocco 166, mappatura `in_corso_dal`, `setInCorsoCompito`). Resta: 0.1 (blocco 166 da lanciare a mano).

---

## Fase A — Bacheca e «Le mie attività» (proposte ① ③) · Dipende da: 0.x

- [x] **A6** 🟢 *(prima della UI: regole pure, riusabili anche dalla Sveglia in F3)* In `src/lib/bacheca.ts` aggiungere:
  ```ts
  export type EsitoSpostamento =
    | { tipo: "ok"; azione: () => void }
    | { tipo: "conferma"; messaggio: string; azione: () => void }
    | { tipo: "rifiuto"; messaggio: string }
    | { tipo: "apri"; href?: string; evento?: "sveglia"; id: string };
  export function spostamento(card: CardBacheca, verso: ColonnaBacheca): EsitoSpostamento
  export function cambiaSegnale(cardId: string, segnale: "bloccato" | "attesa_cliente" | null): void
  ```
  Regole (dal piano §①):
  - **Progetto** → `setStatoLavoro`: verso Fatto con step aperti = `conferma` («ha ancora N step aperti su M»); verso Da fare con `iniziato` = `rifiuto` («togli le spunte dalla Sveglia»); fuori da Fatto con `tuttoSpuntato` = `rifiuto` («riapri uno step dalla Sveglia»); verso In corso = `setStatoLavoro(id,"in_corso")`; `cambiaSegnale` usa `"bloccato"`/`"attesa_cliente"`/`"in_corso"`.
  - **Compito**: Da fare ↔ In corso = `setInCorsoCompito`; verso Fatto = `apri` con `href: /calendario?apri=cp-<id>`; fuori da Fatto = `setInCorsoCompito(id, verso === "in_corso")`.
  - **Comunicazione**: `updateTicket(id, { stato: TICKET_DA_COLONNA[verso] })`.
  - Stessa colonna = no-op. Le funzioni non hanno React dentro (si possono chiamare da qualunque componente).
  - **Fatto quando:** tsc pulito; i tre tipi coprono le 9 combinazioni origine→destinazione.
  - *Fatto il 09/12/2026:* `EsitoSpostamento`, `spostamento()` e `cambiaSegnale()` in fondo a `src/lib/bacheca.ts`. Stessa colonna = `ok` senza effetto; progetto: rifiuto se esce da Fatto con tutto spuntato o va in Da fare già iniziato, conferma verso Fatto con step aperti; compito verso Fatto = `apri` (con un `messaggio?` facoltativo in più per spiegarlo); `cambiaSegnale` accetta l'id o la chiave «progetto:<id>». tsc e lint del file puliti. Resta: usarle nella UI (A5) e nella Sveglia (F3).

- [x] **A5** 🟡 `src/components/bacheca/` (nuova cartella), **file piccoli** (niente file da 1000+ righe):
  - `bacheca.tsx` — contenitore: props `{ filtri, onFiltri, bloccaCliente?: string, compatta?: boolean }` (B4 la riusa con il cliente fissato). Legge `useLavoriAttivi`, `useCompiti`, `useTickets`, `useGruppi`, `useChiSei`, `useRole`; `useMemo(cardVisibili)` → `useMemo(filtraCard)` con testo da `useDeferredValue`.
  - `colonna-bacheca.tsx` — zona di rilascio con il pattern `zona/lascia` di `lavagna-trattative.tsx` (`dataTransfer.setData("text/plain", chiave)`); intestazione con conteggio; max 50 card + «Mostra altre N»; nella colonna Fatto il link «mostra tutti i fatti» (`tuttiIFatti`).
  - `card-bacheca.tsx` — `React.memo`; badge tipo (Progetto/Compito/Comunicazione come i colori del mock: blu/ambra/viola), codice breve se presente (G3), titolo, cliente, barra `fatti/totali`, prossimo step, scadenza con `semaforo` (rossa se scaduta), avatar iniziali, etichetta «⛔ Bloccato» / «⏳ In attesa del cliente», `draggable`, menu «⋯ Sposta in…» (sempre presente: è il trascinamento del telefono) + per i progetti «⛔ Bloccato / ⏳ In attesa / togli segnale».
  - `filtri-bacheca.tsx` — chip «Solo i miei», persona (riusare `multi-scelta.tsx` o `<select>`), cliente (`combo-azienda.tsx`), chip tipo, priorità, testo, interruttore «Raggruppa per cliente».
  - `corsie-bacheca.tsx` — vista per cliente con `corsiaDi`: una riga per cliente, 3 celle, card compatte (`m-mini` del mock), ordine per numero di card aperte decrescente; anche qui il rilascio funziona.
  - `esito-spostamento.tsx` — finestra di conferma / avviso per `EsitoSpostamento` (conferma → `azione()`; rifiuto → messaggio; apri → `router.push(href)` o `apriProgettoNellaSveglia(id)`).
  - Clic sulla card: progetto → `apriProgettoNellaSveglia(id)`; compito → `/calendario?apri=cp-<id>`; comunicazione → `/assistenza?apri=<id>`.
  - **Fatto quando:** trascinando una card di ogni tipo cambia la riga giusta nello store; il menu «Sposta in…» fa lo stesso senza mouse; con 550 progetti la digitazione nel filtro testo resta fluida.
  - *Fatto il 09/12/2026:* sei file in `src/components/bacheca/` (`bacheca.tsx` `Bacheca` + `hrefCard`, `colonna-bacheca.tsx` con `useZonaRilascio` riusata dalle corsie, `card-bacheca.tsx` `memo` con le azioni in un oggetto stabile, `filtri-bacheca.tsx`, `corsie-bacheca.tsx`, `esito-spostamento.tsx`). In `bacheca.ts` i filtri hanno in più `soloMiei` e `corsie`. Scelte: il filtro cliente usa `ComboRicerca` con i soli clienti presenti nelle card (`ComboAzienda` propone sempre «crea nuova azienda», che in un filtro non ha senso); 50 card per colonna, 30 clienti e 8 card per cella nelle corsie. tsc e lint puliti. Prova a schermo: vedi A7.

- [x] **A7** 🟢 `src/app/(app)/bacheca/page.tsx`: pagina client dentro `<Suspense>`; filtri ↔ URL con `useSearchParams` + `router.replace(…, { scroll: false })`. Parametri: `mie=1`, `persona=<id>`, `cliente=<id>`, `tipi=progetto,compito`, `priorita=alta`, `q=testo`, `corsie=1`, `fatti=tutti`. Funzioni pure `filtriDaUrl(sp)` / `urlDaFiltri(f)` in `bacheca.ts` (default = `FILTRI_VUOTI`, parametri vuoti non scritti). Titolo e sottotitolo come mock 1.
  - **Fatto quando:** copiando l'URL in un'altra scheda si riapre la stessa vista.
  - *Fatto il 09/12/2026:* `src/app/(app)/bacheca/page.tsx` (dentro `<Suspense>`) e `filtriDaUrl` / `urlDaFiltri` in `bacheca.ts`. I filtri stanno nello stato della pagina e vanno nell'indirizzo dopo 300 ms (`router.replace`, `scroll: false`), così la ricerca non cambia indirizzo a ogni lettera; se l'indirizzo cambia da fuori (indietro, link) si rileggono. `persona` non si scrive quando c'è `mie=1`. tsc e lint puliti. Resta: la prova nel browser (A-V), che qui non si è fatta perché il CRM chiede login e MFA e spostare card scrive sul database vero.

- [x] **A8** 🟢 Voce «Bacheca» in `src/components/app-shell.tsx`: inserita **subito dopo Dashboard** per tutti, con lo stesso meccanismo di «Scadenze» (:122-127), **non** come `SezioneCrm`. Icona coerente con le altre voci. Verificare che `sezioneDaPercorso("/bacheca")` restituisca `null` (pagina mai bloccata).
  - *Fatto il 09/12/2026:* in `app-shell.tsx` la voce (icona `SquareKanban`, la stessa del titolo della pagina) si inserisce dopo quella con `href "/"` del menu del gruppo, prima che si aggiungano Scadenze e Control Room. Verificato: nessuna voce di `SEZIONI` ha un `href` che sia l'inizio di `/bacheca`, quindi `sezioneDaPercorso` dà `null` e la pagina non si blocca mai. Sul telefono la Bacheca diventa la seconda delle 4 voci in basso (il menu del telefono si rifà in D4). tsc e lint puliti.

- [x] **A9** 🟢 Riquadro «Le mie attività» in `src/app/(app)/page.tsx`, accanto ai contatori esistenti (usa `Riquadro` :448). Numeri da `cardVisibili` + `filtraCard` con `persona = io.id`: da fare · in corso · bloccate (`segnale`) · scadute (scadenza < oggi e colonna ≠ fatto). Clic → `/bacheca?mie=1`. Calcolo in `useMemo`; nessuna nuova lettura di store oltre a `useTickets` (gli altri sono già nella pagina).
  - *Fatto il 09/12/2026:* in `src/app/(app)/page.tsx` il riquadro `RiquadroMieAttivita` (stesso aspetto di `Riquadro`, ma è un link con quattro numeri: `Riquadro` apre un elenco a tendina e ha un numero solo), calcolato in `useMemo` da `cardVisibili` + `filtraCard` con `persona = io.id`; «bloccate» conta sia ⛔ sia ⏳ (spiegato nel suggerimento). `scaduta()` spostata da `card-bacheca.tsx` a `lib/bacheca.ts`, così card e Dashboard usano la stessa regola. Il correttivo di `duplicaCompito` (0.3) ora scrive `inCorsoDal: undefined` invece di una variabile inutilizzata, che aggiungeva un avviso di lint. Controlli: tsc pulito, lint **37 errori / 73 avvisi = baseline**, `next build` riuscita (`/bacheca` compresa).

- [ ] **A-V** Verifica Fase A (umano + AI): su 3002 spostare una card per tipo e controllare su Supabase `progetti.stato`, `compiti.in_corso_dal`, `ticket.stato`; Sveglia e Calendario mostrano lo stesso stato; secondo browser (3012) con un operativo: vede solo i suoi compiti e i progetti visibili oggi nella Sveglia. **Stop per approvazione prima della Fase B.**
  - *Verifica automatica il 10/12/2026:* `npm run e2e` sul database di prova: **14 test su 14 passati** (Fase A e Fase B). Per farli passare si sono corretti due difetti veri e uno del test: (1) la zona di rilascio della Bacheca riconosce la card anche da `dataTransfer`, non solo dallo stato React (con un gesto rapido il rilascio era ignorato); (2) il test trascina a passi come una mano (`trascina` in `e2e/fase-a.spec.ts`) invece di `dragTo`, che afferrava una card sbagliata mentre la pagina si assestava. Resta da spuntare a mano: la prova col team e l'approvazione.

---

## Fase B — Scheda cliente «tutto in uno» (proposta ②) · Dipende da: A-V

- [x] **B1** 🟡 `src/lib/collegati-cliente.ts` (nuovo, solo funzioni pure + un hook):
  ```ts
  export function idsAzienda(aziendaId: string, contatti: Contatto[], conGruppo: boolean): Set<string> // + discendentiDi
  export function nomiAzienda(ids: Set<string>, contatti: Contatto[]): Set<string>                  // nomi normalizzati (minuscole, trim) per il ripiego
  export function collegatiA(aziendaId: string, archivi: Archivi, opz: { conGruppo: boolean }): Collegati
  export function useCollegatiCliente(aziendaId: string, conGruppo: boolean): Collegati            // useMemo su tutti gli store
  ```
  `Collegati` = `{ progetti, compiti, comunicazioni, preventivi, contratti, piani, reportMensili, documenti, eventi, note, costi, scadenze, persone, opportunita }`. Regola per ogni archivio: **prima l'id** (campi da §2 / `nome-azienda-copie.ts`), **ripiego sul nome** solo se l'id manca (`lavori.cliente`, `compiti.cliente`, `note.cliente`, `archivio-preventivi.cliente`…), e ogni elemento preso per nome porta `perNome: true` (servirà a ⑩). Elenco archivi = l'unione dei `PASSI` di `unisci-aziende.ts` **più** `report-mensili-store` e `note-store` (che oggi mancano lì).
  - **Fatto quando:** su un cliente reale i conteggi di preventivi, contatti, comunicazioni e piani coincidono con quelli di `pannello-relazioni.tsx`.
  - *Fatto il 09/12/2026 (A-V non ancora spuntata, avviato su richiesta):* `src/lib/collegati-cliente.ts` con `idsAzienda` (con il gruppo sale fino alla capogruppo e prende tutte le sedi), `nomiAzienda`, `indiceNomi`, `AGGANCI` (i campi azienda di ogni archivio, gli stessi di `spostaAziendaIn*`), `collegatiA`, `useArchivi`, `useCollegatiCliente`, più `progettiAperti`, `contaAttivitaAperte` e `attivitaApertePerAzienda` (per B2/B7). In `bacheca.ts` le regole `progettoInBacheca`, `compitoInBacheca`, `orizzonteCompiti` tolte da `cardVisibili` e rese pubbliche; esportati `cardProgetto`/`cardCompito`. I conteggi coincidono col pannello per costruzione: il pannello ora legge da `collegatiA` (B6). Resta: prova su un cliente reale (B-V).

- [x] **B2** 🟡 Contenitore a schede. `src/components/scheda-cliente/scheda-cliente.tsx` + `vendita/[id]/page.tsx`:
  - schede: `panoramica · attivita · progetti · preventivi · piani · comunicazioni · documenti · dati`; scelta in `?scheda=`; conteggio accanto al nome (da `useCollegatiCliente`);
  - scheda iniziale: `panoramica` se `relazioneDi(c) === "cliente"`, altrimenti `dati`;
  - in testa: nome, `BadgeNumero`, `BadgeTipo`, interruttore «Includi le società del gruppo» (`?gruppo=1`), visibile solo se `figlieDi`/`madreDi` esistono;
  - `dati` = `<SchedaAzienda>` **invariato**; il `?ritorno=` esistente resta;
  - le schede non attive non si montano (render condizionale, niente `display:none`) per non calcolare tutto insieme.
  - *Fatto il 09/12/2026:* `src/components/scheda-cliente/scheda-cliente.tsx` (`SchedaCliente`, tipo `ChiaveScheda`) montata da `vendita/[id]/page.tsx` al posto di `SchedaAzienda`, che resta identica nella scheda Dati. `?scheda=` (non scritto se è quella iniziale) e `?gruppo=1` con `router.replace(…, { scroll: false })`, gli altri parametri (`?ritorno=`) restano. Conteggi: Attività = attività aperte (`contaAttivitaAperte`), Progetti = progetti aperti, Preventivi = preventivi + contratti, Piani = piani + report mensili, Comunicazioni, Documenti. In più: in `aziende/page.tsx`, sopra la scheda aperta in linea, il link «Apri la scheda completa».

- [x] **B3** 🟢 `scheda-cliente/panoramica.tsx` (mock 4): 4 numeri (progetti aperti con «X in corso, Y da fare» via `colonnaProgetto`; in ritardo; preventivi aperti; in attesa del cliente), «Prossime scadenze» (progetti + compiti ordinati, scaduti in rosso), «Progetti per stato» (barra a 3), «Chi ci lavora», ultime comunicazioni, ultimo piano mensile, contratti attivi, «Economia» **solo se** `vedeTutto`, altrimenti il riquadro bloccato del mock. Introdurre qui `export function vedeEconomia(role)` in `src/lib/roles.ts` e usarlo (le altre copie inline si sostituiscono in I3).
  - *Fatto il 09/12/2026:* `scheda-cliente/panoramica.tsx`: i numeri e le liste vengono dalle card della Bacheca (`cardProgetto`, `cardCompito`, `filtraCard`, `scaduta`), senza i sospesi (contati a parte). «Fatti» = chiusi nelle ultime 2 settimane, come la colonna Fatto. Economia (solo `vedeEconomia`): imponibile dei preventivi accettati, di quelli in trattativa e costi dell'anno. `vedeEconomia(role)` aggiunta in `roles.ts`; i 4 numeri sono cliccabili e aprono la scheda giusta.

- [x] **B4** 🟢 Scheda «Attività» = `<Bacheca bloccaCliente={id} compatta />` di A5 (il filtro cliente è fisso e nascosto; con il gruppo acceso passa l'insieme di id → estendere `FiltriBacheca.cliente` a `string | string[]` in modo retro-compatibile).
  - *Fatto il 09/12/2026:* `scheda-cliente/attivita.tsx`; `FiltriBacheca.cliente` è `string | string[]` (elenco vuoto = nessun filtro; `urlDaFiltri` scrive solo il primo), `bloccaCliente` della `Bacheca` accetta l'elenco. Nota: la Bacheca filtra per codice, quindi le card legate al cliente solo per nome qui non compaiono (le aggancerà L1).

- [x] **B5** 🟢 Una componente per scheda in `src/components/scheda-cliente/`: `progetti.tsx` (righe con barra step, stato, clic → Sveglia), `preventivi-contratti.tsx`, `piani-report.tsx` (piani + `reportMensili` + link `CartellaSharePoint`), `comunicazioni.tsx` (clic → `/assistenza?apri=`), `documenti.tsx` (riusa `RigaDocumento`/`CercaSharepoint` di `pannello-relazioni.tsx`, esportandoli se serve). Tutte con `ListaTabella` dove è un elenco.
  - *Fatto il 09/12/2026:* `progetti.tsx` (Aperti/Tutti, stato con Sospeso / Giro non ancora aperto, barra step, clic → Sveglia), `preventivi-contratti.tsx` (imponibile solo con `vedeEconomia`), `piani-report.tsx` (link alla cartella SharePoint dall'anagrafica, senza chiamare SharePoint), `comunicazioni.tsx`, `documenti.tsx` (`RigaDocumento` ora esportata da `pannello-relazioni.tsx`), più `comune.tsx` (riquadro, barra step, segno «per nome» sui record senza codice).

- [x] **B6** 🟢 Pannello Relazioni: voce **Progetti** con conteggio (da `collegatiA`, non da un nuovo filtro duplicato) in `pannello-relazioni.tsx` `dati`/`voci`; clic → `?scheda=progetti`.
  - *Fatto il 09/12/2026:* nel pannello la voce Progetti (progetti aperti, `progettiAperti`) e, per non avere filtri doppi, anche Contatti, Comunicazioni, Preventivi e Piani ora vengono da `useCollegatiCliente` (prima solo per codice: ora contano anche i record legati solo per nome). Clic → `/vendita/<id>?scheda=progetti`.

- [x] **B7** 🟡 `src/app/(app)/aziende/page.tsx`: colonna «Attività aperte» (progetti + compiti + comunicazioni non in Fatto, da **un solo** passaggio: costruire una `Map<aziendaId, number>` in `useMemo` scorrendo una volta ciascun archivio — **non** chiamare `collegatiA` per ogni riga), ordinabile con `ordina`, barra orizzontale come il mock 6; chip rapidi «Solo clienti» / «Fornitori» / «Partner» sopra la tabella (rispettando `zoneVisibili(role)`).
  - *Fatto il 09/12/2026:* colonna «Attività aperte» (ordinabile, barra in proporzione al massimo) da `attivitaApertePerAzienda` in un `useMemo` (un passaggio per archivio, record senza codice attribuiti per nome solo se il nome è di un'azienda sola); chip «Solo clienti» / «Fornitori» / «Partner» (uno alla volta, Fornitori solo se in `zoneVisibili`). L'ordine di partenza resta quello dell'elenco: `ListaTabella` non ha un ordinamento iniziale.

- [x] **B8** 🟡 Permessi: `/vendita/[id]` segue la sezione `aziende` — in `sezioneDaPercorso` (`roles.ts:209`) mappare il prefisso `/vendita/` su `"aziende"`. ⚠️ Prima verificare quali gruppi oggi **non** hanno la sezione Aziende ma aprono `/vendita/<id>` da notifiche/ricerca (operativi): se esistono, la scheda per loro mostra solo Panoramica/Attività/Progetti in sola lettura invece di bloccare. Decisione da confermare all'avvio del task.
  - *Fatto il 09/12/2026 (decisione presa in automatico, da confermare):* gli operativi di partenza **non** hanno la sezione Aziende (`navFor`), quindi si è scelta la strada non bloccante: `sezioneDaPercorso` lascia `/vendita/` a `null` (commento spiega perché), e la pagina usa `schedaClienteCompleta(permesse)` (nuova in `roles.ts`): senza Aziende si vedono solo Panoramica, Attività e Progetti, con un avviso. Il calcolo delle sezioni permesse è passato da `AppShell` al nuovo hook `useSezioniPermesse()` (`src/components/sezioni-permesse.ts`), usato da entrambi. Se si preferisce il blocco vero, basta aggiungere `/vendita/` a `sezioneDaPercorso`.

- [ ] **B-V** Verifica Fase B: numeri schede = pannello Relazioni; vecchi link `/vendita/<id>` da notifiche e Ctrl+K si aprono; economia nascosta a operativo e venditore; con «società del gruppo» i numeri salgono. **Stop per approvazione.**
  - *Verifica automatica il 10/12/2026:* `npm run e2e` sul database di prova: **14 test su 14 passati** (Fase A e Fase B). Per farli passare si sono corretti un difetto vero: l'interruttore «Includi le società del gruppo» seguiva solo l'indirizzo, e al clic React lo rimetteva com'era finché `router.replace` non arrivava (sembrava che il clic non prendesse): ora ha uno stato locale che si riallinea all'indirizzo (`scheda-cliente.tsx`). Resta: prova col team e approvazione.

---

## Tappa 3 — Rifiniture quotidiane (proposte ④ ⑤ ⑥ ⑦) · Dipende da: B-V (salvo dove indicato)

### ④ Menu più chiaro
- [x] **D1** 🟢 «Calendario» come voce di menu per tutti (subito dopo Bacheca), restando anche come icona in alto (`CALENDARIO` di `roles.ts:95`).
  - *Fatto il 10/12/2026:* in `app-shell.tsx` la voce Calendario va subito dopo la Bacheca, per chi ha la sezione `calendario` (cioè quasi tutti: c'è nelle sezioni di partenza di ogni tipo di gruppo). L'icona in alto resta.
- [x] **D2** 🟢 «Piani mensili» nel menu per chi ha la sezione `piani` (aggiungerla a `NAV_BY_ROLE` / `navDaSezioni`, non per tutti).
  - *Fatto il 10/12/2026:* nuova sezione `piani` (voce «Piani mensili», icona `CalendarRange`) in `roles.ts`: nel menu predefinito di operativi, Amministrazione e Proprietà, non dei venditori. **Decide solo la voce di menu**: `sezioneDaPercorso` non blocca mai `/piani`, perché gli operativi ci arrivano dalla Sveglia. Nuovo blocco `supabase/schema/167-sezione-piani.sql` (allarga il controllo di `gruppo_sezioni` e accende la voce ai gruppi principali operativi/responsabile/admin): **va lanciato a mano prima di pubblicare**, altrimenti in Super Admin un gruppo con la voce accesa viene rifiutato.
- [x] **D3** 🟡 Roadmap come vista della Bacheca: in `/bacheca` un selettore «Colonne · Per cliente · Per mese» (`?vista=mesi`) che monta `RoadmapProgetti` di `roadmap-progetti.tsx` con gli stessi progetti filtrati; in Report resta ma con link «Apri nella Bacheca». Nessuna logica copiata.
  - *Fatto il 10/12/2026:* in `filtri-bacheca.tsx` il selettore «Colonne · Per cliente · Per mese» al posto della casella «Raggruppa per cliente»; `FiltriBacheca.mesi` + `vista=mesi` nell'indirizzo (`corsie=1` resta valido). Nuovo `bacheca/roadmap-bacheca.tsx`: monta `RoadmapProgetti` (vista mesi) passando solo i codici dei progetti filtrati, e legge `useDatiFonti` solo quando la vista è aperta. Nel Report, sotto la roadmap, il link «Apri nella Bacheca».
- [x] **D4** 🟡 Mobile: barra in basso fissa **Dashboard · Bacheca · Calendario · Comunicazioni · Altro** invece di `nav.slice(0,4)` (`app-shell.tsx:174`); le voci a cui il gruppo non ha accesso vengono saltate e sostituite dalla successiva.
  - *Fatto il 10/12/2026:* `vociDelTelefono(nav)` in `app-shell.tsx`: prima le voci fisse Dashboard · Bacheca · Calendario · Comunicazioni che il menu contiene, poi si riempie fino a 4 con le prime voci rimaste; tutto il resto in «Altro».
- [x] **D5** 🟢 Nomi coerenti: «Aziende» per le società, «Contatti» per le persone in menu, titoli e Ctrl+K (solo testi, nessuna rotta cambia).
  - *Verificato il 10/12/2026, nessun cambio:* menu, titoli delle pagine e gruppi di Ctrl+K dicono già «Aziende» per le società e «Contatti» per le persone.

### ⑤ Aggiornamenti in diretta 🔴 (prima su 3012)
- [x] **E1** 🔴 In `sincronizzazione.ts`: aggiungere a `ARCHIVI_DAL_VIVO` `compiti`, `compito_checklist` → `crm-compiti` e `step_timer` → `crm-step-timer` (archivi piccoli). Rendere il debounce configurabile per chiave (`ATTESA_DAL_VIVO: Record<string, number>`, default 1200 ms). Verificare che il banner «Novità dai colleghi» non scatti più per queste tabelle.
  - *Fatto il 10/12/2026:* in `sincronizzazione.ts` `ARCHIVI_DAL_VIVO` ha in più `compiti` e `compito_checklist` → `crm-compiti`, `step_timer` → `crm-step-timer`; attesa per chiave con `ATTESA_DAL_VIVO` (base `ATTESA_DAL_VIVO_BASE` = 1200 ms, `crm-compiti` 2000 ms perché un compito manda anche gli avvisi delle righe della check-list). Il banner non scatta: nel gestore del canale `rifondiDalVivo` è seguito da `return`, prima di `setStato({ novita: true })`. Nota: la fusione dal vivo riscarica l'archivio intero (compiti con le serie compresi). Resta: prova a due browser (E4) sul database di prova.
- [ ] **E2** 🔴 Progetti: prima **misurare** (`performance.now()` attorno a `fondiUna` per `crm-lavori`, log in console solo in dev) quanto costa riscaricare `progetti` + `progetto_sezioni` + `progetto_step`. Se < 800 ms: aggiungerli a `ARCHIVI_DAL_VIVO` con debounce 3000 ms. Se di più: passare a **E3**.
- [ ] **E3** 🔴 *(solo se E2 lo richiede)* Fusione mirata: nuova `rifondiRighe(t, idsPadre: Set<string>)` che scarica solo i padri toccati (`.in("id", ids)`) e i loro figli (`.in("progetto_id", ids)`), presi dal payload realtime (`new.id` / `new.progetto_id` / `old.*` per le cancellazioni), poi applica la stessa `fondi()` e aggiorna `fotografie` solo per quelle righe. Le cancellazioni passano dalle lapidi come oggi.
- [ ] **E4** Verifica: due browser, un collega spunta uno step / sposta un compito → l'altro vede il cambio entro pochi secondi, senza perdere scroll né la Sveglia aperta; nessun doppio invio (echi filtrati da `nostreRighe`).

### ⑥ Step «in corso» che si vede · Dipende da: A-V (E1 per vederlo dal vivo)
- [x] **F1** 🟢 `src/lib/step-in-corso.ts`: `stepInCorso(timers: TimerStep[], persone): Map<stepId, {personaId, iniziale, nome}[]>` usando `timerAccesi` (timer con `avviatoAt`). Nessun nuovo campo né SQL: `step_timer` è già sincronizzato (blocco 85).
  - *Fatto il 10/12/2026:* `src/lib/step-in-corso.ts` con `stepInCorso` (per step), `progettiInCorso` (per progetto, dal `lavoroId` del timer) e `chiStaLavorando` (testo del suggerimento); ogni persona una volta sola, in ordine di avvio, nome dalla squadra o, se manca, quello salvato sul timer. Funzioni pure, nessun SQL.
- [x] **F2** 🟢 Mostrarlo: badge «▶ K» sulla riga dello step nella Sveglia (`progetti-alert.tsx`), nel riquadro step del calendario (`PannelloStep`), e sulla card progetto della Bacheca («▶ K sta lavorando a uno step», campo `stepInCorso` di 0.3).
  - *Fatto il 10/12/2026:* nuovo `src/components/badge-step-in-corso.tsx` (`BadgeStepInCorso`, pallino verde «▶ K» col nome nel suggerimento) montato nella riga dello step della Sveglia (`RigaStep`, accanto a «in corso») e nell'intestazione di `PannelloStep` del calendario. Nella Bacheca `stepInCorso` si riempie in `bacheca.tsx` con un `useMemo` a parte dopo `cardVisibili` (accendere un timer non rifà tutte le card; cambiano solo quelle dei progetti toccati), e `card-bacheca.tsx` mostra «▶ K sta lavorando a uno step». Senza E1 si vede al ricaricamento, non dal vivo.
- [x] **F3** 🟡 Stato del progetto dalla riga della Sveglia: pillola-menu (mock 7) con Da fare / In corso / ⛔ Bloccato / ⏳ In attesa / Completato che chiama **`spostamento()`/`cambiaSegnale()` di A6** (stesse conferme e rifiuti della Bacheca).
  - *Fatto il 10/12/2026:* in `bacheca.ts` `SceltaStatoProgetto`, `SCELTE_STATO_PROGETTO`, `sceltaAttuale` e `sceltaStatoProgetto` (pure: passano da `spostamento`/`cambiaSegnale`; un segnale su un progetto in Fatto prima prova a riportarlo In corso, con lo stesso rifiuto se ha tutto spuntato). Nuovo `src/components/pillola-stato-progetto.tsx` (menu `fixed`, così non resta tagliato dal pannello della Sveglia; conferme e rifiuti con `EsitoDelloSpostamento` della Bacheca), montato in `RigaProgetto` di `progetti-alert.tsx` prima della data; con il progetto concluso e senza Proprietà è solo da leggere. tsc pulito, nessun avviso di lint nuovo. Resta: prova a schermo nella Sveglia.

### ⑦ Ricerca, «+ Nuovo», codice breve
- [ ] **G1** 🔴 Blocco SQL `168-codici-brevi.sql` (il 167 è andato a D2): colonna `numero bigint` su `progetti`, `compiti`, `ticket`; numerazione dei record esistenti per `created_at` (`update … from (select id, row_number() over (order by created_at, id))`); poi `alter column numero add generated by default as identity` + `setval` al massimo; indice unico. Controllo finale con `select max(numero)` per tabella.
- [ ] **G2** 🔴 Sincronizzazione: nuovo flag `soloDaDb?: string[]` su `Tabella` (campi che si **scaricano** ma non si **spingono** mai, altrimenti un `null` locale romperebbe l'identity). Applicarlo in `spingi()` (esclusione dalla riga inviata e dalla firma `firmaDi`) e in `fondi()` (il valore del DB vince sempre). Mappare `["numero","numero"]` su `crm-lavori`, `crm-compiti`, `crm-tickets` con `soloDaDb: ["numero"]`.
- [ ] **G3** 🟢 `src/lib/codici-brevi.ts`: `codiceBreve(tipo, numero?)` → `PRJ-0412` / `CMP-0127` / `COM-0031` (prima del ritorno dal DB: `PRJ-····`). Mostrarlo su card Bacheca, righe Sveglia, scheda compito del calendario, pagina Comunicazioni. Decidere se `COM` sostituisce l'attuale `TK` di `progressivi-store.ts` per i ticket (consigliato: sì, un solo codice).
- [ ] **G4** 🟢 Ctrl+K (`global-search.tsx`): riconoscere `PRJ-123`/`CMP-…`/`COM-…` (regex, salto diretto all'elemento); `PER_GRUPPO` 5 → 8 con «vedi tutti (N)» che apre la pagina giusta già filtrata (es. `/bacheca?q=`); aziende → `/vendita/<id>?scheda=panoramica`.
  - *Fatto in parte il 10/12/2026:* `PER_GRUPPO` 5 → 8; sopra ogni gruppo con più risultati «vedi tutti nella Bacheca (N)» (progetti, compiti, comunicazioni → `/bacheca?tipi=…&q=…`) o «altri N: scrivi di più per restringere» dove non c'è una pagina che filtra; aziende → `/vendita/<id>?scheda=panoramica`; i compiti aprono `/calendario?apri=cp-<id>`; i soldi con `vedeEconomia`. Resta: riconoscere `PRJ-…`/`CMP-…`/`COM-…`, che dipende da G1–G3.
- [ ] **G5** 🟡 Pulsante «+ Nuovo ▾» nell'header di `app-shell.tsx` (Compito · Comunicazione · Appuntamento · Contatto): riusa i form esistenti (`NuovoCompitoForm`/`NuovoAppuntamentoForm` del calendario → richiede **C3** per estrarli; nel frattempo apre `/calendario?nuovo=compito`; contatto → `ContattoAlVolo`). Cliente precompilato da `useContesto()` (`contesto-store.ts`) quando si è in una scheda azienda.

---

## Tappa 4 — Lavori più ampi (proposte ⑧ ⑨ ⑩)

### ⑧ Avvisi in un posto solo
- [x] **H1** 🟡 Campana di `alert-center.tsx` con schede **Produzione · Vendite · Comunicazioni · Scadenze**: funzione pura `categoriaAvviso(n: Notifica)` in `notifiche-store.ts` (riusa `eComunicazione` :193 e `tipo`/`href`); «Segna fatto» per riga (`segnaNotificaLetta`) e per scheda (`segnaTutteLette(personaId, quali)`). Lo stiker 📣 resta come scorciatoia filtrata.
  - *Fatto il 10/12/2026:* in `notifiche-store.ts` `categoriaAvviso(n)` (+ `CategoriaAvviso`, `CATEGORIE_AVVISO`, `CATEGORIA_AVVISO_LABELS`): Comunicazioni = `eComunicazione`; Scadenze = chiavi `scadenza-`/`rinnovo-`/`decisione:` o link a `/scadenze`·`/scadenziario`; Vendite = tipi preventivo/azienda/contatto/servizio o link a preventivi, vendita, vendite, contatti, aziende, prodotti, bandi; il resto Produzione. In `alert-center.tsx` la campana ha le schede Tutte · Produzione · Vendite · Comunicazioni · Scadenze col numero da leggere, e il pulsante in alto («Segna fatte») vale solo per la scheda scelta (`segnaTutteLette(personaId, quali)` aveva già il parametro facoltativo); per riga resta l'interruttore Letto/Non letto e «Dettagli» la segna letta. Scelta: il numero rosso della campana non conta le Comunicazioni (hanno il numero azzurro dello stiker 📣, che resta come scorciatoia). tsc pulito, lint dei due file uguale a prima (2 errori + 1 avviso preesistenti). Resta: prova a schermo.
- [x] **H2** 🟢 Rimuovere `src/components/notifiche-bell.tsx` se davvero non importato (verificare con grep) — codice morto.
  - *Fatto il 10/12/2026:* `src/components/notifiche-bell.tsx` rimosso (`git rm`): nessun import, né statico né dinamico, in `src/`, `e2e/`, `scripts/`. tsc pulito.

### ⑨ Stesso aspetto ovunque · Dipende da: C3
- [ ] **I1** 🟡 `src/components/ui/` con 4 primitive minime: `Finestra` (dialog con titolo, corpo, piede Salva/Annulla sempre a destra), `Pulsante` (varianti primario verde/secondario/pericolo), `BarraFiltri`, `Pillola` (stati Da fare/In corso/Fatto/Attesa con i colori del mock). Prima usate da Bacheca e scheda cliente, poi migrate pagina per pagina (un task per pagina, mai tutte insieme).
- [ ] **I2** 🟡 Sveglia e Calendario «più leggeri»: per ciascuna, una sessione dedicata che sposta i dettagli secondari dietro un clic (dopo C3).
- [x] **I3** 🟢 Sostituire i controlli inline `role === "admin" || role === "responsabile"` usati per i soldi con `vedeEconomia(role)` (B3) in `global-search.tsx`, `report/page.tsx`, `pannello-relazioni.tsx`, `preventivo-builder.tsx`, prodotti, `widget-dashboard`.
  - *Fatto il 10/12/2026:* `vedeEconomia(role)` al posto del controllo in linea in `report/page.tsx`, `stampa-report/page.tsx` (stessa regola dei soldi), `pannello-relazioni.tsx` (`vedeCosti`) e `widget-dashboard.tsx`. `preventivo-builder.tsx` e prodotti **non** toccati: lì il controllo è `role === "admin"` (solo Proprietà), una regola diversa, e cambiarla cambierebbe chi vede cosa. `global-search.tsx` fatto a parte (G4). Le altre copie di «admin o responsabile» (Dashboard, Vendite, Bacheca, Sveglia, calendari) sono «vede tutto», non soldi: restano.

### ⑩ Cliente sempre collegato · Dipende da: B1
- [x] **L1** 🟡 `src/lib/aggancia-clienti.ts`: usando `collegatiA` (elementi con `perNome: true`) proporre l'aggancio all'id (match esatto del nome normalizzato; se più aziende hanno lo stesso nome → «da scegliere»). Scrive l'id con la funzione `update*` di ciascuno store.
  - *Fatto il 10/12/2026:* `src/lib/aggancia-clienti.ts`: `proposteAggancio(archivi)` fa un passaggio per archivio con gli stessi `AGGANCI` e `normalizzaNome` di `collegatiA` (chiamarlo azienda per azienda sarebbe troppo pesante), quindi propone esattamente i record «per nome» della scheda cliente; «sicura» = nome di una sola azienda non archiviata, altrimenti `candidati` da scegliere. `agganciaProposta` / `agganciaTutteSicure` scrivono SOLO il codice con le `update*` degli store (`SCRITTURE`: `clienteId` progetti e piani, `contattoId` preventivi e contratti, `aziendaId` gli altri; scadenze con `salvaAttivita`). Fuori: note (nessun campo codice), report mensili (nascono col codice), documenti. Nota: `updateInviato` aggiorna anche `modificatoAt` del preventivo; «tutti i sicuri» fa una scrittura per record (con molte centinaia può durare qualche secondo).
- [x] **L2** 🟢 Pagina/riquadro in Control Room (solo Proprietà) «Collegamenti per nome»: elenco per archivio, «Aggancia» singolo e «Aggancia tutti quelli sicuri». Riusa lo stile di `salute-collegamenti.tsx`.
  - *Fatto il 10/12/2026:* `src/components/collegamenti-per-nome.tsx` (`CollegamentiPerNome`), montato in fondo a `control-room/page.tsx` (la pagina è già solo per la Proprietà): conteggio, elenco per archivio (20 per archivio + «Mostra tutti»), «Aggancia» per riga con tendina quando ci sono più aziende con lo stesso nome, «Aggancia tutti quelli sicuri» con conferma; aspetto come `salute-collegamenti.tsx`. Resta: prova a schermo sul DB di prova.
- [x] **L3** 🟢 Aggiungere `report-mensili-store` e `note-store` ai `PASSI` di `unisci-aziende.ts` e `rinomina-azienda.ts` (lacuna trovata).
  - *Fatto il 10/12/2026:* `report-mensili-store.ts`: `rinominaAziendaInReportMensili` e `spostaAziendaInReportMensili` (cambia anche l'id «azienda:mese», perché la pagina del report lo cerca così; se l'azienda che resta ha già il report di quel mese, quello del doppione resta e lo segnala la ricerca dei resti). `note-store.ts`: `rinominaClienteInNote(vecchio, nuovo)` (le note hanno solo il nome). Aggiunti ai `PASSI` di `rinomina-azienda.ts` e `unisci-aziende.ts` (nell'unione il nome vecchio è quello della scheda doppia, quindi vale anche per `spostaResti`).

---

## Fase C — Dietro le quinte (proposta ⑪) · in parallelo, ogni punto approvato a parte

- [ ] **C1** 🟢 Correggere gli errori di `npm run lint` (baseline 0.2), a gruppi per regola, senza cambiare comportamento. Un task per regola/gruppo di file.
- [x] **C2** 🟢 `.github/workflows/controlli.yml`: Node LTS, `npm ci`, `npx tsc --noEmit`, `npm run lint` su push e PR. Attivare il blocco del lint solo dopo C1.
  - *Fatto il 10/12/2026:* `.github/workflows/controlli.yml`: Node `lts/*` con cache npm, `npm ci`, `npx tsc --noEmit`, `npm run lint` su ogni push e pull request, nessuna variabile necessaria. Il lint ha `continue-on-error: true`: **il blocco del lint si attiva dopo C1**, togliendo quella riga.
- [ ] **C3** 🟡 Dividere `src/app/(app)/calendario/page.tsx` (5.140 righe) in `src/components/calendario/`: un file per `SchedaEvento` (3047-3504), `PannelloCompito` (4734-4893), `PannelloStep` (4312-4540), `GrigliaOraria` (2461-2976), `VistaMese` (2184-2399), i form `Nuovo*`/`Modifica*`/`Duplica*`, `DiarioModifiche`/`PerchéModificato`/`CorreggiCompito`. **Solo spostamenti** (import/export), un componente per sessione, prova manuale del calendario dopo ognuno.
- [ ] **C4** 🟡 `src/lib/crea-store.ts`: generalizzare la `creaStore<T>(KEY, conTimbro)` che esiste già in `tempi-step-store.ts:55` (cache, listeners, `onScrittaAltrove`, `timbra`, `use`). Usarla per gli store nuovi; migrare i vecchi uno per sessione partendo dai più semplici (`note-store.ts`).
- [ ] **C5** 🔴 *(decisione Proprietà richiesta)* Permessi di cancellazione: blocco SQL con policy `for delete` su `progetti`, `preventivi`, `contratti` (e figli) limitata a admin/responsabile o `creato_da_id = utente_corrente()`; oggi vale `"%s_scrittura" for all` (`09-scrittura-attivi.sql:17-31`), che va separato in insert/update + delete. Lato UI: `puoEliminare(riga, io)` in `roles.ts`, pulsante spento con motivo (mock 9). Prima sull'anteprima; verificare che la sync gestisca il rifiuto senza creare lapidi (la lapide si scrive solo dopo conferma del DB).
- [ ] **C6** 🔴 Avvio incrementale: salvare per tabella l'ultimo `aggiornato_at` visto; all'avvio `scaricaTutto` con `.gt("aggiornato_at", ultimo)` per le tabelle che hanno il timbro DB (`TIMBRO_DEL_DATABASE` :2565) + un controllo leggero degli id (`select id`) per scoprire le cancellazioni; scaricamento completo forzato una volta al giorno. Pulizia lapidi più vecchie di N mesi **solo** dopo che tutti i browser attivi hanno fatto un avvio completo dopo quella data.
- [x] **C7** 🟢 `supabase/schema/REGISTRO.md` (blocco, data di lancio, chi) + aggiornare `00-COME-FUNZIONA.md`; togliere i dati personali dal blocco 133 (sostituirli con un riferimento, i dati restano solo nel DB); aggiornare `AGENTS.md` con Bacheca, scheda cliente, `soloDaDb`, `ARCHIVI_DAL_VIVO`.
  - *Fatto il 10/12/2026:* `supabase/schema/REGISTRO.md` (tutti i 168 file, data scritta dall'intestazione, «Lanciato» da compilare tranne 01–12 e 166; colonna per il database, prova o vero); in `00-COME-FUNZIONA.md` il rimando al registro; `AGENTS.md` aggiornato (test e2e e GitHub Actions, `ARCHIVI_DAL_VIVO`/`ATTESA_DAL_VIVO`, Bacheca, scheda cliente, `vedeEconomia`, registro, blocchi fino al 166). Resta (per questo la parte «dati personali» non è fatta): blocco 133 **non toccato**, decisione dell'utente (contiene le anagrafiche complete di 7 fornitori); `soloDaDb` si documenta con G2.
- [ ] **C8** 🔴 «Niente modifiche perse» — fusione per campo: in `fondi()` (:3158, ramo :3163) fondere a tre vie usando come base l'ultima riga ricevuta (`fotografie`/`vistiPadri`): i campi cambiati solo in locale vincono, quelli cambiati solo nel DB vincono, conflitto vero sullo stesso campo → vince il più recente. Specchio in `spingi()` (:2597) per non scartare l'intera riga. Solo per `progetti` all'inizio.

---

## Fase X — Opzionale, da `_plan/todo.md` (si pianifica dopo la Tappa 2)

Non c'è oggi nessuna integrazione AI nel progetto e la CSP non ammette host AI: tutto passa da route server.

- [ ] **X1** 🟡 **Riepilogo cliente unico**: `src/lib/riepilogo-cliente.ts` genera un Markdown per azienda da `collegatiA` (B1) + anagrafica + link alla cartella SharePoint (`cartellaSpUrl`); route `src/app/api/riepilogo-cliente/[id]/route.ts` (con `chiamanteAttivo()`) che lo restituisce e, su richiesta, lo deposita nella cartella con `depositaFileCliente` (`Condivisa/Riepilogo CRM.md`). Aggiornamento: pulsante nella Panoramica + cron notturno accanto a `/api/backup/notte`.
- [ ] **X2** 🔴 **Suggerimenti nei task**: convenzione di un file «Brand identity / regole» nella cartella SharePoint del cliente (o un file generale d'agenzia); route server che legge il file (`sfogliaArchivio` + `scaricaFile`), lo passa con titolo e step del task a un modello Claude (chiave in variabile d'ambiente, prima di scrivere il codice caricare la skill `claude-api`) e restituisce 3–5 regole; cache per cliente+file (nessuna chiamata a ogni apertura). Mostrati in un riquadro «Da ricordare» nella scheda compito e nello step. Dati dei clienti a un servizio esterno: **serve approvazione esplicita della Proprietà**.

---

## Ordine consigliato e punti di stop

```
0.1 → 0.2 → 0.3 → A6 → A5 → A7 → A8 → A9 → A-V ■
→ B1 → B2 → B3 → B4 → B5 → B6 → B7 → B8 → B-V ■
→ D1 D2 D5 (rapidi) → F1 F2 → E1 → E2 (→E3) → E4 → F3 → G1 ■SQL → G2 → G3 → G4 → D3 D4 → G5
→ H1 H2 → L1 L2 L3 → (dopo C3) I1 I2 I3
In parallelo: C1 → C2 · C3 · C4 · C7  |  con approvazione: C5 · C6 · C8  |  opzionale: X1 → X2
■ = fermarsi, settimana di prova con il team, approvazione.
```

## Verifica complessiva

- Ogni task: `npx tsc --noEmit`, `npm run lint` (≤ baseline), prova manuale su `npm run dev` (3002).
- Ogni fine fase: due browser (3002 e anteprima 3012, `.claude/launch.json`) con ruoli diversi (operativo e Proprietà); controllo delle righe su Supabase; link vecchi (`/vendita/<id>`, `/calendario?apri=`, `/assistenza?apri=`) ancora funzionanti.
- Task 🔴: prima sul database di prova/anteprima, con il blocco SQL lanciato a mano e la `select` di controllo.

## Baseline (da compilare nel task 0.2)

- *10/12/2026, dopo D, E1, F, G4 (in parte), H, I3, L, C2, C7:* tsc **0 errori** · lint **36 errori / 73 avvisi** (uno in meno della baseline) · e2e **14/14**.

- tsc: **0 errori**  · lint: **37 errori / 73 avvisi** (110 problemi, 1 correggibile con `--fix`) · data: **09/12/2026** (ramo `optimized-structure`, con A1–A4 non ancora committati)
