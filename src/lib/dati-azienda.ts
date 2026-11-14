// I DATI DI SCALAWEB SULLA CARTA INTESTATA (19/09/2026, richiesta
// dell'utente): finiscono sotto al logo e nel piè di pagina dei PDF.
// Un campo vuoto semplicemente non si stampa.
// Presi dal sito scalaweb.it e dal registro imprese (19/09/2026).
export const DATI_AZIENDA = {
  ragioneSociale: "Scalaweb S.r.l.",
  sottotitolo: "Agenzia digitale",
  partitaIva: "02753160064",
  sede: "Via Circonvallazione 30, 15028 Quattordio (AL)",
  telefono: "+39 0131 1978137",
  email: "info@scalaweb.it",
  sito: "www.scalaweb.it",
  // 14/11/2026: dal modello cartaceo dell'ordine ai fornitori (Ordine FSW)
  pec: "Scalaweb@pec.it",
  codiceUnivoco: "6JXPS2J",
  cellulare: "+39 375 8023 226",
};

/** La riga da carta intestata: «Scalaweb SRL · P.IVA … · sede · tel …». */
export function rigaCartaIntestata(): string {
  const d = DATI_AZIENDA;
  return [
    d.ragioneSociale,
    d.partitaIva ? `P.IVA ${d.partitaIva}` : "",
    d.sede,
    d.telefono ? `Tel. ${d.telefono}` : "",
    d.email,
    d.sito,
  ]
    .filter(Boolean)
    .join("  ·  ");
}
