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

  // le AZIONI sui clienti (il campo «da chiamare/incontrare/da fare»
  // dell'azienda): in giornata SOLO quelle con una data, di oggi o in
  // ritardo — quelle senza data vivono nella scheda e in agenda, non qui
  // (19/08/2026: prima il "senza data" contava come oggi e non tornava)
  const azioni = contatti
    .filter((c) => !c.fatto && c.tipo !== "lead" && !!c.quando && isDue(c.quando))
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
          nota="step a calendario, eventi, compiti, aziende da chiamare o incontrare"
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

      {/* ── L'ELENCO DEI DETTAGLI: righe fitte come nella sveglia ⏰ ── */}
      {aperto === "giornata" && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {totaleGiornata === 0 ? (
            <Empty>
              Niente in programma per oggi: gli step si mettono in calendario
              dalla sveglia ⏰, gli appuntamenti dal Calendario.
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
                    {v.ora && (
                      <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-slate-600">
                        {fmtOra(v.ora)}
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
              {azioni.map((c) => {
                const Icon =
                  c.tipo === "chiamare"
                    ? Phone
                    : c.tipo === "incontrare"
                      ? CalendarClock
                      : ListTodo;
                return (
                  <li key={c.id} className="flex items-center gap-2 px-3 py-1 leading-tight hover:bg-slate-50">
                    {/* la spunta «fatto» resta, in piccolo */}
                    <button
                      type="button"
                      onClick={() => toggleFatto(c.id)}
                      aria-label="Segna come fatto"
                      className={cn(
                        "grid h-4 w-4 shrink-0 place-items-center rounded-full border",
                        c.fatto
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-300 text-transparent",
                      )}
                    >
                      <Check className="h-3 w-3" />
                    </button>
                    <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <Link
                      href={`/vendita/${c.id}`}
                      className="min-w-0 flex-1 truncate text-xs font-medium text-blue-700 hover:underline"
                    >
                      {c.azienda || c.nome}
                      <span className="ml-1.5 font-normal text-slate-400 no-underline">
                        · {TIPO_LABEL[c.tipo]}
                      </span>
                    </Link>
                    {c.quando && (
                      <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-slate-600">
                        {fmt(c.quando)}
                      </span>
                    )}
                    {c.telefono && (
                      <a
                        href={`tel:${c.telefono}`}
                        className="grid h-5 w-5 shrink-0 place-items-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                        aria-label="Chiama"
                      >
                        <Phone className="h-3.5 w-3.5" />
                      </a>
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

// Una riga di progetto, fitta come nella sveglia: il click apre la
// sveglia ⏰ già posizionata su questo progetto.
function RigaProgettoAperto({ l }: { l: Lavoro }) {
  const step = stepDi(l);
  const fatti = step.filter((s) => s.fatto).length;
  const tappa = tappaCorrente(l);
  return (
    <li>
      <button
        type="button"
        onClick={() => apriProgettoNellaSveglia(l.id)}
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
          {tappa
            ? `${tappa.nome} ${fmtData(tappa.quando)}`
            : fmtData(l.scadenza)}
        </span>
      </button>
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
