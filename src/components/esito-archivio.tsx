"use client";

// 📂 L'ESITO DELL'ARCHIVIO al preventivo accettato. Di solito è una frase;
// quando su SharePoint non c'è la cartella del cliente ma ce ne sono di
// SIMILI (13/10/2026) compaiono le scelte: «È questa» collega quella e ci
// deposita scheda d'ordine e contratto, «Creane una nuova» copia il
// modello. Finché non si sceglie non nasce niente: niente cartelle doppie.
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import type { EsitoArchivio as Esito } from "@/lib/archivio-cliente";

export function EsitoArchivio({
  esito,
  onEsito,
}: {
  esito: Esito;
  onEsito: (e: Esito) => void;
}) {
  const [lavora, setLavora] = useState(false);
  const rifai = (scelta: { cartellaId?: string; nuova?: boolean }) => {
    if (!esito.rifai || lavora) return;
    setLavora(true);
    onEsito({ testo: "📂 Preparo la cartella del cliente su SharePoint…" });
    esito
      .rifai(scelta)
      .then(onEsito)
      .finally(() => setLavora(false));
  };

  if (!esito.simili?.length) return <>{esito.testo}</>;
  return (
    <span className="block space-y-1.5">
      <span className="block font-medium text-amber-800">{esito.testo}</span>
      <span className="flex flex-wrap items-center gap-1.5">
        {esito.simili.map((c) => (
          <span key={c.id} className="inline-flex items-center gap-1">
            <button
              type="button"
              disabled={lavora}
              onClick={() => rifai({ cartellaId: c.id })}
              className="rounded-md bg-amber-600 px-2 py-1 text-xs font-medium text-white hover:bg-amber-700 disabled:opacity-50"
            >
              È «{c.nome}»
            </button>
            {c.url && (
              <a
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                title="Apri la cartella su SharePoint per controllare"
                className="text-amber-700 hover:text-amber-900"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </span>
        ))}
        <button
          type="button"
          disabled={lavora}
          onClick={() => rifai({ nuova: true })}
          className="rounded-md border border-amber-400 bg-white px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50"
        >
          No, creane una nuova
        </button>
      </span>
    </span>
  );
}
