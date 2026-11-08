"use client";

// 🗂️ LA LAVAGNA DELLE TRATTATIVE (08/11/2026, richiesta dell'utente: «le
// opportunità e la pipeline non si capiscono, servono cose veloci,
// intuitive e immediate»). Una colonna per ogni punto della trattativa,
// una scheda per ogni opportunità aperta: chi è, cosa si è fatto per
// ultimo, qual è il prossimo passo. Una trattativa senza prossimo passo
// diventa rossa: è la regola che fa camminare le vendite.
//
// Le schede si trascinano da una colonna all'altra (col dito: il menù della
// fase sulla scheda). «✓ Fatto» registra in pochi secondi cosa si è fatto e
// mette in calendario il passo dopo. Vinta e Persa chiudono.
//
// Sotto c'è sempre lo stesso diario di prima (`interazioni`) e le stesse
// opportunità: cambia solo il modo di guardarle e di lavorarci.
import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  Plus,
  Trophy,
  XCircle,
  Euro,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  FASI_OPPORTUNITA,
  FASE_LABELS,
  faseDi,
  updateOpportunita,
  type FaseOpportunita,
  type Opportunita,
} from "@/lib/opportunita-store";
import {
  TIPI_INTERAZIONE,
  TIPO_INTERAZIONE_LABELS,
  type Interazione,
  type TipoInterazione,
} from "@/lib/interazioni-store";
import {
  apriOpportunita,
  cambiaFase,
  chiudiOpportunita,
  modificaStep,
  pianificaStep,
  registraStep,
  segnaStepFatto,
} from "@/lib/vendite";
import { FONTI, FONTE_LABELS, MOTIVI_PERSO } from "@/lib/contatti-store";
import { usePersone } from "@/lib/persone-store";
import { useAreeOperative } from "@/lib/aree-operative-store";
import { ComboRicerca } from "@/components/combo-ricerca";
import { ComboAzienda } from "@/components/combo-azienda";
import { ICONA_INTERAZIONE } from "@/components/diario-contatto";
import { AvvisoSovrapposizioni } from "@/components/avviso-sovrapposizioni";

// ── date ─────────────────────────────────────────────────────────────
const GIORNO = 86400000;
const inizioOggi = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};
const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** «oggi», «ieri», «3 giorni fa» */
function quantoFa(iso: string): string {
  const giorni = Math.round(
    (inizioOggi().getTime() -
      new Date(new Date(iso).setHours(0, 0, 0, 0)).getTime()) /
      GIORNO,
  );
  if (giorni <= 0) return "oggi";
  if (giorni === 1) return "ieri";
  if (giorni < 30) return `${giorni} giorni fa`;
  return new Date(iso).toLocaleDateString("it-IT", {
    day: "2-digit",
    month: "2-digit",
  });
}
/** «oggi 15:00», «domani 9:00», «gio 14/11 9:00» */
function quandoSara(iso: string): string {
  const d = new Date(iso);
  const ora = d.toLocaleTimeString("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const giorni = Math.round(
    (new Date(d).setHours(0, 0, 0, 0) - inizioOggi().getTime()) / GIORNO,
  );
  if (giorni === 0) return `oggi ${ora}`;
  if (giorni === 1) return `domani ${ora}`;
  return `${d.toLocaleDateString("it-IT", { weekday: "short", day: "2-digit", month: "2-digit" })} ${ora}`;
}
const euro = (n: number) =>
  n.toLocaleString("it-IT", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  });
/** «2026-11-09T09:00» per il campo data e ora, da un giorno + un'ora */
const campo = (d: Date) =>
  `${ymd(d)}T${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const fraGiorni = (n: number, ore = 9) => {
  const d = inizioOggi();
  d.setDate(d.getDate() + n);
  d.setHours(ore, 0, 0, 0);
  return d;
};

// ── la scheda, letta ─────────────────────────────────────────────────
export type Situazione = "ritardo" | "oggi" | "senza" | "ok";
export type Scheda = {
  opp: Opportunita;
  ultimo?: Interazione;
  prossimo?: Interazione;
  situazione: Situazione;
};

export function leggiSchede(
  opps: Opportunita[],
  tutte: Interazione[],
): Scheda[] {
  const oggi = ymd(new Date());
  const perOpp = new Map<string, Interazione[]>();
  for (const i of tutte) {
    if (!i.opportunitaId) continue;
    const l = perOpp.get(i.opportunitaId) ?? [];
    l.push(i);
    perOpp.set(i.opportunitaId, l);
  }
  return opps.map((opp) => {
    const step = perOpp.get(opp.id) ?? [];
    let ultimo: Interazione | undefined;
    let prossimo: Interazione | undefined;
    for (const s of step) {
      if (s.fatto) {
        if (!ultimo || s.data > ultimo.data) ultimo = s;
      } else if (!prossimo || s.data < prossimo.data) prossimo = s;
    }
    const giorno = prossimo ? ymd(new Date(prossimo.data)) : "";
    const situazione: Situazione = !prossimo
      ? "senza"
      : giorno < oggi
        ? "ritardo"
        : giorno === oggi
          ? "oggi"
          : "ok";
    return { opp, ultimo, prossimo, situazione };
  });
}

const PESO: Record<Situazione, number> = {
  ritardo: 0,
  senza: 1,
  oggi: 2,
  ok: 3,
};

// ── LA LAVAGNA ───────────────────────────────────────────────────────
export function LavagnaTrattative({
  opps,
  chiuse,
  tutte,
  mostraChi,
  persone,
  aziende,
  onApri,
  onNuovoPasso,
}: {
  /** le opportunità aperte (già filtrate: mie o di tutti) */
  opps: Opportunita[];
  /** le chiuse, per i contatori Vinte/Perse degli ultimi 30 giorni */
  chiuse: Opportunita[];
  tutte: Interazione[];
  /** «Di tutti»: sulla scheda c'è anche chi la segue */
  mostraChi: boolean;
  persone: { id: string; label: string }[];
  aziende: { id: string; label: string }[];
  /** clic sul nome: la storia completa (timeline) di quel contatto */
  onApri: (o: Opportunita) => void;
  /** il passo in programma, col modulo completo del calendario */
  onNuovoPasso: (o: Opportunita) => void;
}) {
  const schede = useMemo(() => leggiSchede(opps, tutte), [opps, tutte]);
  const [solo, setSolo] = useState<Situazione | "">("");
  const [fatto, setFatto] = useState<Scheda | null>(null);
  const [persa, setPersa] = useState<Opportunita | null>(null);
  const [nuova, setNuova] = useState(false);
  const [trascino, setTrascino] = useState("");
  const [sopra, setSopra] = useState("");
  const [esito, setEsito] = useState("");

  const conta = (s: Situazione) =>
    schede.filter((x) => x.situazione === s).length;
  const visibili = solo ? schede.filter((x) => x.situazione === solo) : schede;
  const trenta = inizioOggi().getTime() - 30 * GIORNO;
  const recenti = chiuse.filter(
    (o) => o.chiusaIl && new Date(o.chiusaIl).getTime() >= trenta,
  );
  const vinte = recenti.filter((o) => o.stato === "vinta");
  const perse = recenti.filter((o) => o.stato === "persa");
  const totale = (l: Opportunita[]) =>
    l.reduce((n, o) => n + (o.valore ?? 0), 0);

  const lascia = (dove: string) => {
    const o = opps.find((x) => x.id === trascino);
    setTrascino("");
    setSopra("");
    if (!o) return;
    if (dove === "vinta") {
      chiudiOpportunita(o.id, "vinta");
      setEsito(`🏆 ${nomeDi(o)}: vinta!`);
    } else if (dove === "persa") setPersa(o);
    else if (dove !== faseDi(o)) cambiaFase(o.id, dove as FaseOpportunita);
  };
  const zona = (dove: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!trascino) return;
      e.preventDefault();
      if (sopra !== dove) setSopra(dove);
    },
    onDragLeave: () => setSopra((s) => (s === dove ? "" : s)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      lascia(dove);
    },
  });

  return (
    <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
      {/* la fascia «Oggi»: cosa chiede attenzione, a colpo d'occhio */}
      <div className="flex flex-wrap items-center gap-1.5">
        <h2 className="mr-1 text-sm font-semibold text-slate-800">
          Trattative{" "}
          <span className="font-normal text-slate-400">
            · {opps.length} aperte
          </span>
        </h2>
        {(
          [
            [
              "ritardo",
              `⏰ In ritardo: ${conta("ritardo")}`,
              "border-red-300 bg-red-50 text-red-700",
            ],
            [
              "oggi",
              `📅 Da fare oggi: ${conta("oggi")}`,
              "border-sky-300 bg-sky-50 text-sky-800",
            ],
            [
              "senza",
              `❗ Senza prossimo passo: ${conta("senza")}`,
              "border-amber-300 bg-amber-50 text-amber-800",
            ],
          ] as [Situazione, string, string][]
        ).map(([k, testo, stile]) => (
          <button
            key={k}
            type="button"
            onClick={() => setSolo(solo === k ? "" : k)}
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-xs font-medium",
              solo === k ? "border-slate-900 bg-slate-900 text-white" : stile,
              conta(k) === 0 && solo !== k && "opacity-50",
            )}
          >
            {testo}
          </button>
        ))}
        {solo && (
          <button
            type="button"
            onClick={() => setSolo("")}
            className="text-xs text-slate-500 underline"
          >
            vedi tutte
          </button>
        )}
        <button
          type="button"
          onClick={() => setNuova(true)}
          className="ml-auto inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" /> Nuova trattativa
        </button>
      </div>
      {esito && (
        <p className="text-xs text-emerald-700">
          {esito}{" "}
          <button
            type="button"
            onClick={() => setEsito("")}
            className="text-slate-400 underline"
          >
            ok
          </button>
        </p>
      )}

      {/* le colonne */}
      {/* contain: la lavagna larga scorre dentro di sé, la pagina no */}
      <div className="-mx-3 overflow-x-auto px-3 pb-1 [contain:inline-size]">
        <div className="flex gap-2" style={{ minWidth: "min-content" }}>
          {FASI_OPPORTUNITA.map((f) => {
            const qui = visibili
              .filter((s) => faseDi(s.opp) === f)
              .sort(
                (a, b) =>
                  PESO[a.situazione] - PESO[b.situazione] ||
                  (a.prossimo?.data ?? "").localeCompare(
                    b.prossimo?.data ?? "",
                  ),
              );
            const valore = totale(qui.map((s) => s.opp));
            return (
              <div
                key={f}
                {...zona(f)}
                className={cn(
                  "flex w-60 shrink-0 flex-col rounded-lg bg-slate-50 p-1.5",
                  sopra === f && "ring-2 ring-slate-900",
                )}
              >
                <div className="mb-1.5 flex items-baseline justify-between px-1">
                  <span className="text-xs font-semibold text-slate-700">
                    {FASE_LABELS[f]}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {qui.length}
                    {valore > 0 && ` · ${euro(valore)}`}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {qui.length === 0 && (
                    <div className="rounded-md border border-dashed border-slate-200 py-4 text-center text-[11px] text-slate-300">
                      —
                    </div>
                  )}
                  {qui.map((s) => (
                    <SchedaTrattativa
                      key={s.opp.id}
                      s={s}
                      mostraChi={mostraChi}
                      trascinata={trascino === s.opp.id}
                      onTrascina={() => setTrascino(s.opp.id)}
                      onFineTrascina={() => {
                        setTrascino("");
                        setSopra("");
                      }}
                      onApri={() => onApri(s.opp)}
                      onFatto={() => setFatto(s)}
                      onNuovoPasso={() => onNuovoPasso(s.opp)}
                      onVinta={() => {
                        chiudiOpportunita(s.opp.id, "vinta");
                        setEsito(`🏆 ${nomeDi(s.opp)}: vinta!`);
                      }}
                      onPersa={() => setPersa(s.opp)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
          {/* Vinte e Perse: ci si trascina sopra per chiudere */}
          <div className="flex w-36 shrink-0 flex-col gap-2">
            <div
              {...zona("vinta")}
              className={cn(
                "flex-1 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-800",
                sopra === "vinta" && "ring-2 ring-emerald-600",
              )}
            >
              <p className="font-semibold">🏆 Vinte</p>
              <p className="text-[11px]">
                {vinte.length} negli ultimi 30 giorni
                {totale(vinte) > 0 && ` · ${euro(totale(vinte))}`}
              </p>
              <ul className="mt-1 space-y-0.5 text-[11px]">
                {vinte.slice(0, 4).map((o) => (
                  <li key={o.id} className="truncate">
                    {nomeDi(o)}
                  </li>
                ))}
              </ul>
            </div>
            <div
              {...zona("persa")}
              className={cn(
                "flex-1 rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-800",
                sopra === "persa" && "ring-2 ring-red-600",
              )}
            >
              <p className="font-semibold">Perse</p>
              <p className="text-[11px]">
                {perse.length} negli ultimi 30 giorni
              </p>
              <ul className="mt-1 space-y-0.5 text-[11px]">
                {perse.slice(0, 4).map((o) => (
                  <li key={o.id} className="truncate" title={o.motivoPerdita}>
                    {nomeDi(o)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
      <p className="text-[11px] text-slate-400">
        Trascina una scheda per cambiare colonna (dal telefono: tocca la fase
        sulla scheda). Clic sul nome = tutta la storia. «Preventivo» arriva da
        solo quando fai il preventivo, «Vinta» quando lo accetta.
      </p>

      {fatto && (
        <RegistraFatto
          s={fatto}
          onChiudi={() => setFatto(null)}
          onFatto={setEsito}
        />
      )}
      {persa && (
        <ChiudiPersa
          o={persa}
          onChiudi={() => setPersa(null)}
          onFatto={(m) => {
            setPersa(null);
            setEsito(`${nomeDi(persa)}: segnata persa (${m}).`);
          }}
        />
      )}
      {nuova && (
        <NuovaTrattativa
          persone={persone}
          aziende={aziende}
          onChiudi={() => setNuova(false)}
          onFatto={(t) => {
            setNuova(false);
            setEsito(t);
          }}
        />
      )}
    </section>
  );
}

const nomeDi = (o: Opportunita) => o.aziendaNome || o.personaNome || "—";

// ── la scheda ────────────────────────────────────────────────────────
function SchedaTrattativa({
  s,
  mostraChi,
  trascinata,
  onTrascina,
  onFineTrascina,
  onApri,
  onFatto,
  onNuovoPasso,
  onVinta,
  onPersa,
}: {
  s: Scheda;
  mostraChi: boolean;
  trascinata: boolean;
  onTrascina: () => void;
  onFineTrascina: () => void;
  onApri: () => void;
  onFatto: () => void;
  onNuovoPasso: () => void;
  onVinta: () => void;
  onPersa: () => void;
}) {
  const { opp, ultimo, prossimo, situazione } = s;
  const [valore, setValore] = useState<string | null>(null);
  const IconaUltimo = ultimo ? ICONA_INTERAZIONE[ultimo.tipo] : null;
  const IconaProssimo = prossimo ? ICONA_INTERAZIONE[prossimo.tipo] : null;
  const salvaValore = () => {
    if (valore == null) return;
    const n = Number(valore.replace(/\./g, "").replace(",", "."));
    updateOpportunita(opp.id, {
      valore: valore.trim() === "" || !Number.isFinite(n) ? undefined : n,
    });
    setValore(null);
  };
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", opp.id);
        onTrascina();
      }}
      onDragEnd={onFineTrascina}
      className={cn(
        "cursor-grab rounded-md border bg-white p-2 text-xs shadow-sm active:cursor-grabbing",
        situazione === "ritardo" || situazione === "senza"
          ? "border-red-300"
          : "border-slate-200",
        trascinata && "opacity-40",
      )}
    >
      <div className="flex items-start gap-1">
        <button
          type="button"
          onClick={onApri}
          title="Tutta la storia di questa trattativa"
          className="min-w-0 flex-1 text-left"
        >
          <span className="block truncate font-semibold text-slate-900 hover:underline">
            {nomeDi(opp)}
          </span>
          {opp.personaNome && opp.aziendaNome && (
            <span className="block truncate text-[11px] text-slate-500">
              {opp.personaNome}
            </span>
          )}
        </button>
        {valore == null ? (
          <button
            type="button"
            onClick={() =>
              setValore(opp.valore != null ? String(opp.valore) : "")
            }
            title="Quanto vale la trattativa (anche a occhio)"
            className={cn(
              "shrink-0 rounded px-1 text-[11px] font-medium",
              opp.valore
                ? "text-slate-700 hover:bg-slate-100"
                : "text-slate-300 hover:bg-slate-100 hover:text-slate-500",
            )}
          >
            {opp.valore ? euro(opp.valore) : <Euro className="h-3 w-3" />}
          </button>
        ) : (
          <input
            autoFocus
            value={valore}
            onChange={(e) => setValore(e.target.value)}
            onBlur={salvaValore}
            onKeyDown={(e) => {
              if (e.key === "Enter") salvaValore();
              if (e.key === "Escape") setValore(null);
            }}
            placeholder="€"
            aria-label="Valore in euro"
            className="w-16 shrink-0 rounded border border-slate-300 px-1 py-0.5 text-right text-[11px]"
          />
        )}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <span className="rounded-full bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">
          {opp.areaNome}
        </span>
        {/* la fase: dal telefono si sposta da qui */}
        <select
          value={faseDi(opp)}
          onChange={(e) =>
            cambiaFase(opp.id, e.target.value as FaseOpportunita)
          }
          aria-label="Fase della trattativa"
          className="rounded border-0 bg-slate-100 py-0 pl-1 pr-5 text-[10px] text-slate-600"
        >
          {FASI_OPPORTUNITA.map((f) => (
            <option key={f} value={f}>
              {FASE_LABELS[f]}
            </option>
          ))}
        </select>
        {mostraChi && opp.creatoDaNome && (
          <span className="text-[10px] text-slate-400">
            {opp.creatoDaNome.split(" ")[0]}
          </span>
        )}
      </div>
      <p className="mt-1.5 truncate text-[11px] text-slate-500">
        {ultimo && IconaUltimo ? (
          <>
            <IconaUltimo className="mr-0.5 inline h-3 w-3" />
            {TIPO_INTERAZIONE_LABELS[ultimo.tipo]} {quantoFa(ultimo.data)}
            {ultimo.testo ? ` · ${ultimo.testo}` : ""}
          </>
        ) : (
          "Ancora nessun contatto"
        )}
      </p>
      {prossimo && IconaProssimo ? (
        <p
          className={cn(
            "mt-0.5 truncate text-[11px] font-medium",
            situazione === "ritardo"
              ? "text-red-700"
              : situazione === "oggi"
                ? "text-sky-700"
                : "text-slate-700",
          )}
        >
          → <IconaProssimo className="mr-0.5 inline h-3 w-3" />
          {TIPO_INTERAZIONE_LABELS[prossimo.tipo]} {quandoSara(prossimo.data)}
          {situazione === "ritardo" && " · in ritardo"}
        </p>
      ) : (
        <button
          type="button"
          onClick={onNuovoPasso}
          className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 hover:underline"
        >
          <AlertTriangle className="h-3 w-3" /> Nessun prossimo passo · fissalo
        </button>
      )}
      <div className="mt-1.5 flex items-center gap-1">
        <button
          type="button"
          onClick={onFatto}
          className="inline-flex items-center gap-1 rounded bg-emerald-600 px-1.5 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
        >
          <Check className="h-3 w-3" /> Fatto
        </button>
        <button
          type="button"
          onClick={onNuovoPasso}
          title="Metti in calendario un passo"
          className="rounded border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-600 hover:bg-slate-50"
        >
          + Passo
        </button>
        <span className="ml-auto flex gap-0.5">
          <button
            type="button"
            onClick={onVinta}
            title="Vinta"
            className="grid h-5 w-5 place-items-center rounded text-emerald-700 hover:bg-emerald-50"
          >
            <Trophy className="h-3 w-3" />
          </button>
          <button
            type="button"
            onClick={onPersa}
            title="Persa"
            className="grid h-5 w-5 place-items-center rounded text-red-600 hover:bg-red-50"
          >
            <XCircle className="h-3 w-3" />
          </button>
        </span>
      </div>
    </div>
  );
}

// ── la finestra ──────────────────────────────────────────────────────
function Finestra({
  titolo,
  onChiudi,
  children,
}: {
  titolo: string;
  onChiudi: () => void;
  children: React.ReactNode;
}) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[70] grid place-items-center bg-slate-900/40 p-4"
      onClick={onChiudi}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titolo}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") onChiudi();
        }}
        className="max-h-[92vh] w-full max-w-md space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-xl"
      >
        <p className="font-semibold text-slate-900">{titolo}</p>
        {children}
      </div>
    </div>,
    document.body,
  );
}

function Tipi({
  valore,
  onChange,
  piccoli,
}: {
  valore: TipoInterazione;
  onChange: (t: TipoInterazione) => void;
  piccoli?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {TIPI_INTERAZIONE.filter((t) => !piccoli || t !== "nota").map((t) => {
        const Icona = ICONA_INTERAZIONE[t];
        return (
          <button
            key={t}
            type="button"
            onClick={() => onChange(t)}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
              t === valore
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-400",
            )}
          >
            <Icona className="h-3 w-3" /> {TIPO_INTERAZIONE_LABELS[t]}
          </button>
        );
      })}
    </div>
  );
}

// ── IL PROSSIMO PASSO: un clic ───────────────────────────────────────
type Prossimo = { quando: string; tipo: TipoInterazione } | null;
const SCORCIATOIE: [string, number][] = [
  ["Domani", 1],
  ["Fra 3 giorni", 3],
  ["Fra una settimana", 7],
  ["Fra 2 settimane", 14],
];

function SceltaProssimo({
  valore,
  onChange,
  tieni,
}: {
  valore: Prossimo;
  onChange: (p: Prossimo) => void;
  /** c'è già un passo in programma: si può tenere quello */
  tieni?: string;
}) {
  const tipo = valore?.tipo ?? "chiamata";
  const scorciatoia = (n: number) => campo(fraGiorni(n));
  return (
    <div className="space-y-1.5 rounded-lg bg-slate-50 p-2">
      <p className="text-xs font-semibold text-slate-700">
        E il prossimo passo?
      </p>
      <div className="flex flex-wrap gap-1">
        {tieni && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className={cn(
              "rounded-full border px-2 py-0.5 text-xs",
              valore == null
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-600",
            )}
          >
            Tengo quello in programma: {tieni}
          </button>
        )}
        {SCORCIATOIE.map(([nome, n]) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange({ quando: scorciatoia(n), tipo })}
            className={cn(
              "rounded-full border px-2 py-0.5 text-xs",
              valore?.quando === scorciatoia(n)
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-600",
            )}
          >
            {nome}
          </button>
        ))}
        {!tieni && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className={cn(
              "rounded-full border px-2 py-0.5 text-xs",
              valore == null
                ? "border-red-600 bg-red-600 text-white"
                : "border-slate-200 bg-white text-slate-500",
            )}
          >
            Nessuno
          </button>
        )}
      </div>
      {valore && (
        <>
          <input
            type="datetime-local"
            value={valore.quando}
            onChange={(e) => onChange({ ...valore, quando: e.target.value })}
            className="input !py-1 text-xs"
            aria-label="Quando"
          />
          <Tipi
            valore={tipo}
            onChange={(t) => onChange({ ...valore, tipo: t })}
            piccoli
          />
          <AvvisoSovrapposizioni quando={valore.quando} durataMin={30} />
        </>
      )}
      {!valore && !tieni && (
        <p className="text-[11px] text-red-700">
          Senza prossimo passo la scheda resta rossa sulla lavagna.
        </p>
      )}
    </div>
  );
}

// ── ✓ FATTO: cosa hai fatto, in dieci secondi ────────────────────────
function RegistraFatto({
  s,
  onChiudi,
  onFatto,
}: {
  s: Scheda;
  onChiudi: () => void;
  onFatto: (t: string) => void;
}) {
  const { opp, prossimo } = s;
  const fineOggi = new Date(inizioOggi().getTime() + GIORNO).toISOString();
  // il passo in programma di oggi (o arretrato) è quasi sempre quello fatto
  const [eQuello, setEQuello] = useState(
    !!prossimo && prossimo.data < fineOggi,
  );
  const [tipo, setTipo] = useState<TipoInterazione>(
    prossimo?.tipo ?? "chiamata",
  );
  const [nota, setNota] = useState("");
  const [fase, setFase] = useState<FaseOpportunita>(faseDi(opp));
  // se il passo in programma resta (non è quello fatto), di serie si tiene
  const resta = prossimo && !eQuello ? prossimo : undefined;
  const [dopo, setDopo] = useState<Prossimo>(
    resta ? null : { quando: campo(fraGiorni(3)), tipo: "chiamata" },
  );
  const [ultimoResta, setUltimoResta] = useState(!!resta);
  if (!!resta !== ultimoResta) {
    setUltimoResta(!!resta);
    setDopo(resta ? null : { quando: campo(fraGiorni(3)), tipo: "chiamata" });
  }

  const salva = () => {
    const testo = nota.trim() || undefined;
    if (eQuello && prossimo) {
      if (prossimo.tipo !== tipo) modificaStep(prossimo.id, { tipo });
      segnaStepFatto(prossimo.id, testo);
    } else {
      registraStep({
        personaId: opp.personaId,
        aziendaId: opp.aziendaId,
        opportunitaId: opp.id,
        tipo,
        testo,
      });
    }
    if (dopo?.quando)
      pianificaStep({
        personaId: opp.personaId,
        aziendaId: opp.aziendaId,
        opportunitaId: opp.id,
        tipo: dopo.tipo,
        quando: new Date(dopo.quando).toISOString(),
        durataMin: 30,
      });
    if (fase !== faseDi(opp)) cambiaFase(opp.id, fase);
    onFatto(
      `✓ ${nomeDi(opp)}: ${TIPO_INTERAZIONE_LABELS[tipo].toLowerCase()} segnata${dopo?.quando ? ` · prossimo passo ${quandoSara(new Date(dopo.quando).toISOString())}` : ""}.`,
    );
    onChiudi();
  };

  return (
    <Finestra titolo={`✓ ${nomeDi(opp)} · ${opp.areaNome}`} onChiudi={onChiudi}>
      {prossimo && (
        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={eQuello}
            onChange={(e) => setEQuello(e.target.checked)}
          />
          È il passo che era in programma:{" "}
          {TIPO_INTERAZIONE_LABELS[prossimo.tipo]} {quandoSara(prossimo.data)}
        </label>
      )}
      <div className="space-y-1">
        <p className="text-xs font-semibold text-slate-700">Cosa hai fatto?</p>
        <Tipi valore={tipo} onChange={setTipo} />
      </div>
      <input
        autoFocus
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") salva();
        }}
        placeholder="Com'è andata, in una riga (facoltativo)"
        className="input text-xs"
      />
      <SceltaProssimo
        valore={dopo}
        onChange={setDopo}
        tieni={
          resta
            ? `${TIPO_INTERAZIONE_LABELS[resta.tipo]} ${quandoSara(resta.data)}`
            : undefined
        }
      />
      <label className="flex items-center gap-2 text-xs text-slate-700">
        A che punto siamo?
        <select
          value={fase}
          onChange={(e) => setFase(e.target.value as FaseOpportunita)}
          className="input !w-auto !py-0.5 text-xs"
        >
          {FASI_OPPORTUNITA.map((f) => (
            <option key={f} value={f}>
              {FASE_LABELS[f]}
            </option>
          ))}
        </select>
      </label>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onChiudi}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
        >
          Annulla
        </button>
        <button
          type="button"
          onClick={salva}
          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          Salva
        </button>
      </div>
    </Finestra>
  );
}

// ── PERSA: il motivo con un clic ─────────────────────────────────────
function ChiudiPersa({
  o,
  onChiudi,
  onFatto,
}: {
  o: Opportunita;
  onChiudi: () => void;
  onFatto: (motivo: string) => void;
}) {
  return (
    <Finestra
      titolo={`${nomeDi(o)} · ${o.areaNome}: perché è persa?`}
      onChiudi={onChiudi}
    >
      <div className="flex flex-wrap gap-1.5">
        {MOTIVI_PERSO.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              chiudiOpportunita(o.id, "persa", { motivoPerdita: m });
              onFatto(m);
            }}
            className="rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            {m}
          </button>
        ))}
      </div>
      <p className="text-[11px] text-slate-500">
        Si può sempre riaprire dalla sua storia.
      </p>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={onChiudi}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
        >
          Annulla
        </button>
      </div>
    </Finestra>
  );
}

// ── + NUOVA TRATTATIVA: un modulo solo ───────────────────────────────
function NuovaTrattativa({
  persone,
  aziende,
  onChiudi,
  onFatto,
}: {
  persone: { id: string; label: string }[];
  aziende: { id: string; label: string }[];
  onChiudi: () => void;
  onFatto: (t: string) => void;
}) {
  const tuttePersone = usePersone();
  const aree = useAreeOperative();
  const [personaId, setPersonaId] = useState("");
  const [aziendaId, setAziendaId] = useState("");
  const [areaId, setAreaId] = useState("");
  const [valore, setValore] = useState("");
  const [fonte, setFonte] = useState("");
  const [note, setNote] = useState("");
  const [primo, setPrimo] = useState<Prossimo>({
    quando: campo(fraGiorni(1)),
    tipo: "chiamata",
  });
  const [errore, setErrore] = useState("");

  const salva = () => {
    if (!personaId && !aziendaId) return setErrore("chi");
    if (!areaId) return setErrore("area");
    const o = apriOpportunita({
      personaId: personaId || undefined,
      aziendaId: personaId ? undefined : aziendaId || undefined,
      areaId,
      note: note.trim() || undefined,
    });
    const n = Number(valore.replace(/\./g, "").replace(",", "."));
    const patch: Partial<Opportunita> = {};
    if (valore.trim() && Number.isFinite(n)) patch.valore = n;
    if (fonte) patch.fonte = fonte;
    if (Object.keys(patch).length) updateOpportunita(o.id, patch);
    if (primo?.quando)
      pianificaStep({
        personaId: o.personaId,
        aziendaId: o.aziendaId,
        opportunitaId: o.id,
        tipo: primo.tipo,
        quando: new Date(primo.quando).toISOString(),
        durataMin: 30,
      });
    onFatto(`✓ Nuova trattativa: ${nomeDi(o)} · ${o.areaNome}.`);
  };

  return (
    <Finestra titolo="Nuova trattativa" onChiudi={onChiudi}>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Contatto
          </span>
          <ComboRicerca
            ariaLabel="Contatto"
            valore={personaId}
            opzioni={persone}
            onChange={(id) => {
              setPersonaId(id);
              setErrore("");
              const p = tuttePersone.find((x) => x.id === id);
              if (p?.aziendaId) setAziendaId(p.aziendaId);
            }}
            etichettaVuoto="— Nessuno —"
            placeholder="Scrivi per cercare…"
          />
        </div>
        <div>
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Azienda
          </span>
          <ComboAzienda
            ariaLabel="Azienda"
            valore={aziendaId}
            opzioni={aziende}
            onChange={(id) => {
              setAziendaId(id);
              setErrore("");
            }}
            etichettaVuoto="— Nessuna —"
            dove="nella trattativa"
          />
        </div>
      </div>
      {errore === "chi" && (
        <p className="text-xs text-red-700">
          Scegli il contatto o l&apos;azienda (o creala qui sopra).
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-[1fr_7rem]">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Su cosa
          </span>
          <select
            value={areaId}
            onChange={(e) => {
              setAreaId(e.target.value);
              setErrore("");
            }}
            className={cn(
              "input text-xs",
              errore === "area" && "border-red-400",
            )}
          >
            <option value="">— scegli l&apos;area —</option>
            {aree.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Vale (€)
          </span>
          <input
            value={valore}
            onChange={(e) => setValore(e.target.value)}
            placeholder="a occhio"
            className="input text-xs"
          />
        </label>
      </div>
      {errore === "area" && (
        <p className="text-xs text-red-700">
          Scegli su quale area è la trattativa.
        </p>
      )}
      <div className="space-y-1">
        <span className="block text-xs font-medium text-slate-500">
          Da dove arriva
        </span>
        <div className="flex flex-wrap gap-1">
          {FONTI.filter((f) => f !== "import").map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFonte(fonte === f ? "" : f)}
              className={cn(
                "rounded-full border px-2 py-0.5 text-xs",
                fonte === f
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-600",
              )}
            >
              {FONTE_LABELS[f]}
            </button>
          ))}
        </div>
      </div>
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Due parole (facoltativo)"
        className="input text-xs"
      />
      <SceltaProssimo valore={primo} onChange={setPrimo} />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onChiudi}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600"
        >
          Annulla
        </button>
        <button
          type="button"
          onClick={salva}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Crea la trattativa
        </button>
      </div>
    </Finestra>
  );
}
