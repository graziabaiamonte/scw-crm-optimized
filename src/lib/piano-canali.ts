// I CANALI DEL PIANO e UN TESTO PER CANALE (01/10/2026) — le regole, senza
// "use client": le usano la pagina del piano, il PDF, il modulo del cliente
// e l'Excel, che si costruisce sul server.
//
// Ogni canale scelto sulla riga può avere il suo testo in `varianti`; finché
// non lo si scrive vale `contenuto`, il testo unico delle righe fatte prima.
// Una riga che non ha MAI avuto un testo per canale (le campagne Meta e
// LinkedIn, i piani vecchi) si mostra come sempre, col solo `contenuto`.

import { articoloFormattato, articoloInChiaro } from "@/lib/piano-blog";

/** Lo stesso contenuto su Facebook e Instagram insieme. */
export const CANALE_META = "Meta (FB + IG)";

/** IL TESTO DI PARTENZA (11/11/2026, richiesta dell'utente): il testo base da
 *  cui si scrivono le versioni dei canali. Si sceglie come un canale, ha la
 *  sua casella e lo vede anche il cliente (PDF e link), ma non è un social:
 *  nei report dei canali non si conta. */
export const CANALE_PARTENZA = "Testo di partenza";

export const CANALI = [
  CANALE_PARTENZA,
  CANALE_META,
  "Facebook",
  "Instagram",
  "LinkedIn",
  "YouTube",
  "TikTok",
  "X",
];

/** Il cartellino sopra al testo di ogni canale (classi Tailwind), per
 *  riconoscerli a colpo d'occhio nella pagina, nel PDF e nel modulo. */
export const COLORE_CANALE: Record<string, string> = {
  [CANALE_PARTENZA]: "bg-amber-100 text-amber-900",
  [CANALE_META]: "bg-indigo-100 text-indigo-800",
  Facebook: "bg-blue-100 text-blue-800",
  Instagram: "bg-pink-100 text-pink-800",
  LinkedIn: "bg-sky-100 text-sky-800",
  YouTube: "bg-red-100 text-red-700",
  TikTok: "bg-slate-800 text-white",
  X: "bg-slate-200 text-slate-800",
};
export const COLORE_CANALE_ALTRO = "bg-slate-100 text-slate-600";

type RigaConCanali = {
  canali?: string[];
  varianti?: Record<string, string>;
  contenuto?: string;
};

export function testoDelCanale(r: RigaConCanali, canale: string): string {
  return r.varianti?.[canale] ?? r.contenuto ?? "";
}

/** I canali della riga nell'ordine fisso, non in quello dei clic. */
export function canaliInOrdine(r: RigaConCanali): string[] {
  const scelti = r.canali ?? [];
  return [
    ...CANALI.filter((c) => scelti.includes(c)),
    ...scelti.filter((c) => !CANALI.includes(c)),
  ];
}

/** I testi canale per canale, se la riga ne ha almeno uno scritto apposta;
 *  altrimenti null (si mostra il solo `contenuto`, come prima). */
export function testiPerCanale(
  r: RigaConCanali,
): { canale: string; testo: string }[] | null {
  const canali = canaliInOrdine(r);
  if (canali.length === 0) return null;
  if (!canali.some((c) => r.varianti?.[c] !== undefined)) return null;
  return canali.map((c) => ({ canale: c, testo: testoDelCanale(r, c) }));
}

/** Tutto il contenuto in un testo solo (report, Excel, titolo dello step):
 *  «Canale: testo», un canale per paragrafo. */
export function contenutoInChiaro(r: RigaConCanali): string {
  // l'articolo del blog formattato (01/10/2026): solo il testo
  if (articoloFormattato(r.contenuto)) return articoloInChiaro(r.contenuto);
  const t = testiPerCanale(r);
  if (!t) return r.contenuto ?? "";
  return t
    .filter((x) => x.testo.trim())
    .map((x) => `${x.canale}: ${x.testo.trim()}`)
    .join("\n\n");
}
