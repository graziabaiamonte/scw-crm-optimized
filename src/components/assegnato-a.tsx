"use client";

// "ASSEGNATO A" — campo unico per tutti i form del CRM.
// Parte già compilato con l'utente che sta usando il CRM e permette di
// aggiungere altre persone (cercandole per nome o email): chi è selezionato
// riceve la notifica negli Alert in alto a destra.
import { useEffect, useMemo, useRef, useState } from "react";
import { UserPlus, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  colorePersona,
  etichettaPersona,
  useTeam,
  useChiSei,
  type Persona,
} from "@/lib/team-store";
import { addNotifica, type TipoNotifica } from "@/lib/notifiche-store";
import {
  useGruppi,
  membriTotali,
  idGruppo,
  isGruppo,
  idNudo,
  personeDa,
  type Gruppo,
} from "@/lib/gruppi-store";

// I gruppi si distinguono dagli utenti con un prefisso nell'id: gli helper
// vivono in gruppi-store (li usano anche gli store), qui si ri-esportano
// perché i form li importano da questo componente.
export { idGruppo, isGruppo, personeDa };

/**
 * Come si legge «Manda notifica a» negli ELENCHI: solo testo, non modificabile
 * (le modifiche si fanno entrando nella scheda).
 */
export function AssegnatiTesto({ ids }: { ids?: string[] }) {
  const team = useTeam();
  const gruppi = useGruppi();
  if (!ids || ids.length === 0)
    return <span className="text-slate-300">—</span>;
  const etichette = ids.map((id) => {
    if (isGruppo(id)) {
      const g = gruppi.find((x) => x.id === idNudo(id));
      return g ? `👥 ${g.nome}` : "👥 (gruppo rimosso)";
    }
    const p = team.find((x) => x.id === id);
    return p ? p.nome : "(utente rimosso)";
  });
  return (
    <span className="text-slate-700" title={etichette.join(", ")}>
      {etichette.join(", ")}
    </span>
  );
}

/** Testo semplice degli assegnati (per i filtri di colonna). */
export function testoAssegnati(
  ids: string[] | undefined,
  team: Persona[],
  gruppi: Gruppo[],
): string {
  if (!ids) return "";
  return ids
    .map((id) =>
      isGruppo(id)
        ? (gruppi.find((g) => g.id === idNudo(id))?.nome ?? "")
        : (team.find((p) => p.id === id)?.nome ?? ""),
    )
    .join(" ");
}

/** Valore iniziale del campo: l'utente corrente (se identificato). */
export function useAssegnatoIniziale(): string[] {
  const chiSei = useChiSei();
  const [ids] = useState<string[]>(chiSei ? [chiSei.id] : []);
  return ids;
}

export function AssegnatoA({
  value,
  onChange,
  // «Manda notifica a» (18/09/2026, richiesta dell'utente): il nome dice
  // quello che fa — solo avvisi nella campana. Chi vede un progetto lo
  // decide «Chi lo lavora» sul prodotto; chi fa un compito è «Chi lo fa».
  label = "Manda notifica a",
  hint = "Chi è qui riceve la notifica nella campana. Cerca per nome o email.",
  autoIo = true,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  label?: string;
  hint?: string;
  /** se vero, al primo caricamento si mette dentro l'utente corrente */
  autoIo?: boolean;
}) {
  const team = useTeam();
  const gruppi = useGruppi();
  const chiSei = useChiSei();
  const [cerca, setCerca] = useState("");
  const [aperto, setAperto] = useState(false);
  // L'utente corrente si conosce solo dopo il caricamento del browser: appena
  // c'è, lo mettiamo noi nel campo (una volta sola, così se lo togli resta
  // tolto).
  const giaMesso = useRef(false);
  useEffect(() => {
    if (!autoIo || giaMesso.current) return;
    if (chiSei && value.length === 0) {
      giaMesso.current = true;
      onChange([chiSei.id]);
    }
  }, [autoIo, chiSei, value.length, onChange]);

  // Voci selezionabili: prima i GRUPPI, poi le singole persone.
  type Voce = {
    id: string;
    etichetta: string;
    colore?: string;
    gruppo?: boolean;
    dettaglio?: string;
  };
  const tutteLeVoci: Voce[] = useMemo(
    () => [
      ...gruppi.map((g) => {
        const padre = g.padreId
          ? gruppi.find((x) => x.id === g.padreId)
          : undefined;
        const n = membriTotali(gruppi, g.id).length;
        return {
          id: idGruppo(g.id),
          // I sotto-gruppi si leggono come "Operativi › Grafica"
          etichetta: padre ? `${padre.nome} › ${g.nome}` : g.nome,
          gruppo: true,
          dettaglio: `${n} person${n === 1 ? "a" : "e"}`,
        };
      }),
      ...team.map((p) => ({
        id: p.id,
        etichetta: etichettaPersona(p),
        colore: colorePersona(p),
      })),
    ],
    [team, gruppi],
  );

  const scelti = value
    .map((id) => tutteLeVoci.find((v) => v.id === id))
    .filter(Boolean) as Voce[];

  const disponibili = useMemo(() => {
    const q = cerca.trim().toLowerCase();
    return tutteLeVoci
      .filter((v) => !value.includes(v.id))
      .filter((v) => !q || v.etichetta.toLowerCase().includes(q));
  }, [tutteLeVoci, value, cerca]);

  if (team.length === 0) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
        Nessuna persona nel team: il capo può aggiungerla nella pagina{" "}
        <strong>Team</strong>.
      </p>
    );
  }

  return (
    <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50/50 p-3">
      <span className="flex items-center gap-1.5 text-sm font-semibold text-indigo-900">
        👤 {label}
      </span>
      <p className="mt-0.5 text-[11px] text-indigo-500/80">{hint}</p>

      {/* Chi è già assegnato (persone e gruppi) */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {scelti.map((v) => (
          <span
            key={v.id}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium text-white",
              v.gruppo
                ? "border-slate-700 bg-slate-700"
                : "border-indigo-600 bg-indigo-600",
            )}
          >
            {v.gruppo ? (
              <Users className="h-3.5 w-3.5" />
            ) : (
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/40"
                style={{ backgroundColor: v.colore }}
              />
            )}
            {v.etichetta}
            {v.gruppo && (
              <span className="text-[10px] text-slate-300">
                ({v.dettaglio})
              </span>
            )}
            {v.id === chiSei?.id && (
              <span className="text-[10px] text-indigo-200">(tu)</span>
            )}
            <button
              type="button"
              onClick={() => onChange(value.filter((x) => x !== v.id))}
              aria-label={`Togli ${v.etichetta}`}
              className="rounded-full p-0.5 hover:bg-white/20"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}

        {/* Aggiungi altre persone, cercandole */}
        {!aperto ? (
          <button
            type="button"
            onClick={() => {
              setCerca("");
              setAperto(true);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-indigo-300 bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
          >
            <UserPlus className="h-3.5 w-3.5" /> Aggiungi persona
          </button>
        ) : (
          <span className="relative">
            <input
              value={cerca}
              onChange={(e) => setCerca(e.target.value)}
              onBlur={() => setTimeout(() => setAperto(false), 150)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setAperto(false);
                if (e.key === "Enter") {
                  // Dentro un form, Invio qui NON deve salvare tutto:
                  // sceglie la prima voce trovata (o non fa niente).
                  e.preventDefault();
                  if (disponibili[0]) {
                    onChange([...value, disponibili[0].id]);
                    setCerca("");
                  }
                }
              }}
              autoFocus
              placeholder="Scrivi nome, email o gruppo…"
              className="w-60 rounded-full border border-indigo-400 bg-white px-3 py-1.5 text-xs outline-none"
            />
            <span className="absolute left-0 top-9 z-50 max-h-56 w-72 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
              {disponibili.length === 0 ? (
                <span className="block px-3 py-2 text-xs text-slate-400">
                  Nessun altro utente o gruppo.
                </span>
              ) : (
                disponibili.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onChange([...value, v.id]);
                      setCerca("");
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                  >
                    {v.gruppo ? (
                      <Users className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    ) : (
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: v.colore }}
                      />
                    )}
                    <span className="min-w-0 flex-1 truncate">
                      {v.etichetta}
                    </span>
                    {v.gruppo && (
                      <span className="shrink-0 text-[10px] text-slate-400">
                        gruppo · {v.dettaglio}
                      </span>
                    )}
                  </button>
                ))
              )}
            </span>
          </span>
        )}
      </div>

      {scelti.length === 0 && (
        <p className={cn("mt-1.5 text-[11px] text-slate-400")}>
          Nessuno assegnato: non partirà nessuna notifica.
        </p>
      )}
    </div>
  );
}

/**
 * CAMBIO DI ASSEGNAZIONE: avvisa SOLO chi è appena entrato in «Manda notifica a»
 * (con "ti ha assegnato…", non "ha modificato…"). Chi c'era già non viene
 * disturbato di nuovo, e chi entra dentro un gruppo che c'era già nemmeno:
 * il confronto si fa sulle PERSONE, non sulle etichette.
 */
export function avvisaCambioAssegnati({
  prima,
  dopo,
  gruppi,
  tipo,
  cosa,
  href,
  daId,
  daNome,
}: {
  prima: string[];
  dopo: string[];
  gruppi: Gruppo[];
  tipo: TipoNotifica;
  cosa: string;
  href?: string;
  daId?: string;
  daNome?: string;
}) {
  const eraDentro = new Set(personeDa(prima, gruppi));
  const nuovi = personeDa(dopo, gruppi).filter((id) => !eraDentro.has(id));
  if (nuovi.length === 0) return;
  avvisaAssegnati({
    ids: nuovi, // già persone: niente gruppi da aprire
    tipo,
    cosa,
    azione: "assegnato",
    href,
    daId,
    daNome,
  });
}

/**
 * Notifica AUTOMATICA delle modifiche in una scheda che si salva mentre si
 * scrive: si chiama `segnala()` a ogni cambiamento e parte UNA sola notifica
 * quando l'utente ha finito (dopo qualche secondo di pausa), così non arriva
 * un avviso per ogni lettera digitata.
 */
export function useNotificaModifiche(dati: {
  ids?: string[];
  tipo: TipoNotifica;
  cosa: string;
  href?: string;
}) {
  const chiSei = useChiSei();
  const gruppi = useGruppi();
  const timer = useRef<number | undefined>(undefined);
  const ultimo = useRef(dati);
  ultimo.current = dati;

  useEffect(() => {
    // se il componente sparisce, niente notifiche in sospeso
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  return () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const d = ultimo.current;
      avvisaAssegnati({
        ids: d.ids ?? [],
        gruppi,
        tipo: d.tipo,
        cosa: d.cosa,
        azione: "modificato",
        href: d.href,
        daId: chiSei?.id,
        daNome: chiSei?.nome,
      });
    }, 4000);
  };
}

/**
 * Avvisa gli assegnati che qualcosa è stato creato, assegnato o modificato.
 * Il testo segue lo stile degli Alert: "X ha creato…".
 *
 * Chi scrive riceve comunque la notifica se ha assegnato la cosa A SE STESSO:
 * la campana deve mostrare tutto ciò che è in carico a te, anche se te lo sei
 * dato da solo. Fanno eccezione le MODIFICHE: quelle no, altrimenti ti
 * arriverebbe un avviso ogni volta che tocchi una tua scheda.
 */
export function avvisaAssegnati({
  ids,
  gruppi = [],
  tipo,
  cosa,
  azione,
  href,
  daId,
  daNome,
}: {
  ids: string[]; // persone e/o gruppi (id con prefisso)
  gruppi?: Gruppo[]; // serve per aprire i gruppi nei loro membri
  tipo: TipoNotifica;
  cosa: string; // es. "Rossi SRL"
  azione: "creato" | "modificato" | "assegnato";
  href?: string;
  daId?: string;
  daNome?: string;
}) {
  const perIds = personeDa(ids, gruppi).filter(
    (id) => id && (azione !== "modificato" || id !== daId),
  );
  if (perIds.length === 0) return;
  // "CEO ha assegnato a sé stesso…" si legge male: quando la roba è tua la
  // dicitura resta neutra ("Notifica: …"), senza raccontare chi l'ha fatto.
  const soloIo = perIds.length === 1 && perIds[0] === daId;
  const testo = soloIo
    ? `Notifica: ${cosa}`
    : `${daNome ?? "Qualcuno"} ha ${azione} ${cosa}`;
  addNotifica({
    tipo,
    testo,
    daNome,
    perIds,
    href,
  });
}
