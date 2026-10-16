"use client";

// REIMPOSTA PASSWORD — ci arriva chi apre il link di reimpostazione di
// Supabase e, dal 16/10/2026 (S10), chi entra con la password PROVVISORIA
// data dalla Proprietà: prima di tutto il resto sceglie la sua. Le regole
// (almeno 12 caratteri, niente parole facili, niente password rubate) le
// controlla il server in /api/accessi/cambia-password; qui si avvisa
// subito per le più evidenti.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  CONSIGLIO_PASSWORD,
  MINIMO_PASSWORD,
  difettoPassword,
} from "@/lib/regole-password";

export default function PaginaReimposta() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [conferma, setConferma] = useState("");
  const [inCorso, setInCorso] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  // perché si è qui: password provvisoria della Proprietà, cambio per
  // tutti con le regole nuove (blocco 94), o link di reimpostazione
  const [motivo, setMotivo] = useState<"provvisoria" | "regole" | null>(null);
  const primoAccesso = motivo !== null;
  const [email, setEmail] = useState<string | undefined>();

  useEffect(() => {
    // dal link di Supabase la sessione arriva nell'indirizzo: la si legge
    // qui, così i cookie sono pronti quando si salva
    void createClient()
      .auth.getUser()
      .then(({ data }) => {
        const m = data.user?.app_metadata;
        setMotivo(
          m?.cambia_password === true
            ? "provvisoria"
            : typeof m?.cambia_password_dal === "string"
              ? "regole"
              : null,
        );
        setEmail(data.user?.email ?? undefined);
      });
  }, []);

  const salva = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== conferma) {
      setErrore("Le due password non coincidono.");
      return;
    }
    const difetto = difettoPassword(password, { email });
    if (difetto) {
      setErrore(difetto);
      return;
    }
    setInCorso(true);
    setErrore(null);
    try {
      const r = await fetch("/api/accessi/cambia-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const d = await r.json();
      if (!d.ok) {
        setErrore(d.errore ?? "Non sono riuscito a salvarla.");
        setInCorso(false);
        return;
      }
    } catch {
      setErrore("Il server non risponde: riprova tra un attimo.");
      setInCorso(false);
      return;
    }
    // la sessione si rinnova col segno spento, poi avanti (al codice
    // dell'app, se manca ancora)
    await createClient().auth.refreshSession().catch(() => null);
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
            <KeyRound className="h-5 w-5" />
            {primoAccesso ? "Scegli la tua password" : "Nuova password"}
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {motivo === "provvisoria"
              ? "Sei entrato con una password provvisoria: prima di continuare scegline una tua, che conosci solo tu."
              : motivo === "regole"
                ? "Per le nuove regole di sicurezza del CRM serve una password nuova: almeno 12 caratteri, che conosci solo tu. Si fa una volta sola."
                : "Scegli la password con cui entrerai nel CRM."}
          </p>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Nuova password{" "}
            <span className="text-slate-400">(almeno {MINIMO_PASSWORD} caratteri)</span>
          </span>
          <input
            type="password"
            required
            minLength={MINIMO_PASSWORD}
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
            minLength={MINIMO_PASSWORD}
            autoComplete="new-password"
            value={conferma}
            onChange={(e) => setConferma(e.target.value)}
            className="input"
          />
        </label>
        <p className="text-xs text-slate-400">{CONSIGLIO_PASSWORD}</p>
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
