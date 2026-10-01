// IL PIANO DEL BLOG (29-30/09/2026) — le regole, senza "use client":
// le usano sia le pagine sia l'Excel, che si costruisce sul server.
// ── IL PIANO DEL BLOG (29/09/2026) ──────────────────────────────────────
// Quando fra i servizi accettati c'è uno «Sviluppo Blog» (oggi Sviluppo
// Blog Seo S1 e S2, domani altri) il progetto ha la porta per un piano
// SUO, separato dal piano editoriale social. Si riconosce dal NOME del
// servizio, così vale per tutti gli «Sviluppo Blog» senza elencare codici
// e senza colonne nuove nel database.
export function eServizioBlog(nome?: string): boolean {
  return !!nome && /sviluppo\s+blog/i.test(nome);
}

/** L'ARTICOLO del blog sta tutto nel campo «contenuto».
 *  - Fino al 01/10/2026 era testo semplice: la PRIMA RIGA è il titolo, il
 *    resto è il testo (le righe vecchie si leggono ancora così).
 *  - Dal 01/10/2026 (richiesta dell'utente) è un articolo FORMATTATO:
 *    Titolo, Sottotitoli e Testo, scritti nella stessa casella e salvati
 *    come HTML semplice (solo <h1>, <h2>, <p>, <br>), così chi lo pubblica
 *    lo copia e lo incolla sul sito già formattato.
 *  Queste regole non usano il DOM: valgono anche sul server (Excel). */
export type BloccoArticolo = {
  tipo: "titolo" | "sottotitolo" | "testo";
  testo: string;
};

/** Il contenuto è l'articolo formattato (HTML) o il testo semplice di prima? */
export function articoloFormattato(contenuto?: string): boolean {
  return /^\s*<(h1|h2|p)[\s>]/i.test(contenuto ?? "");
}

const ENTITA: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&nbsp;": " ",
};
function decodifica(s: string): string {
  return s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITA[m] ?? m);
}
function codifica(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** L'articolo a blocchi: titolo, sottotitoli e paragrafi di testo. */
export function blocchiArticolo(contenuto?: string): BloccoArticolo[] {
  const c = contenuto ?? "";
  if (!articoloFormattato(c)) {
    // il testo semplice di prima: prima riga = titolo, il resto = testo
    const t = c.replace(/^\s+/, "");
    if (!t.trim()) return [];
    const a = t.indexOf("\n");
    const titolo = (a < 0 ? t : t.slice(0, a)).trim();
    const testo = a < 0 ? "" : t.slice(a + 1).trim();
    return [
      { tipo: "titolo", testo: titolo },
      ...(testo ? [{ tipo: "testo" as const, testo }] : []),
    ];
  }
  const blocchi: BloccoArticolo[] = [];
  for (const m of c.matchAll(/<(h1|h2|p)[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const testo = decodifica(
      m[2].replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""),
    ).trim();
    if (!testo) continue;
    const tag = m[1].toLowerCase();
    blocchi.push({
      tipo: tag === "h1" ? "titolo" : tag === "h2" ? "sottotitolo" : "testo",
      testo,
    });
  }
  return blocchi;
}

/** I blocchi di nuovo in HTML semplice: è quello che si salva e si copia. */
export function htmlArticolo(blocchi: BloccoArticolo[]): string {
  return blocchi
    .map((b) => {
      const tag = b.tipo === "titolo" ? "h1" : b.tipo === "sottotitolo" ? "h2" : "p";
      return `<${tag}>${codifica(b.testo).replace(/\n/g, "<br>")}</${tag}>`;
    })
    .join("");
}

/** L'articolo in testo semplice (report, ricerche): un blocco per paragrafo. */
export function articoloInChiaro(contenuto?: string): string {
  return blocchiArticolo(contenuto)
    .map((b) => b.testo)
    .join("\n\n");
}

/** Titolo e resto del testo: il titolo è il primo blocco «titolo» (o il
 *  primo blocco in assoluto). */
export function titoloEArticolo(contenuto?: string): {
  titolo: string;
  testo: string;
} {
  const blocchi = blocchiArticolo(contenuto);
  const i = Math.max(0, blocchi.findIndex((b) => b.tipo === "titolo"));
  const titolo = blocchi[i]?.testo ?? "";
  return {
    titolo,
    testo: blocchi
      .filter((_, j) => j !== i)
      .map((b) => b.testo)
      .join("\n\n"),
  };
}

/** Il piano è il piano del blog? (il servizioNome è il nome del servizio) */
export function pianoBlog(p: { servizioNome?: string }): boolean {
  return eServizioBlog(p.servizioNome);
}
