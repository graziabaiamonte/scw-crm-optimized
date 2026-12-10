"use client";

// 🗂️ «RAGGRUPPA PER CLIENTE» (09/12/2026, task A5 del piano, mock 2). Le
// stesse card della Bacheca, ma una riga per cliente con dentro le tre
// colonne: si vede subito dove si è indietro. In cima i clienti con più
// lavoro aperto. Le card qui sono piccole (titolo e avanzamento), ma si
// trascinano e si aprono come quelle grandi.
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import {
  COLONNE,
  COLONNA_LABELS,
  corsiaDi,
  scaduta,
  type CardBacheca,
  type ColonnaBacheca,
} from "@/lib/bacheca";
import { testoScadenza, type AzioniCard } from "@/components/bacheca/card-bacheca";
import {
  COLORE_COLONNA,
  useZonaRilascio,
} from "@/components/bacheca/colonna-bacheca";

/** Quante righe (clienti) e quante card per cella si disegnano all'inizio.
 *  (10/12/2026) Le card per cella vanno a 10 alla volta come nelle colonne,
 *  con «Mostra altre» che ne aggiunge altre 10 (prima: 8 e poi tutte). */
const RIGHE_PER_VOLTA = 30;
const CARD_PER_CELLA = 10;

/** Il pallino del tipo sulle card piccole (gli stessi colori, più pieni). */
const PUNTO_TIPO: Record<CardBacheca["tipo"], string> = {
  progetto: "bg-blue-500",
  compito: "bg-amber-500",
  comunicazione: "bg-violet-500",
};

type Corsia = {
  chiave: string;
  nome: string;
  aperte: number;
  perColonna: Record<ColonnaBacheca, CardBacheca[]>;
};

/** Le card divise per cliente e per colonna, già in ordine. */
function corsieDa(card: CardBacheca[]): Corsia[] {
  const mappa = new Map<string, Corsia>();
  card.forEach((c) => {
    const { chiave, nome } = corsiaDi(c);
    let r = mappa.get(chiave);
    if (!r) {
      r = { chiave, nome, aperte: 0, perColonna: { da_fare: [], in_corso: [], fatto: [] } };
      mappa.set(chiave, r);
    }
    r.perColonna[c.colonna].push(c);
    if (c.colonna !== "fatto") r.aperte++;
  });
  return [...mappa.values()].sort(
    (a, b) =>
      // «Senza cliente» sempre in fondo
      Number(a.chiave === "") - Number(b.chiave === "") ||
      b.aperte - a.aperte ||
      a.nome.localeCompare(b.nome, "it"),
  );
}

export function CorsieDellaBacheca({
  card,
  azioni,
  trascino,
  onLascia,
}: {
  card: CardBacheca[];
  azioni: AzioniCard;
  trascino: string;
  onLascia: (verso: ColonnaBacheca, chiave: string) => void;
}) {
  const corsie = useMemo(() => corsieDa(card), [card]);
  const [quante, setQuante] = useState(RIGHE_PER_VOLTA);
  const griglia = "grid grid-cols-[150px_repeat(3,minmax(0,1fr))] gap-2";

  if (corsie.length === 0)
    return (
      <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
        Nessuna card con questi filtri.
      </p>
    );

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[720px] space-y-2">
        <div className={cn(griglia, "px-1 text-xs font-semibold")}>
          <span />
          {COLONNE.map((c) => (
            <span key={c} className={COLORE_COLONNA[c]}>
              {COLONNA_LABELS[c]}
            </span>
          ))}
        </div>
        {corsie.slice(0, quante).map((r) => (
          <div key={r.chiave || "senza"} className={griglia}>
            <div className="flex flex-col justify-center rounded-lg border border-slate-200 bg-white px-2 py-1.5">
              <span className="text-xs font-semibold text-slate-800">{r.nome}</span>
              <span className="text-[11px] text-slate-500">
                {r.aperte} {r.aperte === 1 ? "lavoro aperto" : "lavori aperti"}
              </span>
            </div>
            {COLONNE.map((c) => (
              <Cella
                key={c}
                colonna={c}
                card={r.perColonna[c]}
                azioni={azioni}
                trascino={trascino}
                onLascia={onLascia}
              />
            ))}
          </div>
        ))}
        {corsie.length > quante && (
          <button
            type="button"
            onClick={() => setQuante((q) => q + RIGHE_PER_VOLTA)}
            className="w-full rounded-md py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            Mostra altri {Math.min(corsie.length - quante, RIGHE_PER_VOLTA)} clienti
          </button>
        )}
      </div>
    </div>
  );
}

function Cella({
  colonna,
  card,
  azioni,
  trascino,
  onLascia,
}: {
  colonna: ColonnaBacheca;
  card: CardBacheca[];
  azioni: AzioniCard;
  trascino: string;
  onLascia: (verso: ColonnaBacheca, chiave: string) => void;
}) {
  const [quante, setQuante] = useState(CARD_PER_CELLA);
  const { sopra, zona } = useZonaRilascio(trascino, (chiave) => onLascia(colonna, chiave));
  const visibili = card.slice(0, quante);
  const altre = card.length - visibili.length;
  return (
    <div
      {...zona}
      className={cn(
        "min-h-10 space-y-1 rounded-lg bg-slate-100 p-1.5 transition-colors",
        sopra && "bg-emerald-50 ring-2 ring-emerald-300",
      )}
    >
      {visibili.map((c) => (
        <Mini key={c.chiave} card={c} azioni={azioni} trascinata={trascino === c.chiave} />
      ))}
      {card.length === 0 && <p className="py-1 text-center text-[11px] text-slate-400">—</p>}
      {altre > 0 && (
        <button
          type="button"
          onClick={() => setQuante((q) => q + CARD_PER_CELLA)}
          className="w-full text-[11px] font-medium text-slate-500 hover:text-slate-800"
        >
          Mostra altre {Math.min(altre, CARD_PER_CELLA)}
          {altre > CARD_PER_CELLA && <span className="text-slate-400"> (di {altre})</span>}
        </button>
      )}
    </div>
  );
}

function Mini({
  card,
  azioni,
  trascinata,
}: {
  card: CardBacheca;
  azioni: AzioniCard;
  trascinata: boolean;
}) {
  const av = card.avanzamento;
  const scad = testoScadenza(card);
  // a destra: gli step per i progetti (o la scadenza se è già passata)
  const destra =
    av && av.totali > 0 && !scaduta(card)
      ? { testo: `${av.fatti}/${av.totali}`, classe: "text-slate-500" }
      : scad;
  return (
    <button
      type="button"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", card.chiave);
        azioni.onTrascina(card.chiave);
      }}
      onDragEnd={azioni.onFineTrascina}
      onClick={() => azioni.onApri(card)}
      title={card.titolo}
      className={cn(
        "flex w-full cursor-grab items-center gap-1.5 rounded-md border border-slate-200 bg-white px-1.5 py-1 text-left text-[11.5px] hover:border-slate-300",
        card.segnale && "shadow-[inset_3px_0_0_#f2b33d]",
        trascinata && "opacity-40",
      )}
    >
      <span className={cn("h-2 w-2 shrink-0 rounded-full", PUNTO_TIPO[card.tipo])} />
      <span className="min-w-0 flex-1 truncate text-slate-800">{card.titolo}</span>
      <span className={cn("shrink-0 whitespace-nowrap tabular-nums", destra.classe)}>
        {destra.testo}
      </span>
    </button>
  );
}
