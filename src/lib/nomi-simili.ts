// Logica pura, senza React: la usano le schermate (aziende-simili.ts) e il
// server, quando cerca le cartelle dei clienti su SharePoint (13/10/2026).
// 🔎 L'AZIENDA ESISTE GIÀ? (13/10/2026, richiesta dell'utente dopo il caso
// Canobbio: «Canobbio» e poi «CANOBBIO TEXTILE ENGINEERING S.R.L.», due
// aziende e due cartelle su SharePoint, coi file metà in una e metà
// nell'altra). Quando si crea un'azienda il CRM cerca quelle che le
// somigliano e lo dice PRIMA di crearla. È un avviso, non un blocco: due
// nomi simili possono essere due aziende diverse davvero.
//
// Il nome si confronta «pulito»: senza maiuscole, accenti, punteggiatura e
// forme societarie (S.R.L., SPA, SNC…). Somiglia quando:
//  · stessa P.IVA                                   → è la stessa
//  · stesso nome, anche con spazi diversi           → «delama» / «De Lama Spa»
//  · un nome sta tutto dentro l'altro               → «Canobbio» / «Canobbio Textile Engineering»
//  · stessa parola principale, o quasi (refusi)     → «Canobio» / «Canobbio»
//    (le parole generiche — Comune, Studio, Hotel… — non contano: se no
//    tutti i Comuni sarebbero simili tra loro)
//  · stesso dominio dell'email aziendale (non gmail, libero…) o stesso telefono
// Provato il 13/10/2026 sulle 105 aziende vere: una sola coppia segnalata,
// ed era un doppione vero (delama / De Lama Spa).
import type { Contatto } from "@/lib/contatti-store";

const PAROLE_VUOTE = new Set(
  (
    "srl srls spa snc sas sapa sc scarl scrl soc societa cooperativa coop " +
    "ditta impresa individuale di e ed del della dei delle the and group " +
    "gruppo italia italy sede"
  ).split(" "),
);

const PAROLE_GENERICHE = new Set(
  (
    "comune provincia regione studio hotel albergo ristorante pizzeria bar " +
    "caffe farmacia azienda agricola cantina cantine agriturismo autofficina " +
    "officina carrozzeria parrocchia associazione asd fondazione istituto " +
    "scuola centro"
  ).split(" "),
);

const CASELLE_COMUNI = new Set([
  "gmail.com", "libero.it", "hotmail.it", "hotmail.com", "yahoo.it",
  "yahoo.com", "outlook.it", "outlook.com", "virgilio.it", "alice.it",
  "tiscali.it", "icloud.com", "pec.it", "legalmail.it", "live.it", "tin.it",
  "fastwebnet.it", "email.it", "aruba.it",
]);

/** Le parole che contano di un nome d'azienda. */
export function parole(s: string | undefined): string[] {
  return (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(
      /\bs\.?\s?r\.?\s?l\.?s?\b|\bs\.?\s?p\.?\s?a\.?\b|\bs\.?\s?n\.?\s?c\.?\b|\bs\.?\s?a\.?\s?s\.?\b/g,
      " ",
    )
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((w) => w && !PAROLE_VUOTE.has(w));
}

/** Quante modifiche servono per passare da una parola all'altra. */
function distanza(x: string, y: string): number {
  let riga = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const nuova = [i];
    for (let j = 1; j <= y.length; j++)
      nuova[j] = Math.min(
        riga[j] + 1,
        nuova[j - 1] + 1,
        riga[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1),
      );
    riga = nuova;
  }
  return riga[y.length];
}

export const somiglianza = (x: string, y: string) => {
  const L = Math.max(x.length, y.length);
  return L ? 1 - distanza(x, y) / L : 0;
};

const soloCifre = (s?: string) => (s ?? "").replace(/\D/g, "");

const dominio = (email?: string) => {
  const m = (email ?? "").toLowerCase().match(/@([^\s>;,]+)/);
  return m && !CASELLE_COMUNI.has(m[1]) ? m[1] : null;
};

const telefono = (t?: string) => {
  const d = soloCifre(t).replace(/^0039|^39(?=3)/, "");
  return d.length >= 8 ? d : null;
};

export type DatiNuovaAzienda = {
  nome: string;
  partitaIva?: string;
  email?: string;
  telefono?: string;
};

export type AziendaSimile = { azienda: Contatto; perche: string; forza: number };

/** Perché due aziende si somigliano (null = non si somigliano). */
function perche(
  nuova: DatiNuovaAzienda,
  c: Contatto,
): { perche: string; forza: number } | null {
  const piva = soloCifre(nuova.partitaIva);
  if (piva.length >= 8 && piva === soloCifre(c.partitaIva))
    return { perche: "stessa P.IVA", forza: 5 };
  const A = parole(nuova.nome);
  const B = parole(c.azienda || c.nome);
  if (A.length && B.length) {
    if (A.join("") === B.join(""))
      return { perche: "stesso nome", forza: 4 };
    const [corto, lungo] = A.length <= B.length ? [A, B] : [B, A];
    if (corto.join("").length >= 4 && corto.every((w) => lungo.includes(w)))
      return { perche: "un nome è dentro l'altro", forza: 3 };
    const pa = A.find((w) => !PAROLE_GENERICHE.has(w));
    const pb = B.find((w) => !PAROLE_GENERICHE.has(w));
    if (pa && pb && pa.length >= 4 && pa === pb)
      return { perche: "stessa parola principale", forza: 2 };
    if (pa && pb && pa.length >= 5 && pb.length >= 5 && somiglianza(pa, pb) >= 0.8)
      return { perche: "nome quasi uguale", forza: 2 };
  }
  const dn = dominio(nuova.email);
  if (dn && dn === dominio(c.email))
    return { perche: "stesso indirizzo email aziendale", forza: 1 };
  const tn = telefono(nuova.telefono);
  if (tn && tn === telefono(c.telefono))
    return { perche: "stesso telefono", forza: 1 };
  return null;
}

/** Le aziende già nel CRM che somigliano a quella che si sta creando,
 *  le più simili prima (al massimo `quante`). */
export function aziendeSimili(
  nuova: DatiNuovaAzienda,
  tutte: Contatto[],
  quante = 3,
): AziendaSimile[] {
  if (parole(nuova.nome).join("").length < 3 && !nuova.partitaIva && !nuova.email && !nuova.telefono)
    return [];
  const out: AziendaSimile[] = [];
  for (const c of tutte) {
    const p = perche(nuova, c);
    if (p) out.push({ azienda: c, ...p });
  }
  return out.sort((a, b) => b.forza - a.forza).slice(0, quante);
}


/** Le CARTELLE (solo nomi) che somigliano a un nome d'azienda: per non
 *  crearne una nuova su SharePoint se ce n'è già una simile (13/10/2026). */
export function nomiSimili(nome: string, candidati: string[], quante = 3): string[] {
  const finta = (n: string) => ({ id: n, nome: n, azienda: n }) as unknown as Contatto;
  return aziendeSimili({ nome }, candidati.map(finta), quante)
    .filter((s) => s.forza >= 2)
    .map((s) => s.azienda.id);
}
