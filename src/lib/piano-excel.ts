// EXCEL DEL PIANO MENSILE — la copia che si manda al cliente quando non si
// usa il PDF. Stessa tabella e stesso giro di approvazione, ma scrivibile:
// il foglio è PROTETTO e restano libere solo le due colonne che riguardano
// lui (OK e Note del cliente) più il riquadro finale «Approvo tutto il
// piano» con osservazioni, data e firma. Serve finché non c'è il modulo
// online (richiede il database).
//
// Gira SOLO lato server (`/api/piani/excel`): exceljs è pesante e in Node
// gestisce la protezione delle celle, che `xlsx` (SheetJS, quello degli
// import) non sa fare.
import ExcelJS from "exceljs";
import type { Piano } from "@/lib/piani-store";
import { pianoBlog, titoloEArticolo } from "@/lib/piano-blog";

/**
 * La parola per togliere la protezione, se un domani serve modificare il
 * file a mano. Non è una difesa: serve a evitare che il cliente sposti per
 * sbaglio quello che non deve toccare.
 */
export const PASSWORD_FOGLIO = "scalaweb";

const SI_NO = '"SI,NO"';

// Colori tenui: intestazione grigia, celle da compilare in giallo chiaro
const GRIGIO = "FFF1F5F9";
const GIALLO = "FFFFF9DB";
const BORDO: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

const fmt = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("it-IT") : "—";

/** "2026-10" → "ottobre 2026" (come nel resto del CRM). */
function etichettaMese(mese: string): string {
  const [a, m] = mese.split("-").map(Number);
  return new Date(a, m - 1, 1).toLocaleDateString("it-IT", {
    month: "long",
    year: "numeric",
  });
}

/** "mar 07/10" — il giorno della settimana si ricava dalla data. */
function giornoDi(iso?: string): string {
  return iso
    ? new Date(iso).toLocaleDateString("it-IT", {
        weekday: "short",
        day: "2-digit",
        month: "2-digit",
      })
    : "—";
}

/** Il nome del file che si scarica. */
export function nomeFileExcel(p: Piano): string {
  return `Piano ${etichettaMese(p.mese)} — ${p.clienteNome}.xlsx`;
}

/** Una cella che il cliente PUÒ scrivere: sbloccata e colorata di giallo.
 *  Anche quello che scrive lui va a capo dentro la cella. */
function apri(cella: ExcelJS.Cell) {
  cella.protection = { locked: false };
  cella.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GIALLO } };
  cella.border = BORDO;
  cella.alignment = { wrapText: true, vertical: "top" };
}

export async function costruisciExcelPiano(p: Piano): Promise<Buffer> {
  const libro = new ExcelJS.Workbook();
  libro.creator = "CRM Scalaweb";
  libro.created = new Date();
  const f = libro.addWorksheet(etichettaMese(p.mese), {
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1 },
  });

  // IL PIANO DEL BLOG (30/09/2026): stesse otto colonne, ma l'articolo è
  // lungo (titolo in grassetto + testo) e al posto dei canali c'è il link
  // all'articolo pubblicato.
  const blog = pianoBlog(p);
  f.columns = [
    { key: "giorno", width: 12 },
    { key: "argomento", width: 16 },
    { key: "contenuto", width: blog ? 80 : 52 },
    { key: "materiale", width: 24 },
    { key: "tipo", width: 13 },
    { key: "canali", width: 18 },
    { key: "ok", width: 7 },
    { key: "note", width: 38 },
  ];

  // ── TESTA: chi, cosa, e la regola della risposta ──────────────────────
  const titolo = f.getCell("A1");
  f.mergeCells("A1:H1");
  titolo.value = blog
    ? `Piano del blog · ${etichettaMese(p.mese)}`
    : `Piano di ${etichettaMese(p.mese)}`;
  titolo.font = { size: 14, bold: true };

  f.mergeCells("A2:H2");
  f.getCell("A2").value = `${p.clienteNome} · ${p.servizioNome}`;
  f.getCell("A2").font = { size: 11, color: { argb: "FF475569" } };

  f.mergeCells("A3:H3");
  f.getCell("A3").value =
    "Le chiediamo cortesemente di farci avere una risposta. " +
    "Trascorso quel termine il piano si intende approvato e le lavorazioni partono come indicato.";
  f.getCell("A3").font = { size: 10, color: { argb: "FF475569" } };
  f.getCell("A3").alignment = { wrapText: true, vertical: "top" };
  // Le celle UNITE non si alzano da sé in Excel: qui l'altezza va detta, e
  // la teniamo larga il giusto per il testo che ci sta dentro.
  f.getRow(3).height = 30;

  f.mergeCells("A4:H4");
  f.getCell("A4").value =
    "Come rispondere: scriva SI nella colonna OK di ogni riga che approva e usi la colonna " +
    "«Note del cliente» per le modifiche. Se va bene tutto, basta il riquadro «Approvo tutto il piano» in fondo. " +
    "Le celle gialle sono le uniche scrivibili: il resto è bloccato per non perdere pezzi.";
  f.getCell("A4").font = { size: 10 };
  f.getCell("A4").alignment = { wrapText: true, vertical: "top" };
  f.getCell("A4").fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: GRIGIO },
  };
  f.getRow(4).height = 46;

  // ── INTESTAZIONE DELLA TABELLA ────────────────────────────────────────
  const RIGA_TESTA = 6;
  const teste = [
    "Giorno",
    "Argomento",
    blog ? "Articolo" : "Contenuto",
    "Materiale",
    "Tipo",
    blog ? "Link articolo" : "Canali",
    "OK",
    "Note del cliente",
  ];
  const testa = f.getRow(RIGA_TESTA);
  teste.forEach((t, i) => {
    const c = testa.getCell(i + 1);
    c.value = t;
    c.font = { bold: true, size: 10 };
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GRIGIO } };
    c.border = BORDO;
    c.alignment = {
      vertical: "middle",
      horizontal: i === 6 ? "center" : "left",
      wrapText: true,
    };
  });
  testa.height = 18;

  // ── LE RIGHE DEL PIANO ────────────────────────────────────────────────
  let r = RIGA_TESTA;
  for (const riga of p.righe) {
    r += 1;
    const materiale =
      riga.nomeMedia ?? (riga.linkMedia ? "collegato" : "—");
    const fila = f.getRow(r);
    fila.values = [
      giornoDi(riga.data),
      riga.argomento ?? "—",
      riga.contenuto ?? "—",
      riga.linkMedia ? `${materiale}\n${riga.linkMedia}` : materiale,
      blog ? "Blog" : (riga.tipologia ?? "—"),
      blog ? (riga.url ?? "—") : (riga.canali ?? []).join(", ") || "—",
      riga.approvataDalCliente ? "SI" : "",
      riga.noteCliente ?? "",
    ];
    for (let col = 1; col <= 8; col += 1) {
      const c = fila.getCell(col);
      c.font = { size: 10 };
      c.border = BORDO;
      // TESTO SEMPRE VISIBILE: va a capo dentro la sua cella, così non
      // sparisce sotto quella accanto e non esce dalla colonna.
      c.alignment = { wrapText: true, vertical: "top" };
    }
    // l'articolo del blog: la prima riga (il titolo) in grassetto
    if (blog && riga.contenuto) {
      const { titolo, testo } = titoloEArticolo(riga.contenuto);
      fila.getCell(3).value = {
        richText: [
          { text: titolo, font: { size: 11, bold: true } },
          ...(testo ? [{ text: `\n${testo}`, font: { size: 10 } }] : []),
        ],
      };
    }
    // le due colonne del cliente: sbloccate, in giallo
    apri(fila.getCell(7));
    fila.getCell(7).alignment = {
      horizontal: "center",
      vertical: "middle",
      wrapText: true,
    };
    apri(fila.getCell(8));
    // tendina SI/NO sulla casella OK, così non si scrivono cose diverse
    fila.getCell(7).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [SI_NO],
    };
    // NIENTE altezza fissa: con il testo a capo, un'altezza imposta
    // TAGLIEREBBE le righe lunghe. Lasciandola stare, Excel alza la riga
    // quanto serve e si legge tutto.
  }

  if (p.righe.length === 0) {
    r += 1;
    f.mergeCells(`A${r}:H${r}`);
    f.getCell(`A${r}`).value = "Nessuna riga in questo piano.";
    f.getCell(`A${r}`).font = { size: 10, italic: true };
    f.getCell(`A${r}`).alignment = { horizontal: "center" };
  }

  // ── APPROVO TUTTO IL PIANO ────────────────────────────────────────────
  const base = r + 2;

  f.mergeCells(`A${base}:F${base}`);
  const tuttoLabel = f.getCell(`A${base}`);
  tuttoLabel.value = "APPROVO TUTTO IL PIANO";
  tuttoLabel.font = { bold: true, size: 11 };
  const tuttoOk = f.getCell(`G${base}`);
  apri(tuttoOk);
  tuttoOk.alignment = { horizontal: "center", vertical: "middle" };
  tuttoOk.dataValidation = {
    type: "list",
    allowBlank: true,
    formulae: [SI_NO],
  };

  const spiega = base + 1;
  f.mergeCells(`A${spiega}:H${spiega}`);
  f.getCell(`A${spiega}`).value =
    `Scrivendo SI qui sopra si approvano tutte le righe del piano e le lavorazioni di ${etichettaMese(p.mese)} possono partire.`;
  f.getCell(`A${spiega}`).font = { size: 9, color: { argb: "FF475569" } };

  const oss = base + 3;
  f.getCell(`A${oss}`).value = "Osservazioni generali";
  f.getCell(`A${oss}`).font = { size: 10, bold: true };
  f.mergeCells(`B${oss}:H${oss}`);
  apri(f.getCell(`B${oss}`));
  f.getCell(`B${oss}`).value = p.noteCliente ?? "";
  // riquadro libero: alto abbastanza per scriverci qualche riga
  f.getRow(oss).height = 60;

  const firma = oss + 1;
  f.getCell(`A${firma}`).value = "Data";
  f.getCell(`A${firma}`).font = { size: 10, bold: true };
  apri(f.getCell(`B${firma}`));
  f.getCell(`C${firma}`).value = "Firma";
  f.getCell(`C${firma}`).font = { size: 10, bold: true };
  f.mergeCells(`D${firma}:H${firma}`);
  apri(f.getCell(`D${firma}`));
  f.getRow(firma).height = 24;

  const piede = firma + 2;
  f.mergeCells(`A${piede}:H${piede}`);
  f.getCell(`A${piede}`).value =
    `Piano generato dal CRM Scalaweb il ${fmt(new Date().toISOString())} · ${p.righe.length} righe`;
  f.getCell(`A${piede}`).font = { size: 8, color: { argb: "FF94A3B8" } };

  // l'intestazione resta ferma mentre si scorre
  f.views = [{ state: "frozen", ySplit: RIGA_TESTA }];

  // ── LA PROTEZIONE ─────────────────────────────────────────────────────
  // Tutto bloccato tranne le celle aperte qui sopra. Il cliente può
  // comunque selezionare e leggere tutto, e ordinare/filtrare no: così non
  // rimescola le righe che poi finiscono in calendario.
  await f.protect(PASSWORD_FOGLIO, {
    selectLockedCells: true,
    selectUnlockedCells: true,
    formatCells: false,
    formatColumns: false,
    formatRows: false,
    insertRows: false,
    insertColumns: false,
    deleteRows: false,
    deleteColumns: false,
    sort: false,
    autoFilter: false,
  });

  const buffer = await libro.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
