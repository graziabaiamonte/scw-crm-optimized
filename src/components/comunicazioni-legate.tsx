"use client";

// 📣 LE COMUNICAZIONI DI PRODUZIONE DOVE SI LAVORA (07/12/2026, fase 2 delle
// Comunicazioni, richiesta della Proprietà: «si vede solo nella campanella e
// in Comunicazioni, vorrei vederla anche nella zona delle note legate al
// servizio / step»).
// Una comunicazione di ambito Produzione è legata a cliente → preventivo →
// voce (il progetto) → step facoltativo. Qui compare, accanto alle note:
//  · sullo STEP, se è legata a quello step (chiave «sezione::testo», come
//    le note viola: se gli step si rifanno, resta attaccata);
//  · sul PROGETTO, se è legata alla voce senza step, o a tutto il
//    preventivo (vale per tutti i suoi progetti).
// Il testo non si copia: si legge dalla comunicazione stessa, quindi una
// correzione in Comunicazioni si vede subito anche qui. Chi non può vedere
// una comunicazione (le Vendite) qui non la vede.
import { useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Megaphone, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useChiSei } from "@/lib/team-store";
import { useGruppi } from "@/lib/gruppi-store";
import {
  TIPOLOGIA_LABELS,
  ambitoDi,
  puoVedereComunicazione,
  useTickets,
  type Ticket,
} from "@/lib/tickets-store";

const quando = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("it-IT", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

/** Le comunicazioni di Produzione di un progetto (o di un suo step). */
export function useComunicazioniLegate({
  preventivoId,
  rigaId,
  stepChiave,
}: {
  preventivoId?: string;
  rigaId?: string;
  /** con lo step: solo quelle di quello step; senza: quelle del progetto intero */
  stepChiave?: string;
}): Ticket[] {
  const tutti = useTickets();
  const io = useChiSei();
  const gruppi = useGruppi();
  if (!preventivoId) return [];
  return tutti
    .filter((t) => ambitoDi(t) === "produzione" && t.preventivoId === preventivoId)
    .filter((t) =>
      stepChiave
        ? !!t.stepChiave && t.stepChiave === stepChiave && (!t.rigaId || !rigaId || t.rigaId === rigaId)
        : !t.stepChiave && (!t.rigaId || !rigaId || t.rigaId === rigaId),
    )
    .filter((t) => puoVedereComunicazione(t, io, gruppi))
    .sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
}

/** L'iconcina 📣 col numero: col clic l'elenco delle comunicazioni. */
export function IconaComunicazioni({
  preventivoId,
  rigaId,
  stepChiave,
  titolo,
  grande,
}: {
  preventivoId?: string;
  rigaId?: string;
  stepChiave?: string;
  /** lo step o il progetto, sotto il titolo della finestra */
  titolo: string;
  /** nel riquadro del calendario: con la scritta */
  grande?: boolean;
}) {
  const elenco = useComunicazioniLegate({ preventivoId, rigaId, stepChiave });
  const [aperta, setAperta] = useState(false);
  if (elenco.length === 0) return null;
  const aperte = elenco.filter((t) => t.stato !== "chiuso").length;

  const finestra = (
    <div
      data-sopra-tendine
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/40 p-4"
      onClick={() => setAperta(false)}
    >
      <div
        role="dialog"
        aria-label="Comunicazioni"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[80vh] w-full max-w-md space-y-2 overflow-y-auto rounded-xl bg-white p-4 text-sm text-slate-800 shadow-2xl"
      >
        <div className="flex items-start gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-600 text-white">
            <Megaphone className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">
              {elenco.length === 1 ? "1 comunicazione" : `${elenco.length} comunicazioni`}
            </div>
            <div className="truncate text-[11px] text-slate-500">{titolo}</div>
          </div>
          <button
            type="button"
            onClick={() => setAperta(false)}
            aria-label="Chiudi"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <ul className="space-y-2">
          {elenco.map((t) => (
            <li key={t.id} className="rounded-lg border border-sky-100 bg-sky-50/60 px-3 py-2">
              <div className="flex items-start gap-2">
                <span className="min-w-0 flex-1 font-semibold text-slate-900">{t.titolo}</span>
                <span
                  className={cn(
                    "shrink-0 rounded px-1.5 text-[10px] font-semibold",
                    t.stato === "chiuso" ? "bg-slate-200 text-slate-600" : "bg-amber-100 text-amber-800",
                  )}
                >
                  {t.stato === "chiuso" ? "chiusa" : "aperta"}
                </span>
              </div>
              {t.tipologia && <div className="text-[11px] text-slate-600">{TIPOLOGIA_LABELS[t.tipologia]}</div>}
              {t.descrizione && <p className="mt-1 whitespace-pre-wrap text-[13px] leading-snug">{t.descrizione}</p>}
              <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                <span>
                  {t.creatoDaNome ? `${t.creatoDaNome} · ` : ""}
                  {quando(t.createdAt)}
                </span>
                <Link
                  href={`/assistenza?apri=${t.id}`}
                  onClick={() => setAperta(false)}
                  className="font-semibold text-sky-700 hover:underline"
                >
                  Apri
                </Link>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setAperta(true);
        }}
        title={`${elenco.length === 1 ? "1 comunicazione" : `${elenco.length} comunicazioni`} di Produzione${aperte ? ` (${aperte} aperte)` : ""}`}
        className={cn(
          "inline-flex shrink-0 items-center gap-1 rounded bg-sky-600 font-semibold text-white hover:bg-sky-700",
          grande ? "px-2 py-1 text-xs" : "h-5 px-1 text-[10px]",
        )}
      >
        <Megaphone className={grande ? "h-3.5 w-3.5" : "h-3 w-3"} />
        {grande ? `Comunicazioni (${elenco.length})` : elenco.length}
      </button>
      {aperta && typeof document !== "undefined" && createPortal(finestra, document.body)}
    </>
  );
}
