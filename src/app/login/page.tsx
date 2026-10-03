"use client";

// LOGIN — l'ingresso vero del CRM (Supabase Auth).
// Fuori dalla cornice dell'app: niente menù, solo la porta.
import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { LogIn } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DUE_PASSAGGI_ATTIVI, PAGINA_VERIFICA } from "@/lib/due-passaggi";
import { segnaAttivita } from "@/lib/attivita";

// I messaggi di Supabase arrivano in inglese: qui si traducono quelli veri.
function traduci(messaggio: string): string {
  const m = messaggio.toLowerCase();
  if (m.includes("invalid login credentials"))
    return "Email o password sbagliate.";
  if (m.includes("email not confirmed"))
    return "Devi prima confermare la mail: controlla la posta (anche lo spam).";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Troppi tentativi: aspetta un minuto e riprova.";
  return "Non sono riuscito a farti entrare: " + messaggio;
}

export default function PaginaLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  // usciti da soli dopo 4 ore senza usare il CRM (03/10/2026): si dice
  const perInattivita = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get("uscita") === "inattivita",
    () => false,
  );

  const entra = async (e: React.FormEvent) => {
    e.preventDefault();
    setInCorso(true);
    setErrore(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setErrore(traduci(error.message));
      setInCorso(false);
      return;
    }
    // il profilo (ruolo, stato) lo legge la home: se non sei ancora stato
    // approvato ti manda lei alla pagina di attesa
    // si riparte da adesso: l'uscita per inattività non deve leggere
    // l'ultima attività di una sessione vecchia (03/10/2026)
    segnaAttivita();
    // con la verifica in due passaggi accesa (03/10/2026) si passa prima
    // dal codice dell'app
    router.push(DUE_PASSAGGI_ATTIVI ? PAGINA_VERIFICA : "/");
    router.refresh();
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <form
        onSubmit={entra}
        className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <LogIn className="h-5 w-5" /> CRM Scalaweb
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Entra col tuo account.
          </p>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Email
          </span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input"
            autoFocus
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Password
          </span>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="input"
          />
        </label>

        {perInattivita && !errore && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Sei uscito da solo dopo 4 ore senza usare il CRM. Il tuo lavoro è
            salvato: rientra quando vuoi.
          </p>
        )}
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
          {inCorso ? "Un attimo…" : "Entra"}
        </button>

        {/* Niente registrazione: il CRM è a gestione interna (19/08/2026).
            Gli accessi li crea l'amministratore da Utenti e Gruppi. */}
        <p className="text-center text-xs text-slate-500">
          Email e password te le dà l&apos;amministratore del CRM.
        </p>
        {/* per chi arriva da fuori (e per la verifica di Google Cloud):
            cos'è l'app, privacy e termini, senza bisogno di entrare */}
        <p className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
          <a className="hover:underline" href="/informazioni">
            Cos&apos;è il CRM Scalaweb
          </a>
          <a className="hover:underline" href="/privacy">
            Privacy
          </a>
          <a className="hover:underline" href="/termini">
            Termini
          </a>
        </p>
      </form>
    </main>
  );
}
