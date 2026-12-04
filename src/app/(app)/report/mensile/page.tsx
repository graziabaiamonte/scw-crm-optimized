"use client";

// 📄 REPORT › MARKETING › «REPORT MENSILE DEL CLIENTE» (28/11/2026)
// Il quadro dei report del mese (chi è da fare, in preparazione, da
// approvare, approvato) e la scheda dove l'operativo lo prepara: attività
// proposte + altre attività a mano, numeri (dai collegamenti o a mano),
// trend sul mese prima, consiglio degli esperti. Poi «Manda alla
// Proprietà»; la Proprietà approva e il PDF va in SharePoint.
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { useChiSei } from "@/lib/team-store";
import { useContatti, type Contatto } from "@/lib/contatti-store";
import { useLavori, piuMesi, chiaveMese } from "@/lib/lavori-store";
import {
  MODELLI_CANALE,
  STATO_REPORT_LABEL,
  aggiornaDatiReport,
  calcolaTrend,
  canaleDaModello,
  canaliRisultati,
  creaReport,
  emissioneDi,
  idReport,
  mandaInApprovazione,
  meseReport,
  nomeFileReport,
  propostaReport,
  riapriReport,
  rimandaIndietro,
  segnaApprovato,
  testoNumero,
  useReportMensili,
  useTestiReport,
  type CanaleReport,
  type DatiReport,
  type MetricaReport,
  type ReportMensile,
  type TipoCanale,
  pctCrescita,
  previstoSim,
  propostaCrescita,
  riepilogoDelMese,
  segnoTrend,
  titoloTrendDa,
  TITOLO_RIEPILOGO,
  serieStoriche,
  type CrescitaReport,
} from "@/lib/report-mensili-store";
import { useSituazioni } from "@/lib/situazioni-store";
import { usePiani } from "@/lib/piani-store";
import { cancellaBozza, impostaGuardiaUscita, leggiBozza, scriviBozza } from "@/lib/uscita-protetta";

export default function Pagina() {
  return (
    <Suspense fallback={null}>
      <ReportMensilePagina />
    </Suspense>
  );
}

const nomeAzienda = (a?: Contatto) => a?.azienda || a?.nome || "Cliente";

function ReportMensilePagina() {
  const sp = useSearchParams();
  const aziendaId = sp.get("azienda");
  const mese = sp.get("mese") ?? piuMesi(chiaveMese(new Date()), -1);
  return aziendaId ? <Scheda aziendaId={aziendaId} mese={mese} /> : <Quadro mese={mese} />;
}

// ── IL QUADRO DEL MESE ──────────────────────────────────────────────────
function Quadro({ mese }: { mese: string }) {
  const router = useRouter();
  const { role } = useRole();
  const chiSei = useChiSei();
  const isAdmin = role === "admin";
  const lavori = useLavori();
  const aziende = useContatti();
  const reports = useReportMensili();
  const [soloMiei, setSoloMiei] = useState(!isAdmin);

  // i clienti col promemoria «report del mese» di quel mese + chi ha già un report
  const righe = useMemo(() => {
    const m = new Map<string, { aziendaId: string; nome: string; miei: boolean; report?: ReportMensile }>();
    for (const l of lavori) {
      if (l.servizioCodice !== "REPORT" || l.mese !== mese || !l.clienteId) continue;
      const a = aziende.find((x) => x.id === l.clienteId);
      const miei = !!chiSei && (l.assegnatiA ?? []).includes(chiSei.id);
      const prima = m.get(l.clienteId);
      m.set(l.clienteId, {
        aziendaId: l.clienteId,
        nome: a ? nomeAzienda(a) : l.cliente || "Cliente",
        miei: miei || !!prima?.miei,
      });
    }
    for (const r of reports) {
      if (r.mese !== mese) continue;
      const prima = m.get(r.aziendaId);
      m.set(r.aziendaId, {
        aziendaId: r.aziendaId,
        nome: prima?.nome ?? r.aziendaNome ?? "Cliente",
        miei: prima?.miei ?? r.creatoDaId === chiSei?.id,
        report: r,
      });
    }
    return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome));
  }, [lavori, aziende, reports, mese, chiSei]);

  const visibili = righe.filter((r) => !soloMiei || r.miei || r.report?.stato === "da_approvare");
  const mesi = Array.from({ length: 13 }, (_, i) => piuMesi(chiaveMese(new Date()), -i));
  const conta = (s?: string) => righe.filter((r) => (r.report?.stato ?? "da_fare") === s).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/report" className="text-xs text-slate-500 hover:underline">
            ← Report
          </Link>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <FileText className="h-5 w-5 text-red-600" /> Report mensile del cliente
          </h1>
          <p className="text-sm text-slate-500">
            Il report da mandare al cliente entro il 5 del mese dopo, con la grafica di sempre.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={mese}
            onChange={(e) => router.push(`/report/mensile?mese=${e.target.value}`)}
            className="input py-1.5 text-sm"
          >
            {mesi.map((m) => (
              <option key={m} value={m}>
                Dati di {meseReport(m).toLowerCase()}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-sm text-slate-600">
            <input type="checkbox" checked={soloMiei} onChange={(e) => setSoloMiei(e.target.checked)} />
            Solo i miei
          </label>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        <Pastiglia testo={`${conta("da_fare")} da fare`} colore="slate" />
        <Pastiglia testo={`${conta("bozza")} in preparazione`} colore="amber" />
        <Pastiglia testo={`${conta("da_approvare")} da approvare`} colore="violet" />
        <Pastiglia testo={`${conta("approvato")} approvati`} colore="emerald" />
      </div>

      {visibili.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          Nessun report per {meseReport(mese).toLowerCase()}
          {soloMiei ? " assegnato a te: togli «Solo i miei» per vederli tutti." : "."}
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
          {visibili.map((r) => {
            const stato = r.report?.stato;
            return (
              <button
                key={r.aziendaId}
                type="button"
                onClick={() => router.push(`/report/mensile?azienda=${r.aziendaId}&mese=${mese}`)}
                className="flex w-full items-center gap-3 border-b border-slate-100 px-3 py-2 text-left text-sm last:border-0 hover:bg-slate-50"
              >
                <span className="min-w-0 flex-1 truncate font-medium">{r.nome}</span>
                {r.report?.pdfUrl && <span className="text-xs text-emerald-700">PDF in SharePoint</span>}
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-medium",
                    !stato && "bg-slate-100 text-slate-600",
                    stato === "bozza" && "bg-amber-100 text-amber-800",
                    stato === "da_approvare" && "bg-violet-100 text-violet-800",
                    stato === "approvato" && "bg-emerald-100 text-emerald-800",
                  )}
                >
                  {stato ? STATO_REPORT_LABEL[stato] : "Da fare"}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Pastiglia({ testo, colore }: { testo: string; colore: "slate" | "amber" | "violet" | "emerald" }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 font-medium",
        colore === "slate" && "bg-slate-100 text-slate-700",
        colore === "amber" && "bg-amber-100 text-amber-800",
        colore === "violet" && "bg-violet-100 text-violet-800",
        colore === "emerald" && "bg-emerald-100 text-emerald-800",
      )}
    >
      {testo}
    </span>
  );
}

// ── I NUMERI DAI COLLEGAMENTI ───────────────────────────────────────────
type RispostaNumeri = {
  ok: boolean;
  errore?: string;
  social?: {
    facebook?: Record<string, number | undefined>;
    instagram?: Record<string, number | undefined> | null;
  };
  campagne?: { campagna: string; impression: number; click: number; copertura: number; spesa: number; ctr: number; cpc: number }[];
  sito?: { click: number; impressioni: number; ctr: number; posizione: number };
  ads?: { valuta: string; campagne: { impressioni: number; click: number; spesa: number; conversioni: number }[] };
  avvisi?: string[];
};

const euro = (n: number) => `€ ${testoNumero(n, 2)}`;

/** Mette i numeri arrivati nei canali (sovrascrive solo quelli che arrivano). */
function riempiNumeri(d: DatiReport, r: RispostaNumeri, mese: string): DatiReport {
  const imposta = (c: CanaleReport, valori: Record<string, string | undefined>): CanaleReport => ({
    ...c,
    fonte: "meta",
    inEvidenza:
      c.inEvidenza && valori[c.inEvidenza.id] !== undefined ? { ...c.inEvidenza, valore: valori[c.inEvidenza.id]! } : c.inEvidenza,
    metriche: c.metriche.map((m) => (valori[m.id] !== undefined ? { ...m, valore: valori[m.id]! } : m)),
  });
  const num = (v?: number) => (v == null ? undefined : testoNumero(v));
  const pct = (v?: number) => (v == null ? undefined : `${testoNumero(v, 1)}%`);
  let canali = d.canali.map((c) => {
    if (c.tipo === "instagram" && r.social?.instagram) {
      const s = r.social.instagram;
      const out = imposta(c, {
        follower: num(s.follower), visualizzazioni: num(s.visualizzazioni), copertura: num(s.copertura),
        interazioni: num(s.interazioni), visite: num(s.visite), nuovi: num(s.nuovi),
      });
      return { ...out, uomini: pct(s.uomini) ?? out.uomini, donne: pct(s.donne) ?? out.donne };
    }
    if (c.tipo === "facebook" && r.social?.facebook) {
      const s = r.social.facebook;
      return imposta(c, {
        follower: num(s.follower), visualizzazioni: num(s.visualizzazioni), copertura: num(s.copertura),
        interazioni: num(s.interazioni), visite: num(s.visite), nuovi: num(s.nuovi),
      });
    }
    if (c.tipo === "sito" && r.sito) {
      return {
        ...imposta(c, {
          click: num(r.sito.click), impressioni: num(r.sito.impressioni),
          ctr: `${testoNumero(r.sito.ctr * (r.sito.ctr <= 1 ? 100 : 1), 2)}%`,
          posizione: testoNumero(r.sito.posizione, 1),
        }),
        fonte: "google" as const,
      };
    }
    if (c.tipo === "googleads" && r.ads) {
      // nessuna campagna nel mese: la pagina non va nel report (tutti zeri)
      if (!r.ads.campagne.length) return { ...c, incluso: false, fonte: "google" as const };
      const t = r.ads.campagne.reduce(
        (a, x) => ({ i: a.i + x.impressioni, c: a.c + x.click, s: a.s + x.spesa, v: a.v + x.conversioni }),
        { i: 0, c: 0, s: 0, v: 0 },
      );
      return {
        ...imposta(c, {
          impressioni: num(t.i), click: num(t.c), ctr: t.i ? `${testoNumero((t.c / t.i) * 100, 2)}%` : undefined,
          cpc: t.c ? euro(t.s / t.c) : undefined, conversioni: num(Math.round(t.v)), spesa: euro(t.s),
        }),
        fonte: "google" as const,
      };
    }
    return c;
  });
  // le campagne Meta: un canale per campagna (al posto di quelle vuote)
  if (r.campagne?.length) {
    const vuota = (c: CanaleReport) => c.tipo === "campagna" && c.metriche.every((m) => !m.valore.trim());
    canali = canali.filter((c) => !vuota(c));
    for (const k of r.campagne) {
      if (canali.some((c) => c.tipo === "campagna" && c.sottotitolo === k.campagna.toUpperCase())) continue;
      const base = canaleDaModello("campagna", mese, { sottotitolo: k.campagna.toUpperCase(), fonte: "meta" });
      canali.push({
        ...base,
        metriche: [
          ...base.metriche.map((m) =>
            m.id === "visualizzazioni" ? { ...m, valore: testoNumero(k.impression) }
            : m.id === "unici" ? { ...m, valore: testoNumero(k.copertura) }
            : m.id === "clic" ? { ...m, valore: testoNumero(k.click) }
            : m.id === "cpc" ? { ...m, valore: euro(k.cpc) }
            : m,
          ),
          { id: "spesa", nome: "Investimento", descrizione: "Il budget speso per la campagna nel periodo.", valore: euro(k.spesa) },
        ],
      });
    }
  }
  return { ...d, canali };
}

/** Ricalcola i riquadri verdi dal report del mese prima. */
function conTrend(d: DatiReport, prima?: ReportMensile): DatiReport {
  const trend = canaliRisultati(d).map((c) => {
    const pc = prima?.dati.canali.find((x) => x.tipo === c.tipo && x.incluso);
    return calcolaTrend(c, pc);
  });
  return { ...d, trend };
}

// ── LA SCHEDA DEL REPORT ────────────────────────────────────────────────
function Scheda({ aziendaId, mese }: { aziendaId: string; mese: string }) {
  const router = useRouter();
  const { role } = useRole();
  const isAdmin = role === "admin";
  const aziende = useContatti();
  const lavori = useLavori();
  const testi = useTestiReport();
  const reports = useReportMensili();
  const azienda = aziende.find((a) => a.id === aziendaId);
  const report = reports.find((r) => r.id === idReport(aziendaId, mese));
  const prima = reports.find((r) => r.id === idReport(aziendaId, piuMesi(mese, -1)));
  // il piano editoriale del cliente e i suoi lavori, per «Il mese in breve»
  const pianiCliente = usePiani().filter((p) => p.clienteId === aziendaId);
  const lavoriCliente = lavori.filter((l) => l.clienteId === aziendaId);
  const rifaiRiepilogo = () => riepilogoDelMese(mese, lavoriCliente, pianiCliente);
  // lo storico per i grafici del PDF: Situazione del cliente + report già fatti
  const situazioneCliente = useSituazioni().find((s) => s.aziendaId === aziendaId);
  const serieDelReport = (d: DatiReport) =>
    serieStoriche(d, mese, reports.filter((r) => r.aziendaId === aziendaId), situazioneCliente?.dati);
  const [bozza, setBozza] = useState<DatiReport | null>(null);
  const [lavoro, setLavoro] = useState<string | null>(null);
  const [avvisi, setAvvisi] = useState<string[]>([]);
  const [errore, setErrore] = useState<string | null>(null);
  const [nota, setNota] = useState("");
  const [salvato, setSalvato] = useState(false);

  const dati = bozza ?? report?.dati;
  const modificato = !!bozza;
  const bloccato = report?.stato === "approvato" || (report?.stato === "da_approvare" && !isAdmin);
  const set = (patch: Partial<DatiReport>) => {
    if (!dati || bloccato) return;
    setBozza({ ...dati, ...patch });
    setSalvato(false);
  };
  const salva = () => {
    if (!report || !bozza) return;
    aggiornaDatiReport(report.id, bozza);
    cancellaBozza(report.id);
    setBozza(null);
    setRipresa(null);
    setSalvato(true);
    window.setTimeout(() => setSalvato(false), 2500);
  };
  const scarta = () => {
    if (report) cancellaBozza(report.id);
    setBozza(null);
    setRipresa(null);
  };

  // ── LA BOZZA TENUTA NEL BROWSER (04/12/2026, numeri Brevo persi) ──────
  // Ogni modifica resta nel browser anche se si cambia pagina o si chiude;
  // riaprendo il report la bozza ricompare con «Hai modifiche non salvate».
  const [ripresa, setRipresa] = useState<{ quando: string; cambiatoDopo: boolean } | null>(null);
  // la bozza salvata si riprende la prima volta che il report c'è
  // (stato aggiornato durante il render: il modo previsto da React)
  const [bozzaCaricata, setBozzaCaricata] = useState<string | null>(null);
  if (report && bozzaCaricata !== report.id) {
    setBozzaCaricata(report.id);
    const salvata = leggiBozza<DatiReport>(report.id);
    if (salvata && JSON.stringify(salvata.dati) !== JSON.stringify(report.dati)) {
      setBozza(salvata.dati);
      setRipresa({
        quando: salvata.quando,
        // qualcuno ha salvato il report dopo che la bozza è stata scritta
        cambiatoDopo: !!salvata.base && !!report.aggiornatoAt && salvata.base !== report.aggiornatoAt,
      });
    }
  }
  useEffect(() => {
    if (!report || bozzaCaricata !== report.id) return;
    if (bozza) scriviBozza(report.id, bozza, report.aggiornatoAt);
  }, [bozza, report, bozzaCaricata]);

  // ── PRIMA DI USCIRE CON MODIFICHE NON SALVATE ────────────────────────
  // Link del menu, «Torna ai report», «Esci»: si chiede «Salva ed esci /
  // Esci senza salvare / Resta». Chiudere la scheda o ricaricare: l'avviso
  // del browser (e la bozza resta comunque da parte).
  const [uscita, setUscita] = useState<null | (() => void)>(null);
  const sporco = !!bozza && !bloccato;
  const chiediPrima = (procedi: () => void) => {
    if (sporco) setUscita(() => procedi);
    else procedi();
  };
  useEffect(() => {
    if (!sporco) return;
    impostaGuardiaUscita((procedi) => {
      setUscita(() => procedi);
      return true;
    });
    const prima = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const clic = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (!/^https?:$/.test(url.protocol) || url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      e.preventDefault();
      e.stopPropagation();
      setUscita(() => () => router.push(url.pathname + url.search + url.hash));
    };
    window.addEventListener("beforeunload", prima);
    document.addEventListener("click", clic, true);
    return () => {
      impostaGuardiaUscita(null);
      window.removeEventListener("beforeunload", prima);
      document.removeEventListener("click", clic, true);
    };
  }, [sporco, router]);

  const risorse = {
    paginaId: azienda?.metaPaginaId,
    adAccount: azienda?.metaAdAccount,
    sito: azienda?.googleScSito,
    adsCliente: azienda?.googleAdsCliente,
  };

  const chiediNumeri = async (d: DatiReport): Promise<DatiReport> => {
    if (!risorse.paginaId && !risorse.adAccount && !risorse.sito && !risorse.adsCliente) {
      setAvvisi(["Questo cliente non ha pagine, account o sito collegati: i numeri vanno scritti a mano (si collegano dalla scheda azienda, riquadro «Report automatici»)."]);
      return d;
    }
    const r = (await fetch("/api/report-mensile/numeri", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mese, ...risorse }),
    })
      .then((x) => x.json())
      .catch(() => ({ ok: false, errore: "Il server del CRM non risponde." }))) as RispostaNumeri;
    if (!r.ok) {
      setAvvisi([r.errore ?? "I numeri non sono arrivati."]);
      return d;
    }
    setAvvisi(r.avvisi ?? []);
    return conTrend(riempiNumeri(d, r, mese), prima);
  };

  const prepara = async () => {
    if (!azienda) return;
    setLavoro("Preparo la proposta e leggo i numeri…");
    setErrore(null);
    const base = propostaReport({
      mese,
      intestazione: nomeAzienda(azienda),
      emissione: emissioneDi(mese),
      lavori: lavoriCliente,
      piani: pianiCliente,
      testi,
      risorse: {
        metaPagina: !!azienda.metaPaginaId,
        instagram: azienda.metaPaginaId ? !!azienda.metaInstagram : undefined,
        metaAds: !!azienda.metaAdAccount,
        sito: !!azienda.googleScSito,
        googleAds: !!azienda.googleAdsCliente,
      },
    });
    // dal mese prima: il consiglio no (cambia ogni mese), i canali aggiunti a mano sì
    const conPrima = prima
      ? {
          ...base,
          canali: [
            ...base.canali,
            ...prima.dati.canali
              .filter((c) => c.tipo !== "campagna" && !base.canali.some((b) => b.tipo === c.tipo))
              .map((c) => ({
                ...c,
                periodo: meseReport(mese),
                inEvidenza: c.inEvidenza ? { ...c.inEvidenza, valore: "" } : undefined,
                metriche: c.metriche.map((m) => ({ ...m, valore: "" })),
                newsletter: undefined,
              })),
          ],
        }
      : base;
    const pieno = await chiediNumeri(conPrima);
    creaReport({ aziendaId, aziendaNome: nomeAzienda(azienda), mese, dati: pieno });
    setLavoro(null);
  };

  const aggiornaNumeri = async () => {
    if (!dati) return;
    setLavoro("Leggo i numeri dai collegamenti…");
    const d = await chiediNumeri(dati);
    setBozza(d);
    setLavoro(null);
  };

  const scaricaPdf = async (bozzaPdf: boolean) => {
    if (!report || !dati) return;
    setLavoro("Preparo il PDF…");
    try {
      const { generaReportMensilePdf } = await import("@/lib/report-mensile-pdf");
      const byte = await generaReportMensilePdf({ ...report, dati }, { bozza: bozzaPdf, serie: serieDelReport(dati) });
      const url = URL.createObjectURL(new Blob([byte as BlobPart], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = nomeFileReport({ dati });
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setErrore(`Il PDF non si è fatto: ${(e as Error).message}`);
    }
    setLavoro(null);
  };

  const manda = () => {
    if (!report) return;
    if (bozza) salva();
    mandaInApprovazione(report.id);
  };

  const approva = async () => {
    if (!report || !dati) return;
    if (!azienda?.cartellaSpId) {
      setErrore("Il cliente non ha la cartella SharePoint collegata (scheda azienda): collegala e riprova.");
      return;
    }
    if (bozza) salva();
    setLavoro("Preparo il PDF e lo salvo in SharePoint…");
    setErrore(null);
    try {
      const { generaReportMensilePdf } = await import("@/lib/report-mensile-pdf");
      const byte = await generaReportMensilePdf({ ...report, dati }, { serie: serieDelReport(dati) });
      let bin = "";
      const passo = 0x8000;
      for (let i = 0; i < byte.length; i += passo) bin += String.fromCharCode(...byte.subarray(i, i + passo));
      const nome = nomeFileReport({ dati });
      const r = (await fetch("/api/report-mensile/deposita", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cartellaId: azienda.cartellaSpId, nome, pdf: btoa(bin) }),
      }).then((x) => x.json())) as { ok: boolean; url?: string; errore?: string };
      if (!r.ok) setErrore(r.errore ?? "Il salvataggio in SharePoint non è riuscito.");
      else segnaApprovato(report.id, { nome, url: r.url });
    } catch (e) {
      setErrore(`Non è riuscito: ${(e as Error).message}`);
    }
    setLavoro(null);
  };

  const indietro = (
    <button
      type="button"
      onClick={() => chiediPrima(() => router.push(`/report/mensile?mese=${mese}`))}
      className="inline-flex items-center gap-1 text-sm text-slate-600 hover:underline"
    >
      <ArrowLeft className="h-4 w-4" /> Torna ai report del mese
    </button>
  );

  if (!azienda)
    return (
      <div className="space-y-3">
        {indietro}
        <p className="text-sm text-slate-500">Cliente non trovato.</p>
      </div>
    );

  if (!report || !dati)
    return (
      <div className="space-y-4">
        {indietro}
        <h1 className="text-xl font-semibold">
          Report di {meseReport(mese).toLowerCase()} · {nomeAzienda(azienda)}
        </h1>
        <div className="max-w-2xl space-y-3 rounded-lg border border-slate-200 bg-white p-4 text-sm">
          <p>Il CRM prepara la prima versione da solo:</p>
          <ul className="list-disc space-y-1 pl-5 text-slate-600">
            <li>le <b>attività</b> dei servizi attivi a {meseReport(mese).toLowerCase()}, coi testi standard;</li>
            <li>i <b>numeri</b> che arrivano dai collegamenti (Facebook, Instagram, campagne Meta, sito, Google Ads);</li>
            <li>i <b>trend</b> sul mese prima, se c&apos;è il report del mese prima.</li>
          </ul>
          <p className="text-slate-600">Poi si corregge tutto, si aggiunge il resto a mano e si sceglie il consiglio.</p>
          <button
            type="button"
            onClick={prepara}
            disabled={!!lavoro}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 font-medium text-white hover:bg-red-700 disabled:opacity-50"
          >
            <FileText className="h-4 w-4" /> {lavoro ?? "Prepara il report"}
          </button>
          {avvisi.map((a) => (
            <p key={a} className="text-xs text-amber-700">{a}</p>
          ))}
        </div>
      </div>
    );

  return (
    <div className="space-y-4 pb-24">
      {indietro}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">
            Report di {meseReport(mese).toLowerCase()} · {nomeAzienda(azienda)}
          </h1>
          <p className="text-sm text-slate-500">
            {STATO_REPORT_LABEL[report.stato]}
            {report.inviatoDaNome && report.stato !== "bozza" && ` · mandato da ${report.inviatoDaNome}`}
            {report.approvatoDaNome && report.stato === "approvato" && ` · approvato da ${report.approvatoDaNome}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => scaricaPdf(report.stato !== "approvato")}
            disabled={!!lavoro}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> {report.stato === "approvato" ? "Scarica il PDF" : "Anteprima PDF"}
          </button>
          {!bloccato && (
            <button
              type="button"
              onClick={aggiornaNumeri}
              disabled={!!lavoro}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" /> Rileggi i numeri
            </button>
          )}
        </div>
      </div>

      {lavoro && <p className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700">{lavoro}</p>}
      {errore && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{errore}</p>}
      {avvisi.length > 0 && (
        <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <p className="font-medium">Alcuni numeri non sono arrivati: vanno scritti a mano.</p>
          {avvisi.map((a) => (
            <p key={a}>· {a}</p>
          ))}
        </div>
      )}
      {ripresa && bozza && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span className="mr-auto">
            <b>Hai modifiche non salvate</b> del{" "}
            {new Date(ripresa.quando).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}:
            le ho tenute da parte.
            {ripresa.cambiatoDopo && " Attenzione: dopo, qualcuno ha salvato questo report — salvando, le sue modifiche vengono sostituite."}
          </span>
          <button type="button" onClick={salva} className="rounded-lg bg-slate-900 px-3 py-1 text-sm font-medium text-white hover:bg-slate-800">
            Salvale adesso
          </button>
          <button type="button" onClick={scarta} className="rounded-lg border border-amber-400 bg-white px-3 py-1 text-sm hover:bg-amber-100">
            Scartale
          </button>
        </div>
      )}
      {dati.notaRevisione && report.stato === "bozza" && (
        <div className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-violet-900">
          <b>Da sistemare (nota della Proprietà):</b> {dati.notaRevisione}
        </div>
      )}
      {report.stato === "approvato" && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          <CheckCircle2 className="mr-1 inline h-4 w-4" /> Approvato e salvato in SharePoint come <b>{report.pdfNome}</b>
          {report.pdfUrl && (
            <>
              {" · "}
              <a href={report.pdfUrl} target="_blank" rel="noreferrer" className="underline">
                apri il file
              </a>
            </>
          )}
        </div>
      )}

      <Sezione titolo="Copertina e testata">
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etichetta="Nome del cliente sul report">
            <input value={dati.intestazione} disabled={bloccato} onChange={(e) => set({ intestazione: e.target.value })} className="input" />
          </Campo>
          <Campo etichetta="Data di emissione">
            <input type="date" value={dati.emissione} disabled={bloccato} onChange={(e) => set({ emissione: e.target.value })} className="input" />
          </Campo>
        </div>
      </Sezione>

      <SezioneAttivita dati={dati} set={set} bloccato={bloccato} rifaiRiepilogo={rifaiRiepilogo} />
      <SezioneCanali dati={dati} set={set} bloccato={bloccato} mese={mese} azienda={azienda} />
      <SezioneTrend dati={dati} set={set} bloccato={bloccato} prima={prima} />
      <SezioneCrescita dati={dati} set={set} bloccato={bloccato} mese={mese} aziendaId={aziendaId} />
      <SezioneConsiglio dati={dati} set={set} bloccato={bloccato} />

      {/* LA DOMANDA PRIMA DI USCIRE con modifiche non salvate */}
      {uscita && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-md space-y-3 rounded-xl bg-white p-5 shadow-xl">
            <h2 className="text-base font-semibold">Modifiche non salvate</h2>
            <p className="text-sm text-slate-600">
              Nel report di <b>{nomeAzienda(azienda)}</b> ci sono modifiche non ancora salvate. Vuoi salvarle prima di
              uscire?
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setUscita(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50"
              >
                Resta nel report
              </button>
              <button
                type="button"
                onClick={() => {
                  const procedi = uscita;
                  scarta();
                  setUscita(null);
                  procedi();
                }}
                className="rounded-lg border border-red-300 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50"
              >
                Esci senza salvare
              </button>
              <button
                type="button"
                onClick={() => {
                  const procedi = uscita;
                  salva();
                  setUscita(null);
                  procedi();
                }}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
              >
                Salva ed esci
              </button>
            </div>
          </div>
        </div>
      )}

      {/* la barra in fondo: salva e i passaggi di stato */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-2 backdrop-blur md:left-48">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-2">
          <span className="mr-auto text-xs text-slate-500">
            {salvato ? "Salvato." : modificato ? "Ci sono modifiche da salvare" : "Nessuna modifica in sospeso"}
          </span>
          {!bloccato && (
            <button
              type="button"
              onClick={salva}
              disabled={!modificato}
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-40"
            >
              Salva modifiche
            </button>
          )}
          {report.stato === "bozza" && numeriMancanti(dati).length > 0 && (
            <span className="text-xs font-medium text-amber-700">
              Mancano {numeriMancanti(dati).length} numeri: scrivili o togli quelli che non servono
            </span>
          )}
          {report.stato === "bozza" && (
            <button
              type="button"
              onClick={manda}
              disabled={numeriMancanti(dati).length > 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-700 disabled:opacity-40"
            >
              <Send className="h-4 w-4" /> Pronto: manda alla Proprietà
            </button>
          )}
          {report.stato === "da_approvare" && isAdmin && (
            <>
              <input
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder="Cosa sistemare (per rimandarlo indietro)"
                className="input w-64 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  if (bozza) salva();
                  rimandaIndietro(report.id, nota);
                  setNota("");
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
              >
                <Undo2 className="h-4 w-4" /> Rimanda indietro
              </button>
              <button
                type="button"
                onClick={approva}
                disabled={!!lavoro}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" /> Approva e salva in SharePoint
              </button>
            </>
          )}
          {report.stato === "da_approvare" && !isAdmin && (
            <span className="text-sm text-violet-700">In attesa dell&apos;OK della Proprietà</span>
          )}
          {report.stato === "approvato" && isAdmin && (
            <button
              type="button"
              onClick={() => riapriReport(report.id)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
            >
              Riapri per correggere
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── I PEZZI DELLA SCHEDA ────────────────────────────────────────────────
function Sezione({ titolo, children, destra }: { titolo: string; children: React.ReactNode; destra?: React.ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{titolo}</h2>
        {destra}
      </div>
      {children}
    </section>
  );
}

function Campo({ etichetta, children }: { etichetta: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-500">{etichetta}</span>
      {children}
    </label>
  );
}

type PropsSezione = { dati: DatiReport; set: (p: Partial<DatiReport>) => void; bloccato: boolean };

function SezioneAttivita({ dati, set, bloccato, rifaiRiepilogo }: PropsSezione & { rifaiRiepilogo: () => string }) {
  const aggiornaRiepilogo = () => {
    const testo = rifaiRiepilogo();
    const c = dati.attivita.find((a) => a.riepilogo);
    if (c) set({ attivita: dati.attivita.map((a) => (a.riepilogo ? { ...a, testo } : a)) });
    else set({ attivita: [{ id: crypto.randomUUID().slice(0, 8), titolo: TITOLO_RIEPILOGO, testo, riepilogo: true }, ...dati.attivita] });
  };
  const testi = useTestiReport().filter((t) => t.tipo === "attivita" && !t.ritirato);
  const mancanti = testi.filter((t) => !dati.attivita.some((a) => a.daTestoId === t.id));
  const cambia = (id: string, patch: { titolo?: string; testo?: string }) =>
    set({ attivita: dati.attivita.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  return (
    <Sezione
      titolo="Attività del mese"
      destra={
        !bloccato && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={aggiornaRiepilogo}
              title="Rilegge dal CRM piano editoriale, step completati e lavori chiusi del mese"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-sm hover:bg-slate-50"
            >
              <RefreshCw className="h-4 w-4" /> Aggiorna «Il mese in breve»
            </button>
            <select
              value=""
              onChange={(e) => {
                const t = testi.find((x) => x.id === e.target.value);
                if (!t) return;
                const altre = dati.attivita.filter((a) => a.altro);
                const normali = dati.attivita.filter((a) => !a.altro);
                set({
                  attivita: [
                    ...normali,
                    { id: crypto.randomUUID().slice(0, 8), titolo: t.titolo, testo: t.testo ?? "", daTestoId: t.id },
                    ...altre,
                  ],
                });
              }}
              className="input py-1 text-sm"
            >
              <option value="">+ Aggiungi un&apos;attività dalla libreria</option>
              {mancanti.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.titolo}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                set({ attivita: [...dati.attivita, { id: crypto.randomUUID().slice(0, 8), titolo: "NUOVA ATTIVITÀ", testo: "" }] })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-sm hover:bg-slate-50"
            >
              <Plus className="h-4 w-4" /> Attività scritta a mano
            </button>
          </div>
        )
      }
    >
      <p className="text-xs text-slate-500">
        Il CRM ha messo i servizi attivi nel mese coi testi standard: correggili come vuoi. Per mettere una parola in
        <b> grassetto</b> scrivila tra due asterischi: **così**.
      </p>
      <Campo etichetta="Frase d'apertura (facoltativa)">
        <textarea
          value={dati.introduzione ?? ""}
          disabled={bloccato}
          onChange={(e) => set({ introduzione: e.target.value })}
          rows={2}
          className="input text-sm"
        />
      </Campo>
      {dati.attivita.map((a) => (
        <div key={a.id} className={cn("space-y-2 rounded-lg border p-3", a.altro ? "border-amber-200 bg-amber-50/40" : "border-slate-200")}>
          <div className="flex items-center gap-2">
            <input
              value={a.titolo}
              disabled={bloccato}
              onChange={(e) => cambia(a.id, { titolo: e.target.value })}
              className="input flex-1 py-1 text-sm font-semibold uppercase"
            />
            {!bloccato && (
              <button
                type="button"
                title="Togli questa attività"
                onClick={() => set({ attivita: dati.attivita.filter((x) => x.id !== a.id) })}
                className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
          {a.altro && (
            <p className="text-xs text-amber-800">
              Qui il lavoro fuori dai servizi fissi: una tantum, interventi extra, novità del mese. Se resta vuoto non si stampa.
            </p>
          )}
          <textarea
            value={a.testo}
            disabled={bloccato}
            onChange={(e) => cambia(a.id, { testo: e.target.value })}
            rows={a.altro ? 4 : 5}
            className="input text-sm"
          />
        </div>
      ))}
    </Sezione>
  );
}

function SezioneCanali({ dati, set, bloccato, mese, azienda }: PropsSezione & { mese: string; azienda: Contatto }) {
  const mancanti = numeriMancanti(dati);
  const perCanale = new Map<string, { c: CanaleReport; n: number }>();
  for (const x of mancanti) {
    const v = perCanale.get(x.c.id) ?? { c: x.c, n: 0 };
    v.n++;
    perCanale.set(x.c.id, v);
  }
  const cambia = (id: string, patch: Partial<CanaleReport>) =>
    set({ canali: dati.canali.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  const tipi = Object.keys(MODELLI_CANALE) as TipoCanale[];
  return (
    <Sezione
      titolo="Numeri dei canali"
      destra={
        !bloccato && (
          <select
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              set({ canali: [...dati.canali, canaleDaModello(e.target.value as TipoCanale, mese)] });
            }}
            className="input py-1 text-sm"
          >
            <option value="">+ Aggiungi una pagina</option>
            {tipi.map((t) => (
              <option key={t} value={t}>
                {MODELLI_CANALE[t].nome}
              </option>
            ))}
          </select>
        )
      }
    >
      <p className="text-xs text-slate-500">
        Ogni riquadro è una pagina del report. I numeri arrivati dai collegamenti hanno l&apos;etichetta blu: si possono
        correggere. I numeri lasciati vuoti non si stampano.
      </p>
      {perCanale.size > 0 && (
        <div className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <p className="font-semibold">Questi numeri non sono arrivati da soli: vanno scritti a mano (le caselle gialle).</p>
          {[...perCanale.values()].map(({ c, n }) => (
            <p key={c.id} className="text-xs">
              · <b>{MODELLI_CANALE[c.tipo].nome}</b>: {n} {n === 1 ? "numero" : "numeri"} — {motivoManuale(c, azienda)}
            </p>
          ))}
          <p className="text-xs">
            Se un numero non serve, toglilo col cestino; se tutta la pagina non serve, togli la sua spunta.
          </p>
        </div>
      )}
      {dati.canali.length === 0 && <p className="text-sm text-slate-500">Nessuna pagina di numeri.</p>}
      {dati.canali.map((c) => (
        <div key={c.id} className={cn("space-y-2 rounded-lg border p-3", c.incluso ? "border-slate-200" : "border-dashed border-slate-300 opacity-60")}>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-sm font-semibold">
              <input type="checkbox" checked={c.incluso} disabled={bloccato} onChange={(e) => cambia(c.id, { incluso: e.target.checked })} />
              {MODELLI_CANALE[c.tipo].nome}
            </label>
            {c.fonte && c.fonte !== "manuale" && (
              <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-medium text-sky-800">
                da {c.fonte === "meta" ? "Meta" : "Google"}
              </span>
            )}
            <input
              value={c.sottotitolo}
              disabled={bloccato}
              onChange={(e) => cambia(c.id, { sottotitolo: e.target.value })}
              className="input w-48 py-1 text-xs"
              title="Titolo in rosso della pagina"
            />
            <input
              value={c.periodo}
              disabled={bloccato}
              onChange={(e) => cambia(c.id, { periodo: e.target.value })}
              className="input w-56 py-1 text-xs"
              title="Periodo"
            />
            {!bloccato && (
              <button
                type="button"
                title="Togli questa pagina"
                onClick={() => set({ canali: dati.canali.filter((x) => x.id !== c.id) })}
                className="ml-auto rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {c.inEvidenza && (
              <RigaMetrica
                m={c.inEvidenza}
                evidenza
                bloccato={bloccato}
                onChange={(m) => cambia(c.id, { inEvidenza: m })}
              />
            )}
            {c.metriche.map((m) => (
              <RigaMetrica
                key={m.id}
                m={m}
                bloccato={bloccato}
                onChange={(nm) => cambia(c.id, { metriche: c.metriche.map((x) => (x.id === m.id ? nm : x)) })}
                onTogli={() => cambia(c.id, { metriche: c.metriche.filter((x) => x.id !== m.id) })}
              />
            ))}
            {!bloccato && (
              <button
                type="button"
                onClick={() =>
                  cambia(c.id, {
                    metriche: [...c.metriche, { id: crypto.randomUUID().slice(0, 6), nome: "Nuovo numero", descrizione: "", valore: "" }],
                  })
                }
                className="rounded-lg border border-dashed border-slate-300 px-2 py-2 text-xs text-slate-500 hover:bg-slate-50"
              >
                + Aggiungi un numero
              </button>
            )}
          </div>
          {(c.tipo === "instagram" || c.tipo === "facebook") && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              Pubblico:
              <input value={c.uomini ?? ""} disabled={bloccato} onChange={(e) => cambia(c.id, { uomini: e.target.value })} placeholder="74,8%" className="input w-20 py-1 text-xs" />
              uomini
              <input value={c.donne ?? ""} disabled={bloccato} onChange={(e) => cambia(c.id, { donne: e.target.value })} placeholder="25,2%" className="input w-20 py-1 text-xs" />
              donne
            </div>
          )}
          {c.tipo === "brevo" && <Newsletter c={c} bloccato={bloccato} cambia={(p) => cambia(c.id, p)} />}
        </div>
      ))}
    </Sezione>
  );
}

function RigaMetrica({
  m,
  onChange,
  onTogli,
  bloccato,
  evidenza,
}: {
  m: MetricaReport;
  onChange: (m: MetricaReport) => void;
  onTogli?: () => void;
  bloccato: boolean;
  evidenza?: boolean;
}) {
  return (
    <div className={cn("rounded-lg border px-2 py-1.5", evidenza ? "border-red-200 bg-red-50/40" : "border-slate-200 bg-slate-50/50")}>
      <div className="flex items-center gap-1">
        <input
          value={m.nome}
          disabled={bloccato}
          onChange={(e) => onChange({ ...m, nome: e.target.value })}
          className="min-w-0 flex-1 bg-transparent text-xs font-medium text-slate-700 outline-none"
        />
        {onTogli && !bloccato && (
          <button type="button" onClick={onTogli} title="Togli" className="text-slate-300 hover:text-red-600">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      <input
        value={m.valore}
        disabled={bloccato}
        onChange={(e) => onChange({ ...m, valore: e.target.value })}
        placeholder="da scrivere"
        className={cn("input mt-1 py-1 text-sm font-semibold", !m.valore.trim() && !bloccato && "border-amber-400 bg-amber-50")}
      />
    </div>
  );
}

function Newsletter({ c, bloccato, cambia }: { c: CanaleReport; bloccato: boolean; cambia: (p: Partial<CanaleReport>) => void }) {
  const elenco = c.newsletter ?? [];
  const modello = (): MetricaReport[] => [
    { id: "consegnati", nome: "Consegnati", descrizione: "Numero di email effettivamente recapitate ai server di posta dei destinatari.", valore: "" },
    { id: "consegna", nome: "Tasso di consegna", descrizione: "Percentuale di email arrivate con successo.", valore: "" },
    { id: "aperture", nome: "Aperture", descrizione: "Numero di destinatari che hanno aperto l'email.", valore: "" },
    { id: "apertura", nome: "Tasso di apertura", descrizione: "Percentuale di destinatari che hanno effettivamente aperto la tua email.", valore: "" },
    { id: "click", nome: "Click", descrizione: "Numero di clic unici sui link nell'email.", valore: "" },
    { id: "disiscrizioni", nome: "Disiscrizioni", descrizione: "Persone che hanno deciso di cancellarsi dalla tua lista dopo aver ricevuto una tua email.", valore: "" },
  ];
  return (
    <div className="space-y-2 border-t border-slate-100 pt-2">
      <p className="text-xs font-medium text-slate-600">Le singole newsletter del mese (facoltative)</p>
      <div className="grid gap-2 md:grid-cols-3">
        {elenco.map((n) => (
          <div key={n.id} className="space-y-1 rounded-lg border border-slate-200 p-2">
            <div className="flex items-center gap-1">
              <input
                value={n.nome}
                disabled={bloccato}
                onChange={(e) => cambia({ newsletter: elenco.map((x) => (x.id === n.id ? { ...x, nome: e.target.value } : x)) })}
                className="input flex-1 py-1 text-xs font-semibold"
              />
              {!bloccato && (
                <button type="button" onClick={() => cambia({ newsletter: elenco.filter((x) => x.id !== n.id) })} className="text-slate-300 hover:text-red-600">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {n.metriche.map((m) => (
              <div key={m.id} className="flex items-center gap-1 text-xs">
                <span className="w-28 shrink-0 text-slate-600">{m.nome}</span>
                <input
                  value={m.valore}
                  disabled={bloccato}
                  onChange={(e) =>
                    cambia({
                      newsletter: elenco.map((x) =>
                        x.id === n.id ? { ...x, metriche: x.metriche.map((y) => (y.id === m.id ? { ...y, valore: e.target.value } : y)) } : x,
                      ),
                    })
                  }
                  className="input py-0.5 text-xs"
                />
              </div>
            ))}
          </div>
        ))}
      </div>
      {!bloccato && (
        <button
          type="button"
          onClick={() =>
            cambia({ newsletter: [...elenco, { id: crypto.randomUUID().slice(0, 6), nome: `Newsletter ${elenco.length + 1}`, metriche: modello() }] })
          }
          className="rounded-lg border border-dashed border-slate-300 px-2 py-1 text-xs text-slate-500 hover:bg-slate-50"
        >
          + Aggiungi una newsletter
        </button>
      )}
    </div>
  );
}

function SezioneTrend({ dati, set, bloccato, prima }: PropsSezione & { prima?: ReportMensile }) {
  const canali = canaliRisultati(dati);
  if (!canali.length) return null;
  const trovaTrend = (id: string) => dati.trend.find((t) => t.canaleId === id);
  const cambia = (id: string, patch: { titolo?: string; righe?: string[] }) => {
    const esiste = trovaTrend(id);
    set({
      trend: esiste
        ? dati.trend.map((t) => (t.canaleId === id ? { ...t, ...patch } : t))
        : [...dati.trend, { canaleId: id, titolo: "Trend in crescita", righe: [], ...patch }],
    });
  };
  return (
    <Sezione
      titolo="Risultati e impatti (riquadri verdi)"
      destra={
        !bloccato && (
          <button
            type="button"
            onClick={() => set({ trend: conTrend(dati, prima).trend })}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-sm hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" /> Ricalcola dal mese prima
          </button>
        )
      }
    >
      <p className="text-xs text-slate-500">
        {prima
          ? `Le variazioni sono calcolate sul report di ${meseReport(prima.mese).toLowerCase()}. Una riga per variazione: cambiale o scrivine di nuove.`
          : "Il report del mese prima non è nel CRM: le righe vanno scritte a mano (dal prossimo mese le calcola lui)."}
      </p>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {canali.map((c) => {
          const t = trovaTrend(c.id);
          const righe = (t?.righe ?? []).filter((r) => r.trim());
          // in calo: riquadro rosso e «Trend in decrescita» (come nel PDF)
          const giu = segnoTrend(righe) < 0;
          return (
            <div
              key={c.id}
              className={cn(
                "space-y-1.5 rounded-lg border p-2",
                giu ? "border-red-300 bg-red-50" : "border-lime-300 bg-lime-50",
              )}
            >
              <p className="text-xs font-semibold text-slate-700">{MODELLI_CANALE[c.tipo].nome}</p>
              <input
                value={titoloTrendDa(t, righe)}
                disabled={bloccato}
                onChange={(e) => cambia(c.id, { titolo: e.target.value })}
                className="input py-1 text-sm font-semibold"
              />
              <textarea
                value={(t?.righe ?? []).join("\n")}
                disabled={bloccato}
                onChange={(e) => cambia(c.id, { righe: e.target.value.split("\n") })}
                rows={4}
                placeholder={"+ 7 follower\n+ 81% copertura"}
                className="input text-sm"
              />
            </div>
          );
        })}
      </div>
    </Sezione>
  );
}

function SezioneConsiglio({ dati, set, bloccato }: PropsSezione) {
  const consigli = useTestiReport().filter((t) => t.tipo === "consiglio" && !t.ritirato).sort((a, b) => a.ordine - b.ordine);
  const k = dati.consiglio ?? { titolo: "", testo: "" };
  const cambia = (patch: Partial<typeof k>) => set({ consiglio: { ...k, ...patch } });
  return (
    <Sezione
      titolo="Consigli degli esperti"
      destra={
        !bloccato && (
          <select
            value=""
            onChange={(e) => {
              const t = consigli.find((x) => x.id === e.target.value);
              if (t) set({ consiglio: { daTestoId: t.id, titolo: t.titolo, testo: t.testo ?? "", evidenza: t.evidenza, chiusura: t.chiusura } });
            }}
            className="input py-1 text-sm"
          >
            <option value="">Parti da un consiglio pronto…</option>
            {consigli.map((t) => (
              <option key={t.id} value={t.id}>
                {t.titolo}
              </option>
            ))}
          </select>
        )
      }
    >
      <p className="text-xs text-slate-500">
        Scegli un consiglio dalla libreria e adattalo a questo cliente: le modifiche valgono solo per questo report.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etichetta="Titolo (in rosso)">
          <input value={k.titolo} disabled={bloccato} onChange={(e) => cambia({ titolo: e.target.value })} className="input" />
        </Campo>
        <Campo etichetta="Riga in evidenza (offerta, prezzo, scadenza)">
          <input value={k.evidenza ?? ""} disabled={bloccato} onChange={(e) => cambia({ evidenza: e.target.value })} className="input" />
        </Campo>
      </div>
      <Campo etichetta="Testo">
        <textarea value={k.testo} disabled={bloccato} onChange={(e) => cambia({ testo: e.target.value })} rows={6} className="input text-sm" />
      </Campo>
      <Campo etichetta="Frase finale">
        <input value={k.chiusura ?? ""} disabled={bloccato} onChange={(e) => cambia({ chiusura: e.target.value })} className="input" />
      </Campo>
    </Sezione>
  );
}

/** LA CRESCITA DA QUANDO SIAMO INSIEME + SIMULAZIONE (28/11/2026): pagina
 *  facoltativa prima dei consigli. Si decide report per report se metterla. */
function SezioneCrescita({ dati, set, bloccato, mese, aziendaId }: PropsSezione & { mese: string; aziendaId: string }) {
  const reports = useReportMensili().filter((r) => r.aziendaId === aziendaId);
  const situazione = useSituazioni().find((s) => s.aziendaId === aziendaId);
  const k = dati.crescita;
  const proponi = () => set({ crescita: propostaCrescita(dati, mese, reports, situazione?.dati) });
  const cambia = (patch: Partial<CrescitaReport>) => {
    if (k) set({ crescita: { ...k, ...patch } });
  };
  return (
    <Sezione
      titolo="La crescita da quando siamo insieme (pagina facoltativa)"
      destra={
        !bloccato && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-sm">
              <input
                type="checkbox"
                checked={!!k?.incluso}
                onChange={(e) => {
                  if (k) cambia({ incluso: e.target.checked });
                  else if (e.target.checked) proponi();
                }}
              />
              Inserisci questa pagina nel report
            </label>
            {k && (
              <button
                type="button"
                onClick={proponi}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-sm hover:bg-slate-50"
              >
                <RefreshCw className="h-4 w-4" /> Ricalcola
              </button>
            )}
          </div>
        )
      }
    >
      <p className="text-xs text-slate-500">
        Prima dei consigli: i numeri del primo mese che conosciamo a confronto con quelli di oggi, e una simulazione
        di come possono crescere con la proposta del consiglio. Il punto di partenza viene dalla Situazione del
        cliente (i report di Canva) o dal primo report fatto nel CRM. Tutto si può correggere.
      </p>
      {k?.incluso && (
        <div className="space-y-3">
          <Campo etichetta="Frase d'apertura">
            <input value={k.intro ?? ""} disabled={bloccato} onChange={(e) => cambia({ intro: e.target.value })} className="input text-sm" />
          </Campo>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-600">La crescita</p>
            {k.righe.length === 0 && (
              <p className="text-xs text-amber-700">
                Il CRM non conosce ancora i numeri dei mesi passati di questo cliente: aggiungi le righe a mano.
              </p>
            )}
            {k.righe.map((r) => {
              const pct = pctCrescita(r.da, r.a);
              const camb = (p: Partial<typeof r>) => cambia({ righe: k.righe.map((x) => (x.id === r.id ? { ...x, ...p } : x)) });
              return (
                <div key={r.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <input value={r.nome} disabled={bloccato} onChange={(e) => camb({ nome: e.target.value })} className="input w-64 py-1 text-xs" />
                  <span className="text-xs text-slate-500">da</span>
                  <input value={r.da} disabled={bloccato} onChange={(e) => camb({ da: e.target.value })} className="input w-24 py-1 text-xs" />
                  <input
                    type="month"
                    value={r.meseDa ?? ""}
                    disabled={bloccato}
                    onChange={(e) => camb({ meseDa: e.target.value })}
                    className="input w-36 py-1 text-xs"
                  />
                  <span className="text-xs text-slate-500">a oggi</span>
                  <input value={r.a} disabled={bloccato} onChange={(e) => camb({ a: e.target.value })} className="input w-24 py-1 text-xs" />
                  {pct != null && (
                    <span className={cn("text-xs font-semibold", pct >= 0 ? "text-emerald-700" : "text-red-600")}>
                      {pct >= 0 ? "+" : ""}
                      {testoNumero(pct, 1)}%
                    </span>
                  )}
                  {!bloccato && (
                    <button type="button" onClick={() => cambia({ righe: k.righe.filter((x) => x.id !== r.id) })} className="text-slate-300 hover:text-red-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
            {!bloccato && (
              <button
                type="button"
                onClick={() =>
                  cambia({ righe: [...k.righe, { id: crypto.randomUUID().slice(0, 6), tipo: "instagram", nome: "Nuovo numero", da: "", a: "" }] })
                }
                className="rounded-lg border border-dashed border-slate-300 px-2 py-1 text-xs text-slate-500 hover:bg-slate-50"
              >
                + Aggiungi una riga
              </button>
            )}
          </div>
          <div className="space-y-2 rounded-lg border border-red-100 bg-red-50/40 p-3">
            <p className="text-xs font-semibold text-slate-600">La simulazione</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Campo etichetta="Titolo">
                <input value={k.simTitolo ?? ""} disabled={bloccato} onChange={(e) => cambia({ simTitolo: e.target.value })} className="input text-sm" />
              </Campo>
              <Campo etichetta="In quanto tempo">
                <input value={k.simOrizzonte ?? ""} disabled={bloccato} onChange={(e) => cambia({ simOrizzonte: e.target.value })} className="input text-sm" />
              </Campo>
            </div>
            <Campo etichetta="Testo">
              <textarea value={k.simTesto ?? ""} disabled={bloccato} onChange={(e) => cambia({ simTesto: e.target.value })} rows={2} className="input text-sm" />
            </Campo>
            {k.sim.map((r) => {
              const camb = (p: Partial<typeof r>) => cambia({ sim: k.sim.map((x) => (x.id === r.id ? { ...x, ...p } : x)) });
              return (
                <div key={r.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <input value={r.nome} disabled={bloccato} onChange={(e) => camb({ nome: e.target.value })} className="input w-64 py-1 text-xs" />
                  <span className="text-xs text-slate-500">oggi</span>
                  <input value={r.oggi} disabled={bloccato} onChange={(e) => camb({ oggi: e.target.value })} className="input w-24 py-1 text-xs" />
                  <span className="text-xs text-slate-500">crescita stimata +</span>
                  <input value={r.pct} disabled={bloccato} onChange={(e) => camb({ pct: e.target.value })} className="input w-16 py-1 text-xs" />
                  <span className="text-xs text-slate-500">%</span>
                  <span className="text-xs font-semibold text-red-700">→ {previstoSim(r) || "—"}</span>
                  {!bloccato && (
                    <button type="button" onClick={() => cambia({ sim: k.sim.filter((x) => x.id !== r.id) })} className="text-slate-300 hover:text-red-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
            {!bloccato && k.sim.length < 6 && (
              <button
                type="button"
                onClick={() => cambia({ sim: [...k.sim, { id: crypto.randomUUID().slice(0, 6), nome: "Nuovo numero", oggi: "", pct: "20" }] })}
                className="rounded-lg border border-dashed border-slate-300 px-2 py-1 text-xs text-slate-500 hover:bg-white"
              >
                + Aggiungi una riga
              </button>
            )}
            <p className="text-[11px] text-slate-500">
              Nel PDF sotto la simulazione si stampa: «Stima indicativa: i risultati dipendono dal mercato e dalle scelte
              condivise insieme».
            </p>
          </div>
        </div>
      )}
    </Sezione>
  );
}

/** I numeri ancora vuoti nelle pagine incluse (quelli da scrivere a mano). */
function numeriMancanti(d: DatiReport): { c: CanaleReport; m: MetricaReport }[] {
  const out: { c: CanaleReport; m: MetricaReport }[] = [];
  for (const c of d.canali) {
    if (!c.incluso) continue;
    if (c.inEvidenza && !c.inEvidenza.valore.trim()) out.push({ c, m: c.inEvidenza });
    for (const m of c.metriche) if (!m.valore.trim()) out.push({ c, m });
  }
  return out;
}

/** Perché un canale va scritto a mano: cosa manca e dove si sistema. */
function motivoManuale(c: CanaleReport, a: Contatto): string {
  switch (c.tipo) {
    case "instagram":
    case "facebook":
      return a.metaPaginaId
        ? "la pagina è collegata ma Meta non ha dato questi numeri: leggili da Meta Business Suite"
        : "la pagina Facebook/Instagram non è collegata a questo cliente (scheda azienda › Report automatici; se non compare nell'elenco, va assegnata all'utente di sistema in Meta Business Manager)";
    case "campagna":
      return a.metaAdAccount ? "Meta non ha dato questi numeri: leggili da Gestione inserzioni" : "l'account pubblicitario Meta non è collegato a questo cliente";
    case "sito":
      return a.googleScSito ? "Search Console non ha dato questi numeri" : "il sito non è collegato a Search Console in questo cliente (scheda azienda › Report automatici)";
    case "googleads":
      return "Google Ads aspetta ancora l'approvazione di Google (accesso Explorer): leggili da Google Ads";
    case "gbp":
      return "Google Business Profile aspetta ancora l'approvazione di Google: leggili dalla scheda dell'attività (Rendimento)";
    case "linkedin":
      return "LinkedIn non ha un collegamento automatico: leggili dalla pagina LinkedIn (Analisi)";
    case "tiktok":
      return "TikTok non ha un collegamento automatico: leggili da TikTok Studio";
    case "brevo":
      return "leggili dalle statistiche delle campagne in Brevo";
    default:
      return "da scrivere a mano";
  }
}
