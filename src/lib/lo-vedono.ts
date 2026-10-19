"use client";

// 👥 «LO VEDONO» (19/10/2026, richiesta dell'utente): Kristal mette a
// calendario degli step e vuole che li veda anche Diletta, nel suo
// calendario. Prima uno step (e un compito) aveva UNA persona sola, e le
// persone di un appuntamento si sceglievano solo creandolo. Ora dalla
// scheda del calendario chi è dentro un impegno ne aggiunge un'altra:
//  · step e compiti: le persone in più stanno in `ancheA` / `ancheNomi`
//    (blocco 99); chi se l'era preso resta lui;
//  · appuntamenti: entrano fra i partecipanti, come alla creazione.
// Chi viene aggiunto riceve la notifica.
import { aggiornaStep, type Lavoro, type StepProgetto } from "@/lib/lavori-store";
import { updateCompito, type Compito } from "@/lib/compiti-store";
import { addNotifica } from "@/lib/notifiche-store";

type Chi = { id?: string; nome?: string } | null | undefined;
type Persona = { id: string; nome: string };

const unici = (ids: (string | undefined)[]) => [...new Set(ids.filter((x): x is string => !!x))];

/** Chi ha lo step in calendario: chi se l'è preso (altrimenti chi lavora
 *  il progetto) più le persone aggiunte. */
export function chiVedeStep(l: Lavoro, s: StepProgetto): string[] {
  const base = s.assegnatoA ? [s.assegnatoA] : (l.assegnatiA ?? []);
  return unici([...base, ...(s.ancheA ?? [])]);
}

export function nomiStep(l: Lavoro, s: StepProgetto): string[] {
  const base = s.assegnatoNome ? [s.assegnatoNome] : (l.assegnatiNomi ?? []);
  return [...new Set([...base, ...(s.ancheNomi ?? [])].filter(Boolean))];
}

/** Chi ha il compito in calendario: l'assegnatario più le persone aggiunte. */
export function chiVedeCompito(c: Compito): string[] {
  return unici([c.assegnatoA, ...(c.ancheA ?? [])]);
}

export function nomiCompito(c: Compito): string[] {
  return [...new Set([c.assegnatoNome, ...(c.ancheNomi ?? [])].filter((x): x is string => !!x))];
}

function avvisa(p: Persona, chi: Chi, testo: string, tipo: "task" | "compito", href: string) {
  if (p.id === chi?.id) return;
  addNotifica({
    tipo,
    testo: `${chi?.nome ?? "Qualcuno"} ti ha aggiunto a: ${testo}`,
    daNome: chi?.nome,
    perIds: [p.id],
    href,
  });
}

export function aggiungiAStep(l: Lavoro, s: StepProgetto, p: Persona, chi: Chi) {
  if (chiVedeStep(l, s).includes(p.id)) return;
  aggiornaStep(l.id, s.id, {
    ancheA: [...(s.ancheA ?? []), p.id],
    ancheNomi: [...(s.ancheNomi ?? []), p.nome],
  });
  avvisa(p, chi, `${s.testo}${l.cliente ? ` (${l.cliente})` : ""}`, "task", `/calendario?apri=s-${l.id}-${s.id}`);
}

export function togliDaStep(l: Lavoro, s: StepProgetto, id: string) {
  const i = (s.ancheA ?? []).indexOf(id);
  if (i < 0) return;
  aggiornaStep(l.id, s.id, {
    ancheA: (s.ancheA ?? []).filter((_, j) => j !== i),
    ancheNomi: (s.ancheNomi ?? []).filter((_, j) => j !== i),
  });
}

export function aggiungiACompito(c: Compito, p: Persona, chi: Chi) {
  if (chiVedeCompito(c).includes(p.id)) return;
  updateCompito(c.id, {
    ancheA: [...(c.ancheA ?? []), p.id],
    ancheNomi: [...(c.ancheNomi ?? []), p.nome],
  });
  avvisa(p, chi, `${c.titolo}${c.cliente ? ` (${c.cliente})` : ""}`, "compito", `/calendario?apri=cp-${c.id}`);
}

export function togliDaCompito(c: Compito, id: string) {
  const i = (c.ancheA ?? []).indexOf(id);
  if (i < 0) return;
  updateCompito(c.id, {
    ancheA: (c.ancheA ?? []).filter((_, j) => j !== i),
    ancheNomi: (c.ancheNomi ?? []).filter((_, j) => j !== i),
  });
}
