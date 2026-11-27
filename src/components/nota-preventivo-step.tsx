"use client";

// 💬 LE NOTE DEGLI STEP PER QUESTO CLIENTE (20/11/2026, richiesta dell'utente)
//  · NotaStepDaScrivere: nel preventivo accettato, mentre aspetta di passare
//    in produzione (e anche dopo, da «Step per questo cliente»), accanto a
//    ogni step una nota che vale SOLO per questo preventivo. Il prodotto in
//    anagrafica non la vede.
//  · IconaNotaPreventivo: sugli step da lavorare (sveglia e calendario)
//    un'iconcina viola dice «c'è una nota da leggere»; col clic si apre una
//    finestra con la nota.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MessageSquareText, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useChiSei } from "@/lib/team-store";
import { chiaveStep } from "@/lib/lavori-store";
import {
  CHIAVE_NOTA_PROGETTO,
  impostaNotaStep,
  notaStepDi,
  useArchivioPreventivi,
  type NotaStepPreventivo,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";

const quandoBreve = (iso: string) =>
  new Date(iso).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Chi e quando, sotto la nota. */
function Firma({ n }: { n: NotaStepPreventivo }) {
  return (
    <span className="text-[10px] text-slate-500">
      {n.daNome ? `${n.daNome} · ` : ""}
      {quandoBreve(n.at)}
    </span>
  );
}

/** Nel preventivo: la nota di uno step, da scrivere, cambiare o togliere. */
export function NotaStepDaScrivere({
  p,
  codice,
  sezione,
  testo,
  puoScrivere,
}: {
  p: PreventivoInviato;
  codice: string;
  sezione: string;
  testo: string;
  puoScrivere: boolean;
}) {
  return (
    <NotaDaScrivere
      p={p}
      codice={codice}
      chiave={chiaveStep(sezione, testo)}
      puoScrivere={puoScrivere}
      segnaposto="Nota per chi lavorerà questo step, solo per questo cliente"
      etichetta="nota"
      spiegazione="Lascia una nota su questo step, solo per questo cliente"
      rientro
    />
  );
}

/**
 * 💬 LA NOTA SUL PROGETTO (27/11/2026, richiesta dell utente): una per
 * progetto, la scrive la Proprietà e si può riaprire per aggiungere altro.
 * Nella sveglia compare l icona viola accanto al nome del progetto.
 */
export function NotaProgettoDaScrivere({
  p,
  codice,
  puoScrivere,
}: {
  p: PreventivoInviato;
  codice: string;
  puoScrivere: boolean;
}) {
  return (
    <NotaDaScrivere
      p={p}
      codice={codice}
      chiave={CHIAVE_NOTA_PROGETTO}
      puoScrivere={puoScrivere}
      segnaposto="Nota sul progetto intero, per chi ci lavorerà (solo per questo cliente)"
      etichetta="nota sul progetto"
      spiegazione="Lascia una nota su tutto il progetto, solo per questo cliente"
    />
  );
}

function NotaDaScrivere({
  p,
  codice,
  chiave,
  puoScrivere,
  segnaposto,
  etichetta,
  spiegazione,
  rientro,
}: {
  p: PreventivoInviato;
  codice: string;
  chiave: string;
  puoScrivere: boolean;
  segnaposto: string;
  etichetta: string;
  spiegazione: string;
  rientro?: boolean;
}) {
  const chiSei = useChiSei();
  const nota = notaStepDi(p, codice, chiave);
  const [aperta, setAperta] = useState(false);
  const [bozza, setBozza] = useState("");

  const apri = () => {
    setBozza(nota?.testo ?? "");
    setAperta(true);
  };
  const salva = (t: string) => {
    impostaNotaStep(p.id, codice, chiave, t, chiSei?.nome);
    setAperta(false);
  };

  if (aperta) {
    return (
      <div className="mt-1 space-y-1 rounded-md border border-violet-200 bg-violet-50 p-1.5">
        <textarea
          autoFocus
          value={bozza}
          onChange={(e) => setBozza(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setAperta(false);
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) salva(bozza);
          }}
          rows={3}
          placeholder={segnaposto}
          className="w-full rounded border border-violet-200 bg-white px-1.5 py-1 text-[11px] text-slate-800"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => salva(bozza)}
            className="rounded bg-violet-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-violet-700"
          >
            Salva
          </button>
          <button
            type="button"
            onClick={() => setAperta(false)}
            className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"
          >
            Annulla
          </button>
          {nota && (
            <button
              type="button"
              onClick={() => salva("")}
              className="ml-auto text-[11px] font-medium text-red-600 hover:underline"
            >
              Togli la nota
            </button>
          )}
        </div>
      </div>
    );
  }

  if (nota) {
    return (
      <div className="mt-0.5 flex items-start gap-1 rounded bg-violet-50 px-1.5 py-1 text-[11px] text-violet-950">
        <MessageSquareText className="mt-0.5 h-3 w-3 shrink-0 text-violet-600" />
        <span className="min-w-0 flex-1 whitespace-pre-wrap">
          {nota.testo} <Firma n={nota} />
        </span>
        {puoScrivere && (
          <button
            type="button"
            onClick={apri}
            className="shrink-0 text-[10px] font-semibold text-violet-700 hover:underline"
          >
            cambia
          </button>
        )}
      </div>
    );
  }

  if (!puoScrivere) return null;
  return (
    <button
      type="button"
      onClick={apri}
      title={spiegazione}
      className={cn(
        "inline-flex items-center gap-0.5 text-[10px] font-medium text-slate-400 hover:text-violet-700",
        rientro && "ml-5",
      )}
    >
      <MessageSquareText className="h-3 w-3" /> {etichetta}
    </button>
  );
}

/** Sugli step da lavorare: l'iconcina viola e la finestra con la nota. */
export function IconaNotaPreventivo({
  preventivoId,
  codice,
  sezione,
  testo,
  grande,
}: {
  preventivoId?: string;
  codice?: string;
  sezione: string;
  testo: string;
  /** nel riquadro del calendario: un po' più evidente, con la scritta */
  grande?: boolean;
}) {
  return (
    <IconaNota
      preventivoId={preventivoId}
      codice={codice}
      chiave={chiaveStep(sezione, testo)}
      sottotitolo={testo}
      titoloFinestra="Nota da leggere"
      spiegazione="C'è una nota da leggere per questo step"
      grande={grande}
    />
  );
}

/** Nella sveglia, accanto al nome del progetto: la nota sul progetto. */
export function IconaNotaProgetto({
  preventivoId,
  codice,
  progetto,
}: {
  preventivoId?: string;
  codice?: string;
  /** il nome del progetto, sotto il titolo della finestra */
  progetto: string;
}) {
  return (
    <IconaNota
      preventivoId={preventivoId}
      codice={codice}
      chiave={CHIAVE_NOTA_PROGETTO}
      sottotitolo={progetto}
      titoloFinestra="Nota sul progetto"
      spiegazione="C'è una nota da leggere su questo progetto"
      scritta="Nota"
    />
  );
}

function IconaNota({
  preventivoId,
  codice,
  chiave,
  sottotitolo,
  titoloFinestra,
  spiegazione,
  grande,
  scritta,
}: {
  preventivoId?: string;
  codice?: string;
  chiave: string;
  sottotitolo: string;
  titoloFinestra: string;
  spiegazione: string;
  grande?: boolean;
  /** una parola accanto all'icona piccola */
  scritta?: string;
}) {
  const archivio = useArchivioPreventivi();
  const [aperta, setAperta] = useState(false);
  const p = preventivoId ? archivio.find((x) => x.id === preventivoId) : undefined;
  const nota = notaStepDi(p, codice, chiave);

  useEffect(() => {
    if (!aperta) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAperta(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aperta]);

  if (!nota) return null;

  const finestra = (
    <div
      data-sopra-tendine
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/40 p-4"
      onClick={() => setAperta(false)}
    >
      <div
        role="dialog"
        aria-label={titoloFinestra}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-2 rounded-xl bg-white p-4 text-sm text-slate-800 shadow-2xl"
      >
        <div className="flex items-start gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white">
            <MessageSquareText className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">{titoloFinestra}</div>
            <div className="truncate text-[11px] text-slate-500">
              {p?.cliente ? `${p.cliente} · ` : ""}
              {sottotitolo}
            </div>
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
        <p className="whitespace-pre-wrap rounded-md bg-violet-50 px-3 py-2 leading-snug text-violet-950">
          {nota.testo}
        </p>
        <div className="flex items-center justify-between gap-2">
          <Firma n={nota} />
          <button
            type="button"
            onClick={() => setAperta(false)}
            className="rounded-md bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Ho letto
          </button>
        </div>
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
        title={spiegazione}
        className={cn(
          "inline-flex shrink-0 items-center gap-1 rounded bg-violet-600 font-semibold text-white hover:bg-violet-700",
          grande ? "px-2 py-1 text-xs" : "h-5 px-1 text-[10px]",
        )}
      >
        <MessageSquareText className={grande ? "h-3.5 w-3.5" : "h-3 w-3"} />
        {grande ? "Nota da leggere" : scritta}
      </button>
      {aperta && typeof document !== "undefined" && createPortal(finestra, document.body)}
    </>
  );
}
