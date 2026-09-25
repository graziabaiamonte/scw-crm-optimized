"use client";

// 💶 BANDI A FONDO PERDUTO (25/09/2026, richiesta dell'utente).
//
// L'elenco dei bandi aperti per Piemonte, Lombardia, Liguria, Valle d'Aosta,
// Emilia-Romagna e di quelli nazionali, letto dal registro ufficiale
// incentivi.gov.it (vedi `bandi-server.ts` per la fonte e le regole). Serve
// a informare clienti e potenziali clienti senza perdere tempo su notizie
// non vere: ogni bando porta il link all'ente e la base normativa, e gli
// importi si vedono solo come li scrive la scheda ministeriale.
//
// ⚠️ Il CRM NON dice se un cliente è ammissibile: filtra e basta. Prima di
// proporre un bando si legge la scheda ufficiale.
import { useEffect, useMemo, useState } from "react";
import {
  Landmark,
  RefreshCw,
  ExternalLink,
  Search,
  ChevronDown,
  CalendarClock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Bando } from "@/lib/bandi-server";

const REGIONI = [
  { valore: "Piemonte", etichetta: "Piemonte" },
  { valore: "Lombardia", etichetta: "Lombardia" },
  { valore: "Liguria", etichetta: "Liguria" },
  { valore: "Valle d'Aosta/Vallée d'Aoste", etichetta: "Valle d'Aosta" },
  { valore: "Emilia-Romagna", etichetta: "Emilia-Romagna" },
  { valore: "nazionale", etichetta: "Nazionali" },
];

const PER_CHI = [
  { valore: "", etichetta: "Tutti" },
  { valore: "imprese", etichetta: "Imprese" },
  { valore: "enti", etichetta: "Enti pubblici" },
];

const ENTRO = [
  { valore: 0, etichetta: "Qualsiasi scadenza" },
  { valore: 30, etichetta: "Scadono entro 30 giorni" },
  { valore: 90, etichetta: "Scadono entro 3 mesi" },
];

/** Sotto questa soglia la scadenza si colora: è ora di muoversi. */
const GIORNI_URGENTI = 15;

const eur = (n?: number) =>
  n == null
    ? undefined
    : n.toLocaleString("it-IT", {
        style: "currency",
        currency: "EUR",
        maximumFractionDigits: 0,
      });

const data = (g?: string) =>
  g
    ? new Date(g + "T12:00:00").toLocaleDateString("it-IT", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : undefined;

function giorniA(g?: string): number | null {
  if (!g) return null;
  const oggi = new Date();
  oggi.setHours(0, 0, 0, 0);
  const d = new Date(g + "T00:00:00");
  return Math.round((d.getTime() - oggi.getTime()) / 86_400_000);
}

const regioneBreve = (r: string) => r.replace("/Vallée d'Aoste", "");

const perImprese = (b: Bando) =>
  b.soggetti.some((s) => /impresa|consorzio|rete d|professionist|cooperativ/i.test(s));
const perEnti = (b: Bando) =>
  b.soggetti.some((s) => /ente pubblico|universit/i.test(s));

export default function PaginaBandi() {
  const [bandi, setBandi] = useState<Bando[]>([]);
  const [lettiAt, setLettiAt] = useState<string>();
  const [stato, setStato] = useState<"carico" | "pronto" | "errore">("carico");
  const [errore, setErrore] = useState("");
  const [rilettura, setRilettura] = useState(false);

  const [regioni, setRegioni] = useState<string[]>([]);
  const [perChi, setPerChi] = useState("");
  const [finalita, setFinalita] = useState("");
  const [entro, setEntro] = useState(0);
  const [cerca, setCerca] = useState("");
  const [aperto, setAperto] = useState<string | null>(null);

  async function carica(rileggi = false) {
    if (rileggi) setRilettura(true);
    try {
      const r = await fetch(`/api/bandi${rileggi ? "?rileggi=1" : ""}`, {
        cache: "no-store",
      });
      const d = await r.json();
      if (!d.ok) throw new Error(d.errore || `errore ${r.status}`);
      setBandi(d.bandi);
      setLettiAt(d.lettiAt);
      setStato("pronto");
      setErrore("");
    } catch (e) {
      setErrore(e instanceof Error ? e.message : String(e));
      setStato("errore");
    } finally {
      setRilettura(false);
    }
  }

  useEffect(() => {
    void carica();
  }, []);

  // le finalità che esistono davvero fra i bandi aperti, dalla più comune
  const tutteFinalita = useMemo(() => {
    const conta = new Map<string, number>();
    for (const b of bandi)
      for (const f of b.finalita) conta.set(f, (conta.get(f) ?? 0) + 1);
    return [...conta.entries()].sort((a, b) => b[1] - a[1]).map(([f]) => f);
  }, [bandi]);

  const filtrati = useMemo(() => {
    const q = cerca.trim().toLowerCase();
    return bandi.filter((b) => {
      if (regioni.length > 0) {
        const ok = regioni.some((r) =>
          r === "nazionale" ? b.nazionale : b.regioni.includes(r),
        );
        if (!ok) return false;
      }
      if (perChi === "imprese" && !perImprese(b)) return false;
      if (perChi === "enti" && !perEnti(b)) return false;
      if (finalita && !b.finalita.includes(finalita)) return false;
      if (entro > 0) {
        const g = giorniA(b.chiusura);
        if (g == null || g > entro) return false;
      }
      if (q) {
        const dove = [b.titolo, b.ente, b.descrizione, ...b.settori]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!dove.includes(q)) return false;
      }
      return true;
    });
  }, [bandi, regioni, perChi, finalita, entro, cerca]);

  const attiviFiltri =
    regioni.length > 0 || perChi || finalita || entro > 0 || cerca.trim();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <Landmark className="h-6 w-6" /> Bandi a fondo perduto
          </h1>
          <p className="text-sm text-slate-500">
            Aperti oggi in Piemonte, Lombardia, Liguria, Valle d&apos;Aosta,
            Emilia-Romagna e nazionali · fonte:{" "}
            <a
              href="https://www.incentivi.gov.it"
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              incentivi.gov.it
            </a>{" "}
            (Ministero delle Imprese)
          </p>
        </div>
        <button
          type="button"
          onClick={() => carica(true)}
          disabled={rilettura || stato === "carico"}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          title="Rilegge subito la fonte ufficiale (di solito si aggiorna da sola ogni tre ore)"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", rilettura && "animate-spin")} />
          Aggiorna
        </button>
      </div>

      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        L&apos;elenco filtra, non decide: dimensione, codice ATECO, sede e
        regole «de minimis» li dice solo il bando. Prima di proporlo a un
        cliente, apri il link dell&apos;ente e leggi la scheda ufficiale.
      </p>

      {/* ── I filtri ── */}
      <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap gap-1.5">
          {REGIONI.map((r) => {
            const on = regioni.includes(r.valore);
            return (
              <button
                key={r.valore}
                type="button"
                onClick={() =>
                  setRegioni((v) =>
                    on ? v.filter((x) => x !== r.valore) : [...v, r.valore],
                  )
                }
                className={cn(
                  "rounded-full border px-2.5 py-1 text-xs font-medium",
                  on
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                )}
              >
                {r.etichetta}
              </button>
            );
          })}
        </div>
        <label className="relative block">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={cerca}
              onChange={(e) => setCerca(e.target.value)}
              placeholder="Cerca nel titolo, nell'ente o nella descrizione…"
              className="input py-1.5 pl-8 text-sm"
              aria-label="Cerca fra i bandi"
            />
          </label>
        <div className="grid gap-2 sm:grid-cols-3">
          <select
            value={perChi}
            onChange={(e) => setPerChi(e.target.value)}
            className="input py-1.5 text-sm"
            aria-label="Per chi"
          >
            {PER_CHI.map((p) => (
              <option key={p.valore} value={p.valore}>
                {p.etichetta}
              </option>
            ))}
          </select>
          <select
            value={finalita}
            onChange={(e) => setFinalita(e.target.value)}
            className="input py-1.5 text-sm"
            aria-label="Finalità"
          >
            <option value="">Tutte le finalità</option>
            {tutteFinalita.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </select>
          <select
            value={entro}
            onChange={(e) => setEntro(Number(e.target.value))}
            className="input py-1.5 text-sm"
            aria-label="Scadenza"
          >
            {ENTRO.map((x) => (
              <option key={x.valore} value={x.valore}>
                {x.etichetta}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {stato === "pronto" && (
              <>
                <strong className="text-slate-800">{filtrati.length}</strong>{" "}
                {filtrati.length === 1 ? "bando" : "bandi"}
                {attiviFiltri ? ` su ${bandi.length}` : " aperti"}
              </>
            )}
          </span>
          <span className="flex items-center gap-3">
            {attiviFiltri && (
              <button
                type="button"
                onClick={() => {
                  setRegioni([]);
                  setPerChi("");
                  setFinalita("");
                  setEntro(0);
                  setCerca("");
                }}
                className="underline"
              >
                Togli i filtri
              </button>
            )}
            {lettiAt && (
              <span>
                letti alle{" "}
                {new Date(lettiAt).toLocaleTimeString("it-IT", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            )}
          </span>
        </div>
      </div>

      {/* ── L'elenco ── */}
      {stato === "carico" && (
        <p className="py-10 text-center text-sm text-slate-500">
          Leggo i bandi dal registro del Ministero…
        </p>
      )}
      {stato === "errore" && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-medium">L&apos;elenco dei bandi non è disponibile.</p>
          <p className="mt-1 text-xs">{errore}</p>
          <p className="mt-2 text-xs">
            Nel frattempo si possono consultare direttamente su{" "}
            <a
              className="underline"
              href="https://www.incentivi.gov.it/it/catalogo"
              target="_blank"
              rel="noreferrer"
            >
              incentivi.gov.it
            </a>
            .
          </p>
        </div>
      )}
      {stato === "pronto" && filtrati.length === 0 && (
        <p className="py-10 text-center text-sm text-slate-500">
          Nessun bando aperto con questi filtri.
        </p>
      )}

      <ul className="space-y-2">
        {filtrati.map((b) => (
          <SchedaBando
            key={b.id}
            b={b}
            aperta={aperto === b.id}
            onApri={() => setAperto((v) => (v === b.id ? null : b.id))}
          />
        ))}
      </ul>
    </div>
  );
}

function SchedaBando({
  b,
  aperta,
  onApri,
}: {
  b: Bando;
  aperta: boolean;
  onApri: () => void;
}) {
  const g = giorniA(b.chiusura);
  const urgente = g != null && g <= GIORNI_URGENTI;
  const dove = b.nazionale ? "Tutta Italia" : b.regioni.map(regioneBreve).join(", ");

  return (
    <li className="rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={onApri}
        aria-expanded={aperta}
        className="flex w-full items-start gap-3 px-3 py-2.5 text-left"
      >
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-slate-900">{b.titolo}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {[b.ente, dove, b.finalita.slice(0, 2).join(" · ")]
              .filter(Boolean)
              .join(" — ")}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
              b.chiusura == null
                ? "bg-slate-100 text-slate-600"
                : urgente
                  ? "bg-red-100 text-red-700"
                  : "bg-emerald-50 text-emerald-700",
            )}
          >
            <CalendarClock className="h-3 w-3" />
            {b.chiusura == null
              ? "senza scadenza"
              : g === 0
                ? "scade oggi"
                : g === 1
                  ? "scade domani"
                  : `scade il ${data(b.chiusura)}`}
          </span>
          {b.agevolazioneMax != null && (
            <p className="mt-1 text-[11px] text-slate-500">
              fino a {eur(b.agevolazioneMax)}
            </p>
          )}
        </div>
        <ChevronDown
          className={cn(
            "mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform",
            aperta && "rotate-180",
          )}
        />
      </button>

      {aperta && (
        <div className="space-y-3 border-t border-slate-100 px-3 py-3 text-xs text-slate-700">
          <div className="flex flex-wrap gap-2">
            <a
              href={b.link}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 font-medium text-white hover:bg-slate-800"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Pagina dell&apos;ente
            </a>
            {b.scheda && (
              <a
                href={b.scheda}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Scheda su incentivi.gov.it
              </a>
            )}
          </div>

          <dl className="grid gap-x-4 gap-y-1.5 sm:grid-cols-[max-content_1fr]">
            <Voce nome="Per chi" valore={b.soggetti.join(", ")} />
            <Voce nome="Dimensione" valore={b.dimensioni.join(", ")} />
            <Voce nome="Dove" valore={dove} />
            <Voce nome="Finalità" valore={b.finalita.join(", ")} />
            <Voce nome="Settori" valore={b.settori.join(", ")} />
            <Voce nome="Spese ammesse" valore={b.spese.join(", ")} />
            <Voce
              nome="Periodo"
              valore={
                b.apertura || b.chiusura
                  ? `${b.apertura ? `dal ${data(b.apertura)}` : ""}${b.chiusura ? ` al ${data(b.chiusura)}` : " · scadenza non indicata"}`.trim()
                  : undefined
              }
            />
            <Voce nome="Spesa fino a" valore={eur(b.spesaMax)} />
            <Voce nome="Agevolazione fino a" valore={eur(b.agevolazioneMax)} />
            <Voce nome="Dotazione del bando" valore={eur(b.dotazione)} />
            <Voce nome="Base normativa" valore={b.norma} />
            <Voce nome="Gazzetta Ufficiale" valore={b.gazzetta} />
          </dl>
          <p className="text-[11px] text-slate-400">
            Importi come riportati dalla scheda ministeriale; se un numero non
            è credibile non viene mostrato. Scheda aggiornata dalla fonte il{" "}
            {data(b.aggiornatoIl) ?? "—"}.
          </p>

          {b.descrizione && (
            <p className="whitespace-pre-line leading-relaxed text-slate-600">
              {b.descrizione}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function Voce({ nome, valore }: { nome: string; valore?: string }) {
  if (!valore) return null;
  return (
    <>
      <dt className="font-medium text-slate-500">{nome}</dt>
      <dd className="text-slate-800">{valore}</dd>
    </>
  );
}
