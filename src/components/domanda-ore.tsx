"use client";

// 🕐 DI CHI SONO LE ORE (12/10/2026, richiesta dell'utente).
//
// «Non possiamo sapere chi lo può cambiare: in teoria lei, ma se per due
// giorni è assente lo potrebbe cambiare anche un altro». Quindi niente
// blocchi: chiunque spunta o allunga uno step. Ma se lo step è di un ALTRO,
// il CRM chiede di chi sono le ore, così non se ne perde nessuna:
//  · spunta → «chi l'ha fatto?» (di base chi ce l'aveva);
//  · tempo allungato → «correggo il suo tempo» oppure «il tempo in più è
//    mio» (nasce una copia per chi l'ha fatto, con le sue ore);
//  · tutte e due insieme → anche «lui il suo tempo, io il resto».
// Uno step senza nessuno, o già di chi sta lavorando, non chiede niente.
import { useSyncExternalStore } from "react";
import { X } from "lucide-react";
import {
  timerDi,
  secondiTimer,
  salvaTimer,
  haTempi,
  totaleMinuti,
  elencoTempiStep,
  allaMezzOraInEccesso,
} from "@/lib/tempi-step-store";
import {
  aggiornaStep,
  duplicaStep,
  durataStep,
  oreMinuti,
  type Lavoro,
  type StepProgetto,
} from "@/lib/lavori-store";

type Opzione = { valore: string; etichetta: string; dettaglio?: string };
type Richiesta = {
  titolo: string;
  testo: string;
  opzioni: Opzione[];
  risolvi: (v: string | null) => void;
};

let richiesta: Richiesta | null = null;
const orecchie = new Set<() => void>();
const avvisa = () => orecchie.forEach((l) => l());

function chiedi(r: Omit<Richiesta, "risolvi">): Promise<string | null> {
  // una domanda ancora aperta si chiude come «annulla»
  richiesta?.risolvi(null);
  return new Promise((risolvi) => {
    richiesta = { ...r, risolvi };
    avvisa();
  });
}

function rispondi(v: string | null) {
  const r = richiesta;
  richiesta = null;
  avvisa();
  r?.risolvi(v);
}

/**
 * SPOSTARE COL DITO CHIEDE CONFERMA (12/10/2026, richiesta dell'utente: «dal
 * telefono gli appuntamenti si spostano cliccandoci sopra per sbaglio,
 * piuttosto domandi se spostare o meno»). Col mouse si sposta come sempre;
 * col dito (o la penna) prima si chiede. Torna true se si può spostare.
 */
export async function confermaSpostamento(
  tocco: boolean,
  cosa: string,
  dove: string,
): Promise<boolean> {
  if (!tocco) return true;
  const scelta = await chiedi({
    titolo: "Spostare?",
    testo: `«${cosa}» → ${dove}`,
    opzioni: [
      { valore: "si", etichetta: "Sì, sposta" },
      { valore: "no", etichetta: "No, lascia dov'è" },
    ],
  });
  return scelta === "si";
}

/** Una conferma semplice (Sì / No) nella stessa finestra. */
export async function chiediConferma(
  titolo: string,
  testo: string,
  si: string,
  no = "No",
): Promise<boolean> {
  const scelta = await chiedi({
    titolo,
    testo,
    opzioni: [
      { valore: "si", etichetta: si },
      { valore: "no", etichetta: no },
    ],
  });
  return scelta === "si";
}

/** Giorno e ora leggibili, per la conferma. */
export const quandoLeggibile = (d: Date, conOra = true) =>
  d.toLocaleString("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(conOra ? { hour: "2-digit", minute: "2-digit" } : {}),
  });

/** Il motivo delle copie nate per «il tempo in più è mio»: non sono
 *  rilavorazioni, è lo stesso lavoro fatto a più mani. */
export const MOTIVO_A_PIU_MANI = "Lavoro a più mani";

type Persona = { id: string; nome: string } | null | undefined;

/**
 * Aggiorna uno step come `aggiornaStep`, ma se lo step è di un altro e si
 * sta spuntando o allungando chiede prima di chi sono le ore. Torna false
 * se la persona ha annullato (non si è scritto niente).
 */
export async function aggiornaStepChiedendo(
  lavoro: Lavoro,
  s: StepProgetto,
  patch: Partial<StepProgetto>,
  chi: Persona,
): Promise<boolean> {
  // IL TIMER (12/10/2026): chiudendo uno step si salva prima il tempo che
  // il mio timer sta ancora contando; poi, se lo step ha dei tempi, le ore
  // sono già di chi le ha fatte — niente domanda — e in calendario va il
  // totale arrotondato per eccesso alla mezz'ora
  if (patch.fatto === true && !s.fatto) {
    if (chi && secondiTimer(timerDi(chi.id, s.id)) > 0)
      salvaTimer(s.id, lavoro.id, chi.id, chi, chi);
    if (haTempi(s.id)) {
      aggiornaStep(lavoro.id, s.id, {
        ...patch,
        minuti: allaMezzOraInEccesso(totaleMinuti(elencoTempiStep(), s.id)),
        ...(chi ? { fattoDaId: chi.id, fattoDaNome: chi.nome } : {}),
      });
      return true;
    }
  }
  const suo = s.assegnatoA && chi && s.assegnatoA !== chi.id;
  if (!suo || !chi) {
    aggiornaStep(lavoro.id, s.id, patch);
    return true;
  }
  const nomeSuo = s.assegnatoNome ?? "chi ce l'aveva";
  const spunta = patch.fatto === true && !s.fatto;
  const primaMin = typeof s.minuti === "number" ? s.minuti : 0;
  const dopoMin = typeof patch.minuti === "number" ? patch.minuti : durataStep(s);
  const allunga =
    typeof patch.minuti === "number" && patch.minuti > durataStep(s);
  if (!spunta && !allunga) {
    aggiornaStep(lavoro.id, s.id, patch);
    return true;
  }

  const opzioni: Opzione[] = [];
  if (spunta) {
    opzioni.push({
      valore: "suo",
      etichetta: `L'ha fatto ${nomeSuo}`,
      dettaglio: `${oreMinuti(dopoMin)} a ${nomeSuo}`,
    });
    opzioni.push({
      valore: "mio",
      etichetta: `L'ho fatto io (${chi.nome})`,
      dettaglio: `${oreMinuti(dopoMin)} a ${chi.nome}`,
    });
    if (primaMin > 0 && dopoMin > primaMin)
      opzioni.push({
        valore: "diviso",
        etichetta: `${nomeSuo} il suo tempo, io il resto`,
        dettaglio: `${oreMinuti(primaMin)} a ${nomeSuo} + ${oreMinuti(dopoMin - primaMin)} a ${chi.nome}`,
      });
  } else {
    opzioni.push({
      valore: "correggo",
      etichetta: `Correggo il tempo di ${nomeSuo}`,
      dettaglio: `lo step resta suo, con ${oreMinuti(dopoMin)}`,
    });
    opzioni.push({
      valore: "aggiungo",
      etichetta: "Il tempo in più è mio",
      dettaglio: `${nomeSuo} tiene ${oreMinuti(durataStep(s))}, nasce una copia per ${chi.nome} con ${oreMinuti(dopoMin - durataStep(s))}`,
    });
  }
  const scelta = await chiedi({
    titolo: spunta ? "Chi l'ha fatto?" : "Di chi è il tempo in più?",
    testo: `Lo step «${s.testo}» è di ${nomeSuo}. Dimmi di chi sono le ore, così nei report vanno alla persona giusta.`,
    opzioni,
  });
  if (!scelta) return false;

  const fattoDa = (p: { id?: string; nome?: string }) => ({
    fattoDaId: p.id,
    fattoDaNome: p.nome,
  });
  const lui = { id: s.assegnatoA, nome: s.assegnatoNome };
  switch (scelta) {
    case "suo":
      aggiornaStep(lavoro.id, s.id, { ...patch, ...fattoDa(lui) });
      break;
    case "mio":
      aggiornaStep(lavoro.id, s.id, { ...patch, ...fattoDa(chi) });
      break;
    case "diviso": {
      // il suo step: fatto da lui col SUO tempo; per me una copia fatta
      // col resto, subito dopo nel calendario
      aggiornaStep(lavoro.id, s.id, {
        ...patch,
        minuti: primaMin,
        ...fattoDa(lui),
      });
      aggiungiCopia(lavoro, s, dopoMin - primaMin, chi, patch.quando, true);
      break;
    }
    case "correggo":
      aggiornaStep(lavoro.id, s.id, patch);
      break;
    case "aggiungo": {
      const { minuti: _m, ...resto } = patch;
      aggiornaStep(lavoro.id, s.id, resto);
      aggiungiCopia(lavoro, s, dopoMin - durataStep(s), chi, patch.quando, false);
      break;
    }
  }
  return true;
}

/** La copia di chi ha messo il tempo in più (subito dopo l'originale). */
function aggiungiCopia(
  lavoro: Lavoro,
  s: StepProgetto,
  minuti: number,
  chi: { id: string; nome: string },
  quandoNuovo: string | undefined,
  fatta: boolean,
) {
  const inizio = new Date(quandoNuovo ?? s.quando ?? new Date().toISOString());
  const dopo = new Date(inizio.getTime() + durataStep(s) * 60000).toISOString();
  duplicaStep(lavoro.id, s.id, {
    quando: dopo,
    minuti,
    motivoTipo: MOTIVO_A_PIU_MANI,
    motivo: `Tempo di ${chi.nome} su uno step di ${s.assegnatoNome ?? "un collega"}`,
    assegnatoA: chi.id,
    assegnatoNome: chi.nome,
    ...(fatta ? { fatta: { daId: chi.id, daNome: chi.nome } } : {}),
  });
}

/** La finestra della domanda: sta nella cornice del CRM, una sola. */
export function DomandaOre() {
  const r = useSyncExternalStore(
    (l) => {
      orecchie.add(l);
      return () => orecchie.delete(l);
    },
    () => richiesta,
    () => null,
  );
  if (!r) return null;
  return (
    <div
      // (10/12/2026) sopra il popup della Bacheca: il suo Esc chiude solo questa
      data-sopra-tendine
      className="fixed inset-0 z-[80] grid place-items-center bg-slate-900/40 p-4"
      onClick={() => rispondi(null)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={r.titolo}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xl"
      >
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-semibold text-slate-900">{r.titolo}</p>
          <button
            type="button"
            onClick={() => rispondi(null)}
            aria-label="Annulla"
            className="rounded p-1 text-slate-400 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-xs text-slate-500">{r.testo}</p>
        <div className="space-y-1.5">
          {r.opzioni.map((o, i) => (
            <button
              key={o.valore}
              type="button"
              autoFocus={i === 0}
              onClick={() => rispondi(o.valore)}
              className="block w-full rounded-lg border border-slate-200 px-3 py-2 text-left hover:border-slate-400 hover:bg-slate-50"
            >
              <span className="block text-sm font-medium text-slate-800">
                {o.etichetta}
              </span>
              {o.dettaglio && (
                <span className="block text-[11px] text-slate-500">{o.dettaglio}</span>
              )}
            </button>
          ))}
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => rispondi(null)}
            className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-500 hover:bg-slate-100"
          >
            Annulla
          </button>
        </div>
      </div>
    </div>
  );
}
