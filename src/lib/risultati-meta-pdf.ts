// IL REPORT META IN PDF (pdf-lib, lato server) — l'uscita stampabile
// della pagina «Risultati Meta»: campagne + organico + Instagram del
// cliente, nel periodo scelto. I numeri arrivano GIÀ formattati dal
// browser: qui si disegna soltanto. Stesso stile del preventivo PDF.
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";

export type RisultatiMetaPdfDati = {
  cliente: string;
  periodoTxt: string; // "Luglio 2026" o "01/07/2026 – 31/07/2026"
  generatoTxt: string; // "23/08/2026, 15:04"
  campagne?: {
    righe: {
      campagna: string;
      impression: string;
      click: string;
      copertura: string;
      spesa: string;
      ctr: string;
      cpc: string;
    }[];
    totale: { impression: string; click: string; spesa: string };
  };
  organico?: [string, string][]; // [etichetta, valore]
  instagram?: [string, string][];
  avvisi?: string[];
};

const SCURO = rgb(0.06, 0.09, 0.16);
const GRIGIO = rgb(0.39, 0.45, 0.55);
const LINEA = rgb(0.886, 0.91, 0.94);
const SFONDO = rgb(0.945, 0.957, 0.973);
const A4: [number, number] = [595.28, 841.89];
const MARGINE = 48;
const LARGHEZZA = A4[0] - MARGINE * 2;

function san(testo: string): string {
  return testo
    .replace(/[‘’‚]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/…/g, "...")
    .replace(/ /g, " ")
    .replace(/[^\x20-\x7E¡-ÿ€]/g, "");
}

export async function generaRisultatiMetaPdf(
  d: RisultatiMetaPdfDati,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const grassetto = await doc.embedFont(StandardFonts.HelveticaBold);
  let pagina = doc.addPage(A4);
  let y = A4[1] - MARGINE;

  const testo = (
    t: string,
    x: number,
    yy: number,
    opz: { corpo?: number; f?: PDFFont; colore?: ReturnType<typeof rgb>; aDestraDi?: number } = {},
  ) => {
    const f = opz.f ?? font;
    const corpo = opz.corpo ?? 9;
    const s = san(t);
    const x2 =
      opz.aDestraDi != null ? opz.aDestraDi - f.widthOfTextAtSize(s, corpo) : x;
    pagina.drawText(s, { x: x2, y: yy, size: corpo, font: f, color: opz.colore ?? SCURO });
  };
  const serve = (h: number) => {
    if (y - h < MARGINE + 24) {
      pagina = doc.addPage(A4);
      y = A4[1] - MARGINE;
    }
  };

  // ── intestazione ─────────────────────────────────────────────────────
  testo("Scalaweb SRL", MARGINE, y - 16, { corpo: 20, f: grassetto });
  testo("Report Meta (Facebook / Instagram)", MARGINE, y - 30, {
    corpo: 10,
    colore: GRIGIO,
  });
  let yMeta = y - 8;
  for (const [etichetta, valore] of [
    ["Cliente:", d.cliente],
    ["Periodo:", d.periodoTxt],
    ["Generato:", d.generatoTxt],
  ] as [string, string][]) {
    const lv = font.widthOfTextAtSize(san(valore), 9);
    testo(valore, 0, yMeta, { aDestraDi: A4[0] - MARGINE });
    testo(etichetta, 0, yMeta, { colore: GRIGIO, aDestraDi: A4[0] - MARGINE - lv - 4 });
    yMeta -= 13;
  }
  y = Math.min(y - 46, yMeta - 2);
  pagina.drawLine({
    start: { x: MARGINE, y },
    end: { x: A4[0] - MARGINE, y },
    thickness: 1.5,
    color: SCURO,
  });
  y -= 18;

  // ── campagne ─────────────────────────────────────────────────────────
  if (d.campagne) {
    serve(60);
    testo("Campagne pubblicitarie", MARGINE, y - 8, { corpo: 11, f: grassetto });
    y -= 16;
    const C = [
      { nome: "Campagna", l: 0, destra: false },
      { nome: "Impression", l: 55, destra: true },
      { nome: "Click", l: 40, destra: true },
      { nome: "Copertura", l: 55, destra: true },
      { nome: "Spesa", l: 55, destra: true },
      { nome: "CTR", l: 40, destra: true },
      { nome: "CPC", l: 45, destra: true },
    ];
    const fisse = C.slice(1).reduce((t, c) => t + c.l, 0);
    const lNome = LARGHEZZA - fisse - C.length * 5;
    pagina.drawRectangle({ x: MARGINE, y: y - 14, width: LARGHEZZA, height: 16, color: SFONDO });
    {
      let x = MARGINE + 3;
      for (const c of C) {
        const l = c.l === 0 ? lNome : c.l;
        testo(c.nome, x, y - 9, {
          corpo: 7.5, f: grassetto, colore: GRIGIO,
          ...(c.destra ? { aDestraDi: x + l } : {}),
        });
        x += l + 5;
      }
    }
    y -= 20;
    const riga = (
      valori: string[],
      f: PDFFont,
    ) => {
      serve(16);
      let x = MARGINE + 3;
      for (let i = 0; i < C.length; i++) {
        const l = C[i].l === 0 ? lNome : C[i].l;
        let v = valori[i];
        // il nome campagna si accorcia a misura di colonna
        if (i === 0) {
          while (v.length > 4 && font.widthOfTextAtSize(san(v), 8.5) > l) {
            v = v.slice(0, -4) + "…";
          }
        }
        testo(v, x, y - 8, {
          corpo: 8.5, f,
          ...(C[i].destra ? { aDestraDi: x + l } : {}),
        });
        x += l + 5;
      }
      y -= 15;
      pagina.drawLine({
        start: { x: MARGINE, y: y + 2 },
        end: { x: A4[0] - MARGINE, y: y + 2 },
        thickness: 0.5,
        color: LINEA,
      });
    };
    if (d.campagne.righe.length === 0) {
      testo("Nessuna campagna attiva nel periodo.", MARGINE + 3, y - 8, {
        corpo: 8.5,
        colore: GRIGIO,
      });
      y -= 18;
    } else {
      for (const r of d.campagne.righe) {
        riga(
          [r.campagna, r.impression, r.click, r.copertura, r.spesa, r.ctr, r.cpc],
          font,
        );
      }
      riga(
        ["TOTALE", d.campagne.totale.impression, d.campagne.totale.click, "", d.campagne.totale.spesa, "", ""],
        grassetto,
      );
    }
    y -= 8;
  }

  // ── blocchi a etichetta/valore (organico e Instagram) ────────────────
  const blocco = (titolo: string, voci: [string, string][]) => {
    serve(40 + voci.length * 15);
    testo(titolo, MARGINE, y - 8, { corpo: 11, f: grassetto });
    y -= 18;
    for (const [etichetta, valore] of voci) {
      testo(etichetta, MARGINE + 3, y - 8, { corpo: 9, colore: GRIGIO });
      testo(valore, 0, y - 8, { corpo: 9, f: grassetto, aDestraDi: MARGINE + 260 });
      y -= 15;
    }
    y -= 8;
  };
  if (d.organico) blocco("Pagina Facebook (organico)", d.organico);
  if (d.instagram) blocco("Instagram", d.instagram);

  if (d.avvisi && d.avvisi.length > 0) {
    serve(20 + d.avvisi.length * 12);
    for (const a of d.avvisi) {
      testo("⚠ " + a, MARGINE, y - 8, { corpo: 8, colore: GRIGIO });
      y -= 12;
    }
    y -= 6;
  }

  serve(24);
  testo(
    "Dati letti in automatico da Meta (Graph API) dal CRM Scalaweb.",
    MARGINE,
    y - 8,
    { corpo: 7.5, colore: rgb(0.58, 0.64, 0.72) },
  );
  return await doc.save();
}
