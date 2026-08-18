# I cassetti del database, un blocco alla volta

Questa cartella sostituisce il vecchio `schema.sql` di luglio (spostato in
`supabase/archivio/`, **da non lanciare**: descriveva un CRM che non esiste
più — aveva la Produzione, i "deals" e le iniziative, e non conosceva piani
mensili, contratti, preventivi, sconti, gruppi e progetti con gli step).

Le tabelle nascono **dagli store del CRM di oggi** (`src/lib/*-store.ts`):
ogni cassetto corrisponde a un dato che esiste davvero. Si lancia un blocco
alla volta nel SQL Editor di Supabase, controllando ogni volta.

## L'ordine dei blocchi

| # | Blocco | Da quali store | Stato |
|---|---|---|---|
| 01 | Persone e accessi | team, specializzazioni, gruppi | pronto |
| 02 | Aziende e contatti | contatti, persone, interazioni, note, documenti | da fare |
| 03 | Catalogo e vendita | servizi, sconti, preventivi, archivio preventivi, contratti | da fare |
| 04 | Lavoro | lavori (progetti, sezioni, step, giri mensili), eventi, compiti, progressivi | da fare |
| 05 | Piani mensili | piani (e le righe del piano) | da fare |
| 06 | Contorno | notifiche, comunicazioni/ticket, impostazioni, cassaforte | da fare |

## Due regole che ci siamo dati

**Gli id restano quelli di adesso.** Le persone si chiamano `diletta`,
`kristal`, `ceo`… e i servizi hanno il loro codice: se cambiassimo gli id,
tutto ciò che li nomina (chi è assegnato a un progetto, chi ha creato una
scheda) perderebbe il riferimento. Per questo le chiavi sono `text` e non
numeri nuovi.

**Le password di oggi NON si migrano.** Nel CRM locale c'è un campo password
provvisorio in chiaro: gli accessi veri li farà Supabase Auth, che le tiene
cifrate. Quel campo resta dov'è e muore lì.
