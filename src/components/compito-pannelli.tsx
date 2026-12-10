"use client";

// 📋 I PANNELLI DEL COMPITO (10/12/2026, richiesta dell'utente). Erano dentro
// la pagina del calendario; sono qui perché li usa anche il popup del
// compito della Bacheca: cliccando un compito sulla Bacheca prima si saltava
// al calendario, ora si apre lì sopra con gli stessi pezzi (check-list di
// avvio e chiusura, data «entro», ore effettive, correzione del testo e
// diario delle modifiche). Spostati senza cambiarli.
import { useState } from "react";
import { cn } from "@/lib/utils";
import {
  updateCompito,
  avvioCompleto,
  chiusuraCompleta,
  type Compito,
} from "@/lib/compiti-store";
import {
  useModifiche,
  COSA_MODIFICATA_LABELS,
  type CosaModificata,
} from "@/lib/modifiche-store";

// ── Una check-list del compito (avvio o chiusura), spuntabile ───────────
export function ChecklistCompito({
  titolo,
  voci,
  disabled,
  onToggle,
}: {
  titolo: string;
  voci: { testo: string; fatto: boolean }[];
  disabled: boolean;
  onToggle: (i: number) => void;
}) {
  if (voci.length === 0) return null;
  return (
    <div>
      <span className="text-xs font-semibold text-slate-700">
        {titolo} ({voci.filter((v) => v.fatto).length}/{voci.length})
      </span>
      <ul className="mt-1 space-y-0.5">
        {voci.map((v, i) => (
          <li key={i}>
            <label
              className={cn(
                "flex items-center gap-2 rounded-md bg-white px-2 py-1 text-xs text-slate-700",
                disabled ? "opacity-50" : "cursor-pointer",
              )}
            >
              <input
                type="checkbox"
                checked={v.fatto}
                onChange={() => onToggle(i)}
                disabled={disabled}
                className="h-3.5 w-3.5 rounded border-slate-300"
              />
              <span className={cn(v.fatto && "text-slate-400 line-through")}>
                {i + 1}. {v.testo}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PannelloCompito({ c }: { c: Compito }) {
  const [ore, setOre] = useState(
    c.oreEffettive != null ? String(c.oreEffettive) : "",
  );
  const avvioOk = avvioCompleto(c);
  const chiusuraOk = chiusuraCompleta(c);
  const oreNum = Number(ore.replace(",", "."));
  // ZERO ORE È UNA RISPOSTA VALIDA (08/09/2026, richiesta dell'utente):
  // molti compiti sono promemoria — «ricordarsi di sentire il cliente» — e
  // pretendere un numero maggiore di zero costringeva a inventare mezz'ora
  // di lavoro mai fatta, che poi finiva nei report delle ore. Il campo
  // resta obbligatorio (bisogna dire QUALCOSA), ma può dire «0».
  const puoConcludere =
    !c.fatto && avvioOk && chiusuraOk && ore.trim() !== "" && oreNum >= 0;

  // Spunta una voce di una delle check-list del compito.
  const toggleVoce = (
    campo: "checklistAvvio" | "checklistChiusura" | "checklist",
    i: number,
  ) => {
    const voci = c[campo];
    if (!voci) return;
    updateCompito(c.id, {
      [campo]: voci.map((v, j) => (j === i ? { ...v, fatto: !v.fatto } : v)),
    });
  };

  return (
    <div className="space-y-2 rounded-lg border border-teal-200 bg-teal-50/50 p-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
        {c.oreStimate != null && (
          <span>
            ⏱ Stimate: <strong>{c.oreStimate} h</strong>
          </span>
        )}
        {c.oreEffettive != null && (
          <span>
            ✅ Effettive: <strong>{c.oreEffettive} h</strong>
          </span>
        )}
      </div>

      {/* CHECK-LIST DI AVVIO: senza compilarla non si procede col lavoro */}
      {c.checklistAvvio && c.checklistAvvio.length > 0 && (
        <ChecklistCompito
          titolo="✳️ Check-list di AVVIO"
          voci={c.checklistAvvio}
          disabled={c.fatto}
          onToggle={(i) => toggleVoce("checklistAvvio", i)}
        />
      )}
      {!avvioOk && !c.fatto && (
        <p className="rounded-md bg-amber-50 px-2 py-1.5 text-xs font-medium text-amber-700">
          🚦 Compila la check-list di avvio per poter procedere col compito.
        </p>
      )}

      {/* Checklist legacy (compiti vecchi con lista unica) */}
      {c.checklist && c.checklist.length > 0 && (
        <ChecklistCompito
          titolo="Checklist operativa"
          voci={c.checklist}
          disabled={c.fatto || !avvioOk}
          onToggle={(i) => toggleVoce("checklist", i)}
        />
      )}

      {/* CHECK-LIST DI CHIUSURA: senza non si dà l'ok definitivo */}
      {c.checklistChiusura && c.checklistChiusura.length > 0 && (
        <ChecklistCompito
          titolo="🏁 Check-list di CHIUSURA"
          voci={c.checklistChiusura}
          disabled={c.fatto || !avvioOk}
          onToggle={(i) => toggleVoce("checklistChiusura", i)}
        />
      )}

      {/* La data del compito è "entro quando va fatto": si cambia qui o
          trascinandolo in un altro giorno. Nessun altro limite. */}
      {!c.fatto && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Da fare entro il:</span>
          <input
            type="date"
            value={c.entroData.slice(0, 10)}
            onChange={(e) => {
              if (!e.target.value) return;
              updateCompito(c.id, {
                entroData: new Date(e.target.value).toISOString(),
              });
            }}
            className="rounded-md border border-slate-200 px-2 py-1 text-xs"
            aria-label="Data entro cui fare il compito"
          />
        </div>
      )}

      {/* Conclusione: ore effettive OBBLIGATORIE */}
      {!c.fatto && (
        <div className="flex flex-wrap items-center gap-2 border-t border-teal-100 pt-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            Ore effettive impiegate *
            <input
              type="number"
              step="0.5"
              // zero ammesso: un promemoria non è lavoro (08/09/2026)
              min="0"
              value={ore}
              onChange={(e) => setOre(e.target.value)}
              placeholder="0"
              className="w-20 rounded-md border border-slate-200 px-2 py-1 text-xs"
              aria-label="Ore effettive"
            />
          </label>
          <button
            type="button"
            disabled={!puoConcludere}
            onClick={() =>
              updateCompito(c.id, {
                fatto: true,
                oreEffettive: oreNum,
                conclusoAt: new Date().toISOString(),
              })
            }
            title={
              !avvioOk
                ? "Compila prima la check-list di avvio"
                : !chiusuraOk
                  ? "Completa la check-list di chiusura per l'ok definitivo"
                  : ore.trim() === ""
                    ? "Inserisci le ore effettive"
                    : "Concludi il compito"
            }
            className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            ✓ Concludi compito
          </button>
          {avvioOk && !chiusuraOk && (
            <span className="text-[10px] text-amber-600">
              Per l&apos;ok definitivo completa la check-list di chiusura.
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * IL DIARIO DI UNA COSA: cosa è cambiato, quando, per mano di chi e —
 * quando qualcuno l'ha scritto — perché. Compare solo se c'è qualcosa da
 * mostrare: su una cosa mai toccata sarebbe una scatola vuota.
 */
export function DiarioModifiche({ riferimentoId }: { riferimentoId: string }) {
  const righe = useModifiche(riferimentoId);
  if (righe.length === 0) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        Modifiche nel tempo ({righe.length})
      </p>
      <ul className="space-y-1">
        {righe.map((m) => (
          <li key={m.id} className="text-[11px] leading-snug text-slate-600">
            <span className="font-medium text-slate-700">
              {COSA_MODIFICATA_LABELS[m.cosa]}
            </span>
            {m.da && m.a ? `: ${m.da} → ${m.a}` : ""}
            <span className="text-slate-400">
              {" · "}
              {new Date(m.createdAt).toLocaleDateString("it-IT")}
              {m.chiNome ? ` · ${m.chiNome}` : ""}
            </span>
            {m.motivo && (
              <span className="block italic text-slate-500">
                «{m.motivo}»
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * CORREGGERE UN COMPITO SENZA SPOSTARLO. Capita di dover precisare cosa va
 * fatto, o di aggiungere una nota, senza toccare la data: prima si poteva
 * solo spuntarlo o rimandarlo. Ogni correzione finisce nel diario.
 */
export function CorreggiCompito({
  c,
  onModifica,
}: {
  c: Compito;
  onModifica: (cosa: CosaModificata, da: string, a: string) => void;
}) {
  const [apri, setApri] = useState(false);
  const [titolo, setTitolo] = useState(c.titolo);
  const [note, setNote] = useState(c.note ?? "");
  const cambiato = titolo.trim() !== c.titolo || note.trim() !== (c.note ?? "");

  if (!apri)
    return (
      <button
        type="button"
        onClick={() => setApri(true)}
        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
      >
        ✏️ Correggi testo o nota
      </button>
    );

  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!titolo.trim() || !cambiato) {
          setApri(false);
          return;
        }
        if (titolo.trim() !== c.titolo)
          onModifica("descrizione", c.titolo, titolo.trim());
        if (note.trim() !== (c.note ?? ""))
          onModifica(
            "descrizione",
            c.note || "(nessuna nota)",
            note.trim() || "(nessuna nota)",
          );
        updateCompito(c.id, {
          titolo: titolo.trim(),
          note: note.trim() || undefined,
        });
        setApri(false);
      }}
      className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5"
    >
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-slate-500">
          Cosa va fatto
        </span>
        <input
          value={titolo}
          onChange={(ev) => setTitolo(ev.target.value)}
          className="input text-sm"
        />
      </label>
      <label className="block">
        <span className="mb-1 block text-[11px] font-medium text-slate-500">
          Nota
        </span>
        <textarea
          value={note}
          onChange={(ev) => setNote(ev.target.value)}
          rows={2}
          className="input resize-none text-sm"
        />
      </label>
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={!cambiato}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
        >
          Salva
        </button>
        <button
          type="button"
          onClick={() => setApri(false)}
          className="text-xs text-slate-400 hover:text-slate-700"
        >
          Annulla
        </button>
      </div>
    </form>
  );
}
