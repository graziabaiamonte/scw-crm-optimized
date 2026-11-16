// 📄 IL PDF DELL'ORDINE AL FORNITORE (14/11/2026) — impaginato come il
// modello cartaceo «Ordine FSW 0034 del 4/02/2025»: il riquadro con logo e
// dati di Scalaweb, la fascia col numero dell'ordine, i dati del fornitore,
// la tabella Data · Tipo · Data di consegna · Importo con la colonna dei
// soldi in grigio scuro, la nota e il totale, i Termini e Condizioni; poi
// (se scelto) la pagina del programma ProFast e in fondo le due firme, con
// timbro e firma di Scalaweb già stampati.
//
// DUE VESTI (14/11/2026, blocco 134): lo stesso ordine si stampa come
// RICHIESTA D'OFFERTA (prezzi in bianco da compilare dal fornitore, oppure
// «prezzo proposto» da Scalaweb; riquadro «non è un ordine») o come
// CONFERMA D'ORDINE (il documento che dà il via alla produzione).
//
// Corretto rispetto al cartaceo: sotto la firma di Scalaweb c'era scritto
// «Firma e Timbro Cliente» — in un ordine al fornitore il cliente è
// Scalaweb, quindi ora c'è «Firma e timbro Scalaweb».
//
// I numeri arrivano già pronti (lo store fa i conti): qui si disegna e basta.
import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb } from "pdf-lib";
import {
  LOGO_SCALAWEB_PNG_BASE64,
  LOGO_SCALAWEB_PROPORZIONE,
} from "@/lib/logo-scalaweb";
import { DATI_AZIENDA } from "@/lib/dati-azienda";

export type VoceOrdinePdf = {
  data: string; // "31/01/2025"
  descrizione: string;
  consegna: string; // "Entro il 14/02/2025" o "—"
  importo: string; // "400,00 €"
};

export type OrdinePdfDati = {
  /** quale documento: la richiesta d'offerta o la conferma d'ordine */
  tipo?: "richiesta" | "conferma";
  /** solo nella richiesta: vero = la colonna dei prezzi resta in bianco */
  prezziInBianco?: boolean;
  /** solo nella richiesta: il riquadro «non è un ordine…» */
  richiesta?: string;
  /** solo nella richiesta: «entro il 21/11/2026» */
  offertaEntroTxt?: string;
  codice: string; // "FSW 0045/2026"
  dataTxt: string; // "14/11/2026"
  fornitore: {
    ragioneSociale: string;
    piva?: string;
    emailPec?: string;
    indirizzo?: string;
    iban?: string;
  };
  voci: VoceOrdinePdf[];
  nota: string;
  pagamentoTxt: string; // "Una tantum (pagamento unico)"
  /** pagamento mensile: importi e totali sono al mese (16/11/2026) */
  mensile?: boolean;
  imponibileTxt: string;
  ivaEtichetta: string; // "IVA 22%"
  ivaTxt: string;
  totaleTxt: string;
  termini: string;
  /** LA CLAUSOLA dell'ordine condizionato (preventivo del cliente non
   *  ancora accettato): si stampa in evidenza sotto i totali */
  condizione?: string;
  /** il testo ProFast: assente = la pagina non si stampa */
  proFast?: string;
  /** data URL PNG/JPG di timbro e firma Scalaweb */
  timbro?: string;
};

const A4: [number, number] = [595.28, 841.89];
const M = 36; // margine
const L = A4[0] - M * 2;
const NERO = rgb(0.08, 0.08, 0.1);
const GRIGIO = rgb(0.4, 0.42, 0.46);
const BORDO = rgb(0.2, 0.2, 0.22);
const SCURO = rgb(0.42, 0.42, 0.44); // la colonna dei soldi, come nel fax
const BIANCO = rgb(1, 1, 1);
const FONDO = 44; // sotto si scrive solo il numero di pagina

/** I caratteri che i font base del PDF non conoscono si addomesticano. */
function san(t: string): string {
  return t
    .replace(/[‘’‚]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/…/g, "...")
    .replace(/[  ]/g, " ")
    .replace(/[^\x20-\x7E¡-ÿ€]/g, "");
}

/** Spezza un testo in righe che stanno nella larghezza data. */
function spezza(testo: string, f: PDFFont, corpo: number, maxL: number): string[] {
  const out: string[] = [];
  // si va a capo PRIMA di addomesticare: san() toglierebbe gli «a capo»
  for (const paragrafo of testo.split("\n")) {
    const parole = san(paragrafo).split(/\s+/).filter(Boolean);
    if (parole.length === 0) {
      out.push("");
      continue;
    }
    let riga = "";
    for (const p of parole) {
      const prova = riga ? `${riga} ${p}` : p;
      if (f.widthOfTextAtSize(prova, corpo) <= maxL) riga = prova;
      else {
        if (riga) out.push(riga);
        riga = p;
      }
    }
    if (riga) out.push(riga);
  }
  return out;
}

class Foglio {
  doc: PDFDocument;
  font: PDFFont;
  bold: PDFFont;
  pagine: PDFPage[] = [];
  p!: PDFPage;
  y = 0;
  logo?: PDFImage;
  d: OrdinePdfDati;

  constructor(doc: PDFDocument, font: PDFFont, bold: PDFFont, d: OrdinePdfDati) {
    this.doc = doc;
    this.font = font;
    this.bold = bold;
    this.d = d;
  }

  testo(t: string, x: number, y: number, corpo: number, f = this.font, colore = NERO) {
    this.p.drawText(san(t), { x, y, size: corpo, font: f, color: colore });
  }

  /** testo centrato fra x e x+l */
  centrato(t: string, x: number, l: number, y: number, corpo: number, f = this.font, colore = NERO) {
    const w = f.widthOfTextAtSize(san(t), corpo);
    this.testo(t, x + (l - w) / 2, y, corpo, f, colore);
  }

  riquadro(x: number, y: number, l: number, h: number, pieno?: ReturnType<typeof rgb>) {
    this.p.drawRectangle({
      x,
      y,
      width: l,
      height: h,
      borderColor: BORDO,
      borderWidth: 0.8,
      ...(pieno ? { color: pieno } : {}),
    });
  }

  /** etichetta in grassetto + valore, sulla stessa riga */
  campo(etichetta: string, valore: string | undefined, x: number, y: number, maxL: number) {
    this.testo(etichetta, x, y, 9, this.bold);
    const w = this.bold.widthOfTextAtSize(san(etichetta), 9) + 3;
    const righe = spezza(valore ?? "", this.font, 9, maxL - w);
    righe.forEach((r, i) => this.testo(r, i === 0 ? x + w : x, y - i * 11, 9));
    return Math.max(1, righe.length);
  }

  /** Una pagina nuova con l'intestazione del modello: logo e dati Scalaweb,
   *  la fascia col numero d'ordine, i dati del fornitore. */
  async nuovaPagina() {
    this.p = this.doc.addPage(A4);
    this.pagine.push(this.p);
    const top = A4[1] - M;
    const az = DATI_AZIENDA;

    // ── riquadro alto: logo a sinistra, dati Scalaweb a destra
    const hAlto = 112;
    this.riquadro(M, top - hAlto, L, hAlto);
    if (!this.logo) this.logo = await this.doc.embedPng(LOGO_SCALAWEB_PNG_BASE64);
    const lLogo = 290;
    const hLogo = lLogo / LOGO_SCALAWEB_PROPORZIONE;
    this.p.drawImage(this.logo, {
      x: M + 18,
      y: top - hAlto / 2 - hLogo / 2,
      width: lLogo,
      height: hLogo,
    });
    const xd = M + L - 200;
    this.testo("Scalaweb srl", xd, top - 22, 15, this.font);
    const righe: [string, string][] = [
      ["P.IVA: ", az.partitaIva],
      ["Pec: ", az.pec],
      ["Codice Univoco: ", az.codiceUnivoco],
      ["Indirizzo di fatturazione: ", ""],
      ["", az.sede],
      ["Tel: ", az.telefono],
      ["Cell: ", az.cellulare],
      ["Email: ", az.email],
      ["Sito web: ", az.sito],
    ];
    let yy = top - 36;
    for (const [e, v] of righe) {
      if (e) this.testo(e, xd, yy, 7.6, this.bold);
      const w = e ? this.bold.widthOfTextAtSize(e, 7.6) + 1.5 : 0;
      if (v) this.testo(v, xd + w, yy, 7.6);
      yy -= 8.8;
    }

    // ── la fascia col numero dell'ordine
    const yf = top - hAlto - 18;
    this.riquadro(M, yf, L, 18);
    this.centrato(`${titoloDi(this.d)} ${this.d.codice} del ${this.d.dataTxt}`, M, L, yf + 5.5, 10.5, this.bold);

    // ── i dati del fornitore
    const hF = 52;
    const yF = yf - hF;
    this.riquadro(M, yF, L, hF);
    const f = this.d.fornitore;
    const meta = L / 2;
    this.campo("Data: ", this.d.dataTxt, M + 6, yf - 14, meta - 12);
    this.campo("P.IVA / CF: ", f.piva, M + 6, yf - 29, meta - 12);
    this.campo("Email / Pec: ", f.emailPec, M + 6, yf - 44, meta - 12);
    const xr = M + meta + 6;
    this.campo("Ragione sociale: ", f.ragioneSociale, xr, yf - 14, meta - 12);
    const n = this.campo("Indirizzo di fatturazione: ", f.indirizzo, xr, yf - 26, meta - 12);
    this.campo("IBAN: ", f.iban, xr, yf - 26 - Math.min(n, 2) * 11, meta - 12);

    this.y = yF - 14;
  }

  /** c'è posto per h punti? se no, pagina nuova */
  async serve(h: number) {
    if (this.y - h < FONDO) await this.nuovaPagina();
  }

  /** Un testo lungo del modello: «# titolo» in grassetto, righe vuote = spazio. */
  async testoLungo(t: string, corpo: number) {
    const passo = corpo + 2.2;
    for (const riga of t.split("\n")) {
      const titolo = riga.startsWith("#");
      const pulita = titolo ? riga.replace(/^#+\s*/, "") : riga;
      if (!pulita.trim()) {
        this.y -= passo * 0.6;
        continue;
      }
      if (titolo) this.y -= 3;
      const f = titolo ? this.bold : this.font;
      const c = titolo ? corpo + 0.6 : corpo;
      for (const r of spezza(pulita, f, c, L)) {
        await this.serve(passo);
        this.testo(r, M, this.y, c, f);
        this.y -= passo;
      }
    }
  }
}

/** «Richiesta d'offerta» o «Conferma d'ordine». */
function titoloDi(d: Pick<OrdinePdfDati, "tipo">): string {
  return d.tipo === "richiesta" ? "Richiesta d'offerta" : "Conferma d'ordine";
}

/** Un riquadro colorato di testo in grassetto (le clausole in evidenza). */
async function riquadroEvidenza(
  f: Foglio,
  testo: string,
  fondo: ReturnType<typeof rgb>,
  bordo: ReturnType<typeof rgb>,
  inchiostro: ReturnType<typeof rgb>,
) {
  const corpo = 8.6;
  const righe = spezza(testo.trim(), f.bold, corpo, L - 20);
  const h = righe.length * (corpo + 2.4) + 12;
  await f.serve(h + 8);
  f.p.drawRectangle({ x: M, y: f.y - h + 6, width: L, height: h, color: fondo, borderColor: bordo, borderWidth: 1.2 });
  let yy = f.y - 6;
  for (const r of righe) {
    f.testo(r, M + 10, yy, corpo, f.bold, inchiostro);
    yy -= corpo + 2.4;
  }
  f.y = f.y - h - 8;
}

function tipoImmagine(dataUrl: string): "png" | "jpg" | null {
  if (/^data:image\/png;base64,/.test(dataUrl)) return "png";
  if (/^data:image\/jpe?g;base64,/.test(dataUrl)) return "jpg";
  return null;
}

export async function generaOrdinePdf(d: OrdinePdfDati): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${titoloDi(d)} ${d.codice} - ${d.fornitore.ragioneSociale}`);
  const richiesta = d.tipo === "richiesta";
  const bianco = richiesta && !!d.prezziInBianco;
  doc.setAuthor("Scalaweb srl");
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const f = new Foglio(doc, font, bold, d);
  await f.nuovaPagina();

  // ── LA TABELLA DELLE VOCI ─────────────────────────────────────────────
  const C = [
    { nome: "Data:", l: 86 },
    { nome: "Tipo:", l: 222 },
    { nome: "Data di consegna:", l: 108 },
    {
      nome: (richiesta ? (bianco ? "Prezzo offerto" : "Prezzo proposto") : "Importo") + (d.mensile ? " al mese:" : ":"),
      l: L - 86 - 222 - 108,
    },
  ];
  const xs = C.map((_, i) => M + C.slice(0, i).reduce((t, c) => t + c.l, 0));
  const hTesta = 24;
  await f.serve(hTesta + 40);
  C.forEach((c, i) => {
    f.riquadro(xs[i], f.y - hTesta, c.l, hTesta);
    f.centrato(c.nome, xs[i], c.l, f.y - hTesta + 8.5, 9.5, bold);
  });
  f.y -= hTesta;

  for (const v of d.voci) {
    const righeDesc = spezza(v.descrizione || "—", font, 9.5, C[1].l - 12);
    const righeCons = spezza(v.consegna, font, 9.5, C[2].l - 12);
    const n = Math.max(righeDesc.length, righeCons.length, 1);
    const h = Math.max(46, n * 12 + 22);
    await f.serve(h);
    const y0 = f.y - h;
    f.riquadro(xs[0], y0, C[0].l, h);
    f.riquadro(xs[1], y0, C[1].l, h);
    f.riquadro(xs[2], y0, C[2].l, h);
    // in bianco: la casella la compila il fornitore
    f.riquadro(xs[3], y0, C[3].l, h, bianco ? undefined : SCURO);
    const mezzo = y0 + h / 2;
    f.centrato(v.data, xs[0], C[0].l, mezzo - 3.5, 9.5);
    const yDesc = mezzo + ((righeDesc.length - 1) * 12) / 2 - 3.5;
    righeDesc.forEach((r, i) => f.centrato(r, xs[1], C[1].l, yDesc - i * 12, 9.5));
    const yCons = mezzo + ((righeCons.length - 1) * 12) / 2 - 3.5;
    righeCons.forEach((r, i) => f.centrato(r, xs[2], C[2].l, yCons - i * 12, 9.5));
    if (!bianco) f.centrato(v.importo, xs[3], C[3].l, mezzo - 3.5, 10, bold, BIANCO);
    f.y = y0;
  }

  // ── NOTA + TOTALI ─────────────────────────────────────────────────────
  const lNota = C[0].l + C[1].l;
  const righeNota = spezza(d.nota, font, 9.5, lNota - 16);
  const hTot = Math.max(66, righeNota.length * 12 + 22);
  await f.serve(hTot + 16);
  const yT = f.y - hTot;
  f.riquadro(xs[0], yT, lNota, hTot);
  const yN = yT + hTot / 2 + ((righeNota.length - 1) * 12) / 2 - 3.5;
  righeNota.forEach((r, i) => f.centrato(r, xs[0], lNota, yN - i * 12, 9.5));
  f.riquadro(xs[2], yT, C[2].l, hTot, bianco ? undefined : SCURO);
  f.riquadro(xs[3], yT, C[3].l, hTot, bianco ? undefined : SCURO);
  const rT = hTot / 4;
  const vuoto = "................ €";
  const etichette: [string, string, boolean][] = [
    [d.mensile ? "Imponibile mese" : "Imponibile", bianco ? vuoto : d.imponibileTxt, false],
    [d.ivaEtichetta, bianco ? vuoto : d.ivaTxt, false],
    [d.mensile ? "Totale al mese" : "Totale", bianco ? vuoto : d.totaleTxt, true],
  ];
  const inchiostro = bianco ? NERO : BIANCO;
  etichette.forEach(([e, v, forte], i) => {
    const y = yT + hTot - rT * (i + 1) - 3;
    f.centrato(e, xs[2], C[2].l, y, forte ? 10.5 : 9, forte ? bold : font, inchiostro);
    f.centrato(v, xs[3], C[3].l, y, forte ? 10.5 : 9, forte ? bold : font, bianco ? GRIGIO : inchiostro);
  });
  f.y = yT - 14;

  // ── LA RICHIESTA D'OFFERTA: «non è un ordine», riquadro azzurro ─────────
  if (richiesta) {
    const termine = d.offertaEntroTxt ? ` Termine per l'invio dell'offerta: entro il ${d.offertaEntroTxt}.` : "";
    const prezzo = bianco
      ? " Il fornitore indichi nella colonna «Prezzo offerto» il prezzo netto di ogni voce."
      : " Il prezzo indicato è quello proposto da SCALAWEB srl: firmando, il fornitore lo accetta.";
    await riquadroEvidenza(
      f,
      (d.richiesta ?? "") + prezzo + termine,
      rgb(0.92, 0.96, 1),
      rgb(0.15, 0.4, 0.75),
      rgb(0.05, 0.2, 0.45),
    );
  } else if (d.condizione?.trim()) {
    // ── LA CLAUSOLA DELL'ORDINE CONDIZIONATO: riquadro arancione ──────────
    await riquadroEvidenza(f, d.condizione, rgb(1, 0.97, 0.88), rgb(0.85, 0.55, 0.05), rgb(0.45, 0.25, 0));
  }

  // a rate o mensile la riga è lunga: va a capo sotto il testo, non sotto l'etichetta
  const lEtichetta = bold.widthOfTextAtSize("Modalità di pagamento: ", 8.5);
  const righePag = spezza(d.pagamentoTxt, font, 8.5, L - lEtichetta);
  await f.serve(righePag.length * 11 + 12);
  f.testo("Modalità di pagamento: ", M, f.y, 8.5, bold);
  righePag.forEach((r, i) => f.testo(r, M + lEtichetta, f.y - i * 11, 8.5));
  f.y -= (righePag.length - 1) * 11 + 20;

  // ── TERMINI E CONDIZIONI ──────────────────────────────────────────────
  await f.serve(30);
  f.testo("Termini e Condizioni generali:", M, f.y, 8.6, bold);
  f.y -= 13;
  await f.testoLungo(d.termini, 7.4);

  // ── PROFAST (pagina sua, come nel cartaceo) ───────────────────────────
  if (d.proFast) {
    await f.nuovaPagina();
    await f.testoLungo(d.proFast, 7.4);
  }

  // ── LE FIRME ──────────────────────────────────────────────────────────
  const hFirme = 110;
  f.y -= 18;
  await f.serve(hFirme);
  const lFirma = 200;
  const yLinea = f.y - hFirme + 22;
  // Scalaweb a sinistra, col timbro e la firma già stampati
  f.centrato(richiesta ? "Timbro e firma Scalaweb (richiedente)" : "Firma e timbro Scalaweb", M, lFirma, f.y - 10, 9.5);
  if (d.timbro) {
    const tipo = tipoImmagine(d.timbro);
    if (tipo) {
      const base64 = d.timbro.split(",")[1] ?? "";
      const img = tipo === "png" ? await doc.embedPng(base64) : await doc.embedJpg(base64);
      const maxL = lFirma - 20;
      const maxH = hFirme - 40;
      const scala = Math.min(maxL / img.width, maxH / img.height);
      const w = img.width * scala;
      const h = img.height * scala;
      f.p.drawImage(img, { x: M + (lFirma - w) / 2, y: yLinea + 2, width: w, height: h });
    }
  }
  f.p.drawLine({ start: { x: M, y: yLinea }, end: { x: M + lFirma, y: yLinea }, thickness: 0.8, color: BORDO });
  // il fornitore a destra, da firmare
  const xF = M + L - lFirma;
  f.centrato(
    richiesta
      ? bianco
        ? "Firma del fornitore per offerta"
        : "Firma del fornitore per accettazione del prezzo"
      : "Firma del fornitore per accettazione",
    xF,
    lFirma,
    f.y - 10,
    9.5,
  );
  f.p.drawLine({ start: { x: xF, y: yLinea }, end: { x: xF + lFirma, y: yLinea }, thickness: 0.8, color: BORDO });
  f.y = yLinea - 10;

  // ── NUMERI DI PAGINA ──────────────────────────────────────────────────
  const tot = f.pagine.length;
  f.pagine.forEach((p, i) => {
    const t = `Pagina ${i + 1} di ${tot}`;
    const w = font.widthOfTextAtSize(t, 8);
    p.drawText(t, { x: (A4[0] - w) / 2, y: 22, size: 8, font, color: GRIGIO });
  });

  return await doc.save();
}

/** «Conferma ordine FSW 0045-2026 - Doc Servizi Soc Coop.pdf» o «Richiesta
 *  offerta …» (la barra non può stare nel nome del file) */
export function nomeFileOrdine(
  codice: string,
  fornitore: string,
  tipo: "richiesta" | "conferma" = "conferma",
): string {
  const pulito = san(fornitore).replace(/[\\/:*?"<>|.]+/g, " ").replace(/\s+/g, " ").trim();
  const prima = tipo === "richiesta" ? "Richiesta offerta" : "Conferma ordine";
  return `${prima} ${codice.replace(/\//g, "-")}${pulito ? ` - ${pulito}` : ""}.pdf`;
}
