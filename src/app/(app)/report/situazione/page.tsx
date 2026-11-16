"use client";

// 📈 REPORT › MARKETING › «SITUAZIONE DEL CLIENTE» (16/11/2026, richiesta di
// Simone). Si sceglie il cliente e si vede com'è andata: gli avvisi sui
// numeri da verificare, l'analisi e tutti i numeri mese per mese. «Scarica
// PDF» apre la stampa. La vedono Proprietà e Marketing.
// Dalla scheda di un'azienda si arriva qui già sul cliente (?azienda=<id>).
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, FileDown, TrendingUp } from "lucide-react";
import { useRole } from "@/components/role-context";
import { SituazioneCliente } from "@/components/situazione-cliente";
import { useSituazioni } from "@/lib/situazioni-store";
import { useContatti } from "@/lib/contatti-store";

export default function PaginaSituazione() {
  const { role, capabilities } = useRole();
  const situazioni = useSituazioni();
  const aziende = useContatti();
  const [scelta, setScelta] = useState("");

  // arrivando dalla scheda azienda: il cliente è già scelto
  useEffect(() => {
    const t = setTimeout(() => {
      const id = new URLSearchParams(window.location.search).get("azienda");
      if (id) setScelta(id);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const nome = (aziendaId: string, riserva?: string) => {
    const a = aziende.find((x) => x.id === aziendaId);
    return (a ? a.azienda || a.nome : riserva) || "—";
  };
  const elenco = useMemo(
    () => [...situazioni].sort((a, b) => nome(a.aziendaId, a.aziendaNome).localeCompare(nome(b.aziendaId, b.aziendaNome))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [situazioni, aziende],
  );
  const s = situazioni.find((x) => x.aziendaId === scelta) ?? (scelta ? undefined : elenco[0]);

  if (role !== "admin" && !capabilities.includes("marketing"))
    return (
      <div className="rounded-xl border border-dashed border-slate-200 px-4 py-12 text-center text-sm text-slate-400">
        La situazione dei clienti la vedono la Proprietà e il Marketing.
      </div>
    );

  const ultimoMese = s?.dati.mesi[s.dati.mesi.length - 1];

  return (
    <div className="space-y-3">
      <Link href="/report" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Report
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-slate-900">
            <TrendingUp className="h-6 w-6" /> Situazione del cliente
          </h1>
          <p className="text-sm text-slate-500">
            {s && ultimoMese
              ? `${nome(s.aziendaId, s.aziendaNome)} · situazione a ${new Date(`${ultimoMese}-15`).toLocaleDateString("it-IT", { month: "long", year: "numeric" })}${s.dati.ultimoReport ? ` · dai report mensili (ultimo: ${s.dati.ultimoReport})` : ""}`
              : "Com'è andata, cosa proporre e cosa dire al cliente, dai numeri dei suoi canali."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex flex-col gap-0.5 text-xs text-slate-500">
            Cliente
            <select
              value={s?.aziendaId ?? ""}
              onChange={(e) => setScelta(e.target.value)}
              className="input min-w-[15rem] py-1.5 text-sm"
            >
              {elenco.length === 0 && <option value="">Nessun cliente ancora</option>}
              {elenco.map((x) => (
                <option key={x.id} value={x.aziendaId}>
                  {nome(x.aziendaId, x.aziendaNome)}
                </option>
              ))}
            </select>
          </label>
          {s && (
            <a
              href={`/stampa-situazione?azienda=${s.aziendaId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-800 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-900"
            >
              <FileDown className="h-4 w-4" /> Scarica PDF
            </a>
          )}
        </div>
      </div>

      {!s ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
          {scelta
            ? "Per questo cliente non c'è ancora una situazione: la prepara Claude leggendo i suoi report mensili."
            : "Nessuna situazione ancora: le prepara Claude leggendo i report mensili dei clienti."}
        </div>
      ) : (
        <SituazioneCliente s={s} />
      )}
      <p className="text-xs text-slate-400">
        Oggi i numeri li carica Claude dai report PDF di «Brief e Report» su SharePoint. Quando i canali saranno collegati al CRM arriveranno da soli.
      </p>
    </div>
  );
}
