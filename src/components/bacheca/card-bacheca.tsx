"use client";

// 🗂️ LA CARD DELLA BACHECA (09/12/2026, task A5 del piano). Una per
// progetto, compito o comunicazione: tipo, titolo, cliente, avanzamento
// degli step (solo progetti), scadenza col semaforo, chi ci lavora e il
// segnale «⛔ Bloccato» / «⏳ In attesa del cliente».
//
// Si trascina tra le colonne; dal telefono, dove trascinare non va, c'è il
// menu «⋯ Sposta in…», che fa la stessa cosa. È `memo`: con centinaia di
// card a schermo, spostarne una non deve ridisegnare tutte le altre (per
// questo le azioni arrivano in un oggetto solo, che non cambia mai).
import { memo, useState } from "react";
import { Ellipsis } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  COLONNE,
  COLONNA_LABELS,
  TIPO_CARD_LABELS,
  scaduta,
  type CardBacheca,
  type ColonnaBacheca,
  type TipoCard,
} from "@/lib/bacheca";
import { PRIORITA_BADGE, PRIORITA_TESTO } from "@/lib/lavori-store";
import { chiStaLavorando } from "@/lib/step-in-corso";

/** Quello che si può fare con una card: lo decide la Bacheca. */
export type AzioniCard = {
  onTrascina: (chiave: string) => void;
  onFineTrascina: () => void;
  onSposta: (card: CardBacheca, verso: ColonnaBacheca) => void;
  onSegnale: (
    card: CardBacheca,
    segnale: "bloccato" | "attesa_cliente" | null,
  ) => void;
  onApri: (card: CardBacheca) => void;
};

/** I colori dei tre tipi, come nel mock: blu, ambra, viola. */
export const BADGE_TIPO: Record<TipoCard, string> = {
  progetto: "bg-blue-100 text-blue-800",
  compito: "bg-amber-100 text-amber-800",
  comunicazione: "bg-violet-100 text-violet-800",
};

export const ETICHETTA_SEGNALE = {
  bloccato: "⛔ Bloccato",
  attesa_cliente: "⏳ In attesa del cliente",
} as const;

/** «05/12», o «05/12/27» se non è quest'anno. */
export function dataBreve(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const giorno = d.toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit" });
  return d.getFullYear() === new Date().getFullYear()
    ? giorno
    : `${giorno}/${String(d.getFullYear()).slice(2)}`;
}

/** La scadenza come si legge sulla card, e di che colore. */
export function testoScadenza(c: CardBacheca): { testo: string; classe: string } {
  if (c.colonna === "fatto")
    return {
      testo: c.chiusoAt ? `chiuso ${dataBreve(c.chiusoAt)}` : dataBreve(c.scadenza),
      classe: "text-emerald-700",
    };
  if (!c.scadenza) return { testo: "senza data", classe: "text-slate-400" };
  const data = dataBreve(c.scadenza);
  if (scaduta(c)) return { testo: `scaduto ${data}`, classe: "font-semibold text-red-700" };
  // i progetti hanno il semaforo: lavoro fatto contro tempo passato
  const colore = c.semaforo?.colore;
  if (colore === "rosso") return { testo: data, classe: "font-semibold text-red-700" };
  if (colore === "giallo") return { testo: data, classe: "text-amber-700" };
  return { testo: data, classe: "text-slate-500" };
}

/** Le iniziali delle persone (al massimo tre), dagli id o dai nomi. */
export function inizialiDi(c: CardBacheca, nomi: Map<string, string>): string[] {
  const elenco = c.personeIds.length
    ? c.personeIds.map((id) => nomi.get(id)).filter((x): x is string => !!x)
    : c.personeNomi;
  return [...new Set(elenco)]
    .slice(0, 3)
    .map((n) => n.trim().charAt(0).toUpperCase())
    .filter(Boolean);
}

export const CardDellaBacheca = memo(function CardDellaBacheca({
  card,
  nomi,
  azioni,
  trascinata,
}: {
  card: CardBacheca;
  /** id della persona → nome, per le iniziali */
  nomi: Map<string, string>;
  azioni: AzioniCard;
  trascinata: boolean;
}) {
  const [menu, setMenu] = useState(false);
  const scadenza = testoScadenza(card);
  const iniziali = inizialiDi(card, nomi);
  const av = card.avanzamento;
  const pct = av && av.totali ? Math.round((av.fatti / av.totali) * 100) : 0;
  const progettoAperto = card.tipo === "progetto" && card.colonna !== "fatto";

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", card.chiave);
        azioni.onTrascina(card.chiave);
      }}
      onDragEnd={azioni.onFineTrascina}
      className={cn(
        "relative cursor-grab rounded-lg border border-slate-200 bg-white p-2 text-xs shadow-sm active:cursor-grabbing",
        card.segnale && "shadow-[inset_3px_0_0_#f2b33d]",
        trascinata && "opacity-40",
      )}
    >
      <div className="flex items-center gap-1.5">
        <span
          className={cn(
            "rounded-full px-1.5 py-px text-[10.5px] font-bold",
            BADGE_TIPO[card.tipo],
          )}
        >
          {TIPO_CARD_LABELS[card.tipo]}
        </span>
        {/* qui andrà il codice breve (PRJ-0412…), task G3 */}
        {card.priorita && card.tipo !== "progetto" && (
          <span
            className={cn(
              "rounded-full px-1.5 py-px text-[10px] font-medium",
              PRIORITA_BADGE[card.priorita],
            )}
          >
            {PRIORITA_TESTO[card.priorita]}
          </span>
        )}
        <button
          type="button"
          onClick={() => setMenu((m) => !m)}
          aria-label="Sposta in…"
          title="Sposta in…"
          className="ml-auto rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <Ellipsis className="h-4 w-4" />
        </button>
      </div>

      <button
        type="button"
        onClick={() => azioni.onApri(card)}
        className="mt-1 block w-full text-left"
      >
        <span className="block text-[12.5px] font-semibold leading-snug text-slate-900 hover:underline">
          {card.titolo}
        </span>
        {card.clienteNome && (
          <span className="block truncate text-[11px] text-slate-500">
            {card.clienteNome}
          </span>
        )}
      </button>

      {av && av.totali > 0 && (
        <div className="mt-1.5 h-1 overflow-hidden rounded bg-slate-100">
          <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
        </div>
      )}
      {card.prossimoStep && card.colonna !== "fatto" && (
        <p className="mt-1 truncate text-[11px] text-slate-500" title={card.prossimoStep}>
          → {card.prossimoStep}
        </p>
      )}

      <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500">
        {av && <span className="tabular-nums">{av.fatti}/{av.totali} step</span>}
        {card.conChecklist && card.colonna !== "fatto" && (
          <span title="Si conclude con la check-list">☑ check-list</span>
        )}
        <span className="flex -space-x-1">
          {iniziali.map((x, i) => (
            <span
              key={i}
              className="grid h-4 w-4 place-items-center rounded-full bg-slate-600 text-[9px] font-bold text-white ring-1 ring-white"
            >
              {x}
            </span>
          ))}
        </span>
        <span className={cn("ml-auto whitespace-nowrap", scadenza.classe)}>
          {scadenza.testo}
        </span>
      </div>

      {/* ▶ CHI CI STA LAVORANDO ADESSO (10/12/2026, task F2): chi ha il
          timer acceso su uno step di questo progetto */}
      {(card.stepInCorso?.length ?? 0) > 0 && (
        <p
          className="mt-1.5 flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] text-emerald-800"
          title={chiStaLavorando(
            card.stepInCorso!.map((x) => ({ ...x, nome: x.nome ?? "" })),
          )}
        >
          <span aria-hidden>▶</span>
          <span className="font-bold">
            {card.stepInCorso!.map((x) => x.iniziale).join(" ")}
          </span>
          <span>
            {card.stepInCorso!.length === 1 ? "sta lavorando" : "stanno lavorando"} a uno step
          </span>
        </p>
      )}

      {card.segnale && (
        <p className="mt-1.5 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-800">
          {ETICHETTA_SEGNALE[card.segnale]}
        </p>
      )}

      {menu && (
        <>
          {/* clic fuori = chiudi */}
          <button
            type="button"
            aria-label="Chiudi il menu"
            className="fixed inset-0 z-20 cursor-default"
            onClick={() => setMenu(false)}
          />
          <div
            role="menu"
            className="absolute right-1 top-7 z-30 w-52 rounded-lg border border-slate-200 bg-white py-1 text-xs shadow-lg"
          >
            <p className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              Sposta in…
            </p>
            {COLONNE.filter((c) => c !== card.colonna).map((c) => (
              <button
                key={c}
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenu(false);
                  azioni.onSposta(card, c);
                }}
                className="block w-full px-3 py-1.5 text-left hover:bg-slate-50"
              >
                {COLONNA_LABELS[c]}
              </button>
            ))}
            {progettoAperto && (
              <>
                <div className="my-1 border-t border-slate-100" />
                {(["bloccato", "attesa_cliente"] as const)
                  .filter((s) => s !== card.segnale)
                  .map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenu(false);
                        azioni.onSegnale(card, s);
                      }}
                      className="block w-full px-3 py-1.5 text-left hover:bg-slate-50"
                    >
                      {ETICHETTA_SEGNALE[s]}
                    </button>
                  ))}
                {card.segnale && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(false);
                      azioni.onSegnale(card, null);
                    }}
                    className="block w-full px-3 py-1.5 text-left hover:bg-slate-50"
                  >
                    Togli il segnale
                  </button>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
});
