"use client";

// IL PONTE VERSO L'ARCHIVIO CLIENTI — quando un preventivo passa ad
// «Accettato SÌ», da qui parte la chiamata che fa creare su SharePoint
// la cartella del cliente (copia del modello «A) Standard Cliente») con
// dentro il preventivo SENZA la parte economica. Risponde con una frase
// pronta da mostrare a video.
import { RICORRENZE, RIC_LABELS } from "@/lib/preventivo-store";
import type { PreventivoInviato } from "@/lib/archivio-preventivi-store";

export async function archiviaClienteAccettato(
  p: PreventivoInviato,
  numero?: number,
): Promise<string> {
  try {
    const sezioni = RICORRENZE.map((ric) => {
      const righe = p.righe.filter((r) => r.ricorrenza === ric);
      if (righe.length === 0) return null;
      return {
        titolo: RIC_LABELS[ric],
        righe: righe.map((r) => ({
          nome: r.nome,
          descrizione: r.descrizione || undefined,
          codice: r.codice,
          quantita: String(r.quantita),
        })),
      };
    }).filter((s) => s !== null);

    const risposta = await fetch("/api/archivio/accettato", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        cliente: p.cliente,
        preventivo: {
          numero: numero
            ? `PREV-${String(numero).padStart(4, "0")}`
            : undefined,
          cliente: p.cliente,
          dataTxt: new Date(p.data).toLocaleDateString("it-IT"),
          scadenzaTxt: p.scadenza
            ? new Date(p.scadenza).toLocaleDateString("it-IT")
            : undefined,
          sezioni,
        },
      }),
    });
    const j = await risposta.json().catch(() => null);
    if (!j?.ok) {
      return `⚠️ Archivio SharePoint: ${j?.errore ?? "qualcosa non ha risposto"}.`;
    }
    if (j.avviso) return `⚠️ ${j.avviso}`;
    return j.cartellaCreata
      ? "📂 Creata su SharePoint la cartella del cliente, col preventivo senza prezzi dentro."
      : "📂 Cartella del cliente già su SharePoint: depositato il preventivo senza prezzi.";
  } catch {
    return "⚠️ Archivio SharePoint non raggiungibile: la cartella non è stata creata.";
  }
}
