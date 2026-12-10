"use client";

// 🎛️ LA CONTROL ROOM (25/10/2026, fase 6 del checkup): una pagina sola per
// la Proprietà, da guardare a colpo d'occhio.
//   1. i numeri del mese (gli stessi del report Redditività) col mese prima,
//      e i canoni attivi in €/mese
//   2. cosa è fermo: bloccati, in attesa del cliente, consegne in ritardo,
//      progetti in corso senza spunte da 14 giorni
//   3. commesse a rischio: voci oltre il tempo massimo, ore su lavori non
//      ancora pagati
//   4. da decidere e scadenze dei prossimi 30 giorni
// Ogni riga porta al preventivo o al progetto. I margini saranno completi
// con le fasi 3-4 (rate, acquisti, costi extra).
import { useMovimenti } from "@/lib/movimenti-store";
import { useMemo } from "react";
import Link from "next/link";
import { Gauge } from "lucide-react";
import { cn } from "@/lib/utils";
import { useModalitaPagamento } from "@/lib/modalita-pagamento-store";
import { useCosti } from "@/lib/costi-store";
import { useRole } from "@/components/role-context";
import { useTeam } from "@/lib/team-store";
import { useContatti } from "@/lib/contatti-store";
import { stepDi, statoDi, useLavori, type Lavoro } from "@/lib/lavori-store";
import { fineContratto, statoPreventivo, useArchivioPreventivi } from "@/lib/archivio-preventivi-store";
import { useTempiStep } from "@/lib/tempi-step-store";
import { useEventi } from "@/lib/eventi-store";
import { useCompiti } from "@/lib/compiti-store";
import { getServizioByCodice, useServizi } from "@/lib/servizi-store";
import { useCostiOrari, useIncassi } from "@/lib/economia-store";
import { imponibileRiga } from "@/lib/preventivo-store";
import {
  conPagamento,
  filtraOre,
  filtraVoci,
  kpiDi,
  margine,
  oreDiLavoro,
  costiEsterni,
  tempoUsato,
  vociDiRicavo,
} from "@/lib/redditivita";
import { avanzamentoCommessa } from "@/lib/avanzamento";
import { scadenzeDelleCommesse } from "@/lib/scadenze-unico";
import { decisioniDaPrendere } from "@/lib/coda-decisioni";
import { CollegamentiPerNome } from "@/components/collegamenti-per-nome";

/** Dopo quanti giorni senza spunte un progetto «in corso» si considera fermo. */
const GIORNI_FERMO = 14;
const GIORNO = 86_400_000;

const euro = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const ore = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h} h ${String(m).padStart(2, "0")}` : `${h} h`;
};
const meseDi = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const giorniDa = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / GIORNO);
const NOME_MESE = (m: string) =>
  new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1, 1).toLocaleDateString("it-IT", { month: "long" });

function Numero({
  titolo,
  valore,
  prima,
  sotto,
  colore,
}: {
  titolo: string;
  valore: string;
  prima?: string;
  sotto?: string;
  colore?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{titolo}</p>
      <p className={cn("text-xl font-semibold tabular-nums text-slate-900", colore)}>{valore}</p>
      {prima && <p className="text-[11px] text-slate-400">{prima}</p>}
      {sotto && <p className="text-[11px] text-slate-500">{sotto}</p>}
    </div>
  );
}

function Riquadro({
  titolo,
  n,
  vuoto,
  children,
}: {
  titolo: string;
  n: number;
  vuoto: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs",
            n === 0 ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800",
          )}
        >
          {n === 0 ? "✓" : n}
        </span>
        {titolo}
      </h2>
      {n === 0 ? <p className="text-xs text-slate-400">{vuoto}</p> : <ul className="space-y-1 text-xs">{children}</ul>}
    </section>
  );
}

const linkLavoro = (l: Lavoro) => `/calendario?apri=l-${l.id}`;

export default function ControlRoom() {
  const { role } = useRole();
  const team = useTeam();
  const aziende = useContatti();
  const lavori = useLavori();
  const preventivi = useArchivioPreventivi();
  const tempi = useTempiStep();
  const eventi = useEventi();
  const compiti = useCompiti();
  const servizi = useServizi();
  const costiOrari = useCostiOrari();
  const incassi = useIncassi();
  const movimenti = useMovimenti();
  const modalita = useModalitaPagamento();

  const tutteVoci = useMemo(
    () => vociDiRicavo({ preventivi, lavori, incassi, aziende, servizi, modalita, movimenti }),
    [preventivi, lavori, incassi, aziende, servizi, modalita, movimenti],
  );
  // con le ore viaggiano acquisti e costi extra delle commesse (fase 4)
  const costiExtra = useCosti();
  const tutteOre = useMemo(
    () => [
      ...conPagamento(oreDiLavoro({ lavori, tempi, eventi, compiti, aziende, costiOrari, team }), tutteVoci),
      ...costiEsterni({ preventivi, servizi, costi: costiExtra, aziende }),
    ],
    [lavori, tempi, eventi, compiti, aziende, costiOrari, team, tutteVoci, preventivi, servizi, costiExtra],
  );

  // 1. i numeri del mese, e del mese prima
  const oggi = new Date();
  const mese = meseDi(oggi);
  const mesePrima = meseDi(new Date(oggi.getFullYear(), oggi.getMonth() - 1, 1));
  const kpiDel = (m: string) => kpiDi(filtraVoci(tutteVoci, { dal: m, al: m }), filtraOre(tutteOre, { dal: m, al: m }));
  const ora = kpiDel(mese);
  const prima = kpiDel(mesePrima);
  const accettati = preventivi.filter((p) => statoPreventivo(p) === "accettato");
  // i canoni attivi in €/mese: contratti non finiti e non disdetti
  const canoni = accettati.reduce((tot, p) => {
    const fine = fineContratto(p);
    if (p.disdettaAt && fine && fine < oggi) return tot;
    if (fine && fine < oggi) return tot;
    const sconto = 1 - (p.scontoPct || 0) / 100;
    return (
      tot +
      p.righe.reduce((s, r) => {
        const al = { mensile: 1, trimestrale: 3, semestrale: 6, annuale: 12 }[r.ricorrenza as string];
        return al ? s + (imponibileRiga(r) * sconto) / al : s;
      }, 0)
    );
  }, 0);

  // 2. cosa è fermo
  const bloccati = lavori.filter((l) => statoDi(l) === "bloccato");
  const inAttesa = lavori
    .filter((l) => statoDi(l) === "attesa_cliente")
    .sort((a, b) => (a.attesaDal ?? "").localeCompare(b.attesaDal ?? ""));
  const scadenze = scadenzeDelleCommesse({ preventivi, lavori, servizioDi: getServizioByCodice });
  const inRitardo = scadenze.filter((s) => s.tipo === "consegna" && s.giorni < 0);
  const fermi = lavori
    .filter((l) => statoDi(l) === "in_corso")
    .map((l) => {
      const ultima = stepDi(l)
        .map((s) => s.fattoAt ?? "")
        .filter(Boolean)
        .sort()
        .at(-1);
      return { l, ultima };
    })
    .filter((x) => x.ultima && giorniDa(x.ultima) >= GIORNI_FERMO)
    .sort((a, b) => (a.ultima ?? "").localeCompare(b.ultima ?? ""));

  // 3. commesse a rischio
  const oltre = accettati.flatMap((p) =>
    avanzamentoCommessa({ p, lavori, tempi, costi: costiOrari, servizioDi: getServizioByCodice })
      .voci.filter((v) => (v.uso ?? 0) > 100)
      .map((v) => ({ p, v })),
  );
  const nonPagate = Object.values(
    tutteOre
      .filter((o) => o.pagamento === "non_pagato")
      .reduce<Record<string, { cliente: string; minuti: number; preventivoId?: string }>>((acc, o) => {
        const k = o.aziendaId ?? o.cliente;
        acc[k] = { cliente: o.cliente, minuti: (acc[k]?.minuti ?? 0) + o.minuti, preventivoId: o.preventivoId };
        return acc;
      }, {}),
  ).sort((a, b) => b.minuti - a.minuti);

  // 4. da decidere e scadenze vicine
  const decisioni = decisioniDaPrendere(preventivi);
  const vicine = scadenze.filter((s) => s.giorni >= 0 && s.giorni <= 30);

  if (role !== "admin")
    return (
      <p className="mx-auto max-w-lg rounded-xl border border-amber-200 bg-amber-50 p-6 text-center text-sm text-amber-900">
        La Control Room è della Proprietà.
      </p>
    );

  const delta = (a: number, b: number) =>
    b === 0 ? undefined : `${a >= b ? "▲" : "▼"} ${NOME_MESE(mesePrima)}: ${euro(b)}`;
  const usoOra = tempoUsato(ora);

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold text-slate-900">
          <Gauge className="h-5 w-5 text-slate-400" /> Control Room
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Il quadro di {NOME_MESE(mese)} a colpo d&apos;occhio: numeri, cosa è fermo, cosa rischia, cosa va
          deciso. I margini saranno completi con rate, acquisti e costi extra (fasi 3-4).
        </p>
      </div>

      {/* 1. i numeri */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Numero titolo="Venduto" valore={euro(ora.venduto)} prima={delta(ora.venduto, prima.venduto)} />
        <Numero titolo="Incassato" valore={euro(ora.incassato)} colore="text-emerald-700" prima={delta(ora.incassato, prima.incassato)} />
        <Numero
          titolo="Da incassare"
          valore={euro(ora.daIncassare)}
          colore={ora.daIncassare > 0 ? "text-red-700" : undefined}
        />
        <Numero
          titolo="Costi"
          valore={euro(ora.costo)}
          sotto={`ore ${ore(ora.minuti)}${ora.costoEsterno ? ` · acquisti ed extra ${euro(ora.costoEsterno)}` : ""}`}
        />
        <Numero
          titolo="Margine"
          valore={euro(margine(ora))}
          colore={margine(ora) < 0 ? "text-red-700" : undefined}
          prima={delta(margine(ora), margine(prima))}
          sotto={usoOra != null ? `tempo usato ${usoOra}%` : undefined}
        />
        <Numero titolo="Canoni attivi" valore={`${euro(canoni)}/mese`} sotto={`${accettati.length} ${accettati.length === 1 ? "preventivo accettato" : "preventivi accettati"}`} />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {/* 2. cosa è fermo */}
        <Riquadro
          titolo="Cosa è fermo"
          n={bloccati.length + inAttesa.length + inRitardo.length + fermi.length}
          vuoto="Niente di fermo: nessun progetto bloccato, in attesa, in ritardo o senza spunte da 14 giorni."
        >
          {bloccati.map((l) => (
            <li key={`b-${l.id}`}>
              ⛔ <Link href={linkLavoro(l)} className="font-medium text-blue-700 hover:underline">{l.titolo}</Link>
              <span className="text-slate-500"> · {l.cliente ?? "—"} · bloccato</span>
            </li>
          ))}
          {inAttesa.map((l) => (
            <li key={`a-${l.id}`}>
              ⏳ <Link href={linkLavoro(l)} className="font-medium text-blue-700 hover:underline">{l.titolo}</Link>
              <span className="text-slate-500">
                {" "}· {l.cliente ?? "—"} · in attesa del cliente
                {l.attesaDal ? ` da ${giorniDa(l.attesaDal)} giorni` : ""}
              </span>
            </li>
          ))}
          {inRitardo.map((s) => (
            <li key={s.id}>
              📦 <Link href={`/preventivi?apri=${s.preventivoId}`} className="font-medium text-blue-700 hover:underline">{s.titolo}</Link>
              <span className="text-slate-500"> · {s.cliente} · consegna passata da {-s.giorni} giorni</span>
            </li>
          ))}
          {fermi.map(({ l, ultima }) => (
            <li key={`f-${l.id}`}>
              💤 <Link href={linkLavoro(l)} className="font-medium text-blue-700 hover:underline">{l.titolo}</Link>
              <span className="text-slate-500"> · {l.cliente ?? "—"} · in corso, nessuna spunta da {giorniDa(ultima!)} giorni</span>
            </li>
          ))}
        </Riquadro>

        {/* 3. commesse a rischio */}
        <Riquadro
          titolo="Commesse a rischio"
          n={oltre.length + nonPagate.length}
          vuoto="Nessuna voce oltre il tempo massimo e nessuna ora su lavori non ancora pagati."
        >
          {oltre.map(({ p, v }) => (
            <li key={`o-${p.id}-${v.voce.id}`}>
              ⚠️ <Link href={`/preventivi?apri=${p.id}`} className="font-medium text-blue-700 hover:underline">{v.voce.nome}</Link>
              <span className="text-slate-500">
                {" "}· {p.cliente} · {ore(v.minutiVeri)} su {(v.orePreviste ?? 0).toLocaleString("it-IT")} h previste ({v.uso}%)
              </span>
            </li>
          ))}
          {nonPagate.map((x) => (
            <li key={`n-${x.cliente}`}>
              💶{" "}
              {x.preventivoId ? (
                <Link href={`/preventivi?apri=${x.preventivoId}`} className="font-medium text-blue-700 hover:underline">{x.cliente}</Link>
              ) : (
                <span className="font-medium">{x.cliente}</span>
              )}
              <span className="text-slate-500"> · {ore(x.minuti)} su lavori non ancora pagati</span>
            </li>
          ))}
        </Riquadro>

        {/* 4. da decidere */}
        <Riquadro titolo="Da decidere" n={decisioni.length} vuoto="Nessuna domanda in coda.">
          {decisioni.map((d) => (
            <li key={d.id}>
              ✋ <Link href="/scadenze" className="text-blue-700 hover:underline">{d.domanda}</Link>
            </li>
          ))}
        </Riquadro>

        {/* 4. scadenze vicine */}
        <Riquadro titolo="Scadenze dei prossimi 30 giorni" n={vicine.length} vuoto="Nessuna scadenza nei prossimi 30 giorni.">
          {vicine.map((s) => (
            <li key={s.id}>
              <span className="tabular-nums text-slate-500">{s.data.toLocaleDateString("it-IT")}</span>{" "}
              <Link href={`/preventivi?apri=${s.preventivoId}`} className="font-medium text-blue-700 hover:underline">{s.cliente}</Link>
              <span className="text-slate-500"> · {s.titolo} · {s.nota}</span>
            </li>
          ))}
        </Riquadro>
      </div>

      {/* 5. i record legati a un cliente solo per nome (10/12/2026, task L2
          del piano «stile Jira»): da agganciare al codice dell'azienda */}
      <CollegamentiPerNome />
    </div>
  );
}
