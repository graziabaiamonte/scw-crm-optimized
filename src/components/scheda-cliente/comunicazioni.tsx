"use client";

// 💬 LA SCHEDA «COMUNICAZIONI» DEL CLIENTE (09/12/2026, task B5 del piano
// «stile Jira»). Le comunicazioni legate al cliente (le stesse del pannello
// Relazioni); il clic le apre nella pagina Comunicazioni.
import { useRouter } from "next/navigation";
import { STATO_TICKET_LABELS, type Ticket } from "@/lib/tickets-store";
import { COLONNA_DA_TICKET } from "@/lib/bacheca";
import type { Collegato } from "@/lib/collegati-cliente";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import { SegnoPerNome, dataLunga } from "@/components/scheda-cliente/comune";
import { cn } from "@/lib/utils";

const COLORE_STATO: Record<Ticket["stato"], string> = {
  aperto: "bg-slate-100 text-slate-700",
  in_lavorazione: "bg-amber-100 text-amber-800",
  chiuso: "bg-emerald-100 text-emerald-700",
};
const PRIORITA: Record<Ticket["priorita"], string> = {
  alta: "🔴 Alta",
  media: "🟡 Media",
  bassa: "🟢 Bassa",
};
const PESO = { alta: 0, media: 1, bassa: 2 } as const;

export function ComunicazioniCliente({
  comunicazioni,
}: {
  comunicazioni: Collegato<Ticket>[];
}) {
  const router = useRouter();
  const apri = (t: Ticket) => router.push(`/assistenza?apri=${t.id}`);

  const colonne: Colonna<Collegato<Ticket>>[] = [
    {
      key: "titolo",
      label: "Comunicazione",
      filtro: (t) => t.titolo,
      render: (t) => (
        <span>
          <button
            type="button"
            onClick={() => apri(t)}
            className="text-left font-medium text-blue-700 hover:underline"
          >
            {t.titolo}
          </button>
          <SegnoPerNome perNome={t.perNome} />
        </span>
      ),
    },
    {
      key: "stato",
      label: "Stato",
      filtro: (t) => STATO_TICKET_LABELS[t.stato],
      // in ordine di Bacheca: da fare, in corso, fatto
      ordina: (t) => ["da_fare", "in_corso", "fatto"].indexOf(COLONNA_DA_TICKET[t.stato]),
      render: (t) => (
        <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", COLORE_STATO[t.stato])}>
          {STATO_TICKET_LABELS[t.stato]}
        </span>
      ),
    },
    {
      key: "priorita",
      label: "Priorità",
      filtro: (t) => PRIORITA[t.priorita] ?? "",
      ordina: (t) => PESO[t.priorita] ?? 1,
      render: (t) => <span className="whitespace-nowrap text-xs">{PRIORITA[t.priorita] ?? "—"}</span>,
    },
    {
      key: "data",
      label: "Aperta il",
      ordina: (t) => t.createdAt,
      render: (t) => <span className="text-xs tabular-nums text-slate-600">{dataLunga(t.createdAt)}</span>,
    },
    {
      key: "da",
      label: "Da",
      filtro: (t) => t.creatoDaNome ?? "",
      render: (t) => <span className="text-xs text-slate-600">{t.creatoDaNome ?? "—"}</span>,
    },
  ];

  return (
    <ListaTabella
      // le aperte in cima, poi le più recenti
      righe={[...comunicazioni].sort(
        (a, b) =>
          (a.stato === "chiuso" ? 1 : 0) - (b.stato === "chiuso" ? 1 : 0) ||
          b.createdAt.localeCompare(a.createdAt),
      )}
      colonne={colonne}
      onApri={apri}
      vuoto="Nessuna comunicazione per questo cliente."
    />
  );
}
