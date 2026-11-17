"use client";

// Contesto ruolo — TEMPORANEO per anteprima. Quando ci sarà l'autenticazione
// Supabase, ruolo e specializzazioni arriveranno dal profilo utente (tabelle
// `users` e `user_capabilities`) e questo selettore sparirà.
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { Capability, Role } from "@/lib/roles";

type RoleContextValue = {
  role: Role;
  setRole: (r: Role) => void;
  capabilities: Capability[];
  /** ruolo e specializzazioni della persona scelta in "Chi sei" */
  impostaDaPersona: (r: Role, caps?: Capability[]) => void;
};

const RoleContext = createContext<RoleContextValue | null>(null);

const ROLE_KEY = "crm-preview-role";
const CAPS_KEY = "crm-preview-caps";

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<Role>("venditore");
  const [capabilities, setCapabilities] = useState<Capability[]>([
    "grafica",
    "marketing",
    "sviluppo",
  ]);

  useEffect(() => {
    // Permette di aprire una vista specifica da link, es. ?role=admin.
    // SOLO SENZA LOGIN (prove in locale): col login il profilo lo decide
    // l'account, e un operativo non deve potersi dare la vista della
    // Proprietà scrivendo ?role=admin nell'indirizzo (17/11/2026).
    const qp =
      process.env.NEXT_PUBLIC_AUTH_ATTIVA === "true"
        ? null
        : new URLSearchParams(window.location.search).get("role");
    const valid: Role[] = ["venditore", "responsabile", "operativo", "admin"];
    if (qp && (valid as string[]).includes(qp)) {
      setRoleState(qp as Role);
      window.localStorage.setItem(ROLE_KEY, qp);
    } else {
      const savedRole = window.localStorage.getItem(ROLE_KEY) as Role | null;
      if (savedRole) setRoleState(savedRole);
    }
    const savedCaps = window.localStorage.getItem(CAPS_KEY);
    if (savedCaps) setCapabilities(JSON.parse(savedCaps) as Capability[]);
  }, []);

  const setRole = (r: Role) => {
    setRoleState(r);
    window.localStorage.setItem(ROLE_KEY, r);
  };

  /**
   * Scegliendo "Chi sei" si prendono ruolo E specializzazioni dalla scheda
   * di quella persona (Super Admin): non si impostano più a mano.
   */
  const impostaDaPersona = (r: Role, caps?: Capability[]) => {
    setRole(r);
    const next = caps ?? [];
    setCapabilities(next);
    window.localStorage.setItem(CAPS_KEY, JSON.stringify(next));
  };

  return (
    <RoleContext.Provider
      value={{ role, setRole, capabilities, impostaDaPersona }}
    >
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole deve stare dentro <RoleProvider>");
  return ctx;
}
