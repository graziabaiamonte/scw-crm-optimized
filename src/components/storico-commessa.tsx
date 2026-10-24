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
  type Revisione,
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

/** La domanda prima di salvare una modifica del preventivo accettato.
 *  Con `daConfermare` la modifica andrà alla Proprietà (lavoro già iniziato). */
export function DomandaMotivo({
  differenze,
  prezzi,
  daConfermare,
  onConferma,
  onAnnulla,
}: {
  differenze: Differenza[];
  prezzi: boolean;
  daConfermare?: boolean;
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
      {daConfermare && (
        <p className="font-medium text-amber-900">
          Il lavoro su questo preventivo è già iniziato: la modifica va alla
          Proprietà, che la conferma o la rifiuta. Fino ad allora valgono il
          preventivo e i progetti di adesso.
        </p>
      )}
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
          {daConfermare ? "Manda alla Proprietà" : "Salva la modifica"}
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

/** LA MODIFICA IN ATTESA (passo 2): chi l'ha chiesta, perché, cosa cambia
 *  rispetto a com'è il preventivo adesso. La Proprietà conferma o rifiuta;
 *  gli altri vedono solo che è in attesa. */
export function ModificaInAttesa({
  rev,
  differenze,
  prezzi,
  puoDecidere,
  onConferma,
  onRifiuta,
}: {
  rev: Revisione;
  differenze: Differenza[];
  prezzi: boolean;
  puoDecidere: boolean;
  onConferma: () => void;
  onRifiuta: () => void;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-violet-300 bg-violet-50 p-3 text-xs text-slate-700">
      <p className="text-sm font-semibold text-violet-900">
        🙋 Modifica in attesa di conferma
        <span className="font-normal text-slate-500">
          {" "}
          · chiesta da {rev.creatoDaNome ?? "?"} il {quando(rev.createdAt)}
        </span>
      </p>
      <p>
        <span className="font-medium">
          {rev.motivoTipo ? MOTIVI_REVISIONE[rev.motivoTipo] : "Motivo non indicato"}
        </span>
        {rev.motivo ? `: ${rev.motivo}` : ""}
      </p>
      {differenze.length ? (
        <ElencoDifferenze d={differenze} prezzi={prezzi} />
      ) : (
        <p className="text-slate-500">Rispetto a com'è adesso non cambierebbe più niente.</p>
      )}
      {puoDecidere ? (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onConferma}
            className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
          >
            Conferma la modifica
          </button>
          <button
            type="button"
            onClick={onRifiuta}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
          >
            Rifiuta
          </button>
        </div>
      ) : (
        <p className="text-slate-500">
          La conferma la dà la Proprietà. Intanto valgono il preventivo e i progetti di adesso.
        </p>
      )}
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
  const modifiche = mie.filter((r) => r.tipo === "revisione" && r.stato === "valida").length;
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
                  {r.tipo !== "revisione"
                    ? "Fotografia della commessa"
                    : r.stato === "in_attesa"
                      ? "Modifica in attesa di conferma"
                      : r.stato === "rifiutata"
                        ? "Modifica rifiutata"
                        : `Revisione ${r.numero}`}
                </span>{" "}
                · {quando(r.createdAt)}
                {r.creatoDaNome ? ` · ${r.creatoDaNome}` : ""}
                {r.decisoAt
                  ? ` · ${r.stato === "rifiutata" ? "rifiutata" : "confermata"} da ${r.decisoDaNome ?? "?"} il ${quando(r.decisoAt)}`
                  : ""}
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
