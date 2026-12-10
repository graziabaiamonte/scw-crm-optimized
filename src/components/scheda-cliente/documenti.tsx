"use client";

// 📂 LA SCHEDA «DOCUMENTI» DEL CLIENTE (09/12/2026, task B5 del piano
// «stile Jira»). I documenti di SharePoint collegati alla scheda
// dell'azienda: gli stessi del pannello Relazioni, con le stesse righe
// (`RigaDocumento`) e lo stesso «Collega documento» (`CercaSharepoint`),
// che parte dalla cartella del cliente. Il file resta su SharePoint: nel
// CRM c'è solo il collegamento.
import { useState } from "react";
import { Plus } from "lucide-react";
import { addDocumento, type Documento } from "@/lib/documenti-store";
import type { Contatto } from "@/lib/contatti-store";
import { useChiSei } from "@/lib/team-store";
import type { Collegato } from "@/lib/collegati-cliente";
import { CercaSharepoint } from "@/components/cerca-sharepoint";
import { RigaDocumento } from "@/components/pannello-relazioni";
import { Vuoto } from "@/components/scheda-cliente/comune";

export function DocumentiCliente({
  azienda,
  documenti,
}: {
  azienda: Contatto;
  documenti: Collegato<Documento>[];
}) {
  const chiSei = useChiSei();
  const [collega, setCollega] = useState(false);
  const ordinati = [...documenti].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="space-y-3">
      {collega ? (
        <div className="rounded-xl border border-slate-200 bg-white p-3">
          <CercaSharepoint
            cartellaIniziale={(azienda.azienda || azienda.nome || "").trim() || undefined}
            onIncorpora={(d) => {
              // il documento è della scheda dell'azienda (non di una sede
              // del gruppo): come dal pannello Relazioni
              addDocumento({
                ...d,
                tipo: "azienda",
                contestoId: azienda.id,
                aggiuntoDaId: chiSei?.id,
                aggiuntoDaNome: chiSei?.nome,
              });
              setCollega(false);
            }}
            onAnnulla={() => setCollega(false)}
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setCollega(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Collega documento
        </button>
      )}
      {ordinati.length === 0 ? (
        !collega && <Vuoto>Nessun documento collegato a questo cliente.</Vuoto>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {ordinati.map((d) => (
            <RigaDocumento key={d.id} d={d} />
          ))}
        </ul>
      )}
    </div>
  );
}
