// CANCELLARE I DATI DI PROVA (10/12/2026).
// Toglie dal database le righe «e2e-<giro>-…» e per ogni riga di un
// archivio sincronizzato scrive la lapide nella tabella `cancellati`
// (stesso formato di lapidi-store.ts: id «<chiave>|<riga>»). Senza lapide,
// un browser che ha già scaricato quei dati li rimanderebbe su al primo
// avvio. Con `giro` assente toglie i dati di TUTTI i giri rimasti appesi.
import { admin } from "./admin";
import { TABELLE_DEL_GIRO } from "./dati-prova";

export async function cancellaDatiDiProva(giro?: string): Promise<number> {
  const prefisso = giro ? `e2e-${giro}-%` : "e2e-%";
  const db = admin();
  let totale = 0;
  for (const { tabella, chiave } of TABELLE_DEL_GIRO) {
    const { data, error } = await db.from(tabella).select("id").like("id", prefisso);
    if (error) throw new Error(`Lettura di ${tabella}: ${error.message}`);
    // utenti e gruppo hanno id «e2e-…» senza giro: non si toccano mai
    const ids = (data ?? []).map((r) => String(r.id)).filter((id) => /^e2e-[a-z0-9]+-/.test(id) && !id.startsWith("e2e-gruppo"));
    if (ids.length === 0) continue;
    if (chiave) {
      const quando = new Date().toISOString();
      const { error: errLapidi } = await db.from("cancellati").upsert(
        ids.map((id) => ({ id: `${chiave}|${id}`, chiave, riga_id: id, quando, chi_id: "e2e-proprieta", chi_nome: "Test automatici" })),
        { onConflict: "id" },
      );
      if (errLapidi) throw new Error(`Lapidi di ${tabella}: ${errLapidi.message}`);
    }
    const { error: errVia } = await db.from(tabella).delete().in("id", ids);
    if (errVia) throw new Error(`Cancellazione da ${tabella}: ${errVia.message}`);
    totale += ids.length;
  }
  return totale;
}
