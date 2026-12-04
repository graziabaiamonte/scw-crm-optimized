// I DUE CALENDARI SI GUARDANO A VICENDA (18/09/2026, richiesta dell'utente).
//
// Il CRM ha due agende: quella di PRODUZIONE (step dei progetti, consegne,
// appuntamenti personali, compiti, note) e quella di VENDITE (gli step coi
// contatti a freddo). Chi fa tutte e due le cose — Stefano, per dire, che
// sta nella Proprietà e fa anche il venditore — deve poter fissare un
// appuntamento sapendo se in quell'ora ha già un impegno nell'altra.
//
// Qui stanno le due letture «di traverso»: cosa c'è in produzione, letto
// dal calendario vendite; cosa c'è in vendite, letto dal calendario di
// produzione. SOLO PER GUARDARE: da un calendario non si tocca la roba
// dell'altro, e quello che si inserisce nasce sempre nel calendario da cui
// si è partiti. Ogni pagina decide da sé con una spunta se mostrarli, e la
// spunta resta ricordata sul browser.
import { useMemo, useSyncExternalStore } from "react";
import { useRole } from "@/components/role-context";
import { useChiSei } from "@/lib/team-store";
import { useGruppi, membriTotali } from "@/lib/gruppi-store";
import {
  puoVedereProgetto,
  stepProgrammati,
  durataStep,
  titoloProgetto,
  statoDi,
} from "@/lib/lavori-store";
import { useLavoriAttivi } from "@/lib/sospensioni";
import { useEventi } from "@/lib/eventi-store";
import { useCompiti } from "@/lib/compiti-store";
import { chiVedeStep, chiVedeCompito } from "@/lib/lo-vedono";
import { useNote } from "@/lib/note-store";
import { ARGOMENTO_LABELS } from "@/lib/argomenti";
import {
  useTutteInterazioni,
  TIPO_INTERAZIONE_LABELS,
  type Interazione,
} from "@/lib/interazioni-store";
import { useOpportunita } from "@/lib/opportunita-store";
import { usePersone } from "@/lib/persone-store";
import { useContatti } from "@/lib/contatti-store";

// ── la spunta che resta ─────────────────────────────────────────────────
/**
 * Un sì/no ricordato sul browser. Lo spazio locale è la sorgente: il
 * server lo disegna col valore di fabbrica, il browser con quello salvato
 * (è il modo che React prevede per leggere una cosa esterna, e non fa
 * scattare un secondo disegno a mano).
 */
const ascoltatoriSpunte = new Set<() => void>();
function leggiSpunta(chiave: string, fabbrica: boolean): boolean {
  try {
    const v = window.localStorage.getItem(chiave);
    if (v === "1") return true;
    if (v === "0") return false;
  } catch {
    // spazio locale non disponibile: vale il valore di fabbrica
  }
  return fabbrica;
}
export function useSpuntaRicordata(chiave: string, fabbrica = false) {
  const valore = useSyncExternalStore(
    (avvisa) => {
      ascoltatoriSpunte.add(avvisa);
      return () => ascoltatoriSpunte.delete(avvisa);
    },
    () => leggiSpunta(chiave, fabbrica),
    () => fabbrica,
  );
  const imposta = (v: boolean) => {
    try {
      window.localStorage.setItem(chiave, v ? "1" : "0");
    } catch {
      // niente: senza spazio locale la spunta non si può ricordare
    }
    ascoltatoriSpunte.forEach((a) => a());
  };
  return [valore, imposta] as const;
}

// ── la produzione, vista dal calendario vendite ─────────────────────────
export type TipoImpegnoProduzione = "step" | "task" | "personale" | "compito";

export type ImpegnoProduzione = {
  id: string;
  tipo: TipoImpegnoProduzione;
  data: Date;
  /** vero = sta nella banda del giorno, non a un orario (consegne, compiti) */
  tuttoIlGiorno: boolean;
  durataMin?: number;
  titolo: string;
  sottotitolo?: string;
  /** chi ce l'ha in carico: serve al filtro «solo i miei» */
  proprietari: string[];
  fatto?: boolean;
  /** dove aprirlo nel calendario di produzione */
  href: string;
};

export const TIPO_IMPEGNO_LABELS: Record<TipoImpegnoProduzione, string> = {
  step: "Step di progetto",
  task: "Consegna",
  personale: "Personale",
  compito: "Compito",
};

const inizioGiorno = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
const due = (n: number) => String(n).padStart(2, "0");
/** «YYYY-MM-DD» in ora locale: la chiave che i calendari usano per il giorno */
export const giornoLocale = (d: Date) =>
  `${d.getFullYear()}-${due(d.getMonth() + 1)}-${due(d.getDate())}`;

/** Chi ha in carico una cosa: gli assegnati, o chi l'ha creata se nessuno. */
function inCaricoA(assegnati: (string | undefined)[], creatoDaId?: string) {
  const chi = assegnati.filter((x): x is string => !!x);
  if (chi.length > 0) return chi;
  return creatoDaId ? [creatoDaId] : [];
}

/**
 * Gli impegni del calendario di PRODUZIONE, con la stessa regola di
 * visibilità della Sveglia e del calendario stesso: la Proprietà vede tutto,
 * gli altri i progetti che li riguardano. Appuntamenti, compiti e note si
 * vedono tutti, come in produzione: a filtrare per persona ci pensa chi
 * li mostra, col campo `proprietari`.
 */
export function useImpegniProduzione(): ImpegnoProduzione[] {
  const { role } = useRole();
  const chiSei = useChiSei();
  const gruppi = useGruppi();
  // senza i progetti sospesi (04/12/2026)
  const lavori = useLavoriAttivi();
  const eventi = useEventi();
  const compiti = useCompiti();
  const note = useNote();

  return useMemo(() => {
    const vedeTutto = role === "admin" || role === "responsabile";
    const vede = (l: Parameters<typeof puoVedereProgetto>[0]) =>
      vedeTutto ||
      puoVedereProgetto(l, chiSei, (id) => membriTotali(gruppi, id));
    const out: ImpegnoProduzione[] = [];

    eventi.forEach((e) => {
      out.push({
        id: "e-" + e.id,
        tipo: "personale",
        data: new Date(e.quando),
        tuttoIlGiorno: false,
        titolo: e.titolo,
        sottotitolo: e.collegatoNome
          ? `${ARGOMENTO_LABELS[e.collegatoTipo ?? "azienda"]}: ${e.collegatoNome}`
          : e.contattoNome
            ? `Con ${e.contattoNome}`
            : undefined,
        proprietari: inCaricoA(e.personaIds ?? [], e.creatoDaId),
        fatto: e.fatto,
        href: `/calendario?apri=e-${e.id}`,
      });
    });

    stepProgrammati(lavori).forEach(({ lavoro: l, step: s }) => {
      // chi è stato aggiunto allo step lo vede anche senza il progetto
      if (!vede(l) && !(chiSei && (s.ancheA ?? []).includes(chiSei.id))) return;
      out.push({
        id: `s-${l.id}-${s.id}`,
        tipo: "step",
        data: new Date(s.quando!),
        tuttoIlGiorno: false,
        durataMin: durataStep(s),
        titolo: s.testo,
        sottotitolo: titoloProgetto(l),
        proprietari: inCaricoA(chiVedeStep(l, s), l.creatoDaId),
        fatto: s.fatto,
        href: `/calendario?apri=s-${l.id}-${s.id}`,
      });
    });

    lavori.forEach((l) => {
      if (!l.scadenza || !vede(l)) return;
      const coinvolti = l.gruppoId
        ? membriTotali(gruppi, l.gruppoId)
        : (l.assegnatiA ?? []);
      out.push({
        id: "l-" + l.id,
        tipo: "task",
        data: inizioGiorno(new Date(l.scadenza)),
        tuttoIlGiorno: true,
        titolo: `🏁 ${l.cliente ? `${l.cliente} · ` : ""}${l.titolo}`,
        sottotitolo: "Consegna del progetto",
        proprietari: inCaricoA(coinvolti, l.creatoDaId),
        fatto: statoDi(l) === "completato",
        href: `/calendario?apri=l-${l.id}`,
      });
    });

    compiti.forEach((c) => {
      out.push({
        id: "cp-" + c.id,
        tipo: "compito",
        data: inizioGiorno(new Date(c.entroData)),
        tuttoIlGiorno: true,
        titolo: c.titolo,
        sottotitolo: `Entro il giorno${c.assegnatoNome ? ` · ${c.assegnatoNome}` : ""}`,
        proprietari: inCaricoA(chiVedeCompito(c), c.creatoDaId),
        fatto: c.fatto,
        href: `/calendario?apri=cp-${c.id}`,
      });
    });

    note.forEach((n) => {
      out.push({
        id: "n-" + n.id,
        tipo: "personale",
        data: new Date(n.quando || n.createdAt),
        tuttoIlGiorno: false,
        titolo: n.testo,
        sottotitolo: `Nota da ${n.daNome} per ${n.aNome}`,
        proprietari: [n.aId, ...(n.daId ? [n.daId] : [])],
        fatto: n.letta,
        href: `/calendario?apri=n-${n.id}`,
      });
    });

    return out;
  }, [role, chiSei, gruppi, lavori, eventi, compiti, note]);
}

// ── le vendite, viste dal calendario di produzione ──────────────────────
export type ImpegnoVendita = {
  id: string;
  step: Interazione;
  data: Date;
  durataMin?: number;
  /** con chi: la persona, o l'azienda */
  titolo: string;
  /** che step è, su che area, due parole */
  sottotitolo?: string;
  proprietari: string[];
  fatto: boolean;
  creatoDaNome?: string;
  /** dove aprirlo nel calendario vendite */
  href: string;
};

/**
 * Gli step del calendario VENDITE. Il venditore vede i suoi, come nella
 * pagina Vendite; direzione e Proprietà li vedono tutti. Gli step senza
 * autore (dati vecchi) si vedono sempre.
 */
export function useImpegniVendite(): ImpegnoVendita[] {
  const { role } = useRole();
  const chiSei = useChiSei();
  const tutte = useTutteInterazioni();
  const opps = useOpportunita();
  const persone = usePersone();
  const aziende = useContatti();

  return useMemo(() => {
    const vedeTutto = role === "admin" || role === "responsabile";
    const nomePersona = (id?: string) =>
      id ? (persone.find((p) => p.id === id)?.nome ?? "") : "";
    const nomeAzienda = (id?: string) => {
      if (!id) return "";
      const a = aziende.find((x) => x.id === id);
      return a ? a.azienda || a.nome : "";
    };
    const areaDi = (id?: string) =>
      id ? opps.find((o) => o.id === id)?.areaNome : undefined;

    return tutte
      .filter((i) => !!i.data)
      .filter(
        (i) => vedeTutto || !i.creatoDaId || i.creatoDaId === chiSei?.id,
      )
      .map<ImpegnoVendita>((i) => {
        const persona = nomePersona(i.personaId);
        const azienda = nomeAzienda(i.aziendaId);
        const area = areaDi(i.opportunitaId);
        return {
          id: "v-" + i.id,
          step: i,
          data: new Date(i.data),
          durataMin: i.durataMin,
          titolo: `${TIPO_INTERAZIONE_LABELS[i.tipo]}: ${persona || azienda || "—"}`,
          sottotitolo:
            [
              persona && azienda ? azienda : undefined,
              area,
              i.testo,
            ]
              .filter(Boolean)
              .join(" · ") || undefined,
          proprietari: i.creatoDaId ? [i.creatoDaId] : [],
          fatto: i.fatto,
          creatoDaNome: i.creatoDaNome,
          href: `/vendite?step=${i.id}`,
        };
      });
  }, [role, chiSei, tutte, opps, persone, aziende]);
}
