// 📊 LA REDDITIVITÀ (17/10/2026, richiesta dell'utente): «quanto ci costa
// un progetto in base ai tempi dei ragazzi e a quanto lo vendiamo», da
// esportare e filtrare per persona, servizio, progetto, cliente e periodo,
// con lo stato dei pagamenti. Solo calcoli: i dati arrivano dagli store.
//
// LE ORE (e il loro costo) vengono da dove le prendono già i report:
//  · gli step dei progetti — i tempi del timer se ci sono, se no il tempo
//    scritto alla spunta del «Fatto»;
//  · gli appuntamenti fatti con un cliente, per ogni partecipante;
//  · i compiti fatti con un cliente, con le ore effettive.
// Costo = minuti / 60 × costo orario della persona (35 €/h se non scritto).
//
// I RICAVI sono le VOCI DA INCASSARE dei preventivi accettati, al netto
// degli sconti (di riga e finale), IVA esclusa:
//  · canone mensile → una voce per ogni mese del contratto, dal mese di
//    inizio per la durata venduta più i rinnovi;
//  · trimestrale / semestrale / annuale → una voce ogni 3 / 6 / 12 mesi;
//  · una tantum → ACCONTO (mese dell'accettazione) e SALDO (mese in cui
//    sono finiti tutti i suoi progetti; finché non sono finiti è «da
//    maturare»), 50% e 50% se non si scrive altro.
// Per persona il ricavo NON si divide (decisione dell'utente): si vedono
// ore e costo; il venduto resta a livello di servizio, contratto, cliente.
import {
  statoPreventivo,
  mesiDeiRinnovi,
  mesiDelContratto,
  type PreventivoInviato,
  fineContratto,
} from "@/lib/archivio-preventivi-store";
import { imponibileRiga } from "@/lib/preventivo-store";
import {
  stepDi,
  durataStep,
  progettoChiuso,
  eProgettoReport,
  type Lavoro,
} from "@/lib/lavori-store";
import { durataEvento, minutiDi, type Evento } from "@/lib/eventi-store";
import type { Compito } from "@/lib/compiti-store";
import type { TempoStep } from "@/lib/tempi-step-store";
import type { Contatto } from "@/lib/contatti-store";
import { MARGINE, type Servizio } from "@/lib/servizi-store";
import { TIPO_COSTO_LABELS, type Costo } from "@/lib/costi-store";
import {
  MOMENTI,
  idRate,
  rateDi,
  type ModalitaPagamento,
} from "@/lib/modalita-pagamento-store";
import type { CostoOrario, Incasso } from "@/lib/economia-store";
import type { Movimento } from "@/lib/movimenti-store";

export const COSTO_ORARIO_BASE = 35;

const MESI_IT = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
export const etichettaMeseIt = (m: string) => {
  const [a, mm] = m.split("-").map(Number);
  return a && mm ? `${MESI_IT[mm - 1]} ${a}` : m;
};
const meseDi = (iso?: string) => (iso ? iso.slice(0, 7) : "");
const piuMesiIso = (mese: string, n: number) => {
  const [a, m] = mese.split("-").map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const nomeAzienda = (a?: Contatto) => (a ? a.azienda || a.nome : "");

// ── LE ORE ───────────────────────────────────────────────────────────────
// «Acquisto» e «Costo extra» (25/10/2026, fase 4): non sono ore ma costi
// esterni della commessa; viaggiano con le ore (minuti 0) così entrano in
// tutte le viste e nel margine, ma NON nel «tempo usato».
export type TipoOra = "Step" | "Appuntamento" | "Compito" | "Acquisto" | "Costo extra";

export type OraLavoro = {
  id: string;
  tipo: TipoOra;
  /** "YYYY-MM-DD" (o la data ISO) del lavoro */
  giorno: string;
  mese: string;
  personaId?: string;
  persona: string;
  minuti: number;
  costoOrario: number;
  costo: number;
  aziendaId?: string;
  cliente: string;
  preventivoId?: string;
  rigaId?: string;
  servizioCodice?: string;
  servizio: string;
  /** il progetto o l'appuntamento/compito */
  lavoro: string;
  lavoroId?: string;
  numeroGiro?: number;
  /** IL PAGAMENTO DEL LAVORO (18/10/2026, regola amministrativa NON bloccante
   *  «si lavora solo se è pagato»): pagato · prima (pagato, ma DOPO che il
   *  lavoro era già stato fatto) · non_pagato (anche in parte) · nessuno
   *  (appuntamenti, compiti, report: non c'è una voce da incassare). */
  pagamento?: PagamentoOra;
  /** un costo esterno (acquisto o costo extra), non un'ora di lavoro */
  esterno?: boolean;
  /** LE ORE ESTERNE (07/11/2026): le ore di una partita IVA o di un
   *  fornitore scritte nel costo. Restano separate dai `minuti` del team
   *  (decisione dell'utente) e si sommano solo nel «totale ore». */
  minutiEsterni?: number;
};

export type PagamentoOra = "pagato" | "prima" | "non_pagato" | "nessuno";

export type DatiOre = {
  lavori: Lavoro[];
  tempi: TempoStep[];
  eventi: Evento[];
  compiti: Compito[];
  aziende: Contatto[];
  costiOrari: CostoOrario[];
  /** il team: per ritrovare l'id di chi compare solo col nome */
  team: { id: string; nome: string }[];
};

export function costoOrarioDi(
  costi: CostoOrario[],
  personaId?: string,
): number {
  const c = personaId ? costi.find((x) => x.id === personaId) : undefined;
  return c && Number.isFinite(c.costoOrario) ? c.costoOrario : COSTO_ORARIO_BASE;
}

/** Tutte le ore di lavoro registrate, ognuna col suo costo. */
export function oreDiLavoro(d: DatiOre): OraLavoro[] {
  const perNome = new Map(d.team.map((p) => [p.nome.trim().toLowerCase(), p.id]));
  const idDi = (id?: string, nome?: string) =>
    id || (nome ? perNome.get(nome.trim().toLowerCase()) : undefined);
  const aziende = new Map(d.aziende.map((a) => [a.id, a]));
  const nomeVivo = (id?: string, copia?: string) =>
    (id ? nomeAzienda(aziende.get(id)) : "") || copia || "—";
  const out: OraLavoro[] = [];
  const aggiungi = (o: Omit<OraLavoro, "mese" | "costoOrario" | "costo">) => {
    const costoOrario = costoOrarioDi(d.costiOrari, o.personaId);
    out.push({
      ...o,
      mese: meseDi(o.giorno),
      costoOrario,
      costo: Math.round((o.minuti / 60) * costoOrario * 100) / 100,
    });
  };

  const tempiPerStep = new Map<string, TempoStep[]>();
  for (const t of d.tempi)
    tempiPerStep.set(t.stepId, [...(tempiPerStep.get(t.stepId) ?? []), t]);

  for (const l of d.lavori) {
    const report = eProgettoReport(l);
    const servizio = report
      ? "Report del mese"
      : l.preventivoId
        ? l.titolo
        : `Progetto fuori contratto: ${l.titolo}`;
    const base = {
      aziendaId: l.clienteId,
      cliente: nomeVivo(l.clienteId, l.cliente),
      preventivoId: l.preventivoId,
      rigaId: l.rigaId,
      servizioCodice: l.servizioCodice,
      servizio,
      lavoro: l.titolo,
      lavoroId: l.id,
      numeroGiro: l.numeroGiro,
    };
    for (const s of stepDi(l)) {
      const ts = tempiPerStep.get(s.id);
      if (ts?.length) {
        for (const t of ts)
          aggiungi({
            ...base,
            id: `t-${t.id}`,
            tipo: "Step",
            giorno: t.giorno,
            personaId: idDi(t.personaId, t.personaNome),
            persona: t.personaNome ?? "—",
            minuti: t.minuti,
          });
      } else if (s.fatto && !s.saltato) {
        // come negli altri report: lo step vecchio senza tempo scritto vale
        // l'ora di fabbrica, quello chiuso a 0 minuti vale zero
        aggiungi({
          ...base,
          id: `s-${s.id}`,
          tipo: "Step",
          giorno: s.fattoAt ?? s.quando ?? "",
          personaId: idDi(s.fattoDaId ?? s.assegnatoA, s.fattoDaNome ?? s.assegnatoNome),
          persona: s.fattoDaNome ?? s.assegnatoNome ?? "—",
          minuti: durataStep(s),
        });
      }
    }
  }

  for (const e of d.eventi) {
    const aziendaId = e.aziendaId ?? e.contattoId;
    if (!e.fatto || !aziendaId) continue;
    const ids = e.personaIds ?? [];
    const nomi = e.personaNomi ?? [];
    const chi =
      ids.length > 0
        ? ids.map((id, i) => ({ id, nome: nomi[i] ?? "—" }))
        : [{ id: e.creatoDaId ?? "", nome: e.creatoDaNome ?? "—" }];
    chi.forEach((p, i) =>
      aggiungi({
        id: `e-${e.id}-${p.id || i}`,
        tipo: "Appuntamento",
        giorno: e.quando,
        personaId: idDi(p.id, p.nome),
        persona: p.nome,
        minuti: p.id ? minutiDi(e, p.id) : durataEvento(e),
        aziendaId,
        cliente: nomeVivo(aziendaId, e.aziendaNome ?? e.contattoNome),
        servizio: "Appuntamenti",
        lavoro: e.titolo,
      }),
    );
  }

  for (const c of d.compiti) {
    if (!c.fatto || !c.aziendaId || !c.oreEffettive) continue;
    aggiungi({
      id: `c-${c.id}`,
      tipo: "Compito",
      giorno: c.conclusoAt ?? c.entroData,
      personaId: idDi(c.assegnatoA, c.assegnatoNome),
      persona: c.assegnatoNome ?? "—",
      minuti: Math.round(c.oreEffettive * 60),
      aziendaId: c.aziendaId,
      cliente: nomeVivo(c.aziendaId, c.aziendaNome ?? c.cliente),
      servizio: "Compiti",
      lavoro: c.titolo,
    });
  }
  return out.filter((o) => o.minuti > 0);
}

/** I lavori chiusi a 0 minuti (senza tempi): il controllo sull'affidabilità
 *  del costo. Per persona, nel periodo. */
export function lavoriAZero(
  lavori: Lavoro[],
  tempi: TempoStep[],
  dal?: string,
  al?: string,
): { persona: string; quanti: number }[] {
  const conTempi = new Set(tempi.map((t) => t.stepId));
  const conta = new Map<string, number>();
  for (const l of lavori)
    for (const s of stepDi(l)) {
      if (!s.fatto || s.saltato || conTempi.has(s.id) || s.minuti !== 0) continue;
      const m = meseDi(s.fattoAt ?? s.quando);
      if ((dal && m < dal) || (al && m > al)) continue;
      const chi = s.fattoDaNome ?? s.assegnatoNome ?? "—";
      conta.set(chi, (conta.get(chi) ?? 0) + 1);
    }
  return [...conta].map(([persona, quanti]) => ({ persona, quanti })).sort((a, b) => b.quanti - a.quanti);
}

// ── I RICAVI: LE VOCI DA INCASSARE ──────────────────────────────────────
export type StatoPagamento = "pagato" | "parziale" | "da_pagare" | "zero";

export const STATO_PAGAMENTO_LABELS: Record<StatoPagamento, string> = {
  pagato: "Pagato",
  parziale: "Pagato in parte",
  da_pagare: "Da pagare",
  zero: "Nessun importo",
};

export type VoceRicavo = {
  /** `<rigaId>:<periodo>` = l'id dell'incasso */
  id: string;
  preventivoId: string;
  rigaId: string;
  /** "2026-10" (canoni) · "acconto" · "saldo" */
  periodo: string;
  etichetta: string;
  /** mese di competenza; vuoto = non ancora maturato (saldo da consegnare) */
  mese: string;
  aziendaId?: string;
  cliente: string;
  servizioCodice: string;
  servizio: string;
  descrizione?: string;
  ricorrenza: string;
  dovutoCalcolato: number;
  dovuto: number;
  pagato: number;
  stato: StatoPagamento;
  pagatoIl?: string;
  nota?: string;
  /** l'ordine della riga nel preventivo, per elencarle come nel documento */
  ordineRiga: number;
  /** quando è stato accettato il preventivo: l'ordine della distribuzione */
  ordinePreventivo?: string;
};

const arrot = (n: number) => Math.round(n * 100) / 100;

export function statoDi(dovuto: number, pagato: number): StatoPagamento {
  if (dovuto <= 0) return "zero";
  if (pagato >= dovuto - 0.005) return "pagato";
  if (pagato > 0) return "parziale";
  return "da_pagare";
}

/** Il mese d'inizio dei canoni e quanti mesi durano. */
export function periodoCanoni(p: PreventivoInviato): { inizio: string; mesi: number } {
  const inizio = meseDi(p.contrattoInizio ?? p.accettatoAt ?? p.data);
  const venduti = (p.durataMesi ?? 0) + mesiDeiRinnovi(p);
  return { inizio, mesi: Math.max(1, venduti || mesiDelContratto(p) || 1) };
}

export function vociDiRicavo(d: {
  preventivi: PreventivoInviato[];
  lavori: Lavoro[];
  incassi: Incasso[];
  aziende: Contatto[];
  servizi: Servizio[];
  /** le modalità di pagamento (25/10/2026, fase 3): dividono le una tantum */
  modalita?: ModalitaPagamento[];
  /** IL CONTO DEL CLIENTE (07/11/2026): con i movimenti il pagato di ogni
   *  voce viene dalla loro distribuzione, non più dalla spunta voce per voce */
  movimenti?: Movimento[];
}): VoceRicavo[] {
  const incassi = new Map(d.incassi.map((i) => [i.id, i]));
  const aziende = new Map(d.aziende.map((a) => [a.id, a]));
  const nomiServizi = new Map(d.servizi.map((s) => [s.codice, s.nome]));
  // il saldo degli una tantum matura quando TUTTI i progetti della voce
  // sono finiti: il mese dell'ultimo
  const perRiga = new Map<string, Lavoro[]>();
  for (const l of d.lavori)
    if (l.rigaId && !eProgettoReport(l))
      perRiga.set(l.rigaId, [...(perRiga.get(l.rigaId) ?? []), l]);

  const out: VoceRicavo[] = [];
  for (const p of d.preventivi) {
    if (statoPreventivo(p) !== "accettato") continue;
    const scontoFinale = 1 - (p.scontoPct || 0) / 100;
    const cliente =
      (p.contattoId ? nomeAzienda(aziende.get(p.contattoId)) : "") || p.cliente;
    const { inizio, mesi } = periodoCanoni(p);
    const meseAcc = meseDi(p.accettatoAt ?? p.data);
    p.righe.forEach((r, ordineRiga) => {
      const rigaId = r.id ?? `${p.id}:${ordineRiga}`;
      const importo = arrot(imponibileRiga(r) * scontoFinale);
      const voce = (periodo: string, etichetta: string, mese: string, dovutoCalcolato: number) => {
        const id = `${rigaId}:${periodo}`;
        const inc = incassi.get(id);
        const dovuto = inc?.importoDovuto ?? dovutoCalcolato;
        const pagato = d.movimenti ? 0 : (inc?.importoPagato ?? 0);
        out.push({
          id,
          preventivoId: p.id,
          rigaId,
          periodo,
          etichetta,
          mese,
          aziendaId: p.contattoId,
          cliente,
          servizioCodice: r.codice,
          servizio: r.nome || nomiServizi.get(r.codice) || r.codice,
          descrizione: r.descrizione,
          ricorrenza: r.ricorrenza ?? "una_tantum",
          dovutoCalcolato,
          dovuto,
          pagato,
          stato: statoDi(dovuto, pagato),
          pagatoIl: d.movimenti ? undefined : inc?.pagatoIl,
          nota: inc?.nota,
          ordineRiga,
          ordinePreventivo: p.accettatoAt ?? p.data,
        });
      };
      const ogni = (passo: number) => {
        const quante = Math.max(1, Math.ceil(mesi / passo));
        for (let i = 0; i < quante; i++) {
          const m = piuMesiIso(inizio, i * passo);
          voce(m, etichettaMeseIt(m), m, importo);
        }
      };
      switch (r.ricorrenza) {
        case "mensile":
          ogni(1);
          break;
        case "trimestrale":
          ogni(3);
          break;
        case "semestrale":
          ogni(6);
          break;
        case "annuale":
          ogni(12);
          break;
        default: {
          // LE RATE DELLA MODALITÀ DI PAGAMENTO (25/10/2026, fase 3): senza
          // modalità, il 50 e 50 di sempre. La prima all'ordine resta
          // «acconto» e la prima a fine lavori «saldo»: gli incassi già
          // segnati restano agganciati.
          const rate = rateDi(p.modalitaId, d.modalita ?? []);
          const ids = idRate(rate);
          const progetti = perRiga.get(rigaId) ?? [];
          const finiti = progetti.length > 0 && progetti.every((l) => progettoChiuso(l));
          const meseSaldo = progetti.length === 0
            ? meseAcc
            : finiti
              ? progetti.map((l) => meseDi(l.completatoAt)).filter(Boolean).sort().at(-1) ?? meseAcc
              : "";
          const dataOrdine = new Date(p.accettatoAt ?? p.data);
          let resto = importo;
          rate.forEach((rata, i) => {
            // l'ultima prende il resto: niente centesimi persi negli arrotondamenti
            const quota = i === rate.length - 1 ? arrot(resto) : arrot((importo * rata.pct) / 100);
            resto -= quota;
            const giorni = { giorni_30: 30, giorni_60: 60, giorni_90: 90 }[rata.momento as string];
            const mese =
              rata.momento === "fine_lavori"
                ? meseSaldo
                : giorni
                  ? meseDi(new Date(dataOrdine.getTime() + giorni * 86_400_000).toISOString())
                  : meseAcc;
            const nome =
              ids[i] === "acconto" ? "Acconto" : ids[i] === "saldo" ? "Saldo" : `Rata ${MOMENTI[rata.momento]}`;
            const etichetta =
              rata.momento === "fine_lavori" && !(finiti || progetti.length === 0)
                ? `${nome} ${rata.pct}% (lavoro non ancora finito)`
                : `${nome} ${rata.pct}%`;
            voce(ids[i], etichetta, mese, quota);
          });
        }
      }
    });
  }
  return d.movimenti ? distribuisciMovimenti(out, d.movimenti).voci : out;
}

// ── IL CONTO DEL CLIENTE: LA DISTRIBUZIONE DEGLI INCASSI (07/11/2026) ─────
/** Un pezzo di un movimento finito su una voce da incassare. */
export type QuotaMovimento = {
  movimentoId: string;
  voceId: string;
  importo: number;
  data: string;
  /** dato a mano (la voce scelta) o dal CRM (la più vecchia) */
  aMano: boolean;
};

/**
 * DOVE VA OGNI INCASSO (07/11/2026, deciso con l'utente: «proviamo la
 * distribuzione»). Per ogni cliente:
 *  1. prima le parti date a mano a una voce (le assegnazioni del movimento,
 *     anche quelle nate dai pagamenti segnati voce per voce prima di oggi);
 *  2. il resto di ogni movimento, dal più vecchio, va sulle voci ancora da
 *     pagare più vecchie: per mese (i mesi futuri dopo, il saldo di un
 *     lavoro non finito per ultimo), poi per preventivo e ordine di riga.
 * Quello che avanza è un ANTICIPO (credito del cliente): resta lì e copre
 * da solo le voci che matureranno, perché tutto si ricalcola ogni volta.
 */
export function distribuisciMovimenti(
  voci: VoceRicavo[],
  movimenti: Movimento[],
): { voci: VoceRicavo[]; quote: QuotaMovimento[]; credito: Map<string, number> } {
  const manca = new Map<string, number>();
  const perId = new Map<string, VoceRicavo>();
  const perAzienda = new Map<string, VoceRicavo[]>();
  for (const v of voci) {
    if (!v.aziendaId || v.dovuto <= 0) continue;
    manca.set(v.id, v.dovuto);
    perId.set(v.id, v);
    perAzienda.set(v.aziendaId, [...(perAzienda.get(v.aziendaId) ?? []), v]);
  }
  for (const vv of perAzienda.values())
    vv.sort(
      (a, b) =>
        (a.mese || "9999").localeCompare(b.mese || "9999") ||
        (a.ordinePreventivo ?? "").localeCompare(b.ordinePreventivo ?? "") ||
        a.ordineRiga - b.ordineRiga ||
        a.periodo.localeCompare(b.periodo),
    );
  const pagato = new Map<string, number>();
  const ultimo = new Map<string, string>();
  const quote: QuotaMovimento[] = [];
  const credito = new Map<string, number>();
  const ordinati = [...movimenti].sort(
    (a, b) => a.data.localeCompare(b.data) || (a.createdAt ?? "").localeCompare(b.createdAt ?? ""),
  );
  const dai = (m: Movimento, voceId: string, q: number, aMano: boolean) => {
    const quota = arrot(q);
    if (quota <= 0) return 0;
    manca.set(voceId, arrot((manca.get(voceId) ?? 0) - quota));
    pagato.set(voceId, arrot((pagato.get(voceId) ?? 0) + quota));
    ultimo.set(voceId, m.data);
    quote.push({ movimentoId: m.id, voceId, importo: quota, data: m.data, aMano });
    return quota;
  };
  // 1) le parti date a mano
  const avanzo = new Map<string, number>();
  for (const m of ordinati) {
    let resto = arrot(Number(m.importo) || 0);
    for (const a of m.assegnazioni ?? []) {
      const v = perId.get(a.voceId);
      if (!v || v.aziendaId !== m.aziendaId) continue; // voce sparita: torna nel resto
      const q = Math.min(resto, Number(a.importo) || 0, manca.get(v.id) ?? 0);
      if (q > 0.004) resto = arrot(resto - dai(m, v.id, q, true));
    }
    avanzo.set(m.id, resto);
  }
  // 2) il resto sul più vecchio
  for (const m of ordinati) {
    let resto = avanzo.get(m.id) ?? 0;
    if (resto <= 0.004) continue;
    for (const v of perAzienda.get(m.aziendaId) ?? []) {
      const q = Math.min(resto, manca.get(v.id) ?? 0);
      if (q > 0.004) resto = arrot(resto - dai(m, v.id, q, false));
      if (resto <= 0.004) break;
    }
    if (resto > 0.004) credito.set(m.aziendaId, arrot((credito.get(m.aziendaId) ?? 0) + resto));
  }
  return {
    voci: voci.map((v) => {
      const p = pagato.get(v.id) ?? 0;
      return { ...v, pagato: p, pagatoIl: p > 0 ? ultimo.get(v.id) : undefined, stato: statoDi(v.dovuto, p) };
    }),
    quote,
    credito,
  };
}

// ── IL VENDUTO IN BASE AL LAVORO FATTO (07/11/2026) ──────────────────────
/** Un pezzo di venduto attribuito al mese in cui il lavoro è stato fatto. */
export type QuotaLavoro = {
  aziendaId?: string;
  cliente: string;
  preventivoId: string;
  rigaId: string;
  servizioCodice: string;
  servizio: string;
  mese: string;
  importo: number;
};

/**
 * IL VENDUTO «IN BASE AL LAVORO FATTO» (07/11/2026, l'utente le vuole
 * tutte e due: prima acconto e saldo, accanto questa). I canoni valgono nel
 * loro mese come sempre. Una voce una tantum si divide sui mesi in cui sono
 * stati spuntati i suoi step: se a ottobre si è fatto il 30% degli step, a
 * ottobre va il 30% del prezzo. Gli step non ancora fatti non vanno in
 * nessun mese. Una voce senza progetti vale tutta nel mese dell'accettazione;
 * uno step fatto senza data prende il mese in cui il progetto è finito.
 */
export function vendutoPerLavoroFatto(voci: VoceRicavo[], lavori: Lavoro[]): QuotaLavoro[] {
  const perRiga = new Map<string, Lavoro[]>();
  for (const l of lavori)
    if (l.rigaId && !eProgettoReport(l)) perRiga.set(l.rigaId, [...(perRiga.get(l.rigaId) ?? []), l]);
  const out: QuotaLavoro[] = [];
  const unaTantum = new Map<string, VoceRicavo[]>();
  for (const v of voci) {
    if (v.ricorrenza !== "una_tantum") {
      if (v.mese)
        out.push({
          aziendaId: v.aziendaId,
          cliente: v.cliente,
          preventivoId: v.preventivoId,
          rigaId: v.rigaId,
          servizioCodice: v.servizioCodice,
          servizio: v.servizio,
          mese: v.mese,
          importo: v.dovuto,
        });
    } else unaTantum.set(v.rigaId, [...(unaTantum.get(v.rigaId) ?? []), v]);
  }
  for (const [rigaId, vv] of unaTantum) {
    const v0 = vv[0];
    const totale = vv.reduce((s, v) => s + v.dovuto, 0);
    if (totale <= 0) continue;
    const base = {
      aziendaId: v0.aziendaId,
      cliente: v0.cliente,
      preventivoId: v0.preventivoId,
      rigaId,
      servizioCodice: v0.servizioCodice,
      servizio: v0.servizio,
    };
    const progetti = perRiga.get(rigaId) ?? [];
    // i «pezzi» del lavoro: gli step (non saltati); un progetto senza step vale uno
    const pezzi: (string | null)[] = [];
    for (const l of progetti) {
      const ss = stepDi(l).filter((s) => !s.saltato);
      const fine = progettoChiuso(l) ? meseDi(l.completatoAt) || null : null;
      if (ss.length === 0) pezzi.push(fine);
      else for (const s of ss) pezzi.push(s.fatto ? meseDi(s.fattoAt) || fine || meseDi(v0.ordinePreventivo) : null);
    }
    if (pezzi.length === 0) {
      const m = meseDi(v0.ordinePreventivo);
      if (m) out.push({ ...base, mese: m, importo: arrot(totale) });
      continue;
    }
    const perMese = new Map<string, number>();
    for (const m of pezzi) if (m) perMese.set(m, (perMese.get(m) ?? 0) + 1);
    for (const [m, n] of perMese) out.push({ ...base, mese: m, importo: arrot((totale * n) / pezzi.length) });
  }
  return out;
}

// ── I RIEPILOGHI ─────────────────────────────────────────────────────────
export type Vista =
  | "cliente"
  | "contratto"
  | "voce"
  | "servizio"
  | "persona"
  | "persona_servizio"
  | "mese";

export const VISTE: { id: Vista; nome: string; spiega: string }[] = [
  { id: "cliente", nome: "Per cliente", spiega: "ore, costo, venduto e incassato di ogni cliente" },
  { id: "contratto", nome: "Per contratto", spiega: "ogni preventivo accettato" },
  { id: "voce", nome: "Per servizio del contratto", spiega: "ogni voce venduta, cliente per cliente" },
  { id: "servizio", nome: "Per servizio", spiega: "lo stesso servizio su tutti i clienti" },
  { id: "persona", nome: "Per persona", spiega: "ore e costo di ciascuno" },
  { id: "persona_servizio", nome: "Persona × servizio", spiega: "quanto ci ha messo ognuno su un servizio, contro quanto ce lo pagano" },
  { id: "mese", nome: "Per mese", spiega: "l'andamento mese per mese" },
];

export type Filtri = {
  dal?: string; // "YYYY-MM"
  al?: string;
  aziendaId?: string;
  personaId?: string;
  servizioCodice?: string;
  preventivoId?: string;
  stato?: StatoPagamento | "non_pagato";
};

/**
 * IL TEMPO MASSIMO USATO (24/10/2026, fase 2, regola dell'utente): il tempo
 * che possiamo fare è (venduto −40%) ÷ costo orario, quindi in euro il
 * costo delle ore può arrivare al 60% del venduto. Questo è quanto se n'è
 * usato, in %: oltre 100 si è lavorato più del previsto.
 */
export function tempoUsato(r: { costo: number; venduto: number; costoEsterno?: number }): number | null {
  const massimo = r.venduto * (1 - MARGINE);
  // solo le ore: acquisti e costi extra non sono tempo
  const ore = r.costo - (r.costoEsterno ?? 0);
  return massimo > 0 ? Math.round((ore / massimo) * 100) : null;
}

/** I NUMERI IN CIMA (24/10/2026): gli stessi nel report Redditività e
 *  nella Control Room, sulle ore e le voci già filtrate per periodo. */
export function kpiDi(voci: VoceRicavo[], ore: OraLavoro[]) {
  const venduto = voci.reduce((s, v) => s + v.dovuto, 0);
  const incassato = voci.reduce((s, v) => s + Math.min(v.pagato, v.dovuto), 0);
  const costo = ore.reduce((s, o) => s + o.costo, 0);
  const minuti = ore.reduce((s, o) => s + o.minuti, 0);
  const nonPagate = ore.filter((o) => o.pagamento === "non_pagato");
  const minutiNonPagati = nonPagate.reduce((s, o) => s + o.minuti, 0);
  const costoNonPagato = nonPagate.reduce((s, o) => s + o.costo, 0);
  const minutiPrima = ore.filter((o) => o.pagamento === "prima").reduce((s, o) => s + o.minuti, 0);
  const costoEsterno = ore.filter((o) => o.esterno).reduce((s, o) => s + o.costo, 0);
  const minutiEsterni = ore.reduce((s, o) => s + (o.minutiEsterni ?? 0), 0);
  return { venduto, incassato, daIncassare: Math.max(0, venduto - incassato), costo, costoEsterno, minuti, minutiEsterni, minutiNonPagati, costoNonPagato, minutiPrima };
}

export type RigaRiepilogo = {
  chiave: string;
  etichetta: string;
  sotto?: string;
  minuti: number;
  /** tutti i costi: ore + acquisti + costi extra */
  costo: number;
  /** di cui acquisti e costi extra (25/10/2026, fase 4) */
  costoEsterno?: number;
  /** ore delle partite IVA e dei fornitori (07/11/2026), a parte dai minuti del team */
  minutiEsterni?: number;
  venduto: number;
  incassato: number;
  daIncassare: number;
  /** venduto «di riferimento» per persona × servizio (intero, non diviso) */
  vendutoServizio?: number;
  /** ore (e costo) su lavori il cui pagamento non è ancora arrivato */
  minutiNonPagati?: number;
  costoNonPagato?: number;
  /** ore fatte prima che il cliente pagasse (poi ha pagato) */
  minutiPrima?: number;
};

const nelPeriodo = (m: string, f: Filtri) =>
  !!m && (!f.dal || m >= f.dal) && (!f.al || m <= f.al);

export function filtraOre(ore: OraLavoro[], f: Filtri): OraLavoro[] {
  return ore.filter(
    (o) =>
      (!f.dal && !f.al ? true : nelPeriodo(o.mese, f)) &&
      (!f.aziendaId || o.aziendaId === f.aziendaId) &&
      (!f.personaId || o.personaId === f.personaId) &&
      (!f.servizioCodice || o.servizioCodice === f.servizioCodice) &&
      (!f.preventivoId || o.preventivoId === f.preventivoId),
  );
}

export function filtraVoci(voci: VoceRicavo[], f: Filtri): VoceRicavo[] {
  return voci.filter(
    (v) =>
      (!f.dal && !f.al ? true : nelPeriodo(v.mese, f)) &&
      (!f.aziendaId || v.aziendaId === f.aziendaId) &&
      (!f.servizioCodice || v.servizioCodice === f.servizioCodice) &&
      (!f.preventivoId || v.preventivoId === f.preventivoId) &&
      (!f.stato ||
        (f.stato === "non_pagato" ? v.stato === "da_pagare" || v.stato === "parziale" : v.stato === f.stato)),
  );
}

export function riepiloga(
  vista: Vista,
  ore: OraLavoro[],
  voci: VoceRicavo[],
  etichettaContratto: (preventivoId: string) => string,
): RigaRiepilogo[] {
  const righe = new Map<string, RigaRiepilogo>();
  const riga = (chiave: string, etichetta: string, sotto?: string) => {
    let r = righe.get(chiave);
    if (!r) {
      r = { chiave, etichetta, sotto, minuti: 0, costo: 0, venduto: 0, incassato: 0, daIncassare: 0 };
      righe.set(chiave, r);
    }
    return r;
  };
  const chiaveOra = (o: OraLavoro): [string, string, string?] | null => {
    switch (vista) {
      case "cliente":
        return [o.aziendaId || o.cliente, o.cliente];
      case "contratto":
        return o.preventivoId
          ? [o.preventivoId, etichettaContratto(o.preventivoId)]
          : [`fuori:${o.aziendaId || o.cliente}`, `${o.cliente} · fuori dai contratti`];
      case "voce":
        return o.rigaId
          ? [o.rigaId, o.servizio, o.cliente]
          : [`fuori:${o.aziendaId || o.cliente}:${o.servizio}`, o.servizio, o.cliente];
      case "servizio":
        return [o.servizioCodice || o.servizio, o.servizio];
      case "persona":
        return [o.personaId || o.persona, o.persona];
      case "persona_servizio":
        return [`${o.personaId || o.persona}|${o.servizioCodice || o.servizio}`, o.persona, o.servizio];
      case "mese":
        return [o.mese, etichettaMeseIt(o.mese)];
    }
  };
  for (const o of ore) {
    const k = chiaveOra(o);
    if (!k) continue;
    const r = riga(...k);
    r.minuti += o.minuti;
    r.costo += o.costo;
    if (o.esterno) r.costoEsterno = (r.costoEsterno ?? 0) + o.costo;
    if (o.minutiEsterni) r.minutiEsterni = (r.minutiEsterni ?? 0) + o.minutiEsterni;
    if (o.pagamento === "non_pagato") {
      r.minutiNonPagati = (r.minutiNonPagati ?? 0) + o.minuti;
      r.costoNonPagato = (r.costoNonPagato ?? 0) + o.costo;
    }
    if (o.pagamento === "prima") r.minutiPrima = (r.minutiPrima ?? 0) + o.minuti;
  }
  // per persona il ricavo non si divide; persona × servizio mostra il
  // venduto del servizio intero, come riferimento
  if (vista !== "persona") {
    const vendutoPerServizio = new Map<string, { venduto: number; incassato: number }>();
    for (const v of voci) {
      const s = vendutoPerServizio.get(v.servizioCodice) ?? { venduto: 0, incassato: 0 };
      s.venduto += v.dovuto;
      s.incassato += Math.min(v.pagato, v.dovuto);
      vendutoPerServizio.set(v.servizioCodice, s);
    }
    if (vista === "persona_servizio") {
      for (const r of righe.values()) {
        const codice = r.chiave.split("|")[1];
        r.vendutoServizio = vendutoPerServizio.get(codice)?.venduto ?? 0;
      }
    } else {
      for (const v of voci) {
        let k: [string, string, string?];
        switch (vista) {
          case "cliente":
            k = [v.aziendaId || v.cliente, v.cliente];
            break;
          case "contratto":
            k = [v.preventivoId, etichettaContratto(v.preventivoId)];
            break;
          case "voce":
            k = [v.rigaId, v.servizio, v.cliente];
            break;
          case "servizio":
            k = [v.servizioCodice, v.servizio];
            break;
          default:
            k = [v.mese, etichettaMeseIt(v.mese)];
        }
        const r = riga(...k);
        r.venduto += v.dovuto;
        r.incassato += Math.min(v.pagato, v.dovuto);
        r.daIncassare += Math.max(0, v.dovuto - v.pagato);
      }
    }
  }
  const tutte = [...righe.values()].map((r) => ({
    ...r,
    costo: arrot(r.costo),
    venduto: arrot(r.venduto),
    incassato: arrot(r.incassato),
    daIncassare: arrot(r.daIncassare),
    costoNonPagato: r.costoNonPagato != null ? arrot(r.costoNonPagato) : undefined,
  }));
  return vista === "mese"
    ? tutte.sort((a, b) => a.chiave.localeCompare(b.chiave))
    : tutte.sort((a, b) => b.venduto - a.venduto || b.costo - a.costo || a.etichetta.localeCompare(b.etichetta, "it"));
}

export const margine = (r: Pick<RigaRiepilogo, "venduto" | "costo">) => arrot(r.venduto - r.costo);
export const marginePct = (r: Pick<RigaRiepilogo, "venduto" | "costo">) =>
  r.venduto > 0 ? Math.round(((r.venduto - r.costo) / r.venduto) * 1000) / 10 : null;

/**
 * A QUALE VOCE DA INCASSARE APPARTIENE UN'ORA (18/10/2026) e se quella voce
 * era pagata: canone mensile → il giro N è l'N-esimo mese del canone; altri
 * canoni → il periodo in corso nel mese del lavoro; una tantum → l'ACCONTO
 * (il lavoro dovrebbe partire dopo l'acconto). Senza voce: «nessuno».
 */
export function conPagamento(ore: OraLavoro[], voci: VoceRicavo[]): OraLavoro[] {
  const perRiga = new Map<string, VoceRicavo[]>();
  for (const v of voci) perRiga.set(v.rigaId, [...(perRiga.get(v.rigaId) ?? []), v]);
  for (const vv of perRiga.values()) vv.sort((a, b) => a.periodo.localeCompare(b.periodo));
  return ore.map((o) => {
    const vv = o.rigaId ? perRiga.get(o.rigaId) : undefined;
    if (!vv?.length) return { ...o, pagamento: "nessuno" as const };
    let v: VoceRicavo | undefined;
    if (vv[0].ricorrenza === "una_tantum") v = vv.find((x) => x.periodo === "acconto");
    else if (vv[0].ricorrenza === "mensile" && o.numeroGiro) v = vv[o.numeroGiro - 1];
    else v = [...vv].reverse().find((x) => x.mese && x.mese <= o.mese) ?? vv[0];
    if (!v) return { ...o, pagamento: "nessuno" as const };
    if (v.stato !== "pagato" && v.stato !== "zero") return { ...o, pagamento: "non_pagato" as const };
    const giorno = o.giorno.slice(0, 10);
    return { ...o, pagamento: v.pagatoIl && v.pagatoIl > giorno ? ("prima" as const) : ("pagato" as const) };
  });
}

/**
 * 💸 I COSTI ESTERNI DELLE COMMESSE (25/10/2026, fase 4 del checkup):
 *  · ACQUISTI: il «prezzo d'acquisto» del prodotto in catalogo × quantità,
 *    negli stessi periodi in cui matura il ricavo della voce (una tantum
 *    all'accettazione; canoni e licenze a ogni mese, trimestre, anno)
 *  · COSTI EXTRA: scritti a mano nella commessa (fornitori, stampe, budget
 *    pubblicitario…), archivio `costi` (lo vede solo la Proprietà)
 * Viaggiano come «ore» a 0 minuti, con `esterno`: entrano nelle viste e
 * nel margine, non nel tempo usato.
 */
export function costiEsterni(d: {
  preventivi: PreventivoInviato[];
  servizi: Servizio[];
  costi: Costo[];
  aziende: Contatto[];
}): OraLavoro[] {
  const aziende = new Map(d.aziende.map((a) => [a.id, a]));
  const servizi = new Map(d.servizi.map((s) => [s.codice, s]));
  const out: OraLavoro[] = [];
  const base = (
    o: Omit<OraLavoro, "mese" | "minuti" | "costoOrario" | "persona" | "esterno" | "pagamento"> & { persona?: string },
  ): OraLavoro => ({
    ...o,
    mese: meseDi(o.giorno),
    minuti: 0,
    costoOrario: 0,
    persona: o.persona ?? "Acquisti e costi esterni",
    esterno: true,
    pagamento: "nessuno",
  });
  const accettati = d.preventivi.filter((p) => statoPreventivo(p) === "accettato");
  for (const p of accettati) {
    const cliente = (p.contattoId ? nomeAzienda(aziende.get(p.contattoId)) : "") || p.cliente;
    const { inizio, mesi } = periodoCanoni(p);
    p.righe.forEach((r, i) => {
      const prezzo = servizi.get(r.codice)?.prezzoAcquisto;
      if (!prezzo) return;
      const rigaId = r.id ?? `${p.id}:${i}`;
      const costo = arrot(prezzo * Math.max(1, r.quantita || 1));
      const passo = { mensile: 1, trimestrale: 3, semestrale: 6, annuale: 12 }[r.ricorrenza as string];
      const mesiCosto = passo
        ? Array.from({ length: Math.max(1, Math.ceil(mesi / passo)) }, (_, k) => piuMesiIso(inizio, k * passo))
        : [meseDi(p.accettatoAt ?? p.data)];
      for (const m of mesiCosto)
        out.push(
          base({
            id: `acq-${rigaId}-${m}`,
            tipo: "Acquisto",
            giorno: `${m}-01`,
            aziendaId: p.contattoId,
            cliente,
            preventivoId: p.id,
            rigaId,
            servizioCodice: r.codice,
            servizio: r.nome,
            lavoro: `Acquisto: ${r.nome}`,
            costo,
          }),
        );
    });
  }
  const perId = new Map(accettati.map((p) => [p.id, p]));
  for (const c of d.costi) {
    const p = c.preventivoId ? perId.get(c.preventivoId) : undefined;
    const riga = p?.righe.find((r) => r.id === c.rigaId);
    // l'abbonamento si ripete ogni mese fino alla fine del contratto, o
    // fino al mese di oggi se il contratto non ha una fine
    const primo = c.data.slice(0, 7);
    const fine = p ? fineContratto(p) : null;
    const ultimo = c.ogniMese ? (fine ? meseDi(fine.toISOString()) : meseDi(new Date().toISOString())) : primo;
    const mesiCosto: string[] = [];
    for (let m = primo; m <= ultimo && mesiCosto.length < 120; m = piuMesiIso(m, 1)) mesiCosto.push(m);
    for (const m of mesiCosto)
    out.push(
      base({
        id: c.ogniMese ? `extra-${c.id}-${m}` : `extra-${c.id}`,
        tipo: "Costo extra",
        giorno: c.ogniMese ? `${m}-01` : c.data.slice(0, 10),
        aziendaId: c.aziendaId,
        cliente: nomeAzienda(aziende.get(c.aziendaId)) || c.aziendaNome || "—",
        preventivoId: c.preventivoId,
        rigaId: c.rigaId,
        servizioCodice: riga?.codice,
        servizio: riga?.nome ?? TIPO_COSTO_LABELS[c.tipo] ?? "Costo extra",
        lavoro: c.descrizione || TIPO_COSTO_LABELS[c.tipo] || "Costo extra",
        costo: Number(c.importo) || 0,
        // 07/11/2026: chi l'ha fatto e le sue ore (solo sul primo mese di un abbonamento)
        ...(c.fornitore ? { persona: `${c.fornitore} (esterno)` } : {}),
        ...(c.ore && m === primo ? { minutiEsterni: Math.round(c.ore * 60) } : {}),
      }),
    );
  }
  return out;
}

export const PAGAMENTO_ORA_LABELS: Record<PagamentoOra, string> = {
  pagato: "Pagato",
  prima: "Lavorato prima del pagamento",
  non_pagato: "Non ancora pagato",
  nessuno: "—",
};

/**
 * 📊 I COSTI MEDI DEI SERVIZI A TEMPO (25/10/2026, richiesta dell'utente:
 * «una zona che nel tempo mi consiglia i costi in base ad una media fatta
 * per i servizi a tempo»). Per ogni servizio SENZA prezzo d'acquisto, sui
 * lavori CHIUSI con del tempo segnato (un pezzo una tantum o un giro di un
 * canone): ore medie, costo medio (ore × costo orario + costi extra della
 * voce divisi fra i suoi lavori), prezzo medio a cui è stato venduto,
 * margine medio e il PREZZO CONSIGLIATO per tenere il margine di casa
 * (costo ÷ 0,6). I lavori chiusi a zero minuti non si contano: falserebbero
 * la media verso il basso.
 */
export type CostoMedio = {
  codice: string;
  servizio: string;
  /** lavori chiusi con del tempo, usati per la media */
  lavori: number;
  /** lavori chiusi senza tempo segnato, lasciati fuori */
  esclusi: number;
  minutiMedi: number;
  costoMedio: number;
  prezzoMedio: number | null;
  marginePct: number | null;
  prezzoConsigliato: number;
  listino: number | null;
};

export function costiMediServizi(d: {
  preventivi: PreventivoInviato[];
  lavori: Lavoro[];
  ore: OraLavoro[];
  servizi: Servizio[];
}): CostoMedio[] {
  const servizi = new Map(d.servizi.map((s) => [s.codice, s]));
  const accettati = new Map(
    d.preventivi.filter((p) => statoPreventivo(p) === "accettato").map((p) => [p.id, p]),
  );
  const orePerLavoro = new Map<string, { minuti: number; costo: number }>();
  const extraPerRiga = new Map<string, number>();
  // i costi extra di TUTTA la commessa (senza voce): divisi fra tutti i suoi lavori
  const extraPerCommessa = new Map<string, number>();
  for (const o of d.ore) {
    if (o.esterno) {
      if (o.tipo === "Costo extra" && o.rigaId)
        extraPerRiga.set(o.rigaId, (extraPerRiga.get(o.rigaId) ?? 0) + o.costo);
      else if (o.tipo === "Costo extra" && o.preventivoId)
        extraPerCommessa.set(o.preventivoId, (extraPerCommessa.get(o.preventivoId) ?? 0) + o.costo);
      continue;
    }
    if (!o.lavoroId) continue;
    const x = orePerLavoro.get(o.lavoroId) ?? { minuti: 0, costo: 0 };
    x.minuti += o.minuti;
    x.costo += o.costo;
    orePerLavoro.set(o.lavoroId, x);
  }
  const lavoriPerRiga = new Map<string, number>();
  const lavoriPerCommessa = new Map<string, number>();
  for (const l of d.lavori) {
    if (l.rigaId) lavoriPerRiga.set(l.rigaId, (lavoriPerRiga.get(l.rigaId) ?? 0) + 1);
    if (l.preventivoId && !eProgettoReport(l))
      lavoriPerCommessa.set(l.preventivoId, (lavoriPerCommessa.get(l.preventivoId) ?? 0) + 1);
  }

  const acc = new Map<string, { n: number; esclusi: number; minuti: number; costo: number; prezzi: number[] }>();
  for (const l of d.lavori) {
    if (!l.preventivoId || !l.servizioCodice || eProgettoReport(l) || !progettoChiuso(l)) continue;
    const p = accettati.get(l.preventivoId);
    if (!p) continue;
    const s = servizi.get(l.servizioCodice);
    if (s?.prezzoAcquisto) continue; // non è un servizio a tempo
    const a = acc.get(l.servizioCodice) ?? { n: 0, esclusi: 0, minuti: 0, costo: 0, prezzi: [] };
    const ore = orePerLavoro.get(l.id);
    if (!ore || ore.minuti <= 0) {
      a.esclusi += 1;
      acc.set(l.servizioCodice, a);
      continue;
    }
    const extra =
      (l.rigaId ? (extraPerRiga.get(l.rigaId) ?? 0) / Math.max(1, lavoriPerRiga.get(l.rigaId) ?? 1) : 0) +
      (extraPerCommessa.get(l.preventivoId) ?? 0) / Math.max(1, lavoriPerCommessa.get(l.preventivoId) ?? 1);
    a.n += 1;
    a.minuti += ore.minuti;
    a.costo += ore.costo + extra;
    // il prezzo di questo lavoro: un giro del canone, o un pezzo della voce
    const r = p.righe.find((x) => x.id === l.rigaId);
    if (r && r.codice === l.servizioCodice && r.prezzoNetto != null) {
      const sconto = 1 - (p.scontoPct || 0) / 100;
      const voce = imponibileRiga(r) * sconto;
      a.prezzi.push(l.numeroGiro != null ? voce : voce / Math.max(1, r.quantita || 1));
    }
    acc.set(l.servizioCodice, a);
  }
  return [...acc.entries()]
    .map(([codice, a]): CostoMedio => {
      const costoMedio = a.n ? arrot(a.costo / a.n) : 0;
      const prezzoMedio = a.prezzi.length ? arrot(a.prezzi.reduce((x, y) => x + y, 0) / a.prezzi.length) : null;
      return {
        codice,
        servizio: servizi.get(codice)?.nome ?? codice,
        lavori: a.n,
        esclusi: a.esclusi,
        minutiMedi: a.n ? Math.round(a.minuti / a.n) : 0,
        costoMedio,
        prezzoMedio,
        marginePct: prezzoMedio ? Math.round(((prezzoMedio - costoMedio) / prezzoMedio) * 100) : null,
        prezzoConsigliato: Math.ceil(costoMedio / (1 - MARGINE) / 5) * 5,
        listino: servizi.get(codice)?.prezzoNetto ?? null,
      };
    })
    .sort((x, y) => y.lavori - x.lavori || x.servizio.localeCompare(y.servizio, "it"));
}
