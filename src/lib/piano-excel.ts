// EXCEL DEL PIANO MENSILE — la copia che si manda al cliente quando non si
// usa il PDF. Stessa tabella e stesso giro di approvazione, ma scrivibile:
// il foglio è PROTETTO e restano libere solo le due colonne che riguardano
// lui (OK e Note del cliente) più il riquadro finale «Approvo tutto il
// piano» con osservazioni (data e firma tolte il 01/10/2026). Serve finché non c'è il modulo
// online (richiede il database).
//
// Gira SOLO lato server (`/api/piani/excel`): exceljs è pesante e in Node
// gestisce la protezione delle celle, che `xlsx` (SheetJS, quello degli
// import) non sa fare.
import ExcelJS from "exceljs";
import type { Piano } from "@/lib/piani-store";
import { blocchiArticolo, pianoBlog } from "@/lib/piano-blog";
import {
  canaliInOrdine,
  contenutoInChiaro,
  testiPerCanale,
} from "@/lib/piano-canali";
import {
  SEZIONI_CAMPAGNA_GOOGLE,
  elementiDi,
  periodoDi,
  pianoCampagnaGoogle,
  pianoCampagnaSocial,
  pianoEmail,
  meseDiRiga,
  riassuntoCampagna,
} from "@/lib/piano-campagna";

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
  // LE CAMPAGNE (01/10/2026): Google a sezioni, Meta/LinkedIn ad annunci.
  // Le otto colonne restano, quelle che non servono si NASCONDONO: le
  // celle unite in Excel non si alzano da sole col testo lungo.
  const google = pianoCampagnaGoogle(p);
  const social = pianoCampagnaSocial(p);
  // L'EMAIL MARKETING (01/10/2026): Mese, Argomento, Testo, OK, Note
  const email = pianoEmail(p);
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
    : google || social
      ? "Piano della campagna"
      : `Piano di ${etichettaMese(p.mese)}`;
  if (email) {
    f.getColumn(1).width = 16;
    f.getColumn(3).width = 80;
    for (const n of [4, 5, 6]) f.getColumn(n).hidden = true;
  } else if (google) {
    f.getColumn(1).width = 20;
    f.getColumn(2).width = 80;
    for (const n of [3, 4, 5, 6]) f.getColumn(n).hidden = true;
  } else if (social) {
    f.getColumn(3).width = 70;
    f.getColumn(6).hidden = true;
  }
  titolo.font = { size: 14, bold: true };

  f.mergeCells("A2:H2");
  f.getCell("A2").value = p.clienteNome;
  f.getCell("A2").font = { size: 11, color: { argb: "FF475569" } };

  f.mergeCells("A3:H3");
  f.getCell("A3").value =
    "Le chiediamo cortesemente di farci avere una risposta entro 5 giorni lavorativi. " +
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
    "Le celle gialle sono le uniche compilabili.";
  f.getCell("A4").font = { size: 10 };
  f.getCell("A4").alignment = { wrapText: true, vertical: "top" };
  f.getCell("A4").fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: GRIGIO },
  };
  f.getRow(4).height = 46;

  // ── LE IMPOSTAZIONI DELLA CAMPAGNA (01/10/2026) ───────────────────────
  let RIGA_TESTA = 6;
  const impostazioni = riassuntoCampagna(p.campagna, (iso) =>
    new Date(iso).toLocaleDateString("it-IT"),
  );
  if (impostazioni.length > 0) {
    let i = 6;
    f.getCell(`A${i}`).value = "IMPOSTAZIONI DELLA CAMPAGNA";
    f.getCell(`A${i}`).font = { bold: true, size: 10 };
    for (const v of impostazioni) {
      i += 1;
      f.getCell(`A${i}`).value = v.etichetta;
      f.getCell(`A${i}`).font = { size: 10, color: { argb: "FF475569" } };
      // il valore nella colonna larga che si vede (B per Google, C per gli altri)
      const col = google ? "B" : "C";
      f.getCell(`${col}${i}`).value = v.valore;
      f.getCell(`${col}${i}`).font = { size: 10 };
      f.getCell(`${col}${i}`).alignment = { wrapText: true, vertical: "top" };
    }
    RIGA_TESTA = i + 2;
  }

  // ── INTESTAZIONE DELLA TABELLA ────────────────────────────────────────
  const teste = email
    ? ["Mese", "Argomento", "Testo", "", "", "", "OK", "Note del cliente"]
    : google
    ? ["Sezione", "Elementi", "", "", "", "", "OK", "Note del cliente"]
    : [
        social ? "Periodo" : "Giorno",
        social ? "Obiettivo" : "Argomento",
        blog ? "Articolo" : social ? "Testo" : "Contenuto",
        "Materiale",
        social ? "Canali" : "Tipo",
        blog ? "Link articolo" : social ? "" : "Canali",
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
  const ordine = (nome?: string) =>
    SEZIONI_CAMPAGNA_GOOGLE.findIndex((x) => x.nome === nome) + 1 || 99;
  const righe = google
    ? [...p.righe].sort((a, b) => ordine(a.argomento) - ordine(b.argomento))
    : p.righe;
  for (const riga of righe) {
    r += 1;
    const materiale =
      riga.nomeMedia ?? (riga.linkMedia ? "collegato" : "—");
    const fila = f.getRow(r);
    fila.values = email
      ? [
          meseDiRiga(riga.data),
          riga.argomento ?? "—",
          riga.contenuto ?? "—",
          "",
          "",
          "",
          riga.approvataDalCliente ? "SI" : "",
          riga.noteCliente ?? "",
        ]
      : google
      ? [
          riga.argomento ?? "—",
          elementiDi(riga.contenuto).join("\n") || "—",
          "",
          "",
          "",
          "",
          riga.approvataDalCliente ? "SI" : "",
          riga.noteCliente ?? "",
        ]
      : [
          social ? periodoDi(riga.data, riga.dataFine) : giornoDi(riga.data),
          riga.argomento ?? "—",
          contenutoInChiaro(riga) || "—",
          riga.linkMedia ? `${materiale}\n${riga.linkMedia}` : materiale,
          blog
            ? "Blog"
            : social
              ? canaliInOrdine(riga).join(", ") || "—"
              : (riga.tipologia ?? "—"),
          blog
            ? (riga.url ?? "—")
            : social
              ? ""
              : canaliInOrdine(riga).join(", ") || "—",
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
    // la sezione della campagna Google in grassetto
    if (google) fila.getCell(1).font = { size: 10, bold: true };
    // l'articolo del blog: titolo in grassetto, sottotitoli in grassetto
    // un po' più piccoli, poi il testo (01/10/2026)
    const blocchi = blog ? blocchiArticolo(riga.contenuto) : [];
    if (blocchi.length > 0) {
      fila.getCell(3).value = {
        richText: blocchi.map((b, i) => ({
          text: `${i > 0 ? "\n\n" : ""}${b.testo}`,
          font:
            b.tipo === "titolo"
              ? { size: 12, bold: true }
              : b.tipo === "sottotitolo"
                ? { size: 11, bold: true }
                : { size: 10 },
        })),
      };
    }
    // UN TESTO PER CANALE (01/10/2026): il nome del canale in grassetto
    // sopra al suo testo, tutti nella stessa cella
    const perCanale = !blog && !google && !email ? testiPerCanale(riga) : null;
    if (perCanale) {
      fila.getCell(3).value = {
        richText: perCanale.flatMap(({ canale, testo }, i) => [
          {
            text: `${i > 0 ? "\n\n" : ""}${canale}\n`,
            font: { size: 10, bold: true },
          },
          { text: testo.trim() || "—", font: { size: 10 } },
        ]),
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
    google || social
      ? "Scrivendo SI qui sopra si approva tutto il piano e la campagna può partire."
      : email
        ? "Scrivendo SI qui sopra si approvano tutte le righe del piano e le lavorazioni possono partire."
        : `Scrivendo SI qui sopra si approvano tutte le righe del piano e le lavorazioni di ${etichettaMese(p.mese)} possono partire.`;
  f.getCell(`A${spiega}`).font = { size: 9, color: { argb: "FF475569" } };

  const oss = base + 3;
  f.getCell(`A${oss}`).value = "Osservazioni generali";
  f.getCell(`A${oss}`).font = { size: 10, bold: true };
  f.mergeCells(`B${oss}:H${oss}`);
  apri(f.getCell(`B${oss}`));
  f.getCell(`B${oss}`).value = p.noteCliente ?? "";
  // riquadro libero: alto abbastanza per scriverci qualche riga
  f.getRow(oss).height = 60;

  // niente Data e Firma (01/10/2026, decisione dell'utente): come nel
  // modulo online, basta la risposta
  const piede = oss + 2;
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
