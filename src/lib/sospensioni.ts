"use client";

// ⏸ I LAVORI SOSPESI (04/12/2026, richiesta dell'utente). Un cliente ci
// blocca i lavori, o li fermiamo noi: dal preventivo accettato si sospende
// tutto il preventivo o solo alcune voci. I loro progetti spariscono da
// sveglia, calendario, avvisi e report di avanzamento, ma NON si cancella
// niente: step fatti, tempi e note restano, i report statistici (ore,
// redditività, step fatti) li contano come prima, e con «Riprendi» tutto
// torna com'era. Ogni sospensione è un periodo dal/al, così resta lo storico.
import { useMemo } from "react";
import {
  impostaSospensioni,
  getInviato,
  useArchivioPreventivi,
  type PeriodoSospensione,
  type PreventivoInviato,
  type SospensioniPreventivo,
} from "@/lib/archivio-preventivi-store";
import { useLavori, type Lavoro } from "@/lib/lavori-store";
import type { RigaPreventivo } from "@/lib/preventivo-store";
import { chiSeiAdesso } from "@/lib/team-store";

/** Il periodo ancora aperto (sospeso adesso), se c'è. */
export function periodoAperto(elenco?: PeriodoSospensione[]): PeriodoSospensione | undefined {
  const ultimo = elenco?.[elenco.length - 1];
  return ultimo && !ultimo.al ? ultimo : undefined;
}

/** Il codice fisso di una voce, come in «Avanzamento della commessa». */
export const chiaveVoce = (voce: RigaPreventivo, i: number) => voce.id ?? `${voce.codice}#${i}`;

/** La voce (o le voci) del preventivo da cui nasce un progetto. */
export function vociDelProgetto(l: Lavoro, p: PreventivoInviato): string[] {
  return p.righe
    .map((voce, i) => ({ voce, k: chiaveVoce(voce, i) }))
    .filter(({ voce, k }) => (l.rigaId ? l.rigaId === k : l.servizioCodice === voce.codice))
    .map(({ k }) => k);
}

/** Il preventivo intero è sospeso? */
export function preventivoSospeso(p?: PreventivoInviato): PeriodoSospensione | undefined {
  return periodoAperto(p?.sospensioni?.tutto);
}

/** La voce è sospesa (da sola o perché lo è tutto il preventivo)? */
export function voceSospesa(p: PreventivoInviato, chiave: string): PeriodoSospensione | undefined {
  return preventivoSospeso(p) ?? periodoAperto(p.sospensioni?.voci?.[chiave]);
}

/** Il progetto è sospeso? Lo decide il suo preventivo. */
export function progettoSospeso(l: Lavoro, p?: PreventivoInviato): boolean {
  if (!p || !p.sospensioni) return false;
  if (preventivoSospeso(p)) return true;
  return vociDelProgetto(l, p).some((k) => !!periodoAperto(p.sospensioni?.voci?.[k]));
}

/** Per le liste: dato l'elenco dei preventivi, chi è sospeso. */
export function filtroSospesi(preventivi: PreventivoInviato[]): (l: Lavoro) => boolean {
  const conSospensioni = new Map(
    preventivi.filter((p) => p.sospensioni).map((p) => [p.id, p] as const),
  );
  if (conSospensioni.size === 0) return () => false;
  return (l) => !!l.preventivoId && progettoSospeso(l, conSospensioni.get(l.preventivoId));
}

/** Lo stesso, dentro un componente: si aggiorna quando cambia un preventivo. */
export function useProgettoSospeso(): (l: Lavoro) => boolean {
  const preventivi = useArchivioPreventivi();
  return useMemo(() => filtroSospesi(preventivi), [preventivi]);
}

/** I progetti senza i sospesi: per sveglia, calendario, avvisi, «Oggi». */
export function useLavoriAttivi(): Lavoro[] {
  const lavori = useLavori();
  const sospeso = useProgettoSospeso();
  return useMemo(() => lavori.filter((l) => !sospeso(l)), [lavori, sospeso]);
}

// ── SOSPENDI / RIPRENDI ─────────────────────────────────────────────────
const apri = (elenco: PeriodoSospensione[] | undefined, motivo?: string): PeriodoSospensione[] =>
  periodoAperto(elenco)
    ? (elenco ?? [])
    : [
        ...(elenco ?? []),
        {
          dal: new Date().toISOString(),
          daNome: chiSeiAdesso()?.nome,
          ...(motivo?.trim() ? { motivo: motivo.trim() } : {}),
        },
      ];
const chiudi = (elenco: PeriodoSospensione[] | undefined): PeriodoSospensione[] | undefined =>
  elenco?.map((x, i) =>
    i === elenco.length - 1 && !x.al
      ? { ...x, al: new Date().toISOString(), ripresoDaNome: chiSeiAdesso()?.nome }
      : x,
  );

function cambia(id: string, fn: (s: SospensioniPreventivo) => SospensioniPreventivo) {
  const p = getInviato(id);
  if (!p) return;
  impostaSospensioni(id, fn(p.sospensioni ?? {}));
}

/** Sospende tutto il preventivo (o una sola voce, con `voce`). */
export function sospendi(preventivoId: string, motivo?: string, voce?: string) {
  cambia(preventivoId, (s) =>
    voce
      ? { ...s, voci: { ...s.voci, [voce]: apri(s.voci?.[voce], motivo) } }
      : { ...s, tutto: apri(s.tutto, motivo) },
  );
}

/** Riprende tutto il preventivo (o una sola voce, con `voce`). */
export function riprendi(preventivoId: string, voce?: string) {
  cambia(preventivoId, (s) => {
    if (voce) return { ...s, voci: { ...s.voci, [voce]: chiudi(s.voci?.[voce]) ?? [] } };
    // riprendendo il preventivo intero ripartono anche le voci sospese a parte:
    // «Riprendi tutto» deve voler dire tutto
    const voci = Object.fromEntries(
      Object.entries(s.voci ?? {}).map(([k, v]) => [k, chiudi(v) ?? []]),
    );
    return { ...s, tutto: chiudi(s.tutto), voci };
  });
}
