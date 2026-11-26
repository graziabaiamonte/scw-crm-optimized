// LA COPIA DEL BROWSER COMPRESSA (26/11/2026).
//
// Il CRM tiene nel browser una copia di tutti i dati (localStorage), e
// Chrome ne accetta circa 5 milioni di caratteri per sito. Il 26/11 i dati
// erano diventati circa 7 milioni: il browser rifiutava di salvare e usciva
// la fascia rossa «Questo browser non permette di salvare i dati».
// Qui la copia si comprime (deflate) prima di scriverla e si decomprime
// quando si legge: diventa 5-10 volte più piccola. Il database non cambia.
//
// Come si scrive: i byte compressi sono impacchettati 15 bit per carattere
// (codici da 32 a 32799: niente caratteri di controllo bassi, niente metà
// di coppie surrogate, che alcuni browser rovinano salvando).
// Un testo compresso comincia col SEGNO e la lunghezza in byte:
//   "\u0001z1:" + byte + ":" + caratteri
// Tutto quello che non comincia col SEGNO è un testo in chiaro, come prima:
// le copie vecchie si leggono senza far niente.
import { deflateRaw, inflateRaw } from "pako";

export const SEGNO = "\u0001z1:";
/** Sotto questa lunghezza non vale la pena: si scrive in chiaro. */
export const SOGLIA_COMPRESSIONE = 2048;

export function eCompresso(testo: string | null | undefined): boolean {
  return !!testo && testo.startsWith(SEGNO);
}

function byteInTesto(b: Uint8Array): string {
  const codici = new Array<number>(Math.ceil((b.length * 8) / 15));
  let acc = 0;
  let bit = 0;
  let j = 0;
  for (let i = 0; i < b.length; i++) {
    acc = (acc << 8) | b[i];
    bit += 8;
    if (bit >= 15) {
      bit -= 15;
      codici[j++] = ((acc >>> bit) & 0x7fff) + 32;
      acc &= (1 << bit) - 1;
    }
  }
  if (bit > 0) codici[j++] = ((acc << (15 - bit)) & 0x7fff) + 32;
  codici.length = j;
  // a pezzi: String.fromCharCode con troppi argomenti fa saltare la pila
  let out = "";
  for (let k = 0; k < codici.length; k += 8192) {
    out += String.fromCharCode.apply(null, codici.slice(k, k + 8192));
  }
  return out;
}

function testoInByte(t: string, inizio: number, quanti: number): Uint8Array {
  const b = new Uint8Array(quanti);
  let acc = 0;
  let bit = 0;
  let j = 0;
  for (let i = inizio; i < t.length && j < quanti; i++) {
    acc = (acc << 15) | (t.charCodeAt(i) - 32);
    bit += 15;
    while (bit >= 8 && j < quanti) {
      bit -= 8;
      b[j++] = (acc >>> bit) & 0xff;
      acc &= (1 << bit) - 1;
    }
  }
  if (j !== quanti) throw new Error("copia compressa monca");
  return b;
}

/** Il testo da scrivere nel browser: compresso se conviene, se no com'è. */
export function comprimi(testo: string): string {
  if (testo.length < SOGLIA_COMPRESSIONE) return testo;
  const byte = deflateRaw(testo, { level: 3 });
  const compresso = SEGNO + byte.length + ":" + byteInTesto(byte);
  return compresso.length < testo.length ? compresso : testo;
}

/** Il testo vero da un valore letto dal browser (compresso o in chiaro). */
export function decomprimi(valore: string): string {
  if (!valore.startsWith(SEGNO)) return valore;
  const fine = valore.indexOf(":", SEGNO.length);
  const quanti = Number(valore.slice(SEGNO.length, fine));
  if (fine < 0 || !Number.isFinite(quanti)) throw new Error("copia compressa illeggibile");
  return inflateRaw(testoInByte(valore, fine + 1, quanti), { to: "string" });
}
