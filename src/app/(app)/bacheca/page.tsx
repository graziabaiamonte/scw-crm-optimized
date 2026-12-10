"use client";

// 🗂️ LA PAGINA BACHECA (09/12/2026, task A7 del piano «stile Jira»).
// Progetti, compiti e comunicazioni in tre colonne: Da fare · In corso ·
// Fatto. Tutto il lavoro sta in components/bacheca; qui c'è solo il legame
// tra i filtri e l'indirizzo, così una vista si manda a un collega col link
// e la Dashboard apre «le mie attività» con /bacheca?mie=1.
//
// I filtri vivono nella pagina e vanno nell'indirizzo poco dopo (300 ms):
// scrivendo nella casella di ricerca non si cambia indirizzo a ogni
// lettera. Se l'indirizzo cambia da fuori (indietro del browser, un link),
// i filtri si rileggono da lì.
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SquareKanban } from "lucide-react";
import { filtriDaUrl, urlDaFiltri, type FiltriBacheca } from "@/lib/bacheca";
import { Bacheca } from "@/components/bacheca/bacheca";
import { DaPassareInProduzione } from "@/components/bacheca/da-passare-in-produzione";

/** Quanto si aspetta prima di scrivere i filtri nell'indirizzo. */
const ATTESA_URL = 300;

// I parametri dell'indirizzo richiedono il contorno Suspense (Next 16).
export default function PaginaBacheca() {
  return (
    <Suspense fallback={null}>
      <BachecaConIndirizzo />
    </Suspense>
  );
}

function BachecaConIndirizzo() {
  const router = useRouter();
  const sp = useSearchParams();
  const daUrl = sp.toString();
  const [filtri, setFiltri] = useState<FiltriBacheca>(() => filtriDaUrl(sp));
  // Quando l'indirizzo cambia si guarda chi l'ha cambiato: se è quello che
  // ha appena scritto questa pagina non si tocca niente, altrimenti (indietro
  // del browser, un link) i filtri si rileggono da lì.
  const [urlPrima, setUrlPrima] = useState(daUrl);
  const [scritto, setScritto] = useState<string | null>(null);
  if (daUrl !== urlPrima) {
    setUrlPrima(daUrl);
    if (daUrl !== scritto) setFiltri(filtriDaUrl(sp));
  }

  useEffect(() => {
    const voluto = urlDaFiltri(filtri);
    if (voluto === daUrl) return;
    const t = window.setTimeout(() => {
      setScritto(voluto);
      router.replace(voluto ? `/bacheca?${voluto}` : "/bacheca", { scroll: false });
    }, ATTESA_URL);
    return () => window.clearTimeout(t);
  }, [filtri, daUrl, router]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold text-slate-900">
          <SquareKanban className="h-5 w-5 text-slate-400" /> Bacheca
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Progetti, compiti e comunicazioni: da fare, in corso, fatti. Trascina
          una card per cambiarle stato (dal telefono: il menu ⋯).
        </p>
      </div>
      <DaPassareInProduzione />
      <Bacheca
        filtri={filtri}
        onFiltri={(patch) => setFiltri((f) => ({ ...f, ...patch }))}
      />
    </div>
  );
}
