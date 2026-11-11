"use client";
import { spostaInElenco } from "@/lib/nome-azienda-copie";
import { rinominaInElenco } from "@/lib/nome-azienda-copie";

// PIANI MENSILI — la tabella che gli operativi preparano ogni mese e fanno
// approvare al cliente (piano editoriale social, campagne ADS, mail
// marketing, Google Business Profile…).
//
// UNO SCHEMA SOLO per tutti i servizi ricorrenti, come deciso: un nucleo di
// colonne fisso che si riempie in base al servizio, "colonna più colonna
// meno". Ricalca il file Excel che gli operativi usano oggi, TOLTI i doppioni:
// - un solo CONTENUTO per riga (nell'Excel erano 4 colonne di copy, di cui 2
//   nascoste, spesso con lo stesso testo); se un canale vuole un testo suo si
//   aggiunge una variante solo per lui;
// - il giorno della settimana NON si scrive: si ricava dalla data;
// - MEDIA e LINK IMG diventano una cosa sola: il LINK a SharePoint (dentro al
//   CRM non entra nessun file, il localStorage non lo sopporterebbe);
// - la colonna dove si scriveva "ok" sparisce: l'approvazione è lo stato;
// - solo le righe vere, non tutti i giorni del mese anche vuoti.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { getServizioByCodice, eCampagna } from "@/lib/servizi-store";
import {
  SEZIONI_CAMPAGNA_GOOGLE,
  pianoEmail,
  pianoCampagnaGoogle,
  pianoCampagnaSocial,
  type ImpostazioniCampagna,
} from "@/lib/piano-campagna";
import { pianoBlog as pianoDelBlog } from "@/lib/piano-blog";

// ── LE TENDINE, prese dal file dell'utente ──────────────────────────────
// Sono elenchi di partenza. Gli ARGOMENTI dal 29/09/2026 si governano da
// Super Admin (argomenti-piano-store, blocco 61): queste voci restano solo
// come ripiego finché l'anagrafica non è arrivata dal database.
export const ARGOMENTI = [
  "Tecnico",
  "Educativo",
  "Trend di settore",
  "Prodotti/Servizi",
  "Valori",
];
// 29/09/2026, richiesta dell'utente: solo queste quattro. Il blog ha un
// piano tutto suo (vedi `eServizioBlog`); le voci tolte restano visibili
// sulle righe che le avevano già.
export const TIPOLOGIE_POST = ["Immagine", "Reel", "Storie", "Carosello"];

// ── IL PIANO DEL BLOG ─────────────────────────────────────────────────
// Le regole stanno in piano-blog.ts (senza "use client"), perché le usa
// anche l'Excel, che si costruisce sul server.
export { eServizioBlog, pianoBlog, titoloEArticolo } from "@/lib/piano-blog";

// ── IL LINK DELLA CAMPAGNA FATTA FUORI (01/10/2026) ─────────────────────
// Il campo «link della campagna» serve solo dove la campagna vive su un
// portale esterno: l'EMAIL MARKETING (Brevo, Mailchimp del cliente) e le
// CAMPAGNE PUBBLICITARIE (Google Ads, Meta, LinkedIn — contrassegno «È una
// campagna» a catalogo). Sugli altri piani non compare.
export function pianoEmailMarketing(p: Pick<Piano, "servizioNome">): boolean {
  return pianoEmail(p);
}

export function pianoCampagnaPubblicitaria(
  p: Pick<Piano, "servizioNome" | "servizioCodice">,
): boolean {
  const s = p.servizioCodice ? getServizioByCodice(p.servizioCodice) : undefined;
  return s ? eCampagna(s) : /campagna\s+pubblicitaria/i.test(p.servizioNome ?? "");
}
// I CANALI e il testo per canale (01/10/2026) stanno in piano-canali.ts
export {
  CANALI,
  CANALE_META,
  CANALE_PARTENZA,
  testoDelCanale,
  canaliInOrdine,
  testiPerCanale,
  contenutoInChiaro,
} from "@/lib/piano-canali";

// ── STATO DELLA SINGOLA RIGA ────────────────────────────────────────────
// Sono gli stessi cinque della colonna STATO nell'Excel: è già il ciclo di
// approvazione, e sta sulla riga — per questo il cliente può approvare riga
// per riga.
export type StatoRiga =
  | "non_approvato"
  | "da_approvare"
  | "da_programmare"
  | "programmato"
  | "pubblicato";

export const STATI_RIGA: StatoRiga[] = [
  "non_approvato",
  "da_approvare",
  "da_programmare",
  "programmato",
  "pubblicato",
];

export const STATO_RIGA_LABELS: Record<StatoRiga, string> = {
  non_approvato: "Non approvato",
  da_approvare: "Da approvare",
  da_programmare: "Da programmare",
  programmato: "Programmato",
  pubblicato: "Pubblicato",
};

export const STATO_RIGA_BADGE: Record<StatoRiga, string> = {
  non_approvato: "bg-red-100 text-red-700",
  da_approvare: "bg-amber-100 text-amber-800",
  da_programmare: "bg-slate-100 text-slate-600",
  programmato: "bg-blue-100 text-blue-700",
  pubblicato: "bg-emerald-100 text-emerald-700",
};

/** Un pezzo di materiale della riga: un file su SharePoint, oppure
 *  (16/10/2026) una CARTELLA intera, per i caroselli — l'ordine delle
 *  slide lo decide chi le carica, il cliente apre la cartella e le vede. */
export type MaterialeRiga = {
  link: string;
  nome?: string;
  cartella?: boolean;
  tipo?: "immagine" | "video" | "pdf" | "altro";
};

export type RigaPiano = {
  id: string;
  /** Il giorno del contenuto (ISO). Vuoto = riga che vale per tutto il mese,
   *  come il foglio "Campagne Meta" dell'Excel, che non va per giorni. */
  data?: string;
  /** La FINE del periodo (01/10/2026, blocco 64): nei piani delle campagne
   *  Meta e LinkedIn un annuncio va «dal … al …»; `data` resta l'inizio. */
  dataFine?: string;
  argomento?: string;
  /** UN testo solo. Le varianti per canale si aggiungono solo se servono. */
  contenuto?: string;
  varianti?: Record<string, string>;
  /** Link al file su SharePoint: il materiale sta nelle cartelle del cliente
   *  e da qui si collega, senza copiare niente dentro al CRM. */
  linkMedia?: string;
  nomeMedia?: string;
  /** PIÙ IMMAGINI PER RIGA (25/08/2026, per i caroselli): l'elenco completo
   *  del materiale. La prima resta specchiata in linkMedia/nomeMedia, così
   *  PDF, Excel e vecchi dati continuano a funzionare senza sapere niente. */
  media?: MaterialeRiga[];
  hashtag?: string;
  tipologia?: string;
  canali?: string[];
  /** Dove porta il contenuto (link di destinazione). */
  url?: string;
  /** Note NOSTRE, per gli operativi. */
  note?: string;
  stato: StatoRiga;
  // ── il giro col cliente, riga per riga ──
  /** La spunta del cliente su QUESTA riga. */
  approvataDalCliente?: boolean;
  /** Le sue osservazioni o modifiche su questa riga. */
  noteCliente?: string;
  // ── timbri per le statistiche (li mette il CRM, non si scrivono) ──
  programmatoAt?: string;
  pubblicatoAt?: string;
  fattoDaId?: string;
  fattoDaNome?: string;
};

// ── STATO DEL PIANO INTERO ──────────────────────────────────────────────
export type StatoPiano =
  | "bozza" // si sta preparando
  | "inviato" // mandato al cliente, si attende l'ok
  | "da_rivedere" // il cliente ha chiesto modifiche
  | "approvato" // ok del cliente, esplicito
  | "approvato_scaduto"; // nessuna risposta entro la scadenza: vale come ok

export const STATO_PIANO_LABELS: Record<StatoPiano, string> = {
  bozza: "In preparazione",
  inviato: "Mandato al cliente",
  da_rivedere: "Modifiche chieste dal cliente",
  approvato: "Approvato dal cliente",
  approvato_scaduto: "Approvato per scadenza",
};

export const STATO_PIANO_BADGE: Record<StatoPiano, string> = {
  bozza: "bg-slate-100 text-slate-600",
  inviato: "bg-blue-100 text-blue-700",
  da_rivedere: "bg-amber-100 text-amber-800",
  approvato: "bg-emerald-100 text-emerald-700",
  approvato_scaduto: "bg-emerald-50 text-emerald-700",
};

/** Il piano è approvato, in un modo o nell'altro? */
export function pianoOk(p: Piano): boolean {
  return p.stato === "approvato" || p.stato === "approvato_scaduto";
}

export type Piano = {
  id: string;
  /** Il giro mensile (Lavoro) di cui questo piano è il piano. */
  lavoroId: string;
  clienteId?: string;
  clienteNome: string;
  servizioCodice?: string;
  servizioNome: string;
  /** Il mese di LAVORO che il piano copre, "2026-10". */
  mese: string;
  righe: RigaPiano[];
  /** L'ORDINE SCELTO A MANO (21/10/2026, blocco 104): le operative hanno
   *  trascinato le righe dove volevano, quindi il piano non si riordina più
   *  da solo per data (le righe nuove però vanno vicino alla loro data). */
  ordineManuale?: boolean;
  stato: StatoPiano;
  /** L'OBIETTIVO del piano (19/08/2026, dal PED aziendale): lead generation,
   *  visibilità, nuovi rivenditori… Dice al cliente e a chi lavora PERCHÉ
   *  si pubblica quello che c'è nelle righe. */
  obiettivo?: string;
  /** LA CAMPAGNA FATTA FUORI (27/08/2026): per i piani di mail marketing /
   *  newsletter la campagna vive su un portale esterno (Brevo, Mailchimp…).
   *  Qui si incolla il suo indirizzo, così anche riaprendo il piano tra un
   *  anno la si ritrova con un click. Colonna `link_campagna` (blocco 21). */
  linkCampagna?: string;
  /** LE IMPOSTAZIONI DELLA CAMPAGNA GOOGLE (01/10/2026): budget, date,
   *  strategia, landing, località. Colonna jsonb `campagna` (blocco 64).
   *  Le sezioni dell'annuncio stanno nelle righe (vedi piano-campagna). */
  campagna?: ImpostazioniCampagna;
  /** Nota generale del cliente (oltre a quelle riga per riga). */
  noteCliente?: string;
  /** Il GETTONE del link univoco per il cliente (24/08/2026): con questo
   *  apre /piano-cliente/<gettone> e risponde online, senza Excel. */
  tokenCliente?: string;
  /** La firma scritta dal cliente nel modulo online. */
  firmaCliente?: string;
  // (Le tappe copiate dal giro sono state tolte il 28/08/2026 insieme al
  // «15 + 5»: il piano non ha più scadenze proprie.)
  // ── TIMBRI: da questi escono le statistiche (puntualità di invio, tempo di
  // risposta del cliente, quanti giri di modifiche, % approvata al primo
  // invio). Li mette il CRM da sé, non si scrivono a mano.
  creatoAt: string;
  inviatoAt?: string;
  /** IL LINK COPIATO (05/11/2026, richiesta dell'utente): «Copia link
   *  cliente» si segna, così nei report si vede che il piano è partito
   *  anche quando lo si manda da fuori. Non dice se poi è stato spedito.
   *  Colonne `link_copiato_at`, `link_copiato_da_nome` (blocco 122). */
  linkCopiatoAt?: string;
  linkCopiatoDaNome?: string;
  rispostaAt?: string;
  approvatoAt?: string;
  giriDiModifiche: number;
  creatoDaId?: string;
  creatoDaNome?: string;
};

const KEY = "crm-piani";
const EMPTY: Piano[] = [];
let cache: Piano[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Piano[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Piano[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Piano[]) {
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

/** Riga nuova e vuota, pronta da compilare. */
export function rigaVuota(data?: string): RigaPiano {
  return { id: crypto.randomUUID(), data, stato: "da_approvare" };
}

/**
 * IL PIANO DI UN GIRO, creandolo solo se non c'è ancora. Il controllo si fa
 * qui sul dato FRESCO, non sull'elenco già letto da React: aprendo la pagina,
 * l'effetto poteva partire due volte e nascevano due piani per lo stesso mese.
 */
export function trovaOCreaPiano(p: Parametri): Piano {
  const esistente = read().find((x) => x.lavoroId === p.lavoroId);
  return esistente ?? creaPiano(p);
}

type Parametri = {
  lavoroId: string;
  clienteId?: string;
  clienteNome: string;
  servizioCodice?: string;
  servizioNome: string;
  mese: string;
  creatoDaId?: string;
  creatoDaNome?: string;
};

export function creaPiano(p: Parametri): Piano {
  const item: Piano = {
    ...p,
    id: crypto.randomUUID(),
    righe: [],
    stato: "bozza",
    creatoAt: new Date().toISOString(),
    giriDiModifiche: 0,
  };
  write([item, ...read()]);
  return item;
}

export function updatePiano(id: string, patch: Partial<Piano>) {
  write(read().map((p) => (p.id === id ? { ...p, ...patch } : p)));
}

export function removePiano(id: string) {
  write(read().filter((p) => p.id !== id));
}

/**
 * Via i piani dei progetti eliminati (27/08/2026): serve alla cancellazione
 * di un preventivo accettato — cadono i progetti e con loro i piani dei
 * giri, righe comprese. Torna quanti piani sono stati tolti.
 */
/** L'AZIENDA RINOMINATA (07/10/2026): anche i suoi piani (il nome va nel
 *  PDF e nel modulo del cliente). Cambia solo il nome. */
export function rinominaClienteNeiPiani(lavoroIds: string[], nome: string) {
  if (!nome.trim() || lavoroIds.length === 0) return;
  const suoi = new Set(lavoroIds);
  const tutti = read();
  if (!tutti.some((p) => suoi.has(p.lavoroId) && p.clienteNome !== nome)) return;
  write(
    tutti.map((p) =>
      suoi.has(p.lavoroId) && p.clienteNome !== nome ? { ...p, clienteNome: nome } : p,
    ),
  );
}

/** IL PREVENTIVO PASSATO A UN'ALTRA AZIENDA (09/10/2026, caso Unione Sportiva
 *  Novese finita sotto Creattiva): i piani dei suoi progetti la seguono. */
export function spostaClienteNeiPiani(
  lavoroIds: string[],
  clienteId: string | undefined,
  nome: string,
) {
  if (lavoroIds.length === 0) return;
  const suoi = new Set(lavoroIds);
  const tutti = read();
  const cambia = (p: (typeof tutti)[number]) =>
    suoi.has(p.lavoroId) &&
    (p.clienteNome !== nome || (!!clienteId && p.clienteId !== clienteId));
  if (!tutti.some(cambia)) return;
  write(
    tutti.map((p) =>
      cambia(p)
        ? { ...p, clienteNome: nome, ...(clienteId ? { clienteId } : {}) }
        : p,
    ),
  );
}

/** Il tipo di piano che un nome di servizio decide (social, blog, email,
 *  campagna Google, campagna Meta/LinkedIn). */
function tipoDiPiano(nome: string): string {
  const p = { servizioNome: nome };
  return [pianoDelBlog(p), pianoEmail(p), pianoCampagnaGoogle(p), pianoCampagnaSocial(p)].join("|");
}

/** LA VOCE RINOMINATA (07/10/2026): il piano del progetto prende il nome
 *  nuovo, ma SOLO se il tipo di piano resta lo stesso — cambiare tipo
 *  rimescolerebbe colonne e sezioni di un piano magari già scritto. */
export function rinominaServizioNelPiano(lavoroId: string, nome: string) {
  const tutti = read();
  const p = tutti.find((x) => x.lavoroId === lavoroId);
  if (!p || p.servizioNome === nome) return;
  if (tipoDiPiano(p.servizioNome ?? "") !== tipoDiPiano(nome)) return;
  write(tutti.map((x) => (x.id === p.id ? { ...x, servizioNome: nome } : x)));
}

/** I piani dei progetti spostati su un altro prodotto (10/11/2026). */
export function spostaServizioNeiPiani(lavoroIds: string[], codice: string, nome?: string) {
  const ids = new Set(lavoroIds);
  const tutti = read();
  if (!tutti.some((p) => ids.has(p.lavoroId) && p.servizioCodice !== codice)) return;
  write(
    tutti.map((p) =>
      ids.has(p.lavoroId) ? { ...p, servizioCodice: codice, ...(nome ? { servizioNome: nome } : {}) } : p,
    ),
  );
}

export function rimuoviPianiDeiProgetti(lavoroIds: string[]): number {
  const morti = new Set(lavoroIds);
  const tutti = read();
  const vivi = tutti.filter((p) => !morti.has(p.lavoroId));
  if (vivi.length !== tutti.length) write(vivi);
  return tutti.length - vivi.length;
}

// ── LE RIGHE ────────────────────────────────────────────────────────────

/** Aggiorna le impostazioni della campagna (01/10/2026). */
export function updateCampagna(
  pianoId: string,
  patch: Partial<ImpostazioniCampagna>,
) {
  write(
    read().map((p) =>
      p.id === pianoId ? { ...p, campagna: { ...p.campagna, ...patch } } : p,
    ),
  );
}

/**
 * LE SEZIONI FISSE DELLA CAMPAGNA GOOGLE (01/10/2026): una riga per
 * sezione, in «argomento». Si aggiungono quelle che mancano e si tolgono
 * le righe VUOTE che non sono sezioni (il piano nato con la tabella dei
 * social ne aveva una). Una riga non vuota fuori sezione resta: non si
 * butta niente di scritto. Non fa niente se è già tutto a posto.
 */
export function assicuraSezioniCampagna(pianoId: string) {
  const p = read().find((x) => x.id === pianoId);
  if (!p) return;
  const nomi = SEZIONI_CAMPAGNA_GOOGLE.map((x) => x.nome);
  const vuotaFuori = (r: RigaPiano) =>
    !nomi.includes(r.argomento ?? "") &&
    !r.contenuto?.trim() &&
    !r.note?.trim() &&
    !r.noteCliente?.trim();
  const mancano = nomi.filter((n) => !p.righe.some((r) => r.argomento === n));
  const daTogliere = p.righe.filter(vuotaFuori);
  if (mancano.length === 0 && daTogliere.length === 0) return;
  const righe = [
    ...p.righe.filter((r) => !vuotaFuori(r)),
    ...mancano.map((n) => ({ ...rigaVuota(), argomento: n })),
  ].sort(
    (a, b) =>
      (nomi.indexOf(a.argomento ?? "") + 1 || 99) -
      (nomi.indexOf(b.argomento ?? "") + 1 || 99),
  );
  write(read().map((x) => (x.id === pianoId ? { ...x, righe } : x)));
}

export function addRigaPiano(pianoId: string, data?: string): RigaPiano {
  const riga = rigaVuota(data);
  write(
    read().map((p) =>
      p.id === pianoId ? { ...p, righe: [...p.righe, riga] } : p,
    ),
  );
  return riga;
}

export function updateRigaPiano(
  pianoId: string,
  rigaId: string,
  patch: Partial<RigaPiano>,
) {
  write(
    read().map((p) =>
      p.id === pianoId
        ? {
            ...p,
            righe: p.righe.map((r) =>
              r.id === rigaId ? { ...r, ...patch } : r,
            ),
          }
        : p,
    ),
  );
}

// ── L'ORDINE DELLE RIGHE (21/10/2026, richiesta delle operative) ──────
// Una riga nuova finiva sempre in fondo, anche con una data di prima.
// Ora le righe stanno in ordine di data (quelle senza data in fondo); chi
// vuole le trascina dove preferisce, e da lì il piano tiene quell'ordine.

const dataDi = (r: RigaPiano) => r.data ?? "";

/** Le righe in ordine di data, senza rimescolare quelle dello stesso giorno. */
export function righePerData(righe: RigaPiano[]): RigaPiano[] {
  return righe
    .map((r, i) => ({ r, i }))
    .sort((a, b) => {
      const da = dataDi(a.r);
      const db = dataDi(b.r);
      if (!da !== !db) return da ? -1 : 1; // senza data in fondo
      return da.localeCompare(db) || a.i - b.i;
    })
    .map((x) => x.r);
}

export function inOrdineDiData(righe: RigaPiano[]): boolean {
  return righePerData(righe).every((r, i) => r.id === righe[i].id);
}

/** Rimette tutto il piano in ordine di data (e torna «automatico»). */
export function ordinaPianoPerData(pianoId: string) {
  write(
    read().map((p) =>
      p.id === pianoId
        ? { ...p, righe: righePerData(p.righe), ordineManuale: false }
        : p,
    ),
  );
}

/** Una riga sola al suo posto per data, senza toccare l'ordine delle
 *  altre (vale anche nei piani ordinati a mano). */
export function mettiRigaAlPosto(pianoId: string, rigaId: string) {
  const p = read().find((x) => x.id === pianoId);
  const riga = p?.righe.find((r) => r.id === rigaId);
  if (!p || !riga) return;
  const altre = p.righe.filter((r) => r.id !== rigaId);
  const d = dataDi(riga);
  const dove = d
    ? altre.findIndex((r) => !dataDi(r) || dataDi(r) > d)
    : -1;
  const righe =
    dove < 0 ? [...altre, riga] : [...altre.slice(0, dove), riga, ...altre.slice(dove)];
  if (righe.every((r, i) => r.id === p.righe[i].id)) return; // già lì
  write(read().map((x) => (x.id === pianoId ? { ...x, righe } : x)));
}

/** IL TRASCINAMENTO: la riga va prima (o dopo) di quella su cui la si
 *  lascia, e il piano tiene l'ordine scelto. */
export function spostaRigaPiano(
  pianoId: string,
  rigaId: string,
  versoId: string,
  dopo: boolean,
) {
  if (rigaId === versoId) return;
  const p = read().find((x) => x.id === pianoId);
  const riga = p?.righe.find((r) => r.id === rigaId);
  if (!p || !riga) return;
  const altre = p.righe.filter((r) => r.id !== rigaId);
  const i = altre.findIndex((r) => r.id === versoId);
  if (i < 0) return;
  const dove = dopo ? i + 1 : i;
  const righe = [...altre.slice(0, dove), riga, ...altre.slice(dove)];
  write(
    read().map((x) =>
      x.id === pianoId ? { ...x, righe, ordineManuale: true } : x,
    ),
  );
}

export function removeRigaPiano(pianoId: string, rigaId: string) {
  write(
    read().map((p) =>
      p.id === pianoId
        ? { ...p, righe: p.righe.filter((r) => r.id !== rigaId) }
        : p,
    ),
  );
}

// ── IL GIRO COL CLIENTE ─────────────────────────────────────────────────

/** «Copia link cliente»: si segna quando e chi (05/11/2026). */
export function segnaLinkCopiato(pianoId: string, daNome?: string) {
  updatePiano(pianoId, {
    linkCopiatoAt: new Date().toISOString(),
    linkCopiatoDaNome: daNome,
  });
}

/** Mandato al cliente: si timbra la data e le righe passano "da approvare". */
export function segnaInviato(pianoId: string) {
  const ora = new Date().toISOString();
  write(
    read().map((p) =>
      p.id === pianoId
        ? {
            ...p,
            stato: "inviato",
            inviatoAt: p.inviatoAt ?? ora, // il PRIMO invio non si perde
            righe: p.righe.map((r) =>
              r.stato === "non_approvato" || r.stato === "da_approvare"
                ? { ...r, stato: "da_approvare" }
                : r,
            ),
          }
        : p,
    ),
  );
}

/**
 * L'OK del cliente. `perScadenza` distingue l'approvazione tacita — il
 * cliente non ha risposto in tempo e operativamente si dà per dato — da
 * quella vera: si vede solo nelle statistiche, ma il giorno che qualcuno
 * contesta un contenuto fa la differenza.
 * Le righe che il cliente NON ha spuntato restano indietro.
 * Dal 01/10/2026 (decisione dell'utente) lo STATO delle righe non lo tocca
 * più nessuno in automatico: è un appunto degli operativi. Conta solo
 * l'Approvato SI/NO del cliente.
 */
export function segnaApprovato(pianoId: string, perScadenza = false) {
  const ora = new Date().toISOString();
  write(
    read().map((p) =>
      p.id === pianoId
        ? {
            ...p,
            stato: perScadenza ? "approvato_scaduto" : "approvato",
            rispostaAt: perScadenza ? p.rispostaAt : (p.rispostaAt ?? ora),
            approvatoAt: p.approvatoAt ?? ora,
            righe: p.righe.map((r) =>
              // con l'ok tacito valgono tutte; con l'ok vero solo le spuntate
              perScadenza || r.approvataDalCliente !== false
                ? { ...r, approvataDalCliente: true }
                : r,
            ),
          }
        : p,
    ),
  );
}

/** Il cliente ha chiesto modifiche: si conta il giro e si torna a lavorarci. */
export function segnaDaRivedere(pianoId: string, note?: string) {
  const ora = new Date().toISOString();
  write(
    read().map((p) =>
      p.id === pianoId
        ? {
            ...p,
            stato: "da_rivedere",
            rispostaAt: ora,
            giriDiModifiche: p.giriDiModifiche + 1,
            noteCliente: note ?? p.noteCliente,
          }
        : p,
    ),
  );
}

// ── LETTURA ─────────────────────────────────────────────────────────────

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function usePiani(): Piano[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/** Il piano di un giro mensile (ce n'è uno solo per giro). */
export function pianoDiLavoro(lavoroId: string): Piano | undefined {
  return read().find((p) => p.lavoroId === lavoroId);
}

/** Quante righe aspettano ancora l'ok del cliente: quelle senza SI né NO
 *  (dal 01/10/2026 lo Stato della riga è libero e non conta). */
export function righeDaApprovare(p: Piano): number {
  return p.righe.filter((r) => r.approvataDalCliente == null).length;
}

/** TUTTO il materiale di una riga, vecchi dati compresi: l'elenco `media`
 *  se c'è, altrimenti il singolo linkMedia di prima. */
export function mediaDiRiga(
  r: Pick<RigaPiano, "media" | "linkMedia" | "nomeMedia">,
): MaterialeRiga[] {
  if (r.media && r.media.length > 0) return r.media.filter((m) => m.link);
  return r.linkMedia ? [{ link: r.linkMedia, nome: r.nomeMedia }] : [];
}

/** L'AZIENDA RINOMINATA (13/10/2026): il nome nuovo anche in i piani (anche quelli il cui progetto non porta l'azienda).
 *  Con `prova` conta soltanto (il riquadro di conferma lo mostra prima). */
export function rinominaAziendaInPiani(
  aziendaId: string,
  nuovo: string,
  vecchio: string,
  prova = false,
): number {
  const { next, n } = rinominaInElenco(read(), aziendaId, nuovo, vecchio, [{ id: "clienteId", nome: "clienteNome" }]);
  if (n > 0 && !prova) write(next);
  return n;
}

/** LA CARTELLA RINOMINATA (13/10/2026): le grafiche agganciate alle righe
 *  tengono il percorso della cartella del cliente dentro il link. Se la
 *  cartella cambia nome, i link che cominciano col vecchio indirizzo
 *  passano al nuovo (con `prova` si contano soltanto). I link di
 *  condivisione non hanno il percorso e non c'entrano. */
export function riscriviLinkCartellaNeiPiani(
  vecchio: string,
  nuovo: string,
  prova = false,
): number {
  const da = vecchio.replace(/\/$/, "") + "/";
  const a = nuovo.replace(/\/$/, "") + "/";
  if (da === a) return 0;
  const sposta = (l?: string) => (l && l.startsWith(da) ? a + l.slice(da.length) : l);
  let n = 0;
  const next = read().map((p) => {
    let cambiato = false;
    const righe = p.righe.map((r) => {
      const media = r.media?.map((m) => {
        const link = sposta(m.link) ?? m.link;
        if (link === m.link) return m;
        n++;
        cambiato = true;
        return { ...m, link };
      });
      const linkMedia = sposta(r.linkMedia);
      if (linkMedia !== r.linkMedia && !r.media?.length) n++;
      if (media === r.media && linkMedia === r.linkMedia) return r;
      cambiato = true;
      return { ...r, media, linkMedia };
    });
    return cambiato ? { ...p, righe } : p;
  });
  if (n > 0 && !prova) write(next);
  return n;
}

/** L'UNIONE DI DUE AZIENDE (13/10/2026): i piani del doppione passano
 *  all'azienda che resta. Con `prova` conta soltanto. */
export function spostaAziendaInPiani(
  daId: string,
  inId: string,
  nome: string,
  prova = false,
): number {
  const { next, n } = spostaInElenco(read(), daId, inId, nome, [{ id: "clienteId", nome: "clienteNome" }]);
  if (n > 0 && !prova) write(next);
  return n;
}
