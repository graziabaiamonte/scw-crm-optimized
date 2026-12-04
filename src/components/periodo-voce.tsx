"use client";

// 📅 IL PERIODO DI OGNI VOCE (24/10/2026, fase 1 passo 3): la riga sotto la
// voce del preventivo accettato, con la correzione a mano per la Proprietà,
// e il pannello di Super Admin con le voci da guardare una volta.
import { useState } from "react";
import Link from "next/link";
import { CalendarRange } from "lucide-react";
import {
  OGNI_LABELS,
  confermaPeriodo,
  data,
  periodoDi,
  scriviPeriodo,
  vociDaControllare,
} from "@/lib/periodo-voce";
import {
  aggiornaRiga,
  type OgniVoce,
  type PeriodoVoce,
  type RigaPreventivo,
} from "@/lib/preventivo-store";
import {
  statoPreventivo,
  useArchivioPreventivi,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import { getServizioByCodice, useServizi } from "@/lib/servizi-store";
import { useChiSei } from "@/lib/team-store";

/** La correzione: ogni quanto, dal, al. Vuoto = come da pagamento. */
function Correzione({
  p,
  r,
  onFatto,
}: {
  p: PreventivoInviato;
  r: RigaPreventivo;
  onFatto: () => void;
}) {
  const calcolato = periodoDi(p, { ...r, periodo: undefined });
  const [ogni, setOgni] = useState<OgniVoce | "">(r.periodo?.ogni ?? "");
  const [inizio, setInizio] = useState(r.periodo?.inizio ?? "");
  const [fine, setFine] = useState(r.periodo?.fine ?? "");
  const salva = (periodo: PeriodoVoce | undefined) => {
    if (r.id) {
      scriviPeriodo(p.id, r.id, periodo);
      // anche nella copia aperta nell'editor, così un «Salva» non la riporta indietro
      aggiornaRiga(r.id, { periodo });
    }
    onFatto();
  };
  return (
    <div className="mt-1 flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-2">
      <label className="space-y-0.5">
        <span className="block text-[11px] text-slate-500">Si ripete</span>
        <select
          value={ogni}
          onChange={(e) => setOgni(e.target.value as OgniVoce | "")}
          className="rounded border border-slate-200 bg-white px-1.5 py-1 text-xs"
        >
          <option value="">Come da pagamento ({OGNI_LABELS[calcolato.ogni].toLowerCase()})</option>
          {Object.entries(OGNI_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className="space-y-0.5">
        <span className="block text-[11px] text-slate-500">Dal (vuoto = {data(calcolato.inizio)})</span>
        <input
          type="date"
          value={inizio}
          onChange={(e) => setInizio(e.target.value)}
          className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs"
        />
      </label>
      <label className="space-y-0.5">
        <span className="block text-[11px] text-slate-500">Al (vuoto = {data(calcolato.fine)})</span>
        <input
          type="date"
          value={fine}
          onChange={(e) => setFine(e.target.value)}
          className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs"
        />
      </label>
      <button
        type="button"
        onClick={() =>
          salva({
            ...(ogni ? { ogni } : {}),
            ...(inizio ? { inizio } : {}),
            ...(fine ? { fine } : {}),
            confermatoDa: r.periodo?.confermatoDa,
            confermatoAt: r.periodo?.confermatoAt ?? new Date().toISOString(),
          })
        }
        className="rounded bg-slate-900 px-2 py-1 text-xs font-medium text-white hover:bg-slate-800"
      >
        Salva il periodo
      </button>
      {(r.periodo?.ogni || r.periodo?.inizio || r.periodo?.fine) && (
        <button
          type="button"
          onClick={() => salva({ confermatoAt: new Date().toISOString() })}
          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 hover:bg-slate-100"
        >
          Torna al calcolo
        </button>
      )}
      <button type="button" onClick={onFatto} className="px-1 py-1 text-xs text-slate-400 hover:text-slate-600">
        Annulla
      </button>
      <p className="w-full text-[11px] text-slate-400">
        Il periodo non cambia prezzi, PDF né step: è la cornice della voce. Solo nei
        canoni mensili un «Dal» scritto dopo l&apos;inizio dei giri fa partire i giri da
        quel mese (i mesi prima non si contano).
      </p>
    </div>
  );
}

/** La riga del periodo sotto una voce del preventivo accettato. */
export function PeriodoDellaVoce({
  p,
  r,
  puoCorreggere,
}: {
  p: PreventivoInviato;
  r: RigaPreventivo;
  puoCorreggere: boolean;
}) {
  const [apri, setApri] = useState(false);
  if (statoPreventivo(p) !== "accettato") return null;
  const per = periodoDi(p, r);
  return (
    <div className="text-xs text-slate-500">
      <span className="inline-flex items-center gap-1">
        <CalendarRange className="h-3.5 w-3.5 text-slate-400" />
        {per.testo}
        {per.corretto && <span className="ml-1 text-violet-700">(corretto a mano)</span>}
      </span>
      {puoCorreggere && !apri && (
        <button
          type="button"
          onClick={() => setApri(true)}
          className="ml-2 text-blue-700 hover:underline"
        >
          correggi
        </button>
      )}
      {apri && <Correzione p={p} r={r} onFatto={() => setApri(false)} />}
    </div>
  );
}

/** Super Admin › Periodi delle voci: quelle da guardare una volta. */
export function PannelloPeriodi() {
  const preventivi = useArchivioPreventivi();
  useServizi(); // si aggiorna quando cambia il catalogo
  const chiSei = useChiSei();
  const accettati = preventivi.filter((p) => statoPreventivo(p) === "accettato");
  const voci = vociDaControllare(accettati, getServizioByCodice);
  const tutte = accettati.reduce((n, p) => n + p.righe.length, 0);
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        Ogni voce dei preventivi accettati ha il suo periodo, calcolato dal
        pagamento e dalle date del contratto. Qui ci sono solo quelle che non
        tornano col catalogo (o senza date): si guardano una volta, con «Va
        bene così» oppure «Correggi» nel preventivo.
      </p>
      <p className="text-xs text-slate-500">
        {voci.length === 0
          ? `✓ Tutte le voci dei preventivi accettati sono a posto (${tutte} voci, ${accettati.length} preventivi).`
          : `${voci.length} ${voci.length === 1 ? "voce" : "voci"} da guardare su ${tutte}.`}
      </p>
      <ul className="space-y-2">
        {voci.map(({ p, r, dubbi, periodo }) => (
          <li
            key={`${p.id}:${r.id}`}
            className="space-y-1 rounded-lg border border-slate-200 bg-white p-3 text-xs"
          >
            <p className="text-sm">
              <span className="font-semibold text-slate-800">{p.cliente}</span>
              <span className="text-slate-500"> · {r.nome}</span>
              <span className="text-slate-400"> ({r.codice})</span>
            </p>
            <p className="text-amber-800">⚠️ {dubbi.join(" · ")}</p>
            <p className="text-slate-600">
              Periodo calcolato: <span className="font-medium">{periodo.testo}</span>
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => r.id && confermaPeriodo(p.id, r.id, chiSei)}
                className="rounded bg-emerald-700 px-2 py-1 font-medium text-white hover:bg-emerald-800"
              >
                Va bene così
              </button>
              <Link
                href={`/preventivi?apri=${p.id}`}
                className="rounded border border-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
              >
                Correggi nel preventivo
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
