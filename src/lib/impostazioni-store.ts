"use client";

// Impostazioni generali del CRM, gestite dal capo in Super Admin.
// Per ora una sola: l'indirizzo dello SharePoint aziendale, usato dalla
// maschera di ricerca dei documenti.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import {
  SOGLIE_CAMPAGNE_DEFAULT,
  type SoglieCampagne,
} from "@/lib/campagne";

export type Impostazioni = {
  /** es. https://azienda.sharepoint.com/sites/Documenti */
  sharepointUrl?: string;
  /** La cartella SharePoint dove stanno i MODELLI DI CONTRATTO (due:
   *  Rateale/Mensile e Una Tantum), da abbinare al preventivo accettato. */
  sharepointContrattiUrl?: string;
  /** Come si chiamano i due modelli dentro quella cartella. */
  contrattoRatealeNome?: string;
  contrattoUnaTantumNome?: string;
  // ── Collegamento a Microsoft (l'"utente" del CRM su SharePoint) ──
  // Qui stanno SOLO i due identificativi, che non sono segreti: si vedono
  // nel portale Microsoft e da soli non aprono niente. La password
  // dell'applicazione NON sta qui: vive nel file .env.local del server.
  /** ID dell'organizzazione (Directory / tenant ID). */
  msTenantId?: string;
  /** ID dell'applicazione registrata per il CRM (Application / client ID). */
  msClientId?: string;
  // ── Parametri economici (Rendiconto clienti: ore × costo orario) ──
  /** €/h del personale (il "30" del Rendiconto). */
  costoOrarioMedio?: number;
  /** €/h di costi fissi spalmati sulle ore (il "5" del Rendiconto). */
  costiFissiOrari?: number;
  /**
   * CONDIZIONI DI PAGAMENTO STANDARD (21/09/2026, richiesta dell'utente).
   * Il testo di casa, quello che finisce in fondo al preventivo quando il
   * cliente non ne ha uno suo. Nasce VUOTO apposta: lo si scrive la prima
   * volta dal preventivo, col pulsante «salva come standard», così esce da
   * un caso vero invece che a tavolino. Testo libero, anche su più righe.
   */
  condizioniPagamentoStandard?: string;
  /** I METODI DI PAGAMENTO (25/10/2026, fase 3): uno per riga, la zona
   *  libera dove la Proprietà ne aggiunge di nuovi */
  metodiPagamento?: string;
  // ── Soglie campagne (semafori della diagnosi KPI) ──
  /** CTR minimo accettabile (frazione: 0,01 = 1%). */
  ctrMinimo?: number;
  /** Conversion rate minimo (frazione: 0,05 = 5%). */
  convRateMinimo?: number;
  /** Allarme quando il CPL supera il target × questa tolleranza (1,3). */
  tolleranzaCpl?: number;
  /** CPM sopra il quale il pubblico è "caro" (€). */
  cpmSoglia?: number;
  // ── Chi può spostare le CONSEGNE in calendario (01/09/2026) ──
  // Gli step si sono sempre potuti trascinare; la CONSEGNA del progetto
  // (quella che nasce dal preventivo accettato) era riservata all'Admin, e
  // un operativo che provava a spostarla non capiva perché non si muoveva.
  // Qui si decide fin dove arriva la mano: la consegna è una data pattuita
  // col cliente, quindi si apre con criterio, non per forza a tutti.
  chiSpostaConsegne?: LivelloSpostamento;
  /** SALUTE DEI COLLEGAMENTI (13/10/2026): le cartelle SharePoint che non
   *  sono di nessun cliente (di servizio, archivi…) e le coppie di aziende
   *  che NON sono doppioni. Codici uno per riga: il controllo di ogni
   *  giorno non le segnala più. */
  cartelleIgnorate?: string;
  doppioniIgnorati?: string;
};

/** «solo gli amministratori» di fabbrica: si allarga da Super Admin. */
export type LivelloSpostamento = "admin" | "responsabili" | "tutti";

export const CHI_SPOSTA_CONSEGNE_DEFAULT: LivelloSpostamento = "admin";

export const CHI_SPOSTA_CONSEGNE_LABEL: Record<LivelloSpostamento, string> = {
  admin: "Solo gli amministratori",
  responsabili: "Amministratori e responsabili",
  tutti: "Chiunque veda il progetto",
};

/** Il ruolo di chi sta guardando è abbastanza per spostare una consegna? */
export function puoSpostareConsegne(
  ruolo: string,
  livello: LivelloSpostamento = CHI_SPOSTA_CONSEGNE_DEFAULT,
): boolean {
  if (ruolo === "admin") return true;
  if (livello === "tutti") return true;
  if (livello === "responsabili") return ruolo === "responsabile";
  return false;
}

// I valori di fabbrica dei parametri economici (dal Rendiconto aziendale).
export const COSTO_ORARIO_MEDIO_DEFAULT = 30;
export const COSTI_FISSI_ORARI_DEFAULT = 5;

/** Costo orario pieno: personale + fissi (35 €/h di fabbrica). */
export function costoOrarioPieno(imp: Impostazioni): number {
  return (
    (imp.costoOrarioMedio ?? COSTO_ORARIO_MEDIO_DEFAULT) +
    (imp.costiFissiOrari ?? COSTI_FISSI_ORARI_DEFAULT)
  );
}

/** Cartella e nomi dei contratti indicati dall'utente: valgono finché non li
 *  cambia (così sono già compilati su ogni browser, non solo dove li ha
 *  scritti la prima volta). */
export const CARTELLA_CONTRATTI_DEFAULT =
  "https://scalaweborg.sharepoint.com/sites/SITOCRM/Documenti%20condivisi";
/** Il sito dedicato ai contratti: è l'unico a cui il CRM ha accesso. */
export const SITO_CONTRATTI = "https://scalaweborg.sharepoint.com/sites/SITOCRM";
export const CONTRATTO_RATEALE_DEFAULT = "Scalaweb Contratto Rateale definitivo";
export const CONTRATTO_UNA_TANTUM_DEFAULT =
  "Scalaweb Contratto Unatantum Definitivo";

const KEY = "crm-impostazioni";
const VUOTE: Impostazioni = {};
let cache: Impostazioni | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Impostazioni {
  if (cache) return cache;
  if (typeof window === "undefined") return VUOTE;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "{}") as Impostazioni;
  } catch {
    cache = {};
  }
  return cache ?? VUOTE;
}

export function setImpostazione<K extends keyof Impostazioni>(
  chiave: K,
  valore: Impostazioni[K],
) {
  const next = { ...read(), [chiave]: valore };
  cache = next;
  if (typeof window !== "undefined") salvaLocale(KEY, JSON.stringify(next));
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useImpostazioni(): Impostazioni {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => VUOTE,
  );
}

// Le soglie campagne lette dalle impostazioni, coi default di fabbrica.
export function soglieCampagneDa(imp: Impostazioni): SoglieCampagne {
  return {
    ctrMinimo: imp.ctrMinimo ?? SOGLIE_CAMPAGNE_DEFAULT.ctrMinimo,
    convRateMinimo: imp.convRateMinimo ?? SOGLIE_CAMPAGNE_DEFAULT.convRateMinimo,
    tolleranzaCpl: imp.tolleranzaCpl ?? SOGLIE_CAMPAGNE_DEFAULT.tolleranzaCpl,
    cpmSoglia: imp.cpmSoglia ?? SOGLIE_CAMPAGNE_DEFAULT.cpmSoglia,
  };
}

/**
 * L'indirizzo con cui aprire la RICERCA di SharePoint già impostata sulle
 * parole cercate. Se l'indirizzo del sito non è configurato torna null.
 */
export function ricercaSharepoint(base: string | undefined, testo: string) {
  if (!base) return null;
  const pulito = base.trim().replace(/\/+$/, "");
  return `${pulito}/_layouts/15/search.aspx/?q=${encodeURIComponent(testo)}`;
}

/** Le impostazioni in questo momento (fuori da React). */
export const leggiImpostazioni = (): Impostazioni => read();

/** Un elenco «uno per riga» salvato nelle impostazioni. */
export const righe = (v?: string): string[] =>
  (v ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
