"use client";

// 💶 I CONTI DEI CLIENTI (07/11/2026, richiesta dell'utente): «mi viene molto
// difficile sistemare il pagato non pagato acconti… qualcosa di più dinamico,
// scrivibile a mano». Al posto delle spunte voce per voce:
//  · «+ Incasso»: il bonifico come è arrivato (data, importo, fattura). Il
//    CRM lo distribuisce sulle voci dovute più vecchie; se è per una voce
//    precisa la si sceglie (vedi distribuisciMovimenti in redditivita.ts);
//  · «+ Costo»: la fattura di un fornitore o di una partita IVA, con cosa ha
//    fatto, ore × tariffa o importo, e se è già pagata o entro quando va
//    pagata (→ promemoria nello scadenziario e nel calendario di Stefano);
//  · correggere = cambiare o togliere il movimento: tutto si ricalcola.
// Solo la Proprietà (la pagina è già riservata).
import { useMemo, useState } from "react";
import { ArrowLeft, Check, ChevronRight, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEconomiaCompleta } from "@/lib/use-economia";
import { aggiornaIncasso } from "@/lib/economia-store";
import {
  aggiungiMovimento,
  cambiaMovimento,
  togliMovimento,
  type Movimento,
} from "@/lib/movimenti-store";
import {
  addCosto,
  removeCosto,
  updateCosto,
  TIPI_COSTO,
  TIPO_COSTO_LABELS,
  type Costo,
  type TipoCosto,
} from "@/lib/costi-store";
import { statoPreventivo, type PreventivoInviato } from "@/lib/archivio-preventivi-store";
import { useImpostazioni } from "@/lib/impostazioni-store";
import { METODI_PREDEFINITI } from "@/lib/modalita-pagamento-store";
import { formattaCodice, numeroDi } from "@/lib/progressivi-store";
import { annullaPagamentoFornitore } from "@/lib/pagamenti-fornitori";
import {
  distribuisciMovimenti,
  STATO_PAGAMENTO_LABELS,
  type QuotaMovimento,
  type StatoPagamento,
  type VoceRicavo,
} from "@/lib/redditivita";

const euro = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const euro2 = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const oggiIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const piuGiorni = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const giorno = (iso?: string) =>
  iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";
const numero = (s: string) => {
  const n = Number(s.replace(/\./g, "").replace(",", "."));
  return s.trim() === "" || !Number.isFinite(n) ? undefined : Math.round(n * 100) / 100;
};
// «1.234,50» e «1234.5» vanno bene tutti e due: se c'è una sola virgola o un solo punto con 1-2 cifre dopo, è il decimale
const leggiImporto = (s: string) => {
  const t = s.trim().replace(/\s|€/g, "");
  if (/^\d+([.,]\d{1,2})?$/.test(t)) return numero(t.replace(".", ","));
  return numero(t);
};
const meseDiOggi = () => oggiIso().slice(0, 7);
const STILE_STATO: Record<StatoPagamento, string> = {
  pagato: "bg-emerald-100 text-emerald-800",
  parziale: "bg-amber-100 text-amber-800",
  da_pagare: "bg-red-100 text-red-700",
  zero: "bg-slate-100 text-slate-500",
};

/** «Social Meta e Linkedin · ottobre 2026» */
const nomeVoce = (v: VoceRicavo) => `${v.servizio} · ${v.etichetta.replace(" (lavoro non ancora finito)", "")}`;
const etichettaPrev = (p?: PreventivoInviato) => {
  if (!p) return "Preventivo";
  const n = numeroDi("preventivi", p.id);
  return `${n ? formattaCodice("preventivi", n) : "Preventivo"}${p.accettatoAt ? ` · accettato il ${giorno(p.accettatoAt)}` : ""}`;
};

type Conto = {
  aziendaId: string;
  cliente: string;
  dovutoMaturato: number;
  ciDeve: number;
  anticipo: number;
  pagatoTotale: number;
  ultimoIncasso?: string;
  costiDaPagare: number;
};

export function ContiClienti() {
  const eco = useEconomiaCompleta();
  const { tutteVoci, movimenti, costi, aziende } = eco;
  const [scelto, setScelto] = useState<string | null>(null);
  const [cerca, setCerca] = useState("");
  const [tutti, setTutti] = useState(false);
  const m = meseDiOggi();

  const dist = useMemo(() => distribuisciMovimenti(tutteVoci, movimenti), [tutteVoci, movimenti]);
  const nomeAzienda = useMemo(() => {
    const mm = new Map(aziende.map((a) => [a.id, a.azienda || a.nome]));
    return (id: string) => mm.get(id) ?? "";
  }, [aziende]);

  const conti: Conto[] = useMemo(() => {
    const per = new Map<string, Conto>();
    const conto = (id: string, cliente: string) => {
      let c = per.get(id);
      if (!c) {
        c = { aziendaId: id, cliente, dovutoMaturato: 0, ciDeve: 0, anticipo: 0, pagatoTotale: 0, costiDaPagare: 0 };
        per.set(id, c);
      }
      return c;
    };
    for (const v of dist.voci) {
      if (!v.aziendaId) continue;
      const c = conto(v.aziendaId, v.cliente);
      const maturata = !!v.mese && v.mese <= m;
      if (maturata) {
        c.dovutoMaturato += v.dovuto;
        c.ciDeve += Math.max(0, v.dovuto - v.pagato);
      } else c.anticipo += v.pagato;
    }
    for (const mv of movimenti) {
      const c = conto(mv.aziendaId, nomeAzienda(mv.aziendaId) || "Cliente");
      c.pagatoTotale += Number(mv.importo) || 0;
      if (!c.ultimoIncasso || mv.data > c.ultimoIncasso) c.ultimoIncasso = mv.data;
    }
    for (const [id, cr] of dist.credito) conto(id, nomeAzienda(id) || "Cliente").anticipo += cr;
    for (const co of costi)
      if (!co.pagatoIl && co.aziendaId) conto(co.aziendaId, nomeAzienda(co.aziendaId) || co.aziendaNome || "Cliente").costiDaPagare += 1;
    return [...per.values()].sort((a, b) => b.ciDeve - a.ciDeve || a.cliente.localeCompare(b.cliente, "it"));
  }, [dist, movimenti, costi, m, nomeAzienda]);

  const totale = conti.reduce((s, c) => s + c.ciDeve, 0);
  const fornitori = costi
    .filter((c) => !c.pagatoIl && c.pagareEntro)
    .sort((a, b) => (a.pagareEntro ?? "").localeCompare(b.pagareEntro ?? ""));

  if (scelto) {
    const c = conti.find((x) => x.aziendaId === scelto);
    return (
      <ContoCliente
        aziendaId={scelto}
        cliente={c?.cliente ?? (nomeAzienda(scelto) || "Cliente")}
        conto={c}
        voci={dist.voci.filter((v) => v.aziendaId === scelto)}
        quote={dist.quote}
        movimenti={movimenti.filter((x) => x.aziendaId === scelto)}
        tuttiMovimenti={movimenti}
        tutteVoci={tutteVoci}
        costi={costi.filter((x) => x.aziendaId === scelto)}
        fornitoriNoti={[...new Set(costi.map((x) => x.fornitore?.trim()).filter((x): x is string => !!x))]}
        preventivi={eco.preventivi.filter((p) => p.contattoId === scelto && statoPreventivo(p) === "accettato")}
        indietro={() => setScelto(null)}
      />
    );
  }

  const q = cerca.trim().toLowerCase();
  const visibili = conti.filter(
    (c) => (tutti || c.ciDeve > 0.5 || c.costiDaPagare > 0) && (!q || c.cliente.toLowerCase().includes(q)),
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">I clienti ci devono, a oggi</p>
          <p className={cn("text-2xl font-semibold tabular-nums", totale > 0 ? "text-red-700" : "text-slate-900")}>{euro(totale)}</p>
        </div>
        {fornitori.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700">Fornitori da pagare</p>
            <p className="text-2xl font-semibold tabular-nums text-amber-900">
              {euro(fornitori.reduce((s, c) => s + (Number(c.importo) || 0), 0))}
              <span className="ml-1 text-xs font-normal">· {fornitori.length} {fornitori.length === 1 ? "fattura" : "fatture"}</span>
            </p>
          </div>
        )}
        <label className="relative">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={cerca}
            onChange={(e) => setCerca(e.target.value)}
            placeholder="Cerca un cliente"
            className="rounded-lg border border-slate-200 bg-white py-1.5 pl-7 pr-2 text-xs"
          />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-slate-600">
          <input type="checkbox" checked={tutti} onChange={(e) => setTutti(e.target.checked)} className="h-3.5 w-3.5" />
          anche chi è in pari
        </label>
      </div>

      {fornitori.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-white">
          <p className="border-b border-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900">Fatture dei fornitori da pagare</p>
          {fornitori.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-2 border-b border-slate-50 px-3 py-1 text-xs last:border-0">
              <span className={cn("w-20 tabular-nums", (c.pagareEntro ?? "") < oggiIso() ? "font-semibold text-red-700" : "text-slate-500")}>
                entro {giorno(c.pagareEntro)}
              </span>
              <span className="font-medium text-slate-800">{c.fornitore || TIPO_COSTO_LABELS[c.tipo]}</span>
              {c.fattura && <span className="text-slate-500">fattura {c.fattura}</span>}
              <button type="button" onClick={() => setScelto(c.aziendaId)} className="text-slate-500 underline-offset-2 hover:underline">
                {nomeAzienda(c.aziendaId) || c.aziendaNome}
              </button>
              <span className="ml-auto tabular-nums font-medium">{euro2(Number(c.importo) || 0)}</span>
              <button
                type="button"
                onClick={() => updateCosto(c.id, { pagatoIl: oggiIso() })}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-0.5 font-medium text-white hover:bg-emerald-700"
              >
                <Check className="h-3 w-3" /> Pagata oggi
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[640px] text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[10px] uppercase tracking-wide text-slate-400">
              <th className="px-3 py-1.5 text-left">Cliente</th>
              <th className="px-2 py-1.5 text-right">Dovuto fino a oggi</th>
              <th className="px-2 py-1.5 text-right">Pagato</th>
              <th className="px-2 py-1.5 text-right">Ci deve</th>
              <th className="px-2 py-1.5 text-right">Ultimo incasso</th>
              <th className="px-2 py-1.5 text-right">Costi da pagare</th>
            </tr>
          </thead>
          <tbody>
            {visibili.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-sm text-slate-400">
                  {q ? "Nessun cliente con questo nome." : "Tutti in pari. 👍"}
                </td>
              </tr>
            )}
            {visibili.map((c) => (
              <tr
                key={c.aziendaId}
                onClick={() => setScelto(c.aziendaId)}
                className="cursor-pointer border-b border-slate-100 last:border-0 hover:bg-indigo-50/50"
              >
                <td className="px-3 py-1.5 font-semibold text-slate-800">
                  <ChevronRight className="mr-1 inline h-3.5 w-3.5 text-slate-400" />
                  {c.cliente}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">{euro(c.dovutoMaturato)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums text-emerald-700">{c.pagatoTotale ? euro(c.pagatoTotale) : "—"}</td>
                <td className={cn("px-2 py-1.5 text-right font-bold tabular-nums", c.ciDeve > 0.5 ? "text-red-700" : "text-emerald-700")}>
                  {c.ciDeve > 0.5 ? euro(c.ciDeve) : c.anticipo > 0.5 ? `anticipo ${euro(c.anticipo)}` : "in pari"}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums text-slate-500">{giorno(c.ultimoIncasso) || "—"}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{c.costiDaPagare || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── IL CONTO DI UN CLIENTE ───────────────────────────────────────────────
function ContoCliente({
  aziendaId,
  cliente,
  conto,
  voci,
  quote,
  movimenti,
  tuttiMovimenti,
  tutteVoci,
  costi,
  fornitoriNoti,
  preventivi,
  indietro,
}: {
  aziendaId: string;
  cliente: string;
  conto?: Conto;
  voci: VoceRicavo[];
  quote: QuotaMovimento[];
  movimenti: Movimento[];
  tuttiMovimenti: Movimento[];
  tutteVoci: VoceRicavo[];
  costi: Costo[];
  fornitoriNoti: string[];
  preventivi: PreventivoInviato[];
  indietro: () => void;
}) {
  const [modulo, setModulo] = useState<null | "incasso" | "costo">(null);
  const [modificaMov, setModificaMov] = useState<Movimento | null>(null);
  const [modificaCosto, setModificaCosto] = useState<Costo | null>(null);
  const [futuri, setFuturi] = useState(false);
  const m = meseDiOggi();
  const perVoce = new Map(tutteVoci.map((v) => [v.id, v]));
  const voceDi = new Map(voci.map((v) => [v.id, v]));
  const prevDi = new Map(preventivi.map((p) => [p.id, p]));
  const aperte = voci
    .filter((v) => v.dovuto - v.pagato > 0.004)
    .sort((a, b) => (a.mese || "9999").localeCompare(b.mese || "9999") || a.ordineRiga - b.ordineRiga);

  const perPrev = new Map<string, VoceRicavo[]>();
  for (const v of voci) {
    if (!futuri && !(v.mese && v.mese <= m) && v.pagato <= 0) continue;
    perPrev.set(v.preventivoId, [...(perPrev.get(v.preventivoId) ?? []), v]);
  }
  for (const vv of perPrev.values())
    vv.sort((a, b) => a.ordineRiga - b.ordineRiga || (a.mese || "9999").localeCompare(b.mese || "9999") || a.periodo.localeCompare(b.periodo));

  const apri = (cosa: "incasso" | "costo") => {
    setModificaMov(null);
    setModificaCosto(null);
    setModulo(cosa);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={indietro} className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800">
          <ArrowLeft className="h-3.5 w-3.5" /> Tutti i clienti
        </button>
        <h2 className="text-lg font-semibold text-slate-900">{cliente}</h2>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => apri("incasso")}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Plus className="h-3.5 w-3.5" /> Incasso
          </button>
          <button
            type="button"
            onClick={() => apri("costo")}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
          >
            <Plus className="h-3.5 w-3.5" /> Costo
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Riquadro titolo="Dovuto fino a oggi" valore={euro(conto?.dovutoMaturato ?? 0)} />
        <Riquadro titolo="Pagato" valore={euro(conto?.pagatoTotale ?? 0)} colore="verde" />
        <Riquadro
          titolo={(conto?.ciDeve ?? 0) > 0.5 ? "Ci deve" : "Saldo"}
          valore={(conto?.ciDeve ?? 0) > 0.5 ? euro(conto!.ciDeve) : "in pari"}
          colore={(conto?.ciDeve ?? 0) > 0.5 ? "rosso" : "verde"}
        />
        <Riquadro titolo="Pagato in anticipo" valore={(conto?.anticipo ?? 0) > 0.5 ? euro(conto!.anticipo) : "—"} />
      </div>

      {(modulo === "incasso" || modificaMov) && (
        <ModuloIncasso
          key={modificaMov?.id ?? "nuovo"}
          aziendaId={aziendaId}
          prima={modificaMov ?? undefined}
          aperte={aperte}
          tuttiMovimenti={tuttiMovimenti}
          tutteVoci={tutteVoci}
          chiudi={() => {
            setModulo(null);
            setModificaMov(null);
          }}
        />
      )}
      {(modulo === "costo" || modificaCosto) && (
        <ModuloCosto
          key={modificaCosto?.id ?? "nuovo"}
          aziendaId={aziendaId}
          cliente={cliente}
          prima={modificaCosto ?? undefined}
          preventivi={preventivi}
          fornitoriNoti={fornitoriNoti}
          chiudi={() => {
            setModulo(null);
            setModificaCosto(null);
          }}
        />
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        {/* GLI INCASSI */}
        <section className="space-y-1 rounded-xl border border-slate-200 bg-white p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Incassi</h3>
          {movimenti.length === 0 && <p className="text-xs italic text-slate-400">Nessun incasso registrato.</p>}
          {[...movimenti]
            .sort((a, b) => b.data.localeCompare(a.data))
            .map((mv) => (
              <RigaMovimento
                key={mv.id}
                mv={mv}
                quote={quote.filter((q) => q.movimentoId === mv.id)}
                perVoce={perVoce}
                modifica={() => {
                  setModulo(null);
                  setModificaCosto(null);
                  setModificaMov(mv);
                }}
              />
            ))}
        </section>

        {/* I COSTI */}
        <section className="space-y-1 rounded-xl border border-slate-200 bg-white p-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Costi dei fornitori e delle partite IVA</h3>
          {costi.length === 0 && <p className="text-xs italic text-slate-400">Nessun costo registrato.</p>}
          {[...costi]
            .sort((a, b) => b.data.localeCompare(a.data))
            .map((c) => (
              <RigaCosto
                key={c.id}
                c={c}
                voce={c.rigaId ? preventivi.find((p) => p.id === c.preventivoId)?.righe.find((r) => r.id === c.rigaId)?.nome : undefined}
                modifica={() => {
                  setModulo(null);
                  setModificaMov(null);
                  setModificaCosto(c);
                }}
              />
            ))}
        </section>
      </div>

      {/* LE VOCI DA INCASSARE */}
      <section className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="mb-1 flex flex-wrap items-center gap-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Cosa deve pagare</h3>
          <label className="flex items-center gap-1.5 text-xs text-slate-600">
            <input type="checkbox" checked={futuri} onChange={(e) => setFuturi(e.target.checked)} className="h-3.5 w-3.5" />
            anche i mesi futuri
          </label>
        </div>
        {perPrev.size === 0 && <p className="text-xs italic text-slate-400">Niente da pagare finora.</p>}
        <div className="space-y-2">
          {[...perPrev].map(([pid, vv]) => (
            <div key={pid}>
              <p className="text-[11px] font-semibold text-slate-600">{etichettaPrev(prevDi.get(pid))}</p>
              {vv.map((v) => (
                <RigaVoce key={v.id} v={v} aziendaId={aziendaId} quote={quote.filter((q) => q.voceId === v.id)} />
              ))}
            </div>
          ))}
        </div>
        {voceDi.size > 0 && (
          <p className="mt-2 text-[11px] text-slate-400">
            Gli incassi vanno da soli sulle voci più vecchie. «Pagata» registra un incasso solo per quella voce.
          </p>
        )}
      </section>
    </div>
  );
}

function Riquadro({ titolo, valore, colore }: { titolo: string; valore: string; colore?: "verde" | "rosso" }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{titolo}</p>
      <p className={cn("text-xl font-semibold tabular-nums", colore === "verde" ? "text-emerald-700" : colore === "rosso" ? "text-red-700" : "text-slate-900")}>
        {valore}
      </p>
    </div>
  );
}

function RigaMovimento({
  mv,
  quote,
  perVoce,
  modifica,
}: {
  mv: Movimento;
  quote: QuotaMovimento[];
  perVoce: Map<string, VoceRicavo>;
  modifica: () => void;
}) {
  const [togli, setTogli] = useState(false);
  const usato = quote.reduce((s, q) => s + q.importo, 0);
  const avanzo = (Number(mv.importo) || 0) - usato;
  return (
    <div className="border-b border-dashed border-slate-200 py-1 text-xs last:border-0">
      <div className="flex items-baseline gap-2">
        <span className="w-20 shrink-0 tabular-nums text-slate-500">{giorno(mv.data)}</span>
        <span className="min-w-0 flex-1 truncate font-medium text-slate-800">
          {mv.fattura ? `Fattura ${mv.fattura}` : "Incasso"}
          {mv.metodo && <span className="font-normal text-slate-400"> · {mv.metodo}</span>}
        </span>
        <span className="font-semibold tabular-nums text-emerald-700">+{euro2(Number(mv.importo) || 0)}</span>
        <button type="button" onClick={modifica} title="Cambia" className="rounded p-0.5 text-slate-300 hover:bg-slate-100 hover:text-slate-600">
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button type="button" onClick={() => setTogli(true)} title="Togli" className="rounded p-0.5 text-slate-300 hover:bg-red-50 hover:text-red-600">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <p className="pl-[5.5rem] text-[11px] text-slate-500">
        {quote.length > 0 ? (
          <>
            su:{" "}
            {[...quote]
              .sort((a, b) => {
                const va = perVoce.get(a.voceId);
                const vb = perVoce.get(b.voceId);
                return (va?.mese || "9999").localeCompare(vb?.mese || "9999") || (va?.ordineRiga ?? 0) - (vb?.ordineRiga ?? 0);
              })
              .map((q) => {
                const v = perVoce.get(q.voceId);
                return `${v ? nomeVoce(v) : "voce"} ${euro2(q.importo)}`;
              })
              .join(" · ")}
          </>
        ) : (
          "non ancora su nessuna voce"
        )}
        {avanzo > 0.004 && <span className="text-emerald-700"> · in anticipo {euro2(avanzo)}</span>}
        {mv.nota && <span className="italic"> · {mv.nota}</span>}
      </p>
      {togli && (
        <div className="mt-1 flex items-center gap-2 rounded-lg bg-red-50 px-2 py-1 text-red-800">
          Tolgo questo incasso? Le voci che copriva tornano da pagare.
          <button type="button" onClick={() => togliMovimento(mv.id)} className="rounded bg-red-600 px-2 py-0.5 font-medium text-white">
            Sì, togli
          </button>
          <button type="button" onClick={() => setTogli(false)} className="rounded border border-red-200 px-2 py-0.5">
            No
          </button>
        </div>
      )}
    </div>
  );
}

function RigaVoce({ v, aziendaId, quote }: { v: VoceRicavo; aziendaId: string; quote: QuotaMovimento[] }) {
  const [paga, setPaga] = useState(false);
  const [dettagli, setDettagli] = useState(false);
  const [data, setData] = useState(oggiIso());
  const [fattura, setFattura] = useState("");
  const manca = Math.max(0, v.dovuto - v.pagato);
  const voce = { id: v.id, preventivoId: v.preventivoId, rigaId: v.rigaId, periodo: v.periodo };
  return (
    <div className="border-b border-slate-50 py-0.5 text-xs last:border-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-slate-700">
          {nomeVoce(v)}
          {!v.mese && <span className="ml-1 text-[10px] text-slate-400">(a fine lavoro)</span>}
        </span>
        <span className="w-20 text-right tabular-nums text-slate-600">{euro2(v.dovuto)}</span>
        <span className={cn("w-28 rounded-full px-1.5 text-center text-[10px] font-semibold", STILE_STATO[v.stato])}>
          {v.stato === "parziale" ? `mancano ${euro2(manca)}` : STATO_PAGAMENTO_LABELS[v.stato]}
        </span>
        {manca > 0.004 ? (
          <button
            type="button"
            onClick={() => setPaga(!paga)}
            className="rounded border border-emerald-300 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
          >
            Pagata
          </button>
        ) : (
          <span className="w-[3.6rem]" />
        )}
        <button type="button" onClick={() => setDettagli(!dettagli)} title="Importo dovuto e nota" className="rounded p-0.5 text-slate-300 hover:bg-slate-100 hover:text-slate-600">
          <Pencil className="h-3 w-3" />
        </button>
      </div>
      {quote.length > 0 && (
        <p className="text-[10px] text-slate-400">
          pagata con: {quote.map((q) => `${giorno(q.data)} ${euro2(q.importo)}${q.aMano ? "" : " (in automatico)"}`).join(" · ")}
        </p>
      )}
      {paga && (
        <div className="mt-1 flex flex-wrap items-center gap-2 rounded-lg bg-emerald-50 px-2 py-1 text-emerald-900">
          Registro un incasso di <b>{euro2(manca)}</b> per questa voce:
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} className="rounded border border-emerald-200 bg-white px-1 py-0.5" aria-label="Data" />
          <input value={fattura} onChange={(e) => setFattura(e.target.value)} placeholder="fattura n." className="w-24 rounded border border-emerald-200 bg-white px-1.5 py-0.5" aria-label="Fattura" />
          <button
            type="button"
            onClick={() => {
              aggiungiMovimento({
                aziendaId,
                data: data || oggiIso(),
                importo: manca,
                fattura: fattura.trim() || undefined,
                assegnazioni: [{ voceId: v.id, importo: manca }],
              });
              setPaga(false);
            }}
            className="rounded bg-emerald-700 px-2 py-0.5 font-medium text-white"
          >
            Registra
          </button>
          <button type="button" onClick={() => setPaga(false)} className="rounded p-0.5 hover:bg-emerald-100" aria-label="Chiudi">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {dettagli && (
        <div className="mt-1 flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-2 py-1 text-slate-500">
          <label className="flex items-center gap-1">
            dovuto €
            <input
              defaultValue={String(v.dovuto).replace(".", ",")}
              onBlur={(e) => {
                const n = leggiImporto(e.target.value);
                if (n === v.dovuto) return;
                aggiornaIncasso(voce, { importoDovuto: n === undefined || n === v.dovutoCalcolato ? undefined : n });
              }}
              className="w-20 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right tabular-nums"
            />
          </label>
          <span className="text-[10px]">dal preventivo {euro2(v.dovutoCalcolato)}</span>
          <input
            defaultValue={v.nota ?? ""}
            placeholder="nota"
            onBlur={(e) => {
              const t = e.target.value.trim();
              if (t !== (v.nota ?? "")) aggiornaIncasso(voce, { nota: t || undefined });
            }}
            className="min-w-[8rem] flex-1 rounded border border-slate-200 bg-white px-1.5 py-0.5"
          />
          <button type="button" onClick={() => setDettagli(false)} className="rounded p-0.5 hover:bg-slate-200" aria-label="Chiudi">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

function RigaCosto({ c, voce, modifica }: { c: Costo; voce?: string; modifica: () => void }) {
  const [togli, setTogli] = useState(false);
  const scaduto = !c.pagatoIl && !!c.pagareEntro && c.pagareEntro < oggiIso();
  return (
    <div className="border-b border-dashed border-slate-200 py-1 text-xs last:border-0">
      <div className="flex items-baseline gap-2">
        <span className="w-20 shrink-0 tabular-nums text-slate-500">{giorno(c.data)}</span>
        <span className="min-w-0 flex-1 truncate font-medium text-slate-800">
          {c.fornitore || TIPO_COSTO_LABELS[c.tipo]}
          {c.fattura && <span className="font-normal text-slate-400"> · fattura {c.fattura}</span>}
        </span>
        <span className="font-semibold tabular-nums text-slate-800">−{euro2(Number(c.importo) || 0)}</span>
        <button type="button" onClick={modifica} title="Cambia" className="rounded p-0.5 text-slate-300 hover:bg-slate-100 hover:text-slate-600">
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button type="button" onClick={() => setTogli(true)} title="Togli" className="rounded p-0.5 text-slate-300 hover:bg-red-50 hover:text-red-600">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <p className="pl-[5.5rem] text-[11px] text-slate-500">
        {[
          c.descrizione,
          c.ore ? `${String(c.ore).replace(".", ",")} h × ${euro2(c.tariffa ?? 0)}` : "",
          voce ? `su ${voce}` : "su tutto il cliente",
          c.ogniMese ? "ogni mese" : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        {" · "}
        {c.pagatoIl ? (
          <span className="text-emerald-700">
            pagata il {giorno(c.pagatoIl)}{" "}
            <button
              type="button"
              onClick={() => {
                updateCosto(c.id, { pagatoIl: undefined });
                annullaPagamentoFornitore(c.id);
              }}
              className="text-slate-400 underline-offset-2 hover:underline"
            >
              (togli)
            </button>
          </span>
        ) : c.pagareEntro ? (
          <span className={scaduto ? "font-semibold text-red-700" : "text-amber-700"}>
            da pagare entro il {giorno(c.pagareEntro)}{" "}
            <button type="button" onClick={() => updateCosto(c.id, { pagatoIl: oggiIso() })} className="font-medium text-emerald-700 underline-offset-2 hover:underline">
              Pagata oggi
            </button>
          </span>
        ) : (
          <span className="text-slate-400">
            pagamento non indicato{" "}
            <button type="button" onClick={() => updateCosto(c.id, { pagatoIl: oggiIso() })} className="font-medium text-emerald-700 underline-offset-2 hover:underline">
              Pagata oggi
            </button>
          </span>
        )}
      </p>
      {togli && (
        <div className="mt-1 flex items-center gap-2 rounded-lg bg-red-50 px-2 py-1 text-red-800">
          Tolgo questo costo{c.pagareEntro && !c.pagatoIl ? " (e il promemoria in calendario)" : ""}?
          <button type="button" onClick={() => removeCosto(c.id)} className="rounded bg-red-600 px-2 py-0.5 font-medium text-white">
            Sì, togli
          </button>
          <button type="button" onClick={() => setTogli(false)} className="rounded border border-red-200 px-2 py-0.5">
            No
          </button>
        </div>
      )}
    </div>
  );
}

// ── + INCASSO ────────────────────────────────────────────────────────────
function ModuloIncasso({
  aziendaId,
  prima,
  aperte,
  tuttiMovimenti,
  tutteVoci,
  chiudi,
}: {
  aziendaId: string;
  prima?: Movimento;
  aperte: VoceRicavo[];
  tuttiMovimenti: Movimento[];
  tutteVoci: VoceRicavo[];
  chiudi: () => void;
}) {
  const imp = useImpostazioni();
  const metodi = [...new Set([...METODI_PREDEFINITI, ...(imp.metodiPagamento ?? "").split("\n").map((x) => x.trim()).filter(Boolean)])];
  const [data, setData] = useState(prima?.data ?? oggiIso());
  const [importo, setImporto] = useState(prima ? String(prima.importo).replace(".", ",") : "");
  const [fattura, setFattura] = useState(prima?.fattura ?? "");
  const [metodo, setMetodo] = useState(prima?.metodo ?? "Bonifico");
  const [nota, setNota] = useState(prima?.nota ?? "");
  // la voce scelta a mano: solo per un incasso nuovo o con una sola voce scelta
  const [voce, setVoce] = useState(prima?.assegnazioni?.length === 1 ? prima.assegnazioni[0].voceId : "");
  const [errore, setErrore] = useState("");
  const n = leggiImporto(importo);

  // l'anteprima: lo stesso calcolo del conto, con questo incasso dentro
  const anteprima = useMemo(() => {
    if (!n || n <= 0) return null;
    const prova: Movimento = {
      id: "__prova__",
      aziendaId,
      data: data || oggiIso(),
      importo: n,
      createdAt: "9999",
      assegnazioni: voce ? [{ voceId: voce, importo: n }] : prima?.assegnazioni && prima.assegnazioni.length > 1 ? prima.assegnazioni : [],
    };
    const altri = tuttiMovimenti.filter((x) => x.id !== prima?.id);
    const d = distribuisciMovimenti(tutteVoci, [...altri, prova]);
    const perId = new Map(tutteVoci.map((v) => [v.id, v]));
    const qq = d.quote.filter((q) => q.movimentoId === prova.id);
    return {
      righe: qq.map((q) => ({ q, v: perId.get(q.voceId), resta: (() => { const v = d.voci.find((x) => x.id === q.voceId); return v ? v.dovuto - v.pagato : 0; })() })),
      avanzo: n - qq.reduce((s, q) => s + q.importo, 0),
    };
  }, [n, data, voce, aziendaId, tuttiMovimenti, tutteVoci, prima]);

  const salva = () => {
    if (!n || n <= 0) return setErrore("Scrivi l'importo incassato.");
    if (!data) return setErrore("Scrivi la data dell'incasso.");
    const assegnazioni = voce ? [{ voceId: voce, importo: n }] : prima?.assegnazioni && prima.assegnazioni.length > 1 ? prima.assegnazioni : [];
    const dati = { aziendaId, data, importo: n, fattura: fattura.trim() || undefined, metodo: metodo || undefined, nota: nota.trim() || undefined, assegnazioni };
    if (prima) cambiaMovimento(prima.id, dati);
    else aggiungiMovimento(dati);
    chiudi();
  };

  return (
    <div className="space-y-2 rounded-xl border-2 border-emerald-300 bg-emerald-50/40 p-3 text-xs">
      <div className="flex items-center gap-2">
        <p className="text-sm font-semibold text-emerald-900">{prima ? "Cambia l'incasso" : "+ Incasso"}</p>
        <button type="button" onClick={chiudi} className="ml-auto rounded p-0.5 hover:bg-emerald-100" aria-label="Chiudi">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Campo nome="Data">
          <input type="date" value={data} onChange={(e) => setData(e.target.value)} className="input-mini" />
        </Campo>
        <Campo nome="Importo €" errore={!!errore && !n}>
          <input
            value={importo}
            onChange={(e) => {
              setImporto(e.target.value);
              setErrore("");
            }}
            inputMode="decimal"
            autoFocus
            placeholder="0,00"
            className={cn("input-mini w-28 text-right tabular-nums", !!errore && !n && "border-red-500! bg-red-50 ring-2 ring-red-200")}
          />
        </Campo>
        <Campo nome="Fattura n.">
          <input value={fattura} onChange={(e) => setFattura(e.target.value)} placeholder="es. 140" className="input-mini w-28" />
        </Campo>
        <Campo nome="Come">
          <select value={metodo} onChange={(e) => setMetodo(e.target.value)} className="input-mini">
            {metodi.map((x) => (
              <option key={x}>{x}</option>
            ))}
            <option>Contanti</option>
            <option>Altro</option>
          </select>
        </Campo>
        <Campo nome="Va su">
          <select value={voce} onChange={(e) => setVoce(e.target.value)} className="input-mini max-w-[18rem]">
            <option value="">in automatico, sul dovuto più vecchio</option>
            {aperte.map((v) => (
              <option key={v.id} value={v.id}>
                {nomeVoce(v)} — mancano {euro2(v.dovuto - v.pagato)}
              </option>
            ))}
            {voce && !aperte.some((v) => v.id === voce) && <option value={voce}>la voce scelta prima</option>}
          </select>
        </Campo>
        <Campo nome="Nota">
          <input value={nota} onChange={(e) => setNota(e.target.value)} className="input-mini w-40" />
        </Campo>
      </div>
      {anteprima && (
        <div className="rounded-lg bg-white px-2 py-1.5">
          <p className="mb-0.5 font-semibold text-slate-600">Dove va</p>
          {anteprima.righe.length === 0 && <p className="text-slate-500">Non c&apos;è niente da pagare: resta come anticipo.</p>}
          {anteprima.righe.map(({ q, v, resta }) => (
            <p key={q.voceId} className="flex gap-2">
              <span className="min-w-0 flex-1 truncate">{v ? nomeVoce(v) : "voce"}</span>
              <span className="tabular-nums">{euro2(q.importo)}</span>
              <span className={cn("w-28 rounded-full px-1.5 text-center text-[10px] font-semibold", resta > 0.004 ? STILE_STATO.parziale : STILE_STATO.pagato)}>
                {resta > 0.004 ? `mancano ${euro2(resta)}` : "pagata"}
              </span>
            </p>
          ))}
          {anteprima.avanzo > 0.004 && (
            <p className="text-emerald-700">Avanzano {euro2(anteprima.avanzo)}: restano come anticipo e coprono da soli le prossime voci.</p>
          )}
        </div>
      )}
      <div className="flex items-center gap-2">
        <button type="button" onClick={salva} className="rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800">
          {prima ? "Salva" : "Registra l'incasso"}
        </button>
        {errore && <span className="font-medium text-red-600">{errore}</span>}
      </div>
    </div>
  );
}

// ── + COSTO ──────────────────────────────────────────────────────────────
type ComePaga = "pagata" | "entro" | "non_so";

function ModuloCosto({
  aziendaId,
  cliente,
  prima,
  preventivi,
  fornitoriNoti,
  chiudi,
}: {
  aziendaId: string;
  cliente: string;
  prima?: Costo;
  preventivi: PreventivoInviato[];
  fornitoriNoti: string[];
  chiudi: () => void;
}) {
  const [tipo, setTipo] = useState<TipoCosto>(prima?.tipo ?? "collaboratore");
  const [fornitore, setFornitore] = useState(prima?.fornitore ?? "");
  const [fattura, setFattura] = useState(prima?.fattura ?? "");
  const [data, setData] = useState(prima?.data?.slice(0, 10) ?? oggiIso());
  const [cosa, setCosa] = useState(prima?.descrizione ?? "");
  const [conOre, setConOre] = useState(prima ? !!prima.ore : true);
  const [oreTxt, setOreTxt] = useState(prima?.ore ? String(prima.ore).replace(".", ",") : "");
  const [tariffaTxt, setTariffaTxt] = useState(prima?.tariffa ? String(prima.tariffa).replace(".", ",") : "");
  const [importoTxt, setImportoTxt] = useState(prima && !prima.ore ? String(prima.importo).replace(".", ",") : "");
  const [lavoro, setLavoro] = useState(prima?.rigaId ? `${prima.preventivoId}|${prima.rigaId}` : prima?.preventivoId ? `${prima.preventivoId}|` : "");
  const [ogniMese, setOgniMese] = useState(!!prima?.ogniMese);
  const [come, setCome] = useState<ComePaga>(prima?.pagatoIl ? "pagata" : prima?.pagareEntro ? "entro" : "entro");
  const [pagataIl, setPagataIl] = useState(prima?.pagatoIl ?? oggiIso());
  const [entro, setEntro] = useState(prima?.pagareEntro ?? piuGiorni(prima?.data?.slice(0, 10) ?? oggiIso(), 30));
  const [errori, setErrori] = useState<Record<string, string>>({});

  const oreN = leggiImporto(oreTxt);
  const tariffaN = leggiImporto(tariffaTxt);
  const importo = conOre ? (oreN && tariffaN ? Math.round(oreN * tariffaN * 100) / 100 : undefined) : leggiImporto(importoTxt);
  const rosso = (k: string) => (errori[k] ? "border-red-500! bg-red-50 ring-2 ring-red-200" : "");
  const pulisci = (k: string) => errori[k] && setErrori((e) => ({ ...e, [k]: "" }));

  const salva = () => {
    const e: Record<string, string> = {};
    if (!fornitore.trim()) e.fornitore = "Scrivi chi l'ha fatto.";
    if (!data) e.data = "Scrivi la data della fattura.";
    if (conOre) {
      if (!oreN) e.ore = "Scrivi le ore.";
      if (!tariffaN) e.tariffa = "Scrivi la tariffa oraria.";
    } else if (!importo) e.importo = "Scrivi l'importo.";
    if (come === "entro" && !entro) e.entro = "Scrivi entro quando va pagata.";
    setErrori(e);
    if (Object.values(e).some(Boolean)) return;
    const [preventivoId, rigaId] = lavoro ? lavoro.split("|") : [undefined, undefined];
    const dati = {
      aziendaId,
      aziendaNome: cliente,
      data,
      importo: importo!,
      tipo,
      descrizione: cosa.trim() || undefined,
      fornitore: fornitore.trim(),
      fattura: fattura.trim() || undefined,
      ore: conOre ? oreN : undefined,
      tariffa: conOre ? tariffaN : undefined,
      preventivoId: preventivoId || undefined,
      rigaId: rigaId || undefined,
      ogniMese,
      pagatoIl: come === "pagata" ? pagataIl || oggiIso() : undefined,
      pagareEntro: come === "entro" ? entro : undefined,
    };
    if (prima) {
      updateCosto(prima.id, dati);
      if (prima.pagatoIl && !dati.pagatoIl) annullaPagamentoFornitore(prima.id);
    } else addCosto(dati);
    chiudi();
  };

  const msg = (k: string) => errori[k] && <span className="block text-[10px] font-medium text-red-600">{errori[k]}</span>;

  return (
    <div className="space-y-2 rounded-xl border-2 border-slate-300 bg-slate-50 p-3 text-xs">
      <div className="flex items-center gap-2">
        <p className="text-sm font-semibold text-slate-900">{prima ? "Cambia il costo" : "+ Costo"}</p>
        <span className="text-slate-500">la fattura di un fornitore o di una partita IVA che ha lavorato per {cliente}</span>
        <button type="button" onClick={chiudi} className="ml-auto rounded p-0.5 hover:bg-slate-200" aria-label="Chiudi">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <Campo nome="Tipo">
          <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoCosto)} className="input-mini">
            {TIPI_COSTO.map((t) => (
              <option key={t} value={t}>
                {TIPO_COSTO_LABELS[t]}
              </option>
            ))}
          </select>
        </Campo>
        <Campo nome="Chi l'ha fatto">
          <input
            value={fornitore}
            onChange={(e) => {
              setFornitore(e.target.value);
              pulisci("fornitore");
            }}
            list="fornitori-noti"
            autoFocus
            placeholder="es. Mario Rossi"
            className={cn("input-mini w-44", rosso("fornitore"))}
          />
          <datalist id="fornitori-noti">
            {fornitoriNoti.map((f) => (
              <option key={f} value={f} />
            ))}
          </datalist>
          {msg("fornitore")}
        </Campo>
        <Campo nome="Fattura n.">
          <input value={fattura} onChange={(e) => setFattura(e.target.value)} placeholder="es. 12/2026" className="input-mini w-28" />
        </Campo>
        <Campo nome="Data fattura">
          <input
            type="date"
            value={data}
            onChange={(e) => {
              setData(e.target.value);
              pulisci("data");
            }}
            className={cn("input-mini", rosso("data"))}
          />
          {msg("data")}
        </Campo>
        <Campo nome="Su quale lavoro">
          <select value={lavoro} onChange={(e) => setLavoro(e.target.value)} className="input-mini max-w-[20rem]">
            <option value="">tutto il cliente</option>
            {preventivi.map((p) => (
              <optgroup key={p.id} label={etichettaPrev(p)}>
                <option value={`${p.id}|`}>tutto il preventivo</option>
                {p.righe.map((r, i) => (
                  <option key={r.id ?? i} value={`${p.id}|${r.id ?? ""}`}>
                    {r.nome}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </Campo>
      </div>
      <Campo nome="Cosa ha fatto">
        <input value={cosa} onChange={(e) => setCosa(e.target.value)} placeholder="es. riprese video per i Reel di ottobre" className="input-mini w-full" />
      </Campo>
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex gap-1 rounded-lg bg-white p-0.5">
          {[
            [true, "Ore × tariffa"],
            [false, "Importo"],
          ].map(([v, n]) => (
            <button
              key={String(v)}
              type="button"
              onClick={() => setConOre(v as boolean)}
              className={cn("rounded-md px-2 py-1 font-medium", conOre === v ? "bg-slate-800 text-white" : "text-slate-500")}
            >
              {n as string}
            </button>
          ))}
        </div>
        {conOre ? (
          <>
            <Campo nome="Ore">
              <input
                value={oreTxt}
                onChange={(e) => {
                  setOreTxt(e.target.value);
                  pulisci("ore");
                }}
                inputMode="decimal"
                placeholder="es. 10"
                className={cn("input-mini w-20 text-right tabular-nums", rosso("ore"))}
              />
              {msg("ore")}
            </Campo>
            <Campo nome="€ all'ora">
              <input
                value={tariffaTxt}
                onChange={(e) => {
                  setTariffaTxt(e.target.value);
                  pulisci("tariffa");
                }}
                inputMode="decimal"
                placeholder="es. 30"
                className={cn("input-mini w-20 text-right tabular-nums", rosso("tariffa"))}
              />
              {msg("tariffa")}
            </Campo>
            <p className="pt-4 font-semibold tabular-nums text-slate-700">= {importo ? euro2(importo) : "—"}</p>
          </>
        ) : (
          <Campo nome="Importo € (IVA esclusa)">
            <input
              value={importoTxt}
              onChange={(e) => {
                setImportoTxt(e.target.value);
                pulisci("importo");
              }}
              inputMode="decimal"
              placeholder="0,00"
              className={cn("input-mini w-28 text-right tabular-nums", rosso("importo"))}
            />
            {msg("importo")}
          </Campo>
        )}
        <label className="flex items-center gap-1.5 pt-4 text-slate-600">
          <input type="checkbox" checked={ogniMese} onChange={(e) => setOgniMese(e.target.checked)} className="h-3.5 w-3.5" />
          si ripete ogni mese (abbonamento)
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-white px-2 py-1.5">
        <span className="font-semibold text-slate-600">Pagamento</span>
        <label className="flex items-center gap-1">
          <input type="radio" name="come-paga" checked={come === "entro"} onChange={() => setCome("entro")} />
          da pagare entro
          <input
            type="date"
            value={entro}
            onChange={(e) => {
              setEntro(e.target.value);
              setCome("entro");
              pulisci("entro");
            }}
            className={cn("input-mini", rosso("entro"))}
          />
        </label>
        <label className="flex items-center gap-1">
          <input type="radio" name="come-paga" checked={come === "pagata"} onChange={() => setCome("pagata")} />
          già pagata il
          <input
            type="date"
            value={pagataIl}
            onChange={(e) => {
              setPagataIl(e.target.value);
              setCome("pagata");
            }}
            className="input-mini"
          />
        </label>
        <label className="flex items-center gap-1">
          <input type="radio" name="come-paga" checked={come === "non_so"} onChange={() => setCome("non_so")} />
          non lo so ancora
        </label>
        {come === "entro" && (
          <span className="text-amber-700">
            Ti arriva il promemoria «{`Pagare ${fornitore.trim() || "…"}${fattura.trim() ? ` · fattura ${fattura.trim()}` : ""}`}» nello scadenziario e nel calendario.
          </span>
        )}
        {msg("entro")}
      </div>
      <div className="flex items-center gap-2">
        <button type="button" onClick={salva} className="rounded-lg bg-slate-800 px-3 py-1.5 font-semibold text-white hover:bg-slate-900">
          {prima ? "Salva" : "Registra il costo"}
        </button>
        {Object.values(errori).some(Boolean) && <span className="font-medium text-red-600">Non salvato: correggi i campi in rosso.</span>}
      </div>
    </div>
  );
}

function Campo({ nome, children, errore }: { nome: string; children: React.ReactNode; errore?: boolean }) {
  return (
    <label className={cn("flex flex-col gap-0.5 text-[10px] font-semibold uppercase tracking-wide", errore ? "text-red-600" : "text-slate-500")}>
      {nome}
      <span className="text-xs font-normal normal-case tracking-normal text-slate-800">{children}</span>
    </label>
  );
}
