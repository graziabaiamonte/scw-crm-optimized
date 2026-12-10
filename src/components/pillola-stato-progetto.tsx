"use client";

// 🏷️ LA PILLOLA DELLO STATO DI UN PROGETTO (10/12/2026, task F3 del piano
// «stile Jira», mock 7). Sulla riga del progetto nella Sveglia: si legge lo
// stato (Da fare · In corso · ⛔ Bloccato · ⏳ In attesa · Completato) e con
// un clic lo si cambia. Le regole sono quelle della Bacheca
// (`sceltaStatoProgetto` → `spostamento`/`cambiaSegnale` di lib/bacheca),
// e conferme e rifiuti escono nella stessa finestra della Bacheca: un
// progetto con step aperti chiede conferma prima di «Completato», uno con
// tutto spuntato non torna indietro da qui.
//
// Il menu è `fixed` e si posiziona sul pulsante: la Sveglia scorre dentro
// un pannello, e un menu `absolute` finiva tagliato sul bordo.
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  SCELTE_STATO_PROGETTO,
  cardProgetto,
  sceltaAttuale,
  sceltaStatoProgetto,
  type EsitoSpostamento,
  type SceltaStatoProgetto,
} from "@/lib/bacheca";
import type { Lavoro } from "@/lib/lavori-store";
import { EsitoDelloSpostamento } from "@/components/bacheca/esito-spostamento";

const ETICHETTA: Record<SceltaStatoProgetto, string> = {
  da_fare: "Da fare",
  in_corso: "In corso",
  bloccato: "⛔ Bloccato",
  attesa_cliente: "⏳ In attesa",
  fatto: "Completato",
};

const COLORE: Record<SceltaStatoProgetto, string> = {
  da_fare: "bg-slate-100 text-slate-600",
  in_corso: "bg-blue-100 text-blue-700",
  bloccato: "bg-amber-100 text-amber-800",
  attesa_cliente: "bg-amber-100 text-amber-800",
  fatto: "bg-emerald-100 text-emerald-700",
};

export function PillolaStatoProgetto({
  l,
  soloLettura,
}: {
  l: Lavoro;
  /** progetto concluso e non Proprietà: si legge e basta */
  soloLettura?: boolean;
}) {
  const card = cardProgetto(l);
  const attuale = sceltaAttuale(card);
  const [menu, setMenu] = useState<{ top: number; right: number } | null>(null);
  const [esito, setEsito] = useState<Exclude<EsitoSpostamento, { tipo: "ok" }> | null>(null);

  const scegli = (scelta: SceltaStatoProgetto) => {
    setMenu(null);
    const e = sceltaStatoProgetto(card, scelta);
    if (e.tipo === "ok") e.azione();
    else setEsito(e);
  };

  const pillola = cn(
    "inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold",
    COLORE[attuale],
  );

  if (soloLettura) return <span className={pillola}>{ETICHETTA[attuale]}</span>;

  return (
    <>
      <button
        type="button"
        title="Cambia lo stato del progetto"
        aria-haspopup="menu"
        aria-expanded={!!menu}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setMenu((m) =>
            m ? null : { top: r.bottom + 4, right: window.innerWidth - r.right },
          );
        }}
        className={cn(pillola, "hover:brightness-95")}
      >
        {ETICHETTA[attuale]}
        <ChevronDown className="h-3 w-3" />
      </button>
      {menu && (
        <>
          {/* clic fuori (o scorrendo il pannello) = chiudi */}
          <button
            type="button"
            aria-label="Chiudi il menu"
            className="fixed inset-0 z-[60] cursor-default"
            onClick={() => setMenu(null)}
            onWheel={() => setMenu(null)}
          />
          <div
            role="menu"
            style={{ top: menu.top, right: menu.right }}
            className="fixed z-[61] w-40 rounded-lg border border-slate-200 bg-white p-1 text-xs shadow-lg"
          >
            {SCELTE_STATO_PROGETTO.map((s) => (
              <button
                key={s}
                type="button"
                role="menuitem"
                onClick={() => scegli(s)}
                className={cn(
                  "block w-full rounded px-2 py-1 text-left hover:bg-slate-100",
                  s === attuale && "font-semibold text-slate-900",
                )}
              >
                {ETICHETTA[s]}
                {s === attuale && " ✓"}
              </button>
            ))}
          </div>
        </>
      )}
      {esito && (
        <EsitoDelloSpostamento esito={esito} card={card} onChiudi={() => setEsito(null)} />
      )}
    </>
  );
}
