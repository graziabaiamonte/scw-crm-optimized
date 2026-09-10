"use client";

// Store LOCALE dei GRUPPI DI LAVORO. Un'informazione assegnata a un gruppo
// è visibile solo ai suoi membri (l'admin vede sempre tutto).
// Diventerà la tabella `groups` + `group_members` con Supabase.
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import {
  sezioniPredefinite,
  type Role,
  type SezioneCrm,
} from "@/lib/roles";

export type Gruppo = {
  id: string;
  nome: string;
  membri: string[]; // id delle persone del team
  padreId?: string; // se presente è un SOTTO-GRUPPO di un altro gruppo
  /**
   * ACCESSO AL CRM. I gruppi principali sono anche i gruppi di accesso:
   * `sezioni` dice quali voci di menu vedono i loro membri, `livello` che
   * tipo di utente sono (serve alle regole che non sono voci di menu: chi
   * vede i prezzi, chi i fornitori, chi amministra).
   */
  sezioni?: SezioneCrm[];
  livello?: Role;
  createdAt: string;
};

/** I sotto-gruppi diretti di un gruppo. */
export function sottoGruppiDi(gruppi: Gruppo[], padreId: string): Gruppo[] {
  return gruppi.filter((g) => g.padreId === padreId);
}

/** Solo i gruppi principali (senza padre). */
export function gruppiPrincipali(gruppi: Gruppo[]): Gruppo[] {
  return gruppi.filter((g) => !g.padreId);
}

/**
 * Tutte le persone di un gruppo: i suoi membri PIÙ quelli dei sotto-gruppi
 * (a qualsiasi livello). Assegnare al gruppo padre avvisa tutto il ramo.
 */
export function membriTotali(gruppi: Gruppo[], gruppoId: string): string[] {
  const out = new Set<string>();
  const visita = (id: string, visti = new Set<string>()) => {
    if (visti.has(id)) return;
    visti.add(id);
    const g = gruppi.find((x) => x.id === id);
    if (!g) return;
    g.membri.forEach((m) => out.add(m));
    sottoGruppiDi(gruppi, id).forEach((s) => visita(s.id, visti));
  };
  visita(gruppoId);
  return [...out];
}

// ── "Assegnato a": persone e gruppi nello stesso elenco ─────────────────
// Nei campi "Assegnato a" convivono utenti e gruppi: i gruppi si riconoscono
// dal prefisso nell'id. Gli helper stanno qui (e non nel componente) così
// anche gli store possono aprire un gruppo nelle sue persone.
const PREFISSO_GRUPPO = "gruppo:";
export const idGruppo = (id: string) => `${PREFISSO_GRUPPO}${id}`;
export const isGruppo = (id: string) => id.startsWith(PREFISSO_GRUPPO);
export const idNudo = (id: string) => id.slice(PREFISSO_GRUPPO.length);

/**
 * Da "Assegnato a" alle PERSONE da avvisare davvero: i gruppi si aprono nei
 * loro membri (compresi quelli dei sotto-gruppi), senza doppioni.
 */
export function personeDa(ids: string[], gruppi: Gruppo[]): string[] {
  const out = new Set<string>();
  for (const id of ids) {
    if (isGruppo(id)) {
      membriTotali(gruppi, idNudo(id)).forEach((m) => out.add(m));
    } else if (id) {
      out.add(id);
    }
  }
  return [...out];
}

// ── ACCESSO AL CRM ──────────────────────────────────────────────────────
// I gruppi principali (senza padre) sono i gruppi di accesso. Per quelli
// creati prima di questa funzione il tipo si indovina dal nome, così non
// serve reimpostare niente a mano.
const LIVELLO_DA_NOME: { test: RegExp; livello: Role }[] = [
  { test: /propriet|titolar|capo|direzione/i, livello: "admin" },
  { test: /amministr|referent|responsabil/i, livello: "responsabile" },
  { test: /vendit|commercial/i, livello: "venditore" },
  { test: /operativ|produzione|tecnic/i, livello: "operativo" },
];

export function livelloDiGruppo(g: Gruppo): Role {
  if (g.livello) return g.livello;
  return (
    LIVELLO_DA_NOME.find((x) => x.test.test(g.nome))?.livello ?? "operativo"
  );
}

export function sezioniDiGruppo(g: Gruppo): SezioneCrm[] {
  return g.sezioni ?? sezioniPredefinite(livelloDiGruppo(g));
}

/** I gruppi di accesso (principali) a cui appartiene una persona. */
export function gruppiDiPersona(gruppi: Gruppo[], personaId: string): Gruppo[] {
  return gruppi.filter(
    (g) => !g.padreId && membriTotali(gruppi, g.id).includes(personaId),
  );
}

/** Tutte le sezioni che la persona può vedere (somma dei suoi gruppi). */
export function sezioniDiPersona(
  gruppi: Gruppo[],
  personaId: string,
): SezioneCrm[] {
  const out = new Set<SezioneCrm>();
  gruppiDiPersona(gruppi, personaId).forEach((g) =>
    sezioniDiGruppo(g).forEach((s) => out.add(s)),
  );
  return [...out];
}

// Se una persona sta in più gruppi vince l'accesso più ampio.
const PESO: Record<Role, number> = {
  operativo: 1,
  venditore: 2,
  responsabile: 3,
  admin: 4,
};

export function livelloDiPersona(
  gruppi: Gruppo[],
  personaId: string,
): Role | undefined {
  const suoi = gruppiDiPersona(gruppi, personaId);
  if (suoi.length === 0) return undefined;
  return suoi
    .map(livelloDiGruppo)
    .reduce((a, b) => (PESO[b] > PESO[a] ? b : a));
}

/**
 * IL GRUPPO CHE CONTA di una persona in più gruppi (10/09/2026): quello con
 * l'accesso più ampio. Successo a Simone, in Amministrazione E in Proprietà:
 * la scheda persona prendeva «il primo che capitava» (Amministrazione), e
 * salvando una specializzazione gli ha riscritto il ruolo a responsabile,
 * togliendogli Super Admin.
 */
export function gruppoPrincipaleDiPersona(
  gruppi: Gruppo[],
  personaId: string,
): Gruppo | undefined {
  const suoi = gruppiDiPersona(gruppi, personaId);
  if (suoi.length === 0) return undefined;
  return suoi.reduce((a, b) =>
    PESO[livelloDiGruppo(b)] > PESO[livelloDiGruppo(a)] ? b : a,
  );
}

const KEY = "crm-gruppi";
const EMPTY: Gruppo[] = [];
let cache: Gruppo[] | null = null;
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

function read(): Gruppo[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    cache = JSON.parse(leggiLocale(KEY) || "[]") as Gruppo[];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Gruppo[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addGruppo(
  nome: string,
  membri: string[],
  padreId?: string,
): Gruppo {
  const item: Gruppo = {
    id: crypto.randomUUID(),
    nome: nome.trim(),
    membri,
    padreId,
    createdAt: new Date().toISOString(),
  };
  write([...read(), item]);
  return item;
}

export function updateGruppo(id: string, patch: Partial<Gruppo>) {
  write(read().map((g) => (g.id === id ? { ...g, ...patch } : g)));
}

/**
 * Imposta i membri di un gruppo. Chi esce dal gruppo esce anche dai suoi
 * sotto-gruppi: un sotto-gruppo può contenere solo persone del padre.
 */
export function impostaMembri(id: string, membri: string[]) {
  const tutti = read();
  const consentiti = new Set(membri);
  const daPulire = new Set<string>();
  const raccogli = (padre: string) => {
    for (const g of tutti) {
      if (g.padreId === padre && !daPulire.has(g.id)) {
        daPulire.add(g.id);
        raccogli(g.id);
      }
    }
  };
  raccogli(id);
  write(
    tutti.map((g) => {
      if (g.id === id) return { ...g, membri };
      if (daPulire.has(g.id))
        return { ...g, membri: g.membri.filter((m) => consentiti.has(m)) };
      return g;
    }),
  );
}

/** Elimina il gruppo e, a cascata, i suoi sotto-gruppi. */
export function removeGruppo(id: string) {
  const tutti = read();
  const daTogliere = new Set<string>([id]);
  let cambiato = true;
  while (cambiato) {
    cambiato = false;
    for (const g of tutti) {
      if (g.padreId && daTogliere.has(g.padreId) && !daTogliere.has(g.id)) {
        daTogliere.add(g.id);
        cambiato = true;
      }
    }
  }
  write(tutti.filter((g) => !daTogliere.has(g.id)));
}

// La persona fa parte del gruppo?
export function inGruppo(
  gruppi: Gruppo[],
  gruppoId: string | undefined,
  personaId: string | null | undefined,
): boolean {
  if (!gruppoId || !personaId) return false;
  const g = gruppi.find((x) => x.id === gruppoId);
  return !!g && g.membri.includes(personaId);
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Tutti i gruppi, letti fuori da React (serve agli store per aprire i
 *  gruppi nei loro membri quando mandano un avviso). */
export function elencoGruppi(): Gruppo[] {
  return read();
}

export function useGruppi(): Gruppo[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}
