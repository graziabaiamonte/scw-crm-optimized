"use client";

// REIMPOSTA PASSWORD — la pagina dove atterra chi riceve la mail di reset
// (la manda l'admin dal pannello Accessi, o il "password dimenticata" di
// domani). Il collegamento nella mail fa entrare in una sessione speciale:
// qui si scrive la password nuova e si va al CRM.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function PaginaReimposta() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [conferma, setConferma] = useState("");
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  const salva = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== conferma) {
      setErrore("Le due password non coincidono.");
      return;
    }
    setInCorso(true);
    setErrore(null);
    const { error } = await createClient().auth.updateUser({ password });
    if (error) {
      setErrore(
        error.message.toLowerCase().includes("session")
          ? "Il collegamento è scaduto: fatti rimandare la mail di reset."
          : "Non sono riuscito a salvarla: " + error.message,
      );
      setInCorso(false);
      return;
    }
    router.push("/");
    router.refresh();
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <form
        onSubmit={salva}
        className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <KeyRound className="h-5 w-5" /> Nuova password
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Scegli la password con cui entrerai nel CRM.
          </p>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Nuova password{" "}
            <span className="text-slate-400">(almeno 6 caratteri)</span>
          </span>
          <input
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input"
            autoFocus
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Ripetila
          </span>
          <input
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={conferma}
            onChange={(e) => setConferma(e.target.value)}
            className="input"
          />
        </label>
        {errore && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {errore}
          </p>
        )}
        <button
          type="submit"
          disabled={inCorso}
          className="w-full rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {inCorso ? "Un attimo…" : "Salva ed entra"}
        </button>
      </form>
    </main>
  );
}
