"use client";

// 🧰 GLI STEP DEI PRODOTTI E LA SVEGLIA (05/11/2026, richiesta dell'utente).
//  · ControlloStepProduzione: un preventivo appena accettato aspetta qui.
//    Si guardano gli step di ogni suo prodotto, si correggono nella scheda
//    del prodotto, e un amministratore lo «passa in produzione»: solo
//    allora i progetti nascono nella sveglia, con gli step giusti.
//  · AggiornaStepCommessa: per i preventivi già in produzione, porta nei
//    progetti aperti gli step corretti dei prodotti — solo dove serve,
//    dopo aver visto cosa cambia.
import { useState } from "react";
import Link from "next/link";
import { ListChecks } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { getServizioByCodice, sezioniDi, useServizi } from "@/lib/servizi-store";
import {
  inAttesaProduzione,
  passaInProduzione,
  updateInviato,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import { ricorrenteMensileDi } from "@/lib/servizi-store";
import {
  aggiornaStepDaiProdotti,
  useLavori,
  type CambioStep,
} from "@/lib/lavori-store";

const bottone =
  "rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50";

/** I prodotti del preventivo, una volta sola ciascuno, coi loro step. */
function prodottiDi(p: PreventivoInviato) {
  const visti = new Set<string>();
  return (p.righe ?? [])
    .filter((r) => r.codice && !visti.has(r.codice) && visti.add(r.codice))
    .map((r) => {
      const s = getServizioByCodice(r.codice);
      const sezioni = s ? sezioniDi(s) : [];
      return {
        codice: r.codice,
        nome: s?.nome ?? r.nome,
        id: s?.id,
        sezioni,
        quanti: sezioni.reduce((n, x) => n + x.step.length, 0),
      };
    });
}

export function ControlloStepProduzione({ p }: { p: PreventivoInviato }) {
  useServizi(); // gli step corretti nella scheda del prodotto si vedono subito
  const { role } = useRole();
  const [esito, setEsito] = useState("");
  const [conferma, setConferma] = useState(false);
  if (!inAttesaProduzione(p)) return null;
  const prodotti = prodottiDi(p);
  const admin = role === "admin";

  return (
    <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
      <div className="font-semibold">⏳ Step da verificare prima della sveglia</div>
      <p className="leading-snug">
        Il preventivo è accettato, ma i progetti non sono ancora nella sveglia.
        Guardate gli step di ogni prodotto qui sotto: se qualcosa non va,
        correggetelo con «Modifica gli step» (si apre la scheda del prodotto).
        Quando è tutto a posto, «Ok, passa in produzione»: i progetti nascono
        con gli step come sono in quel momento.
      </p>
      {/* LE SCADENZE DELLE VOCI (06/11/2026): i progetti nascono con questa
          data in sveglia; gli operativi la possono poi cambiare */}
      <ScadenzeDelleVoci p={p} />
      <div className="space-y-1">
        {prodotti.map((x) => (
          <details key={x.codice} className="rounded-md border border-amber-200 bg-white">
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-2.5 py-1.5 text-slate-800">
              <span className="font-medium">{x.nome}</span>
              <span className={cn("text-[11px]", x.quanti ? "text-slate-500" : "font-semibold text-red-700")}>
                {x.quanti ? `${x.quanti} step` : "nessuno step"}
              </span>
              {x.id && (
                <Link
                  href={`/prodotti?apri=${x.id}`}
                  target="_blank"
                  onClick={(e) => e.stopPropagation()}
                  className="ml-auto text-[11px] font-semibold text-blue-700 underline"
                >
                  Modifica gli step
                </Link>
              )}
            </summary>
            <div className="space-y-1.5 border-t border-amber-100 px-3 py-2 text-slate-700">
              {x.sezioni.map((s) => (
                <div key={s.id}>
                  <div className="text-[11px] font-semibold text-slate-500">
                    {s.nome}
                    {s.bloccante ? " · bloccante" : ""}
                  </div>
                  <ol className="ml-4 list-decimal">
                    {s.step.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </details>
        ))}
      </div>
      {admin ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {!conferma ? (
            <button
              type="button"
              onClick={() => {
                setEsito("");
                setConferma(true);
              }}
              className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
            >
              Ok, passa in produzione
            </button>
          ) : (
            <>
              <span className="font-medium">
                I progetti nascono adesso nella sveglia, con questi step. Confermi?
              </span>
              <button
                type="button"
                onClick={() => {
                  const r = passaInProduzione(p.id);
                  setConferma(false);
                  setEsito(
                    r.ostacolo
                      ? `⚠️ ${r.ostacolo}`
                      : `✓ In produzione: ${r.creati} progetti nella sveglia ⏰`,
                  );
                }}
                className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
              >
                Sì, confermo
              </button>
              <button type="button" onClick={() => setConferma(false)} className={bottone}>
                Annulla
              </button>
            </>
          )}
        </div>
      ) : (
        <p className="font-medium">Lo passa in produzione un amministratore.</p>
      )}
      {esito && <p className="font-medium">{esito}</p>}
    </div>
  );
}

/** Una data per ogni voce una tantum, già compilata con la sua o con la
 *  «Scadenza esecuzione lavori». Cambiandola si scrive sulla voce. */
function ScadenzeDelleVoci({ p }: { p: PreventivoInviato }) {
  const voci = (p.righe ?? []).filter((r) => {
    const s = getServizioByCodice(r.codice);
    return r.id && !(s && ricorrenteMensileDi(s));
  });
  if (voci.length === 0) return null;
  const cambia = (id: string, giorno: string) =>
    updateInviato(p.id, {
      righe: p.righe.map((r) =>
        r.id === id
          ? { ...r, scadenza: giorno ? new Date(`${giorno}T12:00:00`).toISOString() : undefined }
          : r,
      ),
    });
  return (
    <div className="rounded-md border border-amber-200 bg-white px-2.5 py-2">
      <div className="mb-1 text-[11px] font-semibold text-slate-700">
        Scadenza di ogni voce
        <span className="ml-1 font-normal text-slate-500">
          (facoltativa: chi non la sa la lascia vuota, e in sveglia resta «quando?»)
        </span>
      </div>
      <div className="grid gap-1 sm:grid-cols-2">
        {voci.map((r) => (
          <label key={r.id} className="flex items-center justify-between gap-2 text-xs text-slate-700">
            <span className="min-w-0 truncate">{r.nome}</span>
            <input
              type="date"
              value={(r.scadenza ?? "").slice(0, 10)}
              onChange={(e) => cambia(r.id!, e.target.value)}
              className="input w-auto py-0.5 text-xs"
              aria-label={`Scadenza di ${r.nome}`}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

export function AggiornaStepCommessa({ p }: { p: PreventivoInviato }) {
  useServizi();
  const lavori = useLavori();
  const { role } = useRole();
  const [aperto, setAperto] = useState(false);
  const [anteprima, setAnteprima] = useState<CambioStep[] | null>(null);
  const [esito, setEsito] = useState("");
  if (role !== "admin" || inAttesaProduzione(p)) return null;
  if (!lavori.some((l) => l.preventivoId === p.id)) return null;

  const somma = (c: CambioStep[], k: "aggiunti" | "tolti" | "tenuti") =>
    c.reduce((n, x) => n + x[k].length, 0);

  return (
    <div className="rounded-lg border border-slate-200 bg-white text-xs">
      <button
        type="button"
        onClick={() => setAperto((v) => !v)}
        className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
      >
        <ListChecks className="h-4 w-4 text-slate-400" />
        Aggiorna gli step dai prodotti
        <span className="font-normal text-slate-500">
          · porta nei progetti aperti gli step corretti nei prodotti
        </span>
        <span className="ml-auto text-slate-400">{aperto ? "chiudi" : "apri"}</span>
      </button>
      {aperto && (
        <div className="space-y-2 border-t border-slate-100 px-3 py-2.5 text-slate-700">
          <p className="leading-snug">
            Per i progetti ancora aperti di questo preventivo, gli step diventano
            quelli dei prodotti come sono adesso. Gli step già fatti, con tempo o
            con note restano come sono; quelli nuovi si aggiungono da fare; quelli
            che il prodotto non ha più vanno via solo se nessuno li ha toccati. Gli
            step nati da un piano o da un «Duplica», i progetti chiusi e i report
            non si toccano. Prima di cambiare qualcosa vedete l&apos;elenco.
          </p>
          {anteprima == null ? (
            <button
              type="button"
              onClick={() => {
                setEsito("");
                setAnteprima(aggiornaStepDaiProdotti(p.id, true));
              }}
              className={bottone}
            >
              Guarda cosa cambierebbe
            </button>
          ) : anteprima.length === 0 ? (
            <p className="font-medium text-emerald-700">
              ✓ Gli step dei progetti sono già uguali a quelli dei prodotti: niente da
              aggiornare.
            </p>
          ) : (
            <>
              <p className="font-medium">
                {anteprima.length} progetti da aggiornare: +{somma(anteprima, "aggiunti")} step
                nuovi, −{somma(anteprima, "tolti")} tolti
                {somma(anteprima, "tenuti") > 0
                  ? `, ${somma(anteprima, "tenuti")} tenuti perché già lavorati`
                  : ""}
                .
              </p>
              <div className="max-h-72 space-y-1.5 overflow-y-auto">
                {anteprima.map((c) => (
                  <div key={c.lavoroId} className="rounded-md bg-slate-50 px-2.5 py-1.5">
                    <div className="font-medium text-slate-800">
                      {c.titolo}
                      {c.giro && <span className="font-normal text-slate-500"> · {c.giro}</span>}
                    </div>
                    {c.aggiunti.map((t, i) => (
                      <div key={`a${i}`} className="text-emerald-700">+ {t}</div>
                    ))}
                    {c.tolti.map((t, i) => (
                      <div key={`t${i}`} className="text-red-700 line-through">− {t}</div>
                    ))}
                    {c.tenuti.map((t, i) => (
                      <div key={`k${i}`} className="text-amber-700">
                        = {t} <span className="text-[10px]">(resta: già lavorato)</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const fatti = aggiornaStepDaiProdotti(p.id);
                    setAnteprima(null);
                    setEsito(`✓ Step aggiornati in ${fatti.length} progetti.`);
                  }}
                  className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                >
                  Sì, aggiorna
                </button>
                <button type="button" onClick={() => setAnteprima(null)} className={bottone}>
                  Annulla
                </button>
              </div>
            </>
          )}
          {esito && <p className="font-medium text-emerald-700">{esito}</p>}
        </div>
      )}
    </div>
  );
}
