"use client";

// 📁 LA SCHEDA «PROGETTI» DEL CLIENTE (09/12/2026, task B5 del piano
// «stile Jira»). Tutti i progetti del cliente con l'avanzamento degli
// step.
// A FISARMONICA (10/12/2026, richiesta dell'utente): la sveglia ⏰ non c'è
// più, e il clic su un progetto lo apre QUI, sotto la sua riga, con tutto
// quello che prima stava nella sveglia: nota, comunicazioni, stato, data
// di consegna (`AzioniProgetto`) e ore, piano, campagna e le sezioni con
// gli step da spuntare, timer e note (`DettaglioProgetto`). Se ne possono
// tenere aperti più insieme; `?progetto=<id>` arriva già aperto (da
// Panoramica, Bacheca, Dashboard, Ctrl+K…) e lo porta a vista.
// Di partenza solo quelli APERTI (lo stesso numero della linguetta e del
// pannello Relazioni, `progettiAperti`); «Tutti» mostra anche i chiusi, i
// giri dei mesi che non sono ancora cominciati e i sospesi.
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  cardProgetto,
  COLONNA_LABELS,
  progettoInBacheca,
  type CardBacheca,
} from "@/lib/bacheca";
import { progettoChiuso, type Lavoro } from "@/lib/lavori-store";
import { useProgettoSospeso } from "@/lib/sospensioni";
import type { Collegato } from "@/lib/collegati-cliente";
import { ListaTabella, type Colonna } from "@/components/lista-tabella";
import { AzioniProgetto, DettaglioProgetto } from "@/components/progetto-lavoro";
import { dataBreve, ETICHETTA_SEGNALE } from "@/components/bacheca/card-bacheca";
import { BarraStep, SegnoPerNome } from "@/components/scheda-cliente/comune";
import { cn } from "@/lib/utils";

type Riga = {
  id: string;
  l: Collegato<Lavoro>;
  card: CardBacheca;
  aperto: boolean;
  stato: string;
  classe: string;
};

export function ProgettiCliente({ progetti }: { progetti: Collegato<Lavoro>[] }) {
  const sospeso = useProgettoSospeso();
  // il progetto chiesto dall'indirizzo arriva già aperto
  const chiesto = useSearchParams().get("progetto");
  const [aperti, setAperti] = useState<Set<string>>(
    () => new Set(chiesto ? [chiesto] : []),
  );
  const cambia = (id: string) =>
    setAperti((prima) => {
      const dopo = new Set(prima);
      if (dopo.has(id)) dopo.delete(id);
      else dopo.add(id);
      return dopo;
    });
  // un progetto chiuso o futuro sta solo in «Tutti»: se è quello chiesto,
  // si parte da «Tutti», altrimenti non si vedrebbe
  const [tutti, setTutti] = useState(
    () => !!chiesto && progetti.some((l) => l.id === chiesto && (progettoChiuso(l) || sospeso(l))),
  );

  const righe = useMemo(() => {
    const adesso = new Date();
    return progetti.map((l): Riga => {
      const card = cardProgetto(l);
      const chiuso = progettoChiuso(l);
      const fermo = sospeso(l);
      const inBacheca = progettoInBacheca(l, adesso);
      const aperto = !chiuso && inBacheca && !fermo;
      const [stato, classe] = chiuso
        ? ["Fatto", "bg-emerald-100 text-emerald-700"]
        : fermo
          ? ["Sospeso", "bg-slate-200 text-slate-600"]
          : !inBacheca
            ? [(l.sezioni?.length ?? 0) === 0 ? "Senza step" : "Giro non ancora aperto", "bg-slate-100 text-slate-500"]
            : card.segnale
              ? [ETICHETTA_SEGNALE[card.segnale], "bg-red-50 text-red-700"]
              : card.colonna === "in_corso"
                ? [COLONNA_LABELS.in_corso, "bg-amber-100 text-amber-800"]
                : [COLONNA_LABELS.da_fare, "bg-slate-100 text-slate-700"];
      return { id: l.id, l, card, aperto, stato, classe };
    });
  }, [progetti, sospeso]);

  const inCorso = righe.filter((r) => r.aperto);
  const visibili = tutti ? righe : inCorso;

  // arrivando con ?progetto=<id> lo si apre (anche se la linguetta era già
  // montata: si aggiorna durante il disegno, non in un effetto)…
  const [giaChiesto, setGiaChiesto] = useState(chiesto);
  if (chiesto !== giaChiesto) {
    setGiaChiesto(chiesto);
    if (chiesto) {
      setAperti((prima) => new Set(prima).add(chiesto));
      if (!righe.some((r) => r.id === chiesto && r.aperto)) setTutti(true);
    }
  }
  // …e lo si porta a vista
  useEffect(() => {
    if (!chiesto) return;
    const t = window.setTimeout(
      () => document.getElementById(`progetto-${chiesto}`)?.scrollIntoView({ block: "start", behavior: "smooth" }),
      150,
    );
    return () => window.clearTimeout(t);
  }, [chiesto]);

  const colonne: Colonna<Riga>[] = [
    {
      key: "titolo",
      label: "Progetto",
      filtro: (r) => r.card.titolo,
      render: (r) => (
        <span>
          <button
            type="button"
            id={`progetto-${r.id}`}
            onClick={() => cambia(r.id)}
            aria-expanded={aperti.has(r.id)}
            title={aperti.has(r.id) ? "Chiudi il progetto" : "Apri il progetto con i suoi step"}
            className="inline-flex scroll-mt-24 items-center gap-1 text-left font-medium text-blue-700 hover:underline"
          >
            {aperti.has(r.id) ? (
              <ChevronDown className="h-4 w-4 shrink-0" />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0" />
            )}
            {r.card.titolo}
          </button>
          <SegnoPerNome perNome={r.l.perNome} />
        </span>
      ),
    },
    {
      key: "stato",
      label: "Stato",
      filtro: (r) => r.stato,
      render: (r) => (
        <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", r.classe)}>
          {r.stato}
        </span>
      ),
    },
    {
      key: "step",
      label: "Step",
      ordina: (r) =>
        r.card.avanzamento?.totali ? r.card.avanzamento.fatti / r.card.avanzamento.totali : null,
      render: (r) =>
        r.card.avanzamento?.totali ? (
          <BarraStep fatti={r.card.avanzamento.fatti} totali={r.card.avanzamento.totali} />
        ) : (
          <span className="text-slate-300">—</span>
        ),
    },
    {
      key: "prossimo",
      label: "Prossimo step",
      filtro: (r) => r.card.prossimoStep ?? "",
      render: (r) => (
        <span className="block max-w-[16rem] truncate text-xs text-slate-600">
          {r.card.prossimoStep ?? "—"}
        </span>
      ),
    },
    {
      key: "scadenza",
      label: "Scadenza",
      ordina: (r) => r.l.scadenza ?? null,
      render: (r) => (
        <span className="text-xs tabular-nums text-slate-600">
          {dataBreve(r.l.scadenza) || "—"}
        </span>
      ),
    },
    {
      key: "chi",
      label: "Chi ci lavora",
      filtro: (r) => r.card.personeNomi.join(", "),
      render: (r) => (
        <span className="block max-w-[12rem] truncate text-xs text-slate-600">
          {r.card.personeNomi.join(", ") || "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => setTutti(false)}
          className={cn(
            "rounded-full border px-3 py-1 font-medium",
            !tutti ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50",
          )}
        >
          Aperti ({inCorso.length})
        </button>
        <button
          type="button"
          onClick={() => setTutti(true)}
          className={cn(
            "rounded-full border px-3 py-1 font-medium",
            tutti ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 text-slate-600 hover:bg-slate-50",
          )}
        >
          Tutti ({righe.length})
        </button>
        <span className="text-slate-400">Clic su un progetto: si apre qui sotto con i suoi step.</span>
      </div>
      <ListaTabella
        righe={visibili}
        colonne={colonne}
        perPagina={30}
        dettaglio={(r) =>
          aperti.has(r.id) ? (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 text-[13px]">
              <AzioniProgetto l={r.l} />
              <DettaglioProgetto l={r.l} />
            </div>
          ) : null
        }
        vuoto={tutti ? "Nessun progetto per questo cliente." : "Nessun progetto aperto."}
      />
    </div>
  );
}
