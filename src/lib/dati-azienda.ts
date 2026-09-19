// I DATI DI SCALAWEB SULLA CARTA INTESTATA (19/09/2026, richiesta
// dell'utente): finiscono sotto al logo e nel piè di pagina dei PDF.
// Un campo vuoto semplicemente non si stampa.
export const DATI_AZIENDA = {
  ragioneSociale: "Scalaweb SRL",
  sottotitolo: "Agenzia digitale",
  partitaIva: "",
  sede: "",
  telefono: "",
  email: "",
  sito: "",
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
