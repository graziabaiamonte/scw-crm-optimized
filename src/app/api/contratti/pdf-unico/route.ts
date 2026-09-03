// 📎 IL PDF UNICO PREVENTIVO+CONTRATTO — la richiesta del CEO vedendo la
// stampa del preventivo, sbloccata dalla concessione di SCRITTURA su
// SharePoint (sera del rientro). Il giro:
//   1. si compila il contratto Word dal modello di SharePoint (come il
//      .docx di sempre: solo i tre punti colorati);
//   2. SharePoint lo converte in PDF (upload d'appoggio → PDF → pulizia);
//   3. il preventivo si disegna in PDF sul server (stesso aspetto della
//      stampa; i numeri arrivano già formattati dal browser);
//   4. i due PDF si cuciono in un file solo: prima il preventivo, poi il
//      contratto.
import { PDFDocument } from "pdf-lib";
import { NextResponse } from "next/server";
import { modelloPerTipo, docxInPdf } from "@/lib/sharepoint-server";
import { compilaContratto } from "@/lib/contratto-compila";
import {
  generaPreventivoPdf,
  type PreventivoPdfDati,
  nomeFileOfferta,
} from "@/lib/preventivo-pdf";
import { chiamanteAttivo } from "@/lib/guardia-api";

// Word→PDF via SharePoint può prendere qualche secondo.
export const maxDuration = 60;

type Corpo = {
  contratto?: {
    tipo?: "rateale" | "una_tantum";
    numero?: number;
    mesi?: number;
    dataInvio?: string;
    dataOfferta?: string;
  };
  preventivo?: PreventivoPdfDati;
};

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

  const corpo = (await request.json().catch(() => null)) as Corpo | null;
  const c = corpo?.contratto;
  const p = corpo?.preventivo;
  if (!c || !p || !Array.isArray(p.sezioni) || p.sezioni.length === 0) {
    return NextResponse.json(
      { ok: false, errore: "Mancano i dati del preventivo o del contratto." },
      { status: 400 },
    );
  }
  const tipo = c.tipo === "rateale" ? "rateale" : "una_tantum";
  const oggi = new Date();

  // ── 1. il contratto Word compilato ────────────────────────────────────
  const modello = await modelloPerTipo(tipo);
  if (!modello.ok) {
    return NextResponse.json(
      { ok: false, errore: modello.errore, dettaglio: modello.dettaglio },
      { status: 502 },
    );
  }
  const { file: docx } = await compilaContratto(modello.dati.file, {
    dataInvio: data(c.dataInvio, oggi),
    dataOfferta: data(c.dataOfferta, oggi),
    numeroPreventivo: Number(c.numero ?? 0),
    mesi: Number(c.mesi ?? 12),
  });

  // ── 2. Word → PDF col giro di SharePoint ──────────────────────────────
  const contrattoPdf = await docxInPdf(
    `contratto-offerta-${Number(c.numero ?? 0)}.docx`,
    docx,
  );
  if (!contrattoPdf.ok) {
    return NextResponse.json(
      { ok: false, errore: contrattoPdf.errore },
      { status: 502 },
    );
  }

  // ── 3. il preventivo disegnato in PDF ─────────────────────────────────
  const preventivoPdf = await generaPreventivoPdf(p);

  // ── 4. la cucitura: preventivo davanti, contratto dietro ──────────────
  const unico = await PDFDocument.create();
  for (const byte of [preventivoPdf, contrattoPdf.dati]) {
    const pezzo = await PDFDocument.load(byte);
    const pagine = await unico.copyPages(pezzo, pezzo.getPageIndices());
    for (const pg of pagine) unico.addPage(pg);
  }
  const fuori = await unico.save();

  const nome = `${nomeFileOfferta(Number(c.numero ?? 0), p.cliente, "preventivo e contratto")}.pdf`;
  return new Response(new Uint8Array(fuori), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`,
    },
  });
}
