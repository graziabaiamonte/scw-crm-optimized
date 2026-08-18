// COMPILAZIONE DEL CONTRATTO — gira solo sul server.
//
// I due modelli su SharePoint sono documenti Word finiti: NON si tocca
// niente, tranne i tre punti scritti a colori, che sono lì apposta come
// segnaposto. Regola dettata dall'utente:
//
//   ROSSO  (FF0000) → "OFFERTA del <data invio preventivo>  n. <numero>"
//   BLU    (0070C0) → la data del giorno in cui si crea l'offerta
//   VERDE  (00B050) → i mesi di durata del contratto
//
// e in tutti e tre i casi il testo diventa NERO, così nel contratto finito
// non resta traccia dei colori dei segnaposto.
//
// Nota su come è fatto un .docx: è uno zip che dentro ha word/document.xml.
// Word spezza una frase colorata in tanti "run" separati (un pezzo per ogni
// correzione fatta a mano negli anni): per questo non si può sostituire un
// run alla volta, ma si prende ogni gruppo di run consecutivi dello stesso
// colore, si scrive il testo nuovo nel primo e si svuotano gli altri.
import JSZip from "jszip";

export const COLORE = {
  rosso: "FF0000",
  blu: "0070C0",
  verde: "00B050",
} as const;

export type DatiContratto = {
  /** data in cui il preventivo è stato mandato al cliente */
  dataInvio: Date;
  /** numero progressivo del preventivo nel CRM */
  numeroPreventivo: number;
  /** data in cui si crea questo contratto */
  dataOfferta: Date;
  /** durata del contratto in mesi */
  mesi: number;
};

const gg = (d: Date) =>
  d.toLocaleDateString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

/** Il testo che va al posto di ciascun colore. */
export function testiDa(d: DatiContratto): Record<string, string> {
  return {
    [COLORE.rosso]: `OFFERTA del ${gg(d.dataInvio)}  n. ${d.numeroPreventivo}`,
    [COLORE.blu]: gg(d.dataOfferta),
    [COLORE.verde]: String(d.mesi),
  };
}

/** Un run del documento, con dove comincia e dove finisce nel testo XML. */
type Run = { inizio: number; fine: number; xml: string; colore?: string };

function leggiRun(xml: string): Run[] {
  const run: Run[] = [];
  const re = /<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const colore = /<w:color[^>]*w:val="([0-9A-Fa-f]{6})"/.exec(m[0])?.[1];
    run.push({
      inizio: m.index,
      fine: m.index + m[0].length,
      xml: m[0],
      colore: colore?.toUpperCase(),
    });
  }
  return run;
}

/** Mette il testo dentro un run, lasciando intatta la sua formattazione. */
function conTesto(xmlRun: string, testo: string): string {
  const protetto = testo
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  // il colore diventa nero (il segnaposto non deve restare colorato)
  let out = xmlRun.replace(
    /<w:color[^>]*\/>/g,
    '<w:color w:val="000000"/>',
  );
  // via tutti i pezzi di testo esistenti, poi se ne mette uno solo
  out = out.replace(/<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>/g, "");
  const chiusuraProps = out.indexOf("</w:rPr>");
  const punto = chiusuraProps >= 0 ? chiusuraProps + "</w:rPr>".length : out.indexOf(">") + 1;
  return (
    out.slice(0, punto) +
    (testo ? `<w:t xml:space="preserve">${protetto}</w:t>` : "") +
    out.slice(punto)
  );
}

/**
 * Riscrive il documento sostituendo i gruppi colorati.
 * Torna anche quante sostituzioni ha fatto per colore: serve a capire se il
 * modello è cambiato (se un colore sparisce, il contratto esce incompleto).
 */
export function compilaDocumentoXml(
  xml: string,
  testi: Record<string, string>,
): { xml: string; sostituzioni: Record<string, number> } {
  const run = leggiRun(xml);
  const conteggio: Record<string, number> = {};
  // si lavora dalla fine verso l'inizio: così gli indici restano validi
  const gruppi: { da: number; a: number; colore: string }[] = [];
  let i = 0;
  while (i < run.length) {
    const c = run[i].colore;
    if (!c || !testi[c]) {
      i++;
      continue;
    }
    let j = i;
    // run consecutivi dello stesso colore = un unico segnaposto
    while (j + 1 < run.length && run[j + 1].colore === c) j++;
    gruppi.push({ da: i, a: j, colore: c });
    i = j + 1;
  }

  let out = xml;
  for (const g of [...gruppi].reverse()) {
    const testo = testi[g.colore];
    conteggio[g.colore] = (conteggio[g.colore] ?? 0) + 1;
    // dal primo all'ultimo run del gruppo: il primo prende il testo nuovo,
    // gli altri restano vuoti ma neri
    let pezzo = "";
    for (let k = g.da; k <= g.a; k++) {
      pezzo += conTesto(run[k].xml, k === g.da ? testo : "");
    }
    out = out.slice(0, run[g.da].inizio) + pezzo + out.slice(run[g.a].fine);
  }
  return { xml: out, sostituzioni: conteggio };
}

/** Prende il modello .docx e ne restituisce una copia compilata. */
export async function compilaContratto(
  modello: ArrayBuffer | Uint8Array,
  dati: DatiContratto,
): Promise<{ file: Uint8Array; sostituzioni: Record<string, number> }> {
  const zip = await JSZip.loadAsync(modello);
  const testi = testiDa(dati);
  const sostituzioni: Record<string, number> = {};

  // il testo sta in document.xml; intestazioni e piè di pagina hanno file
  // loro, e anche lì possono esserci segnaposto colorati
  const daGuardare = Object.keys(zip.files).filter((n) =>
    /^word\/(document|header\d*|footer\d*)\.xml$/.test(n),
  );
  for (const nome of daGuardare) {
    const xml = await zip.file(nome)!.async("string");
    const r = compilaDocumentoXml(xml, testi);
    if (Object.keys(r.sostituzioni).length === 0) continue;
    zip.file(nome, r.xml);
    for (const [c, n] of Object.entries(r.sostituzioni))
      sostituzioni[c] = (sostituzioni[c] ?? 0) + n;
  }

  return {
    // compresso come fa Word: senza, il file triplicherebbe di peso
    file: await zip.generateAsync({
      type: "uint8array",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    }),
    sostituzioni,
  };
}
