"use client";

// 🗂️ LA BACHECA (09/12/2026, task A5 del piano «stile Jira»). Tre colonne
// — Da fare · In corso · Fatto — con i progetti, i compiti e le
// comunicazioni che questa persona può già vedere altrove. Le regole stanno
// tutte in lib/bacheca.ts (in che colonna va una card, chi la vede, cosa
// succede spostandola): qui ci sono solo lo schermo e i gesti.
//
// La usano la pagina /bacheca e la scheda del cliente (scheda «Attività»,
// task B4) con il cliente fissato e la vista compatta.
//
// PRESTAZIONI: la Proprietà vede ~550 progetti aperti più compiti e
// comunicazioni. Le card si calcolano una volta quando cambia un archivio
// (`useMemo`), i filtri sopra quelle; il testo del filtro passa da
// `useDeferredValue`, così scrivere resta fluido anche mentre la bacheca
// si ridisegna.
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  COLONNE,
  cambiaSegnale,
  cardVisibili,
  corsiaDi,
  filtraCard,
  memoMembri,
  spostamento,
  type CardBacheca,
  type ColonnaBacheca,
  type EsitoSpostamento,
  type FiltriBacheca,
} from "@/lib/bacheca";
import { useLavoriAttivi } from "@/lib/sospensioni";
import { useCompiti } from "@/lib/compiti-store";
import { useTickets } from "@/lib/tickets-store";
import { useGruppi } from "@/lib/gruppi-store";
import { useChiSei, useTeam } from "@/lib/team-store";
import { useRole } from "@/components/role-context";
import { apriProgettoNellaSveglia } from "@/components/progetti-alert";
import { type AzioniCard } from "@/components/bacheca/card-bacheca";
import { ColonnaDellaBacheca } from "@/components/bacheca/colonna-bacheca";
import { CorsieDellaBacheca } from "@/components/bacheca/corsie-bacheca";
import { FiltriDellaBacheca } from "@/components/bacheca/filtri-bacheca";
import { EsitoDelloSpostamento } from "@/components/bacheca/esito-spostamento";

/** Dove porta il clic su una card. */
export function hrefCard(c: CardBacheca): string | null {
  if (c.tipo === "compito") return `/calendario?apri=cp-${c.id}`;
  if (c.tipo === "comunicazione") return `/assistenza?apri=${c.id}`;
  return null; // il progetto si apre nella Sveglia, che non ha indirizzo
}

export function Bacheca({
  filtri,
  onFiltri,
  bloccaCliente,
  compatta,
}: {
  filtri: FiltriBacheca;
  onFiltri: (patch: Partial<FiltriBacheca>) => void;
  /** nella scheda di un cliente: solo le sue card, filtro nascosto. Un
   *  elenco quando la scheda include le società del gruppo (task B4). */
  bloccaCliente?: string | string[];
  /** meno spazio attorno (dentro un'altra pagina) */
  compatta?: boolean;
}) {
  const router = useRouter();
  const lavori = useLavoriAttivi(); // senza i sospesi, come la sveglia
  const compiti = useCompiti();
  const tickets = useTickets();
  const gruppi = useGruppi();
  const team = useTeam();
  const io = useChiSei();
  const { role } = useRole();
  const vedeTutto = role === "admin" || role === "responsabile";

  const membriDi = useMemo(() => memoMembri(gruppi), [gruppi]);
  const tutte = useMemo(
    () =>
      cardVisibili({ lavori, compiti, tickets, gruppi, io, vedeTutto, membriDi }),
    [lavori, compiti, tickets, gruppi, io, vedeTutto, membriDi],
  );

  // il testo arriva «in ritardo»: la casella risponde subito, la bacheca dopo
  const testo = useDeferredValue(filtri.testo);
  const persona = filtri.soloMiei ? (io?.id ?? "") : filtri.persona;
  const cliente = bloccaCliente ?? filtri.cliente;
  const viste = useMemo(
    () =>
      filtraCard(tutte, {
        soloMiei: false, // già risolto in `persona`
        persona,
        cliente,
        tipi: filtri.tipi,
        priorita: filtri.priorita,
        testo,
        tuttiIFatti: filtri.tuttiIFatti,
        corsie: false, // è un modo di guardare, non un filtro
      }),
    [tutte, testo, persona, cliente, filtri.tipi, filtri.priorita, filtri.tuttiIFatti],
  );
  const perColonna = useMemo(() => {
    const r: Record<ColonnaBacheca, CardBacheca[]> = { da_fare: [], in_corso: [], fatto: [] };
    viste.forEach((c) => r[c.colonna].push(c));
    return r;
  }, [viste]);

  // nomi per le iniziali e scelte dei filtri
  const nomi = useMemo(() => new Map(team.map((p) => [p.id, p.nome])), [team]);
  const persone = useMemo(
    () =>
      team
        .map((p) => ({ id: p.id, label: p.nome }))
        .sort((a, b) => a.label.localeCompare(b.label, "it")),
    [team],
  );
  const clienti = useMemo(() => {
    const m = new Map<string, string>();
    tutte.forEach((c) => {
      if (c.clienteId && !m.has(c.clienteId)) m.set(c.clienteId, corsiaDi(c).nome);
    });
    return [...m]
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label, "it"));
  }, [tutte]);

  // ── i gesti ───────────────────────────────────────────────────────────
  const [trascino, setTrascino] = useState("");
  const [inSospeso, setInSospeso] = useState<{
    esito: Exclude<EsitoSpostamento, { tipo: "ok" }>;
    card: CardBacheca;
  } | null>(null);

  const sposta = useCallback((card: CardBacheca, verso: ColonnaBacheca) => {
    const esito = spostamento(card, verso);
    if (esito.tipo === "ok") esito.azione();
    else setInSospeso({ esito, card });
  }, []);

  const apri = useCallback(
    (card: CardBacheca) => {
      const href = hrefCard(card);
      if (href) router.push(href);
      else apriProgettoNellaSveglia(card.id);
    },
    [router],
  );

  const azioni = useMemo<AzioniCard>(
    () => ({
      onTrascina: setTrascino,
      onFineTrascina: () => setTrascino(""),
      onSposta: sposta,
      onSegnale: (card, segnale) => cambiaSegnale(card.id, segnale),
      onApri: apri,
    }),
    [sposta, apri],
  );

  // la card lasciata in una colonna: si cerca tra quelle visibili
  const lascia = (verso: ColonnaBacheca) => {
    const card = viste.find((c) => c.chiave === trascino);
    setTrascino("");
    if (card) sposta(card, verso);
  };

  return (
    <div className={compatta ? "space-y-2" : "space-y-3"}>
      <FiltriDellaBacheca
        filtri={filtri}
        onFiltri={onFiltri}
        persone={persone}
        clienti={clienti}
        nascondiCliente={!!bloccaCliente}
      />

      {filtri.corsie ? (
        <CorsieDellaBacheca
          card={viste}
          azioni={azioni}
          trascino={trascino}
          onLascia={lascia}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {COLONNE.map((c) => (
            <ColonnaDellaBacheca
              key={c}
              colonna={c}
              card={perColonna[c]}
              nomi={nomi}
              azioni={azioni}
              trascino={trascino}
              onLascia={lascia}
              tuttiIFatti={filtri.tuttiIFatti}
              onTuttiIFatti={(tuttiIFatti) => onFiltri({ tuttiIFatti })}
            />
          ))}
        </div>
      )}

      {inSospeso && (
        <EsitoDelloSpostamento
          esito={inSospeso.esito}
          card={inSospeso.card}
          onChiudi={() => setInSospeso(null)}
        />
      )}
    </div>
  );
}
