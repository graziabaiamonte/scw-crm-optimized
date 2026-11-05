"use client";

// ⏳ LA SCADENZA DEI CONTRATTI (08/10/2026, richiesta dell'utente).
//
// «Se scrivo nel preventivo durata 12 mesi, dal momento in cui il cliente
// accetta viene fuori una scadenza a 12 mesi dal giorno dell'accettazione.
// Poi i remind a 90, 60, 30 giorni e una settimana prima, se non è stata
// già posticipata. Molto visibili. Al venditore e alla Proprietà.»
// E poco dopo: «tutti i clienti hanno il rinnovo automatico (12 mesi) se non
// danno disdetta entro 90 giorni prima della scadenza, e con il rinnovo
// ripartono anche i lavori e gli step».
//
// · La scadenza è `fineContratto`: la fine scritta (o accettazione +
//   durata) spostata in avanti dai rinnovi.
// · Per ogni soglia nasce UNA notifica in campana (chiave e id fissi, così
//   due browser non fanno doppioni) e, finché chi la riceve non la segna
//   vista, una fascia colorata in cima a ogni pagina.
// · Alla scadenza, senza disdetta, il CRM rinnova da solo dei mesi del
//   rinnovo automatico: nascono i giri dei mesi nuovi. Lo fa UN solo CRM,
//   col lucchetto sul timbro di ultima modifica del database.
// · Con la disdetta segnata gli avvisi tacciono e il contratto finisce.
import {
  fineContratto,
  inizioGiri,
  updateInviato,
  completaProgettiDiPreventivo,
  type FineLavori,
  type PreventivoInviato,
  type RinnovoContratto,
} from "@/lib/archivio-preventivi-store";
import { chiaveMese, tagliaLavoriDopo } from "@/lib/lavori-store";
import {
  addNotifica,
  addNotificaSeNuova,
  segnaLettePerTutti,
  segnaNonLettaPerTutti,
} from "@/lib/notifiche-store";
import { chiSeiAdesso, type Persona } from "@/lib/team-store";
import { livelloDiPersona, type Gruppo } from "@/lib/gruppi-store";
import { createClient } from "@/lib/supabase/client";

/** Quanti giorni prima della scadenza arriva ogni avviso. */
export const SOGLIE_SCADENZA = [90, 60, 30, 7] as const;
export type SogliaScadenza = (typeof SOGLIE_SCADENZA)[number];

/** Le durate proposte per il rinnovo, oltre a «la stessa di prima». */
export const DURATE_RINNOVO = [12, 24, 36] as const;

/** Entro quanti giorni prima della scadenza il cliente deve dare disdetta. */
export const GIORNI_DISDETTA = 90;

/** Oltre questi giorni dalla scadenza il CRM non rinnova più da solo: un
 *  contratto finito da mesi va guardato da una persona, non allungato. */
const GIORNI_MAX_RINNOVO_AUTO = 45;

const GIORNO = 86_400_000;

/** Giorni da oggi alla scadenza (0 = scade oggi, negativi = già scaduto). */
export function giorniAllaFine(fine: Date, oggi: Date = new Date()): number {
  const o = new Date(oggi);
  o.setHours(0, 0, 0, 0);
  return Math.round((fine.getTime() - o.getTime()) / GIORNO);
}

/** La soglia in cui si trova il contratto oggi (la più stretta già
 *  raggiunta), o null se mancano più di 90 giorni o è già scaduto. */
export function sogliaDi(giorni: number): SogliaScadenza | null {
  if (giorni < 0) return null;
  let s: SogliaScadenza | null = null;
  for (const x of SOGLIE_SCADENZA) if (giorni <= x) s = x;
  return s;
}

export const giornoIso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Il termine per la disdetta: 90 giorni prima della scadenza. */
export function termineDisdetta(fine: Date): Date {
  const d = new Date(fine);
  d.setDate(d.getDate() - GIORNI_DISDETTA);
  return d;
}

/** Il prefisso delle chiavi degli avvisi di un contratto. */
const prefisso = (preventivoId: string) => `scadenza-contratto:${preventivoId}:`;

/** Chiave (e id) dell'avviso di una soglia per una certa scadenza: cambia
 *  la scadenza, cambia la chiave, e gli avvisi ripartono da capo. */
export function chiaveAvviso(
  preventivoId: string,
  fine: Date,
  soglia: SogliaScadenza,
): string {
  return `${prefisso(preventivoId)}${giornoIso(fine)}:${soglia}`;
}

/** La Proprietà: chi ha accesso da Proprietà dai gruppi o dalla scheda. */
export function idsProprieta(team: Persona[], gruppi: Gruppo[]): string[] {
  return team
    .filter(
      (p) =>
        (livelloDiPersona(gruppi, p.id) ?? p.ruolo) === "admin" ||
        p.ruolo === "admin",
    )
    .map((p) => p.id);
}

/** A chi vanno gli avvisi di un contratto: il venditore + la Proprietà. */
export function destinatariScadenza(
  p: PreventivoInviato,
  team: Persona[],
  gruppi: Gruppo[],
): string[] {
  const ids = new Set(idsProprieta(team, gruppi));
  if (p.creatoDaId && team.some((x) => x.id === p.creatoDaId))
    ids.add(p.creatoDaId);
  return [...ids];
}

export type ContrattoInScadenza = {
  preventivo: PreventivoInviato;
  fine: Date;
  giorni: number;
  soglia: SogliaScadenza;
  chiave: string;
  destinatari: string[];
};

/** I contratti accettati che oggi sono dentro una soglia (90/60/30/7), senza
 *  disdetta (con la disdetta non c'è più niente da ricordare). */
export function contrattiInScadenza(
  preventivi: PreventivoInviato[],
  team: Persona[],
  gruppi: Gruppo[],
  oggi: Date = new Date(),
): ContrattoInScadenza[] {
  const out: ContrattoInScadenza[] = [];
  for (const p of preventivi) {
    if (p.disdettaAt) continue;
    const fine = fineContratto(p);
    if (!fine) continue;
    const giorni = giorniAllaFine(fine, oggi);
    const soglia = sogliaDi(giorni);
    if (!soglia) continue;
    out.push({
      preventivo: p,
      fine,
      giorni,
      soglia,
      chiave: chiaveAvviso(p.id, fine, soglia),
      destinatari: destinatariScadenza(p, team, gruppi),
    });
  }
  return out.sort((a, b) => a.giorni - b.giorni);
}

export const fmtGiorno = (d: Date) =>
  d.toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" });

/** Cosa succede alla scadenza, in una frase. */
export function cosaSuccede(p: PreventivoInviato): string {
  if (p.disdettaAt)
    return `il cliente ha dato disdetta: alla scadenza finisce · ${testoFineLavori(p)}`;
  return p.rinnovoAutoMesi
    ? `si rinnova da solo per ${p.rinnovoAutoMesi} mesi se il cliente non dà disdetta`
    : "non si rinnova da solo";
}

export function testoAvviso(c: ContrattoInScadenza): string {
  const quando =
    c.giorni === 0
      ? "scade OGGI"
      : `scade tra ${c.giorni} giorn${c.giorni === 1 ? "o" : "i"}, il ${fmtGiorno(c.fine)}`;
  return c.preventivo.rinnovoAutoMesi
    ? `⏳ Il contratto di ${c.preventivo.cliente} ${quando}: ${cosaSuccede(c.preventivo)} (termine per la disdetta: ${fmtGiorno(termineDisdetta(c.fine))})`
    : `⏳ Il contratto di ${c.preventivo.cliente} ${quando}: rinnovarlo?`;
}

/**
 * Crea (se manca) la notifica della soglia di oggi. La chiama ogni CRM
 * aperto, ma solo per i contratti di cui la persona è destinataria:
 * costa poco e non fa doppioni (chiave e id fissi).
 */
export function generaAvvisiScadenza(
  elenco: ContrattoInScadenza[],
  utenteId: string,
) {
  for (const c of elenco) {
    if (!c.destinatari.includes(utenteId)) continue;
    addNotificaSeNuova(
      c.chiave,
      {
        tipo: "preventivo",
        testo: testoAvviso(c),
        perIds: c.destinatari,
        href: `/preventivi?apri=${c.preventivo.id}`,
      },
      c.chiave,
    );
  }
}

type EsitoRinnovo = { nuovaFine: Date | null; aggiunti: number; ostacolo?: string };

/** Il pezzo comune ai rinnovi: rinnovi scritti, giri, avvisi, notizia. */
function applicaRinnovo(
  p: PreventivoInviato,
  rinnovi: RinnovoContratto[],
  team: Persona[],
  gruppi: Gruppo[],
): EsitoRinnovo {
  const ultimo = rinnovi[rinnovi.length - 1];
  updateInviato(p.id, { rinnovi });
  const aggiornato = { ...p, rinnovi };
  const esito = completaProgettiDiPreventivo(p.id);
  segnaLettePerTutti(prefisso(p.id));
  const nuovaFine = fineContratto(aggiornato);
  const chi = chiSeiAdesso();
  addNotifica({
    tipo: "preventivo",
    testo: `🔁 Contratto di ${p.cliente} rinnovato ${
      ultimo.auto ? "in automatico " : ""
    }per ${ultimo.mesi} mesi${
      nuovaFine ? `: nuova scadenza ${fmtGiorno(nuovaFine)}` : ""
    } — i lavori dei mesi nuovi sono nella sveglia`,
    daNome: ultimo.auto ? undefined : chi?.nome,
    perIds: destinatariScadenza(p, team, gruppi).filter(
      (x) => ultimo.auto || x !== chi?.id,
    ),
    href: `/preventivi?apri=${p.id}`,
  });
  return {
    nuovaFine,
    aggiunti: esito.aggiunti + esito.nati,
    ostacolo: esito.ostacolo,
  };
}

/**
 * RINNOVA A MANO per `mesi` mesi: la scadenza si sposta in avanti e nascono
 * i giri dei mesi nuovi. Gli avvisi della scadenza vecchia si chiudono per
 * tutti, e venditore e Proprietà ricevono la notizia.
 */
export function rinnovaContratto(
  p: PreventivoInviato,
  mesi: number,
  team: Persona[],
  gruppi: Gruppo[],
): EsitoRinnovo {
  const chi = chiSeiAdesso();
  const fine = fineContratto(p);
  return applicaRinnovo(
    p,
    [
      ...(p.rinnovi ?? []),
      {
        mesi: Math.max(1, Math.round(mesi)),
        at: new Date().toISOString(),
        daId: chi?.id,
        daNome: chi?.nome,
        perFine: fine ? giornoIso(fine) : undefined,
      },
    ],
    team,
    gruppi,
  );
}

/** I contratti che oggi vanno rinnovati da soli: scaduti da poco, col
 *  rinnovo automatico e senza disdetta. */
export function daRinnovareDaSoli(
  preventivi: PreventivoInviato[],
  oggi: Date = new Date(),
): PreventivoInviato[] {
  return preventivi.filter((p) => {
    if (p.disdettaAt || !p.rinnovoAutoMesi) return false;
    const fine = fineContratto(p);
    if (!fine) return false;
    const g = giorniAllaFine(fine, oggi);
    return g <= 0 && g >= -GIORNI_MAX_RINNOVO_AUTO;
  });
}

/**
 * IL RINNOVO AUTOMATICO di un contratto arrivato alla scadenza. Più CRM
 * aperti possono provarci nello stesso momento: si rilegge la riga dal
 * database e la si scrive SOLO se nel frattempo nessuno l'ha toccata (il
 * timbro `aggiornato_at` lo cambia il database a ogni modifica). Chi perde
 * non fa niente: i giri li crea solo chi ha vinto.
 */
export async function rinnovoAutomatico(
  p: PreventivoInviato,
  team: Persona[],
  gruppi: Gruppo[],
): Promise<EsitoRinnovo | null> {
  const fine = fineContratto(p);
  if (!fine || !p.rinnovoAutoMesi || p.disdettaAt) return null;
  const perFine = giornoIso(fine);
  const sb = createClient();
  const { data: riga, error } = await sb
    .from("preventivi")
    .select("rinnovi, disdetta_at, aggiornato_at")
    .eq("id", p.id)
    .maybeSingle();
  if (error || !riga) return null;
  const sulDb = (riga.rinnovi as RinnovoContratto[] | null) ?? [];
  // già rinnovato altrove, o disdetto nel frattempo
  if (riga.disdetta_at || sulDb.some((r) => r.perFine === perFine)) return null;
  const rinnovi: RinnovoContratto[] = [
    ...sulDb,
    {
      mesi: p.rinnovoAutoMesi,
      at: new Date().toISOString(),
      auto: true,
      perFine,
      // nessuno ha detto «non ha disdetto»: si rinnova lo stesso, ma si vede
      ...(p.confermaRinnovo?.perFine === perFine ? {} : { senzaConferma: true }),
    },
  ];
  const { data: scritte, error: errScrivi } = await sb
    .from("preventivi")
    .update({ rinnovi })
    .eq("id", p.id)
    .eq("aggiornato_at", riga.aggiornato_at)
    .select("id");
  if (errScrivi || !scritte || scritte.length === 0) return null;
  return applicaRinnovo({ ...p, rinnovi: sulDb }, rinnovi, team, gruppi);
}

/**
 * Toglie l'ULTIMO rinnovo (un click sbagliato): la scadenza torna indietro
 * e i giri in più se ne vanno SOLO se nessuno li ha toccati — quelli già
 * lavorati restano, come quando si accorcia la durata.
 */
export function annullaUltimoRinnovo(p: PreventivoInviato): {
  tolti: number;
  tenuti: number;
} {
  const rinnovi = (p.rinnovi ?? []).slice(0, -1);
  updateInviato(p.id, { rinnovi: rinnovi.length ? rinnovi : undefined });
  const esito = completaProgettiDiPreventivo(p.id);
  // la scadenza torna quella di prima: se era già dentro una soglia, il suo
  // avviso (chiuso dal rinnovo) torna da leggere per tutti
  const fine = fineContratto({ ...p, rinnovi });
  const soglia = fine ? sogliaDi(giorniAllaFine(fine)) : null;
  if (fine && soglia) segnaNonLettaPerTutti(chiaveAvviso(p.id, fine, soglia));
  return { tolti: esito.tolti, tenuti: esito.tenuti };
}

/**
 * COSA SI FA DOPO LA DISDETTA (05/11/2026, richiesta dell'utente): si
 * lavora fino alla scadenza, ancora qualche mese (compreso questo), o si
 * smette da subito.
 */
export type SceltaDisdetta =
  | { scelta: "scadenza" }
  | { scelta: "mesi"; mesi: number }
  | { scelta: "subito" };

/** L'ultimo mese di lavoro tenuto con «ancora N mesi»: questo compreso. */
export function ultimoMeseDi(mesi: number, oggi: Date = new Date()): string {
  return chiaveMese(
    new Date(oggi.getFullYear(), oggi.getMonth() + Math.max(1, Math.round(mesi)) - 1, 1),
  );
}

function fineLavoriDi(s: SceltaDisdetta): FineLavori {
  const chi = chiSeiAdesso();
  const base = { at: new Date().toISOString(), daNome: chi?.nome };
  if (s.scelta === "mesi")
    return { ...base, scelta: "mesi", mesi: s.mesi, fino: ultimoMeseDi(s.mesi) };
  if (s.scelta === "subito") return { ...base, scelta: "subito", fino: "" };
  return { ...base, scelta: "scadenza" };
}

/** Cosa farebbe la scelta sulla sveglia, senza toccare niente: quanti
 *  giri e lavori se ne vanno e quanti restano perché già cominciati. */
export function anteprimaDisdetta(
  p: PreventivoInviato,
  s: SceltaDisdetta,
): { tolti: number; tenuti: number } {
  if (s.scelta === "scadenza") return { tolti: 0, tenuti: 0 };
  const da = inizioGiri(p);
  return tagliaLavoriDopo({
    preventivoId: p.id,
    fino: s.scelta === "subito" ? "" : ultimoMeseDi(s.mesi),
    unaTantum: s.scelta === "subito",
    inizioGiri: da ? chiaveMese(da) : undefined,
    prova: true,
  });
}

/** LA DISDETTA: il cliente non rinnova. Gli avvisi si chiudono per tutti e
 *  alla scadenza il CRM non rinnova da solo. Con la scelta (05/11/2026) i
 *  giri dopo l'ultimo mese di lavoro lasciano la sveglia, se intatti. */
export function segnaDisdetta(
  p: PreventivoInviato,
  team: Persona[],
  gruppi: Gruppo[],
  scelta: SceltaDisdetta = { scelta: "scadenza" },
): { tolti: number; tenuti: number } {
  const chi = chiSeiAdesso();
  const fineLavori = fineLavoriDi(scelta);
  // i conti sono quelli mostrati prima di confermare: l'allineamento che
  // segue può far nascere e togliere giri suoi (es. una serie nuova)
  const esito = anteprimaDisdetta(p, scelta);
  updateInviato(p.id, { disdettaAt: new Date().toISOString(), fineLavori });
  segnaLettePerTutti(prefisso(p.id));
  const fine = fineContratto(p);
  if (scelta.scelta !== "scadenza") completaProgettiDiPreventivo(p.id);
  const lavori =
    scelta.scelta === "subito"
      ? " · i lavori si fermano da subito"
      : scelta.scelta === "mesi"
        ? ` · si lavora fino a ${etichettaMeseLungo(fineLavori.fino ?? "")}`
        : "";
  addNotifica({
    tipo: "preventivo",
    testo: `✋ ${p.cliente} ha dato disdetta: il contratto finisce${
      fine ? ` il ${fmtGiorno(fine)}` : ""
    } e non si rinnova${lavori}`,
    daNome: chi?.nome,
    perIds: destinatariScadenza(p, team, gruppi).filter((x) => x !== chi?.id),
    href: `/preventivi?apri=${p.id}`,
  });
  return { tolti: esito.tolti, tenuti: esito.tenuti };
}

/** La scelta fatta con la disdetta, in breve. */
export function testoFineLavori(p: PreventivoInviato): string {
  const f = p.fineLavori;
  if (!f || f.scelta === "scadenza") return "si lavora fino alla scadenza";
  if (f.scelta === "subito") return "lavori fermati da subito";
  return `si lavora fino a ${etichettaMeseLungo(f.fino ?? "")} compreso`;
}

/** "2026-12" → «dicembre 2026». */
export function etichettaMeseLungo(mese: string): string {
  const [a, m] = mese.split("-").map(Number);
  if (!a || !m) return mese;
  return new Date(a, m - 1, 1).toLocaleDateString("it-IT", {
    month: "long",
    year: "numeric",
  });
}

/** Disdetta segnata per sbaglio: il contratto torna a rinnovarsi da solo,
 *  e i giri tolti dalla scelta tornano nella sveglia (vuoti). */
export function togliDisdetta(p: PreventivoInviato): { aggiunti: number; nati: number } {
  const tagliava = !!p.fineLavori && p.fineLavori.scelta !== "scadenza";
  updateInviato(p.id, { disdettaAt: undefined, fineLavori: undefined });
  const fine = fineContratto(p);
  const soglia = fine ? sogliaDi(giorniAllaFine(fine)) : null;
  if (fine && soglia) segnaNonLettaPerTutti(chiaveAvviso(p.id, fine, soglia));
  if (!tagliava) return { aggiunti: 0, nati: 0 };
  const e = completaProgettiDiPreventivo(p.id);
  return { aggiunti: e.aggiunti, nati: e.nati };
}

/**
 * LE DATE DEL CONTRATTO CORRETTE A MANO (inizio, fine, rinnovo automatico):
 * si salvano e i giri si allineano ai mesi giusti — si aggiungono quelli
 * che mancano, si tolgono solo quelli mai toccati.
 */
export function salvaDateContratto(
  p: PreventivoInviato,
  date: {
    contrattoInizio?: string;
    contrattoFine?: string;
    rinnovoAutoMesi?: number;
  },
) {
  updateInviato(p.id, date);
  return completaProgettiDiPreventivo(p.id);
}
