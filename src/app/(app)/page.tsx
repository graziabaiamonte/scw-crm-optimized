"use client";

// OGGI — la dashboard del CRM. Per ora tiene i pannellini che servono
// davvero a tutti; i riquadri per ruolo (statistiche ed elenchi personali)
// si disegneranno qui sopra.
// I progetti dei preventivi accettati NON stanno più qui: hanno la loro
// sveglia ⏰ in alto, e gli impegni stanno nel calendario. Gli elenchi
// vecchi ("I miei lavori", "Task assegnati", "Assegna lavoro"…) sono stati
// tolti perché raccontavano il giro di prima.
import Link from "next/link";
import {
  Plus,
  Phone,
  CalendarClock,
  ListTodo,
  UserPlus,
  Check,
  AlarmClock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useChiSei } from "@/lib/team-store";
import {
  useContatti,
  toggleFatto,
  type TipoContatto,
} from "@/lib/contatti-store";
import { useLavori, progettoConcluso } from "@/lib/lavori-store";
import { WidgetDashboard } from "@/components/widget-dashboard";

// ---- helper date -----------------------------------------------------------
function endOfToday() {
  const d = new Date();
  d.setHours(23, 59, 59, 999);
  return d;
}
const isDue = (q?: string) => !q || new Date(q) <= endOfToday();
const fmt = (q: string) =>
  new Date(q).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

const TIPO_LABEL: Record<TipoContatto, string> = {
  lead: "Lead",
  chiamare: "Da chiamare",
  incontrare: "Da incontrare",
  da_fare: "Da fare",
};

export default function OggiPage() {
  const chiSei = useChiSei();
  const contatti = useContatti();
  const lavori = useLavori();

  const azioni = contatti
    .filter((c) => !c.fatto && c.tipo !== "lead" && isDue(c.quando))
    .sort((a, b) => (a.quando || "").localeCompare(b.quando || ""));
  const leads = contatti.filter((c) => c.tipo === "lead" && !c.fatto);
  const progettiAperti = lavori.filter(
    (l) => (l.sezioni?.length ?? 0) > 0 && !progettoConcluso(l),
  );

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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Contatti totali" value={contatti.length} icon={UserPlus} />
        <Stat label="Lead aperti" value={leads.length} icon={UserPlus} />
        <Stat
          label="Azioni di oggi"
          value={azioni.length}
          icon={CalendarClock}
        />
        <Stat
          label="Progetti aperti"
          value={progettiAperti.length}
          icon={AlarmClock}
          nota="li lavori dalla sveglia ⏰"
        />
      </div>

      {/* 🧩 I WIDGET PERSONALI (19/08/2026): i report che ognuno si aggancia
          dal menù Report, col nome e nella forma che preferisce. */}
      <WidgetDashboard />

      <Section title="Le mie azioni di oggi" count={azioni.length}>
        {azioni.length === 0 ? (
          <Empty>Tutto fatto! Nessuna chiamata o appuntamento in sospeso.</Empty>
        ) : (
          azioni.map((c) => {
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
          })
        )}
      </Section>

      <Section title="Lead da ricontattare" count={leads.length}>
        {leads.length === 0 ? (
          <Empty>Nessun lead in attesa.</Empty>
        ) : (
          leads.map((c) => (
            <CheckRow
              key={c.id}
              done={c.fatto}
              onToggle={() => toggleFatto(c.id)}
              title={c.azienda || c.nome}
              subtitle={
                <>
                  <UserPlus className="h-3 w-3" /> Lead
                  {c.settore && <> · {c.settore}</>}
                </>
              }
            />
          ))
        )}
      </Section>
    </div>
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
  subtitle,
  footer,
  right,
}: {
  done: boolean;
  onToggle: () => void;
  title: string;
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
            "truncate font-medium text-slate-900",
            done && "text-slate-400 line-through",
          )}
        >
          {title}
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

function Stat({
  label,
  value,
  icon: Icon,
  nota,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  nota?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <Icon className="h-5 w-5 text-slate-400" />
      <div className="mt-2 text-2xl font-semibold text-slate-900">{value}</div>
      <div className="text-xs text-slate-500">{label}</div>
      {nota && <div className="text-[10px] text-slate-400">{nota}</div>}
    </div>
  );
}
