"use client";

// ⏳ CONTRATTI IN SCADENZA — la fascia in cima a ogni pagina (08/10/2026).
// L'utente li vuole «molto visibili»: non basta la campana. Ogni contratto
// dentro una soglia (90/60/30/7 giorni) compare qui al venditore e alla
// Proprietà, col colore che si scalda man mano che la data si avvicina, e si
// rinnova da qui. «Visto» lo nasconde fino alla soglia successiva (è la
// stessa notifica della campana: segnarla letta lì o qui è uguale).
import { useEffect, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useChiSei, useTeam } from "@/lib/team-store";
import { useGruppi } from "@/lib/gruppi-store";
import {
  useArchivioPreventivi,
  updateInviato,
  statoPreventivo,
  fineContratto,
  mesiDelContratto,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import { useNotifiche, segnaNotificaLetta } from "@/lib/notifiche-store";
import {
  contrattiInScadenza,
  generaAvvisiScadenza,
  rinnovaContratto,
  annullaUltimoRinnovo,
  giorniAllaFine,
  sogliaDi,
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

/**
 * LA SCADENZA DENTRO IL PREVENTIVO ACCETTATO: da quando, per quanti mesi,
 * fino a quando. La data di accettazione si corregge qui (i contratti
 * vecchi caricati a settembre erano partiti prima), e da qui si rinnova
 * o si toglie un rinnovo fatto per sbaglio.
 */
export function ScadenzaDelContratto({ p }: { p: PreventivoInviato }) {
  const team = useTeam();
  const gruppi = useGruppi();
  const [scelta, setScelta] = useState<number | null>(null);
  const [annulla, setAnnulla] = useState(false);
  const [esito, setEsito] = useState("");
  if (statoPreventivo(p) !== "accettato" || !p.durataMesi) return null;
  const fine = fineContratto(p);
  const giorni = fine ? giorniAllaFine(fine) : null;
  const soglia = giorni != null ? sogliaDi(giorni) : null;
  const rinnovi = p.rinnovi ?? [];
  const stessa = p.durataMesi;
  const durate = [stessa, ...DURATE_RINNOVO.filter((m) => m !== stessa)];
  const bottone =
    "rounded-md bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50";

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
          accettato il
          <input
            type="date"
            value={p.accettatoAt ? giornoLocale(new Date(p.accettatoAt)) : ""}
            onChange={(e) => {
              if (!e.target.value) return;
              const [a, m, g] = e.target.value.split("-").map(Number);
              updateInviato(p.id, {
                accettatoAt: new Date(a, m - 1, g, 12).toISOString(),
              });
            }}
            className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-800"
            aria-label="Data di accettazione del contratto"
          />
        </label>
        <span>
          {p.durataMesi} mesi
          {rinnovi.length > 0 &&
            ` + ${rinnovi.map((r) => `${r.mesi} di rinnovo`).join(" + ")} = ${mesiDelContratto(p)} mesi`}
        </span>
        <span>
          {fine ? (
            <>
              scade il <strong>{fmtGiorno(fine)}</strong>
              {giorni != null &&
                (giorni < 0
                  ? ` · scaduto da ${-giorni} giorn${giorni === -1 ? "o" : "i"}`
                  : giorni === 0
                    ? " · OGGI"
                    : ` · tra ${giorni} giorn${giorni === 1 ? "o" : "i"}`)}
            </>
          ) : (
            "manca la data di accettazione"
          )}
        </span>
      </div>
      {rinnovi.length > 0 && (
        <div className="opacity-80">
          Rinnovi:{" "}
          {rinnovi
            .map(
              (r) =>
                `${r.mesi} mesi il ${fmtGiorno(new Date(r.at))}${r.daNome ? ` (${r.daNome})` : ""}`,
            )
            .join(" · ")}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1">
        {scelta == null && !annulla && (
          <>
            <span className="font-medium">Rinnova:</span>
            {durate.map((m, i) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setEsito("");
                  setScelta(m);
                }}
                className={bottone}
              >
                {m} mesi{i === 0 ? " (uguale)" : ""}
              </button>
            ))}
            {rinnovi.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setEsito("");
                  setAnnulla(true);
                }}
                className="ml-2 text-[11px] underline opacity-80"
              >
                Togli l&apos;ultimo rinnovo
              </button>
            )}
          </>
        )}
        {scelta != null && (
          <>
            <span className="font-medium">
              Rinnovo di {scelta} mesi: la scadenza si sposta e nascono i giri
              dei mesi nuovi. Confermi?
            </span>
            <button
              type="button"
              onClick={() => {
                const r = rinnovaContratto(p, scelta, team, gruppi);
                setScelta(null);
                setEsito(
                  r.ostacolo
                    ? `Rinnovato, ma i mesi nuovi non sono andati nella sveglia: ${r.ostacolo}`
                    : `✓ Rinnovato per ${scelta} mesi${r.nuovaFine ? `, nuova scadenza ${fmtGiorno(r.nuovaFine)}` : ""}${r.aggiunti > 0 ? ` · ${r.aggiunti} mesi di lavoro aggiunti nella sveglia` : ""}.`,
                );
              }}
              className="rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
            >
              Sì, rinnova
            </button>
            <button type="button" onClick={() => setScelta(null)} className={bottone}>
              Annulla
            </button>
          </>
        )}
        {annulla && (
          <>
            <span className="font-medium">
              Tolgo il rinnovo di {rinnovi[rinnovi.length - 1]?.mesi} mesi: la
              scadenza torna indietro e i mesi in più vanno via solo se nessuno
              li ha toccati. Confermi?
            </span>
            <button
              type="button"
              onClick={() => {
                const r = annullaUltimoRinnovo(p);
                setAnnulla(false);
                setEsito(
                  `✓ Rinnovo tolto${r.tolti > 0 ? ` · ${r.tolti} mesi tolti dalla sveglia` : ""}${r.tenuti > 0 ? ` · ${r.tenuti} tenuti perché già lavorati` : ""}.`,
                );
              }}
              className="rounded-md bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
            >
              Sì, togli
            </button>
            <button type="button" onClick={() => setAnnulla(false)} className={bottone}>
              Annulla
            </button>
          </>
        )}
        {esito && <span className="font-medium">{esito}</span>}
      </div>
    </div>
  );
}

const giornoLocale = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function RigaScadenza({
  c,
  onVisto,
  onRinnova,
}: {
  c: ContrattoInScadenza;
  onVisto: () => void;
  onRinnova: (mesi: number) => void;
}) {
  const [scelta, setScelta] = useState<number | null>(null);
  const stessa = c.preventivo.durataMesi ?? 12;
  const durate = [stessa, ...DURATE_RINNOVO.filter((m) => m !== stessa)];
  const forte = c.soglia === 7;
  const bottone = cn(
    "rounded-md px-2 py-1 text-[11px] font-semibold",
    forte
      ? "bg-white/20 text-white hover:bg-white/30"
      : "bg-white/80 text-slate-800 ring-1 ring-black/10 hover:bg-white",
  );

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
          Il contratto di <strong>{c.preventivo.cliente}</strong>{" "}
          {c.giorni === 0 ? (
            <strong>scade OGGI</strong>
          ) : (
            <>
              scade il <strong>{fmtGiorno(c.fine)}</strong>
            </>
          )}
          <span className="opacity-75"> · avviso dei {c.soglia} giorni</span>
        </span>
        {scelta == null ? (
          <span className="flex flex-wrap items-center gap-1">
            <span className="font-medium">Rinnova:</span>
            {durate.map((m, i) => (
              <button
                key={m}
                type="button"
                onClick={() => setScelta(m)}
                className={bottone}
                title={i === 0 ? "La stessa durata del contratto" : undefined}
              >
                {m} mesi{i === 0 ? " (uguale)" : ""}
              </button>
            ))}
            <Link
              href={`/preventivi?apri=${c.preventivo.id}`}
              className={bottone}
            >
              Apri
            </Link>
            <button type="button" onClick={onVisto} className={bottone}>
              Visto
            </button>
          </span>
        ) : (
          <span className="flex flex-wrap items-center gap-1">
            <span className="font-medium">
              Rinnovo di {scelta} mesi: nascono i giri dei mesi nuovi. Confermi?
            </span>
            <button
              type="button"
              onClick={() => {
                onRinnova(scelta);
                setScelta(null);
              }}
              className={cn(
                bottone,
                "bg-emerald-600 text-white ring-0 hover:bg-emerald-700",
              )}
            >
              Sì, rinnova
            </button>
            <button
              type="button"
              onClick={() => setScelta(null)}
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
