// IL PREVENTIVO IN PDF, DISEGNATO SUL SERVER (pdf-lib) — serve al «PDF
// unico»: la pagina /stampa-preventivo resta per la stampa dal browser,
// ma per unire preventivo e contratto in un file solo il PDF va costruito
// qui. Il disegno ricalca quello della stampa: intestazione, tabelle per
// modalità di pagamento, riepilogo, totale.
//
// I NUMERI ARRIVANO GIÀ FORMATTATI dal browser (stesse funzioni della
// pagina): qui si disegna soltanto — zero rischi di conti diversi.
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";

export type RigaPdf = {
  nome: string;
  descrizione?: string;
  codice: string;
  quantita: string;
  prezzo: string;
  sconto: string;
  iva: string;
  subtot: string;
};
export type SezionePdf = { titolo: string; righe: RigaPdf[] };
export type RiepilogoPdf = {
  modalita: string;
  imponibile: string;
  iva: string;
  totale: string;
};
export type PreventivoPdfDati = {
  numero?: string; // es. "PREV-0003"
  /** La vecchia numerazione, per i preventivi caricati dallo storico: il
   *  cliente li conosce con quella, quindi si stampa accanto alla nuova. */
  numeroVecchio?: string;
  cliente?: string;
  dataTxt: string;
  /** «Offerta valida fino al …»: 15 giorni dall'emissione (regola di casa). */
  validitaTxt?: string;
  scadenzaTxt?: string;
  sezioni: SezionePdf[];
  colImponibile: string; // "Imponibile" o "Imponibile (sconto -10%)"
  riepilogo: RiepilogoPdf[];
  totaleTxt: string;
};

// ── colori della stampa ─────────────────────────────────────────────────
const SCURO = rgb(0.06, 0.09, 0.16);
const GRIGIO = rgb(0.39, 0.45, 0.55);
const LINEA = rgb(0.886, 0.91, 0.94);
const SFONDO = rgb(0.945, 0.957, 0.973);
const VERDE = rgb(0.02, 0.59, 0.41);

const A4: [number, number] = [595.28, 841.89];
const MARGINE = 48;
const LARGHEZZA = A4[0] - MARGINE * 2;

/** I caratteri che i font base del PDF non conoscono si addomesticano. */
function san(testo: string): string {
  return testo
    .replace(/[‘’‚]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/…/g, "...")
    .replace(/ /g, " ")
    // resta solo ciò che la codifica WinAnsi sa scrivere (latin-1 + €)
    .replace(/[^\x20-\x7E¡-ÿ€]/g, "");
}

/** Spezza un testo in righe che stanno nella larghezza data. */
function spezza(
  testo: string,
  font: PDFFont,
  corpo: number,
  maxL: number,
): string[] {
  const parole = san(testo).split(/\s+/).filter(Boolean);
  const righe: string[] = [];
  let riga = "";
  for (const p of parole) {
    const prova = riga ? `${riga} ${p}` : p;
    if (font.widthOfTextAtSize(prova, corpo) <= maxL) {
      riga = prova;
    } else {
      if (riga) righe.push(riga);
      // parola singola più larga della colonna: si tronca a forza
      let resto = p;
      while (font.widthOfTextAtSize(resto, corpo) > maxL && resto.length > 1) {
        let taglio = resto.length - 1;
        while (
          taglio > 1 &&
          font.widthOfTextAtSize(resto.slice(0, taglio), corpo) > maxL
        )
          taglio--;
        righe.push(resto.slice(0, taglio));
        resto = resto.slice(taglio);
      }
      riga = resto;
    }
  }
  if (riga) righe.push(riga);
  return righe.length > 0 ? righe : [""];
}

// ── LA VERSIONE SENZA PREZZI ────────────────────────────────────────────
// Per l'archivio del cliente su SharePoint (deciso col cantiere Dati
// Clienti): voci, descrizioni e quantità SÌ — prezzi, sconti, IVA e
// totali NO. È il "cosa faremo", non il "quanto costa".
export type PreventivoVociDati = {
  numero?: string;
  /** anche qui: il cliente riconosce il preventivo dal numero di prima */
  numeroVecchio?: string;
  cliente?: string;
  dataTxt: string;
  /** «Offerta valida fino al …»: 15 giorni dall'emissione (regola di casa). */
  validitaTxt?: string;
  scadenzaTxt?: string;
  sezioni: {
    titolo: string;
    righe: { nome: string; descrizione?: string; codice: string; quantita: string }[];
  }[];
};

export async function generaPreventivoVociPdf(
  d: PreventivoVociDati,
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
  const nuovaPaginaSeServe = (altezza: number) => {
    if (y - altezza < MARGINE + 24) {
      pagina = doc.addPage(A4);
      y = A4[1] - MARGINE;
    }
  };

  // intestazione
  testo("Scalaweb SRL", MARGINE, y - 16, { corpo: 20, f: grassetto });
  testo("Scheda d'ordine", MARGINE, y - 30, {
    corpo: 10,
    colore: GRIGIO,
  });
  let yMeta = y - 8;
  const meta: [string, string][] = [];
  if (d.numero) meta.push(["Offerta:", d.numero]);
  if (d.numeroVecchio)
    meta.push(["Vostro riferimento:", d.numeroVecchio]);
  if (d.cliente) meta.push(["Cliente:", d.cliente]);
  meta.push(["Data:", d.dataTxt]);
  if (d.validitaTxt) meta.push(["Offerta valida fino al", d.validitaTxt]);
  // ⚠️ NIENTE «Esecuzione lavori entro il …» (08/09/2026, richiesta
  // dell'utente): al cliente, in fase di offerta, quella data non serve —
  // è la scadenza che il CRM usa DENTRO, per calendarizzare il lavoro una
  // volta accettato. Il campo resta e continua a fare il suo mestiere: qui
  // semplicemente non si stampa.
  for (const [etichetta, valore] of meta) {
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

  // tabelle: Servizio | Codice | Q.tà (niente colonne economiche)
  const lCodice = 90;
  const lQta = 40;
  const lNome = LARGHEZZA - lCodice - lQta - 12;
  for (const sez of d.sezioni) {
    nuovaPaginaSeServe(46);
    testo(sez.titolo, MARGINE, y - 8, { corpo: 10.5, f: grassetto });
    y -= 16;
    pagina.drawRectangle({ x: MARGINE, y: y - 14, width: LARGHEZZA, height: 16, color: SFONDO });
    testo("Servizio", MARGINE + 3, y - 9, { corpo: 7.5, f: grassetto, colore: GRIGIO });
    testo("Codice", MARGINE + 3 + lNome + 6, y - 9, { corpo: 7.5, f: grassetto, colore: GRIGIO });
    testo("Q.tà", 0, y - 9, { corpo: 7.5, f: grassetto, colore: GRIGIO, aDestraDi: MARGINE + lNome + lCodice + lQta + 12 });
    y -= 20;

    for (const r of sez.righe) {
      const righeNome = spezza(r.nome, font, 8.5, lNome);
      const righeDesc = r.descrizione
        ? r.descrizione.split(/\n/).flatMap((x) => spezza(x, font, 7, lNome))
        : [];
      const altezza = righeNome.length * 10 + righeDesc.length * 8.5 + 8;
      nuovaPaginaSeServe(altezza);
      let yr = y - 8;
      for (const rn of righeNome) {
        testo(rn, MARGINE + 3, yr, { corpo: 8.5 });
        yr -= 10;
      }
      for (const rd of righeDesc) {
        testo(rd, MARGINE + 3, yr, { corpo: 7, colore: GRIGIO });
        yr -= 8.5;
      }
      testo(r.codice, MARGINE + 3 + lNome + 6, y - 8, { corpo: 8.5, colore: GRIGIO });
      testo(r.quantita, 0, y - 8, { corpo: 8.5, aDestraDi: MARGINE + lNome + lCodice + lQta + 12 });
      y -= altezza;
      pagina.drawLine({
        start: { x: MARGINE, y: y + 2 },
        end: { x: A4[0] - MARGINE, y: y + 2 },
        thickness: 0.5,
        color: LINEA,
      });
    }
    y -= 10;
  }

  nuovaPaginaSeServe(30);
  y -= 8;
  testo(
    "Scheda d'ordine per l'archivio del cliente: descrive i servizi dell'offerta, senza la parte economica.",
    MARGINE,
    y,
    { corpo: 7.5, colore: rgb(0.58, 0.64, 0.72) },
  );
  return await doc.save();
}

export async function generaPreventivoPdf(
  d: PreventivoPdfDati,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const grassetto = await doc.embedFont(StandardFonts.HelveticaBold);

  let pagina = doc.addPage(A4);
  let y = A4[1] - MARGINE;

  const testo = (
    p: PDFPage,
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
    p.drawText(s, { x: x2, y: yy, size: corpo, font: f, color: opz.colore ?? SCURO });
  };

  const nuovaPaginaSeServe = (altezza: number) => {
    if (y - altezza < MARGINE + 24) {
      pagina = doc.addPage(A4);
      y = A4[1] - MARGINE;
    }
  };

  // ── intestazione ──────────────────────────────────────────────────────
  testo(pagina, "Scalaweb SRL", MARGINE, y - 16, { corpo: 20, f: grassetto });
  testo(pagina, "Preventivo servizi", MARGINE, y - 30, {
    corpo: 10,
    colore: GRIGIO,
  });
  let yMeta = y - 8;
  const meta: [string, string][] = [];
  if (d.numero) meta.push(["Offerta:", d.numero]);
  if (d.numeroVecchio)
    meta.push(["Vostro riferimento:", d.numeroVecchio]);
  if (d.cliente) meta.push(["Cliente:", d.cliente]);
  meta.push(["Data:", d.dataTxt]);
  if (d.validitaTxt) meta.push(["Offerta valida fino al", d.validitaTxt]);
  // ⚠️ NIENTE «Esecuzione lavori entro il …» (08/09/2026, richiesta
  // dell'utente): al cliente, in fase di offerta, quella data non serve —
  // è la scadenza che il CRM usa DENTRO, per calendarizzare il lavoro una
  // volta accettato. Il campo resta e continua a fare il suo mestiere: qui
  // semplicemente non si stampa.
  for (const [etichetta, valore] of meta) {
    const larghezzaV = font.widthOfTextAtSize(san(valore), 9);
    testo(pagina, valore, 0, yMeta, { aDestraDi: A4[0] - MARGINE });
    testo(pagina, etichetta, 0, yMeta, {
      colore: GRIGIO,
      aDestraDi: A4[0] - MARGINE - larghezzaV - 4,
    });
    yMeta -= 13;
  }
  // la riga di separazione scende sotto il blocco più alto dei due
  // (titolo a sinistra, dati a destra): mai sopra le scritte
  y = Math.min(y - 46, yMeta - 2);
  pagina.drawLine({
    start: { x: MARGINE, y },
    end: { x: A4[0] - MARGINE, y },
    thickness: 1.5,
    color: SCURO,
  });
  y -= 18;

  // ── le tabelle delle voci ─────────────────────────────────────────────
  // larghezze colonne (somma = LARGHEZZA): Servizio prende ciò che resta
  const C = [
    { chiave: "nome", nome: "Servizio", l: 0, destra: false },
    { chiave: "codice", nome: "Codice", l: 62, destra: false },
    { chiave: "quantita", nome: "Q.tà", l: 28, destra: true },
    { chiave: "prezzo", nome: "Prezzo netto", l: 68, destra: true },
    { chiave: "sconto", nome: "Sconto", l: 42, destra: true },
    { chiave: "iva", nome: "IVA", l: 30, destra: true },
    { chiave: "subtot", nome: "Subtotale", l: 74, destra: true },
  ] as const;
  const fisse = C.slice(1).reduce((t, c) => t + c.l, 0);
  const lNome = LARGHEZZA - fisse - C.length * 6;

  const intestazioneTabella = (colonne: { nome: string; l: number; destra: boolean }[]) => {
    nuovaPaginaSeServe(20);
    pagina.drawRectangle({
      x: MARGINE,
      y: y - 14,
      width: LARGHEZZA,
      height: 16,
      color: SFONDO,
    });
    let x = MARGINE + 3;
    for (const c of colonne) {
      const l = c.l === 0 ? lNome : c.l;
      testo(pagina, c.nome, x, y - 9, {
        corpo: 7.5,
        f: grassetto,
        colore: GRIGIO,
        ...(c.destra ? { aDestraDi: x + l } : {}),
      });
      x += l + 6;
    }
    y -= 20;
  };

  for (const sez of d.sezioni) {
    nuovaPaginaSeServe(46);
    testo(pagina, sez.titolo, MARGINE, y - 8, { corpo: 10.5, f: grassetto });
    y -= 16;
    intestazioneTabella([...C]);

    for (const r of sez.righe) {
      const righeNome = spezza(r.nome, font, 8.5, lNome);
      const righeDesc = r.descrizione
        ? r.descrizione
            .split(/\n/)
            .flatMap((x) => spezza(x, font, 7, lNome))
        : [];
      const altezza = righeNome.length * 10 + righeDesc.length * 8.5 + 8;
      nuovaPaginaSeServe(altezza);

      let yr = y - 8;
      for (const rn of righeNome) {
        testo(pagina, rn, MARGINE + 3, yr, { corpo: 8.5 });
        yr -= 10;
      }
      for (const rd of righeDesc) {
        testo(pagina, rd, MARGINE + 3, yr, { corpo: 7, colore: GRIGIO });
        yr -= 8.5;
      }

      let x = MARGINE + 3 + lNome + 6;
      const celle: [string, boolean, ReturnType<typeof rgb>][] = [
        [r.codice, false, GRIGIO],
        [r.quantita, true, SCURO],
        [r.prezzo, true, SCURO],
        [r.sconto, true, VERDE],
        [r.iva, true, SCURO],
        [r.subtot, true, SCURO],
      ];
      for (let i = 0; i < celle.length; i++) {
        const [valore, destra, colore] = celle[i];
        const l = C[i + 1].l;
        testo(pagina, valore, x, y - 8, {
          corpo: 8.5,
          colore,
          ...(destra ? { aDestraDi: x + l } : {}),
        });
        x += l + 6;
      }

      y -= altezza;
      pagina.drawLine({
        start: { x: MARGINE, y: y + 2 },
        end: { x: A4[0] - MARGINE, y: y + 2 },
        thickness: 0.5,
        color: LINEA,
      });
    }
    y -= 10;
  }

  // ── riepilogo costi ───────────────────────────────────────────────────
  nuovaPaginaSeServe(60 + d.riepilogo.length * 16);
  testo(pagina, "Riepilogo costi", MARGINE, y - 8, { corpo: 11, f: grassetto });
  y -= 16;
  const R = [
    { nome: "Modalità", l: lNome, destra: false },
    { nome: d.colImponibile, l: 140, destra: true },
    { nome: "IVA", l: 80, destra: true },
    { nome: "Totale", l: LARGHEZZA - lNome - 140 - 80 - 18, destra: true },
  ];
  pagina.drawRectangle({
    x: MARGINE,
    y: y - 14,
    width: LARGHEZZA,
    height: 16,
    color: SFONDO,
  });
  {
    let x = MARGINE + 3;
    for (const c of R) {
      testo(pagina, c.nome, x, y - 9, {
        corpo: 7.5,
        f: grassetto,
        colore: GRIGIO,
        ...(c.destra ? { aDestraDi: x + c.l } : {}),
      });
      x += c.l + 6;
    }
  }
  y -= 20;
  for (const riga of d.riepilogo) {
    nuovaPaginaSeServe(16);
    const valori = [riga.modalita, riga.imponibile, riga.iva, riga.totale];
    let x = MARGINE + 3;
    for (let i = 0; i < R.length; i++) {
      testo(pagina, valori[i], x, y - 8, {
        corpo: 8.5,
        f: i === 3 ? grassetto : font,
        ...(R[i].destra ? { aDestraDi: x + R[i].l } : {}),
      });
      x += R[i].l + 6;
    }
    y -= 15;
    pagina.drawLine({
      start: { x: MARGINE, y: y + 2 },
      end: { x: A4[0] - MARGINE, y: y + 2 },
      thickness: 0.5,
      color: LINEA,
    });
  }

  // ── totale e nota ─────────────────────────────────────────────────────
  nuovaPaginaSeServe(50);
  y -= 10;
  testo(pagina, `Totale da pagare: ${d.totaleTxt}`, 0, y, {
    corpo: 12,
    f: grassetto,
    aDestraDi: A4[0] - MARGINE,
  });
  y -= 26;
  testo(
    pagina,
    "Prezzi in Euro. I canoni sono da intendersi per periodo indicato. Preventivo generato dal CRM Scalaweb.",
    MARGINE,
    y,
    { corpo: 7.5, colore: rgb(0.58, 0.64, 0.72) },
  );

  return await doc.save();
}


/**
 * IL NOME DEL FILE che finisce sul computer (02/09/2026, richiesta
 * dell'utente: «metterei anche il nome dell'azienda»). Con dieci offerte
 * nella cartella Scaricati, «Offerta n. 12» non dice a chi è.
 *
 * Si ripuliscono i caratteri che Windows non ammette nei nomi di file
 * (\ / : * ? " < > |): senza, il salvataggio fallisce o il nome viene
 * troncato — e una ragione sociale con la barra dentro capita.
 */
export function nomeFileOfferta(
  numero: number | string | undefined,
  cliente: string | undefined,
  coda: string,
): string {
  const pulito = (cliente ?? "")
    .replace(/[\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  const n = numero != null && numero !== "" ? `n. ${numero}` : "";
  return [
    ["Offerta", n].filter(Boolean).join(" "),
    pulito,
    coda,
  ]
    .filter(Boolean)
    .join(" - ")
    .concat("");
}
