"use client";

// 📰 LA RASSEGNA DEL GIORNO — l'icona in alto, accanto alla sveglia e alla
// campanella (31/08/2026, allargata il 01/09). Serve agli operativi per
// pescare contenuti freschi: newsletter su Brevo e post/reels sui canali
// di Scalaweb.
//
// È SVINCOLATA DA TUTTO: non tocca preventivi, piani o clienti. Si apre,
// si legge, si mette da parte quel che serve e si va a lavorare.
//
// IL BATTITO (01/09). Su Vercel gratuito i lavori automatici sono UNO al
// giorno, quindi i tre giri (9, 13, 16) non si possono programmare là: li
// fanno i browser aperti in ufficio. Ogni dieci minuti questo pannello
// chiede «la finestra di adesso è stata fatta?» e, se no, la fa partire.
// Basta che UNA persona abbia il CRM aperto — e il lucchetto sul database
// garantisce che il giro si faccia una volta sola anche se sono in dieci.
//
// Le notizie NON stanno nel localStorage e non passano dalla
// sincronizzazione: non sono dati di lavoro, sono una vetrina uguale per
// tutti.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Newspaper,
  ExternalLink,
  Copy,
  Check,
  RefreshCw,
  Bookmark,
  BookmarkCheck,
  Mail,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useChiudiFuori } from "@/lib/chiudi-fuori";

type Notizia = {
  id: string;
  titolo: string;
  link: string;
  fonte: string;
  areaId: string | null;
  lingua: string;
  quando: string | null;
  motivo: string;
  riprese: number;
  apertaDa: string[];
  tenutaDa: string[];
};
type Area = { id: string; nome: string };

const QUANTE_IN_VETRINA = 10;
/** Tetto per testata nella vetrina: due, poi si passa a un'altra. */
const PER_TESTATA = 2;
/** Ogni quanto si controlla se la finestra del giorno è scoperta. */
const BATTITO_MINUTI = 10;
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
  const [soloTenute, setSoloTenute] = useState(false);
  const [io, setIo] = useState("");
  const [aggiornataAt, setAggiornataAt] = useState<string | null>(null);
  const [copiato, setCopiato] = useState<string | null>(null);
  const [nuove, setNuove] = useState(false);
  const inGiro = useRef(false);
  const zona = useChiudiFuori<HTMLDivElement>(aperto, () => setAperto(false));

  const carica = useCallback(async (): Promise<boolean> => {
    try {
      const r = await fetch("/api/notizie", { cache: "no-store" });
      if (!r.ok) return false;
      const d = await r.json();
      if (!d?.ok) return false;
      setNotizie(d.notizie ?? []);
      setAree(d.aree ?? []);
      setIo(d.io ?? "");
      setAggiornataAt(d.aggiornataAt ?? null);
      const vistaAl = window.localStorage.getItem(CHIAVE_VISTA);
      setNuove(!!d.aggiornataAt && (!vistaAl || d.aggiornataAt > vistaAl));
      return !!d.giroDaFare;
    } catch {
      // la rassegna è un di più: se non risponde, il CRM non se ne accorge
      return false;
    }
  }, []);

  /** Legge; e se la finestra di adesso è scoperta, la fa fare e rilegge. */
  const controlla = useCallback(async () => {
    setCaricando(true);
    try {
      const daFare = await carica();
      if (!daFare || inGiro.current) return;
      inGiro.current = true;
      try {
        await fetch("/api/notizie/giro", { method: "POST" });
        await carica();
      } finally {
        inGiro.current = false;
      }
    } finally {
      setCaricando(false);
    }
  }, [carica]);

  // all'avvio e poi a battito: basta un CRM aperto in ufficio perché i tre
  // giri del giorno si facciano lo stesso
  useEffect(() => {
    void controlla();
    const t = window.setInterval(
      () => void controlla(),
      BATTITO_MINUTI * 60_000,
    );
    return () => window.clearInterval(t);
  }, [controlla]);

  const apri = () => {
    const ora = !aperto;
    setAperto(ora);
    if (ora) {
      setNuove(false);
      if (aggiornataAt) window.localStorage.setItem(CHIAVE_VISTA, aggiornataAt);
    }
  };

  /** I segni sulla notizia: «l'ho aperta io» e «tienila da parte». */
  const segna = async (n: Notizia, cosa: "apri" | "tieni" | "lascia") => {
    setNotizie((v) =>
      v.map((x) => {
        if (x.id !== n.id || !io) return x;
        if (cosa === "apri")
          return x.apertaDa.includes(io)
            ? x
            : { ...x, apertaDa: [...x.apertaDa, io] };
        if (cosa === "tieni")
          return x.tenutaDa.includes(io)
            ? x
            : { ...x, tenutaDa: [...x.tenutaDa, io] };
        return { ...x, tenutaDa: x.tenutaDa.filter((p) => p !== io) };
      }),
    );
    try {
      await fetch("/api/notizie", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: n.id, cosa }),
      });
    } catch {
      // il segno è una cortesia fra colleghi: se non parte, pazienza
    }
  };

  /** Il blocco da incollare: titolo, testata e link. */
  const blocco = (elenco: Notizia[]) =>
    elenco.map((n) => `${n.titolo}\n${n.fonte} — ${n.link}`).join("\n\n");

  const negliAppunti = async (testo: string, segno: string) => {
    try {
      await navigator.clipboard.writeText(testo);
      setCopiato(segno);
      window.setTimeout(() => setCopiato(null), 1800);
      return true;
    } catch {
      return false; // niente appunti: restano i link cliccabili
    }
  };

  const nomeArea = new Map(aree.map((a) => [a.id, a.nome]));
  const tenute = notizie.filter((n) => n.tenutaDa.length > 0);

  // ── LA VETRINA ────────────────────────────────────────────────────────
  // Due regole, e servono tutte e due. ① UNA PER AREA A GIRO: certi
  // argomenti (l'intelligenza artificiale) producono dieci notizie al
  // giorno e si mangerebbero la tendina. ② AL MASSIMO DUE PER TESTATA:
  // altrimenti, per quanto si cerchi per argomento, finiamo comunque
  // legati ai soliti tre portali.
  const filtrate = (() => {
    if (soloTenute) return tenute;
    if (area) return notizie.filter((n) => n.areaId === area).slice(0, 20);
    const code = new Map<string, Notizia[]>();
    for (const n of notizie) {
      const k = n.areaId ?? "";
      code.set(k, [...(code.get(k) ?? []), n]);
    }
    const giro = [...code.values()]; // già in ordine di punteggio dentro ognuna
    const scelte: Notizia[] = [];
    const quanteDellaTestata = new Map<string, number>();
    for (let i = 0; scelte.length < QUANTE_IN_VETRINA; i++) {
      const prima = scelte.length;
      let restaRoba = false;
      for (const coda of giro) {
        const n = coda[i];
        if (!n) continue;
        restaRoba = true;
        const quante = quanteDellaTestata.get(n.fonte) ?? 0;
        if (quante >= PER_TESTATA) continue;
        quanteDellaTestata.set(n.fonte, quante + 1);
        scelte.push(n);
        if (scelte.length === QUANTE_IN_VETRINA) break;
      }
      if (!restaRoba && scelte.length === prima) break; // finite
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
                  onClick={() => void controlla()}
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

            <div className="flex items-center gap-2">
              <select
                value={area}
                onChange={(e) => {
                  setArea(e.target.value);
                  setSoloTenute(false);
                }}
                aria-label="Area operativa"
                disabled={soloTenute}
                className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 disabled:bg-slate-50 disabled:text-slate-400"
              >
                <option value="">
                  Tutte le aree — le {QUANTE_IN_VETRINA} migliori
                </option>
                {aree.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nome}
                  </option>
                ))}
              </select>
              {/* IL CESTINO DELLA SETTIMANA: quello che si mette da parte non
                  viene buttato dalla pulizia, e il venerdì è già lì. */}
              <button
                type="button"
                onClick={() => setSoloTenute((v) => !v)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium",
                  soloTenute
                    ? "border-amber-300 bg-amber-50 text-amber-800"
                    : "border-slate-200 text-slate-500 hover:bg-slate-50",
                )}
              >
                <BookmarkCheck className="h-3.5 w-3.5" />
                Da parte
                {tenute.length > 0 && (
                  <span className="rounded-full bg-white/70 px-1">
                    {tenute.length}
                  </span>
                )}
              </button>
            </div>

            {soloTenute && tenute.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void negliAppunti(blocco(tenute), "tutte")}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  {copiato === "tutte" ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> copiate tutte
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copia tutte
                    </>
                  )}
                </button>
                <span className="text-[11px] text-slate-400">
                  titolo, testata e link — da incollare nel modello Brevo
                </span>
              </div>
            )}
          </div>

          {filtrate.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-slate-400">
              {caricando
                ? "Sto leggendo le testate…"
                : soloTenute
                  ? "Non hai messo da parte niente. Il segnalibro su una notizia la salva qui: non la butta la pulizia settimanale."
                  : "Nessuna notizia per ora. La rassegna si aggiorna alle 9, alle 13 e alle 16."}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filtrate.map((n) => {
                const tenuta = !!io && n.tenutaDa.includes(io);
                return (
                  <li key={n.id} className="px-3 py-2 hover:bg-slate-50">
                    <a
                      href={n.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void segna(n, "apri")}
                      className="block text-sm font-medium leading-snug text-blue-700 hover:underline"
                    >
                      {n.titolo}
                    </a>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                      {!area && !soloTenute && n.areaId && nomeArea.get(n.areaId) && (
                        <span className="rounded-full bg-slate-100 px-1.5 font-medium text-slate-600">
                          {nomeArea.get(n.areaId)}
                        </span>
                      )}
                      {/* EN: arriva dal giro in inglese, va adattata prima
                          di pubblicarla — meglio saperlo a colpo d'occhio */}
                      {n.lingua === "en" && (
                        <span className="rounded-full bg-violet-100 px-1.5 font-semibold text-violet-700">
                          EN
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

                      <span className="ml-auto flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => void segna(n, tenuta ? "lascia" : "tieni")}
                          title={
                            tenuta
                              ? "Non tenerla più da parte"
                              : "Tienila da parte per la newsletter"
                          }
                          className={cn(
                            "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium hover:bg-slate-100",
                            tenuta ? "text-amber-600" : "text-slate-500",
                          )}
                        >
                          {tenuta ? (
                            <BookmarkCheck className="h-3 w-3" />
                          ) : (
                            <Bookmark className="h-3 w-3" />
                          )}
                          {tenuta ? "da parte" : "tieni"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void negliAppunti(blocco([n]), n.id);
                            void segna(n, "apri");
                          }}
                          title="Copia titolo, testata e link"
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-slate-500 hover:bg-slate-100"
                        >
                          {copiato === n.id ? (
                            <>
                              <Check className="h-3 w-3" /> copiato
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> copia
                            </>
                          )}
                        </button>
                        {/* IN NEWSLETTER: l'oggetto lo porta l'indirizzo, il
                            testo no — il corpo si compone nel modello Brevo,
                            quindi la notizia parte negli appunti. */}
                        <Link
                          href={`/newsletter?nuova=1&oggetto=${encodeURIComponent(n.titolo)}`}
                          onClick={() => {
                            void negliAppunti(blocco([n]), n.id);
                            void segna(n, "apri");
                          }}
                          title="Apri una campagna con questo titolo (la notizia va negli appunti)"
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-slate-500 hover:bg-slate-100"
                        >
                          <Mail className="h-3 w-3" /> newsletter
                        </Link>
                        <a
                          href={n.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => void segna(n, "apri")}
                          title="Apri l'articolo"
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium text-slate-500 hover:bg-slate-100"
                        >
                          <ExternalLink className="h-3 w-3" /> apri
                        </a>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <p className="border-t border-slate-100 px-3 py-2 text-[11px] text-slate-400">
            Le testate non si scelgono a mano: si cerca per argomento, chi
            copre quel tema esce da sé e a ogni giro si dà spazio a portali
            diversi. Accanto a ogni notizia c&apos;è scritto perché sta lì.
          </p>
        </div>
      )}
    </div>
  );
}
