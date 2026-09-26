"use client";

// RISULTATI GOOGLE — dentro Report (26/09/2026), gemella di «Risultati
// Meta». Scegli il cliente (o la risorsa a mano) e il mese: i numeri
// arrivano da soli dall'account Google centrale.
// ?vista=search-console → ricerche, click, posizione del sito
// ?vista=ads            → le campagne dell'account Google Ads
// Poi «Scarica PDF» e il report è pronto.
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, FileDown, Search } from "lucide-react";
import { useContatti } from "@/lib/contatti-store";
import type { SezionePdf } from "@/lib/risultati-google-pdf";

type TotaliSC = { click: number; impressioni: number; ctr: number; posizione: number };
type RigaSC = TotaliSC & { chiave: string };
type Dati = {
  searchConsole?: {
    totali: TotaliSC;
    precedente: TotaliSC | null;
    ricerche: RigaSC[];
    pagine: RigaSC[];
  };
  ads?: {
    valuta: string;
    campagne: {
      campagna: string;
      stato: string;
      impressioni: number;
      click: number;
      spesa: number;
      conversioni: number;
      ctr: number;
      cpc: number;
    }[];
  };
  avvisi?: string[];
};
type Risorsa = { id: string; nome: string; dettaglio?: string };

type Vista = "search-console" | "ads";
const VISTE: Record<Vista, { titolo: string; sotto: string; risorsa: string }> = {
  "search-console": {
    titolo: "Search Console",
    sotto: "Come il sito del cliente si fa trovare su Google: click, impressioni, posizione, le ricerche e le pagine migliori.",
    risorsa: "Sito",
  },
  ads: {
    titolo: "Google Ads",
    sotto: "Le campagne dell'account Google Ads del cliente, lette da sole da Google.",
    risorsa: "Account Google Ads",
  },
};

const num = (n: number) => n.toLocaleString("it-IT");
const dec = (n: number, c = 1) =>
  n.toLocaleString("it-IT", { minimumFractionDigits: c, maximumFractionDigits: c });

/** Gli ultimi 13 mesi, dal più recente. */
function mesiScelta() {
  const out: { valore: string; testo: string }[] = [];
  const oggi = new Date();
  for (let i = 0; i < 13; i++) {
    const d = new Date(oggi.getFullYear(), oggi.getMonth() - i, 1);
    const valore = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const testo = d.toLocaleDateString("it-IT", { month: "long", year: "numeric" });
    out.push({ valore, testo: testo.charAt(0).toUpperCase() + testo.slice(1) });
  }
  return out;
}
function periodoDi(mese: string): { dal: string; al: string } {
  const [a, m] = mese.split("-").map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  return { dal: `${mese}-01`, al: `${mese}-${String(ultimo).padStart(2, "0")}` };
}

/** La variazione rispetto al periodo prima: «+12%» / «−3%» / «». */
function variazione(ora: number, prima?: number, alContrario = false): {
  testo: string;
  buona?: boolean;
} {
  if (prima == null || prima === 0) return { testo: "" };
  const v = ((ora - prima) / prima) * 100;
  if (Math.abs(v) < 0.5) return { testo: "=" };
  const su = v > 0;
  return {
    testo: `${su ? "+" : "−"}${dec(Math.abs(v), 0)}%`,
    // la posizione migliora quando SCENDE
    buona: alContrario ? !su : su,
  };
}

export default function RisultatiGooglePage() {
  return (
    <Suspense fallback={null}>
      <PaginaGoogle />
    </Suspense>
  );
}

function PaginaGoogle() {
  const searchParams = useSearchParams();
  const vista: Vista = searchParams.get("vista") === "ads" ? "ads" : "search-console";
  const V = VISTE[vista];

  const aziende = useContatti();
  const conRisorsa = useMemo(
    () => aziende.filter((a) => (vista === "ads" ? a.googleAdsCliente : a.googleScSito)),
    [aziende, vista],
  );
  const mesi = useMemo(mesiScelta, []);
  const [aziendaId, setAziendaId] = useState("");
  const [mese, setMese] = useState(mesi[1]?.valore ?? mesi[0].valore); // il mese scorso
  const manuale = aziendaId === "manuale";
  const [risorse, setRisorse] = useState<Risorsa[] | null>(null);
  const [risorsaMan, setRisorsaMan] = useState("");

  const [lavora, setLavora] = useState(false);
  const [errore, setErrore] = useState("");
  const [dati, setDati] = useState<Dati | null>(null);
  const [pdfLavora, setPdfLavora] = useState(false);

  // cambio vista ⇒ si riparte puliti
  useEffect(() => {
    setDati(null);
    setErrore("");
    setAziendaId("");
    setRisorsaMan("");
    setRisorse(null);
  }, [vista]);

  // la scelta a mano: l'elenco di quello che vede l'account centrale
  useEffect(() => {
    if (!manuale || risorse) return;
    let vivo = true;
    (async () => {
      try {
        const r = await fetch("/api/google/servizi");
        const j = await r.json();
        if (vivo && j.ok && j.collegato)
          setRisorse((vista === "ads" ? j.ads : j.searchConsole)?.risorse ?? []);
      } catch {
        // l'errore lo dirà «Leggi i risultati»
      }
    })();
    return () => {
      vivo = false;
    };
  }, [manuale, risorse, vista]);

  const azienda = conRisorsa.find((a) => a.id === aziendaId);
  const risorsaScelta = manuale
    ? risorsaMan
    : vista === "ads"
      ? azienda?.googleAdsCliente
      : azienda?.googleScSito;
  const nomeCliente = manuale
    ? (risorse?.find((r) => r.id === risorsaMan)?.nome ?? "Risorsa scelta a mano")
    : (azienda?.azienda ?? azienda?.nome ?? "");
  const testoMese = mesi.find((m) => m.valore === mese)?.testo ?? mese;

  const leggi = async () => {
    if (!risorsaScelta) {
      setErrore(manuale ? `Scegli ${V.risorsa.toLowerCase()}.` : "Scegli il cliente (o la risorsa a mano).");
      return;
    }
    setErrore("");
    setDati(null);
    setLavora(true);
    try {
      const { dal, al } = periodoDi(mese);
      const r = await fetch("/api/google/risultati", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          vista === "ads"
            ? { adsCliente: risorsaScelta, dal, al }
            : { sito: risorsaScelta, dal, al },
        ),
      });
      const j = await r.json();
      if (!j.ok) {
        setErrore(j.errore ?? "Google non risponde.");
        return;
      }
      setDati(j);
    } catch {
      setErrore("Il server non risponde: riprova.");
    } finally {
      setLavora(false);
    }
  };

  const sc = dati?.searchConsole;
  const ads = dati?.ads;
  const soldi = (n: number) =>
    n.toLocaleString("it-IT", { style: "currency", currency: ads?.valuta ?? "EUR" });
  const totAds = useMemo(() => {
    const c = ads?.campagne ?? [];
    const impressioni = c.reduce((t, r) => t + r.impressioni, 0);
    const click = c.reduce((t, r) => t + r.click, 0);
    const spesa = c.reduce((t, r) => t + r.spesa, 0);
    const conversioni = c.reduce((t, r) => t + r.conversioni, 0);
    return {
      impressioni,
      click,
      spesa,
      conversioni,
      ctr: impressioni > 0 ? (click / impressioni) * 100 : 0,
      cpc: click > 0 ? spesa / click : 0,
    };
  }, [ads]);

  // ── le sezioni del PDF: le stesse cose che si vedono a video ───────────
  const sezioniPdf = (): SezionePdf[] => {
    const out: SezionePdf[] = [];
    if (vista === "search-console" && sc) {
      const p = sc.precedente;
      const conV = (ora: string, v: { testo: string }) => (v.testo ? `${ora}  (${v.testo})` : ora);
      out.push({
        tipo: "voci",
        titolo: "Il sito su Google",
        voci: [
          ["Click dalle ricerche", conV(num(sc.totali.click), variazione(sc.totali.click, p?.click))],
          ["Impressioni (volte in cui è comparso)", conV(num(sc.totali.impressioni), variazione(sc.totali.impressioni, p?.impressioni))],
          ["CTR (click su impressioni)", conV(dec(sc.totali.ctr, 2) + "%", variazione(sc.totali.ctr, p?.ctr))],
          ["Posizione media", conV(dec(sc.totali.posizione), variazione(sc.totali.posizione, p?.posizione, true))],
        ],
      });
      const colonne = [
        { nome: "", larghezza: 0 },
        { nome: "Click", larghezza: 45, destra: true },
        { nome: "Impressioni", larghezza: 60, destra: true },
        { nome: "CTR", larghezza: 45, destra: true },
        { nome: "Posizione", larghezza: 50, destra: true },
      ];
      const righe = (rr: RigaSC[]) =>
        rr.map((r) => [r.chiave, num(r.click), num(r.impressioni), dec(r.ctr, 2) + "%", dec(r.posizione)]);
      out.push({
        tipo: "tabella",
        titolo: "Le ricerche che portano più click",
        colonne: [{ ...colonne[0], nome: "Ricerca" }, ...colonne.slice(1)],
        righe: righe(sc.ricerche),
        vuota: "Nessuna ricerca con click nel periodo.",
      });
      out.push({
        tipo: "tabella",
        titolo: "Le pagine che portano più click",
        colonne: [{ ...colonne[0], nome: "Pagina" }, ...colonne.slice(1)],
        righe: righe(sc.pagine),
        vuota: "Nessuna pagina con click nel periodo.",
      });
    }
    if (vista === "ads" && ads) {
      out.push({
        tipo: "tabella",
        titolo: "Campagne Google Ads",
        colonne: [
          { nome: "Campagna", larghezza: 0 },
          { nome: "Impressioni", larghezza: 55, destra: true },
          { nome: "Click", larghezza: 40, destra: true },
          { nome: "Spesa", larghezza: 55, destra: true },
          { nome: "Conv.", larghezza: 35, destra: true },
          { nome: "CTR", larghezza: 38, destra: true },
          { nome: "CPC", larghezza: 45, destra: true },
        ],
        righe: ads.campagne.map((r) => [
          r.campagna,
          num(r.impressioni),
          num(r.click),
          soldi(r.spesa),
          dec(r.conversioni, 0),
          dec(r.ctr, 2) + "%",
          soldi(r.cpc),
        ]),
        totale: [
          "TOTALE",
          num(totAds.impressioni),
          num(totAds.click),
          soldi(totAds.spesa),
          dec(totAds.conversioni, 0),
          dec(totAds.ctr, 2) + "%",
          soldi(totAds.cpc),
        ],
        vuota: "Nessuna campagna attiva nel periodo.",
      });
    }
    return out;
  };

  const scaricaPdf = async () => {
    if (!dati) return;
    setPdfLavora(true);
    try {
      const r = await fetch("/api/google/report-pdf", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          cliente: nomeCliente || "Cliente",
          periodoTxt: testoMese,
          generatoTxt: new Date().toLocaleString("it-IT", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
          sottotitolo: `Report Google (${V.titolo})`,
          sezioni: sezioniPdf(),
          avvisi: dati.avvisi,
        }),
      });
      if (!r.ok) {
        setErrore("Il PDF non è uscito: riprova.");
        return;
      }
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `Report Google ${V.titolo} - ${nomeCliente} - ${testoMese}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setPdfLavora(false);
    }
  };

  const tile = (etichetta: string, valore: string, v?: { testo: string; buona?: boolean }) => (
    <div key={etichetta} className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-center">
      <div className="text-xl font-semibold tabular-nums text-slate-900">{valore}</div>
      <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{etichetta}</div>
      {v?.testo && (
        <div
          className={
            v.testo === "="
              ? "text-[11px] text-slate-400"
              : v.buona
                ? "text-[11px] font-medium text-emerald-600"
                : "text-[11px] font-medium text-red-600"
          }
          title="Rispetto al periodo prima, di pari lunghezza"
        >
          {v.testo} sul mese prima
        </div>
      )}
    </div>
  );

  const tabellaSC = (titolo: string, colonna: string, righe: RigaSC[]) => (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <h2 className="mb-2 text-sm font-semibold text-slate-800">
        {titolo} — {testoMese}
      </h2>
      {righe.length === 0 ? (
        <p className="text-sm text-slate-400">Nessun dato nel periodo.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50 text-left text-xs text-slate-500">
                <th className="px-2 py-2 font-medium">{colonna}</th>
                <th className="px-2 py-2 text-right font-medium">Click</th>
                <th className="px-2 py-2 text-right font-medium">Impressioni</th>
                <th className="px-2 py-2 text-right font-medium">CTR</th>
                <th className="px-2 py-2 text-right font-medium">Posizione</th>
              </tr>
            </thead>
            <tbody>
              {righe.map((r) => (
                <tr key={r.chiave} className="border-b border-slate-50">
                  <td className="max-w-[28rem] truncate px-2 py-1.5" title={r.chiave}>
                    {r.chiave}
                  </td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{num(r.click)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{num(r.impressioni)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{dec(r.ctr, 2)}%</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{dec(r.posizione)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <Search className="h-6 w-6" /> Risultati Google
            <span className="text-slate-400">— {V.titolo}</span>
          </h1>
          <p className="text-sm text-slate-500">
            {V.sotto} Scegli cliente e mese, poi «Leggi i risultati».
          </p>
        </div>
        <Link
          href="/report"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" /> Torna ai report
        </Link>
      </div>

      {/* ── la scelta: cliente, mese, via ─────────────────────────────── */}
      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-4">
        <label className="block min-w-[14rem]">
          <span className="mb-1 block text-xs font-medium text-slate-500">Cliente</span>
          <select
            value={aziendaId}
            onChange={(e) => {
              setAziendaId(e.target.value);
              setDati(null);
            }}
            className="input"
          >
            <option value="">— scegli —</option>
            {conRisorsa.map((a) => (
              <option key={a.id} value={a.id}>
                {a.azienda || a.nome}
              </option>
            ))}
            <option value="manuale">— scelgo a mano —</option>
          </select>
        </label>
        {manuale && (
          <label className="block min-w-[14rem]">
            <span className="mb-1 block text-xs font-medium text-slate-500">{V.risorsa}</span>
            <select
              value={risorsaMan}
              onChange={(e) => setRisorsaMan(e.target.value)}
              className="input"
            >
              <option value="">{risorse ? "— scegli —" : "Leggo da Google…"}</option>
              {(risorse ?? []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nome}
                  {r.dettaglio ? ` · ${r.dettaglio}` : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">Mese</span>
          <select value={mese} onChange={(e) => setMese(e.target.value)} className="input">
            {mesi.map((m) => (
              <option key={m.valore} value={m.valore}>
                {m.testo}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={leggi}
          disabled={lavora}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
        >
          <Search className="h-4 w-4" />
          {lavora ? "Leggo da Google…" : "Leggi i risultati"}
        </button>
        {dati && (
          <button
            type="button"
            onClick={scaricaPdf}
            disabled={pdfLavora}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" />
            {pdfLavora ? "Preparo…" : "Scarica PDF"}
          </button>
        )}
        {errore && <p className="w-full text-sm font-medium text-red-600">{errore}</p>}
        {conRisorsa.length === 0 && (
          <p className="w-full text-xs text-slate-400">
            Nessuna azienda ha ancora {vista === "ads" ? "un account Google Ads" : "un sito Search Console"}{" "}
            agganciato: si fa dalla scheda azienda (riquadro «Report automatici», canale Google) —
            oppure «scelgo a mano» qui sopra.
          </p>
        )}
      </div>

      {/* ── Search Console ───────────────────────────────────────────── */}
      {vista === "search-console" && sc && (
        <>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-2 text-sm font-semibold text-slate-800">Il sito su Google — {testoMese}</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {tile("Click", num(sc.totali.click), variazione(sc.totali.click, sc.precedente?.click))}
              {tile("Impressioni", num(sc.totali.impressioni), variazione(sc.totali.impressioni, sc.precedente?.impressioni))}
              {tile("CTR", dec(sc.totali.ctr, 2) + "%", variazione(sc.totali.ctr, sc.precedente?.ctr))}
              {tile("Posizione media", dec(sc.totali.posizione), variazione(sc.totali.posizione, sc.precedente?.posizione, true))}
            </div>
          </div>
          {tabellaSC("Le ricerche che portano più click", "Ricerca", sc.ricerche)}
          {tabellaSC("Le pagine che portano più click", "Pagina", sc.pagine)}
        </>
      )}

      {/* ── Google Ads ───────────────────────────────────────────────── */}
      {vista === "ads" && ads && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-800">Campagne Google Ads — {testoMese}</h2>
          {ads.campagne.length === 0 ? (
            <p className="text-sm text-slate-400">Nessuna campagna attiva nel periodo.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-left text-xs text-slate-500">
                    <th className="px-2 py-2 font-medium">Campagna</th>
                    <th className="px-2 py-2 text-right font-medium">Impressioni</th>
                    <th className="px-2 py-2 text-right font-medium">Click</th>
                    <th className="px-2 py-2 text-right font-medium">Spesa</th>
                    <th className="px-2 py-2 text-right font-medium">Conversioni</th>
                    <th className="px-2 py-2 text-right font-medium">CTR</th>
                    <th className="px-2 py-2 text-right font-medium">CPC</th>
                  </tr>
                </thead>
                <tbody>
                  {ads.campagne.map((r, i) => (
                    <tr key={i} className="border-b border-slate-50">
                      <td className="px-2 py-1.5">{r.campagna}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{num(r.impressioni)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{num(r.click)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{soldi(r.spesa)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{dec(r.conversioni, 0)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{dec(r.ctr, 2)}%</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{soldi(r.cpc)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className="px-2 py-1.5">Totale</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{num(totAds.impressioni)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{num(totAds.click)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{soldi(totAds.spesa)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{dec(totAds.conversioni, 0)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{dec(totAds.ctr, 2)}%</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{soldi(totAds.cpc)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {dati?.avvisi && dati.avvisi.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {dati.avvisi.map((a) => (
            <p key={a}>⚠️ {a}</p>
          ))}
        </div>
      )}

      {dati && (
        <p className="text-[11px] text-slate-400">
          Dati letti in automatico da Google con l&apos;account centrale.
          {vista === "search-console" &&
            " Search Console consolida i numeri con 2-3 giorni di ritardo: il mese in corso è ancora parziale."}{" "}
          Il PDF fotografa quello che vedi qui sopra.
        </p>
      )}
    </div>
  );
}
