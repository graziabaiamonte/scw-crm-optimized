// 📂 L'ARCHIVIO AUTOMATICO — quando un preventivo passa ad «Accettato SÌ»
// il CRM prepara il fascicolo del cliente su Dati Clienti:
//   1. copia il modello «A) Standard Cliente» in «Progetti Attivi»,
//      rinominato col nome del cliente (se c'è già: riuso, zero doppioni);
//   2. deposita in Condivisa/Documenti la SCHEDA D'ORDINE (senza prezzi);
//   3. compila il CONTRATTO dal modello di SITOCRM, lo converte in PDF
//      e lo deposita in Condivisa/Documenti.
// NIENTE PREZZI IN AUTOMATICO (scelta dell'utente): la parte economica
// se la scarica lui col «PDF unico» e la archivia a mano dove vuole.
// Anche i report restano manuali.
import { NextResponse } from "next/server";
import {
  creaCartellaCliente,
  depositaFileCliente,
  modelloPerTipo,
  docxInPdf,
} from "@/lib/sharepoint-server";
import { compilaContratto } from "@/lib/contratto-compila";
import {
  generaPreventivoVociPdf,
  type PreventivoVociDati,
} from "@/lib/preventivo-pdf";
import { chiamanteAttivo } from "@/lib/guardia-api";

// Copia del modello + Word→PDF possono prendere qualche secondo.
export const maxDuration = 60;

/** La destinazione dentro la cartella del cliente. */
const CONDIVISA = "Condivisa/Documenti";

const data = (v: string | undefined, ripiego: Date) => {
  if (!v) return ripiego;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? ripiego : d;
};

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
    /** la cartella collegata all'azienda (13/10/2026), o quella scelta */
    cartellaId?: string;
    /** «creane una nuova» anche se ce ne sono di simili */
    nuova?: boolean;
    preventivo?: PreventivoVociDati;
    contratto?: {
      tipo?: "rateale" | "una_tantum";
      numero?: number;
      mesi?: number;
      dataInvio?: string;
      dataOfferta?: string;
    };
  } | null;
  const cliente = corpo?.cliente?.trim();
  const p = corpo?.preventivo;
  if (!cliente) {
    return NextResponse.json(
      { ok: false, errore: "Manca il nome del cliente." },
      { status: 400 },
    );
  }
  const numeroTxt = p?.numero ?? "Offerta";
  const avvisi: string[] = [];

  // ── 1. la cartella del cliente (copia del modello, o riuso) ──────────
  const esito = await creaCartellaCliente(cliente, {
    cartellaId: corpo?.cartellaId || undefined,
    nuova: corpo?.nuova === true,
  });
  if (!esito.ok) {
    return NextResponse.json(
      { ok: false, errore: esito.errore, dettaglio: esito.dettaglio },
      { status: 502 },
    );
  }
  // NIENTE CARTELLA COL NOME ESATTO MA QUALCUNA SIMILE (13/10/2026): non
  // si crea niente e non si deposita niente — sceglie chi ha accettato
  const cartella = esito.dati.cartella;
  if (!cartella) {
    return NextResponse.json({
      ok: true,
      daScegliere: esito.dati.simili ?? [],
    });
  }

  // ── 2. la SCHEDA D'ORDINE in Condivisa/Documenti ──────────────────────
  if (p && Array.isArray(p.sezioni) && p.sezioni.length > 0) {
    const pdf = await generaPreventivoVociPdf(p);
    const dep = await depositaFileCliente(
      cartella.id,
      CONDIVISA,
      `${numeroTxt} - Scheda d'ordine.pdf`,
      pdf,
    );
    if (!dep.ok) avvisi.push(`scheda d'ordine non depositata (${dep.errore})`);
  }

  // ── 3. il CONTRATTO compilato, in PDF, in Condivisa/Documenti ────────
  let contrattoOk = false;
  const c = corpo?.contratto;
  if (c) {
    const tipo = c.tipo === "rateale" ? "rateale" : "una_tantum";
    const oggi = new Date();
    const modello = await modelloPerTipo(tipo);
    if (modello.ok) {
      const { file: docx } = await compilaContratto(modello.dati.file, {
        dataInvio: data(c.dataInvio, oggi),
        dataOfferta: data(c.dataOfferta, oggi),
        numeroPreventivo: Number(c.numero ?? 0),
        mesi: Number(c.mesi ?? 12),
      });
      const pdf = await docxInPdf(`contratto-${Number(c.numero ?? 0)}.docx`, docx);
      if (pdf.ok) {
        const dep = await depositaFileCliente(
          cartella.id,
          CONDIVISA,
          `${numeroTxt} - Contratto.pdf`,
          pdf.dati,
        );
        contrattoOk = dep.ok;
        if (!dep.ok) avvisi.push(`contratto non depositato (${dep.errore})`);
      } else {
        avvisi.push(`contratto non convertito (${pdf.errore})`);
      }
    } else {
      avvisi.push(`modello del contratto non trovato (${modello.errore})`);
    }
  }

  return NextResponse.json({
    ok: true,
    cartellaCreata: esito.dati.creata,
    cartellaUrl: cartella.url,
    cartella,
    contrattoOk,
    avvisi,
  });
}
