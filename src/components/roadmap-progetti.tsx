"use client";

// 🗺️ LA ROADMAP DEI PROGETTI (16/11/2026, richiesta di Simone: il report
// «Avanzamento progetti» in verticale è scomodo per capire l'andamento nel
// tempo). Tre viste dello stesso report, scelte al momento:
//   · COLONNE PER MESE — ogni mese una colonna, i progetti in cascata
//   · PER PRODOTTO     — una riga per prodotto, una casella per giro
//   · PER CLIENTE      — una riga per cliente, una casella per mese
// Valgono i FILTRI DEL REPORT: entrano i progetti che hanno almeno una riga
// che li passa. Avanzamento e semaforo sono gli stessi della tabella (gli
// step e il PED del progetto, `avanzamento` + `semaforo`), calcolati su
// TUTTE le righe del progetto, non solo su quelle filtrate.
// Tutto si clicca: si apre a destra il dettaglio (gruppo → progetto →
// sezioni e step, chi e quando), con «Indietro». In cima «Da guardare
// subito»: scaduti, scadono oggi, entro 3 e 7 giorni, indietro coi lavori.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, X } from "lucide-react";
import { avanzamento, fonteDi, type DatiFonti } from "@/lib/fonti-report";
import { inizioProgetto, semaforo, type ColoreSemaforo } from "@/lib/scadenza-progetto";
import { progettoChiuso, type Lavoro } from "@/lib/lavori-store";
import { useApriProgetto } from "@/lib/apri-progetto";
import { ContaNote, NoteDelProgetto } from "@/components/note-avanzamento";
import { SezioniDelProgetto } from "@/components/sezioni-del-progetto";
import { cn } from "@/lib/utils";

export type VistaRoadmap = "mesi" | "prodotti" | "clienti";

type Colore = ColoreSemaforo | "nodata";

type Progetto = {
  id: string;
  lavoro: Lavoro;
  cliente: string;
  titolo: string;
  /** "2026-11": il mese del giro, o quello della scadenza */
  mese: string | null;
  giro?: number;
  giri?: number;
  preventivo: string;
  preventivoId?: string;
  pct: number;
  fatti: number;
  tot: number;
  fatto: boolean;
  colore: Colore;
  /** giorni alla scadenza (negativi: passata), null senza data */
  giorni: number | null;
  tempoPct: number | null;
  testo: string;
  scadenza?: string;
  inizio?: string;
  /** la riga del PED, se il progetto ne ha uno */
  ped?: { stato: string; testo: string };
};

// le classi intere (Tailwind le vuole scritte per intero)
const STILE: Record<Colore, { bordo: string; cima: string; pill: string; barra: string; nome: string }> = {
  fatto: { bordo: "border-l-emerald-500", cima: "border-t-emerald-500", pill: "bg-emerald-100 text-emerald-800", barra: "bg-emerald-500", nome: "Fatto" },
  verde: { bordo: "border-l-emerald-500", cima: "border-t-emerald-500", pill: "bg-emerald-100 text-emerald-800", barra: "bg-emerald-500", nome: "In tempo" },
  giallo: { bordo: "border-l-amber-500", cima: "border-t-amber-500", pill: "bg-amber-100 text-amber-900", barra: "bg-amber-500", nome: "Un po' indietro o mancano 7 giorni" },
  rosso: { bordo: "border-l-red-500", cima: "border-t-red-500", pill: "bg-red-100 text-red-800", barra: "bg-red-500", nome: "Molto indietro o mancano 3 giorni" },
  scaduto: { bordo: "border-l-red-700", cima: "border-t-red-700", pill: "bg-red-700 text-white", barra: "bg-red-700", nome: "Scaduto e non finito" },
  nodata: { bordo: "border-l-slate-300", cima: "border-t-slate-300", pill: "bg-slate-100 text-slate-500 italic", barra: "bg-slate-400", nome: "Manca la data di scadenza" },
};
const ORDINE: Colore[] = ["scaduto", "rosso", "giallo", "nodata", "verde", "fatto"];
const NOMI_MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (m: string) => `${NOMI_MESI[+m.slice(5, 7) - 1]} ${m.slice(0, 4)}`;
const corto = (m: string) => `${NOMI_MESI[+m.slice(5, 7) - 1].slice(0, 3)} ${m.slice(2, 4)}`;
const giornoIt = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("it-IT") : "");
const meseDi = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const piu = (m: string, n: number) => meseDi(new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1));
const media = (l: Progetto[]) => (l.length ? Math.round(l.reduce((t, p) => t + p.pct, 0) / l.length) : 0);
const peggiore = (l: Progetto[]): Colore => ORDINE.find((k) => l.some((p) => p.colore === k)) ?? "nodata";
const perUrgenza = (a: Progetto, b: Progetto) =>
  ORDINE.indexOf(a.colore) - ORDINE.indexOf(b.colore) || a.pct - b.pct || a.titolo.localeCompare(b.titolo);
// IN ORDINE DI DATA (07/12/2026, richiesta della Proprietà: «i progetti
// che stanno scadendo o sono scaduti siano in ordine di data»): prima quelli
// aperti dalla scadenza più vecchia (gli scaduti da più tempo in cima), poi
// quelli senza data, in fondo i fatti. A parità di data, il più indietro.
const chiaveData = (p: Progetto) => (p.fatto ? 2e9 : p.giorni == null ? 1e9 : p.giorni);
const perData = (a: Progetto, b: Progetto) =>
  chiaveData(a) - chiaveData(b) || perUrgenza(a, b);
const giroTxt = (p: Progetto) => (p.giri ? `giro ${p.giro} di ${p.giri}` : "una tantum");

// ── LE ALLERTE: sui progetti che passano i filtri, a prescindere dal periodo
type Allerta = { id: string; nome: string; colore: Colore; test: (p: Progetto) => boolean };
const ALLERTE: Allerta[] = [
  { id: "scaduto", nome: "Scaduti", colore: "scaduto", test: (p) => p.colore === "scaduto" },
  { id: "oggi", nome: "Scadono oggi", colore: "rosso", test: (p) => !p.fatto && p.giorni === 0 },
  { id: "tre", nome: "Entro 3 giorni", colore: "rosso", test: (p) => !p.fatto && p.giorni != null && p.giorni > 0 && p.giorni <= 3 },
  { id: "sette", nome: "Entro 7 giorni", colore: "giallo", test: (p) => !p.fatto && p.giorni != null && p.giorni > 3 && p.giorni <= 7 },
  { id: "indietro", nome: "Indietro coi lavori", colore: "rosso", test: (p) => p.colore === "rosso" && (p.giorni ?? 0) > 7 },
];

/** I progetti del report, con avanzamento e semaforo come nella tabella. */
function useProgetti(righeFiltrate: Record<string, unknown>[], dati: DatiFonti): Progetto[] {
  // tutte le righe della fonte: avanzamento e semaforo si fanno su tutto il
  // progetto, anche se il filtro del report ne lascia vedere solo una parte
  const tutte = useMemo(() => fonteDi("progetti_step")?.righe(dati) ?? [], [dati]);
  return useMemo(() => {
    const perProgetto = new Map<string, Record<string, unknown>[]>();
    for (const r of tutte)
      if (typeof r._progetto === "string")
        perProgetto.set(r._progetto, [...(perProgetto.get(r._progetto) ?? []), r]);
    const ids = new Set(righeFiltrate.map((r) => r._progetto).filter((x): x is string => typeof x === "string"));
    const out: Progetto[] = [];
    for (const id of ids) {
      const l = dati.lavori.find((x) => x.id === id);
      const rr = perProgetto.get(id);
      if (!l || !rr) continue;
      const prev = l.preventivoId ? dati.preventivi.find((p) => p.id === l.preventivoId) : undefined;
      const chiuso = progettoChiuso(l);
      const pct = chiuso ? 100 : (avanzamento(rr) ?? 0);
      const inizio = inizioProgetto(l, prev);
      const s = semaforo({ pct, inizio, scadenza: l.scadenza, chiuso });
      const contano = rr.filter((r) => r._conta);
      const ped = rr.find((r) => r.tipo === "PED");
      out.push({
        id,
        lavoro: l,
        cliente: l.cliente ?? "",
        titolo: l.titolo,
        mese: l.mese ?? (l.scadenza ? l.scadenza.slice(0, 7) : null),
        giro: l.numeroGiro ?? undefined,
        giri: l.giriTotali ?? undefined,
        preventivo: String(rr[0].preventivo ?? ""),
        preventivoId: l.preventivoId,
        pct,
        fatti: contano.filter((r) => r._fatto).length,
        tot: contano.length,
        fatto: chiuso || (s?.colore === "fatto"),
        colore: s?.colore ?? (chiuso ? "fatto" : "nodata"),
        giorni: s ? s.giorni : null,
        tempoPct: s ? s.tempoPct : null,
        testo: s?.testo ?? "manca la data di scadenza",
        scadenza: l.scadenza,
        inizio,
        ped: ped ? { stato: String(ped.stato ?? ""), testo: String(ped.step ?? "") } : undefined,
      });
    }
    return out;
  }, [tutte, righeFiltrate, dati.lavori, dati.preventivi]);
}

/** «scade oggi · 16/11/2026», col colore del semaforo */
function Urgenza({ p, piccola }: { p: Progetto; piccola?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full font-semibold", STILE[p.colore].pill, piccola ? "px-1.5 text-[10px]" : "px-2 py-0.5 text-[11px]")}>
      {p.colore === "fatto" ? "fatto" : p.testo}
      {p.scadenza && !p.fatto ? ` · ${giornoIt(p.scadenza)}` : ""}
    </span>
  );
}

function Barra({ pct, colore }: { pct: number; colore: Colore }) {
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-slate-200">
      <span className={cn("block h-full rounded-full", STILE[colore].barra)} style={{ width: `${pct}%` }} />
    </span>
  );
}

/** quanti scaduti / rossi / gialli in un gruppo */
function ContaUrgenze({ l }: { l: Progetto[] }) {
  const voci: [Colore, string][] = [["scaduto", "scaduti"], ["rosso", "rossi"], ["giallo", "gialli"]];
  const presenti = voci.filter(([k]) => l.some((p) => p.colore === k));
  if (!presenti.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {presenti.map(([k, t]) => (
        <span key={k} className={cn("rounded-full px-1.5 text-[10px] font-semibold", STILE[k].pill)}>
          {l.filter((p) => p.colore === k).length} {t}
        </span>
      ))}
    </span>
  );
}

function Card({ p, onApri, conMese }: { p: Progetto; onApri: (p: Progetto) => void; conMese?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => onApri(p)}
      className={cn("flex w-full flex-col gap-1 rounded-md border border-l-[3px] border-slate-200 bg-white px-2 py-1.5 text-left hover:border-teal-600", STILE[p.colore].bordo)}
    >
      <span className="text-[13px] font-semibold leading-snug text-slate-800">{p.titolo}</span>
      <Barra pct={p.pct} colore={p.colore} />
      <span className="flex flex-wrap justify-between gap-1 text-[11px] text-slate-500">
        <span className="tabular-nums">{p.pct}% · {p.fatti} di {p.tot}</span>
        <span>{conMese && p.mese ? nomeMese(p.mese) : giroTxt(p)}</span>
      </span>
      {/* le note del progetto (07/12/2026): quante sono, si leggono aprendolo */}
      <ContaNote lavoro={p.lavoro} />
      <Urgenza p={p} />
    </button>
  );
}

type Dettaglio =
  | { tipo: "progetto"; id: string }
  | { tipo: "gruppo"; titolo: string; ids: string[] };

export function RoadmapProgetti({
  righe,
  dati,
  vista,
  perVolta,
}: {
  /** le righe del report, già filtrate */
  righe: Record<string, unknown>[];
  dati: DatiFonti;
  vista: VistaRoadmap;
  /** (10/12/2026) solo vista «mesi»: quanti progetti per mese si mostrano
   *  prima di «Mostra altri». Lo passa la Bacheca; senza, tutti come prima. */
  perVolta?: number;
}) {
  const progetti = useProgetti(righe, dati);
  const oggi = meseDi(new Date());
  const mesiTutti = useMemo(
    () => [...new Set(progetti.map((p) => p.mese).filter((m): m is string => !!m))].sort(),
    [progetti],
  );
  const clienti = useMemo(() => [...new Set(progetti.map((p) => p.cliente))].sort((a, b) => a.localeCompare(b)), [progetti]);
  const [dal, setDal] = useState(piu(oggi, -2));
  const [al, setAl] = useState(piu(oggi, 2));
  const [cliente, setCliente] = useState("");
  const [soloAperti, setSoloAperti] = useState(false);
  const [allerta, setAllerta] = useState("");
  const [pila, setPila] = useState<Dettaglio[]>([]);

  // Esc chiude il dettaglio
  useEffect(() => {
    if (!pila.length) return;
    const tasto = (e: KeyboardEvent) => e.key === "Escape" && setPila([]);
    window.addEventListener("keydown", tasto);
    return () => window.removeEventListener("keydown", tasto);
  }, [pila.length]);

  const delCliente = progetti.filter((p) => !cliente || p.cliente === cliente);
  const a = ALLERTE.find((x) => x.id === allerta);
  const visibili = delCliente.filter((p) => (!soloAperti || !p.fatto) && (!a || a.test(p)));
  const [da, a2] = dal <= al ? [dal, al] : [al, dal];
  const nelPeriodo = mesiTutti.filter((m) => m >= da && m <= a2);
  // con un'allerta accesa si vedono anche i mesi dove sta il problema
  const mesi = !a
    ? nelPeriodo
    : [...new Set([...nelPeriodo, ...visibili.map((p) => p.mese).filter((m): m is string => !!m)])].sort();
  const senzaMese = visibili.filter((p) => !p.mese);

  const apri = (d: Dettaglio) => setPila((s) => [...s, d]);
  const apriProgetto = (p: Progetto) => apri({ tipo: "progetto", id: p.id });
  const apriGruppo = (titolo: string, l: Progetto[]) => apri({ tipo: "gruppo", titolo, ids: l.map((p) => p.id) });

  const preset = (quale: "passato" | "intorno" | "avanti" | "tutto") => {
    if (quale === "passato") { setDal(piu(oggi, -2)); setAl(oggi); }
    if (quale === "intorno") { setDal(piu(oggi, -2)); setAl(piu(oggi, 2)); }
    if (quale === "avanti") { setDal(oggi); setAl(piu(oggi, 2)); }
    if (quale === "tutto" && mesiTutti.length) { setDal(mesiTutti[0]); setAl(mesiTutti[mesiTutti.length - 1]); }
  };
  const opzioniMesi = [...new Set([...mesiTutti, dal, al])].sort();

  if (progetti.length === 0)
    return <p className="py-6 text-center text-sm text-slate-400">Nessun progetto passa i filtri del report.</p>;

  return (
    <div className="space-y-3">
      {/* DA GUARDARE SUBITO */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-l-4 border-slate-200 border-l-red-500 bg-white px-3 py-2">
        <span className="mr-1 text-sm font-semibold text-slate-800">Da guardare subito</span>
        {ALLERTE.map((x) => {
          const n = delCliente.filter(x.test).length;
          const acceso = allerta === x.id;
          return (
            <button
              key={x.id}
              type="button"
              disabled={!n}
              onClick={() => setAllerta(acceso ? "" : x.id)}
              aria-pressed={acceso}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs disabled:opacity-40",
                acceso ? cn("border-transparent", STILE[x.colore].pill) : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400",
              )}
            >
              <span className={cn("h-2 w-2 rounded-full", STILE[x.colore].barra)} />
              <b className="tabular-nums">{n}</b> {x.nome}
            </button>
          );
        })}
        {allerta && (
          <button type="button" onClick={() => setAllerta("")} className="text-xs text-teal-700 hover:underline">
            Mostra tutto
          </button>
        )}
      </div>

      {/* PERIODO E FILTRI VELOCI */}
      <div className="flex flex-wrap items-end gap-2 text-xs">
        <label className="flex flex-col gap-0.5 text-slate-500">
          Dal mese
          <select value={dal} onChange={(e) => setDal(e.target.value)} className="input py-1 text-xs">
            {opzioniMesi.map((m) => <option key={m} value={m}>{nomeMese(m)}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-slate-500">
          Al mese
          <select value={al} onChange={(e) => setAl(e.target.value)} className="input py-1 text-xs">
            {opzioniMesi.map((m) => <option key={m} value={m}>{nomeMese(m)}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-slate-500">
          Cliente
          <select value={cliente} onChange={(e) => setCliente(e.target.value)} className="input max-w-[14rem] py-1 text-xs">
            <option value="">Tutti i clienti</option>
            {clienti.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1.5 pb-1 text-slate-700">
          <input type="checkbox" checked={soloAperti} onChange={(e) => setSoloAperti(e.target.checked)} /> Solo ancora aperti
        </label>
        <span className="flex flex-wrap gap-1 pb-0.5">
          {([["passato", "Ultimi 3 mesi"], ["intorno", "Da 2 mesi fa a fra 2"], ["avanti", "Prossimi 3 mesi"], ["tutto", "Tutto il contratto"]] as const).map(([k, t]) => (
            <button key={k} type="button" onClick={() => preset(k)} className="rounded-full border border-slate-200 bg-slate-50 px-2 py-1 hover:border-slate-400">
              {t}
            </button>
          ))}
        </span>
      </div>

      <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
        {(["fatto", "verde", "giallo", "rosso", "scaduto", "nodata"] as Colore[]).map((k) => (
          <span key={k} className="inline-flex items-center gap-1">
            <span className={cn("h-2.5 w-2.5 rounded-sm", STILE[k].barra)} /> {STILE[k].nome}
          </span>
        ))}
      </div>

      {vista === "mesi" && <VistaMesi mesi={mesi} oggi={oggi} l={visibili} onApri={apriProgetto} onGruppo={apriGruppo} perVolta={perVolta} />}
      {vista === "prodotti" && <VistaProdotti mesi={mesi} oggi={oggi} l={visibili} onApri={apriProgetto} onGruppo={apriGruppo} />}
      {vista === "clienti" && <VistaClienti mesi={mesi} oggi={oggi} l={visibili} onGruppo={apriGruppo} />}
      {senzaMese.length > 0 && (
        <button type="button" onClick={() => apriGruppo("Senza mese né scadenza", senzaMese)} className="text-xs text-slate-500 hover:underline">
          + {senzaMese.length} progetti senza mese né data di scadenza
        </button>
      )}

      {pila.length > 0 && (
        <PannelloDettaglio
          d={pila[pila.length - 1]}
          progetti={progetti}
          indietro={pila.length > 1 ? () => setPila((s) => s.slice(0, -1)) : undefined}
          chiudi={() => setPila([])}
          onApri={apriProgetto}
        />
      )}
    </div>
  );
}

type PropsVista = {
  mesi: string[];
  oggi: string;
  l: Progetto[];
  onApri: (p: Progetto) => void;
  onGruppo: (titolo: string, l: Progetto[]) => void;
};

/** A — ogni mese una colonna, i progetti in cascata per cliente e preventivo */
function VistaMesi({ mesi, oggi, l, onApri, onGruppo, perVolta }: PropsVista & { perVolta?: number }) {
  return (
    <div className="overflow-x-auto pb-2" ref={(el) => {
      // si parte dal mese di oggi
      const col = el?.querySelector<HTMLElement>("[data-oggi]");
      if (el && col && !el.dataset.posizionato) { el.scrollLeft = Math.max(0, col.offsetLeft - el.offsetLeft - 300); el.dataset.posizionato = "1"; }
    }}>
      <div className="flex min-w-max items-start gap-3">
        {mesi.map((m) => {
          const q = l.filter((p) => p.mese === m);
          const aperti = q.filter((p) => !p.fatto).length;
          // i gruppi (cliente · preventivo) dal progetto che scade prima
          const gruppi = [...new Set([...q].sort(perData).map((p) => `${p.cliente}|${p.preventivo}`))];
          return (
            <div key={m} data-oggi={m === oggi ? "" : undefined} className={cn("flex w-[17rem] flex-none flex-col rounded-lg border border-slate-200", m === oggi ? "bg-amber-50" : "bg-slate-50")}>
              <button type="button" onClick={() => onGruppo(nomeMese(m), q)} className="flex flex-col gap-1 rounded-t-lg border-b border-slate-200 px-3 py-2 text-left hover:bg-white" title="Il riepilogo del mese">
                <span className="flex items-baseline justify-between gap-2">
                  <b className="text-sm capitalize text-slate-800">{nomeMese(m)}</b>
                  <span className="text-[11px] text-slate-500">{m === oggi ? "questo mese" : m < oggi ? "passato" : "in arrivo"}</span>
                </span>
                <Barra pct={media(q)} colore={peggiore(q)} />
                <span className="text-[11px] tabular-nums text-slate-500">
                  {q.length} progetti · {q.length - aperti} fatti · {aperti} aperti · {media(q)}%
                </span>
                <ContaUrgenze l={q} />
              </button>
              <ProgettiDelMese m={m} q={q} gruppi={gruppi} perVolta={perVolta} onApri={onApri} onGruppo={onGruppo} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Il corpo di un mese: i progetti in cascata per cliente e preventivo.
 *  (10/12/2026) Con `perVolta` (lo passa la Bacheca) si disegnano solo i
 *  primi N progetti del mese, poi «Mostra altri» ne aggiunge altri N; i
 *  gruppi restano nell'ordine di prima, si taglia solo dove si arriva. */
function ProgettiDelMese({
  m,
  q,
  gruppi,
  perVolta,
  onApri,
  onGruppo,
}: {
  m: string;
  q: Progetto[];
  gruppi: string[];
  perVolta?: number;
  onApri: (p: Progetto) => void;
  onGruppo: (titolo: string, l: Progetto[]) => void;
}) {
  const [quanti, setQuanti] = useState(perVolta ?? Infinity);
  const liste = gruppi.map((g) => {
    const [c, pv] = g.split("|");
    const lista = q.filter((p) => p.cliente === c && p.preventivo === pv).sort(perData);
    return { g, c, pv, lista };
  });
  // quanti progetti stanno nei gruppi prima di ognuno: si taglia lì
  const prima = liste.map((_, i) => liste.slice(0, i).reduce((t, x) => t + x.lista.length, 0));
  const blocchi = liste.map((b, i) => ({
    ...b,
    mostrati: b.lista.slice(0, Math.max(0, quanti - prima[i])),
  }));
  const altri = q.length - Math.min(q.length, quanti);
  return (
    <div className="flex flex-col gap-2.5 p-2">
      {gruppi.length === 0 && <p className="px-1 text-xs text-slate-400">Nessun progetto in questo mese.</p>}
      {blocchi
        .filter((b) => b.mostrati.length > 0)
        .map(({ g, c, pv, lista, mostrati }) => (
          <div key={g} className="flex flex-col gap-1.5">
            <button type="button" onClick={() => onGruppo(`${c} · ${nomeMese(m)}`, lista)} className="px-0.5 text-left text-[10.5px] font-semibold uppercase tracking-wide text-slate-500 hover:text-teal-700">
              {c} · {pv.split(" · ")[0]}
            </button>
            {mostrati.map((p) => <Card key={p.id} p={p} onApri={onApri} />)}
          </div>
        ))}
      {perVolta && altri > 0 && (
        <button type="button" onClick={() => setQuanti((n) => n + perVolta)} className="rounded-md py-1 text-xs font-medium text-slate-600 hover:bg-white">
          Mostra altri {Math.min(altri, perVolta)}
          {altri > perVolta && <span className="text-slate-400"> (di {altri})</span>}
        </button>
      )}
    </div>
  );
}

/** B — una riga per prodotto di ogni cliente, una casella per giro */
function VistaProdotti({ mesi, oggi, l, onApri, onGruppo }: PropsVista) {
  const nel = l.filter((p) => p.mese && mesi.includes(p.mese));
  const clienti = [...new Set(nel.map((p) => p.cliente))].sort((a, b) => a.localeCompare(b));
  if (!clienti.length) return <p className="py-6 text-center text-sm text-slate-400">Nessun progetto nel periodo scelto.</p>;
  return (
    <div className="overflow-x-auto pb-2">
      <table className="border-separate border-spacing-0 text-xs">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 min-w-[14rem] bg-white px-2 py-1.5 text-left font-semibold text-slate-500">Cliente · prodotto</th>
            {mesi.map((m) => (
              <th key={m} className={cn("px-1.5 py-1.5 font-semibold text-slate-500", m === oggi && "bg-amber-50")}>
                <button type="button" onClick={() => onGruppo(nomeMese(m), nel.filter((p) => p.mese === m))} className="rounded px-1 capitalize hover:text-teal-700">
                  {corto(m)}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {clienti.map((c) => {
            const delCli = nel.filter((p) => p.cliente === c);
            const prodotti = [...new Set(delCli.map((p) => p.titolo))].sort(
              (a, b) => Number(a === "Report mensile") - Number(b === "Report mensile") || a.localeCompare(b),
            );
            return [
              <tr key={c}>
                <td className="sticky left-0 z-10 border-b border-slate-200 bg-slate-100 px-2 py-1.5 font-semibold text-slate-800">
                  <button type="button" onClick={() => onGruppo(c, delCli)} className="text-left hover:text-teal-700">{c}</button>
                </td>
                {mesi.map((m) => <td key={m} className={cn("border-b border-slate-200 bg-slate-100", m === oggi && "bg-amber-100")} />)}
              </tr>,
              ...prodotti.map((t) => (
                <tr key={`${c}|${t}`}>
                  <td className="sticky left-0 z-10 max-w-[18rem] border-b border-slate-100 bg-white px-2 py-1 text-slate-700">{t}</td>
                  {mesi.map((m) => (
                    <td key={m} className={cn("border-b border-slate-100 px-1 py-1 text-center", m === oggi && "bg-amber-50")}>
                      <span className="inline-flex gap-1">
                        {delCli.filter((p) => p.titolo === t && p.mese === m).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onApri(p)}
                            title={`${p.titolo} · ${giroTxt(p)} · ${p.testo}`}
                            className={cn("flex min-w-[3.2rem] flex-col items-center rounded-md px-1.5 py-0.5 font-bold tabular-nums leading-tight hover:ring-2 hover:ring-teal-500", STILE[p.colore].pill, !p.giri && "ring-1 ring-current")}
                          >
                            {p.fatto ? "✓" : `${p.pct}%`}
                            {!p.fatto && p.giorni != null && p.giorni <= 7 && (
                              <span className="text-[9.5px] font-semibold">{p.giorni < 0 ? "scaduto" : p.giorni === 0 ? "oggi" : `${p.giorni} gg`}</span>
                            )}
                          </button>
                        ))}
                      </span>
                    </td>
                  ))}
                </tr>
              )),
            ];
          })}
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-slate-400">Bordo pieno = lavoro una tantum. Sotto la percentuale: «oggi», «3 gg» o «scaduto» quando la scadenza è vicina.</p>
    </div>
  );
}

/** C — una riga per cliente, una casella per mese */
function VistaClienti({ mesi, oggi, l, onGruppo }: Omit<PropsVista, "onApri">) {
  const clienti = [...new Set(l.map((p) => p.cliente))].sort((a, b) => a.localeCompare(b));
  return (
    <div className="overflow-x-auto pb-2">
      <div className="grid min-w-max gap-1.5" style={{ gridTemplateColumns: `11rem repeat(${mesi.length}, minmax(7rem, 1fr))` }}>
        <span />
        {mesi.map((m) => (
          <span key={m} className={cn("rounded px-1 py-1 text-center text-xs font-semibold capitalize text-slate-500", m === oggi && "bg-amber-50")}>{corto(m)}</span>
        ))}
        {clienti.map((c) => {
          const delCli = l.filter((p) => p.cliente === c);
          const pv = [...new Set(delCli.map((p) => p.preventivo.split(" · ")[0]))].join(", ");
          return [
            <button key={c} type="button" onClick={() => onGruppo(c, delCli.filter((p) => p.mese && mesi.includes(p.mese)))} className="flex flex-col justify-center pr-2 text-left hover:text-teal-700">
              <span className="text-sm font-semibold text-slate-800">{c}</span>
              <span className="text-[11px] text-slate-500">{pv}</span>
            </button>,
            ...mesi.map((m) => {
              const q = delCli.filter((p) => p.mese === m);
              if (!q.length)
                return <span key={`${c}|${m}`} className="flex items-center justify-center rounded-lg border border-dashed border-slate-200 text-slate-300">—</span>;
              const aperti = q.filter((p) => !p.fatto).length;
              const k = peggiore(q);
              return (
                <button key={`${c}|${m}`} type="button" onClick={() => onGruppo(`${c} · ${nomeMese(m)}`, q)} className={cn("flex flex-col gap-1 rounded-lg border border-t-[3px] border-slate-200 bg-white px-2 py-1.5 text-left hover:border-teal-600", STILE[k].cima)}>
                  <span className="text-[15px] font-bold tabular-nums text-slate-800">{media(q)}%</span>
                  <Barra pct={media(q)} colore={k} />
                  <span className="text-[11px] text-slate-500">{q.length} progetti · {aperti ? `${aperti} aperti` : "tutti fatti"}</span>
                  <ContaUrgenze l={q} />
                </button>
              );
            }),
          ];
        })}
      </div>
    </div>
  );
}

/** Il pannello a destra: un gruppo di progetti, o un progetto con i suoi step */
function PannelloDettaglio({
  d,
  progetti,
  indietro,
  chiudi,
  onApri,
}: {
  d: Dettaglio;
  progetti: Progetto[];
  indietro?: () => void;
  chiudi: () => void;
  onApri: (p: Progetto) => void;
}) {
  const apriNelCliente = useApriProgetto();
  let titolo = "";
  let sotto = "";
  let corpo: React.ReactNode = null;
  if (d.tipo === "progetto") {
    const p = progetti.find((x) => x.id === d.id);
    if (!p) return null;
    titolo = p.titolo;
    sotto = `${p.cliente} · ${p.preventivo.split(" · ")[0]}${p.mese ? ` · ${nomeMese(p.mese)}` : ""} · ${giroTxt(p)}`;
    const perche =
      p.colore === "fatto"
        ? "Il progetto è fatto."
        : p.colore === "nodata"
          ? "Il progetto non ha una data di scadenza: niente semaforo e niente avvisi. Si mette nella scheda del cliente, linguetta Progetti («quando?») o sulla voce del preventivo."
          : `Fatto il ${p.pct}% del lavoro, passato il ${p.tempoPct}% del tempo${p.inizio && p.scadenza ? ` (dal ${giornoIt(p.inizio)} al ${giornoIt(p.scadenza)})` : ""}. ${
              p.colore === "scaduto"
                ? "La scadenza è passata e non è finito."
                : p.colore === "rosso"
                  ? "Molto indietro, o mancano 3 giorni o meno con più del 20% da fare."
                  : p.colore === "giallo"
                    ? "Un po' indietro, o mancano 7 giorni o meno."
                    : "In pari o avanti."
            }`;
    corpo = (
      <>
        <div className="grid grid-cols-3 gap-2">
          {[["Avanzamento", `${p.pct}%`], ["Fatti", `${p.fatti} di ${p.tot}`], ["Scadenza", p.scadenza ? giornoIt(p.scadenza) : "—"]].map(([t, v]) => (
            <div key={t} className="rounded-lg bg-slate-50 px-2 py-1.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-500">{t}</p>
              <p className="text-sm font-semibold tabular-nums text-slate-800">{v}</p>
            </div>
          ))}
        </div>
        <Urgenza p={p} />
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700">{perche}</p>
        <div className="flex flex-wrap gap-2 text-xs">
          <button type="button" onClick={() => apriNelCliente(p.id)} className="rounded-md bg-slate-900 px-2.5 py-1 font-medium text-white hover:bg-slate-700">
            Apri nella scheda cliente
          </button>
          {p.preventivoId && (
            <Link href={`/preventivi?apri=${p.preventivoId}`} className="rounded-md border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50">
              Apri il preventivo
            </Link>
          )}
        </div>
        {p.ped && (
          <div className="rounded-lg border border-slate-200 px-3 py-2 text-xs">
            <span className="font-semibold text-slate-700">PED</span> · <span className="text-slate-600">{p.ped.testo}</span> · <b>{p.ped.stato}</b>
          </div>
        )}
        {/* LE NOTE (07/12/2026): la nota viola e le comunicazioni sul progetto */}
        <NoteDelProgetto lavoro={p.lavoro} />
        {/* (10/12/2026) l'elenco sezioni e step sta in sezioni-del-progetto.tsx,
            lo stesso del popup della Bacheca */}
        <SezioniDelProgetto lavoro={p.lavoro} />
      </>
    );
  } else {
    const l = d.ids.map((id) => progetti.find((p) => p.id === id)).filter((p): p is Progetto => !!p).sort(perData);
    const aperti = l.filter((p) => !p.fatto).length;
    titolo = d.titolo;
    sotto = `${l.length} progetti · ${l.length - aperti} fatti · ${aperti} aperti`;
    corpo = (
      <>
        <div className="grid grid-cols-3 gap-2">
          {[["Media", `${media(l)}%`], ["Fatti", `${l.reduce((t, p) => t + p.fatti, 0)} di ${l.reduce((t, p) => t + p.tot, 0)}`], ["Urgenti", String(l.filter((p) => p.colore === "rosso" || p.colore === "scaduto").length)]].map(([t, v]) => (
            <div key={t} className="rounded-lg bg-slate-50 px-2 py-1.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-500">{t}</p>
              <p className="text-sm font-semibold tabular-nums text-slate-800">{v}</p>
            </div>
          ))}
        </div>
        <ContaUrgenze l={l} />
        <div className="flex flex-col gap-1.5">
          {l.map((p) => <Card key={p.id} p={p} onApri={onApri} conMese />)}
        </div>
      </>
    );
  }
  return (
    <>
      <div className="fixed inset-0 z-40 bg-slate-900/30" onClick={chiudi} aria-hidden />
      <aside role="dialog" aria-label="Dettaglio" className="fixed inset-y-0 right-0 z-50 flex w-full max-w-lg flex-col bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-2 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0 space-y-1">
            {indietro && (
              <button type="button" onClick={indietro} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
                <ArrowLeft className="h-3.5 w-3.5" /> Indietro
              </button>
            )}
            <h3 className="text-base font-semibold text-slate-900">{titolo}</h3>
            <p className="text-xs text-slate-500">{sotto}</p>
          </div>
          <button type="button" onClick={chiudi} aria-label="Chiudi" className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">{corpo}</div>
      </aside>
    </>
  );
}
