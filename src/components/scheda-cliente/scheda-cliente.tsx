"use client";

// 🗂️ LA SCHEDA CLIENTE «TUTTO IN UNO» (09/12/2026, task B2 del piano «stile
// Jira», mock 4 della pagina grafica). Aprendo un'azienda si trova tutto in
// un posto, diviso in schede come le cartelle di un raccoglitore:
//   Panoramica · Attività · Progetti · Preventivi e contratti ·
//   Panoramica · Anagrafica · Attività · Progetti · Preventivi e contratti ·
//   Piani e report · Comunicazioni · Documenti
// L'INDIRIZZO NON CAMBIA (/vendita/<id>): i link di notifiche e ricerca
// funzionano come prima. La scheda scelta sta in `?scheda=`, l'interruttore
// «Includi le società del gruppo» in `?gruppo=1`; `?ritorno=` resta com'era.
//
//  · ANAGRAFICA è la scheda azienda di sempre (`SchedaAzienda`), invariata.
//    (10/12/2026, richiesta dell'utente) Prima si chiamava «Dati», stava in
//    fondo e fornitori, partner e prospect si aprivano lì. Ora si parte
//    SEMPRE dalla Panoramica, per tutte le aziende, e l'anagrafica è la
//    seconda linguetta. I vecchi link `?scheda=dati` aprono l'Anagrafica.
//  · Le schede non attive NON si montano (niente display:none): così non
//    si calcola tutto insieme, e la Bacheca gira solo se la si guarda.
//  · I numeri accanto ai nomi vengono da `useCollegatiCliente`, la stessa
//    raccolta del pannello Relazioni: devono essere uguali.
//  · Chi non ha la sezione Aziende (gli operativi di partenza) arriva qui
//    dalle notifiche e vede solo Panoramica, Attività e Progetti (task B8,
//    vedi `schedaClienteCompleta` in roles.ts).
import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Lock } from "lucide-react";
import {
  figlieDi,
  madreDi,
  relazioneDi,
  type Contatto,
} from "@/lib/contatti-store";
import {
  contaAttivitaAperte,
  progettiAperti,
  useCollegatiCliente,
} from "@/lib/collegati-cliente";
import { useProgettoSospeso } from "@/lib/sospensioni";
import { useNumeri } from "@/lib/progressivi-store";
import { schedaClienteCompleta, vedeEconomia } from "@/lib/roles";
import { useRole } from "@/components/role-context";
import { useSezioniPermesse } from "@/components/sezioni-permesse";
import { BadgeNumero } from "@/components/numero-progressivo";
import { BadgeTipo } from "@/components/tipo-relazione";
import { SchedaAzienda } from "@/components/scheda-azienda";
import { Panoramica } from "@/components/scheda-cliente/panoramica";
import { AttivitaCliente } from "@/components/scheda-cliente/attivita";
import { ProgettiCliente } from "@/components/scheda-cliente/progetti";
import { PreventiviContratti } from "@/components/scheda-cliente/preventivi-contratti";
import { PianiReport } from "@/components/scheda-cliente/piani-report";
import { ComunicazioniCliente } from "@/components/scheda-cliente/comunicazioni";
import { DocumentiCliente } from "@/components/scheda-cliente/documenti";
import { cn } from "@/lib/utils";

export type ChiaveScheda =
  | "panoramica"
  | "anagrafica"
  | "attivita"
  | "progetti"
  | "preventivi"
  | "piani"
  | "comunicazioni"
  | "documenti";

const SCHEDE: { key: ChiaveScheda; label: string }[] = [
  { key: "panoramica", label: "Panoramica" },
  { key: "anagrafica", label: "Anagrafica" },
  { key: "attivita", label: "Attività" },
  { key: "progetti", label: "Progetti" },
  { key: "preventivi", label: "Preventivi e contratti" },
  { key: "piani", label: "Piani e report" },
  { key: "comunicazioni", label: "Comunicazioni" },
  { key: "documenti", label: "Documenti" },
];

/** La prima linguetta, per tutte le aziende (10/12/2026). */
const INIZIALE: ChiaveScheda = "panoramica";

/** Le schede di lavoro: quelle che vede anche chi non ha la sezione
 *  Aziende (task B8). Niente anagrafica, preventivi né documenti. */
const SOLO_LAVORO: ChiaveScheda[] = ["panoramica", "attivita", "progetti"];

export function SchedaCliente({
  contatto,
  tutte,
  onChiudi,
}: {
  contatto: Contatto;
  tutte: Contatto[];
  onChiudi: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { role } = useRole();
  const { permesse } = useSezioniPermesse();
  const completa = schedaClienteCompleta(permesse);
  const vedeSoldi = vedeEconomia(role);

  // l'interruttore del gruppo c'è solo se l'azienda ha una madre o delle sedi
  const haGruppo = useMemo(
    () => !!madreDi(tutte, contatto) || figlieDi(tutte, contatto.id).length > 0,
    [tutte, contatto],
  );
  // (10/12/2026) L'interruttore risponde SUBITO: prima seguiva solo
  // l'indirizzo, che cambia dopo `router.replace`, e nel frattempo React
  // rimetteva la casella com'era (con la pagina lenta sembrava che il clic
  // non prendesse; l'hanno trovato i test con Playwright, B-V). Ora vale
  // lo stato locale, che si riallinea quando l'indirizzo cambia da fuori.
  const gruppoDaUrl = params.get("gruppo") === "1";
  const [gruppoVoluto, setGruppoVoluto] = useState(gruppoDaUrl);
  const [gruppoUrlPrima, setGruppoUrlPrima] = useState(gruppoDaUrl);
  if (gruppoDaUrl !== gruppoUrlPrima) {
    setGruppoUrlPrima(gruppoDaUrl);
    setGruppoVoluto(gruppoDaUrl);
  }
  const conGruppo = haGruppo && gruppoVoluto;

  const collegati = useCollegatiCliente(contatto.id, conGruppo);
  const sospeso = useProgettoSospeso();
  // l'elenco delle aziende per la Bacheca: stabile finché non cambia
  const ids = useMemo(() => [...collegati.ids], [collegati.ids]);

  const conteggi = useMemo<Partial<Record<ChiaveScheda, number>>>(() => {
    const adesso = new Date();
    return {
      attivita: contaAttivitaAperte(collegati, sospeso, adesso),
      progetti: progettiAperti(collegati.progetti, sospeso, adesso).length,
      preventivi: collegati.preventivi.length + collegati.contratti.length,
      piani: collegati.piani.length + collegati.reportMensili.length,
      comunicazioni: collegati.comunicazioni.length,
      documenti: collegati.documenti.length,
    };
  }, [collegati, sospeso]);

  const disponibili = completa
    ? SCHEDE
    : SCHEDE.filter((s) => SOLO_LAVORO.includes(s.key));
  // i vecchi link (preferiti, notifiche) dicono ancora «dati»
  const chiesta = params.get("scheda");
  const richiesta = chiesta === "dati" ? "anagrafica" : chiesta;
  const scheda: ChiaveScheda =
    disponibili.find((s) => s.key === richiesta)?.key ?? INIZIALE;

  // cambia un parametro dell'indirizzo lasciando gli altri (es. ?ritorno=)
  const imposta = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams(params.toString());
    Object.entries(patch).forEach(([k, v]) => (v == null ? q.delete(k) : q.set(k, v)));
    const s = q.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  };
  const vaiA = (k: ChiaveScheda) => imposta({ scheda: k === INIZIALE ? null : k });

  const numeri = useNumeri("aziende", tutte);
  const madre = madreDi(tutte, contatto);
  const nome = contatto.azienda || contatto.nome;

  return (
    <div className="space-y-4">
      {/* in testa: nome, codice, tipo e l'interruttore del gruppo */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold text-slate-900">
            <span className="min-w-0 break-words">{nome}</span>
            <BadgeNumero registro="aziende" n={numeri[contatto.id]} />
            <BadgeTipo tipo={relazioneDi(contatto)} />
          </h1>
          {madre && (
            <p className="text-sm text-slate-500">
              Fa parte del gruppo di {madre.azienda || madre.nome}
            </p>
          )}
        </div>
        {haGruppo && (
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={conGruppo}
              onChange={(e) => {
                setGruppoVoluto(e.target.checked);
                imposta({ gruppo: e.target.checked ? "1" : null });
              }}
              className="h-4 w-4 rounded border-slate-300"
            />
            Includi le società del gruppo
            {conGruppo && (
              <span className="rounded-full bg-slate-100 px-1.5 text-xs text-slate-500">
                {collegati.ids.size} aziende
              </span>
            )}
          </label>
        )}
      </div>

      {/* le linguette */}
      <nav
        aria-label="Schede del cliente"
        className="-mx-1 flex gap-1 overflow-x-auto border-b border-slate-200 px-1"
      >
        {disponibili.map((s) => {
          const n = conteggi[s.key];
          const attiva = s.key === scheda;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => vaiA(s.key)}
              aria-current={attiva ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium",
                attiva
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800",
              )}
            >
              {s.label}
              {n != null && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[11px] font-semibold",
                    n > 0 ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-400",
                  )}
                >
                  {n}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {!completa && (
        <p className="flex items-center gap-2 text-xs text-slate-500">
          <Lock className="h-3.5 w-3.5" /> L&apos;anagrafica, i preventivi e i
          documenti sono per chi ha la sezione Aziende.
        </p>
      )}

      {/* solo la scheda attiva si monta */}
      {scheda === "panoramica" && (
        <Panoramica collegati={collegati} vedeSoldi={vedeSoldi} onScheda={vaiA} />
      )}
      {scheda === "attivita" && <AttivitaCliente ids={ids} />}
      {scheda === "progetti" && <ProgettiCliente progetti={collegati.progetti} />}
      {scheda === "preventivi" && (
        <PreventiviContratti
          preventivi={collegati.preventivi}
          contratti={collegati.contratti}
          vedeSoldi={vedeSoldi}
        />
      )}
      {scheda === "piani" && (
        <PianiReport
          azienda={contatto}
          piani={collegati.piani}
          reportMensili={collegati.reportMensili}
        />
      )}
      {scheda === "comunicazioni" && (
        <ComunicazioniCliente comunicazioni={collegati.comunicazioni} />
      )}
      {scheda === "documenti" && (
        <DocumentiCliente azienda={contatto} documenti={collegati.documenti} />
      )}
      {scheda === "anagrafica" && (
        <SchedaAzienda contatto={contatto} tutte={tutte} onChiudi={onChiudi} />
      )}
    </div>
  );
}
