// 🔒 LA PRIVACY NEL PREVENTIVO (20/10/2026, decisa passo passo con
// l'utente). I tool di PrivacyLab si vendono SOLO sopra una licenza base,
// e la licenza ha una TAGLIA che dipende dai dipendenti del cliente:
//   ONE <6 · SMALL/EDU 6-15 (e sempre scuole e no profit) · MEDIUM 16-99 ·
//   LARGE 100-249 · ENTERPRISE 250+ · PREMIUM tutto incluso.
// La taglia è DEL CLIENTE: si fissa la prima volta che compra la licenza
// e da lì i tool si propongono sempre in quella taglia.
// Qui: i codici del catalogo (blocco 100), le domande da fare al cliente e
// le proposte che nascono dalle risposte. Nessun preventivo già fatto si
// tocca: le regole valgono per i codici nuovi.

// ── LE TAGLIE ───────────────────────────────────────────────────────────
export type Taglia = "ONE" | "SMA" | "MED" | "LAR" | "ENT" | "PRE";
export const NOME_TAGLIA: Record<Taglia, string> = {
  ONE: "ONE",
  SMA: "SMALL / EDU",
  MED: "MEDIUM",
  LAR: "LARGE",
  ENT: "ENTERPRISE",
  PRE: "PREMIUM",
};

export type Fascia = "meno6" | "6-15" | "16-99" | "100-249" | "250+";
export const FASCE: { id: Fascia; nome: string; taglia: Taglia }[] = [
  { id: "meno6", nome: "meno di 6", taglia: "ONE" },
  { id: "6-15", nome: "6–15", taglia: "SMA" },
  { id: "16-99", nome: "16–99", taglia: "MED" },
  { id: "100-249", nome: "100–249", taglia: "LAR" },
  { id: "250+", nome: "250 e oltre", taglia: "ENT" },
];

export type TipoEnte = "azienda" | "pubblico" | "scuola" | "noprofit";

// ── I CODICI (blocco 100) ───────────────────────────────────────────────
const T5: Exclude<Taglia, "PRE">[] = ["ONE", "SMA", "MED", "LAR", "ENT"];
export const codiceLicenza = (t: Taglia) => `SWPCYGDPR${t}`;
export const codiceLingua = (t: Taglia) => `SWPCYLNG${t === "PRE" ? "ENT" : t}`;
export const codiceLince = (t: Taglia) => `SWPCYLINC${t === "PRE" ? "ENT" : t}`;
export const codiceGorilla = (t: Taglia) => `SWPCYGOR${t === "PRE" ? "ENT" : t}`;
export const ELMO = { BAS: "SWPCYELMBAS", STD: "SWPCYELMSTD", ULT: "SWPCYELMULT" } as const;
export const REPOSITORY = "SWPCYREPO";
export const ELEARNING = "SWPCYELEARN";
export const VERIFICA_PICCOLA = "SWPCYVERPIC";
export const VERIFICA_GRANDE = "SWPCYVERGRA";
export const CHECKUP_360 = "SWANA360-1";
/** WallBreakers a fasce di dipendenti: fino a 99 · 100-249 · 250+ */
export const codiceWhistle = (t: Taglia) =>
  t === "LAR" ? "SWPCYWHI249" : t === "ENT" || t === "PRE" ? "SWPCYWHI250" : "SWPCYWHI099";
/** I servizi di sicurezza informatica (nostri: non vogliono la licenza). */
export const SICUREZZA = ["SWIIS1", "SWIDPR", "SWGWS1"];

/** Tutti i codici della famiglia nuova (le licenze e i tool). */
export const CODICI_LICENZA = [...T5, "PRE" as const].map((t) => codiceLicenza(t));
export const CODICI_TOOL = [
  ...T5.flatMap((t) => [codiceLingua(t), codiceLince(t), codiceGorilla(t)]),
  ELMO.BAS, ELMO.STD, ELMO.ULT,
  "SWPCYWHI099", "SWPCYWHI249", "SWPCYWHI250",
  REPOSITORY, ELEARNING, VERIFICA_PICCOLA, VERIFICA_GRANDE,
];

/** La taglia di una licenza, anche dei codici di prima (per i clienti che
 *  l'hanno già comprata: VERS1 = ONE, VERS2 = SMALL, MED = MEDIUM). */
export function tagliaDaCodice(codice: string): Taglia | undefined {
  const m = /^SWPCYGDPR(ONE|SMA|MED|LAR|ENT|PRE)$/.exec(codice);
  if (m) return m[1] as Taglia;
  if (codice === "SWPCYVERS1") return "ONE";
  if (codice === "SWPCYVERS2") return "SMA";
  if (codice === "SWPCYMED" || codice === "SWPCYMEDLINC") return "MED";
  return undefined;
}
export const eLicenza = (codice: string) => tagliaDaCodice(codice) !== undefined;
/** Un tool PrivacyLab della famiglia nuova: vuole la licenza. */
export const eTool = (codice: string) => CODICI_TOOL.includes(codice);

/** Un prodotto che lavora su un sito (categoria Sito web / E-commerce):
 *  anche hosting, modifiche, gestione, blog, inserimento prodotti. */
export const eSito = (categoria?: string) =>
  !!categoria && /^(sito web|ecommerce|e-commerce)/i.test(categoria.trim());
/** UN SITO NUOVO fatto da noi (20/10/2026): Sito Vetrina, Sito Custom,
 *  E-commerce, Landing page. Solo questi portano Elmo d'ufficio; gli altri
 *  lavori su un sito che c'è già fanno chiedere se il banner è a norma. */
export const eSitoNuovo = (codice: string) => /^(SWSIT|SWECO|SWLANP)/.test(codice);
/** L'obiettivo «Restyling sito e immagine»: il sito c'è già. */
export const ID_RESTYLING = "restyling";

// ── LA TAGLIA DEL CLIENTE ───────────────────────────────────────────────
type PreventivoPerTaglia = {
  id: string;
  contattoId?: string;
  righe: { codice: string }[];
  accettatoAt?: string;
  data?: string;
};
/** La licenza del cliente: dall'ultimo preventivo ACCETTATO che ne ha
 *  una (escluso quello che si sta scrivendo). */
export function licenzaDelCliente<P extends PreventivoPerTaglia>(
  aziendaId: string | undefined,
  preventivi: P[],
  accettato: (p: P) => boolean,
  tranneId?: string,
): { taglia: Taglia; quando?: string; preventivoId: string } | undefined {
  if (!aziendaId) return undefined;
  const conLicenza = preventivi
    .filter((p) => p.contattoId === aziendaId && p.id !== tranneId && accettato(p))
    .map((p) => {
      const t = p.righe.map((r) => tagliaDaCodice(r.codice)).find(Boolean);
      return t ? { taglia: t, quando: p.accettatoAt ?? p.data, preventivoId: p.id } : undefined;
    })
    .filter((x): x is { taglia: Taglia; quando: string | undefined; preventivoId: string } => !!x)
    .sort((a, b) => (b.quando ?? "").localeCompare(a.quando ?? ""));
  return conLicenza[0];
}

// ── LE RISPOSTE (salvate nel preventivo, dentro gli obiettivi) ──────────
export type Lingua = "inglese" | "francese" | "spagnolo" | "tedesco" | "rumeno";
export const LINGUE: Lingua[] = ["inglese", "francese", "spagnolo", "tedesco", "rumeno"];

export type RispostePrivacy = {
  /** il riquadro privacy è stato aperto apposta (obiettivo privacy) */
  attivo?: boolean;
  dipendenti?: Fascia;
  /** i dipendenti sono cambiati rispetto alla licenza del cliente */
  cambiaTaglia?: boolean;
  ente?: TipoEnte;
  // A · in regola
  verifiche?: "no" | "6" | "3" | "2";
  checkup?: "si" | "no";
  // B · sito a norma
  sito?: "si" | "no";
  banner?: "si" | "no" | "nonso";
  bannerQuale?: string;
  visite?: "300" | "600" | "oltre" | "nonso";
  sitoLingue?: "si" | "no";
  // C · fornitori
  fornitori?: "si" | "no";
  // D · data breach
  breach?: "si" | "no" | "nonso";
  breachCome?: string;
  // E · formazione
  formati?: "si" | "no";
  formatiQuanti?: number;
  formatiCome?: string;
  // F · whistleblowing
  oltre50?: "si" | "no";
  modello231?: "si" | "no";
  // G · lingue
  documentiLingue?: "si" | "no";
  lingue?: Lingua[];
  // H · archivio
  archivio?: "si" | "no";
  // I · sicurezza
  sicurezza?: "si" | "no" | "parte";
};

export type Livello = "obbligatorio" | "consigliato" | "valutare";
export type PropostaPrivacy = {
  codice: string;
  quantita: number;
  livello: Livello;
  /** perché si propone (la lettera dell'obiettivo e due parole) */
  motivo: string;
  /** nota di approfondimento: promemoria interno, non va al cliente */
  nota?: string;
};

export type EsitoPrivacy = {
  /** la taglia con cui si propone (undefined = mancano i dipendenti) */
  taglia?: Taglia;
  /** da dove viene la taglia */
  tagliaDa?: "cliente" | "dipendenti" | "ente";
  /** la licenza del cliente, se ne ha già una */
  licenzaCliente?: Taglia;
  proposte: PropostaPrivacy[];
  /** quel che manca per salvare */
  blocchi: string[];
  /** cose da controllare, senza bloccare (es. un tool in un'altra taglia) */
  avvisi: string[];
};

/**
 * DALLE RISPOSTE ALLE PROPOSTE. `codici` = le voci già nel preventivo,
 * `conSito` = c'è un sito nuovo nostro (Elmo d'ufficio),
 * `conSitoEsistente` = si lavora su un sito che c'è già (restyling,
 * modifiche, hosting…): si chiede se il banner è a norma.
 */
export function propostePrivacy(
  r: RispostePrivacy,
  ctx: { codici: string[]; conSito: boolean; conSitoEsistente?: boolean; licenzaCliente?: Taglia },
): EsitoPrivacy {
  const inPreventivo = new Set(ctx.codici);
  // la taglia: dal cliente, a meno che i dipendenti siano cambiati; scuole
  // e no profit sempre SMALL/EDU; altrimenti dai dipendenti
  let taglia: Taglia | undefined;
  let tagliaDa: EsitoPrivacy["tagliaDa"];
  if (ctx.licenzaCliente && !r.cambiaTaglia) {
    taglia = ctx.licenzaCliente;
    tagliaDa = "cliente";
  } else if (r.ente === "scuola" || r.ente === "noprofit") {
    taglia = "SMA";
    tagliaDa = "ente";
  } else if (r.dipendenti) {
    taglia = FASCE.find((f) => f.id === r.dipendenti)?.taglia;
    tagliaDa = "dipendenti";
  }
  // una licenza già nel preventivo comanda lei (l'ha scelta chi lo scrive)
  const licenzaQui = ctx.codici.map(tagliaDaCodice).find(Boolean);
  if (licenzaQui) taglia = licenzaQui;

  const out: PropostaPrivacy[] = [];
  const proponi = (p: PropostaPrivacy) => {
    if (!out.some((x) => x.codice === p.codice)) out.push(p);
  };
  const premium = taglia === "PRE";
  const t = taglia ?? "ONE";

  // B · il sito: un sito nostro porta sempre Elmo; per uno che c'è già
  // decide il banner che hanno
  const elmoTaglia =
    r.visite === "600" ? ELMO.STD : r.visite === "oltre" ? ELMO.ULT : ELMO.BAS;
  if (ctx.conSito) {
    proponi({ codice: elmoTaglia, quantita: 1, livello: "consigliato", motivo: "B · il sito che vendiamo ha bisogno del cookie banner" });
  } else if ((r.attivo && r.sito === "si") || ctx.conSitoEsistente) {
    if (r.banner === "no")
      proponi({ codice: elmoTaglia, quantita: 1, livello: "consigliato", motivo: "B · il sito non ha un cookie banner a norma" });
    else if (r.banner === "si" || r.banner === "nonso")
      proponi({
        codice: elmoTaglia,
        quantita: 1,
        livello: "valutare",
        motivo: "B · banner da verificare",
        nota: r.banner === "si"
          ? `Hanno già un banner${r.bannerQuale ? ` (${r.bannerQuale})` : ""}: verificare se è davvero a norma GDPR.`
          : "Non sanno se il banner è a norma: verificarlo.",
      });
  }

  // le lingue: dei documenti (G) o del sito (B), una riga per lingua
  const lingue = (r.lingue ?? []).length;
  if (lingue > 0 && !premium && ((r.attivo && r.documentiLingue === "si") || r.sitoLingue === "si"))
    proponi({
      codice: codiceLingua(t),
      quantita: lingue,
      livello: "consigliato",
      motivo: `G · documenti in ${(r.lingue ?? []).join(", ")}`,
    });

  if (r.attivo) {
    // C · fornitori (facoltativo)
    if (r.fornitori === "si" && !premium)
      proponi({ codice: codiceLince(t), quantita: 1, livello: "consigliato", motivo: "C · verificare i fornitori esterni", nota: "Facoltativo, non è un obbligo." });
    // D · data breach
    if ((r.breach === "no" || r.breach === "nonso") && !premium)
      proponi({ codice: codiceGorilla(t), quantita: 1, livello: "consigliato", motivo: "D · nessuna procedura per il data breach" });
    else if (r.breach === "si" && !premium)
      proponi({
        codice: codiceGorilla(t),
        quantita: 1,
        livello: "valutare",
        motivo: "D · la procedura c'è già",
        nota: `Oggi la gestiscono${r.breachCome ? ` ${r.breachCome}` : " a mano"}: Gorilla la automatizza.`,
      });
    // E · formazione (per addetto)
    if (r.formati === "no" && !premium)
      proponi({ codice: ELEARNING, quantita: Math.max(1, r.formatiQuanti ?? 1), livello: "consigliato", motivo: "E · personale da formare" });
    else if (r.formati === "si" && !premium)
      proponi({
        codice: ELEARNING,
        quantita: Math.max(1, r.formatiQuanti ?? 1),
        livello: "valutare",
        motivo: "E · formazione già fatta",
        nota: r.formatiCome ? `Formazione fatta così: ${r.formatiCome}.` : "Verificare come e se hanno gli attestati.",
      });
    // F · whistleblowing: obbligatorio da 50 dipendenti, col 231 e negli enti pubblici
    const oltre50 =
      r.oltre50 === "si" || taglia === "LAR" || taglia === "ENT" ||
      (!!r.dipendenti && ["100-249", "250+"].includes(r.dipendenti));
    if (oltre50 || r.modello231 === "si" || r.ente === "pubblico")
      proponi({ codice: codiceWhistle(t), quantita: 1, livello: "obbligatorio", motivo: "F · whistleblowing obbligatorio per legge (D.Lgs. 24/2023)" });
    else if (r.oltre50 === "no" || r.modello231 === "no")
      proponi({ codice: codiceWhistle(t), quantita: 1, livello: "valutare", motivo: "F · non obbligatorio: solo se lo vogliono" });
    // A · verifiche in più durante l'anno (nostra consulenza)
    const quante = r.verifiche === "6" ? 1 : r.verifiche === "3" ? 3 : r.verifiche === "2" ? 5 : 0;
    if (quante > 0)
      proponi({
        codice: ["LAR", "ENT", "PRE"].includes(t) ? VERIFICA_GRANDE : VERIFICA_PICCOLA,
        quantita: quante,
        livello: "consigliato",
        motivo: `A · verifiche in più (ogni ${r.verifiche} mesi)`,
      });
    if (r.checkup === "no")
      proponi({ codice: CHECKUP_360, quantita: 1, livello: "valutare", motivo: "A · nessun controllo complessivo fatto", nota: "Servizio in loco: le domande di dettaglio si fanno sul posto." });
    // I · sicurezza informatica (servizi nostri, senza licenza)
    if (r.sicurezza === "no" || r.sicurezza === "parte")
      SICUREZZA.forEach((c) => proponi({ codice: c, quantita: 1, livello: "valutare", motivo: "I · dati e sistemi da proteggere" }));
  }

  // H · l'archivio: chiesto, oppure basta UN tool che produce documenti
  const conDocumenti = [...out.map((p) => p.codice), ...ctx.codici].some(
    (c) => /^SWPCY(LINC|GOR|WHI)/.test(c) || c === ELEARNING || c === VERIFICA_PICCOLA || c === VERIFICA_GRANDE,
  );
  const aMano = r.breach === "si" || r.formati === "si";
  if (!premium && ((r.attivo && r.archivio === "si") || conDocumenti || aMano))
    proponi({ codice: REPOSITORY, quantita: 1, livello: "valutare", motivo: "H · molti documenti da conservare" });

  // LA LICENZA: serve sotto ogni tool (o se si è scelto l'obiettivo
  // privacy) — a meno che il cliente l'abbia già
  const toolInGioco = [...out.map((p) => p.codice), ...ctx.codici].some(eTool);
  const licenzaGiaQui = !!licenzaQui;
  const serveLicenza = (toolInGioco || r.attivo) && !licenzaGiaQui && (!ctx.licenzaCliente || r.cambiaTaglia);
  if (serveLicenza && taglia)
    out.unshift({
      codice: codiceLicenza(taglia),
      quantita: 1,
      livello: "obbligatorio",
      motivo: `A · licenza PrivacyLab ${NOME_TAGLIA[taglia]} (serve sotto ogni tool)`,
    });
  // ENTERPRISE: il tutto compreso può convenire
  if (taglia === "ENT")
    proponi({ codice: codiceLicenza("PRE"), quantita: 1, livello: "valutare", motivo: "A · valuta PREMIUM: tutto incluso al posto dei singoli tool" });

  // tolte quelle già nel preventivo
  const proposte = out.filter((p) => !inPreventivo.has(p.codice));

  const blocchi: string[] = [];
  // si blocca per quel che è DAVVERO nel preventivo (un Elmo solo proposto no)
  const serveTaglia = r.attivo || ctx.codici.some((c) => eTool(c) || CODICI_LICENZA.includes(c));
  if (serveTaglia && !taglia) blocchi.push("Privacy: manca il numero di dipendenti (serve per la taglia della licenza).");
  if (ctx.codici.some(eTool) && !licenzaGiaQui && !ctx.licenzaCliente)
    blocchi.push("Privacy: nel preventivo c'è un tool PrivacyLab ma manca la licenza base (e il cliente non ne ha una).");
  // un tool a taglia diversa da quella della licenza (si vende sempre
  // nella taglia del cliente): si avvisa, non si blocca
  const avvisi: string[] = [];
  if (taglia && taglia !== "PRE")
    for (const c of ctx.codici) {
      const m = /^SWPCY(LNG|LINC|GOR)(ONE|SMA|MED|LAR|ENT)$/.exec(c);
      if (m && m[2] !== taglia)
        avvisi.push(`Privacy: ${c} è in taglia ${NOME_TAGLIA[m[2] as Taglia]}, ma la licenza è ${NOME_TAGLIA[taglia]}.`);
    }
  return { taglia, tagliaDa, licenzaCliente: ctx.licenzaCliente, proposte, blocchi, avvisi };
}
