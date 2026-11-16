"use client";

// 🖨️ LA STAMPA DELLA SITUAZIONE DEL CLIENTE (16/11/2026): fuori dal menù e
// senza cornice, si apre da «Scarica PDF» (/stampa-situazione?azienda=<id>)
// e si salva col dialogo di stampa («Salva come PDF»), come i report.
// Gli avvisi già guardati non si stampano; quelli aperti restano in cima.
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useRole } from "@/components/role-context";
import { SituazioneCliente } from "@/components/situazione-cliente";
import { useSituazioni, meseLungo } from "@/lib/situazioni-store";
import { useContatti } from "@/lib/contatti-store";

export default function PaginaStampaSituazione() {
  return (
    <Suspense fallback={null}>
      <Stampa />
    </Suspense>
  );
}

function Stampa() {
  const params = useSearchParams();
  const { role, capabilities } = useRole();
  const situazioni = useSituazioni();
  const aziende = useContatti();
  const s = situazioni.find((x) => x.aziendaId === params.get("azienda"));
  if (role !== "admin" && !capabilities.includes("marketing"))
    return <p className="p-8 text-sm text-slate-500">La situazione dei clienti la vedono la Proprietà e il Marketing.</p>;
  if (!s) return <p className="p-8 text-sm text-slate-500">Situazione non trovata.</p>;
  const a = aziende.find((x) => x.id === s.aziendaId);
  const nome = (a ? a.azienda || a.nome : s.aziendaNome) || "";
  const mesi = s.dati.mesi;
  return (
    <div className="mx-auto max-w-[60rem] bg-white p-6 text-slate-900 print:max-w-none print:p-0">
      <style>{"@page { size: A4; margin: 10mm 11mm; } @media print { body { background: #fff; } }"}</style>
      <button
        type="button"
        onClick={() => window.print()}
        className="mb-4 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white print:hidden"
      >
        Stampa o salva come PDF
      </button>
      <header className="mb-3 flex items-start justify-between border-b-2 border-red-600 pb-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-scalaweb.png" alt="Scalaweb" className="h-6" />
        <div className="text-right text-xs text-slate-500">
          Situazione del cliente
          <br />
          stampata il {new Date().toLocaleDateString("it-IT")}
        </div>
      </header>
      <h1 className="text-2xl font-bold">{nome}</h1>
      <p className="mb-3 text-sm text-slate-500">
        {s.analisi.titolo ?? `Com'è andata a ${meseLungo(mesi[mesi.length - 1])}`} · dai report mensili di Scalaweb,{" "}
        {meseLungo(mesi[0])} – {meseLungo(mesi[mesi.length - 1])}
      </p>
      <SituazioneCliente s={s} stampa />
    </div>
  );
}
