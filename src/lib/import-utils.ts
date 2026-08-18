"use client";

// Utility per l'import in blocco di anagrafiche (CSV / incolla / Excel).
// Nessuna dipendenza per CSV e incolla; SheetJS solo per i file Excel.

// Campi CRM su cui si può mappare una colonna del file.
export type CampoImport =
  | "azienda"
  | "nome"
  | "telefono"
  | "email"
  | "settore"
  | "indirizzo"
  | "note";

export const CAMPI_IMPORT: { key: CampoImport; label: string }[] = [
  { key: "azienda", label: "Azienda" },
  { key: "nome", label: "Referente" },
  { key: "telefono", label: "Telefono" },
  { key: "email", label: "Email" },
  { key: "settore", label: "Settore" },
  { key: "indirizzo", label: "Indirizzo" },
  { key: "note", label: "Note" },
];

// Sinonimi (IT/EN) per indovinare la mappatura dalle intestazioni.
const SINONIMI: Record<CampoImport, string[]> = {
  azienda: ["azienda", "ragione sociale", "ditta", "societa", "società", "company", "cliente", "nominativo", "denominazione"],
  nome: ["nome", "referente", "contatto", "persona", "name", "cognome"],
  telefono: ["telefono", "tel", "cellulare", "phone", "mobile", "cell", "recapito"],
  email: ["email", "mail", "e-mail", "posta", "pec"],
  settore: ["settore", "categoria", "attivita", "attività", "industry", "merceologia"],
  indirizzo: ["indirizzo", "via", "address", "sede", "citta", "città", "comune", "localita", "località"],
  note: ["note", "annotazioni", "notes", "descrizione", "commenti"],
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // rimuove gli accenti
    .trim();

// Rileva il separatore più probabile guardando la prima riga.
function rilevaSeparatore(riga: string): string {
  const candidati = [";", "\t", ",", "|"];
  let best = ",";
  let max = -1;
  for (const sep of candidati) {
    const n = riga.split(sep).length;
    if (n > max) {
      max = n;
      best = sep;
    }
  }
  return best;
}

// Parser CSV/TSV robusto: gestisce virgolette, separatori dentro le virgolette,
// e "" come virgoletta letterale. Restituisce una matrice di stringhe.
export function parseDelimited(testo: string): string[][] {
  const clean = testo.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!clean) return [];
  const primaRiga = clean.split("\n")[0];
  const sep = rilevaSeparatore(primaRiga);

  const righe: string[][] = [];
  let campo = "";
  let riga: string[] = [];
  let inQuote = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuote) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          campo += '"';
          i++;
        } else {
          inQuote = false;
        }
      } else {
        campo += ch;
      }
    } else if (ch === '"') {
      inQuote = true;
    } else if (ch === sep) {
      riga.push(campo);
      campo = "";
    } else if (ch === "\n") {
      riga.push(campo);
      righe.push(riga);
      riga = [];
      campo = "";
    } else {
      campo += ch;
    }
  }
  riga.push(campo);
  righe.push(riga);

  // Ripulisce gli spazi e scarta le righe totalmente vuote.
  return righe
    .map((r) => r.map((c) => c.trim()))
    .filter((r) => r.some((c) => c !== ""));
}

// Legge un file Excel (.xlsx/.xls) come matrice di stringhe (prima scheda).
export async function readXlsx(file: File): Promise<string[][]> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    blankrows: false,
    defval: "",
  });
  return rows
    .map((r) => (r as unknown[]).map((c) => String(c ?? "").trim()))
    .filter((r) => r.some((c) => c !== ""));
}

// Estrae il testo da un PDF ricostruendo le righe dalle posizioni (best-effort).
// Ottimo per elenchi di nominativi; per tabelle a più colonne il risultato può
// richiedere una sistemata manuale della mappatura.
export async function readPdf(file: File): Promise<string[][]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerPort = new Worker(
    new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
    { type: "module" },
  );
  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: buf }).promise;
  const righe: string[][] = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    // Raggruppa i frammenti di testo per riga (coordinata y), ordinati per x.
    const perY = new Map<number, { x: number; s: string }[]>();
    for (const it of content.items as { str?: string; transform?: number[] }[]) {
      if (typeof it.str !== "string" || it.str.trim() === "" || !it.transform)
        continue;
      const y = Math.round(it.transform[5]);
      const x = it.transform[4];
      if (!perY.has(y)) perY.set(y, []);
      perY.get(y)!.push({ x, s: it.str });
    }
    // y decrescente = dall'alto verso il basso.
    [...perY.keys()]
      .sort((a, b) => b - a)
      .forEach((y) => {
        const celle = perY
          .get(y)!
          .sort((a, b) => a.x - b.x)
          .map((c) => c.s.trim())
          .filter((s) => s !== "");
        if (celle.length) righe.push(celle);
      });
  }
  return righe;
}

// Indovina, per ogni campo CRM, l'indice di colonna che gli somiglia di più.
export function guessMapping(headers: string[]): Partial<Record<CampoImport, number>> {
  const out: Partial<Record<CampoImport, number>> = {};
  const usati = new Set<number>();
  const h = headers.map(norm);

  (Object.keys(SINONIMI) as CampoImport[]).forEach((campo) => {
    // 1° giro: match esatto; 2° giro: match parziale (include).
    let idx = h.findIndex(
      (x, i) => !usati.has(i) && SINONIMI[campo].some((s) => x === s),
    );
    if (idx === -1) {
      idx = h.findIndex(
        (x, i) => !usati.has(i) && SINONIMI[campo].some((s) => x.includes(s)),
      );
    }
    if (idx !== -1) {
      out[campo] = idx;
      usati.add(idx);
    }
  });
  return out;
}
