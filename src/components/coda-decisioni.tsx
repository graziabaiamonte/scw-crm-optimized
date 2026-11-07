"use client";

// ✋ LA CODA DELLE DECISIONI (24/10/2026, fase 5 passo 2): in cima alle
// Scadenze, solo per la Proprietà, le domande a cui rispondere — e
// l'avviso nella campana quando ne arriva una nuova.
import { useEffect, useState } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useRole } from "@/components/role-context";
import { useArchivioPreventivi } from "@/lib/archivio-preventivi-store";
import {
  confermaRinnovoContratto,
  decisioniDaPrendere,
  rispondiSuVoce,
  type Decisione,
} from "@/lib/coda-decisioni";
import {
  segnaDisdetta,
  type SceltaDisdetta as SceltaDisdettaTipo,
} from "@/lib/scadenze-contratti";
import { SceltaDisdetta } from "@/components/scelta-disdetta";
import { addNotifica, addNotificaSeNuova } from "@/lib/notifiche-store";
import { elencoTeam, useChiSei, useTeam } from "@/lib/team-store";
import { useGruppi } from "@/lib/gruppi-store";
import { useSincronizzazione } from "@/lib/sincronizzazione";

const ETICHETTA: Record<Decisione["tipo"], string> = {
  contratto: "Contratto",
  voce: "Voce annuale",
  privacy: "Licenza privacy",
};

const proprieta = () =>
  elencoTeam()
    .filter((x) => x.ruolo === "admin")
    .map((x) => x.id);

export function CodaDecisioni() {
  const preventivi = useArchivioPreventivi();
  const chiSei = useChiSei();
  const team = useTeam();
  const gruppi = useGruppi();
  const [fatto, setFatto] = useState("");
  // «Sì, ha disdetto» sul contratto: prima si sceglie cosa resta dei lavori
  // (07/11/2026, come «Disdetta ricevuta» nel preventivo)
  const [disdetta, setDisdetta] = useState<Decisione | null>(null);
  const decisioni = decisioniDaPrendere(preventivi);
  if (decisioni.length === 0 && !fatto) return null;

  const confermaDisdetta = (d: Decisione, scelta: SceltaDisdettaTipo) => {
    const r = segnaDisdetta(d.p, team, gruppi, scelta);
    setDisdetta(null);
    setFatto(
      `✓ ${d.p.cliente}: disdetta segnata, il contratto finisce il ${d.data.toLocaleDateString("it-IT")} e non si rinnova${r.tolti > 0 ? ` · ${r.tolti} giri o lavori tolti dalla sveglia` : ""}${r.tenuti > 0 ? ` · ${r.tenuti} restano perché già cominciati: chiudeteli a mano` : ""}.`,
    );
  };

  const rispondi = (d: Decisione, esito: string) => {
    const chi = { id: chiSei?.id, nome: chiSei?.nome };
    if (d.tipo === "contratto") {
      if (esito === "confermato") confermaRinnovoContratto(d.p, d.perData, chi);
      else {
        setDisdetta(d);
        return;
      }
    } else if (d.riga?.id) {
      rispondiSuVoce(d.p.id, d.riga.id, {
        perData: d.perData,
        domanda: d.tipo === "privacy" ? "privacy" : "disdetta",
        esito,
        daNome: chi.nome,
      });
      // STRADA B (decisione dell'utente): il CRM avvisa, il preventivo di
      // rinnovo con la taglia nuova si fa a mano
      if (d.tipo === "privacy" && esito === "cambiati")
        addNotifica({
          tipo: "preventivo",
          testo: `🔒 ${d.p.cliente}: i dipendenti sono cambiati — serve un preventivo di rinnovo PrivacyLab con la taglia nuova (la licenza si rinnova il ${d.data.toLocaleDateString("it-IT")})`,
          daNome: chi.nome,
          perIds: proprieta(),
          href: `/preventivi?apri=${d.p.id}`,
        });
    }
    setFatto(
      `✓ ${d.p.cliente}: «${d.risposte.find((r) => r.esito === esito)?.testo}» — segnato.`,
    );
  };

  return (
    <section className="space-y-1.5">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-violet-700">
        ✋ Da decidere{" "}
        <span className="text-slate-400">· {decisioni.length}</span>
      </h2>
      {fatto && <p className="text-xs text-emerald-700">{fatto}</p>}
      {disdetta && (
        <SceltaDisdetta
          p={disdetta.p}
          fine={disdetta.data}
          onAnnulla={() => setDisdetta(null)}
          onConferma={(scelta) => confermaDisdetta(disdetta, scelta)}
        />
      )}
      <ul className="space-y-2">
        {decisioni.map((d) => (
          <li
            key={d.id}
            className="space-y-1.5 rounded-xl border border-violet-200 bg-violet-50/60 p-3 text-sm"
          >
            <p className="text-[11px] font-medium uppercase tracking-wide text-violet-700">
              {ETICHETTA[d.tipo]} ·{" "}
              {d.giorni === 0 ? "oggi" : `fra ${d.giorni} giorni`}
              <Link
                href={`/preventivi?apri=${d.p.id}`}
                className="ml-2 normal-case text-blue-700 hover:underline"
              >
                apri il preventivo
              </Link>
            </p>
            <p className="text-slate-800">{d.domanda}</p>
            <div className="flex flex-wrap gap-1.5">
              {d.risposte.map((r, i) => (
                <button
                  key={r.esito}
                  type="button"
                  onClick={() => rispondi(d, r.esito)}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-medium",
                    i === 0
                      ? "bg-emerald-700 text-white hover:bg-emerald-800"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                  )}
                >
                  {r.testo}
                </button>
              ))}
            </div>
            {d.tipo !== "privacy" && (
              <p className="text-[11px] text-slate-500">
                Senza risposta, il {d.data.toLocaleDateString("it-IT")} si
                rinnova lo stesso
                {d.tipo === "contratto"
                  ? " (segnato «rinnovato senza conferma»)"
                  : ""}
                .
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** L'avviso nella campana della Proprietà quando entra una decisione nuova
 *  (una volta sola per decisione: id fisso, niente doppioni fra browser). */
export function AvvisoDecisioni() {
  const preventivi = useArchivioPreventivi();
  const { role } = useRole();
  const fase = useSincronizzazione().fase;
  const pronto =
    process.env.NEXT_PUBLIC_AUTH_ATTIVA === "true" ? fase === "attiva" : true;
  useEffect(() => {
    if (!pronto || role !== "admin") return;
    const t = setTimeout(() => {
      for (const d of decisioniDaPrendere(preventivi)) {
        const chiave = `decisione:${d.id}`;
        addNotificaSeNuova(
          chiave,
          {
            tipo: "preventivo",
            testo: `✋ Da decidere: ${d.domanda}`,
            perIds: proprieta(),
            href: "/scadenze",
          },
          chiave,
        );
      }
    }, 6000);
    return () => clearTimeout(t);
  }, [preventivi, pronto, role]);
  return null;
}
