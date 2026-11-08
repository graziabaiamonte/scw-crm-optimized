"use client";

// ⚠️ A QUELL'ORA HAI GIÀ… (08/11/2026, richiesta dell'utente): chi vende e
// lavora anche in produzione non deve fissare un appuntamento sopra una
// call. Mentre si sceglie data e ora, qui si guardano TUTTI E DUE i
// calendari (produzione e vendite) e si avvisa se l'ora si accavalla con
// un impegno delle persone indicate. Solo un avviso: si può salvare lo
// stesso.
import { useMemo } from "react";
import {
  useImpegniProduzione,
  useImpegniVendite,
  TIPO_IMPEGNO_LABELS,
} from "@/lib/calendari-incrociati";
import { useChiSei } from "@/lib/team-store";

type Accavallato = {
  id: string;
  inizio: Date;
  fine: Date;
  testo: string;
  dove: string;
};

const DURATA_BASE = 30;
const ora = (d: Date) =>
  d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });

/** Gli impegni (non fatti, con un orario) che si accavallano con [inizio, inizio+durata). */
export function useAccavallati(
  quando: string | Date | undefined,
  durataMin: number,
  persone?: string[],
  /** uno step o un impegno da non contare (quello che si sta spostando) */
  escludi?: string,
): Accavallato[] {
  const chiSei = useChiSei();
  const produzione = useImpegniProduzione();
  const vendite = useImpegniVendite();
  const chiave = quando instanceof Date ? quando.toISOString() : (quando ?? "");
  const elenco = (
    persone && persone.length ? persone : [chiSei?.id ?? ""]
  ).join(",");
  return useMemo(() => {
    if (!chiave) return [];
    const inizio = new Date(chiave);
    if (Number.isNaN(inizio.getTime())) return [];
    const fine = new Date(inizio.getTime() + Math.max(durataMin, 1) * 60000);
    const chi = new Set(elenco.split(",").filter(Boolean));
    if (chi.size === 0) return [];
    const mio = (proprietari: string[]) => proprietari.some((p) => chi.has(p));
    const out: Accavallato[] = [];
    for (const p of produzione) {
      if (p.tuttoIlGiorno || p.fatto || !mio(p.proprietari) || p.id === escludi)
        continue;
      const fp = new Date(
        p.data.getTime() + (p.durataMin ?? DURATA_BASE) * 60000,
      );
      if (p.data < fine && fp > inizio)
        out.push({
          id: p.id,
          inizio: p.data,
          fine: fp,
          testo: p.titolo,
          dove: TIPO_IMPEGNO_LABELS[p.tipo],
        });
    }
    for (const v of vendite) {
      if (
        v.fatto ||
        !mio(v.proprietari) ||
        v.id === escludi ||
        v.step.id === escludi
      )
        continue;
      const fv = new Date(
        v.data.getTime() + (v.durataMin ?? DURATA_BASE) * 60000,
      );
      if (v.data < fine && fv > inizio)
        out.push({
          id: v.id,
          inizio: v.data,
          fine: fv,
          testo: v.titolo,
          dove: "Vendite",
        });
    }
    return out.sort((a, b) => a.inizio.getTime() - b.inizio.getTime());
  }, [chiave, durataMin, elenco, escludi, produzione, vendite]);
}

export function AvvisoSovrapposizioni({
  quando,
  durataMin,
  persone,
  escludi,
}: {
  quando: string | Date | undefined;
  durataMin: number;
  persone?: string[];
  escludi?: string;
}) {
  const lista = useAccavallati(quando, durataMin, persone, escludi);
  if (lista.length === 0) return null;
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <p className="font-semibold">⚠️ A quell&apos;ora c&apos;è già:</p>
      <ul className="mt-0.5 space-y-0.5">
        {lista.slice(0, 4).map((a) => (
          <li key={a.id}>
            {ora(a.inizio)}–{ora(a.fine)} · {a.testo}{" "}
            <span className="text-amber-700">({a.dove})</span>
          </li>
        ))}
        {lista.length > 4 && <li>…e altri {lista.length - 4}</li>}
      </ul>
      <p className="mt-0.5 text-[11px] text-amber-700">
        Puoi salvare lo stesso, oppure scegli un altro orario.
      </p>
    </div>
  );
}
