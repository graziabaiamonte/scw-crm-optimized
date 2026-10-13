"use client";

// ⚠️ «FORSE ESISTE GIÀ» (13/10/2026, il caso Canobbio): l'avviso giallo che
// compare sotto il nome mentre si crea un'azienda, se ce n'è già una che le
// somiglia (vedi aziende-simili.ts). Due strade: aprire (o usare) quella che
// c'è, oppure dire «è un'altra» e crearla lo stesso. Finché non si sceglie,
// il Salva non crea niente. Se cambia l'elenco delle simili (si è
// corretto il nome) la scelta si rifà.
import { useState } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { useRole } from "@/components/role-context";
import { ETICHETTA_TIPO } from "@/components/tipo-relazione";
import {
  RELAZIONE_LABELS,
  relazioneDi,
  zoneVisibili,
  type Contatto,
} from "@/lib/contatti-store";
import {
  useAziendeSimili,
  type AziendaSimile,
  type DatiNuovaAzienda,
} from "@/lib/aziende-simili";
import { avvisaCollegamenti } from "@/lib/avvisi-collegamenti";
import { chiSeiAdesso } from "@/lib/team-store";

/** Le simili, e se chi crea ha già detto «è un'altra». */
export function useControlloDoppioni(dati: DatiNuovaAzienda) {
  const simili = useAziendeSimili(dati);
  const chiave = simili.map((s) => s.azienda.id).join(",");
  const [confermataPer, setConfermataPer] = useState<string | null>(null);
  const confermata = simili.length === 0 || confermataPer === chiave;
  return {
    simili,
    /** vero = ci sono simili e nessuno ha ancora detto «è un'altra» */
    daControllare: !confermata,
    conferma: () => setConfermataPer(chiave),
    /** creata DOPO aver detto «è un'altra»: lo sa la Proprietà (13/10/2026) */
    avvisaSeCreata: (nomeCreato: string) => {
      if (simili.length === 0 || confermataPer !== chiave) return;
      const chi = chiSeiAdesso();
      avvisaCollegamenti({
        chiave: `crea-simile:${nomeCreato.trim().toLowerCase()}:${chiave}`,
        testo: `${chi?.nome ?? "Qualcuno"} ha creato «${nomeCreato.trim()}», che somiglia a: ${simili
          .map((s) => `«${s.azienda.azienda || s.azienda.nome}» (${s.perche})`)
          .join(", ")}. Ha confermato che è un'altra azienda: se è un doppione, unitele dalla scheda.`,
        href: `/vendita/${simili[0].azienda.id}`,
      });
    },
  };
}

export function AvvisoAziendeSimili({
  simili,
  daControllare,
  onConferma,
  onScegli,
  etichettaScegli = "Apri quella",
  insistito = false,
}: {
  simili: AziendaSimile[];
  daControllare: boolean;
  onConferma: () => void;
  /** cosa fare con quella che c'è già; senza, si apre la sua scheda */
  onScegli?: (a: Contatto) => void;
  etichettaScegli?: string;
  /** si è premuto Salva senza scegliere: l'avviso si fa notare */
  insistito?: boolean;
}) {
  const { role } = useRole();
  if (simili.length === 0) return null;
  const visibili = zoneVisibili(role);

  if (!daControllare)
    return (
      <p className="text-[11px] text-slate-500">
        ✓ Confermato: è un&apos;azienda diversa da «
        {simili.map((s) => s.azienda.azienda || s.azienda.nome).join("», «")}»
      </p>
    );

  return (
    <div
      className={
        "rounded-lg border p-2 text-xs " +
        (insistito
          ? "border-amber-500 bg-amber-100 text-amber-900"
          : "border-amber-300 bg-amber-50 text-amber-900")
      }
    >
      <p className="flex items-center gap-1.5 font-semibold">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        Forse esiste già:
      </p>
      <ul className="mt-1 space-y-1">
        {simili.map(({ azienda: a, perche }) => {
          const tipo = relazioneDi(a);
          // i Fornitori li vede solo chi ha la zona: agli altri non si
          // dice il nome, solo che c'è
          if (!visibili.includes(tipo))
            return (
              <li key={a.id} className="text-amber-800">
                un&apos;azienda simile tra i {RELAZIONE_LABELS[tipo]} ({perche}):
                chiedi alla Proprietà prima di crearla
              </li>
            );
          return (
            <li key={a.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <strong>{a.azienda || a.nome}</strong>
              <span className="text-amber-700">
                {ETICHETTA_TIPO[tipo]}
                {a.createdAt &&
                  `, creata il ${new Date(a.createdAt).toLocaleDateString("it-IT")}`}
                {" · "}
                {perche}
              </span>
              {onScegli ? (
                <button
                  type="button"
                  onClick={() => onScegli(a)}
                  className="rounded bg-amber-600 px-1.5 py-0.5 text-[11px] font-medium text-white hover:bg-amber-700"
                >
                  {etichettaScegli}
                </button>
              ) : (
                <Link
                  href={`/vendita/${a.id}`}
                  className="rounded bg-amber-600 px-1.5 py-0.5 text-[11px] font-medium text-white hover:bg-amber-700"
                >
                  {etichettaScegli}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={onConferma}
        className="mt-1.5 rounded border border-amber-400 bg-white px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
      >
        È un&apos;altra, crea comunque
      </button>
    </div>
  );
}
