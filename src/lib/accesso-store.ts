"use client";

// IL PROFILO DI CHI È ENTRATO COL LOGIN VERO (Supabase Auth).
// Lo pubblica `AccessoVero` quando trova una sessione; chi lo legge (la
// barra laterale, il pannello Accessi) sa che gli accessi COMANDANO:
// se questo profilo c'è, ruolo e identità non si scelgono più a mano.
import { useSyncExternalStore } from "react";
import type { Capability, Role } from "@/lib/roles";

export type ProfiloVero = {
  id: string;
  nome: string;
  email?: string | null;
  ruolo: Role;
  stato: "in_attesa" | "attivo" | "sospeso";
  accessoTotale?: boolean;
  specializzazioni: Capability[];
};

let profilo: ProfiloVero | null = null;
const listeners = new Set<() => void>();

export function setProfiloVero(p: ProfiloVero | null) {
  profilo = p;
  listeners.forEach((l) => l());
}

/** Il profilo letto fuori da React (per i moduli, es. la sincronizzazione). */
export function getProfiloVero(): ProfiloVero | null {
  return profilo;
}

export function useProfiloVero(): ProfiloVero | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => profilo,
    () => null,
  );
}
