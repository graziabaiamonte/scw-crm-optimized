"use client";

// 🔔 GLI AVVISI SUI COLLEGAMENTI (13/10/2026, richiesta dell'utente: «un
// alert che ci faccia capire sempre e subito se si creano doppioni o
// collegamenti che si perdono, senza andare ogni tanto in una scheda»).
// Vanno nella campanella della PROPRIETÀ e di CHI HA FATTO L'AZIONE
// (scelta dell'utente). Ognuno ha la sua chiave: lo stesso problema non
// ritorna a ogni apertura del CRM.
import { addNotificaSeNuova, type TipoNotifica } from "@/lib/notifiche-store";
import { chiSeiAdesso, elencoTeam } from "@/lib/team-store";

export function avvisaCollegamenti(a: {
  /** l'impronta del problema: lo stesso avviso arriva una volta sola */
  chiave: string;
  testo: string;
  href?: string;
  tipo?: TipoNotifica;
}) {
  const chi = chiSeiAdesso();
  const proprieta = elencoTeam()
    .filter((p) => p.ruolo === "admin")
    .map((p) => p.id);
  const perIds = [...new Set([...proprieta, ...(chi ? [chi.id] : [])])];
  if (perIds.length === 0) return;
  addNotificaSeNuova(`collegamenti:${a.chiave}`, {
    tipo: a.tipo ?? "azienda",
    testo: a.testo,
    daNome: chi?.nome,
    perIds,
    href: a.href,
  });
}
