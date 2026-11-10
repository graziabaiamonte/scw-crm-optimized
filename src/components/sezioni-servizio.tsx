"use client";

// SEZIONI DI LAVORO di un prodotto/servizio: quante se ne vogliono, in
// ordine di priorità, ognuna con i suoi step. La PRIMA è la check-list di
// AVVIO: è obbligatoria e bloccante — finché i suoi step non sono tutti
// fatti, le altre sezioni restano chiuse. Le altre si spostano su e giù:
// l'ordine è quello con cui il lavoro arriverà agli operativi.
import { useRef, useState } from "react";
import {
  ArrowUp,
  ArrowDown,
  Trash2,
  Plus,
  Lock,
  ListChecks,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  sezioniDi,
  nuovoIdSezione,
  type Servizio,
  type SezioneServizio,
} from "@/lib/servizi-store";

export function EditorSezioni({
  servizio,
  onChange,
  onInSospeso,
}: {
  servizio: Servizio;
  onChange: (sezioni: SezioneServizio[]) => void;
  /** SCRITTO = AGGIUNTO (10/11/2026): gli step scritti nelle caselle ma non
   *  ancora aggiunti, per sezione — chi salva li aggiunge da sé, così uno
   *  step scritto e lasciato lì non si perde più al Salva. */
  onInSospeso?: (testi: Record<string, string>) => void;
}) {
  const sezioni = sezioniDi(servizio);
  const [nuovaSezione, setNuovaSezione] = useState("");
  const sospesi = useRef<Record<string, string>>({});
  const scrive = (id: string, testo: string) => {
    sospesi.current = { ...sospesi.current, [id]: testo };
    onInSospeso?.(sospesi.current);
  };

  const aggiorna = (i: number, patch: Partial<SezioneServizio>) =>
    onChange(sezioni.map((s, j) => (j === i ? { ...s, ...patch } : s)));

  // La bloccante resta prima: le altre si muovono solo tra loro.
  const spostaSezione = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= sezioni.length) return;
    if (sezioni[i].bloccante || sezioni[j].bloccante) return;
    const next = [...sezioni];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  const aggiungiSezione = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuovaSezione.trim()) return;
    onChange([
      ...sezioni,
      { id: nuovoIdSezione(), nome: nuovaSezione.trim(), step: [] },
    ]);
    setNuovaSezione("");
  };

  return (
    <div className="space-y-2">
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
          <ListChecks className="h-4 w-4" /> Sezioni di lavoro ({sezioni.length})
        </span>
        <p className="mt-0.5 text-xs text-slate-500">
          Quando il preventivo viene accettato, questo servizio diventa un
          progetto: gli operativi lavorano le sezioni in quest&apos;ordine. La
          prima è la <strong>check-list di avvio</strong>: finché non è tutta
          fatta, le altre restano chiuse. Poi ognuno sceglie da dove partire.
        </p>
      </div>

      {sezioni.map((sez, i) => (
        <BloccoSezione
          key={sez.id}
          sezione={sez}
          posizione={i}
          ultima={i === sezioni.length - 1}
          onPatch={(patch) => aggiorna(i, patch)}
          onSposta={(dir) => spostaSezione(i, dir)}
          onElimina={() => {
            scrive(sez.id, "");
            onChange(sezioni.filter((_, j) => j !== i));
          }}
          onScrive={(t) => scrive(sez.id, t)}
        />
      ))}

      <form
        onSubmit={aggiungiSezione}
        className="flex gap-2 rounded-lg border border-dashed border-slate-300 bg-white p-2"
      >
        <input
          value={nuovaSezione}
          onChange={(e) => setNuovaSezione(e.target.value)}
          placeholder="Nuova sezione (es. Contenuti, Grafica, Collaudo…)"
          className="input flex-1 text-sm"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" /> Aggiungi sezione
        </button>
      </form>
    </div>
  );
}

function BloccoSezione({
  sezione,
  posizione,
  ultima,
  onPatch,
  onSposta,
  onElimina,
  onScrive,
}: {
  sezione: SezioneServizio;
  posizione: number;
  ultima: boolean;
  onPatch: (patch: Partial<SezioneServizio>) => void;
  onSposta: (dir: -1 | 1) => void;
  onElimina: () => void;
  onScrive: (testo: string) => void;
}) {
  const [nuovoStep, setNuovoStep] = useState("");

  const aggiungiStep = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuovoStep.trim()) return;
    onPatch({ step: [...sezione.step, nuovoStep.trim()] });
    setNuovoStep("");
    onScrive("");
  };

  const spostaStep = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= sezione.step.length) return;
    const next = [...sezione.step];
    [next[i], next[j]] = [next[j], next[i]];
    onPatch({ step: next });
  };

  return (
    <div
      className={cn(
        "rounded-lg border bg-white p-3",
        sezione.bloccante ? "border-amber-300 bg-amber-50/40" : "border-slate-200",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white",
            sezione.bloccante ? "bg-amber-500" : "bg-slate-900",
          )}
        >
          {posizione + 1}
        </span>
        <input
          value={sezione.nome}
          onChange={(e) => onPatch({ nome: e.target.value })}
          aria-label="Nome della sezione"
          className="min-w-40 flex-1 rounded-lg border border-slate-200 px-2 py-1.5 text-sm font-semibold text-slate-800"
        />
        {sezione.bloccante ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
            <Lock className="h-3 w-3" /> obbligatoria — sblocca le altre
          </span>
        ) : (
          <span className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSposta(-1)}
              disabled={posizione <= 1}
              aria-label="Sposta la sezione su"
              className="grid h-7 w-7 place-items-center rounded text-slate-400 hover:bg-slate-100 disabled:opacity-20"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onSposta(1)}
              disabled={ultima}
              aria-label="Sposta la sezione giù"
              className="grid h-7 w-7 place-items-center rounded text-slate-400 hover:bg-slate-100 disabled:opacity-20"
            >
              <ArrowDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onElimina}
              aria-label="Elimina la sezione"
              title="Elimina la sezione e i suoi step"
              className="grid h-7 w-7 place-items-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </span>
        )}
      </div>

      {sezione.step.length === 0 ? (
        <p className="mt-2 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-400">
          Nessuno step. Scrivi qui sotto cosa va fatto in questa sezione.
        </p>
      ) : (
        <ol className="mt-2 space-y-1">
          {sezione.step.map((t, i) => (
            <li
              // la chiave è la POSIZIONE, non il testo (03/10/2026): col
              // testo nella chiave, a ogni lettera la riga si ricreava e la
              // casella perdeva il cursore — si scriveva una lettera sola
              key={i}
              className="flex items-center gap-2 rounded-md border border-slate-100 bg-slate-50/60 px-2 py-1.5"
            >
              <span className="w-5 shrink-0 text-center text-[11px] font-semibold text-slate-400">
                {i + 1}
              </span>
              <input
                value={t}
                onChange={(e) =>
                  onPatch({
                    step: sezione.step.map((x, j) =>
                      j === i ? e.target.value : x,
                    ),
                  })
                }
                aria-label={`Step ${i + 1}`}
                className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 text-sm text-slate-700 hover:border-slate-200 focus:border-slate-300 focus:bg-white"
              />
              <button
                type="button"
                onClick={() => spostaStep(i, -1)}
                disabled={i === 0}
                aria-label="Sposta lo step su"
                className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-200 disabled:opacity-20"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => spostaStep(i, 1)}
                disabled={i === sezione.step.length - 1}
                aria-label="Sposta lo step giù"
                className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-200 disabled:opacity-20"
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onPatch({ step: sezione.step.filter((_, j) => j !== i) })
                }
                aria-label="Elimina lo step"
                className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ol>
      )}

      <form onSubmit={aggiungiStep} className="mt-2 flex gap-2">
        <input
          value={nuovoStep}
          onChange={(e) => {
            setNuovoStep(e.target.value);
            onScrive(e.target.value);
          }}
          placeholder={
            sezione.bloccante
              ? "Punto da spuntare prima di partire…"
              : "Aggiungi uno step di lavoro…"
          }
          className="input flex-1 text-sm"
        />
        <button
          type="submit"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Aggiungi
        </button>
      </form>
    </div>
  );
}
