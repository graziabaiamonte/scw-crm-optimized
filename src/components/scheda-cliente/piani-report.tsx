"use client";

// 🗓️ LA SCHEDA «PIANI E REPORT» DEL CLIENTE (09/12/2026, task B5 del piano
// «stile Jira»). I piani mensili (PED) e i report mensili del cliente, più
// il collegamento alla sua cartella su SharePoint, dove finiscono i PDF.
// Il link alla cartella è quello già salvato nell'anagrafica: qui non si
// chiama SharePoint (il controllo della cartella lo fa la scheda Dati).
import { useRouter } from "next/navigation";
import { FolderOpen } from "lucide-react";
import {
  STATO_PIANO_LABELS,
  STATO_PIANO_BADGE,
  type Piano,
} from "@/lib/piani-store";
import { etichettaMese } from "@/lib/lavori-store";
import {
  STATO_REPORT_LABEL,
  meseReport,
  type ReportMensile,
} from "@/lib/report-mensili-store";
import type { Contatto } from "@/lib/contatti-store";
import type { Collegato } from "@/lib/collegati-cliente";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import { Riquadro, SegnoPerNome } from "@/components/scheda-cliente/comune";
import { cn } from "@/lib/utils";

export function PianiReport({
  azienda,
  piani,
  reportMensili,
}: {
  azienda: Contatto;
  piani: Collegato<Piano>[];
  reportMensili: Collegato<ReportMensile>[];
}) {
  const router = useRouter();
  const apriPiano = (p: Piano) => router.push(`/piani?apri=${p.id}`);
  const apriReport = (r: ReportMensile) =>
    router.push(`/report/mensile?azienda=${r.aziendaId}&mese=${r.mese}`);

  const colPiani: Colonna<Collegato<Piano>>[] = [
    {
      key: "mese",
      label: "Mese",
      ordina: (p) => p.mese,
      render: (p) => (
        <button
          type="button"
          onClick={() => apriPiano(p)}
          className="text-left font-medium text-blue-700 hover:underline"
        >
          {etichettaMese(p.mese)}
        </button>
      ),
    },
    {
      key: "servizio",
      label: "Servizio",
      filtro: (p) => p.servizioNome,
      render: (p) => (
        <span className="text-sm text-slate-700">
          {p.servizioNome}
          <SegnoPerNome perNome={p.perNome} />
        </span>
      ),
    },
    {
      key: "stato",
      label: "Stato",
      filtro: (p) => STATO_PIANO_LABELS[p.stato],
      render: (p) => (
        <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", STATO_PIANO_BADGE[p.stato])}>
          {STATO_PIANO_LABELS[p.stato]}
        </span>
      ),
    },
    {
      key: "righe",
      label: "Righe",
      ordina: (p) => p.righe.length,
      render: (p) => <span className="text-xs tabular-nums text-slate-500">{p.righe.length}</span>,
    },
  ];

  const colReport: Colonna<Collegato<ReportMensile>>[] = [
    {
      key: "mese",
      label: "Mese",
      ordina: (r) => r.mese,
      render: (r) => (
        <button
          type="button"
          onClick={() => apriReport(r)}
          className="text-left font-medium text-blue-700 hover:underline"
        >
          {meseReport(r.mese)}
        </button>
      ),
    },
    {
      key: "stato",
      label: "Stato",
      filtro: (r) => STATO_REPORT_LABEL[r.stato],
      render: (r) => <span className="text-xs text-slate-600">{STATO_REPORT_LABEL[r.stato]}</span>,
    },
    {
      key: "pdf",
      label: "PDF",
      nonOrdinabile: true,
      render: (r) =>
        r.pdfUrl ? (
          <a
            href={r.pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-blue-700 hover:underline"
          >
            {r.pdfNome ?? "Apri"}
          </a>
        ) : (
          <span className="text-slate-300">—</span>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      {azienda.cartellaSpUrl && (
        <a
          href={azienda.cartellaSpUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
        >
          <FolderOpen className="h-4 w-4 text-slate-400" />
          Cartella su SharePoint{azienda.cartellaSpNome ? `: ${azienda.cartellaSpNome}` : ""}
        </a>
      )}
      <Riquadro titolo={`Piani mensili (${piani.length})`}>
        <ListaTabella
          righe={[...piani].sort((a, b) => b.mese.localeCompare(a.mese))}
          colonne={colPiani}
          onApri={apriPiano}
          perPagina={12}
          vuoto="Nessun piano mensile per questo cliente."
        />
      </Riquadro>
      <Riquadro titolo={`Report mensili (${reportMensili.length})`}>
        <ListaTabella
          righe={[...reportMensili].sort((a, b) => b.mese.localeCompare(a.mese))}
          colonne={colReport}
          onApri={apriReport}
          perPagina={12}
          vuoto="Nessun report mensile per questo cliente."
        />
      </Riquadro>
    </div>
  );
}
