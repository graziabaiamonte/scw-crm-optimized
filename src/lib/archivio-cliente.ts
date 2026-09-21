"use client";

// IL PONTE VERSO L'ARCHIVIO CLIENTI — quando un preventivo passa ad
// «Accettato SÌ», da qui parte la chiamata che fa nascere su SharePoint
// la cartella del cliente (copia del modello «A) Standard Cliente») con
// dentro, in Condivisa/Documenti:
//   · la SCHEDA D'ORDINE (i servizi dell'offerta, senza prezzi)
//   · il CONTRATTO compilato in PDF
// NIENTE PREZZI IN AUTOMATICO (scelta dell'utente): la parte economica
// se la scarica lui col «PDF unico» e la archivia a mano. Anche i report
// restano manuali. Risponde con una frase pronta da mostrare a video.
import { RICORRENZE, RIC_LABELS } from "@/lib/preventivo-store";
import type { PreventivoInviato } from "@/lib/archivio-preventivi-store";
import { getContatto } from "@/lib/contatti-store";

export async function archiviaClienteAccettato(
  p: PreventivoInviato,
  numero?: number,
): Promise<string> {
  try {
    const numeroTxt = numero
      ? `PREV-${String(numero).padStart(4, "0")}`
      : undefined;

    // la SCHEDA D'ORDINE: voci senza la parte economica. Segue la stessa
    // scelta del preventivo: con i raggruppamenti per pagamento, oppure
    // tutte le voci di seguito senza titoli (21/09/2026).
    const perScheda = (r: (typeof p.righe)[number]) => ({
      nome: r.nome,
      descrizione: r.descrizione || undefined,
      codice: r.codice,
      // il codice di riferimento ha una riga sua nel PDF
      riferimento: r.codiceRiferimento?.trim() || undefined,
      quantita: String(r.quantita),
    });
    const sezioni = p.senzaRaggruppamenti
      ? [{ titolo: "", righe: p.righe.map(perScheda) }]
      : RICORRENZE.map((ric) => {
          const righe = p.righe.filter((r) => r.ricorrenza === ric);
          if (righe.length === 0) return null;
          return { titolo: RIC_LABELS[ric], righe: righe.map(perScheda) };
        }).filter((s) => s !== null);

    // il CONTRATTO: il tipo lo sceglie il Pagamento (canoni → Rateale)
    const rateale = p.righe.some((r) => r.ricorrenza !== "una_tantum");

    const risposta = await fetch("/api/archivio/accettato", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        cliente: p.cliente,
        preventivo: {
          numero: numeroTxt,
          numeroVecchio: p.numeroVecchio || undefined,
          cliente: p.cliente,
          clientePiva: getContatto(p.contattoId)?.partitaIva?.trim() || undefined,
          dataTxt: new Date(p.data).toLocaleDateString("it-IT"),
          scadenzaTxt: p.scadenza
            ? new Date(p.scadenza).toLocaleDateString("it-IT")
            : undefined,
          sezioni,
        },
        contratto: {
          tipo: rateale ? "rateale" : "una_tantum",
          numero: numero ?? 0,
          mesi: p.durataMesi ?? 12,
          dataInvio: p.inviatoAt ?? p.data,
          dataOfferta: p.data,
        },
      }),
    });
    const j = await risposta.json().catch(() => null);
    if (!j?.ok) {
      return `⚠️ Archivio SharePoint: ${j?.errore ?? "qualcosa non ha risposto"}.`;
    }
    const pezzi = ["scheda d'ordine", j.contrattoOk ? "contratto" : null]
      .filter(Boolean)
      .join(" + ");
    const dove = j.cartellaCreata
      ? "Creata su SharePoint la cartella del cliente"
      : "Cartella del cliente già su SharePoint";
    const avvisi = (j.avvisi as string[] | undefined)?.length
      ? ` ⚠️ ${j.avvisi.join(" · ")}`
      : "";
    return `📂 ${dove}: dentro ${pezzi}.${avvisi}`;
  } catch {
    return "⚠️ Archivio SharePoint non raggiungibile: la cartella non è stata creata.";
  }
}
