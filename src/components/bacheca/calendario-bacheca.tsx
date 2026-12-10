"use client";

// 📅 LA BACHECA «CALENDARIO» (10/12/2026, richiesta dell'utente: «tutti i
// task nelle relative giornate»). Dei progetti che passano i filtri si vede
// OGNI STEP nel giorno (e all'ora) in cui è programmato, come «Step
// progetti» della pagina Calendario, più la consegna; i compiti stanno al
// loro «entro», le comunicazioni alla loro data. Le regole sono in
// `vociCalendario` (lib/bacheca.ts). Si guarda a mese o a settimana, con le
// frecce e «Oggi».
//
// La usano la pagina /bacheca e la scheda «Attività» del cliente (è lo
// stesso componente Bacheca). Qui non si sposta niente: il clic apre la
// card come nelle colonne (compito e comunicazione nella loro pagina; step
// e consegne il popup del loro progetto, dove lo step si lavora). Le date
// si cambiano dove si sono sempre cambiate.
//
// Il mese e il modo (mese/settimana) restano solo qui, non nell'indirizzo:
// chi riceve il link parte da oggi, che è quello che serve quasi sempre.
import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  chiaveGiornoLocale,
  vociCalendario,
  type CardBacheca,
  type TipoVoceCalendario,
  type VoceCalendario,
} from "@/lib/bacheca";
import type { Lavoro } from "@/lib/lavori-store";
import { BADGE_TIPO } from "@/components/bacheca/card-bacheca";

type Modo = "mese" | "settimana";

const GIORNI_SETTIMANA = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
/** Quante card si vedono in una casella del mese prima del «+N». */
const PER_CASELLA = 3;

// ── le date (piccole e sull'ora di casa) ─────────────────────────────────
const inizioGiorno = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addGiorni = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Il lunedì della settimana di `d`. */
const inizioSettimana = (d: Date) => addGiorni(inizioGiorno(d), -((d.getDay() + 6) % 7));

const fmtMese = (d: Date) =>
  d.toLocaleDateString("it-IT", { month: "long", year: "numeric" });
const fmtGiornoBreve = (d: Date) =>
  d.toLocaleDateString("it-IT", { day: "numeric", month: "short" });

function titoloSettimana(lunedi: Date): string {
  const domenica = addGiorni(lunedi, 6);
  const anno = domenica.getFullYear();
  if (lunedi.getMonth() === domenica.getMonth())
    return `${lunedi.getDate()}–${domenica.getDate()} ${domenica.toLocaleDateString("it-IT", { month: "short" })} ${anno}`;
  return `${fmtGiornoBreve(lunedi)} – ${fmtGiornoBreve(domenica)} ${anno}`;
}

/** I colori delle righe: gli step come nella pagina Calendario (arancio
 *  programmato, verde fatto), i compiti in verde acqua come lì, così non si
 *  confondono con gli step. */
const COLORE_VOCE: Record<TipoVoceCalendario, string> = {
  step: "bg-amber-100 text-amber-900",
  consegna: "bg-blue-100 text-blue-800",
  compito: "bg-teal-100 text-teal-800",
  comunicazione: "bg-violet-100 text-violet-800",
};
const NOME_VOCE: Record<TipoVoceCalendario, string> = {
  step: "Step",
  consegna: "Consegna",
  compito: "Compito",
  comunicazione: "Comunicazione",
};

/** Il suggerimento al passaggio: tipo · progetto/cliente · persone. */
function suggerimento(v: VoceCalendario): string {
  return [
    `${NOME_VOCE[v.tipo]}${v.ora ? ` alle ${v.ora}` : ""}: ${v.titolo}`,
    v.sottotitolo,
    v.personeNomi.length ? v.personeNomi.join(", ") : undefined,
    v.fatta ? "fatto" : v.inRitardo ? "in ritardo" : undefined,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Una riga sul calendario, col colore del suo tipo. */
function Riga({
  voce,
  larga,
  onApri,
}: {
  voce: VoceCalendario;
  /** nella settimana: più righe, con progetto e persone sotto */
  larga?: boolean;
  onApri: (c: CardBacheca) => void;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onApri(voce.card);
      }}
      title={suggerimento(voce)}
      className={cn(
        "block w-full min-w-0 rounded px-1 text-left hover:opacity-80",
        voce.tipo === "step" && voce.fatta
          ? "bg-emerald-100 text-emerald-800"
          : COLORE_VOCE[voce.tipo],
        larga ? "py-1 text-[11px] leading-4" : "truncate text-[10px] leading-4",
        voce.fatta && "line-through opacity-60",
        voce.inRitardo && "ring-1 ring-inset ring-red-400",
      )}
    >
      <span className={cn(larga ? "line-clamp-2" : "", voce.inRitardo && "font-semibold text-red-800")}>
        {voce.ora && <span className="mr-1 tabular-nums opacity-70">{voce.ora}</span>}
        {voce.titolo}
      </span>
      {larga && voce.sottotitolo && (
        <span className="block truncate text-[10px] opacity-70">{voce.sottotitolo}</span>
      )}
      {larga && voce.personeNomi.length > 0 && (
        <span className="block truncate text-[10px] opacity-60">
          {voce.personeNomi.join(", ")}
        </span>
      )}
    </button>
  );
}

/** Le card senza giorno, in fondo: un'etichetta semplice. */
function EtichettaSenzaData({
  card,
  onApri,
}: {
  card: CardBacheca;
  onApri: (c: CardBacheca) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onApri(card)}
      title={card.clienteNome}
      className={cn(
        "block w-full truncate rounded px-1 py-1 text-left text-[11px] leading-4 hover:opacity-80",
        BADGE_TIPO[card.tipo],
        card.colonna === "fatto" && "line-through opacity-60",
      )}
    >
      {card.clienteNome && card.tipo === "progetto" ? `${card.clienteNome} · ` : ""}
      {card.titolo}
    </button>
  );
}

export function CalendarioDellaBacheca({
  card,
  lavori,
  persona,
  onApri,
}: {
  /** le card già filtrate della Bacheca */
  card: CardBacheca[];
  /** i progetti (senza i sospesi), per leggerne gli step */
  lavori: Lavoro[];
  /** la persona dei filtri ("" = tutti): degli step solo i suoi */
  persona: string;
  onApri: (c: CardBacheca) => void;
}) {
  const [modo, setModo] = useState<Modo>("mese");
  const [ancora, setAncora] = useState(() => inizioGiorno(new Date()));
  const [vediSenzaData, setVediSenzaData] = useState(false);
  const oggi = inizioGiorno(new Date());

  const { perGiorno, senzaData } = useMemo(
    () => vociCalendario({ card, lavori, persona }),
    [card, lavori, persona],
  );
  const di = (d: Date) => perGiorno.get(chiaveGiornoLocale(d)) ?? [];

  const lunedi = inizioSettimana(ancora);
  const giorni =
    modo === "mese"
      ? Array.from({ length: 42 }, (_, i) =>
          addGiorni(inizioSettimana(new Date(ancora.getFullYear(), ancora.getMonth(), 1)), i),
        )
      : Array.from({ length: 7 }, (_, i) => addGiorni(lunedi, i));

  const sposta = (verso: 1 | -1) =>
    setAncora((a) =>
      modo === "mese"
        ? new Date(a.getFullYear(), a.getMonth() + verso, 1)
        : addGiorni(a, 7 * verso),
    );
  const apriSettimana = (d: Date) => {
    setAncora(d);
    setModo("settimana");
  };

  // quante card cadono in quello che si vede (per la riga in alto)
  const nelPeriodo = giorni
    .filter((d) => modo === "settimana" || d.getMonth() === ancora.getMonth())
    .reduce((n, d) => n + di(d).length, 0);

  return (
    <div className="space-y-2">
      {/* la barra: frecce, oggi, il periodo, mese/settimana */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-md border border-slate-200 bg-white text-xs">
          <button
            type="button"
            onClick={() => sposta(-1)}
            aria-label={modo === "mese" ? "Mese precedente" : "Settimana precedente"}
            className="px-1.5 py-1 text-slate-600 hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAncora(oggi)}
            className="border-x border-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
          >
            Oggi
          </button>
          <button
            type="button"
            onClick={() => sposta(1)}
            aria-label={modo === "mese" ? "Mese successivo" : "Settimana successiva"}
            className="px-1.5 py-1 text-slate-600 hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <h2 className="text-sm font-semibold capitalize text-slate-800">
          {modo === "mese" ? fmtMese(ancora) : titoloSettimana(lunedi)}
        </h2>
        <span className="text-xs text-slate-400">
          {nelPeriodo === 1 ? "1 attività" : `${nelPeriodo} attività`}
        </span>
        <div className="hidden items-center gap-1 text-[10px] lg:flex">
          {(Object.keys(COLORE_VOCE) as TipoVoceCalendario[]).map((t) => (
            <span key={t} className={cn("rounded px-1.5 py-0.5", COLORE_VOCE[t])}>
              {NOME_VOCE[t]}
            </span>
          ))}
        </div>
        <div
          role="group"
          aria-label="Periodo"
          className="ml-auto flex overflow-hidden rounded-md border border-slate-200 text-xs"
        >
          {(
            [
              ["mese", "Mese"],
              ["settimana", "Settimana"],
            ] as const
          ).map(([m, nome]) => (
            <button
              key={m}
              type="button"
              aria-pressed={modo === m}
              onClick={() => setModo(m)}
              className={
                modo === m
                  ? "bg-slate-900 px-2 py-1 font-medium text-white"
                  : "bg-white px-2 py-1 text-slate-600 hover:bg-slate-50"
              }
            >
              {nome}
            </button>
          ))}
        </div>
      </div>

      {modo === "mese" ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="grid grid-cols-7 border-b border-slate-100 text-center text-[11px] font-medium text-slate-400">
            {GIORNI_SETTIMANA.map((g) => (
              <div key={g} className="py-1.5">
                {g}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {giorni.map((d) => {
              const lista = di(d);
              const fuoriMese = d.getMonth() !== ancora.getMonth();
              const isOggi = d.getTime() === oggi.getTime();
              return (
                <div
                  key={d.getTime()}
                  className={cn(
                    "min-h-20 min-w-0 border-b border-r border-slate-100 p-1",
                    fuoriMese && "bg-slate-50/60",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => apriSettimana(d)}
                    title="Apri la settimana"
                    className={cn(
                      "grid h-6 w-6 place-items-center rounded-full text-xs hover:bg-slate-100",
                      isOggi
                        ? "bg-slate-900 font-semibold text-white hover:bg-slate-800"
                        : fuoriMese
                          ? "text-slate-300"
                          : "text-slate-600",
                    )}
                  >
                    {d.getDate()}
                  </button>
                  <div className="mt-0.5 space-y-0.5">
                    {lista.slice(0, PER_CASELLA).map((v) => (
                      <Riga key={v.chiave} voce={v} onApri={onApri} />
                    ))}
                    {lista.length > PER_CASELLA && (
                      <button
                        type="button"
                        onClick={() => apriSettimana(d)}
                        className="px-1 text-[10px] text-slate-500 hover:text-slate-800 hover:underline"
                      >
                        +{lista.length - PER_CASELLA} altre
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-7">
          {giorni.map((d, i) => {
            const lista = di(d);
            const isOggi = d.getTime() === oggi.getTime();
            return (
              <div
                key={d.getTime()}
                className={cn(
                  "min-w-0 rounded-xl border bg-white p-1.5",
                  isOggi ? "border-slate-900" : "border-slate-200",
                )}
              >
                <div className="mb-1 flex items-baseline gap-1 px-0.5 text-xs">
                  <span className="font-medium text-slate-400">{GIORNI_SETTIMANA[i]}</span>
                  <span className={cn("font-semibold", isOggi ? "text-slate-900" : "text-slate-600")}>
                    {d.getDate()}
                  </span>
                </div>
                <div className="space-y-1">
                  {lista.length === 0 ? (
                    <p className="px-0.5 text-[11px] text-slate-300">—</p>
                  ) : (
                    lista.map((v) => <Riga key={v.chiave} voce={v} larga onApri={onApri} />)
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* quelle senza data non hanno un giorno: stanno qui sotto */}
      {senzaData.length > 0 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-2">
          <button
            type="button"
            onClick={() => setVediSenzaData((v) => !v)}
            aria-expanded={vediSenzaData}
            className="text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            {vediSenzaData ? "▾" : "▸"} Senza giorno ({senzaData.length}): progetti
            senza step in agenda né consegna, compiti e comunicazioni senza data
          </button>
          {vediSenzaData && (
            <div className="mt-1.5 grid gap-1 sm:grid-cols-2 lg:grid-cols-4">
              {senzaData.map((c) => (
                <EtichettaSenzaData key={c.chiave} card={c} onApri={onApri} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
