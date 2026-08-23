// 📂 L'ARCHIVIO AUTOMATICO — quando un preventivo passa ad «Accettato SÌ»
// il CRM: 1) copia il modello «A) Standard Cliente» nella raccolta
// «Progetti Attivi» di Dati Clienti, rinominato col nome del cliente
// (se la cartella c'è già, la riusa: niente doppioni); 2) disegna il
// PDF del preventivo SENZA la parte economica; 3) lo deposita in
// «Condivisa/Documenti» della cartella del cliente.
import { NextResponse } from "next/server";
import {
  creaCartellaCliente,
  depositaFileCliente,
} from "@/lib/sharepoint-server";
import {
  generaPreventivoVociPdf,
  type PreventivoVociDati,
} from "@/lib/preventivo-pdf";
import { chiamanteAttivo } from "@/lib/guardia-api";

// La copia del modello su SharePoint può prendere qualche secondo.
export const maxDuration = 60;

/** Dove va il preventivo senza prezzi, dentro la cartella del cliente. */
const DESTINAZIONE = "Condivisa/Documenti";

export async function POST(request: Request) {
  const chi = await chiamanteAttivo();
  if (!chi) {
    return NextResponse.json(
      { ok: false, errore: "Devi essere entrato col tuo account." },
      { status: 401 },
    );
  }

  const corpo = (await request.json().catch(() => null)) as {
    cliente?: string;
    preventivo?: PreventivoVociDati;
  } | null;
  const cliente = corpo?.cliente?.trim();
  const p = corpo?.preventivo;
  if (!cliente) {
    return NextResponse.json(
      { ok: false, errore: "Manca il nome del cliente." },
      { status: 400 },
    );
  }

  // ── 1. la cartella del cliente (copia del modello, o riuso) ──────────
  const cartella = await creaCartellaCliente(cliente);
  if (!cartella.ok) {
    return NextResponse.json(
      { ok: false, errore: cartella.errore, dettaglio: cartella.dettaglio },
      { status: 502 },
    );
  }

  // ── 2+3. il preventivo senza prezzi, depositato in Condivisa/Documenti
  let fileUrl: string | undefined;
  if (p && Array.isArray(p.sezioni) && p.sezioni.length > 0) {
    const pdf = await generaPreventivoVociPdf(p);
    const nomeFile = `${p.numero ?? "Offerta"} - servizi (senza prezzi).pdf`;
    const dep = await depositaFileCliente(cliente, DESTINAZIONE, nomeFile, pdf);
    if (!dep.ok) {
      // la cartella intanto c'è: si risponde ok a metà, con l'avviso
      return NextResponse.json({
        ok: true,
        cartellaCreata: cartella.dati.creata,
        cartellaUrl: cartella.dati.url,
        avviso: `Cartella pronta, ma il deposito del PDF non è riuscito: ${dep.errore}`,
      });
    }
    fileUrl = dep.dati.url;
  }

  return NextResponse.json({
    ok: true,
    cartellaCreata: cartella.dati.creata,
    cartellaUrl: cartella.dati.url,
    fileUrl,
  });
}
