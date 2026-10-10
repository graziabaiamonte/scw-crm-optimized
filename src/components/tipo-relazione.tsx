"use client";

// IL TIPO DI UN'ANAGRAFICA (10/10/2026, richiesta dell'utente): «vedere se
// sono fornitori o clienti da una colonna, e poterlo mettere quando si
// inseriscono». È la `relazione` delle aziende (la zona in cui stanno), che
// da oggi hanno anche le persone dei Contatti: se la persona non ne ha una
// sua, vale quella della sua azienda.
// «contatto» qui si legge «Prospect»: non si confonde con i Contatti-persone.
import { useRole } from "@/components/role-context";
import { cn } from "@/lib/utils";
import {
  relazioneDi,
  zoneVisibili,
  type Contatto,
  type Relazione,
} from "@/lib/contatti-store";
import type { PersonaContatto } from "@/lib/persone-store";

export const ETICHETTA_TIPO: Record<Relazione, string> = {
  contatto: "Prospect",
  cliente: "Cliente",
  partner: "Partner",
  fornitore: "Fornitore",
};

const COLORE_TIPO: Record<Relazione, string> = {
  contatto: "bg-slate-100 text-slate-600",
  cliente: "bg-emerald-100 text-emerald-700",
  partner: "bg-violet-100 text-violet-700",
  fornitore: "bg-amber-100 text-amber-800",
};

/** Il tipo di una persona: il suo, oppure quello della sua azienda. */
export function tipoPersona(
  p: PersonaContatto,
  aziende: Contatto[],
): { tipo?: Relazione; ereditato: boolean } {
  if (p.relazione) return { tipo: p.relazione, ereditato: false };
  const az = p.aziendaId ? aziende.find((a) => a.id === p.aziendaId) : undefined;
  return { tipo: az ? relazioneDi(az) : undefined, ereditato: !!az };
}

export function BadgeTipo({
  tipo,
  ereditato,
}: {
  tipo?: Relazione;
  ereditato?: boolean;
}) {
  if (!tipo) return <span className="text-slate-300">—</span>;
  return (
    <span
      title={ereditato ? "Preso dalla sua azienda" : undefined}
      className={cn(
        "whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
        COLORE_TIPO[tipo],
      )}
    >
      {ETICHETTA_TIPO[tipo]}
    </span>
  );
}

/** La tendina del tipo. «Fornitore» c'è solo per chi vede la zona
 *  Fornitori (direttore e capo): un altro lo farebbe sparire a sé stesso. */
export function SceltaTipo({
  value,
  onChange,
  vuoto,
}: {
  value: Relazione | "";
  onChange: (v: Relazione | "") => void;
  /** l'etichetta della scelta vuota (se manca, la scelta vuota non c'è) */
  vuoto?: string;
}) {
  const { role } = useRole();
  const zone = zoneVisibili(role);
  // un fornitore già segnato resta leggibile anche a chi non lo sceglierebbe
  const scelte = zone.includes(value as Relazione) || !value ? zone : [...zone, value];
  return (
    <select
      aria-label="Tipo"
      value={value}
      onChange={(e) => onChange(e.target.value as Relazione | "")}
      className="input"
    >
      {vuoto !== undefined && <option value="">{vuoto}</option>}
      {scelte.map((r) => (
        <option key={r} value={r}>
          {ETICHETTA_TIPO[r]}
        </option>
      ))}
    </select>
  );
}
