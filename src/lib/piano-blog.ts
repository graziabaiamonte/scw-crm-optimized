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

/** L'ARTICOLO del blog sta tutto nel campo «contenuto», come nel foglio
 *  degli operativi: la PRIMA RIGA è il titolo, il resto è il testo. Così
 *  non serve nessuna colonna nuova, e PDF, Excel e modulo del cliente
 *  mettono il titolo in grassetto. */
export function titoloEArticolo(contenuto?: string): {
  titolo: string;
  testo: string;
} {
  const t = (contenuto ?? "").replace(/^\s+/, "");
  const a = t.indexOf("\n");
  return a < 0
    ? { titolo: t.trim(), testo: "" }
    : { titolo: t.slice(0, a).trim(), testo: t.slice(a + 1).trim() };
}

/** Il piano è il piano del blog? (il servizioNome è il nome del servizio) */
export function pianoBlog(p: { servizioNome?: string }): boolean {
  return eServizioBlog(p.servizioNome);
}
