"use client";

// ⏸ SOSPENDI I LAVORI (04/12/2026, richiesta dell'utente): nel preventivo
// accettato la Proprietà sospende con un clic il preventivo intero o solo
// alcune voci (es. Dione, Gallia: il cliente ci ha bloccato). I progetti
// sospesi escono da sveglia, calendario, avvisi e report di avanzamento;
// non si cancella niente e con «Riprendi» tornano com'erano.
import { useState } from "react";
import { PauseCircle, PlayCircle } from "lucide-react";
import { statoPreventivo, type PeriodoSospensione, type PreventivoInviato } from "@/lib/archivio-preventivi-store";
import { useLavori } from "@/lib/lavori-store";
import {
  chiaveVoce,
  periodoAperto,
  preventivoSospeso,
  riprendi,
  sospendi,
  vociDelProgetto,
} from "@/lib/sospensioni";
import { cn } from "@/lib/utils";

const giorno = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("it-IT") : "");

function Da({ s }: { s: PeriodoSospensione }) {
  return (
    <span className="text-amber-900">
      sospeso dal {giorno(s.dal)}
      {s.daNome ? ` (${s.daNome})` : ""}
      {s.motivo ? ` — ${s.motivo}` : ""}
    </span>
  );
}

/** Il campo del motivo, che compare solo dopo il primo clic su «Sospendi». */
function ChiediMotivo({
  onConferma,
  onAnnulla,
  cosa,
}: {
  onConferma: (motivo: string) => void;
  onAnnulla: () => void;
  cosa: string;
}) {
  const [motivo, setMotivo] = useState("");
  return (
    <span className="flex w-full flex-wrap items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 ring-1 ring-amber-200">
      <span className="text-amber-900">Sospendo {cosa}. Perché?</span>
      <input
        autoFocus
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && onConferma(motivo)}
        placeholder="es. il cliente ci ha chiesto di fermarci (facoltativo)"
        className="min-w-56 flex-1 rounded border border-amber-300 bg-white px-1.5 py-0.5 text-xs text-slate-800"
      />
      <button
        type="button"
        onClick={() => onConferma(motivo)}
        className="rounded-md bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-700"
      >
        Sospendi
      </button>
      <button
        type="button"
        onClick={onAnnulla}
        className="rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-white"
      >
        Annulla
      </button>
    </span>
  );
}

export function SospensioneLavori({ p }: { p: PreventivoInviato }) {
  const lavori = useLavori();
  const [aperto, setAperto] = useState(false);
  // cosa si sta sospendendo: "tutto" o la chiave di una voce
  const [chiede, setChiede] = useState<string | null>(null);
  if (statoPreventivo(p) !== "accettato") return null;

  const suoi = lavori.filter((l) => l.preventivoId === p.id);
  if (suoi.length === 0) return null;
  const tutto = preventivoSospeso(p);
  const voci = p.righe
    .map((voce, i) => {
      const k = chiaveVoce(voce, i);
      return {
        k,
        nome: voce.nome,
        progetti: suoi.filter((l) => vociDelProgetto(l, p).includes(k)).length,
        sospesa: periodoAperto(p.sospensioni?.voci?.[k]),
      };
    })
    .filter((v) => v.progetti > 0);
  const quanteSospese = voci.filter((v) => v.sospesa).length;
  const qualcosa = !!tutto || quanteSospese > 0;
  const storico = [
    ...(p.sospensioni?.tutto ?? []).map((s) => ({ s, cosa: "tutto il preventivo" })),
    ...Object.entries(p.sospensioni?.voci ?? {}).flatMap(([k, elenco]) =>
      elenco.map((s) => ({ s, cosa: voci.find((v) => v.k === k)?.nome ?? "una voce" })),
    ),
  ].filter((x) => x.s.al);
  const mostra = aperto || qualcosa;
  const bottone =
    "inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] font-semibold ring-1 hover:bg-slate-50";

  return (
    <div
      className={cn(
        "rounded-lg border text-xs",
        qualcosa ? "border-amber-300 bg-amber-50/60" : "border-slate-200 bg-white",
      )}
    >
      <button
        type="button"
        onClick={() => setAperto((x) => !x)}
        className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left font-medium text-slate-700"
      >
        <PauseCircle className={cn("h-4 w-4", qualcosa ? "text-amber-600" : "text-slate-400")} />
        Sospendi i lavori
        {tutto ? (
          <span className="rounded-full bg-amber-200 px-2 py-0.5 text-amber-900">
            ⏸ tutto il preventivo è sospeso
          </span>
        ) : quanteSospese > 0 ? (
          <span className="rounded-full bg-amber-200 px-2 py-0.5 text-amber-900">
            ⏸ {quanteSospese} {quanteSospese === 1 ? "voce sospesa" : "voci sospese"}
          </span>
        ) : (
          <span className="font-normal text-slate-400">se il cliente ci blocca o ci fermiamo noi</span>
        )}
        {!qualcosa && <span className="ml-auto text-slate-400">{aperto ? "chiudi" : "apri"}</span>}
      </button>

      {mostra && (
        <div className="space-y-2 border-t border-amber-100 px-3 py-2">
          {/* il preventivo intero */}
          <div className="flex flex-wrap items-center gap-2">
            {tutto ? (
              <>
                <span className="font-semibold text-amber-900">⏸ Tutto il preventivo:</span>
                <Da s={tutto} />
                <button
                  type="button"
                  onClick={() => riprendi(p.id)}
                  className={cn(bottone, "ml-auto text-emerald-700 ring-emerald-300")}
                >
                  <PlayCircle className="h-3.5 w-3.5" /> Riprendi tutto
                </button>
              </>
            ) : chiede === "tutto" ? (
              <ChiediMotivo
                cosa="tutto il preventivo"
                onAnnulla={() => setChiede(null)}
                onConferma={(m) => {
                  sospendi(p.id, m);
                  setChiede(null);
                }}
              />
            ) : (
              <button
                type="button"
                onClick={() => setChiede("tutto")}
                className={cn(bottone, "text-amber-800 ring-amber-300")}
              >
                <PauseCircle className="h-3.5 w-3.5" /> Sospendi tutto il preventivo
              </button>
            )}
          </div>

          {/* voce per voce */}
          {!tutto && (
            <ul className="divide-y divide-amber-100 rounded-md bg-white ring-1 ring-slate-200">
              {voci.map((v) => (
                <li key={v.k} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 py-1.5">
                  <span className={cn("min-w-40 flex-1 font-medium", v.sospesa ? "text-amber-900" : "text-slate-800")}>
                    {v.sospesa && "⏸ "}
                    {v.nome}
                    <span className="ml-1.5 font-normal text-slate-400">
                      {v.progetti} {v.progetti === 1 ? "progetto" : "progetti"}
                    </span>
                  </span>
                  {v.sospesa ? (
                    <>
                      <Da s={v.sospesa} />
                      <button
                        type="button"
                        onClick={() => riprendi(p.id, v.k)}
                        className={cn(bottone, "text-emerald-700 ring-emerald-300")}
                      >
                        <PlayCircle className="h-3.5 w-3.5" /> Riprendi
                      </button>
                    </>
                  ) : chiede === v.k ? (
                    <ChiediMotivo
                      cosa={`«${v.nome}»`}
                      onAnnulla={() => setChiede(null)}
                      onConferma={(m) => {
                        sospendi(p.id, m, v.k);
                        setChiede(null);
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setChiede(v.k)}
                      className={cn(bottone, "text-slate-700 ring-slate-300")}
                    >
                      <PauseCircle className="h-3.5 w-3.5" /> Sospendi
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <p className="text-[11px] text-slate-500">
            I progetti sospesi non si vedono più in sveglia, calendario, avvisi e report di
            avanzamento. Non si cancella niente: step fatti, tempi e note restano, i report
            statistici (ore, redditività) li contano come prima, e con «Riprendi» tornano
            com&apos;erano.
          </p>
          {storico.length > 0 && (
            <p className="text-[11px] text-slate-500">
              <span className="font-medium">Sospensioni passate: </span>
              {storico
                .map(
                  ({ s, cosa }) =>
                    `${cosa} dal ${giorno(s.dal)} al ${giorno(s.al)}${s.motivo ? ` (${s.motivo})` : ""}`,
                )
                .join(" · ")}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
