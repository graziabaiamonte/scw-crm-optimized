"use client";

// RICERCA nei Prodotti/Servizi per inserirli nel preventivo.
// Si cerca in più modi: testo libero (nome, codice, categoria, descrizione),
// filtro per categoria e per tipo di pagamento. Sostituisce il vecchio
// elenco lungo del catalogo che stava sotto al preventivo.
import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, Plus, Lock, X, PackagePlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useServizi, type Servizio } from "@/lib/servizi-store";
import { RIC_LABELS, type Ricorrenza } from "@/lib/preventivo-store";

const euro = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });

const ricorrenzaDi = (s: Servizio): Ricorrenza =>
  (s.ricorrenza as Ricorrenza) || "una_tantum";

export function ScegliServizio({
  vedePrezzi,
  giaInseriti,
  onScelto,
  onChiudi,
}: {
  vedePrezzi: boolean;
  /** codici già nel preventivo: si segnalano, ma restano aggiungibili */
  giaInseriti: string[];
  onScelto: (s: Servizio) => void;
  onChiudi: () => void;
}) {
  const servizi = useServizi();
  const [q, setQ] = useState("");
  const [categoria, setCategoria] = useState("");
  const [ricorrenza, setRicorrenza] = useState("");

  const categorie = useMemo(
    () =>
      Array.from(
        new Set(servizi.map((s) => s.categoria).filter(Boolean) as string[]),
      ).sort((a, b) => a.localeCompare(b)),
    [servizi],
  );

  const trovati = useMemo(() => {
    const testo = q.trim().toLowerCase();
    return servizi.filter((s) => {
      // i prodotti ritirati dal catalogo non si propongono più (10/09/2026)
      if (s.ritirato) return false;
      if (categoria && s.categoria !== categoria) return false;
      if (ricorrenza && ricorrenzaDi(s) !== ricorrenza) return false;
      if (!testo) return true;
      // la ricerca guarda dentro codice, nome, categoria e descrizione
      return [s.codice, s.nome, s.categoria, s.descrizione]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(testo);
    });
  }, [servizi, q, categoria, ricorrenza]);

  const mostrati = trovati.slice(0, 40);

  return (
    <div className="space-y-3 rounded-xl border-2 border-slate-300 bg-slate-50/60 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-slate-800">
          Aggiungi una voce
          <span className="ml-2 rounded-full bg-white px-2 text-xs font-medium text-slate-500">
            {trovati.length} su {servizi.length}
          </span>
        </span>
        <div className="flex items-center gap-2">
          {!vedePrezzi && (
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <Lock className="h-3 w-3" /> prezzi nascosti
            </span>
          )}
          <button
            type="button"
            onClick={onChiudi}
            aria-label="Chiudi la ricerca"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Ricerca: testo + categoria + tipo di pagamento */}
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <span className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            autoFocus
            placeholder="Cerca per nome, codice, categoria o descrizione…"
            className="w-full py-2 text-sm outline-none"
          />
          {q && (
            <button
              type="button"
              onClick={() => setQ("")}
              aria-label="Pulisci la ricerca"
              className="text-slate-400 hover:text-slate-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </span>
        <select
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
          aria-label="Categoria"
          className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm"
        >
          <option value="">Tutte le categorie</option>
          {categorie.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          value={ricorrenza}
          onChange={(e) => setRicorrenza(e.target.value)}
          aria-label="Tipo di pagamento"
          className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm"
        >
          <option value="">Tutti i pagamenti</option>
          {(["una_tantum", "mensile"] as Ricorrenza[]).map((r) => (
            <option key={r} value={r}>
              {RIC_LABELS[r]}
            </option>
          ))}
        </select>
      </div>

      {/* Risultati */}
      {trovati.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-white px-4 py-6 text-center text-sm text-slate-400">
          Nessun servizio trovato. Cambia la ricerca o aggiungi una voce
          scritta a mano.
        </div>
      ) : (
        <ul className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
          {mostrati.map((s) => {
            const dentro = giaInseriti.includes(s.codice);
            return (
              <li
                key={s.id}
                className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-slate-900">{s.nome}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
                      {s.codice}
                    </span>
                    {s.categoria && (
                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                        {s.categoria}
                      </span>
                    )}
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                        ricorrenzaDi(s) === "una_tantum"
                          ? "bg-slate-100 text-slate-600"
                          : "bg-violet-100 text-violet-700",
                      )}
                    >
                      {RIC_LABELS[ricorrenzaDi(s)]}
                    </span>
                    {dentro && (
                      <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                        già nel preventivo · si può aggiungere su un'altra riga
                      </span>
                    )}
                  </div>
                  {s.descrizione && (
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">
                      {s.descrizione}
                    </p>
                  )}
                </div>
                {vedePrezzi && s.prezzoNetto != null && (
                  <span className="shrink-0 text-sm font-semibold text-slate-900">
                    {euro(s.prezzoNetto)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onScelto(s)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Plus className="h-3 w-3" /> Aggiungi
                </button>
              </li>
            );
          })}
          {trovati.length > mostrati.length && (
            <li className="px-2 py-1 text-xs text-slate-400">
              …e altri {trovati.length - mostrati.length}: affina la ricerca.
            </li>
          )}
        </ul>
      )}

      {/* NIENTE PIÙ VOCI LIBERE (27/08/2026, richiesta utente): un prodotto
          nuovo si CREA in Prodotti/Servizi con la scheda completa — ore,
          gruppo e sezioni servono ai progetti calendarizzati — e al
          salvataggio si torna qui con la voce già inserita e collegata. */}
      <Link
        href={`/prodotti?nuovo=1&ritorno=${encodeURIComponent("/preventivi?apri=bozza")}`}
        title="La scheda nasce completa in anagrafica: al salvataggio del prodotto torni al preventivo e la voce è già inserita e collegata"
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        <PackagePlus className="h-4 w-4" /> Prodotto nuovo, fuori listino? Si
        crea in Prodotti/Servizi e torni qui con la voce già inserita
      </Link>
    </div>
  );
}
