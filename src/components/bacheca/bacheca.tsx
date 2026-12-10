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
  cardProgetto,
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
import { useTimerStep } from "@/lib/tempi-step-store";
import { progettiInCorso } from "@/lib/step-in-corso";
import { useRole } from "@/components/role-context";
import { type AzioniCard } from "@/components/bacheca/card-bacheca";
import { PopupProgetto } from "@/components/bacheca/popup-progetto";
import { PopupCompito } from "@/components/bacheca/popup-compito";
import { ColonnaDellaBacheca } from "@/components/bacheca/colonna-bacheca";
import { CorsieDellaBacheca } from "@/components/bacheca/corsie-bacheca";
import { RoadmapDellaBacheca } from "@/components/bacheca/roadmap-bacheca";
import { CalendarioDellaBacheca } from "@/components/bacheca/calendario-bacheca";
import { FiltriDellaBacheca } from "@/components/bacheca/filtri-bacheca";
import { EsitoDelloSpostamento } from "@/components/bacheca/esito-spostamento";

/** Dove porta il clic su una card fuori dalla Bacheca (la Panoramica della
 *  scheda cliente). Sulla Bacheca il compito si apre nel suo popup. */
export function hrefCard(c: CardBacheca): string | null {
  if (c.tipo === "compito") return `/calendario?apri=cp-${c.id}`;
  if (c.tipo === "comunicazione") return `/assistenza?apri=${c.id}`;
  return null; // il progetto si apre nel popup (la Bacheca) o nella Sveglia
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
  const timers = useTimerStep();
  const io = useChiSei();
  const { role } = useRole();
  const vedeTutto = role === "admin" || role === "responsabile";

  const membriDi = useMemo(() => memoMembri(gruppi), [gruppi]);
  // 📅 nel Calendario (10/12/2026) si sfogliano i mesi avanti: lì entrano
  // anche i compiti delle serie oltre l'orizzonte dei 30 giorni
  const senzaOrizzonte = filtri.calendario && !filtri.mesi;
  const tutte = useMemo(
    () =>
      cardVisibili({
        lavori,
        compiti,
        tickets,
        gruppi,
        io,
        vedeTutto,
        membriDi,
        senzaOrizzonte,
      }),
    [lavori, compiti, tickets, gruppi, io, vedeTutto, membriDi, senzaOrizzonte],
  );
  // ▶ CHI STA LAVORANDO ADESSO (10/12/2026, task F2): i timer accesi sugli
  // step riempiono `stepInCorso` delle card progetto. È un passaggio a
  // parte, dopo `cardVisibili`: accendere o spegnere un timer non rifà
  // tutte le card, e solo quelle dei progetti toccati diventano oggetti
  // nuovi (le altre restano le stesse e la card `memo` non si ridisegna).
  const conInCorso = useMemo(() => {
    const perProgetto = progettiInCorso(timers, team);
    if (perProgetto.size === 0) return tutte;
    return tutte.map((c) => {
      const chi = c.tipo === "progetto" ? perProgetto.get(c.id) : undefined;
      return chi ? { ...c, stepInCorso: chi } : c;
    });
  }, [tutte, timers, team]);

  // il testo arriva «in ritardo»: la casella risponde subito, la bacheca dopo
  const testo = useDeferredValue(filtri.testo);
  const persona = filtri.soloMiei ? (io?.id ?? "") : filtri.persona;
  const cliente = bloccaCliente ?? filtri.cliente;
  const viste = useMemo(
    () =>
      filtraCard(conInCorso, {
        soloMiei: false, // già risolto in `persona`
        persona,
        cliente,
        tipi: filtri.tipi,
        priorita: filtri.priorita,
        testo,
        // nel Calendario le cose passate già fatte restano nel loro giorno
        // (barrate): il limite delle due settimane vale per la colonna
        tuttiIFatti: filtri.tuttiIFatti || senzaOrizzonte,
        corsie: false, // è un modo di guardare, non un filtro
        mesi: false, // idem
        calendario: false, // idem
      }),
    [
      conInCorso,
      testo,
      persona,
      cliente,
      filtri.tipi,
      filtri.priorita,
      filtri.tuttiIFatti,
      senzaOrizzonte,
    ],
  );
  // (10/12/2026) Le colonne e le corsie mostrano 10 card alla volta e
  // ricordano quante ne hai aperte con «Mostra altre». Quando cambiano i
  // filtri si riparte da 10: questa impronta va nella `key` e le rimonta.
  const impronta = JSON.stringify([
    persona,
    cliente,
    filtri.tipi,
    filtri.priorita,
    testo,
    filtri.tuttiIFatti,
  ]);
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

  // 📋 IL POPUP DEL PROGETTO (10/12/2026, richiesta dell'utente): il clic su
  // una card progetto apre al centro sezioni e step (popup-progetto.tsx),
  // non più la Sveglia, che resta a un clic dal popup. Si tiene solo l'id:
  // progetto e card si rileggono a ogni disegno, così il popup è sempre
  // aggiornato (uno step spuntato da un collega si vede subito).
  const [progettoAperto, setProgettoAperto] = useState("");
  const lavoroAperto = progettoAperto
    ? lavori.find((l) => l.id === progettoAperto)
    : undefined;
  const cardAperta = lavoroAperto
    ? (conInCorso.find((c) => c.chiave === `progetto:${lavoroAperto.id}`) ??
      cardProgetto(lavoroAperto))
    : undefined;
  const chiudiProgetto = useCallback(() => setProgettoAperto(""), []);

  // 📋 IL POPUP DEL COMPITO (10/12/2026, richiesta dell'utente): il clic su
  // un compito non porta più alla pagina Calendario, ma lo apre qui sopra
  // (popup-compito.tsx). Anche qui si tiene solo l'id e il compito si
  // rilegge dall'archivio a ogni disegno.
  const [compitoAperto, setCompitoAperto] = useState("");
  const compitoVisto = compitoAperto
    ? compiti.find((c) => c.id === compitoAperto)
    : undefined;
  const chiudiCompito = useCallback(() => setCompitoAperto(""), []);

  const apri = useCallback(
    (card: CardBacheca) => {
      if (card.tipo === "compito") {
        setCompitoAperto(card.id);
        return;
      }
      const href = hrefCard(card);
      if (href) router.push(href);
      else setProgettoAperto(card.id);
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

  // la card lasciata in una colonna: si cerca tra quelle visibili (la
  // chiave arriva dal rilascio stesso; `trascino` è il ripiego)
  const lascia = (verso: ColonnaBacheca, chiave: string) => {
    const card = viste.find((c) => c.chiave === (chiave || trascino));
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

      {filtri.mesi ? (
        <RoadmapDellaBacheca key={impronta} card={viste} />
      ) : filtri.calendario ? (
        // niente `key={impronta}`: cambiando i filtri il mese che stai
        // guardando resta quello
        <CalendarioDellaBacheca
          card={viste}
          lavori={lavori}
          persona={persona}
          onApri={apri}
        />
      ) : filtri.corsie ? (
        <CorsieDellaBacheca
          key={impronta}
          card={viste}
          azioni={azioni}
          trascino={trascino}
          onLascia={lascia}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {COLONNE.map((c) => (
            <ColonnaDellaBacheca
              key={`${c}|${impronta}`}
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

      {lavoroAperto && cardAperta && (
        <PopupProgetto lavoro={lavoroAperto} card={cardAperta} onChiudi={chiudiProgetto} />
      )}

      {compitoVisto && <PopupCompito compito={compitoVisto} onChiudi={chiudiCompito} />}

      {inSospeso && (
        <EsitoDelloSpostamento
          esito={inSospeso.esito}
          card={inSospeso.card}
          onChiudi={() => setInSospeso(null)}
          onApriCompito={setCompitoAperto}
        />
      )}
    </div>
  );
}
