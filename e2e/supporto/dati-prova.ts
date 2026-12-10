// I DATI DI PROVA DEI TEST (10/12/2026).
// Utenti e gruppo hanno id FISSI (e2e-…) e restano tra un giro e l'altro.
// Tutto il resto (progetti, compiti, aziende…) nasce a ogni giro con un id
// nuovo «e2e-<giro>-…»: alla fine si cancella e si scrive la lapide, e una
// lapide blocca per sempre quell'id, quindi lo stesso id non si può
// riusare. I nomi visibili cominciano tutti con «E2E · ».
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import path from "node:path";

export const CARTELLA_AUTH = path.join("e2e", ".auth");
const FILE_GIRO = path.join(CARTELLA_AUTH, "giro.json");

export type ChiaveUtente = "proprieta" | "operativo" | "venditore";

export const UTENTI: Record<
  ChiaveUtente,
  { id: string; nome: string; email: string; ruolo: string; accessoTotale: boolean }
> = {
  proprieta: {
    id: "e2e-proprieta",
    nome: "E2E Proprietà",
    email: "e2e-proprieta@prova.invalid",
    ruolo: "admin",
    accessoTotale: true,
  },
  operativo: {
    id: "e2e-operativo",
    nome: "E2E Operativo",
    email: "e2e-operativo@prova.invalid",
    ruolo: "operativo",
    accessoTotale: false,
  },
  venditore: {
    id: "e2e-venditore",
    nome: "E2E Venditore",
    email: "e2e-venditore@prova.invalid",
    ruolo: "venditore",
    accessoTotale: false,
  },
};

export const GRUPPO_E2E = { id: "e2e-gruppo", nome: "E2E Operativi", livello: "operativo" };

export function password(): string {
  const p = process.env.E2E_PASSWORD;
  if (!p) throw new Error("Manca E2E_PASSWORD in .env.prova.");
  return p;
}

export function fileSessione(u: ChiaveUtente): string {
  return path.join(CARTELLA_AUTH, `${u}.json`);
}

/** Il giro corrente: lo scrive «prepara», lo leggono i test e «pulizia». */
export function nuovoGiro(): string {
  const giro = Date.now().toString(36);
  mkdirSync(CARTELLA_AUTH, { recursive: true });
  writeFileSync(FILE_GIRO, JSON.stringify({ giro }));
  return giro;
}

export function giroCorrente(): string {
  if (!existsSync(FILE_GIRO)) throw new Error("Nessun giro: prima va eseguito «prepara».");
  return (JSON.parse(readFileSync(FILE_GIRO, "utf8")) as { giro: string }).giro;
}

/** Tutti gli id e i nomi dei dati di un giro. */
export function datiDelGiro(giro: string) {
  const id = (s: string) => `e2e-${giro}-${s}`;
  return {
    // ── Fase A: la Bacheca ──
    progettoVisibile: {
      id: id("prj-vis"),
      sezione: id("sez-vis"),
      step: [id("stp-vis-1"), id("stp-vis-2")],
      titolo: "E2E · Progetto visibile",
      cliente: "E2E · Cliente Bacheca",
    },
    progettoAltrui: {
      id: id("prj-alt"),
      sezione: id("sez-alt"),
      step: [id("stp-alt-1")],
      titolo: "E2E · Progetto altrui",
      cliente: "E2E · Cliente Bacheca",
    },
    compitoMio: { id: id("cmp-mio"), titolo: "E2E · Compito mio" },
    compitoAltrui: { id: id("cmp-alt"), titolo: "E2E · Compito altrui" },
    comunicazione: { id: id("tk"), titolo: "E2E · Comunicazione" },
    // ── Fase B: la scheda cliente ──
    capogruppo: { id: id("az-capo"), nome: "E2E · Capogruppo" },
    figlia: { id: id("az-figlia"), nome: "E2E · Figlia" },
    progettoCapo: { id: id("prj-capo"), sezione: id("sez-capo"), step: id("stp-capo"), titolo: "E2E · Sito capogruppo" },
    progettoFiglia: { id: id("prj-figlia"), sezione: id("sez-figlia"), step: id("stp-figlia"), titolo: "E2E · Social figlia" },
    preventiviCapo: [id("prev-capo-1"), id("prev-capo-2")],
    preventivoFiglia: id("prev-figlia"),
    contrattoCapo: id("ctr-capo"),
    pianoCapo: id("piano-capo"),
    reportCapo: id("rep-capo"),
    ticketCapo: [id("tk-capo-1"), id("tk-capo-2")],
    ticketFiglia: id("tk-figlia"),
    notifica: id("notifica"),
  };
}

export type DatiGiro = ReturnType<typeof datiDelGiro>;

/** I numeri che la scheda della capogruppo deve mostrare (dai dati sopra). */
export const ATTESI = {
  senzaGruppo: { progetti: 1, preventivi: 2, contratti: 1, piani: 1, report: 1, comunicazioni: 2 },
  conGruppo: { progetti: 2, preventivi: 3, contratti: 1, piani: 1, report: 1, comunicazioni: 3 },
};

/** Le tabelle dei dati di un giro, con la chiave dello store per la lapide.
 *  L'ordine è quello della cancellazione: prima i figli, poi i padri. */
export const TABELLE_DEL_GIRO: { tabella: string; chiave?: string }[] = [
  { tabella: "notifiche" },
  { tabella: "ticket", chiave: "crm-tickets" },
  { tabella: "compiti", chiave: "crm-compiti" },
  { tabella: "report_mensili", chiave: "crm-report-mensili" },
  { tabella: "piani", chiave: "crm-piani" },
  { tabella: "contratti", chiave: "crm-contratti" },
  { tabella: "progetto_step" },
  { tabella: "progetto_sezioni" },
  { tabella: "progetti", chiave: "crm-lavori" },
  { tabella: "preventivi", chiave: "crm-archivio-preventivi" },
  { tabella: "aziende", chiave: "crm-contatti" },
];
