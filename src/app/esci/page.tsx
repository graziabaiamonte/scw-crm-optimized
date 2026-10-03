"use client";

// USCITA DI SICUREZZA — /esci chiude qualsiasi sessione e porta al login.
// Serve quando ci si incastra: sessione vecchia, account sbagliato, o il
// login che rimanda alla home perché risulti già dentro.
// Dal 03/10/2026 passa dall'uscita sicura: se si riesce a controllare che
// tutto sia sul database la copia nel browser si svuota, altrimenti resta
// (qui si esce comunque: è la porta di emergenza).
import { useEffect } from "react";
import { esciInSicurezza } from "@/lib/uscita-sicura";

export default function PaginaEsci() {
  useEffect(() => {
    const t = setTimeout(() => {
      void esciInSicurezza({ tieniCopia: true });
    }, 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <p className="text-sm text-slate-500">Esco dalla sessione…</p>
    </main>
  );
}
