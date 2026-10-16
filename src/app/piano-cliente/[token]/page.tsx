"use client";

// 🔗 IL MODULO ONLINE DEL PIANO — la pagina PUBBLICA del cliente
// (24/08/2026). Arriva qui dal link univoco che gli mandiamo via mail.
// SU RICHIESTA DELL'UTENTE è IDENTICA al PDF/Excel del piano (stessa
// tabella, stesse colonne e larghezze, stesso riquadro «Approvo tutto il
// piano»): cambiano solo le CELLE GIALLE, che qui si compilano davvero —
// tendina SI/NO nella colonna OK, note libere, osservazioni e firma.
// Le risposte arrivano in tempo reale nel CRM. Niente login: fa da
// chiave il gettone segreto nell'indirizzo.
import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Send } from "lucide-react";
import { pianoBlog } from "@/lib/piano-blog";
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
  type ImpostazioniCampagna,
} from "@/lib/piano-campagna";

type RigaCliente = {
  id: string;
  data?: string;
  dataFine?: string;
  argomento?: string;
  contenuto?: string;
  /** un testo per canale (01/10/2026) */
  varianti?: Record<string, string>;
  linkMedia?: string;
  nomeMedia?: string;
  /** tutto il materiale della riga (caroselli): un link per tavola */
  media?: { link: string; nome?: string; cartella?: boolean; tipo?: string }[];
  hashtag?: string;
  tipologia?: string;
  canali: string[];
  url?: string;
  approvata?: boolean;
  nota?: string;
};
type PianoCliente = {
  cliente: string;
  servizio: string;
  mese: string;
  stato: string;
  obiettivo?: string;
  campagna?: ImpostazioniCampagna;
  osservazioni?: string;
  firma?: string;
  rispostaAt?: string;
  righe: RigaCliente[];
};

const meseTesto = (m: string) => {
  const [a, mm] = m.split("-").map(Number);
  const t = new Date(a, (mm ?? 1) - 1, 1).toLocaleDateString("it-IT", {
    month: "long",
    year: "numeric",
  });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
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

// la CELLA GIALLA: nell'Excel le celle scrivibili dal cliente sono gialle
const GIALLA = "bg-amber-50";

export default function PaginaPianoCliente() {
  const { token } = useParams<{ token: string }>();
  const [piano, setPiano] = useState<PianoCliente | null>(null);
  const [errore, setErrore] = useState("");
  // le risposte del cliente, riga per riga (ok: true/false/assente = vuoto)
  const [risposte, setRisposte] = useState<
    Record<string, { ok?: boolean; nota: string }>
  >({});
  const [approvoTutto, setApprovoTutto] = useState(false);
  const [osservazioni, setOsservazioni] = useState("");
  const [invio, setInvio] = useState<"fermo" | "lavora" | "fatto">("fermo");
  const [erroreInvio, setErroreInvio] = useState("");

  useEffect(() => {
    if (!token) return;
    let vivo = true;
    (async () => {
      try {
        const r = await fetch(`/api/piano-cliente/${token}`);
        const j = await r.json();
        if (!vivo) return;
        if (!j.ok) {
          setErrore(j.errore ?? "Questo link non funziona.");
          return;
        }
        const p = j.piano as PianoCliente;
        setPiano(p);
        // si riparte dalle risposte già date (si può correggere e rimandare)
        const base: Record<string, { ok?: boolean; nota: string }> = {};
        for (const riga of p.righe)
          base[riga.id] = { ok: riga.approvata, nota: riga.nota ?? "" };
        setRisposte(base);
        setOsservazioni(p.osservazioni ?? "");
        setApprovoTutto(
          p.righe.length > 0 && p.righe.every((riga) => riga.approvata === true),
        );
      } catch {
        if (vivo) setErrore("Il server non risponde: riprovate tra un attimo.");
      }
    })();
    return () => {
      vivo = false;
    };
  }, [token]);

  const bloccato =
    piano?.stato === "approvato" || piano?.stato === "approvato_scaduto";

  const setOk = (id: string, v: string) => {
    setRisposte((r) => ({
      ...r,
      [id]: { ...r[id], nota: r[id]?.nota ?? "", ok: v === "" ? undefined : v === "SI" },
    }));
    if (v !== "SI") setApprovoTutto(false);
    setInvio("fermo");
  };
  const setNota = (id: string, nota: string) => {
    setRisposte((r) => ({ ...r, [id]: { ...r[id], nota } }));
    setInvio("fermo");
  };
  const tuttoOk = (v: string) => {
    const attivo = v === "SI";
    setApprovoTutto(attivo);
    if (attivo && piano) {
      setRisposte((r) => {
        const n = { ...r };
        for (const riga of piano.righe)
          n[riga.id] = { ...n[riga.id], ok: true, nota: n[riga.id]?.nota ?? "" };
        return n;
      });
    }
    setInvio("fermo");
  };

  const manda = async () => {
    // NIENTE DATA E NIENTE FIRMA (01/10/2026, decisione dell'utente): il
    // link è del cliente e il giorno e l'ora della risposta li registra
    // già il server.
    if (!piano) return;
    setErroreInvio("");
    setInvio("lavora");
    try {
      const r = await fetch(`/api/piano-cliente/${token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          righe: piano.righe.map((riga) => ({
            id: riga.id,
            ok: risposte[riga.id]?.ok ?? null,
            nota: risposte[riga.id]?.nota ?? "",
          })),
          approvoTutto,
          osservazioni,
        }),
      });
      const j = await r.json();
      if (!j.ok) {
        setErroreInvio(j.errore ?? "Le risposte non sono partite: riprovi.");
        setInvio("fermo");
        return;
      }
      setInvio("fatto");
    } catch {
      setErroreInvio("Il server non risponde: riprovi tra un attimo.");
      setInvio("fermo");
    }
  };

  const conteggi = useMemo(() => {
    if (!piano) return { si: 0, no: 0 };
    let si = 0,
      no = 0;
    for (const riga of piano.righe) {
      const ok = risposte[riga.id]?.ok;
      if (ok === true) si++;
      if (ok === false) no++;
    }
    return { si, no };
  }, [piano, risposte]);

  if (errore) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-lg font-semibold text-slate-800">Ops.</p>
        <p className="mt-2 text-sm text-slate-500">{errore}</p>
      </main>
    );
  }
  if (!piano) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 text-center text-sm text-slate-400">
        Carico il piano…
      </main>
    );
  }

  const valoreOk = (id: string) => {
    const ok = risposte[id]?.ok;
    return ok === true ? "SI" : ok === false ? "NO" : "";
  };

  // IL PIANO DEL BLOG (30/09/2026): l'articolo (titolo in grassetto +
  // testo) prende lo spazio di Tipo e Canali, al loro posto il link
  const blog = pianoBlog({ servizioNome: piano.servizio });
  // LE CAMPAGNE (01/10/2026): Google a sezioni (Sezione, Elementi, OK,
  // Note), Meta/LinkedIn ad annunci col periodo; impostazioni in testa
  const google = pianoCampagnaGoogle({ servizioNome: piano.servizio });
  const social = pianoCampagnaSocial({ servizioNome: piano.servizio });
  const email = pianoEmail({ servizioNome: piano.servizio });
  const impostazioni = riassuntoCampagna(piano.campagna, (iso) =>
    new Date(iso).toLocaleDateString("it-IT"),
  );
  const ordineSezione = (nome?: string) =>
    SEZIONI_CAMPAGNA_GOOGLE.findIndex((x) => x.nome === nome) + 1 || 99;
  const righe = google
    ? [...piano.righe].sort(
        (a, b) => ordineSezione(a.argomento) - ordineSezione(b.argomento),
      )
    : piano.righe;
  const colonne = google ? 4 : email ? 5 : blog || social ? 7 : 8;

  return (
    <main className="mx-auto max-w-[1000px] bg-white p-8 text-[11px] text-slate-900">
      {/* ── testata: identica al PDF/Excel del piano ── */}
      <header className="mb-4 border-b border-slate-300 pb-3">
        <h1 className="text-xl font-semibold">
          {blog
            ? "Piano del blog"
            : google || social
              ? "Piano della campagna"
              : "Piano"}
        </h1>
        <p className="mt-0.5 text-sm text-slate-600">
          {piano.cliente}
          {piano.obiettivo && (
            <span className="text-slate-400"> · obiettivo: {piano.obiettivo}</span>
          )}
        </p>
        {/* la stessa regola del PDF e dell'Excel (01/10/2026) */}
        {!bloccato && (
          <p className="mt-1 text-[11px] text-slate-500">
            Le chiediamo cortesemente di farci avere una risposta entro 5
            giorni lavorativi. Trascorso quel termine il piano si intende
            approvato e le lavorazioni partono come indicato.
          </p>
        )}
      </header>

      {bloccato ? (
        <p className="mb-3 rounded border border-emerald-300 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-800">
          ✅ Questo piano è già stato approvato
          {piano.firma ? ` (firma: ${piano.firma})` : ""}. Per qualsiasi
          modifica ci scriva pure via mail.
        </p>
      ) : (
        <p className="mb-3 rounded border border-slate-300 bg-slate-50 px-3 py-2 text-[11px]">
          <strong>Come rispondere:</strong> scelga <strong>SI</strong> o{" "}
          <strong>NO</strong> nella colonna «OK» di ogni riga e scriva nello
          spazio «Note» le eventuali modifiche (le celle gialle sono le uniche compilabili).
          Se va bene tutto, può usare direttamente «Approvo tutto il piano» in
          fondo. Quando ha finito, prema «Invia le risposte».
        </p>
      )}

      {impostazioni.length > 0 && (
        <div className="mb-3 rounded border border-slate-300 px-3 py-2">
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

      {/* ── LA TABELLA: stesse colonne e larghezze del PDF/Excel ── */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] table-fixed border-collapse">
          {email ? (
            <colgroup>
              <col style={{ width: "12%" }} />
              <col style={{ width: "13%" }} />
              <col style={{ width: "46%" }} />
              <col style={{ width: "6%" }} />
              <col style={{ width: "23%" }} />
            </colgroup>
          ) : google ? (
            <colgroup>
              <col style={{ width: "16%" }} />
              <col style={{ width: "55%" }} />
              <col style={{ width: "6%" }} />
              <col style={{ width: "23%" }} />
            </colgroup>
          ) : blog || social ? (
            <colgroup>
              <col style={{ width: social ? "12%" : "8%" }} />
              <col style={{ width: "9%" }} />
              <col style={{ width: social ? "38%" : "42%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "9%" }} />
              <col style={{ width: "5%" }} />
              <col style={{ width: "17%" }} />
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
              {email ? (
                <>
                  <th className="border border-slate-300 px-1.5 py-1">Mese</th>
                  <th className="border border-slate-300 px-1.5 py-1">Argomento</th>
                  <th className="border border-slate-300 px-1.5 py-1">Testo</th>
                </>
              ) : google ? (
                <>
                  <th className="border border-slate-300 px-1.5 py-1">Sezione</th>
                  <th className="border border-slate-300 px-1.5 py-1">Elementi</th>
                </>
              ) : (
              <>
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
            {piano.righe.length === 0 && (
              <tr>
                <td
                  colSpan={colonne}
                  className="border border-slate-300 px-2 py-6 text-center text-slate-400"
                >
                  Nessuna riga in questo piano.
                </td>
              </tr>
            )}
            {righe.map((r) => (
              <tr key={r.id} className="align-top">
                {email ? (
                  <>
                    <td className="border border-slate-300 px-1.5 py-1">
                      {meseDiRiga(r.data)}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1">
                      {r.argomento ?? "—"}
                    </td>
                    <td className="whitespace-pre-line break-words border border-slate-300 px-1.5 py-1 leading-snug">
                      {r.contenuto ?? "—"}
                    </td>
                  </>
                ) : google ? (
                  <>
                    <td className="border border-slate-300 px-1.5 py-1 font-semibold">
                      {r.argomento ?? "—"}
                    </td>
                    <td className="break-words border border-slate-300 px-1.5 py-1 leading-snug">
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
                  </>
                ) : (
                <>
                <td className="whitespace-nowrap border border-slate-300 px-1.5 py-1">
                  {social ? periodoDi(r.data, r.dataFine) : giornoDi(r.data)}
                </td>
                <td className="border border-slate-300 px-1.5 py-1">
                  {r.argomento ?? "—"}
                </td>
                <td className="break-words border border-slate-300 px-1.5 py-1 leading-snug">
                  {blog ? (
                    <ArticoloBlog contenuto={r.contenuto} />
                  ) : (
                    /* il testo unico, o un testo per canale (01/10/2026) */
                    <ContenutoRiga riga={r} />
                  )}
                  {r.hashtag && (
                    <span className="mt-0.5 block text-[9px] text-blue-700">
                      {r.hashtag}
                    </span>
                  )}
                </td>
                <td className="break-words border border-slate-300 px-1.5 py-1 leading-snug">
                  {/* più immagini per riga (caroselli): un link per tavola */}
                  {(r.media ?? []).length > 0
                    ? (r.media ?? []).map((m, i) => (
                        <a
                          key={i}
                          href={m.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block font-medium text-blue-700 underline"
                        >
                          {/* una cartella intera (caroselli, 16/10/2026):
                              si apre e si sfogliano le slide */}
                          {m.cartella
                            ? `📁 ${m.nome || "cartella"} (apri la cartella)`
                            : m.tipo === "video"
                              ? `▶ ${m.nome || "guarda il video"}`
                              : m.nome ||
                                ((r.media ?? []).length > 1
                                  ? `grafica ${i + 1}`
                                  : "guarda la grafica")}
                        </a>
                      ))
                    : (r.nomeMedia ?? "—")}
                </td>
                {blog ? (
                  <td className="break-all border border-slate-300 px-1.5 py-1 text-[10px]">
                    {r.url ? (
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-blue-700 underline"
                      >
                        apri l&apos;articolo
                      </a>
                    ) : (
                      "—"
                    )}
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
                </>
                )}
                {/* la CELLA GIALLA dell'OK: tendina SI/NO come nell'Excel */}
                <td className={`border border-slate-300 p-0 text-center ${GIALLA}`}>
                  <select
                    value={valoreOk(r.id)}
                    onChange={(e) => setOk(r.id, e.target.value)}
                    disabled={bloccato}
                    aria-label="OK di questa riga"
                    className={`h-full w-full cursor-pointer border-0 px-0.5 py-1 text-center text-[11px] font-semibold ${GIALLA} ${
                      valoreOk(r.id) === "SI"
                        ? "text-emerald-700"
                        : valoreOk(r.id) === "NO"
                          ? "text-red-600"
                          : "text-slate-500"
                    }`}
                  >
                    <option value=""></option>
                    <option value="SI">SI</option>
                    <option value="NO">NO</option>
                  </select>
                </td>
                {/* la CELLA GIALLA delle note: scrittura libera */}
                <td className={`border border-slate-300 p-0 ${GIALLA}`}>
                  <textarea
                    value={risposte[r.id]?.nota ?? ""}
                    onChange={(e) => setNota(r.id, e.target.value)}
                    disabled={bloccato}
                    rows={2}
                    placeholder={bloccato ? "" : "eventuali modifiche…"}
                    className={`block h-full w-full resize-y border-0 px-1.5 py-1 text-[11px] leading-snug ${GIALLA} placeholder:text-slate-300`}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ── APPROVAZIONE DI TUTTO IL PIANO: il riquadro del PDF/Excel ── */}
      <div className="mt-5 rounded border-2 border-slate-400 p-3">
        <div className="flex items-start gap-2">
          <select
            value={approvoTutto ? "SI" : ""}
            onChange={(e) => tuttoOk(e.target.value)}
            disabled={bloccato}
            aria-label="Approvo tutto il piano"
            className={`h-8 w-16 cursor-pointer border border-slate-400 text-center text-sm font-bold ${GIALLA} ${
              approvoTutto ? "text-emerald-700" : "text-slate-500"
            }`}
          >
            <option value=""></option>
            <option value="SI">SI</option>
          </select>
          <div>
            <p className="text-sm font-semibold">Approvo tutto il piano</p>
            <p className="text-[10px] text-slate-600">
              {google || social
                ? "Scegliendo «SI» si approva tutto quello che c'è qui sopra e la campagna può partire."
                : email
                  ? "Scegliendo «SI» si approvano tutte le righe qui sopra e le lavorazioni possono partire."
                  : `Scegliendo «SI» si approvano tutte le righe qui sopra e le lavorazioni del mese di ${meseTesto(piano.mese)} possono partire.`}
            </p>
          </div>
        </div>
        <div className="mt-4">
          <div>
            <span className="block text-[10px] text-slate-500">
              Osservazioni generali
            </span>
            <textarea
              value={osservazioni}
              onChange={(e) => {
                setOsservazioni(e.target.value);
                setInvio("fermo");
              }}
              disabled={bloccato}
              rows={2}
              className={`mt-1 w-full resize-y border-0 border-b border-slate-400 px-1 py-1 text-[11px] ${GIALLA}`}
            />
          </div>
        </div>
      </div>

      {/* ── invio ── */}
      {!bloccato && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={manda}
            disabled={invio === "lavora"}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {invio === "lavora" ? "Invio…" : "Invia le risposte"}
          </button>
          <span className="text-[11px] text-slate-400">
            {conteggi.si} SI · {conteggi.no} NO ·{" "}
            {piano.righe.length - conteggi.si - conteggi.no} senza risposta
          </span>
          {invio === "fatto" && (
            <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-medium text-emerald-800">
              ✅ Risposte inviate, grazie! Può ancora correggere e premere di
              nuovo «Invia le risposte».
            </span>
          )}
          {erroreInvio && (
            <span className="text-[11px] font-medium text-red-600">
              {erroreInvio}
            </span>
          )}
        </div>
      )}

      <p className="mt-4 text-[9px] text-slate-400">
        Scalaweb · questo modulo sostituisce il file Excel: le risposte
        arrivano direttamente a chi segue il suo piano.
      </p>
    </main>
  );
}
