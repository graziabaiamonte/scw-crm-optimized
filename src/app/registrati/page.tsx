"use client";

// REGISTRAZIONE — il primo passo del giro deciso: ci si registra, l'admin
// approva assegnando ruolo e gruppo, e solo allora si entra davvero.
// Se l'admin aveva GIÀ scritto la tua mail sulla tua scheda del team,
// l'aggancio avviene da solo e non c'è niente da aspettare.
import { useState } from "react";
import Link from "next/link";
import { UserPlus, MailCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

function traduci(messaggio: string): string {
  const m = messaggio.toLowerCase();
  if (m.includes("already registered"))
    return "Questa mail ha già un account: prova a entrare dal login.";
  if (m.includes("password") && m.includes("6"))
    return "La password deve avere almeno 6 caratteri.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Troppi tentativi: aspetta un minuto e riprova.";
  return "Registrazione non riuscita: " + messaggio;
}

export default function PaginaRegistrati() {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inCorso, setInCorso] = useState(false);
  const [fatta, setFatta] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);

  const registra = async (e: React.FormEvent) => {
    e.preventDefault();
    setInCorso(true);
    setErrore(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { nome: nome.trim() } },
    });
    if (error) {
      setErrore(traduci(error.message));
      setInCorso(false);
      return;
    }
    setFatta(true);
  };

  if (fatta)
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-sm space-y-3 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <MailCheck className="mx-auto h-8 w-8 text-emerald-600" />
          <h1 className="text-lg font-semibold text-slate-900">
            Controlla la posta
          </h1>
          <p className="text-sm text-slate-600">
            Ti abbiamo mandato una mail a <strong>{email}</strong>: clicca il
            collegamento per confermare l&apos;indirizzo, poi torna al{" "}
            <Link href="/login" className="font-medium underline">
              login
            </Link>
            . Se non arriva, guarda nello spam.
          </p>
        </div>
      </main>
    );

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <form
        onSubmit={registra}
        className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <UserPlus className="h-5 w-5" /> Crea il tuo account
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Dopo la registrazione l&apos;amministratore ti assegna ruolo e
            gruppo, e da lì puoi entrare.
          </p>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Nome e cognome
          </span>
          <input
            required
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className="input"
            autoFocus
          />
        </label>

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
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-500">
            Password <span className="text-slate-400">(almeno 6 caratteri)</span>
          </span>
          <input
            type="password"
            required
            minLength={6}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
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
          {inCorso ? "Un attimo…" : "Registrati"}
        </button>

        <p className="text-center text-xs text-slate-500">
          Hai già un account?{" "}
          <Link href="/login" className="font-medium underline">
            Entra
          </Link>
        </p>
      </form>
    </main>
  );
}
