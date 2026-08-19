"use client";

// DASHBOARD — la prima pagina del CRM (assetto del 19/08/2026, deciso
// dall'utente):
//   · IN ALTO due riquadri col SOLO TOTALE, come i vecchi quadrotti:
//     «La giornata di oggi» (le cose da fare oggi di chi è entrato) e
//     «Progetti aperti». Cliccando il riquadro si apre l'elenco dei
//     dettagli (stile sveglia ⏰) e ogni riga porta DENTRO la cosa;
//   · SOTTO, i widget dei Report che ognuno si aggancia.
import { useState } from "react";
import Link from "next/link";
import {
  Phone,
  CalendarClock,
  ListTodo,
  Check,
  AlarmClock,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Sun,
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
import { apriProgettoNellaSveglia } from "@/components/progetti-alert";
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
};

export default function DashboardPage() {
  const chiSei = useChiSei();
  const { role } = useRole();
  const gruppi = useGruppi();
  const contatti = useContatti();
  const lavori = useLavori();
  const eventi = useEventi();
  const compiti = useCompiti();
  // quale riquadro è aperto sull'elenco dei dettagli
  const [aperto, setAperto] = useState<"" | "giornata" | "progetti">("");

  const vedeTutto = role === "admin" || role === "responsabile";

  // ── LA GIORNATA DI OGGI: solo cose di OGGI, di chi è entrato ──────────
  const voci: VoceGiornata[] = [];

  // gli STEP programmati per oggi a calendario (i miei; il capo tutti)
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
        icona: AlarmClock,
        apri: () => apriProgettoNellaSveglia(l.id),
      });
    });
  });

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
    const mio = c.assegnatoA === chiSei?.id;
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

  // le AZIONI sui clienti di oggi (chiamare/incontrare/da fare)
  const azioni = contatti
    .filter((c) => !c.fatto && c.tipo !== "lead" && isDue(c.quando))
    .sort((a, b) => (a.quando || "").localeCompare(b.quando || ""));

  const totaleGiornata = voci.length + azioni.length;

  // ── PROGETTI APERTI (gli stessi della sveglia) ─────────────────────────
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
      <div className="grid gap-3 sm:grid-cols-2">
        <Riquadro
          label={vedeTutto ? "La giornata di oggi" : "La mia giornata"}
          value={totaleGiornata}
          icon={Sun}
          nota="step, eventi, compiti e clienti di oggi"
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
      </div>

      {/* ── L'ELENCO DEI DETTAGLI (stile sveglia): compare sotto i riquadri ── */}
      {aperto === "giornata" && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          {totaleGiornata === 0 ? (
            <Empty>
              Niente in programma per oggi: gli step si mettono in calendario
              dalla sveglia ⏰, gli appuntamenti dal Calendario.
            </Empty>
          ) : (
            <>
              {voci.map((v) => {
                const dentro = (
                  <>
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
                  </>
                );
                const classe =
                  "flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-slate-300 hover:bg-slate-50";
                return v.href ? (
                  <Link key={v.id} href={v.href} className={classe}>
                    {dentro}
                  </Link>
                ) : (
                  <button
                    key={v.id}
                    type="button"
                    onClick={v.apri}
                    className={classe}
                  >
                    {dentro}
                  </button>
                );
              })}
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
        </div>
      )}

      {aperto === "progetti" && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          {progettiAperti.length === 0 ? (
            <Empty>
              Nessun progetto aperto: nascono qui quando un preventivo viene
              accettato.
            </Empty>
          ) : (
            progettiAperti.map((l) => <RigaProgettoAperto key={l.id} l={l} />)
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

// Una riga di progetto: il click apre la sveglia ⏰ già su questo progetto.
function RigaProgettoAperto({ l }: { l: Lavoro }) {
  const step = stepDi(l);
  const fatti = step.filter((s) => s.fatto).length;
  const tappa = tappaCorrente(l);
  return (
    <button
      type="button"
      onClick={() => apriProgettoNellaSveglia(l.id)}
      className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-slate-300 hover:bg-slate-50"
    >
      <AlarmClock className="h-4 w-4 shrink-0 text-slate-400" />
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
    </button>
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
