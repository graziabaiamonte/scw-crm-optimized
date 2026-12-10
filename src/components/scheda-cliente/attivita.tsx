"use client";

// ✅ LA SCHEDA «ATTIVITÀ» DEL CLIENTE (09/12/2026, task B4 del piano «stile
// Jira»). È la Bacheca della Fase A, la stessa della pagina /bacheca, con
// il cliente fissato (e il filtro cliente nascosto). Con «Includi le
// società del gruppo» acceso le riceve tutte (`bloccaCliente` = elenco).
// I filtri qui non vanno nell'indirizzo: la pagina ha già `?scheda=`, e per
// mandare una vista a un collega c'è /bacheca?cliente=<id>.
import { useState } from "react";
import Link from "next/link";
import { FILTRI_VUOTI, type FiltriBacheca } from "@/lib/bacheca";
import { Bacheca } from "@/components/bacheca/bacheca";

export function AttivitaCliente({ ids }: { ids: string[] }) {
  const [filtri, setFiltri] = useState<FiltriBacheca>(FILTRI_VUOTI);
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-500">
        Progetti, compiti e comunicazioni di questo cliente, come nella{" "}
        <Link
          href={`/bacheca?cliente=${ids[0] ?? ""}`}
          className="text-blue-700 hover:underline"
        >
          Bacheca
        </Link>
        . Trascina una card per cambiarle stato.
      </p>
      <Bacheca
        filtri={filtri}
        onFiltri={(patch) => setFiltri((f) => ({ ...f, ...patch }))}
        bloccaCliente={ids.length === 1 ? ids[0] : ids}
        compatta
      />
    </div>
  );
}
