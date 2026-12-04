"use client";

// ⏳ CONTRATTI IN SCADENZA — la fascia in cima a ogni pagina (08/10/2026).
// L'utente li vuole «molto visibili»: non basta la campana. Ogni contratto
// dentro una soglia (90/60/30/7 giorni) compare qui al venditore e alla
// Proprietà, col colore che si scalda man mano che la data si avvicina.
// Da qui si segna la disdetta o si rinnova; «Visto» lo nasconde fino alla
// soglia successiva (è la stessa notifica della campana).
// Qui gira anche il RINNOVO AUTOMATICO dei contratti arrivati alla scadenza.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useChiSei, useTeam } from "@/lib/team-store";
import { useGruppi } from "@/lib/gruppi-store";
import {
  useArchivioPreventivi,
  statoPreventivo,
  fineContratto,
  fineScritta,
  mesiDelContratto,
  inizioGiri,
  completaProgettiDiPreventivo,
  giriExtraDi,
  correzioniGiri,
  partenzeVoci,
  impostaGiriExtra,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import {
  useLavori,
  sistemaMesiPassati,
  ricomponiSerie,
  singoliDaRendereMensili,
  unificaVociReport,
  STEP_REPORT,
  giroVuotoChiuso,
  progettoChiuso,
  type Lavoro,
  chiaveMese,
  etichettaMese,
  type ContrattoPerMesi,
  type EsitoMesiPassati,
} from "@/lib/lavori-store";
import { useNotifiche, segnaNotificaLetta } from "@/lib/notifiche-store";
import { SceltaDisdetta } from "@/components/scelta-disdetta";
import {
  contrattiInScadenza,
  generaAvvisiScadenza,
  rinnovaContratto,
  rinnovoAutomatico,
  daRinnovareDaSoli,
  destinatariScadenza,
  annullaUltimoRinnovo,
  segnaDisdetta,
  togliDisdetta,
  type SceltaDisdetta as SceltaDisdettaTipo,
  salvaDateContratto,
  giorniAllaFine,
  sogliaDi,
  termineDisdetta,
  cosaSuccede,
  giornoIso,
  fmtGiorno,
  DURATE_RINNOVO,
  type ContrattoInScadenza,
} from "@/lib/scadenze-contratti";

const STILE: Record<number, string> = {
  90: "border-amber-300 bg-amber-50 text-amber-900",
  60: "border-orange-400 bg-orange-50 text-orange-900",
  30: "border-red-400 bg-red-50 text-red-900",
  7: "border-red-700 bg-red-600 text-white",
};

/** Quante righe si vedono prima del «mostra tutti». */
const MAX_APERTI = 3;

/** Le durate da offrire per un rinnovo: prima quella di casa, poi 12/24/36. */
function durateDi(p: PreventivoInviato): number[] {
  const prima = p.rinnovoAutoMesi ?? p.durataMesi ?? 12;
  return [prima, ...DURATE_RINNOVO.filter((m) => m !== prima)];
}

export function AvvisiScadenzaContratti() {
  const chiSei = useChiSei();
  const team = useTeam();
  const gruppi = useGruppi();
  const preventivi = useArchivioPreventivi();
  const notifiche = useNotifiche(chiSei?.id ?? null);
  const [tutti, setTutti] = useState(false);
  const [esito, setEsito] = useState("");

  const elenco = chiSei
    ? contrattiInScadenza(preventivi, team, gruppi).filter((c) =>
        c.destinatari.includes(chiSei.id),
      )
    : [];
  // la chiave cambia solo quando cambia qualcosa che conta
  const firma = elenco.map((c) => c.chiave).join("|");

  useEffect(() => {
    if (!chiSei || elenco.length === 0) return;
    generaAvvisiScadenza(elenco, chiSei.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma, chiSei?.id]);

  // 🔁 IL RINNOVO AUTOMATICO: contratti arrivati alla scadenza, senza
  // disdetta. Ci prova il CRM di chi riceve gli avvisi; il lucchetto sul
  // database fa sì che lo faccia uno solo. Una volta per sessione e per
  // scadenza, anche se la pagina si ridisegna.
  const tentati = useRef(new Set<string>());
  const scaduti = chiSei
    ? daRinnovareDaSoli(preventivi).filter((p) =>
        destinatariScadenza(p, team, gruppi).includes(chiSei.id),
      )
    : [];
  const firmaScaduti = scaduti
    .map((p) => `${p.id}:${giornoIso(fineContratto(p)!)}`)
    .join("|");
  useEffect(() => {
    for (const p of scaduti) {
      const k = `${p.id}:${giornoIso(fineContratto(p)!)}`;
      if (tentati.current.has(k)) continue;
      tentati.current.add(k);
      void rinnovoAutomatico(p, team, gruppi).then((r) => {
        if (r)
          setEsito(
            `🔁 ${p.cliente}: contratto rinnovato in automatico per ${p.rinnovoAutoMesi} mesi${r.nuovaFine ? `, nuova scadenza ${fmtGiorno(r.nuovaFine)}` : ""}${r.aggiunti > 0 ? ` · ${r.aggiunti} mesi di lavoro aggiunti nella sveglia` : ""}.`,
          );
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firmaScaduti]);

  if (!chiSei) return null;
  const daVedere = elenco.filter((c) => {
    const n = notifiche.find((x) => x.id === c.chiave);
    return !n || !n.lettoDa.includes(chiSei.id);
  });
  if (daVedere.length === 0 && !esito) return null;
  const mostrati = tutti ? daVedere : daVedere.slice(0, MAX_APERTI);

  return (
    <div className="mb-3 space-y-1.5">
      {esito && (
        <div className="flex items-start justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
          <span>{esito}</span>
          <button
            type="button"
            onClick={() => setEsito("")}
            className="shrink-0 underline"
          >
            Chiudi
          </button>
        </div>
      )}
      {mostrati.map((c) => (
        <RigaScadenza
          key={c.chiave}
          c={c}
          onVisto={() => segnaNotificaLetta(c.chiave, chiSei.id)}
          onDisdetta={(scelta) => {
            const r = segnaDisdetta(c.preventivo, team, gruppi, scelta);
            setEsito(
              `✋ ${c.preventivo.cliente}: disdetta segnata, il contratto finisce il ${fmtGiorno(c.fine)} e non si rinnova${r.tolti > 0 ? ` · ${r.tolti} giri o lavori tolti dalla sveglia` : ""}${r.tenuti > 0 ? ` · ${r.tenuti} restano perché già cominciati: chiudeteli a mano` : ""}.`,
            );
          }}
          onRinnova={(mesi) => {
            const r = rinnovaContratto(c.preventivo, mesi, team, gruppi);
            setEsito(
              r.ostacolo
                ? `Rinnovato per ${mesi} mesi${r.nuovaFine ? ` (scade il ${fmtGiorno(r.nuovaFine)})` : ""}, ma i mesi nuovi non sono andati nella sveglia: ${r.ostacolo}`
                : `✓ ${c.preventivo.cliente}: rinnovato per ${mesi} mesi${r.nuovaFine ? `, nuova scadenza ${fmtGiorno(r.nuovaFine)}` : ""}${r.aggiunti > 0 ? ` · ${r.aggiunti} mesi di lavoro aggiunti nella sveglia` : ""}.`,
            );
          }}
        />
      ))}
      {daVedere.length > MAX_APERTI && (
        <button
          type="button"
          onClick={() => setTutti((v) => !v)}
          className="text-xs font-medium text-slate-600 underline"
        >
          {tutti
            ? "Mostra meno"
            : `Altri ${daVedere.length - MAX_APERTI} contratti in scadenza`}
        </button>
      )}
    </div>
  );
}

function RigaScadenza({
  c,
  onVisto,
  onDisdetta,
  onRinnova,
}: {
  c: ContrattoInScadenza;
  onVisto: () => void;
  onDisdetta: (scelta: SceltaDisdettaTipo) => void;
  onRinnova: (mesi: number) => void;
}) {
  // "disdetta" | numero di mesi del rinnovo | null
  const [conferma, setConferma] = useState<"disdetta" | number | null>(null);
  const p = c.preventivo;
  const auto = !!p.rinnovoAutoMesi;
  const forte = c.soglia === 7;
  const bottone = cn(
    "rounded-md px-2 py-1 text-[11px] font-semibold",
    forte
      ? "bg-white/20 text-white hover:bg-white/30"
      : "bg-white/80 text-slate-800 ring-1 ring-black/10 hover:bg-white",
  );
  const termine = termineDisdetta(c.fine);
  const giorniTermine = giorniAllaFine(termine);

  return (
    <div
      className={cn(
        "rounded-lg border-l-4 border px-3 py-2 text-xs shadow-sm",
        STILE[c.soglia],
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="min-w-0 flex-1">
          <span className="mr-1.5 rounded-full bg-black/10 px-1.5 py-0.5 text-[10px] font-bold uppercase">
            {c.giorni === 0 ? "oggi" : `${c.giorni} gg`}
          </span>
          Il contratto di <strong>{p.cliente}</strong>{" "}
          {c.giorni === 0 ? (
            <strong>scade OGGI</strong>
          ) : (
            <>
              scade il <strong>{fmtGiorno(c.fine)}</strong>
            </>
          )}
          {auto ? (
            <>
              {" "}
              e <strong>si rinnova da solo per {p.rinnovoAutoMesi} mesi</strong>{" "}
              se il cliente non dà disdetta
              <span className="opacity-75">
                {" "}
                · termine per la disdetta{" "}
                {giorniTermine === 0
                  ? "OGGI"
                  : giorniTermine > 0
                    ? `il ${fmtGiorno(termine)}`
                    : `passato (${fmtGiorno(termine)})`}
              </span>
            </>
          ) : (
            <span className="opacity-75"> · avviso dei {c.soglia} giorni</span>
          )}
        </span>
        {conferma == null ? (
          <span className="flex flex-wrap items-center gap-1">
            {auto && (
              <button
                type="button"
                onClick={() => setConferma("disdetta")}
                className={bottone}
              >
                Disdetta ricevuta
              </button>
            )}
            <span className="font-medium">
              {auto ? "Rinnova ora:" : "Rinnova:"}
            </span>
            {durateDi(p).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setConferma(m)}
                className={bottone}
              >
                {m} mesi
              </button>
            ))}
            <Link href={`/preventivi?apri=${p.id}`} className={bottone}>
              Apri
            </Link>
            <button type="button" onClick={onVisto} className={bottone}>
              Visto
            </button>
          </span>
        ) : conferma === "disdetta" ? (
          // la disdetta con la scelta dei lavori (05/11/2026)
          <SceltaDisdetta
            p={p}
            fine={c.fine}
            onAnnulla={() => setConferma(null)}
            onConferma={(scelta) => {
              onDisdetta(scelta);
              setConferma(null);
            }}
          />
        ) : (
          <span className="flex flex-wrap items-center gap-1">
            <span className="font-medium">
              {`Rinnovo di ${conferma} mesi: la scadenza si sposta e nascono i giri dei mesi nuovi. Confermi?`}
            </span>
            <button
              type="button"
              onClick={() => {
                onRinnova(conferma);
                setConferma(null);
              }}
              className={cn(
                bottone,
                "bg-emerald-600 text-white ring-0 hover:bg-emerald-700",
              )}
            >
              Sì, confermo
            </button>
            <button
              type="button"
              onClick={() => setConferma(null)}
              className={bottone}
            >
              Annulla
            </button>
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * SUPER ADMIN › CONTRATTI (08/10/2026): tutti i contratti accettati con le
 * loro date, quanti giri dovrebbero avere e quanti ne hanno. «Allinea»
 * aggiunge i giri che mancano e toglie SOLO quelli mai toccati (quelli già
 * lavorati restano, anche se oltre la fine: li valuta una persona).
 * Serve dopo aver corretto le date in blocco (blocco 75), ma resta utile
 * per controllare a colpo d'occhio.
 */
export function PannelloScadenzeContratti() {
  const preventivi = useArchivioPreventivi();
  const lavori = useLavori();
  const [esiti, setEsiti] = useState<Record<string, string>>({});
  const contratti = preventivi
    .filter((p) => statoPreventivo(p) === "accettato" && !!fineScritta(p))
    .map((p) => {
      // i giri già chiusi di mesi prima dell'ingresso nel CRM sono storia
      const da = inizioGiri(p);
      const storia = (l: Lavoro) =>
        !!da && !!l.mese && l.mese < chiaveMese(da) && progettoChiuso(l);
      const giri = lavori.filter(
        (l) => l.preventivoId === p.id && l.numeroGiro != null && !storia(l),
      );
      const serie = new Map<string, number>();
      for (const l of giri) {
        const k = `${l.servizioCodice}|${l.numeroPezzo ?? 1}`;
        serie.set(k, (serie.get(k) ?? 0) + 1);
      }
      const attesi = p.durataMesi ? mesiDelContratto(p) : 0;
      // per servizio: i giri in più e i canoni che partono dopo (04/12/2026)
      const correz = correzioniGiri(p);
      const attesiDi = (k: string) => attesi + (correz[k.split("|")[0]] ?? 0);
      // progetti intestati a un'altra azienda (preventivo cambiato dopo
      // l'accettazione): anche loro si sistemano con «Allinea»
      const altraAzienda = lavori.some(
        (l) =>
          l.preventivoId === p.id &&
          !!p.contattoId &&
          !!l.clienteId &&
          l.clienteId !== p.contattoId,
      );
      const fuori =
        [...serie.entries()].filter(([k, n]) => n !== attesiDi(k)).length +
        (altraAzienda ? 1 : 0) +
        // servizi diventati mensili dopo l'accettazione (progetto singolo)
        (p.durataMesi ? singoliDaRendereMensili(p.id).length : 0);
      return { p, fine: fineContratto(p)!, serie, attesiDi, fuori };
    })
    .sort((a, b) => a.fine.getTime() - b.fine.getTime());
  const daAllineare = contratti.filter((c) => c.fuori > 0);

  const allinea = (p: PreventivoInviato) => {
    const e = completaProgettiDiPreventivo(p.id);
    const testo = e.ostacolo
      ? `non allineato: ${e.ostacolo}`
      : [
          e.aggiunti + e.nati > 0 ? `+${e.aggiunti + e.nati}` : "",
          e.tolti > 0 ? `−${e.tolti}` : "",
          e.tenuti > 0 ? `${e.tenuti} tenuti (già lavorati)` : "",
        ]
          .filter(Boolean)
          .join(" · ") || "già a posto";
    setEsiti((x) => ({ ...x, [p.id]: testo }));
  };

  return (
    <div className="space-y-3">
      <ReportUnico />
      <SerieDaRicomporre preventivi={preventivi} />
      <MesiPassati preventivi={preventivi} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl text-xs text-slate-500">
          I contratti accettati con la loro scadenza. «Giri» dice per ogni
          canone quanti mesi ci sono nella sveglia contro quanti ne servono
          (dal mese in cui il contratto è entrato nel CRM al mese prima della
          fine). <strong>Allinea</strong> aggiunge quelli che mancano e toglie
          solo quelli che nessuno ha toccato.
        </p>
        {daAllineare.length > 0 && (
          <button
            type="button"
            onClick={() => daAllineare.forEach((c) => allinea(c.p))}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
          >
            Allinea tutti ({daAllineare.length})
          </button>
        )}
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-left text-slate-500">
            <tr>
              <th className="px-2 py-1.5">Cliente</th>
              <th className="px-2 py-1.5">Dal</th>
              <th className="px-2 py-1.5">Scade</th>
              <th className="px-2 py-1.5">Rinnovo</th>
              <th className="px-2 py-1.5">Giri (ci sono / servono)</th>
              <th className="px-2 py-1.5"></th>
            </tr>
          </thead>
          <tbody>
            {contratti.map(({ p, fine, serie, attesiDi, fuori }) => {
              const g = giorniAllaFine(fine);
              return (
                <tr key={p.id} className="border-t border-slate-100">
                  <td className="px-2 py-1.5 font-medium">
                    <Link
                      href={`/preventivi?apri=${p.id}`}
                      className="hover:underline"
                    >
                      {p.cliente}
                    </Link>
                  </td>
                  <td className="px-2 py-1.5">
                    {fmtGiorno(new Date(p.contrattoInizio ?? p.accettatoAt ?? p.data))}
                  </td>
                  <td
                    className={cn(
                      "px-2 py-1.5",
                      g < 0
                        ? "text-slate-400"
                        : g <= 30
                          ? "font-semibold text-red-700"
                          : g <= 90
                            ? "font-semibold text-amber-700"
                            : "",
                    )}
                  >
                    {fmtGiorno(fine)}
                  </td>
                  <td className="px-2 py-1.5">
                    {p.disdettaAt
                      ? "disdetta"
                      : p.rinnovoAutoMesi
                        ? `auto ${p.rinnovoAutoMesi} mesi`
                        : "—"}
                  </td>
                  <td className="px-2 py-1.5">
                    {serie.size === 0
                      ? "nessun canone"
                      : [...serie.entries()]
                          .map(([k, n]) => (
                            <span
                              key={k}
                              className={cn(
                                "mr-1.5 inline-block",
                                n !== attesiDi(k) && "font-semibold text-amber-700",
                              )}
                            >
                              {k.split("|")[0]} {n}/{attesiDi(k)}
                            </span>
                          ))}
                  </td>
                  <td className="px-2 py-1.5 text-right">
                    {esiti[p.id] ? (
                      <span className="text-emerald-700">{esiti[p.id]}</span>
                    ) : (
                      fuori > 0 && (
                        <button
                          type="button"
                          onClick={() => allinea(p)}
                          className="rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50"
                        >
                          Allinea
                        </button>
                      )
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * IL REPORT DIVENTA UN PROMEMORIA SOLO (09/10/2026): le voci report aperte e
 * mai iniziate passano al passo unico «Fare i report del mese». Il riquadro
 * c'è finché ce n'è qualcuna da trasformare.
 */
function ReportUnico() {
  // si ridisegna quando cambiano i progetti
  useLavori();
  const [fatto, setFatto] = useState("");
  const quante = unificaVociReport(false);
  if (quante === 0 && !fatto) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-200 bg-violet-50/60 p-3 text-xs text-violet-950">
      {quante > 0 ? (
        <>
          <p className="max-w-3xl">
            <strong>Report: un solo promemoria.</strong> {quante} voci «Report
            mensile» ancora da fare hanno un punto per servizio: diventano un
            passo solo, «{STEP_REPORT}». Quelle già iniziate restano com'erano.
          </p>
          <button
            type="button"
            onClick={() => {
              const n = unificaVociReport(true);
              setFatto(`✓ ${n} voci report trasformate nel promemoria unico.`);
            }}
            className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
          >
            Trasforma ({quante})
          </button>
        </>
      ) : (
        <p className="font-medium text-emerald-800">{fatto}</p>
      )}
    </div>
  );
}

/**
 * DUE SERIE SISTEMATE COME HA DETTO L'UTENTE (08/10/2026). Erano rimaste
 * fuori da «Mesi passati» perché avevano giri chiusi a mano e rimasti
 * vuoti, segnati su mesi che non tornavano:
 *  · Spatium, Gestione Social: via il giro «luglio 2026»; agosto e
 *    settembre restano fatti; da fare ottobre → luglio (10);
 *  · Decam, Gestione Social: via i 5 giri vuoti segnati «ottobre», il
 *    sesto resta come settembre fatto; da fare ottobre → luglio 2027 (10).
 * Si tolgono solo gusci vuoti. Fatto una volta, il riquadro sparisce.
 */
const DA_RICOMPORRE = [
  {
    preventivoId: "346810c7-db01-4379-827c-c9d3aa5896d4",
    codice: "SWGSMS1",
    cliente: "Spatium",
    cosa: "via il giro «luglio 2026» (vuoto); agosto e settembre restano fatti; da fare ottobre → luglio (10)",
    togli: (giri: Lavoro[]) =>
      giri.filter((l) => l.mese === "2026-07" && giroVuotoChiuso(l)),
    mese: (): Record<string, string> => ({}),
  },
  {
    preventivoId: "0ffea57e-29e0-40e2-a97d-ce00daef679d",
    codice: "SWGSMS1",
    cliente: "Decam",
    cosa: "via i 5 giri vuoti segnati «ottobre»; uno resta come settembre fatto; da fare ottobre → luglio 2027 (10)",
    togli: (giri: Lavoro[]) =>
      giri.filter((l) => l.mese === "2026-10" && giroVuotoChiuso(l)),
    mese: (giri: Lavoro[]): Record<string, string> => {
      const settembre = giri.find((l) => !l.mese && giroVuotoChiuso(l));
      return settembre ? { [settembre.id]: "2026-09" } : {};
    },
  },
];

function SerieDaRicomporre({ preventivi }: { preventivi: PreventivoInviato[] }) {
  const lavori = useLavori();
  const [fatto, setFatto] = useState("");
  const da = DA_RICOMPORRE.map((r) => {
    const giri = lavori.filter(
      (l) =>
        l.preventivoId === r.preventivoId &&
        l.servizioCodice === r.codice &&
        l.numeroGiro != null,
    );
    const p = preventivi.find((x) => x.id === r.preventivoId);
    return { r, giri, togli: r.togli(giri), mesi: p ? mesiDelContratto(p) : 0 };
  }).filter((x) => x.togli.length > 0 && x.mesi > 0);
  if (da.length === 0 && !fatto) return null;

  return (
    <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-xs text-sky-950">
      {da.length > 0 && (
        <>
          <p>
            <strong>Da sistemare come concordato:</strong>
          </p>
          <ul className="space-y-0.5">
            {da.map(({ r }) => (
              <li key={r.preventivoId}>
                <strong>{r.cliente}</strong> · Gestione Social: {r.cosa}
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              const esiti = da.map(({ r, giri, togli, mesi }) => {
                const e = ricomponiSerie({
                  preventivoId: r.preventivoId,
                  codice: r.codice,
                  togli: togli.map((l) => l.id),
                  mese: r.mese(giri),
                  mesi,
                });
                return `${r.cliente}: ${e.tolti} tolti, ${e.aggiunti} mesi aggiunti`;
              });
              setFatto(`✓ ${esiti.join(" · ")}.`);
            }}
            className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700"
          >
            Sistema queste serie
          </button>
        </>
      )}
      {fatto && <p className="font-medium text-emerald-800">{fatto}</p>}
    </div>
  );
}

/** I contratti con la loro finestra di giri nel CRM, per i mesi passati. */
function contrattiPerMesi(preventivi: PreventivoInviato[]): ContrattoPerMesi[] {
  return preventivi
    .filter(
      (p) =>
        statoPreventivo(p) === "accettato" &&
        !!p.contrattoFine &&
        !!p.durataMesi &&
        !!p.accettatoAt,
    )
    .map((p) => {
      const da = [p.accettatoAt!, p.contrattoInizio]
        .filter((x): x is string => !!x)
        .map((x) => new Date(x))
        .sort((a, b) => b.getTime() - a.getTime())[0];
      return {
        preventivoId: p.id,
        cliente: p.cliente,
        inizioGiri: chiaveMese(da),
        mesi: mesiDelContratto(p),
        // i giri in più e i canoni che partono dopo (04/12/2026)
        extra: correzioniGiri(p),
        partenze: Object.fromEntries(
          Object.entries(partenzeVoci(p)).map(([codice, x]) => [codice, x.mese]),
        ),
      };
    });
}

/**
 * I MESI PASSATI (08/10/2026): i giri dei mesi prima di questo, fatti
 * fuori dal CRM, si chiudono come fatti; ogni giro va al suo mese e quelli
 * in più (intatti) si tolgono. Prima si guarda cosa farebbe, poi si applica.
 */
function MesiPassati({ preventivi }: { preventivi: PreventivoInviato[] }) {
  const meseAperto = chiaveMese(new Date());
  const [anteprima, setAnteprima] = useState<EsitoMesiPassati[] | null>(null);
  const [fatto, setFatto] = useState("");
  // SOLO I CONTRATTI SCELTI (04/12/2026, richiesta dell'utente): si spuntano
  // quelli da sistemare, gli altri restano come sono
  const [scelti, setScelti] = useState<string[]>([]);
  const prova = () =>
    sistemaMesiPassati(contrattiPerMesi(preventivi), meseAperto, false);
  const daFare = anteprima?.filter((e) => !e.daGuardare) ?? [];
  // i contratti con qualcosa da fare, ognuno con le sue righe
  const contratti = [...new Map(daFare.map((e) => [e.preventivoId, e.cliente])).entries()]
    .map(([id, cliente]) => ({ id, cliente, righe: daFare.filter((e) => e.preventivoId === id) }))
    .sort((a, b) => a.cliente.localeCompare(b.cliente, "it", { sensitivity: "base" }));
  const scegli = (id: string) =>
    setScelti((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const daGuardare = anteprima?.filter((e) => e.daGuardare) ?? [];
  const riga = (e: EsitoMesiPassati) =>
    [
      e.chiusi ? `${e.chiusi} chius${e.chiusi === 1 ? "o" : "i"} come fatt${e.chiusi === 1 ? "o" : "i"}` : "",
      e.spostati ? `${e.spostati} spostati di mese` : "",
      e.rinumerati ? `${e.rinumerati} rinumerati sul loro mese` : "",
      e.tolti ? `${e.tolti} tolti (in più, mai toccati)` : "",
      e.tenuti ? `${e.tenuti} in più ma lavorati: restano` : "",
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-950">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="max-w-3xl">
          <strong>Mesi passati.</strong> I giri dei mesi prima di{" "}
          {etichettaMese(meseAperto)} — fatti fuori dal CRM — si chiudono come
          fatti (step «saltati», zero minuti: non contano nelle ore) e
          spariscono dalla sveglia. Ogni giro va al suo mese; quelli in più si
          tolgono solo se nessuno li ha toccati.
        </p>
        <button
          type="button"
          onClick={() => {
            setFatto("");
            setScelti([]);
            setAnteprima(prova());
          }}
          className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100"
        >
          Guarda cosa farebbe
        </button>
      </div>
      {anteprima && (
        <>
          {daFare.length === 0 && daGuardare.length === 0 && (
            <p>Niente da sistemare: è già tutto a posto.</p>
          )}
          {contratti.length > 0 && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">
                  Spunta i contratti da sistemare: gli altri non si toccano.
                </span>
                <button
                  type="button"
                  onClick={() => setScelti(contratti.map((c) => c.id))}
                  className="rounded px-1.5 py-0.5 text-amber-900 underline hover:bg-amber-100"
                >
                  tutti
                </button>
                <button
                  type="button"
                  onClick={() => setScelti([])}
                  className="rounded px-1.5 py-0.5 text-amber-900 underline hover:bg-amber-100"
                >
                  nessuno
                </button>
              </div>
              <ul className="space-y-1">
                {contratti.map((c) => (
                  <li key={c.id}>
                    <label className="flex cursor-pointer items-start gap-2 rounded-md bg-white/70 px-2 py-1 ring-1 ring-amber-200 hover:bg-white">
                      <input
                        type="checkbox"
                        checked={scelti.includes(c.id)}
                        onChange={() => scegli(c.id)}
                        className="mt-0.5"
                      />
                      <span>
                        <strong>{c.cliente}</strong>
                        {c.righe.map((e) => (
                          <span key={e.servizio} className="block">
                            {e.servizio}: {riga(e)}
                          </span>
                        ))}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </>
          )}
          {daGuardare.length > 0 && (
            <ul className="space-y-0.5 text-red-800">
              {daGuardare.map((e) => (
                <li key={`${e.preventivoId}${e.servizio}`}>
                  ⚠️ <strong>{e.cliente}</strong> · {e.servizio}: non lo tocco,{" "}
                  {e.daGuardare}
                </li>
              ))}
            </ul>
          )}
          {daFare.length > 0 && (
            <button
              type="button"
              disabled={scelti.length === 0}
              onClick={() => {
                const fatti = sistemaMesiPassati(
                  contrattiPerMesi(preventivi).filter((c) => scelti.includes(c.preventivoId)),
                  meseAperto,
                  true,
                );
                const n = fatti.reduce((t, e) => t + e.chiusi, 0);
                setAnteprima(null);
                setScelti([]);
                setFatto(
                  `✓ Fatto: ${n} giri dei mesi passati chiusi, ${fatti.reduce((t, e) => t + e.tolti, 0)} tolti perché in più.`,
                );
              }}
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {scelti.length === 0
                ? "Spunta almeno un contratto"
                : `Sì, chiudi i mesi passati di ${scelti.length} ${scelti.length === 1 ? "contratto" : "contratti"}`}
            </button>
          )}
        </>
      )}
      {fatto && <p className="font-medium text-emerald-800">{fatto}</p>}
    </div>
  );
}

const dataInput = (iso?: string) =>
  iso ? giornoIso(new Date(iso)) : "";
/** «2027-07-01» del campo data → ISO a mezzogiorno (niente salti di giorno
 *  col fuso orario). */
const daInput = (v: string) => {
  const [a, m, g] = v.split("-").map(Number);
  return new Date(a, m - 1, g, 12).toISOString();
};

/**
 * IL CONTRATTO DENTRO IL PREVENTIVO ACCETTATO: inizio e fine scritti, il
 * rinnovo automatico, la disdetta, i rinnovi fatti. Le date si correggono
 * qui (salvando, i giri si allineano ai mesi giusti).
 */
/**
 * I GIRI IN PIÙ (16/10/2026, caso Elena Kolt): l'ECCEZIONE di uno o più
 * giri oltre la scadenza per un servizio, senza spostare la scadenza.
 * Valgono per la scadenza di adesso: col rinnovo si spengono da soli.
 */
function GiriInPiu({
  p,
  onEsito,
}: {
  p: PreventivoInviato;
  onEsito: (testo: string) => void;
}) {
  const lavori = useLavori();
  const extra = giriExtraDi(p);
  // i servizi a giri di questo contratto (uno per codice)
  const serie = new Map<string, { titolo: string; giri: number }>();
  for (const l of lavori) {
    if (l.preventivoId !== p.id || l.numeroGiro == null || !l.servizioCodice) continue;
    const s = serie.get(l.servizioCodice) ?? { titolo: l.titolo, giri: 0 };
    s.giri += 1;
    serie.set(l.servizioCodice, s);
  }
  if (serie.size === 0) return null;
  const cambia = (codice: string, titolo: string, n: number) => {
    const e = impostaGiriExtra(p.id, codice, n);
    onEsito(
      e.ostacolo
        ? `I giri non si sono allineati: ${e.ostacolo}`
        : e.aggiunti > 0
          ? `✓ ${titolo}: ${e.aggiunti} giro in più nella sveglia (la scadenza non cambia).`
          : e.tolti > 0
            ? `✓ ${titolo}: tolto il giro in più (nessuno l'aveva toccato).`
            : e.tenuti > 0
              ? `${titolo}: il giro in più resta perché è già stato lavorato.`
              : `✓ ${titolo}: ${n} giri in più.`,
    );
  };
  const btn =
    "grid h-5 w-5 place-items-center rounded bg-white text-[11px] font-bold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50 disabled:opacity-30";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="font-medium" title="Un'eccezione decisa a parte: giri oltre la scadenza, che non cambia">
        Giri in più (eccezione):
      </span>
      {[...serie.entries()].map(([codice, s]) => {
        const n = extra[codice] ?? 0;
        return (
          <span key={codice} className="flex items-center gap-1">
            <span className={n > 0 ? "font-semibold" : "opacity-80"}>{s.titolo}</span>
            <button type="button" className={btn} disabled={n === 0} onClick={() => cambia(codice, s.titolo, n - 1)} aria-label={`Un giro in meno per ${s.titolo}`}>−</button>
            <span className="w-4 text-center font-semibold">{n}</span>
            <button type="button" className={btn} onClick={() => cambia(codice, s.titolo, n + 1)} aria-label={`Un giro in più per ${s.titolo}`}>+</button>
          </span>
        );
      })}
    </div>
  );
}

export function ScadenzaDelContratto({ p }: { p: PreventivoInviato }) {
  const team = useTeam();
  const gruppi = useGruppi();
  const [bozza, setBozza] = useState<{
    inizio?: string;
    fine?: string;
    auto?: string;
  }>({});
  const [conferma, setConferma] = useState<
    "rinnovo" | "annulla" | "disdetta" | null
  >(null);
  const [mesiScelti, setMesiScelti] = useState(12);
  const [esito, setEsito] = useState("");
  const conFine = !!fineScritta(p);
  if (statoPreventivo(p) !== "accettato" || (!p.durataMesi && !conFine))
    return null;

  const fine = fineContratto(p);
  const giorni = fine ? giorniAllaFine(fine) : null;
  const soglia = giorni != null && !p.disdettaAt ? sogliaDi(giorni) : null;
  const rinnovi = p.rinnovi ?? [];
  const valInizio = bozza.inizio ?? dataInput(p.contrattoInizio ?? p.accettatoAt);
  const valFine = bozza.fine ?? dataInput(fineScritta(p)?.toISOString());
  const valAuto = bozza.auto ?? String(p.rinnovoAutoMesi ?? 0);
  const cambiate =
    valInizio !== dataInput(p.contrattoInizio ?? p.accettatoAt) ||
    valFine !== dataInput(fineScritta(p)?.toISOString()) ||
    valAuto !== String(p.rinnovoAutoMesi ?? 0);
  const bottone =
    "rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50";
  const campo =
    "rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-800";

  const salva = () => {
    const e = salvaDateContratto(p, {
      contrattoInizio: valInizio ? daInput(valInizio) : undefined,
      contrattoFine: valFine ? daInput(valFine) : undefined,
      rinnovoAutoMesi: Number(valAuto) || undefined,
    });
    setBozza({});
    setEsito(
      e.ostacolo
        ? `Date salvate, ma i giri non si sono allineati: ${e.ostacolo}`
        : `✓ Date salvate.${e.aggiunti + e.nati > 0 ? ` ${e.aggiunti + e.nati} mesi aggiunti nella sveglia.` : ""}${e.tolti > 0 ? ` ${e.tolti} tolti (nessuno li aveva toccati).` : ""}${e.tenuti > 0 ? ` ${e.tenuti} tenuti perché già lavorati.` : ""}`,
    );
  };

  return (
    <div
      className={cn(
        "mt-2 space-y-1.5 rounded-lg border px-3 py-2 text-xs",
        soglia ? STILE[soglia] : "border-slate-200 bg-slate-50 text-slate-700",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-semibold">⏳ Contratto</span>
        <label className="flex items-center gap-1">
          dal
          <input
            type="date"
            value={valInizio}
            onChange={(e) => setBozza((b) => ({ ...b, inizio: e.target.value }))}
            className={campo}
            aria-label="Inizio del contratto"
          />
        </label>
        <label className="flex items-center gap-1">
          al
          <input
            type="date"
            value={valFine}
            onChange={(e) => setBozza((b) => ({ ...b, fine: e.target.value }))}
            className={campo}
            aria-label="Fine del contratto"
          />
        </label>
        <label className="flex items-center gap-1">
          rinnovo automatico
          <select
            value={valAuto}
            onChange={(e) => setBozza((b) => ({ ...b, auto: e.target.value }))}
            className={campo}
          >
            <option value="0">no</option>
            {[6, 12, 24, 36].map((m) => (
              <option key={m} value={m}>
                {m} mesi
              </option>
            ))}
          </select>
        </label>
        {cambiate && (
          <button
            type="button"
            onClick={salva}
            className="rounded-md bg-slate-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-slate-700"
          >
            Salva le date
          </button>
        )}
      </div>
      <div>
        {fine ? (
          <>
            {rinnovi.length > 0 ? "Con i rinnovi scade" : "Scade"} il{" "}
            <strong>{fmtGiorno(fine)}</strong>
            {giorni != null &&
              (giorni < 0
                ? ` · scaduto da ${-giorni} giorn${giorni === -1 ? "o" : "i"}`
                : giorni === 0
                  ? " · OGGI"
                  : ` · tra ${giorni} giorn${giorni === 1 ? "o" : "i"}`)}
            {" · "}
            {cosaSuccede(p)}
            {p.durataMesi
              ? ` · ${mesiDelContratto(p)} mesi di lavoro nel CRM`
              : ""}
          </>
        ) : (
          "Manca la data di fine"
        )}
      </div>
      {fine && <GiriInPiu p={p} onEsito={setEsito} />}
      {rinnovi.length > 0 && (
        <div className="opacity-80">
          Rinnovi:{" "}
          {rinnovi
            .map(
              (r) =>
                `${r.mesi} mesi il ${fmtGiorno(new Date(r.at))}${r.auto ? (r.senzaConferma ? " (automatico, senza conferma)" : " (automatico)") : r.daNome ? ` (${r.daNome})` : ""}`,
            )
            .join(" · ")}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1">
        {conferma == null && (
          <>
            <span className="font-medium">Rinnova ora:</span>
            {durateDi(p).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setEsito("");
                  setMesiScelti(m);
                  setConferma("rinnovo");
                }}
                className={bottone}
              >
                {m} mesi
              </button>
            ))}
            {p.disdettaAt ? (
              <button
                type="button"
                onClick={() => {
                  const r = togliDisdetta(p);
                  const tornati = r.aggiunti + r.nati;
                  setEsito(
                    `✓ Disdetta tolta: il contratto torna a rinnovarsi da solo${tornati > 0 ? ` · ${tornati} giri o lavori tornati nella sveglia` : ""}.`,
                  );
                }}
                className="ml-2 text-[11px] underline opacity-80"
              >
                Togli la disdetta (segnata il {fmtGiorno(new Date(p.disdettaAt))})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEsito("");
                  setConferma("disdetta");
                }}
                className={cn(bottone, "ml-2")}
              >
                Disdetta ricevuta
              </button>
            )}
            {rinnovi.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setEsito("");
                  setConferma("annulla");
                }}
                className="ml-2 text-[11px] underline opacity-80"
              >
                Togli l&apos;ultimo rinnovo
              </button>
            )}
          </>
        )}
        {/* la disdetta con la scelta dei lavori (05/11/2026) */}
        {conferma === "disdetta" && (
          <SceltaDisdetta
            p={p}
            fine={fine}
            onAnnulla={() => setConferma(null)}
            onConferma={(scelta) => {
              const r = segnaDisdetta(p, team, gruppi, scelta);
              setEsito(
                `✓ Disdetta segnata: alla scadenza il contratto finisce${r.tolti > 0 ? ` · ${r.tolti} giri o lavori tolti dalla sveglia` : ""}${r.tenuti > 0 ? ` · ${r.tenuti} restano perché già cominciati: chiudeteli a mano` : ""}.`,
              );
              setConferma(null);
            }}
          />
        )}
        {conferma != null && conferma !== "disdetta" && (
          <>
            <span className="font-medium">
              {conferma === "rinnovo" &&
                `Rinnovo di ${mesiScelti} mesi: la scadenza si sposta e nascono i giri dei mesi nuovi. Confermi?`}
              {conferma === "annulla" &&
                `Tolgo il rinnovo di ${rinnovi[rinnovi.length - 1]?.mesi} mesi: la scadenza torna indietro e i mesi in più vanno via solo se nessuno li ha toccati. Confermi?`}
            </span>
            <button
              type="button"
              onClick={() => {
                if (conferma === "rinnovo") {
                  const r = rinnovaContratto(p, mesiScelti, team, gruppi);
                  setEsito(
                    r.ostacolo
                      ? `Rinnovato, ma i mesi nuovi non sono andati nella sveglia: ${r.ostacolo}`
                      : `✓ Rinnovato per ${mesiScelti} mesi${r.nuovaFine ? `, nuova scadenza ${fmtGiorno(r.nuovaFine)}` : ""}${r.aggiunti > 0 ? ` · ${r.aggiunti} mesi di lavoro aggiunti nella sveglia` : ""}.`,
                  );
                } else {
                  const r = annullaUltimoRinnovo(p);
                  setEsito(
                    `✓ Rinnovo tolto${r.tolti > 0 ? ` · ${r.tolti} mesi tolti dalla sveglia` : ""}${r.tenuti > 0 ? ` · ${r.tenuti} tenuti perché già lavorati` : ""}.`,
                  );
                }
                setConferma(null);
              }}
              className={cn(
                "rounded-md px-2 py-1 text-[11px] font-semibold text-white",
                conferma === "rinnovo"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-red-600 hover:bg-red-700",
              )}
            >
              Sì, confermo
            </button>
            <button type="button" onClick={() => setConferma(null)} className={bottone}>
              Annulla
            </button>
          </>
        )}
        {esito && <span className="font-medium">{esito}</span>}
      </div>
    </div>
  );
}
