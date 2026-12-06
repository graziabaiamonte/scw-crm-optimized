"use client";

// 📒 IL RENDICONTO «COME L'EXCEL» (05/12/2026, richiesta della Proprietà):
// «più manuale e meno automatico e soprattutto più intuibile e suddiviso
// come questo file Excel». Due viste, come i fogli dell'Excel:
//  · TUTTI I CLIENTI (il foglio «Totale progetti»): il profitto lordo di
//    ogni cliente anno per anno, i progetti interni in fondo, da dove
//    vengono i numeri (Excel, Excel + CRM, CRM) e, in cima, i costi degli
//    ordini fornitori che aspettano un sì o un no;
//  · UN CLIENTE (il suo foglio): i mesi in colonna e le righe dell'Excel.
//    Clic su un mese = il pannello per correggere le ore e scrivere a mano
//    fornitori, varie e pagato.
// Colori: grigio = importato dall'Excel · azzurro = dal CRM · blu ✎ = ore
// corrette a mano · giallo = scritto a mano. I conti: `lib/rendiconto.ts`.
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, FileDown, PackageCheck, Pencil, Plus, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEconomiaCompleta } from "@/lib/use-economia";
import { useImpostazioni, costoOrarioPieno } from "@/lib/impostazioni-store";
import { useRendiconto, salvaMese, scegliOrdine, type VoceManuale } from "@/lib/rendiconto-store";
import { ComboAzienda } from "@/components/combo-azienda";
import {
  MESI_CORTI,
  anniDelRendiconto,
  calcolaRendiconto,
  clientiDelRendiconto,
  etichettaMese,
  mesiDellAnno,
  ordiniDaDecidere,
  totaleAnno,
  type Cella,
} from "@/lib/rendiconto";
import { esportaCliente, esportaTutto, esportaVista } from "@/lib/rendiconto-excel";

const eur = (n: number | null | undefined) =>
  n == null
    ? ""
    : n.toLocaleString("it-IT", {
        style: "currency",
        currency: "EUR",
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
        // «1.050 €» e non «1050 €» (in italiano i numeri di 4 cifre non si raggruppano)
        useGrouping: "always" as unknown as boolean,
      });
const num = (n: number) =>
  n.toLocaleString("it-IT", { maximumFractionDigits: 2, useGrouping: "always" as unknown as boolean });
const leggiNumero = (s: string): number | null => {
  const t = s.trim();
  if (!t) return null;
  const v = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(v) ? v : null;
};
const segno = (n: number) => (n < 0 ? "text-red-700" : n > 0 ? "text-emerald-700" : "text-slate-500");

const STILE = {
  excel: "bg-slate-100 text-slate-500",
  crm: "bg-sky-50 text-sky-800",
  corretto: "bg-blue-100 font-semibold text-blue-800",
  mano: "bg-amber-50 text-amber-800",
};

export function RendicontoClienti() {
  const { tutteOre, costi, preventivi, aziende } = useEconomiaCompleta();
  const righe = useRendiconto();
  const imp = useImpostazioni();
  const costoOrario = costoOrarioPieno(imp);
  const r = useMemo(
    () => calcolaRendiconto({ aziende, ore: tutteOre, costi, preventivi, righe, costoOrario }),
    [aziende, tutteOre, costi, preventivi, righe, costoOrario],
  );
  const [cliente, setCliente] = useState<string | null>(null);
  const [anno, setAnno] = useState(new Date().getFullYear());
  const nomeDi = (id: string) => {
    const a = aziende.find((x) => x.id === id);
    return (a?.azienda || a?.nome || "—").trim();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        <Legenda classe={STILE.excel} testo="importato dall'Excel vecchio" />
        <Legenda classe={STILE.crm} testo="preso dal CRM" />
        <Legenda classe={STILE.corretto} testo="ore corrette a mano ✎" />
        <Legenda classe={STILE.mano} testo="scritto a mano" />
        <span className="ml-auto">Costo orario {eur(costoOrario)} (Super Admin › Parametri economici)</span>
      </div>
      {cliente ? (
        <FoglioCliente
          r={r}
          aziendaId={cliente}
          nome={nomeDi(cliente)}
          anno={anno}
          setAnno={setAnno}
          costoOrario={costoOrario}
          onIndietro={() => setCliente(null)}
          onCambia={setCliente}
        />
      ) : (
        <TuttiIClienti r={r} aziende={aziende} nomeDi={nomeDi} costoOrario={costoOrario} onApri={(id) => setCliente(id)} />
      )}
    </div>
  );
}

function Legenda({ classe, testo }: { classe: string; testo: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <i className={cn("inline-block h-3 w-4 rounded border border-slate-200", classe)} />
      {testo}
    </span>
  );
}

// ── TUTTI I CLIENTI ─────────────────────────────────────────────────────

function TuttiIClienti({
  r,
  aziende,
  nomeDi,
  costoOrario,
  onApri,
}: {
  r: ReturnType<typeof calcolaRendiconto>;
  aziende: ReturnType<typeof useEconomiaCompleta>["aziende"];
  nomeDi: (id: string) => string;
  costoOrario: number;
  onApri: (id: string) => void;
}) {
  const anni = anniDelRendiconto(r);
  const [altri, setAltri] = useState(false);
  // 05/12/2026: anche «mese per mese», tutti i clienti, con la misura a scelta
  const [vista, setVista] = useState<"anni" | "mesi">("anni");
  const [annoM, setAnnoM] = useState(new Date().getFullYear());
  const [misura, setMisura] = useState<Misura>("profitto");
  const [ordineAnni, setOrdineAnni] = useState<Ordine>({ col: "totale", verso: -1 });
  const [ordineMesi, setOrdineMesi] = useState<Ordine>({ col: "totale", verso: -1 });
  const elenco = clientiDelRendiconto(r, aziende).map((c) => {
    const perAnno = anni.map((a) => totaleAnno(r, c.id, a));
    const excel = perAnno.reduce((s, t) => s + t.mesiExcel, 0);
    const crm = perAnno.reduce((s, t) => s + t.mesiCrm, 0);
    return {
      ...c,
      perAnno,
      totale: perAnno.reduce((s, t) => s + t.profitto, 0),
      da: excel && crm ? "mix" : excel ? "excel" : crm ? "crm" : "",
    };
  });
  // 06/12/2026: ORDINARE PER COLONNA (richiesta della Proprietà: «vedere i
  // più redditizi, i meno redditizi… o anche per nome»). Clic su
  // un intestazione = ordina da lì, un altro clic = al contrario. Ogni vista
  // ricorda il suo ordine. I numeri vuoti vanno sempre in fondo. Gli
  // interni restano sotto, ordinati allo stesso modo. L Excel della
  // tabella esce nello stesso ordine.
  const ordine = vista === "anni" ? ordineAnni : ordineMesi;
  const mesiM = mesiDellAnno(annoM);
  const chiaveDi = (c: (typeof elenco)[number]): string | number | null => {
    if (ordine.col === "nome") return c.nome.toLowerCase();
    if (vista === "anni") {
      if (ordine.col === "totale") return c.conNumeri ? c.totale : null;
      const i = anni.indexOf(Number(ordine.col.slice(2)));
      const t = c.perAnno[i];
      return t && t.mesiExcel + t.mesiCrm ? t.profitto : null;
    }
    const v = mesiM.map((m) => valoreMisura(r.cella(c.id, m), misura));
    if (ordine.col === "totale") return v.some((x) => x != null) ? v.reduce<number>((s, x) => s + (x ?? 0), 0) : null;
    return v[Number(ordine.col.slice(2))];
  };
  const ordina = (a: (typeof elenco)[number], b: (typeof elenco)[number]) => {
    const x = chiaveDi(a);
    const y = chiaveDi(b);
    if (x == null && y == null) return a.nome.localeCompare(b.nome);
    if (x == null) return 1;
    if (y == null) return -1;
    const d = typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y);
    return d * ordine.verso || a.nome.localeCompare(b.nome);
  };
  const clienti = elenco.filter((c) => !c.interno && c.conNumeri).sort(ordina);
  const interni = elenco.filter((c) => c.interno && c.conNumeri).sort(ordina);
  const cambiaOrdine = (col: string) => {
    const setta = vista === "anni" ? setOrdineAnni : setOrdineMesi;
    // il nome parte dalla A, i numeri dal più alto
    setta(ordine.col === col ? { col, verso: ordine.verso === 1 ? -1 : 1 } : { col, verso: col === "nome" ? 1 : -1 });
  };
  const senza = elenco.filter((c) => !c.conNumeri).sort((a, b) => a.nome.localeCompare(b.nome));
  const ordini = ordiniDaDecidere(r);
  const totAnno = anni.map((_, i) => clienti.reduce((s, c) => s + c.perAnno[i].profitto, 0));

  const fmt = (n: number) => Math.round(n * 100) / 100;
  const titoloVista =
    vista === "anni" ? "Tutti i clienti anno per anno" : `${MISURE.find(([id]) => id === misura)?.[1]} ${annoM} mese per mese`;
  const righeVista: (string | number | null)[][] =
    vista === "anni"
      ? [
          ["Cliente", ...anni.map((a) => `Profitto ${a}`), "Totale", "Da dove"],
          ...[...clienti, ...interni].map((c) => [
            c.nome + (c.interno ? " (interno)" : ""),
            ...c.perAnno.map((t) => fmt(t.profitto)),
            fmt(c.totale),
            c.da === "mix" ? "Excel + CRM" : c.da === "excel" ? "Excel" : c.da === "crm" ? "CRM" : "",
          ]),
          ["Totale clienti", ...totAnno.map(fmt), fmt(totAnno.reduce((s, v) => s + v, 0)), ""],
        ]
      : (() => {
          const mesi = mesiDellAnno(annoM);
          const rigaC = (c: { id: string; nome: string; interno: boolean }) => {
            const v = mesi.map((m) => valoreMisura(r.cella(c.id, m), misura));
            return [c.nome + (c.interno ? " (interno)" : ""), ...v.map((x) => (x == null ? null : fmt(x))), fmt(v.reduce<number>((s, x) => s + (x ?? 0), 0))];
          };
          const tot = mesi.map((m) => clienti.reduce((s, c) => s + (valoreMisura(r.cella(c.id, m), misura) ?? 0), 0));
          return [
            ["Cliente", ...MESI_CORTI, "Totale"],
            ...clienti.map(rigaC),
            ["Totale clienti", ...tot.map(fmt), fmt(tot.reduce((s, x) => s + x, 0))],
            ...interni.map(rigaC),
          ];
        })();

  const riga = (c: (typeof elenco)[number]) => (
    <tr key={c.id} onClick={() => onApri(c.id)} className="cursor-pointer hover:bg-slate-50">
      <td className="sticky left-0 bg-white px-2 py-1.5 font-medium text-slate-800">{c.nome}</td>
      {c.perAnno.map((t, i) => (
        <td
          key={anni[i]}
          className={cn(
            "px-2 py-1.5 text-right tabular-nums",
            t.mesiExcel && !t.mesiCrm ? STILE.excel : "",
            t.mesiExcel || t.mesiCrm ? segno(t.profitto) : "text-slate-300",
          )}
        >
          {t.mesiExcel || t.mesiCrm ? eur(t.profitto) : "—"}
        </td>
      ))}
      <td className={cn("px-2 py-1.5 text-right font-semibold tabular-nums", segno(c.totale))}>{eur(c.totale)}</td>
      <td className="px-2 py-1.5">
        {c.da && (
          <span
            className={cn(
              "rounded px-1.5 py-0.5 text-[11px] font-semibold",
              c.da === "excel" && "border border-slate-200 bg-slate-100 text-slate-600",
              c.da === "mix" && "border border-slate-200 bg-gradient-to-r from-slate-100 from-50% to-sky-50 to-50% text-slate-700",
              c.da === "crm" && "bg-sky-50 text-sky-800",
            )}
          >
            {c.da === "excel" ? "Excel" : c.da === "mix" ? "Excel + CRM" : "CRM"}
          </span>
        )}
      </td>
    </tr>
  );

  return (
    <div className="space-y-3">
      {ordini.length > 0 && (
        <div className="space-y-1.5 rounded-xl border border-amber-300 bg-amber-50 p-3">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-900">
            <PackageCheck className="h-4 w-4" /> Costi degli ordini fornitori da decidere: li metto nel Rendiconto?
          </p>
          {ordini.map((o) => (
            <div key={`${o.aziendaId}|${o.chiave}`} className="flex flex-wrap items-center gap-2 text-sm text-amber-900">
              <span className="min-w-0 flex-1">
                <b>{nomeDi(o.aziendaId)}</b> · {o.descrizione}
                {o.fornitore ? ` · ${o.fornitore}` : ""} · <b>{eur(o.importo)}</b> · {etichettaMese(o.mese)}
              </span>
              <button
                type="button"
                onClick={() => scegliOrdine(o.aziendaId, nomeDi(o.aziendaId), o.mese, o.chiave, true)}
                className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Sì, mettilo
              </button>
              <button
                type="button"
                onClick={() => scegliOrdine(o.aziendaId, nomeDi(o.aziendaId), o.mese, o.chiave, false)}
                className="rounded-md border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                No
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              ["anni", "Anno per anno"],
              ["mesi", "Mese per mese"],
            ] as const
          ).map(([id, nome]) => (
            <button
              key={id}
              type="button"
              onClick={() => setVista(id)}
              className={cn(
                "rounded-md px-3 py-1 text-sm font-medium",
                vista === id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800",
              )}
            >
              {nome}
            </button>
          ))}
        </div>
        {vista === "mesi" && (
          <>
            <select
              aria-label="Anno"
              value={annoM}
              onChange={(e) => setAnnoM(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm"
            >
              {anni.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
            <select
              aria-label="Cosa mostrare"
              value={misura}
              onChange={(e) => setMisura(e.target.value as Misura)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm"
            >
              {MISURE.map(([id, nome]) => (
                <option key={id} value={id}>{nome}</option>
              ))}
            </select>
          </>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => esportaVista(titoloVista, righeVista)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
          >
            <FileDown className="h-4 w-4" /> Scarica questa tabella
          </button>
          <button
            type="button"
            onClick={() => esportaTutto(r, [...clienti, ...interni], anni, costoOrario)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <FileDown className="h-4 w-4" /> Esporta tutto (Excel)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {anni.slice(-2).map((a) => (
          <Kpi key={a} titolo={`Profitto lordo ${a}`} valore={totAnno[anni.indexOf(a)]} />
        ))}
        <Kpi titolo="Totale clienti" valore={totAnno.reduce((s, v) => s + v, 0)} />
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
          <p className="text-xs text-slate-500">Clienti in perdita</p>
          <p className="text-xl font-semibold text-slate-900">{clienti.filter((c) => c.totale < 0).length}</p>
        </div>
      </div>

      {vista === "mesi" ? (
        <TabellaMesi
          r={r}
          clienti={clienti}
          interni={interni}
          anno={annoM}
          misura={misura}
          onApri={onApri}
          ordine={ordine}
          onOrdina={cambiaOrdine}
        />
      ) : (
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="text-xs text-slate-500">
            <tr className="border-b border-slate-200">
              <Intestazione etichetta="Cliente" col="nome" ordine={ordine} onOrdina={cambiaOrdine} sinistra />
              {anni.map((a) => (
                <Intestazione key={a} etichetta={String(a)} col={`a:${a}`} ordine={ordine} onOrdina={cambiaOrdine} />
              ))}
              <Intestazione etichetta="Totale" col="totale" ordine={ordine} onOrdina={cambiaOrdine} />
              <th className="px-2 py-2 text-left font-semibold">Da dove</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {clienti.map(riga)}
            <tr className="border-t-2 border-slate-800 font-semibold">
              <td className="sticky left-0 bg-white px-2 py-1.5">Totale clienti</td>
              {totAnno.map((v, i) => (
                <td key={anni[i]} className={cn("px-2 py-1.5 text-right tabular-nums", segno(v))}>{eur(v)}</td>
              ))}
              <td className={cn("px-2 py-1.5 text-right tabular-nums", segno(totAnno.reduce((s, v) => s + v, 0)))}>
                {eur(totAnno.reduce((s, v) => s + v, 0))}
              </td>
              <td />
            </tr>
            {interni.length > 0 && (
              <tr>
                <td colSpan={anni.length + 3} className="px-2 pb-1 pt-4 text-xs font-semibold uppercase text-slate-500">
                  Progetti interni
                </td>
              </tr>
            )}
            {interni.map(riga)}
          </tbody>
        </table>
      </div>
      )}
      <p className="text-xs text-slate-500">
        Il profitto lordo è quanto ha pagato il cliente meno ore × costo orario, fornitori e varie. Clic su un cliente = il suo foglio
        mese per mese. Clic sul titolo di una colonna = ordina da lì (un altro clic, al contrario).
      </p>
      {senza.length > 0 && (
        <div className="text-sm">
          <button type="button" onClick={() => setAltri(!altri)} className="text-slate-600 underline-offset-2 hover:underline">
            {altri ? "Nascondi" : "Mostra"} i clienti senza numeri ({senza.length})
          </button>
          {altri && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {senza.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onApri(c.id)}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                >
                  {c.nome}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

type Ordine = { col: string; verso: 1 | -1 };

/** L intestazione che ordina: clic = ordina da qui, altro clic = al contrario. */
function Intestazione({
  etichetta,
  col,
  ordine,
  onOrdina,
  sinistra,
  stretta,
}: {
  etichetta: string;
  col: string;
  ordine: Ordine;
  onOrdina: (col: string) => void;
  sinistra?: boolean;
  stretta?: boolean;
}) {
  const attiva = ordine.col === col;
  const freccia = attiva ? (ordine.verso === 1 ? "▲" : "▼") : "↕";
  return (
    <th
      aria-sort={attiva ? (ordine.verso === 1 ? "ascending" : "descending") : "none"}
      className={cn(
        "py-2 font-semibold",
        stretta ? "px-1.5" : "px-2",
        sinistra ? "sticky left-0 z-10 bg-white text-left" : "text-right",
      )}
    >
      <button
        type="button"
        onClick={() => onOrdina(col)}
        title={col === "nome" ? "Ordina per nome" : "Ordina per questa colonna"}
        className={cn(
          "inline-flex items-center gap-1 rounded px-1 hover:bg-slate-100 hover:text-slate-800",
          attiva && "text-slate-900",
        )}
      >
        {etichetta}
        <span className={cn("text-[9px]", attiva ? "text-slate-900" : "text-slate-300")}>{freccia}</span>
      </button>
    </th>
  );
}

type Misura = "profitto" | "pagato" | "costi" | "ore";
const MISURE: [Misura, string][] = [
  ["profitto", "Profitto lordo"],
  ["pagato", "Pagato dai clienti"],
  ["costi", "Costi totali"],
  ["ore", "Ore lavorate"],
];
const valoreMisura = (c: Cella, m: Misura): number | null => {
  if (c.vuota) return null;
  if (m === "pagato") return c.pagato;
  if (m === "costi") return c.costi;
  if (m === "ore") return c.ore;
  return c.profitto;
};

/** TUTTI I CLIENTI MESE PER MESE (05/12/2026): righe = clienti, colonne = mesi. */
function TabellaMesi({
  r,
  clienti,
  interni,
  anno,
  misura,
  onApri,
  ordine,
  onOrdina,
}: {
  r: ReturnType<typeof calcolaRendiconto>;
  clienti: { id: string; nome: string }[];
  interni: { id: string; nome: string }[];
  anno: number;
  misura: Misura;
  onApri: (id: string) => void;
  ordine: Ordine;
  onOrdina: (col: string) => void;
}) {
  const mesi = mesiDellAnno(anno);
  const mostra = (v: number | null) => (v == null ? "—" : misura === "ore" ? (v ? num(v) : "—") : eur(v));
  const colore = (v: number | null) => (misura === "profitto" && v != null ? segno(v) : "");
  const tot = mesi.map((m) => clienti.reduce((s, c) => s + (valoreMisura(r.cella(c.id, m), misura) ?? 0), 0));
  const riga = (c: { id: string; nome: string }) => {
    const celle = mesi.map((m) => r.cella(c.id, m));
    const v = celle.map((x) => valoreMisura(x, misura));
    const somma = v.reduce<number>((s, x) => s + (x ?? 0), 0);
    return (
      <tr key={c.id} onClick={() => onApri(c.id)} className="cursor-pointer hover:bg-slate-50">
        <td className="sticky left-0 bg-white px-2 py-1.5 font-medium text-slate-800">{c.nome}</td>
        {celle.map((x, i) => (
          <td
            key={x.mese}
            className={cn("whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums", x.excel && STILE.excel, colore(v[i]), v[i] == null && "text-slate-300")}
          >
            {mostra(v[i])}
          </td>
        ))}
        <td className={cn("whitespace-nowrap px-2 py-1.5 text-right font-semibold tabular-nums", colore(somma))}>{mostra(somma)}</td>
      </tr>
    );
  };
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-[13px]">
        <thead className="text-[11px] text-slate-500">
          <tr className="border-b border-slate-200">
            <Intestazione etichetta={`Cliente · ${anno}`} col="nome" ordine={ordine} onOrdina={onOrdina} sinistra />
            {MESI_CORTI.map((m, i) => (
              <Intestazione key={m} etichetta={m} col={`m:${i}`} ordine={ordine} onOrdina={onOrdina} stretta />
            ))}
            <Intestazione etichetta="Totale" col="totale" ordine={ordine} onOrdina={onOrdina} />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {clienti.map(riga)}
          <tr className="border-t-2 border-slate-800 font-semibold">
            <td className="sticky left-0 bg-white px-2 py-1.5">Totale clienti</td>
            {tot.map((v, i) => (
              <td key={i} className={cn("whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums", colore(v))}>{mostra(v)}</td>
            ))}
            <td className={cn("whitespace-nowrap px-2 py-1.5 text-right tabular-nums", colore(tot.reduce((s, x) => s + x, 0)))}>
              {mostra(tot.reduce((s, x) => s + x, 0))}
            </td>
          </tr>
          {interni.length > 0 && (
            <tr>
              <td colSpan={14} className="px-2 pb-1 pt-4 text-xs font-semibold uppercase text-slate-500">
                Progetti interni
              </td>
            </tr>
          )}
          {interni.map(riga)}
        </tbody>
      </table>
    </div>
  );
}

function Kpi({ titolo, valore }: { titolo: string; valore: number }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
      <p className="text-xs text-slate-500">{titolo}</p>
      <p className={cn("text-xl font-semibold tabular-nums", segno(valore))}>{eur(valore)}</p>
    </div>
  );
}

// ── IL FOGLIO DI UN CLIENTE ─────────────────────────────────────────────

function FoglioCliente({
  r,
  aziendaId,
  nome,
  anno,
  setAnno,
  costoOrario,
  onIndietro,
  onCambia,
}: {
  r: ReturnType<typeof calcolaRendiconto>;
  aziendaId: string;
  nome: string;
  anno: number;
  setAnno: (a: number) => void;
  costoOrario: number;
  onIndietro: () => void;
  onCambia: (id: string) => void;
}) {
  const [aperto, setAperto] = useState<string | null>(null);
  const pannello = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (aperto) pannello.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [aperto]);
  const anni = anniDelRendiconto(r);
  const mesi = mesiDellAnno(anno);
  const celle = mesi.map((m) => r.cella(aziendaId, m));
  const t = totaleAnno(r, aziendaId, anno);
  const pct = (v: number) => (t.pagato ? `${Math.round((v / t.pagato) * 100)}%` : "");
  const cls = (c: Cella) => (c.excel ? STILE.excel : "");
  const apri = (m: string) => setAperto(aperto === m ? null : m);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onIndietro}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" /> Tutti i clienti
        </button>
        <h2 className="text-lg font-semibold text-slate-900">{nome}</h2>
        <select
          aria-label="Anno"
          value={anno}
          onChange={(e) => {
            setAnno(Number(e.target.value));
            setAperto(null);
          }}
          className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm"
        >
          {anni.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => esportaCliente(r, { id: aziendaId, nome, interno: false }, anni, costoOrario)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
        >
          <FileDown className="h-4 w-4" /> Scarica Excel del cliente
        </button>
        <div className="ml-auto w-64">
          <ComboAzienda
            ariaLabel="Un altro cliente"
            valore=""
            onChange={(id) => {
              if (id) {
                onCambia(id);
                setAperto(null);
              }
            }}
            etichettaVuoto="Apri un altro cliente…"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-[13px]">
          <thead className="text-[11px] text-slate-500">
            <tr className="border-b border-slate-200">
              <th className="sticky left-0 z-10 bg-white px-2 py-2 text-left font-semibold">
                {nome} · {anno}
              </th>
              {celle.map((c, i) => (
                <th key={c.mese} className={cn("px-1.5 py-2 text-right font-semibold", c.excel && STILE.excel)}>
                  {MESI_CORTI[i]}
                  <span className={cn("block text-[9.5px]", c.excel ? "text-slate-500" : "text-sky-700")}>
                    {c.excel ? "Excel" : "CRM"}
                  </span>
                </th>
              ))}
              <th className="px-2 py-2 text-right font-semibold">Totale</th>
              <th className="px-2 py-2 text-right font-semibold">%</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr>
              <Lab titolo="Ore lavorate" sotto="dal CRM, correggibili" />
              {celle.map((c) => (
                <Cel
                  key={c.mese}
                  c={c}
                  aperto={aperto}
                  onApri={apri}
                  classe={c.excel ? STILE.excel : c.oreCorrette ? STILE.corretto : c.ore ? STILE.crm : ""}
                >
                  <span title={c.oreCorrette ? `Il CRM conta ${num(c.oreCrm)} h · corrette a mano` : undefined}>
                    {c.ore ? num(c.ore) : "—"}
                    {c.oreCorrette && <Pencil className="ml-0.5 inline h-2.5 w-2.5" />}
                  </span>
                </Cel>
              ))}
              <td className="px-2 text-right font-semibold tabular-nums">{num(t.ore)}</td>
              <td />
            </tr>
            <tr>
              <Lab titolo="Costo delle ore" sotto={`ore × ${eur(costoOrario)}`} />
              {celle.map((c) => (
                <Cel key={c.mese} c={c} aperto={aperto} onApri={apri}>{c.costoOre ? eur(c.costoOre) : "—"}</Cel>
              ))}
              <td className="px-2 text-right tabular-nums">{eur(t.costoOre)}</td>
              <td className="px-2 text-right text-slate-500">{pct(t.costoOre)}</td>
            </tr>
            <tr>
              <Lab titolo="Fornitori esterni" sotto="dal CRM (+ Costo, ordini) e a mano" />
              {celle.map((c) => (
                <Cel key={c.mese} c={c} aperto={aperto} onApri={apri} classe={c.excel ? STILE.excel : c.fornitoriMano.length ? STILE.mano : c.fornitori ? STILE.crm : ""}>
                  {c.fornitori ? eur(c.fornitori) : "—"}
                  {c.ordiniDaDecidere.length > 0 && (
                    <span className="mt-0.5 block rounded bg-amber-200 px-1 text-[10px] font-semibold text-amber-900">
                      {c.ordiniDaDecidere.length} da decidere
                    </span>
                  )}
                </Cel>
              ))}
              <td className="px-2 text-right tabular-nums">{eur(t.fornitori)}</td>
              <td className="px-2 text-right text-slate-500">{pct(t.fornitori)}</td>
            </tr>
            <tr>
              <Lab titolo="Varie" sotto="dal CRM e a mano" />
              {celle.map((c) => (
                <Cel key={c.mese} c={c} aperto={aperto} onApri={apri} classe={c.excel ? STILE.excel : c.varieMano.length ? STILE.mano : c.varie ? STILE.crm : ""}>
                  {c.varie ? eur(c.varie) : "—"}
                </Cel>
              ))}
              <td className="px-2 text-right tabular-nums">{eur(t.varie)}</td>
              <td className="px-2 text-right text-slate-500">{pct(t.varie)}</td>
            </tr>
            <tr className="border-t-2 border-slate-800 font-semibold">
              <Lab titolo="Costi totali" sotto="ore + fornitori + varie" />
              {celle.map((c) => (
                <Cel key={c.mese} c={c} aperto={aperto} onApri={apri}>{c.costi ? eur(c.costi) : "—"}</Cel>
              ))}
              <td className="px-2 text-right tabular-nums">{eur(t.costi)}</td>
              <td className="px-2 text-right text-slate-500">{pct(t.costi)}</td>
            </tr>
            <tr>
              <Lab titolo="Pagato dal cliente" sotto="imponibile, mese dell'incasso · a mano" />
              {celle.map((c) => (
                <Cel key={c.mese} c={c} aperto={aperto} onApri={apri} classe={c.excel ? STILE.excel : STILE.mano}>
                  {c.pagato != null ? (
                    eur(c.pagato)
                  ) : c.excel ? (
                    "—"
                  ) : (
                    <span className="rounded border border-dashed border-amber-400 px-1.5 text-[11px] text-amber-700">scrivi</span>
                  )}
                </Cel>
              ))}
              <td className="px-2 text-right font-semibold tabular-nums">{eur(t.pagato)}</td>
              <td />
            </tr>
            <tr className="border-t-2 border-slate-800 font-semibold">
              <Lab titolo="Profitto lordo" sotto="pagato − costi totali" />
              {celle.map((c) => (
                <Cel key={c.mese} c={c} aperto={aperto} onApri={apri} classe={cn(cls(c), segno(c.profitto))}>
                  {c.vuota ? "—" : eur(c.profitto)}
                </Cel>
              ))}
              <td className={cn("px-2 text-right tabular-nums", segno(t.profitto))}>{eur(t.profitto)}</td>
              <td className="px-2 text-right text-slate-500">{pct(t.profitto)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {!aperto && <p className="text-xs text-slate-500">Clic su un mese per correggere le ore e scrivere fornitori, varie e pagato.</p>}
      {aperto && (
        <div ref={pannello}>
          <PannelloMese
            key={`${aziendaId}|${aperto}`}
            c={r.cella(aziendaId, aperto)}
            aziendaId={aziendaId}
            nome={nome}
            onChiudi={() => setAperto(null)}
          />
        </div>
      )}
    </div>
  );
}

function Cel({
  c,
  aperto,
  onApri,
  classe,
  children,
}: {
  c: Cella;
  aperto: string | null;
  onApri: (m: string) => void;
  classe?: string;
  children: React.ReactNode;
}) {
  return (
    <td
      onClick={() => onApri(c.mese)}
      className={cn(
        "cursor-pointer whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums hover:ring-2 hover:ring-inset hover:ring-slate-300",
        classe ?? (c.excel ? STILE.excel : ""),
        aperto === c.mese && "ring-2 ring-inset ring-slate-800",
      )}
    >
      {children}
    </td>
  );
}

function Lab({ titolo, sotto }: { titolo: string; sotto: string }) {
  return (
    <td className="sticky left-0 z-10 min-w-[170px] bg-white px-2 py-1.5">
      <span className="font-semibold text-slate-800">{titolo}</span>
      <span className="block text-[11px] text-slate-500">{sotto}</span>
    </td>
  );
}

// ── IL PANNELLO DI UN MESE ──────────────────────────────────────────────

function PannelloMese({ c, aziendaId, nome, onChiudi }: { c: Cella; aziendaId: string; nome: string; onChiudi: () => void }) {
  const oreIniziali = c.excel || c.oreCorrette ? num(c.ore) : "";
  const [ore, setOre] = useState(oreIniziali);
  const [pagato, setPagato] = useState(c.pagato != null ? num(c.pagato) : "");
  const [forn, setForn] = useState<VoceManuale[]>(c.fornitoriMano);
  const [varie, setVarie] = useState<VoceManuale[]>(c.varieMano);
  const [nota, setNota] = useState(c.nota ?? "");
  const [scelte, setScelte] = useState<Record<string, boolean>>(() =>
    Object.fromEntries([...c.ordiniSi.map((o) => [o.chiave, true]), ...c.ordiniNo.map((o) => [o.chiave, false])]),
  );
  const [errore, setErrore] = useState("");
  const ordini = [...c.ordiniDaDecidere, ...c.ordiniSi, ...c.ordiniNo];

  const salva = () => {
    const o = leggiNumero(ore);
    const p = leggiNumero(pagato);
    if (ore.trim() && o == null) return setErrore("Le ore non sono un numero.");
    if (pagato.trim() && p == null) return setErrore("Il pagato non è un numero.");
    const pulisci = (v: VoceManuale[]) => v.filter((x) => Number.isFinite(x.importo) && x.importo !== 0);
    salvaMese(aziendaId, nome, c.mese, {
      ore: o,
      pagato: p,
      costi: pulisci(forn),
      varie: pulisci(varie),
      nota: nota.trim() || undefined,
      ordini: scelte,
    });
    onChiudi();
  };

  return (
    <div className="space-y-4 rounded-xl border-2 border-slate-800 bg-white p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold text-slate-900">
          {nome} · <span className="capitalize">{etichettaMese(c.mese)}</span>
        </h3>
        {c.excel && (
          <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
            importato dall&apos;Excel
          </span>
        )}
        <button type="button" onClick={onChiudi} aria-label="Chiudi" className="ml-auto rounded p-1 text-slate-500 hover:bg-slate-100">
          <X className="h-4 w-4" />
        </button>
      </div>
      {c.excel && (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          In questo mese valgono i numeri dell&apos;Excel: il CRM non aggiunge niente.
          {(c.oreCrm > 0 || c.fornitoriCrm.length + c.varieCrm.length > 0) &&
            ` Nel CRM risultano ${num(c.oreCrm)} h e ${eur(
              [...c.fornitoriCrm, ...c.varieCrm].reduce((s, x) => s + x.importo, 0),
            )} di costi, che qui non contano.`}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <label className="block">
          <span className="text-sm font-semibold text-slate-800">Ore lavorate</span>
          <span className="block text-xs text-slate-500">
            {c.excel ? "Le ore dell'Excel." : `Il CRM conta ${num(c.oreCrm)} h. Se non tornano scrivi quelle giuste; vuoto = quelle del CRM.`}
          </span>
          <input
            value={ore}
            onChange={(e) => setOre(e.target.value)}
            inputMode="decimal"
            placeholder={c.excel ? "" : num(c.oreCrm)}
            className="mt-1 w-32 rounded-lg border border-slate-300 px-2 py-1.5 text-right text-sm"
          />
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-slate-800">Pagato dal cliente (€)</span>
          <span className="block text-xs text-slate-500">Imponibile senza IVA, incassato in questo mese.</span>
          <input
            value={pagato}
            onChange={(e) => setPagato(e.target.value)}
            inputMode="decimal"
            placeholder="0"
            className="mt-1 w-32 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1.5 text-right text-sm"
          />
        </label>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-slate-800">Fornitori esterni</p>
          {!c.excel &&
            c.fornitoriCrm.map((x) => (
              <p key={x.chiave} className={cn("flex justify-between gap-2 rounded px-2 py-1 text-xs", STILE.crm)}>
                <span className="min-w-0 truncate">{x.descrizione} <i className="text-sky-600">(dal CRM)</i></span>
                <b className="tabular-nums">{eur(x.importo)}</b>
              </p>
            ))}
          {!c.excel &&
            ordini.map((x) => (
              <div key={x.chiave} className="flex flex-wrap items-center gap-2 rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs">
                <span className="min-w-0 flex-1">
                  📦 {x.descrizione}
                  {x.fornitore ? ` · ${x.fornitore}` : ""} · <b>{eur(x.importo)}</b>
                </span>
                {([true, false] as const).map((si) => (
                  <button
                    key={String(si)}
                    type="button"
                    onClick={() => setScelte({ ...scelte, [x.chiave]: si })}
                    className={cn(
                      "rounded px-2 py-0.5 font-semibold",
                      scelte[x.chiave] === si
                        ? si
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-700 text-white"
                        : "border border-amber-300 bg-white text-amber-900",
                    )}
                  >
                    {si ? "Sì, nei costi" : "No"}
                  </button>
                ))}
              </div>
            ))}
          <VociAMano voci={forn} setVoci={setForn} etichetta="costo del fornitore" esempio="es. Fattura Dellio n. 12" />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold text-slate-800">Varie</p>
          {!c.excel &&
            c.varieCrm.map((x) => (
              <p key={x.chiave} className={cn("flex justify-between gap-2 rounded px-2 py-1 text-xs", STILE.crm)}>
                <span className="min-w-0 truncate">{x.descrizione} <i className="text-sky-600">(dal CRM)</i></span>
                <b className="tabular-nums">{eur(x.importo)}</b>
              </p>
            ))}
          <VociAMano voci={varie} setVoci={setVarie} etichetta="spesa varia" esempio="es. Rimborso km + scontrini" />
        </div>
      </div>

      <label className="block">
        <span className="text-sm font-semibold text-slate-800">Nota del mese</span>
        <input
          value={nota}
          onChange={(e) => setNota(e.target.value)}
          placeholder="facoltativa"
          className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
        />
      </label>

      {errore && <p className="text-sm text-red-700">{errore}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={salva}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
        >
          <Check className="h-4 w-4" /> Salva
        </button>
        <button type="button" onClick={onChiudi} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50">
          Annulla
        </button>
      </div>
    </div>
  );
}

function VociAMano({
  voci,
  setVoci,
  etichetta,
  esempio,
}: {
  voci: VoceManuale[];
  setVoci: (v: VoceManuale[]) => void;
  etichetta: string;
  esempio: string;
}) {
  const cambia = (id: string, patch: Partial<VoceManuale>) => setVoci(voci.map((v) => (v.id === id ? { ...v, ...patch } : v)));
  return (
    <div className="space-y-1.5">
      {voci.map((v) => (
        <div key={v.id} className="flex items-center gap-1.5">
          <input
            defaultValue={v.importo ? num(v.importo) : ""}
            onChange={(e) => cambia(v.id, { importo: leggiNumero(e.target.value) ?? NaN })}
            inputMode="decimal"
            placeholder="€"
            aria-label={`Importo ${etichetta}`}
            className="w-24 rounded-lg border border-amber-300 bg-amber-50 px-2 py-1 text-right text-sm"
          />
          <input
            value={v.descrizione ?? ""}
            onChange={(e) => cambia(v.id, { descrizione: e.target.value })}
            placeholder={esempio}
            aria-label={`Descrizione ${etichetta}`}
            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-1 text-sm"
          />
          <button
            type="button"
            onClick={() => setVoci(voci.filter((x) => x.id !== v.id))}
            aria-label="Togli"
            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setVoci([...voci, { id: crypto.randomUUID(), importo: NaN, descrizione: "" }])}
        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
      >
        <Plus className="h-3.5 w-3.5" /> Aggiungi {etichetta}
      </button>
    </div>
  );
}
