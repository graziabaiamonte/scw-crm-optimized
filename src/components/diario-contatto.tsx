"use client";

// IL DIARIO «COSA ABBIAMO FATTO» (09/09/2026) — il riquadro sotto la
// scheda del contatto. È il cuore dei contatti a freddo: ogni volta che
// il venditore sente una persona scrive una riga (chiamata, email,
// WhatsApp, incontro, nota) e, se vuole, decide quando risentirla.
//
// Regola voluta dall'utente: VELOCE e SENZA CAMPI OBBLIGATORI. Si può
// registrare anche solo «Chiamata», senza testo; Invio aggiunge la voce.
// Non passa dal «Salva modifiche» della scheda: ogni riga si salva da sé
// nel momento in cui la scrivi, come un diario.
import { useState } from "react";
import {
  Phone,
  Mail,
  MessageCircle,
  Users,
  StickyNote,
  Trash2,
  BellRing,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  useInterazioni,
  addInterazione,
  removeInterazione,
  TIPI_INTERAZIONE,
  TIPO_INTERAZIONE_LABELS,
  type TipoInterazione,
} from "@/lib/interazioni-store";
import {
  updatePersonaContatto,
  giorniAlRisentire,
  type PersonaContatto,
} from "@/lib/persone-store";

export const ICONA_INTERAZIONE: Record<
  TipoInterazione,
  React.ComponentType<{ className?: string }>
> = {
  chiamata: Phone,
  email: Mail,
  whatsapp: MessageCircle,
  incontro: Users,
  nota: StickyNote,
};

/** "2026-09-15" → "15/09/2026" */
export const fmtGiorno = (d?: string) =>
  d ? new Date(d + "T00:00:00").toLocaleDateString("it-IT") : "";

const fmtQuando = (iso: string) =>
  new Date(iso).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

/** la data di oggi + n giorni, nel formato del campo data */
function fraGiorni(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const gg = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${gg}`;
}

/** Come si legge «fra quanti giorni»: oggi, domani, fra 5 gg, ritardo 2 gg */
export function testoGiorni(g: number): string {
  if (g === 0) return "oggi";
  if (g === 1) return "domani";
  if (g < 0) return `ritardo ${-g} gg`;
  return `fra ${g} gg`;
}

/**
 * Il campo «Risentire il» con le scorciatoie: un tocco e la data è messa.
 * Lo usano il diario e il contatto al volo.
 */
export function CampoRisentire({
  valore,
  onChange,
  className,
}: {
  valore: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  const SCORCIATOIE: [string, number][] = [
    ["domani", 1],
    ["3 gg", 3],
    ["1 sett.", 7],
    ["1 mese", 30],
  ];
  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)}>
      <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
        <BellRing className="h-3.5 w-3.5" /> Risentire il
      </span>
      <input
        type="date"
        value={valore}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Risentire il"
        className="input !w-auto !py-1 text-xs"
      />
      {SCORCIATOIE.map(([label, n]) => (
        <button
          key={label}
          type="button"
          onClick={() => onChange(fraGiorni(n))}
          className={cn(
            "rounded-full border px-2 py-0.5 text-[11px] font-medium",
            valore === fraGiorni(n)
              ? "border-blue-700 bg-blue-700 text-white"
              : "border-slate-200 bg-white text-slate-600 hover:border-slate-400",
          )}
        >
          {label}
        </button>
      ))}
      {valore && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="text-[11px] text-slate-400 hover:text-slate-700"
        >
          nessuna
        </button>
      )}
    </div>
  );
}

export function DiarioContatto({ persona }: { persona: PersonaContatto }) {
  const voci = useInterazioni({ personaId: persona.id });
  const [tipo, setTipo] = useState<TipoInterazione>("chiamata");
  const [testo, setTesto] = useState("");
  const [risentire, setRisentire] = useState("");
  const [daEliminare, setDaEliminare] = useState<string | null>(null);

  const giorni = giorniAlRisentire(persona);

  const aggiungi = () => {
    addInterazione({
      personaId: persona.id,
      aziendaId: persona.aziendaId,
      tipo,
      testo,
      risentireIl: risentire,
    });
    // La data VIVA sulla persona: la nuova voce la decide. Se non ne
    // mette una, il promemoria già arrivato (oggi o passato) si considera
    // fatto e sparisce; uno futuro resta in piedi.
    const scaduto = giorni !== null && giorni <= 0;
    updatePersonaContatto(persona.id, {
      risentireIl: risentire || (scaduto ? undefined : persona.risentireIl),
    });
    setTesto("");
    setRisentire("");
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-800">
          Cosa abbiamo fatto
          <span className="ml-1.5 text-xs font-normal text-slate-400">
            il diario di {persona.nome}
          </span>
        </h2>
        {persona.risentireIl && giorni !== null && (
          <span
            className={cn(
              "flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
              giorni < 0
                ? "bg-red-100 text-red-700"
                : giorni === 0
                  ? "bg-amber-100 text-amber-800"
                  : "bg-slate-100 text-slate-600",
            )}
          >
            <BellRing className="h-3.5 w-3.5" />
            Da risentire il {fmtGiorno(persona.risentireIl)} ·{" "}
            {testoGiorni(giorni)}
            <button
              type="button"
              onClick={() =>
                updatePersonaContatto(persona.id, { risentireIl: undefined })
              }
              title="Segna come fatto: toglie il promemoria"
              className="ml-1 inline-flex items-center gap-0.5 rounded-full bg-white/70 px-1.5 text-[11px] hover:bg-white"
            >
              <Check className="h-3 w-3" /> fatto
            </button>
          </span>
        )}
      </div>

      {/* LA RIGA NUOVA: tipo a pastiglie, testo libero, promemoria. Invio aggiunge. */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          aggiungi();
        }}
        className="space-y-2 rounded-lg border border-dashed border-slate-200 p-2"
      >
        <div className="flex flex-wrap items-center gap-1">
          {TIPI_INTERAZIONE.map((t) => {
            const Icona = ICONA_INTERAZIONE[t];
            const attivo = t === tipo;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTipo(t)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
                  attivo
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-400",
                )}
              >
                <Icona className="h-3 w-3" /> {TIPO_INTERAZIONE_LABELS[t]}
              </button>
            );
          })}
          <input
            value={testo}
            onChange={(e) => setTesto(e.target.value)}
            onKeyDown={(e) => {
              // Invio aggiunge, sempre: non ci si affida all'invio
              // implicito del modulo
              if (e.key === "Enter") {
                e.preventDefault();
                aggiungi();
              }
            }}
            placeholder="Cosa ci siamo detti… (facoltativo, Invio aggiunge)"
            className="input min-w-[12rem] flex-1 !py-1 text-sm"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CampoRisentire valore={risentire} onChange={setRisentire} />
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
          >
            Aggiungi al diario
          </button>
        </div>
      </form>

      {/* LE VOCI: dalla più recente, fitte come nella campana */}
      {voci.length === 0 ? (
        <p className="px-1 pt-3 text-xs text-slate-400">
          Ancora niente: la prima chiamata, email o nota va scritta qui sopra.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-slate-100">
          {voci.map((v) => {
            const Icona = ICONA_INTERAZIONE[v.tipo];
            return (
              <li
                key={v.id}
                className="flex items-start gap-2 px-1 py-1.5 leading-tight"
              >
                <Icona className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-1.5 text-[11px] text-slate-400">
                    <span className="font-medium text-slate-600">
                      {TIPO_INTERAZIONE_LABELS[v.tipo]}
                    </span>
                    <span className="tabular-nums">{fmtQuando(v.data)}</span>
                    {v.creatoDaNome && <span>· {v.creatoDaNome}</span>}
                    {v.risentireIl && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-100 px-1.5 text-[10px] font-medium text-slate-600">
                        <BellRing className="h-2.5 w-2.5" /> risentire il{" "}
                        {fmtGiorno(v.risentireIl)}
                      </span>
                    )}
                  </div>
                  {v.testo && (
                    <p className="whitespace-pre-wrap text-xs text-slate-800">
                      {v.testo}
                    </p>
                  )}
                </div>
                {/* niente finestre di conferma del browser: due tocchi */}
                {daEliminare === v.id ? (
                  <span className="flex shrink-0 items-center gap-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        removeInterazione(v.id);
                        setDaEliminare(null);
                      }}
                      className="rounded-md bg-red-600 px-1.5 py-0.5 font-medium text-white"
                    >
                      Elimina
                    </button>
                    <button
                      type="button"
                      onClick={() => setDaEliminare(null)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      no
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDaEliminare(v.id)}
                    aria-label="Elimina la voce"
                    className="shrink-0 rounded-md p-1 text-slate-300 hover:bg-slate-100 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
