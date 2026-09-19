// PDF DEL PREVENTIVO — impaginazione con pdf-lib, uguale nel browser e
// sul server. I NUMERI arrivano già formattati da chi chiama (lo store
// del preventivo fa i conti, il PDF non ricalcola niente): qui si disegna
// soltanto — zero rischi di conti diversi.
//
// LA VESTE (rifatta il 19/09/2026, richiesta dell'utente: «sembrano
// semplici tabelle Excel»). Carta intestata vera: logo in alto a
// sinistra con i dati aziendali sotto, a destra il riquadro dell'offerta
// (numero, cliente, data, validità); filo rosso del logo come accento;
// tabelle con la fascia scura in testa e le righe alternate, senza
// griglia; il riepilogo in un riquadro a destra e il totale in una
// fascia rossa; piè di pagina con i dati aziendali e «pagina N di M».
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import {
  LOGO_SCALAWEB_PNG_BASE64,
  LOGO_SCALAWEB_PROPORZIONE,
} from "@/lib/logo-scalaweb";
import { DATI_AZIENDA, rigaCartaIntestata } from "@/lib/dati-azienda";

export type RigaPdf = {
  nome: string;
  descrizione?: string;
  codice: string;
  /** il «Codice di riferimento» scritto sulla riga: si stampa in evidenza */
  riferimento?: string;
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
  /** la partita IVA del cliente, dall'anagrafica dell'azienda (se c'è) */
  clientePiva?: string;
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
const GRIGIO_CHIARO = rgb(0.58, 0.64, 0.72);
const LINEA = rgb(0.886, 0.91, 0.94);
const SFONDO = rgb(0.955, 0.963, 0.975);
const BIANCO = rgb(1, 1, 1);
const VERDE = rgb(0.02, 0.59, 0.41);
/** il rosso del logo */
const ROSSO = rgb(0.89, 0.02, 0.07);

const A4: [number, number] = [595.28, 841.89];
const MARGINE = 48;
const LARGHEZZA = A4[0] - MARGINE * 2;
/** quanto spazio resta libero in fondo per il piè di pagina */
const PIEDE = 40;

/** I caratteri che i font base del PDF non conoscono si addomesticano. */
function san(testo: string): string {
  return testo
    .replace(/[‘’‚]/g, "'")
    .replace(/[“”„]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/…/g, "...")
    .replace(/ /g, " ")
    .replace(/·/g, "·")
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

// ── IL FOGLIO: quello che i due PDF hanno in comune ─────────────────────
// Pagina, cursore verticale, scrittura di testo, cambio pagina con il
// piè di pagina, intestazione da carta intestata. Le due varianti del
// preventivo differiscono solo nelle colonne e nel riepilogo.
type Colore = ReturnType<typeof rgb>;
type OpzTesto = {
  corpo?: number;
  f?: PDFFont;
  colore?: Colore;
  /** allineato a destra: la x è il bordo destro */
  aDestraDi?: number;
};

class Foglio {
  pagina: PDFPage;
  y: number;
  constructor(
    readonly doc: PDFDocument,
    readonly font: PDFFont,
    readonly grassetto: PDFFont,
    readonly corsivo: PDFFont,
  ) {
    this.pagina = doc.addPage(A4);
    this.y = A4[1] - MARGINE;
  }

  testo(t: string, x: number, yy: number, opz: OpzTesto = {}) {
    const f = opz.f ?? this.font;
    const corpo = opz.corpo ?? 9;
    const s = san(t);
    const x2 =
      opz.aDestraDi != null ? opz.aDestraDi - f.widthOfTextAtSize(s, corpo) : x;
    this.pagina.drawText(s, {
      x: x2,
      y: yy,
      size: corpo,
      font: f,
      color: opz.colore ?? SCURO,
    });
  }

  larghezza(t: string, corpo: number, f: PDFFont = this.font) {
    return f.widthOfTextAtSize(san(t), corpo);
  }

  rettangolo(x: number, y: number, w: number, h: number, colore: Colore) {
    this.pagina.drawRectangle({ x, y, width: w, height: h, color: colore });
  }

  linea(x1: number, y1: number, x2: number, y2: number, colore: Colore, spessore = 0.5) {
    this.pagina.drawLine({
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      thickness: spessore,
      color: colore,
    });
  }

  /** Se non ci sta, si va a pagina nuova (il piè di pagina lo mette `chiudi`). */
  serve(altezza: number) {
    if (this.y - altezza < MARGINE + PIEDE) {
      this.pagina = this.doc.addPage(A4);
      this.y = A4[1] - MARGINE;
    }
  }

  /**
   * L'INTESTAZIONE da carta intestata: logo e dati aziendali a sinistra,
   * a destra il riquadro dell'offerta. Torna lasciando `y` sotto al blocco
   * più alto dei due, con il filo rosso già tirato.
   */
  async intestazione(
    titolo: string,
    meta: [string, string][],
  ) {
    const logo = await this.doc.embedPng(LOGO_SCALAWEB_PNG_BASE64);
    const logoH = 30;
    const logoW = logoH * LOGO_SCALAWEB_PROPORZIONE;
    const top = this.y;
    this.pagina.drawImage(logo, {
      x: MARGINE,
      y: top - logoH,
      width: logoW,
      height: logoH,
    });
    // i dati aziendali sotto al logo, uno per riga
    let ySx = top - logoH - 14;
    const righeAzienda = [
      DATI_AZIENDA.partitaIva ? `P.IVA ${DATI_AZIENDA.partitaIva}` : "",
      DATI_AZIENDA.sede,
      [
        DATI_AZIENDA.telefono ? `Tel. ${DATI_AZIENDA.telefono}` : "",
        DATI_AZIENDA.email,
      ]
        .filter(Boolean)
        .join("  ·  "),
      DATI_AZIENDA.sito,
    ].filter(Boolean);
    for (const r of righeAzienda) {
      this.testo(r, MARGINE, ySx, { corpo: 8, colore: GRIGIO });
      ySx -= 11;
    }

    // il riquadro dell'offerta, a destra: titolo rosso e i dati in colonna
    const boxW = 220;
    const boxX = A4[0] - MARGINE - boxW;
    const righeBox = meta.length;
    const boxH = 30 + righeBox * 14 + 6;
    this.rettangolo(boxX, top - boxH, boxW, boxH, SFONDO);
    this.rettangolo(boxX, top - boxH, 3, boxH, ROSSO);
    this.testo(titolo.toUpperCase(), boxX + 12, top - 18, {
      corpo: 11,
      f: this.grassetto,
      colore: ROSSO,
    });
    let yDx = top - 36;
    for (const [etichetta, valore] of meta) {
      this.testo(etichetta, boxX + 12, yDx, { corpo: 8, colore: GRIGIO });
      this.testo(valore, 0, yDx, {
        corpo: 8.5,
        f: this.grassetto,
        aDestraDi: boxX + boxW - 10,
      });
      yDx -= 14;
    }

    this.y = Math.min(ySx + 11, top - boxH) - 14;
    // il filo rosso che separa la carta intestata dal contenuto
    this.linea(MARGINE, this.y, A4[0] - MARGINE, this.y, ROSSO, 1.2);
    this.y -= 22;
  }

  /** Il titolo di una sezione: barretta rossa e testo in grassetto. */
  titoloSezione(t: string) {
    this.serve(52);
    this.rettangolo(MARGINE, this.y - 11, 3, 12, ROSSO);
    this.testo(t.toUpperCase(), MARGINE + 9, this.y - 9, {
      corpo: 9.5,
      f: this.grassetto,
    });
    this.y -= 18;
  }

  /** La fascia scura con i nomi delle colonne. */
  intestazioneTabella(colonne: { nome: string; l: number; destra: boolean }[]) {
    this.serve(22);
    this.rettangolo(MARGINE, this.y - 16, LARGHEZZA, 18, SCURO);
    let x = MARGINE + 6;
    for (const c of colonne) {
      this.testo(c.nome, x, this.y - 10.5, {
        corpo: 7.5,
        f: this.grassetto,
        colore: BIANCO,
        ...(c.destra ? { aDestraDi: x + c.l } : {}),
      });
      x += c.l + 6;
    }
    this.y -= 18;
  }

  /**
   * Una riga di tabella: nome (a capo se serve) e descrizione in corsivo
   * grigio, poi le celle a destra. Le righe pari hanno il fondo chiaro.
   */
  rigaTabella(
    nome: string,
    descrizione: string | undefined,
    lNome: number,
    celle: { valore: string; l: number; destra: boolean; colore?: Colore; f?: PDFFont }[],
    pari: boolean,
    /** il codice del prodotto: sotto al nome, in piccolo, così la colonna
     *  dei codici non ruba spazio alla descrizione */
    codice?: string,
    /** il «Codice di riferimento»: riga sua, ben visibile (19/09/2026,
     *  richiesta dell'utente) */
    riferimento?: string,
  ) {
    const righeNome = spezza(nome, this.font, 8.5, lNome);
    const righeDesc = descrizione
      ? descrizione.split(/\n/).flatMap((x) => spezza(x, this.corsivo, 7.5, lNome))
      : [];
    const hCodice = codice ? 9.5 : 0;
    const hRif = riferimento ? 11 : 0;
    const altezza =
      6 + righeNome.length * 10.5 + hCodice + hRif + righeDesc.length * 9 + 6;
    this.serve(altezza);
    if (pari) this.rettangolo(MARGINE, this.y - altezza, LARGHEZZA, altezza, SFONDO);
    let yr = this.y - 6 - 8;
    for (const rn of righeNome) {
      this.testo(rn, MARGINE + 6, yr, { corpo: 8.5, f: this.grassetto });
      yr -= 10.5;
    }
    if (codice) {
      this.testo(`Cod. ${codice}`, MARGINE + 6, yr + 1.5, { corpo: 7, colore: GRIGIO_CHIARO });
      yr -= 9.5;
    }
    if (riferimento) {
      const et = "Riferimento: ";
      this.testo(et, MARGINE + 6, yr + 1, { corpo: 8, colore: GRIGIO });
      this.testo(riferimento, MARGINE + 6 + this.larghezza(et, 8), yr + 1, {
        corpo: 8,
        f: this.grassetto,
      });
      yr -= 11;
    }
    for (const rd of righeDesc) {
      this.testo(rd, MARGINE + 6, yr + 1, { corpo: 7.5, f: this.corsivo, colore: GRIGIO });
      yr -= 9;
    }
    let x = MARGINE + 6 + lNome + 6;
    for (const c of celle) {
      this.testo(c.valore, x, this.y - 6 - 8, {
        corpo: 8.5,
        f: c.f,
        colore: c.colore,
        ...(c.destra ? { aDestraDi: x + c.l } : {}),
      });
      x += c.l + 6;
    }
    this.y -= altezza;
    this.linea(MARGINE, this.y, A4[0] - MARGINE, this.y, LINEA, 0.4);
  }

  /** Chiude il documento: piè di pagina su ogni foglio e numeri di pagina. */
  async chiudi(nota: string): Promise<Uint8Array> {
    const pagine = this.doc.getPages();
    const totale = pagine.length;
    const riga = rigaCartaIntestata();
    pagine.forEach((p, i) => {
      const yLinea = MARGINE + PIEDE - 14;
      p.drawLine({
        start: { x: MARGINE, y: yLinea },
        end: { x: A4[0] - MARGINE, y: yLinea },
        thickness: 0.5,
        color: LINEA,
      });
      const corpo = 6.8;
      const s = san(riga);
      // la riga aziendale sta a sinistra; se è lunga si accorcia da destra
      const maxL = LARGHEZZA - 70;
      let testoRiga = s;
      while (this.font.widthOfTextAtSize(testoRiga, corpo) > maxL && testoRiga.length > 3)
        testoRiga = testoRiga.slice(0, -4) + "...";
      p.drawText(testoRiga, {
        x: MARGINE,
        y: yLinea - 11,
        size: corpo,
        font: this.font,
        color: GRIGIO_CHIARO,
      });
      const num = `Pagina ${i + 1} di ${totale}`;
      p.drawText(num, {
        x: A4[0] - MARGINE - this.font.widthOfTextAtSize(num, corpo),
        y: yLinea - 11,
        size: corpo,
        font: this.font,
        color: GRIGIO_CHIARO,
      });
      if (nota) {
        const sn = san(nota);
        p.drawText(sn, {
          x: MARGINE,
          y: yLinea - 21,
          size: 6.5,
          font: this.corsivo,
          color: GRIGIO_CHIARO,
        });
      }
    });
    return await this.doc.save();
  }
}

async function nuovoFoglio(): Promise<Foglio> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const grassetto = await doc.embedFont(StandardFonts.HelveticaBold);
  const corsivo = await doc.embedFont(StandardFonts.HelveticaOblique);
  return new Foglio(doc, font, grassetto, corsivo);
}

/** I dati dell'offerta nel riquadro in alto a destra. */
function metaOfferta(d: {
  numero?: string;
  numeroVecchio?: string;
  cliente?: string;
  clientePiva?: string;
  dataTxt: string;
  validitaTxt?: string;
}): [string, string][] {
  const meta: [string, string][] = [];
  if (d.numero) meta.push(["Offerta n.", d.numero]);
  if (d.numeroVecchio) meta.push(["Vostro riferimento", d.numeroVecchio]);
  if (d.cliente) meta.push(["Cliente", d.cliente]);
  // la partita IVA del cliente, se è scritta nella sua anagrafica
  if (d.clientePiva) meta.push(["P.IVA cliente", d.clientePiva]);
  meta.push(["Data", d.dataTxt]);
  // ⚠️ NIENTE «Esecuzione lavori entro il …» (08/09/2026, richiesta
  // dell'utente): al cliente, in fase di offerta, quella data non serve —
  // è la scadenza che il CRM usa DENTRO, per calendarizzare il lavoro una
  // volta accettato. Il campo resta e continua a fare il suo mestiere: qui
  // semplicemente non si stampa.
  if (d.validitaTxt) meta.push(["Valida fino al", d.validitaTxt]);
  return meta;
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
  clientePiva?: string;
  dataTxt: string;
  /** «Offerta valida fino al …»: 15 giorni dall'emissione (regola di casa). */
  validitaTxt?: string;
  scadenzaTxt?: string;
  sezioni: {
    titolo: string;
    righe: {
      nome: string;
      descrizione?: string;
      codice: string;
      riferimento?: string;
      quantita: string;
    }[];
  }[];
};

export async function generaPreventivoVociPdf(
  d: PreventivoVociDati,
): Promise<Uint8Array> {
  const f = await nuovoFoglio();
  await f.intestazione("Scheda d'ordine", metaOfferta(d));

  // colonne: Servizio | Q.tà — il codice sta sotto al nome, la
  // descrizione si prende quasi tutto il foglio
  const lQta = 36;
  const lNome = LARGHEZZA - lQta - 18;
  for (const sez of d.sezioni) {
    f.titoloSezione(sez.titolo);
    f.intestazioneTabella([
      { nome: "Servizio", l: lNome, destra: false },
      { nome: "Q.tà", l: lQta, destra: true },
    ]);
    sez.righe.forEach((r, i) =>
      f.rigaTabella(
        r.nome,
        r.descrizione,
        lNome,
        [{ valore: r.quantita, l: lQta, destra: true }],
        i % 2 === 1,
        r.codice,
        r.riferimento,
      ),
    );
    f.y -= 14;
  }

  return await f.chiudi(
    "Scheda d'ordine per l'archivio del cliente: descrive i servizi dell'offerta, senza la parte economica.",
  );
}

// ── LA VERSIONE COMPLETA, CON I PREZZI ──────────────────────────────────
export async function generaPreventivoPdf(
  d: PreventivoPdfDati,
): Promise<Uint8Array> {
  const f = await nuovoFoglio();
  await f.intestazione("Preventivo", metaOfferta(d));

  // LARGHEZZE (riviste il 19/09/2026 su prova dell'utente: «tantissimo
  // spazio per i codici e i costi, poco per la descrizione»). Le colonne
  // dei numeri sono strette quanto basta per «1.800,00 €»; il codice non
  // ha più una colonna sua e sta sotto al nome. Servizio prende il resto:
  // circa due terzi del foglio.
  // Niente colonna IVA sulle righe (19/09/2026, richiesta dell'utente):
  // l'IVA si legge nel riepilogo in fondo, e il testo respira.
  const C = [
    { chiave: "quantita", nome: "Q.tà", l: 22, destra: true },
    { chiave: "prezzo", nome: "Prezzo netto", l: 54, destra: true },
    { chiave: "sconto", nome: "Sconto", l: 32, destra: true },
    { chiave: "subtot", nome: "Subtotale", l: 60, destra: true },
  ] as const;
  const fisse = C.reduce((t, c) => t + c.l, 0);
  const lNome = LARGHEZZA - fisse - (C.length + 1) * 6 - 6;

  for (const sez of d.sezioni) {
    f.titoloSezione(sez.titolo);
    f.intestazioneTabella([
      { nome: "Servizio", l: lNome, destra: false },
      ...C.map((c) => ({ nome: c.nome, l: c.l, destra: c.destra })),
    ]);
    sez.righe.forEach((r, i) =>
      f.rigaTabella(
        r.nome,
        r.descrizione,
        lNome,
        [
          { valore: r.quantita, l: C[0].l, destra: true },
          { valore: r.prezzo, l: C[1].l, destra: true },
          { valore: r.sconto, l: C[2].l, destra: true, colore: VERDE },
          { valore: r.subtot, l: C[3].l, destra: true, f: f.grassetto },
        ],
        i % 2 === 1,
        r.codice,
        r.riferimento,
      ),
    );
    f.y -= 14;
  }

  // ── il riepilogo: un riquadro a destra, il totale in fascia rossa ──────
  const boxW = 300;
  const boxX = A4[0] - MARGINE - boxW;
  const righeBox = d.riepilogo.length;
  const boxH = 18 + 18 + righeBox * 16 + 8;
  f.serve(boxH + 44 + 30);
  f.titoloSezione("Riepilogo costi");
  const top = f.y;
  f.rettangolo(boxX, top - boxH, boxW, boxH, SFONDO);
  // intestazione del riquadro
  const R = [
    { nome: "Modalità", l: 96, destra: false },
    { nome: d.colImponibile, l: 78, destra: true },
    { nome: "IVA", l: 48, destra: true },
    { nome: "Totale", l: boxW - 96 - 78 - 48 - 30, destra: true },
  ];
  {
    let x = boxX + 8;
    for (const c of R) {
      f.testo(c.nome, x, top - 13, {
        corpo: 7,
        f: f.grassetto,
        colore: GRIGIO,
        ...(c.destra ? { aDestraDi: x + c.l } : {}),
      });
      x += c.l + 6;
    }
    f.linea(boxX + 8, top - 18, boxX + boxW - 8, top - 18, LINEA, 0.5);
  }
  let yR = top - 31;
  for (const riga of d.riepilogo) {
    const valori = [riga.modalita, riga.imponibile, riga.iva, riga.totale];
    let x = boxX + 8;
    for (let i = 0; i < R.length; i++) {
      f.testo(valori[i], x, yR, {
        corpo: 8.5,
        f: i === 3 ? f.grassetto : f.font,
        ...(R[i].destra ? { aDestraDi: x + R[i].l } : {}),
      });
      x += R[i].l + 6;
    }
    yR -= 16;
  }
  f.y = top - boxH;
  // la fascia rossa del totale, sotto al riquadro
  const fasciaH = 26;
  f.rettangolo(boxX, f.y - fasciaH, boxW, fasciaH, ROSSO);
  f.testo("TOTALE DA PAGARE", boxX + 10, f.y - 17, {
    corpo: 8.5,
    f: f.grassetto,
    colore: BIANCO,
  });
  f.testo(d.totaleTxt, 0, f.y - 18, {
    corpo: 13,
    f: f.grassetto,
    colore: BIANCO,
    aDestraDi: boxX + boxW - 10,
  });
  f.y -= fasciaH + 14;
  f.testo(
    "Prezzi in Euro, IVA esclusa: l'IVA è indicata nel riepilogo. I canoni sono da intendersi per il periodo indicato.",
    MARGINE,
    f.y,
    { corpo: 7.5, colore: GRIGIO },
  );

  return await f.chiudi("Preventivo generato dal CRM Scalaweb.");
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
