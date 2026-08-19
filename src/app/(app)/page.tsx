"use client";

// DASHBOARD — la prima pagina del CRM (rifatta il 19/08/2026 su richiesta):
//   · I TUOI WIDGET: i report agganciati da ognuno, nel formato che vuole;
//   · LA MIA GIORNATA: cosa c'è da fare OGGI per chi è entrato — step
//     programmati a calendario, compiti in scadenza, eventi, azioni sui
//     clienti — ogni riga si clicca e porta DENTRO la cosa;
//   · PROGETTI APERTI: cliccabili, il click apre la sveglia ⏰ già
//     posizionata sul progetto (…?progetto=ID).
// I quadrotti-statistica sono stati tolti: i numeri si fanno coi Report.
import Link from "next/link";
import {
  Plus,
  Phone,
  CalendarClock,
  ListTodo,
  Check,
  AlarmClock,
  CalendarDays,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useChiSei } from "@/lib/team-store";
import { useRole } from "@/components/role-context";
import { useGruppi, membriTotali } from "@/lib/gruppi-store";
import {
  useContatti,
  toggleFatto,
  type TipoContatto,
} from "@/lib/contatti-store";
import {
  useLavori,
  progettoConcluso,
  finestraAperta,
  puoVedereProgetto,
  stepDi,
  durataStep,
  oreMinuti,
  titoloProgetto,
  tappaCorrente,
  type Lavoro,
} from "@/lib/lavori-store";
import { useEventi } from "@/lib/eventi-store";
import { useCompiti } from "@/lib/compiti-store";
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
const fmt = (q: string) =>
  new Date(q).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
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

const TIPO_LABEL: Record<TipoContatto, string> = {
  lead: "Lead",
  chiamare: "Da chiamare",
  incontrare: "Da incontrare",
  da_fare: "Da fare",
};

// Una voce della giornata: cosa, quando, dove si va cliccando.
type VoceGiornata = {
  id: string;
  ora?: string; // ISO: le voci con l'ora vengono prima, in ordine
  titolo: string;
  sotto: string;
  href: string;
  icona: React.ComponentType<{ className?: string }>;
};

export default function DashboardPage() {
  const chiSei = useChiSei();
  const { role } = useRole();
  const gruppi = useGruppi();
  const contatti = useContatti();
  const lavori = useLavori();
  const eventi = useEventi();
  const compiti = useCompiti();

  const vedeTutto = role === "admin" || role === "responsabile";

  // ── LA MIA GIORNATA ────────────────────────────────────────────────────
  const voci: VoceGiornata[] = [];

  // 1) gli STEP programmati per oggi a calendario: il lavoro vero.
  //    I miei; il capo/direttore li vede tutti, col nome di chi li ha.
  lavori.forEach((l) => {
    if ((l.sezioni?.length ?? 0) === 0) return;
    stepDi(l).forEach((s) => {
      if (s.fatto || !eOggi(s.quando)) return;
      const mio = s.assegnatoA === chiSei?.id;
      if (!mio && !vedeTutto) return;
      voci.push({
        id: "step-" + s.id,
        ora: s.quando,
        titolo: s.testo,
        sotto:
          `${l.cliente ?? "—"} · ${oreMinuti(durataStep(s))}` +
          (vedeTutto && !mio && s.assegnatoNome ? ` · ${s.assegnatoNome}` : ""),
        href: `/?progetto=${l.id}`,
        icona: AlarmClock,
      });
    });
  });

  // 2) gli EVENTI di oggi a cui partecipo (il capo: tutti)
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
      href: "/calendario",
      icona: CalendarDays,
    });
  });

  // 3) i COMPITI in scadenza oggi (o già scaduti e mai conclusi)
  compiti.forEach((c) => {
    if (c.fatto || !isDue(c.entroData)) return;
    const mio = c.assegnatoA === chiSei?.id;
    if (!mio && !vedeTutto) return;
    voci.push({
      id: "comp-" + c.id,
      titolo: c.titolo,
      sotto:
        `entro ${fmtData(c.entroData)}` +
        (c.cliente ? ` · ${c.cliente}` : "") +
        (vedeTutto && !mio && c.assegnatoNome ? ` · ${c.assegnatoNome}` : ""),
      href: "/calendario",
      icona: ListTodo,
    });
  });

  // con l'ora prima (in ordine), poi le voci senza ora
  voci.sort((a, b) =>
    a.ora && b.ora
      ? a.ora.localeCompare(b.ora)
      : a.ora
        ? -1
        : b.ora
          ? 1
          : a.titolo.localeCompare(b.titolo),
  );

  // 4) le AZIONI sui clienti (chiamare/incontrare/da fare): righe con la
  //    spunta, il nome apre la scheda dell'azienda
  const azioni = contatti
    .filter((c) => !c.fatto && c.tipo !== "lead" && isDue(c.quando))
    .sort((a, b) => (a.quando || "").localeCompare(b.quando || ""));

  // ── PROGETTI APERTI (gli stessi della sveglia, qui cliccabili) ─────────
  const progettiAperti = lavori
    .filter((l) => (l.sezioni?.length ?? 0) > 0)
    .filter((l) => !progettoConcluso(l))
    .filter((l) => finestraAperta(l))
    .filter(
      (l) =>
        vedeTutto ||
        puoVedereProgetto(l, chiSei, (id) => membriTotali(gruppi, id)),
    )
    .sort((a, b) => (a.scadenza ?? "").localeCompare(b.scadenza ?? ""));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">
            {chiSei ? `Ciao ${chiSei.nome}. ` : ""}
            Il riepilogo della giornata.
          </p>
        </div>
        <Link
          href="/vendita"
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" />
          Nuovo contatto
        </Link>
      </div>

      {/* 🧩 I WIDGET PERSONALI: i report che ognuno si aggancia dal menù
          Report, col nome e nella forma che preferisce. */}
      <WidgetDashboard />

      {/* ── LA MIA GIORNATA: si clicca e si entra ── */}
      <Section
        title={vedeTutto ? "La giornata di oggi" : "La mia giornata"}
        count={voci.length + azioni.length}
      >
        {voci.length === 0 && azioni.length === 0 ? (
          <Empty>
            Niente in programma per oggi: gli step si mettono in calendario
            dalla sveglia ⏰, gli appuntamenti dal Calendario.
          </Empty>
        ) : (
          <>
            {voci.map((v) => (
              <Link
                key={v.id}
                href={v.href}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 hover:border-slate-300 hover:bg-slate-50"
              >
                <v.icona className="h-4 w-4 shrink-0 text-slate-400" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">
                    {v.titolo}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {v.sotto}
                  </span>
                </span>
                {v.ora && (
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600">
                    {fmtOra(v.ora)}
                  </span>
                )}
              </Link>
            ))}
            {azioni.map((c) => {
              const Icon =
                c.tipo === "chiamare"
                  ? Phone
                  : c.tipo === "incontrare"
                    ? CalendarClock
                    : ListTodo;
              return (
                <CheckRow
                  key={c.id}
                  done={c.fatto}
                  onToggle={() => toggleFatto(c.id)}
                  title={c.azienda || c.nome}
                  href={`/vendita/${c.id}`}
                  subtitle={
                    <>
                      <Icon className="h-3 w-3" /> {TIPO_LABEL[c.tipo]}
                      {c.quando && <> · {fmt(c.quando)}</>}
                      {c.indirizzo && <> · {c.indirizzo}</>}
                    </>
                  }
                  right={
                    c.telefono ? (
                      <a
                        href={`tel:${c.telefono}`}
                        className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
                        aria-label="Chiama"
                      >
                        <Phone className="h-4 w-4" />
                      </a>
                    ) : null
                  }
                />
              );
            })}
          </>
        )}
      </Section>

      {/* ── PROGETTI APERTI: il click apre la sveglia sul progetto ── */}
      <Section title="Progetti aperti" count={progettiAperti.length}>
        {progettiAperti.length === 0 ? (
          <Empty>
            Nessun progetto aperto: nascono qui quando un preventivo viene
            accettato.
          </Empty>
        ) : (
          progettiAperti.map((l) => <RigaProgettoAperto key={l.id} l={l} />)
        )}
      </Section>
    </div>
  );
}

// Una riga di progetto: cliente, titolo, avanzamento, prossima tappa.
// Il click apre la sveglia ⏰ già posizionata su questo progetto.
function RigaProgettoAperto({ l }: { l: Lavoro }) {
  const step = stepDi(l);
  const fatti = step.filter((s) => s.fatto).length;
  const tappa = tappaCorrente(l);
  return (
    <Link
      href={`/?progetto=${l.id}`}
      className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 hover:border-slate-300 hover:bg-slate-50"
    >
      <Users className="h-4 w-4 shrink-0 text-slate-400" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-slate-900">
          {l.cliente ? `${l.cliente} — ` : ""}
          {titoloProgetto(l)}
        </span>
        <span className="block truncate text-xs text-slate-500">
          {(l.assegnatiNomi?.length ?? 0) > 0
            ? l.assegnatiNomi!.join(", ")
            : "Senza assegnatario"}
          {tappa
            ? ` · ${tappa.nome} entro ${fmtData(tappa.quando)}`
            : l.scadenza
              ? ` · consegna ${fmtData(l.scadenza)}`
              : ""}
        </span>
      </span>
      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-600">
        {fatti}/{step.length}
      </span>
    </Link>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        {title}
        {count !== undefined && (
          <span className="rounded-full bg-slate-100 px-2 text-xs font-medium text-slate-500">
            {count}
          </span>
        )}
      </h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function CheckRow({
  done,
  onToggle,
  title,
  href,
  subtitle,
  footer,
  right,
}: {
  done: boolean;
  onToggle: () => void;
  title: string;
  /** il nome apre la scheda: le righe non sono più solo da leggere */
  href?: string;
  subtitle?: React.ReactNode;
  footer?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
      <button
        type="button"
        onClick={onToggle}
        aria-label="Segna come fatto"
        className={cn(
          "mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors",
          done
            ? "border-slate-900 bg-slate-900 text-white"
            : "border-slate-300 text-transparent",
        )}
      >
        <Check className="h-4 w-4" />
      </button>
      <div className="min-w-0 flex-1">
        <div
          className={cn(
            "truncate font-medium",
            done && "text-slate-400 line-through",
          )}
        >
          {href ? (
            <Link href={href} className="text-blue-700 hover:underline">
              {title}
            </Link>
          ) : (
            <span className="text-slate-900">{title}</span>
          )}
        </div>
        {subtitle && (
          <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-slate-500">
            {subtitle}
          </div>
        )}
        {footer}
      </div>
      {right}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
      {children}
    </div>
  );
}
