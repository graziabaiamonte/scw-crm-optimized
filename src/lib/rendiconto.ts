// 📒 IL RENDICONTO «COME L'EXCEL» — I CONTI (05/12/2026)
//
// Per ogni cliente e mese, le righe del vecchio Excel «Rendiconto CLIENTI»:
//   ore lavorate · costo delle ore · fornitori esterni · varie ·
//   costi totali · pagato dal cliente · profitto lordo
// Decisioni della Proprietà (05/12/2026):
//  · le ORE le propone il CRM (step, timer, appuntamenti, compiti: le stesse
//    del report Redditività) e si correggono a mano: vale la correzione;
//  · il costo delle ore = ore × costo orario pieno dei Parametri economici
//    (30 € personale + 5 € costi fissi, come nell'Excel);
//  · i FORNITORI: entrano da soli i costi segnati con «+ Costo» (le «varie»
//    vanno nella riga Varie), più quelli scritti a mano; i costi nati da un
//    ORDINE FORNITORE entrano solo dopo un «sì» (finché non si sceglie
//    restano «da decidere»);
//  · il PAGATO lo scrive la Proprietà: imponibile, nel mese dell'incasso;
//  · un mese IMPORTATO DALL'EXCEL vale com'è nell'Excel: lì il CRM non
//    aggiunge niente (i suoi numeri si vedono solo come promemoria).
import type { Contatto } from "@/lib/contatti-store";
import type { Costo } from "@/lib/costi-store";
import type { OraLavoro } from "@/lib/redditivita";
import type { PreventivoInviato } from "@/lib/archivio-preventivi-store";
import { fineContratto } from "@/lib/archivio-preventivi-store";
import type { RigaRendiconto, VoceManuale } from "@/lib/rendiconto-store";

export const MESI_CORTI = ["Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
export const MESI_LUNGHI = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
];

const tondo = (n: number) => Math.round(n * 100) / 100;
const somma = (v: { importo: number }[]) => tondo(v.reduce((s, x) => s + (Number(x.importo) || 0), 0));
export const meseOggi = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const piuUnMese = (m: string) => {
  const [a, mm] = m.split("-").map(Number);
  return mm === 12 ? `${a + 1}-01` : `${a}-${String(mm + 1).padStart(2, "0")}`;
};

/** Un costo del CRM che cade in quel mese. */
export type CostoDelMese = {
  /** la chiave della scelta (per gli ordini) o l'id del costo */
  chiave: string;
  costoId: string;
  importo: number;
  descrizione: string;
  fornitore?: string;
  ordineId?: string;
};

export type Cella = {
  aziendaId: string;
  mese: string;
  excel: boolean;
  /** le ore che conta il CRM (anche nei mesi dell'Excel, come promemoria) */
  oreCrm: number;
  /** le ore che valgono */
  ore: number;
  oreCorrette: boolean;
  costoOre: number;
  fornitoriCrm: CostoDelMese[];
  ordiniSi: CostoDelMese[];
  ordiniNo: CostoDelMese[];
  ordiniDaDecidere: CostoDelMese[];
  fornitoriMano: VoceManuale[];
  varieCrm: CostoDelMese[];
  varieMano: VoceManuale[];
  fornitori: number;
  varie: number;
  costi: number;
  /** null = non scritto */
  pagato: number | null;
  profitto: number;
  nota?: string;
  /** qualcosa da mostrare (ore, costi, pagato o una riga a mano) */
  vuota: boolean;
};

/** La chiave della scelta su un costo d'ordine: l'id del costo cambia quando
 *  l'ordine si risalva, l'ordine, la data e l'importo no (se cambiano, il
 *  CRM lo richiede: è giusto, il costo non è più quello). */
export const chiaveOrdine = (c: Costo) => `${c.ordineId}:${String(c.data).slice(0, 10)}:${tondo(Number(c.importo) || 0)}`;

const nomeDi = (a?: Contatto) => (a ? (a.azienda || a.nome || "").trim() : "");

export type DatiRendiconto = {
  aziende: Contatto[];
  /** le ore del report Redditività (si usano solo quelle del team) */
  ore: OraLavoro[];
  costi: Costo[];
  preventivi: PreventivoInviato[];
  righe: RigaRendiconto[];
  costoOrario: number;
};

export type Rendiconto = {
  celle: Map<string, Cella>;
  cella: (aziendaId: string, mese: string) => Cella;
};

const chiave = (aziendaId: string, mese: string) => `${aziendaId}|${mese}`;

export function calcolaRendiconto(d: DatiRendiconto): Rendiconto {
  const minuti = new Map<string, number>();
  for (const o of d.ore) {
    if (o.esterno || !o.aziendaId || !o.mese) continue;
    const k = chiave(o.aziendaId, o.mese);
    minuti.set(k, (minuti.get(k) ?? 0) + (o.minuti || 0));
  }

  // i costi del CRM, mese per mese (un abbonamento si ripete fino alla fine
  // del contratto, o fino a oggi, come nel report Redditività)
  const prev = new Map(d.preventivi.map((p) => [p.id, p]));
  const costiMese = new Map<string, { c: Costo; m: string }[]>();
  const oggi = meseOggi();
  for (const c of d.costi) {
    if (!c.aziendaId || !c.data) continue;
    const primo = String(c.data).slice(0, 7);
    let ultimo = primo;
    if (c.ogniMese) {
      const p = c.preventivoId ? prev.get(c.preventivoId) : undefined;
      const fine = p ? fineContratto(p) : null;
      ultimo = fine ? fine.toISOString().slice(0, 7) : oggi;
    }
    let n = 0;
    for (let m = primo; m <= ultimo && n < 120; m = piuUnMese(m), n++) {
      const k = chiave(c.aziendaId, m);
      costiMese.set(k, [...(costiMese.get(k) ?? []), { c, m }]);
    }
  }

  // le righe a mano (dopo l'unione di due aziende possono essere due per
  // lo stesso mese: si sommano)
  const mano = new Map<string, RigaRendiconto[]>();
  for (const r of d.righe) {
    const k = chiave(r.aziendaId, r.mese);
    mano.set(k, [...(mano.get(k) ?? []), r]);
  }

  const costruisci = (aziendaId: string, mese: string): Cella => {
    const k = chiave(aziendaId, mese);
    const rr = mano.get(k) ?? [];
    const excel = rr.some((r) => r.origine === "excel");
    const oreCrm = tondo((minuti.get(k) ?? 0) / 60);
    const oreScritte = rr.map((r) => r.ore).find((v) => v != null);
    const oreCorrette = oreScritte != null && !excel;
    const ore = oreScritte != null ? Number(oreScritte) : excel ? 0 : oreCrm;
    const scelte: Record<string, boolean> = Object.assign({}, ...rr.map((r) => r.ordini ?? {}));

    const fornitoriCrm: CostoDelMese[] = [];
    const varieCrm: CostoDelMese[] = [];
    const ordiniSi: CostoDelMese[] = [];
    const ordiniNo: CostoDelMese[] = [];
    const ordiniDaDecidere: CostoDelMese[] = [];
    for (const { c } of costiMese.get(k) ?? []) {
      const voce: CostoDelMese = {
        chiave: c.ordineId ? chiaveOrdine(c) : c.id,
        costoId: c.id,
        importo: Number(c.importo) || 0,
        descrizione: c.descrizione?.split("\n")[0] || c.fornitore || "Costo",
        fornitore: c.fornitore,
        ordineId: c.ordineId,
      };
      if (c.ordineId) {
        const s = scelte[voce.chiave];
        if (s === true) ordiniSi.push(voce);
        else if (s === false) ordiniNo.push(voce);
        else ordiniDaDecidere.push(voce);
      } else if (c.tipo === "varie") varieCrm.push(voce);
      else fornitoriCrm.push(voce);
    }
    const fornitoriMano = rr.flatMap((r) => r.costi ?? []);
    const varieMano = rr.flatMap((r) => r.varie ?? []);
    const pagati = rr.map((r) => r.pagato).filter((v): v is number => v != null);
    const pagato = pagati.length ? tondo(pagati.reduce((s, v) => s + Number(v), 0)) : null;

    // nel mese dell'Excel valgono solo i numeri dell'Excel (e le aggiunte a mano)
    const fornitori = excel
      ? somma(fornitoriMano)
      : tondo(somma(fornitoriCrm) + somma(ordiniSi) + somma(fornitoriMano));
    const varie = excel ? somma(varieMano) : tondo(somma(varieCrm) + somma(varieMano));
    const costoOre = tondo(ore * d.costoOrario);
    const costi = tondo(costoOre + fornitori + varie);
    return {
      aziendaId,
      mese,
      excel,
      oreCrm,
      ore,
      oreCorrette,
      costoOre,
      fornitoriCrm,
      ordiniSi,
      ordiniNo,
      ordiniDaDecidere: excel ? [] : ordiniDaDecidere,
      fornitoriMano,
      varieCrm,
      varieMano,
      fornitori,
      varie,
      costi,
      pagato,
      profitto: tondo((pagato ?? 0) - costi),
      nota: rr.map((r) => r.nota).find(Boolean),
      vuota:
        rr.length === 0 &&
        oreCrm === 0 &&
        !(costiMese.get(k) ?? []).length,
    };
  };

  const celle = new Map<string, Cella>();
  const chiavi = new Set([...minuti.keys(), ...costiMese.keys(), ...mano.keys()]);
  for (const k of chiavi) {
    const [aziendaId, mese] = k.split("|");
    celle.set(k, costruisci(aziendaId, mese));
  }
  return {
    celle,
    cella: (aziendaId, mese) => celle.get(chiave(aziendaId, mese)) ?? costruisci(aziendaId, mese),
  };
}

/** I 12 mesi di un anno. */
export const mesiDellAnno = (anno: number) =>
  Array.from({ length: 12 }, (_, i) => `${anno}-${String(i + 1).padStart(2, "0")}`);

export type TotaleAnno = {
  ore: number;
  costoOre: number;
  fornitori: number;
  varie: number;
  costi: number;
  pagato: number;
  profitto: number;
  mesiExcel: number;
  mesiCrm: number;
};

export function totaleAnno(r: Rendiconto, aziendaId: string, anno: number): TotaleAnno {
  const t: TotaleAnno = { ore: 0, costoOre: 0, fornitori: 0, varie: 0, costi: 0, pagato: 0, profitto: 0, mesiExcel: 0, mesiCrm: 0 };
  for (const m of mesiDellAnno(anno)) {
    const c = r.celle.get(chiave(aziendaId, m));
    if (!c || c.vuota) continue;
    t.ore += c.ore;
    t.costoOre += c.costoOre;
    t.fornitori += c.fornitori;
    t.varie += c.varie;
    t.costi += c.costi;
    t.pagato += c.pagato ?? 0;
    t.profitto += c.profitto;
    if (c.excel) t.mesiExcel += 1;
    else t.mesiCrm += 1;
  }
  for (const k of Object.keys(t) as (keyof TotaleAnno)[]) t[k] = tondo(t[k]);
  return t;
}

/** Gli anni con dei numeri fino a quello di oggi (le rate future di un
 *  ordine non aprono un anno che non è ancora cominciato). */
export function anniDelRendiconto(r: Rendiconto): number[] {
  const oggi = new Date().getFullYear();
  const anni = new Set<number>([oggi]);
  for (const c of r.celle.values()) {
    const a = Number(c.mese.slice(0, 4));
    if (!c.vuota && a <= oggi) anni.add(a);
  }
  return [...anni].sort((a, b) => a - b);
}

/** I progetti interni stanno in fondo, come nell'Excel. */
export const eInterno = (a?: Contatto) => /^(scalaweb|notapp)\b/i.test(nomeDi(a));

/** I clienti del Rendiconto: quelli del CRM (zona Clienti) e chiunque abbia
 *  dei numeri. */
export function clientiDelRendiconto(r: Rendiconto, aziende: Contatto[]) {
  const conNumeri = new Set([...r.celle.values()].filter((c) => !c.vuota).map((c) => c.aziendaId));
  return aziende
    .filter((a) => a.relazione === "cliente" || conNumeri.has(a.id))
    .map((a) => ({ id: a.id, nome: nomeDi(a) || "—", interno: eInterno(a), conNumeri: conNumeri.has(a.id) }));
}

/** Tutti i costi d'ordine ancora da decidere, dal più vecchio. */
export function ordiniDaDecidere(r: Rendiconto) {
  return [...r.celle.values()]
    .flatMap((c) => c.ordiniDaDecidere.map((o) => ({ ...o, aziendaId: c.aziendaId, mese: c.mese })))
    .sort((a, b) => a.mese.localeCompare(b.mese));
}

export const etichettaMese = (m: string) => {
  const [a, mm] = m.split("-").map(Number);
  return `${MESI_LUNGHI[mm - 1]} ${a}`;
};
