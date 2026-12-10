"use client";

// Scheda azienda raggiunta per indirizzo diretto (link vecchi, notifiche):
// mostra la stessa scheda che si apre dall'elenco Aziende.
// Se ci si arriva da un'altra pagina (es. dal preventivo che stai preparando)
// il link porta un `?ritorno=…`: il pulsante in alto riporta lì.
//
// LA SCHEDA CLIENTE «TUTTO IN UNO» (09/12/2026, task B2 del piano «stile
// Jira»): l'indirizzo è lo stesso, ma sopra l'anagrafica ci sono le schede
// (Panoramica, Attività, Progetti… e Dati, che è la scheda di prima).
// Tutto sta in components/scheda-cliente.
import { Suspense } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useContatti } from "@/lib/contatti-store";
import { useContestoAttivo } from "@/lib/contesto-store";
import { SchedaCliente } from "@/components/scheda-cliente/scheda-cliente";

// I parametri dell'indirizzo (?ritorno=…) richiedono il contorno Suspense.
export default function ProfiloContattoPage() {
  return (
    <Suspense fallback={null}>
      <Profilo />
    </Suspense>
  );
}

function Profilo() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const contatti = useContatti();
  const c = contatti.find((x) => x.id === id);

  // Le RELAZIONI di destra si riferiscono a questa azienda.
  useContestoAttivo(
    c ? { tipo: "azienda", id: c.id, titolo: c.azienda || c.nome } : null,
  );

  // Solo indirizzi interni: niente rimandi fuori dal CRM.
  const ritorno = params.get("ritorno");
  const tornaA = ritorno && ritorno.startsWith("/") ? ritorno : "/aziende";
  const etichetta = !ritorno
    ? "Aziende"
    : ritorno.startsWith("/preventivi")
      ? "Torna al preventivo"
      : "Indietro";

  return (
    <div className="space-y-5">
      <Link
        href={tornaA}
        className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" /> {etichetta}
      </Link>
      {c ? (
        // anche la X della scheda riporta da dove sei arrivato
        <SchedaCliente
          contatto={c}
          tutte={contatti}
          onChiudi={() => router.push(tornaA)}
        />
      ) : (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-12 text-center text-sm text-slate-400">
          Azienda non trovata.
        </div>
      )}
    </div>
  );
}
