// IL CONTENUTO DI UNA RIGA DEL PIANO, in sola lettura (01/10/2026): il
// testo unico come sempre, oppure — se la riga ha un testo per canale — un
// testo per ogni canale col suo cartellino. Lo usano il PDF e il modulo
// online del cliente, così leggono la stessa cosa che si vede nel CRM.
import { cn } from "@/lib/utils";
import {
  COLORE_CANALE,
  COLORE_CANALE_ALTRO,
  testiPerCanale,
} from "@/lib/piano-canali";

export function ContenutoRiga({
  riga,
  piccolo = false,
}: {
  riga: { canali?: string[]; varianti?: Record<string, string>; contenuto?: string };
  /** cartellini più piccoli (il PDF) */
  piccolo?: boolean;
}) {
  const testi = testiPerCanale(riga);
  if (!testi)
    return <span className="whitespace-pre-line">{riga.contenuto ?? "—"}</span>;
  return (
    <div className="space-y-1.5">
      {testi.map(({ canale, testo }) => (
        <div key={canale}>
          <span
            className={cn(
              "inline-block rounded px-1 font-semibold",
              piccolo ? "text-[8px]" : "text-[10px]",
              COLORE_CANALE[canale] ?? COLORE_CANALE_ALTRO,
            )}
          >
            {canale}
          </span>
          <div className="whitespace-pre-line">{testo.trim() || "—"}</div>
        </div>
      ))}
    </div>
  );
}
