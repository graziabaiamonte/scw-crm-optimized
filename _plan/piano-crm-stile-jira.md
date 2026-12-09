# CRM Scalaweb "stile Jira": proposta e piano di lavoro

**Data:** 09/12/2026 · **Stato:** in attesa di approvazione · **Ramo:** `optimized-structure`

*Pagina illustrata, con screenshot e mock-up: [pagina-grafica/index.html](pagina-grafica/index.html). Questo file ne segue lo stesso ordine e ci aggiunge, proposta per proposta, come si realizza.*

---

## Perché questo documento

Il CRM che usiamo da qualche mese funziona e copre tutto il nostro lavoro, dalla vendita al report mensile. Oggi però è difficile vedere a colpo d'occhio **a che punto è ogni attività** e **tutto quello che riguarda un singolo cliente**.

Il CRM ha già tutto, ma manca una vista d'insieme. Progetti, compiti e comunicazioni oggi vivono in tre posti diversi: Sveglia, Calendario e Comunicazioni. Proponiamo di riunirli in una **Bacheca Da fare · In corso · Fatto** e in una **scheda cliente unica**, senza togliere niente di quello che usate già. L'ispirazione è Jira, dove ogni lavoro è una "scheda" che passa da una colonna all'altra.

**Regola di base: niente rivoluzioni.** Le novità si aggiungono come viste in più sugli stessi dati, e chi vuole continua a lavorare come oggi.

Decisioni già prese:
- La Bacheca unisce **progetti, compiti e comunicazioni**. Gli step si vedono dentro la scheda del progetto.
- La scheda cliente resta su **`/vendita/[id]`**, con in più le schede, così i link di oggi continuano a funzionare.
- **Sveglia, Calendario e pagina Comunicazioni restano come sono.** La Bacheca è un'altra porta sugli stessi dati.

---

## 1. Cosa funziona

La base è solida: buona parte di Jira c'è già. Non serve un software nuovo, serve mettere in vista quello che il CRM sa già.

- **Sveglia e Calendario.** La Sveglia divide il lavoro per cliente con i colori. Nel Calendario step e compiti si trascinano nei giorni.
- **Dal preventivo al lavoro, da solo.** Un preventivo accettato crea progetti, step e giri mensili. Jira non lo fa.
- **Non si perde nulla.** Con la connessione instabile i salvataggi restano in coda e arrivano appena possibile *(le spinte fallite finiscono in una coda che riprova)*.
- **Protezioni contro gli errori.** C'è un freno alle cancellazioni di massa, le cose cancellate non ricompaiono da un altro computer e un diario registra le modifiche *(lapidi scritte solo dopo la conferma del database; pulizia dei collegamenti morti)*.
- **Le informazioni ci sono.** Stato, priorità, scadenza, assegnatari, note sugli step, «Lo vedono» *(il progetto ha già 5 stati; le comunicazioni hanno esattamente 3 stati)*.
- **Ricerca e Comunicazioni.** Ctrl+K cerca in tutto il CRM. Comunicazioni e notifiche arrivano a schermo da sole.
- **Una lavagna esiste già.** In Vendite le trattative si trascinano tra colonne: lo stesso gesto va portato sulle attività *(`lavagna-trattative.tsx`; per i collegamenti di un cliente ci sono già `unisci-aziende.ts` e `rinomina-azienda.ts`)*.

---

## 2. Il CRM oggi, schermata per schermata

Schermate prese dal CRM il 9 dicembre 2026. Contengono dati reali: nomi di clienti e colleghi.

| Schermata | Cosa si vede | Il problema |
|---|---|---|
| [Sveglia](pagina-grafica/img/sveglia.jpg) | **546** progetti «da fare» in un menu a tendina | La Sveglia elenca tutto per cliente, ma non dice cosa è già avviato. Lo stato di un progetto si cambia solo da un menu del Calendario, quindi molti progetti avviati restano «Da fare». |
| [Calendario](pagina-grafica/img/calendario.jpg) | Compiti e scadenze nel Calendario, progetti nella Sveglia, messaggi altrove | Per avere il quadro della giornata si aprono tre schermate. I compiti sono solo «fatto / non fatto»: non si vede chi ci sta già lavorando. |
| [Scheda cliente](pagina-grafica/img/scheda-cliente.jpg) | **19** lavori da fare per questo cliente nella Sveglia, nessuno nella sua scheda | La scheda mostra anagrafica e fatturazione. Il pannello Relazioni conta preventivi e contatti, ma non ha una voce per i progetti. |
| [Aziende](pagina-grafica/img/aziende.jpg) | **168** aziende in elenco, senza le attività aperte | L'elenco dice chi è cliente e qual è stato l'ultimo incontro, ma non quanto lavoro è aperto o in ritardo. |
| [Vendite](pagina-grafica/img/vendite.jpg) | ✅ La lavagna delle trattative funziona già a colonne | Nuovo, In contatto, Qualificato, Preventivo: la Bacheca userà lo stesso gesto, quindi non c'è niente di nuovo da imparare. |
| [Dashboard](pagina-grafica/img/dashboard.jpg) | **545** progetti aperti, senza sapere quanti sono avviati | 303 cose per oggi e 545 progetti aperti, ma nessuna indicazione di quali sono in corso né di chi ci lavora. Manca «Le mie attività». |

---

## 3. Nove criticità nel lavoro di tutti i giorni

Il problema principale è che il lavoro è sparso, e manca un'unica vista di cosa è da fare, in corso e chiuso.

| Criticità | Oggi | Effetto |
|---|---|---|
| Attività sparse | Le cose da fare stanno nella Sveglia, nel Calendario, nella Dashboard, nella Roadmap (dentro Report) e nella Control Room | Nessuna vista dice da sola cosa è da fare, in corso e finito |
| Stato poco visibile | Lo stato di un progetto si cambia solo dal Calendario; step e compiti non hanno un «in corso» | Progetti avviati ancora «Da fare»; non si sa chi ci lavora |
| Cliente frammentato | La scheda azienda mostra anagrafica e opportunità; il resto è altrove, e manca un «le mie cose» | Per rispondere a un cliente si gira per più sezioni |
| Collegamenti fragili | Note, vecchi preventivi e scadenze legati al cliente tramite il nome (anche il raggruppamento della Sveglia) | Se l'azienda cambia nome, i collegamenti si perdono |
| Pagine fuori dal menu | Calendario solo da un'icona, Piani mensili solo dai link, Roadmap dentro Report; sul telefono 4 voci più «Altro» | Ci si chiede spesso «dove si trova…?» |
| Avvisi da più parti | Campana, stiker delle Comunicazioni, Sveglia, fasce colorate | Non è chiaro cosa guardare prima |
| Bisogna ricaricare | Per progetti, step e compiti compare «Novità dai colleghi — aggiorna»; solo comunicazioni e notifiche arrivano da sole | Ricaricando si perde il punto in cui si era |
| Pagine poco uniformi | Finestre, tabelle e pulsanti cambiano da pagina a pagina; Calendario e Sveglia mostrano tutto insieme | Si impara pagina per pagina |
| Nessun codice per le attività | Progetti e compiti non hanno un numero breve tipo PRJ-0123 | In chat e al telefono è difficile indicare quale attività |

---

## 4. Dietro le quinte

Non si vedono ogni giorno, ma con più clienti e più colleghi possono costare dati o tempo. Tra parentesi c'è il dettaglio tecnico.

- **Tutti possono cancellare tutto.** Qualsiasi utente attivo può modificare o eliminare progetti, preventivi e contratti, anche di altri.
- **Due modifiche insieme, una si perde.** Se due persone toccano lo stesso progetto quasi insieme, anche su campi diversi, vince l'ultima *(i conflitti si risolvono a livello di riga intera, con l'ora del browser)*.
- **Avvio sempre più pesante.** A ogni apertura il CRM riscarica tutti i dati nel browser, che ha uno spazio limitato *(limite di circa 5 MB; lapidi e ricevute crescono senza fine)*.
- **Nessun controllo automatico.** Gli errori si scoprono usando il CRM. Il controllo del codice segnala oggi 37 errori e 73 avvisi *(nessun test, nessuna CI)*.
- **Pagine troppo grandi.** Il Calendario è un unico file di oltre 5.000 righe: ogni modifica è lenta e rischia di rompere altro *(5.140 righe; 46 store con lo stesso codice ripetuto; nessun componente UI condiviso)*.
- **Database aggiornato a mano.** 166 aggiornamenti lanciati a mano, senza un registro. Alcune anagrafiche reali di fornitori sono dentro il codice *(blocchi SQL mescolati a correzioni per singoli clienti; il blocco 133 contiene dati personali reali)*.

---

## 5. Undici proposte, in tre tempi

Le proposte **Subito** rispondono alla richiesta principale senza toccare nulla di quello che c'è. Quelle **Dopo** sono le rifiniture che si sentono ogni giorno. Quelle **Più avanti** sono i lavori più ampi.

| N. | Proposta | Quando | Fase di lavoro |
|---|---|---|---|
| 1 | La Bacheca: Da fare · In corso · Fatto | 🟢 Subito | A |
| 2 | Scheda cliente «tutto in uno» | 🟢 Subito | B |
| 3 | «Le mie attività» in Dashboard | 🟢 Subito | A |
| 4 | Menu più chiaro | 🟡 Dopo | in parte A8 e B7, il resto da pianificare |
| 5 | Aggiornamenti in diretta | 🟡 Dopo | da pianificare |
| 6 | Step «in corso» che si vede | 🟡 Dopo | da pianificare |
| 7 | Ricerca, «+ Nuovo» e codice breve | 🟡 Dopo | da pianificare |
| 8 | Avvisi in un posto solo | ⚪ Più avanti | da pianificare |
| 9 | Stesso aspetto in tutte le pagine | ⚪ Più avanti | in parte C3 e C4 |
| 10 | Cliente sempre collegato alla sua scheda | ⚪ Più avanti | da pianificare (si appoggia a B1) |
| 11 | Sistemazioni dietro le quinte | punto per punto, in parallelo | C |

«Da pianificare» vuol dire che i passi tecnici si scrivono dopo la Fase B, sulla base di come è andata la prova con il team.

---

### ① La Bacheca: Da fare · In corso · Fatto 🟢

Una nuova pagina **Bacheca** nel menu, subito dopo Dashboard. Ha tre colonne con le schede di **progetti, compiti e comunicazioni**. *Mock-up 1, 2 e 3 della pagina grafica.*

- **Si cambia stato trascinando la scheda.** Dal telefono si usa il menu «Sposta in…». Sveglia, Calendario e Comunicazioni mostrano lo stesso stato.
- **Ogni scheda di progetto mostra** gli step fatti sul totale, il prossimo step, la scadenza con il semaforo, la priorità, chi ci lavora e un codice breve (PRJ-0412). Ha un'etichetta ben visibile se è **⛔ Bloccato** o **⏳ In attesa del cliente**: in quel caso resta nella colonna «In corso».
- **Un progetto passa da solo in «In corso»** quando si spunta il primo step, e in «Fatto» quando sono tutti spuntati.
- **Cliccando la scheda di un progetto si apre la Sveglia** su quel progetto, dove si spuntano gli step come sempre.
- **Filtri:** «Solo i miei», persona, cliente, tipo, priorità e testo. Restano nell'indirizzo, così una vista si può mandare a un collega.
- **«Raggruppa per cliente»:** una riga per ogni cliente, per vedere subito dove si è indietro.
- **In «Fatto»** ci sono le ultime due settimane, così la colonna non si riempie.
- **Restano le regole di oggi:** un compito si chiude dal Calendario con check-list e ore, un progetto con step spuntati non torna «Da fare» per sbaglio e ognuno vede solo quello che vede già oggi.

**Cosa cambia per te:** apri una pagina e sai subito cosa c'è da fare, cosa è in corso e cosa è fermo. La Sveglia resta lì per chi preferisce lavorare da lì.

#### Come si fa: Fase A

| # | Cosa | File | Stato |
|---|---|---|---|
| A1 | Colonna `in_corso_dal` sui compiti | `supabase/schema/166-compiti-in-corso.sql` (nuovo) | ✅ scritto, da lanciare a mano |
| A2 | Mappatura della colonna nella sincronizzazione | `src/lib/sincronizzazione.ts` (voce `crm-compiti`) | ✅ scritto |
| A3 | Campo `inCorsoDal` + funzione `setInCorsoCompito()` | `src/lib/compiti-store.ts` | ✅ scritto |
| A4 | Logica delle card: colonne, visibilità, filtri, corsie per cliente | `src/lib/bacheca.ts` (nuovo) | ✅ scritto |
| A5 | Componente bacheca: 3 colonne, trascinamento (come `lavagna-trattative.tsx`), menu «Sposta in…» per il touch, filtri (persona, cliente, tipo, priorità, testo), «Raggruppa per cliente», «mostra tutti i fatti» | `src/components/bacheca/bacheca.tsx` (nuovo) | da fare |
| A6 | Regole di spostamento (sotto) | dentro A5 | da fare |
| A7 | Pagina `/bacheca`, con i filtri salvati nell'indirizzo | `src/app/(app)/bacheca/page.tsx` (nuovo) | da fare |
| A8 | Voce «Bacheca» nel menu di tutti, subito dopo Dashboard | `src/components/app-shell.tsx` | da fare |
| A9 | Riquadro «Le mie attività» nella Dashboard (proposta ③) | `src/app/(app)/page.tsx` | da fare |

> I passi A1–A4 sono stati scritti prima della richiesta di approvazione. Esistono solo in locale: niente commit, niente pubblicazione. Se il piano non viene approvato, si annullano.

**In che colonna va ogni card**

| Card | Da fare | In corso | Fatto |
|---|---|---|---|
| Progetto | stato «da fare», nessuno step spuntato | stato «in corso», «⛔ bloccato» o «⏳ in attesa del cliente», **oppure** almeno uno step già spuntato | tutti gli step spuntati, o stato «completato» |
| Compito | non concluso, non iniziato | iniziato dalla bacheca | concluso |
| Comunicazione | aperta | in lavorazione | chiusa |

**Cosa si vede**
- **Fatto:** all'apertura, solo gli ultimi 14 giorni.
- **Compiti aperti:** solo quelli entro 30 giorni. Le serie senza fine hanno copie fino a due anni avanti e riempirebbero la colonna.
- **Visibilità:** ognuno vede solo quello che può già vedere oggi.
  - Progetti: stesse regole della Sveglia.
  - Compiti: i propri; Amministrazione e Proprietà vedono tutto.
  - Comunicazioni: stesse regole della pagina Comunicazioni.

**Regole di spostamento (A6)**
- **Progetto:** si usa la stessa funzione del calendario (`setStatoLavoro`).
  - Verso «Fatto» con step ancora aperti, chiede conferma.
  - Verso «Da fare» con step già spuntati, non si sposta e avvisa di togliere le spunte dalla Sveglia.
  - Fuori da «Fatto» con tutti gli step spuntati, non si sposta e avvisa di riaprire uno step dalla Sveglia.
  - Dal menu della card: «⛔ Bloccato» e «⏳ In attesa del cliente», che restano in «In corso».
- **Compito:**
  - Da fare ↔ In corso, direttamente;
  - verso «Fatto», apre il calendario, perché la conclusione chiede check-list e ore effettive come oggi;
  - fuori da «Fatto», riapre il compito.
- **Comunicazione:** si cambia lo stato (aperta / in lavorazione / chiusa) con la funzione della pagina Comunicazioni.
- **Clic sulla card:**
  - progetto: si apre nella Sveglia;
  - comunicazione: si apre la pagina Comunicazioni su quella voce;
  - compito: si apre il calendario.

**Voce di menu.** La voce «Bacheca» va nel menu di tutti, come oggi «Scadenze», e **non** tra le sezioni dei gruppi. Tra le sezioni andrebbe accesa a mano per ogni gruppo in Super Admin, e servirebbe una modifica al database. Non ci sono rischi, perché la Bacheca mostra solo quello che ognuno può già vedere.

> ⚠️ **Prima di pubblicare la Fase A:** lanciare il **blocco 166** nel SQL Editor di Supabase. Senza, il database rifiuta i salvataggi dei compiti.

**Verifica della Fase A**
- **Prove sull'app:** in `npm run dev` (porta 3002), spostare una card di ogni tipo e controllare che:
  - su Supabase cambi la riga giusta (`progetti.stato`, `ticket.stato`, `compiti.in_corso_dal`);
  - Sveglia e calendario mostrino lo stesso stato.
- **Due browser** (3002 e anteprima 3012) con utenti di ruoli diversi: controllare la visibilità e gli spostamenti fatti nello stesso momento.

---

### ② Scheda cliente «tutto in uno» 🟢

Aprendo un cliente si trova tutto in un solo posto, diviso in schede come le cartelle di un raccoglitore. **L'indirizzo non cambia**, quindi i link di notifiche e ricerca continuano a funzionare. *Mock-up 4 della pagina grafica.*

**Panoramica · Attività · Progetti · Preventivi e contratti · Piani e report · Comunicazioni · Documenti · Dati**

- **Panoramica**, la prima scheda che si apre per i clienti: lavori aperti per stato, cosa è in ritardo, cosa aspettiamo dal cliente, prossime scadenze, ultime comunicazioni, stato del piano del mese e contratti attivi. I numeri economici restano visibili solo ad Amministrazione e Proprietà.
- **Attività:** la Bacheca filtrata su quel cliente, cioè la schermata unica con tutti i suoi task.
- **Progetti:** tutti i progetti del cliente, con l'avanzamento degli step.
- **Preventivi e contratti · Piani e report · Comunicazioni · Documenti:** ognuno nella sua scheda, senza dover cercare il cliente in altre pagine.
- **Dati:** l'anagrafica di oggi, identica. Per fornitori, partner e contatti si apre direttamente questa.
- **Interruttore «includi le società del gruppo»**, per vedere insieme capogruppo e sedi.
- Il pannello **Relazioni** a destra resta com'è, con in più la voce Progetti.

**Cosa cambia per te:** per sapere tutto di un cliente apri una pagina sola.

#### Come si fa: Fase B

| # | Cosa | File |
|---|---|---|
| B1 | Raccolta di tutto ciò che è collegato a un'azienda: per id, ripiegando sul nome dove l'id manca; interruttore «includi le società del gruppo» | `src/lib/collegati-cliente.ts` (nuovo) |
| B2 | Contenitore a schede, con la scheda scelta salvata nell'indirizzo (`?scheda=`) | `src/components/scheda-cliente/` (nuovo), `src/app/(app)/vendita/[id]/page.tsx` |
| B3 | **Panoramica:** progetti per stato, prossime scadenze, comunicazioni aperte, ultimo piano mensile, contratti attivi, attività recenti; economia solo per Amministrazione e Proprietà | `src/components/scheda-cliente/panoramica.tsx` |
| B4 | **Attività:** la bacheca della Fase A filtrata su quel cliente | riusa A5 |
| B5 | **Progetti** · **Preventivi e contratti** · **Piani e report** · **Comunicazioni** · **Documenti** | `src/components/scheda-cliente/` |
| B6 | **Dati:** l'attuale scheda azienda, invariata. Resta la scheda di partenza per contatti, partner e fornitori; per i clienti si parte dalla Panoramica | — |
| B7 | Colonna «Attività aperte» nell'elenco aziende (dalla proposta ④) | `src/app/(app)/aziende/page.tsx` |
| B8 | La scheda cliente segue i permessi della sezione Aziende (oggi non sono regolati) | `src/lib/roles.ts` |

Il pannello Relazioni a destra e tutti i link di oggi restano come sono.

**Verifica della Fase B**
- Su un cliente reale, i numeri delle schede devono coincidere con quelli del pannello Relazioni.
- I vecchi link `/vendita/<id>` (notifiche, ricerca) devono ancora aprirsi.
- L'economia nella Panoramica deve essere nascosta a operativi e venditori.

---

### ③ «Le mie attività» in Dashboard 🟢

Un riquadro accanto ai contatori di oggi («La giornata di oggi», «Progetti aperti», «Da risentire»): **«Le mie attività: 6 da fare · 3 in corso · 1 bloccata · 2 scadute»**. Un clic apre la Bacheca filtrata su di te. *Mock-up 5.*

**Cosa cambia per te:** appena entri sai quanto lavoro hai e se qualcosa è fermo.

**Come si fa:** passo A9 della Fase A.

---

### ④ Menu più chiaro 🟡

- **Entrano nel menu** Bacheca e Calendario (che resta anche nell'icona in alto), e Piani mensili per chi li gestisce. In alto arriva il pulsante «+ Nuovo» (proposta ⑦).
- **La Roadmap dei progetti** diventa una vista della Bacheca («vista per mese») invece di stare dentro Report.
- **Nomi coerenti:** Aziende per le società, con le etichette Cliente, Fornitore e Partner; Contatti per le persone. In Aziende arrivano il filtro rapido **«Solo clienti»** e la colonna **«Attività aperte»**, ordinabile, così chi ha più lavoro aperto sale in cima. *Mock-up 6.*
- **Sul telefono** le 4 voci in basso diventano Dashboard, Bacheca, Calendario e Comunicazioni. *Mock-up 8.*

**Cosa cambia per te:** meno «dove si trova…?». Le cose principali sono tutte nel menu.

**Come si fa:** la voce Bacheca è A8 e la colonna «Attività aperte» è B7. Il resto (Calendario e Piani mensili nel menu, Roadmap come vista, menu del telefono, filtro «Solo clienti») è da pianificare.

---

### ⑤ Aggiornamenti in diretta 🟡

Come già succede per comunicazioni e notifiche, anche **progetti, step e compiti** si aggiornano da soli quando un collega li modifica. Sparisce «Novità dai colleghi — aggiorna» e non si perde il punto in cui si era.

**Cosa cambia per te:** quello che vedi è sempre aggiornato, senza ricaricare.

**Come si fa:** da pianificare. Si estende ai progetti, agli step e ai compiti il meccanismo già usato per le Comunicazioni (riscaricare solo gli archivi toccati, con la stessa fusione dell'accensione).

---

### ⑥ Step «in corso» che si vede 🟡

Quando qualcuno **avvia il timer** su uno step, lo step diventa «in corso», con l'iniziale di chi ci lavora (▶ K), nella Sveglia, nel Calendario e sulla scheda in Bacheca. Nessun clic in più. Nella Sveglia lo stato del progetto si cambia anche direttamente dalla riga, senza passare dal Calendario. *Mock-up 7.*

**Cosa cambia per te:** sai se un collega sta già lavorando su quello step ed eviti doppioni.

**Come si fa:** da pianificare.

---

### ⑦ Ricerca, «+ Nuovo» e codice breve 🟡

- **Ricerca (Ctrl+K)** con più risultati per gruppo e «vedi tutti». Aprendo un'azienda si va alla sua Panoramica.
- **Un pulsante «+ Nuovo» sempre in alto:** compito, comunicazione, appuntamento, contatto. Nella scheda di un cliente, il cliente è già compilato. *Mock-up 8.*
- **Codice breve** per progetti e compiti (PRJ-0123, CMP-0127, COM-0031), da citare in chat e al telefono e da cercare con Ctrl+K.

**Cosa cambia per te:** meno passaggi per le cose che si fanno dieci volte al giorno.

**Come si fa:** da pianificare. Il codice breve richiede una colonna nuova, quindi un blocco SQL in più.

---

### ⑧ Avvisi in un posto solo ⚪

La campana diventa il **centro avvisi unico**, con le schede Produzione, Vendite, Comunicazioni e Scadenze. Lo stiker 📣 delle Comunicazioni resta come scorciatoia. Ogni avviso porta alla cosa giusta e si segna «fatto» da lì. *Mock-up 8.*

**Cosa cambia per te:** un solo posto da controllare per sapere cosa ti riguarda.

**Come si fa:** da pianificare.

---

### ⑨ Stesso aspetto in tutte le pagine ⚪

Finestre, tabelle, pulsanti Salva e Annulla e filtri hanno la stessa forma e lo stesso posto ovunque. Calendario e Sveglia vengono alleggeriti: prima le informazioni importanti, i dettagli al clic.

**Cosa cambia per te:** si impara una volta e vale ovunque.

**Come si fa:** da pianificare. Le basi sono C3 (dividere il Calendario) e C4 (store più ordinati).

---

### ⑩ Cliente sempre collegato alla sua scheda ⚪

Note, preventivi e scadenze legati al cliente solo per nome vengono **agganciati alla scheda azienda**. Un controllo segnala quelli rimasti scollegati, da sistemare con un clic.

**Cosa cambia per te:** nella scheda cliente trovi davvero tutto, anche se il nome dell'azienda cambia.

**Come si fa:** da pianificare. Riusa la raccolta per id e per nome di B1.

---

### ⑪ Sistemazioni dietro le quinte

Si fanno punto per punto, in parallelo. Modifiche contemporanee, avvio e permessi toccano il cuore del CRM: si provano prima su una copia di prova e si approvano uno per uno. *Mock-up 9.*

- **Niente modifiche perse:** se due persone modificano campi diversi dello stesso progetto, si salvano tutte e due le modifiche.
- **Avvio più leggero:** si scaricano solo le novità dall'ultima volta.
- **Controlli automatici** prima di ogni pubblicazione, e correzione degli errori segnalati.
- **Registro del database**, e dati dei fornitori fuori dal codice.
- **Calendario diviso in pezzi** più piccoli e sicuri da modificare.
- **Permessi di cancellazione, da decidere.** Oggi chiunque sia attivo può eliminare. Si può limitare ad Amministrazione, Proprietà e a chi ha creato la riga. Chi non può cancellare vedrebbe il pulsante spento, con il motivo. Cosa ognuno vede non cambia in nessun caso.

#### Come si fa: Fase C

Ogni punto si approva a parte.

| # | Cosa | Rischio |
|---|---|---|
| C1 | Correggere i 37 errori del lint | basso |
| C2 | CI su GitHub: controllo dei tipi e lint a ogni push | basso |
| C3 | Estrarre la scheda evento e il pannello compito dal calendario (5.140 righe) | medio |
| C4 | Una factory unica per gli store nuovi; migrare i vecchi poco alla volta | medio |
| C5 | Permessi di cancellazione nel database solo per Amministrazione e Proprietà (o per chi ha creato la riga), provati prima sull'anteprima | alto: cambia cosa può fare il team |
| C6 | All'avvio scaricare solo i cambiamenti; ripulire le lapidi vecchie | alto: tocca il motore di sincronizzazione |
| C7 | Registro dei blocchi SQL applicati; dati personali tolti dal blocco 133; AGENTS.md aggiornato | basso |

La proposta «Niente modifiche perse» (fusione per campo invece che per riga intera) non ha ancora un passo C: va aggiunta quando si decide.

---

## 6. Come sarà il CRM

Stesso menu, stessi colori, stessi nomi: cambiano solo le viste nuove. I mock-up sono nella [pagina grafica](pagina-grafica/index.html#dopo). I progetti, gli step e le scadenze di Algranaio e Carma Italia sono quelli veri della Sveglia del 9 dicembre. Codici, compiti, comunicazioni, numeri personali e colonna Fatto sono esempi.

1. **La nuova pagina Bacheca:** voci nuove nel menu, filtri, trascinamento, step fatti sul totale, segnali di ritardo e attesa, codice breve.
2. **Raggruppa per cliente:** una riga per cliente con Da fare, In corso e Fatto.
3. **Cosa succede quando si sposta una scheda:** cambio di stato, conferma verso «Fatto» con step aperti, Sveglia e Calendario allineati.
4. **La scheda cliente unica:** schede, numeri che contano, prossime scadenze, economia protetta, Relazioni con la voce Progetti.
5. **Dashboard con «Le mie attività».**
6. **Aziende con le attività aperte:** «Solo clienti» e la colonna ordinabile.
7. **Sveglia:** stato dalla riga, codice e step in corso (▶ K).
8. **Telefono, «+ Nuovo» e avvisi.**
9. **Dietro le quinte, come si vedrà:** pulsante Elimina spento, due modifiche salvate, avvio più leggero.

---

## 7. Per nessuno cambia il modo di lavorare

Ogni ruolo guadagna una vista in più.

| Ruolo | Cosa trova di nuovo | Cosa resta uguale |
|---|---|---|
| Operativo | La Bacheca con i propri progetti, compiti e comunicazioni; «Le mie attività» in Dashboard; gli step in corso dei colleghi; Calendario nel menu | Sveglia e Calendario come oggi; check-list e ore alla chiusura dei compiti |
| Venditore | La scheda cliente con tutto il venduto e il suo stato di lavorazione; «+ Nuovo» con il cliente già compilato | Vendite, lavagna delle trattative, preventivi |
| Amministrazione | La Bacheca di tutto il team, filtrabile; la Panoramica cliente con i dati economici; Aziende con «Solo clienti» e «Attività aperte» | Scadenziario, economia, ordini fornitori |
| Proprietà | Le stesse viste dell'Amministrazione, più la decisione sui permessi di cancellazione | Super Admin, gruppi, catalogo, Control Room |

### Cosa non cambia
- **Sveglia e Calendario** restano come sono, con il loro modo di funzionare.
- **Nessun dato si sposta:** progetti, step, compiti, preventivi e comunicazioni restano quelli di oggi.
- **Si conclude come oggi:** gli step si spuntano e i compiti si chiudono come sempre, check-list e ore comprese.
- **Cosa ognuno vede resta uguale:** le novità mostrano solo quello che si vede già oggi.
- **I link funzionano ancora:** notifiche, ricerca e indirizzi salvati.
- **Preventivo → progetti** resta automatico.

---

## 8. Regole di lavoro

- Ogni passo si chiude con `npx tsc --noEmit` e `npm run lint`, senza errori nuovi.
- **Ci si ferma per l'approvazione prima di ogni fase (A, B, C).** Dentro una fase si procede in ordine.
- Commit in italiano, uno per fase, **solo su richiesta**.
- Nessuna pubblicazione e nessuna modifica al database fatte da Claude: i blocchi SQL li lancia a mano chi ha accesso al SQL Editor.

## 9. Ordine e prove con il team

| Tappa | Cosa | Perché in quest'ordine |
|---|---|---|
| **1** | ① Bacheca · ③ Le mie attività (Fase A) | È la richiesta principale e non tocca nulla di quello che c'è |
| **2** | ② Scheda cliente «tutto in uno» (Fase B) | Usa la Bacheca come scheda «Attività» |
| **3** | ④ Menu · ⑤ Aggiornamenti in diretta · ⑥ Step in corso · ⑦ Ricerca, «+ Nuovo» e codice breve | Rifiniture che si sentono ogni giorno |
| **4** | ⑧ Avvisi · ⑨ Aspetto uniforme · ⑩ Collegamenti ai clienti | Lavori più ampi, da fare con calma |
| in parallelo | ⑪ Sistemazioni dietro le quinte (Fase C) | Punto per punto, ognuno approvato a parte |

Dopo ogni tappa c'è una settimana di prova con tutti e si raccolgono i commenti. Poi si decide la tappa successiva.

## 10. Da approvare

- [ ] **Fase A**, Bacheca e «Le mie attività», tenendo i passi A1–A4 già scritti
- [ ] **Fase B**, Scheda cliente
- [ ] **Fase C**, punti: ___
- [ ] **Permessi di cancellazione:** lasciarli come oggi, oppure limitarli ad Amministrazione, Proprietà e a chi ha creato la riga

## 11. Domande per il team

1. Quali sono le **3 cose** che oggi vi fanno perdere più tempo nel CRM?
2. C'è qualcosa in questo documento che **non** vorreste cambiasse?
3. Vi servirebbero colonne in più nella Bacheca (per esempio **«Da controllare»** prima di «Fatto»)?

*Già decise: la Bacheca include anche le comunicazioni; la scheda di un cliente si apre sulla Panoramica, mentre fornitori, partner e contatti si aprono sui Dati.*
