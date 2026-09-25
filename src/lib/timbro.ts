"use client";

/**
 * 🕐 IL TIMBRO: QUANDO QUESTA RIGA È STATA CAMBIATA L'ULTIMA VOLTA
 * (24/09/2026, dopo la giornata degli appuntamenti che si s-facevano e dei
 * compiti che saltavano di giorno).
 *
 * IL PROBLEMA. Quando due computer hanno la stessa riga diversa, il CRM
 * deve decidere chi ha ragione. Oggi decide guardando la «ricevuta»
 * dell'ultima spinta riuscita di quel browser: se la copia locale non
 * combacia, si presume «lavoro scritto qui e non ancora salito» e vince
 * il locale. Ma quella ricevuta è una faccenda interna di ogni browser, e
 * quando si disallinea — una scheda aperta da ore, una sincronizzazione
 * finita in errore — il browser si convince di avere del lavoro non
 * salvato e sovrascrive quello buono. Il «non fatto» di ieri copre il
 * «fatto» di oggi.
 *
 * Il CRM, semplicemente, NON SAPEVA quale delle due copie fosse la più
 * recente: appuntamenti, compiti e note non portavano nessuna data di
 * ultima modifica. (Progetti, preventivi e anagrafiche sì — e infatti non
 * hanno mai dato questo problema.)
 *
 * COSA FA QUESTO PEZZO. A ogni salvataggio confronta le righe con com'erano
 * un attimo prima e timbra QUELLE CAMBIATE con l'ora di adesso. Le altre
 * restano intatte, col loro timbro vecchio.
 *
 * CHI LO USA. La fusione di `sincronizzazione.ts` (dal 25/09/2026): quando
 * una riga risulta «scritta qui e non ancora salita» ma il database ne ha
 * una copia con un timbro più recente, vince il database. Se una delle due
 * copie non è timbrata si ricade sulla regola della ricevuta.
 *
 * ⚠️ PERCHÉ SI TIMBRA QUI E NON ALTROVE. `write()` è il collo di bottiglia
 * di ogni negozio: ci passano tutte le modifiche, e non se ne dimentica
 * nessuna. E soprattutto NON ci passa la sincronizzazione, che riscrive
 * il browser per conto suo (`salvaLocale` + `avvisaScrittaQui`): se ci
 * passasse, ogni computer timbrerebbe tutto a ogni giro e i timbri non
 * vorrebbero più dire niente.
 */

/** Una riga che può portare il timbro. */
export type ConTimbro = { id?: string; aggiornatoAt?: string };

/**
 * La firma del contenuto, TIMBRO ESCLUSO: serve solo a capire se la riga è
 * cambiata. Le chiavi si ordinano, così due copie con gli stessi valori
 * scritti in ordine diverso risultano uguali — se no si timbrerebbe una
 * riga che nessuno ha toccato.
 */
function firma(r: Record<string, unknown>): string {
  return JSON.stringify(
    Object.keys(r)
      .filter((k) => k !== "aggiornatoAt")
      .sort()
      .map((k) => [k, r[k]]),
  );
}

/**
 * Timbra le righe cambiate. Torna un elenco nuovo; quelle non toccate sono
 * gli stessi oggetti di prima, così React non ridisegna per niente.
 */
export function timbra<T extends ConTimbro>(prima: T[], dopo: T[]): T[] {
  const vecchie = new Map<string, string>();
  for (const r of prima) {
    const id = String(r.id ?? "");
    if (id) vecchie.set(id, firma(r as Record<string, unknown>));
  }
  const adesso = new Date().toISOString();
  return dopo.map((r) => {
    const id = String(r.id ?? "");
    // riga senza id: non si sa dire se è cambiata, si lascia com'è
    if (!id) return r;
    const prima = vecchie.get(id);
    // nuova di zecca, oppure il contenuto è diverso: si timbra
    if (prima === undefined || prima !== firma(r as Record<string, unknown>))
      return { ...r, aggiornatoAt: adesso };
    return r;
  });
}
