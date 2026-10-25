// 👯 I PROGETTI DOPPI (24/10/2026, fase 0 del checkup, difetto 4).
//
// I progetti di un preventivo nascono nel browser di chi lo accetta (o lo
// risalva), e il controllo «ci sono già?» guardava solo quel browser: se i
// progetti appena creati da un collega lì non erano ancora arrivati, ne
// nascevano altri uguali. Il 24/10 non ce n'era nessuno su 569, ma niente
// lo impediva.
//
// Un vincolo rigido nel database NO: il CRM rinumera i giri a uno a uno
// («Allinea», «Mesi passati») e a metà strada due giri hanno per un attimo
// lo stesso numero — il database fermerebbe tutta la sincronizzazione dei
// progetti. Il controllo lo fa invece la sincronizzazione, SOLO per i
// progetti nuovi, prima di mandarli (vedi `fermaProgettiDoppi`), e la
// Salute dei collegamenti mostra quelli che fossero passati lo stesso.
//
// Due progetti sono «lo stesso» quando hanno stesso preventivo, servizio,
// numero del pezzo e numero del giro; per le voci report, stesso
// preventivo e stesso mese.

export const CODICE_REPORT_DOPPI = "REPORT";

export function chiaveProgetto(x: {
  preventivo?: unknown;
  codice?: unknown;
  pezzo?: unknown;
  giro?: unknown;
  mese?: unknown;
  rinnovo?: unknown;
}): string | null {
  const prev = x.preventivo ? String(x.preventivo) : "";
  const codice = x.codice ? String(x.codice) : "";
  if (!prev || !codice) return null; // un progetto fatto a mano: niente regola
  // il lavoro di rinnovo di una voce annuale (24/10/2026): uno per anniversario
  if (x.rinnovo) return `${prev}|${codice}|R${String(x.rinnovo)}`;
  if (codice === CODICE_REPORT_DOPPI)
    return x.mese ? `${prev}|${codice}|${String(x.mese)}` : null;
  return `${prev}|${codice}|${Number(x.pezzo ?? 1)}|${Number(x.giro ?? 0)}`;
}

/** Dalla riga com'è nel browser (nomi dello store). */
export const chiaveDaLocale = (l: Record<string, unknown>) =>
  chiaveProgetto({
    preventivo: l.preventivoId,
    codice: l.servizioCodice,
    pezzo: l.numeroPezzo,
    giro: l.numeroGiro,
    mese: l.mese,
    rinnovo: l.rinnovoDel,
  });

/** Dalla riga com'è nel database (nomi delle colonne). */
export const chiaveDaDb = (r: Record<string, unknown>) =>
  chiaveProgetto({
    preventivo: r.preventivo_id,
    codice: r.servizio_codice,
    pezzo: r.numero_pezzo,
    giro: r.numero_giro,
    mese: r.mese,
    rinnovo: r.rinnovo_del,
  });

/** Un progetto appena nato che nessuno ha ancora toccato: farlo cadere non
 *  perde niente. Il piano si controlla a parte. */
export function nessunoLoHaToccato(l: Record<string, unknown>): boolean {
  if (l.stato === "completato" || l.fatto || l.completatoAt) return false;
  // la consegna dei report e dei lavori di rinnovo la mette il CRM alla
  // nascita; per gli altri progetti una data vuol dire che qualcuno l'ha decisa
  if (l.servizioCodice !== CODICE_REPORT_DOPPI && !l.rinnovoDel && l.scadenza) return false;
  const sezioni = (l.sezioni as Record<string, unknown>[] | undefined) ?? [];
  return sezioni.every((s) =>
    ((s.step as Record<string, unknown>[] | undefined) ?? []).every(
      (x) =>
        !x.fatto &&
        !x.quando &&
        !x.assegnatoA &&
        !x.minuti &&
        !((x.note as unknown[] | undefined)?.length ?? 0),
    ),
  );
}

/** I gruppi di progetti doppi nel browser (per la Salute dei collegamenti). */
export function gruppiDoppi<T extends Record<string, unknown>>(lavori: T[]): T[][] {
  const per = new Map<string, T[]>();
  for (const l of lavori) {
    const k = chiaveDaLocale(l);
    if (k) per.set(k, [...(per.get(k) ?? []), l]);
  }
  return [...per.values()].filter((g) => g.length > 1);
}
