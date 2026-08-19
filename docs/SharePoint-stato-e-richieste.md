# SharePoint e CRM — il punto della situazione

*Aggiornato al 19/08/2026.*

---

## 1. Cosa funziona GIÀ oggi

### Il collegamento
Il CRM si presenta a Microsoft come **applicazione registrata** (Entra ID), non come una persona: niente utente+password, niente MFA di mezzo. Si autentica da solo, **solo lato server** — il segreto non arriva mai al browser.

| Cosa | Valore |
|---|---|
| Sito collegato | **SITO CRM** — `https://scalaweborg.sharepoint.com/sites/SITOCRM` |
| Tipo di permesso | `Sites.Selected` — l'app vede **solo quel sito**, nient'altro dello SharePoint aziendale |
| Livello concesso | **Lettura (read)** |
| Credenziali | `MICROSOFT_TENANT_ID`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` — vivono in `.env.local` sul PC e nelle variabili di Vercel; i due ID (non segreti) si vedono anche in Super Admin → Microsoft |
| Prova del collegamento | Super Admin → **Microsoft** → pulsante «Prova il collegamento» (elenca i file del sito o spiega l'errore in italiano) |

### Cosa ci facciamo già
1. **Contratti compilati dal preventivo.** Quando un preventivo passa ad *Accettato*, il CRM scarica dal sito il modello Word giusto (`Scalaweb Contratto Rateale definitivo.docx` o `Scalaweb Contratto Unatantum Definitivo.docx`, nella cartella `- Contratti Matrici`), compila **solo i tre punti colorati** (🔴 offerta n./data · 🔵 data creazione · 🟢 mesi di durata) e consegna il .docx pronto. I modelli su SharePoint **non vengono mai toccati**.
2. **Documenti collegati alle schede.** Nel pannello Relazioni di ogni scheda si "incorporano" i file come **collegamenti**: il file resta su SharePoint, il CRM salva solo il link (giro: cerca su SharePoint → copia link → Incorpora).

---

## 2. Cosa è FERMO e perché

### A. Il PDF unico preventivo + contratto  →  serve il permesso di SCRITTURA
È la richiesta che hai fatto vedendo la stampa del preventivo: un solo PDF con preventivo e contratto insieme.

**Perché serve la scrittura:** Microsoft Graph sa convertire un Word in PDF, ma solo su un file **che sta dentro SharePoint**. Il giro è: il CRM carica il contratto compilato in una cartella d'appoggio del sito → chiede a Graph la versione PDF → la scarica → unisce col preventivo → (cancella il file d'appoggio). Il primo passo è un **upload**, e con la sola lettura è vietato.

**Cosa bisogna fare (una volta sola, 5 minuti):** ripetere la concessione del permesso sul sito SITOCRM con livello **write** invece di read. È la stessa chiamata Graph fatta a suo tempo (`POST /sites/{id}/permissions`), col ruolo `write`. **Non si tocca niente in Azure**: l'app e il segreto restano quelli. Serve solo un amministratore Microsoft 365 che esegua la chiamata — **te la preparo io pronta da incollare** (Graph Explorer) quando mi dici che vuoi farla.

**Cosa costruisco appena c'è:** il pulsante che genera il PDF unico preventivo+contratto; e volendo, come estensione, il **deposito automatico** dei contratti compilati in una cartella del cliente su SharePoint (oggi il CRM li consegna e basta, non li archivia).

### B. L'anteprima delle immagini nei Piani mensili  →  la lettura basta, MA…
Nei piani editoriali ogni riga può avere la grafica collegata da SharePoint; oggi si vede solo il nome del file, l'anteprima no — il browser non può aprire i file di SharePoint senza login.

**La soluzione è già chiara:** un endpoint-ponte sul server (il CRM scarica l'immagine col suo gettone e la passa al browser). Il permesso di **lettura basta**.

**Il "ma" da chiarire con te:** la lettura vale **solo sul sito SITOCRM**. 👉 **Dove stanno le immagini dei piani?** Se stanno in SITOCRM, posso costruire l'anteprima anche domattina. Se stanno su un altro sito SharePoint (materiali dei clienti), serve la stessa concessione (read) **anche su quel sito** — stessa chiamata di prima, con l'id dell'altro sito.

### C. La ricerca dei documenti DENTRO il CRM (comodità, non urgenza)
Oggi il giro documenti è: si apre la ricerca di SharePoint in un'altra scheda, si copia il link, si incolla. Con la lettura sui siti giusti posso mostrare **l'elenco e la ricerca dei file direttamente dentro la maschera** del CRM (scegli il file → Incorpora, senza copia-incolla). Vale lo stesso "ma" del punto B: dipende da quali siti deve vedere.

---

## 3. Riassunto di cosa mi serve da te

| # | Cosa | Per sbloccare | Impegno |
|---|---|---|---|
| 1 | Concessione **write** sul sito SITOCRM (chiamata Graph che ti preparo io, la esegue un admin M365) | PDF unico preventivo+contratto · deposito automatico contratti | 5 minuti, una volta sola |
| 2 | Dirmi **dove stanno le immagini dei piani** (SITOCRM o altro sito? quale?) | Anteprima immagini nei piani · ricerca documenti interna | una risposta |
| 3 | *(solo se le immagini stanno altrove)* concessione **read** su quel sito | come sopra | 5 minuti |
| 4 | ⚠️ Promemoria: il **segreto dell'app scade** (i client secret di Entra ID durano di solito 6–24 mesi). Controlla la data in Entra ID → App → Certificates & secrets, così non ci troviamo il CRM muto all'improvviso | — | un'occhiata |

**Ordine consigliato:** prima il punto 1 (sblocca la richiesta che hai già fatto), poi 2 e 3 insieme.

---

## 4. Le trappole già scoperte (per non ricascarci)

- Con `Sites.Selected` il sito **non si cerca per indirizzo**: si chiama **per id** (l'id di SITOCRM è già nel codice).
- Il permesso in Entra ID **senza il "Concedi consenso amministratore"** produce un gettone senza ruoli → tutto risponde "accesso negato". Se dopo una modifica qualcosa non va, il primo controllo è quello.
- Word **spezza le frasi colorate** dei modelli in tanti pezzetti: il compilatore del CRM li ricuce da solo — ma se i modelli vengono rifatti, la regola resta «si toccano solo i tre punti colorati».
- La cartella dei contratti **non è raggiungibile da fuori senza gettone** (risponde 403): è giusto così, è il motivo per cui esiste il ponte lato server.
