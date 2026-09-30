// L'ARTICOLO DEL BLOG in sola lettura (30/09/2026): titolo in grassetto
// (la prima riga del contenuto) e sotto il testo con i suoi a capo. Lo
// usano il PDF e il modulo online del cliente.
import { titoloEArticolo } from "@/lib/piano-blog";
import { cn } from "@/lib/utils";

export function ArticoloBlog({
  contenuto,
  className,
}: {
  contenuto?: string;
  className?: string;
}) {
  const { titolo, testo } = titoloEArticolo(contenuto);
  if (!titolo && !testo) return <span className="text-slate-400">—</span>;
  return (
    <div className={cn("space-y-1 break-words", className)}>
      {titolo && <p className="font-semibold leading-snug">{titolo}</p>}
      {testo && <p className="whitespace-pre-line leading-snug">{testo}</p>}
    </div>
  );
}
