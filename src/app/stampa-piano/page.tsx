"use client";

// STAMPA DEL PIANO MENSILE — la copia che si manda al cliente.
// Fuori dal menù e senza cornice: si apre da «Scarica PDF» dentro al piano
// (/stampa-piano?id=<idDelPiano>) e si salva col dialogo di stampa.
// Rispetto alla tabella di lavoro, qui in più c'è quello che serve AL CLIENTE:
// una casella da spuntare su OGNI riga, una casella finale per approvare tutto
// insieme, e lo spazio per scrivere le modifiche riga per riga.
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { usePiani, pianoBlog, STATO_RIGA_LABELS } from "@/lib/piani-store";
import { ArticoloBlog } from "@/components/articolo-blog";
import { etichettaMese } from "@/lib/lavori-store";

const fmt = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("it-IT") : "—";
const giornoDi = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleDateString("it-IT", {
        weekday: "short",
        day: "2-digit",
        month: "2-digit",
      })
    : "—";

export default function PaginaStampaPiano() {
  return (
    <Suspense fallback={null}>
      <StampaPiano />
    </Suspense>
  );
}

function StampaPiano() {
  const params = useSearchParams();
  const piani = usePiani();
  const p = piani.find((x) => x.id === params.get("id"));

  if (!p)
    return (
      <main className="p-10 text-sm text-slate-500">
        Piano non trovato. Aprilo dal CRM e premi «Scarica PDF».
      </main>
    );
  // IL PIANO DEL BLOG (30/09/2026): al posto di Tipo e Canali c'è il link
  // all'articolo, e l'articolo (titolo in grassetto + testo) ha più spazio
  const blog = pianoBlog(p);

  return (
    <main className="mx-auto max-w-[1000px] bg-white p-8 text-[11px] text-slate-900">
      {/* il pulsante non finisce nella stampa */}
      <button
        type="button"
        onClick={() => window.print()}
        className="mb-6 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white print:hidden"
      >
        Stampa / Salva come PDF
      </button>

      <header className="mb-4 border-b border-slate-300 pb-3">
        <h1 className="text-xl font-semibold">
          {blog ? "Piano del blog" : "Piano"}
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          {p.clienteNome} · {p.servizioNome}
        </p>
        <p className="mt-1 text-[11px] text-slate-500">
          Le chiediamo cortesemente di farci avere una risposta: alla Sua
          conferma le lavorazioni partono come indicato.
        </p>
      </header>

      <p className="mb-3 rounded border border-slate-300 bg-slate-50 px-3 py-2 text-[11px]">
        <strong>Come rispondere:</strong> metta una spunta nella casella{" "}
        <span className="mx-0.5 inline-block h-3 w-3 border border-slate-500 align-middle" />{" "}
        di ogni riga che approva e scriva nello spazio «Note» le eventuali
        modifiche. Se va bene tutto, può usare direttamente la casella
        «Approvo tutto il piano» in fondo.
      </p>

      <table className="w-full table-fixed border-collapse">
        {/* Larghezze decise qui: al cliente serve SPAZIO per scrivere, quindi
            la colonna delle note è la seconda più larga dopo il contenuto. */}
        {blog ? (
          <colgroup>
            <col style={{ width: "8%" }} />
            <col style={{ width: "9%" }} />
            <col style={{ width: "42%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "9%" }} />
            <col style={{ width: "4%" }} />
            <col style={{ width: "18%" }} />
          </colgroup>
        ) : (
          <colgroup>
            <col style={{ width: "8%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "26%" }} />
            <col style={{ width: "11%" }} />
            <col style={{ width: "8%" }} />
            <col style={{ width: "10%" }} />
            <col style={{ width: "4%" }} />
            <col style={{ width: "23%" }} />
          </colgroup>
        )}
        <thead>
          <tr className="bg-slate-100 text-left text-[10px] uppercase tracking-wide text-slate-600">
            <th className="border border-slate-300 px-1.5 py-1">Giorno</th>
            <th className="border border-slate-300 px-1.5 py-1">Argomento</th>
            <th className="border border-slate-300 px-1.5 py-1">
              {blog ? "Articolo" : "Contenuto"}
            </th>
            <th className="border border-slate-300 px-1.5 py-1">Materiale</th>
            {blog ? (
              <th className="border border-slate-300 px-1.5 py-1">Link</th>
            ) : (
              <>
                <th className="border border-slate-300 px-1.5 py-1">Tipo</th>
                <th className="border border-slate-300 px-1.5 py-1">Canali</th>
              </>
            )}
            <th className="border border-slate-300 px-1 py-1 text-center">
              OK
            </th>
            <th className="border border-slate-300 px-1.5 py-1">
              Note del cliente
            </th>
          </tr>
        </thead>
        <tbody>
          {p.righe.length === 0 && (
            <tr>
              <td
                colSpan={blog ? 7 : 8}
                className="border border-slate-300 px-2 py-6 text-center text-slate-400"
              >
                Nessuna riga in questo piano.
              </td>
            </tr>
          )}
          {p.righe.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="border border-slate-300 px-1.5 py-1 whitespace-nowrap">
                {giornoDi(r.data)}
              </td>
              <td className="border border-slate-300 px-1.5 py-1">
                {r.argomento ?? "—"}
              </td>
              <td className="border border-slate-300 px-1.5 py-1 leading-snug break-words">
                {blog ? <ArticoloBlog contenuto={r.contenuto} /> : (r.contenuto ?? "—")}
              </td>
              <td className="border border-slate-300 px-1.5 py-1 leading-snug break-words">
                {r.nomeMedia ?? (r.linkMedia ? "collegato" : "—")}
                {r.linkMedia && (
                  <span className="block break-all text-[8px] text-slate-500">
                    {r.linkMedia}
                  </span>
                )}
              </td>
              {blog ? (
                <td className="border border-slate-300 px-1.5 py-1 break-all text-[9px]">
                  {r.url ?? "—"}
                </td>
              ) : (
                <>
                  <td className="border border-slate-300 px-1.5 py-1">
                    {r.tipologia ?? "—"}
                  </td>
                  <td className="border border-slate-300 px-1.5 py-1">
                    {(r.canali ?? []).join(", ") || "—"}
                  </td>
                </>
              )}
              {/* la casella da spuntare, una per riga */}
              <td className="border border-slate-300 px-1 py-1 text-center">
                <span className="inline-block h-3.5 w-3.5 border border-slate-600" />
              </td>
              {/* righe vuote su cui scrivere a mano (o a video sul PDF) */}
              <td className="h-10 border border-slate-300 px-1.5 py-1 align-top text-slate-500">
                {r.noteCliente ?? ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* APPROVAZIONE DI TUTTO IL PIANO */}
      <div className="mt-5 break-inside-avoid rounded border-2 border-slate-400 p-3">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 inline-block h-5 w-5 shrink-0 border-2 border-slate-700" />
          <div>
            <p className="text-sm font-semibold">Approvo tutto il piano</p>
            <p className="text-[10px] text-slate-600">
              Spuntando questa casella si approvano tutte le righe qui sopra e
              le lavorazioni possono partire.
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-6">
          <div>
            <span className="block text-[10px] text-slate-500">
              Osservazioni generali
            </span>
            <div className="mt-1 h-12 border-b border-slate-400" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className="block text-[10px] text-slate-500">Data</span>
              <div className="mt-1 h-12 border-b border-slate-400" />
            </div>
            <div>
              <span className="block text-[10px] text-slate-500">Firma</span>
              <div className="mt-1 h-12 border-b border-slate-400" />
            </div>
          </div>
        </div>
      </div>

      <p className="mt-4 text-[9px] text-slate-400">
        Piano generato dal CRM Scalaweb il {fmt(new Date().toISOString())} ·{" "}
        {p.righe.length} righe · stato interno:{" "}
        {p.righe.length > 0 ? STATO_RIGA_LABELS[p.righe[0].stato] : "—"}
      </p>
    </main>
  );
}
