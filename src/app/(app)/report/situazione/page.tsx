"use client";

// 📈 REPORT › MARKETING › «SITUAZIONE DEL CLIENTE» (16/11/2026, richiesta di
// Simone). Si apre sul QUADRO DI TUTTI I CLIENTI (chi ha numeri da
// verificare, chi ha un report nuovo da leggere, chi non ha ancora una
// situazione) con i filtri; scelto un cliente si vede com'è andata: gli
// avvisi sui numeri, l'analisi e tutti i numeri. «Scarica PDF» apre la
// stampa. La vedono Proprietà e Marketing.
// I REPORT NUOVI: la pagina guarda le cartelle «Brief e Report» su
// SharePoint (solo i nomi dei file) e segnala quelli non ancora letti.
// Dalla scheda di un'azienda si arriva qui già sul cliente (?azienda=<id>).
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileDown, FileWarning, TrendingUp } from "lucide-react";
import { useRole } from "@/components/role-context";
import { SituazioneCliente } from "@/components/situazione-cliente";
import {
  controlliSituazione,
  meseLungo,
  reportDaLeggere,
  useSituazioni,
  type Situazione,
} from "@/lib/situazioni-store";
import { relazioneDi, useContatti } from "@/lib/contatti-store";
import { cn } from "@/lib/utils";

type FileReport = { nome: string; modificato?: string; link?: string };

export default function PaginaSituazione() {
  const { role, capabilities } = useRole();
  const vede = role === "admin" || capabilities.includes("marketing");
  const situazioni = useSituazioni();
  const aziende = useContatti();
  const [scelta, setScelta] = useState("");
  const [cerca, setCerca] = useState("");
  const [soloAvvisi, setSoloAvvisi] = useState(false);
  const [soloNuovi, setSoloNuovi] = useState(false);
  const [ancheSenza, setAncheSenza] = useState(false);
  // i file di «Brief e Report» per azienda (null = ancora da chiedere)
  const [fileDi, setFileDi] = useState<Record<string, FileReport[]> | null>(null);
  const [erroreFile, setErroreFile] = useState("");

  // arrivando dalla scheda azienda: il cliente è già scelto
  useEffect(() => {
    const t = setTimeout(() => {
      const id = new URLSearchParams(window.location.search).get("azienda");
      if (id) setScelta(id);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  // i clienti (e chiunque abbia una situazione, anche se l'azienda non è
  // fra quelle caricate o non è segnata «cliente»)
  const clienti = useMemo(() => {
    const out = aziende
      .filter((a) => relazioneDi(a) === "cliente" || situazioni.some((s) => s.aziendaId === a.id))
      .map((a) => ({ id: a.id, nome: a.azienda || a.nome, cartella: a.cartellaSpId }));
    for (const s of situazioni)
      if (!out.some((c) => c.id === s.aziendaId)) out.push({ id: s.aziendaId, nome: s.aziendaNome || "—", cartella: undefined });
    return out.sort((x, y) => x.nome.localeCompare(y.nome));
  }, [aziende, situazioni]);

  // una sola chiamata a SharePoint all'apertura: i report di chi ha la cartella
  const cartelle = useMemo(
    () => clienti.filter((a) => a.cartella).map((a) => ({ azienda: a.id, cartella: a.cartella! })),
    [clienti],
  );
  const chiaveCartelle = cartelle.map((c) => c.cartella).join(",");
  useEffect(() => {
    if (!vede || !chiaveCartelle) return;
    let vivo = true;
    (async () => {
      try {
        const r = await fetch("/api/archivio/report-clienti", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cartelle: chiaveCartelle.split(",") }),
        });
        const j = (await r.json()) as { ok: boolean; report?: Record<string, FileReport[]>; errore?: string };
        if (!vivo) return;
        if (!j.ok || !j.report) {
          setErroreFile(j.errore ?? "SharePoint non ha risposto.");
          return;
        }
        const perAzienda: Record<string, FileReport[]> = {};
        for (const c of cartelle) perAzienda[c.azienda] = j.report[c.cartella] ?? [];
        setFileDi(perAzienda);
      } catch {
        if (vivo) setErroreFile("SharePoint non ha risposto.");
      }
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vede, chiaveCartelle]);

  const nome = (id: string, riserva?: string) => {
    const a = aziende.find((x) => x.id === id);
    return (a ? a.azienda || a.nome : riserva) || "—";
  };

  if (!vede)
    return (
      <div className="rounded-xl border border-dashed border-slate-200 px-4 py-12 text-center text-sm text-slate-400">
        La situazione dei clienti la vedono la Proprietà e il Marketing.
      </div>
    );

  const s = scelta ? situazioni.find((x) => x.aziendaId === scelta) : undefined;
  const nuoviDi = (sit: Situazione | undefined, aziendaId: string): FileReport[] => {
    const f = fileDi?.[aziendaId];
    if (!f) return [];
    return sit ? reportDaLeggere(sit, f) : f;
  };

  return (
    <div className="space-y-3">
      <Link href="/report" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Report
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <TrendingUp className="h-6 w-6" /> Situazione del cliente
          </h1>
          <p className="text-sm text-slate-500">
            {s
              ? `${nome(s.aziendaId, s.aziendaNome)} · situazione a ${meseLungo(s.dati.mesi[s.dati.mesi.length - 1])}${s.dati.ultimoReport ? ` · dai report mensili (ultimo: ${s.dati.ultimoReport})` : ""}`
              : "Com'è andata, cosa proporre e cosa dire, cliente per cliente."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex flex-col gap-0.5 text-xs text-slate-500">
            Cliente
            <select value={scelta} onChange={(e) => setScelta(e.target.value)} className="input min-w-[16rem] py-1.5 text-sm">
              <option value="">Tutti i clienti (quadro)</option>
              {clienti.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome}
                  {situazioni.some((x) => x.aziendaId === a.id) ? "" : " — senza situazione"}
                </option>
              ))}
            </select>
          </label>
          {s && (
            <a
              href={`/stampa-situazione?azienda=${s.aziendaId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-900"
            >
              <FileDown className="h-4 w-4" /> Scarica PDF
            </a>
          )}
        </div>
      </div>

      {!scelta ? (
        <Quadro
          clienti={clienti.map((a) => ({ id: a.id, nome: a.nome, conCartella: !!a.cartella }))}
          situazioni={situazioni}
          nuoviDi={nuoviDi}
          fileCaricati={fileDi != null || cartelle.length === 0}
          erroreFile={erroreFile}
          filtri={{ cerca, soloAvvisi, soloNuovi, ancheSenza }}
          setFiltri={{ setCerca, setSoloAvvisi, setSoloNuovi, setAncheSenza }}
          apri={setScelta}
        />
      ) : !s ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
          Per {nome(scelta)} non c&apos;è ancora una situazione: la prepara Claude leggendo i suoi report mensili.
          {nuoviDi(undefined, scelta).length > 0 && ` Nella sua cartella ci sono ${nuoviDi(undefined, scelta).length} report.`}
        </div>
      ) : (
        <>
          {nuoviDi(s, s.aziendaId).length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <FileWarning className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <b>C&apos;è un report nuovo da leggere:</b>{" "}
                {nuoviDi(s, s.aziendaId).map((f, k) => (
                  <span key={f.nome}>
                    {k > 0 && ", "}
                    {f.link ? (
                      <a href={f.link} target="_blank" rel="noopener noreferrer" className="underline">
                        {f.nome}
                      </a>
                    ) : (
                      f.nome
                    )}
                  </span>
                ))}
                . La situazione qui sotto è da aggiornare: chiedilo a Claude.
              </div>
            </div>
          )}
          <SituazioneCliente s={s} />
        </>
      )}
      <p className="text-xs text-slate-400">
        Oggi i numeri li carica Claude dai report PDF di «Brief e Report» su SharePoint. Quando i canali saranno collegati al CRM arriveranno da soli.
      </p>
    </div>
  );
}

/** IL QUADRO DI TUTTI I CLIENTI, coi filtri: chi chiamare e con cosa */
function Quadro({
  clienti,
  situazioni,
  nuoviDi,
  fileCaricati,
  erroreFile,
  filtri,
  setFiltri,
  apri,
}: {
  clienti: { id: string; nome: string; conCartella: boolean }[];
  situazioni: Situazione[];
  nuoviDi: (s: Situazione | undefined, aziendaId: string) => FileReport[];
  fileCaricati: boolean;
  erroreFile: string;
  filtri: { cerca: string; soloAvvisi: boolean; soloNuovi: boolean; ancheSenza: boolean };
  setFiltri: {
    setCerca: (v: string) => void;
    setSoloAvvisi: (v: boolean) => void;
    setSoloNuovi: (v: boolean) => void;
    setAncheSenza: (v: boolean) => void;
  };
  apri: (id: string) => void;
}) {
  const righe = clienti
    .map((c) => {
      const s = situazioni.find((x) => x.aziendaId === c.id);
      const ultimo = s ? s.dati.mesi.length - 1 : -1;
      const avvisi = s ? controlliSituazione(s.dati).filter((x) => x.i >= ultimo - 1 && !s.verifiche?.[x.chiave]).length : 0;
      const nuovi = nuoviDi(s, c.id);
      const toni = s?.analisi.inBreve ?? [];
      return { ...c, s, avvisi, nuovi, bene: toni.filter((t) => t.tono === "bene").length, attenzione: toni.filter((t) => t.tono !== "bene").length };
    })
    .filter((r) => (filtri.ancheSenza ? true : !!r.s))
    .filter((r) => !filtri.cerca.trim() || r.nome.toLowerCase().includes(filtri.cerca.trim().toLowerCase()))
    .filter((r) => !filtri.soloAvvisi || r.avvisi > 0)
    .filter((r) => !filtri.soloNuovi || r.nuovi.length > 0)
    .sort((a, b) => b.avvisi - a.avvisi || b.nuovi.length - a.nuovi.length || a.nome.localeCompare(b.nome));
  const conSituazione = situazioni.length;
  const totAvvisi = clienti.reduce((t, c) => {
    const s = situazioni.find((x) => x.aziendaId === c.id);
    if (!s) return t;
    const u = s.dati.mesi.length - 1;
    return t + (controlliSituazione(s.dati).some((x) => x.i >= u - 1 && !s.verifiche?.[x.chiave]) ? 1 : 0);
  }, 0);
  const totNuovi = clienti.filter((c) => nuoviDi(situazioni.find((x) => x.aziendaId === c.id), c.id).length > 0 && situazioni.some((x) => x.aziendaId === c.id)).length;

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="rounded-lg bg-slate-50 px-3 py-1.5"><b>{conSituazione}</b> clienti con la situazione</span>
        <button type="button" onClick={() => setFiltri.setSoloAvvisi(!filtri.soloAvvisi)} className={cn("rounded-lg px-3 py-1.5", filtri.soloAvvisi ? "bg-amber-100 text-amber-900 ring-1 ring-amber-400" : "bg-amber-50 text-amber-900 hover:bg-amber-100")}>
          <b>{totAvvisi}</b> con numeri da verificare
        </button>
        <button type="button" onClick={() => setFiltri.setSoloNuovi(!filtri.soloNuovi)} className={cn("rounded-lg px-3 py-1.5", filtri.soloNuovi ? "bg-sky-100 text-sky-900 ring-1 ring-sky-400" : "bg-sky-50 text-sky-900 hover:bg-sky-100")}>
          <b>{fileCaricati ? totNuovi : erroreFile ? "?" : "…"}</b> con un report nuovo da leggere
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <input value={filtri.cerca} onChange={(e) => setFiltri.setCerca(e.target.value)} placeholder="Cerca un cliente…" className="input max-w-xs py-1.5" />
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={filtri.soloAvvisi} onChange={(e) => setFiltri.setSoloAvvisi(e.target.checked)} /> Solo con numeri da verificare</label>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={filtri.soloNuovi} onChange={(e) => setFiltri.setSoloNuovi(e.target.checked)} /> Solo con report nuovo</label>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={filtri.ancheSenza} onChange={(e) => setFiltri.setAncheSenza(e.target.checked)} /> Anche i clienti senza situazione</label>
      </div>
      {erroreFile && <p className="text-xs text-red-600">Report nuovi non controllati: {erroreFile}</p>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500">
              <th className="px-2 py-1.5">Cliente</th>
              <th className="px-2 py-1.5">Aggiornata a</th>
              <th className="px-2 py-1.5">Canali</th>
              <th className="px-2 py-1.5">In breve</th>
              <th className="px-2 py-1.5">Da verificare</th>
              <th className="px-2 py-1.5">Report nuovi</th>
            </tr>
          </thead>
          <tbody>
            {righe.length === 0 && (
              <tr><td colSpan={6} className="px-2 py-6 text-center text-slate-400">Nessun cliente con questi filtri.</td></tr>
            )}
            {righe.map((r) => (
              <tr key={r.id} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50" onClick={() => apri(r.id)}>
                <td className="px-2 py-1.5 font-medium text-blue-700">{r.nome}</td>
                <td className="px-2 py-1.5 capitalize text-slate-600">{r.s ? meseLungo(r.s.dati.mesi[r.s.dati.mesi.length - 1]) : <span className="normal-case text-slate-400">senza situazione</span>}</td>
                <td className="px-2 py-1.5 text-slate-500">{r.s ? r.s.dati.canali.length : "—"}</td>
                <td className="px-2 py-1.5">
                  {r.s ? (
                    <span className="flex gap-1">
                      {r.bene > 0 && <span className="rounded-full bg-emerald-100 px-1.5 text-xs font-semibold text-emerald-800">{r.bene} bene</span>}
                      {r.attenzione > 0 && <span className="rounded-full bg-amber-100 px-1.5 text-xs font-semibold text-amber-800">{r.attenzione} da curare</span>}
                    </span>
                  ) : "—"}
                </td>
                <td className="px-2 py-1.5">{r.avvisi > 0 ? <span className="rounded-full bg-amber-100 px-2 text-xs font-bold text-amber-800">{r.avvisi}</span> : r.s ? <span className="text-xs text-emerald-700">✓</span> : "—"}</td>
                <td className="px-2 py-1.5 text-xs">
                  {!r.conCartella ? <span className="text-slate-400">cartella non collegata</span> : !fileCaricati ? "…" : r.nuovi.length > 0 ? <span className="rounded-full bg-sky-100 px-2 font-semibold text-sky-800">{r.nuovi.length} da leggere</span> : <span className="text-slate-400">—</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
