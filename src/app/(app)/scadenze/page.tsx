"use client";

// 🗓️ LE SCADENZE (24/10/2026, fase 5 del checkup, passo 1): tutte in un
// posto, in ordine di data — fine dei contratti, rinnovi delle voci
// (licenze, hosting, dominio…) e consegne delle voci una tantum aperte.
// La Proprietà le vede tutte; gli operativi solo quelle TECNICHE (i
// prodotti con la spunta «Scadenza tecnica»), senza prezzi.
// Lo «Scadenziario» di Stefano (fisco, banca…) resta una pagina a parte.
import { useMemo, useState } from "react";
import Link from "next/link";
import { CalendarRange } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { useArchivioPreventivi } from "@/lib/archivio-preventivi-store";
import { useLavori } from "@/lib/lavori-store";
import { getServizioByCodice, useServizi } from "@/lib/servizi-store";
import { scadenzeDelleCommesse, type Scadenza, type TipoScadenza } from "@/lib/scadenze-unico";
import { CodaDecisioni } from "@/components/coda-decisioni";

const TIPI: Record<TipoScadenza, { nome: string; colore: string }> = {
  contratto: { nome: "Contratto", colore: "bg-violet-50 text-violet-700" },
  rinnovo: { nome: "Rinnovo", colore: "bg-blue-50 text-blue-700" },
  consegna: { nome: "Consegna", colore: "bg-slate-100 text-slate-600" },
};

const FASCE: { nome: string; dentro: (g: number) => boolean }[] = [
  { nome: "Già passate", dentro: (g) => g < 0 },
  { nome: "Entro 30 giorni", dentro: (g) => g >= 0 && g <= 30 },
  { nome: "Da 31 a 60 giorni", dentro: (g) => g > 30 && g <= 60 },
  { nome: "Da 61 a 120 giorni", dentro: (g) => g > 60 },
];

const quando = (s: Scadenza) =>
  s.giorni === 0
    ? "oggi"
    : s.giorni < 0
      ? `${-s.giorni} ${s.giorni === -1 ? "giorno" : "giorni"} fa`
      : `fra ${s.giorni} ${s.giorni === 1 ? "giorno" : "giorni"}`;

export default function PaginaScadenze() {
  const { role } = useRole();
  const proprieta = role === "admin";
  const preventivi = useArchivioPreventivi();
  const lavori = useLavori();
  useServizi(); // si aggiorna quando cambia il catalogo (spunta «tecnica»)
  const [tipo, setTipo] = useState<TipoScadenza | "tecniche" | "tutte">("tutte");

  const tutte = useMemo(
    () =>
      scadenzeDelleCommesse({ preventivi, lavori, servizioDi: getServizioByCodice }).filter(
        (s) => proprieta || s.tecnica,
      ),
    [preventivi, lavori, proprieta],
  );
  const viste = tutte.filter((s) =>
    tipo === "tutte" ? true : tipo === "tecniche" ? s.tecnica : s.tipo === tipo,
  );
  const scelte: { k: typeof tipo; nome: string }[] = proprieta
    ? [
        { k: "tutte", nome: "Tutte" },
        { k: "contratto", nome: "Contratti" },
        { k: "rinnovo", nome: "Rinnovi" },
        { k: "consegna", nome: "Consegne" },
        { k: "tecniche", nome: "Solo tecniche" },
      ]
    : [];

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold text-slate-900">
          <CalendarRange className="h-5 w-5 text-slate-400" /> Scadenze
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {proprieta
            ? "Fine dei contratti, rinnovi delle voci (licenze, hosting, dominio…) e consegne aperte: dai preventivi accettati, fino a 120 giorni avanti."
            : "Le scadenze tecniche dei clienti (hosting, dominio, email, licenze, PrivacyLab…): così ci si ricorda di rinnovare in tempo."}
        </p>
      </div>

      {/* ✋ le domande a cui rispondere (solo la Proprietà) */}
      {proprieta && <CodaDecisioni />}

      {scelte.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {scelte.map((x) => (
            <button
              key={x.k}
              type="button"
              onClick={() => setTipo(x.k)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium",
                tipo === x.k
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
              )}
            >
              {x.nome}
            </button>
          ))}
        </div>
      )}

      {viste.length === 0 && (
        <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
          Nessuna scadenza nei prossimi 120 giorni.
        </p>
      )}

      {FASCE.map((f) => {
        const qui = viste.filter((s) => f.dentro(s.giorni));
        if (qui.length === 0) return null;
        return (
          <section key={f.nome} className="space-y-1.5">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {f.nome} <span className="text-slate-400">· {qui.length}</span>
            </h2>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {qui.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2 text-sm">
                  <span className="w-24 shrink-0 tabular-nums text-slate-700">
                    {s.data.toLocaleDateString("it-IT")}
                    <span
                      className={cn(
                        "block text-[11px]",
                        s.giorni < 0 ? "text-red-600" : s.giorni <= 30 ? "text-amber-700" : "text-slate-400",
                      )}
                    >
                      {quando(s)}
                    </span>
                  </span>
                  <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", TIPI[s.tipo].colore)}>
                    {TIPI[s.tipo].nome}
                  </span>
                  <span className="min-w-40 flex-1">
                    <span className="font-medium text-slate-800">{s.cliente}</span>
                    <span className="text-slate-500"> · {s.titolo}</span>
                    <span className="block text-xs text-slate-400">{s.nota}</span>
                  </span>
                  {s.tecnica && proprieta && (
                    <span className="text-[11px] text-slate-400" title="La vedono anche gli operativi">
                      🔧 tecnica
                    </span>
                  )}
                  <Link
                    href={`/preventivi?apri=${s.preventivoId}`}
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    apri
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
