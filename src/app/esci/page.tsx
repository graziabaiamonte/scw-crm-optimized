"use client";

// USCITA DI SICUREZZA — /esci chiude qualsiasi sessione e porta al login.
// Serve quando ci si incastra: sessione vecchia, account sbagliato, o il
// login che rimanda alla home perché risulti già dentro.
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { setChiSei } from "@/lib/team-store";

export default function PaginaEsci() {
  const [fatto, setFatto] = useState(false);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        await createClient().auth.signOut();
      } catch {
        // anche se il server non risponde, i cookie locali vengono puliti
      }
      setChiSei(null);
      setFatto(true);
      window.location.replace("/login");
    }, 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <p className="text-sm text-slate-500">
        {fatto ? "Fuori. Ti porto al login…" : "Esco dalla sessione…"}
      </p>
    </main>
  );
}
