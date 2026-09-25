// LE PAGINE LEGALI PUBBLICHE (25/09/2026): informativa privacy e termini
// di servizio. Stanno fuori dal CRM — niente menu, niente login — perché
// Google Cloud (schermata di consenso OAuth) vuole due indirizzi che
// chiunque possa aprire. Le porte sono aperte in `proxy.ts`.
import Link from "next/link";
import type { ReactNode } from "react";
import { DATI_AZIENDA } from "@/lib/dati-azienda";

/** Data dell'ultima revisione dei due testi: cambiarla quando si toccano. */
export const REVISIONE_LEGALE = "25 settembre 2026";

export function PaginaLegale({
  titolo,
  children,
}: {
  titolo: string;
  children: ReactNode;
}) {
  const d = DATI_AZIENDA;
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 sm:py-14">
      <article className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white px-5 py-8 shadow-sm sm:px-10 sm:py-10">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
          CRM Scalaweb
        </p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900 sm:text-3xl">
          {titolo}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Ultimo aggiornamento: {REVISIONE_LEGALE}
        </p>
        <div className="legale mt-8 space-y-6 text-[15px] leading-relaxed text-slate-700">
          {children}
        </div>
        <footer className="mt-10 border-t border-slate-200 pt-5 text-xs text-slate-500">
          <p>
            {d.ragioneSociale} · P.IVA {d.partitaIva} · {d.sede} ·{" "}
            <a className="underline" href={`mailto:${d.email}`}>
              {d.email}
            </a>
          </p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            <Link className="underline" href="/informazioni">
              Cos&apos;è il CRM
            </Link>
            <Link className="underline" href="/privacy">
              Informativa privacy
            </Link>
            <Link className="underline" href="/termini">
              Termini di servizio
            </Link>
          </p>
        </footer>
      </article>
    </main>
  );
}

/** Un capitolo numerato del testo. */
export function Capitolo({
  n,
  titolo,
  children,
}: {
  n: number;
  titolo: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold text-slate-900">
        {n}. {titolo}
      </h2>
      {children}
    </section>
  );
}

/** Elenco puntato dei capitoli. */
export function Elenco({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5">{children}</ul>;
}
