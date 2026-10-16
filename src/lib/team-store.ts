"use client";

// Store LOCALE del team (collaboratori) + "chi sei" (utente corrente).
// Nessun database: quando ci sarà Supabase Auth, le persone diventeranno
// utenti veri con accessi propri e "chi sei" sparirà (lo dirà il login).
import { useSyncExternalStore } from "react";
import { salvaLocale, leggiLocale, rimuoviLocale, onScrittaAltrove } from "@/lib/storage-sicuro";
import { rimuoviReportDiPersona } from "@/lib/report-store";
import type { Capability, Role } from "@/lib/roles";

export type Persona = {
  id: string;
  nome: string;
  email?: string; // indirizzo con cui accede al CRM (mostrato in "Assegnato a")
  ruolo: Role;
  capabilities?: Capability[]; // per gli operativi
  /** Passepartout: vede TUTTO il CRM, qualunque cosa dica il suo gruppo.
   *  Vale solo per chi sta in un gruppo di tipo Capo/Titolare. */
  accessoTotale?: boolean;
  colore?: string; // colore personale nel calendario (unico per utente)
  createdAt: string;
};

// Palette dei colori selezionabili (stile vtenext): ognuno sceglie il suo,
// ma un colore già preso da un altro utente non è più disponibile.
export const PALETTE_COLORI = [
  "#7c3aed", // viola
  "#2563eb", // blu
  "#0891b2", // ciano
  "#059669", // verde
  "#84cc16", // lime
  "#d97706", // ambra
  "#ea580c", // arancio
  "#dc2626", // rosso
  "#db2777", // rosa
  "#9333ea", // porpora
  "#475569", // grigio ardesia
  "#0d9488", // teal
] as const;

// Come si scrive una persona in "Assegnato a": la mail se c'è, altrimenti
// il nome (finché non ci sono gli accessi veri, la mail può mancare).
export function etichettaPersona(p: Persona): string {
  return p.email?.trim() ? `${p.nome} · ${p.email}` : p.nome;
}

// Colore effettivo di una persona (fallback deterministico dalla palette
// se non ne ha ancora scelto uno).
export function colorePersona(p: Persona | null | undefined): string {
  if (!p) return "#94a3b8";
  if (p.colore) return p.colore;
  let h = 0;
  for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) % PALETTE_COLORI.length;
  return PALETTE_COLORI[h];
}

// Imposta il colore SOLO se non è già usato da un'altra persona.
// Ritorna false se il colore è occupato.
export function setColorePersona(id: string, colore: string): boolean {
  const occupato = read().some((p) => p.id !== id && p.colore === colore);
  if (occupato) return false;
  write(read().map((p) => (p.id === id ? { ...p, colore } : p)));
  return true;
}

const KEY = "crm-team";
const CHI_SEI_KEY = "crm-chi-sei"; // id della persona corrente
const EMPTY: Persona[] = [];
let cache: Persona[] | null = null;
let chiSeiCache: string | null | undefined; // undefined = non ancora letto
const listeners = new Set<() => void>();
// un'altra scheda ha scritto: si butta la copia in memoria e si rilegge
onScrittaAltrove(KEY, () => {
  cache = null;
  listeners.forEach((l) => l());
});

// Team REALE Scalaweb (deciso 11/08/2026): al primo avvio il team si popola
// con le persone vere — poi resta modificabile dalla pagina Team.
function seed(): Persona[] {
  const now = new Date().toISOString();
  return [
    {
      id: "diletta",
      nome: "Diletta",
      ruolo: "operativo",
      capabilities: ["grafica", "sviluppo"], // grafica, post, siti web, editing
      colore: "#db2777", // rosa
      createdAt: now,
    },
    {
      id: "kristal",
      nome: "Kristal",
      ruolo: "operativo",
      capabilities: ["marketing"], // marketing, analisi, copywriting
      colore: "#7c3aed", // viola
      createdAt: now,
    },
    {
      id: "simone",
      nome: "Simone",
      ruolo: "responsabile", // referente operativo
      colore: "#2563eb", // blu
      createdAt: now,
    },
    {
      id: "ceo",
      nome: "CEO",
      ruolo: "admin", // capo / titolare
      colore: "#d97706", // ambra
      createdAt: now,
    },
  ];
}

function read(): Persona[] {
  if (cache) return cache;
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = leggiLocale(KEY);
    if (raw && JSON.parse(raw).length > 0) {
      cache = JSON.parse(raw) as Persona[];
      // S10 (16/10/2026): le schede non tengono più la password (prima
      // restava qui in chiaro): quelle rimaste dai giorni scorsi si tolgono
      if (cache.some((p) => "password" in p)) {
        cache = cache.map((p) => {
          const { password: _via, ...resto } = p as Persona & { password?: string };
          void _via;
          return resto;
        });
        salvaLocale(KEY, JSON.stringify(cache));
      }
    } else {
      cache = seed();
      salvaLocale(KEY, JSON.stringify(cache));
    }
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: Persona[]) {
  cache = next;
  if (typeof window !== "undefined") {
    salvaLocale(KEY, JSON.stringify(next));
  }
  listeners.forEach((l) => l());
}

export function addPersona(p: Omit<Persona, "id" | "createdAt">): Persona {
  const item: Persona = {
    ...p,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  write([...read(), item]);
  return item;
}

export function updatePersona(id: string, patch: Partial<Persona>) {
  write(read().map((p) => (p.id === id ? { ...p, ...patch } : p)));
}

export function removePersona(id: string) {
  write(read().filter((p) => p.id !== id));
  // La CASCATA come nel database (19/08/2026): chi sparisce si porta via i
  // suoi report e widget anche in locale, sennò restano orfani che il
  // database rifiuta a ogni spinta (violazione di chiave esterna).
  rimuoviReportDiPersona(id);
  if (readChiSei() === id) setChiSei(null);
}

// ── Chi sei (utente corrente in anteprima) ─────────────────────────────
function readChiSei(): string | null {
  if (chiSeiCache !== undefined) return chiSeiCache;
  if (typeof window === "undefined") return null;
  chiSeiCache = leggiLocale(CHI_SEI_KEY);
  return chiSeiCache;
}

export function setChiSei(personaId: string | null) {
  chiSeiCache = personaId;
  if (typeof window !== "undefined") {
    if (personaId) salvaLocale(CHI_SEI_KEY, personaId);
    else rimuoviLocale(CHI_SEI_KEY);
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useTeam(): Persona[] {
  return useSyncExternalStore(
    subscribe,
    () => read(),
    () => EMPTY,
  );
}

/**
 * Chi sta usando il CRM adesso, LETTO FUORI DA REACT.
 * Serve agli store per firmare da soli quello che viene creato ("creato da"):
 * così la firma non dipende dal fatto che qualcuno si ricordi di passarla
 * dalla maschera, e i report sanno sempre chi ha fatto cosa.
 */
export function chiSeiAdesso(): Persona | null {
  const id = readChiSei();
  if (!id) return null;
  return read().find((p) => p.id === id) ?? null;
}

/** Tutto il team, letto fuori da React (serve agli store). */
export function elencoTeam(): Persona[] {
  return read();
}

/** La firma pronta da mettere in un record nuovo. */
export function firma(): { creatoDaId?: string; creatoDaNome?: string } {
  const p = chiSeiAdesso();
  return p ? { creatoDaId: p.id, creatoDaNome: p.nome } : {};
}

// La persona corrente (o null se non impostata).
export function useChiSei(): Persona | null {
  const id = useSyncExternalStore(
    subscribe,
    () => readChiSei(),
    () => null,
  );
  const team = useTeam();
  return team.find((p) => p.id === id) ?? null;
}
