"use client";

// IL GIRO DEI CONTATTI A FREDDO (09/09/2026) — le operazioni che tengono
// insieme diario, opportunità, calendario vendite e il «risentire il» sulla
// persona. Le maschere passano da qui, non dai singoli store, così le tre
// cose non si scollano mai:
//   · uno step in programma = voce del diario con fatto=false, alla sua data;
//   · il «risentire il» della persona = la data del suo PRIMO step in
//     programma (la Dashboard legge quella);
//   · un'opportunità = persona (o azienda) × area operativa, con la sua
//     timeline di step.
import {
  addInterazione,
  updateInterazione,
  removeInterazione,
  interazioniTutte,
  type Interazione,
  type TipoInterazione,
} from "@/lib/interazioni-store";
import {
  addOpportunita,
  updateOpportunita,
  opportunitaTutte,
  avanzaFase,
  type Opportunita,
  type StatoOpportunita,
  type FaseOpportunita,
} from "@/lib/opportunita-store";
import { updatePersonaContatto, personeTutte } from "@/lib/persone-store";
import { areeTutte } from "@/lib/aree-operative-store";
import { getContatto } from "@/lib/contatti-store";

/** "2026-09-15" → ISO delle 9 del mattino di quel giorno (ora locale) */
export function alleNove(giorno: string): string {
  const d = new Date(giorno + "T09:00:00");
  return d.toISOString();
}

/** il giorno locale di un ISO, nel formato del campo data */
export function giornoLocale(iso: string): string {
  const d = new Date(iso);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const gg = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${gg}`;
}

/**
 * Il «risentire il» della persona segue i suoi step in programma: la data
 * del primo che deve ancora succedere. Nessuno in programma = niente.
 */
export function ricalcolaRisentire(personaId?: string) {
  if (!personaId) return;
  let primo: Interazione | undefined;
  for (const i of interazioniTutte()) {
    if (i.fatto || i.personaId !== personaId) continue;
    if (!primo || i.data < primo.data) primo = i;
  }
  const p = personeTutte().find((x) => x.id === personaId);
  const nuovo = primo ? giornoLocale(primo.data) : undefined;
  if (p && p.risentireIl !== nuovo)
    updatePersonaContatto(personaId, { risentireIl: nuovo });
}

/** Il nome leggibile dell'azienda, dalla sua scheda. */
function nomeAzienda(aziendaId?: string): string | undefined {
  if (!aziendaId) return undefined;
  const a = getContatto(aziendaId);
  return a ? a.azienda || a.nome : undefined;
}

/**
 * REGISTRA UNO STEP FATTO (la riga del diario). Se porta un «risentire
 * il», nasce anche lo step in programma per quel giorno (una chiamata
 * alle 9, nella stessa opportunità).
 */
export function registraStep(s: {
  personaId?: string;
  aziendaId?: string;
  opportunitaId?: string;
  tipo: TipoInterazione;
  testo?: string;
  risentireIl?: string;
  /** quando è successo; se manca, adesso */
  data?: string;
}): Interazione {
  const voce = addInterazione({ ...s, fatto: true });
  // il primo step scritto muove l'opportunità da Nuovo a In contatto
  if (s.opportunitaId) avanzaFase(s.opportunitaId, "in_contatto");
  if (s.risentireIl) {
    pianificaStep({
      personaId: s.personaId,
      aziendaId: s.aziendaId,
      opportunitaId: s.opportunitaId,
      tipo: "chiamata",
      quando: alleNove(s.risentireIl),
      testo: "Risentire",
    });
  } else {
    ricalcolaRisentire(s.personaId);
  }
  return voce;
}

/** METTE IN PROGRAMMA uno step (calendario vendite). */
export function pianificaStep(s: {
  personaId?: string;
  aziendaId?: string;
  opportunitaId?: string;
  tipo: TipoInterazione;
  quando: string; // ISO
  durataMin?: number;
  testo?: string;
}): Interazione {
  const voce = addInterazione({
    personaId: s.personaId,
    aziendaId: s.aziendaId,
    opportunitaId: s.opportunitaId,
    tipo: s.tipo,
    testo: s.testo,
    data: s.quando,
    durataMin: s.durataMin ?? 30,
    fatto: false,
  });
  if (s.opportunitaId) avanzaFase(s.opportunitaId, "in_contatto");
  ricalcolaRisentire(s.personaId);
  return voce;
}

/** La fase decisa dal venditore (Qualificato, In negoziazione… o indietro). */
export function cambiaFase(id: string, fase: FaseOpportunita) {
  updateOpportunita(id, { fase });
}

/** Uno step in programma è stato fatto (con l'esito, se c'è). */
export function segnaStepFatto(id: string, esito?: string) {
  const voce = interazioniTutte().find((i) => i.id === id);
  if (!voce) return;
  const testo = [voce.testo, esito?.trim()].filter(Boolean).join(" — ");
  updateInterazione(id, {
    fatto: true,
    testo: testo || undefined,
    // se era in là nel tempo, «fatto» vale adesso; se era passato resta lì
    data: voce.data > new Date().toISOString() ? new Date().toISOString() : voce.data,
  });
  ricalcolaRisentire(voce.personaId);
}

/** Torna in programma (era stato spuntato per sbaglio). */
export function riapriStep(id: string) {
  const voce = interazioniTutte().find((i) => i.id === id);
  if (!voce) return;
  updateInterazione(id, { fatto: false });
  ricalcolaRisentire(voce.personaId);
}

export function spostaStep(id: string, quando: string) {
  const voce = interazioniTutte().find((i) => i.id === id);
  if (!voce) return;
  updateInterazione(id, { data: quando });
  ricalcolaRisentire(voce.personaId);
}

export function modificaStep(
  id: string,
  patch: Partial<
    Pick<
      Interazione,
      "tipo" | "testo" | "data" | "durataMin" | "opportunitaId"
    >
  >,
) {
  const voce = interazioniTutte().find((i) => i.id === id);
  if (!voce) return;
  updateInterazione(id, patch);
  ricalcolaRisentire(voce.personaId);
}

export function eliminaStep(id: string) {
  const voce = interazioniTutte().find((i) => i.id === id);
  removeInterazione(id);
  ricalcolaRisentire(voce?.personaId);
}

/**
 * APRE UN'OPPORTUNITÀ su un'area: se per quella persona (o azienda) ce n'è
 * già una aperta sulla stessa area, si usa quella. L'area entra anche fra
 * gli interessi del contatto (così le newsletter mirate la sanno).
 */
export function apriOpportunita(o: {
  personaId?: string;
  aziendaId?: string;
  areaId: string;
  note?: string;
}): Opportunita {
  const esistente = opportunitaTutte().find(
    (x) =>
      x.stato === "aperta" &&
      x.areaId === o.areaId &&
      (o.personaId
        ? x.personaId === o.personaId
        : !x.personaId && x.aziendaId === o.aziendaId),
  );
  if (esistente) return esistente;
  const area = areeTutte().find((a) => a.id === o.areaId);
  const persona = o.personaId
    ? personeTutte().find((p) => p.id === o.personaId)
    : undefined;
  const aziendaId = o.aziendaId ?? persona?.aziendaId;
  const nuova = addOpportunita({
    personaId: o.personaId,
    personaNome: persona?.nome,
    aziendaId,
    aziendaNome: nomeAzienda(aziendaId) ?? persona?.aziendaNome,
    areaId: o.areaId,
    areaNome: area?.nome ?? "Area",
    note: o.note,
  });
  if (persona && area && !(persona.areeOperative ?? []).includes(area.id)) {
    updatePersonaContatto(persona.id, {
      areeOperative: [...(persona.areeOperative ?? []), area.id],
    });
  }
  return nuova;
}

/** Chiude (vinta/persa) o riapre un'opportunità. */
export function chiudiOpportunita(
  id: string,
  stato: StatoOpportunita,
  dettagli?: { motivoPerdita?: string; preventivoId?: string },
) {
  updateOpportunita(id, {
    stato,
    motivoPerdita: stato === "persa" ? dettagli?.motivoPerdita : undefined,
    preventivoId: dettagli?.preventivoId,
    chiusaIl: stato === "aperta" ? undefined : new Date().toISOString(),
  });
}
