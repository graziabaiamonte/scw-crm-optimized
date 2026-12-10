"use client";

// 📄 LA SCHEDA «PREVENTIVI E CONTRATTI» DEL CLIENTE (09/12/2026, task B5
// del piano «stile Jira»). I preventivi (il clic apre il preventivo nella
// sua pagina) e i contratti con lo stato di oggi. I totali li vedono solo
// Amministrazione e Proprietà (`vedeEconomia`).
import { useRouter } from "next/navigation";
import {
  statoPreventivo,
  STATO_PREV_LABELS,
  STATO_PREV_BADGE,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import {
  statoEffettivo,
  STATO_CONTRATTO_LABELS,
  STATO_CONTRATTO_BADGE,
  type Contratto,
} from "@/lib/contratti-store";
import { totaliPreventivo } from "@/lib/preventivo-store";
import { numeroDi, formattaCodice } from "@/lib/progressivi-store";
import type { Collegato } from "@/lib/collegati-cliente";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import { Riquadro, SegnoPerNome, dataLunga } from "@/components/scheda-cliente/comune";
import { cn } from "@/lib/utils";

const euro = (v: number) =>
  v.toLocaleString("it-IT", { style: "currency", currency: "EUR" });

export function PreventiviContratti({
  preventivi,
  contratti,
  vedeSoldi,
}: {
  preventivi: Collegato<PreventivoInviato>[];
  contratti: Collegato<Contratto>[];
  vedeSoldi: boolean;
}) {
  const router = useRouter();
  const apri = (p: PreventivoInviato) => router.push(`/preventivi?apri=${p.id}`);

  const colPreventivi: Colonna<Collegato<PreventivoInviato>>[] = [
    {
      key: "numero",
      label: "Codice",
      larghezza: "w-28",
      ordina: (p) => numeroDi("preventivi", p.id) ?? null,
      render: (p) => (
        <button
          type="button"
          onClick={() => apri(p)}
          className="font-mono text-xs text-blue-700 hover:underline"
        >
          {formattaCodice("preventivi", numeroDi("preventivi", p.id))}
        </button>
      ),
    },
    {
      key: "data",
      label: "Data",
      ordina: (p) => p.data,
      render: (p) => (
        <span className="text-xs tabular-nums text-slate-600">
          {dataLunga(p.data)}
          <SegnoPerNome perNome={p.perNome} />
        </span>
      ),
    },
    {
      key: "stato",
      label: "Stato",
      filtro: (p) => STATO_PREV_LABELS[statoPreventivo(p)],
      render: (p) => {
        const s = statoPreventivo(p);
        return (
          <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", STATO_PREV_BADGE[s])}>
            {STATO_PREV_LABELS[s]}
          </span>
        );
      },
    },
    {
      key: "voci",
      label: "Voci",
      filtro: (p) => p.righe.map((r) => r.nome).join(" "),
      ordina: (p) => p.righe.length,
      render: (p) => (
        <span className="block max-w-[20rem] truncate text-xs text-slate-600" title={p.righe.map((r) => r.nome).join(", ")}>
          {p.righe.length} · {p.righe.map((r) => r.nome).join(", ")}
        </span>
      ),
    },
    ...(vedeSoldi
      ? [
          {
            key: "totale",
            label: "Imponibile",
            ordina: (p: PreventivoInviato) => totaliPreventivo(p.righe, p.scontoPct).imponibile,
            render: (p: PreventivoInviato) => (
              <span className="tabular-nums text-sm text-slate-800">
                {euro(totaliPreventivo(p.righe, p.scontoPct).imponibile)}
              </span>
            ),
          } satisfies Colonna<Collegato<PreventivoInviato>>,
        ]
      : []),
  ];

  const colContratti: Colonna<Collegato<Contratto>>[] = [
    {
      key: "oggetto",
      label: "Contratto",
      filtro: (c) => c.oggetto,
      render: (c) => (
        <span className="font-medium text-slate-800">
          {c.oggetto}
          <SegnoPerNome perNome={c.perNome} />
        </span>
      ),
    },
    {
      key: "inizio",
      label: "Inizio",
      ordina: (c) => c.dataInizio,
      render: (c) => <span className="text-xs tabular-nums text-slate-600">{dataLunga(c.dataInizio)}</span>,
    },
    {
      key: "scadenza",
      label: "Scadenza",
      ordina: (c) => c.dataScadenza,
      render: (c) => <span className="text-xs tabular-nums text-slate-600">{dataLunga(c.dataScadenza)}</span>,
    },
    {
      key: "stato",
      label: "Stato",
      filtro: (c) => STATO_CONTRATTO_LABELS[statoEffettivo(c)],
      render: (c) => {
        const s = statoEffettivo(c);
        return (
          <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", STATO_CONTRATTO_BADGE[s])}>
            {STATO_CONTRATTO_LABELS[s]}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <Riquadro titolo={`Preventivi (${preventivi.length})`}>
        <ListaTabella
          righe={[...preventivi].sort((a, b) => b.data.localeCompare(a.data))}
          colonne={colPreventivi}
          onApri={apri}
          perPagina={10}
          vuoto="Nessun preventivo per questo cliente."
        />
      </Riquadro>
      <Riquadro titolo={`Contratti (${contratti.length})`}>
        <ListaTabella
          righe={[...contratti].sort((a, b) => b.dataInizio.localeCompare(a.dataInizio))}
          colonne={colContratti}
          perPagina={10}
          vuoto="Nessun contratto per questo cliente."
        />
      </Riquadro>
    </div>
  );
}
