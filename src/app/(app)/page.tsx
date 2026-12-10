"use client";

// DASHBOARD — la prima pagina del CRM (assetto del 19/08/2026, deciso
// dall'utente):
//   · IN ALTO due riquadri col SOLO TOTALE, come i vecchi quadrotti:
//     «La giornata di oggi» (le cose da fare oggi di chi è entrato) e
//     «Progetti aperti». Cliccando il riquadro si apre l'elenco dei
//     dettagli (stile sveglia ⏰) e ogni riga porta DENTRO la cosa;
//   · SOTTO, i widget dei Report che ognuno si aggancia.
import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ListTodo,
  AlarmClock,
  CalendarDays,
  CalendarRange,
  Cake,
  ChevronDown,
  ChevronRight,
  Sun,
  PhoneOutgoing,
  SquareKanban,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useChiSei } from "@/lib/team-store";
import { useRole } from "@/components/role-context";
import { useGruppi, membriTotali } from "@/lib/gruppi-store";
import {
  progettoConcluso,
  progettoChiuso,
  finestraAperta,
  puoVedereProgetto,
  stepDi,
  durataStep,
  oreMinuti,
  titoloProgetto,
  etichettaMese,
  type Lavoro,
} from "@/lib/lavori-store";
import { useLavoriAttivi } from "@/lib/sospensioni";
import { useEventi } from "@/lib/eventi-store";
import { useCompiti } from "@/lib/compiti-store";
import { useTickets } from "@/lib/tickets-store";
import {
  FILTRI_VUOTI,
  cardVisibili,
  filtraCard,
  scaduta,
} from "@/lib/bacheca";
import {
  usePersone,
  giorniAllaRicorrenza,
  giorniAlRisentire,
  TIPO_RICORRENZA_LABELS,
  type PersonaContatto,
} from "@/lib/persone-store";
import {
  useTutteInterazioni,
  ultimaInterazioneDi,
  TIPO_INTERAZIONE_LABELS,
} from "@/lib/interazioni-store";
import { fmtGiorno, testoGiorni } from "@/components/diario-contatto";
import { useApriProgetto } from "@/lib/apri-progetto";
import { WidgetDashboard } from "@/components/widget-dashboard";

// ---- helper date -----------------------------------------------------------
function inizioOggi() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
function endOfToday() {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
}
const eOggi = (iso?: string) => {
  if (!iso) return false;
  const d = new Date(iso);
  return d >= inizioOggi() && d <= endOfToday();
};
const isDue = (q?: string) => !q || new Date(q) <= endOfToday();
const fmtOra = (iso: string) =>
  new Date(iso).toLocaleTimeString("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
  });
const fmtData = (q?: string) =>
  q
    ? new Date(q).toLocaleDateString("it-IT", {
        day: "2-digit",
        month: "2-digit",
      })
    : "—";


// quanti giorni mancano (0 = oggi, negativo = in ritardo)
const giorniA = (iso?: string) => {
  if (!iso) return null;
  const s = new Date(iso);
  s.setHours(0, 0, 0, 0);
  return Math.round((s.getTime() - inizioOggi().getTime()) / 86400000);
};

// Una voce della giornata: cosa, quando, dove si entra cliccando.
type VoceGiornata = {
  id: string;
  ora?: string; // ISO: le voci con l'ora vengono prima, in ordine
  titolo: string;
  sotto: string;
  icona: React.ComponentType<{ className?: string }>;
  /** o un indirizzo… */
  href?: string;
  /** …o un'azione (aprire la sveglia sul progetto) */
  apri?: () => void;
  /** pastiglia al posto dell'ora (le scadenze: "entro oggi", "ritardo…") */
  pillola?: string;
  /** pastiglia rossa: è in ritardo */
  urgente?: boolean;
};

export default function DashboardPage() {
  const chiSei = useChiSei();
  // (10/12/2026) un progetto si apre nella scheda del cliente, non più nella sveglia
  const apriProgetto = useApriProgetto();
  const { role } = useRole();
  const gruppi = useGruppi();
  // senza i progetti sospesi (04/12/2026)
  const lavori = useLavoriAttivi();
  const eventi = useEventi();
  const compiti = useCompiti();
  const persone = usePersone();
  const interazioni = useTutteInterazioni();
  const tickets = useTickets();
  // quale riquadro è aperto sull'elenco dei dettagli
  const [aperto, setAperto] = useState<
    "" | "giornata" | "progetti" | "risentire"
  >("");

  const vedeTutto = role === "admin" || role === "responsabile";
  const commerciale = role === "venditore" || vedeTutto;

  // ── LE MIE ATTIVITÀ (09/12/2026, piano «stile Jira», task A9): le card
  // della Bacheca che riguardano chi è entrato, contate per colonna. Le
  // regole sono quelle della Bacheca (lib/bacheca.ts), non una copia: il
  // clic apre /bacheca?mie=1 e lì si ritrovano gli stessi numeri.
  const mieAttivita = useMemo(() => {
    if (!chiSei) return null;
    const mie = filtraCard(
      cardVisibili({ lavori, compiti, tickets, gruppi, io: chiSei, vedeTutto }),
      { ...FILTRI_VUOTI, persona: chiSei.id },
    );
    const oggi = new Date();
    return {
      daFare: mie.filter((c) => c.colonna === "da_fare").length,
      inCorso: mie.filter((c) => c.colonna === "in_corso").length,
      // ferme: ⛔ bloccate o ⏳ in attesa del cliente
      bloccate: mie.filter((c) => !!c.segnale).length,
      scadute: mie.filter((c) => scaduta(c, oggi)).length,
    };
  }, [lavori, compiti, tickets, gruppi, chiSei, vedeTutto]);

  // ── DA RISENTIRE (09/09/2026): i contatti a freddo con un «risentire
  // il» arrivato o passato. Riquadro suo, NON nella sveglia (che è dei
  // progetti): il venditore vede i suoi, direzione e capo tutti. ──────
  const mioContatto = (p: PersonaContatto) =>
    p.creatoDaId === chiSei?.id ||
    p.assegnatoA === chiSei?.id ||
    (p.assegnatiA ?? []).includes(chiSei?.id ?? "");
  const conPromemoria = commerciale
    ? persone
        .filter((p) => giorniAlRisentire(p) !== null)
        .filter((p) => vedeTutto || mioContatto(p))
        .sort((a, b) => (a.risentireIl ?? "").localeCompare(b.risentireIl ?? ""))
    : [];
  const daRisentire = conPromemoria.filter(
    (p) => (giorniAlRisentire(p) ?? 1) <= 0,
  );
  // …e quelli dei prossimi 7 giorni, per pianificare
  const prossimi = conPromemoria.filter((p) => {
    const g = giorniAlRisentire(p) ?? 0;
    return g > 0 && g <= 7;
  });

  // ── LA GIORNATA DI OGGI: solo cose di OGGI, di chi è entrato ──────────
  const voci: VoceGiornata[] = [];

  // gli STEP a calendario per oggi — e quelli IN RITARDO (programmati nei
  // giorni scorsi e mai spuntati: prima sparivano dalla vista, 20/08/2026)
  lavori.forEach((l) => {
    if ((l.sezioni?.length ?? 0) === 0) return;
    stepDi(l).forEach((s) => {
      if (s.fatto || !s.quando || !isDue(s.quando)) return;
      const mio =
        s.assegnatoA === chiSei?.id || (s.ancheA ?? []).includes(chiSei?.id ?? "");
      if (!mio && !vedeTutto) return;
      const gg = giorniA(s.quando) ?? 0;
      voci.push({
        id: "step-" + s.id,
        ora: gg === 0 ? s.quando : undefined,
        pillola: gg < 0 ? `ritardo ${-gg} gg` : undefined,
        urgente: gg < 0,
        titolo: s.testo,
        sotto:
          `${l.cliente ?? "—"} · ${oreMinuti(durataStep(s))}` +
          (vedeTutto && !mio && s.assegnatoNome ? ` · ${s.assegnatoNome}` : ""),
        icona: AlarmClock,
        apri: () => apriProgetto(l.id),
      });
    });
  });

  // (Le TAPPE DEI PIANI stavano qui: tolte il 28/08/2026 insieme al 15+5.
  // I piani non hanno più scadenze proprie, quindi non c'è niente da
  // ricordare in cima alla giornata.)

  // gli EVENTI di oggi a cui partecipo (il capo: tutti)
  eventi.forEach((e) => {
    if (e.fatto || !eOggi(e.quando)) return;
    const mio =
      e.creatoDaId === chiSei?.id ||
      (e.personaIds ?? []).includes(chiSei?.id ?? "");
    if (!mio && !vedeTutto) return;
    voci.push({
      id: "ev-" + e.id,
      ora: e.quando,
      titolo: e.titolo,
      sotto:
        [e.contattoNome, (e.personaNomi ?? []).join(", ")]
          .filter(Boolean)
          .join(" · ") || "Evento",
      icona: CalendarDays,
      href: "/calendario",
    });
  });

  // i COMPITI in scadenza oggi (o già scaduti e mai conclusi)
  compiti.forEach((c) => {
    if (c.fatto || !isDue(c.entroData)) return;
    const mio =
      c.assegnatoA === chiSei?.id || (c.ancheA ?? []).includes(chiSei?.id ?? "");
    if (!mio && !vedeTutto) return;
    voci.push({
      id: "comp-" + c.id,
      titolo: c.titolo,
      sotto:
        `entro ${fmtData(c.entroData)}` +
        (c.cliente ? ` · ${c.cliente}` : "") +
        (vedeTutto && !mio && c.assegnatoNome ? ` · ${c.assegnatoNome}` : ""),
      icona: ListTodo,
      href: "/calendario",
    });
  });

  // le RICORRENZE che cadono OGGI (compleanni…): l'augurio al momento
  // giusto, per i ruoli commerciali (la campana avvisa già 7 giorni prima)
  if (role === "venditore" || vedeTutto) {
    persone.forEach((p) => {
      if (giorniAllaRicorrenza(p) !== 0) return;
      voci.push({
        id: "ric-" + p.id,
        titolo: `${TIPO_RICORRENZA_LABELS[p.ricorrenzaTipo ?? "altro"]} di ${p.nome}`,
        sotto: p.aziendaNome
          ? `${p.aziendaNome} · un augurio tiene vivo il rapporto`
          : "Un augurio tiene vivo il rapporto",
        icona: Cake,
        href: `/contatti?apri=${p.id}`,
        pillola: "oggi 🎂",
      });
    });
  }

  // in cima i ritardi, poi le scadenze di oggi, poi le voci con l'ora
  // (in ordine), in fondo il resto
  const peso = (v: VoceGiornata) =>
    v.urgente ? 0 : v.pillola ? 1 : v.ora ? 2 : 3;
  voci.sort(
    (a, b) =>
      peso(a) - peso(b) ||
      (a.ora && b.ora
        ? a.ora.localeCompare(b.ora)
        : a.titolo.localeCompare(b.titolo)),
  );

  // le vecchie «azioni sui clienti» (da chiamare/incontrare/da fare) sono
  // state TOLTE il 20/08/2026: i promemoria si mettono a CALENDARIO, non
  // in anagrafica (parola dell'utente). I campi restano solo nel dato.
  const totaleGiornata = voci.length;

  // ── PROGETTI APERTI (gli stessi della sveglia) ─────────────────────────
  const progettiAperti = lavori
    .filter((l) => (l.sezioni?.length ?? 0) > 0)
    .filter((l) => !progettoChiuso(l))
    .filter((l) => finestraAperta(l))
    .filter(
      (l) =>
        vedeTutto ||
        puoVedereProgetto(l, chiSei, (id) => membriTotali(gruppi, id)),
    )
    .sort((a, b) => (a.scadenza ?? "").localeCompare(b.scadenza ?? ""));

  return (
    <div className="space-y-6">
      {/* Il pulsante «Nuovo contatto» è stato tolto (19/08/2026): i record
          si creano dalle loro anagrafiche, la Dashboard è solo la vetrina. */}
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
        <p className="text-sm text-slate-500">
          {chiSei ? `Ciao ${chiSei.nome}. ` : ""}
          Il riepilogo della giornata.
        </p>
      </div>

      {/* ── I DUE RIQUADRI: solo il totale; il click apre l'elenco ── */}
      <div
        className={cn(
          "grid gap-3 sm:grid-cols-2",
          mieAttivita
            ? commerciale
              ? "lg:grid-cols-4"
              : "lg:grid-cols-3"
            : commerciale && "lg:grid-cols-3",
        )}
      >
        <Riquadro
          label={vedeTutto ? "La giornata di oggi" : "La mia giornata"}
          value={totaleGiornata}
          icon={Sun}
          nota="step (anche in ritardo), eventi, compiti e ricorrenze"
          aperto={aperto === "giornata"}
          onToggle={() =>
            setAperto(aperto === "giornata" ? "" : "giornata")
          }
        />
        <Riquadro
          label="Progetti aperti"
          value={progettiAperti.length}
          icon={AlarmClock}
          nota="il click apre l'elenco, la riga apre il progetto"
          aperto={aperto === "progetti"}
          onToggle={() =>
            setAperto(aperto === "progetti" ? "" : "progetti")
          }
        />
        {mieAttivita && <RiquadroMieAttivita {...mieAttivita} />}
        {commerciale && (
          <Riquadro
            label="Da risentire"
            value={daRisentire.length}
            icon={PhoneOutgoing}
            nota={
              prossimi.length > 0
                ? `contatti da risentire oggi o in ritardo · ${prossimi.length} nei prossimi 7 giorni`
                : "contatti a freddo da risentire oggi o in ritardo"
            }
            aperto={aperto === "risentire"}
            onToggle={() =>
              setAperto(aperto === "risentire" ? "" : "risentire")
            }
          />
        )}
      </div>

      {/* ── DA RISENTIRE: la riga apre la scheda col diario ── */}
      {aperto === "risentire" && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {daRisentire.length === 0 && prossimi.length === 0 ? (
            <Empty>
              Nessuno da risentire: il «risentire il…» si decide scrivendo
              nel diario del contatto, o dal contatto al volo in alto.
            </Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {daRisentire.map((p) => (
                <RigaDaRisentire
                  key={p.id}
                  p={p}
                  ultima={ultimaInterazioneDi(interazioni, p.id)}
                />
              ))}
              {prossimi.length > 0 && (
                <li className="bg-slate-50 px-3 py-1 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                  Prossimi 7 giorni
                </li>
              )}
              {prossimi.map((p) => (
                <RigaDaRisentire
                  key={p.id}
                  p={p}
                  ultima={ultimaInterazioneDi(interazioni, p.id)}
                />
              ))}
            </ul>
          )}
          <Link
            href="/vendite"
            className="block border-t border-slate-100 px-3 py-1.5 text-center text-[11px] font-medium text-blue-700 hover:bg-slate-50"
          >
            Apri il calendario vendite →
          </Link>
        </div>
      )}

      {/* ── L'ELENCO DEI DETTAGLI: righe fitte come nella sveglia ⏰ ── */}
      {aperto === "giornata" && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {totaleGiornata === 0 ? (
            <Empty>
              Niente in programma per oggi: gli step si mettono in calendario
              dalla scheda del cliente (linguetta Progetti), gli appuntamenti dal Calendario.
            </Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {voci.map((v) => {
                const dentro = (
                  <>
                    <v.icona className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-800">
                      {v.titolo}
                      <span className="ml-1.5 font-normal text-slate-400">
                        · {v.sotto}
                      </span>
                    </span>
                    {(v.ora || v.pillola) && (
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
                          v.urgente
                            ? "bg-red-100 text-red-700"
                            : "bg-slate-100 text-slate-600",
                        )}
                      >
                        {v.ora ? fmtOra(v.ora) : v.pillola}
                      </span>
                    )}
                  </>
                );
                const classe =
                  "flex w-full items-center gap-2 px-3 py-1 text-left leading-tight hover:bg-slate-50";
                return (
                  <li key={v.id}>
                    {v.href ? (
                      <Link href={v.href} className={classe}>
                        {dentro}
                      </Link>
                    ) : (
                      <button type="button" onClick={v.apri} className={classe}>
                        {dentro}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {aperto === "progetti" && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {progettiAperti.length === 0 ? (
            <Empty>
              Nessun progetto aperto: nascono qui quando un preventivo viene
              accettato.
            </Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {progettiAperti.map((l) => (
                <RigaProgettoAperto key={l.id} l={l} />
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 🧩 SOTTO, I WIDGET: i report che ognuno si aggancia dal menù
          Report, col nome e nella forma che preferisce. */}
      <WidgetDashboard />
    </div>
  );
}

// Il riquadro-totale: come i vecchi quadrotti, ma si apre sull'elenco.
function Riquadro({
  label,
  value,
  icon: Icon,
  nota,
  aperto,
  onToggle,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  nota?: string;
  aperto: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(
        "rounded-xl border bg-white p-4 text-left transition-colors",
        aperto
          ? "border-slate-900"
          : "border-slate-200 hover:border-slate-300",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <Icon className="h-5 w-5 text-slate-400" />
        {aperto ? (
          <ChevronDown className="h-4 w-4 text-slate-500" />
        ) : (
          <ChevronRight className="h-4 w-4 text-slate-300" />
        )}
      </div>
      <div className="mt-2 text-2xl font-semibold text-slate-900">{value}</div>
      <div className="text-xs text-slate-500">{label}</div>
      {nota && <div className="text-[10px] text-slate-400">{nota}</div>}
    </button>
  );
}

// «LE MIE ATTIVITÀ» (09/12/2026, task A9): lo stesso aspetto del
// Riquadro qui sopra, ma con quattro numeri e un link invece dell'elenco
// a tendina: il clic apre la Bacheca filtrata su chi è entrato.
function RiquadroMieAttivita({
  daFare,
  inCorso,
  bloccate,
  scadute,
}: {
  daFare: number;
  inCorso: number;
  bloccate: number;
  scadute: number;
}) {
  const numero = (n: number, etichetta: string, colore: string, titolo?: string) => (
    <div title={titolo}>
      <div className={cn("text-2xl font-semibold tabular-nums", n > 0 ? colore : "text-slate-300")}>
        {n}
      </div>
      <div className="text-[11px] text-slate-500">{etichetta}</div>
    </div>
  );
  return (
    <Link
      href="/bacheca?mie=1"
      className="rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-slate-300"
    >
      <div className="flex items-start justify-between gap-2">
        <SquareKanban className="h-5 w-5 text-slate-400" />
        <span className="text-[11px] font-medium text-blue-700">Apri la Bacheca →</span>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1">
        {numero(daFare, "da fare", "text-slate-900")}
        {numero(inCorso, "in corso", "text-amber-700")}
        {numero(
          bloccate,
          bloccate === 1 ? "bloccata" : "bloccate",
          "text-red-700",
          "⛔ Bloccate o ⏳ in attesa del cliente",
        )}
        {numero(scadute, scadute === 1 ? "scaduta" : "scadute", "text-red-700")}
      </div>
      <div className="text-xs text-slate-500">Le mie attività</div>
      <div className="text-[10px] text-slate-400">
        progetti, compiti e comunicazioni su cui ci sei tu
      </div>
    </Link>
  );
}

// Una riga di progetto, fitta come nella sveglia: il click apre la
// sveglia ⏰ già posizionata su questo progetto.
function RigaProgettoAperto({ l }: { l: Lavoro }) {
  const apriProgetto = useApriProgetto();
  const step = stepDi(l);
  const fatti = step.filter((s) => s.fatto).length;
  return (
    <li>
      <button
        type="button"
        onClick={() => apriProgetto(l.id)}
        className="flex w-full items-center gap-2 px-3 py-1 text-left leading-tight hover:bg-slate-50"
      >
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-800">
          {l.cliente ? `${l.cliente} — ` : ""}
          {titoloProgetto(l)}
          {(l.assegnatiNomi?.length ?? 0) > 0 && (
            <span className="ml-1.5 font-normal text-slate-400">
              · {l.assegnatiNomi!.join(", ")}
            </span>
          )}
        </span>
        <span className="shrink-0 text-[11px] tabular-nums text-slate-400">
          {fatti}/{step.length}
        </span>
        <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-slate-500">
          {fmtData(l.scadenza)}
        </span>
      </button>
    </li>
  );
}

// Un contatto da risentire: nome, azienda, l'ultima cosa scritta nel
// diario e quanto manca. Il click apre la scheda col diario pronto.
function RigaDaRisentire({
  p,
  ultima,
}: {
  p: PersonaContatto;
  ultima?: { tipo: keyof typeof TIPO_INTERAZIONE_LABELS; testo?: string };
}) {
  const g = giorniAlRisentire(p) ?? 0;
  return (
    <li>
      <Link
        href={`/contatti?apri=${p.id}`}
        className="flex w-full items-center gap-2 px-3 py-1 text-left leading-tight hover:bg-slate-50"
      >
        <PhoneOutgoing className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-800">
          {p.nome}
          <span className="ml-1.5 font-normal text-slate-400">
            {p.aziendaNome ? `· ${p.aziendaNome} ` : ""}
            {ultima
              ? `· ${TIPO_INTERAZIONE_LABELS[ultima.tipo]}${ultima.testo ? `: ${ultima.testo}` : ""}`
              : ""}
            {p.telefono ? ` · ${p.telefono}` : ""}
          </span>
        </span>
        <span
          className={cn(
            "shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
            g < 0
              ? "bg-red-100 text-red-700"
              : g === 0
                ? "bg-amber-100 text-amber-800"
                : "bg-slate-100 text-slate-600",
          )}
        >
          {fmtGiorno(p.risentireIl)} · {testoGiorni(g)}
        </span>
      </Link>
    </li>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
      {children}
    </div>
  );
}
