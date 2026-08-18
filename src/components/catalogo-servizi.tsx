"use client";

import { useState } from "react";
import { Search, Lock, Repeat, Package, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { addRiga, type Ricorrenza } from "@/lib/preventivo-store";
import catalogoData from "@/data/catalogo.json";

type Prodotto = {
  codice: string;
  base: string;
  stage: number | null;
  nome: string | null;
  descrizione: string | null;
  categoria: string;
  ricorrenza: "mensile" | "una_tantum";
  prezzoNetto: number | null;
  prezzoLordo: number | null;
  extra: string | null;
};

const CATALOGO = catalogoData as Prodotto[];

const euro = (n: number) =>
  n.toLocaleString("it-IT", { style: "currency", currency: "EUR" });

// Ordine categorie: prima le una-tantum principali, poi i canoni.
const ORDINE = [
  "Sito web",
  "MARKETING",
  "Grafica",
  "Servizi Video",
  "Servizi Fotografici",
  "Servizi Tecnici",
  "Sito web Canone",
  "Marketing Canone",
];
const catIndex = (c: string) => {
  const i = ORDINE.indexOf(c);
  return i === -1 ? 999 : i;
};

export function CatalogoServizi() {
  const { role } = useRole();
  // Regola: chi PREPARA i preventivi (operativo/preventivista) NON vede i prezzi.
  const vedePrezzi = role !== "operativo";
  const [q, setQ] = useState("");

  const query = q.trim().toLowerCase();
  const filtrati = query
    ? CATALOGO.filter((p) =>
        [p.codice, p.nome, p.categoria, p.descrizione]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(query),
      )
    : CATALOGO;

  const categorie = Array.from(new Set(filtrati.map((p) => p.categoria))).sort(
    (a, b) => catIndex(a) - catIndex(b) || a.localeCompare(b),
  );

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-slate-800">
          Catalogo servizi
          <span className="ml-2 rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-500">
            {CATALOGO.length}
          </span>
        </h2>
        {!vedePrezzi && (
          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
            <Lock className="h-3 w-3" /> prezzi nascosti
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3">
        <Search className="h-4 w-4 text-slate-400" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cerca servizio o codice…"
          className="w-full py-2 text-sm outline-none"
        />
      </div>

      {categorie.map((cat) => {
        const prodotti = filtrati
          .filter((p) => p.categoria === cat)
          .sort(
            (a, b) =>
              a.base.localeCompare(b.base) || (a.stage ?? 0) - (b.stage ?? 0),
          );
        const canone = cat.includes("Canone");
        return (
          <div key={cat} className="space-y-2">
            <h3 className="flex items-center gap-1.5 pt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">
              {canone ? (
                <Repeat className="h-3.5 w-3.5" />
              ) : (
                <Package className="h-3.5 w-3.5" />
              )}
              {cat}
            </h3>
            <ul className="space-y-1.5">
              {prodotti.map((p) => (
                <li
                  key={p.codice}
                  className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-slate-900">
                        {p.nome}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
                        {p.codice}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                          canone
                            ? "bg-violet-100 text-violet-700"
                            : "bg-slate-100 text-slate-600",
                        )}
                      >
                        {canone ? "Canone/mese" : "Una tantum"}
                      </span>
                    </div>
                    {p.descrizione && (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                        {p.descrizione}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {vedePrezzi && p.prezzoNetto != null && (
                      <div className="text-right">
                        <div className="font-semibold text-slate-900">
                          {euro(p.prezzoNetto)}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {p.prezzoLordo != null
                            ? `${euro(p.prezzoLordo)} IVA incl.`
                            : "netto"}
                        </div>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        addRiga({
                          codice: p.codice,
                          nome: p.nome ?? p.codice,
                          ricorrenza: p.ricorrenza as Ricorrenza,
                          prezzoNetto: p.prezzoNetto,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      <Plus className="h-3 w-3" /> Aggiungi
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}

      {filtrati.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
          Nessun servizio trovato per “{q}”.
        </div>
      )}
    </section>
  );
}
