// IL REPORT GOOGLE IN PDF (pdf-lib, lato server, 26/09/2026) — l'uscita
// stampabile della pagina «Risultati Google»: Search Console e/o Google Ads
// del cliente, nel periodo scelto. Stessa grafica del report Meta
// (risultati-meta-pdf.ts); qui però le sezioni sono generiche — tabelle con
// le loro colonne e blocchi etichetta/valore — perché Search Console e Ads
// hanno forme diverse. I numeri arrivano GIÀ formattati dal browser.
import { PDFDocument, PDFFont, StandardFonts, rgb } from "pdf-lib";

export type SezionePdf =
  | {
      tipo: "tabella";
      titolo: string;
      /** larghezza 0 = la colonna prende lo spazio che resta (una sola) */
      colonne: { nome: string; larghezza: number; destra?: boolean }[];
      righe: string[][];
      totale?: string[];
      vuota?: string;
    }
  | { tipo: "voci"; titolo: string; voci: [string, string][] };

export type RisultatiGooglePdfDati = {
  cliente: string;
  periodoTxt: string;
  generatoTxt: string;
  sottotitolo: string; // «Report Google (Search Console)»…
  sezioni: SezionePdf[];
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

export async function generaRisultatiGooglePdf(
  d: RisultatiGooglePdfDati,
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
    const x2 = opz.aDestraDi != null ? opz.aDestraDi - f.widthOfTextAtSize(s, corpo) : x;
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
  testo(d.sottotitolo, MARGINE, y - 30, { corpo: 10, colore: GRIGIO });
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

  // ── le sezioni ───────────────────────────────────────────────────────
  for (const s of d.sezioni) {
    if (s.tipo === "voci") {
      serve(40 + s.voci.length * 15);
      testo(s.titolo, MARGINE, y - 8, { corpo: 11, f: grassetto });
      y -= 18;
      for (const [etichetta, valore] of s.voci) {
        testo(etichetta, MARGINE + 3, y - 8, { corpo: 9, colore: GRIGIO });
        testo(valore, 0, y - 8, { corpo: 9, f: grassetto, aDestraDi: MARGINE + 300 });
        y -= 15;
      }
      y -= 8;
      continue;
    }

    serve(60);
    testo(s.titolo, MARGINE, y - 8, { corpo: 11, f: grassetto });
    y -= 16;
    const fisse = s.colonne.reduce((t, c) => t + c.larghezza, 0);
    const lLibera = LARGHEZZA - fisse - s.colonne.length * 5;
    const larg = (c: { larghezza: number }) => (c.larghezza === 0 ? lLibera : c.larghezza);

    const intestazione = () => {
      pagina.drawRectangle({ x: MARGINE, y: y - 14, width: LARGHEZZA, height: 16, color: SFONDO });
      let x = MARGINE + 3;
      for (const c of s.colonne) {
        testo(c.nome, x, y - 9, {
          corpo: 7.5,
          f: grassetto,
          colore: GRIGIO,
          ...(c.destra ? { aDestraDi: x + larg(c) } : {}),
        });
        x += larg(c) + 5;
      }
      y -= 20;
    };
    intestazione();

    const riga = (valori: string[], f: PDFFont) => {
      if (y - 16 < MARGINE + 24) {
        pagina = doc.addPage(A4);
        y = A4[1] - MARGINE;
        intestazione();
      }
      let x = MARGINE + 3;
      s.colonne.forEach((c, i) => {
        let v = valori[i] ?? "";
        const l = larg(c);
        // i testi lunghi (ricerche, pagine, campagne) si accorciano
        while (v.length > 4 && f.widthOfTextAtSize(san(v), 8.5) > l) v = v.slice(0, -4) + "…";
        testo(v, x, y - 8, { corpo: 8.5, f, ...(c.destra ? { aDestraDi: x + l } : {}) });
        x += l + 5;
      });
      y -= 15;
      pagina.drawLine({
        start: { x: MARGINE, y: y + 2 },
        end: { x: A4[0] - MARGINE, y: y + 2 },
        thickness: 0.5,
        color: LINEA,
      });
    };

    if (s.righe.length === 0) {
      testo(s.vuota ?? "Nessun dato nel periodo.", MARGINE + 3, y - 8, { corpo: 8.5, colore: GRIGIO });
      y -= 18;
    } else {
      for (const r of s.righe) riga(r, font);
      if (s.totale) riga(s.totale, grassetto);
    }
    y -= 10;
  }

  if (d.avvisi && d.avvisi.length > 0) {
    serve(20 + d.avvisi.length * 12);
    for (const a of d.avvisi) {
      testo("! " + a, MARGINE, y - 8, { corpo: 8, colore: GRIGIO });
      y -= 12;
    }
    y -= 6;
  }

  serve(24);
  testo("Dati letti in automatico da Google dal CRM Scalaweb.", MARGINE, y - 8, {
    corpo: 7.5,
    colore: rgb(0.58, 0.64, 0.72),
  });
  return await doc.save();
}
