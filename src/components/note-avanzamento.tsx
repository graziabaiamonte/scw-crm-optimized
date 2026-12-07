"use client";

// 💬 LE NOTE NELL'AVANZAMENTO DEI PROGETTI (07/12/2026, richiesta della
// Proprietà: «stiamo iniziando a mettere le note nei vari progetti e step
// nella sveglia. Vorrei che uscissero anche nel report di avanzamento, così
// quando vado a vedere un progetto a che punto è riesco a leggerle»).
// Qui si LEGGONO, tutte insieme, senza copiarle:
//  · la nota viola del progetto (quella di questo progetto, o quella scritta
//    nel preventivo che vale per tutti);
//  · per ogni step la nota viola e il diario 📝 degli operatori;
//  · le comunicazioni di Produzione legate al progetto o allo step.
// Si scrivono sempre dalla sveglia (o dal preventivo / da Comunicazioni).
import Link from "next/link";
import { Megaphone, MessageSquareText, NotebookPen } from "lucide-react";
import { chiaveStep, type Lavoro, type StepProgetto } from "@/lib/lavori-store";
import {
  CHIAVE_NOTA_PROGETTO,
  chiaveNotaDelProgetto,
  chiaveNotaStepDelProgetto,
  notaStepDi,
  useArchivioPreventivi,
  type NotaStepPreventivo,
  type PreventivoInviato,
} from "@/lib/archivio-preventivi-store";
import { useChiSei } from "@/lib/team-store";
import { useGruppi } from "@/lib/gruppi-store";
import { ambitoDi, puoVedereComunicazione, useTickets, type Ticket } from "@/lib/tickets-store";

const quando = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";

function notaViolaProgetto(p: PreventivoInviato | undefined, l: Lavoro) {
  return (
    notaStepDi(p, l.servizioCodice, chiaveNotaDelProgetto(l.id), l.rigaId) ??
    notaStepDi(p, l.servizioCodice, CHIAVE_NOTA_PROGETTO, l.rigaId)
  );
}

function notaViolaStep(p: PreventivoInviato | undefined, l: Lavoro, sezione: string, testo: string) {
  const k = chiaveStep(sezione, testo);
  return (
    notaStepDi(p, l.servizioCodice, chiaveNotaStepDelProgetto(k, l.id), l.rigaId) ??
    notaStepDi(p, l.servizioCodice, k, l.rigaId)
  );
}

/** Le comunicazioni di Produzione di questo progetto che chi guarda può vedere. */
function useComunicazioni(l: Lavoro): Ticket[] {
  const tutti = useTickets();
  const io = useChiSei();
  const gruppi = useGruppi();
  if (!l.preventivoId) return [];
  return tutti
    .filter(
      (t) =>
        ambitoDi(t) === "produzione" &&
        t.preventivoId === l.preventivoId &&
        (!t.rigaId || !l.rigaId || t.rigaId === l.rigaId),
    )
    .filter((t) => puoVedereComunicazione(t, io, gruppi))
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

function useDati(l: Lavoro) {
  const archivio = useArchivioPreventivi();
  const p = l.preventivoId ? archivio.find((x) => x.id === l.preventivoId) : undefined;
  const comunicazioni = useComunicazioni(l);
  return { p, comunicazioni };
}

function Viola({ n, titolo }: { n: NotaStepPreventivo; titolo?: string }) {
  return (
    <div className="flex gap-1.5 rounded-md bg-violet-50 px-2 py-1 text-[12px] text-violet-950">
      <MessageSquareText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-600" />
      <span className="min-w-0 flex-1 whitespace-pre-wrap">
        {titolo && <b>{titolo}: </b>}
        {n.testo}
        <span className="ml-1 text-[10px] text-violet-700/70">
          {n.daNome ? `${n.daNome} · ` : ""}
          {quando(n.at)}
        </span>
      </span>
    </div>
  );
}

function Comunicazione({ t }: { t: Ticket }) {
  return (
    <div className="flex gap-1.5 rounded-md bg-sky-50 px-2 py-1 text-[12px] text-slate-800">
      <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600" />
      <span className="min-w-0 flex-1">
        <b>{t.titolo}</b>
        {t.descrizione ? ` — ${t.descrizione}` : ""}
        <span className="ml-1 text-[10px] text-slate-500">
          {t.creatoDaNome ? `${t.creatoDaNome} · ` : ""}
          {quando(t.createdAt)} · {t.stato === "chiuso" ? "chiusa" : "aperta"}
        </span>{" "}
        <Link href={`/assistenza?apri=${t.id}`} className="text-[10px] font-semibold text-sky-700 hover:underline">
          apri
        </Link>
      </span>
    </div>
  );
}

/** In cima al pannello: la nota viola del progetto e le comunicazioni sul progetto intero. */
export function NoteDelProgetto({ lavoro }: { lavoro: Lavoro }) {
  const { p, comunicazioni } = useDati(lavoro);
  const nota = notaViolaProgetto(p, lavoro);
  const sulProgetto = comunicazioni.filter((t) => !t.stepChiave);
  if (!nota && sulProgetto.length === 0) return null;
  return (
    <div className="space-y-1">
      <h4 className="text-sm font-semibold text-slate-800">Note sul progetto</h4>
      {nota && <Viola n={nota} />}
      {sulProgetto.map((t) => (
        <Comunicazione key={t.id} t={t} />
      ))}
    </div>
  );
}

/** Sotto uno step: la nota viola, il diario 📝 e le comunicazioni dello step. */
export function NoteDelloStep({ lavoro, sezione, step }: { lavoro: Lavoro; sezione: string; step: StepProgetto }) {
  const { p, comunicazioni } = useDati(lavoro);
  const viola = notaViolaStep(p, lavoro, sezione, step.testo);
  const k = chiaveStep(sezione, step.testo);
  const sue = comunicazioni.filter((t) => t.stepChiave === k);
  const diario = step.note ?? [];
  if (!viola && sue.length === 0 && diario.length === 0) return null;
  return (
    <div className="mt-0.5 space-y-0.5">
      {viola && <Viola n={viola} />}
      {diario.map((n) => (
        <div key={n.id} className="flex gap-1.5 rounded-md bg-amber-50 px-2 py-1 text-[12px] text-slate-800">
          <NotebookPen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span className="min-w-0 flex-1 whitespace-pre-wrap">
            {n.testo}
            <span className="ml-1 text-[10px] text-slate-500">
              {n.daNome ? `${n.daNome} · ` : ""}
              {quando(n.at)}
            </span>
          </span>
        </div>
      ))}
      {sue.map((t) => (
        <Comunicazione key={t.id} t={t} />
      ))}
    </div>
  );
}

/** Sulla scheda del progetto: quante note ci sono in tutto (per sapere che vale la pena aprirla). */
export function ContaNote({ lavoro }: { lavoro: Lavoro }) {
  const { p, comunicazioni } = useDati(lavoro);
  let n = notaViolaProgetto(p, lavoro) ? 1 : 0;
  for (const sez of lavoro.sezioni ?? [])
    for (const s of sez.step) {
      if (notaViolaStep(p, lavoro, sez.nome, s.testo)) n += 1;
      n += (s.note ?? []).length;
    }
  n += comunicazioni.length;
  if (!n) return null;
  return (
    <span
      title="Note e comunicazioni su questo progetto: si leggono aprendolo"
      className="inline-flex items-center gap-0.5 rounded bg-violet-100 px-1 text-[10px] font-semibold text-violet-800"
    >
      <MessageSquareText className="h-3 w-3" />
      {n === 1 ? "1 nota" : `${n} note`}
    </span>
  );
}
