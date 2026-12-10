"use client";

// 🔐 LE SEZIONI CHE UNA PERSONA PUÒ APRIRE (09/12/2026, task B8 del piano
// «stile Jira»). Era un calcolo scritto dentro AppShell; ora serve anche
// alla scheda cliente (/vendita/<id>), che a chi non ha la sezione Aziende
// mostra solo le schede di lavoro invece di bloccarsi. Una regola sola,
// due posti che la usano.
//
//  · il passepartout della Proprietà apre tutto;
//  · altrimenti valgono le sezioni dei gruppi della persona;
//  · chi non è in nessun gruppo ha le sezioni del menu predefinito del suo
//    tipo (`navFor`), più il calendario.
import { useMemo } from "react";
import { useRole } from "@/components/role-context";
import { useChiSei } from "@/lib/team-store";
import {
  useGruppi,
  sezioniDiPersona,
  livelloDiPersona,
} from "@/lib/gruppi-store";
import {
  navFor,
  sezioniDaNav,
  TUTTE_LE_SEZIONI,
  type SezioneCrm,
} from "@/lib/roles";

export type SezioniPermesse = {
  /** la Proprietà col passepartout */
  tuttoAperto: boolean;
  /** le sezioni dei gruppi (vuoto = nessun gruppo: vale il menu di base) */
  sezioni: SezioneCrm[];
  /** quelle che si possono davvero aprire */
  permesse: SezioneCrm[];
};

export function useSezioniPermesse(): SezioniPermesse {
  const { role, capabilities } = useRole();
  const gruppi = useGruppi();
  const io = useChiSei();
  return useMemo(() => {
    const tuttoAperto =
      !!io?.accessoTotale && livelloDiPersona(gruppi, io.id) === "admin";
    const sezioni = tuttoAperto
      ? TUTTE_LE_SEZIONI
      : io
        ? sezioniDiPersona(gruppi, io.id)
        : [];
    const permesse =
      sezioni.length > 0 ? sezioni : sezioniDaNav(navFor(role, capabilities));
    return { tuttoAperto, sezioni, permesse };
  }, [role, capabilities, gruppi, io]);
}
