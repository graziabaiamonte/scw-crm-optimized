"use client";

import Link from "next/link";
import { Phone, CalendarClock, ListTodo, UserPlus, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  useContatti,
  toggleFatto,
  type Contatto,
  type TipoContatto,
} from "@/lib/contatti-store";

const TIPO: Record<
  TipoContatto,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  lead: { label: "Lead", icon: UserPlus },
  chiamare: { label: "Chiamata", icon: Phone },
  incontrare: { label: "Appuntamento", icon: CalendarClock },
  da_fare: { label: "Da fare", icon: ListTodo },
};

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
function endOfDay(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(23, 59, 59, 999);
  return d;
}

type Gruppo = "In ritardo" | "Oggi" | "Domani" | "Prossimi";

function gruppoDi(c: Contatto): Gruppo {
  const d = new Date(c.quando!);
  if (!c.fatto && d < startOfToday()) return "In ritardo";
  if (d <= endOfDay(0)) return "Oggi";
  if (d <= endOfDay(1)) return "Domani";
  return "Prossimi";
}

const ORDINE: Gruppo[] = ["In ritardo", "Oggi", "Domani", "Prossimi"];

const fmtOra = (q: string) =>
  new Date(q).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
const fmtData = (q: string) =>
  new Date(q).toLocaleDateString("it-IT", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  });

export default function AgendaPage() {
  const contatti = useContatti();
  const conData = contatti
    .filter((c) => c.quando)
    .sort((a, b) => a.quando!.localeCompare(b.quando!));

  const gruppi: Record<Gruppo, Contatto[]> = {
    "In ritardo": [],
    Oggi: [],
    Domani: [],
    Prossimi: [],
  };
  conData.forEach((c) => gruppi[gruppoDi(c)].push(c));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Agenda</h1>
        <p className="text-sm text-slate-500">
          Chiamate e appuntamenti in programma.
        </p>
      </div>

      {conData.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-12 text-center text-sm text-slate-400">
          Nessun appuntamento o chiamata con data. Aggiungi un contatto di tipo
          “Da chiamare” o “Da incontrare” con l&apos;orario.
        </div>
      ) : (
        ORDINE.map((g) =>
          gruppi[g].length === 0 ? null : (
            <section key={g} className="space-y-2">
              <h2
                className={cn(
                  "flex items-center gap-2 text-sm font-semibold",
                  g === "In ritardo" ? "text-red-600" : "text-slate-800",
                )}
              >
                {g}
                <span className="rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-500">
                  {gruppi[g].length}
                </span>
              </h2>
              <ul className="space-y-2">
                {gruppi[g].map((c) => {
                  const m = TIPO[c.tipo];
                  const Icon = m.icon;
                  return (
                    <li
                      key={c.id}
                      className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3"
                    >
                      <button
                        type="button"
                        onClick={() => toggleFatto(c.id)}
                        aria-label="Segna come fatto"
                        className={cn(
                          "grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors",
                          c.fatto
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-300 text-transparent",
                        )}
                      >
                        <Check className="h-4 w-4" />
                      </button>

                      <div className="w-14 shrink-0 text-center">
                        <div className="text-sm font-semibold text-slate-900">
                          {fmtOra(c.quando!)}
                        </div>
                        {g === "Prossimi" || g === "In ritardo" ? (
                          <div className="text-[10px] text-slate-400">
                            {fmtData(c.quando!)}
                          </div>
                        ) : null}
                      </div>

                      <Link
                        href={`/vendita/${c.id}`}
                        className="min-w-0 flex-1 hover:underline"
                      >
                        <div
                          className={cn(
                            "truncate font-medium text-slate-900",
                            c.fatto && "text-slate-400 line-through",
                          )}
                        >
                          {c.azienda || c.nome}
                        </div>
                        <div className="flex items-center gap-1 text-xs text-slate-500">
                          <Icon className="h-3 w-3" /> {m.label}
                          {c.indirizzo && <> · {c.indirizzo}</>}
                        </div>
                      </Link>

                      {c.telefono && (
                        <a
                          href={`tel:${c.telefono}`}
                          aria-label="Chiama"
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                        >
                          <Phone className="h-4 w-4" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ),
        )
      )}
    </div>
  );
}
