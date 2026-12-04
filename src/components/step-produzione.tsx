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
import { NotaStepDaScrivere, NotaProgettoDaScrivere } from "@/components/nota-preventivo-step";
import { RINOMINE_STEP } from "@/lib/sistemazione-step";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { getServizioByCodice, sezioniDi, useServizi } from "@/lib/servizi-store";
import {
  inAttesaProduzione,
  passaInProduzione,
  updateInviato,
  impostaStepEscluso,
  noteDellaVoce,
  stepEsclusiDellaVoce,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import { ricorrenteMensileDi } from "@/lib/servizi-store";
import {
  aggiornaStepDaiProdotti,
  applicaStepEsclusi,
  chiaveStep,
  useLavori,
  type CambioStep,
} from "@/lib/lavori-store";

const bottone =
  "rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50";

/** Chi cambia gli step di un preventivo: la Proprietà e gli Operativi
 *  (17/11/2026, richiesta dell'utente: «possano entrare nella zona preventivi
 *  per cambiare gli step se serve»). I prezzi restano nascosti a loro. */
const puoCambiareStep = (role: string) => role === "admin" || role === "operativo";

/**
 * I PROGETTI DEL PREVENTIVO, UNO PER VOCE (04/12/2026, richiesta dell'utente:
 * «ci siano tutti i progetti come da preventivo, non mi raggruppare»). Due
 * voci con lo stesso prodotto (Mobil Plastic: Impaginazione Professional e
 * Horeca) sono due progetti, ognuno coi suoi step tolti e le sue note
 * (`rigaId`); una voce sola col suo prodotto resta com'era (scelte del
 * prodotto, `rigaId` vuoto), così nessuna nota già scritta si sposta.
 */
function prodottiDi(p: PreventivoInviato) {
  const righe = (p.righe ?? []).filter((r) => r.codice);
  return righe.map((r, i) => {
    const s = getServizioByCodice(r.codice);
    const sezioni = s ? sezioniDi(s) : [];
    const doppio = righe.filter((x) => x.codice === r.codice).length > 1;
    return {
      chiave: r.id ?? `${r.codice}#${i}`,
      codice: r.codice,
      rigaId: doppio ? r.id : undefined,
      nome: r.nome || s?.nome || r.codice,
      prodotto: s?.nome ?? r.nome,
      id: s?.id,
      sezioni,
      quanti: sezioni.reduce((n, x) => n + x.step.length, 0),
    };
  });
}

/** Sotto il nome della voce: il prodotto, se si chiama diversamente. */
function ProdottoDellaVoce({ nome, prodotto }: { nome: string; prodotto: string }) {
  if (!prodotto || prodotto === nome) return null;
  return <span className="basis-full text-[11px] text-slate-500">prodotto: {prodotto}</span>;
}

export function ControlloStepProduzione({ p }: { p: PreventivoInviato }) {
  useServizi(); // gli step corretti nella scheda del prodotto si vedono subito
  const { role } = useRole();
  const [esito, setEsito] = useState("");
  const [conferma, setConferma] = useState(false);
  if (!inAttesaProduzione(p)) return null;
  const prodotti = prodottiDi(p);
  const toltiDi = (x: { codice: string; rigaId?: string }) =>
    stepEsclusiDellaVoce(p, x.codice, x.rigaId).length;
  const admin = role === "admin";
  // le spunte degli step: Proprietà e Operativi (17/11/2026); passare in
  // produzione resta della Proprietà
  const step = puoCambiareStep(role);

  return (
    <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
      <div className="font-semibold">⏳ Step da verificare prima della sveglia</div>
      <p className="leading-snug">
        Il preventivo è accettato, ma i progetti non sono ancora nella sveglia.
        Guardate gli step di ogni prodotto qui sotto e <strong>togliete la
        spunta a quelli che per questo cliente non servono</strong>: nei suoi
        progetti non compariranno (nella sveglia non si vedono e non si
        contano; si rimettono da qui, anche dopo). Il prodotto e gli altri
        preventivi non cambiano. Se invece uno step è sbagliato per tutti,
        correggetelo con «Modifica gli step». Quando è tutto a posto, «Ok,
        passa in produzione».
      </p>
      <p className="leading-snug">
        Qui c&apos;è <strong>un progetto per ogni voce</strong> del preventivo: se lo
        stesso prodotto è in più voci, ognuna ha le sue spunte e le sue note.
        «Modifica gli step» invece cambia il prodotto, quindi vale per tutte le
        sue voci e per tutti i clienti.
      </p>
      {/* LE SCADENZE DELLE VOCI (06/11/2026): i progetti nascono con questa
          data in sveglia; gli operativi la possono poi cambiare */}
      <ScadenzeDelleVoci p={p} />
      <div className="space-y-1">
        {prodotti.map((x) => (
          <details key={x.chiave} className="rounded-md border border-amber-200 bg-white">
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-2.5 py-1.5 text-slate-800">
              <span className="font-medium">{x.nome}</span>
              <span className={cn("text-[11px]", x.quanti ? "text-slate-500" : "font-semibold text-red-700")}>
                {x.quanti ? `${x.quanti} step` : "nessuno step"}
                {toltiDi(x) > 0 && (
                  <span className="ml-1 font-semibold text-amber-800">
                    · {toltiDi(x)} {toltiDi(x) === 1 ? "tolto" : "tolti"} per questo cliente
                  </span>
                )}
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
              <ProdottoDellaVoce nome={x.nome} prodotto={x.prodotto} />
            </summary>
            <div className="space-y-1.5 border-t border-amber-100 px-3 py-2 text-slate-700">
              {/* la nota sul progetto intero: della Proprietà (27/11/2026) */}
              <NotaProgettoDaScrivere p={p} codice={x.codice} rigaId={x.rigaId} puoScrivere={admin} />
              {x.sezioni.map((s) => (
                <div key={s.id}>
                  <div className="text-[11px] font-semibold text-slate-500">
                    {s.nome}
                    {s.bloccante ? " · bloccante" : ""}
                  </div>
                  <ul className="space-y-0.5">
                    {s.step.map((t, i) => {
                      const k = chiaveStep(s.nome, t);
                      const tolto = stepEsclusiDellaVoce(p, x.codice, x.rigaId).includes(k);
                      return (
                        <li key={i}>
                          <label className="flex cursor-pointer items-start gap-1.5">
                            <input
                              type="checkbox"
                              checked={!tolto}
                              disabled={!step}
                              onChange={(e) => impostaStepEscluso(p.id, x.codice, k, !e.target.checked, x.rigaId)}
                              className="mt-0.5"
                            />
                            <span className={cn(tolto && "text-slate-400 line-through")}>
                              {t}
                              {tolto && (
                                <span className="ml-1 text-[10px] font-medium no-underline">
                                  (non previsto)
                                </span>
                              )}
                            </span>
                          </label>
                          {/* la nota per chi lavorerà lo step, solo per
                              questo cliente (20/11/2026) */}
                          <NotaStepDaScrivere p={p} codice={x.codice} rigaId={x.rigaId} sezione={s.nome} testo={t} puoScrivere={admin} />
                        </li>
                      );
                    })}
                  </ul>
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
  // gli step nuovi da NON aggiungere (nascono «non previsti»): codice|chiave
  const [togli, setTogli] = useState<Set<string>>(new Set());
  const apriAnteprima = () => {
    const a = aggiornaStepDaiProdotti(p.id, true, RINOMINE_STEP);
    const gia = new Set<string>();
    for (const c of a)
      for (const k of c.chiaviAggiunti ?? [])
        if (
          stepEsclusiDellaVoce(p, c.servizioCodice, lavori.find((l) => l.id === c.lavoroId)?.rigaId).includes(k)
        )
          gia.add(`${c.servizioCodice}|${k}`);
    setTogli(gia);
    setAnteprima(a);
  };
  const [esito, setEsito] = useState("");
  // anche gli Operativi cambiano gli step (17/11/2026, richiesta dell'utente)
  if (!puoCambiareStep(role) || inAttesaProduzione(p)) return null;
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
                apriAnteprima();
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
                nuovi (togli la spunta a quelli che per questo cliente non servono),
                −{somma(anteprima, "tolti")} tolti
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
                    {c.aggiunti.map((t, i) => {
                      const k = `${c.servizioCodice}|${c.chiaviAggiunti?.[i] ?? ""}`;
                      const no = togli.has(k);
                      return (
                        <label key={`a${i}`} className="flex cursor-pointer items-start gap-1.5">
                          <input
                            type="checkbox"
                            checked={!no}
                            onChange={(e) =>
                              setTogli((x) => {
                                const n = new Set(x);
                                if (e.target.checked) n.delete(k);
                                else n.add(k);
                                return n;
                              })
                            }
                            className="mt-0.5"
                          />
                          <span className={no ? "text-slate-400 line-through" : "text-emerald-700"}>
                            + {t}
                            {no && <span className="ml-1 text-[10px] no-underline">(non previsto)</span>}
                          </span>
                        </label>
                      );
                    })}
                    {(c.rinominati ?? []).map((t, i) => (
                      <div key={`r${i}`} className="text-sky-700">~ {t} <span className="text-[10px]">(stesso step, nome nuovo)</span></div>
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
                    // prima la scelta (vale per tutti i giri di quel prodotto),
                    // poi l'aggiornamento, che la legge
                    const viste = new Set<string>();
                    for (const c of anteprima)
                      (c.chiaviAggiunti ?? []).forEach((k) => {
                        const kk = `${c.servizioCodice}|${k}`;
                        if (viste.has(kk) || !c.servizioCodice) return;
                        viste.add(kk);
                        impostaStepEscluso(p.id, c.servizioCodice, k, togli.has(kk));
                      });
                    const fatti = aggiornaStepDaiProdotti(p.id, false, RINOMINE_STEP);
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

/**
 * GLI STEP PER QUESTO CLIENTE, DOPO IL PASSAGGIO IN PRODUZIONE (10/11/2026,
 * richiesta dell'utente): le stesse spunte del controllo prima della
 * sveglia. Togliendo una spunta lo step sparisce dai progetti ancora aperti
 * (solo dove nessuno l'ha toccato); rimettendola torna da fare. Nella
 * sveglia gli step tolti non si vedono: si decide tutto da qui.
 */
export function StepDelCliente({ p }: { p: PreventivoInviato }) {
  useServizi();
  useLavori();
  const { role } = useRole();
  const [aperto, setAperto] = useState(false);
  const [esito, setEsito] = useState("");
  // anche gli Operativi cambiano gli step (17/11/2026, richiesta dell'utente)
  if (!puoCambiareStep(role) || inAttesaProduzione(p)) return null;
  const prodotti = prodottiDi(p).filter((x) => x.quanti > 0);
  if (prodotti.length === 0) return null;
  // un progetto per voce (04/12/2026): tolti e note si contano per voce
  const toltiDi = (x: { codice: string; rigaId?: string }) =>
    stepEsclusiDellaVoce(p, x.codice, x.rigaId).length;
  const tolti = prodotti.reduce((n, x) => n + toltiDi(x), 0);
  // le note degli step si scrivono anche a lavori in corso (20/11/2026)
  const noteDi = (x: { codice: string; rigaId?: string }) => noteDellaVoce(p, x.codice, x.rigaId);
  const note = prodotti.reduce((n, x) => n + noteDi(x), 0);
  const progetti = (n: number) => (n === 1 ? "1 progetto aperto" : `${n} progetti aperti`);
  const cambia = (
    x: { codice: string; rigaId?: string },
    chiave: string,
    togli: boolean,
    testo: string,
  ) => {
    impostaStepEscluso(p.id, x.codice, chiave, togli, x.rigaId);
    const e = applicaStepEsclusi(p.id);
    setEsito(
      togli
        ? `«${testo}» tolto per questo cliente${e.tolti ? `: via da ${progetti(e.tolti)}` : ""}${e.tenuti ? ` · resta in ${e.tenuti} dove è già stato lavorato` : ""}.`
        : `«${testo}» rimesso${e.riattivati ? `: torna da fare in ${progetti(e.riattivati)}` : ""}.`,
    );
  };
  return (
    <div className="rounded-lg border border-slate-200 bg-white text-xs">
      <button
        type="button"
        onClick={() => setAperto((v) => !v)}
        className="flex w-full flex-wrap items-center gap-2 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
      >
        <ListChecks className="h-4 w-4 text-slate-400" />
        Step e note per questo cliente
        <span className="font-normal text-slate-500">
          {tolti > 0 ? `· ${tolti} ${tolti === 1 ? "tolto" : "tolti"}` : "· tutti quelli dei prodotti"}
        </span>
        {note > 0 && (
          <span className="rounded-full bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-800">
            {note} {note === 1 ? "nota" : "note"}
          </span>
        )}
        <span className="ml-auto text-slate-400">{aperto ? "chiudi" : "apri"}</span>
      </button>
      {aperto && (
        <div className="space-y-2 border-t border-slate-100 px-3 py-2.5 text-slate-700">
          <p className="leading-snug">
            Togli la spunta agli step che per questo cliente non servono: spariscono
            dai suoi progetti ancora aperti (solo dove nessuno li ha toccati; quelli
            già lavorati restano). Rimettendo la spunta tornano da fare. Il prodotto e
            gli altri preventivi non cambiano.
          </p>
          <p className="leading-snug">
            Le <strong>note viola</strong> (su tutto il progetto o su un solo step) le scrive
            la Proprietà: valgono solo per questo cliente e nella sveglia compare l&apos;icona
            viola. Si scrivono anche <strong>direttamente dalla sveglia</strong>, con
            l&apos;iconcina accanto al progetto o allo step; qui con «nota sul progetto» in
            cima a ogni prodotto e «nota» sotto ogni step. La «nota sul progetto» scritta
            qui vale per <strong>tutti</strong> i progetti di quella voce (nei canoni, tutti
            i mesi); quella scritta dalla sveglia vale solo per quel progetto. Ogni voce del
            preventivo ha le sue spunte e le sue note, anche se il prodotto è lo stesso.
          </p>
          {esito && <p className="font-medium text-emerald-700">{esito}</p>}
          {prodotti.map((x) => (
            <details key={x.chiave} className="rounded-md border border-slate-200">
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-2.5 py-1.5 text-slate-800">
                <span className="font-medium">{x.nome}</span>
                <span className="text-[11px] text-slate-500">
                  {x.quanti} step
                  {toltiDi(x) > 0 && (
                    <span className="ml-1 font-semibold text-amber-800">
                      · {toltiDi(x)} {toltiDi(x) === 1 ? "tolto" : "tolti"}
                    </span>
                  )}
                  {noteDi(x) > 0 && (
                    <span className="ml-1 font-semibold text-violet-700">
                      · {noteDi(x)} {noteDi(x) === 1 ? "nota" : "note"}
                    </span>
                  )}
                </span>
                <ProdottoDellaVoce nome={x.nome} prodotto={x.prodotto} />
              </summary>
              <div className="space-y-1.5 border-t border-slate-100 px-3 py-2">
                {/* la nota sul progetto intero: della Proprietà (27/11/2026) */}
                <NotaProgettoDaScrivere p={p} codice={x.codice} rigaId={x.rigaId} puoScrivere={role === "admin"} />
                {x.sezioni.map((sz) => (
                  <div key={sz.id}>
                    <div className="text-[11px] font-semibold text-slate-500">{sz.nome}</div>
                    <ul className="space-y-0.5">
                      {sz.step.map((t, i) => {
                        const k = chiaveStep(sz.nome, t);
                        const tolto = stepEsclusiDellaVoce(p, x.codice, x.rigaId).includes(k);
                        return (
                          <li key={i}>
                            <label className="flex cursor-pointer items-start gap-1.5">
                              <input
                                type="checkbox"
                                checked={!tolto}
                                onChange={(e) => cambia(x, k, !e.target.checked, t)}
                                className="mt-0.5"
                              />
                              <span className={cn(tolto && "text-slate-400 line-through")}>{t}</span>
                            </label>
                            <NotaStepDaScrivere p={p} codice={x.codice} rigaId={x.rigaId} sezione={sz.nome} testo={t} puoScrivere={role === "admin"} />
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
