// 📒 IL RENDICONTO IN EXCEL (05/12/2026, richiesta della Proprietà: «permettimi
// di fare i report sempre dalla zona di rendiconto … ed esportazione totale,
// così a colpo d'occhio posso esportare tutte le varie info»).
//  · `esportaVista`  : la tabella che si sta guardando, così com'è;
//  · `esportaCliente`: il foglio di un cliente, un blocco per anno, con le
//                      righe del vecchio Excel;
//  · `esportaTutto`  : un file solo con il totale dei clienti anno per anno,
//                      tutti i mesi di tutti i clienti in una tabella da
//                      filtrare, e un foglio per ogni cliente.
import {
  MESI_CORTI,
  mesiDellAnno,
  totaleAnno,
  type Cella,
  type Rendiconto,
} from "@/lib/rendiconto";

export type ClienteExcel = { id: string; nome: string; interno: boolean };

const t2 = (n: number) => Math.round(n * 100) / 100;
const descr = (v: { importo: number; descrizione?: string }[]) =>
  v.map((x) => `${x.descrizione || "—"} (${t2(x.importo)} €)`).join(" · ");
const descrFornitori = (c: Cella) =>
  c.excel
    ? descr(c.fornitoriMano)
    : descr([...c.fornitoriCrm, ...c.ordiniSi, ...c.fornitoriMano]);
const descrVarie = (c: Cella) => (c.excel ? descr(c.varieMano) : descr([...c.varieCrm, ...c.varieMano]));

/** Il nome di un foglio Excel: niente caratteri vietati, al massimo 31, unico. */
function nomeFoglio(nome: string, usati: Set<string>): string {
  const base = nome.replace(/[\\/?*[\]:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 28) || "Cliente";
  let n = base;
  let i = 2;
  while (usati.has(n.toLowerCase())) n = `${base.slice(0, 26)} ${i++}`;
  usati.add(n.toLowerCase());
  return n;
}

async function scarica(fogli: { nome: string; righe: (string | number | null)[][]; larghezze?: number[] }[], file: string) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const usati = new Set<string>();
  for (const f of fogli) {
    const ws = XLSX.utils.aoa_to_sheet(f.righe);
    if (f.larghezze) ws["!cols"] = f.larghezze.map((w) => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, nomeFoglio(f.nome, usati));
  }
  XLSX.writeFile(wb, file);
}

const oggi = () => {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, "0")}-${String(d.getMonth() + 1).padStart(2, "0")}-${d.getFullYear()}`;
};

/** La tabella che si sta guardando, così com'è. */
export function esportaVista(titolo: string, righe: (string | number | null)[][]) {
  return scarica([{ nome: titolo, righe, larghezze: [30, ...righe[0].slice(1).map(() => 12)] }], `Rendiconto - ${titolo} - ${oggi()}.xlsx`);
}

/** Le righe del foglio di un cliente per un anno, come nel vecchio Excel. */
function bloccoAnno(r: Rendiconto, c: ClienteExcel, anno: number, costoOrario: number): (string | number | null)[][] {
  const celle = mesiDellAnno(anno).map((m) => r.cella(c.id, m));
  const t = totaleAnno(r, c.id, anno);
  const pct = (v: number) => (t.pagato ? `${Math.round((v / t.pagato) * 100)}%` : "");
  const riga = (lab: string, f: (x: Cella) => number | string | null, tot: number | string | null, p: string = "") => [
    lab,
    ...celle.map((x) => (x.vuota && typeof f(x) === "number" && !f(x) ? null : f(x))),
    tot,
    p,
  ];
  return [
    [`${c.nome} · ${anno}`, ...MESI_CORTI, "Totale", "%"],
    ["Da dove", ...celle.map((x) => (x.vuota ? "" : x.excel ? "Excel" : "CRM")), "", ""],
    riga("Ore lavorate", (x) => t2(x.ore), t2(t.ore)),
    riga("Ore contate dal CRM", (x) => (x.excel ? null : t2(x.oreCrm)), null),
    riga(`Costo delle ore (× ${costoOrario} €)`, (x) => x.costoOre, t.costoOre, pct(t.costoOre)),
    riga("Fornitori esterni", (x) => x.fornitori, t.fornitori, pct(t.fornitori)),
    riga("Descrizione fornitori", (x) => descrFornitori(x) || null, null),
    riga("Varie", (x) => x.varie, t.varie, pct(t.varie)),
    riga("Descrizione varie", (x) => descrVarie(x) || null, null),
    riga("Costi totali", (x) => x.costi, t.costi, pct(t.costi)),
    riga("Pagato dal cliente (imponibile)", (x) => x.pagato, t.pagato),
    riga("Profitto lordo", (x) => x.profitto, t.profitto, pct(t.profitto)),
    riga("Nota", (x) => x.nota ?? null, null),
  ];
}

const LARGHEZZE_FOGLIO = [32, ...MESI_CORTI.map(() => 11), 12, 6];

/** Il foglio di un cliente: un blocco per anno, il più recente in alto. */
export function esportaCliente(r: Rendiconto, c: ClienteExcel, anni: number[], costoOrario: number) {
  const righe: (string | number | null)[][] = [];
  [...anni].reverse().forEach((a, i) => {
    if (i) righe.push([], []);
    righe.push(...bloccoAnno(r, c, a, costoOrario));
  });
  return scarica([{ nome: c.nome, righe, larghezze: LARGHEZZE_FOGLIO }], `Rendiconto ${c.nome} - ${oggi()}.xlsx`);
}

/** Tutto: totale dei clienti, tutti i mesi in una tabella, un foglio per cliente. */
export function esportaTutto(r: Rendiconto, clienti: ClienteExcel[], anni: number[], costoOrario: number) {
  const fogli: { nome: string; righe: (string | number | null)[][]; larghezze?: number[] }[] = [];

  // 1) il totale anno per anno (il vecchio «Totale progetti»)
  const intest: (string | number | null)[] = ["Cliente", "Tipo"];
  for (const a of anni) intest.push(`Ore ${a}`, `Costi ${a}`, `Pagato ${a}`, `Profitto ${a}`);
  intest.push("Profitto totale");
  const tot: (string | number | null)[][] = [intest];
  const ordinati = [...clienti].sort((a, b) => Number(a.interno) - Number(b.interno) || a.nome.localeCompare(b.nome));
  for (const c of ordinati) {
    const per = anni.map((a) => totaleAnno(r, c.id, a));
    tot.push([
      c.nome,
      c.interno ? "Interno" : "Cliente",
      ...per.flatMap((t) => [t.ore, t.costi, t.pagato, t.profitto]),
      t2(per.reduce((s, t) => s + t.profitto, 0)),
    ]);
  }
  const soloClienti = ordinati.filter((c) => !c.interno);
  const somme = anni.map((a) => {
    const ts = soloClienti.map((c) => totaleAnno(r, c.id, a));
    return [t2(ts.reduce((s, t) => s + t.ore, 0)), t2(ts.reduce((s, t) => s + t.costi, 0)), t2(ts.reduce((s, t) => s + t.pagato, 0)), t2(ts.reduce((s, t) => s + t.profitto, 0))];
  });
  tot.push(["Totale clienti (senza interni)", "", ...somme.flat(), t2(somme.reduce((s, x) => s + x[3], 0))]);
  fogli.push({ nome: "Totale clienti", righe: tot, larghezze: [32, 9, ...anni.flatMap(() => [9, 11, 11, 11]), 13] });

  // 2) tutti i mesi di tutti i clienti, una riga per cliente e mese: da filtrare
  const mesi: (string | number | null)[][] = [
    ["Cliente", "Tipo", "Anno", "Mese", "Da dove", "Ore", "Ore CRM", "Costo ore", "Fornitori", "Varie", "Costi totali", "Pagato", "Profitto lordo", "Fornitori (dettaglio)", "Varie (dettaglio)", "Nota"],
  ];
  for (const c of ordinati)
    for (const a of anni)
      mesiDellAnno(a).forEach((m, i) => {
        const x = r.cella(c.id, m);
        if (x.vuota) return;
        mesi.push([
          c.nome,
          c.interno ? "Interno" : "Cliente",
          a,
          MESI_CORTI[i],
          x.excel ? "Excel" : "CRM",
          t2(x.ore),
          x.excel ? null : t2(x.oreCrm),
          x.costoOre,
          x.fornitori,
          x.varie,
          x.costi,
          x.pagato,
          x.profitto,
          descrFornitori(x),
          descrVarie(x),
          x.nota ?? "",
        ]);
      });
  fogli.push({ nome: "Tutti i mesi", righe: mesi, larghezze: [30, 9, 6, 6, 8, 8, 8, 10, 10, 10, 11, 10, 12, 50, 40, 30] });

  // 3) un foglio per cliente, come il vecchio Excel
  for (const c of ordinati) {
    const conNumeri = anni.filter((a) => {
      const t = totaleAnno(r, c.id, a);
      return t.mesiCrm + t.mesiExcel > 0;
    });
    if (!conNumeri.length) continue;
    const righe: (string | number | null)[][] = [];
    [...conNumeri].reverse().forEach((a, i) => {
      if (i) righe.push([], []);
      righe.push(...bloccoAnno(r, c, a, costoOrario));
    });
    fogli.push({ nome: c.nome, righe, larghezze: LARGHEZZE_FOGLIO });
  }
  return scarica(fogli, `Rendiconto completo - ${oggi()}.xlsx`);
}
