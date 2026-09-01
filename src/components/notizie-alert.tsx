"use client";

// 📰 LA RASSEGNA DEL GIORNO — l'icona in alto, accanto alla sveglia e alla
// campanella (31/08/2026). Serve agli operativi per pescare contenuti
// freschi: newsletter su Brevo e post/reels sui canali di Scalaweb.
//
// È SVINCOLATA DA TUTTO: non tocca preventivi, piani o clienti. Si apre,
// si legge, si copia il link e si va a lavorare.
//
// Le notizie NON stanno nel localStorage e non passano dalla
// sincronizzazione: non sono dati di lavoro, sono una vetrina uguale per
// tutti. Si leggono dalla rotta /api/notizie, che le aggiorna da sé nelle
// finestre delle 9, 13 e 16.
import { useEffect, useRef, useState } from "react";
import { Newspaper, ExternalLink, Copy, Check, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { useChiudiFuori } from "@/lib/chiudi-fuori";

type Notizia = {
  id: string;
  titolo: string;
  link: string;
  fonte: string;
  areaId: string | null;
  quando: string | null;
  motivo: string;
  riprese: number;
  apertaDa: string[];
};
type Area = { id: string; nome: string };

const QUANTE_IN_VETRINA = 10;
/** Il segno «ci sono notizie nuove che non hai ancora guardato». */
const CHIAVE_VISTA = "crm-notizie-viste-al";

const quandoScritto = (iso: string | null): string => {
  if (!iso) return "";
  const ore = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  if (ore < 1) return "adesso";
  if (ore < 24) return `${Math.round(ore)} ore fa`;
  const gg = Math.round(ore / 24);
  return gg === 1 ? "ieri" : `${gg} giorni fa`;
};

export function NotizieAlert() {
  const [aperto, setAperto] = useState(false);
  const [caricando, setCaricando] = useState(false);
  const [notizie, setNotizie] = useState<Notizia[]>([]);
  const [aree, setAree] = useState<Area[]>([]);
  const [area, setArea] = useState<string>(""); // "" = tutte
  const [aggiornataAt, setAggiornataAt] = useState<string | null>(null);
  const [copiato, setCopiato] = useState<string | null>(null);
  const [nuove, setNuove] = useState(false);
  const chiesto = useRef(false);
  // clicca fuori (o Esc) e la tendina si chiude
  const zona = useChiudiFuori<HTMLDivElement>(aperto, () => setAperto(false));

  const carica = async () => {
    setCaricando(true);
    try {
      const r = await fetch("/api/notizie", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      if (!d?.ok) return;
      setNotizie(d.notizie ?? []);
      setAree(d.aree ?? []);
      setAggiornataAt(d.aggiornataAt ?? null);
      // pallino: c'è roba più fresca dell'ultima volta che hai guardato
      const vistaAl = window.localStorage.getItem(CHIAVE_VISTA);
      setNuove(
        !!d.aggiornataAt && (!vistaAl || d.aggiornataAt > vistaAl),
      );
    } catch {
      // la rassegna è un di più: se non risponde, il CRM non se ne accorge
    } finally {
      setCaricando(false);
    }
  };

  // una sola chiamata all'avvio: è lei che fa scattare la finestra del
  // giorno, se non l'ha già fatta qualcun altro
  useEffect(() => {
    if (chiesto.current) return;
    chiesto.current = true;
    void carica();
  }, []);

  const apri = () => {
    const ora = !aperto;
    setAperto(ora);
    if (ora) {
      setNuove(false);
      if (aggiornataAt) window.localStorage.setItem(CHIAVE_VISTA, aggiornataAt);
    }
  };

  const segnaPresa = async (n: Notizia) => {
    setNotizie((v) =>
      v.map((x) =>
        x.id === n.id && !x.apertaDa.includes("tu")
          ? { ...x, apertaDa: [...x.apertaDa, "tu"] }
          : x,
      ),
    );
    try {
      await fetch("/api/notizie", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: n.id }),
      });
    } catch {
      // il segno è una cortesia fra colleghi: se non parte, pazienza
    }
  };

  const copia = async (n: Notizia) => {
    try {
      await navigator.clipboard.writeText(n.link);
      setCopiato(n.id);
      window.setTimeout(() => setCopiato(null), 1800);
      void segnaPresa(n);
    } catch {
      // niente appunti: resta il click sul titolo
    }
  };

  const nomeArea = new Map(aree.map((a) => [a.id, a.nome]));

  // ── LA VETRINA: una per area, a giro ──────────────────────────────────
  // Il punteggio da solo non basta: certi argomenti (l'intelligenza
  // artificiale, per dire) producono dieci notizie al giorno e si
  // mangerebbero tutta la tendina. Quindi si pesca a turno — la migliore
  // della prima area, la migliore della seconda… — e si riparte dal giro
  // dopo. Così in dieci righe ci sono tutte e otto le aree.
  // Scegliendo un'area dalla tendina, invece, si vede solo quella.
  const filtrate = (() => {
    if (area) return notizie.filter((n) => n.areaId === area).slice(0, 20);
    const code = new Map<string, Notizia[]>();
    for (const n of notizie) {
      const k = n.areaId ?? "";
      code.set(k, [...(code.get(k) ?? []), n]);
    }
    const giro = [...code.values()]; // già in ordine di punteggio dentro ognuna
    const scelte: Notizia[] = [];
    for (let i = 0; scelte.length < QUANTE_IN_VETRINA; i++) {
      const prima = scelte.length;
      for (const coda of giro) {
        if (coda[i]) scelte.push(coda[i]);
        if (scelte.length === QUANTE_IN_VETRINA) break;
      }
      if (scelte.length === prima) break; // finite: non c'è altro da pescare
    }
    return scelte;
  })();

  return (
    <div className="relative" ref={zona}>
      <button
        type="button"
        aria-label="Notizie del giorno"
        title="Notizie del giorno"
        onClick={apri}
        className="relative grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
      >
        <Newspaper className="h-5 w-5" />
        {/* pallino discreto: non è un'urgenza come la campanella */}
        {nuove && (
          <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-sky-500 ring-2 ring-white" />
        )}
      </button>

      {aperto && (
        <>
          <div className="absolute right-0 z-40 mt-2 max-h-[80vh] w-[min(34rem,94vw)] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="sticky top-0 z-10 space-y-2 border-b border-slate-100 bg-white px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-800">
                  Notizie del giorno
                </span>
                <span className="flex items-center gap-2">
                  {aggiornataAt && (
                    <span className="text-[11px] text-slate-400">
                      aggiornate {quandoScritto(aggiornataAt)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void carica()}
                    title="Rileggi adesso"
                    aria-label="Rileggi adesso"
                    className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                  >
                    <RefreshCw
                      className={cn("h-3.5 w-3.5", caricando && "animate-spin")}
                    />
                  </button>
                </span>
              </div>
              <select
                value={area}
                onChange={(e) => setArea(e.target.value)}
                aria-label="Area operativa"
                className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
              >
                <option value="">Tutte le aree — le {QUANTE_IN_VETRINA} migliori</option>
                {aree.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nome}
                  </option>
                ))}
              </select>
            </div>

            {filtrate.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-slate-400">
                {caricando
                  ? "Sto leggendo le testate…"
                  : "Nessuna notizia per ora. Torna più tardi: la rassegna si aggiorna alle 9, alle 13 e alle 16."}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {filtrate.map((n) => (
                  <li key={n.id} className="px-3 py-2 hover:bg-slate-50">
                    <a
                      href={n.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void segnaPresa(n)}
                      className="block text-sm font-medium leading-snug text-blue-700 hover:underline"
                    >
                      {n.titolo}
                    </a>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                      {!area && n.areaId && nomeArea.get(n.areaId) && (
                        <span className="rounded-full bg-slate-100 px-1.5 font-medium text-slate-600">
                          {nomeArea.get(n.areaId)}
                        </span>
                      )}
                      <span className="font-medium text-slate-500">{n.fonte}</span>
                      {n.quando && <span>· {quandoScritto(n.quando)}</span>}
                      <span>· {n.motivo}</span>
                      {n.apertaDa.length > 0 && (
                        <span className="rounded-full bg-amber-100 px-1.5 font-medium text-amber-800">
                          già presa da {n.apertaDa.join(", ")}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void copia(n)}
                        title="Copia il link"
                        className="ml-auto inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-slate-500 hover:bg-slate-100"
                      >
                        {copiato === n.id ? (
                          <>
                            <Check className="h-3 w-3" /> copiato
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> copia link
                          </>
                        )}
                      </button>
                      <a
                        href={n.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => void segnaPresa(n)}
                        title="Apri l'articolo"
                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-slate-500 hover:bg-slate-100"
                      >
                        <ExternalLink className="h-3 w-3" /> apri
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <p className="border-t border-slate-100 px-3 py-2 text-[11px] text-slate-400">
              Le testate non si scelgono a mano: si cerca per argomento e chi
              copre quel tema esce da sé. Accanto a ogni notizia c&apos;è
              scritto perché sta lì.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
