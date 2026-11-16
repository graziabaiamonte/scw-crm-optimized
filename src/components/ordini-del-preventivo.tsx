"use client";

// 📦 GLI ORDINI AI FORNITORI DI QUESTO PREVENTIVO (14/11/2026, richiesta
// dell'utente: «tracciare ordine - preventivo, e avere la somma degli ordini
// in aggravio sul totale del preventivo, così i costi sono sempre visibili»).
//
// Dentro il preventivo, solo per la Proprietà: gli ordini «FSW» legati, la
// loro somma e quanto resta del preventivo prima delle ore. Da qui si crea
// un ordine già legato a questo preventivo. Gli stessi importi entrano da
// soli fra i costi della commessa (vedi `allineaCostoOrdine`).
import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";
import { statoPreventivo, type PreventivoInviato } from "@/lib/archivio-preventivi-store";
import { totaliPreventivo } from "@/lib/preventivo-store";
import { useContatti } from "@/lib/contatti-store";
import {
  STATO_ORDINE_COLORE,
  STATO_ORDINE_LABEL,
  codiceOrdine,
  cosaOrdine,
  imponibileOrdine,
  numeroRate,
  ordineAttivo,
  useOrdini,
} from "@/lib/ordini-store";
import { cn } from "@/lib/utils";

const eur = (n: number) =>
  `${n.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

export function OrdiniDelPreventivo({ p }: { p: PreventivoInviato }) {
  const ordini = useOrdini();
  const contatti = useContatti();
  const legati = ordini.filter((o) => o.preventivoId === p.id).sort((a, b) => a.numero - b.numero);
  const attivi = legati.filter(ordineAttivo);
  const venduto = totaliPreventivo(p.righe, p.scontoPct ?? 0).imponibile;
  const ordinato = attivi.reduce((t, o) => t + imponibileOrdine(o), 0);
  const resta = venduto - ordinato;
  const pct = venduto > 0 ? Math.round((resta / venduto) * 100) : null;
  const accettato = statoPreventivo(p) === "accettato";
  const nome = (id?: string, riserva?: string) => {
    const a = contatti.find((c) => c.id === id);
    return (a ? a.azienda || a.nome : riserva) || "—";
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white text-xs">
      <div className="flex flex-wrap items-center gap-2 px-3 py-2 font-medium text-slate-700">
        <ClipboardList className="h-4 w-4 text-slate-400" />
        Ordini ai fornitori
        <span className="text-slate-500">
          · {attivi.length === 0 ? "nessuno" : `${eur(ordinato)} su ${eur(venduto)}`}
        </span>
        <Link
          href={`/ordini?nuovo=${p.id}`}
          className="ml-auto inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50"
        >
          <Plus className="h-3.5 w-3.5" /> Nuovo ordine per questo preventivo
        </Link>
      </div>
      {legati.length > 0 && (
        <div className="space-y-2 border-t border-slate-100 px-3 py-2">
          <ul className="space-y-1">
            {legati.map((o) => (
              <li key={o.id} className={cn("flex flex-wrap items-center gap-2", !ordineAttivo(o) && "opacity-50")}>
                <Link href={`/ordini?apri=${o.id}`} className="font-medium text-blue-700 hover:underline">
                  {codiceOrdine(o)}
                </Link>
                <span className="text-slate-600">{nome(o.fornitoreId, o.fornitoreNome)}</span>
                <span className="text-slate-500">{cosaOrdine(o) || "—"}</span>
                <span className="font-medium tabular-nums">
                  {eur(imponibileOrdine(o))}
                  {o.pagamento === "mensile" ? ` al mese × ${numeroRate(o)}` : o.pagamento === "rate" ? ` in ${numeroRate(o)} rate` : ""}
                </span>
                <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-medium", STATO_ORDINE_COLORE[o.stato])}>
                  {STATO_ORDINE_LABEL[o.stato]}
                </span>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg bg-slate-50 px-2 py-1.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-500">Preventivo (netto)</p>
              <p className="text-sm font-semibold tabular-nums text-slate-800">{eur(venduto)}</p>
            </div>
            <div className="rounded-lg bg-slate-50 px-2 py-1.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-500">Ordini ai fornitori</p>
              <p className="text-sm font-semibold tabular-nums text-amber-800">− {eur(ordinato)}</p>
            </div>
            <div className="rounded-lg bg-slate-50 px-2 py-1.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-500">
                {accettato ? "Resta, prima delle ore" : "Margine previsto"}
              </p>
              <p className={cn("text-sm font-semibold tabular-nums", resta < 0 ? "text-red-700" : "text-emerald-800")}>
                {eur(resta)}
                {pct != null ? ` (${pct}%)` : ""}
              </p>
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            {accettato
              ? "Gli ordini annullati non contano. Gli importi entrano da soli fra i costi della commessa e nei report economici; le ore lavorate si aggiungono nel margine della commessa."
              : "Preventivo non ancora accettato: gli ordini sono condizionati (nel PDF c'è la clausola) e i loro importi entrano fra i costi solo quando il cliente accetta. Se cambi le cifre del preventivo, il margine previsto si aggiorna."}
          </p>
        </div>
      )}
    </div>
  );
}
