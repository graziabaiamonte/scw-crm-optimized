// PDF DEL PREVENTIVO — impaginazione con pdf-lib, uguale nel browser e
// sul server. I NUMERI arrivano già formattati da chi chiama (lo store
// del preventivo fa i conti, il PDF non ricalcola niente): qui si disegna
// soltanto — zero rischi di conti diversi.
//
// LA VESTE «EDITORIALE» (rifatta il 19/09/2026, richiesta dell'utente:
// «più coinvolgente, senza toccare i testi»). Si pensa a una brochure di
// studio, non a un gestionale: molto bianco, filetti sottilissimi al
// posto delle fasce piene, titoli di sezione grandi e leggeri con la
// numerazione «01», «02» in rosso piccolo, il subtotale come voce più
// forte della riga, le descrizioni in corsivo grigio rientrate. Il
// riquadro dell'offerta in alto a destra ha solo un bordo sottile e il
// titolo rosso; il riepilogo è fatto di righe eleganti e il totale è
// grande, rosso, su bianco, sottolineato da un filetto rosso spesso.
// I TESTI STAMPATI SONO GLI STESSI DI PRIMA: cambia solo l'aspetto.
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
  /**
   * CONDIZIONI DI PAGAMENTO (21/09/2026, richiesta dell'utente): il testo
   * in fondo al documento — modalità, tempi e clausole. Arriva già scritto
   * da chi chiama (anagrafica del cliente o standard di casa, con la
   * possibilità di correggerlo sul preventivo). Più righe: si va a capo
   * dove c'è un «a capo» e dove la riga non ci sta.
   */
  pagamentoTxt?: string;
};

// ── colori della stampa ─────────────────────────────────────────────────
const SCURO = rgb(0.07, 0.09, 0.14);
const GRIGIO = rgb(0.42, 0.46, 0.53);
const GRIGIO_CHIARO = rgb(0.6, 0.64, 0.7);
/** il fondo chiarissimo del riquadro «Pagamento» */
const SFONDO = rgb(0.968, 0.973, 0.98);
/** il filetto sottile che separa le righe */
const LINEA = rgb(0.86, 0.88, 0.91);
/** il filetto un po' più deciso sotto le intestazioni delle colonne */
const LINEA_FORTE = rgb(0.72, 0.75, 0.8);
const VERDE = rgb(0.02, 0.55, 0.38);
/** il rosso del logo */
const ROSSO = rgb(0.89, 0.02, 0.07);

const A4: [number, number] = [595.28, 841.89];
/** margini larghi: la pagina deve respirare */
const MARGINE = 54;
const LARGHEZZA = A4[0] - MARGINE * 2;
/** il filetto del piè di pagina: sotto ci stanno la riga aziendale e la nota */
const PIEDE_LINEA = 48;
/** sotto a questa quota il contenuto non scende: è terra del piè di pagina */
const FONDO = PIEDE_LINEA + 18;
/** quanto rientrano le descrizioni rispetto al nome della voce */
const RIENTRO = 12;
/** quanto si mangia il titolo di una sezione, e quanto la riga dei nomi
 *  delle colonne: servono a prenotare lo spazio prima di cominciare */
const H_TITOLO = 36;
const H_INTESTAZIONE = 20;
/** una voce senza descrizione: il minimo che deve stare sotto al titolo */
const H_RIGA_MINIMA = 42;
/** quanto contenuto ci sta in una pagina intera, piè di pagina escluso */
const H_PAGINA = A4[1] - MARGINE - FONDO;
/** la spaziatura fra le lettere delle etichette in maiuscoletto */
const TRACCIA = 0.9;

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

/** Un testo che deve stare in una larghezza: se sborda si accorcia con «...». */
function accorcia(testo: string, font: PDFFont, corpo: number, maxL: number): string {
  let s = san(testo);
  if (font.widthOfTextAtSize(s, corpo) <= maxL) return s;
  while (s.length > 1 && font.widthOfTextAtSize(`${s}...`, corpo) > maxL)
    s = s.slice(0, -1);
  return `${s}...`;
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
  /** solo per `etichetta`: l'aria fra una lettera e l'altra (default TRACCIA) */
  traccia?: number;
};
type Colonna = { nome: string; l: number; destra: boolean };
type Cella = {
  valore: string;
  l: number;
  destra: boolean;
  colore?: Colore;
  f?: PDFFont;
  corpo?: number;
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

  /**
   * Quanto è largo un maiuscoletto spaziato (vedi `etichetta`): si somma
   * lettera per lettera, perché la misura della parola intera applica le
   * crenature (T-A, T-O…) e verrebbe più stretta di quel che si disegna.
   */
  larghezzaEtichetta(
    t: string,
    corpo: number,
    f: PDFFont = this.grassetto,
    traccia = TRACCIA,
  ) {
    const s = san(t).toUpperCase();
    let l = 0;
    for (const ch of s) l += f.widthOfTextAtSize(ch, corpo);
    return l + Math.max(0, s.length - 1) * traccia;
  }

  /**
   * IL MAIUSCOLETTO SPAZIATO: le etichette piccole (nomi delle colonne,
   * numero di sezione, titolo del riquadro, «TOTALE DA PAGARE») si
   * scrivono lettera per lettera con un filo d'aria fra l'una e l'altra.
   * È il tocco «da brochure»: pdf-lib non ha la spaziatura fra lettere.
   */
  etichetta(t: string, x: number, yy: number, opz: OpzTesto = {}) {
    const f = opz.f ?? this.grassetto;
    const corpo = opz.corpo ?? 6.8;
    const traccia = opz.traccia ?? TRACCIA;
    const s = san(t).toUpperCase();
    let xx =
      opz.aDestraDi != null
        ? opz.aDestraDi - this.larghezzaEtichetta(s, corpo, f, traccia)
        : x;
    for (const ch of s) {
      this.pagina.drawText(ch, {
        x: xx,
        y: yy,
        size: corpo,
        font: f,
        color: opz.colore ?? GRIGIO,
      });
      xx += f.widthOfTextAtSize(ch, corpo) + traccia;
    }
  }

  rettangolo(x: number, y: number, w: number, h: number, colore: Colore) {
    this.pagina.drawRectangle({ x, y, width: w, height: h, color: colore });
  }

  linea(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    colore: Colore,
    spessore = 0.5,
  ) {
    this.pagina.drawLine({
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      thickness: spessore,
      color: colore,
    });
  }

  /**
   * Se non ci sta, si va a pagina nuova (il piè di pagina lo mette `chiudi`).
   * Le pagine dalla seconda in poi aprono con lo stesso filetto e accento
   * rosso della prima: continuità senza ripetere la carta intestata.
   */
  serve(altezza: number) {
    if (this.y - altezza < FONDO) {
      this.pagina = this.doc.addPage(A4);
      const yCapo = A4[1] - MARGINE + 14;
      this.linea(MARGINE, yCapo, A4[0] - MARGINE, yCapo, LINEA, 0.5);
      this.linea(MARGINE, yCapo, MARGINE + 36, yCapo, ROSSO, 1.6);
      this.y = A4[1] - MARGINE;
    }
  }

  /**
   * L'INTESTAZIONE da carta intestata: logo e dati aziendali a sinistra,
   * a destra il riquadro dell'offerta (solo bordo, titolo rosso). Torna
   * lasciando `y` sotto al blocco più alto dei due, con il filetto e
   * l'accento rosso già tirati.
   */
  async intestazione(titolo: string, meta: [string, string][]) {
    const logo = await this.doc.embedPng(LOGO_SCALAWEB_PNG_BASE64);
    const logoH = 26;
    const logoW = logoH * LOGO_SCALAWEB_PROPORZIONE;
    const top = this.y;
    // il logo ha già il fondo bianco: sta sul bianco della pagina
    this.pagina.drawImage(logo, {
      x: MARGINE,
      y: top - logoH,
      width: logoW,
      height: logoH,
    });
    // i dati aziendali sotto al logo, uno per riga, piccoli e grigi
    let ySx = top - logoH - 16;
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
      this.testo(r, MARGINE, ySx, { corpo: 7.5, colore: GRIGIO });
      ySx -= 10.5;
    }

    // IL RIQUADRO DELL'OFFERTA: bordo sottile, niente fondo, titolo rosso
    // in maiuscoletto spaziato con un trattino rosso sotto; i dati in
    // colonna, etichetta grigia a sinistra e valore in grassetto a destra.
    const boxW = 228;
    const boxX = A4[0] - MARGINE - boxW;
    const pad = 14;
    const passo = 14;
    const boxH = 47 + meta.length * passo + 4;
    this.pagina.drawRectangle({
      x: boxX,
      y: top - boxH,
      width: boxW,
      height: boxH,
      borderColor: LINEA_FORTE,
      borderWidth: 0.6,
    });
    this.etichetta(titolo, boxX + pad, top - 21, {
      corpo: 9,
      f: this.grassetto,
      colore: ROSSO,
    });
    this.linea(boxX + pad, top - 28, boxX + pad + 22, top - 28, ROSSO, 1.4);
    let yDx = top - 47;
    for (const [etichetta, valore] of meta) {
      this.testo(etichetta, boxX + pad, yDx, { corpo: 7, colore: GRIGIO });
      // il valore non deve sbordare dal riquadro: se è lungo si accorcia
      const lEt = this.larghezza(etichetta, 7) + 10;
      const v = accorcia(valore, this.grassetto, 8.5, boxW - pad * 2 - lEt);
      this.testo(v, 0, yDx, {
        corpo: 8.5,
        f: this.grassetto,
        aDestraDi: boxX + boxW - pad,
      });
      yDx -= passo;
    }

    this.y = Math.min(ySx + 10.5, top - boxH) - 20;
    // il filetto che separa la carta intestata dal contenuto, con
    // l'accento rosso a sinistra
    this.linea(MARGINE, this.y, A4[0] - MARGINE, this.y, LINEA, 0.5);
    this.linea(MARGINE, this.y, MARGINE + 36, this.y, ROSSO, 1.6);
    this.y -= 32;
  }

  /**
   * Il titolo di una sezione: numero «01» piccolo in rosso, titolo grande
   * e leggero, un filetto sotto.
   *
   * ⚠️ UNA SEZIONE PUÒ NON AVERE TITOLO (21/09/2026, richiesta dell'utente:
   * poter togliere «Una tantum», «Canone annuale» dal documento). Chi
   * chiama passa il titolo vuoto e le voci scorrono di seguito, senza
   * annuncio e senza numero: questo metodo non viene proprio chiamato.
   */
  titoloSezione(t: string, numero: number, quantoSotto = H_RIGA_MINIMA) {
    // si tiene insieme all'intestazione delle colonne e a quello che il
    // chiamante dice di tenere attaccato (la sezione intera se ci sta,
    // almeno la prima voce se no): un titolo orfano in fondo alla pagina
    // non si vede mai
    this.serve(H_TITOLO + H_INTESTAZIONE + quantoSotto);
    const n = String(numero).padStart(2, "0");
    this.etichetta(n, MARGINE, this.y - 15, {
      corpo: 7.5,
      colore: ROSSO,
      traccia: 0.5,
    });
    this.testo(t, MARGINE + 24, this.y - 17, { corpo: 17, f: this.font });
    this.y -= 26;
    this.linea(MARGINE, this.y, A4[0] - MARGINE, this.y, LINEA, 0.5);
    this.y -= 10;
  }

  /** I nomi delle colonne: maiuscoletto grigio, filetto deciso sotto. */
  intestazioneTabella(colonne: Colonna[]) {
    // si tiene insieme almeno alla prima riga
    this.serve(20 + 40);
    let x = MARGINE;
    for (const c of colonne) {
      // il maiuscoletto deve stare nella sua colonna: se è più largo si
      // stringe la spaziatura, e al limite il corpo, prima di sbordare.
      // ⚠️ 6 PUNTI DI ARIA DENTRO LA COLONNA (19/09/2026): senza, un nome
      // largo quanto la colonna arrivava a toccare quello di fianco —
      // «Q.TÀPREZZO NETTO» tutto attaccato.
      const utile = c.l - 6;
      let corpo = 6.4;
      let traccia = 0.8;
      while (
        this.larghezzaEtichetta(c.nome, corpo, this.grassetto, traccia) > utile &&
        corpo > 5
      ) {
        if (traccia > 0.2) traccia -= 0.2;
        else corpo -= 0.2;
      }
      this.etichetta(c.nome, x, this.y - 9, {
        corpo,
        traccia,
        colore: GRIGIO,
        ...(c.destra ? { aDestraDi: x + c.l } : {}),
      });
      x += c.l + 8;
    }
    this.linea(
      MARGINE,
      this.y - 15,
      A4[0] - MARGINE,
      this.y - 15,
      LINEA_FORTE,
      0.6,
    );
    this.y -= 20;
  }

  /**
   * Quanto è alta una voce, senza disegnarla: serve a decidere i salti
   * pagina PRIMA di scrivere il titolo di una sezione (19/09/2026, difetto
   * segnalato dall'utente: «Canone annuale» col suo bel titolo in fondo a
   * una pagina e le voci su quella dopo). La formula è una sola, qui:
   * `rigaTabella` la usa per sé e le sezioni per prenotare lo spazio.
   */
  altezzaRiga(
    nome: string,
    descrizione: string | undefined,
    lNome: number,
    codice?: string,
    riferimento?: string,
  ): number {
    const righeNome = spezza(nome, this.grassetto, 9.2, lNome);
    const righeDesc = descrizione
      ? descrizione
          .split(/\n/)
          .flatMap((x) => spezza(x, this.corsivo, 8, lNome - RIENTRO))
      : [];
    const hNome = righeNome.length * 12;
    const hCodice = codice ? 10 : 0;
    const hRif = riferimento ? 12 : 0;
    const hDesc = righeDesc.length > 0 ? 3 + righeDesc.length * 10.5 : 0;
    return 10 + hNome + hCodice + hRif + hDesc + 10;
  }

  /**
   * Una riga di tabella: nome in grassetto (a capo se serve), sotto il
   * codice piccolo, il riferimento in evidenza e la descrizione in corsivo
   * grigio rientrata; a destra le celle, con il subtotale come voce più
   * forte. Sotto, un filetto sottile: niente fasce.
   */
  rigaTabella(
    nome: string,
    descrizione: string | undefined,
    lNome: number,
    celle: Cella[],
    /** il codice del prodotto: sotto al nome, in piccolo, così la colonna
     *  dei codici non ruba spazio alla descrizione */
    codice?: string,
    /** il «Codice di riferimento»: riga sua, ben visibile (19/09/2026,
     *  richiesta dell'utente) */
    riferimento?: string,
  ) {
    const righeNome = spezza(nome, this.grassetto, 9.2, lNome);
    const righeDesc = descrizione
      ? descrizione
          .split(/\n/)
          .flatMap((x) => spezza(x, this.corsivo, 8, lNome - RIENTRO))
      : [];
    const sopra = 10;
    const altezza = this.altezzaRiga(
      nome,
      descrizione,
      lNome,
      codice,
      riferimento,
    );
    this.serve(altezza);
    // la prima riga di testo: il suo baseline è quello delle celle
    const base = this.y - sopra - 9;
    let yr = base;
    for (const rn of righeNome) {
      this.testo(rn, MARGINE, yr, { corpo: 9.2, f: this.grassetto });
      yr -= 12;
    }
    if (codice) {
      this.testo(`Cod. ${codice}`, MARGINE, yr + 2, {
        corpo: 6.8,
        colore: GRIGIO_CHIARO,
      });
      yr -= 10;
    }
    if (riferimento) {
      const et = "Riferimento: ";
      this.testo(et, MARGINE, yr + 2, { corpo: 8, colore: GRIGIO });
      this.testo(riferimento, MARGINE + this.larghezza(et, 8), yr + 2, {
        corpo: 8,
        f: this.grassetto,
        colore: ROSSO,
      });
      yr -= 12;
    }
    if (righeDesc.length > 0) {
      yr -= 3;
      for (const rd of righeDesc) {
        this.testo(rd, MARGINE + RIENTRO, yr + 2, {
          corpo: 8,
          f: this.corsivo,
          colore: GRIGIO,
        });
        yr -= 10.5;
      }
    }
    let x = MARGINE + lNome + 8;
    for (const c of celle) {
      this.testo(c.valore, x, base, {
        corpo: c.corpo ?? 8.5,
        f: c.f ?? this.font,
        colore: c.colore ?? GRIGIO,
        ...(c.destra ? { aDestraDi: x + c.l } : {}),
      });
      x += c.l + 8;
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
      const yLinea = PIEDE_LINEA;
      p.drawLine({
        start: { x: MARGINE, y: yLinea },
        end: { x: A4[0] - MARGINE, y: yLinea },
        thickness: 0.5,
        color: LINEA,
      });
      // il piccolo accento rosso anche in fondo: chiude la pagina
      p.drawLine({
        start: { x: MARGINE, y: yLinea },
        end: { x: MARGINE + 18, y: yLinea },
        thickness: 1.2,
        color: ROSSO,
      });
      const corpo = 6.6;
      const num = `Pagina ${i + 1} di ${totale}`;
      const lNum = this.font.widthOfTextAtSize(num, corpo);
      // la riga aziendale ha tutta la larghezza per sé, così non si
      // accorcia mai (l'«accorcia» resta come rete di sicurezza); sotto,
      // la nota a sinistra e il numero di pagina a destra
      p.drawText(accorcia(riga, this.font, corpo, LARGHEZZA), {
        x: MARGINE,
        y: yLinea - 11,
        size: corpo,
        font: this.font,
        color: GRIGIO_CHIARO,
      });
      p.drawText(num, {
        x: A4[0] - MARGINE - lNum,
        y: yLinea - 21,
        size: corpo,
        font: this.font,
        color: GRIGIO,
      });
      if (nota) {
        p.drawText(accorcia(nota, this.corsivo, 6.4, LARGHEZZA - lNum - 16), {
          x: MARGINE,
          y: yLinea - 21,
          size: 6.4,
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

/**
 * QUANTO TENERE ATTACCATO AL TITOLO DI UNA SEZIONE (19/09/2026, richiesta
 * dell'utente: «fammi sempre i canoni in pagine diverse, a meno che non ci
 * stiano su una sola pagina»).
 *
 * Se la sezione intera — titolo, nomi delle colonne e tutte le sue voci —
 * sta in una pagina, non la si spezza: o ci sta qui, o comincia dalla
 * pagina dopo tutta insieme. Se è più lunga di una pagina si spezzerà per
 * forza, ma almeno la prima voce resta sotto al suo titolo.
 */
function quantoTenereUnito(
  f: Foglio,
  righe: { nome: string; descrizione?: string; codice: string; riferimento?: string }[],
  lNome: number,
): number {
  const altezze = righe.map((r) =>
    f.altezzaRiga(r.nome, r.descrizione, lNome, r.codice, r.riferimento),
  );
  const intera = altezze.reduce((t, h) => t + h, 0);
  if (H_TITOLO + H_INTESTAZIONE + intera <= H_PAGINA) return intera;
  return altezze[0] ?? H_RIGA_MINIMA;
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
  const lQta = 40;
  const lNome = LARGHEZZA - lQta - 8;
  let nSez = 0;
  d.sezioni.forEach((sez) => {
    const quanto = quantoTenereUnito(f, sez.righe, lNome);
    // una sezione senza titolo non si annuncia: le sue voci vanno di
    // seguito (vedi `titoloSezione` per il perché)
    if (sez.titolo.trim()) f.titoloSezione(sez.titolo, ++nSez, quanto);
    else f.serve(H_INTESTAZIONE + quanto);
    f.intestazioneTabella([
      { nome: "Servizio", l: lNome, destra: false },
      { nome: "Q.tà", l: lQta, destra: true },
    ]);
    for (const r of sez.righe)
      f.rigaTabella(
        r.nome,
        r.descrizione,
        lNome,
        [
          {
            valore: r.quantita,
            l: lQta,
            destra: true,
            f: f.grassetto,
            colore: SCURO,
            corpo: 10,
          },
        ],
        r.codice,
        r.riferimento,
      );
    f.y -= 24;
  });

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
  // «Prezzo netto» è l'intestazione più larga: la sua colonna la contiene
  // per intero, così i nomi delle colonne non si toccano fra loro.
  const C = [
    { chiave: "quantita", nome: "Q.tà", l: 22, destra: true },
    { chiave: "prezzo", nome: "Prezzo netto", l: 62, destra: true },
    { chiave: "sconto", nome: "Sconto", l: 34, destra: true },
    { chiave: "subtot", nome: "Subtotale", l: 64, destra: true },
  ] as const;
  const fisse = C.reduce((t, c) => t + c.l, 0);
  const lNome = LARGHEZZA - fisse - C.length * 8;

  let nSez = 0;
  d.sezioni.forEach((sez) => {
    const quanto = quantoTenereUnito(f, sez.righe, lNome);
    if (sez.titolo.trim()) f.titoloSezione(sez.titolo, ++nSez, quanto);
    else f.serve(H_INTESTAZIONE + quanto);
    f.intestazioneTabella([
      { nome: "Servizio", l: lNome, destra: false },
      ...C.map((c) => ({ nome: c.nome, l: c.l, destra: c.destra })),
    ]);
    for (const r of sez.righe)
      f.rigaTabella(
        r.nome,
        r.descrizione,
        lNome,
        [
          { valore: r.quantita, l: C[0].l, destra: true },
          { valore: r.prezzo, l: C[1].l, destra: true },
          // lo sconto è verde solo quando c'è: il «-» resta un grigio leggero
          {
            valore: r.sconto,
            l: C[2].l,
            destra: true,
            colore: /\d/.test(r.sconto) ? VERDE : GRIGIO_CHIARO,
          },
          // il subtotale è la voce più forte della riga
          {
            valore: r.subtot,
            l: C[3].l,
            destra: true,
            f: f.grassetto,
            colore: SCURO,
            corpo: 10,
          },
        ],
        r.codice,
        r.riferimento,
      );
    f.y -= 24;
  });

  // ── IL RIEPILOGO: a tutta larghezza come le tabelle sopra, la modalità
  // a sinistra e le cifre a destra su righe eleganti; il totale grande in
  // rosso su bianco, sottolineato da un filetto rosso spesso da margine a
  // margine ──────────────────────────────────────────────────────────────
  const destra = A4[0] - MARGINE;
  const righeBox = d.riepilogo.length;
  const passo = 18;
  const hTitolo = 36;
  const hTabella = 16 + righeBox * passo;
  // (il 14 della cifra: vedi il totale qui sotto, misurato e nero)
  const hTotale = 14 + 14 + 8 + 3;
  const hNota = 18 + 20;
  /**
   * La CHIUSURA sta tutta insieme (21/09/2026): riepilogo, totale, riquadro
   * del pagamento e nota. Prenotare solo il riepilogo lasciava il pagamento
   * da solo sulla pagina dopo, con tre quarti di foglio bianco.
   */
  const pagamento = (d.pagamentoTxt ?? "").trim();
  const righePag = pagamento
    ? pagamento.split(/\n/).flatMap((r) => spezza(r, f.font, 8, LARGHEZZA - 24))
    : [];
  const hPagamento = pagamento ? 12 + 12 + righePag.length * 11 + 12 + 22 : 0;
  f.serve(hTitolo + hTabella + hTotale + hPagamento + hNota);
  f.titoloSezione("Riepilogo costi", nSez + 1);
  const top = f.y;
  /**
   * LA COLONNA «MODALITÀ» SPARISCE QUANDO NON SERVE (21/09/2026): senza i
   * raggruppamenti per pagamento il riepilogo è una riga sola — imponibile,
   * IVA e totale — e una colonna con l'intestazione sopra il vuoto farebbe
   * la figura del campo dimenticato. Chi chiama manda la modalità vuota.
   */
  const conModalita = d.riepilogo.some((r) => r.modalita.trim() !== "");
  const lModalita = LARGHEZZA - 120 - 70 - 90 - 8 * 3;
  const R: Colonna[] = [
    ...(conModalita
      ? [{ nome: "Modalità", l: lModalita, destra: false }]
      : []),
    { nome: d.colImponibile, l: conModalita ? 120 : 120 + lModalita, destra: true },
    { nome: "IVA", l: 70, destra: true },
    { nome: "Totale", l: 90, destra: true },
  ];
  {
    let x = MARGINE;
    for (const c of R) {
      f.etichetta(c.nome, x, top - 9, {
        corpo: 6.4,
        traccia: 0.8,
        colore: GRIGIO,
        ...(c.destra ? { aDestraDi: x + c.l } : {}),
      });
      x += c.l + 8;
    }
    f.linea(MARGINE, top - 15, destra, top - 15, LINEA_FORTE, 0.6);
  }
  let yFondoRiga = top - 16;
  for (const riga of d.riepilogo) {
    const valori = conModalita
      ? [riga.modalita, riga.imponibile, riga.iva, riga.totale]
      : [riga.imponibile, riga.iva, riga.totale];
    let x = MARGINE;
    for (let i = 0; i < R.length; i++) {
      const ultima = i === R.length - 1;
      // scuri il totale e la modalità (quando c'è), grigie le altre cifre
      const forte = ultima || (conModalita && i === 0);
      f.testo(valori[i], x, yFondoRiga - passo + 6, {
        corpo: 8.5,
        f: ultima ? f.grassetto : f.font,
        colore: forte ? SCURO : GRIGIO,
        ...(R[i].destra ? { aDestraDi: x + R[i].l } : {}),
      });
      x += R[i].l + 8;
    }
    yFondoRiga -= passo;
    f.linea(MARGINE, yFondoRiga, destra, yFondoRiga, LINEA, 0.4);
  }
  // il totale: etichetta in maiuscoletto a sinistra e la cifra a destra.
  // ⚠️ MISURATA E NERA (19/09/2026, richiesta dell'utente): prima era 22
  // punti in rosso e gridava troppo. Resta la voce più forte del foglio,
  // ma per peso e posizione, non per colore; il rosso resta nel filetto
  // che la sottolinea, che è l'accento del marchio.
  const yTot = yFondoRiga - 14 - 14;
  f.etichetta("TOTALE DA PAGARE", MARGINE, yTot + 1, {
    corpo: 7.5,
    colore: SCURO,
  });
  f.testo(d.totaleTxt, 0, yTot, {
    corpo: 14,
    f: f.grassetto,
    colore: SCURO,
    aDestraDi: destra,
  });
  f.linea(MARGINE, yTot - 8, destra, yTot - 8, ROSSO, 1.6);
  f.y = yTot - 8 - 3 - 18;

  /**
   * IL PAGAMENTO (21/09/2026, richiesta dell'utente): modalità, tempi e
   * clausole, in fondo al documento sotto al totale. Un riquadro chiaro
   * con l'etichetta in maiuscoletto: si vede che è una cosa a sé, e non si
   * confonde con la nota sui prezzi qui sotto.
   */
  if (pagamento) {
    const hPag = hPagamento - 22;
    f.serve(hPag + 24);
    const topPag = f.y - 6;
    f.rettangolo(MARGINE, topPag - hPag, LARGHEZZA, hPag, SFONDO);
    f.rettangolo(MARGINE, topPag - hPag, 3, hPag, ROSSO);
    f.etichetta("Pagamento", MARGINE + 12, topPag - 15, {
      corpo: 7,
      colore: GRIGIO,
    });
    let yPag = topPag - 15 - 14;
    for (const r of righePag) {
      f.testo(r, MARGINE + 12, yPag, { corpo: 8 });
      yPag -= 11;
    }
    f.y = topPag - hPag - 16;
  }

  const nota =
    "Prezzi in Euro, IVA esclusa: l'IVA è indicata nel riepilogo. I canoni sono da intendersi per il periodo indicato.";
  for (const r of spezza(nota, f.corsivo, 7.5, LARGHEZZA)) {
    f.testo(r, MARGINE, f.y, { corpo: 7.5, f: f.corsivo, colore: GRIGIO });
    f.y -= 10;
  }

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
