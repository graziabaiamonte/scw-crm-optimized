"use client";

// 📦 GLI ORDINI AI FORNITORI (14/11/2026, richiesta dell'utente: «una zona
// che serve a me per creare le richieste ordine del fornitore», sul modello
// del cartaceo «Ordine FSW 0034 del 4/02/2025»).
//
// Un ORDINE è la richiesta che Scalaweb manda a un fornitore: chi (un'azienda
// dell'anagrafica), cosa (una o più voci con data, consegna e importo), come
// si paga, e i testi fissi del modello (termini e condizioni, programma
// ProFast). Il PDF lo disegna `ordine-pdf.ts`.
//
// LA NUMERAZIONE riparte da FSW 0045/2026 (14/11/2026, decisione dell'utente:
// fra i fogli fatti a mano c'è già il FSW 0044 del 21/07/2026). Il numero
// non si azzera a inizio anno (i fogli del 2025 e del 2026 vanno di
// seguito); dopo la barra si scrive l'anno della data dell'ordine. Il numero si prende quando l'ordine nasce;
// il database rifiuta due ordini con lo stesso numero.
//
// L'ORDINE È LEGATO AL PREVENTIVO mandato al cliente (richiesta dell'utente,
// stesso giorno: «tracciare ordine - preventivo, e nei report economici la
// somma degli ordini in aggravio sul preventivo»). Chi crea un ordine sceglie
// prima il preventivo (o «senza preventivo»); da lì il cliente. A ogni
// salvataggio il CRM scrive da solo il COSTO dell'ordine (tipo «Fornitore
// esterno», importo netto) fra i costi di quel preventivo e di quel cliente:
// lo contano margine della commessa, Redditività, Control Room e conto del
// cliente. Un ordine annullato o eliminato toglie il suo costo.
//
// L'ORDINE CONDIZIONATO (stesso giorno, richiesta dell'utente): si può fare
// un ordine anche per un preventivo NON ancora accettato (da finire, pronto,
// inviato) — serve a farsi fare l'offerta dal collaboratore e sistemare le
// cifre del preventivo prima di mandarlo. Finché il cliente non accetta:
//  · nel PDF c'è la clausola «sarà accettato da Scalaweb e messo in
//    produzione solo se il cliente finale accetta il preventivo»;
//  · il costo NON entra nei report (lo scrive il motore degli ordini appena
//    il preventivo passa ad «Accettato SÌ»). Nel preventivo e nell'ordine si
//    vede comunque il margine previsto.
//
// Nel database: `ordini_fornitori` (blocco 132), solo la Proprietà.
// I testi fissi e il timbro con la firma: `ordini_modello`, solo la Proprietà.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { timbra } from "@/lib/timbro";
import { firma } from "@/lib/team-store";
import { addCosto, costiDi, removeCosto, updateCosto, type Costo } from "@/lib/costi-store";
import { getInviato, statoPreventivo } from "@/lib/archivio-preventivi-store";

// GLI STATI SEGUONO IL GIRO (14/11/2026, blocco 134): prima si chiede
// l'offerta al fornitore, poi la si riceve, poi si conferma l'ordine.
// «inviato» e «accettato» sono i nomi di prima: valgono come «confermato».
export type StatoOrdine =
  | "bozza"
  | "offerta_richiesta"
  | "offerta_ricevuta"
  | "confermato"
  | "consegnato"
  | "fatturato"
  | "pagato"
  | "annullato"
  | "inviato"
  | "accettato";

/** Gli stati che si scelgono dalla tendina, in ordine di giro. */
export const STATI_ORDINE: StatoOrdine[] = [
  "bozza",
  "offerta_richiesta",
  "offerta_ricevuta",
  "confermato",
  "consegnato",
  "fatturato",
  "pagato",
  "annullato",
];

/** I nomi di prima diventano «confermato». */
export const statoDi = (o: Pick<Ordine, "stato">): StatoOrdine =>
  o.stato === "inviato" || o.stato === "accettato" ? "confermato" : o.stato;

export const STATO_ORDINE_LABEL: Record<StatoOrdine, string> = {
  bozza: "Bozza",
  offerta_richiesta: "Offerta richiesta",
  offerta_ricevuta: "Offerta ricevuta",
  confermato: "Confermato",
  consegnato: "Consegnato",
  fatturato: "Fatturato",
  pagato: "Pagato",
  annullato: "Annullato",
  inviato: "Confermato",
  accettato: "Confermato",
};

export const STATO_ORDINE_COLORE: Record<StatoOrdine, string> = {
  bozza: "bg-slate-100 text-slate-700",
  offerta_richiesta: "bg-sky-100 text-sky-800",
  offerta_ricevuta: "bg-cyan-100 text-cyan-800",
  confermato: "bg-indigo-100 text-indigo-800",
  consegnato: "bg-amber-100 text-amber-800",
  fatturato: "bg-violet-100 text-violet-800",
  pagato: "bg-emerald-100 text-emerald-800",
  annullato: "bg-red-100 text-red-700",
  inviato: "bg-indigo-100 text-indigo-800",
  accettato: "bg-indigo-100 text-indigo-800",
};

/** Quale documento si manda al fornitore: la richiesta o la conferma. */
export type DocumentoOrdine = "richiesta" | "conferma";

// IL PAGAMENTO (16/11/2026, blocco 138, richiesta dell'utente: «che il
// pagamento si possa dividere in più rate / una tantum o mensilità
// rinnovabile per 1 mese, 2 mesi, 3 mesi… fino a 24»):
//  · una tantum: un pagamento solo
//  · a rate: il totale diviso in rate mensili uguali (2–24)
//  · mensile rinnovabile: gli importi delle voci sono il CANONE DEL MESE,
//    pagato ogni mese per 1–24 mesi, poi si può rinnovare
// «periodico» è il nome di prima: resta leggibile, non si sceglie più.
export type Pagamento = "unatantum" | "rate" | "mensile" | "periodico";

/** I pagamenti che si scelgono dalla tendina. */
export const PAGAMENTI: Pagamento[] = ["unatantum", "rate", "mensile"];

export const PAGAMENTO_LABEL: Record<Pagamento, string> = {
  unatantum: "Una tantum (pagamento unico)",
  rate: "A rate",
  mensile: "Mensile rinnovabile",
  periodico: "Periodico",
};

/** Fino a quante rate o mensilità. */
export const MAX_RATE = 24;

/** Una voce dell'ordine: una riga della tabella del PDF. */
export type VoceOrdine = {
  id: string;
  /** la colonna «Tipo» del modello: cosa si chiede */
  descrizione: string;
  /** "YYYY-MM-DD": la data della voce (la colonna «Data») */
  data?: string;
  /** "YYYY-MM-DD": entro quando va consegnato */
  consegna?: string;
  /** € netti, IVA esclusa (col pagamento mensile: al mese) */
  importo: number;
  /** la voce del preventivo da cui viene (16/11/2026) */
  rigaId?: string;
};

export type Ordine = {
  id: string;
  /** 45 → «FSW 0045/2026» (l'anno è quello della data) */
  numero: number;
  /** "YYYY-MM-DD" */
  data: string;
  fornitoreId?: string;
  /** il nome com'era alla creazione: il PDF legge quello aggiornato */
  fornitoreNome?: string;
  /** il cliente per cui serve il lavoro (facoltativo) */
  aziendaId?: string;
  aziendaNome?: string;
  /** il preventivo mandato al cliente a cui è legato l'ordine */
  preventivoId?: string;
  /** la voce di quel preventivo: il campo di prima, quando se ne poteva
   *  scegliere una sola. Si legge con `vociDelPreventivo`. */
  rigaId?: string;
  /** LE VOCI DEL PREVENTIVO che fa il fornitore (16/11/2026, blocco 138:
   *  «un fornitore può fare tutto o solo alcuni servizi»). Vuoto = tutta
   *  la commessa. */
  rigaIds?: string[];
  voci: VoceOrdine[];
  /** aliquota IVA in percentuale (22) */
  iva: number;
  pagamento: Pagamento;
  /** quante rate (a rate) o quante mensilità (mensile): 1–24 */
  rate?: number;
  /** "YYYY-MM-DD": la prima rata o il primo mese; vuoto = la data dell'ordine */
  pagamentoDal?: string;
  /** la nota sotto le voci; vuota = quella del modello */
  note?: string;
  /** stampa la pagina del programma ProFast */
  proFast: boolean;
  /** RICHIESTA D'OFFERTA (blocco 134): vero = gli importi delle voci si
   *  stampano come «prezzo proposto» da Scalaweb (il fornitore lo accetta
   *  firmando); falso = colonna in bianco, la compila il fornitore */
  rdoConPrezzi?: boolean;
  /** "YYYY-MM-DD": entro quando il fornitore manda l'offerta */
  offertaEntro?: string;
  stato: StatoOrdine;
  /** "YYYY-MM-DD": quando il fornitore ha consegnato davvero */
  consegnatoIl?: string;
  creatoDaId?: string;
  creatoDaNome?: string;
  createdAt: string;
  aggiornatoAt?: string;
};

/** L'ultimo ordine fatto a mano è il FSW 0044: si riparte dal 45. */
export const PRIMO_NUMERO = 45;

/** «FSW 0045/2026»: il numero e l'anno della data dell'ordine. */
export const codiceOrdine = (o: Pick<Ordine, "numero" | "data">) =>
  `FSW ${String(o.numero).padStart(4, "0")}/${(o.data || new Date().toISOString()).slice(0, 4)}`;

const tondo = (n: number) => Math.round(n * 100) / 100;

export function imponibileOrdine(o: Pick<Ordine, "voci">): number {
  return tondo(o.voci.reduce((t, v) => t + (Number(v.importo) || 0), 0));
}

export function ivaOrdine(o: Pick<Ordine, "voci" | "iva">): number {
  return tondo((imponibileOrdine(o) * (Number(o.iva) || 0)) / 100);
}

export function totaleOrdine(o: Pick<Ordine, "voci" | "iva">): number {
  return tondo(imponibileOrdine(o) + ivaOrdine(o));
}

/** Le voci del preventivo scelte (anche dagli ordini di prima, che ne
 *  avevano una sola). Vuoto = tutta la commessa. */
export function vociDelPreventivo(o: Pick<Ordine, "rigaIds" | "rigaId">): string[] {
  if (o.rigaIds?.length) return o.rigaIds;
  return o.rigaId ? [o.rigaId] : [];
}

/** Quante rate (2–24) o mensilità (1–24); una tantum: 1. */
export function numeroRate(o: Pick<Ordine, "pagamento" | "rate">): number {
  if (o.pagamento !== "rate" && o.pagamento !== "mensile") return 1;
  const minimo = o.pagamento === "rate" ? 2 : 1;
  const n = Math.round(Number(o.rate) || 0) || (o.pagamento === "rate" ? 2 : 12);
  return Math.min(MAX_RATE, Math.max(minimo, n));
}

/** Quanto vale tutto l'ordine: col pagamento mensile il canone × i mesi. */
export function valoreOrdine(o: Pick<Ordine, "voci" | "pagamento" | "rate">): number {
  return o.pagamento === "mensile" ? tondo(imponibileOrdine(o) * numeroRate(o)) : imponibileOrdine(o);
}

/** "2026-11-30" + 3 mesi → "2027-02-28" (il giorno si ferma a fine mese). */
export function piuMesi(g: string, mesi: number): string {
  const [a, m, d] = g.split("-").map(Number);
  const tot = a * 12 + (m - 1) + mesi;
  const anno = Math.floor(tot / 12);
  const mese = (tot % 12) + 1;
  const fine = new Date(Date.UTC(anno, mese, 0)).getUTCDate();
  return `${anno}-${String(mese).padStart(2, "0")}-${String(Math.min(d, fine)).padStart(2, "0")}`;
}

/**
 * I PAGAMENTI DELL'ORDINE, uno per rata o per mese: data e importo netto.
 * Le rate dividono il totale in parti uguali (i centesimi che avanzano
 * vanno sull'ultima), una al mese; il mensile ripete il canone ogni mese.
 */
export function pianoPagamenti(
  o: Pick<Ordine, "voci" | "pagamento" | "rate" | "pagamentoDal" | "data">,
): { data: string; importo: number }[] {
  const dal = o.pagamentoDal || o.data;
  const n = numeroRate(o);
  const imp = imponibileOrdine(o);
  if (o.pagamento === "mensile") return Array.from({ length: n }, (_, i) => ({ data: piuMesi(dal, i), importo: imp }));
  if (o.pagamento !== "rate") return [{ data: dal, importo: imp }];
  const rata = Math.floor((imp / n) * 100) / 100;
  return Array.from({ length: n }, (_, i) => ({
    data: piuMesi(dal, i),
    importo: i === n - 1 ? tondo(imp - rata * (n - 1)) : rata,
  }));
}

const euro = (n: number) =>
  `${n.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const giorno = (g: string) => g.split("-").reverse().join("/");

/** La riga «Modalità di pagamento» del PDF (e della scheda). Senza cifre
 *  per la richiesta d'offerta coi prezzi in bianco: il prezzo lo fa il
 *  fornitore, non deve leggerlo nel pagamento. */
export function testoPagamento(
  o: Pick<Ordine, "voci" | "pagamento" | "rate" | "pagamentoDal" | "data">,
  conCifre = true,
): string {
  const piano = pianoPagamenti(o);
  const n = piano.length;
  const dal = piano[0] ? ` a partire dal ${giorno(piano[0].data)}` : "";
  if (!conCifre && o.pagamento === "rate") return `A rate: ${n} rate mensili uguali${dal}.`;
  if (!conCifre && o.pagamento === "mensile")
    return `Mensile rinnovabile: canone mensile per ${n} ${n === 1 ? "mese" : "mesi"}${dal}. Alla scadenza si può rinnovare.`;
  if (o.pagamento === "rate") {
    const uguali = piano.every((p) => p.importo === piano[0].importo);
    const quanto = uguali
      ? `da ${euro(piano[0].importo)}`
      : `da ${euro(piano[0].importo)} (l'ultima ${euro(piano[n - 1].importo)})`;
    return `A rate: ${n} rate mensili ${quanto} + IVA${dal} (totale ${euro(valoreOrdine(o))} + IVA).`;
  }
  if (o.pagamento === "mensile") {
    return `Mensile rinnovabile: canone di ${euro(imponibileOrdine(o))} + IVA al mese per ${n} ${n === 1 ? "mese" : "mesi"}${dal} (totale ${euro(valoreOrdine(o))} + IVA). Alla scadenza si può rinnovare.`;
  }
  return PAGAMENTO_LABEL[o.pagamento];
}

// ── L'ARCHIVIO DEGLI ORDINI ────────────────────────────────────────────
const KEY = "crm-ordini-fornitori";
const EMPTY: Ordine[] = [];
let cache: Ordine[] | null = null;
const orecchie = new Set<() => void>();
onScrittaAltrove(KEY, () => {
  cache = null;
  orecchie.forEach((l) => l());
});

function read(): Ordine[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Ordine[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Ordine[]) {
  cache = timbra(read(), next) as Ordine[];
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(cache));
  orecchie.forEach((l) => l());
}

function subscribe(l: () => void) {
  orecchie.add(l);
  return () => orecchie.delete(l);
}

export function useOrdini(): Ordine[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

/** Il prossimo numero libero: il più alto + 1, mai sotto il 35. */
export function prossimoNumero(): number {
  return read().reduce((max, o) => Math.max(max, o.numero + 1), PRIMO_NUMERO);
}

const oggi = () => new Date().toISOString().slice(0, 10);

export const nuovaVoce = (): VoceOrdine => ({
  id: crypto.randomUUID(),
  descrizione: "",
  data: oggi(),
  importo: 0,
});

/** Un ordine nuovo, in bozza, col prossimo numero, legato al preventivo. */
export function creaOrdine(
  legame: Pick<Ordine, "preventivoId" | "aziendaId" | "aziendaNome"> = {},
): Ordine {
  const item: Ordine = {
    ...firma(),
    ...legame,
    id: crypto.randomUUID(),
    numero: prossimoNumero(),
    data: oggi(),
    voci: [nuovaVoce()],
    iva: 22,
    pagamento: "unatantum",
    proFast: true,
    stato: "bozza",
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()]);
  return item;
}

export function salvaOrdine(o: Ordine) {
  const pulito: Ordine = {
    ...o,
    voci: o.voci.map((v) => ({ ...v, importo: tondo(Number(v.importo) || 0) })),
    // il campo di prima (una voce sola) segue la scelta nuova: un CRM aperto
    // col codice di prima legge almeno la voce giusta quando è una sola
    ...(o.rigaIds ? { rigaId: o.rigaIds.length === 1 ? o.rigaIds[0] : undefined } : {}),
    rate: o.pagamento === "rate" || o.pagamento === "mensile" ? numeroRate(o) : undefined,
  };
  write(read().map((x) => (x.id === o.id ? pulito : x)));
  allineaCostoOrdine(pulito);
}

export function togliOrdine(id: string) {
  write(read().filter((o) => o.id !== id));
  for (const c of costiDi().filter((c) => c.ordineId === id)) removeCosto(c.id);
}

/** Gli ordini che pesano sui costi: tutti tranne gli annullati. */
export const ordineAttivo = (o: Pick<Ordine, "stato">) => o.stato !== "annullato";

/**
 * L'ORDINE È CONDIZIONATO? Sì se è legato a un preventivo che il cliente non
 * ha ancora accettato (da finire, pronto, inviato, o rifiutato). Un ordine
 * senza preventivo, o col preventivo sparito, non lo è.
 */
export function condizionato(o: Pick<Ordine, "preventivoId">): boolean {
  if (!o.preventivoId) return false;
  const p = getInviato(o.preventivoId);
  return !!p && statoPreventivo(p) !== "accettato";
}

/** Il preventivo legato è stato rifiutato dal cliente («Accettato NO»)? */
export function preventivoRifiutato(o: Pick<Ordine, "preventivoId">): boolean {
  const p = o.preventivoId ? getInviato(o.preventivoId) : undefined;
  return !!p && statoPreventivo(p) === "non_accettato";
}

/** La riga «cosa» dell'ordine, per il costo e per gli elenchi. */
export const cosaOrdine = (o: Pick<Ordine, "voci">) =>
  o.voci.map((v) => v.descrizione.trim()).filter(Boolean).join(" · ");

/**
 * IL COSTO DELL'ORDINE NEI REPORT ECONOMICI. Un ordine attivo, con un importo
 * e con un cliente (dal preventivo o scelto a mano) ha UN costo fra i costi
 * del CRM, riconosciuto da `ordineId`: lo si crea o lo si riallinea
 * (cliente, preventivo, voce, data, importo, fornitore, descrizione) senza
 * toccare quello che si segna dal conto del cliente (fattura, da pagare
 * entro, pagato il). Annullato, a zero o senza cliente: il costo si toglie.
 * L'id del costo è nuovo ogni volta che nasce: un id cancellato non può
 * tornare (il registro delle cancellazioni lo terrebbe fuori per sempre).
 * Un ordine CONDIZIONATO (preventivo non ancora accettato) non ha costo:
 * nasce quando il cliente accetta (ci pensa il motore degli ordini).
 * Se il costo è già giusto non si scrive niente.
 */
export function allineaCostoOrdine(o: Ordine) {
  // i costi di questo ordine in fila per data: il primo è la rata 1, ecc.
  const esistenti = costiDi()
    .filter((c) => c.ordineId === o.id)
    .sort((a, b) => a.data.localeCompare(b.data) || (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  if (!ordineAttivo(o) || imponibileOrdine(o) <= 0 || !o.aziendaId || condizionato(o)) {
    for (const c of esistenti) removeCosto(c.id);
    return;
  }
  const aziendaId = o.aziendaId;
  const cosa = cosaOrdine(o);
  const voci = vociDelPreventivo(o);
  const piano = pianoPagamenti(o);
  // UN COSTO PER RATA O PER MESE (16/11/2026): ognuno nel suo mese, così il
  // report del mese e il conto del cliente vedono quanto si paga e quando
  piano.forEach((rata, i) => {
    const quale =
      piano.length === 1
        ? ""
        : o.pagamento === "mensile"
          ? ` · mese ${i + 1} di ${piano.length}`
          : ` · rata ${i + 1} di ${piano.length}`;
    const dati = {
      aziendaId,
      aziendaNome: o.aziendaNome,
      data: rata.data,
      importo: rata.importo,
      tipo: "fornitore" as const,
      preventivoId: o.preventivoId,
      // una voce sola: il costo va su quella; più voci: su tutta la commessa
      rigaId: o.preventivoId && voci.length === 1 ? voci[0] : undefined,
      fornitore: o.fornitoreNome,
      descrizione: `Ordine ${codiceOrdine(o)}${quale}${cosa ? ` · ${cosa}` : ""}`,
      ordineId: o.id,
    };
    const c = esistenti[i];
    if (!c) addCosto(dati);
    else if (diverso(c, dati)) updateCosto(c.id, dati);
  });
  for (const c of esistenti.slice(piano.length)) removeCosto(c.id);
}

/** Il costo scritto è diverso da quello che l'ordine vorrebbe? */
function diverso(c: Costo, dati: Partial<Costo>): boolean {
  return (Object.keys(dati) as (keyof Costo)[]).some((k) => (c[k] ?? undefined) !== (dati[k] ?? undefined));
}

/** Riallinea i costi di tutti gli ordini (il motore lo chiama quando
 *  cambiano ordini o preventivi: un preventivo appena accettato fa nascere
 *  il costo dei suoi ordini, uno tornato indietro lo toglie). */
export function allineaCostiOrdini() {
  for (const o of read()) allineaCostoOrdine(o);
}

// ── IL MODELLO: testi fissi del PDF + timbro e firma ────────────────────
export type ModelloOrdine = {
  /** la nota sotto le voci */
  nota?: string;
  /** «Termini e Condizioni generali» (pagina 1) */
  termini?: string;
  /** il programma ProFast (pagina 2) */
  proFast?: string;
  /** l'immagine di timbro e firma Scalaweb: data URL PNG o JPG */
  timbro?: string;
  /** la clausola degli ordini legati a un preventivo non ancora accettato */
  condizione?: string;
  /** il riquadro della richiesta d'offerta («non è un ordine…») */
  richiesta?: string;
};

export const RICHIESTA_DEFAULT =
  "RICHIESTA D'OFFERTA - NON È UN ORDINE. Con il presente documento SCALAWEB srl chiede al fornitore la sua migliore offerta per quanto descritto sopra. L'offerta, firmata, va inviata a info@scalaweb.it. L'eventuale ordine sarà confermato da SCALAWEB srl con la Conferma d'ordine, di norma dopo l'accettazione da parte del cliente finale: fino ad allora il fornitore non deve iniziare il lavoro. In caso di conferma varranno i Termini e Condizioni riportati qui sotto.";

export const CONDIZIONE_DEFAULT =
  "ORDINE SUBORDINATO ALL'ACCETTAZIONE DEL CLIENTE FINALE. Il presente ordine sarà accettato da SCALAWEB srl e messo in produzione solo nel caso in cui il cliente finale accetti il relativo preventivo. Fino a quel momento vale come richiesta di offerta e non impegna SCALAWEB srl: il fornitore non deve iniziare il lavoro prima della conferma scritta di SCALAWEB srl.";

export const NOTA_DEFAULT =
  "L'ordine sarà allegato alla Descrizione del progetto.\nLa gestione del progetto potrà essere seguita tramite CRM Scalaweb - Call - Email - Riunioni.";

// I testi del modello cartaceo «Ordine FSW 0034», ricopiati com'erano
// (corretti solo gli errori di battitura). Righe che cominciano con «#» =
// titoli in grassetto; righe vuote = spazio fra i paragrafi.
export const TERMINI_DEFAULT = `# 1. Documentazione Operativa
I moduli SW01, SW02 e SW03, trasmessi via email, costituiscono il riferimento principale per le indicazioni dettagliate relative alle richieste del cliente. Il collaboratore è tenuto a utilizzare tali moduli come guida fondamentale e, attenendosi scrupolosamente al modello indicato e alla documentazione fornita, a sviluppare il progetto in completa autonomia.

# 2. Modalità di pagamento
Pagamento Una tantum: singolo pagamento, senza la previsione di ulteriori pagamenti ricorrenti o periodici.
Pagamento periodico: pagamento effettuato a intervalli regolari in base ad accordi contrattuali tra SCALAWEB srl e il fornitore. I pagamenti (effettuati entro la data concordata tra le parti, comunque successiva alla fornitura dei beni/servizi) avvengono a scadenze predefinite (mensile, trimestrale, annuale ecc.) a seconda dei termini contrattuali e della quantità di beni/servizi forniti.

# 3. Disdetta dell'Accordo/Contratto
Scalaweb si riserva il diritto di interrompere il servizio con un preavviso minimo di 7 giorni lavorativi. La comunicazione di disdetta sarà inviata per posta elettronica al fornitore senza obbligo di presa visione o risposta da parte del collaboratore. Qualsiasi importo dovuto fino alla data di disdetta verrà regolarmente corrisposto.

# 4. Fatturazione
Richiesta di emissione fattura elettronica. Riportare chiaramente i dettagli del servizio fornito, l'importo concordato e il numero dell'ordine SCALAWEB srl.
Il pagamento verrà effettuato esclusivamente a seguito della ricezione della fattura valida e conforme, da emettere entro e non oltre 10 giorni dalla consegna e relativa approvazione da parte di SCALAWEB srl di beni e/o servizi. I termini di pagamento decorreranno dalla ricezione della fattura.
Inviare copia all'indirizzo e-mail amministrazione@scalaweb.it.

# 5. Accettazione
Il Fornitore accetta i presenti Termini e Condizioni firmando il contratto o accettando l'ordine, che ne include il presente documento.`;

export const PROFAST_DEFAULT = `# SCALAWEB ProFast: programma di Incentivazione fornitori per Consegne Anticipate e in Autonomia
In linea con la nostra strategia aziendale mirata a promuovere l'efficienza operativa e l'autonomia dei fornitori, SCALAWEB Srl adotta una politica di incentivi economici per le consegne effettuate in anticipo rispetto alle tempistiche concordate e completate in piena autonomia.

# 1. Anticipi riconosciuti
Consegna con un anticipo pari al 10% del tempo previsto rispetto al termine concordato: premio aggiuntivo del 4% sull'importo pattuito per il bene/servizio specifico (indicato in Ordine).
Per ogni ulteriore 10% di anticipo: incremento del premio del 4% aggiuntivo rispetto al precedente livello (es.: per una consegna anticipata del 20% verrà riconosciuto un premio dell'8%; per una consegna anticipata del 30% un premio del 12% ecc.).

# 2. Criteri di autonomia
Il progetto deve essere completato in piena autonomia, senza necessità di continue richieste di approvazione o supervisione da parte di SCALAWEB Srl.
Le comunicazioni del fornitore devono limitarsi a notifiche di completamento o aggiornamenti significativi che non richiedano approvazioni intermedie o interventi diretti, salvo casi indispensabili per garantire la conformità alle specifiche concordate.
All'ordine saranno allegati documenti contenenti gli standard operativi e modelli di progetto appartenenti alla società SCALAWEB Srl, appositamente predisposti per guidare il fornitore nel completamento del lavoro in autonomia. L'obiettivo è assicurare che il fornitore rispetti pienamente le specifiche tecniche e le tempistiche concordate.
Qualora SCALAWEB Srl comunichi modifiche che determinino un prolungamento significativo delle tempistiche di consegna, le percentuali di premio saranno ricalcolate in funzione delle nuove scadenze o tempistiche definite.

# 3. Requisiti di qualità
Il premio sarà riconosciuto esclusivamente previa approvazione da parte di SCALAWEB Srl, che valuterà attentamente il lavoro consegnato. Tale approvazione sarà concessa solo in caso di:
Conformità agli standard richiesti: il progetto deve rispettare tutti gli standard tecnici, estetici e funzionali definiti nei documenti allegati all'ordine. Qualsiasi deviazione significativa comporterà il mancato riconoscimento del premio.
Assenza di errori o incompletezze: il lavoro consegnato deve essere completo, privo di errori tecnici o contenutistici e pronto per l'utilizzo o il collaudo finale senza necessità di ulteriori interventi correttivi.
Qualità senza compromessi: la qualità del lavoro non deve essere compromessa per rispettare i termini di anticipo. Un progetto consegnato rapidamente ma con carenze qualitative, errori o elementi mancanti non sarà accettato, né sarà riconosciuto alcun premio.
Responsabilità del fornitore: il fornitore sarà direttamente responsabile della qualità e della completezza del lavoro consegnato. Un'eventuale approvazione di SCALAWEB Srl non esime il fornitore dalla responsabilità di risolvere eventuali problemi emersi successivamente, a proprie spese.
Tempi di verifica: SCALAWEB Srl si riserva il diritto di verificare il lavoro consegnato entro un periodo massimo di 30 giorni lavorativi. Solo dopo tale verifica il premio, se dovuto, sarà confermato e liquidato.
Nota importante: questa politica di incentivazione mira a valorizzare l'efficienza del fornitore, ma non tollera compromessi sulla qualità, sulla completezza o sul rispetto delle linee guida operative. Eventuali ritardi nella correzione di errori o nella risoluzione di problematiche non solo comporteranno la perdita del premio, ma potranno avere ripercussioni sui rapporti futuri con la società SCALAWEB Srl.

# Modalità di calcolo del premio
La percentuale di anticipo sarà calcolata in base alla differenza tra il tempo stimato inizialmente e il tempo effettivo di consegna.
Il premio sarà calcolato in percentuale sul totale pattuito per il progetto al netto di eventuali penali o sconti applicati.
L'importo sarà aggiunto in fase di liquidazione finale e indicato separatamente in fattura.

Il programma SCALAWEB ProFast è stato introdotto per valorizzare la professionalità dei nostri collaboratori e consentire la crescita di SCALAWEB Srl, aumentando la capacità produttiva dell'azienda.`;

const KEY_MODELLO = "crm-ordini-modello";
const VUOTO: ModelloOrdine = {};
let cacheModello: ModelloOrdine | null = null;
const orecchieModello = new Set<() => void>();
onScrittaAltrove(KEY_MODELLO, () => {
  cacheModello = null;
  orecchieModello.forEach((l) => l());
});

function readModello(): ModelloOrdine {
  if (cacheModello) return cacheModello;
  if (typeof window === "undefined") return VUOTO;
  try {
    cacheModello = JSON.parse(leggiLocale(KEY_MODELLO) || "{}") as ModelloOrdine;
  } catch {
    cacheModello = {};
  }
  return cacheModello ?? VUOTO;
}

export function setModello<K extends keyof ModelloOrdine>(chiave: K, valore: ModelloOrdine[K]) {
  const next: ModelloOrdine = { ...readModello() };
  if (valore == null || valore === "") delete next[chiave];
  else next[chiave] = valore;
  cacheModello = next;
  if (typeof window !== "undefined") salvaLocale(KEY_MODELLO, JSON.stringify(next));
  orecchieModello.forEach((l) => l());
}

function subscribeModello(l: () => void) {
  orecchieModello.add(l);
  return () => orecchieModello.delete(l);
}

export function useModelloOrdine(): ModelloOrdine {
  return useSyncExternalStore(subscribeModello, readModello, () => VUOTO);
}

/** I testi da stampare: quelli scritti in Super Admin, se no quelli del fax. */
export function testiModello(m: ModelloOrdine) {
  return {
    nota: m.nota?.trim() || NOTA_DEFAULT,
    termini: m.termini?.trim() || TERMINI_DEFAULT,
    proFast: m.proFast?.trim() || PROFAST_DEFAULT,
    condizione: m.condizione?.trim() || CONDIZIONE_DEFAULT,
    richiesta: m.richiesta?.trim() || RICHIESTA_DEFAULT,
  };
}
