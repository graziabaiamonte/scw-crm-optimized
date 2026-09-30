"use client";

// I PEZZI DEI PIANI DELLE CAMPAGNE PUBBLICITARIE (01/10/2026).
// ① Il riquadro delle IMPOSTAZIONI (Google, Meta, LinkedIn): budget, date,
//    strategia di offerta, landing page, località, note. Durata e budget al
//    giorno li calcola il CRM.
// ② Le SEZIONI della campagna Google: una riga per sezione fissa, gli
//    elementi uno per riga di testo, col controllo dei limiti di Google.
//    Stato e note arrivano dalla pagina del piano, uguali agli altri piani:
//    il cliente approva sezione per sezione.
import { useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  updateCampagna,
  updateRigaPiano,
  type Piano,
  type RigaPiano,
} from "@/lib/piani-store";
import {
  SEZIONI_CAMPAGNA_GOOGLE,
  budgetAlGiorno,
  controllaSezione,
  euro,
  giorniCampagna,
  strategieDi,
} from "@/lib/piano-campagna";

const etichetta = "mb-0.5 block text-[11px] text-slate-500";

export function ImpostazioniCampagnaBox({ piano: p }: { piano: Piano }) {
  const c = p.campagna ?? {};
  const [nuovaLocalita, setNuovaLocalita] = useState("");
  const giorni = giorniCampagna(c);
  const alGiorno = budgetAlGiorno(c);
  const strategie = strategieDi(p.servizioNome);

  const aggiungiLocalita = () => {
    const v = nuovaLocalita.trim();
    if (!v) return;
    if (!(c.localita ?? []).some((x) => x.toLowerCase() === v.toLowerCase()))
      updateCampagna(p.id, { localita: [...(c.localita ?? []), v] });
    setNuovaLocalita("");
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        Impostazioni della campagna
      </p>
      <div className="grid grid-cols-2 gap-3 text-xs md:grid-cols-5">
        <label>
          <span className={etichetta}>Budget totale (€)</span>
          <input
            type="number"
            min={0}
            step="0.01"
            defaultValue={c.budget ?? ""}
            onBlur={(e) =>
              updateCampagna(p.id, {
                budget: e.target.value ? Number(e.target.value) : undefined,
              })
            }
            className="input py-1 text-xs"
          />
        </label>
        <label>
          <span className={etichetta}>Dal</span>
          <input
            type="date"
            value={c.dal ?? ""}
            onChange={(e) =>
              updateCampagna(p.id, { dal: e.target.value || undefined })
            }
            className="input py-1 text-xs"
          />
        </label>
        <label>
          <span className={etichetta}>Al</span>
          <input
            type="date"
            value={c.al ?? ""}
            min={c.dal}
            onChange={(e) =>
              updateCampagna(p.id, { al: e.target.value || undefined })
            }
            className="input py-1 text-xs"
          />
        </label>
        <div>
          <span className={etichetta}>Durata · al giorno</span>
          <div className="rounded-lg bg-slate-50 px-2 py-1.5 text-slate-700">
            {giorni ? `${giorni} giorni` : "—"}
            {alGiorno != null && (
              <>
                {" "}
                · <strong>{euro(alGiorno)}</strong>
              </>
            )}
            <span className="block text-[10px] text-slate-400">
              calcolato dal CRM
            </span>
          </div>
        </div>
        <label>
          <span className={etichetta}>Strategia di offerta</span>
          <select
            value={c.strategia ?? ""}
            onChange={(e) =>
              updateCampagna(p.id, { strategia: e.target.value || undefined })
            }
            className="input py-1 text-xs"
          >
            <option value="">—</option>
            {c.strategia && !strategie.includes(c.strategia) && (
              <option value={c.strategia}>{c.strategia}</option>
            )}
            {strategie.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="col-span-2">
          <span className={etichetta}>Landing page</span>
          <input
            type="url"
            defaultValue={c.landing ?? ""}
            onBlur={(e) => {
              const v = e.target.value.trim();
              const link = v && !/^https?:\/\//i.test(v) ? `https://${v}` : v;
              if (link !== v) e.target.value = link;
              updateCampagna(p.id, { landing: link || undefined });
            }}
            placeholder="https://…"
            className="input py-1 text-xs"
          />
        </label>
        <div className="col-span-2 md:col-span-3">
          <span className={etichetta}>
            Località (città, province, regioni, paesi)
          </span>
          <div className="flex flex-wrap items-center gap-1">
            {(c.localita ?? []).map((l) => (
              <span
                key={l}
                className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-[11px] text-white"
              >
                {l}
                <button
                  type="button"
                  onClick={() =>
                    updateCampagna(p.id, {
                      localita: (c.localita ?? []).filter((x) => x !== l),
                    })
                  }
                  aria-label={`Togli ${l}`}
                  className="text-slate-300 hover:text-white"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <input
              value={nuovaLocalita}
              onChange={(e) => setNuovaLocalita(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                aggiungiLocalita();
              }}
              onBlur={aggiungiLocalita}
              placeholder="＋ scrivi e premi Invio"
              className="w-44 rounded-full border border-dashed border-slate-300 px-2 py-0.5 text-[11px]"
            />
          </div>
        </div>
        <label className="col-span-2 md:col-span-5">
          <span className={etichetta}>Note sulla strategia</span>
          <textarea
            defaultValue={c.note ?? ""}
            onBlur={(e) =>
              updateCampagna(p.id, { note: e.target.value.trim() || undefined })
            }
            rows={1}
            placeholder="es. Massimizza clic all'inizio; se il tracking conversioni è attivo, Massimizza conversioni"
            className="input resize-y py-1 text-xs [field-sizing:content]"
          />
        </label>
      </div>
    </div>
  );
}

export function SezioniCampagnaGoogle({
  piano: p,
  cellaStato,
  cellaNote,
}: {
  piano: Piano;
  cellaStato: (r: RigaPiano) => ReactNode;
  cellaNote: (r: RigaPiano) => ReactNode;
}) {
  const righe = SEZIONI_CAMPAGNA_GOOGLE.flatMap((s) => {
    const r = p.righe.find((x) => x.argomento === s.nome);
    return r ? [{ s, r }] : [];
  });
  // righe scritte fuori dalle sezioni: non si butta niente di scritto
  const altre = p.righe.filter(
    (r) => !SEZIONI_CAMPAGNA_GOOGLE.some((s) => s.nome === r.argomento),
  );
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[900px] text-[11px]">
        <thead className="bg-slate-50 text-[9px] uppercase tracking-wide text-slate-400">
          <tr>
            <th className="w-44 px-2 py-1.5 text-left font-medium">Sezione</th>
            <th className="px-2 py-1.5 text-left font-medium">
              Elementi (uno per riga)
            </th>
            <th className="w-28 px-2 py-1.5 text-left font-medium">Stato</th>
            <th className="w-56 px-2 py-1.5 text-left font-medium">Note</th>
          </tr>
        </thead>
        <tbody>
          {righe.map(({ s, r }) => {
            const ctl = controllaSezione(s, r.contenuto);
            return (
              <tr key={r.id} className="border-t border-slate-100 align-top">
                <td className="px-2 py-2">
                  <p className="font-semibold text-slate-800">{s.nome}</p>
                  <p className="text-[10px] text-slate-400">
                    {s.quanti
                      ? `${ctl.elementi} di ${s.quanti}`
                      : `${ctl.elementi} ${ctl.elementi === 1 ? "elemento" : "elementi"}`}
                    {s.max ? ` · max ${s.max} caratteri` : ""}
                  </p>
                  <p className="text-[10px] text-slate-400">{s.aiuto}</p>
                </td>
                <td className="px-2 py-2">
                  <textarea
                    value={r.contenuto ?? ""}
                    onChange={(e) =>
                      updateRigaPiano(p.id, r.id, {
                        contenuto: e.target.value || undefined,
                      })
                    }
                    rows={3}
                    className={cn(
                      "input max-h-[28rem] min-h-[4.5em] resize-y px-1.5 py-1 text-[11px] leading-5 [field-sizing:content]",
                      (ctl.troppoLunghi.length > 0 || ctl.troppi) &&
                        "border-red-300",
                    )}
                  />
                  {ctl.troppoLunghi.length > 0 && (
                    <ul className="mt-0.5 space-y-0.5 text-[10px] text-red-600">
                      {ctl.troppoLunghi.map((t, i) => (
                        <li key={i}>
                          ⚠ «{t.testo}» {t.lunghezza}/{s.max}: Google lo
                          rifiuterebbe
                        </li>
                      ))}
                    </ul>
                  )}
                  {ctl.troppi && (
                    <p className="mt-0.5 text-[10px] text-red-600">
                      ⚠ Sono {ctl.elementi}: Google ne accetta al massimo{" "}
                      {s.quanti}.
                    </p>
                  )}
                </td>
                <td className="px-2 py-2">{cellaStato(r)}</td>
                <td className="px-2 py-2">{cellaNote(r)}</td>
              </tr>
            );
          })}
          {altre.map((r) => (
            <tr key={r.id} className="border-t border-slate-100 align-top">
              <td className="px-2 py-2 text-slate-500">
                {r.argomento || "Riga senza sezione"}
              </td>
              <td className="whitespace-pre-line px-2 py-2 text-slate-600">
                {r.contenuto}
              </td>
              <td className="px-2 py-2">{cellaStato(r)}</td>
              <td className="px-2 py-2">{cellaNote(r)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
