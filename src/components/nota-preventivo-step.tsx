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
import { useRole } from "@/components/role-context";
import { chiaveStep, getLavoro } from "@/lib/lavori-store";
import {
  CHIAVE_NOTA_PROGETTO,
  chiaveNotaDelProgetto,
  chiaveNotaStepDelProgetto,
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

/**
 * LE NOTE ANCHE DALLE OPERATIVE (07/12/2026, richiesta della Proprietà:
 * «vorrei che le operative possano creare note tanto quanto gli
 * amministratori, dove hanno il permesso di guardare»). Tutti scrivono;
 * per non perdere niente, chi non è della Proprietà su una nota scritta da
 * un altro AGGIUNGE il suo testo sotto (con nome e data) invece di
 * sostituirla, e «Togli la nota» resta a chi l'ha scritta e alla Proprietà.
 */
function usePermessiNota(nota: NotaStepPreventivo | undefined) {
  const { role } = useRole();
  const chiSei = useChiSei();
  const proprieta = role === "admin";
  // «sua» solo se dentro non c'è il testo di qualcun altro (dopo un'aggiunta
  // l'ultima firma è di chi ha aggiunto, ma la parte sopra resta dell'altro)
  const altri = [...(nota?.testo ?? "").matchAll(/\[([^,\]]+),/g)].some(
    (m) => m[1].trim() !== chiSei?.nome,
  );
  const mia = !!nota?.daNome && nota.daNome === chiSei?.nome && !altri;
  return {
    /** può riscrivere la nota com'è (altrimenti la sua parte va sotto) */
    riscrive: proprieta || !nota || mia,
    /** può togliere la nota */
    toglie: proprieta || mia,
  };
}

const giorno = (iso: string) => new Date(iso).toLocaleDateString("it-IT");

/** La nota di un altro con il testo nuovo sotto, ognuno col suo nome e data. */
function accoda(vecchia: NotaStepPreventivo, nuovo: string, nome?: string): string {
  const testa = vecchia.testo.startsWith("[")
    ? vecchia.testo
    : `[${vecchia.daNome ?? "—"}, ${giorno(vecchia.at)}] ${vecchia.testo}`;
  return `${testa}\n\n[${nome ?? "—"}, ${giorno(new Date().toISOString())}] ${nuovo.trim()}`;
}

const SEGNAPOSTO_AGGIUNTA = "Scrivi la tua aggiunta: andrà sotto la nota, col tuo nome";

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
  rigaId,
}: {
  p: PreventivoInviato;
  codice: string;
  sezione: string;
  testo: string;
  puoScrivere: boolean;
  /** la voce del preventivo: la nota vale solo per il suo progetto (04/12/2026) */
  rigaId?: string;
}) {
  return (
    <NotaDaScrivere
      p={p}
      codice={codice}
      rigaId={rigaId}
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
  rigaId,
}: {
  p: PreventivoInviato;
  codice: string;
  puoScrivere: boolean;
  rigaId?: string;
}) {
  return (
    <NotaDaScrivere
      p={p}
      codice={codice}
      rigaId={rigaId}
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
  rigaId,
}: {
  p: PreventivoInviato;
  codice: string;
  rigaId?: string;
  chiave: string;
  puoScrivere: boolean;
  segnaposto: string;
  etichetta: string;
  spiegazione: string;
  rientro?: boolean;
}) {
  const chiSei = useChiSei();
  const nota = notaStepDi(p, codice, chiave, rigaId);
  const permessi = usePermessiNota(nota);
  const aggiunta = !permessi.riscrive && !!nota;
  const [aperta, setAperta] = useState(false);
  const [bozza, setBozza] = useState("");

  const apri = () => {
    // sulla nota di un altro si scrive solo la propria aggiunta
    setBozza(aggiunta ? "" : (nota?.testo ?? ""));
    setAperta(true);
  };
  const salva = (t: string) => {
    if (aggiunta && nota) {
      if (t.trim()) impostaNotaStep(p.id, codice, chiave, accoda(nota, t, chiSei?.nome), chiSei?.nome, rigaId);
    } else impostaNotaStep(p.id, codice, chiave, t, chiSei?.nome, rigaId);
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
          placeholder={aggiunta ? SEGNAPOSTO_AGGIUNTA : segnaposto}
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
          {nota && permessi.toglie && (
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
            {aggiunta ? "aggiungi" : "cambia"}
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

/** Sugli step da lavorare: l'iconcina viola e la finestra con la nota.
 *  Con `puoScrivere` (la Proprietà, 27/11/2026) la si aggiunge e la si
 *  cambia direttamente da qui, senza passare dal preventivo. */
export function IconaNotaPreventivo({
  preventivoId,
  codice,
  lavoroId,
  sezione,
  testo,
  grande,
  puoScrivere,
}: {
  preventivoId?: string;
  codice?: string;
  /** il progetto dello step: la nota scritta da qui vale SOLO per lui
   *  (nei canoni, solo per quel mese — 27/11/2026) */
  lavoroId: string;
  sezione: string;
  testo: string;
  /** nel riquadro del calendario: un po' più evidente, con la scritta */
  grande?: boolean;
  puoScrivere?: boolean;
}) {
  const k = chiaveStep(sezione, testo);
  return (
    <IconaNota
      preventivoId={preventivoId}
      codice={codice}
      lavoroId={lavoroId}
      chiave={chiaveNotaStepDelProgetto(k, lavoroId)}
      // quella scritta nel preventivo vale per lo step di tutti i progetti
      chiaveDiTutti={k}
      sottotitolo={testo}
      titoloFinestra="Nota da leggere"
      spiegazione="C'è una nota da leggere per questo step"
      spiegazioneVuota="Aggiungi una nota viola su questo step (solo qui, non negli altri mesi)"
      segnaposto="Nota per chi lavorerà questo step (vale solo qui, non negli altri mesi)"
      grande={grande}
      puoScrivere={puoScrivere}
    />
  );
}

/** Nella sveglia, accanto al nome del progetto: la nota sul progetto. */
export function IconaNotaProgetto({
  preventivoId,
  codice,
  lavoroId,
  progetto,
  puoScrivere,
}: {
  preventivoId?: string;
  codice?: string;
  /** il progetto della sveglia: la nota scritta da qui vale SOLO per lui
   *  (nei canoni, solo per quel mese — 27/11/2026) */
  lavoroId: string;
  /** il nome del progetto, sotto il titolo della finestra */
  progetto: string;
  puoScrivere?: boolean;
}) {
  return (
    <IconaNota
      preventivoId={preventivoId}
      codice={codice}
      lavoroId={lavoroId}
      chiave={chiaveNotaDelProgetto(lavoroId)}
      // quella scritta nel preventivo vale per tutti i progetti del prodotto
      chiaveDiTutti={CHIAVE_NOTA_PROGETTO}
      sottotitolo={progetto}
      titoloFinestra="Nota sul progetto"
      spiegazione="C'è una nota da leggere su questo progetto"
      spiegazioneVuota="Aggiungi una nota viola su questo progetto (solo questo, non gli altri mesi)"
      segnaposto="Nota per chi lavorerà questo progetto (vale solo per questo, non per gli altri mesi)"
      scritta="Nota"
      puoScrivere={puoScrivere}
    />
  );
}

function IconaNota({
  preventivoId,
  codice,
  lavoroId,
  chiave,
  chiaveDiTutti,
  sottotitolo,
  titoloFinestra,
  spiegazione,
  spiegazioneVuota,
  segnaposto,
  grande,
  scritta,
  puoScrivere,
}: {
  preventivoId?: string;
  codice?: string;
  /** il progetto: dice la sua voce del preventivo */
  lavoroId?: string;
  chiave: string;
  /** la nota comune a tutti i progetti del prodotto (scritta nel
   *  preventivo): si mostra se questo progetto non ne ha una sua */
  chiaveDiTutti?: string;
  sottotitolo: string;
  titoloFinestra: string;
  spiegazione: string;
  spiegazioneVuota: string;
  segnaposto: string;
  grande?: boolean;
  /** una parola accanto all'icona piccola */
  scritta?: string;
  /** la Proprietà: aggiunge, cambia e toglie la nota da qui */
  puoScrivere?: boolean;
}) {
  const archivio = useArchivioPreventivi();
  const chiSei = useChiSei();
  const [aperta, setAperta] = useState(false);
  const [scrivendo, setScrivendo] = useState(false);
  const [bozza, setBozza] = useState("");
  const p = preventivoId ? archivio.find((x) => x.id === preventivoId) : undefined;
  // la voce del progetto: le sue note, se ne ha di sue (04/12/2026)
  const rigaId = lavoroId ? getLavoro(lavoroId)?.rigaId : undefined;
  const sua = notaStepDi(p, codice, chiave, rigaId);
  const diTutti = chiaveDiTutti ? notaStepDi(p, codice, chiaveDiTutti, rigaId) : undefined;
  const nota = sua ?? diTutti;
  // si cambia quella che si vede: la sua, oppure quella comune
  const chiaveDaScrivere = !sua && diTutti && chiaveDiTutti ? chiaveDiTutti : chiave;
  const comune = !sua && !!diTutti;
  // si scrive solo dove c'è un preventivo a cui appoggiarla
  const scrivibile = !!puoScrivere && !!p && !!codice;
  const permessi = usePermessiNota(nota);
  const aggiunta = !permessi.riscrive && !!nota;

  // MENTRE SI SCRIVE NON SI CHIUDE PER SBAGLIO (27/11/2026, richiesta
  // dell'utente): un clic fuori o Esc facevano perdere il testo non ancora
  // salvato. Scrivendo si esce solo con Salva, Annulla o la X.
  useEffect(() => {
    if (!aperta || scrivendo) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setAperta(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aperta, scrivendo]);

  if (!nota && !scrivibile) return null;

  const apri = () => {
    setBozza(nota?.testo ?? "");
    // senza nota si apre già pronta da scrivere
    setScrivendo(!nota);
    setAperta(true);
  };
  const salva = (t: string) => {
    if (!p || !codice) return;
    if (aggiunta && nota) {
      if (t.trim()) impostaNotaStep(p.id, codice, chiaveDaScrivere, accoda(nota, t, chiSei?.nome), chiSei?.nome, rigaId);
      setScrivendo(false);
      return;
    }
    impostaNotaStep(p.id, codice, chiaveDaScrivere, t, chiSei?.nome, rigaId);
    setScrivendo(false);
    if (!t.trim()) setAperta(false);
  };

  const finestra = (
    <div
      data-sopra-tendine
      className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/40 p-4"
      onClick={() => {
        if (!scrivendo) setAperta(false);
      }}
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
        {scrivendo ? (
          <>
            <textarea
              autoFocus
              value={bozza}
              onChange={(e) => setBozza(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) salva(bozza);
              }}
              rows={4}
              placeholder={aggiunta ? SEGNAPOSTO_AGGIUNTA : segnaposto}
              className="w-full rounded-md border border-violet-200 bg-violet-50/40 px-2 py-1.5 text-sm text-slate-800"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => salva(bozza)}
                className="rounded-md bg-violet-600 px-3 py-1 text-xs font-semibold text-white hover:bg-violet-700"
              >
                Salva
              </button>
              <button
                type="button"
                onClick={() => (nota ? setScrivendo(false) : setAperta(false))}
                className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"
              >
                Annulla
              </button>
              {nota && permessi.toglie && (
                <button
                  type="button"
                  onClick={() => salva("")}
                  className="ml-auto text-xs font-medium text-red-600 hover:underline"
                >
                  Togli la nota
                </button>
              )}
            </div>
          </>
        ) : (
          nota && (
            <>
              <p className="whitespace-pre-wrap rounded-md bg-violet-50 px-3 py-2 leading-snug text-violet-950">
                {nota.testo}
              </p>
              {comune && (
                <p className="text-[11px] text-slate-500">
                  Scritta nel preventivo: vale per tutti i progetti di questo prodotto (nei canoni, tutti i mesi)
                  {scrivibile ? " (cambiandola, cambia per tutti)" : ""}.
                </p>
              )}
              <div className="flex items-center justify-between gap-2">
                <Firma n={nota} />
                <span className="flex items-center gap-1.5">
                  {scrivibile && (
                    <button
                      type="button"
                      onClick={() => {
                        setBozza(aggiunta ? "" : nota.testo);
                        setScrivendo(true);
                      }}
                      className="rounded-md bg-white px-3 py-1 text-xs font-semibold text-violet-700 ring-1 ring-violet-300 hover:bg-violet-50"
                    >
                      {aggiunta ? "Aggiungi" : "Cambia"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAperta(false)}
                    className="rounded-md bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Ho letto
                  </button>
                </span>
              </div>
            </>
          )
        )}
      </div>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          apri();
        }}
        title={nota ? spiegazione : spiegazioneVuota}
        className={cn(
          "inline-flex shrink-0 items-center gap-1 rounded font-semibold",
          nota
            ? "bg-violet-600 text-white hover:bg-violet-700"
            : // senza nota: un segno leggero per aggiungerla
              "text-slate-300 hover:bg-violet-50 hover:text-violet-700",
          grande ? "px-2 py-1 text-xs" : "h-5 px-1 text-[10px]",
        )}
      >
        <MessageSquareText className={grande ? "h-3.5 w-3.5" : "h-3 w-3"} />
        {nota ? (grande ? "Nota da leggere" : scritta) : grande ? "Aggiungi nota" : null}
      </button>
      {aperta && typeof document !== "undefined" && createPortal(finestra, document.body)}
    </>
  );
}
