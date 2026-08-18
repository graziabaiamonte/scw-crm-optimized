"use client";

// SEI IN ATTESA — l'account esiste ma l'admin non l'ha ancora approvato
// (o l'ha sospeso). Da qui non si entra: si può solo uscire e riprovare
// più tardi.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Hourglass } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function PaginaInAttesa() {
  const router = useRouter();
  const [stato, setStato] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase
      .rpc("mio_profilo")
      .then(({ data }: { data: { stato?: string }[] | null }) => {
        const s = data?.[0]?.stato ?? null;
        setStato(s);
        // se nel frattempo l'admin ha approvato, dentro
        if (s === "attivo") router.replace("/");
      });
  }, [router]);

  const esci = async () => {
    await createClient().auth.signOut();
    router.replace("/login");
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-sm space-y-3 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <Hourglass className="mx-auto h-8 w-8 text-amber-500" />
        <h1 className="text-lg font-semibold text-slate-900">
          {stato === "sospeso"
            ? "Accesso sospeso"
            : "Account in attesa di approvazione"}
        </h1>
        <p className="text-sm text-slate-600">
          {stato === "sospeso"
            ? "Il tuo accesso è stato sospeso dall'amministratore. Se pensi sia un errore, parlagli."
            : "L'amministratore deve assegnarti ruolo e gruppo: appena lo fa, entri. Riapri questa pagina più tardi."}
        </p>
        <button
          type="button"
          onClick={esci}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Esci
        </button>
      </div>
    </main>
  );
}
