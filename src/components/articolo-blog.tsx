// L'ARTICOLO DEL BLOG in sola lettura (30/09/2026): titolo in grassetto e
// sotto il testo con i suoi a capo. Dal 01/10/2026 anche i SOTTOTITOLI,
// un po' più piccoli del titolo. Lo usano il PDF e il modulo online del
// cliente. Si costruisce dai blocchi, mai iniettando l'HTML salvato.
import { blocchiArticolo } from "@/lib/piano-blog";
import { cn } from "@/lib/utils";

export function ArticoloBlog({
  contenuto,
  className,
}: {
  contenuto?: string;
  className?: string;
}) {
  const blocchi = blocchiArticolo(contenuto);
  if (blocchi.length === 0) return <span className="text-slate-400">—</span>;
  return (
    <div className={cn("space-y-1 break-words", className)}>
      {blocchi.map((b, i) =>
        b.tipo === "titolo" ? (
          <p key={i} className="text-[1.15em] font-bold leading-snug">
            {b.testo}
          </p>
        ) : b.tipo === "sottotitolo" ? (
          <p key={i} className="font-semibold leading-snug">
            {b.testo}
          </p>
        ) : (
          <p key={i} className="whitespace-pre-line leading-snug">
            {b.testo}
          </p>
        ),
      )}
    </div>
  );
}
