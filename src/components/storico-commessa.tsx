"use client";

// 📸 LO STORICO DELLA COMMESSA (24/10/2026, fase 1 del checkup): dentro il
// preventivo accettato, la fotografia di partenza e ogni revisione con chi,
// quando, perché e cosa è cambiato voce per voce. E la domanda del motivo
// prima di salvare una modifica (MAI window.confirm: un riquadro in pagina).
import { useState } from "react";
import { History } from "lucide-react";
import {
  MOTIVI_REVISIONE,
  aParole,
  revisioniDi,
  useRevisioni,
  type Differenza,
  type MotivoRevisione,
} from "@/lib/revisioni-store";

const quando = (iso: string) =>
  new Date(iso).toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

function ElencoDifferenze({ d, prezzi }: { d: Differenza[]; prezzi: boolean }) {
  return (
    <ul className="list-disc space-y-0.5 pl-4">
      {d.map((x, i) => {
        const t = aParole(x, prezzi);
        return t ? (
          <li key={i} className={x.lavoro ? "font-medium text-amber-800" : undefined}>
            {t}
          </li>
        ) : null;
      })}
    </ul>
  );
}

/** La domanda prima di salvare una modifica del preventivo accettato. */
export function DomandaMotivo({
  differenze,
  prezzi,
  onConferma,
  onAnnulla,
}: {
  differenze: Differenza[];
  prezzi: boolean;
  onConferma: (tipo: MotivoRevisione, testo: string) => void;
  onAnnulla: () => void;
}) {
  const [tipo, setTipo] = useState<MotivoRevisione | "">("");
  const [testo, setTesto] = useState("");
  const serveTesto = tipo === "altro" && !testo.trim();
  return (
    <div className="w-full space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-slate-700">
      <p className="text-sm font-semibold text-amber-900">
        Il preventivo è già accettato: perché lo modifichi?
      </p>
      <ElencoDifferenze d={differenze} prezzi={prezzi} />
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={tipo}
          onChange={(e) => setTipo(e.target.value as MotivoRevisione | "")}
          aria-label="Motivo della modifica"
          className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
        >
          <option value="">Scegli il motivo…</option>
          {Object.entries(MOTIVI_REVISIONE).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <input
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          placeholder={tipo === "altro" ? "Scrivi il motivo (obbligatorio)" : "Una nota, se serve"}
          className="min-w-48 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
        />
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!tipo || serveTesto}
          onClick={() => tipo && onConferma(tipo, testo)}
          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
        >
          Salva la modifica
        </button>
        <button
          type="button"
          onClick={onAnnulla}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          Annulla
        </button>
      </div>
    </div>
  );
}

/** Lo storico, chiuso: si apre con un clic. */
export function StoricoCommessa({
  preventivoId,
  prezzi,
}: {
  preventivoId: string;
  prezzi: boolean;
}) {
  const tutte = useRevisioni();
  const [aperto, setAperto] = useState(false);
  const mie = revisioniDi(tutte, preventivoId);
  if (mie.length === 0) return null;
  const modifiche = mie.filter((r) => r.tipo === "revisione").length;
  return (
    <div className="rounded-lg border border-slate-200 bg-white text-xs">
      <button
        type="button"
        onClick={() => setAperto((x) => !x)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left font-medium text-slate-700 hover:bg-slate-50"
      >
        <History className="h-4 w-4 text-slate-400" />
        Storico della commessa
        <span className="text-slate-400">
          {modifiche === 0 ? "· nessuna modifica dopo l'accettazione" : `· ${modifiche} ${modifiche === 1 ? "modifica" : "modifiche"}`}
        </span>
        <span className="ml-auto text-slate-400">{aperto ? "chiudi" : "apri"}</span>
      </button>
      {aperto && (
        <ol className="space-y-2 border-t border-slate-100 px-3 py-2">
          {[...mie].reverse().map((r) => (
            <li key={r.id} className="space-y-0.5">
              <p className="text-slate-500">
                <span className="font-semibold text-slate-700">
                  {r.tipo === "revisione" ? `Revisione ${r.numero}` : "Fotografia della commessa"}
                </span>{" "}
                · {quando(r.createdAt)}
                {r.creatoDaNome ? ` · ${r.creatoDaNome}` : ""}
              </p>
              {r.tipo === "revisione" ? (
                <>
                  <p>
                    <span className="font-medium">
                      {r.motivoTipo ? MOTIVI_REVISIONE[r.motivoTipo] : "Motivo non indicato"}
                    </span>
                    {r.motivo ? `: ${r.motivo}` : ""}
                  </p>
                  <ElencoDifferenze d={r.differenze ?? []} prezzi={prezzi} />
                </>
              ) : (
                <p>
                  {r.tipo === "partenza" && r.motivo ? `${r.motivo} — ` : "All'accettazione — "}
                  {r.voci.length} {r.voci.length === 1 ? "voce" : "voci"}
                  {r.durataMesi ? `, ${r.durataMesi} mesi` : ""}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
