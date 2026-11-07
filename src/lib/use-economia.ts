"use client";

// 💶 I NUMERI DELL'ECONOMIA, UNA VOLTA SOLA (25/10/2026): le voci da
// incassare e le ore (con acquisti e costi extra) calcolate come nel report
// Redditività, per chi le mostra altrove (la commessa, la Control Room).
import { useMovimenti } from "@/lib/movimenti-store";
import { useMemo } from "react";
import { useTeam } from "@/lib/team-store";
import { useContatti } from "@/lib/contatti-store";
import { useLavori } from "@/lib/lavori-store";
import { useArchivioPreventivi } from "@/lib/archivio-preventivi-store";
import { useTempiStep } from "@/lib/tempi-step-store";
import { useEventi } from "@/lib/eventi-store";
import { useCompiti } from "@/lib/compiti-store";
import { useServizi } from "@/lib/servizi-store";
import { useCostiOrari, useIncassi } from "@/lib/economia-store";
import { useModalitaPagamento } from "@/lib/modalita-pagamento-store";
import { useCosti } from "@/lib/costi-store";
import { conPagamento, costiEsterni, oreDiLavoro, vociDiRicavo } from "@/lib/redditivita";

export function useEconomiaCompleta() {
  const team = useTeam();
  const aziende = useContatti();
  const lavori = useLavori();
  const preventivi = useArchivioPreventivi();
  const tempi = useTempiStep();
  const eventi = useEventi();
  const compiti = useCompiti();
  const servizi = useServizi();
  const costiOrari = useCostiOrari();
  const incassi = useIncassi();
  const movimenti = useMovimenti();
  const modalita = useModalitaPagamento();
  const costi = useCosti();
  const tutteVoci = useMemo(
    () => vociDiRicavo({ preventivi, lavori, incassi, aziende, servizi, modalita, movimenti }),
    [preventivi, lavori, incassi, aziende, servizi, modalita, movimenti],
  );
  const tutteOre = useMemo(
    () => [
      ...conPagamento(oreDiLavoro({ lavori, tempi, eventi, compiti, aziende, costiOrari, team }), tutteVoci),
      ...costiEsterni({ preventivi, servizi, costi, aziende }),
    ],
    [lavori, tempi, eventi, compiti, aziende, costiOrari, team, tutteVoci, preventivi, servizi, costi],
  );
  return { tutteVoci, tutteOre, preventivi, lavori, servizi, tempi, aziende, movimenti, costi, team };
}
