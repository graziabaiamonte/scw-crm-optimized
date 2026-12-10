"use client";

// 📊 IL RISULTATO DI UN REPORT, nelle sue forme: Grafico (barre o torta),
// Tabella, Lista, Totale. Componente condiviso tra la pagina Report
// (anteprima), i widget della dashboard e la stampa PDF. I numeri arrivano
// già pronti da eseguiReport: qui si disegna e basta.
//
// Raggruppando, la tabella mostra UNA RIGA PER GRUPPO con TUTTI i campi
// scelti aggregati (somma per numeri/euro/tempo, media per le percentuali,
// elenco per i testi) — richiesta dell'utente del 20/08/2026.
import { useState, Fragment } from "react";
import { useRouter } from "next/navigation";
import { useApriProgetto } from "@/lib/apri-progetto";
import { semaforo, type ColoreSemaforo } from "@/lib/scadenza-progetto";
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  formattaValore,
  sommabile,
  maiuscola,
  type RisultatoReport,
} from "@/lib/fonti-report";
import type { TipoGrafico } from "@/lib/report-store";

// ── LE CELLE SPECIALI (24/08/2026, contenuti dei piani) ─────────────────
// "link" = indirizzo cliccabile; "anteprima" = miniatura dell'immagine
// dietro al link (la fa SharePoint via /api/archivio/miniatura). Se la
// miniatura non c'è (file senza anteprima, link esterno), resta il link.
function CellaLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={url}
      className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline"
    >
      <ExternalLink className="h-3 w-3" /> apri
    </a>
  );
}

function CellaAnteprima({ url }: { url: string }) {
  const [rotta, setRotta] = useState(false);
  if (rotta) return <CellaLink url={url} />;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" title={url}>
      {/* eslint-disable-next-line @next/next/no-img-element -- miniatura SharePoint a tempo, niente ottimizzatore */}
      <img
        src={`/api/archivio/miniatura?link=${encodeURIComponent(url)}`}
        alt="anteprima"
        loading="lazy"
        onError={() => setRotta(true)}
        className="h-10 w-10 rounded border border-slate-200 bg-slate-50 object-cover"
      />
    </a>
  );
}

/** La cella della tabella/lista: i tipi speciali, poi il testo normale. */
function ValoreCella({ v, tipo }: { v: unknown; tipo: string }) {
  const s = String(v ?? "");
  if ((tipo === "link" || tipo === "anteprima") && !s) return <>—</>;
  if (tipo === "link") return <CellaLink url={s} />;
  if (tipo === "anteprima") return <CellaAnteprima url={s} />;
  return <>{formattaValore(v, tipo as Parameters<typeof formattaValore>[1])}</>;
}

const MAX_FETTE = 12; // oltre, le fette piccole si sommano in «Altre»
const MAX_FETTE_TORTA = 8; // una torta con troppe fette non si legge
const RIGHE_ANTEPRIMA = 30;

// I colori delle fette della torta: ordine FISSO (mai riassegnati quando
// una fetta sparisce), l'ultimo è il grigio di «Altre».
const COLORI_TORTA = [
  "#059669", // verde
  "#0284c7", // azzurro
  "#f59e0b", // ambra
  "#8b5cf6", // viola
  "#f43f5e", // rosa
  "#0d9488", // verde acqua
  "#6366f1", // indaco
  "#ea580c", // arancio
];
const COLORE_ALTRE = "#94a3b8";

/** Le fette, con la coda raccolta in «Altre» quando sono troppe. */
function fette(risultato: RisultatoReport, massimo: number) {
  const gruppi = risultato.gruppi ?? [];
  const visibili = gruppi.slice(0, massimo);
  const resto = gruppi.slice(massimo);
  return resto.length > 0
    ? [
        ...visibili,
        {
          nome: `Altre (${resto.length})`,
          valore:
            Math.round(resto.reduce((s, g) => s + g.valore, 0) * 100) / 100,
          conteggio: resto.reduce((s, g) => s + g.conteggio, 0),
          dettagli: {},
        },
      ]
    : visibili;
}

// ── GRAFICO ─────────────────────────────────────────────────────────────
export function GraficoReport({
  risultato,
  tipoGrafico = "barre",
  compatto,
}: {
  risultato: RisultatoReport;
  tipoGrafico?: TipoGrafico;
  compatto?: boolean;
}) {
  const gruppi = risultato.gruppi;
  if (!gruppi)
    return (
      <p className="px-1 py-2 text-xs text-slate-400">
        Il grafico ha bisogno di un <strong>raggruppamento</strong>: scegli
        «Raggruppa per» nel report.
      </p>
    );
  if (gruppi.length === 0)
    return (
      <p className="px-1 py-2 text-xs text-slate-400">
        Nessuna riga passa i filtri: il grafico è vuoto.
      </p>
    );

  // la torta regge solo valori positivi: coi negativi (es. profitti in
  // perdita) si torna alle barre, che il sotto-zero lo sanno disegnare
  const negativi = gruppi.some((g) => g.valore < 0);
  if (tipoGrafico === "torta" && !negativi)
    return <Torta risultato={risultato} compatto={compatto} />;
  if (tipoGrafico !== "torta" && compatto)
    return <Barre risultato={risultato} compatto />;

  return (
    <div className={cn("space-y-1", compatto ? "" : "py-1")}>
      {tipoGrafico === "torta" && negativi && (
        <p className="text-[10px] text-slate-400">
          Ci sono valori negativi: la torta non li sa disegnare, ecco le barre.
        </p>
      )}
      <Barre risultato={risultato} compatto={compatto} />
    </div>
  );
}

function Barre({
  risultato,
  compatto,
}: {
  risultato: RisultatoReport;
  compatto?: boolean;
}) {
  // nel widget lo spazio è poco: sei barre e il resto in «Altre»
  const dati = fette(risultato, compatto ? 6 : MAX_FETTE);
  const massimo = Math.max(...dati.map((g) => Math.abs(g.valore)), 1);
  return (
    <>
      {dati.map((g) => (
        <div
          key={g.nome}
          title={`${g.nome}: ${formattaValore(g.valore, risultato.metricaTipo)}`}
          className={cn(
            "grid items-center gap-2",
            compatto
              ? "grid-cols-[minmax(0,6.5rem)_1fr_auto]"
              : "grid-cols-[minmax(0,10rem)_1fr_auto]",
          )}
        >
          <span
            className={cn(
              "truncate text-slate-600",
              compatto ? "text-[10px]" : "text-[11px]",
            )}
          >
            {g.nome}
          </span>
          <div
            className={cn(
              "rounded-r-[4px] bg-slate-100",
              compatto ? "h-2.5" : "h-3.5",
            )}
          >
            <div
              className={cn(
                "h-full rounded-r-[4px]",
                g.valore < 0 ? "bg-red-500" : "bg-emerald-600",
              )}
              style={{ width: `${(Math.abs(g.valore) / massimo) * 100}%` }}
            />
          </div>
          <span
            className={cn(
              "font-medium tabular-nums text-slate-700",
              compatto ? "text-[10px]" : "text-[11px]",
            )}
          >
            {formattaValore(g.valore, risultato.metricaTipo)}
          </span>
        </div>
      ))}
    </>
  );
}

// La TORTA (ciambella): cerchi SVG con tratteggio proporzionale — niente
// librerie. Accanto, la legenda con nome, valore e percentuale.
function Torta({
  risultato,
  compatto,
}: {
  risultato: RisultatoReport;
  compatto?: boolean;
}) {
  const dati = fette(risultato, MAX_FETTE_TORTA);
  const totale = dati.reduce((s, g) => s + g.valore, 0);
  if (totale <= 0)
    return (
      <p className="px-1 py-2 text-xs text-slate-400">
        Tutti i valori sono a zero: niente torta da affettare.
      </p>
    );
  const colore = (i: number, nome: string) =>
    nome.startsWith("Altre (")
      ? COLORE_ALTRE
      : COLORI_TORTA[i % COLORI_TORTA.length];

  // r = 100/(2π): la circonferenza vale 100, le fette si misurano in %
  let cumulata = 0;
  const fetteSvg = dati.map((g, i) => {
    const pct = (g.valore / totale) * 100;
    const svg = (
      <circle
        key={g.nome}
        r="15.9155"
        cx="21"
        cy="21"
        fill="none"
        stroke={colore(i, g.nome)}
        strokeWidth="8"
        strokeDasharray={`${pct} ${100 - pct}`}
        strokeDashoffset={25 - cumulata}
      >
        <title>{`${g.nome}: ${formattaValore(g.valore, risultato.metricaTipo)} (${pct.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%)`}</title>
      </circle>
    );
    cumulata += pct;
    return svg;
  });

  return (
    <div className="flex flex-wrap items-center gap-3 py-1">
      <svg
        viewBox="0 0 42 42"
        role="img"
        aria-label="Grafico a torta"
        className={cn("shrink-0", compatto ? "h-16 w-16" : "h-32 w-32")}
      >
        {fetteSvg}
      </svg>
      <ul className="min-w-0 flex-1 space-y-0.5">
        {dati.map((g, i) => {
          const pct = (g.valore / totale) * 100;
          return (
            <li key={g.nome} className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                style={{ backgroundColor: colore(i, g.nome) }}
              />
              <span className="min-w-0 flex-1 truncate text-[11px] text-slate-600">
                {g.nome}
              </span>
              <span className="shrink-0 text-[11px] font-medium tabular-nums text-slate-700">
                {formattaValore(g.valore, risultato.metricaTipo)}
              </span>
              <span className="w-11 shrink-0 text-right text-[10px] tabular-nums text-slate-400">
                {pct.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ── TABELLA ─────────────────────────────────────────────────────────────
/**
 * IL SEMAFORO DELLA SCADENZA di un gruppo (06/11/2026, richiesta
 * dell'utente): lavoro fatto contro tempo passato, dall'inizio alla
 * scadenza dei suoi progetti (la data della sveglia). Un progetto senza data
 * non ha semaforo: c'è scritto che manca. Su un gruppo di più progetti (il
 * preventivo) vale la scadenza più lontana, e si contano quelli senza data.
 */
function SemaforoGruppo({
  righe,
  pct,
  scura,
}: {
  righe: Record<string, unknown>[];
  pct?: number | null;
  scura?: boolean;
}) {
  const progetti = new Map<string, Record<string, unknown>>();
  for (const r of righe)
    if (typeof r._progetto === "string" && !progetti.has(r._progetto)) progetti.set(r._progetto, r);
  if (progetti.size === 0) return null;
  const tutti = [...progetti.values()];
  const conData = tutti.filter((r) => typeof r._scad === "string" && r._scad);
  const senza = tutti.length - conData.length;
  if (conData.length === 0)
    return (
      <span className={cn("ml-2 text-[11px] font-normal italic", scura ? "text-slate-300" : "text-slate-400")}>
        · manca la data di scadenza
      </span>
    );
  const scad = conData.map((r) => String(r._scad)).sort().pop()!;
  const inizi = tutti.map((r) => r._inizio).filter((x): x is string => typeof x === "string" && !!x);
  const s = semaforo({
    pct,
    inizio: inizi.sort()[0],
    scadenza: scad,
    chiuso: tutti.every((r) => r._giroChiuso),
  });
  if (!s) return null;
  const stile: Record<ColoreSemaforo, string> = {
    fatto: "bg-emerald-100 text-emerald-800",
    verde: "bg-emerald-100 text-emerald-800",
    giallo: "bg-amber-100 text-amber-900",
    rosso: "bg-red-100 text-red-800",
    scaduto: "bg-red-700 text-white",
  };
  const barra: Record<ColoreSemaforo, string> = {
    fatto: "bg-emerald-500",
    verde: "bg-emerald-500",
    giallo: "bg-amber-500",
    rosso: "bg-red-500",
    scaduto: "bg-red-700",
  };
  const giorno = new Date(scad).toLocaleDateString("it-IT");
  return (
    <span className="ml-2 inline-flex items-center gap-1 align-middle">
      <span
        className="inline-block h-1.5 w-12 overflow-hidden rounded-full bg-slate-200"
        title={`Tempo passato: ${s.tempoPct}%`}
      >
        <span className={cn("block h-full", barra[s.colore])} style={{ width: `${s.tempoPct}%` }} />
      </span>
      <span className={cn("rounded px-1 text-[11px] font-semibold", stile[s.colore])}>
        {s.colore === "fatto" ? `✓ entro il ${giorno}` : `${s.testo} · ${giorno}`}
      </span>
      {senza > 0 && (
        <span className={cn("text-[11px] font-normal italic", scura ? "text-slate-300" : "text-slate-400")}>
          · {senza} senza data
        </span>
      )}
    </span>
  );
}

/** LA PERCENTUALE DI AVANZAMENTO di un gruppo (06/11/2026): una barretta e
 *  il numero, verde pieno al 100%. Niente se il gruppo non ha step. */
function BarraAvanzamento({
  pct,
  scura,
  mesi,
}: {
  pct?: number | null;
  scura?: boolean;
  /** i mesi dei canoni chiusi, su quanti (06/11/2026) */
  mesi?: { fatti: number; totali: number } | null;
}) {
  if (pct == null) return null;
  return (
    <span className="ml-2 inline-flex items-center gap-1 align-middle">
      <span
        className={cn(
          "inline-block h-1.5 w-16 overflow-hidden rounded-full",
          scura ? "bg-slate-500" : "bg-slate-200",
        )}
      >
        <span
          className={cn("block h-full rounded-full", pct >= 100 ? "bg-emerald-500" : "bg-blue-500")}
          style={{ width: `${Math.min(100, pct)}%` }}
        />
      </span>
      <span
        className={cn(
          "text-[11px] font-semibold tabular-nums",
          scura ? "text-white" : pct >= 100 ? "text-emerald-700" : "text-slate-700",
        )}
      >
        {pct}%
      </span>
      {mesi && (
        <span className={cn("text-[11px] font-normal", scura ? "text-slate-200" : "text-slate-500")}>
          · {mesi.fatti} di {mesi.totali} mesi fatti
        </span>
      )}
    </span>
  );
}

/** I colori degli stati (05/11/2026): fatto verde, non fatto rosso, da
 *  programmare ambra, inviato blu. */
function coloreStato(v: string): string {
  if (v === "Fatto" || v === "Pubblicato") return "text-emerald-700";
  if (v === "Non fatto") return "text-red-700";
  if (v === "Da programmare") return "text-amber-700";
  if (v === "Inviato") return "text-blue-700";
  return "text-slate-700";
}

const aDestra = (tipo: string) =>
  tipo === "numero" || tipo === "euro" || tipo === "percento" || tipo === "durata";

export function TabellaReport({
  risultato,
  compatta,
  completa,
}: {
  risultato: RisultatoReport;
  compatta?: boolean;
  /** per la stampa: tutte le righe, senza pulsanti */
  completa?: boolean;
}) {
  const [tutte, setTutte] = useState(false);
  // RIGHE CLICCABILI (05/11/2026, richiesta dell'utente): una riga porta
  // dove sta quella cosa nel CRM — il progetto nella sveglia, il PED, il
  // calendario. In stampa no.
  const router = useRouter();
  const apriProgetto = useApriProgetto();
  const vai = (link: unknown) => {
    if (completa || typeof link !== "string" || !link) return;
    // «sveglia:<id>»: il nome è rimasto, ma il progetto si apre nella
    // scheda del cliente (10/12/2026, la sveglia non c'è più)
    if (link.startsWith("sveglia:")) apriProgetto(link.slice(8));
    else router.push(link);
  };
  const cliccabile = (link: unknown) =>
    !completa && typeof link === "string" && !!link && "cursor-pointer hover:bg-blue-50";
  const { campi, righe, totali, gruppi } = risultato;

  // ── Raggruppato: UNA riga per gruppo, coi campi scelti aggregati ──
  // e, sotto, le sue righe una per una (05/11/2026, richiesta dell'utente:
  // per progetto si vogliono vedere i suoi step, non un elenco in una
  // casella). Nei widget compatti resta la sola riga del gruppo.
  if (gruppi) {
    const conRighe = !compatta && gruppi.some((g) => (g.righe?.length ?? 0) > 0);
    const eAgenda = (g: (typeof gruppi)[number]) =>
      (g.righe?.length ?? 0) > 0 && (g.righe ?? []).every((r) => r._agenda);
    // i campi LARGHI (PED, note del progetto: testi lunghi, uguali per il
    // gruppo) non fanno colonna: vanno su tutta la riga, sotto il titolo,
    // così la tabella resta bassa (05/11/2026, richiesta dell'utente)
    const larghi = conRighe ? risultato.campi.filter((c) => c.largo) : [];
    // UGUALE PER TUTTO IL REPORT (05/11/2026, richiesta dell'utente: filtrando
    // su un cliente il suo nome si ripeteva su ogni progetto): un testo uguale
    // su tutte le righe si scrive una volta sola, sopra la tabella
    const tutteLeRighe = conRighe ? gruppi.flatMap((g) => g.righe ?? []) : [];
    const globali = risultato.campi.filter((c) => {
      if (larghi.includes(c) || c.nota || tutteLeRighe.length < 2) return false;
      if (aDestra(c.tipo) || c.tipo === "data" || c.tipo === "mese") return false;
      const v = String(tutteLeRighe[0][c.id] ?? "");
      return !!v && tutteLeRighe.every((r) => String(r[c.id] ?? "") === v);
    });
    const campi = risultato.campi.filter((c) => !larghi.includes(c) && !globali.includes(c));
    // PIÙ AZIENDE NEL REPORT (06/11/2026): sulla fascia del preventivo il
    // nome dell'azienda, così si capisce di chi è (se non c'è già scritto)
    const piuAziende =
      new Set(tutteLeRighe.map((r) => String(r.cliente ?? "")).filter(Boolean)).size > 1;
    const aziendaDi = (g: (typeof gruppi)[number]) => {
      if (!piuAziende) return "";
      const rr = g.righe ?? [];
      const a = String(rr[0]?.cliente ?? "");
      if (!a || !rr.every((r) => String(r.cliente ?? "") === a) || g.nome.includes(a)) return "";
      return a;
    };
    // una fascia che ripete il suo unico gruppo (appuntamenti e compiti) non serve
    const fasciaInutile = (g: (typeof gruppi)[number]) =>
      (g.sotto?.length ?? 0) === 1 && g.sotto![0].nome === g.nome;
    // LO STATO DEL GRUPPO sotto la colonna «Stato» (05/11/2026): il campo
    // statoProgetto delle righe, se c'è e se la colonna Stato si vede
    const colStato = campi.findIndex((c) => c.id === "stato");
    const statoSotto = (g: (typeof gruppi)[number]) => {
      const rr = g.righe ?? [];
      if (colStato < 0 || rr.length === 0) return "";
      const v = String(rr[0].statoProgetto ?? "");
      return v && rr.every((r) => String(r.statoProgetto ?? "") === v) ? v : "";
    };
    const valoreLargo = (g: (typeof gruppi)[number], c: (typeof campi)[number]) => {
      const rr = g.righe ?? [];
      const v = String(rr[0]?.[c.id] ?? "");
      return v && rr.every((r) => String(r[c.id] ?? "") === v) ? v : "";
    };
    const valoreRiga = (r: Record<string, unknown>, c: (typeof campi)[number]) =>
      formattaValore(r[c.id], c.tipo);
    // un testo uguale su tutte le righe del gruppo (azienda, stato del
    // progetto, PED, note del progetto) va sulla riga del gruppo, una volta
    const testo = (c: (typeof campi)[number]) =>
      !aDestra(c.tipo) && c.tipo !== "data" && c.tipo !== "mese";
    const comune = (g: (typeof gruppi)[number], c: (typeof campi)[number]) => {
      const rr = g.righe ?? [];
      if (!testo(c) || rr.length < 2) return null;
      const v = String(rr[0][c.id] ?? "");
      return rr.every((r) => String(r[c.id] ?? "") === v) ? v : null;
    };
    // la colonna della metrica si aggiunge solo se non è già tra i campi
    const metricaAParte =
      !!risultato.metricaCampoId &&
      !campi.some((c) => c.id === risultato.metricaCampoId);
    const totaleValore =
      Math.round(gruppi.reduce((s, g) => s + g.valore, 0) * 100) / 100;
    return (
      <div
        className={cn(
          "overflow-x-auto",
          compatta && "[&_td]:!py-0.5 [&_th]:!py-0.5",
        )}
      >
        {globali.length > 0 && (
          <p className="mb-1 px-1.5 text-xs text-slate-500">
            {globali.map((c, i) => (
              <span key={c.id}>
                {i > 0 && " · "}
                {c.nome}: <strong className="text-slate-800">{String(tutteLeRighe[0][c.id])}</strong>
              </span>
            ))}
          </p>
        )}
        <table
          className={cn(
            "w-full border-collapse text-left",
            // la griglia come in Excel (05/11/2026): righe sottili anche in verticale
            !compatta && "[&_td]:border [&_td]:border-slate-200 [&_th]:border [&_th]:border-slate-200",
            compatta || conRighe ? "text-[11px]" : "text-xs",
          )}
        >
          <thead>
            <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-400">
              {/* con le righe sotto, la prima colonna tiene solo la freccia: stretta (05/11/2026) */}
              <th className={cn("py-1 font-medium", conRighe ? "w-4 px-0.5" : "px-1.5")}>
                {conRighe ? "" : "Gruppo"}
              </th>
              {campi.map((c) => (
                <th
                  key={c.id}
                  className={cn(
                    "px-1.5 py-1 font-medium",
                    aDestra(c.tipo) && "text-right",
                  )}
                >
                  {c.nome}
                </th>
              ))}
              {metricaAParte && (
                <th className="px-1.5 py-1 text-right font-medium">
                  {risultato.metricaNome}
                </th>
              )}
              <th className="px-1.5 py-1 text-right font-medium">
                {maiuscola(risultato.fonte.unita)}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {gruppi.map((g0) => (
              <Fragment key={g0.nome}>
                {/* IL PRIMO LIVELLO (06/11/2026, es. il preventivo): una fascia
                    scura col suo avanzamento, sopra i suoi progetti */}
                {conRighe && g0.sotto && !fasciaInutile(g0) && (
                  <tr
                    onClick={() => vai(g0.righe?.find((r) => r._linkPrimo)?._linkPrimo)}
                    title={cliccabile(g0.righe?.find((r) => r._linkPrimo)?._linkPrimo) ? "Apri il preventivo" : undefined}
                    className={cn(
                      "bg-slate-700 text-white",
                      cliccabile(g0.righe?.find((r) => r._linkPrimo)?._linkPrimo) && "cursor-pointer hover:bg-slate-600",
                    )}
                  >
                    <td
                      colSpan={campi.length + (metricaAParte ? 2 : 1)}
                      className="px-1.5 py-1 leading-tight"
                    >
                      {aziendaDi(g0) && (
                        <span className="mr-1.5 rounded bg-white/15 px-1.5 text-[13px] font-extrabold uppercase tracking-wide">
                          {aziendaDi(g0)}
                        </span>
                      )}
                      <span className="text-[13px] font-bold">{g0.nome}</span>
                      <BarraAvanzamento pct={g0.pct} mesi={g0.mesi} scura />
                      <SemaforoGruppo righe={g0.righe ?? []} pct={g0.pct} scura />
                    </td>
                    <td className="px-1.5 py-1 text-right tabular-nums text-slate-200">
                      {g0.conteggio.toLocaleString("it-IT")}
                    </td>
                  </tr>
                )}
                {(conRighe && g0.sotto ? g0.sotto : [g0]).map((g) => (
              <Fragment key={`${g0.nome}/${g.nome}`}>
                {conRighe ? (
                  // IL TITOLO DEL GRUPPO SU UNA RIGA SOLA (05/11/2026,
                  // richiesta dell'utente): il nome e, in grigio, quello che
                  // vale per tutto il gruppo — non più in colonne strette
                  // appuntamenti e compiti (righe _agenda): un colore loro, per
                  // non confonderli coi progetti (05/11/2026)
                  <tr
                    onClick={() => vai(g.righe?.[0]?._linkGruppo)}
                    title={cliccabile(g.righe?.[0]?._linkGruppo) ? "Apri il progetto nella scheda del cliente" : undefined}
                    className={cn(
                      eAgenda(g) ? "border-l-4 border-amber-400 bg-amber-100" : "bg-slate-100",
                      cliccabile(g.righe?.[0]?._linkGruppo),
                    )}
                  >
                    <td
                      colSpan={statoSotto(g) ? colStato + 1 : campi.length + (metricaAParte ? 2 : 1)}
                      className="px-1.5 py-0.5 leading-tight text-slate-800"
                    >
                      <span className="text-xs font-bold text-slate-900">
                        {g.nome}
                      </span>
                      <BarraAvanzamento pct={g.pct} mesi={g.mesi} />
                      <SemaforoGruppo righe={g.righe ?? []} pct={g.pct} />
                      {campi
                        .filter((c) => !(statoSotto(g) && (c.id === "statoProgetto" || c.id === "stato")))
                        // il semaforo ha già la sua pastiglia
                        .filter((c) => c.id !== "semaforo")
                        .map((c) => {
                          const uguale = comune(g, c);
                          // «Urgente»: si scrive solo quando lo è (06/11/2026)
                          if (c.id === "urgente") return uguale === "Sì" ? "⚠ Urgente" : "";
                          if (uguale != null) return uguale ? uguale : "";
                          if (testo(c)) return "";
                          const v =
                            c.tipo === "data" || c.tipo === "mese"
                              ? String(g.dettagli[c.id] ?? "")
                              : formattaValore(g.dettagli[c.id], c.tipo);
                          return v && v !== "—" ? `${c.nome}: ${v}` : "";
                        })
                        .filter(Boolean)
                        .map((t, i) => (
                          <span key={i} className="text-slate-500">
                            {" · "}
                            {t}
                          </span>
                        ))}
                      {metricaAParte && (
                        <span className="text-slate-500">
                          {" · "}
                          {risultato.metricaNome}: {formattaValore(g.valore, risultato.metricaTipo)}
                        </span>
                      )}
                    </td>
                    {/* lo stato del progetto incolonnato con quello delle righe (05/11/2026) */}
                    {statoSotto(g) && (
                      <>
                        <td className={cn("px-1.5 py-0.5 text-xs font-bold leading-tight", coloreStato(statoSotto(g)))}>
                          {statoSotto(g)}
                        </td>
                        {campi.length - colStato - 1 + (metricaAParte ? 1 : 0) > 0 && (
                          <td colSpan={campi.length - colStato - 1 + (metricaAParte ? 1 : 0)} />
                        )}
                      </>
                    )}
                    <td className="px-1.5 py-1 text-right tabular-nums text-slate-500">
                      {g.conteggio.toLocaleString("it-IT")}
                    </td>
                  </tr>
                ) : (
                <tr>
                  <td className="max-w-[14rem] truncate px-1.5 py-1 font-semibold text-slate-800">
                    {g.nome}
                  </td>
                  {campi.map((c) => {
                    // con le righe sotto, i testi non si ammucchiano qui:
                    // resta solo quello che vale per tutto il gruppo
                    const uguale = conRighe ? comune(g, c) : null;
                    const elenco = conRighe && testo(c) && uguale == null;
                    return (
                      <td
                        key={c.id}
                        className={cn(
                          "px-1.5 py-1 text-slate-700",
                          c.nota ? "min-w-[12rem] max-w-[22rem] whitespace-pre-line" : "max-w-[14rem] truncate",
                          aDestra(c.tipo) && "text-right tabular-nums font-medium",
                        )}
                        title={elenco ? "" : String(uguale ?? g.dettagli[c.id] ?? "")}
                      >
                        {elenco
                          ? ""
                          : uguale != null
                            ? uguale
                            : c.tipo === "data" || c.tipo === "mese"
                              ? String(g.dettagli[c.id] ?? "—") || "—"
                              : formattaValore(g.dettagli[c.id], c.tipo)}
                      </td>
                    );
                  })}
                  {metricaAParte && (
                    <td className="px-1.5 py-1 text-right font-medium tabular-nums text-slate-700">
                      {formattaValore(g.valore, risultato.metricaTipo)}
                    </td>
                  )}
                  <td className="px-1.5 py-1 text-right tabular-nums text-slate-500">
                    {g.conteggio.toLocaleString("it-IT")}
                  </td>
                </tr>
                )}
                {/* i testi lunghi del gruppo (PED, note del progetto) su
                    tutta la larghezza, sotto il titolo (05/11/2026) */}
                {larghi.map((c) => {
                  const v = valoreLargo(g, c);
                  return v ? (
                    <tr key={`${g.nome}-${c.id}`} className="bg-slate-50">
                      <td
                        colSpan={campi.length + (metricaAParte ? 3 : 2)}
                        className="whitespace-pre-line px-1.5 pb-0.5 pt-0 text-[11px] leading-tight text-slate-600"
                      >
                        <span className="font-medium text-slate-500">{c.nome}:</span> {v}
                      </td>
                    </tr>
                  ) : null;
                })}
                {conRighe &&
                  (g.righe ?? []).map((r, i) => (
                    <tr
                      key={`${g.nome}-${i}`}
                      onClick={() => vai(r._link)}
                      className={cn(cliccabile(r._link))}
                    >
                      <td className="w-4 px-0.5 py-0 text-center leading-tight text-slate-300">↳</td>
                      {campi.map((c) => {
                        // già scritto sulla riga del gruppo: qui non si ripete
                        const giaSopra = comune(g, c) != null;
                        return (
                          <td
                            key={c.id}
                            className={cn(
                              "px-1.5 py-0 leading-tight text-slate-600",
                              c.nota ? "min-w-[12rem] max-w-[22rem] whitespace-pre-line" : "max-w-[28rem] truncate",
                              aDestra(c.tipo) && "text-right tabular-nums",
                            )}
                            title={giaSopra ? "" : valoreRiga(r, c)}
                          >
                            <span className={cn(c.id === "stato" && "font-medium", c.id === "stato" && coloreStato(String(r[c.id] ?? "")))}>
                            {giaSopra ? "" : c.nota && !r[c.id] ? "" : valoreRiga(r, c)}
                            </span>
                          </td>
                        );
                      })}
                      {metricaAParte && <td />}
                      <td />
                    </tr>
                  ))}
              </Fragment>
            ))}
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200 font-semibold text-slate-800">
              <td className="px-1.5 py-1">Totale</td>
              {campi.map((c) => (
                <td
                  key={c.id}
                  className={cn(
                    "px-1.5 py-1",
                    aDestra(c.tipo) && "text-right tabular-nums",
                  )}
                >
                  {c.id in totali ? formattaValore(totali[c.id], c.tipo) : ""}
                </td>
              ))}
              {metricaAParte && (
                <td className="px-1.5 py-1 text-right tabular-nums">
                  {formattaValore(totaleValore, risultato.metricaTipo)}
                </td>
              )}
              <td className="px-1.5 py-1 text-right tabular-nums">
                {risultato.conteggio.toLocaleString("it-IT")}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    );
  }

  // ── Piatto: le righe una per una ──
  const daMostrare = completa
    ? righe
    : compatta
      ? righe.slice(0, 5)
      : tutte
        ? righe
        : righe.slice(0, RIGHE_ANTEPRIMA);

  return (
    <div
      className={cn(
        "overflow-x-auto",
        compatta && "[&_td]:!py-0.5 [&_th]:!py-0.5",
      )}
    >
      <table
        className={cn(
          "w-full border-collapse text-left",
            // la griglia come in Excel (05/11/2026): righe sottili anche in verticale
            !compatta && "[&_td]:border [&_td]:border-slate-200 [&_th]:border [&_th]:border-slate-200",
          compatta ? "text-[11px]" : "text-xs",
        )}
      >
        <thead>
          <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-400">
            {campi.map((c) => (
              <th
                key={c.id}
                className={cn(
                  "px-1.5 py-1 font-medium",
                  aDestra(c.tipo) && "text-right",
                )}
              >
                {c.nome}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {daMostrare.map((r, i) => (
            <tr
              key={String(r.id ?? i)}
              onClick={() => vai(r._link)}
              className={cn(cliccabile(r._link))}
            >
              {campi.map((c) => (
                <td
                  key={c.id}
                  className={cn(
                    "px-1.5 py-1 text-slate-700",
                    // le note vanno a capo (05/11/2026)
                    c.nota ? "min-w-[12rem] max-w-[22rem] whitespace-pre-line" : "max-w-[28rem] truncate",
                    aDestra(c.tipo) && "text-right tabular-nums",
                  )}
                  title={String(r[c.id] ?? "")}
                >
                  {c.nota ? String(r[c.id] ?? "") : <ValoreCella v={r[c.id]} tipo={c.tipo} />}
                </td>
              ))}
            </tr>
          ))}
          {daMostrare.length === 0 && (
            <tr>
              <td
                colSpan={campi.length}
                className="px-1.5 py-3 text-center text-slate-400"
              >
                Nessuna riga passa i filtri.
              </td>
            </tr>
          )}
        </tbody>
        {Object.keys(totali).length > 0 && daMostrare.length > 0 && (
          <tfoot>
            <tr className="border-t border-slate-200 font-semibold text-slate-800">
              {campi.map((c, i) => (
                <td
                  key={c.id}
                  className={cn(
                    "px-1.5 py-1",
                    sommabile(c.tipo) && "text-right tabular-nums",
                  )}
                >
                  {c.id in totali
                    ? formattaValore(totali[c.id], c.tipo)
                    : i === 0
                      ? "Totale"
                      : ""}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
      {!compatta && !completa && righe.length > RIGHE_ANTEPRIMA && (
        <button
          type="button"
          onClick={() => setTutte(!tutte)}
          className="mt-1 text-[11px] font-medium text-blue-700 hover:underline"
        >
          {tutte
            ? "Mostra solo le prime"
            : `Mostra tutto (${righe.length} ${risultato.fonte.unita})`}
        </button>
      )}
      {compatta && righe.length > 5 && (
        <p className="mt-1 text-[10px] text-slate-400">
          Prime 5 di {righe.length} {risultato.fonte.unita} — il resto nel menù Report.
        </p>
      )}
    </div>
  );
}

// ── LISTA: righe compatte, prima colonna in evidenza ────────────────────
export function ListaReport({
  risultato,
  compatta,
}: {
  risultato: RisultatoReport;
  compatta?: boolean;
}) {
  const { campi, righe, gruppi } = risultato;
  if (gruppi) {
    return (
      <ul className="divide-y divide-slate-100">
        {gruppi.slice(0, compatta ? 6 : undefined).map((g) => (
          <li key={g.nome} className={cn("flex items-center justify-between gap-2 px-1", compatta ? "py-0.5" : "py-1")}>
            <span className="min-w-0 truncate text-xs text-slate-700">
              {g.nome}
            </span>
            <span className="text-xs font-semibold tabular-nums text-slate-800">
              {formattaValore(g.valore, risultato.metricaTipo)}
            </span>
          </li>
        ))}
      </ul>
    );
  }
  const [primo, ...altri] = campi;
  const daMostrare = compatta ? righe.slice(0, 5) : righe.slice(0, 100);
  if (!primo)
    return <p className="px-1 py-2 text-xs text-slate-400">Scegli almeno un campo.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {daMostrare.map((r, i) => (
        <li key={String(r.id ?? i)} className={cn("px-1", compatta ? "py-0.5" : "py-1")}>
          <span className="block truncate text-xs font-medium text-slate-800">
            {formattaValore(r[primo.id], primo.tipo)}
          </span>
          {altri.length > 0 && (
            <span className="block truncate text-[11px] text-slate-400">
              {altri
                .map((c) => `${c.nome}: ${formattaValore(r[c.id], c.tipo)}`)
                .join(" · ")}
            </span>
          )}
        </li>
      ))}
      {daMostrare.length === 0 && (
        <li className="px-1 py-2 text-xs text-slate-400">
          Nessuna riga passa i filtri.
        </li>
      )}
      {compatta && righe.length > 5 && (
        <li className="px-1 py-1 text-[10px] text-slate-400">
          Prime 5 di {righe.length} {risultato.fonte.unita} — il resto nel menù Report.
        </li>
      )}
    </ul>
  );
}

// ── TOTALE: il numerone dei widget ──────────────────────────────────────
export function TotaleReport({ risultato }: { risultato: RisultatoReport }) {
  // raggruppato → somma delle fette; piatto → il primo totale, o il conteggio
  if (risultato.gruppi) {
    const valore =
      Math.round(risultato.gruppi.reduce((s, g) => s + g.valore, 0) * 100) /
      100;
    return (
      <div className="py-0.5">
        <span className="block text-xl font-semibold tabular-nums text-slate-900">
          {formattaValore(valore, risultato.metricaTipo)}
        </span>
        <span className="block text-[11px] text-slate-400">
          {risultato.metricaNome} · {risultato.gruppi.length} gruppi ·{" "}
          {risultato.conteggio} {risultato.fonte.unita}
        </span>
      </div>
    );
  }
  const primoTotale = risultato.campi.find((c) => c.id in risultato.totali);
  return (
    <div className="py-0.5">
      <span className="block text-xl font-semibold tabular-nums text-slate-900">
        {primoTotale
          ? formattaValore(risultato.totali[primoTotale.id], primoTotale.tipo)
          : risultato.conteggio.toLocaleString("it-IT")}
      </span>
      <span className="block text-[11px] text-slate-400">
        {primoTotale
          ? `${primoTotale.nome} · ${risultato.conteggio} ${risultato.fonte.unita}`
          : risultato.fonte.unita}
      </span>
    </div>
  );
}
