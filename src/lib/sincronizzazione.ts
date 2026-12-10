"use client";

// IL MOTORE DI SINCRONIZZAZIONE — il browser diventa una CACHE del database.
//
// Come funziona:
//   · ALL'AVVIO (solo se sei entrato col login e sei attivo): scarica le
//     tabelle dal database e le FONDE coi dati locali — unione, non
//     sovrascrittura: sullo stesso id vince il database, ma quello che
//     esiste solo qui non si perde e viene SPINTO su — salvo che abbia una
//     RICEVUTA (era già arrivato su): allora è stato cancellato altrove e
//     si toglie anche qui. Le tabelle si scaricano a PAGINE di mille. Se
//     la fusione ha cambiato qualcosa, la pagina si ricarica una volta.
//   · DA LÌ IN POI: ogni salvataggio locale (orecchio in storage-sicuro)
//     viene spinto al database in automatico, riga per riga: si scrivono
//     solo le righe cambiate, si cancellano quelle tolte.
//
// GLI ARCHIVI ANNIDATI (progetti con sezioni e step, piani con righe,
// preventivi, contratti, eventi, compiti, comunicazioni): nel browser sono
// un blocco unico, nel database due o tre tabelle. Il motore SMONTA il
// blocco quando spinge (padre + figli, nell'ordine giusto) e lo RIMONTA
// quando scarica. Per i figli la strategia è semplice e robusta: se il
// blocco è cambiato si cancellano i figli del padre e si riscrivono —
// niente confronti fini, e le cancellazioni locali arrivano da sole.
//
// Gli store non sanno niente di tutto questo: continuano a leggere e
// scrivere il localStorage come sempre. Senza login il motore resta spento
// e il CRM va come prima. La strada del ritorno è sempre aperta.
import { useSyncExternalStore } from "react";
import { createClient } from "@/lib/supabase/client";
import type { PostgrestError } from "@supabase/supabase-js";
import {
  onSalvaLocale,
  leggiLocale,
  salvaLocale,
  avvisaScrittaQui,
  storageBloccato,
} from "@/lib/storage-sicuro";
import { getProfiloVero } from "@/lib/accesso-store";
import { CANCELLATE_PER_SEMPRE } from "@/lib/riparazioni";
import {
  chiaveDaDb,
  chiaveDaLocale,
  nessunoLoHaToccato,
} from "@/lib/progetti-doppi";
import {
  CHIAVE_LAPIDI,
  lapidiDi,
  segnaCancellate,
} from "@/lib/lapidi-store";

// Le righe cancellate apposta e per sempre: qui si ignorano sia nella
// copia locale sia in quella del database — e se una copia risorta è già
// arrivata su, la fotografia la vede mancare dall'elenco e la spinta la
// ricancella da sola.
// Due sorgenti: le RIPARAZIONI a mano (riparazioni.ts, casi singoli messi
// lì da noi) e il REGISTRO DELLE CANCELLAZIONI (lapidi-store.ts), che si
// riempie da solo ogni volta che una cancellazione va a buon fine e si
// sincronizza come tutto il resto (24/09/2026).
const morteDi = (chiave: string): Set<string> => {
  const aMano = CANCELLATE_PER_SEMPRE[chiave];
  const lapidi = lapidiDi(chiave);
  if (!aMano || aMano.length === 0) return lapidi;
  const tutte = new Set(lapidi);
  for (const id of aMano) tutte.add(id);
  return tutte;
};

// ── COME SI TRADUCE UNO STORE IN UNA TABELLA ────────────────────────────
// [campo dello store, colonna della tabella, riserva?]. La traduzione vale
// nei due sensi; i campi non elencati restano SOLO locali (per ora).
// La RISERVA serve alle colonne che non accettano il nulla (es. gli elenchi
// vuoti): se il browser non ha il campo, si manda quella.
type Colonne = [string, string, unknown?][];

type Record_ = Record<string, unknown>;

/** Un pezzo FIGLIO di un archivio annidato (le sezioni di un progetto…). */
type Figlio = {
  tabella: string;
  /** La chiave della tabella per l'upsert (colonne DB, separate da virgola).
   *  Senza indicazione vale "id"; le tabelle-ponte hanno chiavi composte. */
  pk?: string;
  colonne: Colonne;
  /** le righe locali del figlio, col padre già scritto dentro */
  estrai: (padre: Record_) => Record_[];
  /** la colonna con cui cancellare i figli dei padri cambiati; assente =
   *  ci pensa la cascata del database (es. gli step cadono con le sezioni) */
  cancellaPer?: string;
};

type Tabella = {
  chiave: string; // la chiave localStorage
  tabella: string; // la tabella su Supabase
  colonne: Colonne;
  /** ritocchi al record locale PRIMA della traduzione (date da accorciare,
   *  campi vecchi da interpretare…) */
  prima?: (locale: Record_) => Record_;
  figli?: Figlio[];
  /** al download: rimonta il blocco locale dai figli scaricati (righe già
   *  tradotte in forma locale, TUTTE: va filtrato il proprio padre) */
  monta?: (locale: Record_, figli: Record<string, Record_[]>) => Record_;
  /** archivio di GOVERNO: lo scaricano tutti, lo spinge solo la Proprietà
   *  (le regole del database rifiuterebbero comunque: qui si evita il
   *  tentativo e la spia rossa inutile) */
  soloAdmin?: boolean;
  /** archivio RISERVATO a certi ruoli (es. costi → admin+responsabile):
   *  chi non c'è nell'elenco non lo spinge — il database lo rifiuterebbe
   *  comunque e la spia resterebbe rossa per niente (successo con Kristal
   *  e i costi del capo rimasti nella cache del browser, 20/08/2026) */
  soloRuoli?: string[];
  /** archivio PERSONALE (10/10/2026, lo scadenziario di Stefano): lo spinge
   *  solo chi è in questo elenco. A differenza dei ruoli NON è governo: sul
   *  conflitto vale la regola normale (la copia più fresca). */
  soloPersone?: string[];
  /** lo store salva un OGGETTO (impostazioni, progressivi), non un elenco:
   *  qui si spezza in righe {id, …} e si rimonta al contrario */
  oggetto?: boolean;
  /** come si chiama la chiave della tabella, se non è "id"
   *  (impostazioni→chiave, progressivi→registro) */
  pkColonna?: string;
  /**
   * 🪦 QUI NON SI SCRIVONO LAPIDI (24/09/2026).
   *
   * Il registro delle cancellazioni serve alle cose che uno butta apposta
   * e che non devono tornare. Certe tabelle però si svuotano DA SOLE — le
   * notifiche tengono le ultime 200 e le più vecchie cadono dalla coda a
   * ogni nuova — e per la spinta quella caduta è una cancellazione come
   * un'altra. Senza questo interruttore il registro si riempirebbe di una
   * lapide per ogni notifica, per sempre, e senza alcun motivo: se una
   * notifica vecchia tornasse non farebbe male a nessuno.
   */
  senzaLapidi?: boolean;
  /**
   * 🔗 CAMPI CHE PUNTANO A UN'ALTRA TABELLA (11/09/2026).
   *
   * Il database, quando si cancella un prodotto, toglie da sé il
   * collegamento dai progetti che lo usavano («on delete set null»). Il
   * browser però non lo sa: tiene il codice vecchio e lo rispinge su, e il
   * database lo rifiuta — «violates foreign key constraint». La riga resta
   * bloccata per sempre e, siccome si spinge in blocco, si ferma TUTTA la
   * tabella: nessun progetto sale più (successo a Stefano l'11/09/2026).
   *
   * Qui si dichiara il legame, e alla fusione il collegamento morto si
   * toglie anche in locale: si perde il rimando a un prodotto che non
   * esiste più, non il lavoro.
   */
  collegamenti?: { campo: string; a: string }[];
};

const BASE: Colonne = [["id", "id"]];
const FIRMA: Colonne = [
  ["creatoDaId", "creato_da_id"],
  ["creatoDaNome", "creato_da_nome"],
  ["createdAt", "creato_at"],
];

/**
 * ⚠️ IL GIORNO CHE SI VEDE A SCHERMO, NON QUELLO DI GREENWICH (corretto
 * l'08/09/2026, difetto grave segnalato dall'utente).
 *
 * Le colonne `date` del database vogliono "2026-09-08". Prima si tagliavano
 * le prime dieci lettere della data completa — che è scritta in UTC — e un
 * compito messo a mezzanotte dell'8 settembre in Italia vale
 * "2026-09-07T22:00:00Z": tagliato diventava il 7. Ogni spostamento
 * PERDEVA UN GIORNO, e alla ricarica l'impegno tornava dov'era: misurato
 * su sette compiti spostati, sette volte un giorno indietro.
 *
 * Ora il giorno si legge dall'orologio di chi lavora, che è quello che
 * conta: se sullo schermo c'è l'8, nel database va l'8.
 */
const soloData = (v: unknown): unknown => {
  if (typeof v !== "string" || v.length < 10) return v;
  if (v.length === 10) return v; // è già una data secca
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return v.slice(0, 10);
  const due = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;
};

// ── GLI ARCHIVI ─────────────────────────────────────────────────────────
// L'ORDINE CONTA: le aziende prima delle persone che le citano, i
// preventivi prima dei progetti che ne nascono, i progetti prima dei piani
// (e le cancellazioni si fanno al contrario).
const TABELLE: Tabella[] = [
  // ── SPECIALIZZAZIONI (anagrafica, prima del team che le usa) ──────────
  {
    chiave: "crm-specializzazioni",
    tabella: "specializzazioni",
    soloAdmin: true,
    colonne: [...BASE, ["nome", "nome"], ["createdAt", "creato_at"]],
  },

  // ── IL TEAM (governo: lo spinge solo la Proprietà) ────────────────────
  // La pagina «Utenti e Gruppi» è la plancia dell'admin: nome, mail,
  // ruolo, colore e specializzazioni salvati lì arrivano QUI e finiscono
  // nel database — quindi nel pannello Accessi e nell'aggancio del login.
  // La PASSWORD della scheda resta locale e non viaggia mai: quella vera
  // si imposta col reset via mail.
  {
    chiave: "crm-team",
    tabella: "utenti",
    soloAdmin: true,
    colonne: [
      ...BASE,
      ["nome", "nome"],
      ["email", "email"],
      ["ruolo", "ruolo", "operativo"],
      ["accessoTotale", "accesso_totale", false],
      ["colore", "colore"],
      ["createdAt", "creato_at"],
    ],
    figli: [
      {
        tabella: "utente_specializzazioni",
        pk: "utente_id,specializzazione_id",
        cancellaPer: "utente_id",
        estrai: (p) =>
          ((p.capabilities as string[]) ?? []).map((c) => ({
            utenteId: p.id,
            specializzazioneId: c,
          })),
        colonne: [
          ["utenteId", "utente_id"],
          ["specializzazioneId", "specializzazione_id"],
        ],
      },
    ],
    monta: (locale, figli) => {
      const caps = (figli.utente_specializzazioni ?? [])
        .filter((r) => r.utenteId === locale.id)
        .map((r) => String(r.specializzazioneId));
      return caps.length > 0 ? { ...locale, capabilities: caps } : locale;
    },
  },

  // ── I GRUPPI (con membri e voci di menù) ──────────────────────────────
  {
    chiave: "crm-gruppi",
    tabella: "gruppi",
    soloAdmin: true,
    colonne: [
      ...BASE,
      ["nome", "nome"],
      ["padreId", "padre_id"],
      ["livello", "livello"],
      ["createdAt", "creato_at"],
    ],
    figli: [
      {
        tabella: "gruppo_membri",
        pk: "gruppo_id,utente_id",
        cancellaPer: "gruppo_id",
        estrai: (g) =>
          ((g.membri as string[]) ?? []).map((m) => ({
            gruppoId: g.id,
            utenteId: m,
          })),
        colonne: [
          ["gruppoId", "gruppo_id"],
          ["utenteId", "utente_id"],
        ],
      },
      {
        tabella: "gruppo_sezioni",
        pk: "gruppo_id,sezione",
        cancellaPer: "gruppo_id",
        estrai: (g) =>
          ((g.sezioni as string[]) ?? [])
            // solo le sezioni che esistono ANCORA: nei dati vecchi può
            // esserci "produzione" (menù cancellato) e il database la
            // rifiuterebbe in blocco
            .filter((s) =>
              [
                "oggi","calendario","contatti","aziende","prodotti",
                "preventivi","report","assistenza","newsletter","vendite",
                "super-admin",
              ].includes(s),
            )
            .map((s) => ({
              gruppoId: g.id,
              sezione: s,
            })),
        colonne: [
          ["gruppoId", "gruppo_id"],
          ["sezione", "sezione"],
        ],
      },
    ],
    monta: (locale, figli) => {
      const membri = (figli.gruppo_membri ?? [])
        .filter((r) => r.gruppoId === locale.id)
        .map((r) => String(r.utenteId));
      const sezioni = (figli.gruppo_sezioni ?? [])
        .filter((r) => r.gruppoId === locale.id)
        .map((r) => String(r.sezione));
      return {
        ...locale,
        membri,
        ...(sezioni.length > 0 ? { sezioni } : {}),
      };
    },
  },

  // ── IMPOSTAZIONI e NUMERI PROGRESSIVI (oggetti, non elenchi) ─────────
  {
    chiave: "crm-impostazioni",
    tabella: "impostazioni",
    soloAdmin: true,
    oggetto: true,
    pkColonna: "chiave",
    colonne: [
      ["id", "chiave"],
      ["valore", "valore"],
    ],
  },
  {
    chiave: "crm-progressivi",
    tabella: "progressivi",
    oggetto: true,
    pkColonna: "registro",
    colonne: [
      ["id", "registro"],
      ["ultimo", "ultimo", 0],
      ["numeri", "numeri"],
    ],
  },

  // ── CATALOGO SERVIZI (governo: lo spinge solo la Proprietà) ──────────
  // Le sezioni/step del servizio in locale hanno id corti ("avvio") uguali
  // per tutti i servizi: nel database diventano unici col prefisso del
  // codice (SWGSMS1§avvio), e al ritorno il prefisso si toglie.
  {
    chiave: "crm-servizi",
    tabella: "servizi",
    soloAdmin: true,
    colonne: [
      ...BASE,
      ["codice", "codice"],
      ["nome", "nome"],
      ["categoria", "categoria"],
      ["ricorrenza", "ricorrenza", "una_tantum"],
      ["descrizione", "descrizione"],
      ["prezzoNetto", "prezzo_netto"],
      ["prezzoAcquisto", "prezzo_acquisto"],
      ["tempoOverride", "tempo_override"],
      // 24/10/2026: i suoi rinnovi li vedono anche gli operativi (blocco 111)
      ["scadenzaTecnica", "scadenza_tecnica", false],
      ["custom", "custom", false],
      ["ritirato", "ritirato", false],
      ["ritiratoIl", "ritirato_il"],
      ["gruppoId", "gruppo_id"],
      ["ricorrenteMensile", "ricorrente_mensile", false],
      ["campagna", "campagna", false],
      ["piattaforma", "piattaforma"],
      ["giorniPreparazione", "giorni_preparazione"],
      ["giorniOkCliente", "giorni_ok_cliente"],
      ["sottoTask", "sotto_task", []],
      // 24/10/2026: gli step del rinnovo annuale (blocco 113)
      ["stepRinnovo", "step_rinnovo", []],
      ["checklistAvvio", "checklist_avvio", []],
      ["checklistChiusura", "checklist_chiusura", []],
      ["creatoDaId", "creato_da_id"],
      ["creatoDaNome", "creato_da_nome"],
    ],
    figli: [
      {
        tabella: "servizio_sezioni",
        cancellaPer: "servizio_id",
        estrai: (s) =>
          ((s.sezioni as Record_[]) ?? []).map((sez, i) => ({
            id: `${s.id}§${sez.id}`,
            servizioId: s.id,
            nome: sez.nome,
            bloccante: sez.bloccante ?? false,
            ordine: i,
          })),
        colonne: [
          ["id", "id"],
          ["servizioId", "servizio_id"],
          ["nome", "nome"],
          ["bloccante", "bloccante", false],
          ["ordine", "ordine", 0],
        ],
      },
      {
        // cadono per cascata insieme alle sezioni
        tabella: "servizio_step",
        estrai: (s) =>
          ((s.sezioni as Record_[]) ?? []).flatMap((sez) =>
            ((sez.step as string[]) ?? []).map((testo, i) => ({
              id: `${s.id}§${sez.id}§${i}`,
              sezioneId: `${s.id}§${sez.id}`,
              testo,
              ordine: i,
            })),
          ),
        colonne: [
          ["id", "id"],
          ["sezioneId", "sezione_id"],
          ["testo", "testo"],
          ["ordine", "ordine", 0],
        ],
      },
      {
        tabella: "servizio_specializzazioni",
        pk: "servizio_id,specializzazione_id",
        cancellaPer: "servizio_id",
        estrai: (s) =>
          ((s.specializzazioni as string[]) ?? []).map((c) => ({
            servizioId: s.id,
            specializzazioneId: c,
          })),
        colonne: [
          ["servizioId", "servizio_id"],
          ["specializzazioneId", "specializzazione_id"],
        ],
      },
    ],
    monta: (locale, figli) => {
      // via il prefisso: "SWGSMS1§avvio" → "avvio" (e i vecchi id del
      // travaso, "SWGSMS1:avvio", perdono il codice allo stesso modo)
      const nudo = (dbId: string) =>
        dbId.includes("§")
          ? dbId.split("§").slice(1).join("§")
          : dbId.includes(":")
            ? dbId.split(":").slice(1).join(":")
            : dbId;
      const sezioni = (figli.servizio_sezioni ?? [])
        .filter((s) => s.servizioId === locale.id)
        .sort((a, b) => Number(a.ordine ?? 0) - Number(b.ordine ?? 0))
        .map((s) => ({
          id: nudo(String(s.id)),
          nome: s.nome,
          ...(s.bloccante ? { bloccante: true } : {}),
          step: (figli.servizio_step ?? [])
            .filter((x) => x.sezioneId === s.id)
            .sort((a, b) => Number(a.ordine ?? 0) - Number(b.ordine ?? 0))
            .map((x) => String(x.testo)),
        }));
      const spec = (figli.servizio_specializzazioni ?? [])
        .filter((r) => r.servizioId === locale.id)
        .map((r) => String(r.specializzazioneId));
      return {
        ...locale,
        ...(sezioni.length > 0 ? { sezioni } : {}),
        ...(spec.length > 0 ? { specializzazioni: spec } : {}),
        sottoTask: locale.sottoTask ?? [],
      };
    },
  },

  {
    chiave: "crm-contatti",
    tabella: "aziende",
    colonne: [
      ...BASE,
      // 04/12/2026: il timbro del database (vedi TIMBRO_DEL_DATABASE)
      ["aggiornatoAt", "aggiornato_at"],
      ["nome", "nome"],
      ["azienda", "azienda"],
      ["telefono", "telefono"],
      ["email", "email"],
      ["settori", "settori", []],
      ["settore", "settore"],
      ["indirizzo", "indirizzo"],
      ["via", "via"],
      ["citta", "citta"],
      ["provincia", "provincia"],
      ["cap", "cap"],
      ["lat", "lat"],
      ["lng", "lng"],
      ["tipo", "tipo"],
      ["relazione", "relazione"],
      ["stage", "stage"],
      ["quando", "quando"],
      ["note", "note"],
      ["fonte", "fonte"],
      ["temperatura", "temperatura"],
      ["valorePotenziale", "valore_potenziale"],
      ["motivoPerdita", "motivo_perdita"],
      ["tags", "tags", []],
      ["clienteDal", "cliente_dal"],
      ["giorniPreparazione", "giorni_preparazione"],
      ["giorniOkCliente", "giorni_ok_cliente"],
      ["membroDiId", "membro_di_id"],
      ["assegnatiA", "assegnati_a", []],
      // 19/08/2026: monte ore mensile + dati di fatturazione
      ["oreMese", "ore_mese"],
      ["partitaIva", "partita_iva"],
      ["codiceFiscale", "codice_fiscale"],
      ["codiceSdi", "codice_sdi"],
      ["pecFatturazione", "pec_fatturazione"],
      ["sedeVia", "sede_via"],
      ["sedeCap", "sede_cap"],
      ["sedeCitta", "sede_citta"],
      ["sedeProvincia", "sede_provincia"],
      ["sedeNazione", "sede_nazione"],
      ["iban", "iban"],
      ["condizioniPagamento", "condizioni_pagamento"],
      ["ivaDefault", "iva_default"],
      // 21/08/2026: il consenso newsletter della casella aziendale
      ["consensoNewsletter", "consenso_newsletter"],
      ["consensoData", "consenso_data"],
      ["consensoOrigine", "consenso_origine"],
      // 25/11/2026: le aree operative dell azienda (blocco 148)
      ["areeOperative", "aree_operative", []],
      // ~20/08/2026: report automatici + aggancio risorse Meta
      ["reportCanali", "report_canali", []],
      ["metaAdAccount", "meta_ad_account"],
      ["metaPaginaId", "meta_pagina_id"],
      ["metaPaginaNome", "meta_pagina_nome"],
      ["metaInstagram", "meta_instagram"],
      // 26/09/2026: aggancio alle risorse Google (blocco 60)
      ["googleScSito", "google_sc_sito"],
      ["googleAdsCliente", "google_ads_cliente"],
      ["googleAdsNome", "google_ads_nome"],
      ["googleAnalyticsProprieta", "google_analytics_proprieta"],
      ["googleBusinessScheda", "google_business_scheda"],
      // 13/10/2026: la cartella SharePoint collegata (blocco 87)
      ["cartellaSpId", "cartella_sp_id"],
      ["cartellaSpNome", "cartella_sp_nome"],
      ["cartellaSpUrl", "cartella_sp_url"],
      // 13/10/2026: l'azienda unita in un'altra, archiviata (blocco 89)
      ["unitaIn", "unita_in"],
      ["archiviataAt", "archiviata_at"],
      ["fatto", "fatto", false],
      ...FIRMA,
    ],
  },
  {
    chiave: "crm-persone",
    tabella: "contatti",
    colonne: [
      ...BASE,
      // 04/12/2026: il timbro del database (vedi TIMBRO_DEL_DATABASE)
      ["aggiornatoAt", "aggiornato_at"],
      ["nome", "nome"],
      ["aziendaId", "azienda_id"],
      ["aziendaNome", "azienda_nome"],
      ["ruolo", "ruolo"],
      // 10/10/2026: il tipo della persona (blocco 81)
      ["relazione", "relazione"],
      ["telefono", "telefono"],
      ["email", "email"],
      ["note", "note"],
      // 19/08/2026: la ricorrenza commerciale (compleanno…)
      ["ricorrenzaData", "ricorrenza_data"],
      ["ricorrenzaTipo", "ricorrenza_tipo"],
      // 21/08/2026: il consenso newsletter della persona
      ["consensoNewsletter", "consenso_newsletter"],
      ["consensoData", "consenso_data"],
      ["consensoOrigine", "consenso_origine"],
      // 25/08/2026: le aree operative del contatto (id delle aree)
      ["areeOperative", "aree_operative", []],
      // 09/09/2026: il prossimo contatto deciso nel diario
      ["risentireIl", "risentire_il"],
      ["assegnatoA", "assegnato_a"],
      ...FIRMA,
    ],
  },
  // ── LE OPPORTUNITÀ (09/09/2026, blocco 28): contatto × area operativa.
  // Prima delle interazioni: gli step le nominano (opportunita_id).
  {
    chiave: "crm-opportunita",
    tabella: "opportunita",
    colonne: [
      ...BASE,
      ["personaId", "contatto_id"],
      ["personaNome", "contatto_nome"],
      ["aziendaId", "azienda_id"],
      ["aziendaNome", "azienda_nome"],
      ["areaId", "area_id"],
      ["areaNome", "area_nome", "Area"],
      ["stato", "stato", "aperta"],
      // 09/09/2026 (blocco 29): a che punto è
      ["fase", "fase"],
      ["motivoPerdita", "motivo_perdita"],
      ["note", "note"],
      ["preventivoId", "preventivo_id"],
      ["apertaIl", "aperta_il"],
      ["chiusaIl", "chiusa_il"],
      // 08/11/2026 (blocco 126): la lavagna delle trattative
      ["valore", "valore"],
      ["fonte", "fonte"],
      ...FIRMA,
    ],
  },
  // ── IL DIARIO «COSA ABBIAMO FATTO» (09/09/2026, blocco 27) ───────────
  // Una voce può stare su una persona, su un'azienda o su tutte e due.
  // Dal blocco 28 è anche uno STEP: fatto=false → in programma nel
  // calendario vendite, opportunita_id → la sua timeline.
  {
    chiave: "crm-interazioni",
    tabella: "interazioni",
    colonne: [
      ...BASE,
      ["personaId", "contatto_id"],
      ["aziendaId", "azienda_id"],
      ["opportunitaId", "opportunita_id"],
      ["tipo", "tipo"],
      ["testo", "testo"],
      ["data", "data"],
      ["fatto", "fatto", true],
      ["durataMin", "durata_min"],
      ["risentireIl", "risentire_il"],
      ...FIRMA,
    ],
    // le voci di prima chiamavano l'azienda `contattoId`
    prima: (locale) =>
      locale.contattoId && !locale.aziendaId
        ? { ...locale, aziendaId: locale.contattoId }
        : locale,
  },
  {
    chiave: "crm-note",
    tabella: "note",
    colonne: [
      ...BASE,
      ["testo", "testo"],
      ["daId", "da_id"],
      ["daNome", "da_nome"],
      ["aId", "a_id"],
      ["aNome", "a_nome"],
      ["quando", "quando"],
      ["cliente", "cliente"],
      ["letta", "letta", false],
      ["aggiornatoAt", "aggiornato_at"], // il timbro (blocco 56)
      ["createdAt", "creato_at"],
    ],
  },
  {
    chiave: "crm-sconti",
    tabella: "sconti",
    colonne: [
      ...BASE,
      ["nome", "nome"],
      ["percentuale", "percentuale"],
      ["note", "note"],
      ["createdAt", "creato_at"],
    ],
  },
  // ── LE AREE OPERATIVE (25/08/2026): per mirare le newsletter ──────────
  // Anagrafica di GOVERNO (si gestisce da Super Admin): la spinge solo
  // la Proprietà, gli altri la leggono e scelgono.
  {
    chiave: "crm-aree-operative",
    tabella: "aree_operative",
    soloAdmin: true,
    colonne: [
      ...BASE,
      ["nome", "nome"],
      ["createdAt", "creato_at"],
    ],
  },
  // ── GLI ARGOMENTI DEL PIANO EDITORIALE (29/09/2026, blocco 61) ─────────
  // Stessa logica delle aree: si governano da Super Admin, nei piani si
  // sceglie soltanto.
  // ── I MOTIVI DELLE DUPLICHE (01/10/2026, blocco 63) ───────────────────
  {
    chiave: "crm-motivi-duplica",
    tabella: "motivi_duplica",
    soloAdmin: true,
    colonne: [
      ...BASE,
      ["nome", "nome"],
      ["createdAt", "creato_at"],
    ],
  },
  {
    chiave: "crm-argomenti-piano",
    tabella: "argomenti_piano",
    soloAdmin: true,
    colonne: [
      ...BASE,
      ["nome", "nome"],
      // 12/10/2026: i clienti a cui è legato l'argomento (blocco 83)
      ["aziendeIds", "aziende_ids", []],
      ["createdAt", "creato_at"],
    ],
  },
  {
    chiave: "crm-documenti",
    tabella: "documenti",
    colonne: [
      ...BASE,
      ["link", "link"],
      ["nome", "nome"],
      ["descrizione", "descrizione"],
      ["tipo", "contesto_tipo"],
      ["contestoId", "contesto_id"],
      ["aggiuntoDaId", "aggiunto_da_id"],
      ["aggiuntoDaNome", "aggiunto_da_nome"],
      ["createdAt", "creato_at"],
    ],
  },
  // 🪦 IL REGISTRO DELLE CANCELLAZIONI (24/09/2026). Viaggia come tutto il
  // resto, così ogni computer impara quali righe sono morte e smette di
  // rimandarle su. Va PRIMA delle altre nell'elenco: si vuole che scenda
  // presto, prima che qualcuno provi a far risorgere qualcosa.
  {
    chiave: CHIAVE_LAPIDI,
    tabella: "cancellati",
    colonne: [
      ...BASE,
      ["chiave", "chiave"],
      ["rigaId", "riga_id"],
      ["quando", "quando"],
      ["chiId", "chi_id"],
      ["chiNome", "chi_nome"],
    ],
  },
  {
    chiave: "crm-notifiche",
    tabella: "notifiche",
    // si tengono le ultime 200: le vecchie cadono da sole, non le cancella
    // nessuno, e non meritano una lapide
    senzaLapidi: true,
    colonne: [
      ...BASE,
      ["tipo", "tipo"],
      ["testo", "testo"],
      ["daNome", "da_nome"],
      ["perIds", "per_ids", []],
      ["lettoDa", "letto_da", []],
      ["gruppoNome", "gruppo_nome"],
      ["href", "href"],
      ["chiave", "chiave"],
      ["createdAt", "creato_at"],
    ],
  },
  // LA CASSAFORTE DELLE PASSWORD non passa di qui (19/10/2026): è cifrata
  // col PIN d'ufficio e si allinea da sé con cassaforte_cifrata (vedi
  // password-store, blocco 98). La vecchia tabella in chiaro non si usa più.

  // ── PREVENTIVI (prima dei progetti, che li citano) ────────────────────
  {
    chiave: "crm-archivio-preventivi",
    tabella: "preventivi",
    prima: (p) => ({
      ...p,
      // i vecchissimi non avevano lo stato, solo la spunta "bozza"
      stato: p.stato ?? (p.bozza ? "da_finire" : "pronto"),
      // il preventivo non ha un "creato il" suo: vale la sua data
      createdAt: p.createdAt ?? p.data,
    }),
    colonne: [
      ...BASE,
      // 04/12/2026: il timbro del database (vedi TIMBRO_DEL_DATABASE)
      ["aggiornatoAt", "aggiornato_at"],
      ["cliente", "cliente"],
      ["contattoId", "azienda_id"],
      ["destinazione", "destinazione"],
      ["numeroVecchio", "numero_vecchio"],
      ["stato", "stato", "da_finire"],
      // 09/09/2026: perché non è stato accettato (blocco 28)
      ["motivoPerdita", "motivo_perdita"],
      ["scontoPct", "sconto_pct", 0],
      ["scontoId", "sconto_id"],
      ["scadenza", "scadenza"],
      ["durataMesi", "durata_mesi"],
      ["senzaRaggruppamenti", "senza_raggruppamenti", false], // blocco 43
      ["condizioniPagamento", "condizioni_pagamento"], // blocco 44
      // 25/10/2026: la modalità di pagamento scelta dalla tendina (blocco 114)
      ["modalitaId", "modalita_id"],
      // 18/10/2026: gli obiettivi del cliente scelti nel preventivo (blocco 97)
      ["obiettivi", "obiettivi"],
      ["data", "data"],
      ["inviatoAt", "inviato_at"],
      ["modificatoAt", "modificato_at"],
      // 08/10/2026: la scadenza del contratto (blocco 74)
      ["accettatoAt", "accettato_at"],
      // 24/10/2026: la cartella su SharePoint è già pronta (blocco 106)
      ["archiviatoAt", "archiviato_at"],
      ["rinnovi", "rinnovi"],
      // 24/10/2026: «nessuna disdetta» confermato dalla Proprietà (blocco 112)
      ["confermaRinnovo", "conferma_rinnovo"],
      // il contratto scritto, il rinnovo automatico, la disdetta (blocco 75)
      ["contrattoInizio", "contratto_inizio"],
      ["contrattoFine", "contratto_fine"],
      ["rinnovoAutoMesi", "rinnovo_auto_mesi"],
      // 16/10/2026: i giri in più decisi a parte (blocco 91)
      ["giriExtra", "giri_extra"],
      ["disdettaAt", "disdetta_at"],
      // 05/11/2026: fino a quando si lavora dopo la disdetta (blocco 120)
      ["fineLavori", "fine_lavori"],
      // 05/11/2026: gli step si controllano prima della sveglia (blocco 121)
      ["stepDaVerificare", "step_da_verificare"],
      ["produzioneAt", "produzione_at"],
      ["produzioneDaNome", "produzione_da_nome"],
      // 10/11/2026: gli step tolti per questo cliente, per prodotto (blocco 127)
      ["stepEsclusi", "step_esclusi"],
      // 20/11/2026: le note degli step per questo cliente (blocco 141)
      ["noteStep", "note_step"],
      // 04/12/2026: il preventivo o alcune voci sospesi (blocco 156)
      ["sospensioni", "sospensioni"],
      ...FIRMA,
    ],
    figli: [
      {
        tabella: "preventivo_righe",
        pk: "preventivo_id,ordine",
        cancellaPer: "preventivo_id",
        estrai: (p) =>
          ((p.righe as Record_[]) ?? []).map((r, i) => ({
            ...r,
            preventivoId: p.id,
            ordine: i,
          })),
        colonne: [
          ["preventivoId", "preventivo_id"],
          // 17/10/2026: il codice fisso della voce (blocco 95)
          ["id", "id"],
          ["codice", "codice"],
          ["ordine", "ordine", 0],
          ["nome", "nome"],
          ["ricorrenza", "ricorrenza", "una_tantum"],
          ["prezzoNetto", "prezzo_netto"],
          ["quantita", "quantita", 1],
          ["descrizione", "descrizione"],
          ["codiceRiferimento", "codice_riferimento"], // blocco 41
          // 06/11/2026: la scadenza della voce (blocco 124)
          ["scadenza", "scadenza"],
          ["iva", "iva"],
          ["scadenza", "scadenza"],
          ["scontoId", "sconto_id"],
          ["scontoPct", "sconto_pct"],
          // 24/10/2026: il periodo della voce corretto a mano (blocco 109)
          ["periodo", "periodo"],
        ],
      },
    ],
    monta: (locale, figli) => ({
      ...locale,
      righe: (figli.preventivo_righe ?? [])
        .filter((r) => r.preventivoId === locale.id)
        .sort((a, b) => Number(a.ordine ?? 0) - Number(b.ordine ?? 0))
        .map(({ preventivoId: _p, ordine: _o, ...resto }) => resto),
    }),
  },

  // ── PROGETTI (il cuore: sezioni e step della sveglia) ─────────────────
  {
    chiave: "crm-lavori",
    tabella: "progetti",
    collegamenti: [
      { campo: "servizioCodice", a: "servizi" },
      { campo: "preventivoId", a: "preventivi" },
      { campo: "clienteId", a: "aziende" },
      { campo: "gruppoId", a: "gruppi" },
    ],
    prima: (l) => ({ ...l, clienteNome: l.cliente }),
    colonne: [
      ...BASE,
      // 04/12/2026: il timbro del database (vedi TIMBRO_DEL_DATABASE)
      ["aggiornatoAt", "aggiornato_at"],
      ["titolo", "titolo"],
      ["clienteId", "azienda_id"],
      ["clienteNome", "cliente_nome"],
      ["capability", "capability", "marketing"],
      ["priorita", "priorita"],
      ["scadenza", "scadenza"],
      ["link", "link"],
      ["note", "note"],
      ["stato", "stato", "da_fare"],
      // 24/10/2026: da quando si aspetta il cliente (blocco 110)
      ["attesaDal", "attesa_dal"],
      ["gruppoId", "gruppo_id"],
      ["gruppoNome", "gruppo_nome"],
      ["specializzazioni", "specializzazioni", []],
      ["assegnatiA", "assegnati_a", []],
      ["assegnatiNomi", "assegnati_nomi", []],
      ["preventivoId", "preventivo_id"],
      ["servizioCodice", "servizio_codice"],
      ["quantita", "quantita"],
      ["numeroPezzo", "numero_pezzo"],
      // 17/10/2026: la voce del preventivo da cui nasce (blocco 95)
      ["rigaId", "riga_id"],
      ["pezziTotali", "pezzi_totali"],
      ["oreBudget", "ore_budget"],
      ["completatoAt", "completato_at"],
      ["mese", "mese"],
      ["numeroGiro", "numero_giro"],
      ["giriTotali", "giri_totali"],
      // 24/10/2026: il lavoro di rinnovo di una voce annuale (blocco 113)
      ["rinnovoDel", "rinnovo_del"],
      // 06/11/2026: la data della voce già portata sul progetto (blocco 124)
      ["dataDaVoce", "data_da_voce"],
      // 24/08/2026: la catena delle campagne (una si sblocca dopo l'altra)
      ["sbloccaDopoId", "sblocca_dopo_id"],
      ["apreIl", "apre_il"],
      // 09/09/2026 (blocco 30): la domanda sull'avvio è già stata fatta
      ["avvioDeciso", "avvio_deciso", false],
      // 19/08/2026: i numeri della campagna del mese (oggetto jsonb intero)
      ["campagna", "campagna"],
      ["fatto", "fatto", false],
      ...FIRMA,
    ],
    figli: [
      {
        // cancellando le sezioni, gli step cadono per cascata
        tabella: "progetto_sezioni",
        cancellaPer: "progetto_id",
        estrai: (l) =>
          ((l.sezioni as Record_[]) ?? []).map((s, i) => ({
            id: s.id,
            progettoId: l.id,
            nome: s.nome,
            bloccante: s.bloccante ?? false,
            ordine: i,
          })),
        colonne: [
          ["id", "id"],
          ["progettoId", "progetto_id"],
          ["nome", "nome"],
          ["bloccante", "bloccante", false],
          ["ordine", "ordine", 0],
        ],
      },
      {
        tabella: "progetto_step",
        estrai: (l) =>
          ((l.sezioni as Record_[]) ?? []).flatMap((s) =>
            ((s.step as Record_[]) ?? []).map((x, i) => ({
              ...x,
              sezioneId: s.id,
              ordine: i,
            })),
          ),
        colonne: [
          ["id", "id"],
          ["sezioneId", "sezione_id"],
          ["testo", "testo"],
          ["ordine", "ordine", 0],
          ["fatto", "fatto", false],
          ["fattoAt", "fatto_at"],
          ["minuti", "minuti"],
          ["quando", "quando"],
          ["assegnatoA", "assegnato_a"],
          ["assegnatoNome", "assegnato_nome"],
          ["fattoDaId", "fatto_da_id"],
          ["fattoDaNome", "fatto_da_nome"],
          ["rigaPianoId", "riga_piano_id"],
          // 27/08/2026: il perché di uno step nato duplicando (blocco 21)
          ["motivo", "motivo"],
          // 09/09/2026: saltato perché fatto il primo mese (blocco 30)
          ["saltato", "saltato", false],
          // 10/11/2026: non previsto per questo cliente (blocco 127)
          ["nonPrevisto", "non_previsto", false],
          // 01/10/2026: il legame delle copie (blocco 63)
          ["duplicatoDa", "duplicato_da"],
          ["rigaPianoOrigine", "riga_piano_origine"],
          ["motivoTipo", "motivo_tipo"],
          // 09/10/2026: le note degli operatori sullo step (blocco 79)
          ["note", "note"],
          // 19/10/2026: chi lo vede anche nel suo calendario (blocco 99)
          ["ancheA", "anche_a", []],
          ["ancheNomi", "anche_nomi", []],
        ],
      },
    ],
    monta: (locale, figli) => {
      const { clienteNome: _c, ...resto } = locale;
      return {
        ...resto,
        cliente: locale.clienteNome,
        sezioni: (figli.progetto_sezioni ?? [])
          .filter((s) => s.progettoId === locale.id)
          .sort((a, b) => Number(a.ordine ?? 0) - Number(b.ordine ?? 0))
          .map((s) => ({
            id: s.id,
            nome: s.nome,
            ...(s.bloccante ? { bloccante: true } : {}),
            step: (figli.progetto_step ?? [])
              .filter((x) => x.sezioneId === s.id)
              .sort((a, b) => Number(a.ordine ?? 0) - Number(b.ordine ?? 0))
              .map(({ sezioneId: _s, ordine: _o, ...st }) => st),
          })),
      };
    },
  },

  // ── PIANI MENSILI (dopo i progetti: ogni piano appartiene a un giro) ──
  {
    chiave: "crm-piani",
    tabella: "piani",
    collegamenti: [{ campo: "servizioCodice", a: "servizi" }],
    colonne: [
      ...BASE,
      // 04/12/2026: il timbro del database (vedi TIMBRO_DEL_DATABASE)
      ["aggiornatoAt", "aggiornato_at"],
      ["lavoroId", "progetto_id"],
      ["clienteId", "azienda_id"],
      ["clienteNome", "cliente_nome"],
      ["servizioCodice", "servizio_codice"],
      ["servizioNome", "servizio_nome"],
      ["mese", "mese"],
      ["stato", "stato", "bozza"],
      ["obiettivo", "obiettivo"],
      // 27/08/2026: la campagna fatta su un portale esterno (blocco 21)
      ["linkCampagna", "link_campagna"],
      // 01/10/2026: le impostazioni della campagna pubblicitaria (blocco 64)
      ["campagna", "campagna"],
      ["noteCliente", "note_cliente"],
      // 24/08/2026: il link univoco del cliente e la sua firma online
      ["tokenCliente", "token_cliente"],
      ["firmaCliente", "firma_cliente"],
      ["inviatoAt", "inviato_at"],
      // 05/11/2026: «Copia link cliente» si segna (blocco 122)
      ["linkCopiatoAt", "link_copiato_at"],
      ["linkCopiatoDaNome", "link_copiato_da_nome"],
      ["rispostaAt", "risposta_at"],
      ["approvatoAt", "approvato_at"],
      ["giriDiModifiche", "giri_di_modifiche", 0],
      // 21/10/2026: l'ordine delle righe scelto a mano (blocco 104)
      ["ordineManuale", "ordine_manuale", false],
      ["creatoAt", "creato_at"],
      ["creatoDaId", "creato_da_id"],
      ["creatoDaNome", "creato_da_nome"],
    ],
    figli: [
      {
        tabella: "piano_righe",
        cancellaPer: "piano_id",
        estrai: (p) =>
          ((p.righe as Record_[]) ?? []).map((r, i) => ({
            ...r,
            pianoId: p.id,
            ordine: i,
          })),
        colonne: [
          ["id", "id"],
          ["pianoId", "piano_id"],
          ["ordine", "ordine", 0],
          ["data", "data"],
          // 01/10/2026: la fine del periodo di un annuncio (blocco 64)
          ["dataFine", "data_fine"],
          ["argomento", "argomento"],
          ["contenuto", "contenuto"],
          ["varianti", "varianti"],
          ["linkMedia", "link_media"],
          ["nomeMedia", "nome_media"],
          // 25/08/2026: più immagini per riga (caroselli) — elenco jsonb
          ["media", "media"],
          ["hashtag", "hashtag"],
          ["tipologia", "tipologia"],
          ["canali", "canali", []],
          ["url", "url"],
          ["note", "note"],
          ["stato", "stato", "da_approvare"],
          ["approvataDalCliente", "approvata_dal_cliente"],
          ["noteCliente", "note_cliente"],
          ["programmatoAt", "programmato_at"],
          ["pubblicatoAt", "pubblicato_at"],
          ["fattoDaId", "fatto_da_id"],
          ["fattoDaNome", "fatto_da_nome"],
        ],
      },
    ],
    monta: (locale, figli) => ({
      ...locale,
      righe: (figli.piano_righe ?? [])
        .filter((r) => r.pianoId === locale.id)
        .sort((a, b) => Number(a.ordine ?? 0) - Number(b.ordine ?? 0))
        .map(({ pianoId: _p, ordine: _o, ...resto }) => resto),
    }),
  },

  // ── COSTI ESTERNI (19/08/2026: dopo aziende e progetti, che cita) ─────
  // Fatture fornitori, varie e budget campagne attribuiti a un'azienda: le
  // regole del database li fanno vedere e scrivere SOLO a Proprietà e
  // Amministrazione — per gli altri la tabella semplicemente non risponde.
  // ── LO SCADENZIARIO DI STEFANO (10/10/2026, blocco 80) ────────────────
  // Le regole del database lo lasciano leggere e scrivere solo a lui: per
  // gli altri le tabelle non rispondono e qui non si spinge niente.
  {
    chiave: "crm-scad-attivita",
    tabella: "scadenze_attivita",
    soloPersone: ["ad042d22-211b-441a-830a-eeb24688daf0"],
    colonne: [
      ...BASE,
      ["titolo", "titolo"],
      ["area", "area", "Altro"],
      ["frequenza", "frequenza", "una_tantum"],
      ["giorno", "giorno"],
      ["giornoSettimana", "giorno_settimana"],
      ["nth", "nth"],
      ["mesi", "mesi", []],
      ["data", "data"],
      ["responsabileId", "responsabile_id"],
      ["responsabileNome", "responsabile_nome"],
      ["collegatoTipo", "collegato_tipo"],
      ["collegatoId", "collegato_id"],
      ["collegatoNome", "collegato_nome"],
      ["aziendaId", "azienda_id"],
      ["aziendaNome", "azienda_nome"],
      ["controparte", "controparte"],
      ["importo", "importo"],
      ["provaRichiesta", "prova_richiesta", false],
      ["note", "note"],
      ["attiva", "attiva", true],
      ["dal", "dal"],
      ["aggiornatoAt", "aggiornato_at"],
      ...FIRMA,
    ],
  },
  {
    chiave: "crm-scad-esecuzioni",
    tabella: "scadenze_esecuzioni",
    soloPersone: ["ad042d22-211b-441a-830a-eeb24688daf0"],
    colonne: [
      ...BASE,
      ["attivitaId", "attivita_id"],
      ["titolo", "titolo"],
      ["area", "area"],
      ["periodo", "periodo"],
      ["scadenza", "scadenza"],
      ["stato", "stato", "fatto"],
      ["fattoIl", "fatto_il"],
      ["fattoDaId", "fatto_da_id"],
      ["fattoDaNome", "fatto_da_nome"],
      ["riferimento", "riferimento"],
      ["importo", "importo"],
      ["nota", "nota"],
    ],
  },

  {
    chiave: "crm-costi",
    tabella: "costi",
    // sono soldi: li spinge (e li vede) solo Proprietà/Amministrazione
    soloRuoli: ["admin", "responsabile"],
    colonne: [
      ...BASE,
      ["aziendaId", "azienda_id"],
      ["aziendaNome", "azienda_nome"],
      ["data", "data"],
      ["importo", "importo", 0],
      ["descrizione", "descrizione"],
      ["tipo", "tipo", "varie"],
      ["progettoId", "progetto_id"],
      // 25/10/2026: la commessa e la sua voce (blocco 115)
      ["preventivoId", "preventivo_id"],
      ["rigaId", "riga_id"],
      ["ogniMese", "ogni_mese", false], // blocco 116
      // 07/11/2026 (blocco 125): chi, fattura, ore × tariffa, pagamento al fornitore
      ["fornitore", "fornitore"],
      ["fattura", "fattura"],
      ["ore", "ore"],
      ["tariffa", "tariffa"],
      ["pagareEntro", "pagare_entro"],
      ["pagatoIl", "pagato_il"],
      // 14/11/2026 (blocco 132): il costo scritto dal CRM per un ordine al fornitore
      ["ordineId", "ordine_id"],
      ...FIRMA,
    ],
  },

  // ── LA LIBRERIA DEGLI OBIETTIVI (18/10/2026, blocco 97): la leggono
  // tutti (chi fa i preventivi), la cambia solo la Proprietà.
  {
    chiave: "crm-obiettivi-libreria",
    tabella: "obiettivi_libreria",
    soloAdmin: true,
    colonne: [
      ...BASE,
      ["nome", "nome"],
      ["descrizione", "descrizione"],
      ["indicatore", "indicatore"],
      ["fonte", "fonte"],
      ["daModulo", "da_modulo", false],
      ["ordine", "ordine", 0],
      ["servizi", "servizi", []],
      ["ritirato", "ritirato", false],
      ["aggiornatoAt", "aggiornato_at"],
      ...FIRMA,
    ],
  },

  // ── L'ECONOMIA DEI LAVORI (17/10/2026, blocco 96): costo orario per
  // persona e incassi voce per voce. Sono soldi: solo la Proprietà.
  {
    chiave: "crm-costi-orari",
    tabella: "costi_orari",
    soloRuoli: ["admin"],
    colonne: [
      ...BASE,
      ["personaNome", "persona_nome"],
      ["costoOrario", "costo_orario", 35],
      ["aggiornatoAt", "aggiornato_at"],
      ...FIRMA,
    ],
  },
  {
    chiave: "crm-incassi",
    tabella: "incassi",
    soloRuoli: ["admin"],
    colonne: [
      ...BASE,
      ["preventivoId", "preventivo_id"],
      ["rigaId", "riga_id"],
      ["periodo", "periodo"],
      ["importoDovuto", "importo_dovuto"],
      ["importoPagato", "importo_pagato"],
      ["pagatoIl", "pagato_il"],
      ["nota", "nota"],
      ["aggiornatoAt", "aggiornato_at"],
      ...FIRMA,
    ],
  },
  // ── IL CONTO DEL CLIENTE (07/11/2026, blocco 125): gli incassi come
  // arrivano (un bonifico, una fattura), distribuiti dal CRM sulle voci.
  // Solo la Proprietà, come gli incassi.
  {
    chiave: "crm-movimenti",
    tabella: "movimenti",
    soloRuoli: ["admin"],
    colonne: [
      ...BASE,
      ["aziendaId", "azienda_id"],
      ["data", "data"],
      ["importo", "importo"],
      ["fattura", "fattura"],
      ["metodo", "metodo"],
      ["nota", "nota"],
      ["assegnazioni", "assegnazioni", []],
      ["aggiornatoAt", "aggiornato_at"],
      ...FIRMA,
    ],
  },
  // ── IL RENDICONTO «COME L'EXCEL» (05/12/2026, blocco 162): per cliente e
  // mese le ore corrette, il pagato, i costi e le varie scritti a mano, le
  // scelte sugli ordini fornitori e i numeri importati dall'Excel.
  // Solo la Proprietà.
  {
    chiave: "crm-rendiconto",
    tabella: "rendiconto_mesi",
    soloRuoli: ["admin"],
    colonne: [
      ...BASE,
      ["aziendaId", "azienda_id"],
      ["aziendaNome", "azienda_nome"],
      ["mese", "mese"],
      ["ore", "ore"],
      ["pagato", "pagato"],
      ["costi", "costi", []],
      ["varie", "varie", []],
      ["ordini", "ordini", {}],
      ["origine", "origine"],
      ["nota", "nota"],
      ["aggiornatoAt", "aggiornato_at"],
      ...FIRMA,
    ],
  },
  // ── GLI ORDINI AI FORNITORI (14/11/2026, blocco 132): le richieste
  // d'ordine «FSW» con le loro voci. Sono soldi: solo la Proprietà.
  {
    chiave: "crm-ordini-fornitori",
    tabella: "ordini_fornitori",
    soloRuoli: ["admin"],
    colonne: [
      ...BASE,
      ["numero", "numero"],
      ["data", "data"],
      ["fornitoreId", "fornitore_id"],
      ["fornitoreNome", "fornitore_nome"],
      ["aziendaId", "azienda_id"],
      ["aziendaNome", "azienda_nome"],
      ["preventivoId", "preventivo_id"],
      ["rigaId", "riga_id"],
      // blocco 138: più voci del preventivo, rate o mensilità e da quando
      ["rigaIds", "riga_ids", []],
      ["voci", "righe", []],
      ["iva", "iva", 22],
      ["pagamento", "pagamento", "unatantum"],
      ["rate", "rate"],
      ["pagamentoDal", "pagamento_dal"],
      // blocco 139: le rate su misura (% + quando + metodo)
      ["pianoRate", "piano_rate", []],
      ["note", "note"],
      ["proFast", "profast", true],
      // blocco 134: la richiesta d'offerta (prezzi proposti o in bianco, entro quando)
      ["rdoConPrezzi", "rdo_con_prezzi", false],
      ["offertaEntro", "offerta_entro"],
      ["stato", "stato", "bozza"],
      ["consegnatoIl", "consegnato_il"],
      ["aggiornatoAt", "aggiornato_at"],
      ...FIRMA,
    ],
  },
  // ── LA SITUAZIONE DEL CLIENTE (16/11/2026, blocco 135): numeri dei
  // canali, analisi e verifiche, una riga per cliente.
  {
    chiave: "crm-situazioni",
    tabella: "situazioni_clienti",
    colonne: [
      ...BASE,
      ["aziendaId", "azienda_id"],
      ["aziendaNome", "azienda_nome"],
      ["dati", "dati", {}],
      ["analisi", "analisi", {}],
      ["verifiche", "verifiche", {}],
      ["aggiornatoAt", "aggiornato_at"],
      ...FIRMA,
    ],
  },
  // ── IL REPORT MENSILE DEL CLIENTE (28/11/2026, blocco 152): un report
  // per cliente e mese (attività, numeri, trend, consiglio) e la libreria
  // dei testi (attività standard e consigli degli esperti).
  {
    chiave: "crm-report-mensili",
    tabella: "report_mensili",
    colonne: [
      ...BASE,
      ["aziendaId", "azienda_id"],
      ["aziendaNome", "azienda_nome"],
      ["mese", "mese"],
      ["stato", "stato", "bozza"],
      ["dati", "dati", {}],
      ["inviatoDaNome", "inviato_da_nome"],
      ["inviatoAt", "inviato_at"],
      ["approvatoDaNome", "approvato_da_nome"],
      ["approvatoAt", "approvato_at"],
      ["pdfNome", "pdf_nome"],
      ["pdfUrl", "pdf_url"],
      ["aggiornatoAt", "aggiornato_at"],
      ...FIRMA,
    ],
  },
  {
    chiave: "crm-report-testi",
    tabella: "report_testi",
    colonne: [
      ...BASE,
      ["tipo", "tipo"],
      ["titolo", "titolo"],
      ["testo", "testo"],
      ["prefissi", "prefissi"],
      ["evidenza", "evidenza"],
      ["chiusura", "chiusura"],
      ["ordine", "ordine", 0],
      ["ritirato", "ritirato", false],
      ["aggiornatoAt", "aggiornato_at"],
      ...FIRMA,
    ],
  },
  // Il modello dell'ordine: testi fissi del PDF e timbro con la firma.
  // Un oggetto {chiave: testo}, come le impostazioni, ma solo la Proprietà
  // lo scarica (la firma non deve girare per tutti i browser).
  {
    chiave: "crm-ordini-modello",
    tabella: "ordini_modello",
    soloRuoli: ["admin"],
    oggetto: true,
    pkColonna: "chiave",
    colonne: [
      ["id", "chiave"],
      ["valore", "valore"],
    ],
  },

  // ── REPORT E WIDGET (19/08/2026: le definizioni salvate) ──────────────
  // Le regole del database decidono chi vede cosa: i propri, i condivisi,
  // l'amministratore tutti. Il widget cita il report (cascata sul delete).
  {
    chiave: "crm-report",
    tabella: "report",
    colonne: [
      ...BASE,
      ["nome", "nome"],
      ["tipologia", "tipologia"],
      ["fonte", "fonte"],
      ["filtri", "filtri", []],
      ["raggruppa", "raggruppa"],
      ["metrica", "metrica"],
      ["campoSomma", "campo_somma"],
      ["colonne", "colonne", []],
      ["forme", "forme", ["tabella"]],
      ["tipoGrafico", "tipo_grafico"],
      // 05/11/2026: le note di progetti e step nel report (blocco 122)
      ["note", "mostra_note"],
      ["agenda", "con_agenda", false],
      // 06/11/2026: il secondo raggruppamento (blocco 123)
      ["raggruppa2", "raggruppa2"],
      ["condivisoCon", "condiviso_con", []],
      ["proprietario", "proprietario"],
      ["createdAt", "creato_at"],
    ],
  },
  {
    chiave: "crm-widget",
    tabella: "widget",
    colonne: [
      ...BASE,
      ["nome", "nome"],
      ["reportId", "report_id"],
      ["forma", "forma", "tabella"],
      ["ordine", "ordine", 0],
      ["proprietario", "proprietario"],
      ["createdAt", "creato_at"],
    ],
  },

  // ── LE NEWSLETTER DI SCALAWEB (21/08/2026) ────────────────────────────
  // La campagna è il padre, i destinatari fotografati sono il figlio
  // (stessa strategia dei membri dei gruppi: si cancellano e riscrivono).
  {
    chiave: "crm-newsletter",
    tabella: "newsletter_campagne",
    colonne: [
      ...BASE,
      ["nome", "nome"],
      ["tipologia", "tipologia"],
      ["oggetto", "oggetto"],
      ["mittenteNome", "mittente_nome"],
      ["mittenteEmail", "mittente_email"],
      ["modelloId", "modello_id"],
      ["modelloNome", "modello_nome"],
      ["stato", "stato", "bozza"],
      ["brevoCampagnaId", "brevo_campagna_id"],
      ["brevoListaId", "brevo_lista_id"],
      ["inviataAt", "inviata_at"],
      ["risultati", "risultati"],
      ...FIRMA,
    ],
    figli: [
      {
        tabella: "newsletter_destinatari",
        pk: "campagna_id,email",
        cancellaPer: "campagna_id",
        estrai: (c) =>
          ((c.destinatari as Record_[]) ?? []).map((d) => ({
            campagnaId: c.id,
            email: d.email,
            nome: d.nome,
            fonte: d.fonte ?? "contatto",
            refId: d.refId,
          })),
        colonne: [
          ["campagnaId", "campagna_id"],
          ["email", "email"],
          ["nome", "nome"],
          ["fonte", "fonte", "contatto"],
          ["refId", "ref_id"],
        ],
      },
    ],
    monta: (locale, figli) => ({
      ...locale,
      destinatari: (figli.newsletter_destinatari ?? [])
        .filter((d) => d.campagnaId === locale.id)
        .map((d) => ({
          email: String(d.email ?? ""),
          nome: d.nome ? String(d.nome) : undefined,
          fonte: d.fonte === "azienda" ? "azienda" : "contatto",
          refId: d.refId ? String(d.refId) : undefined,
        })),
    }),
  },

  // ── CONTRATTI (dopo i preventivi, che citano) ─────────────────────────
  {
    chiave: "crm-contratti",
    tabella: "contratti",
    prima: (c) => ({
      ...c,
      dataInizio: soloData(c.dataInizio),
      dataScadenza: soloData(c.dataScadenza),
    }),
    colonne: [
      ...BASE,
      // 04/12/2026: il timbro del database (vedi TIMBRO_DEL_DATABASE)
      ["aggiornatoAt", "aggiornato_at"],
      ["contattoId", "azienda_id"],
      ["clienteNome", "cliente_nome"],
      ["preventivoId", "preventivo_id"],
      ["oggetto", "oggetto"],
      ["scontoPct", "sconto_pct", 0],
      ["dataInizio", "data_inizio"],
      ["durataMesi", "durata_mesi"],
      ["dataScadenza", "data_scadenza"],
      ["rinnovoAutomatico", "rinnovo_automatico", false],
      ["stato", "stato", "attivo"],
      ["note", "note"],
      ["createdAt", "creato_at"],
    ],
    figli: [
      {
        tabella: "contratto_righe",
        pk: "contratto_id,ordine",
        cancellaPer: "contratto_id",
        estrai: (c) =>
          ((c.righe as Record_[]) ?? []).map((r, i) => ({
            ...r,
            contrattoId: c.id,
            ordine: i,
          })),
        colonne: [
          ["contrattoId", "contratto_id"],
          ["codice", "codice"],
          ["codiceRiferimento", "codice_riferimento"], // blocco 41
          ["ordine", "ordine", 0],
          ["nome", "nome"],
          ["ricorrenza", "ricorrenza", "una_tantum"],
          ["prezzoNetto", "prezzo_netto"],
          ["quantita", "quantita", 1],
          ["descrizione", "descrizione"],
          ["iva", "iva"],
          ["scadenza", "scadenza"],
          ["scontoId", "sconto_id"],
          ["scontoPct", "sconto_pct"],
        ],
      },
    ],
    monta: (locale, figli) => ({
      ...locale,
      righe: (figli.contratto_righe ?? [])
        .filter((r) => r.contrattoId === locale.id)
        .sort((a, b) => Number(a.ordine ?? 0) - Number(b.ordine ?? 0))
        .map(({ contrattoId: _c, ordine: _o, ...resto }) => resto),
    }),
  },

  // ── EVENTI DEL CALENDARIO ─────────────────────────────────────────────
  {
    chiave: "crm-eventi",
    tabella: "eventi",
    prima: (e) => ({
      ...e,
      aziendaId: e.aziendaId ?? e.contattoId,
      aziendaNome: e.aziendaNome ?? e.contattoNome,
    }),
    colonne: [
      ...BASE,
      ["titolo", "titolo"],
      ["quando", "quando"],
      ["minuti", "minuti"], // quanto dura (blocco 52)
      ["aggiornatoAt", "aggiornato_at"], // il timbro (blocco 56)
      ["collegatoTipo", "collegato_tipo"],
      ["collegatoId", "collegato_id"],
      ["collegatoNome", "collegato_nome"],
      ["aziendaId", "azienda_id"],
      ["aziendaNome", "azienda_nome"],
      ["note", "note"],
      ["fatto", "fatto", false],
      ["serieId", "serie_id"],
      ["serieCadenza", "serie_cadenza"],
      ["serieSenzaFine", "serie_senza_fine", false],
      ...FIRMA,
    ],
    figli: [
      {
        tabella: "evento_partecipanti",
        pk: "evento_id,utente_id",
        cancellaPer: "evento_id",
        estrai: (e) =>
          ((e.personaIds as string[]) ?? []).map((id) => ({
            eventoId: e.id,
            utenteId: id,
            // 12/10/2026: le ore di ciascuno (blocco 84)
            minuti: (e.minutiPersone as Record<string, number> | undefined)?.[id],
          })),
        colonne: [
          ["eventoId", "evento_id"],
          ["utenteId", "utente_id"],
          ["minuti", "minuti"],
        ],
      },
    ],
    monta: (locale, figli) => {
      const righe = (figli.evento_partecipanti ?? []).filter(
        (r) => r.eventoId === locale.id,
      );
      const ids = righe.map((r) => r.utenteId);
      const minuti = Object.fromEntries(
        righe
          .filter((r) => typeof r.minuti === "number")
          .map((r) => [String(r.utenteId), Number(r.minuti)]),
      );
      return ids.length > 0
        ? {
            ...locale,
            personaIds: ids,
            ...(Object.keys(minuti).length ? { minutiPersone: minuti } : {}),
          }
        : locale;
    },
  },

  // ── IL TIMER DEGLI STEP E I TEMPI DI LAVORO (12/10/2026, blocco 85) ──
  {
    chiave: "crm-step-timer",
    tabella: "step_timer",
    colonne: [
      ...BASE,
      ["stepId", "step_id"],
      ["lavoroId", "progetto_id"],
      ["personaId", "persona_id"],
      ["personaNome", "persona_nome"],
      ["accumulatoSec", "accumulato_sec", 0],
      ["avviatoAt", "avviato_at"],
      ["createdAt", "creato_at"],
      ["aggiornatoAt", "aggiornato_at"],
    ],
  },
  {
    chiave: "crm-step-tempi",
    tabella: "step_tempi",
    colonne: [
      ...BASE,
      ["stepId", "step_id"],
      ["lavoroId", "progetto_id"],
      ["personaId", "persona_id"],
      ["personaNome", "persona_nome"],
      ["minuti", "minuti", 0],
      ["giorno", "giorno"],
      ["origine", "origine", "timer"],
      ...FIRMA,
    ],
  },
  // ── LE REVISIONI DELLA COMMESSA (24/10/2026, blocco 107): una riga per
  // fotografia o revisione, mai riscritta da due browser ──
  {
    chiave: "crm-revisioni",
    tabella: "preventivo_revisioni",
    colonne: [
      ...BASE,
      // 04/12/2026: il timbro del database (vedi TIMBRO_DEL_DATABASE)
      ["aggiornatoAt", "aggiornato_at"],
      ["preventivoId", "preventivo_id"],
      ["numero", "numero", 0],
      ["tipo", "tipo", "revisione"],
      ["motivoTipo", "motivo_tipo"],
      ["motivo", "motivo"],
      ["stato", "stato", "valida"],
      ["voci", "voci", []],
      ["durataMesi", "durata_mesi"],
      ["scontoPct", "sconto_pct"],
      ["differenze", "differenze"],
      ["decisoDaId", "deciso_da_id"],
      ["decisoDaNome", "deciso_da_nome"],
      ["decisoAt", "deciso_at"],
      // 24/10/2026: la modifica in attesa di conferma (blocco 108)
      ["proposta", "proposta"],
      ...FIRMA,
    ],
  },
  // ── LE MODALITÀ DI PAGAMENTO (25/10/2026, blocco 114): le leggono tutti
  // (la tendina del preventivo), le scrive solo la Proprietà ──
  {
    chiave: "crm-modalita-pagamento",
    tabella: "modalita_pagamento",
    soloAdmin: true,
    colonne: [
      ...BASE,
      ["nome", "nome"],
      ["rate", "rate", []],
      ["metodoCanoni", "metodo_canoni"],
      // 27/10/2026: come si paga ogni tipo di canone (blocco 117)
      ["canoni", "canoni"],
      ["nota", "nota"],
      ["standard", "standard", false],
      ["clienteId", "cliente_id"],
      ["attiva", "attiva", true],
      ...FIRMA,
    ],
  },
  // ── IL DIARIO DELLE NOTE (13/10/2026, blocco 86): una riga per nota ──
  {
    chiave: "crm-note-diario",
    tabella: "note_diario",
    colonne: [
      ...BASE,
      ["tipo", "tipo"],
      ["riferimentoId", "riferimento_id"],
      ["testo", "testo"],
      ...FIRMA,
    ],
  },
  // ── COMPITI (con le check-list doppie) ────────────────────────────────
  {
    chiave: "crm-modifiche",
    tabella: "modifiche",
    colonne: [
      ...BASE,
      ["tipo", "tipo"],
      ["riferimentoId", "riferimento_id"],
      ["lavoroId", "lavoro_id"],
      ["titolo", "titolo"],
      ["cliente", "cliente"],
      ["cosa", "cosa"],
      ["da", "da"],
      ["a", "a"],
      ["motivo", "motivo"],
      ["chiId", "chi_id"],
      ["chiNome", "chi_nome"],
      ["createdAt", "creato_at"],
    ],
  },
  {
    chiave: "crm-compiti",
    tabella: "compiti",
    collegamenti: [
      { campo: "servizioCodice", a: "servizi" },
      { campo: "preventivoId", a: "preventivi" },
      { campo: "aziendaId", a: "aziende" },
      { campo: "taskId", a: "progetti" },
    ],
    prima: (c) => ({
      ...c,
      entroData: soloData(c.entroData),
      // il database accetta solo le 3 aree vere: il resto diventa nulla
      area: ["grafica", "marketing", "sviluppo"].includes(String(c.area))
        ? c.area
        : undefined,
    }),
    colonne: [
      ...BASE,
      ["titolo", "titolo"],
      ["entroData", "entro_data"],
      ["assegnatoA", "assegnato_a"],
      ["assegnatoNome", "assegnato_nome"],
      ["collegatoTipo", "collegato_tipo"],
      ["collegatoId", "collegato_id"],
      ["collegatoNome", "collegato_nome"],
      ["aziendaId", "azienda_id"],
      ["aziendaNome", "azienda_nome"],
      ["taskId", "progetto_id"],
      ["preventivoId", "preventivo_id"],
      ["servizioCodice", "servizio_codice"],
      ["area", "area"],
      ["oreStimate", "ore_stimate"],
      ["oreEffettive", "ore_effettive"],
      ["conclusoAt", "concluso_at"],
      // 09/12/2026: da quando è «In corso» nella Bacheca (blocco 166)
      ["inCorsoDal", "in_corso_dal"],
      ["note", "note"],
      ["fatto", "fatto", false],
      ["serieId", "serie_id"],
      ["serieCadenza", "serie_cadenza"],
      ["serieSenzaFine", "serie_senza_fine", false],
      // 19/10/2026: chi lo vede anche nel suo calendario (blocco 99)
      ["ancheA", "anche_a", []],
      ["ancheNomi", "anche_nomi", []],
      ["aggiornatoAt", "aggiornato_at"], // il timbro (blocco 56)
      ...FIRMA,
    ],
    figli: [
      {
        tabella: "compito_checklist",
        pk: "compito_id,tipo,ordine",
        cancellaPer: "compito_id",
        estrai: (c) => {
          const avvio = (c.checklistAvvio as Record_[]) ?? [];
          // la vecchia lista unica vale come chiusura
          const chiusura =
            (c.checklistChiusura as Record_[]) ??
            ((c.checklist as Record_[]) || []);
          return [
            ...avvio.map((v, i) => ({
              compitoId: c.id,
              tipo: "avvio",
              ordine: i,
              testo: v.testo,
              fatto: v.fatto ?? false,
            })),
            ...chiusura.map((v, i) => ({
              compitoId: c.id,
              tipo: "chiusura",
              ordine: i,
              testo: v.testo,
              fatto: v.fatto ?? false,
            })),
          ];
        },
        colonne: [
          ["compitoId", "compito_id"],
          ["tipo", "tipo"],
          ["ordine", "ordine", 0],
          ["testo", "testo"],
          ["fatto", "fatto", false],
        ],
      },
    ],
    monta: (locale, figli) => {
      const mie = (figli.compito_checklist ?? [])
        .filter((r) => r.compitoId === locale.id)
        .sort((a, b) => Number(a.ordine ?? 0) - Number(b.ordine ?? 0));
      const voce = (r: Record_) => ({ testo: r.testo, fatto: r.fatto });
      const avvio = mie.filter((r) => r.tipo === "avvio").map(voce);
      const chiusura = mie.filter((r) => r.tipo === "chiusura").map(voce);
      return {
        ...locale,
        ...(avvio.length > 0 ? { checklistAvvio: avvio } : {}),
        ...(chiusura.length > 0 ? { checklistChiusura: chiusura } : {}),
      };
    },
  },

  // ── COMUNICAZIONI (ticket con la cronologia) ──────────────────────────
  {
    chiave: "crm-tickets",
    tabella: "ticket",
    colonne: [
      ...BASE,
      ["titolo", "titolo"],
      ["collegatoTipo", "collegato_tipo"],
      ["collegatoId", "collegato_id"],
      ["collegatoNome", "collegato_nome"],
      ["aziendaId", "azienda_id"],
      ["aziendaNome", "azienda_nome"],
      ["descrizione", "descrizione"],
      ["stato", "stato", "aperto"],
      ["priorita", "priorita", "media"],
      ["assegnatiA", "assegnati_a", []],
      ["chiusoAt", "chiuso_at"],
      ["quando", "quando"], // blocco 45
      ["agenda", "agenda"], // blocco 45
      ["agendaIds", "agenda_ids", []], // blocco 45
      // 05/12/2026: ambito, tipo e il lavoro a cui si riferisce (blocco 161)
      ["ambito", "ambito", "generica"],
      ["tipologia", "tipologia"],
      ["preventivoId", "preventivo_id"],
      ["rigaId", "riga_id"],
      ["stepChiave", "step_chiave"],
      ["stepTesto", "step_testo"],
      ...FIRMA,
    ],
    figli: [
      {
        tabella: "ticket_commenti",
        cancellaPer: "ticket_id",
        estrai: (t) =>
          ((t.commenti as Record_[]) ?? []).map((c) => ({
            ...c,
            ticketId: t.id,
          })),
        colonne: [
          ["id", "id"],
          ["ticketId", "ticket_id"],
          ["testo", "testo"],
          ["daId", "da_id"],
          ["daNome", "da_nome"],
          ["createdAt", "creato_at"],
        ],
      },
    ],
    monta: (locale, figli) => {
      const commenti = (figli.ticket_commenti ?? [])
        .filter((r) => r.ticketId === locale.id)
        .map(({ ticketId: _t, ...resto }) => resto)
        .sort((a, b) =>
          String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")),
        );
      return commenti.length > 0 ? { ...locale, commenti } : locale;
    },
  },

];

const versoTabella = (colonne: Colonne, locale: Record_): Record_ => {
  const riga: Record_ = {};
  for (const [campo, colonna, riserva] of colonne) {
    const v = locale[campo];
    // il campo assente diventa la RISERVA (se la colonna non accetta il
    // nulla) o nullo; il testo VUOTO resta vuoto — le colonne obbligatorie
    // col nulla esplodono (successo con nome e tags delle aziende)
    riga[colonna] = v === undefined ? (riserva ?? null) : v;
  }
  return riga;
};

const versoStore = (colonne: Colonne, riga: Record_): Record_ => {
  const locale: Record_ = {};
  for (const [campo, colonna] of colonne) {
    const v = riga[colonna];
    if (v !== null && v !== undefined) locale[campo] = v;
  }
  return locale;
};

// ── LO STATO, per farlo vedere a video ──────────────────────────────────
export type StatoSync = {
  fase: "spenta" | "scarico" | "attiva" | "errore";
  dettaglio?: string;
  spinte: number; // righe spinte al database da inizio sessione
  /** un collega ha cambiato qualcosa: alla prossima ricarica arriva */
  novita: boolean;
  /** righe scritte qui e non ancora arrivate al database */
  inAttesa: number;
};
let stato: StatoSync = { fase: "spenta", spinte: 0, novita: false, inAttesa: 0 };

/** Quante righe sono rimaste qui, tabella per tabella. */
const inAttesaPerTabella = new Map<string, number>();
function aggiornaAttesa() {
  let n = 0;
  inAttesaPerTabella.forEach((v) => (n += v));
  setStato({ inAttesa: n });
}
const ascoltatori = new Set<() => void>();
function setStato(patch: Partial<StatoSync>) {
  stato = { ...stato, ...patch };
  ascoltatori.forEach((l) => l());
}
export function useSincronizzazione(): StatoSync {
  return useSyncExternalStore(
    (l) => {
      ascoltatori.add(l);
      return () => ascoltatori.delete(l);
    },
    () => stato,
    () => stato,
  );
}

/**
 * ⚠️ CHI HA FALLITO RIPROVA DA SOLO (08/09/2026).
 *
 * Prima, se una spinta al database non riusciva, la fotografia restava
 * vecchia e si riprovava «al prossimo salvataggio DI QUELLA TABELLA». Se
 * nessuno toccava più quella cosa, la modifica restava solo nel browser —
 * e alla prima ricarica spariva, perché nella fusione vince il database.
 * È la forma silenziosa in cui il lavoro di qualcuno si perde: nessun
 * errore in faccia, solo una cosa che «torna indietro».
 *
 * Ora una tabella che fallisce entra qui e viene ritentata da sola, con
 * attese crescenti. Quando riesce, esce dalla coda e la spia torna verde.
 */
const inErrore = new Set<string>();
let timerRitenta: ReturnType<typeof setTimeout> | null = null;
let attesaRitenta = 15_000; // 15s, poi 30, 60… fino a 5 minuti
const ATTESA_MASSIMA = 300_000;

// ── L'USCITA SICURA (03/10/2026, punto S7 del piano di sicurezza) ───────
// Prima di «Esci» tutto deve essere arrivato al database, poi la copia nel
// browser si svuota. Per saperlo servono le spinte ancora in volo e un
// modo per fermare tutto: dopo lo svuotamento niente deve ripartire.
const inVolo = new Set<Promise<void>>();
let fermata = false;

/**
 * Spinge ADESSO tutte le tabelle e aspetta che abbiano finito. `ok` = tutto
 * è sul database (nessuna tabella in errore). Se la sincronizzazione non è
 * mai partita non si può garantire niente: `ok` è falso e `spenta` vero
 * (chi esce non svuota la copia, così non si perde nulla).
 */
export async function spingiTuttoOra(): Promise<{
  ok: boolean;
  inErrore: number;
  spenta?: boolean;
}> {
  if (!accesa) return { ok: false, inErrore: 0, spenta: true };
  await Promise.allSettled([...inVolo]);
  for (const t of TABELLE) {
    try {
      await spingi(t, leggiElenco(t));
    } catch {
      inErrore.add(t.chiave);
    }
  }
  return { ok: inErrore.size === 0, inErrore: inErrore.size };
}

/** Ferma tutto: niente più spinte, tentativi, ricariche o ricevute. */
export function fermaSincronizzazione() {
  fermata = true;
  if (timerRitenta) clearTimeout(timerRitenta);
  timerRitenta = null;
  if (timerConferme) clearTimeout(timerConferme);
  timerConferme = null;
}

function programmaRitenta() {
  if (fermata || timerRitenta || inErrore.size === 0) return;
  timerRitenta = setTimeout(async () => {
    timerRitenta = null;
    const chiavi = [...inErrore];
    for (const chiave of chiavi) {
      const t = TABELLE.find((x) => x.chiave === chiave);
      if (t) await spingi(t, leggiElenco(t));
    }
    if (inErrore.size > 0) {
      attesaRitenta = Math.min(attesaRitenta * 2, ATTESA_MASSIMA);
      programmaRitenta();
    } else {
      attesaRitenta = 15_000;
      if (stato.fase === "errore") setStato({ fase: "attiva", dettaglio: undefined });
    }
  }, attesaRitenta);
}

// ── IL MOTORE ───────────────────────────────────────────────────────────
// fotografia dell'ultimo stato spinto: serve a capire cosa è cambiato.
// Per gli annidati la firma comprende ANCHE i figli: cambia uno step,
// cambia la firma del progetto.
const fotografie = new Map<string, Map<string, string>>();
/**
 * 🛑 SI CANCELLA DAL DATABASE SOLO QUELLO CHE È STATO TOLTO QUI, APPOSTA
 * (18/09/2026, dopo gli appuntamenti spariti a Kristal).
 *
 * Prima la spinta cancellava dal database OGNI riga che stava nella
 * fotografia e non nell'elenco locale. Ma l'elenco locale può essere
 * corto per mille motivi che non sono una cancellazione: la memoria del
 * browser piena o bloccata (si legge «[]»), una copia vecchia, un negozio
 * che riscrive la sua lista da una cache stantia. In tutti questi casi
 * le righe sparivano dal database PER TUTTI, e alla prima ricarica gli
 * altri browser le toglievano anche da sé («cancellata altrove»). Una
 * catena che trasforma un inciampo di un computer in una perdita per
 * l'azienda intera.
 *
 * Ora ogni browser ricorda l'ULTIMO elenco che ha visto di ogni tabella:
 * una riga si considera «tolta apposta» solo se c'era nell'elenco di un
 * momento fa e non c'è in quello di adesso — cioè se qualcuno, qui, ha
 * premuto Elimina. Le righe che il database ha e l'elenco locale non ha
 * MAI avuto non si toccano: torneranno giù alla prossima ricarica.
 * E in più c'è un freno: se in un colpo solo sparisce mezza tabella (da
 * venti righe in su) non si cancella niente e si accende la spia, perché
 * quello non è un uso normale, è un guasto.
 */
const ultimoVisto = new Map<string, Set<string>>();
const cancellazioniVolute = new Map<string, Set<string>>();
const FRENO_MINIMO = 20;
let accesa = false;
// quando abbiamo spinto noi l'ultima volta: gli echi delle NOSTRE scritture
// tornano indietro dal realtime e non devono suonare come "novità"
let ultimaSpintaAt = 0;
// LE NOSTRE RIGHE APPENA SPINTE (12/10/2026). Prima ogni avviso del database
// arrivato entro 8 secondi da una QUALSIASI nostra spinta si scartava come
// «eco»: chi lavorava spingendo spesso (gli operativi che spuntano step uno
// dietro l'altro) perdeva i cambi dei colleghi finché non ricaricava, e lo
// stesso report dava totali diversi da una persona all'altra. Ora l'eco si
// riconosce dalla RIGA (tabella + chiave): solo le righe spinte da questo
// browser negli ultimi 30 secondi si ignorano. L'orario resta il ripiego
// per gli avvisi che non portano la chiave.
const nostreRighe = new Map<string, number>();
const ECO_MS = 30000;
const chiaveRiga = (tabella: string, pk: string, r: Record_ | null | undefined) => {
  if (!r) return null;
  const colonne = pk.split(",");
  if (colonne.some((c) => r[c] === undefined || r[c] === null)) return null;
  return `${tabella}|${colonne.map((c) => String(r[c])).join(" ")}`;
};
function segnaNostre(tabella: string, pk: string, righe: Record_[]) {
  const ora = Date.now();
  for (const r of righe) {
    const k = chiaveRiga(tabella, pk, r);
    if (k) nostreRighe.set(k, ora);
  }
  // pulizia: le vecchie non servono più
  if (nostreRighe.size > 20000)
    for (const [k, quando] of nostreRighe)
      if (ora - quando > ECO_MS) nostreRighe.delete(k);
}

/**
 * L'elenco di una tabella. `testo` serve quando il salvataggio locale è
 * appena avvenuto: si usa QUELLO invece di rileggere il browser — se la
 * memoria è piena la scrittura è fallita e rileggendo si spingerebbe la
 * versione vecchia, cioè proprio il dato che si sta cercando di salvare.
 */
const leggiElenco = (t: Tabella, testo?: string): Record_[] => {
  try {
    const v = JSON.parse(testo ?? (leggiLocale(t.chiave) || (t.oggetto ? "{}" : "[]")));
    const morte = morteDi(t.chiave);
    const vive = (righe: Record_[]) =>
      morte.size > 0 ? righe.filter((r) => !morte.has(String(r.id))) : righe;
    if (t.oggetto) {
      // {chiave: valore} → righe; il valore può essere semplice o un blocco
      return vive(
        Object.entries(v as Record_).map(([id, val]) =>
          val !== null && typeof val === "object"
            ? { id, ...(val as Record_) }
            : { id, valore: val },
        ),
      );
    }
    return Array.isArray(v) ? vive(v as Record_[]) : [];
  } catch {
    return [];
  }
};

/** L'inverso: dalle righe all'oggetto che lo store si aspetta. */
const versoOggetto = (righe: Record_[]): Record_ => {
  const out: Record_ = {};
  for (const r of righe) {
    const { id, ...resto } = r;
    const chiavi = Object.keys(resto);
    out[String(id)] =
      chiavi.length === 1 && chiavi[0] === "valore" ? resto.valore : resto;
  }
  return out;
};

/**
 * Un numero corto che cambia se cambia il testo. Serve solo a dire «questa
 * riga e' diversa da prima»: tenere per intero la firma di duemila righe
 * vorrebbe dire raddoppiare lo spazio occupato nel browser, e lo spazio
 * qui e' gia' un problema.
 */
function impronta(testo: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < testo.length; i++) {
    h ^= testo.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** La firma di un blocco: padre tradotto + tutti i suoi figli tradotti. */
function firmaDi(t: Tabella, locale: Record_): string {
  const base = t.prima ? t.prima(locale) : locale;
  const pezzi: unknown[] = [versoTabella(t.colonne, base)];
  for (const f of t.figli ?? [])
    pezzi.push(f.estrai(base).map((r) => versoTabella(f.colonne, r)));
  return impronta(JSON.stringify(pezzi));
}

/**
 * 📌 LA RICEVUTA DI QUELLO CHE E' GIA' ARRIVATO SU (08/09/2026).
 *
 * Le firme dell'ultima spinta ANDATA A BUON FINE, scritte nel browser e
 * quindi vive anche dopo aver chiuso tutto. Servono a una domanda sola,
 * ma decisiva: al prossimo avvio, questa riga qui davanti e' gia' nel
 * database o l'ho scritta io e non e' mai uscita?
 *
 * Senza questa risposta la fusione fa vincere il database su tutto, e
 * quello che uno aveva appena scritto sparisce senza un errore: e' il
 * modo silenzioso in cui si perde il lavoro di qualcuno.
 */
const CHIAVE_CONFERME = "crm-sync-confermato";

/**
 * 🧬 CON QUALI COLONNE È STATA SCRITTA LA RICEVUTA (25/09/2026).
 *
 * La firma di una riga contiene TUTTE le sue colonne, anche quelle vuote.
 * Il 24/09 ne sono arrivate due nuove (il timbro, la durata): da quel
 * momento nessuna riga combaciava più con la ricevuta scritta dal codice
 * di prima, e ogni browser, alla prima apertura, si è creduto pieno di
 * lavoro non salvato e ha rimandato su la SUA copia vecchia sopra tutto
 * quello che era cambiato nel frattempo altrove. A Simone sono tornati
 * indietro compiti spostati e annotati la mattina stessa.
 *
 * Ora accanto alla ricevuta si scrive l'elenco delle colonne di ogni
 * tabella. Se quando la si rilegge le colonne non sono più quelle, le
 * firme non si confrontano: sullo stesso id vince il database, come per
 * chi non ha ricevuta. La ricevuta resta buona per l'altra domanda —
 * «questa riga era già arrivata su?» — che guarda solo gli id.
 */
const CHIAVE_COLONNE_CONFERME = "crm-sync-confermato-colonne";

function colonneDi(t: Tabella): string {
  return JSON.stringify([
    t.colonne.map(([, colonna]) => colonna),
    ...(t.figli ?? []).map((f) => [f.tabella, f.colonne.map(([, c]) => c)]),
  ]);
}

/** Le tabelle la cui ricevuta è stata scritta con le colonne di adesso. */
function ricevuteConColonneGiuste(): Set<string> {
  const giuste = new Set<string>();
  try {
    const salvate = JSON.parse(
      leggiLocale(CHIAVE_COLONNE_CONFERME) || "{}",
    ) as Record<string, string>;
    for (const t of TABELLE)
      if (salvate[t.chiave] === colonneDi(t)) giuste.add(t.chiave);
  } catch {
    // illeggibile: nessuna ricevuta vale per le firme, vince il database
  }
  return giuste;
}

function leggiConferme(): Map<string, Map<string, string>> {
  const out = new Map<string, Map<string, string>>();
  try {
    const grezzo = JSON.parse(leggiLocale(CHIAVE_CONFERME) || "{}");
    for (const [chiave, righe] of Object.entries(grezzo as Record_))
      out.set(
        chiave,
        new Map(Object.entries(righe as Record<string, string>)),
      );
  } catch {
    // ricevuta illeggibile: si riparte da zero, al massimo si rispinge
  }
  return out;
}

let timerConferme: ReturnType<typeof setTimeout> | null = null;

/**
 * Scrive la ricevuta, ma non piu' di una volta al secondo: una spinta puo'
 * partire a ogni salvataggio, e riscrivere ogni volta l'elenco intero
 * sarebbe uno spreco. Se il browser si chiude prima, si perde solo
 * l'ultimo secondo di ricevuta: quelle righe risultano «da rimandare su»
 * e si rispingono — mai il contrario.
 */
function salvaConferme() {
  if (fermata || timerConferme) return;
  timerConferme = setTimeout(() => {
    timerConferme = null;
    const out: Record<string, Record<string, string>> = {};
    const colonne: Record<string, string> = {};
    fotografie.forEach((m, chiave) => {
      out[chiave] = Object.fromEntries(m);
      const t = TABELLE.find((x) => x.chiave === chiave);
      if (t) colonne[chiave] = colonneDi(t);
    });
    // NON sono chiavi di nessuna tabella: non fanno ripartire nessuna spinta
    salvaLocale(CHIAVE_CONFERME, JSON.stringify(out));
    salvaLocale(CHIAVE_COLONNE_CONFERME, JSON.stringify(colonne));
  }, 1000);
}

/**
 * DUE BROWSER CHE SCRIVONO NELLO STESSO ISTANTE (08/09/2026, successo dal
 * vivo su `evento_partecipanti`).
 *
 * Il database si è fermato con «deadlock detected»: quattro spinte
 * contemporanee — Simone, Kristal, Diletta… — stavano riscrivendo le
 * stesse righe, ognuna in un ordine suo, e ognuna aspettava quella
 * davanti. Non è un dato sbagliato: è traffico. Postgres ne butta giù
 * una a caso per sbloccare il giro, e quella arrivava a schermo come
 * fascia rossa.
 *
 * Due mosse insieme: qui si RIPROVA subito (uno stallo è un attimo, e al
 * secondo tentativo la strada è libera), e più sotto le righe si mandano
 * SEMPRE nello stesso ordine, così due browser non si incrociano più.
 */
async function conPazienza<T extends { error: PostgrestError | null }>(
  esegui: () => PromiseLike<T>,
): Promise<T> {
  const attese = [150, 400, 900];
  let esito = await esegui();
  for (const attesa of attese) {
    const e = esito.error;
    if (!e) return esito;
    const stallo = e.code === "40P01" || /deadlock/i.test(e.message ?? "");
    if (!stallo) return esito;
    await new Promise((r) => setTimeout(r, attesa));
    esito = await esegui();
  }
  return esito;
}

/**
 * 🔗 IL COLLEGAMENTO ROTTO SI TOGLIE DA SÉ (11/09/2026, seconda puntata).
 *
 * Stamattina si era dichiarato a mano il legame fra progetti e catalogo,
 * e quello si ripara alla fusione. Ma i legami sono tanti — il preventivo
 * di origine, l'azienda, il gruppo, chi l'ha creato — e basta che ne salti
 * uno solo perché l'INTERA tabella non salga più: a Stefano si sono
 * fermati 51 progetti mentre ne stava facendo uno nuovo.
 *
 * Qui si smette di rincorrere. Quando il database rifiuta una riga per un
 * collegamento inesistente dice anche QUALE: «Key (preventivo_id)=(abc)
 * is not present in table "preventivi"». Da lì si ricava il campo, lo si
 * toglie dalle righe locali che lo portano — è esattamente ciò che il
 * database fa da sé quando cancella («on delete set null») — e la spinta
 * riparte. Si perde il rimando a qualcosa che non c'è più, non il lavoro.
 *
 * Torna true se ha riparato qualcosa (e quindi la spinta ripartirà da
 * sola, perché il salvataggio locale la richiama).
 */
const riparazioni = new Map<string, number>();
const MAX_RIPARAZIONI = 20;

function riparaCollegamento(
  t: Tabella,
  errore: { code?: string; details?: string | null; message?: string },
  elenco: Record_[],
): boolean {
  if (errore.code !== "23503") return false;
  const fatte = riparazioni.get(t.chiave) ?? 0;
  if (fatte >= MAX_RIPARAZIONI) return false;
  const q = /Key \(([^)]+)\)=\(([^)]*)\)/.exec(errore.details ?? "");
  if (!q) return false;
  const [, colonna, valore] = q;
  // dalla colonna del database al campo dello store
  const campo = t.colonne.find(([, col]) => col === colonna)?.[0];
  if (!campo) return false;
  let toccate = 0;
  const nuovo = elenco.map((r) => {
    if (String(r[campo] ?? "") !== valore) return r;
    toccate++;
    return { ...r, [campo]: undefined };
  });
  if (toccate === 0) return false;
  riparazioni.set(t.chiave, fatte + 1);
  console.info(
    `[sincronizzazione] ${t.tabella}: ${toccate} righe rimandavano a ${colonna}=${valore}, che non esiste più — collegamento tolto, riprovo`,
  );
  const testo = JSON.stringify(t.oggetto ? versoOggetto(nuovo) : nuovo);
  salvaLocale(t.chiave, testo); // fa ripartire la spinta da sé
  avvisaScrittaQui(t.chiave, testo); // e lo store butta la sua copia
  return true;
}

/**
 * 📋 DUE PIANI PER LO STESSO PROGETTO (01/10/2026).
 *
 * Nel database un progetto ha UN piano solo (piani_progetto_id_key). Ma
 * «Apri il piano» lo crea nel browser se lì non c'è ancora: se Kristal lo
 * aveva appena creato e a Diletta non era ancora arrivato, il CRM di
 * Diletta ne faceva un secondo, e il database lo rifiutava a ogni ritenta
 * — fascia rossa fissa, «duplicate key … piani_progetto_id_key».
 *
 * La cura: si tiene il piano che sta già nel database, ci si spostano
 * dentro le righe scritte nel doppione (niente va perso), e il doppione
 * sparisce da questo browser. Non era mai arrivato al database, quindi
 * non c'è niente da cancellare là. Torna true se ha riparato.
 */
async function riparaPianoDoppio(
  t: Tabella,
  errore: { code?: string; details?: string | null; message?: string },
  elenco: Record_[],
): Promise<boolean> {
  if (t.tabella !== "piani" || errore.code !== "23505") return false;
  if (!/progetto_id/.test(`${errore.message ?? ""} ${errore.details ?? ""}`))
    return false;
  const fatte = riparazioni.get(t.chiave) ?? 0;
  if (fatte >= MAX_RIPARAZIONI) return false;
  // ⚠️ Il database NON dice quale progetto è doppio: con le regole di
  // accesso attive Postgres nasconde il dettaglio «Key (…)=(…)» (visto il
  // 01/10 sulla fascia di Diletta). Quindi si chiede il piano di OGNI
  // progetto che ha un piano in questo browser, e si confronta.
  const progetti = [
    ...new Set(elenco.map((p) => String(p.lavoroId ?? "")).filter(Boolean)),
  ];
  if (progetti.length === 0) return false;
  const nelDb = new Map<string, string>(); // progetto → id del suo piano
  const supabase = createClient();
  for (let i = 0; i < progetti.length; i += 100) {
    const { data, error } = await supabase
      .from("piani")
      .select("id, progetto_id")
      .in("progetto_id", progetti.slice(i, i + 100));
    if (error) return false;
    for (const r of (data ?? []) as { id: string; progetto_id: string }[])
      nelDb.set(r.progetto_id, r.id);
  }
  const perProgetto = new Map<string, Record_[]>();
  for (const p of elenco) {
    const k = String(p.lavoroId ?? "");
    if (k) perProgetto.set(k, [...(perProgetto.get(k) ?? []), p]);
  }
  const via = new Set<string>();
  const uniti = new Map<string, Record_>();
  let travasate = 0;
  for (const [progetto, piani] of perProgetto) {
    const idDb = nelDb.get(progetto);
    // il piano da tenere: quello del database; se il database non ne ha
    // e qui ce ne sono due, il più vecchio
    const tieni = idDb
      ? piani.find((p) => p.id === idDb)
      : piani.length > 1
        ? [...piani].sort((x, y) =>
            String(x.creatoAt ?? "").localeCompare(String(y.creatoAt ?? "")),
          )[0]
        : undefined;
    // senza la copia del piano vero qui non si può travasare: meglio non
    // toccare niente (al prossimo caricamento arriva, e si ripara allora)
    if (!tieni) continue;
    const doppi = piani.filter((p) => p.id !== tieni.id);
    if (doppi.length === 0) continue;
    const righeDoppie = doppi.flatMap((p) => (p.righe as Record_[]) ?? []);
    const unito: Record_ = {
      ...tieni,
      righe: [...((tieni.righe as Record_[]) ?? []), ...righeDoppie],
    };
    // i campi scritti solo nel doppione non si perdono
    for (const campo of ["obiettivo", "linkCampagna", "noteCliente"])
      if (!unito[campo]) {
        const da = doppi.find((p) => p[campo]);
        if (da) unito[campo] = da[campo];
      }
    uniti.set(String(tieni.id), unito);
    for (const d of doppi) via.add(String(d.id));
    travasate += righeDoppie.length;
  }
  if (via.size === 0) return false;
  const nuovo = elenco
    .filter((p) => !via.has(String(p.id)))
    .map((p) => uniti.get(String(p.id)) ?? p);
  riparazioni.set(t.chiave, fatte + 1);
  console.info(
    `[sincronizzazione] piani: tolti ${via.size} piani doppi (stesso progetto di un altro) — ${travasate} righe travasate nel piano tenuto, riprovo`,
  );
  const testo = JSON.stringify(nuovo);
  salvaLocale(t.chiave, testo); // fa ripartire la spinta da sé
  avvisaScrittaQui(t.chiave, testo); // e lo store butta la sua copia
  return true;
}

/**
 * 👯 PROGETTI NATI DUE VOLTE (24/10/2026, fase 0 del checkup).
 *
 * Prima di mandare al database dei progetti NUOVI si chiede se lì ci sono
 * già progetti uguali (stesso preventivo, servizio, pezzo e giro — vedi
 * progetti-doppi.ts) creati da un collega e non ancora arrivati qui:
 * succede se il preventivo si accetta o si risalva in un browser rimasto
 * indietro. I doppioni appena nati e mai toccati cadono da questo browser
 * (al prossimo caricamento arrivano quelli del collega); uno già lavorato
 * si manda lo stesso, e lo mostra la Salute dei collegamenti. Si guardano
 * solo i progetti mai visti qui: quelli tolti qui e non ancora cancellati
 * dal database non contano. Torna true se ha tolto qualcosa.
 */
async function fermaProgettiDoppi(
  t: Tabella,
  nuovi: Record_[],
  elenco: Record_[],
): Promise<boolean> {
  if (t.tabella !== "progetti") return false;
  const fatte = riparazioni.get(t.chiave) ?? 0;
  if (fatte >= MAX_RIPARAZIONI) return false;
  const preventivi = [
    ...new Set(nuovi.map((r) => String(r.preventivo_id ?? "")).filter(Boolean)),
  ];
  if (preventivi.length === 0) return false;
  const qui = new Set(elenco.map((l) => String(l.id ?? "")));
  const visti = vistiPadri.get(t.tabella);
  const altrove = new Set<string>(); // le chiavi dei progetti di un collega
  const supabase = createClient();
  for (let i = 0; i < preventivi.length; i += 50) {
    const { data, error } = await supabase
      .from("progetti")
      .select("id, preventivo_id, servizio_codice, numero_pezzo, numero_giro, mese, rinnovo_del")
      .in("preventivo_id", preventivi.slice(i, i + 50));
    // il database non risponde: si spinge come sempre
    if (error) return false;
    for (const r of (data ?? []) as Record_[]) {
      const id = String(r.id);
      if (qui.has(id) || visti?.has(id)) continue;
      const k = chiaveDaDb(r);
      if (k) altrove.add(k);
    }
  }
  if (altrove.size === 0) return false;
  const idNuovi = new Set(nuovi.map((r) => String(r.id)));
  let conPiano = new Set<string>();
  try {
    const piani = JSON.parse(leggiLocale("crm-piani") ?? "[]") as Record_[];
    conPiano = new Set(
      piani
        .filter((p) => ((p.righe as unknown[] | undefined)?.length ?? 0) > 0)
        .map((p) => String(p.lavoroId ?? "")),
    );
  } catch {
    /* piani illeggibili: nessun doppione si toglie col piano */
  }
  const via = new Set<string>();
  let lavorati = 0;
  for (const l of elenco) {
    const id = String(l.id ?? "");
    if (!idNuovi.has(id)) continue;
    const k = chiaveDaLocale(l);
    if (!k || !altrove.has(k)) continue;
    if (nessunoLoHaToccato(l) && !conPiano.has(id)) via.add(id);
    else lavorati++;
  }
  if (lavorati > 0)
    console.warn(
      `[sincronizzazione] progetti: ${lavorati} progetti nuovi uguali a quelli di un collega, ma già lavorati qui — si mandano lo stesso (Salute dei collegamenti)`,
    );
  if (via.size === 0) return false;
  riparazioni.set(t.chiave, fatte + 1);
  console.info(
    `[sincronizzazione] progetti: ${via.size} progetti nati due volte (un collega li aveva già creati) — tolti da questo browser, riprovo`,
  );
  const testo = JSON.stringify(elenco.filter((l) => !via.has(String(l.id ?? ""))));
  salvaLocale(t.chiave, testo); // fa ripartire la spinta da sé
  avvisaScrittaQui(t.chiave, testo); // e lo store butta la sua copia
  return true;
}

/** Quanti padri per pacchetto quando si spingono i loro figli (sezioni e
 *  step dei progetti, righe dei piani…) o si cancellano a cascata. */
const PACCHETTO_FIGLI = 20;

/**
 * ✋ SI SCRIVE SOLO QUELLO CHE È CAMBIATO QUI (12/10/2026, richiesta
 * dell'utente: «implementa tutto quello che serve affinché non si perda
 * nulla, ora ci stanno lavorando seriamente»).
 *
 * Prima, cambiato uno step, il browser CANCELLAVA tutti gli step di quel
 * progetto dal database e li riscriveva dalla sua copia (lo stesso per le
 * righe dei piani, dei preventivi…), e riscriveva anche tutti i campi del
 * progetto. Con una copia vecchia — una scheda aperta da ore — sparivano
 * le righe aggiunte dai colleghi e tornavano indietro le loro spunte.
 *
 * Ora ogni browser ricorda come ha VISTO ogni riga (dal database, o dopo la
 * sua ultima spinta riuscita) e manda su solo:
 *  · le righe figlie nuove o cambiate qui;
 *  · la cancellazione delle sole righe figlie che c'erano e qui sono state
 *    tolte;
 *  · del padre, SOLO i campi cambiati qui (il timbro non conta): se una
 *    copia vecchia cambia la consegna, non riporta indietro lo stato messo
 *    da un collega.
 * Quello che hanno fatto gli altri, e che questa copia non ha mai visto,
 * resta dov'è.
 */
type VistoFiglio = { firma: string; chiave: Record_ };
const vistiPadri = new Map<string, Map<string, Record_>>();
const vistiFigli = new Map<string, Map<string, Map<string, VistoFiglio>>>();
const chiaveFiglio = (pk: string, r: Record_) =>
  pk
    .split(",")
    .map((c) => String(r[c]))
    .join(" ");
const soloChiave = (pk: string, r: Record_): Record_ =>
  Object.fromEntries(pk.split(",").map((c) => [c, r[c]]));
/** I campi del padre cambiati rispetto a come li ha visti questo browser
 *  (il timbro escluso: cambia da solo a ogni scrittura). */
const campiCambiati = (ora: Record_, prima: Record_): string[] =>
  Object.keys(ora).filter(
    (c) =>
      c !== "aggiornato_at" &&
      JSON.stringify(ora[c] ?? null) !== JSON.stringify(prima[c] ?? null),
  );
/** Ricorda come sono fatti, adesso, questi padri e i loro figli. */
function ricordaVisti(t: Tabella, padri: Record_[]) {
  const vp = vistiPadri.get(t.tabella) ?? new Map<string, Record_>();
  vistiPadri.set(t.tabella, vp);
  for (const l of padri) {
    const base = t.prima ? t.prima(l) : l;
    const id = String(base.id ?? "");
    if (!id) continue;
    vp.set(id, versoTabella(t.colonne, base));
    for (const f of t.figli ?? []) {
      const pk = f.pk ?? "id";
      const vf =
        vistiFigli.get(f.tabella) ?? new Map<string, Map<string, VistoFiglio>>();
      vistiFigli.set(f.tabella, vf);
      const righe = new Map<string, VistoFiglio>();
      for (const r of f.estrai(base).map((x) => versoTabella(f.colonne, x)))
        righe.set(chiaveFiglio(pk, r), {
          firma: impronta(JSON.stringify(r)),
          chiave: soloChiave(pk, r),
        });
      vf.set(id, righe);
    }
  }
}

/**
 * 🛑 LA COPIA VECCHIA NON TORNA SU (04/12/2026, le 123 note degli step di
 * Mobil Plastic sparite alle 15:35).
 *
 * Preventivi, progetti, aziende, contatti, piani e contratti hanno sul
 * database un timbro `aggiornato_at` che mette il database stesso a ogni
 * modifica, ma il browser non lo leggeva: così la regola «fra due copie
 * vince la più recente» (vedi `piuFresca`) per loro non scattava mai, e
 * un browser con una copia di ore prima la rimandava su sopra a quella
 * buona — note, step tolti e «modificato il» tornati indietro.
 *
 * Ora il browser tiene il timbro com'era sul database quando ha preso la
 * riga (i negozi non lo cambiano: lo cambia solo il database). Due cose:
 *  · alla ricarica, una riga «scritta qui» ma più vecchia di quella del
 *    database perde (`piuFresca`);
 *  · prima di spingere, una riga con un timbro PIÙ VECCHIO di quello che
 *    questo browser ha già visto dal database è una copia rimasta indietro
 *    in memoria: non sale, e la pagina chiede di ricaricarsi (novità).
 * Nelle righe nuove il timbro non si manda: lo mette il database.
 */
const TIMBRO_DEL_DATABASE = new Set(["preventivi", "progetti", "aziende", "contatti", "piani", "contratti", "preventivo_revisioni"]);

/** Spinge al database la differenza tra la fotografia e l'elenco attuale. */
async function spingi(t: Tabella, elenco: Record_[]) {
  // gli archivi di governo li spinge solo la Proprietà: gli altri li
  // leggono e basta (il database li rifiuterebbe comunque)
  if (t.soloAdmin) {
    const p = getProfiloVero();
    if (!p || (p.ruolo !== "admin" && !p.accessoTotale)) return;
  }
  // gli archivi riservati a certi ruoli: stessi criteri, elenco esplicito
  if (t.soloRuoli) {
    const p = getProfiloVero();
    if (!p || (!t.soloRuoli.includes(p.ruolo) && !p.accessoTotale)) return;
  }
  // gli archivi personali: solo il loro padrone
  if (t.soloPersone) {
    const p = getProfiloVero();
    if (!p || !t.soloPersone.includes(p.id)) return;
  }
  const supabase = createClient();
  const foto = fotografie.get(t.chiave) ?? new Map<string, string>();
  const adesso = new Map<string, string>();
  const cambiati: Record_[] = [];
  for (const locale of elenco) {
    const id = String(locale.id ?? "");
    if (!id) continue;
    const firma = firmaDi(t, locale);
    adesso.set(id, firma);
    if (foto.get(id) !== firma) cambiati.push(locale);
  }
  // la copia rimasta indietro non sale (vedi TIMBRO_DEL_DATABASE)
  if (TIMBRO_DEL_DATABASE.has(t.tabella)) {
    const vp = vistiPadri.get(t.tabella);
    const indietro: string[] = [];
    for (let i = cambiati.length - 1; i >= 0; i--) {
      const l = cambiati[i];
      const mio = Date.parse(String(l.aggiornatoAt ?? ""));
      const visto = Date.parse(String(vp?.get(String(l.id ?? ""))?.aggiornato_at ?? ""));
      if (!Number.isNaN(mio) && !Number.isNaN(visto) && mio < visto) {
        indietro.push(String(l.id));
        cambiati.splice(i, 1);
      }
    }
    if (indietro.length > 0) {
      console.warn(
        `[sincronizzazione] ${t.tabella}: ${indietro.length} righe di questo browser sono più vecchie di quelle del database — non salgono, ricarica la pagina (${indietro.join(", ")})`,
      );
      if (!stato.novita) setStato({ novita: true });
    }
  }
  // ── COSA SI PUÒ CANCELLARE (vedi `ultimoVisto` in cima) ──────────────
  const visti = ultimoVisto.get(t.chiave);
  const volute = cancellazioniVolute.get(t.chiave) ?? new Set<string>();
  // tolte adesso: c'erano un momento fa, non ci sono più
  if (visti) for (const id of visti) if (!adesso.has(id)) volute.add(id);
  // ricomparse: non erano cancellazioni
  for (const id of [...volute]) if (adesso.has(id)) volute.delete(id);
  cancellazioniVolute.set(t.chiave, volute);
  ultimoVisto.set(t.chiave, new Set(adesso.keys()));
  const morte = morteDi(t.chiave);
  const sparite = [...foto.keys()].filter((id) => !adesso.has(id));
  let daCancellare = sparite.filter((id) => volute.has(id) || morte.has(id));
  const nonToccate = sparite.length - daCancellare.length;
  if (nonToccate > 0)
    console.warn(
      `[sincronizzazione] ${t.tabella}: ${nonToccate} righe stanno nel database e non in questo browser, ma qui nessuno le ha cancellate — restano dove sono`,
    );
  // il freno: mezza tabella sparita in un colpo non è un uso normale; e un
  // elenco VUOTO dove prima c'era qualcosa è quasi sempre una lettura
  // fallita del browser (memoria piena o bloccata), non una pulizia
  const base = visti?.size ?? foto.size;
  const troppe =
    daCancellare.length >= FRENO_MINIMO && daCancellare.length * 2 >= base;
  // …ma se la riga sparita è UNA SOLA, è l'ultima di una tabella quasi
  // vuota che qualcuno ha tolto apposta (25/09/2026: cancellando l'unica
  // nota del CRM scattava la fascia rossa). Una lettura fallita che costa
  // una riga non vale il blocco di una cancellazione vera.
  const tuttoSparito = adesso.size === 0 && daCancellare.length > 1;
  if (daCancellare.length > 0 && (troppe || tuttoSparito || storageBloccato())) {
    const dettaglio = `${t.tabella}: ${daCancellare.length} righe su ${base} sparite in un colpo da questo browser — cancellazione FERMATA, niente è stato tolto dal database. Ricarica la pagina.`;
    console.error("[sincronizzazione]", dettaglio);
    setStato({ fase: "errore", dettaglio });
    daCancellare = [];
  }

  let operazioni = 0;
  const fallito = (dettaglio: string) => {
    // in console per intero: la spia lo accorcia
    console.error("[sincronizzazione]", dettaglio);
    setStato({ fase: "errore", dettaglio });
    // la fotografia resta vecchia (si rispinge tutto al prossimo giro) e la
    // tabella entra nella coda dei ritenta: non si aspetta più che qualcuno
    // per caso risalvi proprio quella cosa
    inErrore.add(t.chiave);
    // quante righe sono rimaste in questo computer: si vedono a schermo
    inAttesaPerTabella.set(t.chiave, cambiati.length + daCancellare.length);
    aggiornaAttesa();
    programmaRitenta();
    return;
  };

  if (cambiati.length > 0) {
    // SEMPRE NELLO STESSO ORDINE (08/09/2026): l'elenco locale ha l'ordine
    // in cui ognuno ha salvato le sue cose, quindi due browser mandavano
    // le stesse righe in ordine diverso e si bloccavano a vicenda.
    // Ordinare per id costa niente e toglie il problema alla radice.
    const basi = cambiati
      .map((l) => (t.prima ? t.prima(l) : l))
      .sort((x, y) => String(x.id).localeCompare(String(y.id)));
    const padri = basi.map((l) => versoTabella(t.colonne, l));
    // negli errori si tiene anche il DETTAGLIO (es. quale chiave era
    // duplicata): senza, la spia diceva solo il titolo e si indagava al buio
    const conDettaglio = (e: {
      message: string;
      details?: string | null;
      code?: string;
    }) => {
      // IN ITALIANO IL CASO CHE CAPITA DAVVERO (11/09/2026): il rimando a
      // una riga che non esiste più. Il testo inglese di Postgres non dice
      // niente a chi lavora, e per di più la cura c'è ed è una sola.
      if (e.code === "23503") {
        const q = /Key \(([^)]+)\)=\(([^)]*)\)/.exec(e.details ?? "");
        const cosa = q ? ` (${q[1]} = ${q[2]})` : "";
        return `una riga rimanda a qualcosa che non esiste più${cosa}: ricarica la pagina, il CRM toglie il collegamento da sé.`;
      }
      return e.details ? `${e.message} — ${e.details}` : e.message;
    };
    // IL PADRE: intero solo se nuovo (mai visto qui); se esisteva già, si
    // mandano SOLO i campi cambiati qui. Se è cambiato soltanto uno step o
    // una riga, il progetto (o il piano) non si tocca affatto.
    const pkPadre = t.pkColonna ?? "id";
    const visti = vistiPadri.get(t.tabella);
    const nuovi: Record_[] = [];
    const ritocchi: { chiave: string; campi: Record_ }[] = [];
    padri.forEach((p, i) => {
      const prima = visti?.get(String(basi[i].id ?? ""));
      if (!prima) {
        nuovi.push(p);
        return;
      }
      const campi = campiCambiati(p, prima);
      if (campi.length > 0)
        ritocchi.push({
          chiave: String(p[pkPadre]),
          campi: {
            ...Object.fromEntries(campi.map((c) => [c, p[c] ?? null])),
            // IL TIMBRO VA CON I CAMPI (13/10/2026): il timbro non conta per
            // decidere SE scrivere, ma quando si scrive deve salire anche
            // lui. Senza, la riga sul database restava con l'ora vecchia (o
            // nessuna) e la copia vecchia di un altro browser risultava
            // «più fresca» e ci tornava sopra (caso dell'appuntamento di
            // Galamozzi rimandato su «delama»).
            ...(p.aggiornato_at != null ? { aggiornato_at: p.aggiornato_at } : {}),
          },
        });
    });
    segnaNostre(t.tabella, pkPadre, [
      ...nuovi,
      ...ritocchi.map((x) => ({ [pkPadre]: x.chiave })),
    ]);
    let error: { message: string; details?: string | null; code?: string } | null =
      null;
    // progetti nati due volte: i doppioni intatti cadono prima di partire
    if (nuovi.length > 0 && (await fermaProgettiDoppi(t, nuovi, elenco))) return;
    if (nuovi.length > 0) {
      // il timbro lo mette il database (una riga mai vista può portarsi
      // dietro quello di un'altra, copiata con un «Duplica»)
      if (TIMBRO_DEL_DATABASE.has(t.tabella))
        for (const n of nuovi) delete n.aggiornato_at;
      const esito = await conPazienza(() =>
        supabase.from(t.tabella).upsert(nuovi, { onConflict: pkPadre }),
      );
      error = esito.error;
    }
    // i ritocchi a gruppetti, uno per riga: ognuno porta solo i suoi campi
    for (let i = 0; !error && i < ritocchi.length; i += 10) {
      const esiti = await Promise.all(
        ritocchi.slice(i, i + 10).map((x) =>
          conPazienza(() =>
            supabase.from(t.tabella).update(x.campi).eq(pkPadre, x.chiave),
          ),
        ),
      );
      error = esiti.find((e) => e.error)?.error ?? null;
    }
    if (error) {
      // collegamento a qualcosa che non c'è più: si toglie e si riprova,
      // senza fermare tutta la tabella (11/09/2026)
      if (riparaCollegamento(t, error, elenco)) return;
      // due piani per lo stesso progetto: si tiene quello del database
      // e ci si travasano le righe del doppione (01/10/2026)
      if (await riparaPianoDoppio(t, error, elenco)) return;
      return fallito(`${t.tabella}: ${conDettaglio(error)}`);
    }
    operazioni += nuovi.length + ritocchi.length;

    // A PACCHETTI (08/10/2026): «Allinea tutti» dei contratti ha cambiato
    // 250 progetti insieme, e togliere e riscrivere in un colpo solo le
    // sezioni e gli step di tutti superava il tempo massimo di un'istruzione
    // del database («statement timeout»): la spinta falliva sempre uguale e
    // non ne usciva più. Ora i figli viaggiano a pacchetti di padri.
    for (let da = 0; da < basi.length; da += PACCHETTO_FIGLI) {
      const lotto = basi.slice(da, da + PACCHETTO_FIGLI);
      for (const f of t.figli ?? []) {
        const pk = f.pk ?? "id";
        const visti = vistiFigli.get(f.tabella);
        // stessa chiave due volte nello stesso lotto: vince l'ultima, come
        // nella fusione (l'upsert rifiuta la stessa riga due volte)
        const daScrivere = new Map<string, Record_>();
        const padreDi = new Map<string, string>();
        const daTogliere: Record_[] = [];
        for (const l of lotto) {
          const prima = visti?.get(String(l.id));
          const ora = new Map<string, Record_>();
          for (const r of f.estrai(l).map((x) => versoTabella(f.colonne, x)))
            ora.set(chiaveFiglio(pk, r), r);
          // nuove o cambiate QUI (un padre mai visto: tutte)
          for (const [k, r] of ora)
            if (!prima || prima.get(k)?.firma !== impronta(JSON.stringify(r))) {
              daScrivere.set(k, r);
              padreDi.set(k, String(l.id));
            }
          // tolte QUI: c'erano quando le ha viste questo browser, ora no
          if (prima)
            for (const [k, v] of prima) if (!ora.has(k)) daTogliere.push(v.chiave);
        }
        // stesso ordine per tutti, come per i padri
        const ordinate = [...daScrivere.entries()]
          .sort((x, y) => x[0].localeCompare(y[0]))
          .map(([, r]) => r);
        // segnate come nostre PRIMA di toccare il database: tornano come avvisi
        segnaNostre(f.tabella, pk, [...ordinate, ...daTogliere]);
        if (daTogliere.length > 0) {
          if (pk === "id") {
            const ids = daTogliere.map((r) => String(r.id)).sort();
            for (let i = 0; i < ids.length; i += 100) {
              const { error: e1 } = await conPazienza(() =>
                supabase.from(f.tabella).delete().in("id", ids.slice(i, i + 100)),
              );
              if (e1) return fallito(`${f.tabella}: ${conDettaglio(e1)}`);
            }
          } else {
            // chiave fatta di più colonne (es. preventivo + ordine): una
            // alla volta, sono sempre poche
            for (const chiave of daTogliere) {
              const { error: e1 } = await conPazienza(() =>
                supabase.from(f.tabella).delete().match(chiave),
              );
              if (e1) return fallito(`${f.tabella}: ${conDettaglio(e1)}`);
            }
          }
          operazioni += daTogliere.length;
        }
        if (ordinate.length > 0) {
          // UPSERT, non insert (27/08/2026): una chiave già presente si
          // AGGIORNA e la spinta converge da sola
          let { error: e2 } = await conPazienza(() =>
            supabase.from(f.tabella).upsert(ordinate, { onConflict: pk }),
          );
          // IL PADRE TOLTO DA UN COLLEGA (12/10/2026): qui se ne cambiava una
          // riga mentre altrove lo si cancellava. Prima la spinta riscriveva
          // tutto il padre e lo faceva risorgere; ora il padre non si
          // riscrive più, e le sue righe non hanno dove stare. Si chiede al
          // database quali padri esistono ancora: le righe dei soli padri
          // spariti si lasciano cadere, le altre si riprovano. Se nessun
          // padre è sparito, l'errore è un altro e si vede come sempre.
          if (e2 && e2.code === "23503") {
            const ids = [...new Set(padreDi.values())];
            const { data: vivi, error: e3 } = await supabase
              .from(t.tabella)
              .select(pkPadre)
              .in(pkPadre, ids);
            const esistono = new Set(
              ((vivi ?? []) as unknown as Record_[]).map((r) => String(r[pkPadre])),
            );
            const spariti = ids.filter((id) => !esistono.has(id));
            if (!e3 && spariti.length > 0) {
              console.warn(
                `[sincronizzazione] ${f.tabella}: righe di ${spariti.length} elementi tolti altrove — lasciate cadere`,
              );
              const restano = [...daScrivere.entries()]
                .filter(([k]) => esistono.has(padreDi.get(k) ?? ""))
                .sort((x, y) => x[0].localeCompare(y[0]))
                .map(([, r]) => r);
              e2 =
                restano.length > 0
                  ? (
                      await conPazienza(() =>
                        supabase.from(f.tabella).upsert(restano, { onConflict: pk }),
                      )
                    ).error
                  : null;
            }
          }
          if (e2) return fallito(`${f.tabella}: ${conDettaglio(e2)}`);
          operazioni += ordinate.length;
        }
      }
    }
    // da qui in avanti questa è la versione che il database conosce
    ricordaVisti(t, cambiati);
  }

  if (daCancellare.length > 0) {
    // i figli cadono per cascata insieme al padre — anche qui a pacchetti,
    // perché la cascata di cento progetti sono migliaia di step
    const tutte = [...daCancellare].sort();
    const colonnaPk = (t.pkColonna ?? "id").split(",")[0];
    segnaNostre(
      t.tabella,
      colonnaPk,
      tutte.map((id) => ({ [colonnaPk]: id })),
    );
    for (let da = 0; da < tutte.length; da += PACCHETTO_FIGLI) {
      const { error } = await conPazienza(() =>
        supabase
          .from(t.tabella)
          .delete()
          .in(t.pkColonna ?? "id", tutte.slice(da, da + PACCHETTO_FIGLI)),
      );
      if (error) return fallito(`${t.tabella}: ${error.message}`);
    }
    operazioni += daCancellare.length;
    // cancellate davvero: non sono più in sospeso
    for (const id of daCancellare) volute.delete(id);
    // 🪦 E QUI SI SCRIVE LA LAPIDE (24/09/2026). Il database ha confermato
    // la cancellazione: da adesso questa riga è morta per tutti, e nessun
    // browser che l'avesse ancora in casa potrà rimandarla su. Ci si
    // arriva solo dopo il freno qui sopra, quindi una sparizione sospetta
    // non diventa mai una lapide.
    const chi = getProfiloVero();
    const scritte = t.senzaLapidi
      ? 0
      : segnaCancellate(t.chiave, daCancellare, {
          id: chi?.id,
          nome: chi?.nome,
        });
    if (scritte > 0)
      console.info(
        `[sincronizzazione] ${t.tabella}: ${scritte} righe segnate come cancellate per sempre`,
      );
  }

  // arrivati qui la spinta e' andata: la tabella esce dalla coda dei ritenta
  inErrore.delete(t.chiave);
  fotografie.set(t.chiave, adesso);
  inAttesaPerTabella.delete(t.chiave);
  aggiornaAttesa();
  // la ricevuta: da qui in avanti si sa che queste righe sono arrivate su
  salvaConferme();
  if (operazioni > 0) ultimaSpintaAt = Date.now();
  // La spia torna verde solo se questa spinta ha DAVVERO portato qualcosa:
  // una passata a vuoto non deve coprire il rosso di un errore precedente
  // (successo: l'errore sui progetti spariva dietro un "tutto ok" a vuoto).
  // (10/12/2026) …e mai mentre si sta ancora SCARICANDO all'avvio: una
  // spinta piccola in mezzo (es. i progressivi) accendeva il verde prima
  // della fine dello scarico, e quello che si toccava in quei secondi
  // restava solo nel browser. Lo hanno scoperto i test con Playwright.
  // A fine scarico il verde lo accende avviaSincronizzazione.
  if (operazioni > 0 || stato.fase !== "errore")
    setStato({
      fase: stato.fase === "scarico" ? "scarico" : "attiva",
      dettaglio: undefined,
      spinte: stato.spinte + operazioni,
    });
}

/**
 * 📚 SCARICA TUTTE LE RIGHE, A PAGINE (10/09/2026).
 *
 * Il database ne manda al massimo MILLE per chiamata, e lo fa in silenzio:
 * nessun errore, l'elenco arriva semplicemente tagliato. `servizio_step`
 * le ha già superate (1007), quindi gli ultimi step del catalogo non
 * arrivavano più nei browser. Qui si chiede una pagina dopo l'altra,
 * sempre nello stesso ordine, finché una torna corta.
 */
async function scaricaTutto(
  supabase: ReturnType<typeof createClient>,
  tabella: string,
  ordinaPer: string,
): Promise<{ data: Record_[] | null; error: PostgrestError | null }> {
  const PAGINA = 1000;
  const tutte: Record_[] = [];
  for (let da = 0; ; da += PAGINA) {
    const { data, error } = await supabase
      .from(tabella)
      .select("*")
      .order(ordinaPer)
      .range(da, da + PAGINA - 1);
    if (error) return { data: null, error };
    const pagina = (data ?? []) as Record_[];
    tutte.push(...pagina);
    if (pagina.length < PAGINA) break;
  }
  return { data: tutte, error: null };
}

/**
 * ACCENDE la sincronizzazione: fusione iniziale + orecchio sui salvataggi.
 * Da chiamare SOLO con una sessione attiva. Torna true se la fusione ha
 * cambiato i dati locali (⇒ conviene ricaricare la pagina).
 */
export async function avviaSincronizzazione(): Promise<boolean> {
  if (accesa) return false;
  accesa = true;
  setStato({ fase: "scarico" });
  const supabase = createClient();
  let cambiatoLocale = false;
  // le ricevute dell'ultima volta: dicono cosa era gia' arrivato al
  // database prima che questo browser venisse chiuso
  const conferme = leggiConferme();
  const firmeConfrontabili = ricevuteConColonneGiuste();
  // gli id di ogni archivio già passato, per i COLLEGAMENTI (vedi sotto):
  // si guarda l'elenco FUSO, così una riga che esiste solo qui — e che la
  // spinta porterà su fra un attimo — non viene scambiata per morta.
  // L'ordine di TABELLE fa il resto: il catalogo viene prima dei progetti.
  const idPerTabella = new Map<string, Set<string>>();

  /**
   * La fusione di UN archivio: database + copia di qui. Gira per tutti
   * all'accensione e, dall'08/12/2026, di nuovo — da sola — per gli
   * archivi «dal vivo» (comunicazioni e notifiche) quando un collega
   * scrive: vedi `ARCHIVI_DAL_VIVO` più sotto. Torna false se il database
   * non ha risposto.
   */
  const fondiUna = async (
    t: Tabella,
    conferme: Map<string, Map<string, string>>,
    dalVivo: boolean,
  ): Promise<boolean> => {
    const { data, error } = await scaricaTutto(
      supabase,
      t.tabella,
      (t.pkColonna ?? "id").split(",")[0],
    );
    if (error) {
      if (dalVivo) {
        console.warn(`[sincronizzazione] ${t.tabella} dal vivo: ${error.message}`);
        return false;
      }
      setStato({ fase: "errore", dettaglio: `${t.tabella}: ${error.message}` });
      return false;
    }
    // per gli annidati si scaricano anche le tabelle dei figli, e i blocchi
    // si rimontano nella forma che il browser si aspetta
    const figliLocali: Record<string, Record_[]> = {};
    for (const f of t.figli ?? []) {
      const { data: df, error: ef } = await scaricaTutto(
        supabase,
        f.tabella,
        (f.pk ?? "id").split(",")[0],
      );
      if (ef) {
        if (dalVivo) {
          console.warn(`[sincronizzazione] ${f.tabella} dal vivo: ${ef.message}`);
          return false;
        }
        setStato({ fase: "errore", dettaglio: `${f.tabella}: ${ef.message}` });
        return false;
      }
      figliLocali[f.tabella] = (df ?? []).map((r) =>
        versoStore(f.colonne, r as Record_),
      );
    }
    const dalDbTutti = (data ?? []).map((r) => {
      const locale = versoStore(t.colonne, r as Record_);
      return t.monta ? t.monta(locale, figliLocali) : locale;
    });
    // com'è ogni riga nel database: le spinte manderanno solo le differenze
    ricordaVisti(t, dalDbTutti);
    // le cancellate per sempre non entrano nella fusione; restano però
    // nella fotografia (qui sotto), così la prima spinta le ricancella
    // dal database se qualche browser le aveva fatte risorgere
    const morte = morteDi(t.chiave);
    const dalDb = dalDbTutti.filter((r) => !morte.has(String(r.id)));

    const idDb = new Set(dalDb.map((r) => String(r.id)));
    const locali = leggiElenco(t);
    const localePerId = new Map(locali.map((r) => [String(r.id), r]));

    /**
     * 🛟 QUELLO CHE HO SCRITTO IO E NON È MAI USCITO DI QUI (08/09/2026).
     *
     * Il difetto, detto in due righe: la fusione faceva vincere il
     * database su TUTTO. Chi aveva appena spostato un appuntamento e
     * ricaricava la pagina — o si vedeva ricaricare la scheda da sola,
     * perché un collega aveva toccato qualcosa — si ritrovava la riga
     * vecchia. Nessun errore, nessun avviso: la modifica «tornava
     * indietro». Era la fascia rossa a dirlo: «non ricaricare la pagina,
     * perderesti quello che hai scritto».
     *
     * Ora si confronta quello che c'è qui con la RICEVUTA dell'ultima
     * spinta riuscita. Se una riga è diversa dalla ricevuta, vuol dire
     * che è stata modificata su questo computer e non è mai arrivata su:
     * vince la copia locale, e la spinta subito sotto la porta al
     * database. Ricaricare non fa più perdere niente.
     *
     * ⚠️ IL PREZZO, detto chiaro: se nel frattempo un collega aveva
     * cambiato LA STESSA riga, la sua modifica viene coperta dalla mia.
     * Fra le due, si è scelto di non perdere il lavoro di chi ha davanti
     * lo schermo — e il diario delle modifiche tiene traccia di entrambe.
     */
    const confermate = conferme.get(t.chiave);
    const inSospeso = new Set<string>();
    // ricevuta scritta con altre colonne: le firme non sono confrontabili
    // (vedi CHIAVE_COLONNE_CONFERME) e non si decide niente con quelle
    if (confermate && !dalVivo && !firmeConfrontabili.has(t.chiave))
      console.info(
        `[sincronizzazione] ${t.tabella}: le colonne sono cambiate dall'ultima ricevuta — sullo stesso id vince il database`,
      );
    else if (confermate) {
      for (const r of locali) {
        const id = String(r.id ?? "");
        if (!id || !idDb.has(id)) continue;
        const ricevuta = confermate.get(id);
        if (ricevuta !== undefined && ricevuta !== firmaDi(t, r))
          inSospeso.add(id);
      }
      if (inSospeso.size > 0)
        console.info(
          `[sincronizzazione] ${t.tabella}: ${inSospeso.size} righe scritte qui e non ancora arrivate al database — si tengono e si rispingono`,
        );
    }
    // Sullo stesso id vince il database, MA CON PRUDENZA: se la copia
    // locale ha i figli (step, righe…) e quella del database è monca —
    // succede quando una spinta precedente è fallita a metà — vince la
    // locale, che poi viene rispinta su. Una copia incompleta non deve
    // mai mangiarsi quella buona (successo con gli step dei progetti).
    /**
     * ⚠️ IL DATABASE COMANDA SUI CAMPI, IL LOCALE SALVA SOLO I FIGLI
     * (rifatto l'08/09/2026).
     *
     * Prima, se la copia locale aveva i figli (righe, step…) e quella del
     * database era monca, vinceva TUTTA la riga locale — e con lei i suoi
     * campi VECCHI, che venivano poi rispinti su. Bastava che le righe di
     * un preventivo non fossero ancora arrivate perché un altro browser
     * riportasse indietro lo stato «inviato» messo da un collega. È una
     * modifica che sparisce senza che nessuno abbia sbagliato niente.
     *
     * Ora si prende la riga del DATABASE — che è la più fresca — e si
     * recuperano dal locale SOLO gli elenchi che nel database mancano.
     * La protezione originale resta (i figli non si perdono), ma non si
     * porta più dietro lo stato vecchio.
     */
    /**
     * 🏛️ SUL GOVERNO COMANDA SEMPRE IL DATABASE (10/09/2026).
     *
     * Utenti, gruppi, catalogo, impostazioni: chi può scriverli lo fa dal
     * vivo, in Super Admin, e la spinta parte subito. Una copia locale
     * diversa dal database qui non è «lavoro non ancora salito»: è una
     * copia VECCHIA (o di chi non può scrivere), e farla vincere vuol dire
     * rispingere su un ruolo o un gruppo di ieri. Successo a Simone: la
     * riga «responsabile» rimasta nel suo browser è tornata sul database
     * e gli ha tolto Super Admin. Per queste tabelle niente eccezioni:
     * sullo stesso id vince il database, sempre.
     */
    const governo = !!(t.soloAdmin || t.soloRuoli);
    /**
     * ⚠️ SI RECUPERANO SOLO I FIGLI, NON LE COLONNE-ELENCO (18/09/2026).
     *
     * La regola qui sotto riprendeva dal locale QUALSIASI elenco pieno che
     * sul database fosse vuoto. Ma «Assegnato a», le specializzazioni, le
     * aree sono COLONNE della riga, non figli: se sul database sono vuote
     * è perché qualcuno le ha svuotate apposta. Successo con Kristal e il
     * progetto di Mg Car Truck: tolta dagli assegnatari sul database (il
     * blocco 37), il suo browser la rimetteva dalla copia locale e la
     * rispingeva su, e lei continuava a vedere un progetto non suo.
     *
     * I figli veri (sezioni, righe, partecipanti…) non hanno una colonna:
     * li rimonta `monta` dalle tabelle figlie. Sono gli unici che vale la
     * pena salvare quando una spinta è rimasta a metà.
     */
    /**
     * 🕐 FRA DUE COPIE VINCE LA PIÙ RECENTE (25/09/2026).
     *
     * La ricevuta da sola non basta: un browser rimasto indietro (una
     * scheda aperta da ore, una spinta finita in errore) si crede con del
     * lavoro non salvato e copre quello fresco di un collega. Così Kristal
     * si è vista s-fare gli appuntamenti e «invio email Dione» è saltato
     * di giorno.
     *
     * Ora, se ENTRAMBE le copie portano il timbro (vedi timbro.ts), decide
     * il timbro: se quella del database è più recente vince lei, anche se
     * qui la riga risulta «in sospeso». Se il timbro ce l'ha SOLO quella
     * del database, vince lei: è stata toccata dopo il 24/09, e la copia
     * di qui senza timbro è per forza di prima. Se il timbro ce l'ha solo
     * quella di qui, o nessuna delle due, si ricade sulla regola di prima.
     * A parità di ora tiene la copia di qui, come prima.
     */
    const piuFresca = (loc: Record_, db: Record_): "loc" | "db" | "?" => {
      const tl = Date.parse(String(loc.aggiornatoAt ?? ""));
      const td = Date.parse(String(db.aggiornatoAt ?? ""));
      if (Number.isNaN(td)) return "?";
      if (Number.isNaN(tl)) return "db";
      return td > tl ? "db" : "loc";
    };
    const colonneDellaRiga = new Set(t.colonne.map(([locale]) => locale));
    const fondi = (loc: Record_ | undefined, db: Record_): Record_ => {
      if (!loc) return db;
      if (governo) return db;
      // scritta qui e mai salita: comanda questa, non quella del database —
      // a meno che il timbro dica che quella del database è più fresca
      if (inSospeso.has(String(db.id))) {
        if (piuFresca(loc, db) !== "db") return loc;
        console.info(
          `[sincronizzazione] ${t.tabella}/${String(db.id)}: la copia del database è più recente di quella di qui — vince lei`,
        );
      }
      const out: Record_ = { ...db };
      let recuperato = false;
      for (const [chiave, valore] of Object.entries(loc)) {
        if (colonneDellaRiga.has(chiave)) continue; // colonna: comanda il DB
        const suDb = (db as Record<string, unknown>)[chiave];
        if (
          Array.isArray(valore) &&
          valore.length > 0 &&
          (!Array.isArray(suDb) || suDb.length === 0)
        ) {
          out[chiave] = valore;
          recuperato = true;
        }
      }
      if (recuperato)
        console.info(
          `[sincronizzazione] ${t.tabella}/${String(db.id)}: elenchi ripresi dalla copia locale (il database li aveva vuoti)`,
        );
      return out;
    };
    /**
     * 🪦 CANCELLATA ALTROVE, NON «NUOVA QUI» (10/09/2026).
     *
     * Una riga che sta nel browser ma non nel database può essere due
     * cose: scritta qui e mai salita, oppure CANCELLATA da un collega (o
     * da un'altra scheda, o dall'altro computer dello stesso utente).
     * Prima le si trattava tutte come nuove e si rispingevano su: un
     * compito tolto tornava, e tornava a tutti. Successo a Simone il
     * 10/09: «mi rimette compiti che avevo eliminato o fatto».
     *
     * La ricevuta risponde: se per quella riga c'è una ricevuta, era già
     * arrivata al database — e se ora manca, qualcuno l'ha tolta apposta.
     * Si lascia andare anche qui. Solo le righe SENZA ricevuta sono
     * davvero nuove e salgono.
     */
    const cancellateAltrove: string[] = [];
    /**
     * 🪦 IL RECUPERO DEI TRE GIORNI È STATO TOLTO (24/09/2026).
     *
     * C'era una regola che RIMETTEVA SU di proposito qualunque riga
     * presente qui, con la ricevuta, assente dal database e nata da meno
     * di tre giorni: si presumeva vittima di un buco chiuso il 18/09, e
     * il commento lo diceva chiaro — «se per caso era stata tolta
     * apposta, torna, e la si toglie di nuovo».
     *
     * Ecco perché la mattina si ritrovavano compiti già eliminati: bastava
     * un secondo computer che li avesse ancora in casa. Quel buco è chiuso
     * da sei giorni, e adesso c'è il REGISTRO DELLE CANCELLAZIONI, che
     * risolve la stessa cosa nel modo giusto: una riga tolta lascia la sua
     * lapide e nessuno può più rimandarla su. La toppa ha fatto il suo
     * tempo e faceva più danni di quanti ne evitasse.
     *
     * Resta in piedi il FRENO qui sotto, che è un'altra cosa: quello ferma
     * le sparizioni di massa, che non sono cancellazioni ma guasti.
     */
    let soloLocali = locali.filter((r) => {
      const id = String(r.id);
      if (idDb.has(id)) return false;
      if (confermate?.has(id)) {
        // c'è la ricevuta, quindi era arrivata su e ora non c'è più:
        // qualcuno l'ha tolta apposta. Si lascia andare, non si rispinge.
        cancellateAltrove.push(id);
        return false;
      }
      return true;
    });
    // 🛑 LO STESSO FRENO ANCHE QUI (18/09/2026): se «cancellate altrove»
    // risultano venti righe e più, e sono mezza tabella, non è una pulizia
    // di un collega — è un elenco arrivato monco. Si tengono, e si
    // rispingono: meglio una riga di troppo che un archivio sparito.
    if (
      cancellateAltrove.length >= FRENO_MINIMO &&
      cancellateAltrove.length * 2 >= locali.length
    ) {
      console.error(
        `[sincronizzazione] ${t.tabella}: ${cancellateAltrove.length} righe su ${locali.length} mancherebbero dal database — troppe per una cancellazione voluta: si tengono e si rimandano su`,
      );
      soloLocali = locali.filter((r) => !idDb.has(String(r.id)));
      cancellateAltrove.length = 0;
    }
    if (cancellateAltrove.length > 0)
      console.info(
        `[sincronizzazione] ${t.tabella}: ${cancellateAltrove.length} righe cancellate altrove — tolte anche qui, non si rispingono`,
      );
    const fusi = [
      ...dalDb.map((db) => fondi(localePerId.get(String(db.id)), db)),
      ...soloLocali,
    ];

    /**
     * 🔗 IL COLLEGAMENTO A UNA RIGA CHE NON C'È PIÙ (11/09/2026).
     *
     * Cancellato un prodotto, il database toglie da sé il rimando dai
     * progetti che lo usavano. Il browser invece tiene il codice vecchio e
     * lo rispinge su: il database lo rifiuta, la riga non sale mai e —
     * siccome si spinge in blocco — si ferma l'intera tabella. A Stefano
     * era bastato un progetto per bloccare tutti i suoi progetti.
     *
     * Qui il collegamento morto si toglie anche in locale: si perde il
     * rimando a un prodotto che non esiste più, non il lavoro. Titolo,
     * step, ore e cliente restano dove sono.
     */
    // dal vivo gli elenchi degli altri archivi sono quelli dell'accensione,
    // magari vecchi: non bastano per dire che un collegamento è morto
    for (const legame of dalVivo ? [] : (t.collegamenti ?? [])) {
      const vivi = idPerTabella.get(legame.a);
      // archivio non ancora passato, o arrivato VUOTO: non si tocca niente.
      // Un elenco vuoto non è una prova che quelle righe siano morte, ed è
      // il modo classico per fare un danno grosso partendo da un dato che
      // manca: qui vorrebbe dire scollegare ogni progetto dal suo prodotto.
      if (!vivi || vivi.size === 0) continue;
      const scollegati: string[] = [];
      for (const r of fusi) {
        const v = r[legame.campo];
        if (v == null || v === "") continue;
        if (vivi.has(String(v))) continue;
        scollegati.push(String(v));
        r[legame.campo] = undefined;
      }
      if (scollegati.length > 0)
        console.info(
          `[sincronizzazione] ${t.tabella}: ${scollegati.length} righe puntavano a ${legame.a} che non esistono più (${[...new Set(scollegati)].join(", ")}) — collegamento tolto`,
        );
    }
    idPerTabella.set(
      t.tabella,
      new Set(fusi.map((r) => String(r.id ?? "")).filter(Boolean)),
    );

    // la fotografia parte dal database: così i soloLocali risultano "nuovi"
    // e la prima spinta li porta su (e comprende ANCHE le cancellate per
    // sempre eventualmente risorte nel database: mancando dall'elenco,
    // la spinta le ricancella)
    const foto = new Map<string, string>();
    for (const locale of dalDbTutti) {
      const id = String(locale.id ?? "");
      if (id) foto.set(id, firmaDi(t, locale));
    }
    fotografie.set(t.chiave, foto);

    // il confronto si fa a parità di ordine, per non ricaricare a vuoto
    const stabile = (e: Record_[]) =>
      JSON.stringify(
        [...e].sort((a, b) => String(a.id).localeCompare(String(b.id))),
      );
    if (stabile(fusi) !== stabile(locali)) {
      const testo = JSON.stringify(t.oggetto ? versoOggetto(fusi) : fusi);
      salvaLocale(t.chiave, testo);
      /**
       * 🩹 IL BUCO VERO (18/09/2026, gli appuntamenti spariti a Kristal).
       *
       * Questa scrittura cambia il browser SOTTO ai negozi (gli store),
       * che tengono una copia in memoria letta al primo disegno della
       * pagina — PRIMA che la fusione finisse. La pagina si ricarica da
       * sola solo la PRIMA volta per scheda (`crm-sync-ricaricato`): dalla
       * seconda in poi i negozi restavano con la copia vecchia, senza le
       * righe che la fusione aveva appena portato giù dai colleghi. Al
       * primo salvataggio qualunque — un appuntamento nuovo, un «fatto» —
       * il negozio riscriveva la SUA lista, e quelle righe sparivano dal
       * browser. La spinta, confrontando con la fotografia del database
       * che le aveva, le CANCELLAVA dal database per tutti; e alla ricarica
       * dei colleghi sparivano anche da loro («cancellate altrove»).
       *
       * Qui si avvisano i negozi che il loro archivio è stato riscritto,
       * come fa già `riparaCollegamento`: buttano la copia in memoria e
       * rileggono. Da questo momento nessuna lista vecchia può più essere
       * risalvata sopra a una nuova.
       */
      avvisaScrittaQui(t.chiave, testo);
      cambiatoLocale = true;
    }
    // quello che esiste solo qui (o che localmente è più completo) va su
    // subito: la fotografia parte dal database, quindi ogni differenza
    // locale risulta "da spingere"
    await spingi(t, fusi);
    return true;
  };

  for (const t of TABELLE) {
    if (!(await fondiUna(t, conferme, false))) {
      accesa = false;
      return false;
    }
  }

  // da qui in poi: ogni salvataggio locale viene spinto
  onSalvaLocale((chiave, valore) => {
    const t = TABELLE.find((x) => x.chiave === chiave);
    // si spinge quello che è stato appena salvato, non quello che c'è nel
    // browser: se la memoria è piena i due non coincidono
    if (!t || fermata) return;
    // la spinta si ricorda finché è in volo: l'uscita sicura la aspetta
    const p: Promise<void> = spingi(t, leggiElenco(t, valore))
      .catch(() => undefined)
      .finally(() => inVolo.delete(p));
    inVolo.add(p);
  });

  // ── AGGIORNAMENTO LIVE ──────────────────────────────────────────────
  // Il database ci avvisa dei cambi: se arrivano da un COLLEGA (non sono
  // l'eco di una nostra spinta appena fatta), si accende «novità». Chi ha
  // la scheda in secondo piano, al ritorno la trova già ricaricata; chi
  // ci sta lavorando vede il pulsante e ricarica quando vuole — mai
  // strappargli la pagina di mano mentre scrive.
  // tabella → la sua chiave, per riconoscere l'eco riga per riga
  const tabelle = new Map<string, string>();
  for (const t of TABELLE) {
    tabelle.set(t.tabella, t.pkColonna ?? "id");
    for (const f of t.figli ?? []) tabelle.set(f.tabella, f.pk ?? "id");
  }
  /**
   * 📣 COMUNICAZIONI E NOTIFICHE DAL VIVO (08/12/2026).
   *
   * Prima ogni avviso del database accendeva solo «Novità dai colleghi»:
   * la comunicazione nuova arrivava a chi doveva leggerla soltanto dopo
   * una ricarica — e chi non la faceva non la vedeva né nella campana né
   * nella pagina. Per questi archivi, piccoli e fatti per arrivare subito,
   * si rifà la fusione di quel solo archivio (la stessa dell'accensione,
   * con tutte le sue protezioni) e i negozi si aggiornano da soli: niente
   * pulsante, niente ricarica. Gli altri archivi restano come prima.
   */
  const ARCHIVI_DAL_VIVO: Record<string, string> = {
    ticket: "crm-tickets",
    ticket_commenti: "crm-tickets",
    notifiche: "crm-notifiche",
    // (10/12/2026, piano «stile Jira», task E1) anche i COMPITI (con la
    // loro check-list) e i TIMER DEGLI STEP: un collega che sposta un
    // compito nella Bacheca o avvia il timer di uno step si deve vedere
    // senza ricaricare. Sono archivi di righe piccole; la fusione è la
    // stessa dell'accensione (ricevuta, lapidi, «il DB vince sullo stesso
    // id»), quindi niente di nuovo nel modo di fondere: cambia solo QUANDO
    // la si fa. Per queste tabelle il banner «Novità dai colleghi» non si
    // accende più (il `return` qui sotto, dopo `rifondiDalVivo`). Provato
    // prima sul solo database di prova: se pesasse, basta togliere queste
    // tre righe e si torna al banner.
    compiti: "crm-compiti",
    compito_checklist: "crm-compiti",
    step_timer: "crm-step-timer",
  };
  // Quanto aspettare, per archivio, prima di rifondere: più avvisi di fila
  // diventano un giro solo. Chi non è qui usa ATTESA_DAL_VIVO_BASE. I
  // compiti aspettano un po' di più: spostarne uno manda l'avviso del
  // compito e quelli delle righe della sua check-list (10/12/2026, E1).
  const ATTESA_DAL_VIVO_BASE = 1200;
  const ATTESA_DAL_VIVO: Record<string, number> = {
    "crm-compiti": 2000,
  };
  const fusioneDalVivo = new Map<
    string,
    { timer: ReturnType<typeof setTimeout> | null; inCorso: boolean; ancora: boolean }
  >();
  const rifondiDalVivo = (chiave: string) => {
    const t = TABELLE.find((x) => x.chiave === chiave);
    if (!t) return;
    let s = fusioneDalVivo.get(chiave);
    if (!s) {
      s = { timer: null, inCorso: false, ancora: false };
      fusioneDalVivo.set(chiave, s);
    }
    const st = s;
    // una fusione già in corso: se ne fa un'altra appena finisce
    if (st.inCorso) {
      st.ancora = true;
      return;
    }
    // più avvisi di fila (comunicazione + commento + notifiche) = un giro solo
    if (st.timer) clearTimeout(st.timer);
    st.timer = setTimeout(async () => {
      st.timer = null;
      if (fermata) return;
      st.inCorso = true;
      try {
        // prima arrivano su le spinte di qui ancora in volo: così la
        // fusione non riporta indietro quello che ho appena scritto
        await Promise.all([...inVolo]);
        // la ricevuta è la fotografia in memoria (quella su disco può
        // essere indietro di un secondo): dice cosa è già arrivato su
        const ricevuta = new Map<string, Map<string, string>>([
          [t.chiave, new Map(fotografie.get(t.chiave) ?? [])],
        ]);
        if (!fermata) await fondiUna(t, ricevuta, true);
      } catch (e) {
        console.warn(`[sincronizzazione] ${t.tabella} dal vivo non riuscita`, e);
      } finally {
        st.inCorso = false;
        if (st.ancora) {
          st.ancora = false;
          rifondiDalVivo(chiave);
        }
      }
    }, ATTESA_DAL_VIVO[chiave] ?? ATTESA_DAL_VIVO_BASE);
  };

  const canale = supabase.channel("crm-novita");
  for (const [nome, pk] of tabelle) {
    canale.on(
      "postgres_changes",
      { event: "*", schema: "public", table: nome },
      (avviso: { new?: Record_; old?: Record_ }) => {
        // in uscita non si ricarica più niente
        if (fermata) return;
        // è l'eco di una riga spinta da noi? (la nuova per inserimenti e
        // modifiche, la vecchia per le cancellazioni)
        const riga =
          avviso.new && Object.keys(avviso.new).length > 0
            ? avviso.new
            : avviso.old;
        const k = chiaveRiga(nome, pk, riga);
        if (k) {
          const quando = nostreRighe.get(k);
          if (quando && Date.now() - quando < ECO_MS) return;
        } else if (Date.now() - ultimaSpintaAt < 8000) {
          // senza chiave non si sa di chi è: vale la regola di prima
          return;
        }
        // comunicazioni, notifiche, compiti e timer degli step: entrano da
        // soli, senza ricaricare e senza il banner «Novità dai colleghi»
        const dalVivo = ARCHIVI_DAL_VIVO[nome];
        if (dalVivo) {
          rifondiDalVivo(dalVivo);
          return;
        }
        // scheda in secondo piano: si ricarica SUBITO, così al ritorno è
        // già fresca (prima aspettava il rientro — 24/08/2026)
        if (document.visibilityState === "hidden") {
          window.location.reload();
          return;
        }
        if (!stato.novita) setStato({ novita: true });
      },
    );
  }
  canale.subscribe();

  // tornando sulla scheda con novità in sospeso, si ricarica da soli
  document.addEventListener("visibilitychange", () => {
    if (!fermata && document.visibilityState === "visible" && stato.novita) {
      window.location.reload();
    }
  });

  // se una spinta della fusione è fallita, il rosso resta a video
  if (stato.fase !== "errore") setStato({ fase: "attiva" });
  return cambiatoLocale;
}
