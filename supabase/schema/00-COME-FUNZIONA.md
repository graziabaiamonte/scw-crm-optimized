# I cassetti del database, un blocco alla volta

Questa cartella sostituisce il vecchio `schema.sql` di luglio (spostato in
`supabase/archivio/`, **da non lanciare**: descriveva un CRM che non esiste
più — aveva la Produzione, i "deals" e le iniziative, e non conosceva piani
mensili, contratti, preventivi, sconti, gruppi e progetti con gli step).

Le tabelle nascono **dagli store del CRM di oggi** (`src/lib/*-store.ts`):
ogni cassetto corrisponde a un dato che esiste davvero. Si lancia un blocco
alla volta nel SQL Editor di Supabase, controllando ogni volta.

## L'ordine dei blocchi

> **(10/12/2026)** La tabella qui sotto è quella dei primi blocchi ed è
> ferma lì: lo stato del 13 e dei successivi non si aggiorna in questa pagina.
> **Quando e chi** ha lanciato ogni blocco ora si scrive in
> [`REGISTRO.md`](REGISTRO.md): ogni blocco nuovo prende il numero dopo
> l'ultimo, termina con una `select` di controllo e, una volta lanciato,
> si annota lì con data, persona e database (prova o vero).

| # | Blocco | Da quali store | Stato |
|---|---|---|---|
| 01 | Persone e accessi | team, specializzazioni, gruppi | lanciato |
| 02 | Aziende e contatti | contatti, persone, interazioni, note, documenti | lanciato |
| 03 | Catalogo e vendita | servizi, sconti, preventivi, archivio preventivi, contratti | lanciato |
| 04 | Lavoro | lavori (progetti, sezioni, step, giri mensili), eventi, compiti, progressivi | lanciato |
| 05 | Piani mensili | piani (e le righe del piano) | lanciato |
| 06 | Contorno | notifiche, comunicazioni/ticket, impostazioni, cassaforte | lanciato |
| 07 | Accessi e login | trigger su auth.users, `mio_profilo()` | lanciato |
| 08 | Livello dei gruppi | gruppi → ruolo | lanciato |
| 09 | Scrittura degli attivi | regole di scrittura sui dati operativi | lanciato |
| 10 | Step ↔ righe piano | `progetto_step.riga_piano_id` | lanciato |
| 11 | Live e regole fini | canale realtime + fornitori/note/notifiche/cassaforte | lanciato |
| 12 | Assegnatari e governo | colonne assegnati + governo nel canale live | lanciato |
| 13 | Fondamenta dei report | campagne, costi, fatturazione, ricorrenze, report+widget | **da lanciare** |

## Due regole che ci siamo dati

**Gli id restano quelli di adesso.** Le persone si chiamano `diletta`,
`kristal`, `ceo`… e i servizi hanno il loro codice: se cambiassimo gli id,
tutto ciò che li nomina (chi è assegnato a un progetto, chi ha creato una
scheda) perderebbe il riferimento. Per questo le chiavi sono `text` e non
numeri nuovi.

**Le password di oggi NON si migrano.** Nel CRM locale c'è un campo password
provvisorio in chiaro: gli accessi veri li farà Supabase Auth, che le tiene
cifrate. Quel campo resta dov'è e muore lì.
