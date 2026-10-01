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
import { ContenutoRiga } from "@/components/contenuto-riga";
import { canaliInOrdine } from "@/lib/piano-canali";
import {
  SEZIONI_CAMPAGNA_GOOGLE,
  elementiDi,
  periodoDi,
  pianoCampagnaGoogle,
  pianoCampagnaSocial,
  pianoEmail,
  meseDiRiga,
  riassuntoCampagna,
} from "@/lib/piano-campagna";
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
  // LE CAMPAGNE (01/10/2026): Google a sezioni, Meta/LinkedIn ad annunci
  // col periodo; tutte con le impostazioni in testa
  const google = pianoCampagnaGoogle(p);
  const social = pianoCampagnaSocial(p);
  const email = pianoEmail(p);
  const impostazioni = riassuntoCampagna(p.campagna, fmt);
  const sezioniGoogle = SEZIONI_CAMPAGNA_GOOGLE.flatMap((sz) => {
    const r = p.righe.find((x) => x.argomento === sz.nome);
    return r ? [{ sz, r }] : [];
  });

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
          {blog
            ? "Piano del blog"
            : google || social
              ? "Piano della campagna"
              : "Piano"}
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          {p.clienteNome}
        </p>
        <p className="mt-1 text-[11px] text-slate-500">
          Le chiediamo cortesemente di farci avere una risposta entro 5
          giorni lavorativi. Trascorso quel termine il piano si intende
          approvato e le lavorazioni partono come indicato.
        </p>
      </header>

      <p className="mb-3 rounded border border-slate-300 bg-slate-50 px-3 py-2 text-[11px]">
        <strong>Come rispondere:</strong> metta una spunta nella casella{" "}
        <span className="mx-0.5 inline-block h-3 w-3 border border-slate-500 align-middle" />{" "}
        di ogni riga che approva e scriva nello spazio «Note» le eventuali
        modifiche. Se va bene tutto, può usare direttamente la casella
        «Approvo tutto il piano» in fondo.
      </p>

      {impostazioni.length > 0 && (
        <div className="mb-3 break-inside-avoid rounded border border-slate-300 px-3 py-2">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
            Impostazioni della campagna
          </p>
          <dl className="grid grid-cols-[9rem_1fr] gap-x-3 gap-y-0.5">
            {impostazioni.map((i) => (
              <div key={i.etichetta} className="contents">
                <dt className="text-slate-500">{i.etichetta}</dt>
                <dd className="break-words">{i.valore}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {email ? (
        /* L'EMAIL MARKETING (01/10/2026): Mese, Argomento, Testo */
        <table className="w-full table-fixed border-collapse">
          <colgroup>
            <col style={{ width: "12%" }} />
            <col style={{ width: "13%" }} />
            <col style={{ width: "47%" }} />
            <col style={{ width: "5%" }} />
            <col style={{ width: "23%" }} />
          </colgroup>
          <thead>
            <tr className="bg-slate-100 text-left text-[10px] uppercase tracking-wide text-slate-600">
              <th className="border border-slate-300 px-1.5 py-1">Mese</th>
              <th className="border border-slate-300 px-1.5 py-1">Argomento</th>
              <th className="border border-slate-300 px-1.5 py-1">Testo</th>
              <th className="border border-slate-300 px-1 py-1 text-center">OK</th>
              <th className="border border-slate-300 px-1.5 py-1">Note del cliente</th>
            </tr>
          </thead>
          <tbody>
            {p.righe.map((r) => (
              <tr key={r.id} className="break-inside-avoid align-top">
                <td className="border border-slate-300 px-1.5 py-1">{meseDiRiga(r.data)}</td>
                <td className="border border-slate-300 px-1.5 py-1">{r.argomento ?? "—"}</td>
                <td className="whitespace-pre-line border border-slate-300 px-1.5 py-1 leading-snug break-words">
                  {r.contenuto ?? "—"}
                </td>
                <td className="border border-slate-300 px-1 py-1 text-center">
                  <span className="inline-block h-3.5 w-3.5 border border-slate-600" />
                </td>
                <td className="h-10 border border-slate-300 px-1.5 py-1 align-top text-slate-500">
                  {r.noteCliente ?? ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : google ? (
        /* LA CAMPAGNA GOOGLE: una riga per sezione dell'annuncio */
        <table className="w-full table-fixed border-collapse">
          <colgroup>
            <col style={{ width: "16%" }} />
            <col style={{ width: "56%" }} />
            <col style={{ width: "5%" }} />
            <col style={{ width: "23%" }} />
          </colgroup>
          <thead>
            <tr className="bg-slate-100 text-left text-[10px] uppercase tracking-wide text-slate-600">
              <th className="border border-slate-300 px-1.5 py-1">Sezione</th>
              <th className="border border-slate-300 px-1.5 py-1">Elementi</th>
              <th className="border border-slate-300 px-1 py-1 text-center">OK</th>
              <th className="border border-slate-300 px-1.5 py-1">Note del cliente</th>
            </tr>
          </thead>
          <tbody>
            {sezioniGoogle.map(({ sz, r }) => (
              <tr key={r.id} className="break-inside-avoid align-top">
                <td className="border border-slate-300 px-1.5 py-1 font-semibold">
                  {sz.nome}
                  <span className="block text-[9px] font-normal text-slate-500">
                    {elementiDi(r.contenuto).length} elementi
                  </span>
                </td>
                <td className="border border-slate-300 px-1.5 py-1 leading-snug break-words">
                  {elementiDi(r.contenuto).length > 0 ? (
                    <ul>
                      {elementiDi(r.contenuto).map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="border border-slate-300 px-1 py-1 text-center">
                  <span className="inline-block h-3.5 w-3.5 border border-slate-600" />
                </td>
                <td className="h-10 border border-slate-300 px-1.5 py-1 align-top text-slate-500">
                  {r.noteCliente ?? ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
      <table className="w-full table-fixed border-collapse">
        {/* Larghezze decise qui: al cliente serve SPAZIO per scrivere, quindi
            la colonna delle note è la seconda più larga dopo il contenuto. */}
        {blog || social ? (
          <colgroup>
            <col style={{ width: social ? "12%" : "8%" }} />
            <col style={{ width: "9%" }} />
            <col style={{ width: social ? "38%" : "42%" }} />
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
            <th className="border border-slate-300 px-1.5 py-1">
              {social ? "Periodo" : "Giorno"}
            </th>
            <th className="border border-slate-300 px-1.5 py-1">
              {social ? "Obiettivo" : "Argomento"}
            </th>
            <th className="border border-slate-300 px-1.5 py-1">
              {blog ? "Articolo" : social ? "Testo" : "Contenuto"}
            </th>
            <th className="border border-slate-300 px-1.5 py-1">Materiale</th>
            {blog ? (
              <th className="border border-slate-300 px-1.5 py-1">Link</th>
            ) : social ? (
              <th className="border border-slate-300 px-1.5 py-1">Canali</th>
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
                colSpan={blog || social ? 7 : 8}
                className="border border-slate-300 px-2 py-6 text-center text-slate-400"
              >
                Nessuna riga in questo piano.
              </td>
            </tr>
          )}
          {p.righe.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="border border-slate-300 px-1.5 py-1 whitespace-nowrap">
                {social ? periodoDi(r.data, r.dataFine) : giornoDi(r.data)}
              </td>
              <td className="border border-slate-300 px-1.5 py-1">
                {r.argomento ?? "—"}
              </td>
              <td className="border border-slate-300 px-1.5 py-1 leading-snug break-words">
                {blog ? (
                  <ArticoloBlog contenuto={r.contenuto} />
                ) : (
                  /* il testo unico, o un testo per canale (01/10/2026) */
                  <ContenutoRiga riga={r} piccolo />
                )}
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
              ) : social ? (
                <td className="border border-slate-300 px-1.5 py-1">
                  {canaliInOrdine(r).join(", ") || "—"}
                </td>
              ) : (
                <>
                  <td className="border border-slate-300 px-1.5 py-1">
                    {r.tipologia ?? "—"}
                  </td>
                  <td className="border border-slate-300 px-1.5 py-1">
                    {canaliInOrdine(r).join(", ") || "—"}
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
      )}

      {/* APPROVAZIONE DI TUTTO IL PIANO */}
      <div className="mt-5 break-inside-avoid rounded border-2 border-slate-400 p-3">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 inline-block h-5 w-5 shrink-0 border-2 border-slate-700" />
          <div>
            <p className="text-sm font-semibold">Approvo tutto il piano</p>
            <p className="text-[10px] text-slate-600">
              {google || social
                ? "Spuntando questa casella si approva tutto quello che c'è qui sopra e la campagna può partire."
                : "Spuntando questa casella si approvano tutte le righe qui sopra e le lavorazioni possono partire."}
            </p>
          </div>
        </div>
        {/* niente Data e Firma (01/10/2026, decisione dell'utente) */}
        <div className="mt-4">
          <span className="block text-[10px] text-slate-500">
            Osservazioni generali
          </span>
          <div className="mt-1 h-12 border-b border-slate-400" />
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
