"use client";

// RISULTATI META — dentro Report (23/08/2026). Scegli il cliente (o le
// risorse a mano), il mese, e i numeri arrivano da soli da Meta:
// campagne dell'account pubblicitario + organico di pagina e Instagram.
// Poi «Scarica PDF» e il report è pronto — senza screenshot.
// Con ?vista=campagne|organico|instagram (le voci fisse di Marketing
// nell'elenco Report) la pagina mostra SOLO quella sezione, chiede a Meta
// solo le risorse che servono e il PDF fotografa solo quella parte.
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, FileDown, Megaphone, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useContatti } from "@/lib/contatti-store";

type Risorse = {
  accountPubblicitari: { id: string; nome: string }[];
  pagine: { id: string; nome: string; instagram?: string }[];
};
type RigaCampagna = {
  campagna: string;
  impression: number;
  click: number;
  copertura: number;
  spesa: number;
  ctr: number;
  cpc: number;
};
type Dati = {
  campagne?: RigaCampagna[];
  organico?: {
    interazioni: number;
    followerNuovi: number;
    visitePagina: number;
    videoViste: number;
    followerTotali: number;
  };
  instagram?: {
    username?: string;
    followerTotali: number;
    post: number;
    copertura: number;
  } | null;
  avvisi?: string[];
};

const num = (n: number) => n.toLocaleString("it-IT");
const euro = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });

/** Gli ultimi 13 mesi, dal più recente: [{valore:"2026-07", testo:"Luglio 2026"}] */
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

// le viste "solo una sezione", agganciate alle voci fisse di Marketing
type Vista = "campagne" | "organico" | "instagram";
const VISTE: Record<Vista, { titolo: string; sotto: string }> = {
  campagne: {
    titolo: "Campagne",
    sotto: "Le sponsorizzate dell'account pubblicitario del cliente, lette da sole da Meta.",
  },
  organico: {
    titolo: "Pagina Facebook",
    sotto: "L'organico della pagina del cliente: interazioni, follower, visite, video.",
  },
  instagram: {
    titolo: "Instagram",
    sotto: "Il profilo Instagram collegato alla pagina del cliente: follower, post, copertura.",
  },
};

export default function RisultatiMetaPage() {
  return (
    <Suspense fallback={null}>
      <PaginaMeta />
    </Suspense>
  );
}

function PaginaMeta() {
  const searchParams = useSearchParams();
  const vistaParam = searchParams.get("vista");
  const vista: Vista | null =
    vistaParam === "campagne" || vistaParam === "organico" || vistaParam === "instagram"
      ? vistaParam
      : null;
  const vuoleCampagne = !vista || vista === "campagne";
  const vuolePagina = !vista || vista === "organico" || vista === "instagram";

  const aziende = useContatti();
  const conRisorse = useMemo(
    () =>
      aziende.filter((a) =>
        vista === "campagne"
          ? a.metaAdAccount
          : vista
            ? a.metaPaginaId
            : a.metaAdAccount || a.metaPaginaId,
      ),
    [aziende, vista],
  );
  const mesi = useMemo(mesiScelta, []);
  const [aziendaId, setAziendaId] = useState("");
  const [mese, setMese] = useState(mesi[1]?.valore ?? mesi[0].valore); // il mese scorso
  // la scelta manuale delle risorse (per clienti non ancora agganciati)
  const [risorse, setRisorse] = useState<Risorse | null>(null);
  const [accountMan, setAccountMan] = useState("");
  const [paginaMan, setPaginaMan] = useState("");
  const manuale = aziendaId === "manuale";

  const [lavora, setLavora] = useState(false);
  const [errore, setErrore] = useState("");
  const [dati, setDati] = useState<Dati | null>(null);
  const [pdfLavora, setPdfLavora] = useState(false);

  // cambio vista (avanti/indietro del browser) ⇒ si riparte puliti
  useEffect(() => {
    setDati(null);
    setErrore("");
    setAziendaId("");
  }, [vista]);

  useEffect(() => {
    if (!manuale || risorse) return;
    let vivo = true;
    (async () => {
      try {
        const r = await fetch("/api/meta/stato");
        const j = await r.json();
        if (vivo && j.ok && j.collegato) {
          setRisorse({
            accountPubblicitari: j.accountPubblicitari ?? [],
            pagine: j.pagine ?? [],
          });
        }
      } catch {
        // l'errore lo dirà «Leggi i risultati»
      }
    })();
    return () => {
      vivo = false;
    };
  }, [manuale, risorse]);

  const azienda = conRisorse.find((a) => a.id === aziendaId);
  const nomeCliente = manuale
    ? (risorse?.accountPubblicitari.find((x) => x.id === accountMan)?.nome ??
       risorse?.pagine.find((x) => x.id === paginaMan)?.nome ??
       "Risorse scelte a mano")
    : (azienda?.azienda ?? azienda?.nome ?? "");
  const testoMese = mesi.find((m) => m.valore === mese)?.testo ?? mese;

  const leggi = async () => {
    // con una vista attiva si chiede a Meta solo la risorsa che serve
    const adAccount = vuoleCampagne
      ? manuale
        ? accountMan
        : azienda?.metaAdAccount
      : undefined;
    const paginaId = vuolePagina
      ? manuale
        ? paginaMan
        : azienda?.metaPaginaId
      : undefined;
    if (!adAccount && !paginaId) {
      setErrore(
        manuale
          ? vista === "campagne"
            ? "Scegli l'account pubblicitario."
            : vista
              ? "Scegli la pagina."
              : "Scegli almeno una risorsa (account pubblicitario o pagina)."
          : "Scegli l'azienda (o le risorse a mano).",
      );
      return;
    }
    setErrore("");
    setDati(null);
    setLavora(true);
    try {
      const { dal, al } = periodoDi(mese);
      const r = await fetch("/api/meta/risultati", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ adAccount, paginaId, dal, al }),
      });
      const j = await r.json();
      if (!j.ok) {
        setErrore(j.errore ?? "Meta non risponde.");
        return;
      }
      setDati(j);
    } catch {
      setErrore("Il server non risponde: riprova.");
    } finally {
      setLavora(false);
    }
  };

  // i totali della tabella campagne
  const totali = useMemo(() => {
    const righe = dati?.campagne ?? [];
    const impression = righe.reduce((t, r) => t + r.impression, 0);
    const click = righe.reduce((t, r) => t + r.click, 0);
    const spesa = righe.reduce((t, r) => t + r.spesa, 0);
    return {
      impression,
      click,
      spesa,
      ctr: impression > 0 ? (click / impression) * 100 : 0,
      cpc: click > 0 ? spesa / click : 0,
    };
  }, [dati]);

  const scaricaPdf = async () => {
    if (!dati) return;
    setPdfLavora(true);
    try {
      const corpo = {
        cliente: nomeCliente || "Cliente",
        periodoTxt: testoMese,
        generatoTxt: new Date().toLocaleString("it-IT", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        campagne: vuoleCampagne && dati.campagne
          ? {
              righe: dati.campagne.map((r) => ({
                campagna: r.campagna,
                impression: num(r.impression),
                click: num(r.click),
                copertura: num(r.copertura),
                spesa: euro(r.spesa),
                ctr: r.ctr.toFixed(2) + "%",
                cpc: euro(r.cpc),
              })),
              totale: {
                impression: num(totali.impression),
                click: num(totali.click),
                spesa: euro(totali.spesa),
              },
            }
          : undefined,
        organico: (!vista || vista === "organico") && dati.organico
          ? ([
              ["Interazioni coi post", num(dati.organico.interazioni)],
              ["Nuovi follower", num(dati.organico.followerNuovi)],
              ["Visite alla pagina", num(dati.organico.visitePagina)],
              ["Visualizzazioni video", num(dati.organico.videoViste)],
              ["Follower totali (oggi)", num(dati.organico.followerTotali)],
            ] as [string, string][])
          : undefined,
        instagram: (!vista || vista === "instagram") && dati.instagram
          ? ([
              ...(dati.instagram.username
                ? ([["Profilo", "@" + dati.instagram.username]] as [string, string][])
                : []),
              ["Follower totali (oggi)", num(dati.instagram.followerTotali)],
              ["Post pubblicati (totali)", num(dati.instagram.post)],
              ["Copertura nel periodo", num(dati.instagram.copertura)],
            ] as [string, string][])
          : undefined,
        avvisi: dati.avvisi,
      };
      const r = await fetch("/api/meta/report-pdf", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(corpo),
      });
      if (!r.ok) {
        setErrore("Il PDF non è uscito: riprova.");
        return;
      }
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Report Meta${vista ? ` ${VISTE[vista].titolo}` : ""} - ${nomeCliente} - ${testoMese}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } finally {
      setPdfLavora(false);
    }
  };

  const tile = (etichetta: string, valore: string) => (
    <div
      key={etichetta}
      className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-center"
    >
      <div className="text-xl font-semibold tabular-nums text-slate-900">
        {valore}
      </div>
      <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
        {etichetta}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <Megaphone className="h-6 w-6" /> Risultati Meta
            {vista && (
              <span className="text-slate-400">— {VISTE[vista].titolo}</span>
            )}
          </h1>
          <p className="text-sm text-slate-500">
            {vista
              ? `${VISTE[vista].sotto} Scegli cliente e mese, poi «Leggi i risultati».`
              : "Campagne e social del cliente, letti da soli da Facebook e Instagram: scegli cliente e mese, poi «Leggi i risultati»."}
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
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Cliente
          </span>
          <select
            value={aziendaId}
            onChange={(e) => {
              setAziendaId(e.target.value);
              setDati(null);
            }}
            className="input"
          >
            <option value="">— scegli —</option>
            {conRisorse.map((a) => (
              <option key={a.id} value={a.id}>
                {a.azienda || a.nome}
              </option>
            ))}
            <option value="manuale">— scelgo le risorse a mano —</option>
          </select>
        </label>
        {manuale && (
          <>
            {vuoleCampagne && (
            <label className="block min-w-[13rem]">
              <span className="mb-1 block text-xs font-medium text-slate-500">
                Account pubblicitario
              </span>
              <select
                value={accountMan}
                onChange={(e) => setAccountMan(e.target.value)}
                className="input"
              >
                <option value="">— nessuno —</option>
                {(risorse?.accountPubblicitari ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nome}
                  </option>
                ))}
              </select>
            </label>
            )}
            {vuolePagina && (
            <label className="block min-w-[13rem]">
              <span className="mb-1 block text-xs font-medium text-slate-500">
                {vista === "organico"
                  ? "Pagina Facebook"
                  : vista === "instagram"
                    ? "Pagina (col profilo Instagram)"
                    : "Pagina (organico + Instagram)"}
              </span>
              <select
                value={paginaMan}
                onChange={(e) => setPaginaMan(e.target.value)}
                className="input"
              >
                <option value="">— nessuna —</option>
                {(risorse?.pagine ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                    {p.instagram ? ` · IG @${p.instagram}` : ""}
                  </option>
                ))}
              </select>
            </label>
            )}
          </>
        )}
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Mese
          </span>
          <select
            value={mese}
            onChange={(e) => setMese(e.target.value)}
            className="input"
          >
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
          {lavora ? "Leggo da Meta…" : "Leggi i risultati"}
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
        {errore && (
          <p className="w-full text-sm font-medium text-red-600">{errore}</p>
        )}
        {conRisorse.length === 0 && (
          <p className="w-full text-xs text-slate-400">
            Nessuna azienda ha ancora le risorse Meta agganciate: si fa dalla
            scheda azienda (riquadro «Report automatici») — oppure scegli «le
            risorse a mano» qui sopra.
          </p>
        )}
      </div>

      {/* ── i risultati (solo la sezione della vista, se c'è) ─────────── */}
      {vuoleCampagne && dati?.campagne && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-800">
            Campagne pubblicitarie — {testoMese}
          </h2>
          {dati.campagne.length === 0 ? (
            <p className="text-sm text-slate-400">
              Nessuna campagna attiva nel periodo.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-left text-xs text-slate-500">
                    <th className="px-2 py-2 font-medium">Campagna</th>
                    <th className="px-2 py-2 text-right font-medium">Impression</th>
                    <th className="px-2 py-2 text-right font-medium">Click</th>
                    <th className="px-2 py-2 text-right font-medium">Copertura</th>
                    <th className="px-2 py-2 text-right font-medium">Spesa</th>
                    <th className="px-2 py-2 text-right font-medium">CTR</th>
                    <th className="px-2 py-2 text-right font-medium">CPC</th>
                  </tr>
                </thead>
                <tbody>
                  {dati.campagne.map((r, i) => (
                    <tr key={i} className="border-b border-slate-50">
                      <td className="px-2 py-1.5">{r.campagna}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{num(r.impression)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{num(r.click)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{num(r.copertura)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{euro(r.spesa)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.ctr.toFixed(2)}%</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{euro(r.cpc)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className="px-2 py-1.5">Totale</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{num(totali.impression)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{num(totali.click)}</td>
                    <td className="px-2 py-1.5" />
                    <td className="px-2 py-1.5 text-right tabular-nums">{euro(totali.spesa)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{totali.ctr.toFixed(2)}%</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{euro(totali.cpc)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {(!vista || vista === "organico") && dati?.organico && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-800">
            Pagina Facebook (organico) — {testoMese}
          </h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {tile("Interazioni", num(dati.organico.interazioni))}
            {tile("Nuovi follower", num(dati.organico.followerNuovi))}
            {tile("Visite pagina", num(dati.organico.visitePagina))}
            {tile("Video visti", num(dati.organico.videoViste))}
            {tile("Follower totali", num(dati.organico.followerTotali))}
          </div>
        </div>
      )}

      {(!vista || vista === "instagram") && dati?.instagram && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-2 text-sm font-semibold text-slate-800">
            Instagram{dati.instagram.username ? ` — @${dati.instagram.username}` : ""} — {testoMese}
          </h2>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-3">
            {tile("Follower totali", num(dati.instagram.followerTotali))}
            {tile("Post (totali)", num(dati.instagram.post))}
            {tile("Copertura periodo", num(dati.instagram.copertura))}
          </div>
        </div>
      )}

      {vista === "instagram" && dati && !dati.instagram && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          ⚠️ La pagina di questo cliente non ha un profilo Instagram collegato.
        </p>
      )}

      {dati?.avvisi && dati.avvisi.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {dati.avvisi.map((a) => (
            <p key={a}>⚠️ {a}</p>
          ))}
        </div>
      )}

      <p className={cn("text-[11px] text-slate-400", !dati && "hidden")}>
        Dati letti in automatico da Meta (Graph API). Il PDF fotografa quello
        che vedi qui sopra.
      </p>
    </div>
  );
}
