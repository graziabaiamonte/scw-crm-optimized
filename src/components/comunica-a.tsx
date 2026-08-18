"use client";

// Zona dedicata "COMUNICA A" — uguale in tutti i form di inserimento
// (appuntamenti, task, compiti, note): scegli la persona (o le persone) a cui
// va comunicato l'evento; chi è selezionato riceverà la notifica.
import { cn } from "@/lib/utils";
import { colorePersona, type Persona } from "@/lib/team-store";

export function ComunicaA({
  team,
  value,
  onChange,
  singolo = false,
  label = "Comunica a",
  hint = "Chi selezioni riceverà la notifica sul suo CRM.",
  obbligatorio = false,
}: {
  team: Persona[];
  value: string[]; // id delle persone selezionate
  onChange: (ids: string[]) => void;
  singolo?: boolean; // una sola persona (es. nota, compito)
  label?: string;
  hint?: string;
  obbligatorio?: boolean;
}) {
  if (team.length === 0) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
        Nessuna persona nel team: il capo può aggiungerle nella pagina{" "}
        <strong>Team</strong>.
      </p>
    );
  }

  const toggle = (id: string) => {
    if (singolo) {
      onChange(value.includes(id) ? [] : [id]);
      return;
    }
    onChange(
      value.includes(id) ? value.filter((x) => x !== id) : [...value, id],
    );
  };

  return (
    <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50/50 p-3">
      <span className="flex items-center gap-1.5 text-sm font-semibold text-indigo-900">
        👥 {label}
        {obbligatorio && <span className="text-red-500">*</span>}
        {!singolo && (
          <span className="text-[10px] font-normal text-indigo-400">
            (una o più persone)
          </span>
        )}
      </span>
      <p className="mt-0.5 text-[11px] text-indigo-500/80">{hint}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {team.map((p) => {
          const on = value.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => toggle(p.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                on
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600 hover:border-indigo-300",
              )}
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: colorePersona(p) }}
              />
              {on ? "✓ " : ""}
              {p.nome}
            </button>
          );
        })}
      </div>
      {value.length === 0 && (
        <p className="mt-1.5 text-[11px] text-slate-400">
          {obbligatorio
            ? "Seleziona almeno una persona."
            : "Nessuno selezionato: resterà solo tuo."}
        </p>
      )}
    </div>
  );
}
