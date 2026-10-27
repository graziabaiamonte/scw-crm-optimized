"use client";

// 📅 SCADENZIARIO (10/10/2026, richiesta dell'utente) — solo per Stefano.
// «L'obiettivo è non perdersi più nessuna scadenza.» È la pagina che usava
// fuori dal CRM, portata dentro: le scadenze del periodo (con gli arretrati
// in cima), la spunta col riferimento del pagamento, le attività ricorrenti
// e l'export. In più, ogni scadenza intestata a una persona del team finisce
// come COMPITO nel suo calendario (vedi lib/scadenziario.ts).
import { useMemo, useState } from "react";
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Minus,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useChiSei, useTeam } from "@/lib/team-store";
import { useContatti } from "@/lib/contatti-store";
import { usePersone } from "@/lib/persone-store";
import { ComboRicerca } from "@/components/combo-ricerca";
import { ComboAzienda } from "@/components/combo-azienda";
import {
  STEFANO_ID,
  AREE_SCADENZE,
  FREQUENZE,
  GIORNI_AVANTI,
  useAttivitaScadenze,
  useEsecuzioniScadenze,
  occorrenze,
  daCompletare,
  mappaEsecuzioni,
  salvaAttivita,
  eliminaAttivita,
  segnaFatto,
  segnaNonDovuto,
  annullaSpunta,
  ripristinaEsecuzione,
  salvaDettagliSpunta,
  esportaJson,
  esportaCsv,
  oggi0,
  addDays,
  diffDays,
  dowOf,
  ymd,
  parseYmd,
  type AttivitaScadenza,
  type Frequenza,
  type Occorrenza,
} from "@/lib/scadenziario";

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const MESI_B = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const GIORNI = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"];
const GIORNI_B = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"];
const eur = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const num2 = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmtLong = (d: Date) => `${GIORNI[dowOf(d) - 1]} ${d.getDate()} ${MESI[d.getMonth()]} ${d.getFullYear()}`;
const fmtShort = (d: Date) => `${GIORNI_B[dowOf(d) - 1]} ${d.getDate()} ${MESI_B[d.getMonth()]}`;

/** «1.250,00» → 1250; vuoto → null; non valido → NaN */
function parseImp(v: string): number | null {
  let s = String(v ?? "").trim().replace(/€|\s/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

type Vista = "oggi" | "settimana" | "mese" | "trimestre";
function periodo(vista: Vista, anchor: Date): [Date, Date] {
  const y = anchor.getFullYear();
  const m = anchor.getMonth();
  if (vista === "oggi") return [new Date(y, m, anchor.getDate()), new Date(y, m, anchor.getDate())];
  if (vista === "settimana") {
    const f = addDays(new Date(y, m, anchor.getDate()), -(dowOf(anchor) - 1));
    return [f, addDays(f, 6)];
  }
  if (vista === "mese") return [new Date(y, m, 1), new Date(y, m + 1, 0)];
  const q = Math.floor(m / 3);
  return [new Date(y, q * 3, 1), new Date(y, q * 3 + 3, 0)];
}
function sposta(vista: Vista, anchor: Date, dir: number): Date {
  if (vista === "oggi") return addDays(anchor, dir);
  if (vista === "settimana") return addDays(anchor, 7 * dir);
  return new Date(anchor.getFullYear(), anchor.getMonth() + (vista === "mese" ? 1 : 3) * dir, 1);
}
function etichetta(vista: Vista, from: Date, to: Date): string {
  if (vista === "oggi") return cap(fmtLong(from));
  if (vista === "settimana")
    return from.getMonth() === to.getMonth()
      ? `${from.getDate()}–${to.getDate()} ${MESI[to.getMonth()]} ${to.getFullYear()}`
      : `${from.getDate()} ${MESI_B[from.getMonth()]} – ${to.getDate()} ${MESI_B[to.getMonth()]} ${to.getFullYear()}`;
  if (vista === "mese") return `${cap(MESI[from.getMonth()])} ${from.getFullYear()}`;
  return `${Math.floor(from.getMonth() / 3) + 1}° trimestre ${from.getFullYear()} · ${MESI_B[from.getMonth()]}–${MESI_B[to.getMonth()]}`;
}
function gTxt(g?: number) {
  const n = Number(g);
  if (n >= 31) return "l'ultimo giorno";
  return [1, 8, 11].includes(n) ? `l'${n}` : `il ${n}`;
}
function regola(a: AttivitaScadenza): string {
  const mesi = (a.mesi ?? []).map(Number);
  const ml = mesi.map((m) => MESI_B[m - 1]).join(", ");
  const dow = Number(a.giornoSettimana) || 1;
  switch (a.frequenza) {
    case "mensile":
      return mesi.length ? `${gTxt(a.giorno)} di ${ml}` : `Ogni mese, ${gTxt(a.giorno)}`;
    case "trimestrale":
      return mesi.length ? `Ogni trimestre, ${gTxt(a.giorno)} di ${ml}` : "Trimestrale, mesi da scegliere";
    case "annuale":
      if (mesi.length === 1)
        return Number(a.giorno) >= 31
          ? `Ogni anno, l'ultimo giorno di ${MESI[mesi[0] - 1]}`
          : `Ogni anno, ${gTxt(a.giorno)} ${MESI[mesi[0] - 1]}`;
      return mesi.length ? `Ogni anno, ${gTxt(a.giorno)} di ${ml}` : "Annuale, data da inserire";
    case "settimanale":
      return `Ogni ${GIORNI[dow - 1]}`;
    case "mensile_nth": {
      const fem = dow === 7;
      const n = Number(a.nth) || 1;
      const w: Record<string, string> = {
        "1": fem ? "La prima" : "Il primo",
        "2": fem ? "La seconda" : "Il secondo",
        "3": fem ? "La terza" : "Il terzo",
        "4": fem ? "La quarta" : "Il quarto",
        "-1": fem ? "L'ultima" : "L'ultimo",
      };
      return `${w[String(n)]} ${GIORNI[dow - 1]} del mese`;
    }
    case "una_tantum":
      return a.data ? `Una volta, ${fmtLong(parseYmd(a.data))}` : "Una volta, data da inserire";
    default:
      return "Data da definire";
  }
}

export default function ScadenziarioPage() {
  const chiSei = useChiSei();
  const [tab, setTab] = useState<"scadenze" | "attivita" | "esporta">("scadenze");
  const [inModifica, setInModifica] = useState<AttivitaScadenza | null | "nuova">(null);
  const [toast, setToast] = useState<{ testo: string; annulla?: () => void } | null>(null);
  const avvisa = (testo: string, annulla?: () => void) => {
    setToast({ testo, annulla });
    window.setTimeout(() => setToast((t) => (t?.testo === testo ? null : t)), annulla ? 6500 : 4000);
  };

  if (chiSei?.id !== STEFANO_ID)
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
        Lo scadenziario è personale e non è disponibile per questo profilo.
      </div>
    );

  const apriEditor = (a: AttivitaScadenza | null) => {
    setInModifica(a ?? "nuova");
    setTab("attivita");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-slate-900">
            <CalendarClock className="h-5 w-5" /> Scadenziario
          </h1>
          <p className="text-xs text-slate-500">
            Fisco, commercialista, banca, fornitori, vendite e team. Spunta quando
            è fatto: il resto resta in vista finché non lo chiudi. Le scadenze
            intestate a qualcuno compaiono come compito nel suo calendario
            (prossimi {GIORNI_AVANTI} giorni).
          </p>
        </div>
        <span className="text-xs text-slate-400">{cap(fmtLong(oggi0()))}</span>
      </div>

      <nav className="flex gap-1 border-b border-slate-200">
        {(
          [
            ["scadenze", "Scadenze"],
            ["attivita", "Attività ricorrenti"],
            ["esporta", "Esporta"],
          ] as const
        ).map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={cn(
              "-mb-px border-b-2 px-3 py-1.5 text-sm font-medium",
              tab === k
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-800",
            )}
          >
            {l}
          </button>
        ))}
      </nav>

      {tab === "scadenze" && <Scadenze onModifica={apriEditor} avvisa={avvisa} />}
      {tab === "attivita" && (
        <Attivita
          inModifica={inModifica}
          setInModifica={setInModifica}
          avvisa={avvisa}
        />
      )}
      {tab === "esporta" && <Esporta />}

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white shadow-lg md:bottom-6">
          <span>{toast.testo}</span>
          {toast.annulla && (
            <button
              type="button"
              onClick={() => {
                toast.annulla?.();
                setToast(null);
              }}
              className="font-semibold underline"
            >
              Annulla
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── SCADENZE ────────────────────────────────────────────────────────────
function Scadenze({
  onModifica,
  avvisa,
}: {
  onModifica: (a: AttivitaScadenza) => void;
  avvisa: (t: string, annulla?: () => void) => void;
}) {
  const attivita = useAttivitaScadenze();
  const esecuzioni = useEsecuzioniScadenze();
  const team = useTeam();
  const chiSei = useChiSei();
  const exe = useMemo(() => mappaEsecuzioni(esecuzioni), [esecuzioni]);
  const [vista, setVista] = useState<Vista>("mese");
  const [anchor, setAnchor] = useState(oggi0());
  const [area, setArea] = useState("Tutte");
  const [resp, setResp] = useState("Tutti");
  const [aperta, setAperta] = useState<string | null>(null);

  const t0 = oggi0();
  const [from, to] = periodo(vista, anchor);
  const corrente = from <= t0 && t0 <= to;
  const passato = to < t0;

  // riepilogo
  let ritardo = 0;
  let prossimi = 0;
  for (const a of attivita)
    for (const o of occorrenze(a, addDays(t0, -365), addDays(t0, 7), exe)) {
      if (o.status === "late") ritardo++;
      else if (o.status === "today" || o.status === "soon") prossimi++;
    }
  let tot = 0;
  let fatte = 0;
  for (const a of attivita)
    for (const o of occorrenze(a, from, to, exe)) {
      if (o.status === "non_dovuto") continue;
      tot++;
      if (o.status === "fatto") fatte++;
    }
  const conta = (v: Vista) => {
    const [f, tt] = periodo(v, t0);
    let n = 0;
    for (const a of attivita)
      for (const o of occorrenze(a, f, tt, exe))
        if (o.status !== "fatto" && o.status !== "non_dovuto") n++;
    return n;
  };

  // elenco
  let occ: Occorrenza[] = [];
  for (const a of attivita) occ.push(...occorrenze(a, from, to, exe));
  if (corrente)
    for (const a of attivita)
      for (const o of occorrenze(a, addDays(t0, -365), addDays(from, -1), exe))
        if (o.status === "late") occ.push(o);
  occ = occ
    .filter(
      (o) =>
        (area === "Tutte" || o.a.area === area) &&
        (resp === "Tutti" || (o.a.responsabileNome ?? "") === resp),
    )
    .sort((x, y) => x.date.getTime() - y.date.getTime() || x.a.titolo.localeCompare(y.a.titolo, "it"));
  const per = (s: string) => occ.filter((o) => o.status === s);
  const gruppi: [string, string, Occorrenza[]][] = [];
  if (per("late").length) gruppi.push(["late", passato ? "Non fatte" : "In ritardo", per("late")]);
  if (per("today").length) gruppi.push(["today", "Oggi", per("today")]);
  const aperte = [...per("soon"), ...per("later")];
  if (corrente && vista !== "settimana") {
    if (per("soon").length) gruppi.push(["soon", "Prossimi 7 giorni", per("soon")]);
    if (per("later").length) gruppi.push(["later", vista === "mese" ? "Più avanti nel mese" : "Più avanti", per("later")]);
  } else if (aperte.length) gruppi.push(["later", corrente ? "Nei prossimi giorni" : "Da fare", aperte]);
  const chiuse = [...per("fatto"), ...per("non_dovuto")];
  if (chiuse.length) gruppi.push(["done", "Fatto", chiuse]);

  const aree = ["Tutte", ...AREE_SCADENZE.filter((x) => attivita.some((a) => a.area === x))];
  const responsabili = [...new Set(attivita.map((a) => a.responsabileNome ?? "").filter(Boolean))].sort();
  const incomplete = attivita.filter(daCompletare);

  return (
    <div className="space-y-3">
      {/* riepilogo */}
      <div className="grid grid-cols-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-200 text-slate-900 [&>div]:bg-white" style={{ gap: 1 }}>
        <div className="px-3 py-2">
          <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">In ritardo</span>
          <span className={cn("text-2xl font-bold tabular-nums", ritardo && "text-red-600")}>{ritardo}</span>
        </div>
        <div className="px-3 py-2">
          <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">Entro 7 giorni</span>
          <span className="text-2xl font-bold tabular-nums">{prossimi}</span>
        </div>
        <div className="px-3 py-2">
          <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-500">
            {vista === "mese" ? MESI[from.getMonth()] : vista}: fatte
          </span>
          <span className="text-2xl font-bold tabular-nums">
            {fatte}
            <small className="text-sm font-medium text-slate-400"> di {tot}</small>
          </span>
          <div className="mt-1 h-1.5 overflow-hidden rounded bg-slate-100">
            <i className="block h-full rounded bg-slate-900" style={{ width: `${tot ? Math.round((fatte / tot) * 100) : 0}%` }} />
          </div>
        </div>
      </div>

      <AggiungiAlVolo team={team} chiSeiId={chiSei?.id} avvisa={avvisa} />

      {/* periodo */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          {(["oggi", "settimana", "mese", "trimestre"] as Vista[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => {
                setVista(v);
                setAnchor(oggi0());
                setAperta(null);
              }}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-semibold capitalize",
                vista === v ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-800",
              )}
            >
              {v} <span className="font-mono text-[10px] opacity-70">{conta(v)}</span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Periodo precedente" onClick={() => setAnchor(sposta(vista, anchor, -1))} className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 bg-white hover:bg-slate-50">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" aria-label="Periodo successivo" onClick={() => setAnchor(sposta(vista, anchor, 1))} className="grid h-7 w-7 place-items-center rounded-md border border-slate-200 bg-white hover:bg-slate-50">
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="ml-1 text-sm font-semibold text-slate-800">{etichetta(vista, from, to)}</span>
          {!corrente && (
            <button type="button" onClick={() => setAnchor(oggi0())} className="ml-1 text-xs text-slate-500 underline">
              Torna a oggi
            </button>
          )}
        </div>
      </div>

      {/* filtri */}
      <div className="flex flex-wrap items-center gap-1.5">
        {aree.map((x) => (
          <button
            key={x}
            type="button"
            onClick={() => setArea(x)}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-xs font-medium",
              area === x ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:text-slate-900",
            )}
          >
            {x}
          </button>
        ))}
        {responsabili.length > 0 && (
          <select value={resp} onChange={(e) => setResp(e.target.value)} className="ml-auto rounded-full border border-slate-200 bg-white px-2 py-0.5 text-xs">
            <option value="Tutti">Tutti i responsabili</option>
            {responsabili.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        )}
      </div>

      {incomplete.length > 0 && (
        <div className="rounded-lg border border-dashed border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <b>Da completare.</b> Queste attività non hanno ancora una data, quindi non compaiono:
          {incomplete.map((a) => (
            <div key={a.id} className="mt-1 flex items-center justify-between gap-2">
              <span>{a.titolo}</span>
              <button type="button" onClick={() => onModifica(a)} className="rounded border border-amber-300 bg-white px-2 py-0.5 font-medium">
                Imposta la data
              </button>
            </div>
          ))}
        </div>
      )}

      {attivita.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          <b className="block text-slate-800">Ancora nessuna scadenza.</b>
          Scrivi la prima in «Aggiungi al volo» qui sopra, oppure crea quelle ricorrenti in «Attività ricorrenti».
        </div>
      ) : gruppi.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          <b className="block text-slate-800">{corrente ? "Niente in scadenza in questo periodo." : "Nessuna scadenza in questo periodo."}</b>
          {area !== "Tutte" || resp !== "Tutti" ? "Prova a togliere i filtri." : "Usa le frecce per spostarti avanti o indietro."}
        </div>
      ) : (
        gruppi.map(([id, titolo, items]) => (
          <section key={id}>
            <h3 className={cn("mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide", id === "late" ? "text-red-600" : "text-slate-500")}>
              {titolo} <span className="font-mono font-normal">{items.length}</span>
            </h3>
            <ol className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
              {items.map((o) => (
                <RigaScadenza
                  key={o.key}
                  o={o}
                  vista={vista}
                  dentro={o.date >= from && o.date <= to}
                  aperta={aperta === o.key}
                  onApri={() => setAperta(aperta === o.key ? null : o.key)}
                  onModifica={() => onModifica(o.a)}
                  avvisa={avvisa}
                />
              ))}
            </ol>
          </section>
        ))
      )}
    </div>
  );
}

function RigaScadenza({
  o,
  vista,
  dentro,
  aperta,
  onApri,
  onModifica,
  avvisa,
}: {
  o: Occorrenza;
  vista: Vista;
  dentro: boolean;
  aperta: boolean;
  onApri: () => void;
  onModifica: () => void;
  avvisa: (t: string, annulla?: () => void) => void;
}) {
  const fatto = o.status === "fatto";
  const saltato = o.status === "non_dovuto";
  const t0 = oggi0();
  const importo = o.exec?.importo ?? o.a.importo;
  const [rif, setRif] = useState(o.exec?.riferimento ?? "");
  const [imp, setImp] = useState(importo != null ? num2.format(importo) : "");
  const [nota, setNota] = useState(o.exec?.nota ?? "");

  const fai = (dettagli?: boolean) => {
    const n = dettagli ? parseImp(imp) : undefined;
    if (dettagli && Number.isNaN(n)) return avvisa("Importo non valido: usa un numero, es. 1.250,00");
    segnaFatto(o, dettagli ? { riferimento: rif, importo: n as number | null, nota } : undefined);
    avvisa(`Fatto: ${o.a.titolo}`, () => annullaSpunta({ ...o, status: "fatto" }));
  };

  let stato: React.ReactNode = null;
  if (fatto) {
    const fd = o.exec?.fattoIl ? new Date(o.exec.fattoIl) : null;
    stato = (
      <span className="inline-flex -rotate-6 flex-col items-center rounded border-2 border-indigo-600 px-1.5 text-[11px] font-black uppercase leading-none tracking-widest text-indigo-600">
        Fatto
        {fd && <small className="font-mono text-[9px] font-normal normal-case tracking-normal">{`${String(fd.getDate()).padStart(2, "0")}.${String(fd.getMonth() + 1).padStart(2, "0")}`}</small>}
      </span>
    );
  } else if (saltato) stato = <span className="rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[11px] font-semibold text-slate-500">Non dovuto</span>;
  else if (o.status === "late") {
    const n = -diffDays(o.date, t0);
    stato = <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">In ritardo · {n} {n === 1 ? "giorno" : "gg"}</span>;
  } else if (o.status === "today") stato = <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">Oggi</span>;
  else if (o.status === "soon") {
    const n = diffDays(o.date, t0);
    stato = <span className="text-[11px] font-bold text-amber-700">{n === 1 ? "Domani" : `Tra ${n} gg`}</span>;
  }

  return (
    <li className="px-1.5 py-1">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => (fatto || saltato ? onApri() : fai())}
          title={fatto || saltato ? "Dettagli" : "Segna come fatto"}
          className={cn(
            "grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition-colors",
            fatto
              ? "border-indigo-600 bg-indigo-600 text-white"
              : saltato
                ? "border-dashed border-slate-300 text-slate-400"
                : o.status === "late"
                  ? "border-red-400 text-transparent hover:bg-indigo-50 hover:text-indigo-600"
                  : o.status === "today"
                    ? "border-amber-400 text-transparent hover:bg-indigo-50 hover:text-indigo-600"
                    : "border-slate-300 text-transparent hover:border-indigo-500 hover:bg-indigo-50 hover:text-indigo-600",
          )}
        >
          {saltato ? <Minus className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
        </button>
        <span className="flex w-9 shrink-0 flex-col items-center font-mono leading-none">
          <span className={cn("text-base", o.status === "late" && "text-red-600")}>{o.date.getDate()}</span>
          <span className="text-[9px] uppercase text-slate-400">
            {vista !== "trimestre" && dentro ? GIORNI_B[dowOf(o.date) - 1] : MESI_B[o.date.getMonth()]}
          </span>
        </span>
        <button type="button" onClick={onApri} className="min-w-0 flex-1 rounded px-1 py-0.5 text-left hover:bg-slate-50">
          <span className={cn("block truncate text-sm font-semibold", (fatto || saltato) && "font-medium text-slate-400")}>{o.a.titolo}</span>
          <span className="flex flex-wrap gap-x-2 text-[11px] text-slate-500">
            <span>{o.a.area}</span>
            {nomeCollegamento(o.a) && <span className="text-slate-700">{nomeCollegamento(o.a)}</span>}
            {o.a.responsabileNome && <span>{o.a.responsabileNome}</span>}
            {importo != null && <span className="font-mono text-slate-800">{eur.format(importo)}</span>}
            {fatto && o.exec?.riferimento && <span>Rif. {o.exec.riferimento}</span>}
            {fatto && o.a.provaRichiesta && !o.exec?.riferimento && <span className="font-semibold text-amber-700">manca il riferimento</span>}
            {(fatto || saltato) && o.exec?.fattoDaNome && o.exec.fattoDaId !== STEFANO_ID && <span>da {o.exec.fattoDaNome}</span>}
          </span>
        </button>
        <span className="shrink-0 pr-1">{stato}</span>
      </div>

      {aperta && (
        <div className="ml-[4.25rem] mt-1 space-y-2 rounded-lg bg-slate-50 p-2.5 text-xs">
          <p className="text-slate-500">
            {regola(o.a)} · scadenza {fmtLong(o.date)}
          </p>
          {o.a.note && <p className="text-slate-500">{o.a.note}</p>}
          {!saltato && (
            <div className="grid gap-2 sm:grid-cols-3">
              <label className="flex flex-col gap-0.5 font-medium text-slate-500 sm:col-span-2">
                {o.a.provaRichiesta ? "Riferimento di pagamento (richiesto)" : "Riferimento o prova"}
                <input value={rif} onChange={(e) => setRif(e.target.value)} placeholder="CRO, protocollo F24, n. ricevuta" className="rounded-md border border-slate-300 bg-white px-2 py-1 font-normal text-slate-800" />
              </label>
              <label className="flex flex-col gap-0.5 font-medium text-slate-500">
                Importo €
                <input value={imp} onChange={(e) => setImp(e.target.value)} inputMode="decimal" placeholder="0,00" className="rounded-md border border-slate-300 bg-white px-2 py-1 font-normal text-slate-800" />
              </label>
              <label className="flex flex-col gap-0.5 font-medium text-slate-500 sm:col-span-3">
                Nota
                <input value={nota} onChange={(e) => setNota(e.target.value)} className="rounded-md border border-slate-300 bg-white px-2 py-1 font-normal text-slate-800" />
              </label>
            </div>
          )}
          <div className="flex flex-wrap gap-1.5">
            {fatto ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const n = parseImp(imp);
                    if (Number.isNaN(n)) return avvisa("Importo non valido: usa un numero, es. 1.250,00");
                    salvaDettagliSpunta(o.key, { riferimento: rif, importo: n, nota });
                    onApri();
                    avvisa("Dettagli salvati");
                  }}
                  className="rounded-md bg-slate-900 px-2.5 py-1 font-semibold text-white"
                >
                  Salva dettagli
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const prima = annullaSpunta(o);
                    onApri();
                    avvisa("Spunta annullata", prima ? () => ripristinaEsecuzione(prima) : undefined);
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold"
                >
                  Annulla la spunta
                </button>
              </>
            ) : saltato ? (
              <button
                type="button"
                onClick={() => {
                  annullaSpunta(o);
                  onApri();
                }}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold"
              >
                Torna da fare
              </button>
            ) : (
              <>
                <button type="button" onClick={() => fai(true)} className="rounded-md bg-indigo-600 px-2.5 py-1 font-semibold text-white">
                  Segna fatto
                </button>
                <button
                  type="button"
                  onClick={() => {
                    segnaNonDovuto(o);
                    onApri();
                    avvisa("Segnato come non dovuto per questo periodo", () => annullaSpunta({ ...o, status: "non_dovuto" }));
                  }}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 font-semibold"
                >
                  Non dovuto questa volta
                </button>
              </>
            )}
            <button type="button" onClick={onModifica} className="rounded-md px-2.5 py-1 font-medium text-slate-500 hover:bg-slate-200">
              Modifica attività
            </button>
            <button type="button" onClick={onApri} className="ml-auto rounded-md px-2.5 py-1 font-medium text-slate-500 hover:bg-slate-200">
              Chiudi
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

function SceltaResponsabile({
  value,
  onChange,
  team,
  className,
}: {
  value: string;
  onChange: (id: string) => void;
  team: { id: string; nome: string }[];
  className?: string;
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={className}>
      <option value="">— nessuno (niente compito) —</option>
      {team.map((p) => (
        <option key={p.id} value={p.id}>
          {p.nome}
        </option>
      ))}
    </select>
  );
}

// ── COLLEGATA A (10/10/2026) ─────────────────────────────────────────────
// Come nel resto del CRM: la scadenza si lega a un'azienda o a un contatto
// (e il compito nel calendario se lo porta dietro), oppure a una descrizione
// libera («Studio commercialista», «Agenzia delle Entrate»…).
type Collegamento = { tipo: "azienda" | "contatto" | "libera"; id: string; testo: string };

const collegamentoDi = (a?: AttivitaScadenza | null): Collegamento =>
  a?.collegatoTipo === "contatto"
    ? { tipo: "contatto", id: a.collegatoId ?? "", testo: "" }
    : a?.collegatoTipo === "azienda"
      ? { tipo: "azienda", id: a.collegatoId ?? "", testo: "" }
      : a?.controparte
        ? { tipo: "libera", id: "", testo: a.controparte }
        : { tipo: "azienda", id: "", testo: "" };

const nomeCollegamento = (a: AttivitaScadenza) => a.collegatoNome ?? a.controparte ?? "";

/** I campi da salvare sull'attività: tutti, così cambiando tipo il vecchio va via. */
function useDatiCollegamento() {
  const aziende = useContatti();
  const persone = usePersone();
  return (c: Collegamento): Partial<AttivitaScadenza> => {
    const vuoto = {
      collegatoTipo: undefined,
      collegatoId: undefined,
      collegatoNome: undefined,
      aziendaId: undefined,
      aziendaNome: undefined,
      controparte: undefined,
    };
    const nomeAzienda = (id?: string) => {
      const x = aziende.find((y) => y.id === id);
      return x ? x.azienda || x.nome : undefined;
    };
    if (c.tipo === "libera") return { ...vuoto, controparte: c.testo.trim() || undefined };
    if (c.tipo === "azienda") {
      const nome = nomeAzienda(c.id);
      if (!nome) return vuoto;
      return { ...vuoto, collegatoTipo: "azienda", collegatoId: c.id, collegatoNome: nome, aziendaId: c.id, aziendaNome: nome };
    }
    const p = persone.find((y) => y.id === c.id);
    if (!p) return vuoto;
    const azNome = nomeAzienda(p.aziendaId);
    const az = azNome ?? p.aziendaNome;
    return {
      ...vuoto,
      collegatoTipo: "contatto",
      collegatoId: p.id,
      collegatoNome: az ? `${p.nome} · ${az}` : p.nome,
      aziendaId: azNome ? p.aziendaId : undefined,
      aziendaNome: az,
    };
  };
}

function SceltaCollegamento({
  value,
  onChange,
  campo,
}: {
  value: Collegamento;
  onChange: (c: Collegamento) => void;
  campo: string;
}) {
  const aziende = useContatti();
  const persone = usePersone();
  const opzioni =
    value.tipo === "azienda"
      ? aziende.map((a) => ({ id: a.id, label: a.azienda || a.nome }))
      : persone.map((p) => ({ id: p.id, label: p.aziendaNome ? `${p.nome} · ${p.aziendaNome}` : p.nome }));
  return (
    <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-1">
      <select
        aria-label="Collegata a"
        value={value.tipo}
        onChange={(e) => onChange({ tipo: e.target.value as Collegamento["tipo"], id: "", testo: "" })}
        className={campo}
      >
        <option value="azienda">Azienda</option>
        <option value="contatto">Contatto</option>
        <option value="libera">Descrizione libera</option>
      </select>
      {value.tipo === "libera" ? (
        <input
          value={value.testo}
          onChange={(e) => onChange({ ...value, testo: e.target.value })}
          aria-label="Descrizione libera"
          placeholder="es. Studio commercialista"
          className={campo}
        />
      ) : value.tipo === "azienda" ? (
        // se l'azienda non c'è, si crea qui (27/10/2026)
        <div className="min-w-0">
          <ComboAzienda
            ariaLabel="Azienda"
            className="text-sm font-normal text-slate-800 [&_button]:py-1 [&_input]:py-1"
            valore={value.id}
            onChange={(id) => onChange({ ...value, id })}
            etichettaVuoto="— Nessuno —"
            dove="nella scadenza"
          />
        </div>
      ) : (
        <ComboRicerca
          ariaLabel="Contatto"
          className="text-sm font-normal text-slate-800 [&_button]:py-1 [&_input]:py-1"
          valore={value.id}
          opzioni={opzioni}
          onChange={(id) => onChange({ ...value, id })}
          etichettaVuoto="— Nessuno —"
          placeholder="Scrivi per cercare…"
        />
      )}
    </div>
  );
}

function AggiungiAlVolo({
  team,
  chiSeiId,
  avvisa,
}: {
  team: { id: string; nome: string }[];
  chiSeiId?: string;
  avvisa: (t: string, annulla?: () => void) => void;
}) {
  const [titolo, setTitolo] = useState("");
  const [data, setData] = useState(ymd(addDays(oggi0(), 7)));
  const [area, setArea] = useState<string>("Fornitori");
  const [importo, setImporto] = useState("");
  const [resp, setResp] = useState(chiSeiId ?? "");
  const [coll, setColl] = useState<Collegamento>(collegamentoDi(null));
  const datiCollegamento = useDatiCollegamento();
  const campo = "w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm font-normal text-slate-800";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!titolo.trim() || !data) return;
        const imp = parseImp(importo);
        if (Number.isNaN(imp)) return avvisa("Importo non valido: usa un numero, es. 1.250,00");
        const p = team.find((x) => x.id === resp);
        salvaAttivita({
          titolo: titolo.trim(),
          area,
          frequenza: "una_tantum",
          data,
          mesi: [],
          responsabileId: p?.id,
          responsabileNome: p?.nome,
          ...datiCollegamento(coll),
          importo: imp ?? undefined,
          provaRichiesta: area === "Fornitori" || area === "Fisco e tasse",
          attiva: true,
          dal: ymd(oggi0()),
        });
        avvisa(`Aggiunto: ${titolo.trim()}, entro ${fmtShort(parseYmd(data))}`);
        setTitolo("");
        setImporto("");
        setColl({ tipo: coll.tipo, id: "", testo: "" });
      }}
      className="grid gap-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:grid-cols-[minmax(0,1fr)_8.5rem_10rem_10rem_6rem] sm:items-end"
    >
      <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-slate-500">
        Cosa devi ricordare
        <input value={titolo} onChange={(e) => setTitolo(e.target.value)} required placeholder="es. Pagare fattura Aruba n. 1234" className={campo} />
      </label>
      <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-slate-500">
        Entro il
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} required className={campo} />
      </label>
      <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-slate-500">
        Area
        <select value={area} onChange={(e) => setArea(e.target.value)} className={campo}>
          {AREE_SCADENZE.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-slate-500">
        Intestata a
        <SceltaResponsabile value={resp} onChange={setResp} team={team} className={campo} />
      </label>
      <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-slate-500">
        Importo €
        <input value={importo} onChange={(e) => setImporto(e.target.value)} inputMode="decimal" placeholder="facolt." className={campo} />
      </label>
      <div className="flex flex-col gap-0.5 text-[11px] font-semibold text-slate-500 sm:col-span-4">
        Collegata a
        <SceltaCollegamento value={coll} onChange={setColl} campo={campo} />
      </div>
      <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700">
        <Plus className="h-4 w-4" /> Aggiungi
      </button>
    </form>
  );
}

// ── ATTIVITÀ RICORRENTI ─────────────────────────────────────────────────
function Attivita({
  inModifica,
  setInModifica,
  avvisa,
}: {
  inModifica: AttivitaScadenza | null | "nuova";
  setInModifica: (a: AttivitaScadenza | null | "nuova") => void;
  avvisa: (t: string, annulla?: () => void) => void;
}) {
  const attivita = useAttivitaScadenze();
  const esecuzioni = useEsecuzioniScadenze();
  const t0 = oggi0();
  const ricorrenti = attivita.filter((a) => a.frequenza !== "una_tantum");
  const singoli = attivita
    .filter(
      (a) =>
        a.frequenza === "una_tantum" &&
        (!a.data || parseYmd(a.data) >= addDays(t0, -60) || !esecuzioni.some((e) => e.id === `${a.id}__U`)),
    )
    .sort((x, y) => (x.data ?? "").localeCompare(y.data ?? ""));
  const aree = [...AREE_SCADENZE, ...[...new Set(ricorrenti.map((a) => a.area))].filter((a) => !(AREE_SCADENZE as readonly string[]).includes(a))];

  const riga = (a: AttivitaScadenza) => (
    <li key={a.id} className={cn("flex items-center gap-2 px-3 py-1.5", !a.attiva && "opacity-60")}>
      <div className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">
          {a.titolo}
          {!a.attiva && <span className="ml-2 rounded border border-slate-300 px-1 text-[10px] uppercase text-slate-500">in pausa</span>}
        </span>
        <span className="flex flex-wrap gap-x-2 text-[11px] text-slate-500">
          <span>{regola(a)}</span>
          {a.frequenza === "una_tantum" && <span>{a.area}</span>}
          {nomeCollegamento(a) && <span className="text-slate-700">{nomeCollegamento(a)}</span>}
          {a.responsabileNome && <span>{a.responsabileNome}</span>}
          {a.importo != null && <span>{eur.format(a.importo)}</span>}
          {a.provaRichiesta && <span>chiede riferimento</span>}
        </span>
      </div>
      <button type="button" onClick={() => setInModifica(a)} className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs font-medium hover:bg-slate-50">
        Modifica
      </button>
    </li>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-2xl text-xs text-slate-500">
          Le attività ricorrenti generano da sole le scadenze di ogni mese. Correggi giorni, responsabili e importi; metti in pausa quello che non serve.
        </p>
        <button type="button" onClick={() => setInModifica("nuova")} className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white">
          <Plus className="h-4 w-4" /> Nuova attività
        </button>
      </div>

      {inModifica && (
        <Editor
          key={inModifica === "nuova" ? "nuova" : inModifica.id}
          a={inModifica === "nuova" ? null : inModifica}
          onChiudi={() => setInModifica(null)}
          avvisa={avvisa}
        />
      )}

      {attivita.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
          Nessuna attività: crea la prima con «Nuova attività».
        </div>
      )}
      {aree.map((area) => {
        const items = ricorrenti.filter((a) => (a.area || "Altro") === area).sort((x, y) => x.titolo.localeCompare(y.titolo, "it"));
        if (!items.length) return null;
        return (
          <section key={area}>
            <h3 className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              {area} <span className="font-mono font-normal">{items.length}</span>
            </h3>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">{items.map(riga)}</ul>
          </section>
        );
      })}
      {singoli.length > 0 && (
        <section>
          <h3 className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
            Promemoria singoli <span className="font-mono font-normal">{singoli.length}</span>
          </h3>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">{singoli.map(riga)}</ul>
        </section>
      )}
    </div>
  );
}

function Editor({
  a,
  onChiudi,
  avvisa,
}: {
  a: AttivitaScadenza | null;
  onChiudi: () => void;
  avvisa: (t: string, annulla?: () => void) => void;
}) {
  const team = useTeam();
  const chiSei = useChiSei();
  const [titolo, setTitolo] = useState(a?.titolo ?? "");
  const [area, setArea] = useState<string>(a?.area ?? "Altro");
  const [freq, setFreq] = useState<Frequenza>(a?.frequenza ?? "mensile");
  const [giorno, setGiorno] = useState(String(a?.giorno ?? 1));
  const [nth, setNth] = useState(String(a?.nth ?? 1));
  const [dow, setDow] = useState(String(a?.giornoSettimana ?? 1));
  const [data, setData] = useState(a?.data ?? "");
  const [mesi, setMesi] = useState<number[]>(a?.mesi ?? []);
  const [resp, setResp] = useState(a ? (a.responsabileId ?? "") : (chiSei?.id ?? ""));
  const [coll, setColl] = useState<Collegamento>(collegamentoDi(a));
  const datiCollegamento = useDatiCollegamento();
  const [importo, setImporto] = useState(a?.importo != null ? num2.format(a.importo) : "");
  const [dal, setDal] = useState(a?.dal ?? ymd(oggi0()));
  const [note, setNote] = useState(a?.note ?? "");
  const [prova, setProva] = useState(!!a?.provaRichiesta);
  const [attiva, setAttiva] = useState(a ? a.attiva !== false : true);
  const [errore, setErrore] = useState("");
  const [eliminaArmato, setEliminaArmato] = useState(false);

  const usaGiorno = ["mensile", "trimestrale", "annuale"].includes(freq);
  const usaNth = freq === "mensile_nth";
  const usaDow = freq === "settimanale" || freq === "mensile_nth";
  const usaData = freq === "una_tantum";
  const usaMesi = freq === "trimestrale" || freq === "annuale";
  const campo = "w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm";
  const lab = "flex flex-col gap-0.5 text-[11px] font-semibold text-slate-500";

  const salva = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titolo.trim()) return setErrore("Scrivi un titolo.");
    const g = parseInt(giorno, 10);
    if (usaGiorno && !(g >= 1 && g <= 31)) return setErrore("Il giorno del mese va da 1 a 31.");
    if (usaMesi && !mesi.length) return setErrore("Scegli almeno un mese.");
    if (usaData && !data) return setErrore("Inserisci la data.");
    const imp = parseImp(importo);
    if (Number.isNaN(imp)) return setErrore("Importo non valido: usa un numero, es. 1.250,00");
    const p = team.find((x) => x.id === resp);
    salvaAttivita({
      id: a?.id,
      titolo: titolo.trim(),
      area,
      frequenza: freq,
      giorno: usaGiorno ? g : undefined,
      giornoSettimana: usaDow ? Number(dow) : undefined,
      nth: usaNth ? Number(nth) : undefined,
      mesi: usaMesi ? [...mesi].sort((x, y) => x - y) : [],
      data: usaData ? data : undefined,
      responsabileId: p?.id,
      responsabileNome: p?.nome,
      ...datiCollegamento(coll),
      importo: imp ?? undefined,
      provaRichiesta: prova,
      note: note.trim() || undefined,
      attiva,
      dal: dal || ymd(oggi0()),
    });
    onChiudi();
    avvisa(a ? "Attività aggiornata" : "Attività creata");
  };

  return (
    <form onSubmit={salva} className="grid gap-2.5 rounded-xl border border-indigo-300 bg-white p-3 sm:grid-cols-4">
      <h3 className="text-sm font-bold sm:col-span-4">{a ? `Modifica: ${a.titolo}` : "Nuova attività"}</h3>
      <label className={cn(lab, "sm:col-span-2")}>
        Titolo
        <input value={titolo} onChange={(e) => setTitolo(e.target.value)} className={campo} />
      </label>
      <label className={lab}>
        Area
        <select value={area} onChange={(e) => setArea(e.target.value)} className={campo}>
          {AREE_SCADENZE.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label className={lab}>
        Frequenza
        <select value={freq} onChange={(e) => setFreq(e.target.value as Frequenza)} className={campo}>
          {(Object.keys(FREQUENZE) as Frequenza[]).map((k) => (
            <option key={k} value={k}>
              {FREQUENZE[k]}
            </option>
          ))}
        </select>
      </label>
      {usaGiorno && (
        <label className={lab}>
          Giorno del mese <span className="font-normal">31 = ultimo giorno</span>
          <input type="number" min={1} max={31} value={giorno} onChange={(e) => setGiorno(e.target.value)} className={campo} />
        </label>
      )}
      {usaNth && (
        <label className={lab}>
          Quale
          <select value={nth} onChange={(e) => setNth(e.target.value)} className={campo}>
            <option value="1">Primo</option>
            <option value="2">Secondo</option>
            <option value="3">Terzo</option>
            <option value="4">Quarto</option>
            <option value="-1">Ultimo</option>
          </select>
        </label>
      )}
      {usaDow && (
        <label className={lab}>
          Giorno della settimana
          <select value={dow} onChange={(e) => setDow(e.target.value)} className={campo}>
            {GIORNI.map((g, i) => (
              <option key={g} value={i + 1}>
                {cap(g)}
              </option>
            ))}
          </select>
        </label>
      )}
      {usaData && (
        <label className={lab}>
          Data
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} className={campo} />
        </label>
      )}
      {usaMesi && (
        <div className="sm:col-span-4">
          <span className="text-[11px] font-semibold text-slate-500">Mesi</span>
          <div className="mt-1 flex flex-wrap gap-1">
            {MESI_B.map((m, i) => (
              <label key={m} className="flex items-center gap-1 rounded border border-slate-300 px-1.5 py-0.5 text-xs">
                <input
                  type="checkbox"
                  checked={mesi.includes(i + 1)}
                  onChange={(e) => setMesi((x) => (e.target.checked ? [...x, i + 1] : x.filter((y) => y !== i + 1)))}
                />
                {m}
              </label>
            ))}
          </div>
        </div>
      )}
      <label className={lab}>
        Intestata a <span className="font-normal">il compito va nel suo calendario</span>
        <SceltaResponsabile value={resp} onChange={setResp} team={team} className={campo} />
      </label>
      <div className={cn(lab, "sm:col-span-2")}>
        Collegata a <span className="font-normal">azienda, contatto o descrizione libera</span>
        <SceltaCollegamento value={coll} onChange={setColl} campo={campo} />
      </div>
      <label className={lab}>
        Importo previsto €
        <input value={importo} onChange={(e) => setImporto(e.target.value)} inputMode="decimal" className={campo} />
      </label>
      <label className={lab}>
        Attiva dal <span className="font-normal">prima non conta come arretrato</span>
        <input type="date" value={dal} onChange={(e) => setDal(e.target.value)} className={campo} />
      </label>
      <label className={cn(lab, "sm:col-span-4")}>
        Note
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={campo} />
      </label>
      <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-2">
        <input type="checkbox" checked={prova} onChange={(e) => setProva(e.target.checked)} /> Chiedi un riferimento quando è fatto (CRO, quietanza, n. ricevuta)
      </label>
      <label className="flex items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-2">
        <input type="checkbox" checked={attiva} onChange={(e) => setAttiva(e.target.checked)} /> Attiva
      </label>
      {errore && <p className="text-xs font-semibold text-red-600 sm:col-span-4">{errore}</p>}
      <div className="flex flex-wrap gap-1.5 sm:col-span-4">
        <button type="submit" className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-semibold text-white">
          Salva
        </button>
        <button type="button" onClick={onChiudi} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold">
          Annulla
        </button>
        {a && (
          <button
            type="button"
            onClick={() => {
              if (!eliminaArmato) return setEliminaArmato(true);
              eliminaAttivita(a.id);
              onChiudi();
              avvisa("Attività eliminata, e tolta dai calendari");
            }}
            className="ml-auto rounded-md px-3 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50"
          >
            {eliminaArmato ? "Conferma: elimina definitivamente" : "Elimina attività"}
          </button>
        )}
      </div>
    </form>
  );
}

// ── ESPORTA ─────────────────────────────────────────────────────────────
function Esporta() {
  const scarica = (nome: string, testo: string, tipo: string) => {
    const url = URL.createObjectURL(new Blob([testo], { type: tipo }));
    const link = document.createElement("a");
    link.href = url;
    link.download = nome;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };
  const oggi = ymd(oggi0());
  return (
    <div className="space-y-3 text-sm">
      <p className="max-w-2xl text-xs text-slate-500">
        Scarica tutto in formato aperto. Il CSV si apre in Excel (separatore punto e virgola); il JSON è lo stesso formato della pagina di prima (scadenziario-scalaweb/v1).
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => scarica(`scadenziario-${oggi}.json`, esportaJson(), "application/json")} className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 font-semibold text-white">
          <Download className="h-4 w-4" /> Scarica tutto (JSON)
        </button>
        <button type="button" onClick={() => scarica(`scadenze-attivita-${oggi}.csv`, esportaCsv("attivita"), "text/csv")} className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold">
          <Download className="h-4 w-4" /> Attività (CSV)
        </button>
        <button type="button" onClick={() => scarica(`scadenze-esecuzioni-${oggi}.csv`, esportaCsv("esecuzioni"), "text/csv")} className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold">
          <Download className="h-4 w-4" /> Storico spunte (CSV)
        </button>
      </div>
    </div>
  );
}
